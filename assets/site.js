/* SafetyTools 공통 스크립트 — 깔끔한 URL + 상단 내비 스크롤 위치 + 백엔드 주소 + 내부 방문 통계(비노출) */
(function () {
  // 배포 후 Apps Script 웹앱 주소로 채웁니다.
  var API = 'https://script.google.com/macros/s/AKfycbyGUTByVHnKC55RgDc7ieEnJY-rjOqgN2NbWCadajIoPPL2nqIId_XpUV_kvHIaGUlN/exec';
  var CONFIGURED = API.indexOf('PLACEHOLDER') < 0;
  window.SAFETYTOOLS_API = CONFIGURED ? API : '';

  /* ---- 익명 브라우저 ID · 운영자 표시 (AI 호출 기록용) ----
     localStorage에 한 번 만든 무작위 값이라 개인을 식별하지 못한다.
     주소에 ?my=1 로 들어오면 st_notrack=1이 저장되고, 그 브라우저의 AI 호출은 '운영자'로 표시된다. */
  function browserId() {
    try {
      var k = 'st_bid', v = localStorage.getItem(k);
      if (!v || !/^[A-Za-z0-9_-]{8,48}$/.test(v)) {
        v = '';
        try {
          if (window.crypto && crypto.getRandomValues) {
            var a = new Uint8Array(12); crypto.getRandomValues(a);
            for (var i = 0; i < a.length; i++) v += ('0' + a[i].toString(16)).slice(-2);
          }
        } catch (e) {}
        if (!v) v = 'b' + Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem(k, v);
      }
      return v;
    } catch (e) { return ''; }
  }
  function isOperator() {
    try { return localStorage.getItem('st_notrack') === '1' ? 1 : 0; } catch (e) { return 0; }
  }
  window.SafetyTools = window.SafetyTools || {};
  window.SafetyTools.browserId = browserId;
  window.SafetyTools.isOperator = isOperator;

  /* ---- 깔끔한 URL: 방문자가 *.html 로 들어와도 주소창에서 확장자를 지운다 ----
     쿼리스트링(?my=1 등)과 해시(#...) 는 그대로 보존한다. */
  function cleanUrl() {
    try {
      var p = location.pathname, clean = null;
      if (/\/index\.html$/i.test(p)) clean = p.replace(/index\.html$/i, '');
      else if (/\.html$/i.test(p)) clean = p.replace(/\.html$/i, '');
      if (!clean || clean === p) return;
      history.replaceState(history.state, '', clean + location.search + location.hash);
    } catch (e) { /* replaceState 를 막는 환경(일부 인앱 브라우저)에서는 그냥 둔다 */ }
  }
  cleanUrl();

  /* ---- 상단·서브 탭: 선택된 탭이 모바일 가로 스크롤에서 잘리지 않도록 가운데로 ---- */
  function centerBar(bar) {
    var el = typeof bar === 'string' ? document.querySelector(bar) : bar;
    if (!el) return;
    var active = el.querySelector('.active');
    if (!active) return;
    var max = el.scrollWidth - el.clientWidth;
    if (max <= 1) { el.scrollLeft = 0; return; }
    if (!el.getBoundingClientRect().width) return; /* 아직 그려지지 않았으면 건드리지 않는다 */
    var er = el.getBoundingClientRect();
    var ar = active.getBoundingClientRect();
    var x = el.scrollLeft + (ar.left - er.left) - (el.clientWidth - ar.width) / 2;
    el.scrollLeft = Math.max(0, Math.min(max, Math.round(x)));
  }

  function centerAll() {
    document.querySelectorAll('.sub-nav-tabs').forEach(function (el) { centerBar(el); });
  }

  /* 한 프레임에 한 번만 정렬 (연속된 DOM 변경·리사이즈에 대응) */
  var centerScheduled = false;
  function scheduleCenter() {
    if (centerScheduled) return;
    centerScheduled = true;
    (window.requestAnimationFrame || function (f) { setTimeout(f, 16); })(function () {
      centerScheduled = false;
      centerAll();
    });
  }

  /* 탭이 새로 그려지거나 활성 탭이 바뀌거나 탭 바 폭이 달라질 때만 다시 가운데로 */
  function watchBars() {
    document.querySelectorAll('.sub-nav-tabs').forEach(function (bar) {
      if (window.MutationObserver) {
        new MutationObserver(scheduleCenter).observe(bar, {
          childList: true, subtree: true, attributes: true, attributeFilter: ['class']
        });
      }
      if (window.ResizeObserver) {
        var lastW = bar.clientWidth;
        new ResizeObserver(function () {
          if (bar.clientWidth === lastW) return;
          lastW = bar.clientWidth;
          scheduleCenter();
        }).observe(bar);
      }
    });
  }

  window.SafetyNav = { center: centerBar, centerAll: centerAll };

  /* 내비 이모지는 스크린리더가 읽지 않게 감싼다 */
  function hideNavEmoji() {
    document.querySelectorAll('.nav-tabs a, .sub-nav-tabs a, .sub-nav-tabs button').forEach(function (a) {
      if (a.querySelector('.emo')) return;
      var t = a.textContent;
      var re;
      try { re = new RegExp('^(\\p{Extended_Pictographic}[\\u200d\\ufe0f\\u20e3]*)\\s*', 'u'); }
      catch (e) { return; }
      var m = t.match(re);
      if (!m) return;
      a.textContent = '';
      var sp = document.createElement('span');
      sp.className = 'emo';
      sp.setAttribute('aria-hidden', 'true');
      sp.textContent = m[1];
      a.appendChild(sp);
      a.appendChild(document.createTextNode(' ' + t.slice(m[0].length)));
    });
  }

  /* ---- 상단 6묶음 메뉴: 드롭다운 열고 닫기 + 모바일 '전체 도구' 펼침 ---- */
  function bootNavMenus() {
    var nav = document.querySelector('.nav-tabs');
    if (!nav) return;
    var groups = Array.prototype.slice.call(nav.querySelectorAll('.nav-group'));
    var allBtn = nav.querySelector('.nav-all-btn');
    if (!groups.length) return;

    function closeGroups(except) {
      groups.forEach(function (g) {
        if (g === except) return;
        g.classList.remove('open');
        var b = g.querySelector('.nav-group-btn[aria-expanded]');
        if (b) b.setAttribute('aria-expanded', 'false');
      });
    }
    groups.forEach(function (g) {
      var b = g.querySelector('.nav-group-btn[aria-expanded]');
      if (!b) return;
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var open = !g.classList.contains('open');
        closeGroups(g);
        g.classList.toggle('open', open);
        b.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
    if (allBtn) {
      allBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var open = !nav.classList.contains('open');
        nav.classList.toggle('open', open);
        allBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (!open) closeGroups(null);
      });
    }
    document.addEventListener('click', function (ev) {
      if (!nav.contains(ev.target)) closeGroups(null);
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      closeGroups(null);
      if (nav.classList.contains('open')) {
        nav.classList.remove('open');
        if (allBtn) allBtn.setAttribute('aria-expanded', 'false');
      }
    });
    nav.addEventListener('click', function (ev) {
      var a = ev.target.closest ? ev.target.closest('.nav-menu a') : null;
      if (a) closeGroups(null);
    });
    /* 화면 폭이 바뀌면 열려 있던 모바일 펼침·드롭다운을 정리 */
    if (window.matchMedia) {
      var mq = window.matchMedia('(min-width: 760px)');
      var onChange = function () {
        if (mq.matches) {
          nav.classList.remove('open');
          if (allBtn) allBtn.setAttribute('aria-expanded', 'false');
        } else {
          closeGroups(null);
        }
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  function bootNav() {
    hideNavEmoji();  /* 이모지를 먼저 감싸 글자 폭을 확정하고 */
    centerAll();     /* 그 폭으로 가운데 정렬 */
    watchBars();
    bootNavMenus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootNav);
  } else {
    bootNav();
  }
  window.addEventListener('load', scheduleCenter);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(scheduleCenter).catch(function () {});  /* 웹폰트 적용 뒤 폭이 바뀌므로 재정렬 */
  }
  window.addEventListener('pageshow', function (e) { if (e.persisted) scheduleCenter(); });



  /* ---- 푸터 신뢰 표기: 페이지별 날짜를 여기 한 곳에서 관리한다 ----
     law: 마지막으로 법령과 대조한 날(없으면 생략), upd: 최근 수정일.
     경로는 확장자 없는 clean URL 기준. */
  var PAGE_TRUST = {
    '/': { upd: '2026.12.19' },
    '/accident-rate': { law: '2026.12.18', upd: '2026.12.19' },
    '/appointment': { law: '2026.12.18', upd: '2026.12.19' },
    '/fire-map': { law: '2026.12.18', upd: '2026.12.19' },
    '/hood': { law: '2026.12.18', upd: '2026.12.19' },
    '/law-changes': { law: '2026.12.18', upd: '2026.12.19' },
    '/inspection': { law: '2026.12.14', upd: '2026.12.19' },
    '/special-education': { law: '2026.12.15', upd: '2026.12.19' },
    '/hazard-cycle': { law: '2026.12.08', upd: '2026.12.19' },
    '/education-type': { law: '2026.12.19', upd: '2026.12.19' },
    '/first-duty': { law: '2026.12.19', upd: '2026.12.19' },
    '/agency-grade': { law: '2026.12.19', upd: '2026.12.19' },
    '/msds': { law: '2026.12.15', upd: '2026.12.19' },
    '/msds-ledger': { law: '2026.12.15', upd: '2026.12.19' },
    '/penalty': { upd: '2026.12.19' },
    '/pressure': { upd: '2026.12.19' },
    '/privacy': { upd: '2026.12.19' },
    '/inquiry': { upd: '2026.12.19' }
  };
  function renderFooterTrust() {
    var el = document.getElementById('footer-trust');
    if (!el) return;
    var path = String(location.pathname || '/').replace(/\.html$/i, '').replace(/\/index$/i, '/');
    if (path.length > 1) path = path.replace(/\/+$/, '');
    var t = PAGE_TRUST[path] || { upd: '2026.12.19' };
    var bits = [];
    if (t.law) bits.push('법령 확인일 ' + t.law);
    if (t.upd) bits.push('최근 업데이트 ' + t.upd);
    el.textContent = bits.join(' · ');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderFooterTrust);
  else renderFooterTrust();

  if (!CONFIGURED) return;

  /* ---- 내부 방문 통계 (화면 비노출) ----
     예전 상단/푸터의 '👥 오늘 N명 · 누적 N명' 배지는 2026-12-19에 내렸다.
     통계는 내부 참고용으로만 남기되, 화면에는 어떤 숫자도 그리지 않고
     이 브라우저에서 하루 한 번 POST hit 만 조용히 보낸다. */
  function todayKey() {
    var d = new Date();
    return 'st_visit_' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  /* 내부 트래픽 제외 가드 — GA4 스크립트와 같은 규칙·같은 저장소 키(st_notrack)를 쓴다.
     주소에 ?my=1 을 붙이면 이 브라우저는 제외 플래그를 저장하고(?my=0 이면 해제),
     자동화 브라우저(navigator.webdriver)도 제외한다. */
  function isExcluded() {
    var no = (navigator.webdriver === true);
    try {
      var m = location.search.match(/[?&]my=([01])/);
      if (m) {
        if (m[1] === '1') localStorage.setItem('st_notrack', '1');
        else localStorage.removeItem('st_notrack');
      }
      if (localStorage.getItem('st_notrack') === '1') no = true;
    } catch (e) {}
    return no;
  }

  /* 같은 브라우저에서는 하루 한 번만 집계되도록 localStorage를 쓰고, 지난 날짜 키는 정리한다 */
  function countKey() {
    try {
      var keep = todayKey();
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && k.indexOf('st_visit_') === 0 && k !== keep) localStorage.removeItem(k);
      }
      return { get: function () { return localStorage.getItem(keep); }, set: function () { localStorage.setItem(keep, '1'); } };
    } catch (e) {
      return { get: function () { return null; }, set: function () {} };
    }
  }

  var store = countKey();
  if (store.get() !== '1' && !isExcluded()) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ type: 'hit' }),
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) { return r && r.ok ? r.json() : null; })
      .then(function (res) { if (res && res.ok) store.set(); })
      .catch(function () {})
      .finally(function () { if (timer) clearTimeout(timer); });
  }
})();
