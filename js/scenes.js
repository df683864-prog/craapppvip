// Canvas-сцены «ФотоМании»: параллакс, живые объекты, кликабельные хотспоты.
// home — ночная сцена (небо, звёзды, луна, город, холмы, пёс на подиуме, колонки, пластинка, шары, светлячки);
// chapters / about — кремовый фон с летающими дудлами; chapter-N — тематические частицы.
(function () {
  'use strict';

  const BASE = 'assets/gen/';
  const FILES = {
    mascot_idle: 'mascot-idle.webp', mascot_happy: 'mascot-happy.webp', mascot_bark: 'mascot-bark.webp',
    city: 'city.webp', hills: 'hills.webp', moon: 'moon.webp', clouds: 'clouds.webp', woofer: 'woofer.webp',
    vinyl: 'vinyl.webp', note: 'note.webp', platform: 'platform.webp', star: 'star.webp', sparkle: 'sparkle.webp',
    bone: 'bone.webp', paw: 'paw.webp',
    balloon_red: 'balloon-red.webp', balloon_yellow: 'balloon-yellow.webp', balloon_pink: 'balloon-pink.webp', balloon_mint: 'balloon-mint.webp',
  };
  const IMG = {};
  let loadedCount = 0;

  function preload() {
    const jobs = Object.keys(FILES).map((k) => new Promise((res) => {
      const im = new Image();
      im.onload = () => { IMG[k] = im; loadedCount++; res(); };
      im.onerror = () => { IMG[k] = null; res(); };
      im.src = BASE + FILES[k];
    }));
    return Promise.all(jobs);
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

  function partList(kind) {
    if (PART[kind]) return PART[kind];
    const rr = seeded(kind.length * 97 + 13);
    const arr = Array.from({ length: 34 }, () => ({ x: rr(), y: rr(), s: 0.5 + rr() * 1.1, sp: 0.01 + rr() * 0.035, ph: rr() * TAU, sw: 0.02 + rr() * 0.04, rot: rr() * TAU, vr: (rr() - 0.5) * 0.8, z: 0.4 + rr() * 0.9 }));
    PART[kind] = arr; return arr;
  }

  // ---------- РИСОВАНИЕ: ГЛАВНАЯ ----------
  let pose = 'idle', poseUntil = 0, vinylBoost = 0, balloonPop = null;

  function drawHome(t) {
    const g = ctx;
    // небо
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1a1e36'); sky.addColorStop(0.42, '#262b45'); sky.addColorStop(0.72, '#3f4668'); sky.addColorStop(1, '#2b3052');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // мягкое свечение луны
    const mx = W * 0.8 - px * 14, my = H * 0.2 - py * 10, mr = Math.min(W, H) * 0.085;
    const glow = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4.6);
    glow.addColorStop(0, 'rgba(251,241,230,0.30)'); glow.addColorStop(0.4, 'rgba(246,211,107,0.10)'); glow.addColorStop(1, 'rgba(246,211,107,0)');
    g.fillStyle = glow; g.fillRect(mx - mr * 5, my - mr * 5, mr * 10, mr * 10);

    // звёзды
    for (const s of STARS) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      const x = s.x * W - px * 6 * (0.3 + s.y), y = s.y * H - py * 4 * (0.3 + s.y);
      g.globalAlpha = a;
      if (s.big) { drawSpark(g, x, y, s.r * 4.2, s.col, t * 0.1 + s.ph); }
      else { g.fillStyle = s.col; g.beginPath(); g.arc(x, y, s.r, 0, TAU); g.fill(); }
    }
    g.globalAlpha = 1;

    // падающая звезда
    const shoot = (t % 9) / 0.9;
    if (!reduced && shoot < 1) {
      const sx = W * 0.15 + shoot * W * 0.45, sy = H * 0.08 + shoot * H * 0.22;
      const a = Math.sin(shoot * Math.PI);
      g.strokeStyle = `rgba(251,241,230,${0.85 * a})`; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - 70 * a, sy - 30 * a); g.stroke();
      drawSpark(g, sx, sy, 11 * a + 3, '#fbf1e6', 0.4);
    }

    // луна
    const moon = IMG.moon;
    if (moon) g.drawImage(moon, mx - mr, my - mr, mr * 2, mr * 2);

    // облака
    const cl = IMG.clouds;
    if (cl) {
      const cw = Math.min(W * 0.42, 560), ch = cw * 0.35;
      const c1x = ((t * 12) % (W + cw * 2)) - cw, c2x = W - ((t * 7 + W * 0.4) % (W + cw * 2)) + cw * 0.4;
      g.globalAlpha = 0.9;
      g.drawImage(cl, c1x - px * 18, H * 0.28 - ch / 2 - py * 8, cw, ch);
      g.globalAlpha = 0.75;
      g.drawImage(cl, c2x - px * 26, H * 0.40 - ch / 2 - py * 10, cw * 1.2, ch * 1.2);
      g.globalAlpha = 1;
    }

    // город
    const city = IMG.city;
    const groundY = H * (W < 700 ? 0.72 : 0.8);
    if (city) {
      const ch = Math.min(H * 0.36, W * 0.36), cw = ch * (city.width / city.height);
      const baseX = W * 0.5 - cw / 2 - px * 26;
      g.drawImage(city, baseX, groundY - ch + H * 0.035, cw, ch);
    }

    // холмы
    const hills = IMG.hills;
    if (hills) {
      const hh = Math.min(H * 0.34, W * 0.42), hw = hh * (hills.width / hills.height);
      g.drawImage(hills, W * 0.5 - hw / 2 - px * 46, H - hh + 4, hw, hh);
    }

    // подиум + персонаж + колонки
    const ms = Math.min(H * 0.46, W * 0.44, 440);
    const cxm = W * 0.5 - px * 14;
    const baseY = groundY + ms * 0.08 - py * 6;
    // колонки
    const wf = IMG.woofer;
    const beat = 0.5 + 0.5 * Math.sin(t * TAU * 1.5);
    const wfOff = Math.min(ms * 1.08, W * 0.36);
    if (wf) {
      const ws = ms * 0.36, wh = ws * (wf.height / wf.width), wob = 1 + 0.045 * beat;
      for (const sgn of [-1, 1]) {
        const wx = cxm + sgn * wfOff - ws / 2, wy = baseY - wh + ms * 0.06;
        g.save(); g.translate(wx + ws / 2, wy + wh); g.scale(wob, 2 - wob * 0.98 + 0.02); g.drawImage(wf, -ws / 2, -wh, ws, wh); g.restore();
      }
    }
    // подиум
    const plat = IMG.platform;
    if (plat) { const pw = ms * 1.62, ph = pw * (plat.height / plat.width); g.drawImage(plat, cxm - pw / 2, baseY - ph * 0.52, pw, ph); }
    // персонаж
    if (t > poseUntil && pose !== 'idle') pose = 'idle';
    const spr = IMG['mascot_' + pose] || IMG.mascot_idle;
    if (spr) {
      const bob = reduced ? 0 : Math.sin(t * 2.2) * ms * 0.012;
      const sq = reduced ? 1 : 1 + Math.sin(t * 2.2 + 1) * 0.014;
      const sqx = 2 - sq;
      const mw = ms * (pose === 'bark' ? 1.04 : 1);
      g.save(); g.translate(cxm, baseY + bob); g.scale(sqx, sq);
      g.drawImage(spr, -mw / 2, -ms * 0.96, mw, ms); g.restore();
    }

    // шары
    if (!reduced || true) {
      const bdefs = [
        ['balloon_red', -0.92, -0.86, 0.36, 0.0], ['balloon_yellow', -0.46, -1.12, 0.3, 1.4],
        ['balloon_pink', 0.96, -0.74, 0.34, 2.5], ['balloon_mint', 0.52, -1.18, 0.28, 3.7],
      ];
      if (W < 700) { bdefs[0][1] = -0.78; bdefs[1][1] = -0.34; bdefs[2][1] = 0.8; bdefs[3][1] = 0.4; bdefs[1][2] = -1.02; bdefs[3][2] = -1.04; }
      hotspots = hotspots.filter((h) => h.id !== 'mascot');
      for (let i = 0; i < bdefs.length; i++) {
        const [key, ox, oy, sz, ph] = bdefs[i];
        const im = IMG[key]; if (!im) continue;
        const bw = ms * sz, bh = bw * (im.height / im.width);
        const bx = cxm + ms * ox + Math.sin(t * 0.9 + ph) * ms * 0.03;
        const by = baseY + ms * oy + Math.cos(t * 1.1 + ph) * ms * 0.028;
        if (balloonPop && balloonPop.i === i && t >= balloonPop.t0 && t < balloonPop.until) {
          const k = clamp((t - balloonPop.t0) / (balloonPop.until - balloonPop.t0), 0, 1);
          g.save(); g.translate(bx, by + bh * 0.3); g.scale(0.6 + k * 1.4, 0.6 + k * 1.4); g.globalAlpha = 1 - k;
          drawSpark(g, 0, 0, 44, i % 2 ? '#f6d36b' : '#f2a0bf', k);
          drawSpark(g, 0, 0, 26, '#fbf1e6', k + 0.5);
          g.restore(); g.globalAlpha = 1;
          continue;
        }
        g.strokeStyle = '#fbf1e6'; g.lineWidth = Math.max(1.5, ms * 0.006); g.lineCap = 'round';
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
        const nx = cxm + n.side * wfOff + Math.sin(life * 7 + n.ph) * ms * 0.08;
        const ny = baseY - ms * 0.12 - life * ms * 0.62;
        g.save(); g.globalAlpha = Math.sin(life * Math.PI) * 0.9; g.translate(nx, ny); g.rotate(Math.sin(life * 5 + n.ph) * 0.25);
        g.drawImage(note, -ms * 0.05 * n.s, -ms * 0.06 * n.s, ms * 0.1 * n.s, ms * 0.125 * n.s); g.restore();
      }
      g.globalAlpha = 1;
    }

    // светлячки
    if (!reduced) {
      for (const f of FIREFLIES) {
        const fx = (f.x + Math.sin(t * f.fx + f.ph) * f.ax) * W - px * 30;
        const fy = (f.y + Math.cos(t * f.fy + f.ph * 1.3) * f.ay) * H - py * 18;
        const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * f.sp * 2.4 + f.ph));
        const gr = g.createRadialGradient(fx, fy, 0, fx, fy, f.r * 6);
        gr.addColorStop(0, `rgba(246,211,107,${0.55 * a})`); gr.addColorStop(1, 'rgba(246,211,107,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, f.r * 6, 0, TAU); g.fill();
        g.fillStyle = `rgba(251,241,230,${a})`; g.beginPath(); g.arc(fx, fy, f.r * 0.6, 0, TAU); g.fill();
      }
    }

    // пластинка
    const vin = IMG.vinyl;
    if (vin && W >= 760) {
      const vr = Math.min(W, H) * 0.1;
      const vx = W * 0.165 - px * 22, vy = H * 0.29 - py * 14;
      const ang = t * (1.3 + vinylBoost * 9);
      const bob = Math.sin(t * 1.6) * vr * 0.05;
      g.save(); g.translate(vx, vy + bob); g.rotate(ang); g.drawImage(vin, -vr, -vr, vr * 2, vr * 2); g.restore();
      // блик
      g.save(); g.globalAlpha = 0.16; g.strokeStyle = '#fbf1e6'; g.lineWidth = vr * 0.08; g.lineCap = 'round';
      g.beginPath(); g.arc(vx, vy + bob, vr * 0.86, -2.5, -1.9); g.stroke(); g.restore();
      hotspots.push({ id: 'vinyl', x: vx, y: vy, r: vr });
    }
    if (vinylBoost > 0) vinylBoost = Math.max(0, vinylBoost - (t - lastT) * 0.9);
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

  // ---------- РИСОВАНИЕ: ГЛАВЫ КОМИКСА ----------
  const THEMES = {
    '1': { top: '#2a3050', bot: '#3d456c', kind: 'paw' },
    '2': { top: '#1c2342', bot: '#3f4a78', kind: 'snow' },
    '3': { top: '#4a3a2c', bot: '#8a5f3c', kind: 'note' },
    '4': { top: '#3d3050', bot: '#6b5680', kind: 'spark' },
    '5': { top: '#232848', bot: '#5a3f66', kind: 'heart' },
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
    else if (current === 'chapters') drawLight(t, false);
    else if (current === 'about') drawLight(t, true);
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
    popBalloon(i) { const t = (performance.now() - t0) / 1000; balloonPop = { i, t0: t, until: t + 0.45 }; },
    get loaded() { return loadedCount; },
  };
})();
