/* SafetyTools 공통 스크립트 — 상단 내비 스크롤 위치 + 백엔드 주소 + 오늘 방문자 수 */
(function () {
  // 배포 후 Apps Script 웹앱 주소로 채웁니다.
  var API = 'https://script.google.com/macros/s/AKfycbyGUTByVHnKC55RgDc7ieEnJY-rjOqgN2NbWCadajIoPPL2nqIId_XpUV_kvHIaGUlN/exec';
  var CONFIGURED = API.indexOf('PLACEHOLDER') < 0;
  window.SAFETYTOOLS_API = CONFIGURED ? API : '';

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

  function $(id) { return document.getElementById(id); }

  if (!CONFIGURED) return;

  function todayKey() {
    var d = new Date();
    return 'st_visit_' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  /* 내부 트래픽 제외 가드 — GA4 스크립트와 같은 규칙·같은 저장소 키(st_notrack)를 쓴다.
     주소에 ?my=1 을 붙이면 이 브라우저는 제외 플래그를 저장하고(?my=0 이면 해제),
     자동화 브라우저(navigator.webdriver)도 제외한다.
     제외된 브라우저는 방문자 카운터에 POST hit 을 보내지 않고 오늘 숫자만 읽어 표시한다. */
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

  var MIN_SHOW = 1; /* 하루 1명 이상이면 바로 표시 (0명일 때는 숨김) */
  var CACHE_KEY = 'st_visitor_cache'; /* 페이지를 옮겨도 배지가 깜빡이지 않게 마지막 숫자를 담아 둔다 */
  var DIGITS = '0123456789';

  function fmtNum(n) {
    try { return Math.round(n).toLocaleString('ko-KR'); } catch (e) { return String(Math.round(n)); }
  }

  function localDateStr() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  /* 지금 화면에 그려진 값 — 서버 응답이 캐시로 그린 값과 같으면 숫자를 다시 돌리지 않는다 */
  var shown = { count: null, total: null };

  /* 날짜가 오늘이면 { count, total } 둘 다, 지난 날짜면 누적(total)만 즉시 보여 줄 수 있게 읽는다 */
  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object' || !o.date) return null;
      var c = (typeof o.count === 'number' && isFinite(o.count)) ? o.count : null;
      var t = (typeof o.total === 'number' && isFinite(o.total)) ? o.total : null;
      if (c === null && t === null) return null;
      if (o.date === localDateStr()) return { count: c, total: t, stale: false };
      return { count: null, total: t, stale: true };
    } catch (e) { return null; }
  }

  function writeCache(count, total) {
    try {
      var c = (typeof count === 'number' && isFinite(count)) ? count : null;
      var t = (typeof total === 'number' && isFinite(total)) ? total : null;
      if (c === null && t === null) return;
      localStorage.setItem(CACHE_KEY, JSON.stringify({ date: localDateStr(), count: c, total: t }));
    } catch (e) {}
  }

  function prefersReduced() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  /* 숫자 하나(예: 1,234)를 자릿수별 슬롯으로 만든다.
     자리마다 0~9 두 바퀴짜리 트랙을 넣고 --pos 만큼 위로 굴린다.
     직전 값과 같은 자리는 멈춰 두고, 바뀐 자리만 한 바퀴 넘게 굴려 목표 숫자에 멈춘다.
     (자리는 오른쪽 끝=1의 자리 기준으로 맞춘다) */
  function buildRollingNum(id, value, prevValue, tracks) {
    var str = fmtNum(value);
    var b = document.createElement('b');
    b.id = id;
    b.className = 'roll-num';
    b.setAttribute('aria-label', str);
    var prevStr = (typeof prevValue === 'number') ? fmtNum(prevValue) : null;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      if (ch < '0' || ch > '9') {
        var sep = document.createElement('span');
        sep.className = 'roll-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = ch;
        b.appendChild(sep);
        continue;
      }
      var fromRight = str.length - 1 - i;
      var pIdx = prevStr ? prevStr.length - 1 - fromRight : -1;
      var prevCh = pIdx >= 0 ? prevStr.charAt(pIdx) : '';
      var prevDigit = (prevCh >= '0' && prevCh <= '9') ? +prevCh : null;
      var target = +ch;

      var slot = document.createElement('span');
      slot.className = 'roll-slot';
      slot.setAttribute('aria-hidden', 'true');
      var track = document.createElement('span');
      track.className = 'roll-track';
      for (var k = 0; k < 20; k++) {
        var d = document.createElement('span');
        d.textContent = DIGITS.charAt(k % 10);
        track.appendChild(d);
      }
      if (prevDigit !== null && prevDigit === target) {
        track.style.setProperty('--pos', String(target)); /* 그대로인 자리는 정지 */
      } else {
        track.style.setProperty('--pos', String(prevDigit === null ? 0 : prevDigit));
        tracks.push({ el: track, to: 10 + target }); /* 한 바퀴 굴린 뒤 목표 자리에 */
      }
      slot.appendChild(track);
      b.appendChild(slot);
    }
    return b;
  }

  /* 오늘 방문 수와 누적 방문 수를 함께 그린다.
     - 둘 다 0 이하면 배지 자체를 숨긴다
     - 오늘 0명·누적 N명이면 '누적 N명'만 보여 0명을 노출하지 않는다
     - animate: true 이면 바뀐 숫자가 위아래로 슬롯머신처럼 굴러 목표 값에 멈춘다
     HTML을 고치지 않고 여기서 DOM을 다시 그리므로 모든 페이지에 같이 적용된다. */
  function showCounts(count, total, opts) {
    var wrap = $('today-visitors');
    if (!wrap) return;
    var animate = !!(opts && opts.animate) && !prefersReduced();
    var c = (typeof count === 'number' && isFinite(count) && count >= MIN_SHOW) ? Math.round(count) : null;
    var t = (typeof total === 'number' && isFinite(total) && total >= MIN_SHOW) ? Math.round(total) : null;
    if (c === null && t === null) { wrap.hidden = true; shown.count = null; shown.total = null; return; }
    /* 이미 그려진 값과 같으면 다시 그리지도, 숫자를 다시 돌리지도 않는다 */
    if (!wrap.hidden && shown.count === c && shown.total === t) return;
    var prev = { count: shown.count, total: shown.total };
    /* 좁은 화면(휴대폰)에서는 '명'을 빼서 한 줄에 들어가게 한다 */
    var unit = (window.innerWidth || document.documentElement.clientWidth) < 420 ? '' : '명';
    var tracks = [];
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
    wrap.appendChild(document.createTextNode('👥 '));
    if (c !== null) {
      wrap.appendChild(document.createTextNode('오늘 '));
      wrap.appendChild(animate
        ? buildRollingNum('today-count', c, prev.count, tracks)
        : plainNum('today-count', c));
      wrap.appendChild(document.createTextNode(unit));
    }
    if (t !== null) {
      if (c !== null) wrap.appendChild(document.createTextNode(' · '));
      wrap.appendChild(document.createTextNode('누적 '));
      wrap.appendChild(animate
        ? buildRollingNum('total-count', t, prev.total, tracks)
        : plainNum('total-count', t));
      wrap.appendChild(document.createTextNode(unit));
    }
    wrap.hidden = false;
    shown.count = c;
    shown.total = t;
    if (tracks.length) {
      void wrap.offsetWidth; /* 출발 위치를 먼저 반영시킨 뒤 목표 위치로 옮겨 트랜지션을 시작 */
      for (var i = 0; i < tracks.length; i++) tracks[i].el.style.setProperty('--pos', String(tracks[i].to));
    }
  }

  function plainNum(id, value) {
    var b = document.createElement('b');
    b.id = id;
    b.textContent = fmtNum(value);
    return b;
  }

  function hide() {
    var wrap = $('today-visitors');
    if (wrap) wrap.hidden = true;
  }

  function req(url, body) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 8000); /* Apps Script 첫 호출(콜드 스타트)이 느릴 때가 있어 8초까지 기다린다 */
    var opts = { signal: ctrl.signal, cache: 'no-store' };
    if (body) {
      opts.method = 'POST';
      opts.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (r) { return r.json(); })
      .finally(function () { clearTimeout(timer); });
  }

  function run() {
    var wrap = $('today-visitors');
    if (!wrap) return;
    /* 캐시가 있으면 서버 응답을 기다리지 않고 먼저 그린다 — 페이지를 옮겨도 배지가 깜빡이지 않는다.
       오늘 날짜 캐시면 오늘·누적 둘 다, 지난 날짜 캐시면 누적만 먼저 보여 준다. */
    var cached = readCache();
    var fromCache = false;
    if (cached) {
      if (!cached.stale) {
        showCounts(cached.count, cached.total, { animate: false });
        fromCache = !wrap.hidden;
      } else if (cached.total !== null) {
        showCounts(null, cached.total, { animate: false });
        fromCache = !wrap.hidden;
      }
    }
    var store = countKey();
    var counted = store.get() === '1';
    var excluded = isExcluded();
    /* my=1(내부·검증 접속)이거나 오늘 이미 집계된 브라우저면 hit 없이 오늘 숫자만 읽는다 */
    var skipHit = excluded || counted;
    var showFail = function () { if (!fromCache) hide(); }; /* 캐시로 이미 보이고 있으면 지우지 않는다 */
    var p = skipHit
      ? req(API + '?action=today&t=' + Date.now())
      : req(API, { type: 'hit' });
    p.then(function (res) {
      if (!res || !res.ok) { showFail(); return; }
      if (typeof res.count === 'number' || typeof res.total === 'number') {
        if (!skipHit) { store.set(); }
        writeCache(res.count, res.total);
        showCounts(res.count, res.total, { animate: true });
      } else {
        showFail();
      }
    }).catch(showFail);
  }

  if (document.readyState === 'loading') {
    /* 스크립트가 본문 끝에 있어 헤더는 이미 그려져 있다 — 캐시 숫자를 바로 보여 주고,
       아직 헤더가 없으면 DOMContentLoaded 뒤에 시작한다 */
    if ($('today-visitors')) run();
    else document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
})();
