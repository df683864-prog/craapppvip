// Canvas-сцены «ФотоМании»: параллакс, живые объекты, кликабельные хотспоты.
// home — ночная сцена (небо, звёзды, луна, город, холмы, пёс на подиуме, колонки, пластинка, шары, светлячки);
//   с каждым лопнувшим шаром сцена и Пончик меняются (стадии 1–4, том II); лопнувшие шары не возвращаются.
// ink — колодец из глаз (лестница вниз после того, как лопнули все шары);
// chapters / about — кремовый фон с дудлами; dark-* — тёмная бумага с тенями; chapter-N — тематические частицы.
(function () {
  'use strict';

  const BASE = 'assets/gen/';
  const DARK = 'assets/dark/';
  const FILES = {
    mascot_idle: 'mascot-idle.webp', mascot_happy: 'mascot-happy.webp', mascot_bark: 'mascot-bark.webp',
    city: 'city.webp', hills: 'hills.webp', moon: 'moon.webp', clouds: 'clouds.webp', woofer: 'woofer.webp',
    vinyl: 'vinyl.webp', note: 'note.webp', platform: 'platform.webp', star: 'star.webp', sparkle: 'sparkle.webp',
    bone: 'bone.webp', paw: 'paw.webp',
    balloon_red: 'balloon-red.webp', balloon_yellow: 'balloon-yellow.webp', balloon_pink: 'balloon-pink.webp', balloon_mint: 'balloon-mint.webp',
  };
  const DARK_FILES = { dark1: 'ponchik-1.svg', dark2: 'ponchik-2.svg', dark3: 'ponchik-3.svg', dark4: 'ponchik-4.svg', darkhead: 'head.svg' };
  const IMG = {};
  const DIMG = {};
  let loadedCount = 0;

  function preload() {
    const jobs = Object.keys(FILES).map((k) => new Promise((res) => {
      const im = new Image();
      im.onload = () => { IMG[k] = im; loadedCount++; res(); };
      im.onerror = () => { IMG[k] = null; res(); };
      im.src = BASE + FILES[k];
    }));
    const djobs = Object.keys(DARK_FILES).map((k) => new Promise((res) => {
      const im = new Image();
      im.onload = () => { DIMG[k] = im; loadedCount++; res(); };
      im.onerror = () => { DIMG[k] = null; res(); };
      im.src = DARK + DARK_FILES[k];
    }));
    return Promise.all(jobs.concat(djobs));
  }

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;

  let canvas = null, ctx = null, W = 0, H = 0, dpr = 1;
  let current = 'none';
  let raf = 0, running = false, t0 = 0, lastT = 0;
  let px = 0, py = 0, tx = 0, ty = 0;
  let hotspots = [];
  let reduced = false;
  try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  // детерминированный генератор
  function seeded(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  // ---------- ЧАСТИЦЫ ----------
  const R = seeded(2024);
  const STARS = Array.from({ length: 110 }, () => ({ x: R(), y: R() * 0.72, r: 0.6 + R() * 1.9, ph: R() * TAU, sp: 0.5 + R() * 1.8, big: R() < 0.08, col: R() < 0.2 ? '#f6d36b' : R() < 0.3 ? '#f2a0bf' : '#fbf1e6' }));
  const FIREFLIES = Array.from({ length: 18 }, () => ({ x: R(), y: 0.5 + R() * 0.4, ax: 0.03 + R() * 0.06, ay: 0.02 + R() * 0.04, fx: 0.25 + R() * 0.5, fy: 0.3 + R() * 0.6, ph: R() * TAU, r: 2 + R() * 2.5, sp: 0.5 + R() * 0.9 }));
  const NOTES = Array.from({ length: 7 }, (_, i) => ({ x: 0, y: R(), sp: 0.07 + R() * 0.05, ph: R() * TAU, s: 0.7 + R() * 0.6, side: i % 2 ? 1 : -1, off: R() * 0.3 }));
  const DOODLES = Array.from({ length: 16 }, (_, i) => ({ x: R(), y: R(), s: 0.6 + R() * 0.9, sp: 0.008 + R() * 0.014, rot: R() * TAU, vr: (R() - 0.5) * 0.3, kind: Math.floor(R() * 6), col: Math.floor(R() * 5) }));
  const PART = {}; // частицы для глав
  // «глаза» в окнах города (нормированные координаты внутри спрайта города)
  const CITY_EYES = Array.from({ length: 16 }, (_, i) => { const r = seeded(700 + i * 13); return { x: 0.06 + r() * 0.88, y: 0.34 + r() * 0.58, s: 0.55 + r() * 0.8, ph: r() * TAU, sp: 0.5 + r() * 1.3, kind: Math.floor(r() * 3) }; });
  // «пальцы», поднимающиеся снизу
  const FINGERS = Array.from({ length: 5 }, (_, i) => ({ x: 0.04 + i * 0.055, h: 0.1 + (i % 3) * 0.035, ph: i * 1.3, sp: 0.6 + (i % 2) * 0.3 }));
  const INK_DRIPS = Array.from({ length: 9 }, (_, i) => { const r = seeded(300 + i); return { x: 0.04 + i * 0.115 + r() * 0.05, len: 0.05 + r() * 0.12, w: 3 + r() * 5, sp: 0.05 + r() * 0.08, ph: r() }; });
  // плавающие «дудлы» для тёмных страниц
  const ASH = Array.from({ length: 42 }, () => { const r = seeded(Math.floor(R() * 1e9) + 7); return { x: r(), y: r(), s: 0.5 + r() * 1.2, sp: 0.006 + r() * 0.016, ph: r() * TAU, rot: r() * TAU, vr: (r() - 0.5) * 0.4, kind: Math.floor(r() * 6) }; });
  // пылинки/капли для сцены ink
  const INK_DUST = Array.from({ length: 50 }, () => { const r = seeded(Math.floor(R() * 1e9) + 31); return { x: r(), y: r(), s: 0.4 + r() * 1.1, sp: 0.012 + r() * 0.03, ph: r() * TAU, sw: 0.015 + r() * 0.03 }; });

  function partList(kind) {
    if (PART[kind]) return PART[kind];
    const rr = seeded(kind.length * 97 + 13);
    const arr = Array.from({ length: 34 }, () => ({ x: rr(), y: rr(), s: 0.5 + rr() * 1.1, sp: 0.01 + rr() * 0.035, ph: rr() * TAU, sw: 0.02 + rr() * 0.04, rot: rr() * TAU, vr: (rr() - 0.5) * 0.8, z: 0.4 + rr() * 0.9 }));
    PART[kind] = arr; return arr;
  }

  // ---------- ТЁМНОЕ СОСТОЯНИЕ ГЛАВНОЙ ----------
  // стадия 0 — всё как в томе I; 1..3 — Пончик и сцена меняются после каждого лопнувшего шара; 4 — все шары лопнули.
  let inkStage = 0;          // 0..4
  let inkFreed = false;      // после «вернуть имя» — оно тебя отпустило
  let popped = [false, false, false, false];
  let pose = 'idle', poseUntil = 0, vinylBoost = 0, balloonPop = null;

  const BALLOON_DEFS = [
    ['balloon_red', -0.92, -0.86, 0.36, 0.0], ['balloon_yellow', -0.46, -1.12, 0.3, 1.4],
    ['balloon_pink', 0.96, -0.74, 0.34, 2.5], ['balloon_mint', 0.52, -1.18, 0.28, 3.7],
  ];
  const SCRAP_COL = [['#7e1a1c', '#4a0f12'], ['#8a6a22', '#5c4512'], ['#7a4a5e', '#4a2c38'], ['#3c5a56', '#233634']];

  function drawScrap(g, x, y, s, rot, i) {
    const col = SCRAP_COL[i] || SCRAP_COL[0];
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
    // нитка
    g.strokeStyle = '#c9b99f'; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-34, 6); g.quadraticCurveTo(-60, 22, -84, 18); g.stroke();
    // лоскут
    g.fillStyle = col[0]; g.strokeStyle = '#0e0b0c'; g.lineWidth = 5; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-32, 4); g.quadraticCurveTo(-16, -20, 4, -26); g.quadraticCurveTo(22, -14, 38, -18); g.quadraticCurveTo(36, 0, 20, 8); g.quadraticCurveTo(12, 22, -4, 14); g.quadraticCurveTo(-18, 24, -32, 4); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = col[1]; g.beginPath(); g.ellipse(-4, -4, 14, 8, -0.3, 0, TAU); g.fill();
    g.restore();
  }

  function drawSpark(g, x, y, r, color, rot) {
    g.save(); g.translate(x, y); g.rotate(rot || 0);
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 ? r * 0.3 : r, a = i * Math.PI / 4;
      const sx = Math.cos(a) * rr, sy = Math.sin(a) * rr;
      if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy);
    }
    g.closePath(); g.fillStyle = color; g.fill(); g.restore();
  }

  // глаз на canvas (для города, колец, частиц). lookX/lookY — куда смотрит зрачок (-1..1)
  function drawEyeC(g, x, y, rx, ry, lookX, lookY, col, blink) {
    g.save(); g.translate(x, y);
    if (blink) { g.strokeStyle = '#0e0b0c'; g.lineWidth = Math.max(2, ry * 0.4); g.lineCap = 'round'; g.beginPath(); g.moveTo(-rx, 0); g.quadraticCurveTo(0, ry * 0.5, rx, 0); g.stroke(); g.restore(); return; }
    g.fillStyle = col || '#d9a52c'; g.strokeStyle = '#0e0b0c'; g.lineWidth = Math.max(1.5, ry * 0.22);
    g.beginPath(); g.moveTo(-rx, 0); g.quadraticCurveTo(0, -ry * 2.1, rx, 0); g.quadraticCurveTo(0, ry * 2.1, -rx, 0); g.closePath(); g.fill(); g.stroke();
    g.save(); g.clip();
    const cx = lookX * rx * 0.42, cy = lookY * ry * 0.45;
    g.fillStyle = '#8a1b1b'; g.beginPath(); g.arc(cx, cy, ry * 0.95, 0, TAU); g.fill();
    g.fillStyle = '#07060a'; g.beginPath(); g.arc(cx + lookX * rx * 0.1, cy + lookY * ry * 0.1, ry * 0.48, 0, TAU); g.fill();
    g.restore();
    g.restore();
  }

  // ---------- РИСОВАНИЕ: ГЛАВНАЯ ----------
  function drawHome(t) {
    const g = ctx;
    const st = clamp(inkStage, 0, 4);
    const free = st >= 4 && inkFreed;
    // небо: с каждой стадией темнее и краснее
    const skyCols = st === 0 ? ['#1a1e36', '#262b45', '#3f4668', '#2b3052']
      : st === 1 ? ['#171a30', '#22243c', '#383c5c', '#282a46']
      : st === 2 ? ['#121224', '#1c1a2e', '#2e2740', '#231b34']
      : st === 3 ? ['#0e0c1a', '#181022', '#2a1420', '#1e0f16']
      : free ? ['#0d0b16', '#171222', '#261a2a', '#1b121c'] : ['#0a0812', '#150d18', '#2a1018', '#1a0a10'];
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, skyCols[0]); sky.addColorStop(0.42, skyCols[1]); sky.addColorStop(0.72, skyCols[2]); sky.addColorStop(1, skyCols[3]);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // мягкое свечение луны
    const mx = W * 0.8 - px * 14, my = H * 0.2 - py * 10, mr = Math.min(W, H) * 0.085;
    const glow = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4.6);
    const glowCol = st >= 3 && !free ? '217,165,44' : '251,241,230';
    glow.addColorStop(0, `rgba(${glowCol},0.28)`); glow.addColorStop(0.4, `rgba(${st >= 2 ? '181,50,43' : '246,211,107'},0.10)`); glow.addColorStop(1, 'rgba(246,211,107,0)');
    g.fillStyle = glow; g.fillRect(mx - mr * 5, my - mr * 5, mr * 10, mr * 10);

    // звёзды
    for (const s of STARS) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      const x = s.x * W - px * 6 * (0.3 + s.y), y = s.y * H - py * 4 * (0.3 + s.y);
      g.globalAlpha = a * (st >= 2 ? 0.72 : 1);
      let col = s.col;
      if (st >= 2 && s.big) col = (Math.floor(s.ph * 10) % 3 === 0) ? '#c9756a' : '#d9a52c';
      if (s.big) { drawSpark(g, x, y, s.r * (st >= 3 ? 2.6 : 4.2), col, t * 0.1 + s.ph); }
      else { g.fillStyle = col; g.beginPath(); g.arc(x, y, s.r * (st >= 3 ? 0.85 : 1), 0, TAU); g.fill(); }
    }
    g.globalAlpha = 1;

    // падающая звезда (на тёмных стадиях — реже и красная)
    const shoot = (t % (st >= 2 ? 17 : 9)) / 0.9;
    if (!reduced && shoot < 1) {
      const sx = W * 0.15 + shoot * W * 0.45, sy = H * 0.08 + shoot * H * 0.22;
      const a = Math.sin(shoot * Math.PI);
      g.strokeStyle = st >= 2 ? `rgba(181,50,43,${0.85 * a})` : `rgba(251,241,230,${0.85 * a})`; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - 70 * a, sy - 30 * a); g.stroke();
      drawSpark(g, sx, sy, 11 * a + 3, st >= 2 ? '#c9756a' : '#fbf1e6', 0.4);
    }

    // луна
    const moon = IMG.moon;
    if (moon) g.drawImage(moon, mx - mr, my - mr, mr * 2, mr * 2);
    if (st >= 2 && !free) {
      // на луне проступает зрачок и потёки
      g.save();
      g.fillStyle = 'rgba(7,6,10,0.86)'; g.beginPath(); g.ellipse(mx + mr * 0.05, my + mr * 0.04, mr * (st >= 3 ? 0.5 : 0.4), mr * (st >= 3 ? 0.58 : 0.46), 0, 0, TAU); g.fill();
      g.fillStyle = st >= 3 ? 'rgba(138,27,27,0.9)' : 'rgba(58,13,18,0.9)'; g.beginPath(); g.arc(mx + mr * 0.05, my + mr * 0.04, mr * 0.16, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(86,13,16,0.9)'; g.lineCap = 'round'; g.lineWidth = mr * 0.09;
      g.beginPath(); g.moveTo(mx - mr * 0.5, my + mr * 0.8); g.lineTo(mx - mr * 0.52, my + mr * (1.2 + 0.08 * Math.sin(t * 0.7))); g.stroke();
      g.beginPath(); g.moveTo(mx + mr * 0.34, my + mr * 0.9); g.lineTo(mx + mr * 0.34, my + mr * (1.5 + 0.1 * Math.sin(t * 0.5 + 1))); g.stroke();
      g.beginPath(); g.moveTo(mx + mr * 0.76, my + mr * 0.62); g.lineTo(mx + mr * 0.78, my + mr * (0.98 + 0.06 * Math.sin(t * 0.6 + 2))); g.stroke();
      g.restore();
    } else if (free) {
      // отпустило: на луне — спокойное закрытое веко
      g.save(); g.strokeStyle = 'rgba(14,11,12,0.75)'; g.lineWidth = mr * 0.12; g.lineCap = 'round';
      g.beginPath(); g.moveTo(mx - mr * 0.5, my - mr * 0.02); g.quadraticCurveTo(mx, my + mr * 0.3, mx + mr * 0.5, my - mr * 0.02); g.stroke();
      g.restore();
    }

    // облака
    const cl = IMG.clouds;
    if (cl) {
      const cw = Math.min(W * 0.42, 560), ch = cw * 0.35;
      const c1x = ((t * (st >= 2 ? 6 : 12)) % (W + cw * 2)) - cw, c2x = W - ((t * (st >= 2 ? 4 : 7) + W * 0.4) % (W + cw * 2)) + cw * 0.4;
      g.globalAlpha = st >= 2 ? 0.5 : 0.9;
      g.drawImage(cl, c1x - px * 18, H * 0.28 - ch / 2 - py * 8, cw, ch);
      g.globalAlpha = st >= 2 ? 0.42 : 0.75;
      g.drawImage(cl, c2x - px * 26, H * 0.40 - ch / 2 - py * 10, cw * 1.2, ch * 1.2);
      g.globalAlpha = 1;
    }

    // город
    const city = IMG.city;
    const groundY = H * (W < 700 ? 0.72 : 0.8);
    if (city) {
      const ch = Math.min(H * 0.36, W * 0.36), cw = ch * (city.width / city.height);
      const baseX = W * 0.5 - cw / 2 - px * 26;
      const cityTop = groundY - ch + H * 0.035;
      g.drawImage(city, baseX, cityTop, cw, ch);
      // на тёмных стадиях в окнах загораются глаза
      if (st >= 2) {
        const n = st === 2 ? 5 : st === 3 ? 9 : (free ? 4 : 12);
        for (let i = 0; i < n; i++) {
          const e = CITY_EYES[i];
          const ex = baseX + e.x * cw, ey = cityTop + e.y * ch;
          if (ey > groundY + 4) continue;
          const blink = Math.sin(t * e.sp + e.ph) > 0.9;
          drawEyeC(g, ex, ey, 7 * e.s * (mr / 76), 4.2 * e.s * (mr / 76), tx * 0.8, ty * 0.8 - 0.4, e.kind === 0 ? '#d9a52c' : st >= 3 && !free ? '#c9756a' : '#c9b99f', blink);
        }
      }
    }

    // холмы
    const hills = IMG.hills;
    if (hills) {
      const hh = Math.min(H * 0.34, W * 0.42), hw = hh * (hills.width / hills.height);
      g.drawImage(hills, W * 0.5 - hw / 2 - px * 46, H - hh + 4, hw, hh);
    }

    // подойдём к подписям
    const ms = Math.min(H * 0.46, W * 0.44, 440);
    const cxm = W * 0.5 - px * 14;
    const baseY = groundY + ms * 0.08 - py * 6;
    // колонки
    const wf = IMG.woofer;
    const beat = 0.5 + 0.5 * Math.sin(t * TAU * (st >= 2 ? 1.05 : 1.5));
    const wfOff = Math.min(ms * 1.08, W * 0.36);
    if (wf) {
      const ws = ms * 0.36, wh = ws * (wf.height / wf.width), wob = 1 + (st >= 2 ? 0.075 : 0.045) * beat;
      for (const sgn of [-1, 1]) {
        const wx = cxm + sgn * wfOff - ws / 2, wy = baseY - wh + ms * 0.06;
        g.save(); g.translate(wx + ws / 2, wy + wh); g.scale(wob, 2 - wob * 0.98 + 0.02); g.drawImage(wf, -ws / 2, -wh, ws, wh); g.restore();
        // из колонок на тёмных стадиях сочится чернильный потёк
        if (st >= 2 && !free) {
          g.save(); g.fillStyle = 'rgba(7,6,10,0.85)';
          const dx0 = wx + ws * 0.3, dy0 = wy + wh * 0.86, dl = ms * (0.05 + 0.02 * Math.sin(t * 0.8 + sgn));
          g.beginPath(); g.roundRect(dx0, dy0, ms * 0.035, dl, ms * 0.02); g.fill();
          g.beginPath(); g.arc(dx0 + ms * 0.0175, dy0 + dl, ms * 0.024, 0, TAU); g.fill();
          g.restore();
        }
      }
    }
    // подиум
    const plat = IMG.platform;
    if (plat) { const pw = ms * 1.62, ph = pw * (plat.height / plat.width); g.drawImage(plat, cxm - pw / 2, baseY - ph * 0.52, pw, ph); }

    // Пончик: светлый (стадия 0) или тёмные стадии 1–4
    if (t > poseUntil && pose !== 'idle') pose = 'idle';
    if (st === 0) {
      const spr = IMG['mascot_' + pose] || IMG.mascot_idle;
      if (spr) {
        const bob = reduced ? 0 : Math.sin(t * 2.2) * ms * 0.012;
        const sq = reduced ? 1 : 1 + Math.sin(t * 2.2 + 1) * 0.014;
        const sqx = 2 - sq;
        const mw = ms * (pose === 'bark' ? 1.04 : 1);
        g.save(); g.translate(cxm, baseY + bob); g.scale(sqx, sq);
        g.drawImage(spr, -mw / 2, -ms * 0.96, mw, ms); g.restore();
      }
    } else {
      const spr = DIMG['dark' + st];
      if (spr) {
        const ar = spr.width ? (spr.height / spr.width) : (st === 4 ? 1.357 : 1.077);
        const mw = ms * (st === 4 ? 1.02 : 1), mh = mw * ar;
        // тёмная лужа под ногами
        g.save(); g.fillStyle = 'rgba(7,6,10,0.72)'; g.beginPath(); g.ellipse(cxm, baseY + ms * 0.02, mw * 0.42, ms * 0.05, 0, 0, TAU); g.fill(); g.restore();
        const sway = reduced ? 0 : Math.sin(t * (st >= 2 ? 1.25 : 1.6)) * (st >= 2 ? 0.02 : 0.012);
        const twitch = (st >= 3 && !free && !reduced) ? (Math.sin(t * 17 + Math.sin(t * 3.1) * 4) > 0.93 ? 0.012 : 0) : 0;
        g.save();
        g.translate(cxm, baseY);
        g.rotate(sway + twitch);
        if (st === 4) {
          const breathe = reduced ? 1 : 1 + Math.sin(t * 1.6) * 0.02;
          g.scale(1 - (breathe - 1) * 0.6, breathe);
        }
        g.drawImage(spr, -mw / 2, -mh + ms * 0.04, mw, mh);
        g.restore();
        // «оно» на 4-й стадии: из пасти/лап стекают чернила
        if (st === 4 && !free) {
          g.save(); g.fillStyle = 'rgba(7,6,10,0.82)';
          for (let i = 0; i < 3; i++) {
            const dx = cxm + mw * (-0.12 + i * 0.12), top = baseY - mh * (0.36 - i * 0.02), len = mh * (0.1 + 0.05 * Math.sin(t * 0.9 + i * 2));
            g.beginPath(); g.roundRect(dx - ms * 0.012, top, ms * 0.024, len, ms * 0.02); g.fill();
            g.beginPath(); g.arc(dx, top + len, ms * 0.022, 0, TAU); g.fill();
          }
          g.restore();
        }
      }
    }

    // шары: лопнувшие НЕ возвращаются — вместо них на земле лоскуты и оборванные нитки
    {
      const bdefs = BALLOON_DEFS;
      hotspots = hotspots.filter((h) => h.id !== 'mascot');
      for (let i = 0; i < bdefs.length; i++) {
        const [key, ox0, oy0, sz, ph] = bdefs[i];
        let ox = ox0, oy = oy0;
        if (W < 700) { if (i === 0) { ox = -0.78; } if (i === 1) { ox = -0.34; oy = -1.02; } if (i === 2) { ox = 0.8; } if (i === 3) { ox = 0.4; oy = -1.04; } }
        if (popped[i]) {
          // лоскут на земле + оборванная нитка, свисающая с подиума
          const sx = cxm + ms * ox * 0.62, sy = baseY + ms * 0.15 + (i % 2) * ms * 0.03;
          drawScrap(g, sx, sy, ms / 440 * (0.9 + (i % 2) * 0.2), (i - 1.5) * 0.24 + Math.sin(t * 0.8 + i) * 0.03, i);
          g.save(); g.strokeStyle = 'rgba(201,185,159,0.85)'; g.lineWidth = Math.max(1.4, ms * 0.005); g.lineCap = 'round';
          g.beginPath(); g.moveTo(cxm + ms * ox * 0.35, baseY + ms * 0.02);
          g.quadraticCurveTo(cxm + ms * (ox * 0.42), baseY + ms * 0.16, cxm + ms * (ox * 0.36 + 0.04 * Math.sin(t * 1.3 + i)), baseY + ms * (0.3 + 0.01 * Math.sin(t + i)));
          g.stroke(); g.restore();
          continue;
        }
        const im = IMG[key]; if (!im) continue;
        const bw = ms * sz, bh = bw * (im.height / im.width);
        const bx = cxm + ms * ox + Math.sin(t * 0.9 + ph) * ms * 0.03;
        const by = baseY + ms * oy + Math.cos(t * 1.1 + ph) * ms * 0.028;
        if (balloonPop && balloonPop.i === i && t >= balloonPop.t0 && t < balloonPop.until) {
          const k = clamp((t - balloonPop.t0) / (balloonPop.until - balloonPop.t0), 0, 1);
          g.save(); g.translate(bx, by + bh * 0.3); g.scale(0.6 + k * 1.4, 0.6 + k * 1.4); g.globalAlpha = 1 - k;
          const spCol = st >= 2 ? '#b5322b' : (i % 2 ? '#f6d36b' : '#f2a0bf');
          drawSpark(g, 0, 0, 44, spCol, k);
          drawSpark(g, 0, 0, 26, st >= 2 ? '#c9b99f' : '#fbf1e6', k + 0.5);
          // клочья резины
          g.fillStyle = SCRAP_COL[i][0]; g.strokeStyle = '#0e0b0c'; g.lineWidth = 2.5;
          for (let j = 0; j < 5; j++) { const a = j * 1.26 + i, r = 20 + k * 46; g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r, 7 - k * 3, 4 - k * 1.5, a, 0, TAU); g.fill(); g.stroke(); }
          g.restore(); g.globalAlpha = 1;
          continue;
        }
        g.strokeStyle = st >= 2 ? '#b8a890' : '#fbf1e6'; g.lineWidth = Math.max(1.5, ms * 0.006); g.lineCap = 'round';
        g.beginPath(); g.moveTo(bx, by + bh * 0.42);
        g.bezierCurveTo(bx + ms * 0.05, by + bh * 0.8, bx - ms * 0.06 * (ox > 0 ? -1 : 1), by + ms * 0.3, cxm + ms * ox * 0.35, baseY + ms * 0.02);
        g.stroke();
        g.drawImage(im, bx - bw / 2, by - bh / 2, bw, bh);
        hotspots.push({ id: 'balloon', idx: i, x: bx, y: by, r: bh * 0.42 });
      }
    }
    hotspots.push({ id: 'mascot', x: cxm, y: baseY - ms * 0.45, r: ms * 0.42 });
    hotspots.push({ id: 'wooferL', x: cxm - wfOff, y: baseY - ms * 0.1, r: ms * 0.22 });
    hotspots.push({ id: 'wooferR', x: cxm + wfOff, y: baseY - ms * 0.1, r: ms * 0.22 });

    // ноты из колонок
    const note = IMG.note;
    if (note && !reduced) {
      for (const n of NOTES) {
        const life = ((t * n.sp + n.off) % 1);
        const nx = cxm + n.side * wfOff + Math.sin(life * 7 + n.ph) * ms * (st >= 2 ? 0.12 : 0.08);
        const ny = baseY - ms * 0.12 - life * ms * 0.62;
        g.save(); g.globalAlpha = Math.sin(life * Math.PI) * (st >= 2 ? 0.55 : 0.9); g.translate(nx, ny); g.rotate(Math.sin(life * 5 + n.ph) * (st >= 2 ? 0.6 : 0.25));
        if (st >= 2) g.filter = 'grayscale(1) brightness(.55)';
        g.drawImage(note, -ms * 0.05 * n.s, -ms * 0.06 * n.s, ms * 0.1 * n.s, ms * 0.125 * n.s); g.restore();
      }
      g.globalAlpha = 1;
    }

    // светлячки → на тёмных стадиях тусклые угольки / маленькие глаза
    if (!reduced) {
      for (let fi = 0; fi < FIREFLIES.length; fi++) {
        const f = FIREFLIES[fi];
        if (st >= 2 && fi % 4 === 0) continue;
        const fx = (f.x + Math.sin(t * f.fx + f.ph) * f.ax) * W - px * 30;
        const fy = (f.y + Math.cos(t * f.fy + f.ph * 1.3) * f.ay) * H - py * 18;
        const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * f.sp * 2.4 + f.ph));
        const c3 = st >= 3 ? '217,165,44' : '246,211,107';
        const gr = g.createRadialGradient(fx, fy, 0, fx, fy, f.r * 6);
        gr.addColorStop(0, `rgba(${c3},${0.5 * a})`); gr.addColorStop(1, `rgba(${c3},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, f.r * 6, 0, TAU); g.fill();
        if (st >= 3) {
          drawEyeC(g, fx, fy, f.r * 1.5, f.r * 0.95, tx, ty, '#d9a52c', Math.sin(t * f.sp + f.ph) > 0.94);
        } else {
          g.fillStyle = st >= 2 ? `rgba(236,214,160,${a})` : `rgba(251,241,230,${a})`; g.beginPath(); g.arc(fx, fy, f.r * 0.6, 0, TAU); g.fill();
        }
      }
    }

    // пластинка
    const vin = IMG.vinyl;
    if (vin && W >= 760) {
      const vr = Math.min(W, H) * 0.1;
      const vx = W * 0.165 - px * 22, vy = H * 0.29 - py * 14;
      const ang = t * (1.3 + vinylBoost * 9 + (st >= 2 ? 0.8 : 0));
      const bob = Math.sin(t * 1.6) * vr * 0.05;
      g.save(); g.translate(vx, vy + bob); g.rotate(ang);
      if (st >= 2) g.filter = st >= 3 ? 'grayscale(.7) brightness(.6) contrast(1.2)' : 'saturate(.7) brightness(.82)';
      g.drawImage(vin, -vr, -vr, vr * 2, vr * 2);
      g.restore();
      if (st >= 2) {
        // трещина на пластинке
        g.save(); g.translate(vx, vy + bob); g.strokeStyle = 'rgba(201,185,159,0.8)'; g.lineWidth = Math.max(1.5, vr * 0.035); g.lineJoin = 'round';
        g.beginPath(); g.moveTo(-vr * 0.86, -vr * 0.2); g.lineTo(-vr * 0.5, -vr * 0.12); g.lineTo(-vr * 0.3, -vr * 0.32); g.lineTo(0, -vr * 0.18); g.lineTo(vr * 0.28, -vr * 0.34); g.stroke();
        g.restore();
      } else {
        g.save(); g.globalAlpha = 0.16; g.strokeStyle = '#fbf1e6'; g.lineWidth = vr * 0.08; g.lineCap = 'round';
        g.beginPath(); g.arc(vx, vy + bob, vr * 0.86, -2.5, -1.9); g.stroke(); g.restore();
      }
      hotspots.push({ id: 'vinyl', x: vx, y: vy, r: vr });
    }

    // ---- тёмные слои поверх сцены ----
    if (st >= 2) {
      // чернильные потёки сверху
      g.save(); g.fillStyle = 'rgba(7,6,10,0.88)';
      for (const d of INK_DRIPS) {
        const dx = d.x * W - px * 8, base = -6, len = (d.len + 0.03 * Math.sin(t * 0.6 + d.ph * 9)) * H;
        g.beginPath(); g.roundRect(dx - d.w, base, d.w * 2, len, d.w); g.fill();
        g.beginPath(); g.arc(dx, base + len, d.w * 1.5, 0, TAU); g.fill();
      }
      g.restore();
    }
    if (st >= 3 && !free) {
      // пальцы, тянущиеся снизу по краям
      g.save(); g.fillStyle = 'rgba(9,7,11,0.92)';
      const fh = Math.min(H * 0.34, W * 0.3);
      for (const f of FINGERS) {
        const sway = Math.sin(t * f.sp + f.ph) * 0.09;
        g.save(); g.translate(f.x * W - px * 12, H + 8); g.rotate(sway + 0.1);
        const hh = fh * f.h * 10 * 0.5;
        g.beginPath(); g.roundRect(-fh * 0.045, -hh, fh * 0.09, hh + 20, fh * 0.045); g.fill();
        g.beginPath(); g.arc(0, -hh, fh * 0.045, 0, TAU); g.fill();
        // ноготь-блик
        g.fillStyle = 'rgba(201,185,159,0.5)'; g.beginPath(); g.ellipse(0, -hh + fh * 0.02, fh * 0.022, fh * 0.034, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(9,7,11,0.92)';
        g.restore();
      }
      for (let i = 0; i < 4; i++) {
        const sway = Math.sin(t * 0.5 + i * 1.4) * 0.09;
        g.save(); g.translate(W - (0.05 + i * 0.055) * W + px * 12, H + 8); g.rotate(-sway - 0.1);
        const hh = fh * (0.5 + (i % 3) * 0.13);
        g.beginPath(); g.roundRect(-fh * 0.045, -hh, fh * 0.09, hh + 20, fh * 0.045); g.fill();
        g.beginPath(); g.arc(0, -hh, fh * 0.045, 0, TAU); g.fill();
        g.restore();
      }
      g.restore();
    }
    // виньетка темнеет с каждой стадией
    if (st >= 1) {
      const vg = g.createRadialGradient(W * 0.5, H * 0.52, Math.min(W, H) * 0.3, W * 0.5, H * 0.52, Math.max(W, H) * 0.78);
      const va = free ? 0.42 : (0.3 + st * 0.08);
      vg.addColorStop(0, 'rgba(5,4,7,0)'); vg.addColorStop(1, `rgba(5,4,7,${va})`);
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }
    if (vinylBoost > 0) vinylBoost = Math.max(0, vinylBoost - (t - lastT) * 0.9);
  }

  // ---------- РИСОВАНИЕ: КОЛОДЕЦ ИЗ ГЛАЗ (страница #/ink) ----------
  let inkSaid = 0;
  function drawInk(t) {
    const g = ctx;
    const free = inkFreed;
    // фон
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#050409'); gr.addColorStop(0.5, '#13090f'); gr.addColorStop(1, free ? '#1c1016' : '#2c0d12');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const cx = W * 0.5 - px * 10, cy = H * (W < 700 ? 0.5 : 0.53) - py * 8;
    const R0 = Math.min(W * 0.44, H * 0.46);
    // свечение из колодца
    const gl = g.createRadialGradient(cx, cy, R0 * 0.05, cx, cy, R0 * 1.6);
    gl.addColorStop(0, free ? 'rgba(201,185,159,0.28)' : 'rgba(170,40,36,0.42)');
    gl.addColorStop(0.5, free ? 'rgba(120,100,90,0.1)' : 'rgba(120,26,26,0.16)');
    gl.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gl; g.fillRect(0, 0, W, H);

    // кольца-стены колодца с глазами
    const rings = W < 700 ? 5 : 7;
    for (let k = rings; k >= 1; k--) {
      const rr = R0 * (k / rings);
      g.strokeStyle = '#0b080a'; g.lineWidth = Math.max(7, R0 * 0.04);
      g.beginPath(); g.ellipse(cx, cy, rr, rr * 0.8, 0, 0, TAU); g.stroke();
      g.strokeStyle = free ? 'rgba(150,130,116,0.3)' : 'rgba(138,27,27,0.5)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(cx, cy, rr * 0.93, rr * 0.745, 0, 0, TAU); g.stroke();
      const n = 5 + k * 3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + k * 0.42 + t * 0.025 * (k % 2 ? 1 : -1);
        const ex = cx + Math.cos(a) * rr * 0.86, ey = cy + Math.sin(a) * rr * 0.8 * 0.86;
        const blink = Math.sin(t * (0.5 + ((i * 13 + k * 7) % 10) / 10) + i * 1.7 + k) > 0.955;
        const er = Math.max(5, R0 * 0.048 * (0.7 + (k / rings) * 0.5));
        drawEyeC(g, ex, ey, er, er * 0.62, tx, ty, free ? '#ab9e8c' : (k <= 2 ? '#d9a52c' : '#c9b99f'), blink || free);
      }
    }
    // дно колодца: дверь / проём
    const Rc = R0 / rings;
    g.fillStyle = '#060409'; g.beginPath(); g.ellipse(cx, cy, Rc, Rc * 0.8, 0, 0, TAU); g.fill();
    if (free) {
      // отпустило: проём закрыт веком
      g.fillStyle = '#c9b99f'; g.beginPath(); g.ellipse(cx, cy, Rc * 0.82, Rc * 0.62, 0, 0, TAU); g.fill();
      g.strokeStyle = '#0e0b0c'; g.lineWidth = Math.max(3, Rc * 0.12); g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - Rc * 0.6, cy); g.quadraticCurveTo(cx, cy + Rc * 0.42, cx + Rc * 0.6, cy); g.stroke();
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * Rc * 0.22, cy + Rc * 0.16 + Math.abs(i) * -Rc * 0.04); g.lineTo(cx + i * Rc * 0.28, cy + Rc * 0.4); g.stroke(); }
    } else {
      const dw = Rc * 0.72, dh = Rc * 1.15;
      const dg = g.createLinearGradient(0, cy - dh, 0, cy + dh * 0.5);
      dg.addColorStop(0, '#d24a32'); dg.addColorStop(1, '#4a1214');
      g.save(); g.shadowColor = 'rgba(210,74,50,0.8)'; g.shadowBlur = Rc * 0.8;
      g.fillStyle = dg; g.beginPath(); g.roundRect(cx - dw / 2, cy - dh * 0.62, dw, dh, dw * 0.45); g.fill(); g.restore();
      g.fillStyle = '#12080a'; g.beginPath(); g.roundRect(cx - dw * 0.32, cy - dh * 0.42, dw * 0.64, dh * 0.82, dw * 0.28); g.fill();
    }

    // лестница, уходящая вниз
    const rimY = H * 0.9, steps = 6;
    g.save();
    g.fillStyle = '#050407'; g.beginPath(); g.ellipse(cx, rimY, W * 0.34, H * 0.07, 0, 0, TAU); g.fill();
    g.strokeStyle = free ? '#6f6557' : '#8a1b1b'; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, rimY, W * 0.34, H * 0.07, 0, 0, TAU); g.stroke();
    for (let i = 0; i < steps; i++) {
      const k = i / (steps - 1);
      const sw = W * lerp(0.3, 0.07, k), sy = lerp(rimY + H * 0.04, cy + Rc * 1.5, k), sh = lerp(H * 0.035, H * 0.012, k);
      g.fillStyle = `rgb(${Math.round(lerp(38, 14, k))},${Math.round(lerp(20, 10, k))},${Math.round(lerp(24, 12, k))})`;
      g.strokeStyle = '#07050a'; g.lineWidth = 3;
      g.beginPath(); g.roundRect(cx - sw / 2, sy, sw, sh, 4); g.fill(); g.stroke();
      g.fillStyle = free ? 'rgba(201,185,159,0.35)' : 'rgba(181,50,43,0.45)'; g.fillRect(cx - sw / 2 + 4, sy + 1, sw - 8, 2);
    }
    g.restore();

    // висящие отпечатки сверху
    const prs = W < 700 ? 3 : 5;
    for (let i = 0; i < prs; i++) {
      const fx = (0.1 + i * (0.8 / (prs - 1))) * W - px * 12 * (i % 2 ? -1 : 1);
      const len = H * (0.12 + (i % 3) * 0.035), sw = Math.sin(t * 0.7 + i * 1.4) * 0.06;
      g.save(); g.translate(fx, 0); g.rotate(sw);
      g.strokeStyle = '#3a3238'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, len); g.stroke();
      g.translate(0, len); g.rotate(-sw * 0.6 + (i - 2) * 0.05);
      g.fillStyle = '#cdbfa8'; g.strokeStyle = '#0e0b0c'; g.lineWidth = 4; g.beginPath(); g.roundRect(-26, 0, 52, 66, 5); g.fill(); g.stroke();
      g.fillStyle = '#2b1216'; g.fillRect(-20, 6, 40, 44);
      drawEyeC(g, 0, 28, 15, 8, tx, ty, '#d9a52c', free || Math.sin(t * 0.9 + i * 2) > 0.93);
      g.restore();
    }

    // человек внизу слева (хотспот)
    const hh = Math.min(H * 0.52, W * 0.4);
    const hx = W * (W < 700 ? 0.16 : 0.13) + Math.sin(t * 0.4) * 3, hy = H * 0.93;
    g.save(); g.translate(hx, hy);
    g.fillStyle = '#07060a'; g.strokeStyle = '#07060a'; g.lineWidth = 6; g.lineJoin = 'round';
    g.beginPath(); g.ellipse(0, 0, hh * 0.2, hh * 0.04, 0, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(-hh * 0.14, 0); g.quadraticCurveTo(-hh * 0.17, -hh * 0.45, -hh * 0.1, -hh * 0.62); g.quadraticCurveTo(-hh * 0.12, -hh * 0.72, 0, -hh * 0.74); g.quadraticCurveTo(hh * 0.12, -hh * 0.72, hh * 0.1, -hh * 0.62); g.quadraticCurveTo(hh * 0.17, -hh * 0.45, hh * 0.14, 0); g.closePath(); g.fill(); g.stroke();
    const headR = hh * 0.1;
    g.beginPath(); g.ellipse(0, -hh * 0.84, headR, headR * 1.14, 0, 0, TAU); g.fill(); g.stroke();
    const blink = Math.sin(t * 0.8) > 0.94;
    if (blink || Math.abs(Math.sin(t * 0.8)) < 0.02) {
      g.fillStyle = '#e6d8c0'; g.beginPath(); g.arc(-headR * 0.38, -hh * 0.85, 2.6, 0, TAU); g.arc(headR * 0.38, -hh * 0.85, 2.6, 0, TAU); g.fill();
    } else {
      g.strokeStyle = '#e6d8c0'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-headR * 0.6, -hh * 0.85); g.lineTo(-headR * 0.16, -hh * 0.85); g.moveTo(headR * 0.16, -hh * 0.85); g.lineTo(headR * 0.6, -hh * 0.85); g.stroke();
    }
    g.restore();

    // лаз наверх (вернуться на главную)
    const ux = W * 0.5, uy = Math.max(56, H * 0.085);
    g.save();
    g.fillStyle = free ? 'rgba(201,185,159,0.22)' : 'rgba(181,50,43,0.18)';
    g.beginPath(); g.ellipse(ux, uy, 62, 24, 0, 0, TAU); g.fill();
    g.fillStyle = '#0b080a'; g.beginPath(); g.roundRect(ux - 34, uy - 20, 68, 40, 12); g.fill();
    g.fillStyle = free ? '#c9b99f' : '#3a2a22'; g.beginPath(); g.roundRect(ux - 26, uy - 12, 52, 24, 8); g.fill();
    g.strokeStyle = '#0b080a'; g.lineWidth = 4;
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(ux - 18 + (i + 1) * 18, uy - 12); g.lineTo(ux - 18 + (i + 1) * 18, uy + 12); g.stroke(); }
    g.restore();

    // пылинки
    g.save();
    for (const d of INK_DUST) {
      const x = (d.x + Math.sin(t * d.sp * 6 + d.ph) * d.sw) * W - px * 16 * d.s;
      const y = ((d.y - t * d.sp * 0.12) % 1 + 1) % 1 * H - py * 10 * d.s;
      g.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.9 + d.ph));
      g.fillStyle = free ? '#c9b99f' : '#c9756a';
      g.beginPath(); g.arc(x, y, d.s * 1.5, 0, TAU); g.fill();
    }
    g.restore();

    // виньетка
    const vg = g.createRadialGradient(W * 0.5, H * 0.52, Math.min(W, H) * 0.25, W * 0.5, H * 0.52, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(4,3,6,0)'); vg.addColorStop(1, 'rgba(4,3,6,0.78)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    hotspots = [
      { id: 'ink-door', x: cx, y: cy, r: Math.max(46, Rc * 1.5) },
      { id: 'ink-human', x: hx, y: hy - hh * 0.8, r: Math.max(60, hh * 0.5) },
      { id: 'ink-up', x: ux, y: uy, r: 80 },
    ];
  }

  // ---------- РИСОВАНИЕ: СВЕТЛЫЕ ФОНЫ (ГЛАВЫ / ОБО МНЕ) ----------
  const DOODLE_COL = ['#f6d36b', '#f5c19c', '#f2a0bf', '#b9dcc3', '#a0c4d8'];
  function drawLight(t, withBalloons) {
    const g = ctx;
    g.fillStyle = '#fff6f0'; g.fillRect(0, 0, W, H);
    // большие мягкие пятна
    g.save(); g.globalAlpha = 0.55;
    g.fillStyle = '#fbe9d8'; g.beginPath(); g.arc(W * 0.08 - px * 10, H * 0.12 - py * 8, Math.min(W, H) * 0.3, 0, TAU); g.fill();
    g.fillStyle = '#fdf0e2'; g.beginPath(); g.arc(W * 0.94 - px * 10, H * 0.88 - py * 8, Math.min(W, H) * 0.36, 0, TAU); g.fill();
    g.restore();
    // дудлы
    for (const d of DOODLES) {
      const life = (d.x + t * d.sp) % 1.2 - 0.1;
      const x = life * W - px * 22 * d.s, y = (d.y + Math.sin(t * 0.5 + d.rot) * 0.02) * H - py * 14 * d.s;
      const s = d.s * Math.min(W, H) * 0.045;
      g.save(); g.translate(x, y); g.rotate(d.rot + t * d.vr * 0.25); g.globalAlpha = 0.9;
      if (d.kind === 0) { drawStarShape(g, 0, 0, s, 0.48, 5, DOODLE_COL[d.col], s * 0.12); }
      else if (d.kind === 1) { drawPaw(g, s * 0.75, DOODLE_COL[1], s * 0.08); }
      else if (d.kind === 2) { drawNoteShape(g, 0, 0, s * 1.5, s * 0.06); }
      else if (d.kind === 3) { drawBoneShape(g, 0, 0, s * 1.4, s * 0.085); }
      else if (d.kind === 4) { drawSpark(g, 0, 0, s * 0.8, DOODLE_COL[0], 0); drawSpark(g, 0, 0, s * 0.45, '#fbf1e6', 0); }
      else { drawHeartShape(g, 0, 0, s * 0.9, DOODLE_COL[2], s * 0.09); }
      g.restore();
    }
    g.globalAlpha = 1;
    if (withBalloons) {
      const keys = ['balloon_red', 'balloon_yellow', 'balloon_pink', 'balloon_mint'];
      for (let i = 0; i < keys.length; i++) {
        const im = IMG[keys[i]]; if (!im) continue;
        const bw = Math.min(W, H) * 0.15, bh = bw * (im.height / im.width);
        const bx = W * (0.1 + i * 0.27) + Math.sin(t * 0.7 + i * 1.7) * W * 0.015 - px * (30 + i * 8);
        const by = H * (0.2 + (i % 2) * 0.12) + Math.cos(t * 0.9 + i) * H * 0.02 - py * (20 + i * 4);
        g.save(); g.globalAlpha = 0.92;
        g.strokeStyle = '#241c18'; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, by + bh * 0.4);
        g.quadraticCurveTo(bx + Math.sin(t * 1.2 + i) * 16, by + bh * 0.8, bx + Math.sin(t * 0.8 + i * 2) * 8, by + bh * 1.3); g.stroke();
        g.drawImage(im, bx - bw / 2, by - bh / 2, bw, bh); g.restore();
      }
    }
  }

  // ---------- РИСОВАНИЕ: ТЁМНЫЕ СТРАНИЦЫ (ТОМ II) ----------
  function drawGhostEye(g, x, y, s, lookX, lookY, blink, col) {
    g.save(); g.translate(x, y); g.scale(s, s);
    if (blink) { g.strokeStyle = col; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(-22, 0); g.quadraticCurveTo(0, 9, 22, 0); g.stroke(); g.restore(); return; }
    g.strokeStyle = col; g.lineWidth = 3; g.fillStyle = 'rgba(10,8,12,0.55)';
    g.beginPath(); g.moveTo(-22, 0); g.quadraticCurveTo(0, -18, 22, 0); g.quadraticCurveTo(0, 18, -22, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#8a1b1b'; g.beginPath(); g.arc(lookX * 6, lookY * 4, 6.5, 0, TAU); g.fill();
    g.fillStyle = '#07060a'; g.beginPath(); g.arc(lookX * 8, lookY * 5, 3, 0, TAU); g.fill();
    g.restore();
  }
  function drawDripShape(g, x, y, s, col) {
    g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col;
    g.beginPath(); g.moveTo(-5, 0); g.quadraticCurveTo(-6, 22, 0, 30); g.quadraticCurveTo(6, 22, 5, 0); g.closePath(); g.fill();
    g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill(); g.restore();
  }
  function drawDark(t, page) {
    const g = ctx;
    const isCapture = page === 'dark-capture';
    const st = clamp(inkStage, 0, 4);
    const top = isCapture ? '#0d080c' : '#120b10';
    const bot = isCapture ? '#2e1016' : st >= 4 ? '#2c1018' : '#26121a';
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, top); gr.addColorStop(1, bot);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // мягкие пятна
    g.save(); g.globalAlpha = 0.5;
    g.fillStyle = '#1e131a'; g.beginPath(); g.arc(W * 0.08 - px * 10, H * 0.12 - py * 8, Math.min(W, H) * 0.34, 0, TAU); g.fill();
    g.fillStyle = '#200f14'; g.beginPath(); g.arc(W * 0.94 - px * 10, H * 0.88 - py * 8, Math.min(W, H) * 0.4, 0, TAU); g.fill();
    g.restore();
    // плывущие тени-дудлы
    const cols = ['#5c1a1c', '#7a5a20', '#3b2f4a', '#6b6072', '#8a6a50', '#4a2c38'];
    const n = Math.min(ASH.length, 16 + st * 3);
    for (let i = 0; i < n; i++) {
      const d = ASH[i];
      const life = (d.x + t * d.sp) % 1.2 - 0.1;
      const x = life * W - px * 22 * d.s, y = (d.y + Math.sin(t * 0.5 + d.rot) * 0.025) * H - py * 14 * d.s;
      const s = d.s * Math.min(W, H) * 0.04;
      g.save(); g.translate(x, y); g.rotate(d.rot + t * d.vr * 0.25); g.globalAlpha = 0.5;
      const col = cols[d.kind];
      const k = s / 34;
      if (d.kind === 0) drawGhostEye(g, 0, 0, k * 0.95, tx, ty, Math.sin(t * 0.8 + d.ph) > 0.93, col);
      else if (d.kind === 1) drawDripShape(g, 0, -k * 12, k, col);
      else if (d.kind === 2) drawNoteShape(g, 0, 0, s * 1.5, s * 0.06);
      else if (d.kind === 3) drawBoneShape(g, 0, 0, s * 1.3, s * 0.08);
      else if (d.kind === 4) { drawStarShape(g, 0, 0, s * 0.7, 0.46, 5, '#1c1318', s * 0.1); drawGhostEye(g, 0, 0, k * 0.42, tx, ty, false, col); }
      else drawPaw(g, s * 0.7, col, s * 0.07);
      g.restore();
    }
    g.globalAlpha = 1;
    if (isCapture) {
      // нити, стягивающиеся к центру
      g.save(); g.strokeStyle = 'rgba(138,27,27,0.45)'; g.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + t * 0.05, r1 = Math.min(W, H) * (0.2 + 0.03 * Math.sin(t * 0.7 + i)), r2 = Math.max(W, H) * 0.75;
        g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1);
        g.quadraticCurveTo(W / 2 + Math.cos(a + 0.3) * r2 * 0.6, H / 2 + Math.sin(a + 0.3) * r2 * 0.6, W / 2 + Math.cos(a + 0.12) * r2, H / 2 + Math.sin(a + 0.12) * r2); g.stroke();
      }
      g.restore();
      // сердцебиение-кольцо в центре
      const pr = 1 + 0.06 * Math.sin(t * 2.2);
      const rg = g.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.min(W, H) * 0.5 * pr);
      rg.addColorStop(0, 'rgba(181,50,43,0.22)'); rg.addColorStop(1, 'rgba(181,50,43,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(W / 2, H * 0.4, Math.min(W, H) * 0.5 * pr, 0, TAU); g.fill();
    }
    // виньетка
    const vg = g.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(5,4,7,0)'); vg.addColorStop(1, 'rgba(5,4,7,0.72)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  // ---------- РИСОВАНИЕ: ГЛАВЫ КОМИКСА ----------
  const THEMES = {
    '1': { top: '#2a3050', bot: '#3d456c', kind: 'paw' },
    '2': { top: '#1c2342', bot: '#3f4a78', kind: 'snow' },
    '3': { top: '#4a3a2c', bot: '#8a5f3c', kind: 'note' },
    '4': { top: '#3d3050', bot: '#6b5680', kind: 'spark' },
    '5': { top: '#232848', bot: '#5a3f66', kind: 'heart' },
  };
  const DARK_THEMES = {
    '1': { top: '#0d0b1a', bot: '#2c1220', kind: 'scrap' },
    '2': { top: '#130c14', bot: '#37151c', kind: 'drip' },
    '3': { top: '#1a0a0d', bot: '#4a1518', kind: 'print' },
    '4': { top: '#0a0916', bot: '#2c1226', kind: 'eye' },
    '5': { top: '#0b0710', bot: '#3a1018', kind: 'finger' },
  };
  function drawChapter(t, id) {
    const g = ctx, th = THEMES[id] || THEMES['1'];
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, th.top); gr.addColorStop(1, th.bot);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // дальние звёзды
    for (const s of STARS) {
      const a = 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      g.globalAlpha = a * 0.7; g.fillStyle = s.col;
      g.beginPath(); g.arc(s.x * W - px * 8, s.y * H - py * 6, s.r * 0.8, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    const list = partList(th.kind);
    const S = Math.min(W, H);
    for (const p of list) {
      const k = (th.kind === 'snow' || th.kind === 'heart') ? p.sp * 1.2 : p.sp;
      const life = (p.y + t * k) % 1.15 - 0.075;
      let x = (p.x + Math.sin(t * 0.6 * p.z + p.ph) * p.sw) * W - px * 26 * p.z;
      let y;
      if (th.kind === 'snow' || th.kind === 'heart') y = life * H - py * 14 * p.z;
      else y = (1.075 - life) * H - py * 14 * p.z;
      const s = S * 0.032 * p.s * p.z;
      g.save(); g.translate(x, y); g.rotate(p.rot + t * p.vr * 0.35);
      g.globalAlpha = 0.85;
      if (th.kind === 'paw') { drawPaw(g, s * 0.8, '#f5c19c', s * 0.09); }
      else if (th.kind === 'snow') { g.fillStyle = '#fbf1e6'; g.beginPath(); g.arc(0, 0, s * 0.22, 0, TAU); g.fill(); g.globalAlpha = 0.5; drawSpark(g, 0, 0, s * 0.6, '#cfe3ee', 0); }
      else if (th.kind === 'note') { drawNoteShape(g, 0, 0, s * 1.5, s * 0.08); }
      else if (th.kind === 'spark') { drawSpark(g, 0, 0, s * 0.8, p.x > 0.5 ? '#f6d36b' : '#fbf1e6', 0); }
      else if (th.kind === 'heart') { drawHeartShape(g, 0, 0, s * 0.85, p.x > 0.5 ? '#f2a0bf' : '#e44b3c', s * 0.08); }
      g.restore();
    }
    g.globalAlpha = 1;
    // мягкое свечение снизу
    const gl = g.createRadialGradient(W * 0.5, H * 1.02, 10, W * 0.5, H * 1.02, W * 0.7);
    gl.addColorStop(0, 'rgba(251,241,230,0.16)'); gl.addColorStop(1, 'rgba(251,241,230,0)');
    g.fillStyle = gl; g.fillRect(0, H * 0.4, W, H * 0.6);
  }
  function drawDarkChapter(t, id) {
    const g = ctx, th = DARK_THEMES[id] || DARK_THEMES['1'];
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, th.top); gr.addColorStop(1, th.bot);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // редкие тусклые точки
    for (const s of STARS) {
      const a = 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      g.globalAlpha = a * 0.6; g.fillStyle = s.big ? '#c9756a' : '#c9b99f';
      g.beginPath(); g.arc(s.x * W - px * 8, s.y * H - py * 6, s.r * 0.7, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    const list = partList('dark-' + th.kind);
    const S = Math.min(W, H);
    const dens = 0.75 + inkStage * 0.08;
    for (const p of list) {
      if (p.z > dens && p.x > 0.4) continue;
      const k = th.kind === 'print' ? p.sp * 1.15 : (th.kind === 'drip' ? p.sp * 0.4 : p.sp * 0.9);
      const falling = th.kind === 'print' || th.kind === 'finger' || th.kind === 'scrap';
      const life = (p.y + t * k) % 1.15 - 0.075;
      const x = (p.x + Math.sin(t * 0.6 * p.z + p.ph) * p.sw) * W - px * 26 * p.z;
      const y = falling ? life * H - py * 14 * p.z : (1.075 - life) * H - py * 14 * p.z;
      const s = S * 0.034 * p.s * p.z;
      g.save(); g.translate(x, y);
      if (th.kind === 'scrap') { g.rotate(p.rot + t * p.vr * 0.5); g.globalAlpha = 0.85; drawScrap(g, 0, 0, s * 0.007, 0, Math.floor(p.x * 4) % 4); }
      else if (th.kind === 'drip') { g.rotate(Math.sin(t * 0.5 + p.ph) * 0.1); g.globalAlpha = 0.6; drawDripShape(g, 0, -s * 0.5, s * 0.03, p.x > 0.5 ? '#8a1b1b' : '#3a3238'); }
      else if (th.kind === 'print') {
        g.rotate(p.rot * 0.25 + Math.sin(t * 0.8 + p.ph) * 0.22); g.globalAlpha = 0.72;
        g.fillStyle = '#cdbfa8'; g.strokeStyle = '#0e0b0c'; g.lineWidth = 3; g.beginPath(); g.roundRect(-s * 0.42, -s * 0.52, s * 0.84, s * 1.04, 4); g.fill(); g.stroke();
        g.fillStyle = '#2b1216'; g.fillRect(-s * 0.34, -s * 0.44, s * 0.68, s * 0.7);
        g.save(); g.translate(0, -s * 0.06); drawEyeC(g, 0, 0, s * 0.24, s * 0.13, tx, ty, '#d9a52c', Math.sin(t + p.ph) > 0.92); g.restore();
      } else if (th.kind === 'eye') {
        g.rotate(Math.sin(t * 0.4 + p.ph) * 0.2); g.globalAlpha = 0.55;
        drawGhostEye(g, 0, 0, s * 0.04, tx, ty, Math.sin(t * 0.9 + p.ph * 3) > 0.9, p.x > 0.5 ? '#c9756a' : '#c9b99f');
      } else if (th.kind === 'finger') {
        g.rotate((p.x - 0.5) * 0.8 + Math.sin(t * 0.7 + p.ph) * 0.12); g.globalAlpha = 0.62; g.fillStyle = '#07050a';
        const fh = s * 1.5;
        g.beginPath(); g.roundRect(-s * 0.08, 0, s * 0.16, fh, s * 0.08); g.fill();
        g.beginPath(); g.arc(0, fh, s * 0.08, 0, TAU); g.fill();
        g.fillStyle = 'rgba(201,185,159,0.4)'; g.beginPath(); g.ellipse(0, fh - s * 0.1, s * 0.035, s * 0.06, 0, 0, TAU); g.fill();
      }
      g.restore();
    }
    g.globalAlpha = 1;
    const gl = g.createRadialGradient(W * 0.5, H * 1.02, 10, W * 0.5, H * 1.02, W * 0.72);
    gl.addColorStop(0, 'rgba(181,50,43,0.16)'); gl.addColorStop(1, 'rgba(181,50,43,0)');
    g.fillStyle = gl; g.fillRect(0, H * 0.35, W, H * 0.65);
    const vg = g.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.32, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(5,4,7,0)'); vg.addColorStop(1, 'rgba(5,4,7,0.66)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  function drawStarShape(g, x, y, r, inner, n, fill, lw) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const rr = i % 2 ? r * inner : r, a = -Math.PI / 2 + i * Math.PI / n;
      const sx = x + Math.cos(a) * rr, sy = y + Math.sin(a) * rr;
      if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy);
    }
    g.closePath(); g.fillStyle = fill; g.fill();
    if (lw) { g.strokeStyle = '#241c18'; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
  }
  function drawHeartShape(g, x, y, s, fill, lw) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.moveTo(0, 0.36);
    g.bezierCurveTo(-0.62, -0.12, -0.42, -0.56, 0, -0.24);
    g.bezierCurveTo(0.42, -0.56, 0.62, -0.12, 0, 0.36); g.closePath();
    g.fillStyle = fill; g.fill();
    if (lw) { g.strokeStyle = '#241c18'; g.lineWidth = lw / s; g.lineJoin = 'round'; g.stroke(); }
    g.restore();
  }
  function drawPaw(g, s, fill, lw) {
    const ell = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = fill; g.fill(); if (lw) { g.strokeStyle = '#241c18'; g.lineWidth = lw; g.stroke(); } };
    ell(0, s * 0.25, s * 0.52, s * 0.42);
    for (const [x, y] of [[-0.46, -0.42], [-0.16, -0.66], [0.16, -0.66], [0.46, -0.42]]) ell(x * s, y * s, s * 0.19, s * 0.25);
  }
  function drawNoteShape(g, x, y, s, lw) {
    g.save(); g.translate(x, y); g.rotate(-0.15);
    for (const [nx, ny] of [[-s * 0.32, s * 0.34], [s * 0.32, s * 0.18]]) {
      g.beginPath(); g.ellipse(nx, ny, s * 0.24, s * 0.18, -0.4, 0, TAU); g.fillStyle = '#fbf1e6'; g.fill(); g.strokeStyle = '#241c18'; g.lineWidth = lw; g.stroke();
      g.beginPath(); g.moveTo(nx + s * 0.2, ny - s * 0.05); g.lineTo(nx + s * 0.2, ny - s * 0.82); g.stroke();
    }
    g.beginPath(); g.moveTo(-s * 0.12, -s * 0.48); g.lineTo(s * 0.52, -s * 0.64); g.lineTo(s * 0.52, -s * 0.44); g.lineTo(-s * 0.12, -s * 0.28); g.closePath();
    g.fillStyle = '#fbf1e6'; g.fill(); g.strokeStyle = '#241c18'; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke();
    g.restore();
  }
  function drawBoneShape(g, x, y, s, lw) {
    g.save(); g.translate(x, y); g.rotate(-0.25);
    const ell = (ex, ey) => { g.beginPath(); g.ellipse(ex, ey, s * 0.26, s * 0.26, 0, 0, TAU); g.fillStyle = '#fbf1e6'; g.fill(); g.strokeStyle = '#241c18'; g.lineWidth = lw; g.stroke(); };
    for (const [ex, ey] of [[-s * 0.56, -s * 0.2], [-s * 0.56, s * 0.2], [s * 0.56, -s * 0.2], [s * 0.56, s * 0.2]]) ell(ex, ey);
    g.beginPath(); g.roundRect(-s * 0.56, -s * 0.22, s * 1.12, s * 0.44, s * 0.18);
    g.fillStyle = '#fbf1e6'; g.fill(); g.strokeStyle = '#241c18'; g.lineWidth = lw; g.stroke();
    g.restore();
  }

  // ---------- ЦИКЛ ----------
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const t = (now - t0) / 1000;
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
    lastT = now;
    px = lerp(px, tx, 0.06); py = lerp(py, ty, 0.06);
    hotspots.length = 0;
    if (current === 'home') drawHome(t);
    else if (current === 'ink') drawInk(t);
    else if (current === 'chapters') drawLight(t, false);
    else if (current === 'about') drawLight(t, true);
    else if (current === 'dark-chapters' || current === 'dark-about' || current === 'dark-capture' || current === 'dark-legal') drawDark(t, current);
    else if (current.indexOf('dark-chapter:') === 0) drawDarkChapter(t, current.split(':')[1]);
    else if (current.indexOf('chapter:') === 0) drawChapter(t, current.split(':')[1]);
    else { ctx.clearRect(0, 0, W, H); }
    if (vinylBoost > 0) vinylBoost = Math.max(0, vinylBoost - dt * 0.9);
  }

  function resize() {
    if (!canvas) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function init(cv) {
    canvas = cv; ctx = cv.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', (e) => {
      tx = clamp((e.clientX / W) * 2 - 1, -1, 1);
      ty = clamp((e.clientY / H) * 2 - 1, -1, 1);
    }, { passive: true });
    document.addEventListener('pointerleave', () => { tx = 0; ty = 0; });
  }

  function set(name) {
    current = name || 'none';
    document.body.dataset.scene = current;
    // при смене сцены сбрасываем временные состояния, привязанные к таймлайну t
    pose = 'idle'; poseUntil = 0; balloonPop = null; vinylBoost = 0;
    if (!running && current !== 'none') {
      running = true; t0 = performance.now(); lastT = t0;
      raf = requestAnimationFrame(frame);
    }
    if (current === 'none') { running = false; cancelAnimationFrame(raf); if (ctx) ctx.clearRect(0, 0, W, H); }
  }

  window.Scenes = {
    preload, init, set,
    onHotspot: null,
    onStageChange: null,
    get current() { return current; },
    get pose() { return pose; },
    get hotspots() { return hotspots; },
    hit(x, y) {
      for (let i = hotspots.length - 1; i >= 0; i--) {
        const h = hotspots[i];
        const dx = x - h.x, dy = y - h.y;
        if (dx * dx + dy * dy <= h.r * h.r) return h;
      }
      return null;
    },
    react(p, dur) { pose = p || 'idle'; poseUntil = (performance.now() - t0) / 1000 + (dur || 1.2); },
    whooshVinyl() { vinylBoost = 1; },
    // лопнуть шар: с этого момента он исчезает навсегда, а Пончик меняется
    popBalloon(i) {
      if (i < 0 || i > 3 || popped[i]) return false;
      const t = (performance.now() - t0) / 1000;
      balloonPop = { i, t0: t, until: t + 0.5 };
      popped[i] = true;
      const count = popped.filter(Boolean).length;
      const ns = count >= 4 ? 4 : count;
      inkStage = Math.max(inkStage, ns);
      pose = 'idle'; poseUntil = 0;
      if (typeof Scenes.onStageChange === 'function') Scenes.onStageChange(inkStage, i);
      return true;
    },
    // состояние из localStorage (или сброс)
    setInkState(s) {
      const st = s || {};
      popped = [0, 1, 2, 3].map((k) => !!(st.popped && st.popped[k]));
      const cnt = popped.filter(Boolean).length;
      inkStage = Math.max(clamp(st.stage | 0, 0, 4), cnt);
      if (cnt < 4 && inkStage > cnt) inkStage = cnt;
      inkFreed = !!st.freed;
      balloonPop = null;
    },
    get inkStage() { return inkStage; },
    get inkFreed() { return inkFreed; },
    get popped() { return popped.slice(); },
    get remaining() { return popped.filter((p) => !p).length; },
    get loaded() { return loadedCount; },
  };
})();
