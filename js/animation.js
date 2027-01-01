// ─────────────────────────────────────────────────────────────
// ANIMAÇÃO — biblioteca de clipes procedurais (30 Hz), camadas
// mascaradas por osso, blend trees, clipes aditivos e crossfades.
//   • Locomoção: idle → walk → run → sprint, strafe 8 direções
//   • Ações: pulo, queda, pouso, dano, morte, recarga, ataque...
//   • Camadas: lower (corpo), upper (tronco/braços/armas),
//     additive (respiração, tremor, recuo) e facial (blendshapes)
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { UPPER_BONES, LOWER_BONES, EXPRESSION_PRESETS } from './rig.js';
import { buildLocomotionClips } from './clips/locomotion.js';
import { buildEnemyClips } from './clips/enemies.js';
import { buildExtraClips } from './clips/extra.js';
import { AnimationLayer, maskClip } from './stateMachine.js';

let _allClips = null;
const _layerCache = new Map();

// Constrói (uma vez) todos os clipes e converte os marcados como aditivos
export function getAllClips() {
  if (_allClips) return _allClips;
  const list = [...buildLocomotionClips(), ...buildEnemyClips(), ...buildExtraClips()];
  const map = new Map();
  for (const clip of list) {
    if (clip.userData?.additive) {
      // makeClipAdditive calcula o delta em relação ao frame 0 (pose de repouso)
      THREE.AnimationUtils.makeClipAdditive(clip, 0, clip, 30);
      clip.blendMode = THREE.AdditiveAnimationBlendMode;
    }
    map.set(clip.name, clip);
  }
  _allClips = map;
  return map;
}

// Máscaras de camada: 'full' (todos os ossos), 'lower' (corpo) e 'upper' (tronco/braços)
const MASKS = {
  full: new Set(['*']),
  lower: LOWER_BONES,
  upper: UPPER_BONES
};

export function getLayerClips(maskName = 'full') {
  if (_layerCache.has(maskName)) return _layerCache.get(maskName);
  const allowed = MASKS[maskName] || MASKS.full;
  const all = getAllClips();
  const out = new Map();
  for (const [name, clip] of all) {
    const masked = maskClip(clip, allowed);
    if (masked) out.set(name, masked);
  }
  _layerCache.set(maskName, out);
  return out;
}

export function createAnimationLayer(root, maskName = 'full', options = {}) {
  return new AnimationLayer(root, getLayerClips(maskName), options);
}

// Utilidade: pesos do blend tree 1D de velocidade (idle→walk→run→sprint)
const SPEED_STOPS = [
  { name: 'idle', at: 0.0 },
  { name: 'walk', at: 1.9 },
  { name: 'run', at: 4.3 },
  { name: 'sprint', at: 6.4 }
];
export function locomotionBlend1D(speed, stops = SPEED_STOPS) {
  if (speed <= stops[0].at) return [{ name: stops[0].name, weight: 1 }];
  const last = stops[stops.length - 1];
  if (speed >= last.at) return [{ name: last.name, weight: 1 }];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    if (speed >= a.at && speed <= b.at) {
      const t = (speed - a.at) / (b.at - a.at);
      return [{ name: a.name, weight: 1 - t }, { name: b.name, weight: t }];
    }
  }
  return [{ name: last.name, weight: 1 }];
}

// Blend tree 2D direcional (8 direções) para locomoção em terceira pessoa
// moveX: +direita / -esquerda; moveZ: +frente / -trás
export function directionalBlend(moveX, moveZ, speed, sprinting = false, crouched = false) {
  const len = Math.hypot(moveX, moveZ);
  if (crouched) {
    if (len < 0.08) return [{ name: 'crouchIdle', weight: 1 }];
    return [{ name: 'crouchWalk', weight: 1, timeScale: Math.min(1.15, Math.max(0.55, speed / 2.3)) }];
  }
  if (len < 0.06) return [{ name: 'idle', weight: 1 }];
  const fwd = Math.max(0, moveZ / len), back = Math.max(0, -moveZ / len), right = Math.max(0, moveX / len), left = Math.max(0, -moveX / len);
  const out = [];
  if (fwd > 0.01) out.push({ name: sprinting ? 'sprint' : 'run', weight: fwd, timeScale: Math.min(1.15, Math.max(0.65, speed / (sprinting ? 6.4 : 4.2))) });
  if (back > 0.01) out.push({ name: 'walkBack', weight: back, timeScale: Math.min(1.1, Math.max(0.7, speed / 2.4)) });
  if (right > 0.01) out.push({ name: 'strafeR', weight: right, timeScale: Math.min(1.1, Math.max(0.7, speed / 3.0)) });
  if (left > 0.01) out.push({ name: 'strafeL', weight: left, timeScale: Math.min(1.1, Math.max(0.7, speed / 3.0)) });
  return out;
}

export { AnimationLayer, maskClip, EXPRESSION_PRESETS };
export const ANIMATION_INFO = {
  boneCount: Object.keys(LOWER_BONES).length,
  clipCount: () => getAllClips().size,
  fps: 30
};
