/* SafetyTools 공통 스크립트 — 상단 내비 스크롤 위치 + 백엔드 주소 + 오늘 방문자 수 */
(function () {
  // 배포 후 Apps Script 웹앱 주소로 채웁니다.
  var API = 'https://script.google.com/macros/s/AKfycbyGUTByVHnKC55RgDc7ieEnJY-rjOqgN2NbWCadajIoPPL2nqIId_XpUV_kvHIaGUlN/exec';
  var CONFIGURED = API.indexOf('PLACEHOLDER') < 0;
  window.SAFETYTOOLS_API = CONFIGURED ? API : '';

  /* ---- 상단·서브 탭: 선택된 탭이 모바일 가로 스크롤에서 잘리지 않도록 가운데로 ---- */
  function centerBar(bar) {
    var el = typeof bar === 'string' ? document.querySelector(bar) : bar;
    if (!el) return;
    var active = el.querySelector('.active');
    if (!active) return;
    if (el.scrollWidth <= el.clientWidth + 1) { el.scrollLeft = 0; return; }
    var er = el.getBoundingClientRect();
    var ar = active.getBoundingClientRect();
    el.scrollLeft += (ar.left - er.left) - (er.width - ar.width) / 2;
  }

  function centerAll() {
    document.querySelectorAll('.nav-tabs, .sub-nav-tabs').forEach(function (el) { centerBar(el); });
  }

  window.SafetyNav = { center: centerBar, centerAll: centerAll };

  function bootNav() {
    centerAll();
    setTimeout(centerAll, 80);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootNav);
  } else {
    bootNav();
  }
  window.addEventListener('load', bootNav);
  window.addEventListener('resize', centerAll);

  function $(id) { return document.getElementById(id); }

  if (!CONFIGURED) return;

  function todayKey() {
    var d = new Date();
    return 'st_visit_' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function showCount(n) {
    var wrap = $('today-visitors');
    var num = $('today-count');
    if (!wrap || !num) return;
    if (typeof n !== 'number' || !isFinite(n) || n < 0) { wrap.hidden = true; return; }
    num.textContent = String(n);
    wrap.hidden = false;
  }

  function hide() {
    var wrap = $('today-visitors');
    if (wrap) wrap.hidden = true;
  }

  function req(url, body) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 5000);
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
    if (!$('today-visitors')) return;
    var counted = false;
    try { counted = sessionStorage.getItem(todayKey()) === '1'; } catch (e) {}
    var p = counted
      ? req(API + '?action=today')
      : req(API, { type: 'hit' });
    p.then(function (res) {
      if (!res || !res.ok) { hide(); return; }
      if (typeof res.count === 'number') {
        if (!counted) { try { sessionStorage.setItem(todayKey(), '1'); } catch (e) {} }
        showCount(res.count);
      } else {
        hide();
      }
    }).catch(hide);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
})();
