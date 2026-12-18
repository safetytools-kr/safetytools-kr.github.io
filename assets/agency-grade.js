/*
 * assets/agency-grade.js — 민간재해예방기관 평가등급 조회 페이지의 핵심 로직
 *   - data/agency-grade.json (고용노동부 사전정보공표 6회분 파싱, 3,990건)을 읽어
 *     분야·지역·등급 필터, 지역별 분포 집계, 전년 대비 등급 변화 배지, 투표(👍/👎) 클라이언트를 제공한다.
 *   - DOM 과 무관한 순수 함수는 window.AgencyGrade 로 노출 (tests/agency-grade.test.js 에서 검사).
 */
(function (global) {
  'use strict';

  var AG = {};

  /* 등급 코드(데이터의 g 값): 0 S · 1 A · 2 B · 3 C · 4 D · 5 평가면제 · 6 평가제외 */
  AG.GRADES = ['S', 'A', 'B', 'C', 'D', '평가면제', '평가제외'];
  AG.NOTES = ['', '실적없음', '평가거부', '2년연속S'];
  /* 정렬 순위: 평가면제 → S → A → B → C → D → 평가제외 */
  AG.RANK = [1, 2, 3, 4, 5, 0, 6];
  AG.MIN_SHOW = 5;          /* 👍+👎 합계가 이 값 이상일 때만 숫자를 보여 준다 */
  AG.MIN_RATE_SAMPLE = 5;   /* 우수 비율은 등급 있는 기관이 이 수 이상일 때만 표시 */
  AG.API_ACTION = 'agencyVotes';
  AG.API_VOTE_TYPE = 'agencyVote';

  /* 분야별 쉬운 설명 — 초임 안전·보건관리자 눈높이.
     what: 무슨 일을 하는 곳인지 / when: 이럴 때 찾아요 / link: 이어지는 세이프티툴즈 도구 */
  AG.FIELDS = [
    { name: '안전관리전문기관', code: 'SAFE', emoji: '🦺', group: 'entrust',
      what: '안전관리자 업무를 대신 맡아 주는 기관이에요. 사업장을 정기 점검하고 위험성평가·안전교육·재해 원인조사 등을 보좌합니다.',
      when: '상시근로자 300명 미만(건설업 제외) 사업장에서 안전관리자를 위탁할 때',
      link: '/appointment', linkText: '위탁 가능 여부 확인(선임 진단)' },
    { name: '보건관리전문기관', code: 'HLTH', emoji: '🩺', group: 'entrust',
      what: '보건관리자 업무를 대신 맡아 주는 기관이에요. 근로자 건강상담·보건교육·작업환경 개선을 보좌합니다.',
      when: '상시근로자 300명 미만 사업장 등에서 보건관리자를 위탁할 때',
      link: '/appointment', linkText: '위탁 가능 여부 확인(선임 진단)' },
    { name: '건설재해예방전문지도기관', code: 'CONS', emoji: '🏗️', group: 'entrust',
      what: '공사 중인 건설현장을 방문해 유해·위험요인을 지도하는 기관이에요(기술지도).',
      when: '기술지도계약을 맺어야 하는 일정 규모 이상의 건설공사일 때',
      link: '/appointment', linkText: '선임 진단에서 건설업 기준 보기' },
    { name: '안전보건진단기관', code: 'DIAG', emoji: '🔎', group: 'check',
      what: '사업장의 안전보건 상태를 종합진단·안전진단·건설진단·보건진단으로 살펴보는 기관이에요.',
      when: '진단 명령을 받았거나 사업장 진단이 필요할 때', link: '', linkText: '' },
    { name: '특수건강진단기관', code: 'SPEC', emoji: '🩸', group: 'measure',
      what: '소음·분진·화학물질 등 유해인자에 노출되는 근로자의 특수건강진단을 하는 의료기관이에요.',
      when: '특수건강진단 대상 근로자의 정기 검진',
      link: '/hazard-cycle', linkText: '검진 주기 확인(작측·특검 주기)' },
    { name: '야간작업특수건강진단기관', code: 'NITE', emoji: '🌙', group: 'measure',
      what: '야간작업(교대근무 등)에 한해 특수건강진단을 하는 기관이에요. 일반 특수건강진단기관과 따로 평가합니다.',
      when: '야간작업 종사자의 특수건강진단', link: '', linkText: '' },
    { name: '근로자안전보건교육기관', code: 'EDUC', emoji: '🎓', group: 'edu',
      what: '사업주가 해야 할 근로자 안전보건교육(정기·채용 시·작업내용 변경 시 등)을 대신 실시하는 등록 교육기관이에요.',
      when: '근로자 정기교육 등을 외부에 위탁할 때',
      link: '/education-type', linkText: '교육일지 구분 확인' },
    { name: '직무교육기관', code: 'DUTY', emoji: '👔', group: 'edu',
      what: '안전보건관리책임자·안전관리자·보건관리자·관리감독자 등이 받는 신규·보수 직무교육을 실시하는 기관이에요.',
      when: '선임된 관리자가 직무교육을 받을 때 (초임자 본인!)',
      link: '/appointment', linkText: '선임 진단에서 직무교육 확인' },
    { name: '건설업기초안전보건교육기관', code: 'CBSC', emoji: '👷', group: 'edu',
      what: '건설업 신규 근로자가 현장 투입 전 받는 기초안전보건교육(4시간)을 실시하는 기관이에요.',
      when: '건설현장에 새로 들어온 근로자를 교육할 때', link: '', linkText: '' },
    { name: '안전인증기관', code: 'CERT', emoji: '🏷️', group: 'check',
      what: '프레스·크레인·압력용기·보호구 등 안전인증대상 제품을 심사·인증하는 기관이에요.',
      when: '주로 제조·수입사가 인증받을 때 — 사용자는 구매 시 인증 여부를 확인',
      link: '/inspection', linkText: '안전인증·검사 대상 확인' },
    { name: '안전검사기관', code: 'INSP', emoji: '🛠️', group: 'check',
      what: '크레인·리프트·압력용기 등 검사대상 기계를 주기적으로 검사하는 기관이에요.',
      when: '우리 사업장 설비의 정기 안전검사',
      link: '/inspection', linkText: '검사 주기·마감일 확인' },
    { name: '자율안전검사기관', code: 'SELF', emoji: '📋', group: 'check',
      what: '자율안전검사 프로그램을 인정받은 사업장의 기계 검사를 대신하는 기관이에요.',
      when: '자율검사프로그램으로 검사를 받을 때',
      link: '/inspection', linkText: '안전검사 주기 확인' },
    { name: '작업환경측정기관', code: 'MEAS', emoji: '🌡️', group: 'measure',
      what: '소음·분진·화학물질 등 유해인자의 작업환경 농도를 측정·평가하는 기관이에요.',
      when: '법정 작업환경측정(반기 1회 이상 등)을 맡길 때',
      link: '/hazard-cycle', linkText: '측정 주기 확인(작측·특검 주기)' },
    { name: '석면조사기관', code: 'ASBS', emoji: '🧱', group: 'check',
      what: '건축물·설비를 철거·해체하기 전에 석면 함유 여부를 조사하는 기관이에요.',
      when: '석면조사 대상 건축물의 철거·리모델링 전', link: '', linkText: '' }
  ];

  AG.GROUPS = [
    { id: 'entrust', title: '맡기기 — 위탁', desc: '관리 업무를 대신 맡길 때' },
    { id: 'edu', title: '교육', desc: '교육을 위탁하거나 내가 받을 때' },
    { id: 'measure', title: '측정·검진', desc: '작업환경측정·건강진단' },
    { id: 'check', title: '검사·진단', desc: '기계 검사·인증·진단·석면조사' }
  ];

  /* 등급 해석 — 초임자 눈높이 */
  AG.GRADE_TEXT = [
    { key: '평가면제', code: 5, color: 'gm', title: '평가면제(2년 연속 S)',
      text: '직전 2년 연속 S등급을 받아 이번 평가를 면제받은 기관이에요. 이번 점수는 없지만, 최상위 등급을 이어 온 곳입니다.' },
    { key: 'S', code: 0, color: 'gs', title: 'S — 매우 우수',
      text: '최고 등급. 평가 점수 구간 1,000점 만점에 900점 이상(최근 공표 기준).' },
    { key: 'A', code: 1, color: 'ga', title: 'A — 우수', text: '800점 이상 900점 미만.' },
    { key: 'B', code: 2, color: 'gb', title: 'B — 보통', text: '700점 이상 800점 미만.' },
    { key: 'C', code: 3, color: 'gc', title: 'C — 미흡', text: '600점 이상 700점 미만.' },
    { key: 'D', code: 4, color: 'gd', title: 'D — 불량', text: '600점 미만. 부실기관으로 보며 점검 대상이 됩니다.' },
    { key: '평가제외', code: 6, color: 'gx', title: '평가제외 (실적없음·평가거부 등)',
      text: '평가할 실적이 없거나 평가를 거부해 등급이 없는 기관이에요. 등급이 낮다는 뜻이 아니니 사유를 원문에서 확인하세요.' }
  ];

  AG.GRADE_SHORT = ['S', 'A', 'B', 'C', 'D', '평가면제', '평가제외'];

  /* ---------- 행 디코딩 ---------- */
  AG.decode = function (data) {
    var meta = data.meta;
    var rows = data.rows.map(function (r, i) {
      var rd = meta.rounds[r[0]];
      return {
        idx: i, rd: r[0], y: rd.y, rdLabel: rd.label, rdUrl: rd.url, rdDate: rd.date,
        fi: r[1], f: meta.fields[r[1]], name: r[2], g: r[3], nt: r[4], sub: r[5] || '',
        court: meta.courts[r[6]] || '', sdi: r[7], sd: meta.sidos[r[7]],
        sgi: r[8], sg: r[8] >= 0 ? meta.sigungus[r[8]] : '',
        addr: r[9], phone: r[10], prev: r[11], next: r[12], id: r[13]
      };
    });
    return { meta: meta, rows: rows };
  };

  AG.isGood = function (g) { return g === 5 || g === 0 || g === 1; };
  AG.isExcluded = function (g) { return g === 6; };
  AG.isTop = function (g) { return g === 5 || g === 0; };

  /* 등급 표기 — 예: 'S', 'D (실적없음)', '평가면제(2년연속S)', '평가제외(실적없음)' */
  AG.gradeLabel = function (g, nt) {
    var note = nt ? AG.NOTES[nt] : '';
    if (g === 5) return '평가면제';
    if (g === 6) return '평가제외' + (note ? ' (' + note + ')' : '');
    return AG.GRADE_SHORT[g] + (note ? ' (' + note + ')' : '');
  };

  /* 등급 코드 → 짧은 배지 글자 */
  AG.badgeText = function (g) {
    if (g === 5) return '면제';
    if (g === 6) return '제외';
    return AG.GRADE_SHORT[g];
  };

  /* ---------- 전년(이전 공표) 대비 등급 변화 ----------
     면제와 S는 같은 최상위 단계로 본다(S→면제 = 최상위 유지). 평가제외가 끼면 화살표 없음. */
  AG.trend = function (cur, prev) {
    if (prev == null || prev < 0) return null;
    function lv(g) { if (g === 6) return null; return (g === 5 || g === 0) ? 0 : g; }
    var a = lv(prev), b = lv(cur);
    if (a === null || b === null) return null;
    if (a === 0 && b === 0) return { dir: 0, text: '최상위 유지', kind: 'top' };
    if (b < a) return { dir: 1, text: '상승', kind: 'up' };
    if (b > a) return { dir: -1, text: '하락', kind: 'down' };
    return { dir: 0, text: '유지', kind: 'same' };
  };

  /* ---------- 검색어 정규화 ---------- */
  AG.norm = function (s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/\(주\)|\(유\)|\(사\)|\(재\)|\(합\)|㈜|㈔|（주）|㈹/g, '')
      .replace(/주식회사|유한회사|유한책임회사/g, '')
      .replace(/[\s\u00a0()\[\]{}<>（）·,.\-_\/\\'"]/g, '');
  };
  AG.matchKeyword = function (r, nq) {
    if (!nq) return true;
    var hay = AG.norm(r.name + ' ' + r.addr + ' ' + r.sub + ' ' + r.sd + ' ' + r.sg + ' ' + r.f);
    return hay.indexOf(nq) >= 0;
  };

  /* ---------- 필터 ----------
     st: { fi(필드 인덱스|null), y(연도|null), sd, sg, g('all'|'good'|등급코드 문자열), q } */
  AG.filter = function (rows, st) {
    var nq = AG.norm(st.q || '');
    var gm = st.g == null ? 'all' : String(st.g);
    return rows.filter(function (r) {
      if (st.fi != null && st.fi >= 0 && r.fi !== st.fi) return false;
      if (st.y && r.y !== st.y) return false;
      if (st.sd && r.sd !== st.sd) return false;
      if (st.sg && r.sg !== st.sg) return false;
      if (gm === 'good') { if (!AG.isGood(r.g)) return false; }
      else if (gm !== 'all' && gm !== '') {
        if (r.g !== Number(gm)) return false;
      }
      if (nq && !AG.matchKeyword(r, nq)) return false;
      return true;
    });
  };

  /* 기본 정렬: 평가면제 → S → A → B → C → D → 제외, 같은 등급이면 가나다 */
  AG.sortDefault = function (list) {
    return list.slice().sort(function (a, b) {
      var ra = AG.RANK[a.g], rb = AG.RANK[b.g];
      if (ra !== rb) return ra - rb;
      var c = a.name.localeCompare(b.name, 'ko');
      if (c !== 0) return c;
      return a.idx - b.idx;
    });
  };

  /* ---------- 요약 ---------- */
  AG.summary = function (list) {
    var s = { total: list.length, graded: 0, excluded: 0, good: 0, counts: [0, 0, 0, 0, 0, 0, 0] };
    list.forEach(function (r) {
      s.counts[r.g]++;
      if (r.g === 6) s.excluded++; else { s.graded++; if (AG.isGood(r.g)) s.good++; }
    });
    s.goodRate = s.graded >= AG.MIN_RATE_SAMPLE ? s.good / s.graded : null;
    return s;
  };

  /* ---------- 지역별 분포 ----------
     keyName: 'sd' | 'sg' | 'court'
     반환: [{key, total, graded, excluded, good, goodRate, counts:[7]}] — 기관 수 내림차순 */
  AG.distribution = function (list, keyName) {
    var map = {}, keys = [];
    list.forEach(function (r) {
      var k = r[keyName] || '';
      if (!map[k]) {
        map[k] = { key: k, total: 0, graded: 0, excluded: 0, good: 0, counts: [0, 0, 0, 0, 0, 0, 0] };
        keys.push(k);
      }
      var d = map[k];
      d.total++; d.counts[r.g]++;
      if (r.g === 6) d.excluded++; else { d.graded++; if (AG.isGood(r.g)) d.good++; }
    });
    var out = keys.map(function (k) {
      var d = map[k];
      d.goodRate = d.graded >= AG.MIN_RATE_SAMPLE ? d.good / d.graded : null;
      return d;
    });
    out.sort(function (a, b) {
      return (b.total - a.total) || a.key.localeCompare(b.key, 'ko');
    });
    return out;
  };

  /* ---------- 연도 목록 ----------
     분야별로 공표가 있는 연도만 내려 준다: [{y, roundIdx, label}] */
  AG.yearsOfField = function (meta, rows, fi) {
    var seen = {}, out = [];
    rows.forEach(function (r) {
      if (r.fi !== fi) return;
      if (seen[r.y]) return;
      seen[r.y] = 1;
      out.push({ y: r.y, rd: r.rd, label: r.rdLabel });
    });
    out.sort(function (a, b) { return b.y - a.y; });
    return out;
  };

  AG.fieldIndexByName = function (meta, name) {
    for (var i = 0; i < meta.fields.length; i++) if (meta.fields[i] === name) return i;
    return -1;
  };
  AG.fieldMeta = function (name) {
    for (var i = 0; i < AG.FIELDS.length; i++) if (AG.FIELDS[i].name === name) return AG.FIELDS[i];
    return null;
  };

  /* ---------- URL 상태 (?f=분야명&y=2026&sd=충청남도&sg=천안시&g=good&q=키워드) ---------- */
  AG.parseQuery = function (search) {
    var st = { f: '', y: null, sd: '', sg: '', g: 'all', q: '' };
    var s = String(search || '').replace(/^\?/, '');
    if (!s) return st;
    s.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i < 0) return;
      var k = kv.slice(0, i), v = kv.slice(i + 1);
      try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) {}
      if (k === 'f') st.f = v;
      else if (k === 'y') st.y = Number(v) || null;
      else if (k === 'sd') st.sd = v;
      else if (k === 'sg') st.sg = v;
      else if (k === 'g') st.g = v || 'all';
      else if (k === 'q') st.q = v;
    });
    return st;
  };

  AG.buildQuery = function (st) {
    var parts = [];
    if (st.f) parts.push('f=' + encodeURIComponent(st.f));
    if (st.y) parts.push('y=' + st.y);
    if (st.sd) parts.push('sd=' + encodeURIComponent(st.sd));
    if (st.sg) parts.push('sg=' + encodeURIComponent(st.sg));
    if (st.g && st.g !== 'all') parts.push('g=' + encodeURIComponent(st.g));
    if (st.q) parts.push('q=' + encodeURIComponent(st.q));
    return parts.length ? '?' + parts.join('&') : '';
  };

  /* ---------- 투표(👍/👎) 클라이언트 ----------
     GET  {API}?action=agencyVotes        → { ok:true, minShow, c:{ id:[up,down] } }
     POST {API}  { type:'agencyVote', id, vote: 1|-1|0, cid, ts, hp }
                                          → { ok:true, id, mine, up, down, shown } */
  AG.cid = function () {
    try {
      var k = 'st_ag_cid', v = global.localStorage && global.localStorage.getItem(k);
      if (v && /^[0-9a-f]{16,40}$/.test(v)) return v;
      var a = new Uint8Array(12);
      (global.crypto || global.msCrypto).getRandomValues(a);
      v = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      if (global.localStorage) global.localStorage.setItem(k, v);
      return v;
    } catch (e) { return 'anon' + Date.now().toString(16); }
  };

  AG.voteApi = function (apiBase) {
    var base = apiBase || '';
    var getUrl = base + '?action=' + AG.API_ACTION + '&t=' + Date.now();
    function req(url, body) {
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
      var opts = { signal: ctrl ? ctrl.signal : undefined, cache: 'no-store' };
      if (body) {
        opts.method = 'POST';
        opts.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
        opts.body = JSON.stringify(body);
      }
      return fetch(url, opts).then(function (r) { return r.json(); })
        .finally(function () { if (timer) clearTimeout(timer); });
    }
    return {
      fetchAll: function () { return req(getUrl); },
      vote: function (id, vote, cid, ts) { return req(base, { type: AG.API_VOTE_TYPE, id: id, vote: vote, cid: cid, ts: ts, hp: '' }); }
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = AG;
  global.AgencyGrade = AG;
})(typeof window !== 'undefined' ? window : globalThis);
