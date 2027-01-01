// Camada superior (armas/mira), camada aditiva, NPC Elena e expressões
import { makeClip, tl, TAU } from './core.js';

// ── POSTURA SUPERIOR COM ARMA ───────────────────────────────
const U_READY = {
  'clavicleL': [0, -0.05, 0.04], 'upperArmL': [-1.16, 0.18, -0.32], 'forearmL': [-0.74, -0.05, -0.2],
  'handL': [0.2, 0.25, 0.3], 'fingersL': [0.72, 0, 0], 'thumbL': [0.3, 0, 0.2],
  'clavicleR': [0, 0.04, -0.03], 'upperArmR': [-1.02, -0.1, 0.25], 'forearmR': [-1.0, 0.05, 0.17],
  'handR': [0.15, -0.2, -0.25], 'fingersR': [0.72, 0, 0], 'thumbR': [0.3, 0, -0.2],
  'chest': [0.065, 0.03, 0.0], 'neck': [-0.065, -0.02, 0.0], 'head': [-0.045, 0.025, 0.0], 'jaw': [0.02, 0, 0]
};
const U_AIM = {
  ...U_READY,
  'clavicleL': [0, -0.08, 0.06], 'upperArmL': [-1.3, 0.22, -0.42], 'forearmL': [-0.62, -0.1, -0.28],
  'handL': [0.22, 0.3, 0.34], 'fingersL': [0.82, 0, 0],
  'clavicleR': [0, 0.06, -0.05], 'upperArmR': [-1.16, -0.06, 0.35], 'forearmR': [-1.08, 0.08, 0.25],
  'handR': [0.1, -0.25, -0.25], 'fingersR': [0.82, 0, 0],
  'chest': [0.1, 0.035, 0.0], 'neck': [-0.085, -0.025, 0.0], 'head': [-0.055, 0.03, 0.0], 'jaw': [0.01, 0, 0]
};

function uReady(t, d) {
  const w = TAU * t / d, br = Math.sin(w * 2), sw = Math.sin(w);
  return {
    ...U_READY,
    'chest': [U_READY.chest[0] + 0.012 * br, U_READY.chest[1] + 0.025 * sw, 0.008 * sw],
    'neck': [U_READY.neck[0] - 0.008 * br, U_READY.neck[1] - 0.03 * sw, 0],
    'head': [U_READY.head[0] - 0.006 * br, U_READY.head[1] + 0.045 * Math.sin(w - 0.5), 0.012 * sw],
    'upperArmL': [-1.16 + 0.02 * br, 0.18, -0.32 - 0.012 * br], 'forearmL': [-0.74 - 0.02 * br, -0.05, -0.2],
    'upperArmR': [-1.02 + 0.018 * br, -0.1, 0.25 + 0.012 * br], 'forearmR': [-1.0 - 0.02 * br, 0.05, 0.17]
  };
}
function uAim(t, d) {
  const w = TAU * t / d, br = Math.sin(w * 2);
  return {
    ...U_AIM,
    'chest': [U_AIM.chest[0] + 0.008 * br, U_AIM.chest[1], 0],
    'upperArmL': [-1.3 + 0.01 * br, 0.22, -0.42], 'upperArmR': [-1.16 + 0.01 * br, -0.06, 0.35]
  };
}
function uSprint(t, d) {
  const p = TAU * t / d, s = Math.sin(p), c = Math.cos(p);
  return {
    ...U_READY,
    chest: [0.16, 0.07 * c, 0.03 * s], neck: [-0.12, -0.05 * c, 0], head: [-0.07, -0.04 * c, 0], jaw: [0.06, 0, 0],
    upperArmR: [-0.62 - 0.36 * c, -0.12, 0.12], forearmR: [-1.12 - 0.1 * Math.max(0, c), 0.1, 0.1], handR: [0.1, -0.15, -0.1], fingersR: [0.8, 0, 0],
    upperArmL: [-0.48 + 0.42 * c, 0.12, -0.12], forearmL: [-1.12 - 0.1 * Math.max(0, -c), -0.05, -0.1], handL: [0.1, 0.15, 0.1], fingersL: [0.8, 0, 0]
  };
}
const U_RELOAD_KEYS = [
  { t: 0, pose: {} },
  { t: 0.22, pose: { chest: [0.1, -0.12, 0.02], head: [-0.16, 0.1, 0.04], upperArmL: [-1.28, 0.26, -0.16], forearmL: [-1.12, -0.1, -0.16], handL: [0.3, 0.4, 0.4] } },
  { t: 0.52, pose: { chest: [0.15, -0.22, 0.04], spine: [0.02, -0.05, 0], head: [-0.2, 0.16, 0.05], upperArmL: [-0.5, 0.2, -0.04], forearmL: [-1.42, 0, 0.02], handL: [0.3, 0.25, 0.35], upperArmR: [-1.0, -0.1, 0.28], forearmR: [-0.96, 0.05, 0.18] } },
  { t: 0.86, pose: { chest: [0.12, -0.16, 0.02], head: [-0.18, 0.14, 0.03], upperArmL: [-0.42, 0.1, -0.08], forearmL: [-1.0, 0, -0.05], handL: [0.3, 0.2, 0.3] } },
  { t: 1.16, pose: { chest: [0.13, -0.12, 0.01], head: [-0.14, 0.09, 0.02], upperArmL: [-1.15, 0.22, -0.27], forearmL: [-1.28, -0.08, -0.14], handL: [0.24, 0.35, 0.36] } },
  { t: 1.42, pose: { chest: [0.08, 0.0, 0], head: [-0.08, 0.04, 0.01], upperArmL: [-1.24, 0.2, -0.3], forearmL: [-0.9, -0.05, -0.22], handL: [0.2, 0.28, 0.32] } },
  { t: 1.65, pose: {} }
];

// ── CAMADA ADITIVA ──────────────────────────────────────────
function addBreath(t, d) {
  const w = TAU * t / d, s = Math.sin(w);
  return {
    chest: [0.016 * s, 0, 0.006 * Math.sin(w + 0.7)],
    neck: [-0.01 * s, 0.008 * Math.sin(w + 0.4), 0],
    head: [-0.008 * s, 0.01 * Math.sin(w + 0.9), 0.005 * s],
    upperArmL: [0.012 * s, 0, -0.01 * s], upperArmR: [0.012 * s, 0, 0.01 * s]
  };
}
function addTremor(t, d) {
  const w = TAU * t / d;
  return {
    chest: [0.006 * Math.sin(w * 2), 0, 0.01 * Math.sin(w)],
    head: [0.007 * Math.sin(w * 2 + 0.6), 0.009 * Math.sin(w + 0.3), 0.008 * Math.sin(w * 2 + 1.1)],
    upperArmR: [0.012 * Math.sin(w * 2 + 0.4), 0, 0.014 * Math.sin(w)],
    forearmR: [0.014 * Math.sin(w * 2 + 1.2), 0, 0.008 * Math.sin(w + 0.5)],
    upperArmL: [0.01 * Math.sin(w * 2 + 0.9), 0, -0.012 * Math.sin(w + 0.2)],
    forearmL: [0.012 * Math.sin(w * 2 + 0.2), 0, 0]
  };
}
const ADD_RECOIL_KEYS = [
  { t: 0, pose: {} },
  { t: 0.04, pose: { chest: [-0.075, 0.025, -0.015], clavicleR: [0.05, 0.05, 0.03], upperArmR: [-0.13, 0.03, 0.04], forearmR: [-0.09, 0, 0.02], handR: [-0.16, 0, 0], head: [0.04, 0.02, 0.02] } },
  { t: 0.11, pose: { chest: [-0.035, 0.012, -0.006], clavicleR: [0.02, 0.02, 0.015], upperArmR: [-0.06, 0.01, 0.02], forearmR: [-0.04, 0, 0.01], handR: [-0.06, 0, 0], head: [0.018, 0.01, 0.01] } },
  { t: 0.24, pose: {} }
];

// ── NPC ELENA ───────────────────────────────────────────────
const NPC_BASE = {
  'pelvis@pos': [0, 0, 0], pelvis: [0.01, 0, 0], spine: [0.02, 0, 0], chest: [0.02, 0, 0], neck: [-0.02, 0, 0], head: [-0.015, 0, 0], jaw: [0.02, 0, 0],
  upperArmL: [0.02, 0, 0.09], forearmL: [-0.18, 0, -0.04], handL: [0, 0, 0.04], fingersL: [0.4, 0, 0], thumbL: [0.2, 0, 0],
  upperArmR: [0.02, 0, -0.09], forearmR: [-0.18, 0, 0.04], handR: [0, 0, -0.04], fingersR: [0.4, 0, 0], thumbR: [0.2, 0, 0],
  thighL: [-0.02, 0.02, 0.03], shinL: [0.04, 0, 0], footL: [-0.02, 0, 0], thighR: [-0.015, -0.02, -0.03], shinR: [0.04, 0, 0], footR: [-0.025, 0, 0]
};
function npcTalk(t, d) {
  const w = TAU * t / d, br = Math.sin(w * 3), g = Math.sin(w), g2 = Math.sin(w * 2 + 0.6);
  return {
    ...NPC_BASE,
    'pelvis@pos': [0.02 * g, 0.006 * br, 0], pelvis: [0.02, 0.04 * g, 0.015 * g], spine: [0.05 + 0.015 * br, 0.08 * g, -0.015 * g],
    chest: [0.03 + 0.02 * br, 0.09 * g, 0], neck: [-0.04, -0.06 * g + 0.05 * g2, 0.02 * g2],
    head: [-0.02 + 0.04 * g2, 0.12 * g - 0.04 * g2, 0.04 * g], jaw: [0.06 + 0.13 * Math.max(0, Math.sin(w * 5)) * (0.5 + 0.5 * Math.max(0, g + 0.4)), 0, 0],
    upperArmL: [-0.42 + 0.02 * br, 0.1, 0.15], forearmL: [-1.22 + 0.03 * br, -0.12, -0.25], handL: [0.15, 0.2, 0.25], fingersL: [0.55, 0, 0],
    upperArmR: [-0.62 - 0.16 * g, 0.1, -0.28 - 0.08 * g2], forearmR: [-1.42 - 0.28 * g2, 0.1, 0.2 + 0.12 * g],
    handR: [0.1 + 0.25 * g2, -0.2, -0.22], fingersR: [0.25 + 0.25 * g, 0, 0], thumbR: [0.25, 0, -0.2]
  };
}
function npcFear(t, d) {
  const w = TAU * t / d, br = Math.sin(w * 2), sh = Math.sin(w * 6) * 0.012 * (0.5 + 0.5 * Math.sin(w));
  return {
    ...NPC_BASE,
    'pelvis@pos': [0, -0.12 + 0.008 * br, -0.03], pelvis: [0.12, 0.06 * Math.sin(w), 0], spine: [0.22 + 0.02 * br, -0.06 * Math.sin(w), 0.03 * sh],
    chest: [0.12 + 0.025 * br, -0.06 * Math.sin(w), 0], neck: [-0.14 + 0.03 * Math.sin(w * 2), 0.25 * Math.sin(w * 2 + 0.4), 0],
    head: [-0.06, 0.3 * Math.sin(w * 2 + 0.4), 0.06 * Math.sin(w * 2)], jaw: [0.12 + 0.04 * br, 0, 0],
    upperArmL: [-0.55, 0.2, 0.25], forearmL: [-1.75, -0.25, -0.35], handL: [0.2, 0.3, 0.3], fingersL: [0.35, 0, 0],
    upperArmR: [-0.6, -0.15, -0.25], forearmR: [-1.8, 0.25, 0.35], handR: [0.2, -0.3, -0.3], fingersR: [0.35, 0, 0],
    thighL: [-0.35, 0.05, 0.08], shinL: [0.62, 0, 0], footL: [-0.27, 0, 0], thighR: [-0.3, -0.05, -0.08], shinR: [0.58, 0, 0], footR: [-0.28, 0, 0]
  };
}

export function buildExtraClips() {
  const clips = [];
  const add = (name, dur, fn, opts) => clips.push(makeClip(name, dur, fn, opts));
  add('u_ready', 3.8, uReady);
  add('u_aim', 2.6, uAim);
  add('u_sprint', 0.52, uSprint);
  add('u_reload', 1.65, tl(1.65, U_RELOAD_KEYS, U_READY), { loop: false, userData: { reload: true } });
  add('add_breath', 4.2, addBreath, { userData: { additive: true } });
  add('add_tremor', 0.36, addTremor, { userData: { additive: true } });
  add('add_recoil', 0.24, tl(0.24, ADD_RECOIL_KEYS), { loop: false, userData: { additive: true } });
  add('npc_talk', 3.2, npcTalk);
  add('npc_fear', 2.4, npcFear);
  return clips;
}
