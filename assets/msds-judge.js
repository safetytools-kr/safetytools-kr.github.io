/*!
 * 세이프티툴즈 — MSDS 법령 판정 엔진 (assets/msds-judge.js)
 * AI(Gemini)는 추출만 하고, 법령 판정은 이 파일이 data/msds-laws.json 규칙으로 수행한다.
 *
 *   1) 별표 21(작업환경측정) / 별표 22(특수건강진단) / 별표 23(주기)  — CAS·물질명 대조
 *   2) 별표 12(관리대상 유해물질·특별관리물질), 시행령 별표 13(PSM 규정량)
 *   3) 실무 예외
 *      - 광물성 분진: 액상·페이스트·습식이면 제186조제1항제3호(별표 16·제606조)로 '제외 가능'
 *      - 금속류: 별표 21 노출형태(분진·미스트·흄) + 제186조제1항 본문(노출 근로자 없음)
 *      - 금속가공유: CAS가 아니라 1항 권고용도(절삭·연삭 등)로 판정하되,
 *        1항은 공급자 권고용도이므로 실제 사용 용도(금속 절삭·연삭 / 단순 윤활·방청)를
 *        metalCutting 답변으로 확인하기 전에는 '조건부'로 남긴다
 *      - 용접·아연도금·솔더: 용접 흄 해당/경고
 *      - 원소 마그네슘(7439-95-4) 용접재: 목록 외(1% 미만)이나 산화마그네슘·용접 흄 확인 안내
 *      - 작측(별표 21)과 특검(별표 22) 예외 논리를 분리
 *      - 유효한 CAS가 법령 목록에 없으면 이름 대조로 다른 물질에 붙이지 않는다(2026-12-18)
 *        예) 트라이에탄올아민(102-71-6)이 이름 부분일치로 에탄올아민(141-43-5)에 매칭되던 문제
 *      - 밀폐·국소배기(enclosed) 체크는 대상 물질 모두를 조건부(◐)로 내리고 근거를 남긴다
 *
 * 표기: ● 해당 / ◐ 조건부 / ○ 제외 가능 / ? 확인불가 / – 비해당
 * 브라우저에서는 window.MsdsJudge, 테스트(QuickJS·Node)에서는 module.exports 로 쓴다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MsdsJudge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '1.3.0';

  var LEVELS = {
    ok: { code: 'ok', glyph: '●', label: '해당' },
    cond: { code: 'cond', glyph: '◐', label: '조건부' },
    excl: { code: 'excl', glyph: '○', label: '제외 가능' },
    unk: { code: 'unk', glyph: '⚠', label: '공급자 확인' },
    none: { code: 'none', glyph: '–', label: '비해당' }
  };
  var RANK = { ok: 5, cond: 4, unk: 3, excl: 2, none: 1 };

  /* ── 문자열 도구 ───────────────────────────────────────── */
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/\[[^\]]*\]/g, '')
      .replace(/및\s*그\s*(무기)?화합물/g, '')
      .replace(/및\s*그\s*염/g, '')
      .replace(/및\s*그\s*/g, '')
      .replace(/[\s\u00a0·・,.\-–_()/]/g, '')
      .toLowerCase();
  }
  function has(s, kw) { return String(s || '').indexOf(kw) > -1; }
  function uniq(a) { var o = [], i; for (i = 0; i < a.length; i++) if (a[i] && o.indexOf(a[i]) < 0) o.push(a[i]); return o; }
  function firstCas(s) { var m = String(s || '').match(/\d{2,7}-\d{2}-\d/); return m ? m[0] : ''; }
  function allCas(s) {
    var out = [], re = /\d{2,7}-\d{2}-\d/g, m;
    while ((m = re.exec(String(s || ''))) !== null) out.push(m[0]);
    return out;
  }

  /* ── CAS 검증번호(check digit) ─────────────────────────── */
  function casCheck(cas) {
    var c = String(cas || '').trim();
    if (!c) return { valid: false, reason: 'empty', cas: '' };
    if (!/^\d{2,7}-\d{2}-\d$/.test(c)) return { valid: false, reason: 'format', cas: c };
    var parts = c.split('-');
    var body = parts[0] + parts[1];
    var sum = 0;
    for (var i = 0; i < body.length; i++) sum += Number(body.charAt(i)) * (body.length - i);
    var expect = sum % 10;
    var got = Number(parts[2]);
    if (expect === got) return { valid: true, reason: 'ok', cas: c };
    return { valid: false, reason: 'checksum', cas: c, expect: expect };
  }

  /* ── 함유량 문자열 해석 ────────────────────────────────── */
  function parseContent(raw) {
    var t = String(raw == null ? '' : raw).replace(/\u00a0/g, ' ').trim();
    var res = { text: t, lo: null, hi: null, unit: '' };
    if (!t) return res;
    if (/영업비밀|비공개|비밀|confidential/i.test(t)) { res.secret = true; return res; }
    if (/잔량|나머지|밸런스|balance|잔부/i.test(t)) { res.balance = true; }
    var m = t.match(/(\d+(?:\.\d+)?)\s*(?:~|～|-|–|—|∼|to)\s*(\d+(?:\.\d+)?)/i);
    if (m) {
      res.lo = parseFloat(m[1]); res.hi = parseFloat(m[2]);
    } else {
      m = t.match(/(?:≥|>=|이상)\s*(\d+(?:\.\d+)?)/);
      if (m) { res.lo = parseFloat(m[1]); }
      m = t.match(/(?:≤|<=|이하|미만)\s*(\d+(?:\.\d+)?)/);
      if (m) { res.hi = parseFloat(m[1]); }
      if (res.lo == null && res.hi == null) {
        m = t.match(/(\d+(?:\.\d+)?)/);
        if (m) { res.lo = res.hi = parseFloat(m[1]); }
      }
    }
    if (/%/.test(t)) res.unit = '%';
    else if (/ppm/i.test(t)) res.unit = 'ppm';
    if (res.lo != null && res.hi != null && res.lo > res.hi) { var x = res.lo; res.lo = res.hi; res.hi = x; }
    return res;
  }

  /* ── MSDS 원문 섹션 추출 (브라우저 pdf.js 텍스트용) ─────── */
  var SECTION_TITLES = {
    1: '화학제품과 회사에 관한 정보',
    2: '유해성·위험성',
    3: '구성성분의 명칭 및 함유량',
    4: '응급조치 요령',
    5: '폭발·화재 시 대처방법',
    6: '누출 사고 시 대처방법',
    7: '취급 및 저장 방법',
    8: '노출방지 및 개인보호구',
    9: '물리화학적 특성',
    10: '안정성 및 반응성',
    11: '독성에 관한 정보',
    12: '환경에 관한 정보',
    13: '폐기 시 주의사항',
    14: '운송에 필요한 정보',
    15: '법적 규제 현황',
    16: '그 밖의 참고사항'
  };

  function extractSections(text) {
    var src = String(text || '');
    var out = {};
    if (!src) return out;
    // 1) 번호 + 제목이 한 줄에 있는 경우
    var marks = [], re = /(^|\n)\s*(\d{1,2})\s*[.．]\s*([^\n]{0,60})/g, m;
    while ((m = re.exec(src)) !== null) {
      var no = parseInt(m[2], 10);
      if (no < 1 || no > 16) continue;
      var title = m[3] || '';
      var known = SECTION_TITLES[no] || '';
      var hit = known && norm(title).indexOf(norm(known).slice(0, 6)) > -1;
      var generic = /정보|유해성|구성성분|응급조치|화재|누출|취급|노출|물리화학|안정성|독성|환경|폐기|운송|법적|참고/.test(title);
      if (!hit && !generic) continue;
      marks.push({ no: no, at: m.index + m[1].length, title: (known || title).trim() });
    }
    // 같은 번호가 두 번 잡히면 첫 번째만
    var seen = {}, kept = [];
    for (var i = 0; i < marks.length; i++) {
      if (seen[marks[i].no]) continue;
      seen[marks[i].no] = 1; kept.push(marks[i]);
    }
    kept.sort(function (a, b) { return a.at - b.at; });
    for (var j = 0; j < kept.length; j++) {
      var start = kept[j].at;
      var end = j + 1 < kept.length ? kept[j + 1].at : Math.min(src.length, start + 6000);
      out[kept[j].no] = { title: kept[j].title, text: src.slice(start, end).replace(/\n{3,}/g, '\n\n').trim() };
    }
    return out;
  }

  /* 구성성분 표를 원문에서 긁어 온다(성분명 · CAS · 함유량). AI 추출 검증용 */
  function parseComposition(section3Text) {
    var t = String(section3Text || '');
    var rows = [], lines = t.split(/\n+/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/\s+/g, ' ').trim();
      var cas = firstCas(line);
      if (!cas) continue;
      var after = line.slice(line.indexOf(cas) + cas.length);
      var pct = after.match(/(\d+(?:\.\d+)?\s*(?:~|～|-|∼)\s*\d+(?:\.\d+)?\s*%|\d+(?:\.\d+)?\s*%|잔량|비공개|영업비밀)/);
      var name = line.slice(0, line.indexOf(cas)).replace(/[\d]+\)\s*$/, '').replace(/\(주\)|㈜/g, '').trim();
      name = name.replace(/^[-•·\s]+/, '').replace(/[,;\s]+$/, '');
      rows.push({ name: name, cas: cas, content: pct ? pct[1].trim() : '', raw: line });
    }
    return rows;
  }

  /* ── 추출 문자열 정리 ──────────────────────────────────── */
  // AI가 값 칸에 추론 과정을 길게 적어 넣는 경우가 있다(제조사 칸에 주소·설명까지).
  // 회사명·제품명처럼 짧아야 하는 칸은 첫 구분자까지만 남긴다.
  var META_RE = /(엄밀히|표현하자면|작성함|따라서|여기서는|같음|동일함|원문|기준\s*제|정리하|명시|아래와\s*같이)/;
  function cleanField(v, maxLen) {
    var t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    var limit = maxLen || 40;
    if (t.length > limit || META_RE.test(t)) {
      var cut = t.split(/\s*[\/,;(]\s*/)[0] || t;
      if (cut.length < 2) cut = t.slice(0, limit);
      t = cut.replace(/[:\s·]+$/, '').trim();
      if (t.length > limit * 2) t = t.slice(0, limit * 2) + '…';
    }
    return t;
  }

  /* ── 성상·용도 분류 ────────────────────────────────────── */
  function classifyForm(text, laws) {
    var t = String(text || '');
    var F = (laws && laws.forms) || {};
    var best = 'unknown', bestScore = 0;
    var order = ['aerosol', 'gas', 'paste', 'powder', 'solid', 'liquid'];
    for (var k = 0; k < order.length; k++) {
      var key = order[k], def = F[key];
      if (!def) continue;
      var score = 0;
      for (var i = 0; i < def.kw.length; i++) if (t.indexOf(def.kw[i]) > -1) score++;
      if (score > bestScore) { bestScore = score; best = key; }
    }
    return { form: best, label: (F[best] && F[best].label) || '', score: bestScore };
  }

  function classifyUsage(text, laws) {
    var t = String(text || '');
    var rules = (laws && laws.usageRules) || [];
    var hits = [];
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i], found = [];
      for (var j = 0; j < r.kw.length; j++) if (has(t.toLowerCase(), r.kw[j].toLowerCase())) found.push(r.kw[j]);
      if (found.length) hits.push({ id: r.id, label: r.label, mwf: !!r.mwf, kw: found });
    }
    if (!hits.length) hits.push({ id: 'other', label: '기타·분류 불가', kw: [] });
    return hits;
  }

  /* ── 법령 데이터 색인 ──────────────────────────────────── */
  var IDX = null;
  function use(laws) {
    if (!laws || !laws.substances) throw new Error('laws data required');
    var byCas = {}, byName = {}, list = laws.substances;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      var cas = allCas(s.c);
      for (var j = 0; j < cas.length; j++) if (!byCas[cas[j]]) byCas[cas[j]] = s;
      var nk = norm(s.k);
      if (nk && !byName[nk]) byName[nk] = s;
      if (s.e) { var ek = norm(s.e); if (ek && !byName[ek]) byName[ek] = s; }
    }
    var dustCas = {}, dustName = {};
    for (var d = 0; d < (laws.dustMap || []).length; d++) {
      var e = laws.dustMap[d];
      for (var c = 0; c < e.cas.length; c++) if (!dustCas[e.cas[c]]) dustCas[e.cas[c]] = e;
      var dn = norm(e.n);
      if (dn && !dustName[dn]) dustName[dn] = e;
    }
    var psmCas = {}, psmName = {};
    for (var p = 0; p < (laws.psm || []).length; p++) {
      var pe = laws.psm[p];
      for (var pc = 0; pc < pe.cas.length; pc++) if (!psmCas[pe.cas[pc]]) psmCas[pe.cas[pc]] = pe;
      var pn = norm(pe.n);
      if (pn && !psmName[pn]) psmName[pn] = pe;
    }
    IDX = {
      laws: laws, list: list, byCas: byCas, byName: byName,
      dustCas: dustCas, dustName: dustName, psmCas: psmCas, psmName: psmName
    };
    return IDX;
  }

  // 중합체·반응생성물은 모노머와 다른 물질이다 — 이름 부분일치로 모노머에 붙이지 않는다
  var POLY_RE = /중합체|중합물|공중합|폴리머|폴리|올리고머|프리폴리머|polymer|copolymer|수지|반응생성물|유도체|실록세인|변성|개질/i;
  function cleanName(name) {
    return norm(String(name || '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/(혼합물|용액|수용액|원액|희석액|제품|grade|technical|mixture|solution)/gi, ''));
  }

  // 화학명 접두어 — 한쪽 이름에만 붙으면 다른 물질이다.
  //   에탄올아민(141-43-5) ≠ 트라이에탄올아민(102-71-6)
  //   에틸렌글리콜 ≠ 디에틸렌글리콜, 프로판올 ≠ 이소프로판올
  var NAME_PREFIX_GROUPS = [
    ['mono', '모노'], ['di', '디', '다이'], ['tri', '트리', '트라이'],
    ['tetra', '테트라'], ['penta', '펜타'], ['hexa', '헥사'],
    ['iso', '이소'], ['neo', '네오'], ['meta', '메타'], ['para', '파라'],
    ['ortho', '오르토'], ['poly', '폴리']
  ];
  function prefixSet(s) {
    var t = String(s || ''), out = [];
    for (var i = 0; i < NAME_PREFIX_GROUPS.length; i++) {
      var g = NAME_PREFIX_GROUPS[i];
      for (var j = 0; j < g.length; j++) {
        if (t.indexOf(g[j]) > -1) { out.push(g[0]); break; }
      }
    }
    return out;
  }
  function prefixMismatch(a, b) {
    var pa = prefixSet(a), pb = prefixSet(b), i;
    if (pa.length !== pb.length) return true;
    for (i = 0; i < pa.length; i++) if (pb.indexOf(pa[i]) < 0) return true;
    return false;
  }
  function listHasCas(sub) { return !!(sub && allCas(sub.c).length); }

  function lookup(name, cas, laws) {
    if (!IDX) use(laws);
    var c = firstCas(cas);
    var ck = casCheck(cas);
    var s = null, via = '';
    if (c && IDX.byCas[c]) { s = IDX.byCas[c]; via = 'cas'; }
    // 유효한 CAS(형식·체크섬 통과)인데 법령 목록에 그 CAS가 없으면 이름 대조로 넘어가지 않는다.
    // 목록에 없으면 '법령 대상 아님'이지, 이름이 비슷한 다른 CAS의 물질이 아니다.
    var casNotListed = !!(c && ck.valid && !IDX.byCas[c]);
    var nk = cleanName(name);
    // 법령 목록에 CAS 자체가 없는 항목(분진·금속가공유·물리적 인자)은 이름으로만 찾을 수 있다.
    if (!s && nk && IDX.byName[nk] && (!casNotListed || !listHasCas(IDX.byName[nk]))) {
      s = IDX.byName[nk]; via = 'name';
    }
    var polymer = POLY_RE.test(String(name || ''));
    var prefixBlocked = false;
    if (!s && !polymer && nk.length >= 3) {
      // 이름의 60% 이상을 차지하는 목록 물질만 인정한다(폴리머·유도체 이름이 모노머에 붙는 것 방지)
      var best = null, bestLen = 0, key;
      for (key in IDX.byName) {
        if (key.length < 3) continue;
        if (nk.indexOf(key) < 0) continue;
        if (key.length < nk.length * 0.6) continue;
        if (casNotListed && listHasCas(IDX.byName[key])) { prefixBlocked = true; continue; }
        // 접두어가 한쪽에만 붙은 이름(트라이에탄올아민 ↔ 에탄올아민)은 다른 물질로 본다
        if (prefixMismatch(key, nk)) { prefixBlocked = true; continue; }
        if (key.length > bestLen) { bestLen = key.length; best = IDX.byName[key]; }
      }
      if (best) { s = best; via = 'name-partial'; }
    }
    var dust = null;
    if (c && IDX.dustCas[c]) dust = IDX.dustCas[c];
    else {
      var nkd = norm(name);
      if (nkd && IDX.dustName[nkd]) dust = IDX.dustName[nkd];
      else if (nkd) {
        var kk;
        for (kk in IDX.dustName) {
          if (kk.length >= 2 && (nkd.indexOf(kk) > -1)) { dust = IDX.dustName[kk]; break; }
        }
      }
    }
    var psm = (c && IDX.psmCas[c]) || IDX.psmName[nk] || null;
    var oxidizedFromIron = false;
    if (!s && (c === '7439-89-6' || nk === '철' || nk === 'iron' || nk === 'fe') && IDX.byName['산화철']) {
      s = IDX.byName['산화철'];
      via = 'iron-oxide';
      oxidizedFromIron = true;
    }
    return {
      sub: s, via: via, dust: dust, psm: psm, cas: c, polymer: polymer, oxidizedFromIron: oxidizedFromIron,
      casNotListed: !!(casNotListed && !s), prefixBlocked: !!(prefixBlocked && !s)
    };
  }

  /* 원소 마그네슘(7439-95-4) 판별 — 산화·수산화·합금 같은 다른 물질은 제외 */
  function isElementMagnesium(name, cas) {
    var c = firstCas(cas);
    var n = String(name || '');
    if (/산화|수산화|황산|염화|질산|탄산|규산|인산|불화|합금|oxide|hydroxide|alloy|stearate|sulfate|chloride/i.test(n)) return false;
    if (c === '7439-95-4') return true;
    return /마그네슘|magnesium|\bMg\b/i.test(n) && (!c || c === '7439-95-4');
  }

  function dustSubstance(laws, group) {
    // '광물성 분진' 항목을 공통 껍데기로 쓴다(규산·규산염·그 밖의 광물성 분진 모두 별표 21 제3호 가목)
    var list = (IDX ? IDX.list : laws.substances) || [];
    for (var i = 0; i < list.length; i++) if (list[i].k === '광물성 분진') return list[i];
    return null;
  }
  function fumeSubstance(laws) {
    var list = (IDX ? IDX.list : laws.substances) || [];
    for (var i = 0; i < list.length; i++) if (list[i].k === '용접 흄') return list[i];
    return null;
  }
  function mwfSubstance(laws) {
    var list = (IDX ? IDX.list : laws.substances) || [];
    for (var i = 0; i < list.length; i++) if (list[i].k === '금속가공유') return list[i];
    return null;
  }

  /* ── 판정 ──────────────────────────────────────────────── */
  function mk(level, basis, note, extra) {
    var o = { level: level, glyph: LEVELS[level].glyph, label: LEVELS[level].label, basis: basis || '', note: note || '' };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }

  function rowInfo(laws, r) {
    return (laws.rows && laws.rows[String(r)]) || null;
  }

  var FORM_LIQUIDY = { liquid: 1, paste: 1, aerosol: 0, gas: 0, solid: 0, powder: 0, unknown: 0 };

  function answer(a, k) {
    if (a && (a[k] === true || a[k] === false)) return a[k];
    return null;
  }

  function judge(input, lawsArg) {
    var laws = lawsArg || (IDX && IDX.laws);
    if (!laws) throw new Error('법령 데이터(data/msds-laws.json)를 먼저 불러와야 합니다.');
    if (!IDX || IDX.laws !== laws) use(laws);

    var basic = input.basic || {};
    var ans = input.answers || {};
    var usageRaw = [basic.product_use, basic.product_name, input.usageRaw].filter(Boolean).join(' / ');
    var usageClasses = classifyUsage(usageRaw + ' ' + (input.usageText || ''), laws);
    var usageIds = [], i;
    for (i = 0; i < usageClasses.length; i++) usageIds.push(usageClasses[i].id);

    var appRaw = (input.appearance && input.appearance.raw) || '';
    var formSrc = (input.appearance && input.appearance.form) || '';
    var formInfo = formSrc ? { form: formSrc, label: (laws.forms[formSrc] && laws.forms[formSrc].label) || '' }
      : classifyForm(appRaw + ' ' + (basic.product_use || ''), laws);
    var form = formInfo.form || 'unknown';

    // 용도 답변으로 성상 추정을 보완
    if (form === 'unknown' && answer(ans, 'spray') === true) form = 'aerosol';
    if (form === 'unknown' && (usageIds.indexOf('metalworking') > -1 || usageIds.indexOf('hydraulic') > -1)) form = 'liquid';

    var ctx = {
      laws: laws, form: form, formLabel: (laws.forms[form] && laws.forms[form].label) || '성상 불명',
      ans: ans, usageIds: usageIds, usageClasses: usageClasses,
      spray: answer(ans, 'spray'), welding: answer(ans, 'welding'),
      abrasion: answer(ans, 'postCureAbrasion'), wet: answer(ans, 'wetWork'),
      enclosed: answer(ans, 'enclosed'), metalCutting: answer(ans, 'metalCutting'),
      hydraulicOnly: answer(ans, 'hydraulicOnly')
    };
    var subsPre = input.substances || [];
    // 제품 신호 — (1) 기름·금속가공 계열인지 (2) 용접 보호가스처럼 그 자체가 대상 성분이 아닌지
    var subSig = '';
    for (i = 0; i < subsPre.length; i++) {
      if (!subsPre[i]) continue;
      subSig += ' ' + String(subsPre[i].name || subsPre[i].n || '') + ' ' + String(subsPre[i].cas || subsPre[i].c || '');
    }
    var headSig = [basic.product_name, basic.product_use, input.usageRaw].filter(Boolean).join(' ');
    // 금속가공유·기름·윤활유 계열 — 1항 권고용도 키워드 없이 제품명·성분만으로도 잡는다
    var oily = /광물유|미네랄\s*오일|mineral\s*oil|절삭|연삭|태핑|탭핑|기어커팅|호닝|래핑|쿨런트|coolant|커팅\s*오일|cutting\s*oil|가공유|금속가공|윤활유|윤활제|그리스|grease|기어유|lubricat/i.test(headSig + subSig);
    // 아르곤·질소·CO2 같은 보호가스는 그 자체가 별표 21·별표 22 대상 물질이 아니다.
    // 용접 흄은 용가재·모재에서 발생하므로, 금속 성분이 없는 보호가스 제품에는 용접 흄을 붙이지 않는다.
    var metalInProduct = /철|크롬|니켈|망간|구리|아연|알루미늄|주석|납|티타늄|몰리브덴|코발트|텅스텐|합금|강|iron|steel|copper|zinc|alumini?um|chromium|nickel|manganese|alloy|titanium|molybdenum|cobalt|tungsten/i.test(subSig);
    var shieldGas = !metalInProduct && /보호\s*가스|차폐\s*가스|shield(ing)?\s*gas|아르곤|argon|헬륨|helium|질소|nitrogen|탄산\s*가스|이산화탄소|co2/i.test(headSig);
    ctx.oily = oily;
    ctx.shieldGas = shieldGas;
    if (ctx.welding == null && usageIds.indexOf('welding') > -1 && !shieldGas) ctx.welding = true;
    var shieldGasNote = (shieldGas && usageIds.indexOf('welding') > -1)
      ? '용접 보호가스(아르곤·질소·CO2 등)는 그 자체로는 별표 21·별표 22 대상 물질이 아닙니다. 용접 흄은 용가재·모재에서 발생하니 그 소재의 MSDS로 판정하세요.'
      : '';
    if (ctx.welding == null && subsPre.length >= 2) {
      var hasFe = false, hasAlloy = false;
      for (i = 0; i < subsPre.length; i++) {
        if (!subsPre[i]) continue;
        var sc = firstCas(subsPre[i].c || subsPre[i].cas);
        var sn = String(subsPre[i].n || subsPre[i].name || '');
        if (sc === '7439-89-6' || /^철$/i.test(sn) || /\biron\b/i.test(sn)) hasFe = true;
        if (sc === '7440-47-3' || sc === '7440-02-0' || sc === '7439-96-5' || /크롬|니켈|망간/.test(sn)) hasAlloy = true;
      }
      var prodSig = String((basic.product_name || '') + ' ' + (basic.product_use || '')).toLowerCase();
      if (hasFe && hasAlloy && /용접|weld|electrode|flux|tig|mig|cgs|bkd|tgc/.test(prodSig)) {
        ctx.welding = true;
      }
    }
    if (ctx.spray == null && form === 'aerosol') ctx.spray = true;
    // 금속가공유 판정: 예전에는 1항 권고용도에 절삭·연삭 키워드가 있으면 metalCutting=true 로
    // 자동 확정했는데, 탭핑유처럼 사업장에서 단순 윤활·방청으로만 쓰는 제품까지
    // '금속가공유 대상(●)'으로 오판했다. 이제는 사용자의 실제 용도 답변이 있을 때만 확정하고,
    // 없으면 아래 제품 수준 판정에서 '조건부(◐)'로 남긴다.

    var subsIn = (input.substances || []).filter(function (s) { return s && (s.name || s.cas); });
    var subs = [], warnings = [];
    if (shieldGasNote) warnings.push(shieldGasNote);
    for (i = 0; i < subsIn.length; i++) subs.push(judgeSubstance(subsIn[i], ctx));

    // 제품 수준 추가 판정 — 금속가공유·용접 흄
    var extras = [];
    var mwf = mwfSubstance(laws);
    var mwfUse = usageIds.indexOf('metalworking') > -1;
    if (mwf && (mwfUse || ctx.metalCutting === true || usageIds.indexOf('hydraulic') > -1 || oily)) {
      var mwfLvl;
      if (ctx.metalCutting === true) mwfLvl = 'ok';
      else if (ctx.metalCutting === false) mwfLvl = 'none';
      else if (mwfUse) mwfLvl = 'cond';
      // 유압·윤활 계열로 명시된 제품은 금속가공유 아님 — 다만 광물유·기름 성분만 있고 용도를 모르면 조건부로 묻는다
      else if (usageIds.indexOf('hydraulic') > -1) mwfLvl = 'none';
      else if (oily) mwfLvl = 'cond';
      else mwfLvl = 'none';
      var mwfCondReason = mwfUse
        ? '별표 21 제1호 바목(금속가공유) — 1항 권고용도에 절삭·연삭 등 금속가공 키워드가 있습니다. 다만 1항은 공급자의 권고용도이므로, 사업장에서 단순 윤활·방청으로만 쓰는지 확인이 필요합니다.'
        : '별표 21 제1호 바목(금속가공유) — 제품명·성분에 광물유·윤활 계열이 있어 실제 사용 용도(금속 절삭·연삭 / 단순 윤활·방청)를 확인해야 합니다.';
      extras.push(productEntry(mwf, ctx, {
        kind: 'mwf',
        forceLevel: mwfLvl,
        reason: mwfLvl === 'ok'
          ? '별표 21 제1호 바목(금속가공유) — 실제 사용 용도가 금속 절삭·연삭으로 확인되어 용도로 판정'
          : (mwfLvl === 'cond' ? mwfCondReason : mwfExcludedReason(ctx))
      }));
    }
    var fume = fumeSubstance(laws);
    if (fume && ctx.welding === true && !shieldGas) {
      extras.push(productEntry(fume, ctx, {
        kind: 'fume', forceLevel: 'ok',
        reason: '용접·용단·솔더 작업 → 별표 21 제3호 바목·별표 22 제2호 마목 용접 흄'
      }));
    } else if (fume && ctx.welding == null && usageIds.indexOf('welding') > -1 && !shieldGas) {
      extras.push(productEntry(fume, ctx, { kind: 'fume', forceLevel: 'cond', reason: '용도에 용접·솔더가 있어 흄 발생 여부 확인 필요' }));
    }

    var all = subs.concat(extras);
    // 밀폐·국소배기 체크는 법령상 단순 국소배기로 자동 비해당을 단정할 수 없으므로(클로드 협의)
    // 대상 물질의 판정을 조건부(◐)로 내리고 근거를 남긴다. 이미 제외(○)인 것은 그대로 둔다.
    applyEnclosed(all, ctx);
    var summary = summarize(all, ctx);

    // 성분 성상이 서로 다르면 경고
    if (form === 'paste' || form === 'solid') {
      var dustish = all.filter(function (x) { return x.flags && x.flags.dust; });
      if (dustish.length) {
        warnings.push('성상이 ' + ctx.formLabel + ' 상태라 지금은 분진이 흩날리지 않는 것으로 보았습니다. 경화 후 연마·절단·분쇄하면 분진이 발생하니 「취급 방식」에서 확인하세요.');
      }
    }
    if (ctx.usageIds.indexOf('hydraulic') > -1 && ctx.metalCutting !== true) {
      warnings.push('1항 권고용도가 유압·윤활 계열입니다. 금속가공유(별표 21 제1호 바목)로 판정하려면 절삭·연삭 목적이 확인되어야 합니다.');
    }
    if (mwfUse && ctx.metalCutting == null) {
      warnings.push('1항 권고용도에 절삭·연삭 등 금속가공 키워드가 있어 금속가공유를 조건부(◐)로 두었습니다. 실제 사용이 단순 윤활·방청이면 대상이 아닙니다 — 판정 카드의 「실제 사용 용도」에서 고르면 바로 다시 판정합니다.');
    } else if (oily && !mwfUse && ctx.metalCutting == null && ctx.usageIds.indexOf('hydraulic') < 0) {
      warnings.push('제품명·성분에 광물유·윤활 계열이 있어 금속가공유를 조건부(◐)로 두었습니다. 현장에서 금속 절삭·연삭에 쓰면 대상, 단순 윤활·방청이면 대상이 아닙니다 — 「실제 사용 용도」에서 고르세요.');
    }
    if (ctx.enclosed === true) {
      warnings.push('「밀폐·국소배기」를 체크해 대상 물질을 조건부(◐)로 표시했습니다. 별표 16·제186조는 살수·주유설비 기준이라 밀폐만으로 자동 제외되지는 않습니다 — 측정기관·공정 담당자와 확인하세요.');
    }

    var chips = buildChips(all, ctx);
    return {
      version: VERSION,
      product: {
        name: basic.product_name || '', usage: basic.product_use || '', usageRaw: usageRaw,
        appearance: appRaw, form: form, formLabel: ctx.formLabel,
        revision: basic.revision_date || '', msdsNo: basic.msds_no || '',
        usageClasses: usageClasses, welding: ctx.welding, spray: ctx.spray,
        metalCutting: ctx.metalCutting, metalworkingUsage: mwfUse, oily: oily, shieldGas: shieldGas
      },
      substances: subs,
      extras: extras,
      all: all,
      summary: summary,
      chips: chips,
      warnings: warnings,
      legal: laws.legal
    };
  }

  /* ── 밀폐·국소배기 체크 반영 ─────────────────────── */
  var ENCLOSED_NOTE = '밀폐·국소배기 체크됨 — 완전 밀폐설비로 근로자 노출이 원천 차단된 경우 측정·특검 제외 검토 가능(측정기관·공정 확인 필요)';

  function applyEnclosed(all, ctx) {
    if (!ctx || ctx.enclosed !== true) return 0;
    var n = 0, i, f;
    var fields = ['measurement', 'special'];
    for (i = 0; i < all.length; i++) {
      var e = all[i];
      if (!e) continue;
      var touched = false;
      for (f = 0; f < fields.length; f++) {
        var key = fields[f], j = e[key];
        if (!j || !j.level) continue;
        if (j.level === 'ok') {
          j.level = 'cond';
          j.glyph = LEVELS.cond.glyph;
          j.label = LEVELS.cond.label;
          j.note = (j.note ? j.note + ' ' : '') + ENCLOSED_NOTE;
          touched = true;
        } else if (j.level === 'cond' && String(j.note || '').indexOf(ENCLOSED_NOTE) < 0) {
          j.note = (j.note ? j.note + ' ' : '') + ENCLOSED_NOTE;
          touched = true;
        }
        if (touched && j.note.indexOf(ENCLOSED_NOTE) > -1) {
          e.flags = e.flags || {};
          e.flags[key === 'measurement' ? 'enclosedMeas' : 'enclosedSpec'] = true;
        }
      }
      if (touched) n++;
    }
    return n;
  }

  /* 금속가공유를 대상에서 빼는 이유 — 사용자가 '단순 윤활·방청'을 골랐는지, 유압·윤활 제품인지 구분 */
  function mwfExcludedReason(ctx) {
    if (ctx.metalCutting === false) {
      return '실제 사용 용도가 단순 윤활·방청(금속가공 아님)으로 확인되어 금속가공유(별표 21 제1호 바목)로 보지 않습니다. 작업환경측정·특수건강진단 대상에서 제외됩니다.';
    }
    return '절삭·연삭 목적이 확인되지 않아 금속가공유로 보지 않음(유압·윤활유)';
  }

  function productEntry(sub, ctx, opt) {
    var e = baseEntry({ name: sub.k, cas: firstCas(sub.c), content: { text: '' } }, ctx, { sub: sub, via: 'usage', dust: null, psm: null, cas: firstCas(sub.c) });
    e.kind = opt.kind;
    if (opt.forceLevel) {
      e.measurement = mk(opt.forceLevel, opt.reason, '');
      e.special = mk(opt.forceLevel, opt.reason, '');
    }
    e.productLevel = true;
    return e;
  }

  function baseEntry(s, ctx, lk) {
    var laws = ctx.laws;
    var entry = {
      name: s.name || '', cas: s.cas || '', content: s.content || { text: '' },
      tradeSecret: !!(s.tradeSecret || (s.content && s.content.secret)),
      casCheck: casCheck(s.cas),
      matched: null, listName: '', group: '', itemNo: '',
      measurement: null, special: null, psm: null, mgmt: null, specialMgmt: null,
      flags: {}, reasons: [], userCheck: ''
    };
    return entry;
  }

  function judgeSubstance(s, ctx) {
    var laws = ctx.laws;
    var content = parseContent(s.content);
    var tradeSecret = !!(s.tradeSecret || content.secret ||
      /영업비밀|비공개|비밀/i.test(String(s.name || '')) ||
      (!s.cas && /성분|물질|첨가제|기타/i.test(String(s.name || ''))));
    var lk = lookup(s.name, s.cas, laws);
    var entry = baseEntry({ name: s.name, cas: s.cas, content: content, tradeSecret: tradeSecret }, ctx, lk);
    entry.content = content;
    entry.casCheck = casCheck(s.cas);

    var sub = lk.sub, dust = lk.dust;

    // 1) 광물성 분진으로 이어지는 충전제
    if (!sub && dust && !dust.amorphous) {
      sub = dustSubstance(laws);
      entry.dustGroup = dust.group;
      entry.flags.dust = true;
    }
    // 2) 비정질 실리카는 결정형 규산으로 보지 않는다
    if (dust && dust.amorphous) {
      entry.flags.amorphousSilica = true;
      entry.matched = { kind: 'amorphous', name: dust.n };
      entry.measurement = mk('none', '별표 21 제3호 가목의 규산은 결정형(석영·크리스토발라이트·트리디마이트)입니다. 비정질(무정형) 실리카는 이 목에 해당하지 않습니다.', dust.note || '');
      entry.special = mk('none', '별표 22 제2호 나목 광물성 분진 중 규산(결정형)에 해당하지 않습니다.', '');
      entry.mgmt = mk('none', '안전보건규칙 별표 12 목록에 없습니다.', '');
      entry.specialMgmt = mk('none', '', '');
      return entry;
    }

    // 3) 영업비밀·성분 미상
    if (!sub) {
      var nm = norm(s.name);
      var hasCas = !!(s.cas && /^\d{2,7}-\d{2}-\d$/.test(String(s.cas).trim()));
      var generic = !nm || /영업비밀|비공개|성분|첨가제|기타|잔량|balance/.test(nm) || (nm.length < 2 && !hasCas);
      if (tradeSecret || generic) {
        entry.measurement = mk('unk', '성분명·CAS가 공개되지 않아 별표 21과 대조할 수 없습니다.', '공급자에게 성분 공개 요청(산업안전보건법 제112조)');
        entry.special = mk('unk', '성분명·CAS가 공개되지 않아 별표 22와 대조할 수 없습니다.', '');
        entry.mgmt = mk('unk', '별표 12 대조 불가', '');
        entry.specialMgmt = mk('unk', '', '');
        entry.flags.tradeSecret = true;
        return entry;
      }
      // 목록에 없는 물질(정상적으로 비해당)
      if (lk.polymer) {
        entry.flags.polymer = true;
        entry.measurement = mk('none', '중합체·반응생성물·수지로 보아 별표 21의 모노머(단량체) 물질과 다르게 판정했습니다' + (s.cas ? ' (CAS ' + s.cas + ')' : '') + '.',
          '잔류 모노머·첨가제가 별표 21 물질이면 제조사에 확인해 그 성분으로 다시 판정하세요.');
        entry.special = mk('none', '중합체·반응생성물은 별표 22의 모노머 물질과 다르게 보았습니다.', '');
        entry.mgmt = mk('none', '안전보건규칙 별표 12 목록의 모노머 물질과 다르게 보았습니다.', '');
        entry.specialMgmt = mk('none', '', '');
        return entry;
      }
      // 원소 마그네슘(7439-95-4) — 별표 21 제1호 나목 목록 외(CAS 없음)·혼합물 1% 미만이라
      // 원재료 함량만으로는 비해당. 다만 용접·용단재로 쓰면 고온에서 산화되어
      // 산화마그네슘(1309-48-4, 별표 21 제1호 나목) 흄과 용접 흄이 발생할 수 있다.
      // 원재료 자체를 ●로 바꾸지 않고, 법령 기준을 구분해 확인 안내를 함께 남긴다.
      if (isElementMagnesium(s.name, s.cas)) {
        entry.flags.magnesium = true;
        var mgNote = '원소 마그네슘은 별표 21 목록 외(1퍼센트 미만)이나, 용접 시 산화마그네슘(1309-48-4, 별표 21 제1호 나목) 흄·용접 흄(제3호 바목) 발생 여부를 확인하세요.';
        entry.measurement = mk('none',
          '원소 마그네슘(7439-95-4)은 별표 21 제1호 나목 목록에 없고 혼합물 1퍼센트 기준에도 미달해 원재료 함량만으로는 비해당입니다.',
          mgNote);
        entry.special = mk('none',
          '원소 마그네슘 자체는 별표 22 제2호 목록에 없습니다.',
          ctx.welding === true ? '용접 흄(별표 22 제2호 마목) 노출 업무로는 별도 판정합니다. ' + mgNote : mgNote);
        entry.mgmt = mk('none', '안전보건규칙 별표 12 목록에 없습니다.', '산화마그네슘은 별표 12 금속류(관리대상)입니다.');
        entry.specialMgmt = mk('none', '', '');
        entry.flags.unmatched = true;
        return entry;
      }
      // 유효한 CAS인데 법령 목록에 없는 물질 — 이름 대조로 다른 물질(에탄올아민 등)에 붙이지 않았음을 밝힌다
      if (lk.casNotListed) {
        entry.flags.casNotListed = true;
        entry.flags.unmatched = true;
        entry.measurement = mk('none',
          '별표 21 목록에 없는 CAS 번호(' + lk.cas + ')입니다. 유효한 CAS이므로 이름 부분일치로 다른 물질에 붙이지 않았습니다.',
          'CAS·물질명이 맞는지 확인하세요. 목록에 없는 물질이면 작업환경측정 대상이 아닙니다.');
        entry.special = mk('none', '별표 22 목록에 없는 CAS 번호(' + lk.cas + ')입니다.', '');
        entry.mgmt = mk('none', '안전보건규칙 별표 12 목록에 없는 CAS입니다.', '');
        entry.specialMgmt = mk('none', '', '');
        return entry;
      }
      entry.measurement = mk('none', '별표 21 목록에서 찾지 못했습니다(' + (s.cas ? 'CAS ' + s.cas : '이름 대조') + ').',
        lk.prefixBlocked
          ? '유효한 CAS가 없고 이름에 붙은 접두어(모노·디·트라이·이소 등)가 목록 물질과 달라 다른 물질로 보았습니다. CAS로 확인하세요.'
          : '이름 표기가 달라 못 찾았을 수 있으니 CAS로 다시 확인하세요.');
      entry.special = mk('none', '별표 22 목록에서 찾지 못했습니다.', '');
      entry.mgmt = mk('none', '안전보건규칙 별표 12 목록에 없습니다.', '');
      entry.specialMgmt = mk('none', '', '');
      entry.flags.unmatched = true;
      return entry;
    }

    entry.matched = { kind: dust ? 'dust' : 'list', name: sub.k, e: sub.e || '', group: sub.g, i: sub.i };
    entry.listName = sub.k;
    entry.group = sub.g;
    entry.itemNo = sub.i;
    if (lk.oxidizedFromIron) entry.flags.oxidizedFromIron = true;

    var row = rowInfo(laws, sub.r);

    /* ── 작측(별표 21) ─────────────────────────────── */
    entry.measurement = judgeMeasurement(sub, ctx, content, row, entry);
    /* ── 특검(별표 22) ─────────────────────────────── */
    entry.special = judgeSpecial(sub, ctx, content, row, entry);

    /* ── 관리대상·특별관리·PSM ─────────────────────── */
    if (entry.flags.oxidizedFromIron) {
      entry.mgmt = ctx.welding === true
        ? mk('ok', '별표 12 금속류(철) — 용접 시 산화철(분진·흄) 발생 가능', sub.mix || '')
        : mk('cond', '별표 12 금속류(철) — 용접·산화 공정으로 산화철(분진·흄) 발생 시 관리대상 해당 여부 확인', sub.mix || '');
    } else if (sub.mg === 1) {
      entry.mgmt = mk('ok', '별표 12 ' + (sub.mgCat || '') + (sub.mgName && sub.mgName !== sub.k ? ' — ' + sub.mgName : ''), sub.mix || '');
    } else if (sub.mg === null) {
      entry.mgmt = mk('unk', sub.mgNote || '별표 12 개별 표기 없음', '');
    } else {
      entry.mgmt = mk('none', '안전보건규칙 별표 12 목록에 없습니다.', '');
    }
    if (sub.k === '크롬 및 그 무기화합물' && ctx.welding === true) {
      entry.flags.chromiumWelding = true;
      entry.specialMgmt = mk('cond', '별표 12 특별관리물질(용접 시 6가 크롬 전환 가능)',
        '원재료는 금속·3가 크롬이나 용접 공정에서 6가 크롬이 발생하면 특별관리물질 관리(취급일지·고지·국소배기장치 등) 대상이 됩니다.');
      entry.measurement.note = (entry.measurement.note ? entry.measurement.note + ' ' : '') +
        '용접 등 고온 산화 공정에서는 금속·3가 크롬이 6가 크롬으로 전환될 수 있어, 크롬(3가·불용성)과 별도로 6가 크롬 작업환경측정 실시 여부를 공정·측정기관과 확인하세요.';
      entry.special.note = (entry.special.note ? entry.special.note + ' ' : '') +
        '용접 시 6가 크롬이 발생할 수 있어 크롬(3가 등)과 별도로 6가 크롬 특수건강진단 대상 여부도 확인하세요.';
    } else {
      entry.specialMgmt = sub.sp
        ? mk('ok', '별표 12 특별관리물질', sub.spNote || '')
        : mk('none', '', '');
    }

    var psm = lk.psm || (sub.psm ? { n: sub.psm.n, q: sub.psm.q } : null);
    if (psm) {
      entry.psm = mk('cond', '시행령 별표 13 — 규정량 ' + psm.q + ' (' + psm.n + ')',
        '하루 최대 제조·취급·저장량이 규정량 이상이면 공정안전보고서 제출 대상');
    }

    // 혼합물 기준(1%) 미달 — 유기화합물·가스는 용량, 금속·산알칼리는 중량
    if (sub.m === 1 && content.hi != null && content.unit === '%' && content.hi < 1 && sub.g !== 'dust') {
      var cap = (sub.g === 'org' || sub.g === 'gas') ? 1 : 1;
      if (content.hi < cap) {
        entry.flags.mixtureBelow = true;
        entry.measurement = mk('none',
          '함유량 ' + content.text + ' — 별표 21 혼합물 기준(' + (sub.mix || '1퍼센트 이상') + ')에 미달해 작업환경측정 대상 혼합물로 보기 어렵습니다.',
          '현장에서 별도로 그 성분을 따로 쓰는 경우에는 그 취급량으로 다시 판단하세요.');
      }
    }
    // 특검 함유량 1% 미달도 같은 취지로 조건부 하향은 하지 않고 메모만
    if (sub.s === 1 && content.hi != null && content.unit === '%' && content.hi < 1 && !entry.flags.mixtureBelow) {
      entry.flags.lowContent = true;
      entry.special.note = (entry.special.note ? entry.special.note + ' ' : '') +
        '함유량 ' + content.text + ' — 별표 22 혼합물 기준(1퍼센트) 확인 필요.';
    }
    return entry;
  }

  function judgeMeasurement(sub, ctx, content, row, entry) {
    var laws = ctx.laws;
    if (!sub.m) {
      if (sub.g === 'dust' || entry.flags.dust) {
        return mk('none', '별표 21 제3호 분진 목록에서 찾지 못했습니다.', '');
      }
      return mk('none', '별표 21 작업환경측정 대상 유해인자에 들지 않습니다.', sub.n || '');
    }

    // 분진(광물성·용접 흄 등)
    if (sub.g === 'dust') {
      entry.flags.dust = true;
      var where = entry.dustGroup ? ('(' + entry.dustGroup + ')') : '';
      if (ctx.spray === true) {
        return mk('ok', '별표 21 제3호 가목 광물성 분진' + where + ' — 분무·에어로졸 사용으로 분진이 비산합니다.',
          '분무 시에는 습기·밀폐를 이유로 한 제외가 적용되지 않습니다.');
      }
      if (FORM_LIQUIDY[ctx.form] || ctx.form === 'unknown') {
        if (ctx.abrasion === true) {
          return mk('ok', '별표 21 제3호 가목 광물성 분진' + where + ' — 경화 후 연마·절단으로 분진이 발생합니다.',
            '분진작업(별표 16 제6호·제21호 등)에 해당할 수 있습니다.');
        }
        if (ctx.wet === true) {
          return mk('excl', '시행규칙 제186조제1항제3호·안전보건규칙 별표 16 — 습기가 있는 상태의 작업은 분진작업에서 제외됩니다.', '측정은 면제되나 국소배기·보호구 의무는 남습니다.');
        }
        if (ctx.form === 'unknown') {
          if (ctx.wet === false) {
            return mk('ok', '별표 21 제3호 가목 광물성 분진' + where + ' — 건식 작업으로 분진 발생이 예상됩니다.', entry.dustGroup === '규산(석영)' ? '결정형 규산은 별표 23 제4호(첫 검진 12개월·주기 12개월)입니다.' : '');
          }
          return mk('cond', '별표 21 제3호 가목 광물성 분진' + where + ' — 성상(습식/건식)을 확인하지 못했습니다.',
            '건식/습식 작업 형태를 선택하면 바로 다시 판정합니다.');
        }
        return mk('excl', '시행규칙 제186조제1항제3호·안전보건규칙 별표 16·제606조 — ' + ctx.formLabel + ' 상태로 취급해 분진이 흩날리지 않는 경우 분진작업에서 제외됩니다.',
          '경화 후 연마·절단하거나 분말로 다시 다루면 제외가 무효가 됩니다.');
      }
      if (ctx.wet === true) {
        return mk('excl', '안전보건규칙 별표 16(습기가 있는 상태 제외)·제606조 살수·주유설비 — 분진이 흩날리지 않으면 제외됩니다.', '');
      }
      if (ctx.enclosed === true) {
        return mk('cond', '분진 발생원 밀폐·국소배기 — 노출 실태를 확인해 제외 여부를 정하세요.', '별표 16·제606조는 살수·주유설비 기준이라 밀폐만으로 자동 제외되지는 않습니다.');
      }
      return mk('ok', '별표 21 제3호 가목 광물성 분진' + where + ' — 분말·고형으로 취급해 분진 발생이 예상됩니다.', entry.dustGroup === '규산(석영)' ? '결정형 규산은 별표 23 제4호(첫 검진 12개월·주기 12개월)입니다.' : '');
    }

    // 금속류 — 노출형태 지정 물질은 형태에 따라 제외 가능
    if (entry.flags.oxidizedFromIron) {
      if (ctx.welding === true) {
        return mk('ok', '철(Fe)은 용접 시 고온 산화되어 산화철(분진·흄) 및 용접 흄으로 발생합니다(별표 21 제1호 나목 산화철 · 제3호 바목 용접 흄).',
          '실제 작업환경측정 시 용접 흄 외에 산화철 별도 측정 여부는 공정·측정기관과 확인하세요.');
      }
      if (ctx.welding === false && ctx.abrasion !== true && ctx.spray !== true) {
        return mk('excl', '시행규칙 제186조제1항 본문 — 용접·연마 등 산화철(분진·흄) 발생 공정이 없는 일반 취급은 노출 근로자가 없어 제외됩니다.',
          '용접·가열·연마 작업이 추가되면 다시 대상이 됩니다.');
      }
      return mk('cond', '원료는 금속 철(7439-89-6)이나, 용접·가열·연마 등으로 산화철(분진·흄)이 발생하면 별표 21 대상이 됩니다.',
        '상온 고형 취급으로 흄·분진이 비산하지 않으면 제외됩니다.');
    }
    var formMetal = (laws.formMetals || {})[firstCas(sub.c)];
    if (formMetal || sub.g === 'met') {
      var formNote = formMetal ? ('별표 21 노출형태 지정(' + formMetal + ')') : '별표 21 금속류';
      if (ctx.welding === true) {
        return mk('ok', formNote + ' — 용접·용단·솔더로 흄이 발생합니다.', '용접 흄은 별표 21 제3호 바목으로도 대상입니다.');
      }
      if (ctx.spray === true) {
        return mk('ok', formNote + ' — 분무로 미스트가 발생합니다.', '');
      }
      if (ctx.abrasion === true) {
        return mk('ok', formNote + ' — 연마·절단으로 분진이 발생합니다.', '');
      }
      if (ctx.welding === false && ctx.form !== 'powder') {
        return mk('excl', formNote + ' + 시행규칙 제186조제1항 본문 — 용접·분무·연마 등 분진·흄 비산 공정이 없는 일반 취급 시 제외됩니다.',
          '용접·가열·연마 공정으로 바뀌면 제외가 무효가 됩니다.');
      }
      if (ctx.form === 'powder') {
        return mk('ok', formNote + ' — 분말 상태로 취급해 분진·흄 노출이 예상됩니다.', '');
      }
      if (FORM_LIQUIDY[ctx.form] || ctx.form === 'solid') {
        return mk('excl', formNote + ' + 시행규칙 제186조제1항 본문(유해인자에 노출되는 근로자가 있는 작업장) — 액상·페이스트·고형에 고정되어 비산하지 않으면 노출 근로자가 없습니다.',
          '분무·연마·용접 등 비산·흄 발생 공정이 있으면 제외가 무효가 됩니다.');
      }
      return mk('cond', formNote + ' — 성상·사용 형태를 확인해야 합니다.', '분말·흄·미스트로 노출되면 대상입니다.');
    }

    // 유기용제·산·가스 등
    var base = '별표 21 ' + groupLabel(sub.g) + (entry.listName ? ' — ' + entry.listName : '');
    var note = '';
    if (row && sub.s) note = '특수건강진단 대상 물질 — 배치전 실시, 첫 검진 ' + row.first + ', 주기 ' + row.cycle + ' (별표 23)';
    return mk('ok', base, note);
  }

  function groupLabel(g) {
    return ({ org: '제1호 가목 유기화합물', met: '제1호 나목 금속류', acid: '제1호 다목 산·알칼리류',
      gas: '제1호 라목 가스 상태 물질류', perm: '제1호 마목 허가 대상 유해물질', dust: '제3호 분진',
      phys: '제2호 물리적 인자', night: '야간작업', oil: '제1호 바목 금속가공유' })[g] || '목록 물질';
  }

  function judgeSpecial(sub, ctx, content, row, entry) {
    var laws = ctx.laws;
    if (!sub.s) {
      return mk('none', '별표 22 특수건강진단 대상 유해인자에 들지 않습니다.', '');
    }
    var cycle = row ? ('배치전 실시 · 첫 검진 ' + row.first + ' · 주기 ' + row.cycle + ' (별표 23)') : '';
    // 특검에는 별표 16(분진작업 제외) 같은 면제 규정이 없다. 노출 업무 여부로만 본다.
    if (sub.g === 'dust') {
      entry.flags.dust = true;
      if (ctx.spray === true) return mk('ok', '별표 22 제2호 나목 광물성 분진 — 분무로 분진에 노출됩니다.', cycle);
      if (FORM_LIQUIDY[ctx.form] && ctx.abrasion !== true) {
        return mk('excl', '별표 22는 "유해인자에 노출되는 업무에 종사하는 근로자"가 대상입니다(제201조·제202조). ' + ctx.formLabel + ' 상태로 분진 노출 업무가 없으면 대상이 아닙니다.',
          '작업환경측정의 분진작업 면제(별표 16)와 근거가 다르니, 노출 업무가 있는지를 기준으로 판단하세요.');
      }
      if (ctx.wet === true) return mk('cond', '습식 작업으로 분진 노출이 적더라도 특검에는 별표 16 같은 면제 규정이 없습니다.', '노출 업무 여부와 건강진단 필요성을 담당자·측정기관과 확인하세요.');
      if (ctx.form === 'unknown') {
        if (ctx.wet === false) return mk('ok', '별표 22 제2호 나목 광물성 분진 — 건식 작업으로 분진 노출 업무가 예상됩니다.', cycle);
        return mk('cond', '별표 22 제2호 나목 광물성 분진 — 성상(습식/건식)·노출 업무 확인 필요.', cycle);
      }
      return mk('ok', '별표 22 제2호 나목 광물성 분진 — 분진 노출 업무가 예상됩니다.', cycle);
    }
    if (entry.flags.oxidizedFromIron) {
      if (ctx.welding === true) {
        return mk('ok', '별표 22 제2호 나목·마목 — 용접 시 산화철(분진·흄) 및 용접 흄 노출 업무입니다.', cycle);
      }
      if (ctx.welding === false && ctx.abrasion !== true && ctx.spray !== true) {
        return mk('excl', '별표 22는 노출 업무 종사 근로자가 대상입니다(제201조·제202조). 용접·산화 공정이 없으면 대상이 아닙니다.', '');
      }
      return mk('cond', '원료는 금속 철(7439-89-6)이나, 용접·산화 공정으로 산화철 분진·흄 노출 시 별표 22 대상입니다.', cycle);
    }
    if (sub.g === 'met') {
      var formMetal = (laws.formMetals || {})[firstCas(sub.c)];
      if (ctx.welding === true) return mk('ok', '별표 22 제2호 나목 금속류 — 용접·흄 노출 업무입니다.', cycle);
      if (ctx.welding === false && ctx.abrasion !== true && ctx.spray !== true && ctx.form !== 'powder') {
        return mk('excl', '별표 22는 노출 업무 종사 근로자가 대상입니다(제201조·제202조). 용접·분진·흄 비산 공정이 없으면 대상이 아닙니다.', '');
      }
      if (FORM_LIQUIDY[ctx.form] && ctx.abrasion !== true && ctx.spray !== true) {
        return mk('excl', '별표 22는 노출 업무 종사 근로자가 대상입니다(제201조·제202조). ' + ctx.formLabel + '에 고정되어 흄·분진 노출 업무가 없으면 대상이 아닙니다.',
          formMetal ? '별표 21의 노출형태 지정(' + formMetal + ')과 같은 취지로 보았습니다.' : '');
      }
      if (ctx.form === 'unknown') return mk('cond', '별표 22 제2호 나목 금속류 — 노출 형태 확인 필요.', cycle);
      return mk('ok', '별표 22 제2호 나목 금속류 — 분진·흄 노출 업무가 예상됩니다.', cycle);
    }
    return mk('ok', '별표 22 ' + groupLabel(sub.g) + (entry.listName ? ' — ' + entry.listName : '') + (cycle ? ' · ' + cycle : ''), '');
  }

  /* ── 제품 요약 ─────────────────────────────────────────── */
  function summarize(all, ctx) {
    function pick(field) {
      var worst = 'none', names = [], counts = { ok: 0, cond: 0, excl: 0, unk: 0, none: 0 };
      for (var i = 0; i < all.length; i++) {
        var j = all[i][field];
        if (!j) continue;
        counts[j.level] = (counts[j.level] || 0) + 1;
        if (RANK[j.level] > RANK[worst]) worst = j.level;
        if (j.level === 'ok' || j.level === 'cond') names.push((all[i].name || all[i].listName) + '(' + j.glyph + ')');
      }
      return { level: worst, glyph: LEVELS[worst].glyph, label: LEVELS[worst].label, counts: counts, names: uniq(names) };
    }
    var meas = pick('measurement'), spec = pick('special');
    var psm = [], mgmt = [];
    for (var i = 0; i < all.length; i++) {
      if (all[i].psm && all[i].psm.level !== 'none') psm.push(all[i].name + ' — 규정량 ' + all[i].psm.basis.replace(/^.*규정량 /, ''));
      if (all[i].mgmt && all[i].mgmt.level === 'ok') mgmt.push(all[i].name);
    }
    var measText = {
      ok: '작업환경측정 대상입니다(별표 21). 최초 30일 이내, 이후 반기 1회 이상 — 노출기준 초과 시 3개월, 조건 충족 시 연 1회.',
      cond: '작업환경측정 대상 여부가 조건에 따라 달라집니다. 「취급 방식」에서 사용 형태를 확인하세요.',
      excl: '지금 확인된 사용 형태에서는 작업환경측정 대상에서 제외할 수 있습니다(근거를 성분별로 확인).',
      unk: '성분이 공개되지 않아 판정할 수 없습니다. 공급자에게 성분 공개를 요청하세요.',
      none: '구성성분 중 별표 21 대상 물질이 없습니다.'
    }[meas.level];
    var specText = {
      ok: '특수건강진단 대상입니다(별표 22). 배치전 건강진단 후 별표 23 시기·주기로 실시합니다.',
      cond: '특수건강진단 대상 여부가 조건에 따라 달라집니다. 「취급 방식」을 확인하세요.',
      excl: '지금 확인된 사용 형태에서는 특수건강진단 대상 업무가 아닌 것으로 보입니다.',
      unk: '성분 미공개로 판정할 수 없습니다.',
      none: '구성성분 중 별표 22 대상 물질이 없습니다.'
    }[spec.level];
    // 밀폐·국소배기 체크가 판정에 반영됐으면 요약 카드에도 근거를 같이 보여 준다
    var encM = false, encS = false;
    for (var k = 0; k < all.length; k++) {
      if (!all[k] || !all[k].flags) continue;
      if (all[k].flags.enclosedMeas) encM = true;
      if (all[k].flags.enclosedSpec) encS = true;
    }
    if (encM) measText += ' ' + ENCLOSED_NOTE;
    if (encS) specText += ' ' + ENCLOSED_NOTE;
    return {
      measurement: { level: meas.level, glyph: meas.glyph, label: meas.label, counts: meas.counts, items: meas.names, text: measText },
      special: { level: spec.level, glyph: spec.glyph, label: spec.label, counts: spec.counts, items: spec.names, text: specText },
      mgmt: uniq(mgmt), psm: uniq(psm)
    };
  }

  /* ── 질문 칩 ───────────────────────────────────────────── */
  function buildChips(all, ctx) {
    var laws = ctx.laws, defs = laws.chips || [], out = [];
    var hasDust = false, hasMetal = false, hasPowder = false, hasPaste = false, anyListed = false;
    var hasTarget = false;
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (e.flags && e.flags.dust) hasDust = true;
      if (e.group === 'met') hasMetal = true;
      if (e.group === 'powder') hasPowder = true;
      if (e.matched) anyListed = true;
      if (e.matched || e.kind) hasTarget = true;
    }
    if (ctx.form === 'powder') hasPowder = true;
    if (ctx.form === 'paste' || ctx.form === 'solid') hasPaste = true;
    // 법령 목록에 걸린 대상 물질(분진·금속·금속가공유·용접 흄)이 하나도 없으면 취급 방식을 물을 이유가 없다 → 블록 자체를 숨긴다
    // (아르곤 가스·아연 미등재 분말 등 비대상 제품에 절삭·연삭·용접 칩이 다 뜨던 문제)
    if (!hasTarget) return [];
    var oily = !!ctx.oily;
    for (var d = 0; d < defs.length; d++) {
      var c = defs[d], show = false;
      if (c.id === 'spray') show = hasDust || hasMetal || hasPowder || oily;
      else if (c.id === 'postCureAbrasion') show = hasDust || hasMetal || hasPaste;
      else if (c.id === 'wetWork') show = hasDust || hasPowder;
      // 밀폐·국소배기는 분진·금속만이 아니라 유기화합물·산알칼리·가스에도 적용된다(판정이 조건부로 내려간다)
      else if (c.id === 'enclosed') show = true;
      else if (c.id === 'metalCutting') show = ctx.usageIds.indexOf('metalworking') > -1 || ctx.usageIds.indexOf('hydraulic') > -1 || hasMetal || oily;
      else if (c.id === 'welding') show = hasMetal || ctx.usageIds.indexOf('welding') > -1;
      else if (c.id === 'hydraulicOnly') show = ctx.usageIds.indexOf('hydraulic') > -1 || oily;
      if (!show) continue;
      var v = ctx.ans[c.id];
      out.push({ id: c.id, label: c.label, hint: c.hint || '', state: v === true ? 'yes' : (v === false ? 'no' : 'unknown') });
    }
    return out;
  }

  return {
    VERSION: VERSION,
    LEVELS: LEVELS,
    use: use,
    judge: judge,
    casCheck: casCheck,
    cleanField: cleanField,
    parseContent: parseContent,
    extractSections: extractSections,
    parseComposition: parseComposition,
    classifyForm: classifyForm,
    classifyUsage: classifyUsage,
    SECTION_TITLES: SECTION_TITLES
  };
});
