// ─────────────────────────────────────────────────────────────
// ÁUDIO — 100% sintetizado via Web Audio API (sem arquivos externos):
// tiros, recargas, passos, growls, chefe, ambiente, trilha dinâmica.
// ─────────────────────────────────────────────────────────────
import { clamp, rand } from './utils.js';

export class AudioEngine {
  constructor() {
    this.ctx = null; this.master = null; this.buses = {};
    this.volume = 0.8; this.enabled = true;
    this.noiseBuf = null; this.ambientStarted = false;
    this.intensity = 0; this.musicTimer = 1.0; this.musicBeat = 0;
    this.heartTimer = 0; this.ambientTimer = 4;
    this.stepSide = 0; this.lowHealth = 1;
    this._musicScale = [0, 3, 5, 7, 10, 12, 15, 14];
  }

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 22; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
      this.master.connect(comp); comp.connect(ctx.destination);
      for (const [name, gain] of [['sfx', 0.9], ['music', 0.42], ['ambient', 0.55], ['ui', 0.7]]) {
        const g = ctx.createGain(); g.gain.value = gain; g.connect(this.master); this.buses[name] = g;
      }
      // delay para trilha
      this.delay = ctx.createDelay(1.0);
      this.delay.delayTime.value = 0.34;
      const fb = ctx.createGain(); fb.gain.value = 0.36;
      const wet = ctx.createGain(); wet.gain.value = 0.32;
      this.delay.connect(fb); fb.connect(this.delay); this.delay.connect(wet); wet.connect(this.buses.music);
      // buffer de ruído branco
      const len = ctx.sampleRate * 2;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.startAmbience();
    } catch (e) { console.warn('Audio indisponível:', e); this.ctx = null; }
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  setIntensity(level) {
    this.intensity = level;
    const g = this.buses.music;
    if (g) g.gain.setTargetAtTime(level >= 2 ? 0.58 : 0.42, this.ctx.currentTime, 0.8);
  }

  _now() { return this.ctx.currentTime; }

  _env(gain, t, a, d, peak = 1, sustain = 0) {
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + a + d + sustain);
  }

  // Ruído filtrado com envelope
  noise(opts = {}) {
    if (!this.ctx || !this.enabled) return;
    const { dur = 0.15, type = 'lowpass', freq = 1200, q = 0.8, gain = 0.5, attack = 0.003, bus = 'sfx', pan = 0, rate = 1, when = 0, sweepTo = null } = opts;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t + dur);
    const g = ctx.createGain(); this._env(g, t, attack, dur, gain);
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    src.connect(f); f.connect(g); g.connect(p); p.connect(this.buses[bus]);
    src.start(t, Math.random() * 1.5); src.stop(t + attack + dur + 0.05);
    src.onended = () => { try { p.disconnect(); } catch {} };
  }

  // Oscilador com envelope e sweep de frequência
  tone(opts = {}) {
    if (!this.ctx || !this.enabled) return;
    const { type = 'sine', f0 = 220, f1 = f0, dur = 0.2, gain = 0.3, attack = 0.004, bus = 'sfx', pan = 0, when = 0, filter = null, detune = 0, send = 0 } = opts;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.detune.value = detune;
    const g = ctx.createGain(); this._env(g, t, attack, dur, gain);
    let node = o;
    if (filter) {
      const fl = ctx.createBiquadFilter(); fl.type = filter.type || 'lowpass'; fl.frequency.setValueAtTime(filter.freq || 800, t); fl.Q.value = filter.q ?? 1;
      o.connect(fl); node = fl;
    }
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    node.connect(g); g.connect(p); p.connect(this.buses[bus]);
    if (send > 0) { const sg = ctx.createGain(); sg.gain.value = send; g.connect(sg); sg.connect(p === null ? this.buses[bus] : this.delay); }
    o.start(t); o.stop(t + attack + dur + 0.08);
    o.onended = () => { try { p.disconnect(); } catch {} };
  }

  // ── ARMAS ────────────────────────────────────────────────
  shot(id = 'pistol') {
    if (!this.ctx || !this.enabled) return;
    const t = this._now();
    if (id === 'pistol') {
      this.noise({ dur: 0.11, type: 'bandpass', freq: 1700, q: 0.6, gain: 0.62, attack: 0.001 });
      this.noise({ dur: 0.2, type: 'lowpass', freq: 700, sweepTo: 180, gain: 0.22, when: 0.015 });
      this.tone({ type: 'sine', f0: 190, f1: 52, dur: 0.13, gain: 0.7 });
      this.tone({ type: 'square', f0: 95, f1: 40, dur: 0.06, gain: 0.16, filter: { type: 'lowpass', freq: 380 } });
    } else if (id === 'shotgun') {
      this.noise({ dur: 0.3, type: 'lowpass', freq: 2600, sweepTo: 260, gain: 0.95, attack: 0.001 });
      this.noise({ dur: 0.5, type: 'bandpass', freq: 480, q: 0.4, gain: 0.28, when: 0.02 });
      this.tone({ type: 'sine', f0: 125, f1: 34, dur: 0.26, gain: 0.95 });
      this.tone({ type: 'sawtooth', f0: 70, f1: 28, dur: 0.12, gain: 0.3, filter: { type: 'lowpass', freq: 260 } });
    } else if (id === 'smg') {
      this.noise({ dur: 0.065, type: 'bandpass', freq: 2300, q: 0.7, gain: 0.42, attack: 0.001 });
      this.tone({ type: 'sine', f0: 210, f1: 74, dur: 0.06, gain: 0.38 });
      this.tone({ type: 'square', f0: 120, f1: 55, dur: 0.035, gain: 0.1, filter: { type: 'lowpass', freq: 600 } });
    } else if (id === 'rifle') {
      this.noise({ dur: 0.24, type: 'highpass', freq: 680, gain: 0.85, attack: 0.001 });
      this.noise({ dur: 0.55, type: 'lowpass', freq: 1500, sweepTo: 160, gain: 0.5, when: 0.03 });
      this.tone({ type: 'sine', f0: 155, f1: 36, dur: 0.28, gain: 0.95 });
      this.tone({ type: 'sawtooth', f0: 88, f1: 32, dur: 0.13, gain: 0.25, filter: { type: 'lowpass', freq: 350 } });
      this.noise({ dur: 0.6, type: 'bandpass', freq: 700, q: 0.5, gain: 0.07, when: 0.16, bus: 'sfx' });
    }
  }

  dryFire() { this.tone({ type: 'square', f0: 900, f1: 420, dur: 0.035, gain: 0.14, filter: { type: 'highpass', freq: 500 } }); this.noise({ dur: 0.04, type: 'highpass', freq: 3000, gain: 0.11 }); }
  shellDrop() {
    const p = rand(-0.4, 0.4);
    for (let i = 0; i < 3; i++) this.tone({ type: 'triangle', f0: rand(1700, 2600), f1: rand(1100, 1600), dur: 0.07, gain: 0.08 * (1 - i * 0.25), when: 0.32 + i * rand(0.07, 0.14), pan: p });
  }
  reload(duration = 1.6) {
    if (!this.ctx) return;
    const d = duration;
    this.noise({ dur: 0.06, type: 'bandpass', freq: 1900, q: 2, gain: 0.25, when: 0.16 });
    this.tone({ type: 'square', f0: 260, f1: 140, dur: 0.06, gain: 0.12, when: 0.17, filter: { type: 'lowpass', freq: 900 } });
    this.noise({ dur: 0.08, type: 'bandpass', freq: 900, q: 1.5, gain: 0.22, when: d * 0.34 });
    this.tone({ type: 'triangle', f0: 420, f1: 210, dur: 0.08, gain: 0.13, when: d * 0.44 });
    this.noise({ dur: 0.07, type: 'bandpass', freq: 1500, q: 2, gain: 0.3, when: d * 0.68 });
    this.tone({ type: 'square', f0: 190, f1: 90, dur: 0.07, gain: 0.15, when: d * 0.7, filter: { type: 'lowpass', freq: 800 } });
    this.noise({ dur: 0.09, type: 'highpass', freq: 2400, gain: 0.24, when: d * 0.86 });
    this.tone({ type: 'triangle', f0: 700, f1: 300, dur: 0.06, gain: 0.1, when: d * 0.88 });
  }
  equip() { this.noise({ dur: 0.1, type: 'bandpass', freq: 1100, q: 1, gain: 0.2 }); this.tone({ type: 'triangle', f0: 330, f1: 180, dur: 0.1, gain: 0.1, when: 0.07 }); }

  // ── JOGADOR ──────────────────────────────────────────────
  footstep(run = false, crouch = false) {
    if (!this.ctx || !this.enabled) return;
    this.stepSide = 1 - this.stepSide;
    const pan = this.stepSide ? 0.12 : -0.12;
    const g = crouch ? 0.07 : run ? 0.24 : 0.15;
    const f = rand(280, 420) * (run ? 1.15 : 1);
    this.noise({ dur: crouch ? 0.05 : run ? 0.095 : 0.075, type: 'lowpass', freq: f, sweepTo: f * 0.4, gain: g, pan, rate: rand(0.8, 1.15) });
    this.tone({ type: 'sine', f0: f * 0.42, f1: f * 0.25, dur: 0.065, gain: g * 1.4, pan });
    if (!crouch) this.noise({ dur: 0.04, type: 'highpass', freq: 2400, gain: g * 0.25, when: 0.012, pan });
  }
  jump() { this.noise({ dur: 0.14, type: 'bandpass', freq: 500, q: 0.8, gain: 0.15, sweepTo: 900 }); this.tone({ type: 'sine', f0: 120, f1: 75, dur: 0.16, gain: 0.16 }); }
  land(hard = false) {
    this.noise({ dur: 0.16, type: 'lowpass', freq: hard ? 420 : 650, gain: hard ? 0.36 : 0.22 });
    this.tone({ type: 'sine', f0: hard ? 95 : 120, f1: 42, dur: 0.2, gain: hard ? 0.45 : 0.25 });
  }
  hurt(amount = 10) {
    this.noise({ dur: 0.18, type: 'lowpass', freq: 520, gain: 0.5 });
    this.tone({ type: 'sine', f0: 95, f1: 40, dur: 0.25, gain: 0.5 });
    this.tone({ type: 'sawtooth', f0: rand(150, 190), f1: 80, dur: 0.16, gain: 0.12, filter: { type: 'lowpass', freq: 500 } });
    this.tone({ type: 'sine', f0: 3300, f1: 2800, dur: 0.45, gain: clamp(0.02 + amount * 0.0015, 0, 0.06) });
  }
  heal() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ type: 'sine', f0: f, f1: f, dur: 0.22, gain: 0.12, when: i * 0.075, bus: 'ui' }));
  }
  pickup() {
    this.tone({ type: 'triangle', f0: 620, f1: 930, dur: 0.09, gain: 0.16, bus: 'ui' });
    this.tone({ type: 'sine', f0: 1240, f1: 1500, dur: 0.12, gain: 0.09, when: 0.07, bus: 'ui' });
    this.noise({ dur: 0.06, type: 'bandpass', freq: 1700, q: 2, gain: 0.12, when: 0.02 });
  }
  uiClick() { this.tone({ type: 'triangle', f0: 480, f1: 620, dur: 0.05, gain: 0.12, bus: 'ui' }); }
  uiHover() { this.tone({ type: 'sine', f0: 760, f1: 800, dur: 0.025, gain: 0.035, bus: 'ui' }); }
  objective() {
    this.tone({ type: 'sine', f0: 392, dur: 0.35, gain: 0.14, bus: 'ui', send: 0.5 });
    this.tone({ type: 'sine', f0: 587, dur: 0.5, gain: 0.11, bus: 'ui', when: 0.14, send: 0.5 });
    this.noise({ dur: 0.2, type: 'bandpass', freq: 1400, q: 0.7, gain: 0.08, when: 0.0, bus: 'ui' });
  }
  radio() { this.noise({ dur: 0.14, type: 'bandpass', freq: 1900, q: 2.5, gain: 0.14, bus: 'ui' }); this.tone({ type: 'square', f0: 880, f1: 880, dur: 0.05, gain: 0.035, bus: 'ui', when: 0.13 }); this.tone({ type: 'square', f0: 1100, f1: 1100, dur: 0.045, gain: 0.035, bus: 'ui', when: 0.2 }); }
  speechBlip(speaker = 'ELENA') {
    const base = speaker === 'KAI' ? 150 : 260;
    this.tone({ type: 'triangle', f0: base * rand(0.9, 1.15), f1: base * rand(0.8, 1.05), dur: 0.045, gain: 0.035, bus: 'ui' });
  }

  // ── ZUMBIS ───────────────────────────────────────────────
  _panFor(pan) { return clamp(pan, -1, 1); }
  zombieGrowl(kind = 'walker', dist = 8, pan = 0) {
    if (!this.ctx || !this.enabled) return;
    const vol = clamp(1 - dist / 26, 0, 1) ** 1.5 * 0.55;
    if (vol < 0.01) return;
    if (this._growlCooldown > 0) return;
    this._growlCooldown = 0.25;
    const base = kind === 'runner' ? rand(150, 210) : kind === 'brute' ? rand(62, 88) : rand(78, 112);
    const dur = kind === 'runner' ? rand(0.22, 0.4) : rand(0.45, 0.85);
    const p = this._panFor(pan);
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * rand(0.62, 0.82), t + dur);
    const lfo = ctx.createOscillator(); lfo.frequency.value = rand(18, 32); const lg = ctx.createGain(); lg.gain.value = base * 0.12; lfo.connect(lg); lg.connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(rand(380, 650), t); f.Q.value = 2.2;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.45, t + 0.06); g.gain.setValueAtTime(vol * 0.4, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const sp = ctx.createStereoPanner(); sp.pan.value = p;
    o.connect(f); f.connect(g); g.connect(sp); sp.connect(this.buses.sfx);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    this.noise({ dur: dur * 0.8, type: 'bandpass', freq: rand(420, 900), q: 1.2, gain: vol * 0.25, pan: p });
  }
  zombieAttack(kind = 'walker', pan = 0) {
    const base = kind === 'runner' ? 300 : kind === 'brute' ? 75 : 135;
    this.tone({ type: 'sawtooth', f0: base * 1.3, f1: base * 0.7, dur: 0.3, gain: 0.15, pan, filter: { type: 'bandpass', freq: 720, q: 1.8 } });
    this.noise({ dur: 0.22, type: 'bandpass', freq: 1100, q: 0.8, gain: 0.1, pan, sweepTo: 400 });
  }
  zombieDeath(kind = 'walker', pan = 0) {
    const base = kind === 'brute' ? 68 : kind === 'runner' ? 180 : 105;
    this.tone({ type: 'sawtooth', f0: base, f1: base * 0.45, dur: 0.55, gain: 0.16, pan, filter: { type: 'lowpass', freq: 650, q: 2 } });
    this.noise({ dur: 0.28, type: 'lowpass', freq: 480, gain: 0.2, pan, sweepTo: 180 });
  }
  fleshHit(head = false) {
    this.noise({ dur: head ? 0.11 : 0.08, type: 'bandpass', freq: head ? 900 : 620, q: 1.1, gain: 0.32, sweepTo: 260 });
    this.tone({ type: 'sine', f0: head ? 130 : 100, f1: 55, dur: 0.09, gain: 0.22 });
    if (head) this.tone({ type: 'triangle', f0: 1600, f1: 900, dur: 0.06, gain: 0.07 });
  }
  hitmarker(head = false) {
    this.tone({ type: 'square', f0: head ? 1350 : 980, f1: head ? 1150 : 820, dur: 0.035, gain: head ? 0.09 : 0.06, bus: 'ui' });
  }
  bossRoar() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    for (const [base, gain, dur] of [[52, 0.5, 1.7], [78, 0.3, 1.5], [104, 0.16, 1.2]]) {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(base * 1.15, t); o.frequency.linearRampToValueAtTime(base * 0.72, t + dur);
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 24; const lg = this.ctx.createGain(); lg.gain.value = base * 0.1; lfo.connect(lg); lg.connect(o.frequency);
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(750, t); f.frequency.linearRampToValueAtTime(280, t + dur); f.Q.value = 3;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.12); g.gain.setValueAtTime(gain * 0.85, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(this.buses.sfx); o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    }
    this.noise({ dur: 1.5, type: 'bandpass', freq: 380, q: 0.7, gain: 0.35, sweepTo: 180 });
    this.noise({ dur: 0.4, type: 'highpass', freq: 1800, gain: 0.14, when: 0.05 });
  }
  bossSlam(dist = 8) {
    const v = clamp(1 - dist / 40, 0.1, 1);
    this.tone({ type: 'sine', f0: 82, f1: 26, dur: 0.8, gain: 0.95 * v });
    this.noise({ dur: 0.7, type: 'lowpass', freq: 900, sweepTo: 95, gain: 0.75 * v });
    this.noise({ dur: 1.1, type: 'bandpass', freq: 240, q: 0.5, gain: 0.28 * v, when: 0.06 });
  }
  explosion() {
    this.noise({ dur: 1.0, type: 'lowpass', freq: 1600, sweepTo: 70, gain: 0.9 });
    this.tone({ type: 'sine', f0: 90, f1: 24, dur: 0.9, gain: 0.9 });
  }

  // ── AMBIENTE E TRILHA ────────────────────────────────────
  startAmbience() {
    if (this.ambientStarted || !this.ctx) return;
    this.ambientStarted = true;
    const ctx = this.ctx;
    // vento
    const wind = ctx.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 380; wf.Q.value = 0.55;
    const wg = ctx.createGain(); wg.gain.value = 0.08;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lfg = ctx.createGain(); lfg.gain.value = 0.045; lfo.connect(lfg); lfg.connect(wg.gain);
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.045; const lg2 = ctx.createGain(); lg2.gain.value = 190; lfo2.connect(lg2); lg2.connect(wf.frequency);
    wind.connect(wf); wf.connect(wg); wg.connect(this.buses.ambient);
    wind.start(); lfo.start(); lfo2.start();
    // drone grave
    for (const [freq, gain, type] of [[41.2, 0.09, 'sine'], [61.7, 0.045, 'triangle'], [82.4, 0.04, 'sine'], [123.5, 0.012, 'sawtooth']]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = type === 'sawtooth' ? 260 : 160;
      const g = ctx.createGain(); g.gain.value = gain;
      const dr = ctx.createOscillator(); dr.frequency.value = rand(0.05, 0.12); const dg = ctx.createGain(); dg.gain.value = gain * 0.35; dr.connect(dg); dg.connect(g.gain);
      o.connect(f); f.connect(g); g.connect(this.buses.ambient); o.start(); dr.start();
    }
    // pad distante (acorde de Ré menor)
    for (const freq of [146.8, 174.6, 220.0, 261.6]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq; o.detune.value = rand(-8, 8);
      const g = ctx.createGain(); g.gain.value = 0.016;
      const l = ctx.createOscillator(); l.frequency.value = rand(0.03, 0.08); const lg = ctx.createGain(); lg.gain.value = 0.012; l.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(this.buses.ambient); g.connect(this.delay); o.start(); l.start();
    }
  }

  _musicTick() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const beat = this.musicBeat++;
    const inten = this.intensity;
    const bpm = inten >= 2 ? 104 : inten >= 1 ? 82 : 64;
    const interval = 60 / bpm;
    // baixo
    const roots = inten >= 2 ? [36.7, 36.7, 43.65, 41.2] : [36.7, 43.65, 49.0, 41.2];
    const root = roots[Math.floor(beat / 4) % roots.length];
    this.tone({ type: 'triangle', f0: root, f1: root, dur: 0.55, gain: inten >= 2 ? 0.3 : 0.2, bus: 'music', send: 0.25, when: 0.01 });
    this.tone({ type: 'sine', f0: root * 2, f1: root * 2, dur: 0.35, gain: 0.09, bus: 'music', when: 0.01 });
    // arpejo
    const scale = this._musicScale;
    if (beat % 2 === 0 || inten >= 2) {
      const note = root * 4 * Math.pow(2, scale[(beat * 3 + (inten >= 2 ? 2 : 0)) % scale.length] / 12);
      this.tone({ type: 'triangle', f0: note, f1: note, dur: 0.32, gain: inten >= 2 ? 0.085 : 0.065, bus: 'music', send: 0.75 });
    }
    if (inten >= 2 && beat % 2 === 1) {
      // percussão de tensão
      this.noise({ dur: 0.08, type: 'highpass', freq: 5200, gain: 0.09, bus: 'music' });
      this.tone({ type: 'sine', f0: 68, f1: 38, dur: 0.2, gain: 0.34, bus: 'music', when: interval * 0.0 });
    }
    if (inten >= 1 && beat % 4 === 0) {
      // nappe de cordas
      for (const iv of [0, 3, 7]) this.tone({ type: 'sawtooth', f0: root * 2 * Math.pow(2, iv / 12), f1: root * 2 * Math.pow(2, iv / 12), dur: interval * 3.6, gain: 0.018, attack: 0.5, bus: 'music', filter: { type: 'lowpass', freq: 720 } });
    }
  }

  update(dt, state = {}) {
    if (!this.ctx) return;
    this._growlCooldown = Math.max(0, (this._growlCooldown || 0) - dt);
    // trilha
    const bpm = this.intensity >= 2 ? 104 : this.intensity >= 1 ? 82 : 64;
    this.musicTimer -= dt;
    if (this.musicTimer <= 0) { this.musicTimer = 60 / bpm; this._musicTick(); }
    // batimento cardíaco com vida baixa
    const healthFrac = state.health ?? 1;
    this.heartTimer -= dt;
    if (healthFrac < 0.42 && state.playing) {
      if (this.heartTimer <= 0) {
        this.tone({ type: 'sine', f0: 62, f1: 42, dur: 0.13, gain: 0.34, bus: 'sfx' });
        this.tone({ type: 'sine', f0: 54, f1: 38, dur: 0.12, gain: 0.24, bus: 'sfx', when: 0.17 });
        this.heartTimer = 0.55 + healthFrac * 1.3;
      }
    } else this.heartTimer = 0.2;
    // eventos ambientes aleatórios
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = rand(5, 11);
      const r = Math.random();
      if (r < 0.45) { // trovão distante
        this.noise({ dur: 2.2, type: 'lowpass', freq: 130, sweepTo: 60, gain: 0.22, bus: 'ambient', attack: 0.25 });
      } else if (r < 0.75) { // metal rangendo
        this.tone({ type: 'sawtooth', f0: rand(290, 420), f1: rand(160, 230), dur: 1.3, gain: 0.035, bus: 'ambient', filter: { type: 'bandpass', freq: 820, q: 9 }, attack: 0.2, pan: rand(-0.8, 0.8) });
      } else { // corvo / estática
        this.tone({ type: 'square', f0: 1800, f1: 1200, dur: 0.05, gain: 0.03, when: 0.02, bus: 'ambient', pan: rand(-0.7, 0.7) });
      }
    }
  }
}
