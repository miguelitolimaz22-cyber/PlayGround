// Núcleo de geração de clipes: keyframes, amostragem e espelhamento
import * as THREE from 'three';
import { BONE_REST, BONE_NAMES } from '../rig.js';
import { TAU, clamp, lerp, easeInOut } from '../utils.js';
export { TAU };

const ZERO = [0, 0, 0];

// Interpola uma sequência de keys [{ t, pose }] com suavização
export function sampleKeys(t, keys, defaults = {}) {
  const n = keys.length;
  if (t <= keys[0].t) return { ...defaults, ...keys[0].pose };
  if (t >= keys[n - 1].t) return { ...defaults, ...keys[n - 1].pose };
  let i = 0;
  while (i < n - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const u0 = clamp((t - a.t) / Math.max(1e-5, b.t - a.t));
  const u = easeInOut(u0);
  const ap = { ...defaults, ...a.pose }, bp = { ...defaults, ...b.pose };
  const out = {};
  const channels = new Set([...Object.keys(ap), ...Object.keys(bp)]);
  for (const ch of channels) {
    const va = ap[ch] || ZERO, vb = bp[ch] || ZERO;
    out[ch] = [lerp(va[0], vb[0], u), lerp(va[1], vb[1], u), lerp(va[2], vb[2], u)];
  }
  return out;
}

// keys com tempos em segundos
export function tl(duration, keys, defaults = {}) {
  return (t) => sampleKeys(t, keys, defaults);
}

// Gera clip (quaternion + posição) a partir de uma função de pose
export function makeClip(name, duration, poseFn, opts = {}) {
  const fps = opts.fps || 30;
  const n = Math.max(2, Math.round(duration * fps));
  const samples = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * duration;
    samples.push(poseFn(t, duration));
  }
  const quatBones = new Set(), posBones = new Set();
  for (const s of samples) {
    for (const ch of Object.keys(s)) {
      if (ch.endsWith('@pos')) posBones.add(ch.slice(0, -4));
      else if (BONE_REST[ch]) quatBones.add(ch);
    }
  }
  const tracks = [];
  const times = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) times[i] = (i / n) * duration;
  const e = new THREE.Euler(), q = new THREE.Quaternion();
  for (const bone of quatBones) {
    const values = new Float32Array((n + 1) * 4);
    for (let i = 0; i <= n; i++) {
      const r = samples[i][bone] || ZERO;
      e.set(r[0], r[1], r[2], 'XYZ'); q.setFromEuler(e);
      values[i * 4] = q.x; values[i * 4 + 1] = q.y; values[i * 4 + 2] = q.z; values[i * 4 + 3] = q.w;
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values));
  }
  for (const bone of posBones) {
    // BONE_REST armazena THREE.Vector3 (não arrays): normaliza para [x, y, z]
    const restRaw = BONE_REST[bone];
    const rest = Array.isArray(restRaw) ? restRaw : (restRaw ? [restRaw.x, restRaw.y, restRaw.z] : ZERO);
    const values = new Float32Array((n + 1) * 3);
    for (let i = 0; i <= n; i++) {
      const p = samples[i][bone + '@pos'] || ZERO;
      values[i * 3] = rest[0] + p[0]; values[i * 3 + 1] = rest[1] + p[1]; values[i * 3 + 2] = rest[2] + p[2];
    }
    tracks.push(new THREE.VectorKeyframeTrack(`${bone}.position`, times, values));
  }
  const clip = new THREE.AnimationClip(name, duration, tracks);
  clip.userData = { loop: opts.loop !== false, fps, ...(opts.userData || {}) };
  return clip;
}

// Espelha uma pose (troca L↔R, nega Y/Z e X de posição)
export function mirrorPose(pose) {
  const out = {};
  for (const [ch, val] of Object.entries(pose)) {
    if (ch.endsWith('@pos')) {
      const b = ch.slice(0, -4);
      out[b + '@pos'] = [-val[0], val[1], val[2]];
    } else {
      let nb = ch;
      if (ch.endsWith('L')) nb = ch.slice(0, -1) + 'R';
      else if (ch.endsWith('R')) nb = ch.slice(0, -1) + 'L';
      // canais @pos tratados acima; bones terminados em L/R
      out[nb] = [val[0], -val[1], -val[2]];
    }
  }
  return out;
}

export function mirrorFn(fn) { return (t, d) => mirrorPose(fn(t, d)); }

export function smoothKeys(t, steps) { return 0; }

// Helpers de pose
export const pos = (x, y, z) => [x, y, z];
export const wave = (t, d, n = 1, phase = 0) => Math.sin((t / d) * TAU * n + phase);
export const powmax = (v, p = 1.2) => Math.pow(Math.max(0, v), p);
