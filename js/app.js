// «ФотоМания» — интерактивный комикс. Роутер, прелоадер, страницы, звук, хотспоты сцены.
// Том II «Обратная сторона плёнки»: запускается после того, как на главной лопнули все 4 шара.
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const G = 'assets/gen/';
  const P = 'assets/photos/';
  const D = 'assets/dark/';
  const INK_KEY = 'fotomania_ink_v1';

  const pageEl = $('#page');
  const preloader = $('#preloader');
  const soundBtn = $('#soundBtn');
  const toastEl = $('#toast');
  const surprise = $('#surprise');

  let routeKey = '';
  let pageName = 'home';
  let interacted = false;
  let firstRender = true;
  let routeTimer = null;
  let toastTimer = null;
  let lastHover = 0;
  let leavingToInk = false;

  // ---------- ТЁМНОЕ СОСТОЯНИЕ (лопнувшие шары, стадия, «вернуть имя») ----------
  // Состояние живёт только до перезагрузки страницы: после F5 сайт снова показывает обычную светлую версию.
  // Внутри одной сессии (переходы по #/…) лопнувшие шары не возвращаются.
  const ink = { popped: [false, false, false, false], stage: 0, freed: false };
  function loadInk() {
    // чистим старый ключ от прошлых версий, где тьма сохранялась между перезагрузками
    try { localStorage.removeItem(INK_KEY); } catch (e) {}
  }
  function saveInk() { /* намеренно не сохраняем между перезагрузками */ }
  function updateResetBtn() {
    const btn = $('#resetInkBtn');
    if (!btn) return;
    btn.hidden = ink.stage < 1;
  }
  function applyInkDom() {
    const st = ink.stage;
    document.documentElement.dataset.ink = String(st);
    document.documentElement.classList.toggle('is-ink', st >= 4);
    document.documentElement.classList.toggle('is-freed', st >= 4 && ink.freed);
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.setAttribute('content', st >= 4 ? '#0a0812' : '#fff6f0');
    if (window.Sound && Sound.setDarkLevel) Sound.setDarkLevel(st);
    updateResetBtn();
  }
  const isDarkWorld = () => ink.stage >= 4;

  // «Обычная версия»: сразу вернуть светлый том I (шары снова на месте).
  // После перезагрузки страницы она появляется сама, без кнопки.
  function doResetInk() {
    ink.popped = [false, false, false, false];
    ink.stage = 0;
    ink.freed = false;
    document.body.classList.remove('is-dark', 'is-dark-pre', 'is-pop-final', 'is-glitch', 'is-chapter-done', 'is-hot');
    applyInkDom();
    if (window.Scenes) Scenes.setInkState(ink);
    routeKey = '';
    const h = location.hash;
    if (h === '#/ink' || h === '#/capture' || /^#\/chapter\//.test(h)) {
      // из тёмных экранов и тёмных глав возвращаемся на главную, где снова видны шары
      location.hash = '#/';
    }
    render(true);
  }

  // ---------- УТИЛИТЫ ----------
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function dh() { return window.DARK_HOME || { wish: [''], say: [[]], tip: [''], read: [''], tag: [''], surprise: [[]] }; }
  function parseHash() {
    const raw = (location.hash || '').replace(/^#\/?/, '').replace(/\/+$/, '');
    let s = raw, darkAlias = false;
    if (s.indexOf('dark/') === 0) { darkAlias = true; s = s.slice(5); }
    let r;
    if (!s) r = { name: 'home' };
    else if (s === 'ink') r = { name: 'ink' };
    else if (s === 'capture') r = { name: 'capture' };
    else if (s === 'chapters') r = { name: 'chapters' };
    else if (s === 'about') r = { name: 'about' };
    else if (s === 'legal') r = { name: 'legal' };
    else if (s === 'admin') r = { name: 'admin' };
    else {
      const m = s.match(/^chapter\/(\d+)$/);
      if (m) r = { name: 'chapter', id: +m[1] };
      else r = { name: 'home' };
    }
    // после того как лопнули все шары, весь сайт становится тёмным (том II)
    r.dark = darkAlias || (isDarkWorld() && (r.name === 'chapters' || r.name === 'about' || r.name === 'chapter' || r.name === 'legal'));
    if (r.name === 'chapter') {
      const list = r.dark ? (window.DARK_CHAPTERS || []) : window.CHAPTERS;
      r.id = Math.max(1, Math.min(list.length, r.id | 0));
    }
    return r;
  }
  function configFor(r) {
    const dark = !!r.dark;
    if (r.name === 'home') {
      if (isDarkWorld()) return { key: 'darkhome', ambient: ink.freed ? 'dark-chapters' : 'dark-home', scene: 'home', nav: '', dark: true };
      return { key: 'home', ambient: 'home', scene: 'home', nav: '', dark: false };
    }
    if (r.name === 'ink') return { key: 'ink', ambient: 'dark-ink', scene: 'ink', nav: '', dark: true };
    if (r.name === 'capture') return { key: 'capture', ambient: 'dark-ink', scene: 'dark-capture', nav: '', dark: true };
    if (r.name === 'chapters') return dark ? { key: 'dchapters', ambient: 'dark-chapters', scene: 'dark-chapters', nav: 'chapters', dark: true } : { key: 'chapters', ambient: 'chapters', scene: 'chapters', nav: 'chapters', dark: false };
    if (r.name === 'about') return dark ? { key: 'dabout', ambient: 'dark-chapters', scene: 'dark-about', nav: 'about', dark: true } : { key: 'about', ambient: 'about', scene: 'about', nav: 'about', dark: false };
    if (r.name === 'legal') return dark ? { key: 'dlegal', ambient: 'dark-chapters', scene: 'dark-legal', nav: '', dark: true } : { key: 'legal', ambient: 'legal', scene: 'none', nav: '', dark: false };
    if (r.name === 'admin') return { key: 'admin', ambient: dark ? 'dark-chapters' : 'legal', scene: 'none', nav: '', dark: dark };
    if (r.name === 'chapter') {
      if (dark) {
        const list = window.DARK_CHAPTERS || [];
        const ch = list.find((c) => c.id === r.id) || list[0];
        return { key: 'dchapter:' + ch.id, ambient: ch.amb, scene: 'dark-chapter:' + ch.id, nav: 'chapters', id: ch.id, dark: true };
      }
      const ch = window.CHAPTERS.find((c) => c.id === r.id) || window.CHAPTERS[0];
      return { key: 'chapter:' + ch.id, ambient: ch.amb, scene: 'chapter:' + ch.id, nav: 'chapters', id: ch.id, dark: false };
    }
    return { key: 'home', ambient: 'home', scene: 'home', nav: '', dark: false };
  }
  loadInk();
  let currentCfg = configFor(parseHash());

  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2300);
  }

  // ---------- ПРЕЛОАДЕР ----------
  function preloadAssets(onProgress) {
    const urls = [];
    // в тёмном мире фотографии старого тома не нужны — не тратим трафик и время загрузки
    if (!isDarkWorld()) for (let i = 1; i <= 19; i++) urls.push(P + 'p' + String(i).padStart(2, '0') + '.webp');
    ['mascot-idle.webp', 'mascot-happy.webp', 'mascot-bark.webp', 'mascot-head.webp', 'cover-1.webp', 'cover-2.webp', 'cover-3.webp', 'cover-4.webp', 'cover-5.webp',
      'city.webp', 'hills.webp', 'moon.webp', 'clouds.webp', 'woofer.webp', 'vinyl.webp', 'note.webp', 'platform.webp', 'star.webp', 'sparkle.webp', 'bone.webp', 'paw.webp', 'heart.webp',
      'balloon-red.webp', 'balloon-yellow.webp', 'balloon-pink.webp', 'balloon-mint.webp',
      'sticker-gav.webp', 'sticker-tyav.webp', 'sticker-nyam.webp', 'sticker-ogo.webp', 'sticker-ah.webp', 'sticker-ponchik.webp', 'sticker-mania.webp', 'sticker-hrum.webp', 'sticker-gav-gav.webp', 'sticker-mur.webp'
    ].forEach((f) => urls.push(G + f));
    let loaded = 0;
    const total = urls.length;
    let lastP = -1;
    return Promise.all(urls.map((u) => new Promise((res) => {
      const im = new Image();
      const done = () => {
        loaded++;
        const p = loaded / total;
        if (onProgress && (p - lastP > 0.01 || loaded === total)) { lastP = p; onProgress(p); }
        res();
      };
      im.onload = done; im.onerror = done; im.src = u;
    })));
  }

  function runPreloader() {
    if (isDarkWorld()) {
      const pm = $('.preloader__mascot'); if (pm) pm.src = D + 'head.svg';
      const pl = $('.preloader__label'); if (pl) pl.textContent = 'ФотоМания · II';
      const ps = $('.preloader__sub'); if (ps) ps.textContent = 'проявляем обратную сторону плёнки…';
      document.body.classList.add('is-dark-pre');
    }
    const ring = $('#ringFg'), bar = $('#preBar');
    const CIRC = 2 * Math.PI * 52;
    if (ring) ring.style.strokeDasharray = CIRC.toFixed(1);
    const setP = (p) => {
      const v = Math.max(0, Math.min(1, p));
      if (ring) ring.style.strokeDashoffset = (CIRC * (1 - v)).toFixed(1);
      if (bar) bar.style.transform = 'scaleX(' + v.toFixed(3) + ')';
    };
    setP(0.02);
    const t0 = performance.now();
    const minDur = 1500; // чтобы анимация прелоадера успела показаться
    const jobs = Promise.all([
      preloadAssets((p) => setP(0.04 + p * 0.92)),
      Scenes.preload(),
    ]);
    jobs.then(() => {
      const left = Math.max(0, minDur - (performance.now() - t0));
      setTimeout(() => {
        setP(1);
        document.body.classList.remove('is-loading');
        document.body.classList.add('is-ready');
        if (preloader) {
          preloader.classList.add('is-done');
          setTimeout(() => { preloader.hidden = true; }, 900);
        }
        if (interacted) Sound.play(isDarkWorld() ? 'whisper' : 'chime', { base: 1047, gain: 0.08 });
        if (isDarkWorld() && pageName === 'home') homeSay(pick(dh().say[4]));
      }, left + 150);
    });
  }

  // ---------- ЭФФЕКТЫ ----------
  const HOME_LINES = [
    'Гав! Я Пончик. Загляни в главы — там всё самое вкусное!',
    'Кликай по шарам — они не обидятся.',
    'Пластинка крутится — музыка играет. Магия!',
    'Гав-гав! А ты уже видел главу про блины?',
    'Колонки басовитые, я проверял.',
  ];

  function spawnSticker(name, x, y, big) {
    const layer = $('#fxLayer');
    if (!layer) return;
    const im = document.createElement('img');
    im.className = 'sticker-fly' + (big ? ' sticker-fly--big' : '');
    im.src = G + name;
    im.alt = '';
    im.style.left = x + 'px'; im.style.top = y + 'px';
    im.style.setProperty('--r', (Math.random() * 16 - 8) + 'deg');
    layer.appendChild(im);
    setTimeout(() => im.remove(), 1300);
  }
  function spawnSpark(x, y, color) {
    const layer = $('#fxLayer');
    if (!layer) return;
    const im = document.createElement('img');
    im.className = 'spark-fly';
    im.src = G + 'sparkle.webp';
    im.alt = '';
    im.style.left = x + 'px'; im.style.top = y + 'px';
    im.style.setProperty('--dx', (Math.random() * 40 - 20) + 'px');
    im.style.setProperty('--dy', (-30 - Math.random() * 30) + 'px');
    if (color) im.style.filter = color;
    layer.appendChild(im);
    setTimeout(() => im.remove(), 800);
  }
  function spawnConfettiAt(x, y, n) {
    const layer = $('#fxLayer');
    if (!layer) return;
    const imgs = ['star.webp', 'paw.webp', 'sparkle.webp', 'heart.webp'];
    for (let i = 0; i < (n || 10); i++) {
      const im = document.createElement('img');
      im.className = 'confetti-fly';
      im.src = G + imgs[Math.floor(Math.random() * imgs.length)];
      im.alt = '';
      const ang = Math.random() * Math.PI * 2, dist = 60 + Math.random() * 110;
      im.style.left = x + 'px'; im.style.top = y + 'px';
      im.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      im.style.setProperty('--dy', (Math.sin(ang) * dist - 40) + 'px');
      im.style.setProperty('--rot', (Math.random() * 520 - 260) + 'deg');
      im.style.setProperty('--sz', (16 + Math.random() * 18) + 'px');
      layer.appendChild(im);
      setTimeout(() => im.remove(), 950);
    }
  }
  // тёмные брызги/капли на месте клика
  function spawnDropAt(x, y, n) {
    const layer = $('#fxLayer');
    if (!layer) return;
    const cols = ['#8a1b1b', '#0e0b0c', '#560d10', '#c9b99f', '#2c3252'];
    for (let i = 0; i < (n || 7); i++) {
      const el = document.createElement('i');
      el.className = 'drop-fly';
      const ang = Math.random() * Math.PI * 2, dist = 30 + Math.random() * 70;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      el.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      el.style.setProperty('--dy', (Math.sin(ang) * dist + 30) + 'px');
      el.style.setProperty('--sz', (6 + Math.random() * 9) + 'px');
      el.style.background = cols[Math.floor(Math.random() * cols.length)];
      layer.appendChild(el);
      setTimeout(() => el.remove(), 800);
    }
  }
  // тёмный «конфетти»-лоскутки, когда лопается шар (стадии 1+)
  function spawnScrapsAt(x, y, n) {
    const layer = $('#fxLayer');
    if (!layer) return;
    const cols = ['#7e1a1c', '#8a6a22', '#7a4a5e', '#3c5a56', '#c9b99f', '#0e0b0c'];
    for (let i = 0; i < (n || 8); i++) {
      const el = document.createElement('i');
      el.className = 'scrap-fly';
      const ang = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 110;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      el.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      el.style.setProperty('--dy', (Math.sin(ang) * dist - 20) + 'px');
      el.style.setProperty('--rot', (Math.random() * 640 - 320) + 'deg');
      el.style.setProperty('--sz', (10 + Math.random() * 16) + 'px');
      el.style.background = cols[Math.floor(Math.random() * cols.length)];
      layer.appendChild(el);
      setTimeout(() => el.remove(), 1000);
    }
  }

  function homeSay(text) {
    const el = $('#homeSay') || $('#inkSay');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on');
  }

  // ---------- ЛОПНУВШИЕ ШАРЫ ----------
  function onBalloonPopped(stage, idx) {
    ink.popped = Scenes.popped;
    ink.stage = stage;
    applyInkDom();
    saveInk();
    updateHomeChrome();
    if (stage >= 4) {
      // все четыре шара лопнули: Пончик окончательно становится «им», уходим на обратную сторону плёнки
      leavingToInk = true;
      document.body.classList.add('is-pop-final');
      Sound.play('sting'); Sound.play('boom');
      showToast('все шары лопнули. он обернулся…');
      setTimeout(() => {
        document.body.classList.remove('is-pop-final');
        leavingToInk = false;
        if (location.hash === '#/ink') render(false); else location.hash = '#/ink';
      }, 2300);
    } else {
      Sound.play('tear');
      showToast(stage === 1 ? 'шар лопнул и не вернётся. Пончик изменился…' : stage === 2 ? 'ещё один. Пончик меняется всё сильнее…' : 'остался последний шар. потом будет поздно');
    }
    if (isDarkWorld()) { /* только что стали тёмным миром — шапка/ссылки теперь ведут в том II */ }
  }

  // обновляет тексты на главной под текущую стадию (без перерисовки сцены)
  function updateHomeChrome() {
    if (pageName !== 'home') return;
    const st = Math.max(0, Math.min(4, ink.stage));
    const H = dh();
    const root = $('.page-home');
    if (!root) return;
    const set = (sel, txt) => { const el = $(sel, root); if (el) el.textContent = txt; };
    const tagB = $('.home__tag b', root); if (tagB) tagB.textContent = H.tag[st] || H.tag[0];
    set('.home__wish', H.wish[st] || H.wish[0]);
    const tip = $('.home__tip-text', root); if (tip) tip.textContent = H.tip[st] || H.tip[0];
    set('#readBtn', H.read[st] || H.read[0]);
    const wishEl = $('.home__wish', root); if (wishEl) wishEl.dataset.stage = String(st);
  }

  // ---------- ХОТСПОТЫ ----------
  function onHotspot(h, x, y) {
    if (pageName === 'ink') {
      if (h.id === 'ink-door') { Sound.play('click'); Sound.play('whoosh', { dir: -1 }); location.hash = '#/chapters'; }
      else if (h.id === 'ink-up') { Sound.play('click'); Sound.play('whoosh', { dir: 1 }); location.hash = '#/'; }
      else if (h.id === 'ink-human') {
        Sound.play('whisper'); Sound.play('knock');
        const lines = ink.freed
          ? ['Человек кивает тебе. Его лицо наконец-то перестало улыбаться.', '«Ты назвала имя вслух. Оно отпустило. Не оборачивайся, пока идёшь наверх».', 'Он всё ещё стоит там. Он всегда будет стоять там — для следующего.']
          : ['«Не спускайся туда, где горит красная дверь. Но ты уже спускаешься, да?»', '«Я тоже думал, что лопну шары и всё закончится. Их было четыре. Как и у тебя».', '«Оно не убивает. Оно просто остаётся жить внутри — и улыбается твоей улыбкой».'];
        homeSay(pick(lines));
        spawnDropAt(x, y, 6);
      }
      return;
    }
    if (pageName !== 'home') return;
    const st = ink.stage;
    switch (h.id) {
      case 'mascot':
        if (st === 0) {
          startConcert();
        } else if (st < 4) {
          Sound.play(st === 1 ? 'growl' : st === 2 ? 'tear' : 'knock');
          homeSay(pick(dh().say[st]));
          spawnDropAt(x, y, 8);
        } else if (ink.freed) {
          Sound.play('whisper');
          homeSay('Оно отпустило тебя. Почти. Ты всё ещё слышишь, как оно дышит в такт с тобой.');
          spawnDropAt(x, y, 4);
        } else {
          Sound.play('whisper'); Sound.play('sting');
          homeSay(pick(dh().say[4]));
          spawnDropAt(x, y, 10);
        }
        break;
      case 'balloon': {
        const idx = h.idx;
        const wasLast = Scenes.remaining === 1;
        Sound.play('pop');
        if (st >= 1 || wasLast) { Sound.play('tear'); } else { Sound.play('sparkle'); }
        const ok = Scenes.popBalloon(idx);
        if (ok) {
          if (wasLast) { spawnDropAt(x, y, 14); }
          else if (st >= 1) { spawnScrapsAt(x, y, 9); spawnDropAt(x, y, 5); }
          else { spawnConfettiAt(x, y, 7); }
        }
        break;
      }
      case 'vinyl':
        Sound.play('whoosh', { dir: 1, gain: 0.1 });
        Sound.play(st >= 2 ? 'glitch' : 'musicbox', { gain: 0.07 });
        if (st >= 2) Sound.play('whisper');
        Scenes.whooshVinyl();
        spawnSticker(st >= 2 ? 'sticker-mur.webp' : 'sticker-ponchik.webp', x, y - 20, false);
        if (st >= 2) homeSay(pick(['Пластинка крутится быстрее, чем должна. Вместо песни — шёпот.', 'На пластинке трещина. Она была там всегда, просто ты не замечала.']));
        break;
      case 'wooferL': case 'wooferR':
        Sound.play('thud');
        if (st >= 2) { Sound.play('growl'); spawnDropAt(x, y, 7); }
        else { Sound.play('bark', { base: 190 + (h.id === 'wooferR' ? 40 : 0), gain: 0.26 }); Scenes.react('happy', 0.9); spawnConfettiAt(x, y, 6); }
        break;
      case 'moon':
        Sound.play(st >= 2 ? 'sting' : 'chime', { base: 1175 });
        if (st < 2) Sound.play('sparkle', { base: 1568 });
        spawnSticker('sticker-ah.webp', x, y + 30, false);
        if (st >= 2) homeSay(st === 4 && ink.freed ? 'Луна наконец закрыла глаз. Ей тоже нужно было выспаться.' : 'На луне — зрачок. Он следит, чтобы ты не ушла раньше времени.');
        break;
      default: break;
    }
  }

  // ---------- КОНЦЕРТ ПОНЧИКА (песня «Пончик» по клику на героя; только пока шары целы) ----------
  const SONG_URL = 'assets/audio/ponchik.mp3';
  let concertActive = false;

  function startConcert() {
    if (concertActive) return;
    const el = $('#concert');
    if (!el) return;
    if (!Sound.isOn()) { Sound.setOn(true); updateSoundUI(); }
    Sound.unlock();
    concertActive = true;
    el.hidden = false;
    el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on');
    document.body.classList.add('is-concert');
    Sound.play('whoosh', { dir: 1, gain: 0.12 });
    setTimeout(() => { if (concertActive) { Sound.play('sparkle'); Sound.play('bell'); } }, 200);
    const ok = Sound.playSong(SONG_URL, (ended) => { endConcert(!!ended); });
    if (!ok) { showToast('Не получилось включить песню'); endConcert(false); }
    else if (window.Admin && window.Admin.trackSong) { try { window.Admin.trackSong(); } catch (e) {} }
  }
  function endConcert(natural) {
    if (concertActive) {
      concertActive = false;
      Sound.stopSong();
      document.body.classList.remove('is-concert');
      const el = $('#concert');
      if (el) { el.classList.remove('is-on'); setTimeout(() => { if (!concertActive) el.hidden = true; }, 340); }
      if (natural) { Sound.play('fanfare'); Sound.play('sparkle'); showToast('Пончик допел! Гав!'); homeSay(pick(HOME_LINES)); }
    } else if (!natural) {
      Sound.stopSong();
    }
  }

  // ---------- ГЛАВНАЯ ----------
  function renderHome() {
    const st = Math.max(0, Math.min(4, ink.stage));
    const H = dh();
    const darkHome = st >= 4;
    const tipText = H.tip[st] || H.tip[0];
    const tagText = H.tag[st] || H.tag[0];
    const wishText = H.wish[st] || H.wish[0];
    const readText = H.read[st] || H.read[0];
    pageEl.innerHTML =
      '<div class="page page-home' + (darkHome ? ' page-home--dark' : '') + (st > 0 ? ' page-home--ink' + st : '') + '">' +
        '<h1 class="sr-only">ФотоМания — интерактивный комикс о Пончике</h1>' +
        '<div class="home__tag"><b>' + esc(tagText) + '</b></div>' +
        '<div class="home__wish" data-stage="' + st + '">' + esc(wishText) + '</div>' +
        '<div class="home__say" id="homeSay" aria-live="polite"></div>' +
        '<div class="home__tip"><span class="tip-paw"><img src="' + G + 'paw.webp" alt=""></span><span class="home__tip-text">' + esc(tipText) + '</span></div>' +
        '<div class="home__button-container">' +
          '<button class="home__button" id="readBtn" type="button">' + esc(readText) + '</button>' +
        '</div>' +
        (darkHome ? '' :
        '<div class="concert" id="concert" hidden aria-label="Пончик поёт на сцене">' +
          '<img class="concert__singer" src="' + G + 'mascot-sing.webp?v=2" alt="Пончик поёт в микрофон на сцене перед толпой" draggable="false">' +
          '<div class="concert__notes" aria-hidden="true"><span>♪</span><span>♫</span><span>♪</span><span>♫</span><span>♪</span><span>♫</span></div>' +
          '<div class="concert__caption">' +
            '<div class="concert__title">Пончик поёт!</div>' +
            '<p class="concert__text">Пончик сам записал вокал, будучи в комнате с хачами, и отправил на сведение звукоинженеру.</p>' +
            '<button class="btn-pill btn-pill--accent" id="concertStop" type="button">закончить песню</button>' +
          '</div>' +
        '</div>') +
      '</div>' +
      '<div id="fxLayer" class="fx-layer" aria-hidden="true"></div>';
    const read = $('#readBtn');
    read.addEventListener('click', () => {
      if (ink.stage === 0) {
        Sound.play('locked');
        showToast('сначала лопни все шары — их четыре. он просил');
        document.body.classList.remove('is-nudge'); void document.body.offsetWidth; document.body.classList.add('is-nudge');
        return;
      }
      if (!isDarkWorld()) {
        Sound.play('locked');
        showToast('осталось шаров: ' + Scenes.remaining + '. лопни их все');
        return;
      }
      Sound.play('click'); Sound.play('whisper');
      location.hash = '#/ink';
    });
    read.addEventListener('pointerenter', () => Sound.play('hover'));
    const con = $('#concert');
    if (con) con.addEventListener('click', (ev) => {
      if (ev.target === con) { Sound.play('click'); endConcert(false); }
    });
    const conStop = $('#concertStop');
    if (conStop) conStop.addEventListener('click', (ev) => { ev.stopPropagation(); Sound.play('click'); endConcert(false); });
    Scenes.react('idle', 0);
    if (darkHome) setTimeout(() => { if (pageName === 'home') homeSay(pick(H.say[4])); }, 900);
  }

  // ---------- ОБРАТНАЯ СТОРОНА ПЛЁНКИ (#/ink) ----------
  function renderInk() {
    const freed = ink.freed;
    pageEl.innerHTML =
      '<div class="page page-home page-ink' + (freed ? ' page-ink--freed' : '') + '">' +
        '<h1 class="sr-only">Колодец из глаз — обратная сторона плёнки</h1>' +
        '<div class="home__tag"><b>том II · обратная сторона</b></div>' +
        '<div class="home__wish">' + (freed ? 'оно отпустило тебя. почти. колодец закрыт, но лестница осталась' : 'все четыре шара лопнули. под городом открылась лестница, которой раньше не было') + '</div>' +
        '<div class="home__say ink__say" id="inkSay" aria-live="polite"></div>' +
        '<div class="home__tip"><span class="tip-paw tip-paw--ink">✦</span><span>нажми на красную дверь внизу колодца — или на человека слева. он ещё дышит</span></div>' +
        '<div class="home__button-container home__button-container--ink">' +
          '<button class="ink__up" id="inkUp" type="button">↑ наверх</button>' +
          '<button class="home__button home__button--ink" id="inkDown" type="button">' + (freed ? 'спуститься снова' : 'спуститься') + '</button>' +
        '</div>' +
      '</div>' +
      '<div id="fxLayer" class="fx-layer" aria-hidden="true"></div>';
    const down = $('#inkDown');
    down.addEventListener('click', () => { Sound.play('click'); Sound.play('whoosh', { dir: -1 }); location.hash = '#/chapters'; });
    down.addEventListener('pointerenter', () => Sound.play('hover'));
    const up = $('#inkUp');
    if (up) {
      up.addEventListener('click', () => { Sound.play('click'); Sound.play('whoosh', { dir: 1 }); location.hash = '#/'; });
      up.addEventListener('pointerenter', () => Sound.play('hover'));
    }
    setTimeout(() => { if (pageName === 'ink') homeSay(freed ? 'Ты назвала имя вслух. Оно отпустило — но лестница всё ещё здесь, и она помнит твои шаги.' : 'Четыре шара. Четыре шва. Внизу колодца горит красная дверь, и она уже открыта.'); }, 1100);
  }

  // ---------- СПИСОК ГЛАВ ----------
  function renderChapters(dark) {
    const list = dark ? (window.DARK_CHAPTERS || []) : window.CHAPTERS;
    const cards = list.map((c, i) =>
      '<a class="chapter-card' + (dark ? ' chapter-card--dark' : '') + '" href="#/chapter/' + c.id + '" style="--i:' + i + ';--tint:' + c.tint + '">' +
        '<span class="chapter-card__num">' + c.num + '</span>' +
        '<span class="chapter-card__cover"><img src="' + c.cover + '" alt="Обложка главы ' + c.num + '" draggable="false" decoding="async"></span>' +
        '<span class="chapter-card__texts">' +
          '<span class="chapter-card__title">' + esc(c.title) + '</span>' +
          '<span class="chapter-card__sub">' + esc(c.sub) + '</span>' +
        '</span>' +
        '<span class="chapter-card__meta"><span class="chapter-card__count">' + c.panels.length + ' кадра</span><span class="chapter-card__time">' + c.time + '</span></span>' +
        '<span class="chapter-card__arrow" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<span class="chapter-card__peek"><img src="' + (dark ? D + 'head.svg' : G + 'mascot-head.webp') + '" alt="" draggable="false"></span>' +
      '</a>'
    ).join('');
    pageEl.innerHTML =
      '<div class="page page-chapters' + (dark ? ' page-chapters--dark' : '') + '">' +
        '<div class="chapters__inner">' +
          '<div class="chapters__head">' +
            (dark ? '<div class="chapters__warn">том II · обратная сторона плёнки · читать по порядку, не моргая</div>' : '') +
            '<h1 class="chapters__title">' + (dark ? 'главы <em>II</em>' : 'главы') + '</h1>' +
            '<p class="chapters__lead">' + (dark
              ? 'Пять глав, которые начались после того, как лопнули шары. Фотографий больше нет — только то, что проявилось. Нажимай на кадры: оно озвучит каждый.'
              : 'Пять историй про Пончика. Каждый кадр — рисованное фото из жизни: нажми на него в главе, и он оживёт.') + '</p>' +
          '</div>' +
          '<div class="chapters__list">' + cards + '</div>' +
          '<div class="chapters__foot">' +
            '<button class="btn-pill ' + (dark ? 'btn-pill--blood' : 'btn-pill--accent') + '" id="surpriseInline" type="button">' + (dark ? '✶ оно приготовило сюрприз' : '🎁 сюрприз от Пончика') + '</button>' +
            (dark ? '<a class="btn-pill btn-pill--ghost" href="#/capture">вернуть имя</a>' : '<a class="btn-pill btn-pill--ghost" href="#/about">кто такой Пончик?</a>') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="fxLayer" class="fx-layer" aria-hidden="true"></div>';
    const listEl = $('.chapters__list', pageEl);
    listEl.addEventListener('pointerover', (e) => {
      const card = e.target.closest('.chapter-card');
      if (!card) return;
      const now = performance.now();
      if (now - lastHover > 140) { lastHover = now; Sound.play('hover'); }
    });
    listEl.addEventListener('click', (e) => {
      const card = e.target.closest('.chapter-card');
      if (card) { Sound.play(dark ? 'whisper' : 'click'); }
    });
    const sb = $('#surpriseInline');
    if (sb) sb.addEventListener('click', () => { Sound.play('click'); openSurprise(); });
  }

  // ---------- ОБО МНЕ ----------
  function renderAbout(dark) {
    if (dark) {
      pageEl.innerHTML =
        '<div class="page page-about page-about--dark">' +
          '<section class="about-hero">' +
            '<h1 class="about-hero__title">интерактивный комикс о круглом псе, который просто хотел, чтобы всем стало чуть веселее. теперь он хочет, чтобы ты осталась.</h1>' +
            '<p class="about-hero__wish">Пончику очень хотелось, чтобы ты улыбалась. теперь он хочет, чтобы ты улыбалась всегда.</p>' +
            '<div class="about-hero__scroll">листай вниз <span aria-hidden="true">↓</span></div>' +
          '</section>' +
          '<section class="about-what">' +
            '<div class="about-what__text">' +
              '<h2>да, это всё ещё <em>Пончик.</em> почти</h2>' +
              '<p>Пончик был круглым кремовым бультерьером с синим пятном вокруг глаза, красным ошейником и золотой звездой на медальоне. Он обожал блины, лужи, ночные прогулки и громко об этом сообщал. Это была лицевая сторона плёнки.</p>' +
              '<p>Обратная сторона выглядит иначе: синее пятно потекло, звезда на медальоне стала глазом, ошейник оказался языком, а клыки — слишком ровными и слишком человеческими. Он не злой. Он просто больше не хочет быть один — и не умеет обнимать так, чтобы не оставлять следов.</p>' +
              '<p>«ФотоМания · том II» — пять глав, которые открылись после того, как на главной лопнули все четыре шара. Нажимай на кадры: оно озвучит каждый.</p>' +
            '</div>' +
            '<div class="about-what__art">' +
              '<img class="about-art__mascot" src="' + D + 'ponchik-3.svg" alt="Оно">' +
              '<img class="about-art__sticker" src="' + G + 'sticker-ah.webp" alt="Ах!">' +
              '<img class="about-art__paw" src="' + G + 'paw.webp" alt="">' +
            '</div>' +
          '</section>' +
          '<section class="about-team">' +
            '<h2 class="about-team__title">что под<br>шерстью</h2>' +
            '<div class="team-cards">' +
              '<button class="team-card team-card--dark" type="button" aria-label="Карточка: Пончик — нажми, чтобы перевернуть">' +
                '<span class="team-card__inner">' +
                  '<span class="team-card__front">' +
                    '<span class="team-card__badge">было</span>' +
                    '<img class="team-card__img" src="' + D + 'ponchik-2.svg" alt="">' +
                    '<span class="team-card__name">Пончик</span>' +
                    '<span class="team-card__hint">нажми, чтобы перевернуть ↻</span>' +
                  '</span>' +
                  '<span class="team-card__back">' +
                    '<span class="team-card__name">Пончик</span>' +
                    '<span class="team-card__text">Был пришит к четырём шарам, чтобы ты не боялась темноты. Каждый лопнувший шар снимает один шов. На четвёртом он оборачивается, и оказывается, что спереди у него было лицо, а сзади — всё остальное.</span>' +
                    '<span class="team-card__tags"><i>шов</i><i>пуговицы</i><i>чужое имя</i></span>' +
                  '</span>' +
                '</span>' +
              '</button>' +
              '<button class="team-card team-card--dark team-card--alt" type="button" aria-label="Карточка: как это устроено — нажми, чтобы перевернуть">' +
                '<span class="team-card__inner">' +
                  '<span class="team-card__front">' +
                    '<span class="team-card__badge team-card__badge--blue">стало</span>' +
                    '<img class="team-card__img" src="' + D + 'ponchik-4.svg" alt="">' +
                    '<span class="team-card__name">оно</span>' +
                    '<span class="team-card__hint">нажми, чтобы перевернуть ↻</span>' +
                  '</span>' +
                  '<span class="team-card__back">' +
                    '<span class="team-card__name">оно</span>' +
                    '<span class="team-card__text">Не шерсть, а оболочка. Внутри — рёбра, чужие зубы и язык-ошейник с именем предыдущего хозяина. Оно не умеет быть одним: ему нужно, чтобы внутри кто-то жил и улыбался. Обычно оно оставляет этого кого-то себе.</span>' +
                    '<span class="team-card__tags"><i>кожа</i><i>чернила</i><i>объятия</i></span>' +
                  '</span>' +
                '</span>' +
              '</button>' +
            '</div>' +
          '</section>' +
          '<section class="about-support">' +
            '<h2 class="about-support__title">оно не отпустит просто так,<br>но ты можешь вернуть имя</h2>' +
            '<p class="about-support__text">Оно держит крепко, но у него есть правило: оно не может забрать то, что ты назовёшь сама. Напиши своё имя вслух — оно прочитает его и отпустит. Наверное.</p>' +
            '<div class="about-support__list">' +
              '<a class="btn-pill btn-pill--blood" href="#/capture">вернуть имя</a>' +
              '<a class="btn-pill btn-pill--ghost" href="#/chapters">все главы</a>' +
              '<button class="btn-pill btn-pill--ghost" id="aboutSurprise" type="button">сюрприз</button>' +
            '</div>' +
          '</section>' +
          '<p class="about-credits">ФотоМания · том II · обратная сторона плёнки · ничего не забыто</p>' +
        '</div>' +
        '<div id="fxLayer" class="fx-layer" aria-hidden="true"></div>';
      bindAbout();
      return;
    }
    pageEl.innerHTML =
      '<div class="page page-about">' +
        '<section class="about-hero">' +
          '<h1 class="about-hero__title">интерактивное приключение круглого пса, который просто хотел, чтобы всем стало чуть веселее.</h1>' +
          '<p class="about-hero__wish">Пончику очень хотелось, чтобы ты улыбалась.</p>' +
          '<div class="about-hero__scroll">листай вниз <span aria-hidden="true">↓</span></div>' +
        '</section>' +
        '<section class="about-what">' +
          '<div class="about-what__text">' +
            '<h2>да, легенда — это <em>Пончик!</em></h2>' +
            '<p>Пончик — круглый кремовый бультерьер с синим пятном вокруг глаза, красным ошейником и золотой звездой на медальоне. Он обожает блины, лужи, ночные прогулки, игрушечных собачек и котиков и громко об этом сообщает.</p>' +
            '<p>«ФотоМания» — это пять маленьких глав, собранных из настоящих фотографий. Каждое фото перерисовано в комикс-стиль: плоские тёплые цвета, толстый контур и бумажная фактура. Нажимай на кадры — Пончик озвучит их лаем, писком игрушек и мурчанием.</p>' +
          '</div>' +
          '<div class="about-what__art">' +
            '<img class="about-art__mascot" src="' + G + 'mascot-happy.webp" alt="Пончик">' +
            '<img class="about-art__sticker" src="' + G + 'sticker-mania.webp" alt="Мания!">' +
            '<img class="about-art__paw" src="' + G + 'paw.webp" alt="">' +
            '<img class="about-art__note" src="' + G + 'note.webp" alt="">' +
          '</div>' +
        '</section>' +
        '<section class="about-team">' +
          '<h2 class="about-team__title">как это<br>устроено</h2>' +
          '<div class="team-cards">' +
            '<button class="team-card" type="button" aria-label="Карточка: Пончик — нажми, чтобы перевернуть">' +
              '<span class="team-card__inner">' +
                '<span class="team-card__front">' +
                  '<span class="team-card__badge">герой</span>' +
                  '<img class="team-card__img" src="' + G + 'mascot-idle.webp" alt="">' +
                  '<span class="team-card__name">Пончик</span>' +
                  '<span class="team-card__hint">нажми, чтобы перевернуть ↻</span>' +
                '</span>' +
                '<span class="team-card__back">' +
                  '<span class="team-card__name">Пончик</span>' +
                  '<span class="team-card__text">Главный герой, вдохновитель и профессиональный проверяльщик луж. Любит блины, шары и громко лаять в нужный момент. Мечтает, чтобы каждая глава заканчивалась объятиями.</span>' +
                  '<span class="team-card__tags"><i>гав</i><i>ням</i><i>мур</i></span>' +
                '</span>' +
              '</span>' +
            '</button>' +
            '<button class="team-card team-card--alt" type="button" aria-label="Карточка: о проекте — нажми, чтобы перевернуть">' +
              '<span class="team-card__inner">' +
                '<span class="team-card__front">' +
                  '<span class="team-card__badge team-card__badge--blue">магия</span>' +
                  '<img class="team-card__img" src="' + G + 'mascot-bark.webp" alt="">' +
                  '<span class="team-card__name">как это устроено</span>' +
                  '<span class="team-card__hint">нажми, чтобы перевернуть ↻</span>' +
                '</span>' +
                '<span class="team-card__back">' +
                  '<span class="team-card__name">как это устроено</span>' +
                  '<span class="team-card__text">Фотографии переработаны в рисованный стиль: тёплая палитра, выразительный контур и бумажная фактура. Иллюстрации, маскот, музыка и звуки — часть мира Пончика: природа и лай звучат прямо в браузере.</span>' +
                  '<span class="team-card__tags"><i>рисунок</i><i>звук</i><i>анимация</i></span>' +
                '</span>' +
              '</span>' +
            '</button>' +
          '</div>' +
        '</section>' +
        '<section class="about-support">' +
          '<h2 class="about-support__title">и я тебя тоже люблю,<br>друг!</h2>' +
          '<p class="about-support__text">Поддержи Пончика на пути к славе: перечитай главы, поделись с другом или просто дай ему пять. Однажды это станет большой легендой.</p>' +
          '<div class="about-support__list">' +
            '<button class="btn-pill btn-pill--accent" id="highFive" type="button">♥ дать пять ♥</button>' +
            '<a class="btn-pill btn-pill--ghost" href="#/chapters">все главы</a>' +
            '<button class="btn-pill btn-pill--ghost" id="aboutSurprise" type="button">сюрприз</button>' +
          '</div>' +
        '</section>' +
        '<p class="about-credits">ФотоМания · том I · бережно к каждому кадру</p>' +
      '</div>' +
      '<div id="fxLayer" class="fx-layer" aria-hidden="true"></div>';
    bindAbout();
  }
  function bindAbout() {
    $$('.team-card', pageEl).forEach((card) => {
      card.addEventListener('click', () => {
        card.classList.toggle('is-flipped');
        Sound.play(document.body.classList.contains('is-dark') ? 'tear' : 'page');
      });
      card.addEventListener('pointerenter', () => Sound.play('hover'));
    });
    const hf = $('#highFive');
    if (hf) hf.addEventListener('click', (e) => {
      const r = hf.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      Sound.play('bark2'); Sound.play('sparkle'); Sound.play('purr', {});
      spawnSticker('sticker-gav-gav.webp', x, y - 80, true);
      spawnConfettiAt(x, y, 14);
      showToast('Пончик дал пять! Гав!');
    });
    const as = $('#aboutSurprise');
    if (as) as.addEventListener('click', () => { Sound.play('click'); openSurprise(); });
  }

  // ---------- ПРАВОВАЯ ИНФОРМАЦИЯ ----------
  function renderLegal(dark) {
    pageEl.innerHTML =
      '<div class="page page-legal' + (dark ? ' page-legal--dark' : '') + '">' +
        '<div class="legal-card">' +
          '<a class="chapter-back" href="#/"><span class="arr">←</span> на главную</a>' +
          '<h1>' + (dark ? 'правовая информация · том II' : 'правовая информация') + '</h1>' +
          (dark
            ? '<p>«ФотоМания · том II» — вымышленная хоррор-глава того же персонального некоммерческого проекта. Все события, персонажи и «оно» выдуманы; совпадения с реальными именами, квартирами и тенями под кроватью случайны.</p>' +
              '<p>Фотографий в этой части нет: все кадры и персонажи нарисованы векторно. Синие пятна, швы, зубы и потёки — художественный приём.</p>' +
              '<p>Звуки (шёпот, сердцебиение, капли, скрип плёнки) синтезируются прямо в браузере (Web Audio API). Шрифт Libre Franklin распространяется по лицензии SIL Open Font License.</p>' +
              '<p>Если после прочтения тебе кажется, что кто-то стоит за спиной, — это не мы. Но проверь, не лопнул ли где-нибудь ещё один шар.</p>'
            : '<p>«ФотоМания» — персональный некоммерческий развлекательный проект. Все фотографии взяты из личного архива и переработаны в рисованный комикс-стиль.</p>' +
              '<p>Персонаж Пончик, иллюстрации и анимации — часть мира «ФотоМании».</p>' +
              '<p>Звуки природы, лай и фоновая мелодия звучат прямо в браузере (Web Audio API). В сюрпризе на главной звучит песня «Пончик». Шрифт Libre Franklin распространяется по лицензии SIL Open Font License.</p>' +
              '<p>Если вы считаете, что какой-то материал нарушает ваши права, — напишите нам, и он будет заменён или удалён.</p>') +
          '<div class="legal-actions">' +
            '<button class="btn-pill ' + (dark ? 'btn-pill--blood' : 'btn-pill--accent') + '" id="legalBack" type="button">' + (dark ? 'я не моргала' : 'понятно') + '</button>' +
            '<button class="btn-pill btn-pill--ghost legal-admin-btn" id="legalAdmin" type="button">для создателя</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    const b = $('#legalBack');
    if (b) b.addEventListener('click', () => { Sound.play('click'); location.hash = '#/'; });
    const adm = $('#legalAdmin');
    if (adm) adm.addEventListener('click', () => { Sound.play('click'); if (window.Admin) window.Admin.openLogin(); });
  }

  // ---------- ГЛАВА ----------
  function renderChapter(id, dark) {
    pageEl.innerHTML = '<div class="page page-chapter"></div>' + '<div id="fxLayer" class="fx-layer" aria-hidden="true"></div>';
    const root = $('.page-chapter', pageEl);
    window.ChapterPlayer.render(root, id, !!dark);
  }

  // ---------- ВЕРНУТЬ ИМЯ (#/capture) ----------
  let captureBusy = false;
  function renderCapture() {
    captureBusy = false;
    pageEl.innerHTML =
      '<div class="page page-capture">' +
        '<div class="capture-card" id="captureCard">' +
          '<a class="chapter-back" href="#/"><span class="arr">←</span> на главную</a>' +
          '<div class="capture-step">том II · обратная сторона плёнки</div>' +
          '<h1>вернуть имя</h1>' +
          '<p class="capture-lead">Оно держит плёнку крепко. Но у него есть правило: оно не может забрать то, что ты назовёшь сама. Напиши своё имя — то, которым тебя зовут дома. Оно прочитает его вслух и отпустит тебя. Наверное.</p>' +
          '<ol class="capture-q">' +
            '<li>Ты помнишь, как тебя звали до того, как открыла эту страницу?</li>' +
            '<li>Ты уверена, что имя, которое ты напишешь, — твоё, а не то, что шептало тебе из-под кровати?</li>' +
            '<li>Если оно попросит остаться ещё на одну ночь — ты откажешься?</li>' +
          '</ol>' +
          '<form id="captureForm" novalidate>' +
            '<label class="capture-label" for="captureName">твоё имя</label>' +
            '<input id="captureName" class="capture-input" type="text" autocomplete="off" maxlength="40" placeholder="напиши сюда…">' +
            '<label class="capture-check"><input type="checkbox" data-req> я не моргала, пока читала</label>' +
            '<label class="capture-check"><input type="checkbox" data-req> я лопнула все четыре шара</label>' +
            '<label class="capture-check"><input type="checkbox" data-req> я понимаю, что прежним он уже не станет</label>' +
            '<button class="btn-pill btn-pill--blood capture-submit" id="captureSubmit" type="submit">произнести имя</button>' +
            '<p class="capture-err" id="captureErr" role="alert"></p>' +
          '</form>' +
          '<p class="capture-fine">ничего не сохраняется. оно и так всё помнит.</p>' +
        '</div>' +
        '<div class="capture-release" id="captureRelease" hidden>' +
          '<div class="capture-release__ring"></div>' +
          '<p class="capture-release__text" id="captureReleaseText"></p>' +
        '</div>' +
      '</div>';
    const form = $('#captureForm');
    if (!form) return;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (captureBusy) return;
      const nameEl = $('#captureName'), errEl = $('#captureErr'), card = $('#captureCard');
      const name = (nameEl.value || '').trim();
      const checks = $$('input[data-req]', form).filter((c) => c.checked).length;
      const total = $$('input[data-req]', form).length;
      const fail = (msg) => {
        errEl.textContent = msg;
        card.classList.remove('is-shake'); void card.offsetWidth; card.classList.add('is-shake');
        Sound.play('locked'); Sound.play('glitch');
      };
      if (!name) { fail('оно не верит пустым именам. напиши своё.'); nameEl.focus(); return; }
      if (checks < total) { fail('отметь все три пункта. оно проверяет — и не любит, когда врут.'); return; }
      captureBusy = true;
      errEl.textContent = '';
      Sound.play('knock'); Sound.play('whisper');
      const rel = $('#captureRelease'), txt = $('#captureReleaseText');
      if (rel) { rel.hidden = false; requestAnimationFrame(() => rel.classList.add('is-on')); }
      const script = [name + '.', name + '.', name + '…', '…оно повторяет за тобой. оно уже не смеётся.', 'оно отпускает. иди наверх и не оборачивайся.'];
      let li = 0;
      const typeLine = () => {
        if (li >= script.length) {
          ink.freed = true; saveInk(); applyInkDom();
          Sound.play('chime', { base: 523, gain: 0.08 });
          setTimeout(() => {
            if (rel) rel.classList.remove('is-on');
            location.hash = '#/';
            setTimeout(() => showToast('ты назвала имя вслух. оно отпустило тебя. почти.'), 900);
          }, 700);
          return;
        }
        const line = script[li++];
        if (txt) { txt.textContent = ''; }
        Sound.play(li <= 3 ? 'whisper' : li === 4 ? 'knock' : 'chime', { base: 440 });
        let ci = 0;
        const step = () => {
          if (txt) txt.textContent = line.slice(0, ++ci);
          if (ci < line.length) setTimeout(step, li <= 3 ? 110 : 32);
          else setTimeout(typeLine, li <= 3 ? 650 : 1300);
        };
        step();
      };
      setTimeout(typeLine, 500);
    });
    const nameEl = $('#captureName');
    if (nameEl) nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true })); } });
  }

  // ---------- СЮРПРИЗ ----------
  // Стих-сюрприз: показывается при каждом нечётном нажатии на «сюрприз» (1-м, 3-м, 5-м…),
  // а между ним — случайные весёлые сюрпризы Пончика. На тёмных стадиях — тёмные сюрпризы.
  const POEM_SURPRISE = {
    poem: true,
    sticker: 'heart.webp',
    text: 'Ночью при прогулке в тишине\n' +
      'Я смотрел по сторонам\n' +
      'Тебя здесь нет, но ты везде —\n' +
      'Миновением своим заполнила множество улиц',
    sfx: 'chime', fx: 'chime',
  };
  const SURPRISES = [
    { sticker: 'sticker-gav-gav.webp', text: 'Пончик выскочил из-за угла: «ГАВ-ГАВ!»', sfx: 'bark2', fx: 'bark2' },
    { sticker: 'sticker-nyam.webp', text: 'Секретный рецепт блинов: много блинов и щепотка лая.', sfx: 'munch', fx: 'munch' },
    { sticker: 'sticker-mur.webp', text: 'Осторожно! Пончик научился мяукать. Кажется.', sfx: 'meow', fx: 'meow' },
    { sticker: 'sticker-hrum.webp', text: 'Хрум! Кто-то нашёл коробку с печеньем.', sfx: 'crunch', fx: 'crunch' },
    { sticker: 'sticker-ogo.webp', text: 'Ого! Пластинка закрутилась быстрее — танцуем!', sfx: 'fanfare', fx: 'boing' },
    { sticker: 'sticker-ah.webp', text: 'Тише... Кажется, в темноте кто-то сопит.', sfx: 'chime', fx: 'whine' },
  ];
  const DARK_STICKERS = ['sticker-ah.webp', 'sticker-ogo.webp', 'sticker-gav.webp', 'sticker-hrum.webp', 'sticker-tyav.webp', 'sticker-mur.webp', 'sticker-gav-gav.webp'];
  let surpriseOpen = false, surpriseTimer = null, surpriseCount = 0;
  function openSurprise() {
    if (surpriseOpen || !surprise) return;
    const st = Math.max(0, Math.min(4, ink.stage));
    const mascot = $('.surprise__mascot', surprise);
    if (st === 0) {
      const s = (surpriseCount % 2 === 0) ? POEM_SURPRISE : pick(SURPRISES);
      surpriseCount++;
      surpriseOpen = true;
      $('#surpriseSticker').src = G + s.sticker;
      $('#surpriseText').textContent = s.text;
      surprise.classList.toggle('is-poem', !!s.poem);
      surprise.classList.remove('is-dark');
      mascot.src = G + (s.fx === 'bark2' ? 'mascot-bark.webp' : 'mascot-happy.webp');
      surprise.hidden = false;
      surprise.classList.remove('is-on'); void surprise.offsetWidth; surprise.classList.add('is-on');
      Sound.play('riser');
      clearTimeout(surpriseTimer);
      surpriseTimer = setTimeout(() => {
        Sound.play(s.sfx);
        Sound.play('boom');
        if (!s.poem && s.sfx !== 'bark2') setTimeout(() => Sound.play('bark2'), 420);
      }, 480);
    } else {
      const list = dh().surprise[st - 1] || dh().surprise[0];
      const text = list[surpriseCount % list.length];
      surpriseCount++;
      surpriseOpen = true;
      $('#surpriseSticker').src = G + DARK_STICKERS[surpriseCount % DARK_STICKERS.length];
      $('#surpriseText').textContent = text;
      surprise.classList.remove('is-poem');
      surprise.classList.add('is-dark');
      mascot.src = D + (st >= 3 ? (st === 4 && !ink.freed ? 'ponchik-4.svg' : 'head.svg') : 'ponchik-' + st + '.svg');
      surprise.hidden = false;
      surprise.classList.remove('is-on'); void surprise.offsetWidth; surprise.classList.add('is-on');
      Sound.play('riser');
      clearTimeout(surpriseTimer);
      surpriseTimer = setTimeout(() => {
        Sound.play(st >= 3 ? 'sting' : 'whisper');
        Sound.play('knock', { delay: 0.3 });
        setTimeout(() => Sound.play('glitch'), 620);
      }, 480);
    }
  }
  function closeSurprise() {
    if (!surpriseOpen) return;
    surpriseOpen = false;
    surprise.classList.remove('is-on');
    Sound.play(ink.stage >= 1 ? 'tear' : 'pop');
    clearTimeout(surpriseTimer);
    setTimeout(() => { surprise.hidden = true; }, 280);
  }
  if (surprise) {
    surprise.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]') || e.target.closest('.surprise__content')) closeSurprise();
    });
  }

  // ---------- ЗВУК / ФУЛЛСКРИН ----------
  function updateSoundUI() {
    if (!soundBtn) return;
    const on = Sound.isOn();
    soundBtn.classList.toggle('is-off', !on);
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    const label = $('.sound-toggle__text', soundBtn);
    if (label) label.textContent = on ? 'звук вкл' : 'звук выкл';
    soundBtn.title = on ? 'Выключить звук' : 'Включить звук';
  }
  function onFirstGesture() {
    if (interacted) return;
    interacted = true;
    Sound.unlock();
    Sound.setDarkLevel(ink.stage);
    Sound.setScene(currentCfg.ambient);
    updateSoundUI();
  }
  document.addEventListener('pointerdown', onFirstGesture, { capture: true });
  document.addEventListener('keydown', onFirstGesture, { capture: true });

  if (soundBtn) {
    soundBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = Sound.toggle();
      if (!on && concertActive) endConcert(false);
      if (on) {
        Sound.play('click');
        if (currentCfg.ambient) Sound.setScene(currentCfg.ambient);
      }
      updateSoundUI();
      if (isDarkWorld()) showToast(on ? 'Звук включён: шёпот, сердцебиение и капли' : 'Звук выключен. Тишина всё равно дышит');
      else showToast(on ? 'Звук включён: природа, лай, музыка и песня' : 'Звук выключен');
    });
  }

  const fsBtn = $('#fsBtn');
  if (fsBtn) {
    fsBtn.addEventListener('click', () => {
      Sound.play('click');
      const d = document;
      if (!d.fullscreenElement) {
        const el = d.documentElement;
        if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      } else if (d.exitFullscreen) d.exitFullscreen().catch(() => {});
    });
  }

  const surpriseBtn = $('#surpriseBtn');
  if (surpriseBtn) surpriseBtn.addEventListener('click', () => { Sound.play('click'); openSurprise(); });

  // «обычная версия» в футере: возвращает светлый том I и сохраняет это в localStorage
  const resetInkBtn = $('#resetInkBtn');
  if (resetInkBtn) resetInkBtn.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (ink.stage < 1) return;
    Sound.unlock();
    doResetInk();
    Sound.play('pop'); Sound.play('sparkle', { base: 1175 });
    showToast('обычная версия вернулась. шары снова на месте');
  });

  // ---------- РОУТЕР ----------
  function setHeader(nav, page) {
    $$('.app-header__link').forEach((a) => {
      const active = a.dataset.nav === nav;
      a.classList.toggle('is-active', active);
      if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    $('#header').dataset.page = page;
  }

  function render(instant) {
    const r = parseHash();
    // «колодец» и «вернуть имя» существуют только после того, как лопнули все шары
    if ((r.name === 'ink' || r.name === 'capture') && !isDarkWorld()) {
      if (location.hash && location.hash !== '#/') { location.hash = '#/'; return; }
      r.name = 'home'; r.dark = false;
    }
    const cfg = configFor(r);
    currentCfg = cfg;
    if (cfg.key === routeKey && !instant) return;
    const first = !!instant;
    routeKey = cfg.key;
    if (concertActive) endConcert(false);

    const apply = () => {
      pageName = r.name;
      document.body.classList.remove('is-chapter-done');
      document.body.classList.toggle('is-dark', !!cfg.dark);
      document.body.dataset.page = r.name === 'ink' || r.name === 'capture' ? (r.name === 'ink' ? 'ink' : 'capture') : r.name;
      document.body.dataset.scene = cfg.scene;
      Scenes.set(cfg.scene);
      Sound.setDarkLevel(ink.stage);
      Sound.setScene(cfg.ambient);
      setHeader(cfg.nav, r.name);
      if (r.name === 'home') renderHome();
      else if (r.name === 'ink') renderInk();
      else if (r.name === 'chapters') renderChapters(!!cfg.dark);
      else if (r.name === 'about') renderAbout(!!cfg.dark);
      else if (r.name === 'legal') renderLegal(!!cfg.dark);
      else if (r.name === 'capture') renderCapture();
      else if (r.name === 'admin') { if (window.Admin) window.Admin.render(pageEl); }
      else if (r.name === 'chapter') renderChapter(r.id, !!cfg.dark);

      pageEl.classList.remove('is-leaving');
      pageEl.classList.remove('is-entering'); void pageEl.offsetWidth; pageEl.classList.add('is-entering');
      window.scrollTo(0, 0);
      if (!first && interacted) Sound.play(cfg.dark ? 'whoosh' : 'page', cfg.dark ? { dir: -1, gain: 0.1 } : undefined);
    };

    if (first) { apply(); return; }
    pageEl.classList.add('is-leaving');
    clearTimeout(routeTimer);
    routeTimer = setTimeout(apply, 170);
  }

  // клики по сцене (главная и колодец)
  document.addEventListener('click', (e) => {
    if ((pageName !== 'home' && pageName !== 'ink') || concertActive || leavingToInk) return;
    if (e.target.closest('a,button,input,label,.app-header,.sound-toggle,.fullscreen,.surprise-btn,.app-footer,.home__button-container,.surprise,.concert,.capture-card')) return;
    const h = Scenes.hit(e.clientX, e.clientY);
    if (h) { onHotspot(h, e.clientX, e.clientY); }
    else if (pageName === 'ink' || ink.stage >= 1) { spawnDropAt(e.clientX, e.clientY, 4); Sound.play(ink.stage >= 2 ? 'glitch' : 'hover', { gain: 0.05 }); }
    else { spawnSpark(e.clientX, e.clientY); Sound.play('hover'); }
  });
  // курсор-подсказка над хотспотами
  document.addEventListener('pointermove', (e) => {
    if ((pageName !== 'home' && pageName !== 'ink') || concertActive) { document.body.classList.remove('is-hot'); return; }
    if (e.target.closest('a,button')) { document.body.classList.remove('is-hot'); return; }
    const h = Scenes.hit(e.clientX, e.clientY);
    document.body.classList.toggle('is-hot', !!h);
    if (h && h.id === 'mascot' && ink.stage === 0) Scenes.react('happy', 0.55);
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && surpriseOpen) closeSurprise();
  });

  // ---------- СТАРТ ----------
  window.addEventListener('hashchange', () => render(false));

  applyInkDom();
  Scenes.init($('#scene'));
  Scenes.setInkState(ink);
  Scenes.onStageChange = onBalloonPopped;
  Scenes.onHotspot = onHotspot;
  updateSoundUI();
  render(true);
  runPreloader();

  // жизнь на главной: пока шары целы — Пончик иногда лает; после — шёпот и скрип
  setInterval(() => {
    if (pageName !== 'home' || !interacted || !Sound.isOn() || document.hidden || concertActive) return;
    if (ink.stage === 0) {
      if (Math.random() < 0.55) {
        Scenes.react('bark', 1.0);
        Sound.play('bark', { gain: 0.2, pan: Math.random() * 0.4 - 0.2 });
        setTimeout(() => { if (pageName === 'home' && ink.stage === 0) Scenes.react('idle', 0); }, 1050);
      }
    } else if (Math.random() < 0.6) {
      Sound.play(ink.stage >= 3 ? 'growl' : 'whisper', { gain: 0.14, pan: Math.random() * 0.6 - 0.3 });
      if (ink.stage >= 2) setTimeout(() => Sound.play('knock', { delay: 0.1 }), 500);
    }
  }, 11000);

  // редкие «сбои плёнки» на тёмных страницах
  setInterval(() => {
    if (!isDarkWorld() || !interacted || !Sound.isOn() || document.hidden) return;
    if (Math.random() < 0.5) {
      document.body.classList.remove('is-glitch'); void document.body.offsetWidth; document.body.classList.add('is-glitch');
      Sound.play('glitch');
      setTimeout(() => document.body.classList.remove('is-glitch'), 420);
    }
  }, 17000);

  window.__app = {
    render, get route() { return routeKey; }, get page() { return pageName; }, get concert() { return concertActive; },
    openSurprise, closeSurprise, startConcert, endConcert,
    get ink() { return { stage: ink.stage, freed: ink.freed, popped: ink.popped.slice() }; },
    // отладка/тесты и кнопка «обычная версия»: сбросить тёмную сторону (переживает перезагрузку)
    resetInk: doResetInk,
  };
})();
