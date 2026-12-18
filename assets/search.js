/* SafetyTools 상단 전체 메뉴·도구 검색 (전 페이지 공통) */
(function () {
  'use strict';

  /* 검색 대상: 페이지·탭·주요 섹션. k 에는 실제로 사람들이 치는 말을 최대한 넣는다. */
  var INDEX = [
    {
      t: '과태료·벌금 계산기', tag: '도구',
      d: '위반 항목·차수·대상 인원으로 예상 과태료를 계산하고, 벌금·형사처벌 기준을 조회합니다.',
      h: '/penalty',
      k: '과태료 벌금 계산기 계산 산정 과태료계산기 벌금계산기 형사처벌 징역 양벌규정 처벌 감경 차수 위반 감독 점검 행정처분 얼마 1천만원 39개 MSDS 갖추어 거짓 건설 게시 겸직 경고표지 관리감독자 관리기준 교육 근로자 기계 기초안전보건교육 다른 두기 등의 목적 미개최 미구성 미보고 미부착 미비치 미선임 미설치 미수검 미수행 미실시 미이수 미이행 미작성 미제출 미준수 미지정 미표시 방법 배달종사자 배치 변경 보건관리자 보건조치 보고 보존 불합격 사용 산업보건의 산업안전보건관리비 산업안전보건위원회 산업재해 서류 선임된 설치 심사결과서 안전 안전검사 안전관리자 안전보건 안전보건관리규정 안전보건관리담당자 안전보건관리책임자 안전보건총괄책임자 안전보건표지 안전인증표시 업무 위반 위험성평가 위험작업 유해 유해위험기계 유해위험방지계획서 의무 이상 일반건강진단 일용근로자 작성한 작업 작업내용 작업환경측정 전담 정기 정기안전보건교육 정기회의 제공받은 중대재해 직무교육 직접 채용 특별안전보건교육 특수건강진단 특수형태근로종사자 휴게시설'
    },
    {
      t: '특별안전보건교육 39개 작업', tag: '홈',
      d: '시행규칙 별표 5 제1호 라목 39개 작업의 조건·필수 교육시간·미실시 과태료를 검색합니다.',
      h: '/special-education',
      k: '특별교육 특별안전교육 특별안전보건교육 특검 39 삼십구 유해위험작업 교육시간 16시간 지게차 크레인 프레스 밀폐공간 로봇 용접 화학설비 타워크레인 신호수'
    },
    {
      t: '첫 선임 업무 체크리스트 (안전·보건관리자)', tag: '도구',
      d: '처음 선임된 안전관리자·보건관리자가 선임 직후·매월·분기·연간에 챙길 업무 68개를 근거 조문과 함께 정리했습니다.',
      h: '/first-duty',
      k: '첫 선임 처음 선임 선임 업무 안전관리자 보건관리자 체크리스트 선임 보고 14일 신고 직무교육 34시간 보수교육 산업보건의 정기교육 관리감독자교육 위험성평가 작업환경측정 특수건강진단 배치전건강진단 근골격계 유해요인조사 안전검사 산업안전보건위원회 안전보건관리규정 신임 초보 초심자 새내기 안전관리자 업무 보건관리자 업무'
    },
    {
      t: '안전보건교육일지 구분 판별기', tag: '도구',
      d: '청력보존·뇌심혈관·직무스트레스·MSDS·근골격계·위험성평가 교육을 안전보건교육일지의 어느 구분(채용 시·작업내용 변경 시·특별안전보건·정기안전보건·관리감독자·기타)에 적을지 근거 조문과 기재 팁까지 확인합니다.',
      h: '/education-type',
      k: '교육일지 안전보건교육일지 일지 일지구분 교육구분 번호 체크 신규채용 채용시교육 작업내용변경 특별안전보건 정기안전보건 관리감독자 기타 청력보존 청력보존프로그램 뇌심혈관 직무스트레스 msds 물질안전보건자료 근골격계 유해요인조사 위험성평가 한파 폭염 괴롭힘 폭언 성희롱 장애인 인식개선 건설 기초안전보건 특고 직무교육 화관법 양식 교육일지양식 서명부 참석자 명단 출석부 정기안전보건교육일지 무료양식 hwpx'
    },
    {
      t: '재해율 계산기 (도수율·강도율·FSI)', tag: '홈',
      d: '도수율·강도율·종합재해지수(FSI)·연천인율·사망만인율을 한 번에 계산합니다.',
      h: '/accident-rate',
      k: '재해율 도수율 강도율 종합재해지수 fsi 연천인율 사망만인율 재해 통계 계산기 근로손실일수 재해건수'
    },
    {
      t: '안전·보건관리자 선임 진단', tag: '홈',
      d: '업종·근로자 수·공사금액으로 안전관리자·보건관리자·관리감독자 선임 의무와 인원을 진단합니다.',
      h: '/appointment',
      k: '선임 선임진단 안전관리자 보건관리자 안전보건관리책임자 관리감독자 안전보건관리담당자 산업보건의 전담 위탁 대행 선임인원 근로자수 별표3 별표5'
    },
    {
      t: '주요 법정 의무·과태료 요약', tag: '홈',
      d: '감독에서 자주 적발되는 법정 의무와 1·2·3차 과태료 금액을 표로 정리했습니다.',
      h: '/penalty#summary',
      k: '과태료 요약 벌금 법정기준 법정의무 의무 정기교육 채용교육 관리감독자교육 msds 산재보고 안전검사 감경 상한 처벌'
    },
    {
      t: '안전인증·안전검사 판정기', tag: '도구',
      d: '기계 24종의 안전인증·자율안전확인·안전검사 주기와 과태료를 판정합니다.',
      h: '/inspection',
      k: '안전인증 자율안전확인 안전검사 검사주기 안전검사대상 크레인 프레스 리프트 곤돌라 압력용기 국소배기장치 건조설비 기계 24종 판정 과태료 미수검'
    },
    {
      t: '소방시설 배치도 (도면에 소화기·소화전 표시)', tag: '도구',
      d: '공장 도면(이미지·PDF·PPT·엑셀) 위에 소화기·옥내소화전·발신기·비상구·방화셔터·AED 위치를 찍어 배치도 PNG·PDF로 출력합니다.',
      h: '/fire-map',
      k: '소방 배치도 소방시설 배치도 소화기 소화전 옥내소화전 발신기 비상벨 비상구 피난유도등 방화셔터 방화문 aed 구급함 소방도면 피난안내도 대피도 도면 표시 배치 계획 소방점검 소화기 위치'
    },
    {
      t: '개정법령 비교 (산업안전보건법)', tag: '법령',
      d: '법률 제21374·21853·22122호 개정 항목의 현행↔개정 비교와 시행일을 정리했습니다.',
      h: '/law-changes',
      k: '개정 개정법 개정법령 법령 비교 시행일 시행 21374 21853 22122 신설 현행 바뀐 것 법개정'
    },
    {
      t: '후드·플랜지 분석', tag: '도구',
      d: '국소배기장치 후드 사진을 올리면 플랜지 설치 여부를 판별해 줍니다.',
      h: '/hood',
      k: '후드 플랜지 국소배기장치 국소배기 사진 분석 덕트 배기장치 플랜지설치 ai'
    },
    {
      t: '압력용기 안전검사 판정', tag: '도구',
      d: '압력용기의 압력·용량·용도로 안전검사 대상 여부와 주기를 판정합니다.',
      h: '/pressure',
      k: '압력용기 압력 용기 안전검사 판정 보일러 설계압력 용량 스팀 탱크 압력용기검사'
    },
    {
      t: 'MSDS 분석·경고표지', tag: '도구',
      d: 'MSDS PDF에서 제품 정보와 작업환경측정·특수건강진단 대상 여부를 뽑고 경고표지를 만듭니다.',
      h: '/msds',
      k: 'msds 물질안전보건자료 화학물질 경고표지 관리요령 경고표시 표지 출력 소분용기 특수건강진단 작업환경측정 유해화학물질 msds검색'
    },
    {
      t: '화학물질 관리대장 (MSDS 일괄 → 엑셀)', tag: '도구',
      d: 'MSDS PDF 여러 개에서 성분·CAS·함유량을 뽑아 작측·특검·PSM 판정을 정리한 관리대장 엑셀을 만듭니다.',
      h: '/msds-ledger',
      k: '화학물질 관리대장 화학물질대장 물질대장 엑셀 xlsx 일괄 여러개 대량 취급물질 목록 대장작성 관리대장양식 작측 특검 psm 규정량 별표21 별표22 별표13 특별관리 관리대상'
    },
    {
      t: '작업환경측정·특수건강진단 주기', tag: '도구',
      d: '유해인자 214종의 작업환경측정·특수건강진단 주기를 법령 원문 기준으로 조회합니다.',
      h: '/hazard-cycle',
      k: '작업환경측정 특수건강진단 작측 특검 주기 유해인자 별표21 별표22 별표23 반기 1회 2회 6개월 건강진단'
    },
    {
      t: '소개·안내', tag: '홈',
      d: '세이프티툴즈가 무엇을 하는 사이트인지, 계산 결과를 어떻게 봐야 하는지 안내합니다.',
      h: '/#about',
      k: '소개 안내 사이트 소개 사용법 바로가기 서비스 소개'
    },
    {
      t: '건의·문의', tag: '안내',
      d: '오류 제보, 기능 건의, 자료 요청을 보냅니다.',
      h: '/inquiry',
      k: '문의 건의 제안 오류 제보 요청 연락 의견'
    },
    {
      t: '개인정보처리방침', tag: '안내',
      d: '입력값 처리, 쿠키·광고(AdSense)·방문 통계 안내.',
      h: '/privacy',
      k: '개인정보 개인정보처리방침 쿠키 광고 애드센스 방문자 개인정보보호 정책 방문자수'
    }
  ];

  var SUGGEST = ['/penalty', '/special-education', '/accident-rate', '/msds', '/inspection', '/hazard-cycle'];

  function norm(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function each(list, fn) { for (var i = 0; i < list.length; i++) fn(list[i], i); }

  function score(entry, tokens, q) {
    var title = norm(entry.t), keys = norm(entry.k), desc = norm(entry.d);
    var hay = title + ' ' + keys + ' ' + desc + ' ' + norm(entry.tag);
    for (var i = 0; i < tokens.length; i++) {
      if (hay.indexOf(tokens[i]) < 0) return 0;
    }
    var s = 10;
    if (title.indexOf(q) >= 0) s += 100;
    if (keys.indexOf(q) >= 0) s += 60;
    if (desc.indexOf(q) >= 0) s += 25;
    each(tokens, function (tk) {
      if (title.indexOf(tk) === 0) s += 40;
      else if (title.indexOf(tk) >= 0) s += 25;
      else if (keys.indexOf(tk) >= 0) s += 15;
    });
    return s;
  }

  function search(q) {
    q = norm(q);
    if (!q) return [];
    var tokens = q.split(' ').filter(function (t) { return t.length > 0; });
    var out = [];
    each(INDEX, function (e, idx) {
      var s = score(e, tokens, q);
      if (s > 0) out.push({ e: e, s: s, i: idx });
    });
    out.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    return out.map(function (r) { return r.e; });
  }

  function init() {
    var root = document.getElementById('site-search');
    if (!root) return;
    var input = root.querySelector('#site-search-input');
    var box = root.querySelector('#site-search-results');
    var toggle = root.querySelector('#site-search-toggle');
    if (!input || !box) return;

    function collapse() {
      root.classList.remove('expanded');
      close();
    }

    var cancel = root.querySelector('#site-search-cancel');
    if (cancel) {
      cancel.addEventListener('click', function (ev) {
        ev.stopPropagation();
        input.value = '';
        curQ = '';
        root.classList.remove('expanded');
        close();
      });
    }

    if (toggle) {
      toggle.addEventListener('click', function (ev) {
        ev.stopPropagation();
        root.classList.add('expanded');
        input.focus();
        if (!norm(input.value)) renderSuggest();
      });
    }

    var items = [];
    var active = -1;
    var curQ = '';
    box.setAttribute('aria-live', 'polite');

    function close() {
      box.hidden = true;
      box.innerHTML = '';
      input.setAttribute('aria-expanded', 'false');
      root.classList.remove('open');
      active = -1;
    }

    function label(tag) {
      return tag ? '<span class="sr-tag">' + tag + '</span>' : '';
    }

    function esc(t) {
      return String(t).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    }

    function hl(text, q) {
      var t = esc(text);
      var needle = esc(String(q || "")).toLowerCase();
      if (!needle) return t;
      var idx = t.toLowerCase().indexOf(needle);
      if (idx < 0) return t;
      return t.slice(0, idx) + '<mark class="sr-mark">' + t.slice(idx, idx + needle.length) + '</mark>' + t.slice(idx + needle.length);
    }

    function render(list, emptyText) {
      items = list;
      active = -1;
      if (!list.length) {
        box.innerHTML = '<div class="sr-empty">' + (emptyText || '검색 결과가 없습니다. 다른 말로 찾아보세요.') + '</div>';
      } else {
        var html = '';
        each(list, function (e, i) {
          html += '<a class="sr-item" role="option" id="sr-opt-' + i + '" href="' + e.h + '" data-idx="' + i + '">' +
            label(e.tag) +
            '<span class="sr-body"><b>' + hl(e.t, curQ) + '</b><span class="sr-desc">' + hl(e.d, curQ) + '</span></span>' +
            '<span class="sr-go" aria-hidden="true">↵</span></a>';
        });
        box.innerHTML = html;
      }
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      root.classList.add('open');
    }

    function renderSuggest() {
      var list = [];
      each(SUGGEST, function (h) {
        each(INDEX, function (e) { if (e.h === h) list.push(e); });
      });
      render(list);
      if (!box.hidden && !box.querySelector('.sr-hint')) {
        var hint = document.createElement('div');
        hint.className = 'sr-hint';
        hint.textContent = '자주 찾는 메뉴';
        box.insertBefore(hint, box.firstChild);
      }
    }

    function setActive(n) {
      var nodes = box.querySelectorAll('.sr-item');
      if (!nodes.length) return;
      if (n < 0) n = nodes.length - 1;
      if (n >= nodes.length) n = 0;
      each(nodes, function (el) { el.classList.remove('active'); });
      nodes[n].classList.add('active');
      active = n;
      input.setAttribute('aria-activedescendant', 'sr-opt-' + n);
      var el = nodes[n];
      if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }

    function go(e) {
      if (!e) return;
      close();
      input.blur();
      root.classList.remove('expanded');
      location.href = e.h;
    }

    input.addEventListener('input', function () {
      var q = input.value;
      curQ = q.trim();
      if (!norm(q)) { renderSuggest(); return; }
      var res = search(q);
      render(res, '“' + q.trim() + '”에 맞는 메뉴가 없습니다. 과태료·특별교육·MSDS처럼 짧게 쳐 보세요.');
      if (!box.querySelector('.sr-hint') && res.length) {
        var hint = document.createElement('div');
        hint.className = 'sr-hint';
        hint.textContent = res.length + '개 결과 · ↑↓ 이동, Enter 열기';
        box.insertBefore(hint, box.firstChild);
      }
    });

    input.addEventListener('focus', function () {
      if (!norm(input.value)) renderSuggest();
      else if (box.hidden) input.dispatchEvent(new Event('input'));
    });

    input.addEventListener('keydown', function (ev) {
      if (ev.isComposing || ev.keyCode === 229) return; /* 한글 입력 조합 중 Enter 무시 */
      if (ev.key === 'ArrowDown') { ev.preventDefault(); setActive(active + 1); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); setActive(active - 1); }
      else if (ev.key === 'Enter') {
        if (box.hidden) { input.dispatchEvent(new Event('input')); return; }
        ev.preventDefault();
        go(items[active >= 0 ? active : 0]);
      } else if (ev.key === 'Escape') {
        close();
        if (root.classList.contains('expanded')) root.classList.remove('expanded');
        input.blur();
      }
    });

    box.addEventListener('mousedown', function (ev) {
      var a = ev.target.closest ? ev.target.closest('.sr-item') : null;
      if (!a) return;
      ev.preventDefault();
      go(items[Number(a.getAttribute('data-idx'))]);
    });

    box.addEventListener('mousemove', function (ev) {
      var a = ev.target.closest ? ev.target.closest('.sr-item') : null;
      if (!a) return;
      var n = Number(a.getAttribute('data-idx'));
      if (n !== active) setActive(n);
    });

    document.addEventListener('click', function (ev) {
      if (!root.contains(ev.target)) {
        if (root.classList.contains('expanded')) collapse();
        else close();
      }
    });

    // '/' 키로 검색창 포커스 (입력 중이 아닐 때)
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== '/' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var t = ev.target;
      var tag = (t && t.tagName) ? t.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
      ev.preventDefault();
      input.focus();
    });
  }

  window.SafetySearch = { index: INDEX, search: search };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
