/*
 * msds-judge.js 단위 테스트 — QuickJS(python quickjs) 또는 Node에서 실행
 *   node tests/msds-judge.test.js            (Node)
 *   python3 work/msds-engine/run-tests.py    (QuickJS)
 *
 * LAWS 전역(법령 데이터)과 MsdsJudge 전역이 준비된 상태에서 run()을 호출한다.
 */
(function (g) {
  var J = g.MsdsJudge, LAWS = g.LAWS;
  var results = [];

  function P(over) {
    var o = {
      basic: { product_name: '테스트 제품', product_use: '', revision_date: '2025-01-01', msds_no: 'AA00000-1' },
      substances: [], appearance: { raw: '', form: '' }, answers: {}
    };
    for (var k in over) o[k] = over[k];
    return o;
  }
  function L(x) { return x ? x.level : '(없음)'; }
  function entryOf(res, name) {
    var all = res.all || [];
    for (var i = 0; i < all.length; i++) if ((all[i].name || '').indexOf(name) > -1) return all[i];
    return null;
  }
  function t(name, fn) {
    var d = { name: name, ok: true, detail: [] };
    try {
      var msg = fn(d);
      if (msg) d.detail.push(msg);
    } catch (e) {
      d.ok = false;
      d.detail.push('EXCEPTION ' + (e && e.message ? e.message : e));
    }
    results.push(d);
  }
  function expect(d, label, actual, want) {
    if (actual !== want) {
      d.ok = false;
      d.detail.push(label + ': ' + actual + ' ≠ ' + want);
    }
  }

  /* 1. 금속 절삭유 — 용도로 금속가공유(별표 21 바목) 판정
     1항 권고용도만으로는 확정하지 않고(◐), 실제 용도를 고르면 ●가 된다 */
  t('01 절삭유(금속가공) → 확인 전 조건부, 용도 확인 시 작측·특검 해당', function (d) {
    var base = {
      basic: { product_name: '수용성 절삭유 A', product_use: '금속 절삭·연삭 가공용 냉각 윤활제' },
      substances: [{ name: '미네랄 오일', cas: '8042-47-5', content: '30 ~ 40%' }],
      appearance: { form: 'liquid' }
    };
    var r0 = J.judge(P(base), LAWS);
    var mwf0 = entryOf(r0, '금속가공유');
    expect(d, '확인 전 금속가공유', mwf0 ? L(mwf0.measurement) : 'missing', 'cond');
    expect(d, '확인 전 작측', r0.summary.measurement.level, 'cond');
    var r = J.judge(P(Object.assign({}, base, { answers: { metalCutting: true } })), LAWS);
    expect(d, '작측', r.summary.measurement.level, 'ok');
    expect(d, '특검', r.summary.special.level, 'ok');
    var mwf = entryOf(r, '금속가공유');
    expect(d, '금속가공유 항목', mwf ? 'found' : 'missing', 'found');
    return '금속가공유 ' + (mwf ? mwf.measurement.basis : '');
  });

  /* 2. 단순 유압유 — 미네랄 오일 CAS만으로 금속가공유 오판하지 않는다 */
  t('02 유압유 → 금속가공유 아님', function (d) {
    var r = J.judge(P({
      basic: { product_name: '유압유 HV', product_use: '유압 계통 작동유' },
      substances: [{ name: '미네랄 오일', cas: '8042-47-5', content: '90 ~ 100%' }],
      appearance: { form: 'liquid' }
    }), LAWS);
    var mwf = entryOf(r, '금속가공유');
    expect(d, '금속가공유 비해당', mwf ? L(mwf.measurement) : 'missing', 'none');
    expect(d, '작측', r.summary.measurement.level, 'none');
    return r.warnings.join(' / ');
  });

  /* 3. 구조용 접착제(페이스트, 탄산칼슘) — 과잉 판정 방지 */
  t('03 페이스트 탄산칼슘 → 제외 가능 + 경화 후 연마 시 해당', function (d) {
    var base = {
      basic: { product_name: '구조용 접착제 D타입', product_use: '접착제 및 실런트' },
      substances: [
        { name: '비스페놀 A 다이글리시딜 에테르', cas: '1675-54-3', content: '50 ~ 60%' },
        { name: '탄산 칼슘', cas: '471-34-1', content: '8 ~ 10%' }
      ],
      appearance: { form: 'paste', raw: '회색 페이스트' }
    };
    var r = J.judge(P(base), LAWS);
    var ca = entryOf(r, '탄산');
    expect(d, '작측', L(ca.measurement), 'excl');
    expect(d, '특검', L(ca.special), 'excl');
    expect(d, '제품 작측', r.summary.measurement.level, 'excl');
    // 경화 후 연마를 누르면 즉시 해당으로 바뀐다(API 재호출 없음)
    var r2 = J.judge(P(Object.assign({}, base, { answers: { postCureAbrasion: true } })), LAWS);
    expect(d, '연마 시 작측', L(entryOf(r2, '탄산').measurement), 'ok');
    return ca.measurement.basis;
  });

  /* 4. 비정질 실리카 — 결정형 규산으로 오매칭하지 않는다 */
  t('04 비정질 실리카(7631-86-9) → 비해당', function (d) {
    var r = J.judge(P({
      basic: { product_name: '실리콘 실런트', product_use: '실런트' },
      substances: [{ name: '실리카(비정질)', cas: '7631-86-9', content: '10 ~ 20%' }],
      appearance: { form: 'paste' }
    }), LAWS);
    var e = entryOf(r, '실리카');
    expect(d, '작측', L(e.measurement), 'none');
    expect(d, '특검', L(e.special), 'none');
    expect(d, '비정질 표시', e.flags.amorphousSilica ? 'yes' : 'no', 'yes');
    return e.measurement.basis;
  });

  /* 5. 스프레이 도료 — 액상이어도 분무면 제외 무효 */
  t('05 스프레이 도료(톨루엔·이산화티타늄) → 분무 시 해당', function (d) {
    var subs = [
      { name: '톨루엔', cas: '108-88-3', content: '20 ~ 30%' },
      { name: '이산화티타늄', cas: '13463-67-7', content: '10 ~ 20%' }
    ];
    var r1 = J.judge(P({ basic: { product_name: '스프레이 도료', product_use: '도장' }, substances: subs, appearance: { form: 'liquid' } }), LAWS);
    expect(d, '분무 전 TiO2', L(entryOf(r1, '이산화티타늄').measurement), 'excl');
    var r2 = J.judge(P({ basic: { product_name: '스프레이 도료', product_use: '도장' }, substances: subs, appearance: { form: 'liquid' }, answers: { spray: true } }), LAWS);
    expect(d, '분무 후 TiO2', L(entryOf(r2, '이산화티타늄').measurement), 'ok');
    expect(d, '분무 후 제품', r2.summary.measurement.level, 'ok');
    return entryOf(r2, '이산화티타늄').measurement.basis;
  });

  /* 6. 용접와이어 — 용도가 용접이면 흄 해당 */
  t('06 용접와이어 → 금속류·용접 흄 해당', function (d) {
    var r = J.judge(P({
      basic: { product_name: '용접 와이어', product_use: '가스메탈아크 용접용 용가재' },
      substances: [
        { name: '구리', cas: '7440-50-8', content: '0.1 ~ 1%' },
        { name: '망간 및 그 무기화합물', cas: '7439-96-5', content: '1 ~ 3%' }
      ],
      appearance: { form: 'solid' }
    }), LAWS);
    expect(d, '제품 작측', r.summary.measurement.level, 'ok');
    expect(d, '용접 흄', entryOf(r, '용접 흄') ? 'found' : 'missing', 'found');
    return '구리: ' + entryOf(r, '구리').measurement.basis;
  });

  /* 7. 영업비밀 성분 — 확인불가로 남긴다(비해당 처리 금지) */
  t('07 영업비밀 성분 → 확인불가', function (d) {
    var r = J.judge(P({
      basic: { product_name: '복합 첨가제', product_use: '첨가제' },
      substances: [{ name: '영업비밀 성분', cas: '', content: '비공개' }],
      appearance: { form: 'liquid' }
    }), LAWS);
    expect(d, '작측', r.summary.measurement.level, 'unk');
    expect(d, '특검', r.summary.special.level, 'unk');
    return r.summary.measurement.text;
  });

  /* 8. 결정형 석영 분말 — 분진 해당·별표 23 제4호 */
  t('08 석영 분말 → 분진 해당(주기 12개월)', function (d) {
    var r = J.judge(P({
      basic: { product_name: '석영 분말', product_use: '연마재' },
      substances: [{ name: '석영', cas: '14808-60-7', content: '95 ~ 100%' }],
      appearance: { form: 'powder', raw: '백색 분말' }
    }), LAWS);
    var e = entryOf(r, '석영');
    expect(d, '작측', L(e.measurement), 'ok');
    expect(d, '특검', L(e.special), 'ok');
    expect(d, '주기 문구', /12개월/.test(e.special.basis + e.special.note) ? 'yes' : 'no', 'yes');
    return e.special.basis;
  });

  /* 9. 함유량 1% 미만 — 별표 21 혼합물 기준 미달 */
  t('09 톨루엔 0.5% → 혼합물 기준 미달', function (d) {
    var r = J.judge(P({
      basic: { product_name: '세척제', product_use: '세척' },
      substances: [{ name: '톨루엔', cas: '108-88-3', content: '0.3 ~ 0.5%' }],
      appearance: { form: 'liquid' }
    }), LAWS);
    var e = entryOf(r, '톨루엔');
    expect(d, '작측', L(e.measurement), 'none');
    expect(d, '혼합물 플래그', e.flags.mixtureBelow ? 'yes' : 'no', 'yes');
    return e.measurement.basis;
  });

  /* 10. 벤젠 5% — 작측·특검·별표 23 제2호 */
  t('10 벤젠 5% → 작측·특검(첫 검진 2개월)', function (d) {
    var r = J.judge(P({
      basic: { product_name: '세척용 용제', product_use: '세척' },
      substances: [{ name: '벤젠', cas: '71-43-2', content: '5 ~ 7%' }],
      appearance: { form: 'liquid' }
    }), LAWS);
    var e = entryOf(r, '벤젠');
    expect(d, '작측', L(e.measurement), 'ok');
    expect(d, '특검', L(e.special), 'ok');
    expect(d, '첫 검진', /2개월/.test(e.special.basis) ? 'yes' : 'no', 'yes');
    expect(d, '특별관리', e.specialMgmt.level, 'ok');
    return e.special.basis;
  });

  /* 11. 구리 페이스트 — 노출형태 미발생으로 제외 가능 */
  t('11 구리 페이스트 → 제외 가능', function (d) {
    var r = J.judge(P({
      basic: { product_name: '구리 함유 도전 페이스트', product_use: '전자 부품 접합' },
      substances: [{ name: '구리', cas: '7440-50-8', content: '60 ~ 70%' }],
      appearance: { form: 'paste' }
    }), LAWS);
    var e = entryOf(r, '구리');
    expect(d, '작측', L(e.measurement), 'excl');
    expect(d, '특검', L(e.special), 'excl');
    return e.measurement.basis;
  });

  /* 12. 비광유계 수용성 절삭유 — CAS 없이 용도로 판정 */
  t('12 글리콜계 수용성 절삭유 → 용도 확인 시 금속가공유 해당', function (d) {
    var r = J.judge(P({
      basic: { product_name: '수용성 절삭유 B', product_use: '연삭 가공용 수용성 쿨런트' },
      substances: [{ name: '폴리알킬렌 글리콜', cas: '25322-68-3', content: '20 ~ 30%' }],
      appearance: { form: 'liquid' },
      answers: { metalCutting: true }
    }), LAWS);
    expect(d, '작측', r.summary.measurement.level, 'ok');
    return entryOf(r, '금속가공유') ? entryOf(r, '금속가공유').measurement.basis : '';
  });

  /* 13. CAS 체크섬 */
  t('13 CAS 체크섬 검증', function (d) {
    expect(d, '108-88-3', J.casCheck('108-88-3').valid, true);
    expect(d, '108-88-4', J.casCheck('108-88-4').valid, false);
    expect(d, '471-34-1', J.casCheck('471-34-1').valid, true);
    expect(d, '빈값', J.casCheck('').valid, false);
    return 'ok';
  });

  /* 14. 아연도금 도료(산화아연 페이스트) — 용접 없음 → 제외 가능 */
  t('14 산화아연 페이스트 → 제외 가능, 용접 시 해당', function (d) {
    var base = {
      basic: { product_name: '방청 도료', product_use: '아연도금 방청 코팅' },
      substances: [{ name: '산화아연', cas: '1314-13-2', content: '80 ~ 90%' }],
      appearance: { form: 'paste' }
    };
    var r1 = J.judge(P(base), LAWS);
    expect(d, '작측', L(entryOf(r1, '산화아연').measurement), 'excl');
    var r2 = J.judge(P(Object.assign({}, base, { answers: { welding: true } })), LAWS);
    expect(d, '용접 시', L(entryOf(r2, '산화아연').measurement), 'ok');
    return entryOf(r2, '산화아연').measurement.basis;
  });

  /* 15. PSM 규정량 */
  t('15 염소 → PSM 규정량 1,500kg', function (d) {
    var r = J.judge(P({
      basic: { product_name: '차아염소산나트륨', product_use: '살균·소독' },
      substances: [{ name: '염소', cas: '7782-50-5', content: '10 ~ 12%' }],
      appearance: { form: 'liquid' }
    }), LAWS);
    var e = entryOf(r, '염소');
    expect(d, 'PSM', e.psm ? 'yes' : 'no', 'yes');
    expect(d, '규정량', /1,500/.test(e.psm.basis) ? 'yes' : 'no', 'yes');
    return e.psm.basis;
  });

  /* 16. 성상 불명 — 확인 필요로 남긴다 */
  t('16 성상 불명 분말 충전제 → 조건부', function (d) {
    var r = J.judge(P({
      basic: { product_name: '충전제', product_use: '충전' },
      substances: [{ name: '카올린', cas: '1332-58-7', content: '40 ~ 50%' }],
      appearance: { form: '' }
    }), LAWS);
    var e = entryOf(r, '카올린');
    expect(d, '작측', L(e.measurement), 'cond');
    return e.measurement.basis;
  });

  /* 17. 원문 섹션·구성성분 추출 */
  t('17 원문 섹션 추출·함유량 파싱', function (d) {
    var text = [
      '1. 화학제품과 회사에 관한 정보',
      '가. 제품명 : 테스트 신나',
      '나. 제품의 권고 용도 : 도장용 희석제',
      '3. 구성성분의 명칭 및 함유량',
      '톨루엔  108-88-3  40 ~ 50%',
      '아세트산 에틸  141-78-6  30 ~ 40%',
      '9. 물리화학적 특성',
      '외관 : 무색 투명한 액체',
      '인화점 : -11 ℃',
      '15. 법적 규제 현황',
      '산업안전보건법'
    ].join('\n');
    var sec = J.extractSections(text);
    expect(d, '1항', sec[1] ? 'yes' : 'no', 'yes');
    expect(d, '3항', sec[3] ? 'yes' : 'no', 'yes');
    expect(d, '9항', sec[9] ? 'yes' : 'no', 'yes');
    var rows = J.parseComposition(sec[3] ? sec[3].text : '');
    expect(d, '성분 수', String(rows.length), '2');
    expect(d, '함유량', rows[0].content, '40 ~ 50%');
    var f = J.classifyForm(sec[9].text, LAWS);
    expect(d, '성상', f.form, 'liquid');
    return JSON.stringify(rows);
  });

  /* 18. 제품 전체 요약 문구 */
  t('18 제품 요약', function (d) {
    var r = J.judge(P({
      basic: { product_name: '신나', product_use: '도장 희석제' },
      substances: [
        { name: '톨루엔', cas: '108-88-3', content: '40 ~ 50%' },
        { name: '아세트산 에틸', cas: '141-78-6', content: '30 ~ 40%' }
      ],
      appearance: { form: 'liquid' }
    }), LAWS);
    expect(d, '작측', r.summary.measurement.level, 'ok');
    expect(d, '특검', r.summary.special.level, 'ok');
    if (!r.summary.measurement.text) { d.ok = false; d.detail.push('요약 문구 없음'); }
    return r.summary.measurement.text;
  });


  /* 19. 중합체 이름이 모노머(에피클로로히드린)로 오매칭되지 않는다 */
  t('19 중합체 이름 → 모노머 오매칭 없음', function (d) {
    var r = J.judge(P({
      basic: { product_name: '구조용 접착제', product_use: '접착제' },
      substances: [{ name: '아크릴로나이트릴-비스페놀 A-카복시 말단 부타디엔-에피클로로히드린 중합체', cas: '68610-41-3', content: '25 ~ 30%' }],
      appearance: { form: 'paste' }
    }), LAWS);
    var e = entryOf(r, '중합체');
    expect(d, '작측', L(e.measurement), 'none');
    expect(d, '중합체 표시', e.flags.polymer ? 'yes' : 'no', 'yes');
    return e.measurement.basis;
  });

  /* 20. 괄호·꼬리표가 붙은 이름도 같은 물질로 찾는다 */
  t('20 톨루엔(혼합물)·산화아연(ZnO) 이름 매칭', function (d) {
    var r = J.judge(P({
      basic: { product_name: '도료', product_use: '도장' },
      substances: [
        { name: '톨루엔(혼합물)', cas: '', content: '10 ~ 20%' },
        { name: '산화아연 (ZnO)', cas: '', content: '5 ~ 10%' }
      ],
      appearance: { form: 'powder' }
    }), LAWS);
    expect(d, '톨루엔', L(entryOf(r, '톨루엔').measurement), 'ok');
    expect(d, '산화아연', L(entryOf(r, '산화아연').measurement), 'ok');
    return entryOf(r, '산화아연').measurement.basis;
  });


  /* 21. AI가 값 칸에 추론 과정을 넣은 문자열 정리 */
  t('21 제조사 칸 정리(cleanField)', function (d) {
    var long = '유니테크, 경기도 안산시 단원구 별망로 459번길 45, 031-495-8072, 긴급전화번호: 070-4185-2771 / 유니테크 형태로 동일함 (제조자/공급자 공통)';
    expect(d, '제조사', J.cleanField(long, 40), '유니테크');
    expect(d, '짧은 값', J.cleanField('구조용접착제 D타입', 60), '구조용접착제 D타입');
    expect(d, '빈값', J.cleanField('', 40), '');
    return 'ok';
  });

  /* 22. 탭핑유 — 1항 권고용도에 '탭핑'이 있어도 실제 단순 윤활·방청이면 금속가공유 아님 */
  t('22 탭핑유(실제 단순 윤활) → 조건부, 용도 선택 시 비해당', function (d) {
    var base = {
      basic: { product_name: '탭핑 오일 T-100', product_use: '금속가공(탭핑·드릴링)용 윤활제 / 방청' },
      substances: [{ name: '미네랄 오일', cas: '8042-47-5', content: '90 ~ 100%' }],
      appearance: { form: 'liquid' }
    };
    var r0 = J.judge(P(base), LAWS);
    var mwf0 = entryOf(r0, '금속가공유');
    expect(d, '확인 전 금속가공유', mwf0 ? L(mwf0.measurement) : 'missing', 'cond');
    expect(d, '확인 전 작측', r0.summary.measurement.level, 'cond');
    expect(d, '확인 안내 경고', /윤활/.test(r0.warnings.join(' ')) ? 'yes' : 'no', 'yes');
    var r1 = J.judge(P(Object.assign({}, base, { answers: { metalCutting: false } })), LAWS);
    var mwf1 = entryOf(r1, '금속가공유');
    expect(d, '단순 윤활 선택', mwf1 ? L(mwf1.measurement) : 'missing', 'none');
    expect(d, '단순 윤활 특검', mwf1 ? L(mwf1.special) : 'missing', 'none');
    expect(d, '단순 윤활 제품 작측', r1.summary.measurement.level, 'none');
    expect(d, '금속가공유 제외 사유', /단순 윤활/.test(mwf1 ? mwf1.measurement.basis : '') ? 'yes' : 'no', 'yes');
    var r2 = J.judge(P(Object.assign({}, base, { answers: { metalCutting: true } })), LAWS);
    expect(d, '절삭 확인 시', r2.summary.measurement.level, 'ok');
    return mwf1 ? mwf1.measurement.basis : '';
  });

  /* 23. 용접재료의 원소 마그네슘(1% 미만) — 비해당이어도 산화마그네슘 흄 안내 */
  t('23 용접재 마그네슘 1% 미만 → 비해당 + 산화마그네슘 흄 안내', function (d) {
    var r = J.judge(P({
      basic: { product_name: '용접 와이어 M', product_use: '가스메탈아크 용접용 용가재' },
      substances: [
        { name: '철', cas: '7439-89-6', content: '90 ~ 95%' },
        { name: '마그네슘', cas: '7439-95-4', content: '0.3 ~ 0.9%' }
      ],
      appearance: { form: 'solid' }
    }), LAWS);
    var e = entryOf(r, '마그네슘');
    expect(d, '원소 마그네슘 작측', e ? L(e.measurement) : 'missing', 'none');
    expect(d, '플래그', e && e.flags.magnesium ? 'yes' : 'no', 'yes');
    var txt = e ? (e.measurement.basis + ' ' + e.measurement.note + ' ' + e.special.note) : '';
    expect(d, '산화마그네슘 안내', /산화마그네슘/.test(txt) ? 'yes' : 'no', 'yes');
    expect(d, '용접 흄 안내', /용접 흄/.test(txt) ? 'yes' : 'no', 'yes');
    expect(d, '제품 작측(용접 흄)', r.summary.measurement.level, 'ok');
    return txt.slice(0, 120);
  });

  /* 24. 유효한 CAS가 법령 목록에 없으면 이름 부분일치로 다른 CAS 물질에 붙이지 않는다
     트라이에탄올아민(102-71-6) → 에탄올아민(141-43-5) 오매칭 금지 */
  t('24 트라이에탄올아민(102-71-6) → 에탄올아민 오매칭 없이 비해당', function (d) {
    var r = J.judge(P({
      basic: { product_name: '에탄올아민 혼합액', product_use: '중화제' },
      substances: [{ name: '트라이에탄올아민', cas: '102-71-6', content: '5 ~ 10%' }],
      appearance: { form: 'liquid' }
    }), LAWS);
    var e = entryOf(r, '트라이에탄올아민');
    expect(d, '작측', L(e.measurement), 'none');
    expect(d, '특검', L(e.special), 'none');
    expect(d, '목록 물질 매칭 없음', e.matched ? e.matched.name : '(없음)', '(없음)');
    expect(d, 'CAS 미등재 표시', e.flags.casNotListed ? 'yes' : 'no', 'yes');
    expect(d, '제품 작측', r.summary.measurement.level, 'none');
    expect(d, '취급 방식 없음', (r.chips || []).length, 0);
    expect(d, '에탄올아민 문구 없음', /에탄올아민\(●\)/.test(JSON.stringify(r.summary)) ? 'yes' : 'no', 'no');
    return e.measurement.basis;
  });

  /* 25. 이름에 붙은 접두어가 한쪽에만 있으면 부분일치하지 않는다(CAS 없음) */
  t('25 CAS 없는 트라이에탄올아민 → 접두어 차이로 부분일치 금지', function (d) {
    var r = J.judge(P({
      basic: { product_name: '중화제 B', product_use: '중화' },
      substances: [{ name: '트라이에탄올아민', cas: '', content: '5 ~ 10%' }],
      appearance: { form: 'liquid' }
    }), LAWS);
    var e = entryOf(r, '트라이에탄올아민');
    expect(d, '작측', L(e.measurement), 'none');
    expect(d, '목록 물질 매칭 없음', e.matched ? e.matched.name : '(없음)', '(없음)');
    return e.measurement.note;
  });

  /* 26. 아르곤 가스 — 대상 성분이 없으므로 취급 방식 블록을 띄우지 않는다 */
  t('26 아르곤(7440-37-1) → 비해당·취급 방식 없음', function (d) {
    var r = J.judge(P({
      basic: { product_name: '아르곤 가스', product_use: '용접용 보호가스' },
      substances: [{ name: '아르곤', cas: '7440-37-1', content: '99.999%' }],
      appearance: { form: 'gas' }
    }), LAWS);
    expect(d, '작측', r.summary.measurement.level, 'none');
    expect(d, '특검', r.summary.special.level, 'none');
    expect(d, '취급 방식 없음', (r.chips || []).length, 0);
    expect(d, '보호가스 안내', /보호가스/.test(r.warnings.join(' ')) ? 'yes' : 'no', 'yes');
    return r.warnings.join(' / ');
  });

  /* 27. 밀폐·국소배기 체크는 분진이 아니어도 판정(◐)과 근거에 반영한다 */
  t('27 톨루엔 + 밀폐·국소배기 → 조건부·근거 반영', function (d) {
    var base = {
      basic: { product_name: '세척제', product_use: '세척' },
      substances: [{ name: '톨루엔', cas: '108-88-3', content: '50 ~ 60%' }],
      appearance: { form: 'liquid' }
    };
    var r0 = J.judge(P(base), LAWS);
    expect(d, '체크 전 작측', r0.summary.measurement.level, 'ok');
    expect(d, '취급 방식에 밀폐 항목', (r0.chips || []).some(function (c) { return c.id === 'enclosed'; }) ? 'yes' : 'no', 'yes');
    var r = J.judge(P(Object.assign({}, base, { answers: { enclosed: true } })), LAWS);
    var e = entryOf(r, '톨루엔');
    expect(d, '체크 후 작측', r.summary.measurement.level, 'cond');
    expect(d, '체크 후 특검', r.summary.special.level, 'cond');
    expect(d, '성분 판정', L(e.measurement), 'cond');
    expect(d, '근거 문구', /밀폐·국소배기 체크됨/.test((e.measurement.basis || '') + (e.measurement.note || '')) ? 'yes' : 'no', 'yes');
    expect(d, '요약 카드 문구', /밀폐·국소배기 체크됨/.test(r.summary.measurement.text) ? 'yes' : 'no', 'yes');
    return r.summary.measurement.text;
  });

  /* 28. 목록에 CAS가 없는 항목(유리섬유·분진류)은 이름으로 계속 찾는다 */
  t('28 유리섬유(65997-17-3) → 목록 CAS 없음·이름 대조 유지', function (d) {
    var r = J.judge(P({
      basic: { product_name: '유리섬유 보강재', product_use: '보강재' },
      substances: [{ name: '유리섬유', cas: '65997-17-3', content: '30 ~ 40%' }],
      appearance: { form: 'solid' }
    }), LAWS);
    var e = entryOf(r, '유리섬유');
    expect(d, '목록 물질 매칭', e.matched ? 'yes' : 'no', 'yes');
    expect(d, '작측', L(e.measurement), 'ok');
    return e.listName;
  });

  var pass = 0, fail = 0;
  for (var i = 0; i < results.length; i++) { if (results[i].ok) pass++; else fail++; }
  return { total: results.length, pass: pass, fail: fail, results: results };
})(typeof globalThis !== 'undefined' ? globalThis : this);
