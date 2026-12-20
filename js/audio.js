// Звуковой движок «ФотоМании»: природа, лай, фоновая мелодия и эффекты синтезируются на Web Audio API.
// Эмбиент природы по сценам (ночь: ветер, сверчки, далёкий лай; утро: птицы; зима: ветер и колокольчик;
// кухня: птицы + шкатулка; игрушки: шкатулка, писк; объятия: тёплый пэд) + гармоничная фоновая мелодия
// (пэд, бас, лёгкий ритм и переливчатая мелодия в до мажоре) на всех страницах.
// Плюс разовые эффекты: лай (гав / гав-гав / тяв щенка / рычание / скулёж), мяу, мурчание, хрум, писк,
// клики, whoosh, перелистывание, искры, thud, boing, колокольчик, фанфары и песня «Пончик».
(function () {
  'use strict';

  const STORE = 'fotomania_sound';
  const MASTER_VOL = 0.9;
  const AMB_VOL = 0.72;

  let ctx = null;
  let master = null, sfxBus = null, ambBus = null, rev = null, revSend = null;
  let on = true;
  try { on = localStorage.getItem(STORE) !== 'off'; } catch (e) { on = true; }
  let scene = 'none';
  let amb = null;
  let song = null, songEndCb = null;

  function readOn() { return on; }
  function setStored() { try { localStorage.setItem(STORE, on ? 'on' : 'off'); } catch (e) {} }

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = on ? MASTER_VOL : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 22; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
    master.connect(comp); comp.connect(ctx.destination);

    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    ambBus = ctx.createGain(); ambBus.gain.value = AMB_VOL; ambBus.connect(master);

    rev = ctx.createConvolver(); rev.buffer = makeIR(1.7, 2.4);
    revSend = ctx.createGain(); revSend.gain.value = 0.3;
    rev.connect(revSend); revSend.connect(master);
    return ctx;
  }

  // ---------- ВСПОМОГАТЕЛЬНОЕ ----------
  function makeIR(dur, decay) {
    const rate = ctx.sampleRate, len = Math.floor(rate * dur);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const n = Math.random() * 2 - 1;
        last = last * 0.62 + n * 0.38; // мягкий низкочастотный шум
        d[i] = last * Math.pow(1 - t, decay) * (1 - t * 0.3);
      }
    }
    return buf;
  }

  let _noise = null;
  function noiseBuf() {
    if (_noise) return _noise;
    const len = ctx.sampleRate * 2;
    _noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = _noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return _noise;
  }

  let _crackle = null;
  function crackleBuf() {
    if (_crackle) return _crackle;
    const len = ctx.sampleRate * 3;
    _crackle = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = _crackle.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.012; // шорох иглы
    for (let k = 0; k < 46; k++) {
      const p = Math.floor(Math.random() * (len - 400));
      const amp = 0.1 + Math.random() * 0.35, w = 3 + Math.floor(Math.random() * 16);
      for (let i = 0; i < w; i++) d[p + i] += (Math.random() * 2 - 1) * amp * (1 - i / w);
    }
    return _crackle;
  }

  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function sendRev(node, amt) {
    if (!rev) return;
    try { const g = ctx.createGain(); g.gain.value = amt; node.connect(g); g.connect(rev); } catch (e) {}
  }

  // короткий тон с огибающей
  function tone(opt) {
    if (!ctx) return;
    const o = Object.assign({ type: 'sine', f0: 440, f1: null, dur: 0.15, gain: 0.15, attack: 0.005, dest: sfxBus, pan: 0, rev: 0, delay: 0, curve: null, vib: 0, vibRate: 6 }, opt);
    const t = ctx.currentTime + o.delay;
    const osc = ctx.createOscillator(); osc.type = o.type;
    if (o.curve) {
      osc.frequency.setValueAtTime(o.curve[0], t);
      const seg = o.dur / (o.curve.length - 1);
      for (let i = 1; i < o.curve.length; i++) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.curve[i]), t + seg * i);
    } else if (o.f1) {
      osc.frequency.setValueAtTime(o.f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    } else osc.frequency.value = o.f0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.gain, t + o.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let out = g;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    osc.connect(g); out.connect(o.dest);
    if (o.rev) sendRev(out, o.rev);
    if (o.vib) {
      const l = ctx.createOscillator(); l.frequency.value = o.vibRate; const lg = ctx.createGain(); lg.gain.value = o.vib;
      l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + o.dur + 0.05);
    }
    osc.start(t); osc.stop(t + o.dur + 0.04);
  }

  // шумовой всплеск
  function noiseBurst(opt) {
    if (!ctx) return;
    const o = Object.assign({ dur: 0.15, gain: 0.14, type: 'bandpass', f0: 800, f1: null, q: 1, pan: 0, rev: 0, delay: 0, attack: 0.005, dest: sfxBus }, opt);
    const t = ctx.currentTime + o.delay;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf(); src.loop = true;
    src.playbackRate.value = rnd(0.9, 1.1);
    const f = ctx.createBiquadFilter(); f.type = o.type; f.Q.value = o.q;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t + o.dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.gain, t + o.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let out = g;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    src.connect(f); f.connect(g); out.connect(o.dest);
    if (o.rev) sendRev(out, o.rev);
    src.start(t, Math.random()); src.stop(t + o.dur + 0.05);
  }

  // ---------- ЛАЙ СОБАКИ ----------
  // Один «гав»: пила + треугольник с падающей высотой через полосовой/НЧ-фильтр + шумовой щелчок.
  function barkRaw(t, opt) {
    const o = Object.assign({ base: 250, dur: 0.17, gain: 0.42, lp: 2100, pan: 0, dest: sfxBus, rev: 0.18, sharp: 1 }, opt);
    // основной голос
    for (const [mul, type, lvl] of [[1, 'sawtooth', 0.6], [1.5, 'triangle', 0.45], [0.5, 'square', 0.18]]) {
      const osc = ctx.createOscillator(); osc.type = type;
      const f = o.base * mul;
      osc.frequency.setValueAtTime(f * 1.55, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.05, t + o.dur * 0.22);
      osc.frequency.exponentialRampToValueAtTime(f * 0.62, t + o.dur);
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 3.2 * o.sharp;
      flt.frequency.setValueAtTime(o.lp * 1.5, t);
      flt.frequency.exponentialRampToValueAtTime(o.lp * 0.55, t + o.dur);
      // форманта «а»
      const bp = ctx.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 850 + o.base; bp.Q.value = 2.2; bp.gain.value = 9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(o.gain * lvl, t + 0.012);
      g.gain.setValueAtTime(o.gain * lvl * 0.85, t + o.dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      osc.connect(flt); flt.connect(bp); bp.connect(g);
      let out = g;
      if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
      out.connect(o.dest);
      if (o.rev) sendRev(out, o.rev);
      osc.start(t); osc.stop(t + o.dur + 0.03);
    }
    // шумовой «выдох» / щелчок пасти
    const src = ctx.createBufferSource(); src.buffer = noiseBuf(); src.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.Q.value = 0.9;
    nf.frequency.setValueAtTime(1400, t); nf.frequency.exponentialRampToValueAtTime(520, t + o.dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(o.gain * 0.42, t + 0.012); ng.gain.exponentialRampToValueAtTime(0.0001, t + o.dur * 0.85);
    src.connect(nf); nf.connect(ng); ng.connect(o.dest);
    src.start(t, Math.random()); src.stop(t + o.dur + 0.03);
  }

  function barkOne(opt) {
    if (!ctx) return;
    const o = Object.assign({ base: rnd(225, 285), dur: rnd(0.15, 0.19), gain: 0.4, pan: 0, lp: 2200 }, opt);
    barkRaw(ctx.currentTime + 0.005, o);
  }
  function barkDouble(opt) {
    if (!ctx) return;
    const o = Object.assign({ base: rnd(235, 290), gain: 0.42, pan: 0, lp: 2200 }, opt);
    const t = ctx.currentTime + 0.005;
    barkRaw(t, Object.assign({}, o, { dur: 0.15, base: o.base * 1.06 }));
    barkRaw(t + 0.24, Object.assign({}, o, { dur: 0.18, base: o.base * 0.94, sharp: 1.15 }));
  }
  function barkPuppy(opt) {
    if (!ctx) return;
    const o = Object.assign({ gain: 0.32, pan: 0, lp: 3200 }, opt);
    const t = ctx.currentTime + 0.005;
    barkRaw(t, Object.assign({}, o, { base: rnd(470, 560), dur: 0.095, rev: 0.12 }));
    if (Math.random() < 0.7) barkRaw(t + 0.16, Object.assign({}, o, { base: rnd(500, 600), dur: 0.085, gain: o.gain * 0.85 }));
  }
  function barkDistant(opt) {
    if (!ctx) return;
    const o = Object.assign({ gain: 0.1, pan: rnd(-0.6, 0.6) }, opt);
    const t = ctx.currentTime + 0.005;
    const delay = ctx.createDelay(1.0); delay.delayTime.value = 0.16;
    const fb = ctx.createGain(); fb.gain.value = 0.22;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 780;
    const g = ctx.createGain(); g.gain.value = o.gain;
    // «далёкий» голос: без прямого пути, только через приглушённый фильтр
    const silent = ctx.createGain(); silent.gain.value = 1; silent.connect(lp);
    barkRaw(t, { base: rnd(200, 250), dur: 0.2, gain: 1, lp: 900, dest: silent, rev: 0.5 });
    if (Math.random() < 0.5) barkRaw(t + 0.3, { base: rnd(190, 235), dur: 0.2, gain: 0.85, lp: 800, dest: silent, rev: 0.5 });
    lp.connect(g); g.connect(delay); delay.connect(fb); fb.connect(delay);
    let out = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; delay.connect(p); p.connect(ambBus); }
    else delay.connect(ambBus);
    sendRev(out, 0.4);
  }
  function growl() {
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.setValueAtTime(92, t); osc.frequency.linearRampToValueAtTime(64, t + 0.75);
    const am = ctx.createOscillator(); am.type = 'square'; am.frequency.value = 27;
    const amg = ctx.createGain(); amg.gain.value = 0.36;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.06); g.gain.setValueAtTime(0.3, t + 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.82);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 640; lp.Q.value = 2;
    const ng = ctx.createGain(); ng.gain.value = 0.5;
    am.connect(ng); ng.connect(g.gain);
    osc.connect(lp); lp.connect(g); g.connect(sfxBus); sendRev(g, 0.15);
    osc.start(t); am.start(t); osc.stop(t + 0.86); am.stop(t + 0.86);
    noiseBurst({ dur: 0.75, gain: 0.07, type: 'bandpass', f0: 220, q: 0.8 });
  }
  function whine() {
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    for (let i = 0; i < 2; i++) {
      tone({ type: 'sine', curve: [620 + i * 60, 980, 760, 680 - i * 40], dur: 0.42, gain: 0.12, vib: 28, vibRate: 9, delay: i * 0.46, rev: 0.25 });
      tone({ type: 'triangle', curve: [620 + i * 60, 980, 760, 680 - i * 40], dur: 0.42, gain: 0.05, delay: i * 0.46 });
    }
  }
  function whimper() {
    if (!ctx) return;
    tone({ type: 'sine', curve: [540, 700, 640, 520], dur: 0.3, gain: 0.1, vib: 24, vibRate: 11, rev: 0.2 });
  }

  // ---------- МЯУ / МУР / ПИСК / ХРУМ ----------
  function meow(opt) {
    if (!ctx) return;
    const o = Object.assign({ base: rnd(520, 640), gain: 0.2, pan: 0 }, opt);
    const t = ctx.currentTime + 0.01;
    for (const [type, lvl, mul] of [['triangle', 0.7, 1], ['sawtooth', 0.22, 2]]) {
      const osc = ctx.createOscillator(); osc.type = type;
      const b = o.base * mul;
      osc.frequency.setValueAtTime(b * 0.78, t);
      osc.frequency.exponentialRampToValueAtTime(b * 1.38, t + 0.13);
      osc.frequency.exponentialRampToValueAtTime(b * 1.05, t + 0.3);
      osc.frequency.exponentialRampToValueAtTime(b * 0.62, t + 0.48);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(1700, t + 0.14); bp.frequency.exponentialRampToValueAtTime(900, t + 0.48);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.gain * lvl, t + 0.05);
      g.gain.setValueAtTime(o.gain * lvl, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(bp); bp.connect(g);
      let out = g;
      if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
      out.connect(sfxBus); sendRev(out, 0.25);
      osc.start(t); osc.stop(t + 0.54);
    }
  }
  function purr() {
    if (!ctx) return;
    const t = ctx.currentTime + 0.005, dur = 0.9;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf(); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 1.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.42, t + 0.08); g.gain.setValueAtTime(0.42, t + dur - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const am = ctx.createOscillator(); am.type = 'sine'; am.frequency.setValueAtTime(24, t); am.frequency.linearRampToValueAtTime(20, t + dur);
    const amg = ctx.createGain(); amg.gain.value = 0.3;
    am.connect(amg); amg.connect(g.gain);
    src.connect(lp); lp.connect(g); g.connect(sfxBus);
    src.start(t); am.start(t); src.stop(t + dur + 0.03); am.stop(t + dur + 0.03);
  }
  function squeak(opt) {
    if (!ctx) return;
    const o = Object.assign({ gain: 0.14, pan: 0, double: true }, opt);
    const t0 = ctx.currentTime + 0.005;
    const n = o.double ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.17;
      const osc = ctx.createOscillator(); osc.type = 'triangle';
      osc.frequency.setValueAtTime(1500, t); osc.frequency.exponentialRampToValueAtTime(2700, t + 0.05); osc.frequency.exponentialRampToValueAtTime(1300, t + 0.16);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 2.5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      osc.connect(bp); bp.connect(g);
      if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); p.connect(sfxBus); } else g.connect(sfxBus);
      osc.start(t); osc.stop(t + 0.2);
    }
  }
  function crunch() {
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    for (let i = 0; i < 4; i++) noiseBurst({ delay: i * 0.065 + rnd(0, 0.02), dur: rnd(0.05, 0.09), gain: rnd(0.12, 0.22), type: 'bandpass', f0: rnd(900, 2600), q: 1.3, pan: rnd(-0.25, 0.25) });
    noiseBurst({ dur: 0.24, gain: 0.07, type: 'lowpass', f0: 360, q: 0.7 });
  }
  function chomp() {
    if (!ctx) return;
    tone({ type: 'sine', curve: [240, 120, 70], dur: 0.1, gain: 0.22 });
    noiseBurst({ dur: 0.07, gain: 0.14, type: 'bandpass', f0: 1500, q: 1 });
  }
  function munch() {
    for (let i = 0; i < 3; i++) tone({ type: 'sine', curve: [180, 110, 80], dur: 0.09, gain: 0.16, delay: i * 0.13 });
    noiseBurst({ dur: 0.05, gain: 0.08, type: 'bandpass', f0: 1900, q: 1.2, delay: 0.04 });
  }

  // ---------- UI ----------
  function click() {
    tone({ type: 'triangle', f0: 720, f1: 480, dur: 0.07, gain: 0.14 });
    noiseBurst({ dur: 0.03, gain: 0.05, type: 'highpass', f0: 2500 });
  }
  function hover() { tone({ type: 'sine', f0: 940, f1: 1120, dur: 0.045, gain: 0.035 }); }
  function pop() { tone({ type: 'sine', curve: [300, 660, 520], dur: 0.1, gain: 0.18 }); }
  function whoosh(opt) {
    const o = Object.assign({ dir: 1, gain: 0.16 }, opt || {});
    noiseBurst({ dur: 0.55, gain: o.gain, type: 'bandpass', f0: o.dir > 0 ? 280 : 2600, f1: o.dir > 0 ? 2600 : 280, q: 1.1, attack: 0.12, pan: 0.25 * o.dir, rev: 0.25 });
  }
  function pageFlip() {
    noiseBurst({ dur: 0.1, gain: 0.13, type: 'highpass', f0: 1600, attack: 0.02, pan: -0.2 });
    noiseBurst({ dur: 0.14, gain: 0.11, type: 'bandpass', f0: 2400, f1: 900, q: 0.8, attack: 0.03, delay: 0.07, pan: 0.2 });
  }
  function sparkle(opt) {
    const o = Object.assign({ gain: 0.08, base: 1318, up: true }, opt || {});
    const notes = o.up ? [0, 4, 7, 12, 16] : [16, 12, 7, 4, 0];
    notes.forEach((st, i) => {
      const f = o.base * Math.pow(2, st / 12);
      tone({ type: 'sine', f0: f, dur: 0.22, gain: o.gain, delay: i * 0.05, rev: 0.35 });
      tone({ type: 'triangle', f0: f * 2, dur: 0.12, gain: o.gain * 0.3, delay: i * 0.05 });
    });
  }
  function thud(opt) {
    const o = Object.assign({ gain: 0.3 }, opt || {});
    tone({ type: 'sine', curve: [130, 70, 42], dur: 0.22, gain: o.gain });
    noiseBurst({ dur: 0.16, gain: o.gain * 0.4, type: 'lowpass', f0: 420, q: 0.6 });
  }
  function boing() {
    tone({ type: 'sine', curve: [190, 560, 300, 470, 340], dur: 0.42, gain: 0.16, vib: 30, vibRate: 18 });
    tone({ type: 'triangle', curve: [190, 560, 300, 470, 340], dur: 0.38, gain: 0.05, vib: 30, vibRate: 18 });
  }
  function chime(opt) {
    const o = Object.assign({ base: 880, gain: 0.11, delay: 0 }, opt || {});
    [[1, 1], [2.76, 0.42], [5.4, 0.2], [8.9, 0.1]].forEach(([m, lvl]) => tone({ type: 'sine', f0: o.base * m, dur: 1.1 - m * 0.05, gain: o.gain * lvl, attack: 0.004, delay: o.delay, rev: 0.4 }));
  }
  function bellRing() {
    for (let i = 0; i < 3; i++) chime({ base: 784 + (i % 2) * 60, gain: 0.09, delay: i * 0.19 });
  }
  function musicBox(opt) {
    const o = Object.assign({ gain: 0.08, delay: 0, notes: [523, 659, 784, 1047, 784, 659, 587, 523] }, opt || {});
    o.notes.forEach((f, i) => {
      tone({ type: 'triangle', f0: f, dur: 0.55, gain: o.gain, delay: o.delay + i * 0.17, rev: 0.45, attack: 0.003 });
      tone({ type: 'sine', f0: f * 2, dur: 0.25, gain: o.gain * 0.4, delay: o.delay + i * 0.17 });
    });
  }
  function boom() {
    tone({ type: 'sine', curve: [120, 55, 30], dur: 0.7, gain: 0.45 });
    noiseBurst({ dur: 0.9, gain: 0.22, type: 'lowpass', f0: 500, f1: 60, q: 0.6, rev: 0.5 });
    noiseBurst({ dur: 0.3, gain: 0.12, type: 'highpass', f0: 1800, attack: 0.004 });
  }
  function riser() {
    noiseBurst({ dur: 0.6, gain: 0.12, type: 'bandpass', f0: 300, f1: 4200, q: 1.2, attack: 0.4 });
    tone({ type: 'sawtooth', curve: [180, 260, 420, 760], dur: 0.6, gain: 0.07, attack: 0.3 });
  }
  function fanfare() {
    const seq = [[523, 0], [659, 0.11], [784, 0.22], [1047, 0.33], [1318, 0.48]];
    seq.forEach(([f, d]) => { tone({ type: 'triangle', f0: f, dur: 0.45, gain: 0.13, delay: d, rev: 0.4 }); tone({ type: 'square', f0: f / 2, dur: 0.3, gain: 0.03, delay: d }); });
  }
  function locked() {
    tone({ type: 'square', f0: 150, f1: 110, dur: 0.12, gain: 0.1 });
    tone({ type: 'square', f0: 130, f1: 100, dur: 0.16, gain: 0.1, delay: 0.14 });
  }
  function typeTick() {
    noiseBurst({ dur: 0.018, gain: 0.05, type: 'bandpass', f0: rnd(1800, 3000), q: 2 });
  }
  function oink() {
    const t = ctx ? ctx.currentTime + 0.005 : 0;
    if (!ctx) return;
    [[0, 240, 170], [0.13, 220, 160]].forEach(([d, a, b]) => {
      tone({ type: 'sawtooth', curve: [a, a * 1.15, b], dur: 0.12, gain: 0.14, delay: d });
      noiseBurst({ dur: 0.09, gain: 0.06, type: 'bandpass', f0: 900, q: 2, delay: d });
    });
  }

  // ---------- ТЁМНАЯ СТОРОНА: швы, шёпот, трещины (том II) ----------
  function tear(opt) {
    const o = opt || {};
    noiseBurst({ dur: 0.55, gain: 0.26, type: 'bandpass', f0: 2600, f1: 420, q: 1.4, pan: o.pan || 0, rev: 0.25 });
    tone({ type: 'sawtooth', f0: 190, f1: 58, dur: 0.5, gain: 0.09, rev: 0.2 });
    noiseBurst({ dur: 0.32, gain: 0.11, type: 'highpass', f0: 1800, q: 0.7, delay: 0.12 });
    noiseBurst({ dur: 0.12, gain: 0.09, type: 'bandpass', f0: 900, f1: 300, q: 2, delay: 0.34 });
  }
  function whisper(opt) {
    const o = opt || {};
    const dest = o.dest || sfxBus;
    for (let i = 0; i < 4; i++) {
      noiseBurst({ dur: 0.14 + Math.random() * 0.08, gain: 0.055, type: 'bandpass', f0: rnd(2600, 4200), f1: rnd(1100, 1900), q: 6, pan: rnd(-0.75, 0.75), delay: i * 0.16, rev: 0.45, dest });
    }
  }
  function breath(opt) {
    const o = opt || {};
    noiseBurst({ dur: 1.1, gain: 0.11, type: 'bandpass', f0: 460, f1: 900, q: 0.9, attack: 0.45, rev: 0.35, dest: o.dest || sfxBus });
    noiseBurst({ dur: 0.7, gain: 0.07, type: 'bandpass', f0: 800, f1: 380, q: 0.9, attack: 0.2, delay: 0.9, rev: 0.3, dest: o.dest || sfxBus });
  }
  function sting(opt) {
    const o = opt || {};
    tone({ type: 'sawtooth', f0: 73, f1: 49, dur: 1.1, gain: 0.2, rev: 0.55, dest: o.dest || sfxBus });
    tone({ type: 'sawtooth', f0: 77.8, f1: 52, dur: 1.0, gain: 0.14, rev: 0.55, delay: 0.03, dest: o.dest || sfxBus });
    tone({ type: 'triangle', f0: 1108, f1: 466, dur: 0.5, gain: 0.05, rev: 0.6, delay: 0.05, dest: o.dest || sfxBus });
    noiseBurst({ dur: 0.5, gain: 0.08, type: 'highpass', f0: 5200, q: 0.7, delay: 0.02, dest: o.dest || sfxBus });
  }
  function glitch(opt) {
    noiseBurst({ dur: 0.06, gain: 0.13, type: 'bandpass', f0: rnd(600, 3200), q: 6 });
    tone({ type: 'square', f0: rnd(90, 300), f1: rnd(40, 120), dur: 0.07, gain: 0.07, delay: 0.03 });
  }
  function knock(opt) {
    const o = opt || {};
    const d = o.delay || 0;
    [0, 0.34, 0.68].forEach((dd, i) => {
      tone({ type: 'sine', f0: 118 - i * 6, f1: 48, dur: 0.2, gain: 0.32 - i * 0.04, delay: d + dd, rev: 0.35 });
      noiseBurst({ dur: 0.05, gain: 0.1, type: 'lowpass', f0: 620, delay: d + dd, rev: 0.2 });
    });
  }
  function dripSfx(opt) {
    const o = opt || {};
    tone({ type: 'sine', f0: rnd(900, 1300), f1: rnd(360, 520), dur: 0.11, gain: 0.07, rev: 0.55, dest: o.dest || sfxBus, pan: o.pan || rnd(-0.6, 0.6) });
  }
  function laugh(opt) {
    // тихая шкатулка, съехавшая на полтона
    const seq = [[392, 0], [440, 0.16], [392, 0.32], [349, 0.5], [330, 0.7], [311, 0.92]];
    seq.forEach(([f, d], i) => { tone({ type: 'triangle', f0: f * (i > 2 ? 0.94 : 1), dur: 0.42, gain: 0.07, delay: d, rev: 0.5 }); tone({ type: 'sine', f0: f * 2.02, dur: 0.22, gain: 0.025, delay: d }); });
  }

  const SFX = {
    tear: tear, whisper: whisper, breath: breath, sting: sting, glitch: glitch, knock: knock, drip: dripSfx, laugh: laugh,
    bark: barkOne, bark2: barkDouble, puppy: barkPuppy, woof: barkOne,
    growl: growl, whine: whine, whimper: whimper,
    meow: meow, purr: purr, squeak: squeak, crunch: crunch, chomp: chomp, munch: munch,
    click: click, hover: hover, pop: pop, whoosh: whoosh, page: pageFlip, sparkle: sparkle,
    thud: thud, boing: boing, chime: chime, bell: bellRing, musicbox: musicBox, boom: boom,
    riser: riser, fanfare: fanfare, locked: locked, tick: typeTick, oink: oink,
  };

  // ---------- ЭМБИЕНТ ----------
  function windLayer(root, gainVal, freq, q, lfoRate) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf(); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gainVal;
    const lfo = ctx.createOscillator(); lfo.frequency.value = lfoRate;
    const lg = ctx.createGain(); lg.gain.value = gainVal * 0.55; lfo.connect(lg); lg.connect(g.gain);
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = lfoRate * 0.37;
    const lg2 = ctx.createGain(); lg2.gain.value = freq * 0.42; lfo2.connect(lg2); lg2.connect(bp.frequency);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    src.connect(bp); bp.connect(g);
    if (pan) { g.connect(pan); pan.connect(root); } else g.connect(root);
    src.start(); lfo.start(); lfo2.start();
    return () => { try { src.stop(); lfo.stop(); lfo2.stop(); } catch (e) {} };
  }

  function chirp(root, pan) {
    const t = ctx.currentTime + 0.01;
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const st = t + i * rnd(0.07, 0.11);
      const base = rnd(2300, 3400);
      const osc = ctx.createOscillator(); osc.type = 'sine';
      osc.frequency.setValueAtTime(base, st);
      osc.frequency.exponentialRampToValueAtTime(base * rnd(1.35, 1.7), st + 0.035);
      osc.frequency.exponentialRampToValueAtTime(base * rnd(0.85, 0.95), st + 0.085);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.linearRampToValueAtTime(rnd(0.03, 0.055), st + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.095);
      let out = g;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
      osc.connect(g); out.connect(root); osc.start(st); osc.stop(st + 0.11);
    }
  }

  function cricketBurst(freq, pan) {
    const t = ctx.currentTime + 0.01;
    const pulses = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pulses; i++) {
      const st = t + i * 0.048;
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq + rnd(-90, 90);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.linearRampToValueAtTime(0.028, st + 0.007); g.gain.linearRampToValueAtTime(0.0001, st + 0.03);
      let out = g;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
      osc.connect(g); out.connect(ambBus); osc.start(st); osc.stop(st + 0.036);
    }
  }

  function owlHoot(root) {
    const t = ctx.currentTime + 0.01;
    for (let i = 0; i < 2; i++) {
      const st = t + i * 0.42;
      const osc = ctx.createOscillator(); osc.type = 'sine';
      osc.frequency.setValueAtTime(392, st); osc.frequency.exponentialRampToValueAtTime(352, st + 0.26);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.linearRampToValueAtTime(0.05, st + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.3);
      osc.connect(g); g.connect(root); sendRev(g, 0.4); osc.start(st); osc.stop(st + 0.32);
    }
  }

  // Гармоничная фоновая мелодия: мягкий пэд, бас, лёгкий ритм и переливчатая мелодия в до мажоре (C–Am–F–G).
  function groove(root, level) {
    const bpm = 84, step = 60 / bpm / 4;
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]; // C · Am · F · G
    const CH = 16, BARS = 4, LOOP = CH * BARS;
    const bass = new Array(LOOP).fill(0);
    [[0, 48], [6, 48], [8, 55], [14, 48], [16, 45], [22, 45], [24, 52], [30, 45], [32, 41], [38, 41], [40, 48], [46, 41], [48, 43], [54, 43], [56, 50], [62, 43]].forEach(([s, n]) => { bass[s] = n; });
    const melody = new Array(LOOP).fill(0);
    const phrase = [
      [0, 76], [2, 79], [4, 81], [6, 79], [8, 76], [10, 74], [12, 72], [14, 74],
      [16, 76], [18, 72], [20, 74], [22, 76], [24, 69], [26, 72], [28, 74], [30, 76],
      [32, 81], [34, 79], [36, 76], [38, 72], [40, 74], [42, 76], [44, 79], [46, 76],
      [48, 74], [50, 76], [52, 79], [54, 81], [56, 79], [58, 76], [60, 74], [62, 71],
    ];
    phrase.forEach(([s, n]) => { melody[s] = n; });
    let nextT = ctx.currentTime + 0.1, s = 0, bar = 0, alive = true;
    const padOsc = [];
    // мягкий эфирный пэд
    for (const m of chords[0]) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 760;
      const g = ctx.createGain(); g.gain.value = 0.0001;
      o.connect(lp); lp.connect(g); g.connect(root); o.start();
      g.gain.linearRampToValueAtTime(0.022 * level, ctx.currentTime + 2.2);
      padOsc.push({ o, g });
    }
    // лёгкое эхо для мелодии
    const melBus = ctx.createGain(); melBus.gain.value = 1; melBus.connect(root);
    const dly = ctx.createDelay(1.5); dly.delayTime.value = step * 1.5;
    const fb = ctx.createGain(); fb.gain.value = 0.26;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
    const wet = ctx.createGain(); wet.gain.value = 0.3;
    melBus.connect(dly); dly.connect(dlp); dlp.connect(wet); wet.connect(root); dlp.connect(fb); fb.connect(dly);

    function playNote(st, midi, gain, dur, type) {
      const osc = ctx.createOscillator(); osc.type = type || 'sine'; osc.frequency.value = mtof(midi);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(gain, st + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      osc.connect(g); g.connect(melBus);
      osc.start(st); osc.stop(st + dur + 0.04);
    }

    function tick() {
      if (!alive) return;
      while (nextT < ctx.currentTime + 0.3) {
        const st = Math.max(nextT, ctx.currentTime + 0.02);
        const b = bass[s];
        if (b) {
          const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = mtof(b);
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.linearRampToValueAtTime(0.125 * level, st + 0.025); g.gain.exponentialRampToValueAtTime(0.0001, st + step * 2.2);
          osc.connect(g); g.connect(root); osc.start(st); osc.stop(st + step * 2.4);
          const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = mtof(b + 12);
          const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, st); g2.gain.linearRampToValueAtTime(0.028 * level, st + 0.025); g2.gain.exponentialRampToValueAtTime(0.0001, st + step * 1.4);
          o2.connect(g2); g2.connect(root); o2.start(st); o2.stop(st + step * 1.6);
        }
        const mn = melody[s];
        if (mn) {
          const noteG = 0.062 * level;
          playNote(st, mn, noteG, 0.62, 'sine');
          playNote(st, mn + 12, noteG * 0.26, 0.4, 'triangle');
        }
        // мягкая бочка на 0 и 8 шагах и лёгкий шейкер
        if (s === 0 || s === 8) {
          const k = ctx.createOscillator(); k.type = 'sine'; k.frequency.setValueAtTime(110, st); k.frequency.exponentialRampToValueAtTime(48, st + 0.1);
          const kg = ctx.createGain(); kg.gain.setValueAtTime(0.0001, st); kg.gain.linearRampToValueAtTime(0.16 * level, st + 0.006); kg.gain.exponentialRampToValueAtTime(0.0001, st + 0.15);
          k.connect(kg); kg.connect(root); k.start(st); k.stop(st + 0.17);
        }
        if (s % 2 === 1) {
          const src = ctx.createBufferSource(); src.buffer = noiseBuf(); src.loop = true;
          const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6400;
          const hg = ctx.createGain(); const acc = (s === 3 || s === 11) ? 0.032 : 0.018;
          hg.gain.setValueAtTime(0.0001, st); hg.gain.linearRampToValueAtTime(acc * level, st + 0.003); hg.gain.exponentialRampToValueAtTime(0.0001, st + 0.04);
          src.connect(hp); hp.connect(hg); hg.connect(root); src.start(st, Math.random()); src.stop(st + 0.055);
        }
        if (s % CH === 0) {
          const ch = chords[bar % chords.length];
          padOsc.forEach((p, i) => { p.o.frequency.setTargetAtTime(mtof(ch[i]), st, 0.3); });
          bar++;
        }
        s = (s + 1) % LOOP; nextT += step;
      }
      setTimeout(tick, 90);
    }
    tick();
    return () => { alive = false; for (const p of padOsc) { try { p.g.gain.cancelScheduledValues(ctx.currentTime); p.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); p.o.stop(ctx.currentTime + 1.2); } catch (e) {} } };
  }

  function vinyl(root, level) {
    const src = ctx.createBufferSource(); src.buffer = crackleBuf(); src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const g = ctx.createGain(); g.gain.value = level;
    src.connect(hp); hp.connect(g); g.connect(root); src.start();
    return () => { try { src.stop(); } catch (e) {} };
  }

  const SCENES = {
    home: { wind: [0.055, 420, 0.7, 0.09], cricket: [0.26, 0.55], owl: [16, 30], distant: [6, 13], groove: 0.85, vinyl: 0.8 },
    chapters: { wind: [0.045, 460, 0.7, 0.08], cricket: [0.32, 0.5], distant: [7, 14], groove: 0.62, vinyl: 0.55 },
    about: { wind: [0.04, 520, 0.6, 0.08], birds: [1.3, 3.2], chime: [7, 12], groove: 0.5, vinyl: 0.4 },
    ch1: { wind: [0.04, 600, 0.6, 0.1], birds: [1.2, 2.8], distant: [3.5, 7.5], dog: [9, 15], groove: 0.44 },
    ch2: { wind: [0.09, 330, 0.9, 0.07], wind2: [0.04, 900, 1.2, 0.11], bell: [6, 11], distant: [5, 10], groove: 0.42 },
    ch3: { wind: [0.025, 500, 0.6, 0.08], birds: [2.2, 4.5], musicbox: [7, 11], munch: [5, 10], groove: 0.46 },
    ch4: { wind: [0.03, 480, 0.6, 0.08], musicbox: [5, 8.5], squeak: [4, 8], groove: 0.5 },
    ch5: { wind: [0.05, 400, 0.7, 0.07], cricket: [0.3, 0.6], owl: [14, 24], pad: 0.7, vinyl: 0.5, groove: 0.44 },
    legal: { wind: [0.04, 460, 0.7, 0.08], cricket: [0.4, 0.8], distant: [8, 15], groove: 0.42 },
    // ---- тёмная сторона плёнки ----
    'dark-home': { dark: { heart: [0.95, 1.3], whisper: [4, 9], drip: [3, 7], pad: 0.55 } },
    'dark-chapters': { dark: { heart: [1.4, 2.0], whisper: [5, 10], drip: [2, 5], pad: 0.45 } },
    'dark-ink': { dark: { heart: [1.1, 1.5], whisper: [6, 12], drip: [1.1, 2.6], pad: 0.55 } },
    'dark-night': { dark: { heart: [1.0, 1.4], whisper: [5, 9], drip: [2, 4], pad: 0.5 } },
    'dark-chitin': { dark: { heart: [0.85, 1.15], whisper: [5, 10], click: [0.6, 2.2], pad: 0.6 } },
    'dark-red': { dark: { heart: [1.3, 1.8], whisper: [3.5, 7], drip: [1.6, 3.2], pad: 0.42, hum: 1 } },
    'dark-gaze': { dark: { heart: [0.72, 0.95], whisper: [3, 6], click: [0.8, 2.2], pad: 0.62 } },
  };

  let darkLevel = 0;

  function startAmbient(name) {
    stopAmbient();
    const cfg = SCENES[name];
    if (!cfg || !ctx) { amb = null; return; }
    const root = ctx.createGain(); root.gain.value = 0.0001; root.connect(ambBus);
    const t0 = ctx.currentTime;
    root.gain.linearRampToValueAtTime(1, t0 + 1.4);
    const stops = [];
    const timers = [];
    let alive = true;
    const every = (min, max, fn) => {
      let h = null;
      const run = () => {
        if (!alive) return;
        try { fn(); } catch (e) {}
        h = setTimeout(run, rnd(min, max) * 1000);
        timers.push(h);
      };
      h = setTimeout(run, rnd(min, max) * 1000 * 0.55);
      timers.push(h);
    };
    if (cfg.dark) {
      const dk = cfg.dark;
      stops.push(windLayer(root, 0.07, 140, 0.7, 0.05));
      stops.push(windLayer(root, 0.02, 2300, 2.2, 0.11));
      // диссонирующий низкий пэд (ля + си-бемоль + ми) с медленным биением
      const padGain = ctx.createGain(); padGain.gain.value = 0.0001; padGain.connect(root);
      padGain.gain.linearRampToValueAtTime(0.055 * (dk.pad || 0.5), t0 + 2.2);
      [55, 58.27, 82.41, 110.4].forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = i === 3 ? 'triangle' : 'sawtooth'; o.frequency.value = f;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220 + i * 34; lp.Q.value = 3;
        const g = ctx.createGain(); g.gain.value = 0.26 - i * 0.03;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + i * 0.037; const lg = ctx.createGain(); lg.gain.value = 0.1; lfo.connect(lg); lg.connect(g.gain);
        o.connect(lp); lp.connect(g); g.connect(padGain); o.start(); lfo.start();
        stops.push(() => { try { o.stop(); lfo.stop(); } catch (e) {} });
      });
      if (dk.hum) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 100;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 200; bp.Q.value = 2;
        const g = ctx.createGain(); g.gain.value = 0.022; o.connect(bp); bp.connect(g); g.connect(root); o.start();
        stops.push(() => { try { o.stop(); } catch (e) {} });
      }
      // сердцебиение: с каждым уровнем темноты чаще и громче
      const lvl = Math.max(0, Math.min(4, darkLevel));
      const beatGain = 0.7 + 0.08 * lvl;
      const beatLoop = () => {
        if (!alive) return;
        tone({ type: 'sine', f0: 78, f1: 36, dur: 0.24, gain: 0.2 * beatGain, dest: root, rev: 0.25 });
        timers.push(setTimeout(() => { if (alive) tone({ type: 'sine', f0: 62, f1: 32, dur: 0.2, gain: 0.13 * beatGain, dest: root, rev: 0.2 }); }, 190));
        timers.push(setTimeout(beatLoop, (rnd(dk.heart[0], dk.heart[1]) * 1000) / (0.78 + 0.09 * lvl)));
      };
      timers.push(setTimeout(beatLoop, 900));
      if (dk.whisper) every(dk.whisper[0], dk.whisper[1], () => whisper({ dest: root }));
      if (dk.drip) every(dk.drip[0], dk.drip[1], () => dripSfx({ dest: root }));
      if (dk.click) every(dk.click[0], dk.click[1], () => {
        noiseBurst({ dur: 0.03, gain: 0.05, type: 'bandpass', f0: rnd(1800, 4200), q: 6, pan: rnd(-0.6, 0.6), dest: root, rev: 0.3 });
        timers.push(setTimeout(() => { if (alive) noiseBurst({ dur: 0.025, gain: 0.04, type: 'bandpass', f0: rnd(1500, 3800), q: 6, pan: rnd(-0.6, 0.6), dest: root, rev: 0.3 }); }, 70));
      });
      amb = {
        name,
        stop() {
          alive = false;
          timers.forEach(clearTimeout);
          try { const t = ctx.currentTime; root.gain.cancelScheduledValues(t); root.gain.setTargetAtTime(0.0001, t, 0.25); } catch (e) {}
          setTimeout(() => { stops.forEach((s) => { try { s(); } catch (e) {} }); try { root.disconnect(); } catch (e) {} }, 1200);
        },
      };
      return;
    }
    if (cfg.wind) stops.push(windLayer(root, cfg.wind[0], cfg.wind[1], cfg.wind[2], cfg.wind[3]));
    if (cfg.wind2) stops.push(windLayer(root, cfg.wind2[0], cfg.wind2[1], cfg.wind2[2], cfg.wind2[3]));
    if (cfg.vinyl) stops.push(vinyl(root, 0.05 * cfg.vinyl));
    if (cfg.groove) stops.push(groove(root, cfg.groove));
    if (cfg.pad) {
      // тёплый аккорд для сцен объятий
      const freqs = [174.6, 220, 261.6, 329.6];
      for (const f of freqs) {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620;
        const g = ctx.createGain(); g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(0.035 * cfg.pad, t0 + 1.5);
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11 + Math.random() * 0.08; const lg = ctx.createGain(); lg.gain.value = 0.012; lfo.connect(lg); lg.connect(g.gain);
        o.connect(lp); lp.connect(g); g.connect(root); o.start(); lfo.start();
        stops.push(() => { try { o.stop(); lfo.stop(); } catch (e) {} });
      }
    }
    if (cfg.cricket) {
      const [min, max] = cfg.cricket;
      // две «сверчковые» линии отдельно, чтобы звучало как хор
      const line = (freq, pan) => {
        const run = () => { if (!alive) return; if (Math.random() < 0.82) cricketBurst(freq, pan); timers.push(setTimeout(run, rnd(min, max) * 1000)); };
        timers.push(setTimeout(run, rnd(0.1, min * 1.5) * 1000));
      };
      line(4150, -0.55); line(4680, 0.5); line(3900, 0.15);
    }
    if (cfg.birds) every(cfg.birds[0], cfg.birds[1], () => chirp(root, rnd(-0.7, 0.7)));
    if (cfg.owl) every(cfg.owl[0], cfg.owl[1], () => owlHoot(root));
    if (cfg.distant) every(cfg.distant[0], cfg.distant[1], () => barkDistant({ gain: rnd(0.07, 0.13) }));
    if (cfg.dog) every(cfg.dog[0], cfg.dog[1], () => (Math.random() < 0.5 ? barkDouble({ base: rnd(230, 270), gain: 0.16, lp: 1500, pan: rnd(-0.4, 0.4) }) : barkPuppy({ gain: 0.14 })));
    if (cfg.bell) every(cfg.bell[0], cfg.bell[1], () => chime({ base: pick([784, 880, 988]), gain: 0.06 }));
    if (cfg.chime) every(cfg.chime[0], cfg.chime[1], () => chime({ base: 1047, gain: 0.05 }));
    if (cfg.musicbox) every(cfg.musicbox[0], cfg.musicbox[1], () => { musicBox({ gain: 0.05 + Math.random() * 0.02 }); });
    if (cfg.squeak) every(cfg.squeak[0], cfg.squeak[1], () => squeak({ gain: 0.055, pan: rnd(-0.4, 0.4) }));
    if (cfg.munch) every(cfg.munch[0], cfg.munch[1], () => munch());

    amb = {
      name,
      stop() {
        alive = false;
        timers.forEach(clearTimeout);
        try { const t = ctx.currentTime; root.gain.cancelScheduledValues(t); root.gain.setTargetAtTime(0.0001, t, 0.25); } catch (e) {}
        setTimeout(() => { stops.forEach((s) => { try { s(); } catch (e) {} }); try { root.disconnect(); } catch (e) {} }, 1200);
      },
    };
  }

  function stopAmbient() {
    if (amb) { const a = amb; amb = null; try { a.stop(); } catch (e) {} }
  }

  // ---------- ПЕСНЯ (аудиофайл, например «Пончик») ----------
  function restoreAmbLevel() {
    if (!ctx) return;
    try { const t = ctx.currentTime; ambBus.gain.cancelScheduledValues(t); ambBus.gain.setTargetAtTime(AMB_VOL, t, 0.5); } catch (e) {}
  }
  function playSong(url, onEnd) {
    if (!ensure() || !on) return false;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    stopSong();
    songEndCb = typeof onEnd === 'function' ? onEnd : null;
    let a;
    try { a = new Audio(url); } catch (e) { songEndCb = null; return false; }
    a.preload = 'auto';
    song = a;
    const finish = (ok) => {
      if (song !== a) return;
      song = null;
      restoreAmbLevel();
      const cb = songEndCb; songEndCb = null;
      if (cb) cb(ok);
    };
    a.addEventListener('ended', () => finish(true));
    a.addEventListener('error', () => finish(false));
    // на время песни приглушаем эмбиент, эффекты (sfxBus) остаются слышны
    try { const t = ctx.currentTime; ambBus.gain.cancelScheduledValues(t); ambBus.gain.setTargetAtTime(0.0001, t, 0.08); } catch (e) {}
    const p = a.play();
    if (p && p.catch) p.catch(() => finish(false));
    return true;
  }
  function stopSong() {
    songEndCb = null;
    if (song) {
      const a = song; song = null;
      try { a.pause(); a.currentTime = 0; } catch (e) {}
    }
    restoreAmbLevel();
  }

  // ---------- ПУБЛИЧНОЕ API ----------
  function unlock() {
    if (!ensure()) return false;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  function setScene(name) {
    scene = name || 'none';
    if (!ctx || !on) return;
    startAmbient(scene);
  }
  function refreshAmbient() {
    if (!ctx) return;
    if (on) { if (!amb && scene !== 'none') startAmbient(scene); }
    else stopAmbient();
  }
  function play(name, opt) {
    if (!on || !ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const fn = SFX[name];
    if (fn) { try { fn(opt || {}); } catch (e) {} }
  }
  function toggle() {
    on = !on;
    setStored();
    if (on) { unlock(); } else { stopSong(); }
    if (ensure()) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(on ? MASTER_VOL : 0, t, 0.06);
      refreshAmbient();
    }
    return on;
  }
  function setOn(v) {
    if (!!v === on) return on;
    return toggle();
  }

  // ---------- ОСТАНОВКА ЗВУКА ПРИ УХОДЕ СО СТРАНИЦЫ ----------
  // Гасим песню, эмбиент и приостанавливаем AudioContext, когда вкладку закрывают
  // или уходят на другой адрес. Иначе в некоторых браузерах фоновая страница ещё
  // какое-то время живёт и звук продолжает играть, будто сайт всё ещё открыт.
  let hiddenStopped = false;
  function stopEverything() {
    stopSong();
    stopAmbient();
    if (ctx) { try { if (ctx.state === 'running') ctx.suspend(); } catch (e) {} }
  }
  function onPageHide() {
    hiddenStopped = true;
    stopEverything();
  }
  // если страница вернулась из bfcache (кнопка «назад») — включаем звук обратно
  function onPageShowBack() {
    if (!hiddenStopped) return;
    hiddenStopped = false;
    if (ctx && on) {
      try { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch (e) {}
      refreshAmbient();
    }
  }
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('beforeunload', onPageHide);
  window.addEventListener('pageshow', (e) => { if (e.persisted) onPageShowBack(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && hiddenStopped) onPageShowBack(); });

  window.Sound = {
    unlock, setScene, play, toggle, setOn, isOn: readOn, playSong, stopSong, stopEverything,
    setDarkLevel(v) { darkLevel = Math.max(0, Math.min(4, v | 0)); },
    get ctx() { return ctx; },
    get scene() { return scene; },
    get hasAmbient() { return !!amb; },
    get songPlaying() { return !!song; },
    _sfx: SFX,
  };
})();
