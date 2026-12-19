// «ФотоМания» — счётчик посещений и админ-панель (статистика).
// Сайт статический (GitHub Pages), поэтому общий счётчик посещений хранится на бесплатном
// внешнем сервисе abacus.jasoncameron.dev. Если сервис недоступен, панель показывает
// последние сохранённые значения или локальный счётчик этого браузера.
(function () {
  'use strict';

  const API = 'https://abacus.jasoncameron.dev';
  const NS = 'fotomania-ponchik-7f3a';
  const TOTAL_KEY = 'visits';
  const DAY_PREFIX = 'day-';
  const LOCAL_KEY = 'fotomania_visits_v1';
  const AUTH_KEY = 'fotomania_admin_ok';
  // Пароль для входа в админ-панель хранится только в виде хеша (SHA-256 + запасной FNV-1a
  // для окружений без crypto.subtle, например при открытии файла с диска).
  const PASS_SHA256 = 'b4541abdaefd32248d750e8e03569b704dccde1d24d7d5a56a4a1b3f63cefac4';
  const PASS_FNV = 'fa85914f';

  const $ = (s, r) => (r || document).querySelector(s);
  const pad2 = (n) => String(n).padStart(2, '0');
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function play(name) { try { if (window.Sound && Sound.play) Sound.play(name); } catch (e) {} }

  // ---------- ДАТЫ И СКЛОНЕНИЯ ----------
  const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  const VISITS = ['посещение', 'посещения', 'посещений'];
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function plural(n, forms) {
    const a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  }
  function timeStr(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }

  // ---------- ХРАНИЛИЩЕ БРАУЗЕРА ----------
  function readLocal() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}; } catch (e) { return {}; }
  }
  function writeLocal(data) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)); } catch (e) {}
  }

  // ---------- СЧЁТЧИК (ВНЕШНИЙ API) ----------
  function apiUrl(action, key) { return API + '/' + action + '/' + encodeURIComponent(NS) + '/' + encodeURIComponent(key); }
  async function fetchJson(url) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
    try {
      const res = await fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      if (res.status === 404) return 0; // ключ ещё не создан — посещений 0
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const value = Number(json && json.value);
      return isFinite(value) ? value : 0;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  const apiGet = (key) => fetchJson(apiUrl('get', key));
  const apiHit = (key) => fetchJson(apiUrl('hit', key));

  let tracked = false;
  async function trackVisit() {
    if (tracked) return;
    tracked = true;
    const today = dayKey(new Date());
    const local = readLocal();
    local.visits = (Number(local.visits) || 0) + 1;
    local.days = local.days || {};
    local.days[today] = (Number(local.days[today]) || 0) + 1;
    local.last = today;
    writeLocal(local);
    try {
      const res = await Promise.all([apiHit(TOTAL_KEY), apiHit(DAY_PREFIX + today)]);
      const cur = readLocal();
      cur.remote = cur.remote || {};
      cur.remote.total = res[0];
      cur.remote.days = cur.remote.days || {};
      cur.remote.days[today] = res[1];
      cur.remote.synced = Date.now();
      writeLocal(cur);
    } catch (e) { /* нет связи — не страшно, посчитаем локально */ }
  }

  function buildStats(keys, total, daysMap, source, online) {
    const days = keys.map((k) => {
      const p = k.split('-').map(Number);
      const dt = new Date(p[0], p[1] - 1, p[2]);
      return { key: k, weekday: WEEKDAYS[dt.getDay()], label: p[2] + '.' + pad2(p[1]), count: Math.max(0, Number(daysMap[k]) || 0) };
    });
    const today = days[days.length - 1];
    const week = days.reduce((s, d) => s + d.count, 0);
    return { total: Math.max(0, Number(total) || 0), today: today.count, week, days, source, online };
  }

  async function getStats() {
    const now = new Date();
    const keys = [];
    for (let i = 6; i >= 0; i--) keys.push(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
    const local = readLocal();
    const cached = local.remote || {};
    try {
      const res = await Promise.all([apiGet(TOTAL_KEY)].concat(keys.map((k) => apiGet(DAY_PREFIX + k))));
      const fresh = { total: res[0], days: Object.assign({}, cached.days || {}), synced: Date.now() };
      keys.forEach((k, i) => { fresh.days[k] = res[i + 1]; });
      local.remote = fresh;
      writeLocal(local);
      return buildStats(keys, fresh.total, fresh.days, 'remote', true);
    } catch (e) { /* сервис недоступен — используем сохранённое */ }
    if (typeof cached.total === 'number') return buildStats(keys, cached.total, cached.days || {}, 'remote-cache', false);
    return buildStats(keys, local.visits || 0, local.days || {}, 'local', false);
  }

  // ---------- ПАРОЛЬ ----------
  let authedMem = false;
  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  function fnvHex(text) {
    let h = 2166136261;
    for (const ch of text) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return (h >>> 0).toString(16);
  }
  async function checkPassword(input) {
    const value = String(input || '').trim();
    if (!value) return false;
    try {
      if (window.crypto && crypto.subtle && window.TextEncoder) return (await sha256Hex(value)) === PASS_SHA256;
    } catch (e) {}
    return fnvHex(value) === PASS_FNV;
  }
  function isAuthed() {
    try { return sessionStorage.getItem(AUTH_KEY) === '1'; } catch (e) { return authedMem; }
  }
  function setAuthed(v) {
    authedMem = !!v;
    try { if (v) sessionStorage.setItem(AUTH_KEY, '1'); else sessionStorage.removeItem(AUTH_KEY); } catch (e) {}
  }

  // ---------- ОКНО ВВОДА ПАРОЛЯ ----------
  let gateEl = null;
  function ensureGate() {
    if (gateEl) return gateEl;
    gateEl = document.createElement('div');
    gateEl.className = 'admin-gate';
    gateEl.id = 'adminGate';
    gateEl.hidden = true;
    gateEl.innerHTML =
      '<div class="admin-gate__overlay" data-close></div>' +
      '<form class="admin-gate__box" id="adminGateForm" role="dialog" aria-modal="true" aria-labelledby="adminGateTitle" novalidate>' +
        '<h2 id="adminGateTitle">вход для создателя</h2>' +
        '<p class="admin-gate__text">Введите пароль, чтобы открыть админ-панель со статистикой посещений.</p>' +
        '<label class="sr-only" for="adminPass">Пароль</label>' +
        '<input class="admin-gate__input" id="adminPass" type="password" name="password" placeholder="пароль" autocomplete="off" autocapitalize="off" spellcheck="false">' +
        '<p class="admin-gate__err" id="adminErr" role="alert"></p>' +
        '<div class="admin-gate__actions">' +
          '<button class="btn-pill btn-pill--accent" type="submit">войти</button>' +
          '<button class="btn-pill btn-pill--ghost" type="button" data-close>отмена</button>' +
        '</div>' +
      '</form>';
    document.body.appendChild(gateEl);
    const form = $('#adminGateForm', gateEl);
    const input = $('#adminPass', gateEl);
    const err = $('#adminErr', gateEl);
    const box = $('.admin-gate__box', gateEl);
    gateEl.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeLogin(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!input.value.trim()) { err.textContent = 'Введите пароль'; input.focus(); return; }
      const ok = await checkPassword(input.value);
      if (!ok) {
        err.textContent = 'Неверный пароль';
        play('pop');
        box.classList.remove('is-shake'); void box.offsetWidth; box.classList.add('is-shake');
        input.select();
        return;
      }
      setAuthed(true);
      play('sparkle');
      closeLogin();
      if (location.hash === '#/admin') {
        if (window.__app && window.__app.render) window.__app.render(true);
      } else {
        location.hash = '#/admin';
      }
    });
    return gateEl;
  }
  function openLogin() {
    ensureGate();
    const input = $('#adminPass', gateEl);
    const err = $('#adminErr', gateEl);
    if (err) err.textContent = '';
    if (input) input.value = '';
    gateEl.hidden = false;
    gateEl.classList.remove('is-on'); void gateEl.offsetWidth; gateEl.classList.add('is-on');
    setTimeout(() => { if (input) input.focus(); }, 80);
  }
  function closeLogin() {
    if (!gateEl || gateEl.hidden) return;
    gateEl.classList.remove('is-on');
    setTimeout(() => { if (gateEl && !gateEl.classList.contains('is-on')) gateEl.hidden = true; }, 240);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && gateEl && !gateEl.hidden) closeLogin();
  });

  // ---------- РАЗМЕТКА ПАНЕЛИ ----------
  function tilesHtml(stats) {
    const val = (n) => (stats ? String(n) : '…');
    const hint = (n) => (stats ? plural(n, VISITS) : ' ');
    return (
      '<div class="stat-tile stat-tile--today">' +
        '<span class="stat-tile__label">сегодня</span>' +
        '<span class="stat-tile__value">' + val(stats && stats.today) + '</span>' +
        '<span class="stat-tile__hint">' + hint(stats && stats.today) + '</span>' +
      '</div>' +
      '<div class="stat-tile">' +
        '<span class="stat-tile__label">за 7 дней</span>' +
        '<span class="stat-tile__value">' + val(stats && stats.week) + '</span>' +
        '<span class="stat-tile__hint">' + hint(stats && stats.week) + '</span>' +
      '</div>' +
      '<div class="stat-tile">' +
        '<span class="stat-tile__label">всего за всё время</span>' +
        '<span class="stat-tile__value">' + val(stats && stats.total) + '</span>' +
        '<span class="stat-tile__hint">' + hint(stats && stats.total) + '</span>' +
      '</div>'
    );
  }

  function chartHtml(stats) {
    if (!stats) return '<div class="chart chart--loading">загружаем график…</div>';
    const max = Math.max(1, Math.max.apply(null, stats.days.map((d) => d.count)));
    const last = stats.days.length - 1;
    let cols = '';
    stats.days.forEach((d, i) => {
      // максимум — 80% высоты: сверху остаётся место для всплывающей подсказки
      const pct = d.count > 0 ? Math.max(6, Math.round((d.count / max) * 80)) : 0;
      const isToday = i === last;
      const aria = d.weekday + ', ' + d.label + ': ' + d.count + ' ' + plural(d.count, VISITS);
      cols +=
        '<div class="chart__col">' +
          '<button class="chart__hit' + (isToday ? ' is-today' : '') + (d.count === 0 ? ' is-zero' : '') + '" type="button" style="--pct:' + pct + '%" aria-label="' + esc(aria) + '">' +
            '<span class="chart__tip' + (isToday ? ' is-show' : '') + '"><b>' + d.count + '</b> ' + d.weekday + ', ' + d.label + '</span>' +
            '<span class="chart__fill" style="height:' + pct + '%"></span>' +
          '</button>' +
          '<span class="chart__day' + (isToday ? ' is-today' : '') + '">' + d.weekday + '<i>' + d.label + '</i></span>' +
        '</div>';
    });
    return (
      '<div class="chart" role="group" aria-label="Посещения по дням за последние 7 дней">' +
        '<div class="chart__y" aria-hidden="true"><span>' + max + '</span><span>0</span></div>' +
        '<div class="chart__cols">' + cols + '</div>' +
      '</div>'
    );
  }

  function shellHtml() {
    return (
      '<div class="page page-admin">' +
        '<div class="admin-card">' +
          '<div class="admin-top">' +
            '<a class="chapter-back" href="#/"><span class="arr">←</span> на главную</a>' +
            '<button class="btn-pill btn-pill--ghost admin-logout" id="adminLogout" type="button">выйти</button>' +
          '</div>' +
          '<h1>админ-панель</h1>' +
          '<p class="admin-sub">статистика посещений сайта «ФотоМания»</p>' +
          '<div class="admin-stats" id="adminStats">' + tilesHtml(null) + '</div>' +
          '<section class="admin-chart-box">' +
            '<div class="admin-chart-head"><h2>посещения за последние 7 дней</h2><span class="admin-chart-sum" id="adminWeek"></span></div>' +
            '<div id="adminChart">' + chartHtml(null) + '</div>' +
          '</section>' +
          '<div class="admin-foot">' +
            '<span class="admin-note" id="adminNote">загружаем статистику…</span>' +
            '<button class="btn-pill btn-pill--accent" id="adminRefresh" type="button">обновить</button>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  let renderToken = 0;

  function render(host) {
    const token = ++renderToken;
    if (!isAuthed()) {
      host.innerHTML =
        '<div class="page page-admin">' +
          '<div class="legal-card admin-locked">' +
            '<a class="chapter-back" href="#/"><span class="arr">←</span> на главную</a>' +
            '<h1>админ-панель</h1>' +
            '<p>Эта страница доступна только создателю сайта. Нажмите кнопку и введите пароль.</p>' +
            '<button class="btn-pill btn-pill--accent" id="adminUnlock" type="button">ввести пароль</button>' +
          '</div>' +
        '</div>';
      const unlock = $('#adminUnlock', host);
      if (unlock) unlock.addEventListener('click', () => { play('click'); openLogin(); });
      return;
    }
    host.innerHTML = shellHtml();
    bindPanel(host, token);
  }

  async function bindPanel(host, token) {
    const logout = $('#adminLogout', host);
    if (logout) logout.addEventListener('click', () => { play('click'); setAuthed(false); location.hash = '#/'; });
    const refresh = $('#adminRefresh', host);
    const load = async () => {
      if (refresh) { refresh.disabled = true; refresh.textContent = 'обновляем…'; }
      const stats = await getStats();
      if (token !== renderToken || !host.querySelector('.page-admin')) return;
      const statsEl = $('#adminStats', host);
      if (statsEl) statsEl.innerHTML = tilesHtml(stats);
      const chartEl = $('#adminChart', host);
      if (chartEl) chartEl.innerHTML = chartHtml(stats);
      const weekEl = $('#adminWeek', host);
      if (weekEl) weekEl.textContent = 'итого: ' + stats.week + ' ' + plural(stats.week, VISITS);
      const noteEl = $('#adminNote', host);
      if (noteEl) {
        let note;
        if (stats.online) note = 'общий счётчик для всех посетителей · обновлено ' + timeStr(new Date());
        else if (stats.source === 'remote-cache') note = 'счётчик недоступен — показаны последние сохранённые данные';
        else note = 'счётчик недоступен — показан локальный счётчик этого браузера';
        noteEl.textContent = note;
        noteEl.classList.toggle('is-warn', !stats.online);
      }
      if (refresh) { refresh.disabled = false; refresh.textContent = 'обновить'; }
    };
    if (refresh) refresh.addEventListener('click', () => { play('click'); load(); });
    await load();
  }

  trackVisit();

  window.Admin = {
    openLogin,
    render,
    isAuthed,
    logout: () => setAuthed(false),
    checkPassword,
    getStats,
  };
})();
