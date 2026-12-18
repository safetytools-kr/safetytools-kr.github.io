/* 세이프티툴즈 — 첫 선임 체크리스트 (first-duty.html)
   체크 상태는 localStorage 한 키(st.firstDuty.v1)에만 저장하고 서버로 보내지 않는다. */
(function () {
  'use strict';

  var KEY = 'st.firstDuty.v1';
  var ROLES = ['safety', 'health'];
  var LABEL = { safety: '안전관리자', health: '보건관리자' };

  var root = document.getElementById('fd-progress');
  if (!root) return;

  var els = {
    num: document.getElementById('fd-prog-num'),
    sub: document.getElementById('fd-prog-sub'),
    label: document.getElementById('fd-prog-label'),
    bar: document.getElementById('fd-bar'),
    fill: document.getElementById('fd-bar-fill'),
    hide: document.getElementById('fd-hide-done'),
    saved: document.getElementById('fd-saved'),
    nosave: document.getElementById('fd-nosave'),
    reset: document.getElementById('fd-reset'),
    print: document.getElementById('fd-print')
  };

  var state = { v: 1, tab: 'safety', items: {}, open: {}, hideDone: false };
  var storageOK = true;
  var savedTimer = null;

  function today() {
    var d = new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  function shortDate(s) {
    var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return '';
    return parseInt(m[1], 10) + '/' + parseInt(m[2], 10);
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      if (o.items && typeof o.items === 'object') state.items = o.items;
      if (o.open && typeof o.open === 'object') state.open = o.open;
      if (o.tab === 'health' || o.tab === 'safety') state.tab = o.tab;
      state.hideDone = !!o.hideDone;
    } catch (e) { /* 저장값이 깨졌으면 빈 상태로 시작 */ }
  }

  function save() {
    if (!storageOK) return;
    try {
      state.updated = today();
      localStorage.setItem(KEY, JSON.stringify(state));
      if (els.saved) {
        els.saved.hidden = false;
        els.saved.textContent = '저장됨';
        clearTimeout(savedTimer);
        savedTimer = setTimeout(function () { els.saved.hidden = true; }, 1400);
      }
    } catch (e) {
      storageOK = false;
      if (els.nosave) els.nosave.hidden = false;
    }
  }

  function itemState(id) { return state.items[id] || null; }

  function panel(role) { return document.getElementById('panel-' + role); }

  function itemsIn(role) {
    var p = panel(role);
    return p ? Array.prototype.slice.call(p.querySelectorAll('.fd-item')) : [];
  }

  function paintItem(el) {
    var id = el.getAttribute('data-id');
    var st = itemState(id);
    var chk = el.querySelector('.fd-chk');
    var na = el.querySelector('.fd-na');
    var date = el.querySelector('.fd-date');
    var s = st ? st.st : '';
    el.classList.toggle('done', s === 'done');
    el.classList.toggle('na', s === 'na');
    if (chk) chk.checked = s === 'done';
    if (na) na.setAttribute('aria-pressed', s === 'na' ? 'true' : 'false');
    if (date) date.textContent = s === 'done' ? (shortDate(st.d) ? shortDate(st.d) + ' 확인' : '확인') : (s === 'na' ? '해당 없음' : '');
  }

  function counts(role) {
    var its = itemsIn(role);
    var done = 0, na = 0;
    its.forEach(function (el) {
      var st = itemState(el.getAttribute('data-id'));
      if (st && st.st === 'done') done++;
      else if (st && st.st === 'na') na++;
    });
    return { total: its.length, done: done, na: na };
  }

  function paintStages(role) {
    for (var s = 1; s <= 3; s++) {
      var det = document.getElementById(role + '-' + s);
      if (!det) continue;
      var its = Array.prototype.slice.call(det.querySelectorAll('.fd-item'));
      var done = 0, na = 0;
      its.forEach(function (el) {
        var st = itemState(el.getAttribute('data-id'));
        if (st && st.st === 'done') done++;
        else if (st && st.st === 'na') na++;
      });
      var cnt = det.querySelector('.fd-stage-cnt');
      var bar = det.querySelector('.fd-stage-bar i');
      var base = its.length - na;
      if (cnt) cnt.textContent = done + '/' + base;
      if (bar) bar.style.width = (base > 0 ? Math.round(done / base * 100) : 0) + '%';
    }
  }

  function activeRole() { return state.tab === 'health' ? 'health' : 'safety'; }

  function paintProgress() {
    var role = activeRole();
    var c = counts(role);
    var base = c.total - c.na;
    var pct = base > 0 ? Math.round(c.done / base * 100) : 0;
    if (els.label) els.label.textContent = LABEL[role] + ' 진행률';
    if (els.num) els.num.innerHTML = c.done + ' / ' + base + ' 완료' + (c.na ? '<small>해당 없음 ' + c.na + '개 제외</small>' : '');
    if (els.sub) els.sub.textContent = '해당 없음 ' + c.na + '개 제외 · 체크한 내용은 이 브라우저에만 저장됩니다.';
    if (els.bar) {
      els.bar.setAttribute('aria-valuenow', String(c.done));
      els.bar.setAttribute('aria-valuemax', String(base));
      els.bar.setAttribute('aria-label', LABEL[role] + ' 체크리스트 진행률');
    }
    if (els.fill) els.fill.style.width = pct + '%';
    root.setAttribute('data-role', role);
  }

  function paintRole(role) {
    if (role) { paintStages(role); paintProgress(); }
  }

  function setTab(role, opts) {
    if (ROLES.indexOf(role) < 0) role = 'safety';
    state.tab = role;
    ROLES.forEach(function (r) {
      var btn = document.getElementById('tab-btn-' + r);
      var pan = panel(r);
      var on = r === role;
      if (btn) {
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
        btn.tabIndex = on ? 0 : -1;
      }
      if (pan) pan.hidden = !on;
    });
    paintProgress();
    if (!opts || !opts.noHash) {
      try { history.replaceState(history.state, '', '#' + role); } catch (e) {}
    }
    if (!opts || !opts.noSave) save();
  }

  function applyHideDone() {
    document.body.classList.toggle('fd-hide-done', !!state.hideDone);
    if (els.hide) els.hide.checked = !!state.hideDone;
  }

  /* 첫 화면: 저장된 펼침 상태가 있으면 그대로, 없으면 ①만 열고 ②③은 닫는다.
     재방문(체크 기록 있음)이면 완료되지 않은 항목이 남은 첫 단계를 연다. */
  function initStages() {
    var anySaved = Object.keys(state.items).length > 0;
    ROLES.forEach(function (role) {
      [1, 2, 3].forEach(function (s) {
        var det = document.getElementById(role + '-' + s);
        if (!det) return;
        var key = role + '-' + s;
        if (typeof state.open[key] === 'boolean') det.open = state.open[key];
      });
    });
    if (!anySaved) return;
    ROLES.forEach(function (role) {
      var roleHasOwn = Object.keys(state.items).some(function (k) { return k.charAt(0) === role.charAt(0); });
      if (!roleHasOwn) return;
      for (var s = 1; s <= 3; s++) {
        var det = document.getElementById(role + '-' + s);
        if (!det) continue;
        var its = Array.prototype.slice.call(det.querySelectorAll('.fd-item'));
        var pending = its.some(function (el) {
          var st = itemState(el.getAttribute('data-id'));
          return !st;
        });
        if (pending) {
          if (typeof state.open[role + '-' + s] !== 'boolean') det.open = true;
          break;
        }
      }
    });
  }

  /* ── 이벤트 연결 ─────────────────────────────────────────── */
  document.querySelectorAll('.fd-panel .fd-item').forEach(function (el) {
    paintItem(el);
    var chk = el.querySelector('.fd-chk');
    if (chk) {
      chk.addEventListener('change', function () {
        var id = el.getAttribute('data-id');
        if (chk.checked) state.items[id] = { st: 'done', d: today() };
        else delete state.items[id];
        paintItem(el);
        paintRole(activeRole());
        save();
      });
    }
    var na = el.querySelector('.fd-na');
    if (na) {
      na.addEventListener('click', function () {
        var id = el.getAttribute('data-id');
        var cur = itemState(id);
        if (cur && cur.st === 'na') delete state.items[id];
        else state.items[id] = { st: 'na' };
        paintItem(el);
        paintRole(activeRole());
        save();
      });
    }
    var more = el.querySelector('.fd-more');
    if (more) {
      more.addEventListener('toggle', function () {
        if (!more.open) return;
        var p = el.closest('.fd-panel');
        if (p) p.querySelectorAll('.fd-more[open]').forEach(function (m) { if (m !== more) m.open = false; });
      });
    }
  });

  ROLES.forEach(function (role) {
    [1, 2, 3].forEach(function (s) {
      var det = document.getElementById(role + '-' + s);
      if (!det) return;
      det.addEventListener('toggle', function () {
        state.open[role + '-' + s] = det.open;
        save();
      });
    });
  });

  ROLES.forEach(function (role) {
    var btn = document.getElementById('tab-btn-' + role);
    if (!btn) return;
    btn.addEventListener('click', function () { setTab(role); });
    btn.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      var next = role === 'safety' ? 'health' : 'safety';
      setTab(next);
      var nb = document.getElementById('tab-btn-' + next);
      if (nb) nb.focus();
    });
  });

  if (els.hide) {
    els.hide.addEventListener('change', function () {
      state.hideDone = els.hide.checked;
      applyHideDone();
      save();
    });
  }

  if (els.reset) {
    els.reset.addEventListener('click', function () {
      if (!window.confirm('두 탭의 체크 상태를 모두 지웁니다. 되돌릴 수 없습니다.')) return;
      state.items = {};
      save();
      document.querySelectorAll('.fd-panel .fd-item').forEach(paintItem);
      paintStages('safety'); paintStages('health'); paintProgress();
      var t = document.getElementById('toast');
      if (t) { t.textContent = '체크 상태를 초기화했습니다.'; t.classList.add('show'); setTimeout(function () { t.classList.remove('show'); }, 1800); }
    });
  }

  /* 인쇄: 모든 details 를 펼쳤다가 인쇄 후 원래대로 */
  var savedOpen = null;
  function openAll() {
    savedOpen = [];
    document.querySelectorAll('details').forEach(function (d) { savedOpen.push([d, d.open]); d.open = true; });
  }
  function restoreOpen() {
    if (!savedOpen) return;
    savedOpen.forEach(function (p) { p[0].open = p[1]; });
    savedOpen = null;
  }
  if (els.print) els.print.addEventListener('click', function () { window.print(); });
  window.addEventListener('beforeprint', openAll);
  window.addEventListener('afterprint', restoreOpen);

  /* ── 시작 ───────────────────────────────────────────────── */
  load();
  document.querySelectorAll('.fd-panel .fd-item').forEach(paintItem);
  var hash = (location.hash || '').replace('#', '');
  var startRole = (hash === 'safety' || hash === 'health') ? hash : state.tab;
  applyHideDone();
  initStages();
  setTab(startRole, { noSave: true, noHash: !(hash === 'safety' || hash === 'health') });
  paintStages('safety'); paintStages('health');
  paintProgress();

  /* ?my=1 이 아닌 일반 방문에서 저장이 막힌 브라우저면 안내 */
  try {
    localStorage.setItem('__st_probe', '1'); localStorage.removeItem('__st_probe');
  } catch (e) {
    storageOK = false;
    if (els.nosave) els.nosave.hidden = false;
  }
})();
