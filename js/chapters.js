// Данные глав «ФотоМании» и проигрыватель главы: панели-фото, клики (звук + стикер + реплика), прогресс.
(function () {
  'use strict';

  const G = 'assets/gen/';
  const P = 'assets/photos/';

  window.CHAPTERS = [
    {
      id: 1, num: '01', slug: 'ponchik-idet-gulyat', title: 'пончик идёт гулять', sub: 'ФотоМания · Том I', time: '01:06',
      cover: G + 'cover-1.webp', amb: 'ch1', tint: '#3d456c', hero: 'ГАВ!',
      intro: 'Пончик проснулся, потянулся — и решил, что сегодня точно день прогулок. За дверцей, после лужи и даже у контейнера его ждут маленькие приключения.',
      panels: [
        { img: P + 'p01.webp', w: 693, h: 920, cap: 'За дверцей', fx: 'puppy', sticker: 'sticker-tyav.webp', say: 'Выпустите погулять! Я же хороший. Честно-честно!' },
        { img: P + 'p07.webp', w: 920, h: 920, cap: 'После лужи', fx: 'bark2', sticker: 'sticker-gav.webp', say: 'Лужи — это просто ванна для лап. И для усов. И для хвоста.' },
        { img: P + 'p12.webp', w: 920, h: 613, cap: 'Вечер у контейнера', fx: 'growl', sticker: 'sticker-ogo.webp', say: 'Тут пахнет приключениями. И немного селёдкой.' },
      ],
    },
    {
      id: 2, num: '02', slug: 'nochnaya-progulka', title: 'ночная прогулка', sub: 'ФотоМания · Том I', time: '02:06',
      cover: G + 'cover-2.webp', amb: 'ch2', tint: '#2f3a66', hero: 'ХРУМ!',
      intro: 'Снег скрипит, фонарь мигает, а ночной город прячет послания на снежных блоках. Пончик надел шарф — и вперёд, по сугробам.',
      panels: [
        { img: P + 'p03.webp', w: 720, h: 480, cap: 'Снежный блок', fx: 'thud', sticker: 'sticker-gav.webp', say: 'Кто-то оставил послание на зиму. Я его прочитал. Дважды.' },
        { img: P + 'p04.webp', w: 720, h: 480, cap: 'Коробка на снегу', fx: 'crunch', sticker: 'sticker-hrum.webp', say: 'Коробка? На снегу? Это же сокровище! Надо проверить.' },
        { img: P + 'p11.webp', w: 920, h: 613, cap: 'Игрушка в синем свете', fx: 'chime', sticker: 'sticker-ogo.webp', say: 'Синий свет, ёлочный снеговик... Кажется, это магия.' },
      ],
    },
    {
      id: 3, num: '03', slug: 'bliny-i-sladosti', title: 'блины и сладости', sub: 'ФотоМания · Том I', time: '03:06',
      cover: G + 'cover-3.webp', amb: 'ch3', tint: '#8a5f3c', hero: 'НЯМ!',
      intro: 'На столе — гора блинов выше Пончика. Рядом конфеты, чай и переводные тату. Спокойно, это не сон: это завтрак, который удался.',
      panels: [
        { img: P + 'p02.webp', w: 920, h: 518, cap: 'Стопка блинов', fx: 'munch', sticker: 'sticker-nyam.webp', say: 'Тридцать блинов. Один Пончик. Шансы примерно равны.' },
        { img: P + 'p05.webp', w: 920, h: 920, cap: 'Тату на ладони', fx: 'chime', sticker: 'sticker-ah.webp', say: 'Тату на ладони — смотрится как настоящая.' },
        { img: P + 'p09.webp', w: 920, h: 920, cap: 'Тату и конфеты', fx: 'crunch', sticker: 'sticker-nyam.webp', say: 'Сладости под рукой, тату на руке. Идеальный вечер.' },
        { img: P + 'p13.webp', w: 920, h: 920, cap: 'Открытая ладонь', fx: 'boing', sticker: 'sticker-ogo.webp', say: 'Пять пальцев, ноль блинов. Срочно исправить!' },
      ],
    },
    {
      id: 4, num: '04', slug: 'igrushki', title: 'игрушки', sub: 'ФотоМания · Том I', time: '04:06',
      cover: G + 'cover-4.webp', amb: 'ch4', tint: '#6b5680', hero: 'МУР!',
      intro: 'Полка, где живут плюшевые друзья, игрушечные собачки, котята и фигурки с ушками. У каждой игрушки свой характер — и почти все громко об этом заявляют.',
      panels: [
        { img: P + 'p06.webp', w: 920, h: 920, cap: 'Плюшевый тюлень', fx: 'squeak', sticker: 'sticker-ah.webp', say: 'Он держит что-то чёрное... Это же шоколадка!' },
        { img: P + 'p08.webp', w: 920, h: 920, cap: 'Фигурка с ушками', fx: 'squeak', sticker: 'sticker-nyam.webp', say: 'Когти наружу — и ты уже звезда интернета.' },
        { img: P + 'p10.webp', w: 920, h: 920, cap: 'Двое на ладони', fx: 'meow', sticker: 'sticker-mur.webp', say: 'Знакомься: пёсик и котик. Оба, конечно, начальники.' },
        { img: P + 'p17.webp', w: 920, h: 720, cap: 'Малышка с ушками', fx: 'squeak', sticker: 'sticker-ogo.webp', say: 'Розовые ушки, синие глаза. Сердце растаяло.' },
        { img: P + 'p18.webp', w: 920, h: 580, cap: 'Три подружки', fx: 'fanfare', sticker: 'sticker-gav.webp', say: 'Три зверька на одной ладони — это уже коллекция!' },
        { img: P + 'p19.webp', w: 920, h: 876, cap: 'Полка чудес', fx: 'musicbox', sticker: 'sticker-mania.webp', say: 'Тут живут все легенды сразу. И книги тоже.' },
      ],
    },
    {
      id: 5, num: '05', slug: 'obyatiya', title: 'объятия', sub: 'ФотоМания · Том I', time: '05:06',
      cover: G + 'cover-5.webp', amb: 'ch5', tint: '#5a3f66', hero: 'АХ!',
      intro: 'Ночь, звёзды, тишина. Иногда самое важное приключение — просто крепко обнять кого-то рядом. Пончик точно так и считает.',
      panels: [
        { img: P + 'p15.webp', w: 920, h: 726, cap: 'Объятия', fx: 'purr', sticker: 'sticker-ah.webp', say: 'Тишина, ночь и самые крепкие объятия на свете.' },
        { img: P + 'p16.webp', w: 920, h: 723, cap: 'Крепче!', fx: 'chime', sticker: 'sticker-ogo.webp', say: 'Иногда просто нужно, чтобы кто-то был рядом.' },
        { img: P + 'p14.webp', w: 920, h: 777, cap: 'Тёмный силуэт', fx: 'whine', sticker: 'sticker-mur.webp', say: 'В темноте кто-то тихонько сопит. Наверное, Пончик.' },
      ],
    },
  ];

  const CHEERS = ['ГАВ!', 'ТЯВ!', 'ОГО!', 'АХ!', 'НЯМ!', 'МУР!'];
  const CONFETTI = [G + 'star.webp', G + 'paw.webp', G + 'sparkle.webp', G + 'heart.webp', G + 'bone.webp'];

  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function layoutClass(p) {
    const ar = p.w / p.h;
    return ar > 1.18 ? 'panel--wide' : ar < 0.82 ? 'panel--tall' : 'panel--sq';
  }

  function render(root, id, dark) {
    const list = dark ? (window.DARK_CHAPTERS || []) : window.CHAPTERS;
    const ch = list.find((c) => c.id === id) || list[0];
    if (!ch) return false;
    const D = 'assets/dark/';
    document.body.classList.remove('is-chapter-done');
    Sound.setScene(ch.amb);
    root.style.setProperty('--tint', ch.tint);

    const total = ch.panels.length;
    const clicked = new Set();
    let sayTimer = null;
    const doneTitle = dark ? 'Глава закрыта' : 'Глава пройдена!';
    const doneText = dark ? (ch.epilogue || '') : (ch.id < list.length ? 'Пончик уже несётся в следующую главу.' : 'Это была последняя глава. Пончик доволен и идёт спать.');

    root.innerHTML =
      '<div class="chapter-view" data-ch="' + ch.id + '">' +
        '<div class="chapter-head">' +
          '<a class="chapter-back" href="#/chapters"><span class="arr">←</span> все главы</a>' +
          '<div class="chapter-title-wrap">' +
            '<span class="chapter-num">' + ch.num + '</span>' +
            '<h2 class="chapter-title">' + esc(ch.title) + '</h2>' +
            '<span class="chapter-sub">' + esc(ch.sub) + ' · ' + ch.time + '</span>' +
          '</div>' +
          '<div class="chapter-progress" aria-live="polite">' +
            '<span class="chapter-progress-text">' + (dark ? 'кадров проявлено: ' : 'кадров открыто: ') + '<b>0</b> / ' + total + '</span>' +
            '<div class="chapter-progress-bar"><i></i></div>' +
          '</div>' +
        '</div>' +
        '<p class="chapter-intro">' + esc(ch.intro) + '</p>' +
        '<div class="chapter-grid">' +
          ch.panels.map((p, i) =>
            '<button class="panel ' + layoutClass(p) + ' panel--c' + (total === 4 ? 6 : 4) + '" type="button" data-i="' + i + '" aria-label="Кадр ' + (i + 1) + ': ' + esc(p.cap) + '">' +
              '<span class="panel-img"><img src="' + p.img + '" alt="' + esc(p.cap) + '" draggable="false" decoding="async"></span>' +
              '<span class="panel-tape" aria-hidden="true"></span>' +
              '<span class="panel-label"><b>' + String(i + 1).padStart(2, '0') + '</b> ' + esc(p.cap) + '</span>' +
              '<span class="panel-plus" aria-hidden="true">+</span>' +
              '<span class="panel-fx" aria-hidden="true"></span>' +
            '</button>'
          ).join('') +
        '</div>' +
        '<div class="chapter-say" aria-live="polite"><span class="chapter-say-text"></span></div>' +
        '<div class="chapter-done" hidden>' +
          '<div class="chapter-done-card">' +
            '<img class="chapter-done-mascot" src="' + (dark ? D + 'head.svg' : G + 'mascot-happy.webp') + '" alt="">' +
            '<img class="chapter-done-sticker" src="' + G + (dark ? 'sticker-ah.webp' : 'sticker-gav.webp') + '" alt="">' +
            '<h3>' + doneTitle + '</h3>' +
            '<p>' + esc(doneText) + '</p>' +
            '<div class="chapter-done-btns">' +
              '<a class="btn-pill" href="#/chapters">к списку глав</a>' +
              (ch.id < list.length ? '<a class="btn-pill btn-pill--accent" href="#/chapter/' + (ch.id + 1) + '">' + (dark ? 'дальше →' : 'следующая глава →') + '</a>' : '') +
              (dark && ch.final ? '<a class="btn-pill btn-pill--blood" href="#/capture">вернуть имя →</a>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="chapter-nav">' +
          (ch.id > 1 ? '<a class="btn-pill btn-pill--ghost" href="#/chapter/' + (ch.id - 1) + '">← ' + list[ch.id - 2].num + '</a>' : '<span></span>') +
          '<span class="chapter-hint">' + (dark ? 'Нажимай на кадры — оно озвучит каждый. Не моргай.' : 'Нажимай на кадры — Пончик озвучит каждый') + '</span>' +
          (ch.id < list.length ? '<a class="btn-pill btn-pill--ghost" href="#/chapter/' + (ch.id + 1) + '">' + list[ch.id].num + ' →</a>' : '<span></span>') +
        '</div>' +
      '</div>';

    const grid = root.querySelector('.chapter-grid');
    const sayEl = root.querySelector('.chapter-say');
    const sayText = root.querySelector('.chapter-say-text');
    const progText = root.querySelector('.chapter-progress-text b');
    const progBar = root.querySelector('.chapter-progress-bar i');
    const doneEl = root.querySelector('.chapter-done');
    const view = root.querySelector('.chapter-view');
    let sayToken = 0;

    function say(text, big) {
      const tok = ++sayToken;
      sayEl.classList.remove('is-on');
      // сброс и перезапуск анимации
      void sayEl.offsetWidth;
      sayText.textContent = '';
      sayEl.classList.add('is-on');
      if (big) sayEl.classList.add('is-big'); else sayEl.classList.remove('is-big');
      let i = 0;
      clearTimeout(sayTimer);
      const step = () => {
        if (tok !== sayToken) return;
        sayText.textContent = text.slice(0, ++i);
        if (i % 3 === 0 && i < text.length) Sound.play('tick');
        if (i < text.length) sayTimer = setTimeout(step, 26);
      };
      step();
    }

    function burst(panel, fxEl, sticker) {
      // стикер
      const st = document.createElement('img');
      st.className = 'sticker-pop';
      st.src = G + sticker;
      st.alt = '';
      fxEl.appendChild(st);
      setTimeout(() => { st.classList.add('is-out'); }, 850);
      setTimeout(() => { st.remove(); }, 1150);
      // конфетти
      const n = 10;
      for (let k = 0; k < n; k++) {
        const c = document.createElement('img');
        c.className = 'confetti';
        c.src = CONFETTI[Math.floor(Math.random() * CONFETTI.length)];
        c.alt = '';
        const ang = (Math.PI * 2 * k) / n + Math.random() * 0.6;
        const dist = 70 + Math.random() * 120;
        c.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
        c.style.setProperty('--dy', (Math.sin(ang) * dist - 30) + 'px');
        c.style.setProperty('--rot', (Math.random() * 360 - 180) + 'deg');
        c.style.setProperty('--sz', (16 + Math.random() * 22) + 'px');
        fxEl.appendChild(c);
        setTimeout(() => c.remove(), 900);
      }
    }

    function onClick(e) {
      const btn = e.target.closest('.panel');
      if (!btn) return;
      const i = +btn.dataset.i;
      const p = ch.panels[i];
      const fxEl = btn.querySelector('.panel-fx');
      // лёгкий «толчок» панели
      btn.classList.remove('is-bump'); void btn.offsetWidth; btn.classList.add('is-bump');
      Sound.play(p.fx || (dark ? 'whisper' : 'bark'), { pan: (i / Math.max(1, total - 1) - 0.5) * 0.6 });
      if (p.fx === 'musicbox') Sound.play('sparkle');
      if (dark && (p.fx === 'whisper' || p.fx === 'sting')) Sound.play('glitch');
      burst(btn, fxEl, p.sticker || 'sticker-gav.webp');
      say(p.say);
      if (!clicked.has(i)) {
        clicked.add(i);
        btn.classList.add('is-found');
        progText.textContent = String(clicked.size);
        progBar.style.transform = 'scaleX(' + (clicked.size / total) + ')';
        if (clicked.size === total) {
          setTimeout(() => {
            doneEl.hidden = false;
            doneEl.classList.add('is-on');
            document.body.classList.add('is-chapter-done');
            if (dark) { Sound.play('sting'); Sound.play('knock', { delay: 0.5 }); }
            else { Sound.play('fanfare'); Sound.play('sparkle'); }
          }, 900);
        }
      }
    }
    grid.addEventListener('click', onClick);

    // мягкое появление панелей лесенкой
    const panels = Array.from(root.querySelectorAll('.panel'));
    panels.forEach((p, i) => { p.style.setProperty('--d', (i * 0.07) + 's'); });

    return true;
  }

  window.ChapterPlayer = { render };
})();
