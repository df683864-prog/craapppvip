// «ФотоМания» — интерактивный комикс. Роутер, прелоадер, страницы, звук, хотспоты сцены.
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const G = 'assets/gen/';
  const P = 'assets/photos/';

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

  // ---------- УТИЛИТЫ ----------
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function parseHash() {
    const raw = (location.hash || '').replace(/^#\/?/, '').replace(/\/+$/, '');
    if (!raw) return { name: 'home' };
    if (raw === 'chapters') return { name: 'chapters' };
    if (raw === 'about') return { name: 'about' };
    if (raw === 'legal') return { name: 'legal' };
    if (raw === 'admin') return { name: 'admin' };
    const m = raw.match(/^chapter\/(\d+)$/);
    if (m) {
      const id = Math.max(1, Math.min(window.CHAPTERS.length, +m[1]));
      return { name: 'chapter', id };
    }
    return { name: 'home' };
  }
  function configFor(r) {
    if (r.name === 'home') return { key: 'home', ambient: 'home', scene: 'home', nav: '' };
    if (r.name === 'chapters') return { key: 'chapters', ambient: 'chapters', scene: 'chapters', nav: 'chapters' };
    if (r.name === 'about') return { key: 'about', ambient: 'about', scene: 'about', nav: 'about' };
    if (r.name === 'legal') return { key: 'legal', ambient: 'legal', scene: 'none', nav: '' };
    if (r.name === 'admin') return { key: 'admin', ambient: 'legal', scene: 'none', nav: '' };
    if (r.name === 'chapter') {
      const ch = window.CHAPTERS.find((c) => c.id === r.id) || window.CHAPTERS[0];
      return { key: 'chapter:' + ch.id, ambient: ch.amb, scene: 'chapter:' + ch.id, nav: 'chapters', id: ch.id };
    }
    return { key: 'home', ambient: 'home', scene: 'home', nav: '' };
  }
  let currentCfg = configFor(parseHash());

  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 1900);
  }

  // ---------- ПРЕЛОАДЕР ----------
  function preloadAssets(onProgress) {
    const urls = [];
    for (let i = 1; i <= 19; i++) urls.push(P + 'p' + String(i).padStart(2, '0') + '.webp');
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
        if (interacted) Sound.play('chime', { base: 1047, gain: 0.08 });
      }, left + 150);
    });
  }

  // ---------- ГЛАВНАЯ ----------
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

  function homeSay(text) {
    const el = $('#homeSay');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on');
  }

  function onHotspot(h, x, y) {
    if (pageName !== 'home') return;
    switch (h.id) {
      case 'mascot':
        startConcert();
        break;
      case 'balloon':
        Sound.play('pop'); Sound.play('sparkle');
        Scenes.popBalloon(h.idx);
        spawnConfettiAt(x, y, 7);
        break;
      case 'vinyl':
        Sound.play('whoosh', { dir: 1, gain: 0.1 });
        Sound.play('musicbox', { gain: 0.07 });
        Scenes.whooshVinyl();
        spawnSticker('sticker-ponchik.webp', x, y - 20, false);
        break;
      case 'wooferL': case 'wooferR':
        Sound.play('thud');
        Sound.play('bark', { base: 190 + (h.id === 'wooferR' ? 40 : 0), gain: 0.26 });
        Scenes.react('happy', 0.9);
        spawnConfettiAt(x, y, 6);
        break;
      case 'moon':
        Sound.play('chime', { base: 1175 });
        Sound.play('sparkle', { base: 1568 });
        spawnSticker('sticker-ah.webp', x, y + 30, false);
        break;
      default: break;
    }
  }

  // ---------- КОНЦЕРТ ПОНЧИКА (песня «Пончик» по клику на героя) ----------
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
    // отметка в статистике (админ-панель): кто и когда включил песню «Пончик»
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

  function renderHome() {
    pageEl.innerHTML =
      '<div class="page page-home">' +
        '<h1 class="sr-only">ФотоМания — интерактивный комикс о Пончике</h1>' +
        '<div class="home__tag"><b>том I</b></div>' +
        '<div class="home__wish">Пончику очень хотелось, чтобы ты улыбалась</div>' +
        '<div class="home__say" id="homeSay" aria-live="polite"></div>' +
        '<div class="home__tip"><span class="tip-paw"><img src="' + G + 'paw.webp" alt=""></span>нажми на Пончика — он споёт песню! а шары, пластинка и колонки тоже любят внимание</div>' +
        '<div class="home__button-container">' +
          '<button class="home__button" id="readBtn" type="button">читать</button>' +
        '</div>' +
        '<div class="concert" id="concert" hidden aria-label="Пончик поёт на сцене">' +
          '<img class="concert__singer" src="' + G + 'mascot-sing.webp?v=2" alt="Пончик поёт в микрофон на сцене перед толпой" draggable="false">' +
          '<div class="concert__notes" aria-hidden="true"><span>♪</span><span>♫</span><span>♪</span><span>♫</span><span>♪</span><span>♫</span></div>' +
          '<div class="concert__caption">' +
            '<div class="concert__title">Пончик поёт!</div>' +
            '<p class="concert__text">Пончик сам записал вокал, будучи в комнате с хачами, и отправил на сведение звукоинженеру.</p>' +
            '<button class="btn-pill btn-pill--accent" id="concertStop" type="button">закончить песню</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="fxLayer" class="fx-layer" aria-hidden="true"></div>';
    const read = $('#readBtn');
    read.addEventListener('click', () => {
      Sound.play('click'); Sound.play('whoosh', { dir: 1 });
      location.hash = '#/chapters';
    });
    read.addEventListener('pointerenter', () => Sound.play('hover'));
    const con = $('#concert');
    if (con) con.addEventListener('click', (ev) => {
      if (ev.target === con) { Sound.play('click'); endConcert(false); }
    });
    const conStop = $('#concertStop');
    if (conStop) conStop.addEventListener('click', (ev) => { ev.stopPropagation(); Sound.play('click'); endConcert(false); });
    // лёгкий авто-лай пса в фоне
    Scenes.react('idle', 0);
  }

  // ---------- СПИСОК ГЛАВ ----------
  function renderChapters() {
    const cards = window.CHAPTERS.map((c, i) =>
      '<a class="chapter-card" href="#/chapter/' + c.id + '" style="--i:' + i + ';--tint:' + c.tint + '">' +
        '<span class="chapter-card__num">' + c.num + '</span>' +
        '<span class="chapter-card__cover"><img src="' + c.cover + '" alt="Обложка главы ' + c.num + '" draggable="false"></span>' +
        '<span class="chapter-card__texts">' +
          '<span class="chapter-card__title">' + esc(c.title) + '</span>' +
          '<span class="chapter-card__sub">' + esc(c.sub) + '</span>' +
        '</span>' +
        '<span class="chapter-card__meta"><span class="chapter-card__count">' + c.panels.length + ' кадра</span><span class="chapter-card__time">' + c.time + '</span></span>' +
        '<span class="chapter-card__arrow" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<span class="chapter-card__peek"><img src="' + G + 'mascot-head.webp" alt="" draggable="false"></span>' +
      '</a>'
    ).join('');
    pageEl.innerHTML =
      '<div class="page page-chapters">' +
        '<div class="chapters__inner">' +
          '<div class="chapters__head">' +
            '<h1 class="chapters__title">главы</h1>' +
            '<p class="chapters__lead">Пять историй про Пончика. Каждый кадр — рисованное фото из жизни: нажми на него в главе, и он оживёт.</p>' +
          '</div>' +
          '<div class="chapters__list">' + cards + '</div>' +
          '<div class="chapters__foot">' +
            '<button class="btn-pill btn-pill--accent" id="surpriseInline" type="button">🎁 сюрприз от Пончика</button>' +
            '<a class="btn-pill btn-pill--ghost" href="#/about">кто такой Пончик?</a>' +
          '</div>' +
        '</div>' +
      '</div>';
    const list = $('.chapters__list', pageEl);
    list.addEventListener('pointerover', (e) => {
      const card = e.target.closest('.chapter-card');
      if (!card) return;
      const now = performance.now();
      if (now - lastHover > 140) { lastHover = now; Sound.play('hover'); }
    });
    list.addEventListener('click', (e) => {
      const card = e.target.closest('.chapter-card');
      if (card) { Sound.play('click'); }
    });
    const sb = $('#surpriseInline');
    if (sb) sb.addEventListener('click', () => { Sound.play('click'); openSurprise(); });
  }

  // ---------- ОБО МНЕ ----------
  function renderAbout() {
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

    $$('.team-card', pageEl).forEach((card) => {
      card.addEventListener('click', () => {
        card.classList.toggle('is-flipped');
        Sound.play('page');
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
  function renderLegal() {
    pageEl.innerHTML =
      '<div class="page page-legal">' +
        '<div class="legal-card">' +
          '<a class="chapter-back" href="#/"><span class="arr">←</span> на главную</a>' +
          '<h1>правовая информация</h1>' +
          '<p>«ФотоМания» — персональный некоммерческий развлекательный проект. Все фотографии взяты из личного архива и переработаны в рисованный комикс-стиль.</p>' +
          '<p>Персонаж Пончик, иллюстрации и анимации — часть мира «ФотоМании».</p>' +
          '<p>Звуки природы, лай и фоновая мелодия звучат прямо в браузере (Web Audio API). В сюрпризе на главной звучит песня «Пончик». Шрифт Libre Franklin распространяется по лицензии SIL Open Font License.</p>' +
          '<p>Если вы считаете, что какой-то материал нарушает ваши права, — напишите нам, и он будет заменён или удалён.</p>' +
          '<div class="legal-actions">' +
            '<button class="btn-pill btn-pill--accent" id="legalBack" type="button">понятно</button>' +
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
  function renderChapter(id) {
    pageEl.innerHTML = '<div class="page page-chapter"></div>' + '<div id="fxLayer" class="fx-layer" aria-hidden="true"></div>';
    const root = $('.page-chapter', pageEl);
    window.ChapterPlayer.render(root, id);
  }

  // ---------- СЮРПРИЗ ----------
  // Стих-сюрприз: показывается при каждом нечётном нажатии на «сюрприз» (1-м, 3-м, 5-м…),
  // а между ним — случайные весёлые сюрпризы Пончика.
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
  let surpriseOpen = false, surpriseTimer = null, surpriseCount = 0;
  function openSurprise() {
    if (surpriseOpen || !surprise) return;
    const s = (surpriseCount % 2 === 0) ? POEM_SURPRISE : pick(SURPRISES);
    surpriseCount++;
    surpriseOpen = true;
    $('#surpriseSticker').src = G + s.sticker;
    $('#surpriseText').textContent = s.text;
    surprise.classList.toggle('is-poem', !!s.poem);
    const mascot = $('.surprise__mascot', surprise);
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
  }
  function closeSurprise() {
    if (!surpriseOpen) return;
    surpriseOpen = false;
    surprise.classList.remove('is-on');
    Sound.play('pop');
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
      if (on) { Sound.play('click'); if (currentCfg.ambient) Sound.setScene(currentCfg.ambient); }
      updateSoundUI();
      showToast(on ? 'Звук включён: природа, лай, музыка и песня' : 'Звук выключен');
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
    const cfg = configFor(r);
    currentCfg = cfg;
    if (cfg.key === routeKey && !instant) return;
    const first = !!instant;
    routeKey = cfg.key;
    if (concertActive) endConcert(false);

    const apply = () => {
      pageName = r.name;
      document.body.classList.remove('is-chapter-done');
      document.body.dataset.page = r.name;
      document.body.dataset.scene = cfg.scene;
      Scenes.set(cfg.scene);
      Sound.setScene(cfg.ambient);
      setHeader(cfg.nav, r.name);
      if (r.name === 'home') renderHome();
      else if (r.name === 'chapters') renderChapters();
      else if (r.name === 'about') renderAbout();
      else if (r.name === 'legal') renderLegal();
      else if (r.name === 'admin') { if (window.Admin) window.Admin.render(pageEl); }
      else if (r.name === 'chapter') renderChapter(r.id);

      pageEl.classList.remove('is-leaving');
      pageEl.classList.remove('is-entering'); void pageEl.offsetWidth; pageEl.classList.add('is-entering');
      window.scrollTo(0, 0);
      if (!first && interacted) Sound.play('page');
    };

    if (first) { apply(); return; }
    pageEl.classList.add('is-leaving');
    clearTimeout(routeTimer);
    routeTimer = setTimeout(apply, 170);
  }

  // клики по сцене на главной
  document.addEventListener('click', (e) => {
    if (pageName !== 'home' || concertActive) return;
    if (e.target.closest('a,button,input,label,.app-header,.sound-toggle,.fullscreen,.surprise-btn,.app-footer,.surprise,.concert')) return;
    const h = Scenes.hit(e.clientX, e.clientY);
    if (h) { onHotspot(h, e.clientX, e.clientY); }
    else { spawnSpark(e.clientX, e.clientY); Sound.play('hover'); }
  });
  // курсор-подсказка над хотспотами
  document.addEventListener('pointermove', (e) => {
    if (pageName !== 'home' || concertActive) { document.body.classList.remove('is-hot'); return; }
    if (e.target.closest('a,button')) { document.body.classList.remove('is-hot'); return; }
    const h = Scenes.hit(e.clientX, e.clientY);
    document.body.classList.toggle('is-hot', !!h);
    if (h && h.id === 'mascot') Scenes.react('happy', 0.55);
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && surpriseOpen) closeSurprise();
  });

  // ---------- СТАРТ ----------
  window.addEventListener('hashchange', () => render(false));

  Scenes.init($('#scene'));
  Scenes.onHotspot = onHotspot;
  updateSoundUI();
  render(true);
  runPreloader();

  // лёгкий фоновый «лай» Пончика на главной, чтобы сцена была живой
  setInterval(() => {
    if (pageName !== 'home' || !interacted || !Sound.isOn() || document.hidden) return;
    if (Math.random() < 0.55) {
      Scenes.react('bark', 1.0);
      Sound.play('bark', { gain: 0.2, pan: Math.random() * 0.4 - 0.2 });
      setTimeout(() => { if (pageName === 'home') Scenes.react('idle', 0); }, 1050);
    }
  }, 11000);

  window.__app = { render, get route() { return routeKey; }, get page() { return pageName; }, get concert() { return concertActive; }, openSurprise, closeSurprise, startConcert, endConcert };
})();
