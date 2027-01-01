// ─────────────────────────────────────────────────────────────
// Máquinas de estado: FSM genérica + state machine de animação
// com crossfade, camadas mascaradas, blend trees e additivos.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { clamp } from './utils.js';

export class StateMachine {
  constructor(owner = null) {
    this.owner = owner;
    this.states = new Map();
    this.current = null;
    this.previous = null;
    this.timeInState = 0;
    this.onEnter = null; this.onExit = null;
  }
  add(name, handlers = {}) { this.states.set(name, handlers); return this; }
  set(name, payload) {
    if (!this.states.has(name)) throw new Error(`Estado inexistente: ${name}`);
    const cur = this.states.get(this.current);
    if (cur?.exit) cur.exit(this.owner, name);
    this.previous = this.current;
    this.current = name;
    this.timeInState = 0;
    const next = this.states.get(name);
    if (next?.enter) next.enter(this.owner, payload, this.previous);
    return this;
  }
  is(name) { return this.current === name; }
  update(dt) {
    const s = this.states.get(this.current);
    this.timeInState += dt;
    if (s?.update) s.update(this.owner, dt, this.timeInState);
  }
}

// ── Filtro de máscara por ossos ─────────────────────────────
export function maskClip(clip, allowed) {
  const tracks = clip.tracks.filter(t => {
    const dot = t.name.lastIndexOf('.');
    const bone = t.name.slice(0, dot);
    return allowed.has(bone) || allowed.has('*');
  });
  if (!tracks.length) return null;
  const c = new THREE.AnimationClip(clip.name, clip.duration, tracks.map(t => t.clone()));
  c.blendMode = clip.blendMode;
  if (clip.userData) c.userData = { ...clip.userData };
  return c;
}

// ─────────────────────────────────────────────────────────────
// AnimationLayer: um AnimationMixer dirigido por clipes.
//   • play(name/fade): crossfade entre estados em loop
//   • playOneShot: ação única, retorna ao loop ao terminar
//   • blend1D / blendWeights: blend tree de locomoção
//   • additive: camada aditiva (respiração, tremor, recuo)
// ─────────────────────────────────────────────────────────────
export class AnimationLayer {
  constructor(root, clips, options = {}) {
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = clips;                 // Map nome → AnimationClip já mascarado
    this.actions = new Map();
    this.current = null;                // ação de loop atual
    this.currentName = null;
    this.oneShot = null;
    this.oneShotName = null;
    this.oneShotCallback = null;
    this.blend = null;                  // { entries:[{name,action,weight}], timeScale }
    this.additives = new Map();
    this.fade = options.fade ?? 0.22;
    this.weight = options.weight ?? 1;
    this._onFinished = (e) => {
      if (this.oneShot && e.action === this.oneShot) {
        const cb = this.oneShotCallback;
        this.oneShot = null; this.oneShotName = null; this.oneShotCallback = null;
        cb?.();
      }
    };
    this.mixer.addEventListener('finished', this._onFinished);
  }

  _clip(name) { return this.clips.get(name) || null; }

  _action(name, additive = false) {
    const key = (additive ? 'add:' : '') + name;
    if (this.actions.has(key)) return this.actions.get(key);
    const clip = this._clip(name);
    if (!clip) return null;
    const a = additive ? this.mixer.clipAction(clip, this.root, THREE.AdditiveAnimationBlendMode) : this.mixer.clipAction(clip);
    a.enabled = true;
    this.actions.set(key, a);
    return a;
  }

  has(name) { return this.clips.has(name); }

  // Toca um clipe em loop com crossfade suave a partir do estado atual
  play(name, fade = this.fade, opts = {}) {
    const action = this._action(name);
    if (!action) return null;
    if (this.current === action && !opts.restart) { action.timeScale = opts.timeScale ?? action.timeScale; return action; }
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    action.timeScale = opts.timeScale ?? 1;
    action.setEffectiveTimeScale(action.timeScale);
    action.enabled = true;
    action.paused = false;
    if (opts.sync && this.current) action.time = this.current.time % action.getClip().duration;
    action.setEffectiveWeight(opts.weight ?? this.weight);
    action.fadeIn(fade).play();
    if (this.current && this.current !== action) {
      this.current.fadeOut(fade);
      if (opts.warp) this.current.warp(1 / Math.max(0.2, opts.warp), 1 / Math.max(0.2, opts.warp));
    }
    if (this.blend) { this._clearBlend(fade); }
    this.current = action; this.currentName = name;
    return action;
  }

  // Ação única (ataque, dano, recarga...). Chama onDone ao terminar.
  playOneShot(name, opts = {}) {
    const action = this._action(name);
    if (!action) { opts.onDone?.(); return null; }
    const fadeIn = opts.fadeIn ?? 0.12;
    const fadeOut = opts.fadeOut ?? 0.2;
    if (this.oneShot) { this.oneShot.fadeOut(Math.min(fadeIn, 0.1)); }
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = opts.timeScale ?? 1;
    action.setEffectiveTimeScale(action.timeScale);
    action.enabled = true;
    action.setEffectiveWeight(opts.weight ?? this.weight);
    action.fadeIn(fadeIn).play();
    if (this.current && opts.dimBase !== false) {
      // reduz o loop atual durante o one-shot
      const base = this.current;
      base.setEffectiveWeight(0.25 * this.weight);
      action._restoreBase = () => base.setEffectiveWeight(this.weight);
    }
    if (opts.returnTo) {
      // Ao finalizar, faz crossfade de volta para o loop escolhido
      const prevCb = opts.onDone;
      this.oneShotCallback = () => {
        if (opts.returnTo && this.clips.has(opts.returnTo)) this.play(opts.returnTo, fadeOut);
        else if (this.current) { this.current.setEffectiveWeight(this.weight); this.current.fadeIn(fadeOut); }
        prevCb?.();
      };
    } else {
      this.oneShotCallback = () => {
        if (this.current) {
          this.current.setEffectiveWeight(this.weight);
          this.current.fadeIn(fadeOut);
          this.current.enabled = true;
        }
        opts.onDone?.();
      };
    }
    this.oneShot = action; this.oneShotName = name;
    if (opts.replaceLoop) { if (this.current) this.current.fadeOut(fadeIn); this.current = null; this.currentName = null; }
    return action;
  }

  cancelOneShot(fade = 0.15) {
    if (!this.oneShot) return;
    this.oneShot.fadeOut(fade);
    this.oneShot = null; this.oneShotName = null; this.oneShotCallback = null;
    if (this.current) this.current.fadeIn(fade);
  }

  // ── Blend tree 1D/2D ──────────────────────────────────────
  // entries: [{ name, weight, timeScale? }]
  setBlend(entries, fade = 0.2) {
    const valid = entries.filter(e => e.weight > 0.0005 && this._clip(e.name));
    const total = valid.reduce((s, e) => s + e.weight, 0) || 1;
    if (!this.blend) {
      // sai do loop atual
      if (this.current) { this.current.fadeOut(fade); this.current = null; this.currentName = null; }
      this.blend = { entries: new Map() };
    }
    const nextKeys = new Set(valid.map(e => e.name));
    for (const [name, entry] of this.blend.entries) {
      if (!nextKeys.has(name)) {
        entry.action.fadeOut(fade);
        setTimeout(() => { if (!nextKeys.has(name) || !this.blend?.entries.has(name)) { entry.action.stop(); this.actions.delete('blend:' + name); } }, (fade + 0.1) * 1000);
        this.blend.entries.delete(name);
      }
    }
    // Sincroniza fase entre os ciclos de locomoção para não haver "patinação"
    let phase = null;
    for (const e of valid) {
      let entry = this.blend.entries.get(e.name);
      if (!entry) {
        const action = this._action(e.name);
        if (!action) continue;
        action.reset(); action.setLoop(THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = false; action.enabled = true; action.paused = false;
        action.setEffectiveWeight(1); action.play();
        entry = { action, weight: 0 }; this.blend.entries.set(e.name, entry);
        if (phase === null) phase = 0;
        else action.time = phase * action.getClip().duration;
      } else if (phase === null) {
        phase = (entry.action.time / Math.max(0.001, entry.action.getClip().duration)) % 1;
      }
      entry.targetWeight = (e.weight / total) * this.weight;
      entry.targetTimeScale = e.timeScale ?? 1;
    }
    this.blend._targets = valid.map(e => ({ name: e.name, weight: (e.weight / total), timeScale: e.timeScale ?? 1 }));
    return this.blend;
  }

  _clearBlend(fade = 0.15) {
    if (!this.blend) return;
    for (const [, entry] of this.blend.entries) entry.action.fadeOut(fade);
    this.blend = null;
  }

  // Override temporário de peso de um clipe do blend (ex.: agachar)
  setBlendTimeScale(scale) { if (this.blend) this.blend._ts = scale; }

  // ── Camada aditiva ────────────────────────────────────────
  playAdditive(name, weight = 0.5, fade = 0.3, loop = true) {
    const action = this._action(name, true);
    if (!action) return null;
    if (!action.isRunning()) {
      action.reset();
      action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      action.clampWhenFinished = !loop;
      action.setEffectiveWeight(weight);
      action.setEffectiveTimeScale(1);
      action.play();
      if (fade > 0) { action.setEffectiveWeight(0.0001); action.fadeIn(fade); action.setEffectiveWeight(weight); }
    }
    this.additives.set(name, { action, targetWeight: weight, loop, fade });
    return action;
  }

  setAdditiveWeight(name, weight, fade = 0.15) {
    let rec = this.additives.get(name);
    if (!rec) rec = this.playAdditive(name, Math.max(0.0001, weight), fade, true);
    if (!rec) return;
    rec.targetWeight = weight;
  }

  pulseAdditive(name, weight = 1, fadeIn = 0.03, fadeOut = 0.25, timeScale = 1) {
    const action = this._action(name, true);
    if (!action) return;
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = timeScale;
    action.setEffectiveTimeScale(timeScale);
    action.setEffectiveWeight(weight);
    action.fadeIn(fadeIn).play();
    this.additives.set(name + ':pulse', { action, targetWeight: 0, loop: false, fade: fadeOut, pulse: true });
  }

  stopAdditive(name, fade = 0.2) {
    const rec = this.additives.get(name);
    if (rec) { rec.action.fadeOut(fade); rec.targetWeight = 0; this.additives.delete(name); }
  }

  update(dt) {
    // Blend tree: interpola pesos e sincroniza fases
    if (this.blend) {
      const targets = this.blend._targets || [];
      const k = 1 - Math.exp(-10 * dt);
      for (const t of targets) {
        const entry = this.blend.entries.get(t.name);
        if (!entry) continue;
        entry.weight += ((t.weight * this.weight) - entry.weight) * k;
        entry.action.setEffectiveWeight(Math.max(0.0001, entry.weight));
        entry.action.setEffectiveTimeScale((t.timeScale ?? 1) * (this.blend._ts ?? 1));
      }
      // Sincroniza a fase do ciclo entre os clipes ativos
      let lead = null, leadW = 0;
      for (const entry of this.blend.entries.values()) if (entry.weight > leadW) { lead = entry; leadW = entry.weight; }
      if (lead) {
        const leadPhase = (lead.action.time / Math.max(0.01, lead.action.getClip().duration)) % 1;
        for (const [name, entry] of this.blend.entries) {
          if (entry === lead || entry.weight < 0.02) continue;
          const target = leadPhase * entry.action.getClip().duration;
          const d = target - entry.action.time;
          entry.action.time += d * Math.min(1, dt * 14);
        }
      }
    }
    // Additivos: interpola peso
    for (const [key, rec] of this.additives) {
      const k = 1 - Math.exp(-(rec.pulse ? 16 : 8) * dt);
      const cur = rec.action.getEffectiveWeight();
      const nw = cur + (rec.targetWeight - cur) * k;
      if (rec.targetWeight <= 0.0005 && nw < 0.01) {
        rec.action.fadeOut(rec.fade || 0.12);
        this.additives.delete(key);
      } else {
        rec.action.setEffectiveWeight(rec.pulse ? nw * (1 - clamp(rec.action.time / Math.max(0.01, rec.action.getClip().duration))) : nw);
        if (!rec.action.isRunning() && rec.targetWeight > 0.001) rec.action.play();
      }
    }
    this.mixer.update(dt);
  }

  dispose() {
    this.mixer.removeEventListener('finished', this._onFinished);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
  }
}

// ─────────────────────────────────────────────────────────────
// Blend tree 1D reutilizável: mapeia um parâmetro escalar
// para pesos entre clipes ancorados em pontos (thresholds).
// ─────────────────────────────────────────────────────────────
export function evaluateBlend1D(value, stops) {
  // stops: [{ name, at }] ordenados por 'at'
  if (!stops.length) return [];
  if (value <= stops[0].at) return [{ name: stops[0].name, weight: 1 }];
  const last = stops[stops.length - 1];
  if (value >= last.at) return [{ name: last.name, weight: 1 }];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    if (value >= a.at && value <= b.at) {
      const t = (value - a.at) / (b.at - a.at);
      return [{ name: a.name, weight: 1 - t }, { name: b.name, weight: t }];
    }
  }
  return [{ name: last.name, weight: 1 }];
}

// Blend tree 2D direcional (4 direções + diagonais combinadas por peso)
export function evaluateLocomotion2D(moveX, moveZ, speed, stopsByAngle) {
  // moveX: direita(+), moveZ: frente(+). Ângulo 0 = frente, +90° = direita.
  const len = Math.hypot(moveX, moveZ);
  if (len < 0.05) return [{ name: stopsByAngle.idle, weight: 1 }];
  const nx = moveX / len, nz = moveZ / len;
  const fwd = Math.max(0, nz), back = Math.max(0, -nz), right = Math.max(0, nx), left = Math.max(0, -nx);
  // Peso direcional: frente/trás puros usam clipes frontais; laterais puras usam strafe.
  const wF = Math.pow(fwd, 1.4), wB = Math.pow(back, 1.4), wR = Math.pow(right, 1.4), wL = Math.pow(left, 1.4);
  const sum = wF + wB + wR + wL || 1;
  const out = [];
  const add = (name, w) => { if (w > 0.001 && name) out.push({ name, weight: w / sum }); };
  add(stopsByAngle.forward, wF); add(stopsByAngle.back, wB);
  add(stopsByAngle.right, wR); add(stopsByAngle.left, wL);
  return out;
}
