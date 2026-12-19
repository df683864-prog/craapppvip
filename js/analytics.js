// «ФотоМания» — счётчик посещений и админ-панель со статистикой.
// Сайт статический (GitHub Pages), поэтому данные хранятся на бесплатном внешнем сервисе
// abacus.jasoncameron.dev (обычные счётчики + числовые «профили» гостей).
//
// Что собирается о госте (без разрешений и без личных данных):
//   — анонимный номер, который сайт сам выдаёт браузеру и хранит в localStorage;
//   — браузер, ОС, тип устройства, язык и часовой пояс — то, что браузер и так сообщает сайту;
//   — какие страницы открыты, сколько заходов и в какие дни.
// Ни имени, ни точного местоположения, ни IP-адреса сайт не запрашивает и не хранит.
(function () {
  'use strict';

  const API = 'https://abacus.jasoncameron.dev';
  const NS = 'fotomania-ponchik-7f3a';
  // Профили гостей и их имена живут в отдельном пространстве имён: так нумерацию гостей
  // можно начать заново, не трогая общие счётчики посещений (visits, day-*).
  const NS_GUESTS = 'fotomania-ponchik-7f3a-g5';
  const TOTAL_KEY = 'visits';
  const DAY_PREFIX = 'day-';
  const REG_KEY = 'reg';
  const USER_PREFIX = 'guest-';
  const DEV_PREFIX = 'dev-';
  // Учёт песни «Пончик»: общие счётчики прослушиваний и личный счётчик каждого гостя.
  const SONG_TOTAL_KEY = 'plays-total';
  const SONG_DAY_PREFIX = 'plays-day-';
  const SONG_PREFIX = 'song-';
  const SONGX_PREFIX = 'songx-';
  const SONGX_USED_KEY = 'songxused';
  // Метка «гость подтверждён»: её ставит браузер сразу после успешной регистрации.
  // Нужна, чтобы в админке не показывались «осиротевшие» номера, если регистрация
  // оборвалась на середине (номер на сервере занят, а браузер его так и не получил).
  const OK_PREFIX = 'okg-';
  const LOCAL_KEY = 'fotomania_visits_v1';
  const VISITOR_KEY = 'fotomania_visitor_v3';
  const VISITORS_CACHE_KEY = 'fotomania_visitors_cache_v3';
  const OLD_VISITOR_KEYS = [
    'fotomania_visitor_v1', 'fotomania_visitors_cache_v1', 'fotomania_admin_name_tokens_v1', 'fotomania_admin_name_local_v1',
    'fotomania_visitor_v2', 'fotomania_visitors_cache_v2', 'fotomania_admin_name_tokens_v2', 'fotomania_admin_name_local_v2',
  ];
  const AUTH_KEY = 'fotomania_admin_ok';
  // Пароль для входа в админ-панель хранится только в виде хеша (SHA-256 + запасной FNV-1a
  // для окружений без crypto.subtle, например при открытии файла с диска).
  const PASS_SHA256 = 'b4541abdaefd32248d750e8e03569b704dccde1d24d7d5a56a4a1b3f63cefac4';
  const PASS_FNV = 'fa85914f';

  const $ = (s, r) => (r || document).querySelector(s);
  const pad2 = (n) => String(n).padStart(2, '0');
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function play(name) { try { if (window.Sound && Sound.play) Sound.play(name); } catch (e) {} }
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  // ---------- ДАТЫ И СКЛОНЕНИЯ ----------
  const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const VISITS_FORMS = ['посещение', 'посещения', 'посещений'];
  const GUESTS_FORMS = ['гость', 'гостя', 'гостей'];
  const PLAY_FORMS = ['прослушивание', 'прослушивания', 'прослушиваний'];
  const TIMES_FORMS = ['раз', 'раза', 'раз'];
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function plural(n, forms) {
    const a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  }
  function timeStr(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }

  // Дни для профиля: 10 бит → 1024 дня начиная с 01.01.2026.
  const BASE_DAY = new Date(2026, 0, 1).getTime();
  function dayIdx(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return Math.max(0, Math.min(1023, Math.round((x - BASE_DAY) / 86400000)));
  }
  function dayIdxToDate(i) { return new Date(2026, 0, 1 + i); }
  function dateShort(i) { const d = dayIdxToDate(i); return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1); }
  function dateFull(i) { const d = dayIdxToDate(i); return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear(); }
  function relDay(i, today) {
    if (i === today) return 'сегодня';
    if (i === today - 1) return 'вчера';
    return dateShort(i);
  }
  function timeAgo(ts) {
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 5) return 'только что';
    if (s < 60) return s + ' с назад';
    const m = Math.round(s / 60);
    if (m < 60) return m + ' мин назад';
    if (m < 1440) return Math.round(m / 60) + ' ч назад';
    return Math.round(m / 1440) + ' дн назад';
  }
  function minStr(m) { return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }
  // «сегодня в 14:05», «вчера в 20:10», «18.12 в 09:30»
  function whenText(day, min, today) {
    if (typeof today !== 'number') today = dayIdx(new Date());
    const hm = typeof min === 'number' && min > 0 ? ' в ' + minStr(min) : '';
    if (!day) return '';
    if (day === today) return 'сегодня' + hm;
    if (day === today - 1) return 'вчера' + hm;
    return dateShort(day) + hm;
  }

  // ---------- СПРАВОЧНИКИ ПРОФИЛЯ ----------
  const BROWSERS = ['другой браузер', 'Chrome', 'Яндекс.Браузер', 'Firefox', 'Safari', 'Edge', 'Opera', 'Samsung Internet'];
  const OSES = ['другая ОС', 'Windows', 'Android', 'iOS', 'macOS', 'Linux'];
  const DEVICES = ['ПК / ноутбук', 'Телефон', 'Планшет', 'Устройство'];
  const LANGS = ['другой', 'ru', 'en', 'uk', 'be', 'kk', 'de'];
  const TZ_LABELS = [
    'не определён', 'Калининград (UTC+2)', 'Москва (UTC+3)', 'Самара (UTC+4)', 'Екатеринбург (UTC+5)',
    'Омск (UTC+6)', 'Новосибирск (UTC+7)', 'Красноярск (UTC+8)', 'Иркутск (UTC+9)', 'Якутск (UTC+10)',
    'Владивосток (UTC+11)', 'Камчатка (UTC+12)', 'Европа (UTC±0…+1)', 'Америка и др. (UTC−)', 'Океания (UTC+13…+14)', 'другой',
  ];
  const PAGE_LABELS = ['главная', 'главы', 'обо мне', 'правовая', 'глава 1', 'глава 2', 'глава 3', 'глава 4', 'глава 5'];

  // ---------- ОПРЕДЕЛЕНИЕ УСТРОЙСТВА (БЕЗ РАЗРЕШЕНИЙ) ----------
  function detectBrowser() {
    const ua = navigator.userAgent || '';
    if (/SamsungBrowser/i.test(ua)) return 7;
    if (/YaBrowser/i.test(ua)) return 2;
    if (/OPR\/|Opera/i.test(ua)) return 6;
    if (/Edg\//i.test(ua) || /EdgA\//i.test(ua)) return 5;
    if (/Firefox\/|FxiOS/i.test(ua)) return 3;
    if (/Chrome\/|CriOS/i.test(ua)) return 1;
    if (/Safari\//i.test(ua)) return 4;
    return 0;
  }
  function detectOS() {
    const ua = navigator.userAgent || '';
    if (/Windows NT/i.test(ua)) return 1;
    if (/Android/i.test(ua)) return 2;
    if (/iPhone|iPad|iPod/i.test(ua)) return 3;
    if (/Mac OS X|Macintosh/i.test(ua)) return 4;
    if (/Linux/i.test(ua)) return 5;
    return 0;
  }
  function detectDevice() {
    const ua = navigator.userAgent || '';
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 2;
    if (/Mobi|iPhone|iPod|Windows Phone/i.test(ua)) return 1;
    return 0;
  }
  function detectLang() {
    const l = String(navigator.language || '').slice(0, 2).toLowerCase();
    const map = { ru: 1, en: 2, uk: 3, be: 4, kk: 5, de: 6 };
    return map[l] || 0;
  }
  function detectTz() {
    const off = -new Date().getTimezoneOffset() / 60; // часы относительно UTC
    if (off >= 2 && off <= 12) return off - 1; // 1..11 → Калининград..Камчатка
    if (off >= -1 && off <= 1) return 12;      // Европа (UTC±0…+1)
    if (off >= 13) return 14;                  // Океания
    return 13;                                 // Америка и остальные
  }

  // ---------- ИДЕНТИФИКАТОР УСТРОЙСТВА ----------
  // Считается из того, что браузер и так сообщает о себе. Нужен только как «якорь»:
  // если localStorage очистится, сайт по этому идентификатору найдёт прежний номер гостя
  // и не заведёт новый. Одинаковые браузер+экран+язык+часовой пояс дают один и тот же код,
  // поэтому две вкладки одного браузера никогда не считаются разными гостями.
  function deviceId() {
    let tzName = '';
    try { tzName = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    const parts = [
      navigator.userAgent || '', navigator.platform || '', navigator.language || '',
      (window.screen ? screen.width + 'x' + screen.height + 'x' + (screen.colorDepth || 0) : ''),
      String(navigator.hardwareConcurrency || 0), String(navigator.maxTouchPoints || 0), tzName,
    ].join('|');
    let h1 = 2166136261, h2 = 5381;
    for (let i = 0; i < parts.length; i++) { h1 ^= parts.charCodeAt(i); h1 = Math.imul(h1, 16777619) >>> 0; }
    for (let i = parts.length - 1; i >= 0; i--) { h2 = (Math.imul(h2, 33) + parts.charCodeAt(i)) >>> 0; }
    return (h1.toString(36) + h2.toString(36)).slice(0, 12);
  }

  // ---------- УПАКОВКА ПРОФИЛЯ В ОДНО ЧИСЛО (53 БИТА) ----------
  // visits 9 · pages 9 · browser 3 · os 3 · device 2 · lang 3 · tz 4 · firstDay 10 · lastDay 10 = 53
  function encodeProfile(p) {
    const fields = [
      [Math.min(511, Math.max(0, p.visits | 0)), 9],
      [Math.max(0, p.pages | 0) & 511, 9],
      [p.browser | 0, 3], [p.os | 0, 3], [p.device | 0, 2], [p.lang | 0, 3], [p.tz | 0, 4],
      [p.firstDay | 0, 10], [p.lastDay | 0, 10],
    ];
    let v = 0n, sh = 0n;
    for (let i = 0; i < fields.length; i++) {
      const bits = BigInt(fields[i][1]);
      v |= (BigInt(fields[i][0]) & ((1n << bits) - 1n)) << sh;
      sh += bits;
    }
    return Number(v);
  }
  function decodeProfile(num) {
    let v = BigInt(Math.max(0, Math.floor(Number(num) || 0)));
    let sh = 0n;
    const take = (bits) => {
      const b = BigInt(bits);
      const out = Number((v >> sh) & ((1n << b) - 1n));
      sh += b;
      return out;
    };
    return {
      visits: take(9), pages: take(9), browser: take(3), os: take(3), device: take(2),
      lang: take(3), tz: take(4), firstDay: take(10), lastDay: take(10),
    };
  }

  // ---------- ПРОСЛУШИВАНИЯ ПЕСНИ (ОДНО ЧИСЛО НА ГОСТЯ) ----------
  // plays 9 · firstDay 10 · lastDay 10 · lastMin (минута дня 0..1439) 11 = 40 бит
  function encodeSong(s) {
    const fields = [
      [Math.min(511, Math.max(0, (s && s.plays) | 0)), 9],
      [(s && s.firstDay) | 0, 10], [(s && s.lastDay) | 0, 10], [Math.min(1439, Math.max(0, (s && s.lastMin) | 0)), 11],
    ];
    let v = 0n, sh = 0n;
    for (let i = 0; i < fields.length; i++) {
      const bits = BigInt(fields[i][1]);
      v |= (BigInt(fields[i][0]) & ((1n << bits) - 1n)) << sh;
      sh += bits;
    }
    return Number(v);
  }
  function decodeSong(num) {
    let v = BigInt(Math.max(0, Math.floor(Number(num) || 0)));
    let sh = 0n;
    const take = (bits) => { const b = BigInt(bits); const out = Number((v >> sh) & ((1n << b) - 1n)); sh += b; return out; };
    const plays = take(9), firstDay = take(10), lastDay = take(10), lastMin = take(11);
    if (!plays) return null;
    return { plays, firstDay, lastDay, lastMin };
  }
  function emptySong() { return { plays: 0, firstDay: 0, lastDay: 0, lastMin: 0 }; }

  // ---------- ИМЕНА ГОСТЕЙ ----------
  // Имя хранится в счётчике abacus как число: 4 младших бита — длина имени,
  // остальные 49 бит — до 7 символов по 7 бит (алфавит из 74 символов).
  // Имя длиннее 7 символов занимает второй/третий счётчик: nm-N-2, nm-N-3.
  const NAME_ALPHABET = ' абвгдеёжзийклмнопрстуфхцчшщъыьэюяabcdefghijklmnopqrstuvwxyz0123456789-._\'';
  const NAME_MAX = 15, NAME_CHUNK = 7;
  const NAME_TOKENS_KEY = 'fotomania_admin_name_tokens_v3';
  const NAME_LOCAL_KEY = 'fotomania_admin_name_local_v3';

  function normalizeName(raw) {
    const s = String(raw == null ? '' : raw).toLowerCase().replace(/\s+/g, ' ').trim();
    let out = '';
    for (const ch of s) {
      if (NAME_ALPHABET.indexOf(ch) !== -1 && out.length < NAME_MAX) out += ch;
    }
    return out.trim();
  }
  function nameChunkValue(s) {
    let v = 0;
    for (let i = 0; i < s.length; i++) v = v * 128 + (NAME_ALPHABET.indexOf(s[i]) + 1);
    return v;
  }
  function encodeNameValues(name) {
    const n = String(name || '').slice(0, NAME_MAX);
    const vals = [0, 0, 0];
    if (!n.length) return vals;
    const c1 = n.slice(0, NAME_CHUNK), c2 = n.slice(NAME_CHUNK, NAME_CHUNK * 2), c3 = n.slice(NAME_CHUNK * 2, NAME_MAX);
    vals[0] = nameChunkValue(c1) * 16 + n.length;
    if (c2) vals[1] = nameChunkValue(c2);
    if (c3) vals[2] = nameChunkValue(c3);
    return vals;
  }
  function decodeNameChunk(v) {
    const codes = [];
    while (v > 0) { codes.push(v % 128); v = Math.floor(v / 128); }
    let s = '';
    for (let i = codes.length - 1; i >= 0; i--) s += NAME_ALPHABET[codes[i] - 1] || '';
    return s;
  }
  function decodeNameValues(v1, v2, v3) {
    if (!v1) return '';
    const len = v1 % 16;
    if (!len) return '';
    let s = decodeNameChunk(Math.floor(v1 / 16));
    if (len > NAME_CHUNK) s += decodeNameChunk(v2 || 0);
    if (len > NAME_CHUNK * 2) s += decodeNameChunk(v3 || 0);
    return s.slice(0, Math.min(len, NAME_MAX)).trim();
  }
  function nameKey(guestNumber, part) { return 'nm-' + guestNumber + (part > 1 ? '-' + part : ''); }
  function readNameTokens() { return readJson(NAME_TOKENS_KEY, {}); }
  function saveNameToken(key, token) { const t = readNameTokens(); t[key] = token; writeJson(NAME_TOKENS_KEY, t); }
  function readLocalNames() { return readJson(NAME_LOCAL_KEY, {}); }
  function writeLocalNames(m) { writeJson(NAME_LOCAL_KEY, m); }

  // ---------- ХРАНИЛИЩЕ БРАУЗЕРА ----------
  function readJson(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function writeJson(key, data) { try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {} }
  // запасная копия идентификатора устройства в cookie — переживёт очистку localStorage
  function readDidCookie() {
    try { const m = String(document.cookie || '').match(/(?:^|;\s*)fm_did=([a-z0-9]+)/i); return m ? m[1] : ''; } catch (e) { return ''; }
  }
  function writeDidCookie(did) {
    try { document.cookie = 'fm_did=' + encodeURIComponent(did) + '; path=/; max-age=31536000; SameSite=Lax'; } catch (e) {}
  }
  // запасная копия «номер гостя + токен» в cookie — чтобы не потерять возможность
  // обновлять профиль, если браузер очистит только localStorage
  function readVisitorCookie() {
    try {
      const m = String(document.cookie || '').match(/(?:^|;\s*)fm_v=(\d+)\.([0-9a-f-]+)/i);
      return m ? { id: Number(m[1]), token: m[2] } : null;
    } catch (e) { return null; }
  }
  function writeVisitorCookie(v) {
    try {
      if (v && v.id && v.token) document.cookie = 'fm_v=' + v.id + '.' + encodeURIComponent(v.token) + '; path=/; max-age=31536000; SameSite=Lax';
    } catch (e) {}
  }
  // запасная копия токена для счётчика песни song-N
  function readSongCookie() {
    try {
      const m = String(document.cookie || '').match(/(?:^|;\s*)fm_st=(\d+)\.([0-9a-f-]+)/i);
      return m ? { id: Number(m[1]), token: m[2] } : null;
    } catch (e) { return null; }
  }
  function writeSongCookie(v) {
    try {
      if (v && v.id && v.songToken) document.cookie = 'fm_st=' + v.id + '.' + encodeURIComponent(v.songToken) + '; path=/; max-age=31536000; SameSite=Lax';
    } catch (e) {}
  }
  function restoreSongToken() {
    if (!visitor || visitor.songToken || !visitor.id) return;
    const sc = readSongCookie();
    if (sc && sc.id === visitor.id) visitor.songToken = sc.token;
  }

  // ---------- ЗАПРОСЫ К СЕРВИСУ ----------
  // Сервис разрешает 30 запросов за 10 секунд с одного IP, поэтому все запросы
  // (и трекинг, и админ-панель) отмечаются в общем окне, а панель читает с запасом.
  const stamps = [];
  const RATE_WINDOW = 10500, RATE_LIMIT = 24;
  async function request(ns, method, action, key, query, opts) {
    const url = API + '/' + action + '/' + encodeURIComponent(ns) + '/' + encodeURIComponent(key) + (query ? '?' + query : '');
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
    stamps.push(Date.now());
    try {
      const init = { method, cache: 'no-store', signal: ctrl ? ctrl.signal : undefined };
      if (opts && opts.keepalive) init.keepalive = true;
      const res = await fetch(url, init);
      let json = null;
      try { json = await res.json(); } catch (e) {}
      if (res.status === 404) return null; // ключ ещё не создан
      if (!res.ok) return { error: (json && json.error) || ('HTTP ' + res.status), status: res.status };
      return json;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  const apiGet = (action, key, ns) => request(ns || NS, 'GET', action, key);
  const apiPost = (action, key, query, ns) => request(ns || NS, 'POST', action, key, query, { keepalive: true });

  function pruneStamps() {
    const now = Date.now();
    while (stamps.length && now - stamps[0] > RATE_WINDOW) stamps.shift();
  }
  async function pacedGet(action, key, ns) {
    for (let attempt = 0; attempt < 6; attempt++) {
      for (;;) {
        pruneStamps();
        if (stamps.length < RATE_LIMIT) break;
        await sleep(RATE_WINDOW - (Date.now() - stamps[0]) + 150);
      }
      const r = await apiGet(action, key, ns);
      if (r && r.status === 429) { await sleep(4000); continue; } // слишком часто — подождём и повторим
      if (r && r.status >= 500) { await sleep(1200); continue; }
      return r;
    }
    return { error: 'rate-limit', status: 429 };
  }

  // ---------- УЧЁТ ПОСЕЩЕНИЯ (НА КАЖДОМ УСТРОЙСТВЕ) ----------
  function pageBitFromHash() {
    const raw = (location.hash || '').replace(/^#\/?/, '').replace(/\/+$/, '');
    if (raw === '') return 0;
    if (raw === 'chapters') return 1;
    if (raw === 'about') return 2;
    if (raw === 'legal') return 3;
    const m = raw.match(/^chapter\/(\d+)$/);
    if (m) return 3 + Math.max(1, Math.min(5, +m[1])); // 4..8 — главы 1..5
    return -1; // админ-панель и неизвестные пути не считаем
  }

  let visitor = readJson(VISITOR_KEY, null);
  let lastSentAt = 0, syncChain = Promise.resolve(), syncRunning = false, syncDirty = false;

  function touchPage() {
    const bit = pageBitFromHash();
    if (bit >= 0) visitor.pages = ((visitor.pages | 0) | (1 << bit)) & 511;
  }

  function initVisitor() {
    const now = new Date();
    const today = dayIdx(now);
    try { OLD_VISITOR_KEYS.forEach((k) => localStorage.removeItem(k)); } catch (e) {}
    if (!visitor || typeof visitor !== 'object') {
      // localStorage пуст (первый заход или браузер его очистил) — пробуем вспомнить
      // гостя по cookie, чтобы не регистрировать его заново
      const ck = readVisitorCookie();
      visitor = {
        id: ck ? ck.id : 0, token: ck ? ck.token : '', did: '', visits: 0, pages: 0,
        browser: detectBrowser(), os: detectOS(), device: detectDevice(),
        lang: detectLang(), tz: detectTz(), firstDay: today, lastDay: today,
      };
      if (ck) visitor.restored = true;
    }
    // идентификатор устройства: из localStorage → из cookie → считаем заново по браузеру
    if (!visitor.did) visitor.did = readDidCookie() || deviceId();
    writeDidCookie(visitor.did);
    if (!visitor.token) {
      const ck2 = readVisitorCookie();
      if (ck2 && (!visitor.id || ck2.id === visitor.id)) { visitor.id = ck2.id; visitor.token = ck2.token; if (!visitor.restored) visitor.visits = 0; visitor.restored = true; }
    }
    visitor.visits = Math.min(511, (Number(visitor.visits) || 0) + 1);
    visitor.lastDay = today;
    if (typeof visitor.firstDay !== 'number') visitor.firstDay = today;
    // часть полей могла появиться в старой версии — дозаполняем
    if (typeof visitor.browser !== 'number') visitor.browser = detectBrowser();
    if (typeof visitor.os !== 'number') visitor.os = detectOS();
    if (typeof visitor.device !== 'number') visitor.device = detectDevice();
    if (typeof visitor.lang !== 'number') visitor.lang = detectLang();
    if (typeof visitor.tz !== 'number') visitor.tz = detectTz();
    // поля учёта песни
    if (!visitor.song || typeof visitor.song !== 'object') visitor.song = emptySong();
    if (typeof visitor.songSynced !== 'number') visitor.songSynced = 0;
    if (typeof visitor.songToken !== 'string') visitor.songToken = '';
    if (typeof visitor.songFallback !== 'boolean') visitor.songFallback = false;
    restoreSongToken();
    touchPage();
    writeJson(VISITOR_KEY, visitor);
  }

  function saveVisitor() { writeJson(VISITOR_KEY, visitor); writeVisitorCookie(visitor); writeSongCookie(visitor); }

  // set профиля по токену: 'ok' — сохранили; 'denied' — сервис прямо отказал (ключ истёк
  // или токен не подходит); 'retry' — временная беда (сеть, лимит, сбой) — гость остаётся тем же.
  async function sendSet(id, token, packed) {
    for (let attempt = 0; attempt < 3; attempt++) {
      let r;
      try { r = await apiPost('set', USER_PREFIX + id, 'value=' + packed + '&token=' + encodeURIComponent(token), NS_GUESTS); }
      catch (e) { return 'retry'; }
      lastSentAt = Date.now();
      if (r && typeof r.value === 'number') return 'ok';
      const st = r && r.status;
      if (st === 429) { await sleep(3000); continue; }
      if (!r || st >= 500) { await sleep(1200); continue; }
      if (st === 400 || st === 401 || st === 409) return 'denied';
      return 'retry';
    }
    return 'retry';
  }

  // Создаёт ключ со значением. 'ok' + token владельца; 'exists' — ключ уже есть; 'retry' — позже.
  async function createKey(key, value) {
    for (let attempt = 0; attempt < 3; attempt++) {
      let r;
      try { r = await apiPost('create', key, 'initializer=' + value, NS_GUESTS); }
      catch (e) { return { status: 'retry' }; }
      lastSentAt = Date.now();
      if (r && r.admin_key) return { status: 'ok', token: r.admin_key };
      const st = r && r.status;
      if (st === 429) { await sleep(3000); continue; }
      if (!r || st >= 500) { await sleep(1200); continue; }
      if (st === 409) return { status: 'exists' };
      return { status: 'retry' };
    }
    return { status: 'retry' };
  }

  // Берём номер и статистику с сервера, не занижая уже накопленное локально.
  // Токен, если он уже есть в localStorage/cookie для этого же номера, не теряем.
  function adoptProfile(n, serverProfile, token) {
    let tok = token || '';
    if (!tok) {
      const st = readJson(VISITOR_KEY, null);
      if (st && st.id === n && st.token) tok = st.token;
    }
    if (!tok) { const ck = readVisitorCookie(); if (ck && ck.id === n) tok = ck.token; }
    if (!tok && visitor && visitor.id === n && visitor.token) tok = visitor.token;
    if (visitor.id !== n) {
      // сменился номер гостя — личные данные песни от старого номера не переносим
      visitor.song = emptySong();
      visitor.songSynced = 0;
      visitor.songToken = '';
      visitor.songFallback = false;
    }
    visitor.id = n;
    visitor.token = tok;
    restoreSongToken();
    if (serverProfile) {
      visitor.visits = Math.max(Number(visitor.visits) || 0, serverProfile.visits) || 1;
      visitor.pages = ((visitor.pages | 0) | serverProfile.pages) & 511;
      if (typeof serverProfile.firstDay === 'number') visitor.firstDay = Math.min(visitor.firstDay, serverProfile.firstDay);
      visitor.lastDay = Math.max(visitor.lastDay, serverProfile.lastDay);
    }
    delete visitor.restored;
    saveVisitor();
  }

  // Подтягивает с сервера счётчик прослушиваний песни (когда локальные данные потеряны,
  // но гость восстановлен по cookie) — чтобы не затереть накопленное меньшим числом.
  async function mergeRemoteSong() {
    if (!visitor || !visitor.id) return;
    const rs = await pacedGet('get', SONG_PREFIX + visitor.id, NS_GUESTS);
    const rem = rs && typeof rs.value === 'number' ? decodeSong(rs.value) : null;
    if (!rem) return;
    if (!visitor.song || typeof visitor.song !== 'object') visitor.song = emptySong();
    const s = visitor.song;
    const localPlays = Number(s.plays) || 0;
    if (rem.plays > localPlays) {
      s.plays = Math.min(511, rem.plays);
      if (rem.firstDay) s.firstDay = rem.firstDay;
      s.lastDay = rem.lastDay; s.lastMin = rem.lastMin;
    } else if (!s.firstDay && rem.firstDay) {
      s.firstDay = rem.firstDay;
    }
    visitor.songSynced = Math.max(Number(visitor.songSynced) || 0, rem.plays);
  }

  // Обновляет профиль на сервере. Личность гостя привязана к устройству (dev-<did> → номер гостя):
  //  1) если гостя уже регистрировали — обновляем профиль по токену;
  //  2) иначе смотрим ключ устройства: если номер уже закреплён — используем его (даже если
  //     localStorage очистили или ответ сервера потерялся при регистрации — новый гость не появится);
  //  3) только если устройство совсем новое — берём следующий номер и закрепляем его за устройством.
  // При любом временном сбое (сеть, лимит запросов, сбой сервиса) гость остаётся тем же.
  async function pushProfile() {
    // не чаще одного запроса в 1.2 с; всегда отправляем актуальное состояние
    const wait = lastSentAt + 1200 - Date.now();
    if (wait > 0) await sleep(wait);
    // другая вкладка этого же браузера могла уже сохранить данные — подхватываем
    const stored = readJson(VISITOR_KEY, null);
    if (stored && stored.id && stored.token) {
      visitor.id = stored.id;
      visitor.token = stored.token;
      if (stored.did) visitor.did = stored.did;
      if (typeof stored.firstDay === 'number' && stored.firstDay < visitor.firstDay) visitor.firstDay = stored.firstDay;
    } else if (stored && stored.did && !visitor.did) {
      visitor.did = stored.did;
    }
    if (!visitor.did) visitor.did = deviceId();

    // Если гостя «вспомнили» по cookie после очистки localStorage, сначала дочитываем его
    // профиль с сервера — чтобы не затереть счётчик заходов меньшим числом.
    if (visitor.id && visitor.token && visitor.restored) {
      const cur = await pacedGet('get', USER_PREFIX + visitor.id, NS_GUESTS);
      if (cur && typeof cur.value === 'number' && cur.value > 0) {
        const p = decodeProfile(cur.value);
        visitor.visits = Math.min(511, Math.max(Number(visitor.visits) || 1, p.visits + 1));
        visitor.pages = ((visitor.pages | 0) | p.pages) & 511;
        if (typeof p.firstDay === 'number') visitor.firstDay = Math.min(visitor.firstDay, p.firstDay);
        visitor.lastDay = Math.max(visitor.lastDay, p.lastDay);
        await mergeRemoteSong();
        delete visitor.restored;
      } else if (cur === null) {
        visitor.token = ''; // ключ профиля исчез — восстановим через ключ устройства
        delete visitor.restored;
      } else {
        return; // временная ошибка — повторим при следующем действии
      }
    }
    const packed = encodeProfile(visitor);

    // 1) уже зарегистрирован — просто обновляем по токену
    if (visitor.id && visitor.token) {
      const res = await sendSet(visitor.id, visitor.token, packed);
      if (res === 'ok') { delete visitor.restored; saveVisitor(); return; }
      if (res === 'retry') return;
      visitor.token = ''; // сервис прямо отказал — восстановим личность по ключу устройства
    }

    // 2) номер гостя, закреплённый за этим устройством
    const devKey = DEV_PREFIX + visitor.did;
    const dev = await pacedGet('get', devKey, NS_GUESTS);
    let n = dev && typeof dev.value === 'number' && dev.value > 0 ? dev.value : 0;

    if (n) {
      const g = await pacedGet('get', USER_PREFIX + n, NS_GUESTS);
      if (g && typeof g.value === 'number' && g.value > 0) {
        adoptProfile(n, decodeProfile(g.value), '');
        return;
      }
      // ключ профиля пропал (например, истёк) — пересоздаём под тем же номером
      const made = await createKey(USER_PREFIX + n, packed);
      if (made.status === 'ok') { adoptProfile(n, null, made.token); return; }
      if (made.status === 'exists') {
        const g2 = await pacedGet('get', USER_PREFIX + n, NS_GUESTS);
        if (g2 && typeof g2.value === 'number' && g2.value > 0) adoptProfile(n, decodeProfile(g2.value), '');
      }
      return;
    }

    // 3) новое устройство: берём следующий номер и сначала закрепляем его за устройством.
    // Если одновременно открыты две вкладки, ключ устройства создаст только одна из них —
    // вторая получит 'exists' и возьмёт тот же номер, так что лишний гость не появится.
    const reg = await pacedGet('hit', REG_KEY, NS_GUESTS);
    const num = reg && Number(reg.value);
    if (!num) return;
    const devMade = await createKey(devKey, num);
    if (devMade.status === 'exists') {
      const d2 = await pacedGet('get', devKey, NS_GUESTS);
      const n2 = d2 && typeof d2.value === 'number' ? d2.value : 0;
      if (n2 > 0) {
        const g2 = await pacedGet('get', USER_PREFIX + n2, NS_GUESTS);
        if (g2 && typeof g2.value === 'number' && g2.value > 0) adoptProfile(n2, decodeProfile(g2.value), '');
      }
      return;
    }
    if (devMade.status !== 'ok') return;

    const made = await createKey(USER_PREFIX + num, packed);
    if (made.status === 'ok') { adoptProfile(num, null, made.token); return; }
    if (made.status === 'exists') {
      const again = readJson(VISITOR_KEY, null);
      if (again && again.id === num && again.token) { visitor.id = num; visitor.token = again.token; saveVisitor(); return; }
      const g3 = await pacedGet('get', USER_PREFIX + num, NS_GUESTS);
      if (g3 && typeof g3.value === 'number' && g3.value > 0) adoptProfile(num, decodeProfile(g3.value), '');
    }
  }
  function syncProfile() {
    syncDirty = true;
    if (syncRunning) return syncChain;
    syncRunning = true;
    syncChain = syncChain.then(async () => {
      try {
        while (syncDirty) { syncDirty = false; await pushProfile().catch(() => {}); }
        await markGuestOk().catch(() => {});
      } finally { syncRunning = false; }
      // если прослушивания песни не успели отправиться (например, не было сети) — досылаем
      if (visitor && visitor.id && visitor.song && (Number(visitor.song.plays) || 0) > (Number(visitor.songSynced) || 0)) syncSong();
    });
    return syncChain;
  }

  // Ставит метку ok-N, когда гость успешно зарегистрирован и известен этому браузеру.
  async function markGuestOk() {
    if (!visitor || !visitor.id) return;
    if (Number(visitor.okFor) === Number(visitor.id)) return;
    const r = await createKey(OK_PREFIX + visitor.id, 1);
    if (r && (r.status === 'ok' || r.status === 'exists')) { visitor.okFor = visitor.id; saveVisitor(); }
  }

  // ---------- УЧЁТ ПРОСЛУШИВАНИЙ ПЕСНИ «ПОНЧИК» ----------
  let songChain = Promise.resolve(), songRunning = false, songDirty = false;

  // Отправляет накопленные прослушивания на сервер. Пока у браузера есть токен ключа song-N,
  // обновляем упакованное число (сколько раз, когда первый и последний раз).
  // Если токен утерян (браузер полностью очищали), а ключ уже есть, считаем добавочные
  // прослушивания отдельным счётчиком songx-N — админка их суммирует.
  async function pushSong() {
    if (!visitor || !visitor.id) return;
    const s = visitor.song;
    if (!s || typeof s !== 'object') return;
    const plays = Number(s.plays) || 0;
    const synced = Number(visitor.songSynced) || 0;
    if (plays <= synced) return;
    if (visitor.songFallback) {
      let ok = false;
      for (let i = synced; i < plays; i++) {
        const r = await apiGet('hit', SONGX_PREFIX + visitor.id, NS_GUESTS);
        if (r && typeof r.value === 'number') ok = true;
      }
      if (ok) { visitor.songSynced = plays; saveVisitor(); apiGet('hit', SONGX_USED_KEY, NS_GUESTS); }
      return;
    }
    const packed = encodeSong(s);
    if (visitor.songToken) {
      const r = await postRetry('set', SONG_PREFIX + visitor.id, 'value=' + packed + '&token=' + encodeURIComponent(visitor.songToken));
      if (r && typeof r.value === 'number') { visitor.songSynced = plays; saveVisitor(); return; }
      if (r && r.status === 'retry') return;
      visitor.songToken = '';
      saveVisitor();
    }
    const made = await postRetry('create', SONG_PREFIX + visitor.id, 'initializer=' + packed);
    if (made && made.admin_key) {
      visitor.songToken = made.admin_key;
      visitor.songSynced = plays;
      saveVisitor();
      return;
    }
    if (made && made.status === 409) {
      visitor.songFallback = true;
      saveVisitor();
      let ok = false;
      for (let i = synced; i < plays; i++) {
        const r = await apiGet('hit', SONGX_PREFIX + visitor.id, NS_GUESTS);
        if (r && typeof r.value === 'number') ok = true;
      }
      if (ok) { visitor.songSynced = plays; saveVisitor(); apiGet('hit', SONGX_USED_KEY, NS_GUESTS); }
    }
  }
  function syncSong() {
    songDirty = true;
    if (songRunning) return songChain;
    songRunning = true;
    songChain = songChain.then(async () => {
      try { while (songDirty) { songDirty = false; await pushSong().catch(() => {}); } }
      finally { songRunning = false; }
    });
    return songChain;
  }

  // Вызывается, когда гость нажал на Пончика и зазвучала песня.
  async function trackSong() {
    const now = new Date();
    const d = dayIdx(now);
    const min = now.getHours() * 60 + now.getMinutes();
    if (visitor) {
      if (!visitor.song || typeof visitor.song !== 'object') visitor.song = emptySong();
      const s = visitor.song;
      s.plays = Math.min(511, (Number(s.plays) || 0) + 1);
      if (!s.firstDay) s.firstDay = d;
      s.lastDay = d; s.lastMin = min;
      saveVisitor();
    }
    // общие счётчики: всего и за сегодня
    apiGet('hit', SONG_TOTAL_KEY, NS_GUESTS);
    apiGet('hit', SONG_DAY_PREFIX + dayKey(now), NS_GUESTS);
    // если гость ещё не зарегистрирован — дожидаемся регистрации и отправляем
    if (!visitor || !visitor.id) { try { await syncProfile(); } catch (e) {} }
    return syncSong();
  }

  async function hitGlobalCounters() {
    const local = readJson(LOCAL_KEY, {});
    const today = dayKey(new Date());
    local.visits = (Number(local.visits) || 0) + 1;
    local.days = local.days || {};
    local.days[today] = (Number(local.days[today]) || 0) + 1;
    writeJson(LOCAL_KEY, local);
    try {
      const res = await Promise.all([apiGet('hit', TOTAL_KEY), apiGet('hit', DAY_PREFIX + today)]);
      const cur = readJson(LOCAL_KEY, {});
      cur.remote = cur.remote || {};
      if (res[0] && typeof res[0].value === 'number') cur.remote.total = res[0].value;
      cur.remote.days = cur.remote.days || {};
      if (res[1] && typeof res[1].value === 'number') cur.remote.days[today] = res[1].value;
      cur.remote.synced = Date.now();
      writeJson(LOCAL_KEY, cur);
    } catch (e) { /* нет связи — не страшно */ }
  }

  function trackVisit() {
    initVisitor();
    hitGlobalCounters();
    syncProfile();
    window.addEventListener('hashchange', () => {
      touchPage();
      saveVisitor();
      syncProfile();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { syncProfile(); }
    });
    window.addEventListener('pagehide', () => { syncProfile(); });
    // если вкладка остаётся открытой надолго дольше 10 минут — обновим «последний день»
    setInterval(() => {
      if (document.hidden) return;
      const t = dayIdx(new Date());
      if (t !== visitor.lastDay) { visitor.lastDay = t; touchPage(); saveVisitor(); syncProfile(); }
    }, 600000);
  }

  // ---------- СТАТИСТИКА ДЛЯ АДМИН-ПАНЕЛИ ----------
  function dayCells(keys, map) {
    return keys.map((k) => {
      const p = k.split('-').map(Number);
      const dt = new Date(p[0], p[1] - 1, p[2]);
      return { key: k, weekday: WEEKDAYS[dt.getDay()], label: p[2] + '.' + pad2(p[1]), count: Math.max(0, Number(map[k]) || 0) };
    });
  }
  function buildStats(keys, total, regCount, daysMap, source, online, song) {
    const days = dayCells(keys, daysMap);
    const today = days[days.length - 1];
    const week = days.reduce((s, d) => s + d.count, 0);
    const songDays = dayCells(keys, (song && song.songDays) || {});
    const songToday = songDays[songDays.length - 1].count;
    const songWeek = songDays.reduce((s, d) => s + d.count, 0);
    return {
      total: Math.max(0, Number(total) || 0), today: today.count, week, days,
      visitorsCount: Math.max(0, Number(regCount) || 0),
      songTotal: Math.max(0, Number(song && song.songTotal) || 0), songToday, songWeek, songDays,
      source, online,
    };
  }

  async function getStats() {
    const now = new Date();
    const keys = [];
    for (let i = 6; i >= 0; i--) keys.push(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
    const local = readJson(LOCAL_KEY, {});
    const cached = local.remote || {};
    try {
      const res = await Promise.all(
        [pacedGet('get', TOTAL_KEY), pacedGet('get', REG_KEY, NS_GUESTS)]
          .concat(keys.map((k) => pacedGet('get', DAY_PREFIX + k)))
          .concat([pacedGet('get', SONG_TOTAL_KEY, NS_GUESTS)])
          .concat(keys.map((k) => pacedGet('get', SONG_DAY_PREFIX + k, NS_GUESTS)))
      );
      if (res.some((r) => r && r.error)) throw new Error('stats unavailable');
      const val = (r) => (r && typeof r.value === 'number' ? r.value : 0);
      const fresh = { total: val(res[0]), reg: val(res[1]), days: Object.assign({}, cached.days || {}), synced: Date.now() };
      keys.forEach((k, i) => { fresh.days[k] = val(res[i + 2]); });
      fresh.songTotal = val(res[9]);
      fresh.songDays = Object.assign({}, cached.songDays || {});
      keys.forEach((k, i) => { fresh.songDays[k] = val(res[10 + i]); });
      local.remote = fresh;
      writeJson(LOCAL_KEY, local);
      return buildStats(keys, fresh.total, fresh.reg, fresh.days, 'remote', true, fresh);
    } catch (e) { /* сервис недоступен — используем сохранённое */ }
    if (typeof cached.total === 'number') return buildStats(keys, cached.total, cached.reg || 0, cached.days || {}, 'remote-cache', false, cached);
    return buildStats(keys, local.visits || 0, 0, local.days || {}, 'local', false, null);
  }

  function readVisitorsCache() { return readJson(VISITORS_CACHE_KEY, null); }

  async function fetchGuestName(n) {
    const r1 = await pacedGet('get', nameKey(n, 1), NS_GUESTS);
    const v1 = r1 && typeof r1.value === 'number' ? r1.value : 0;
    const vals = [v1, 0, 0];
    const len = v1 ? v1 % 16 : 0;
    if (len > NAME_CHUNK) {
      const r2 = await pacedGet('get', nameKey(n, 2), NS_GUESTS);
      vals[1] = r2 && typeof r2.value === 'number' ? r2.value : 0;
    }
    if (len > NAME_CHUNK * 2) {
      const r3 = await pacedGet('get', nameKey(n, 3), NS_GUESTS);
      vals[2] = r3 && typeof r3.value === 'number' ? r3.value : 0;
    }
    return { name: decodeNameValues(vals[0], vals[1], vals[2]), raw: vals };
  }

  // POST с повтором при временных ошибках (лимит запросов, сбой сервиса, сеть).
  async function postRetry(action, key, query) {
    for (let attempt = 0; attempt < 3; attempt++) {
      let r;
      try { r = await apiPost(action, key, query, NS_GUESTS); } catch (e) { return { status: 'retry', error: 'network' }; }
      lastSentAt = Date.now();
      if (r && (typeof r.value === 'number' || r.admin_key)) return r;
      const st = r && r.status;
      if (st === 429) { await sleep(3000); continue; }
      if (!r || st >= 500) { await sleep(1200); continue; }
      return r || { status: 'retry', error: 'network' };
    }
    return { status: 'retry', error: 'failed' };
  }

  // Сохраняет имя гостя. Пока ключ создан этим браузером, у нас есть токен-владелец,
  // и имя можно менять когда угодно. Если имя уже задано с другого устройства (токена нет),
  // сохраняем его локально — оно будет видно только в этом браузере.
  async function saveGuestName(v, rawName) {
    const name = normalizeName(rawName);
    const vals = encodeNameValues(name);
    const remote = (v.rawName && v.rawName.length === 3 ? v.rawName : [0, 0, 0]).slice();
    const localNames = readLocalNames();
    const gk = String(v.n);
    let localOnly = false;
    const parts = name ? Math.ceil(name.length / NAME_CHUNK) : 1;
    for (let i = 0; i < parts; i++) {
      const k = nameKey(v.n, i + 1);
      const want = vals[i];
      if (remote[i] === want) continue;
      let ok = false, conflict = false;
      const token = readNameTokens()[k];
      if (token) {
        const r = await postRetry('set', k, 'value=' + want + '&token=' + encodeURIComponent(token));
        if (r && typeof r.value === 'number') ok = true;
        else conflict = true;
      }
      if (!ok && !remote[i] && want) {
        const created = await postRetry('create', k, 'initializer=' + want);
        if (created && created.admin_key) { saveNameToken(k, created.admin_key); ok = true; }
        else conflict = true;
      }
      if (ok) remote[i] = want;
      else if (conflict || want !== remote[i]) { localOnly = true; break; }
    }
    if (localOnly) localNames[gk] = name; else delete localNames[gk];
    writeLocalNames(localNames);
    return { name, localOnly, raw: remote };
  }

  async function getVisitors(count, online) {
    const cache = readVisitorsCache();
    if (!online) return cache ? { list: cache.list || [], count: cache.count || 0, at: cache.at, online: false, cached: true, missing: [] } : { list: [], count: 0, online: false, cached: false, missing: [] };
    const cap = Math.min(Math.max(0, count | 0), 400);
    const list = [], missing = [];
    const localNames = readLocalNames();
    try {
      // добавочные прослушивания (songx-N) появляются только если у браузера потерялся токен;
      // обычно их нет, поэтому проверяем один общий флажок
      const sxUsed = await pacedGet('get', SONGX_USED_KEY, NS_GUESTS);
      const useX = !!(sxUsed && Number(sxUsed.value) > 0);
      for (let n = 1; n <= cap; n++) {
        const r = await pacedGet('get', USER_PREFIX + n, NS_GUESTS);
        if (r && typeof r.value === 'number' && r.value > 0) {
          // показываем только подтверждённых гостей (метку ставит их браузер при регистрации)
          const okr = await pacedGet('get', OK_PREFIX + n, NS_GUESTS);
          if (!(okr && typeof okr.value === 'number' && okr.value > 0)) { missing.push(n); continue; }
          const p = decodeProfile(r.value);
          p.n = n;
          const nm = await fetchGuestName(n);
          p.rawName = nm.raw;
          p.name = nm.name;
          p.localName = false;
          if (Object.prototype.hasOwnProperty.call(localNames, String(n))) {
            p.name = String(localNames[String(n)] || '');
            p.localName = true;
          }
          // прослушивания песни «Пончик»
          const rs = await pacedGet('get', SONG_PREFIX + n, NS_GUESTS);
          p.song = rs && typeof rs.value === 'number' ? decodeSong(rs.value) : null;
          if (useX) {
            const rx = await pacedGet('get', SONGX_PREFIX + n, NS_GUESTS);
            const xv = rx && typeof rx.value === 'number' ? rx.value : 0;
            if (xv > 0) {
              if (p.song) p.song.plays += xv;
              else p.song = { plays: xv, firstDay: 0, lastDay: 0, lastMin: 0 };
            }
          }
          list.push(p);
        } else {
          missing.push(n);
        }
      }
      const today = dayIdx(new Date());
      list.sort((a, b) => (b.lastDay - a.lastDay) || (b.visits - a.visits) || (a.n - b.n));
      const out = { at: Date.now(), count: cap, list, missing };
      writeJson(VISITORS_CACHE_KEY, out);
      return Object.assign({ online: true, cached: false }, out, { today });
    } catch (e) {
      if (cache) return { list: cache.list || [], count: cache.count || 0, at: cache.at, online: false, cached: true, missing: [], today: dayIdx(new Date()) };
      return { list: [], count: 0, online: false, cached: false, missing: [], today: dayIdx(new Date()) };
    }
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
    return (
      '<div class="stat-tile stat-tile--today">' +
        '<span class="stat-tile__label">сегодня</span>' +
        '<span class="stat-tile__value">' + val(stats && stats.today) + '</span>' +
        '<span class="stat-tile__hint">' + (stats ? plural(stats.today, VISITS_FORMS) : ' ') + '</span>' +
      '</div>' +
      '<div class="stat-tile">' +
        '<span class="stat-tile__label">за 7 дней</span>' +
        '<span class="stat-tile__value">' + val(stats && stats.week) + '</span>' +
        '<span class="stat-tile__hint">' + (stats ? plural(stats.week, VISITS_FORMS) : ' ') + '</span>' +
      '</div>' +
      '<div class="stat-tile">' +
        '<span class="stat-tile__label">всего посещений</span>' +
        '<span class="stat-tile__value">' + val(stats && stats.total) + '</span>' +
        '<span class="stat-tile__hint">' + (stats ? plural(stats.total, VISITS_FORMS) : ' ') + '</span>' +
      '</div>' +
      '<div class="stat-tile stat-tile--guests">' +
        '<span class="stat-tile__label">уникальных гостей</span>' +
        '<span class="stat-tile__value">' + val(stats && stats.visitorsCount) + '</span>' +
        '<span class="stat-tile__hint">' + (stats ? plural(stats.visitorsCount, GUESTS_FORMS) : ' ') + '</span>' +
      '</div>'
    );
  }

  function chartHtml(stats, opts) {
    const o = opts || {};
    const forms = o.forms || VISITS_FORMS;
    const ariaLabel = o.aria || 'Посещения по дням за последние 7 дней';
    if (!stats || !stats.days) return '<div class="chart chart--loading">загружаем график…</div>';
    const max = Math.max(1, Math.max.apply(null, stats.days.map((d) => d.count)));
    const last = stats.days.length - 1;
    let cols = '';
    stats.days.forEach((d, i) => {
      // максимум — 80% высоты: сверху остаётся место для всплывающей подсказки
      const pct = d.count > 0 ? Math.max(6, Math.round((d.count / max) * 80)) : 0;
      const isToday = i === last;
      const aria = d.weekday + ', ' + d.label + ': ' + d.count + ' ' + plural(d.count, forms);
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
      '<div class="chart" role="group" aria-label="' + esc(ariaLabel) + '">' +
        '<div class="chart__y" aria-hidden="true"><span>' + max + '</span><span>0</span></div>' +
        '<div class="chart__cols">' + cols + '</div>' +
      '</div>'
    );
  }

  // Сводка по песне: всего / сегодня / за 7 дней / последний раз.
  function lastListenOf(list) {
    let best = null;
    (list || []).forEach((g) => {
      if (g.song && g.song.plays && g.song.lastDay) {
        const key = g.song.lastDay * 1440 + (g.song.lastMin || 0);
        if (!best || key > best.key) {
          best = {
            key: key, lastDay: g.song.lastDay, lastMin: g.song.lastMin || 0, n: g.n,
            label: g.name ? g.name : 'Гость №' + g.n,
          };
        }
      }
    });
    return best;
  }
  function songStatsHtml(stats, last, today) {
    const v = (n) => (stats ? String(n) : '…');
    const lastTxt = last ? whenText(last.lastDay, last.lastMin, today) : (stats && stats.songTotal > 0 ? '—' : 'пока не слушали');
    const lastHint = last ? last.label : ' ';
    return (
      '<div class="song-stat song-stat--main"><span>всего прослушиваний</span><b>' + v(stats && stats.songTotal) + '</b><i>' + (stats ? plural(stats.songTotal, PLAY_FORMS) : ' ') + '</i></div>' +
      '<div class="song-stat"><span>сегодня</span><b>' + v(stats && stats.songToday) + '</b><i>' + (stats ? plural(stats.songToday, PLAY_FORMS) : ' ') + '</i></div>' +
      '<div class="song-stat"><span>за 7 дней</span><b>' + v(stats && stats.songWeek) + '</b><i>' + (stats ? plural(stats.songWeek, PLAY_FORMS) : ' ') + '</i></div>' +
      '<div class="song-stat song-stat--last"><span>последний раз</span><b>' + esc(lastTxt) + '</b><i>' + esc(lastHint) + '</i></div>'
    );
  }

  function pagesChips(pages) {
    const out = [];
    for (let i = 0; i < PAGE_LABELS.length; i++) {
      if (pages & (1 << i)) out.push('<span class="v-page">' + PAGE_LABELS[i] + '</span>');
    }
    return out.length ? out.join('') : '<span class="v-page v-page--none">страницы не отмечены</span>';
  }

  let editingGuest = 0;

  function nameFormHtml(v) {
    return (
      '<form class="name-form" data-name-form="' + v.n + '" novalidate>' +
        '<input class="name-form__input" type="text" maxlength="' + NAME_MAX + '" value="' + esc(v.name || '') + '" placeholder="например, мама или друг саша" autocomplete="off" spellcheck="false" aria-label="Имя гостя №' + v.n + '">' +
        '<div class="name-form__actions">' +
          '<button class="name-form__btn name-form__btn--save" type="submit">сохранить</button>' +
          '<button class="name-form__btn" type="button" data-name-cancel>отмена</button>' +
        '</div>' +
        '<p class="name-form__hint">до 15 символов: буквы, цифры, пробел, дефис. Пустое поле — убрать имя.</p>' +
      '</form>'
    );
  }

  function visitorCardHtml(v, today, selfId) {
    const badges = [];
    if (v.n === selfId) badges.push('<span class="v-badge v-badge--self">это вы</span>');
    if (v.firstDay === today && v.visits <= 1) badges.push('<span class="v-badge v-badge--new">новый</span>');
    else if (v.lastDay === today) badges.push('<span class="v-badge v-badge--today">заходил сегодня</span>');
    else if (v.lastDay === today - 1) badges.push('<span class="v-badge">заходил вчера</span>');
    if (v.localName) badges.push('<span class="v-badge v-badge--local" title="Имя задано на другом устройстве — это изменение видно только в этом браузере">имя локально</span>');
    const firstTxt = v.firstDay === today ? 'сегодня' : dateFull(v.firstDay);
    const lastTxt = relDay(v.lastDay, today);
    const devLabel = DEVICES[v.device] || DEVICES[3];
    const devClass = v.device === 1 ? 'phone' : v.device === 2 ? 'tablet' : 'desktop';
    const hasName = !!v.name;
    const editOpen = editingGuest === v.n;
    const titles = hasName && !editOpen
      ? '<span class="visitor__name">' + esc(v.name) + '</span><span class="visitor__num">Гость №' + v.n + '</span>'
      : '<span class="visitor__name">Гость №' + v.n + '</span>';
    const renameBtn = editOpen ? '' :
      '<button class="visitor__rename" type="button" data-rename="' + v.n + '" title="' + (hasName ? 'Переименовать' : 'Дать имя') + '" aria-label="' + (hasName ? 'Переименовать гостя №' : 'Дать имя гостю №') + v.n + '">' +
        '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3ZM14.5 7.5l2 2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '<span>' + (hasName ? 'переименовать' : 'назвать') + '</span>' +
      '</button>';
    return (
      '<article class="visitor">' +
        '<div class="visitor__top">' +
          '<div class="visitor__who">' +
            '<span class="visitor__avatar visitor__avatar--' + devClass + '" aria-hidden="true">' +
              '<svg viewBox="0 0 24 24" width="20" height="20"><path d="' + (devClass === 'desktop' ? 'M3 5h18v11H3V5Zm5 14h8M12 16v3' : 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 14h2') + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '</span>' +
            '<span class="visitor__titles">' + titles + '</span>' +
            renameBtn +
          '</div>' +
          '<span class="visitor__visits" title="Сколько раз заходил">×' + v.visits + '</span>' +
        '</div>' +
        (editOpen ? nameFormHtml(v) : '') +
        (badges.length ? '<div class="visitor__badges">' + badges.join('') + '</div>' : '') +
        '<div class="visitor__device"><b>' + esc(BROWSERS[v.browser] || BROWSERS[0]) + '</b> · ' + esc(OSES[v.os] || OSES[0]) + ' · ' + esc(devLabel) + '</div>' +
        '<div class="visitor__geo">' + esc(TZ_LABELS[v.tz] || TZ_LABELS[0]) + ' · язык: ' + esc(LANGS[v.lang] || 'другой') + '</div>' +
        '<div class="visitor__dates">заходов: <b>' + v.visits + '</b> · впервые: ' + esc(firstTxt) + ' · последний: ' + esc(lastTxt) + '</div>' +
        '<div class="visitor__pages">' + pagesChips(v.pages) + '</div>' +
        songLineHtml(v, today) +
      '</article>'
    );
  }

  function songLineHtml(v, today) {
    const s = v.song;
    if (s && s.plays > 0) {
      const when = s.lastDay ? ' · последний раз ' + whenText(s.lastDay, s.lastMin, today) : '';
      return '<div class="visitor__song"><span class="visitor__song-ico" aria-hidden="true">♪</span><span><b>песня «Пончик»:</b> ' + s.plays + ' ' + plural(s.plays, TIMES_FORMS) + esc(when) + '</span></div>';
    }
    return '<div class="visitor__song visitor__song--none"><span class="visitor__song-ico" aria-hidden="true">♪</span><span>песню пока не включал</span></div>';
  }

  function visitorsHtml(res) {
    if (!res) return '<div class="chart chart--loading">загружаем гостей…</div>';
    const today = typeof res.today === 'number' ? res.today : dayIdx(new Date());
    const selfId = visitor && visitor.id ? visitor.id : 0;
    let html = '';
    // Пропуски в нумерации (номер выделен, но гостя не успели создать) — это нормально,
    // просто не показываем таких гостей в списке.
    if (!res.list.length) {
      html += '<p class="v-empty">' + (res.count > 0 ? 'Профили гостей пока не загрузились.' : 'Пока никто не заходил — статистика появится после первого визита.') + '</p>';
    } else {
      html += '<div class="visitors-list">' + res.list.map((v) => visitorCardHtml(v, today, selfId)).join('') + '</div>';
    }
    return html;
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
          '<section class="admin-chart-box song-box">' +
            '<div class="admin-chart-head"><h2>♪ песня «Пончик»</h2><span class="admin-chart-sum" id="songSum"></span></div>' +
            '<div class="song-stats" id="songStats">' + songStatsHtml(null, null) + '</div>' +
            '<div id="songChart">' + chartHtml(null, { forms: PLAY_FORMS, aria: 'Прослушивания песни по дням за последние 7 дней' }) + '</div>' +
            '<p class="visitors-note">Здесь видно, когда гости включали песню «Пончик» (нажали на Пончика на главной): общее число прослушиваний по дням и у каждого гостя в его карточке.</p>' +
          '</section>' +
          '<section class="admin-chart-box visitors-box">' +
            '<div class="admin-chart-head"><h2>кто заходил</h2><span class="admin-chart-sum" id="visitorsSum"></span></div>' +
            '<div id="visitorsList"><div class="chart chart--loading">загружаем гостей…</div></div>' +
            '<p class="visitors-note">Чтобы дать гостю имя, нажмите «назвать» на его карточке — имя сохранится и будет показываться вместо номера. Гости различаются по анонимному номеру, который сайт выдаёт браузеру. Сайт не просит никаких разрешений и не собирает личные данные — только то, что браузер сам сообщает о себе: устройство, браузер, язык, часовой пояс и открытые страницы. Один браузер — один гость: телефон и компьютер считаются разными гостями.</p>' +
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
    const alive = () => token === renderToken && !!host.querySelector('.page-admin');
    const logout = $('#adminLogout', host);
    if (logout) logout.addEventListener('click', () => { play('click'); setAuthed(false); location.hash = '#/'; });
    const refresh = $('#adminRefresh', host);
    const visEl = $('#visitorsList', host);
    let lastVis = null;
    const renderVisitors = () => {
      if (!visEl || !lastVis) return;
      visEl.innerHTML = visitorsHtml(lastVis);
      const inp = visEl.querySelector('.name-form__input');
      if (inp) { inp.focus(); inp.select(); }
    };
    if (visEl) {
      visEl.addEventListener('click', (e) => {
        const ren = e.target.closest('[data-rename]');
        if (ren) { play('click'); editingGuest = Number(ren.getAttribute('data-rename')) || 0; renderVisitors(); return; }
        const cancel = e.target.closest('[data-name-cancel]');
        if (cancel) { play('click'); editingGuest = 0; renderVisitors(); }
      });
      visEl.addEventListener('submit', async (e) => {
        const form = e.target.closest('[data-name-form]');
        if (!form) return;
        e.preventDefault();
        const n = Number(form.getAttribute('data-name-form')) || 0;
        const input = form.querySelector('.name-form__input');
        const guest = lastVis && lastVis.list ? lastVis.list.find((x) => x.n === n) : null;
        if (!guest) return;
        const saveBtn = form.querySelector('.name-form__btn--save');
        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'сохраняем…'; }
        let res;
        try { res = await saveGuestName(guest, input ? input.value : ''); }
        catch (err) { res = { name: guest.name || '', localOnly: true, raw: guest.rawName || [0, 0, 0] }; }
        guest.name = res.name;
        guest.localName = !!res.localOnly;
        if (res.raw) guest.rawName = res.raw;
        editingGuest = 0;
        writeJson(VISITORS_CACHE_KEY, {
          at: lastVis.at || Date.now(), count: lastVis.count || 0, list: lastVis.list, missing: lastVis.missing || [],
        });
        renderVisitors();
        play('sparkle');
      });
      visEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && e.target.closest && e.target.closest('.name-form')) {
          e.stopPropagation();
          editingGuest = 0;
          renderVisitors();
        }
      });
    }
    const load = async () => {
      editingGuest = 0;
      if (refresh) { refresh.disabled = true; refresh.textContent = 'обновляем…'; }
      const stats = await getStats();
      if (!alive()) return;
      const statsEl = $('#adminStats', host);
      if (statsEl) statsEl.innerHTML = tilesHtml(stats);
      const chartEl = $('#adminChart', host);
      if (chartEl) chartEl.innerHTML = chartHtml(stats);
      const weekEl = $('#adminWeek', host);
      if (weekEl) weekEl.textContent = 'итого: ' + stats.week + ' ' + plural(stats.week, VISITS_FORMS);
      const noteEl = $('#adminNote', host);
      const songSumEl = $('#songSum', host);
      const songStatsEl = $('#songStats', host);
      const songChartEl = $('#songChart', host);
      const todayNow = dayIdx(new Date());
      if (songSumEl) songSumEl.textContent = 'итого за 7 дней: ' + stats.songWeek + ' ' + plural(stats.songWeek, PLAY_FORMS);
      if (songChartEl) songChartEl.innerHTML = chartHtml({ days: stats.songDays }, { forms: PLAY_FORMS, aria: 'Прослушивания песни по дням за последние 7 дней' });

      // если гостей много — сначала показываем то, что уже сохранено, и статус загрузки
      const cache = readVisitorsCache();
      const sumEl = $('#visitorsSum', host);
      if (sumEl) sumEl.textContent = stats.visitorsCount + ' ' + plural(stats.visitorsCount, GUESTS_FORMS);
      if (visEl && stats.online && stats.visitorsCount > 12 && cache && cache.list && cache.list.length) {
        lastVis = Object.assign({ today: todayNow, online: true }, cache);
        renderVisitors();
      }
      if (songStatsEl) songStatsEl.innerHTML = songStatsHtml(stats, lastListenOf(lastVis && lastVis.list), todayNow);
      if (noteEl) {
        noteEl.classList.remove('is-warn');
        noteEl.textContent = stats.online ? 'обновлено ' + timeStr(new Date()) + ' · загружаем профили гостей…' : '';
      }

      const vis = await getVisitors(stats.visitorsCount, stats.online);
      if (!alive()) return;
      lastVis = vis;
      if (visEl) renderVisitors();
      if (songStatsEl) songStatsEl.innerHTML = songStatsHtml(stats, lastListenOf(vis.list), todayNow);
      if (sumEl) sumEl.textContent = vis.list.length + ' ' + plural(vis.list.length, GUESTS_FORMS);
      // плитка «уникальных гостей» — по реально найденным профилям, а не по счётчику выданных номеров
      const guestTile = host.querySelector('.stat-tile--guests');
      if (guestTile) {
        const gv = guestTile.querySelector('.stat-tile__value');
        const gh = guestTile.querySelector('.stat-tile__hint');
        if (gv) gv.textContent = String(vis.list.length);
        if (gh) gh.textContent = plural(vis.list.length, GUESTS_FORMS);
      }
      if (noteEl) {
        let note;
        if (stats.online && vis.online) note = 'общий счётчик для всех посетителей · обновлено ' + timeStr(new Date());
        else if (vis.cached || stats.source === 'remote-cache') note = 'счётчик недоступен — показаны последние сохранённые данные' + (vis.at ? ' (' + timeAgo(vis.at) + ')' : '');
        else note = 'счётчик недоступен — показан локальный счётчик этого браузера';
        noteEl.textContent = note;
        noteEl.classList.toggle('is-warn', !(stats.online && vis.online));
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
    getVisitors,
    encodeProfile,
    decodeProfile,
    normalizeName,
    encodeNameValues,
    decodeNameValues,
    encodeSong,
    decodeSong,
    trackSong,
    deviceId,
  };
})();
