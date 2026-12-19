/*
 * assets/agency-grade.js + data/agency-grade.json 단위 테스트
 *   python3 work/agency-eval/run-tests.py
 *
 * 고용노동부 사전정보공표 PDF 6회분(2024~2026, 3,990건)을 파싱한 데이터와
 * 필터·지역 분포·전년 대비 추이·연도별 공표 등급 추이(기관 ID) 로직을 검사한다.
 */
(function (g) {
  'use strict';
  if (!g.AgencyGrade && typeof require === 'function') require('../assets/agency-grade.js');
  var AG = g.AgencyGrade;
  var results = [];
  function ok(name, cond) { if (!cond) throw new Error(name); }

  function t(name, fn) {
    var d = { name: name, ok: true, detail: [] };
    try { fn(d); } catch (e) { d.ok = false; d.detail.push(String(e && e.message || e)); }
    results.push(d);
  }

  var data = g.AG_DATA || null;
  var dec = data ? AG.decode(data) : null;
  var rows = dec ? dec.rows : [];
  var meta = dec ? dec.meta : null;

  t('01 데이터: 3,990건, 6회 공표', function () {
    ok('rows', rows.length === 3990);
    ok('rounds', meta.rounds.length === 6);
    var sum = meta.rounds.reduce(function (a, r) { return a + r.total; }, 0);
    ok('round totals sum', sum === 3990);
  });

  t('02 회차별 건수가 공표 총계와 일치', function () {
    var c = {};
    rows.forEach(function (r) { c[r.rdLabel] = (c[r.rdLabel] || 0) + 1; });
    meta.rounds.forEach(function (r) {
      ok(r.label + ':' + c[r.label] + '/' + r.total, c[r.label] === r.total);
    });
  });

  t('03 등급 코드 분포 합 = 전체', function () {
    var s = AG.summary(rows);
    ok('total', s.total === 3990);
    var sum = s.counts.reduce(function (a, b) { return a + b; }, 0);
    ok('counts sum', sum === 3990);
    ok('graded+excluded', s.graded + s.excluded === 3990);
    ok('S 383', s.counts[0] === 383);
    ok('평가면제 44', s.counts[5] === 44);
    ok('평가제외 33', s.counts[6] === 33);
  });

  t('04 2026년 11개 분야 1,386곳', function () {
    var l = AG.filter(rows, { fi: null, y: 2026, sd: '', sg: '', g: 'all', q: '' });
    ok('2026 total', l.length === 1386);
    var s = AG.summary(l);
    ok('S 92', s.counts[0] === 92);
    ok('A 400', s.counts[1] === 400);
    ok('B 475', s.counts[2] === 475);
    ok('C 250', s.counts[3] === 250);
    ok('D 158', s.counts[4] === 158);
    ok('면제 11', s.counts[5] === 11);
  });

  t('05 분야 필터 — 안전관리전문기관 2026 236곳', function () {
    var fi = AG.fieldIndexByName(meta, '안전관리전문기관');
    ok('fi', fi === 0);
    var l = AG.filter(rows, { fi: fi, y: 2026, sd: '', sg: '', g: 'all', q: '' });
    ok('236', l.length === 236);
  });

  t('06 연도별 분야 존재: 작업환경측정기관은 2024·2026만', function () {
    var fi = AG.fieldIndexByName(meta, '작업환경측정기관');
    var ys = AG.yearsOfField(meta, rows, fi).map(function (x) { return x.y; });
    ok('years', ys.join(',') === '2026,2024');
    var fi2 = AG.fieldIndexByName(meta, '특수건강진단기관');
    ok('특검 2025만', AG.yearsOfField(meta, rows, fi2).map(function (x) { return x.y; }).join(',') === '2025');
  });

  t('07 등급 필터: 우수만 = 면제·S·A', function () {
    var fi = AG.fieldIndexByName(meta, '안전관리전문기관');
    var all = AG.filter(rows, { fi: fi, y: 2026 });
    var good = AG.filter(rows, { fi: fi, y: 2026, g: 'good' });
    ok('good >0', good.length > 0 && good.length < all.length);
    good.forEach(function (r) { ok('good only', AG.isGood(r.g)); });
    var goodSum = AG.summary(all).counts[5] + AG.summary(all).counts[0] + AG.summary(all).counts[1];
    ok('good count', good.length === goodSum);
  });

  t('08 지역 필터: 충청남도 천안시 (2026 안전관리전문기관 5곳)', function () {
    var fi = AG.fieldIndexByName(meta, '안전관리전문기관');
    var l = AG.filter(rows, { fi: fi, y: 2026, sd: '충청남도', sg: '천안시' });
    ok('천안 5곳', l.length === 5);
    l.forEach(function (r) { ok('천안', r.sd === '충청남도' && r.sg === '천안시'); });
  });

  t('09 키워드 검색 — (주)/주식회사·공백 무시', function () {
    var a = AG.norm('(주)한국 안전');
    var b = AG.norm('한국안전');
    ok('norm equal', a === b);
    var l = AG.filter(rows, { fi: 0, y: 2026, q: '한국안전' });
    ok('검색 결과 있음', l.length > 0);
    l.forEach(function (r) { ok('hit', AG.norm(r.name + r.addr).indexOf('한국안전') >= 0); });
  });

  t('10 지역별 분포: 시도 합 = 전체', function () {
    var l = AG.filter(rows, { fi: 0, y: 2026 });
    var d = AG.distribution(l, 'sd');
    var sum = d.reduce(function (a, x) { return a + x.total; }, 0);
    ok('sum', sum === l.length);
    ok('경기도 1위', d[0].key === '경기도');
    ok('2026 시도 16개(광주·전남은 전남광주통합특별시)', d.length === 16);
    d.forEach(function (x) {
      ok('graded+excluded', x.graded + x.excluded === x.total);
      if (x.graded < 5) ok('rate null', x.goodRate === null);
      else ok('rate ok', Math.abs(x.goodRate - x.good / x.graded) < 1e-9);
    });
  });

  t('11 지역별 분포: 시군구·지방청', function () {
    var l = AG.filter(rows, { fi: 0, y: 2026, sd: '충청남도' });
    var sg = AG.distribution(l, 'sg');
    ok('시군구 존재', sg.length >= 3);
    ok('천안시 포함', sg.some(function (x) { return x.key === '천안시'; }));
    var ct = AG.distribution(rows.filter(function (r) { return r.y === 2026; }), 'court');
    ok('지방청 7개', ct.length === 7);
    ok('경기청 340', ct.some(function (x) { return x.key === '경기' && x.total === 340; }));
  });

  t('12 전년 대비 배지: 면제와 S는 같은 최상위', function () {
    var a = AG.trend(0, 1);   /* A → S = 상승 */
    ok('A→S 상승', a && a.dir === 1);
    var b = AG.trend(5, 0);   /* S → 면제 */
    ok('S→면제 최상위 유지', b && b.dir === 0 && b.kind === 'top');
    var c = AG.trend(0, 5);   /* 면제 → S */
    ok('면제→S 최상위 유지', c && c.kind === 'top');
    var d = AG.trend(2, 0);   /* S → B = 하락 */
    ok('S→B 하락', d && d.dir === -1);
    ok('평가제외는 화살표 없음', AG.trend(6, 0) === null && AG.trend(0, 6) === null);
    ok('이전 공표 없음', AG.trend(0, -1) === null);
  });

  t('13 매칭된 전년 대비 쌍이 존재(2025→2026 987쌍)', function () {
    var matched = rows.filter(function (r) { return r.y === 2026 && r.prev >= 0; });
    ok('987', matched.length === 987);
    var m2 = rows.filter(function (r) { return r.y === 2025 && r.prev >= 0; });
    ok('2024→2025 735', m2.length === 735);
    /* 2026 작업환경측정기관은 2025 공표가 없어 2024와 비교 */
    var fi = AG.fieldIndexByName(meta, '작업환경측정기관');
    var l = rows.filter(function (r) { return r.y === 2026 && r.fi === fi; });
    ok('작측 2026 prev >=0', l.every(function (r) { return r.prev >= 0 || r.prev === -1; }));
    ok('작측 매칭 있음', l.some(function (r) { return r.prev >= 0; }));
  });

  t('14 기관 ID: 형식·연도 내 유일·연도 간 안정', function () {
    var re = /^[A-Z]{4}-[0-9a-f]{8}$/;
    var seen = {};
    rows.forEach(function (r) {
      ok('id 형식 ' + r.id, re.test(r.id));
      var k = r.y + '|' + r.id;
      ok('연도 내 중복 없음 ' + k, !seen[k]);
      seen[k] = 1;
    });
    var d1 = rows.filter(function (r) { return r.name === '대한재해예방기술(주)' && r.f === '안전관리전문기관'; });
    ok('3개년', d1.length === 3);
    ok('같은 ID', d1[0].id === d1[1].id && d1[1].id === d1[2].id);
  });

  t('15 URL 상태 왕복', function () {
    var st = AG.parseQuery('?f=' + encodeURIComponent('안전관리전문기관') + '&y=2026&sd=' + encodeURIComponent('충청남도') + '&sg=' + encodeURIComponent('천안시') + '&g=good&q=%ED%95%9C%EA%B5%AD');
    ok('f', st.f === '안전관리전문기관');
    ok('y', st.y === 2026);
    ok('sd', st.sd === '충청남도');
    ok('sg', st.sg === '천안시');
    ok('g', st.g === 'good');
    ok('q', st.q === '한국');
    var qs = AG.buildQuery({ f: st.f, y: st.y, sd: st.sd, sg: st.sg, g: st.g, q: st.q });
    var st2 = AG.parseQuery(qs);
    ok('roundtrip', st2.f === st.f && st2.y === st.y && st2.sd === st.sd && st2.sg === st.sg && st2.g === st.g && st2.q === st.q);
  });

  t('16 기본 정렬: 평가면제 → S → A … → 평가제외', function () {
    var l = AG.filter(rows, { fi: 0, y: 2026 });
    var s = AG.sortDefault(l);
    for (var i = 1; i < s.length; i++) {
      ok('rank order', AG.RANK[s[i - 1].g] <= AG.RANK[s[i].g]);
    }
    var sb = AG.sortDefault(AG.filter(rows, { fi: 1, y: 2026 }));
    ok('면제 first (보건관리전문기관)', AG.badgeText(sb[0].g) === '면제');
  });

  t('17 분야 설명 14종 · 그룹 4종', function () {
    ok('fields 14', AG.FIELDS.length === 14);
    AG.FIELDS.forEach(function (f) { ok('meta field ' + f.name, meta.fields.indexOf(f.name) >= 0); });
    ok('groups 4', AG.GROUPS.length === 4);
    AG.FIELDS.forEach(function (f) { ok('what', f.what && f.what.length > 10); ok('when', f.when && f.when.length > 4); });
  });

  t('18 등급 표기', function () {
    ok('S', AG.gradeLabel(0, 0) === 'S');
    ok('D 실적없음', AG.gradeLabel(4, 1) === 'D (실적없음)');
    ok('평가면제', AG.gradeLabel(5, 3) === '평가면제');
    ok('평가제외', AG.gradeLabel(6, 2) === '평가제외 (평가거부)');
  });

  t('19 페이지 HTML: 메뉴·링크·금지 표현', function () {
    var html = g.AG_HTML || null;
    if (!html) { d.detail.push('HTML 미제공 — 생략'); return; }
    ok('index card none yet', true);
    ok('agency-grade 링크', /href="\/agency-grade"/.test(html));
    ok('내부 트래픽 가드', html.indexOf('st_notrack') >= 0);
    ok('어떤 기관을 찾으세요', html.indexOf('어떤 기관을 찾으세요') >= 0);
    ok('등급 해석', html.indexOf('등급, 이렇게 읽으면 돼요') >= 0);
    ok('위탁기관 선정 5단계', html.indexOf('위탁기관 선정 5단계') >= 0);
    ok('👍/👎 제거', html.indexOf('방문자 익명 의견') === -1 && html.indexOf('vote-btn') === -1 && html.indexOf('agencyVote') === -1);
    ok('연도별 공표 등급 추이', html.indexOf('연도별 공표') >= 0);
    ok('기관 고를 때 물어볼 질문', html.indexOf('기관 고를 때 물어볼 질문') >= 0);
    ok('고용노동부 원문 링크', html.indexOf('publictDataList.do?searchSeq=499') >= 0);
    ok('면책 고지', html.indexOf('세이프티툴즈는 어떤 기관과도 관계가 없습니다') >= 0);
    ok('면책 추가 문장', html.indexOf('정리 과정의 오류가 있을 수 있으며 원문이 우선합니다') >= 0 && html.indexOf('등급은 분야별 평가 결과입니다') >= 0);
    ok('공표 없음 표시', html.indexOf('공표 없음') >= 0);
    ok('신규 표현 없음', html.indexOf('신규 기관') === -1);
  });

  t('20 연도별 공표 등급 추이: 기관 ID+소재지가 같은 회차만 순서대로', function () {
    var d1 = rows.filter(function (r) { return r.name === '대한재해예방기술(주)' && r.f === '안전관리전문기관'; });
    var h = AG.historyOf(rows, d1[0]);
    ok('3회', h.length === 3);
    ok('회차 오름차순', h[0].rd < h[1].rd && h[1].rd < h[2].rd);
    ok('2024S→2025-1→2026', h.map(function (x) { return x.rdLabel; }).join('>') === '2024 상반기>2025 1차>2026');
    ok('같은 ID', h[0].id === h[2].id);
    /* 소재지(시군구)가 다른 해는 잘못 붙는 매칭을 막기 위해 제외 */
    var seum = rows.filter(function (r) { return r.id === 'SAFE-3d52087b'; });
    var seum2026 = seum.filter(function (r) { return r.y === 2026; })[0];
    var hs = AG.historyOf(rows, seum2026);
    ok('소재지 다른 해 제외', hs.length === 2 && hs.every(function (x) { return x.sg === '화성시'; }));
  });

  t('21 연속 기록: 공표 등급 이름 그대로(S / S·A)만 센다', function () {
    function mk(arr) { return arr.map(function (g) { return { g: g }; }); }
    ok('S 2회', AG.streak(mk([2, 0, 0]), 's') === 2);
    ok('S·A 3회', AG.streak(mk([1, 0, 1]), 'sa') === 3);
    ok('평가면제는 S 연속을 끊음', AG.streak(mk([0, 5, 0]), 's') === 1);
    ok('B는 S·A 연속을 끊음', AG.streak(mk([0, 1, 2]), 'sa') === 0);
    ok('평가제외는 끊음', AG.streak(mk([0, 6]), 's') === 0);
    ok('empty', AG.streak([], 's') === 0);
    var fi = AG.fieldIndexByName(meta, '작업환경측정기관');
    var l = rows.filter(function (r) { return r.y === 2026 && r.fi === fi; });
    ok('작측 2026 존재', l.length > 0);
    ok('2025 공표 없는 작측은 history 2회 이하', l.every(function (r) { return AG.historyOf(rows, r).length <= 2; }));
  });

  var pass = 0, fail = 0;
  for (var i = 0; i < results.length; i++) { if (results[i].ok) pass++; else fail++; }
  var out = { total: results.length, pass: pass, fail: fail, results: results };
  g.__R = out;
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  return out;
})(typeof globalThis !== 'undefined' ? globalThis : this);
