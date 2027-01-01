// Clipes de infectados e do chefe Ceifador
import { makeClip, tl, mirrorFn, TAU, powmax } from './core.js';

// ── ZUMBIS ──────────────────────────────────────────────────
const Z_DEF = {
  'pelvis@pos': [0, -0.045, 0], pelvis: [0.08, 0, 0], spine: [0.22, 0, 0], chest: [0.12, 0, 0],
  neck: [-0.2, 0, 0], head: [-0.12, 0, 0], jaw: [0.08, 0, 0],
  upperArmL: [-0.22, 0, 0.16], forearmL: [-0.4, 0, 0.05], handL: [0, 0, 0.05], fingersL: [0.4, 0, 0], thumbL: [0.2, 0, 0],
  upperArmR: [-0.08, 0, -0.16], forearmR: [-0.28, 0, -0.05], handR: [0, 0, -0.05], fingersR: [0.35, 0, 0], thumbR: [0.2, 0, 0],
  thighL: [-0.08, 0, 0.045], shinL: [0.14, 0, 0], footL: [-0.06, 0, 0], toeL: [0, 0, 0],
  thighR: [-0.04, 0, -0.045], shinR: [0.12, 0, 0], footR: [-0.08, 0, 0], toeR: [0, 0, 0]
};

function zIdle(t, d) {
  const w = TAU * t / d, breath = Math.sin(w * 2), sway = Math.sin(w);
  const tw = Math.pow(Math.max(0, Math.sin(w * 3 + 0.4)), 8) * Math.sin(w * 19);
  return {
    ...Z_DEF,
    'pelvis@pos': [0.02 * sway, -0.045 + 0.009 * breath, 0],
    pelvis: [0.08 + 0.02 * sway, 0.05 * sway, 0.045 * sway],
    spine: [0.22 + 0.035 * breath + 0.05 * tw, -0.05 * sway, -0.06 * sway],
    chest: [0.12 + 0.025 * breath, -0.04 * sway, 0.03 * sway],
    neck: [-0.2 + 0.05 * tw, 0.12 * sway + 0.08 * tw, 0.08 * tw],
    head: [-0.12 + 0.05 * tw, 0.2 * Math.sin(w - 1) + 0.1 * tw, 0.16 * Math.sin(w * 2) + 0.25 * tw],
    jaw: [0.09 + 0.12 * tw + 0.04 * Math.max(0, Math.sin(w * 2)), 0, 0],
    upperArmL: [-0.22 + 0.06 * sway, 0, 0.16 + 0.025 * breath], forearmL: [-0.4 + 0.06 * breath, 0, 0.05], fingersL: [0.4 + 0.2 * tw, 0, 0],
    upperArmR: [-0.08 - 0.04 * sway, 0, -0.16 + 0.02 * breath], forearmR: [-0.28 - 0.07 * tw, 0, -0.05], fingersR: [0.35 + 0.3 * tw, 0, 0]
  };
}

function zWalk(t, d, chase = false) {
  const p = TAU * t / d, s = Math.sin(p), c = Math.cos(p);
  if (chase) {
    return {
      'pelvis@pos': [0.025 * s, -0.07 + 0.04 * Math.cos(2 * p), 0],
      pelvis: [0.12, -0.1 * c, 0.04 * s], spine: [0.34 + 0.02 * Math.cos(2 * p), 0.12 * c, -0.02 * s], chest: [0.2, 0.14 * c, 0],
      neck: [-0.3, -0.06 * c, 0], head: [-0.16, -0.05 * c, 0.04 * s], jaw: [0.22 + 0.09 * Math.sin(2 * p), 0, 0],
      upperArmL: [-1.32 + 0.1 * s, 0, 0.2 + 0.06 * c], forearmL: [-0.38 + 0.12 * Math.sin(p + 0.5), 0, 0.08], handL: [-0.2, 0, 0.15], fingersL: [0.55 + 0.12 * Math.sin(2 * p), 0, 0], thumbL: [0.25, 0, 0.1],
      upperArmR: [-1.32 - 0.1 * s, 0, -0.2 - 0.06 * c], forearmR: [-0.38 - 0.12 * Math.sin(p + 0.5), 0, -0.08], handR: [-0.2, 0, -0.15], fingersR: [0.55 + 0.12 * Math.sin(2 * p), 0, 0], thumbR: [0.25, 0, -0.1],
      thighL: [-0.72 * c - 0.12, 0, 0.045], shinL: [0.25 + 1.15 * powmax(-s, 1.2) + 0.15 * powmax(c, 1.5), 0, 0], footL: [0.22 * c - 0.25 * powmax(-s, 1), 0, 0],
      thighR: [0.72 * c - 0.12, 0, -0.045], shinR: [0.25 + 1.15 * powmax(s, 1.2) + 0.15 * powmax(-c, 1.5), 0, 0], footR: [-0.22 * c - 0.25 * powmax(s, 1), 0, 0]
    };
  }
  return {
    'pelvis@pos': [0.04 * s + 0.018, -0.055 + 0.025 * Math.abs(c), 0],
    pelvis: [0.1, -0.06 * c, 0.085 * s], spine: [0.27, 0.07 * c, -0.06 * s], chest: [0.14, 0.05 * c, -0.02 * s],
    neck: [-0.22, -0.05 * c, 0.06 * s], head: [-0.11, -0.08 * c + 0.1 * s, 0.17 + 0.09 * s], jaw: [0.12 + 0.06 * Math.sin(2 * p), 0, 0],
    upperArmL: [-0.68 + 0.12 * c, 0, 0.13], forearmL: [-0.55 + 0.08 * s, 0, 0.06], handL: [-0.1, 0, 0.08], fingersL: [0.58 + 0.1 * s, 0, 0], thumbL: [0.22, 0, 0],
    upperArmR: [-0.3 - 0.16 * c, 0, -0.2], forearmR: [-0.46 - 0.1 * s, 0, -0.06], handR: [0, 0, -0.06], fingersR: [0.5 + 0.1 * c, 0, 0], thumbR: [0.22, 0, 0],
    thighL: [-0.4 * c - 0.05, 0, 0.035 + 0.035 * s], shinL: [0.12 + 0.78 * powmax(-s, 1.2), 0, 0], footL: [0.19 * c - 0.2 * powmax(-s, 1), 0, 0],
    thighR: [0.31 * c - 0.04, 0, -0.045 - 0.035 * s], shinR: [0.14 + 0.56 * powmax(s, 1.2), 0, 0], footR: [-0.15 * c - 0.14 * powmax(s, 1), 0, 0]
  };
}

const Z_ATTACK_DEF = {
  ...Z_DEF, chest: [-0.02, -0.2, 0], spine: [0.24, -0.12, 0], upperArmL: [-0.85, 0, 0.22], forearmL: [-0.42, 0, 0.08],
  upperArmR: [-0.75, 0, -0.3], forearmR: [-0.75, 0, -0.1], jaw: [0.2, 0, 0],
  thighL: [-0.28, 0, 0.05], shinL: [0.36, 0, 0], footL: [-0.08, 0, 0], thighR: [0.06, 0, -0.05], shinR: [0.25, 0, 0], footR: [-0.28, 0, 0]
};
const Z_ATTACK_KEYS = [
  { t: 0, pose: {} },
  { t: 0.23, pose: { 'pelvis@pos': [0.02, -0.09, -0.06], pelvis: [0.03, -0.2, 0], spine: [0.14, -0.28, 0.06], chest: [-0.2, -0.34, 0.05], neck: [-0.05, 0.3, 0], head: [-0.1, 0.38, -0.08], jaw: [0.42, 0, 0], upperArmR: [-2.5, 0.1, -0.6], forearmR: [-0.55, 0, -0.2], handR: [0.1, 0, -0.2], upperArmL: [-1.15, 0, 0.35], forearmL: [-0.4, 0, 0.1], thighL: [-0.45, 0, 0.06], shinL: [0.4, 0, 0], thighR: [0.18, 0, -0.06], shinR: [0.35, 0, 0], footR: [-0.45, 0, 0] } },
  { t: 0.42, pose: { 'pelvis@pos': [0, -0.21, 0.2], pelvis: [0.24, 0.12, 0], spine: [0.36, 0.22, -0.05], chest: [0.42, 0.34, 0], neck: [-0.3, -0.15, 0], head: [-0.14, -0.1, 0.05], jaw: [0.5, 0, 0], upperArmR: [-0.72, 0, 0.2], forearmR: [-0.32, 0, 0.15], handR: [0.3, 0, 0.25], upperArmL: [-0.42, 0, 0.28], forearmL: [-0.55, 0, 0.12], handL: [0.2, 0, 0.1], thighL: [-0.92, 0, 0.06], shinL: [1.05, 0, 0], footL: [-0.22, 0, 0], thighR: [0.38, 0, -0.06], shinR: [0.42, 0, 0], footR: [-0.5, 0, 0] } },
  { t: 0.58, pose: { 'pelvis@pos': [0, -0.23, 0.22], pelvis: [0.26, 0.15, 0], spine: [0.38, 0.28, -0.06], chest: [0.4, 0.42, 0], neck: [-0.32, -0.2, 0], head: [-0.14, -0.12, 0.06], jaw: [0.48, 0, 0], upperArmR: [-0.36, 0, 0.34], forearmR: [-0.5, 0, 0.28], handR: [0.35, 0, 0.3], upperArmL: [-0.35, 0, 0.3], forearmL: [-0.6, 0, 0.14], thighL: [-0.95, 0, 0.06], shinL: [1.08, 0, 0], footL: [-0.22, 0, 0], thighR: [0.4, 0, -0.06], shinR: [0.44, 0, 0], footR: [-0.52, 0, 0] } },
  { t: 0.78, pose: { 'pelvis@pos': [0, -0.12, 0.08], pelvis: [0.12, 0.04, 0], spine: [0.28, 0.05, 0], chest: [0.12, 0.08, 0], upperArmR: [-0.5, 0, -0.1], forearmR: [-0.5, 0, -0.05], upperArmL: [-0.6, 0, 0.25], forearmL: [-0.55, 0, 0.1], jaw: [0.25, 0, 0], thighL: [-0.55, 0, 0.05], shinL: [0.62, 0, 0], thighR: [0.22, 0, -0.05], shinR: [0.3, 0, 0], footR: [-0.3, 0, 0] } },
  { t: 0.95, pose: {} }
];
const Z_ATTACK_B_KEYS = Z_ATTACK_KEYS.map(k => {
  const p = {};
  for (const [ch, v] of Object.entries(k.pose)) {
    // espelha manualmente
    let nb = ch;
    if (ch.endsWith('@pos')) { p[ch] = [-v[0], v[1], v[2]]; continue; }
    if (ch.endsWith('L')) nb = ch.slice(0, -1) + 'R'; else if (ch.endsWith('R')) nb = ch.slice(0, -1) + 'L';
    p[nb] = [v[0], -v[1], -v[2]];
  }
  return { t: k.t, pose: p };
});
const Z_ATTACK_B_DEF = (() => { const p = {}; for (const [ch, v] of Object.entries(Z_ATTACK_DEF)) { let nb = ch; if (ch.endsWith('@pos')) { p[ch] = [-v[0], v[1], v[2]]; continue; } if (ch.endsWith('L')) nb = ch.slice(0, -1) + 'R'; else if (ch.endsWith('R')) nb = ch.slice(0, -1) + 'L'; p[nb] = [v[0], -v[1], -v[2]]; } return p; })();

const Z_HIT_KEYS = [
  { t: 0, pose: {} },
  { t: 0.1, pose: { 'pelvis@pos': [0.03, -0.11, -0.09], pelvis: [-0.06, 0.16, -0.1], spine: [-0.08, 0.3, 0.16], chest: [-0.2, 0.28, 0.08], neck: [0.1, -0.3, -0.1], head: [0.22, -0.35, -0.12], jaw: [0.45, 0, 0], upperArmL: [-0.6, 0, 0.62], forearmL: [-0.85, 0, 0.1], upperArmR: [-0.4, 0, -0.55], forearmR: [-0.7, 0, -0.1], thighL: [-0.22, 0, 0.08], shinL: [0.38, 0, 0], thighR: [0.16, 0, -0.08], shinR: [0.26, 0, 0] } },
  { t: 0.24, pose: { 'pelvis@pos': [-0.02, -0.075, -0.04], pelvis: [0.1, -0.05, 0.04], spine: [0.3, -0.1, -0.05], chest: [0.16, -0.08, 0], neck: [-0.16, 0.1, 0.08], head: [-0.02, 0.12, 0.1], jaw: [0.3, 0, 0] } },
  { t: 0.42, pose: {} }
];

const Z_DEATH_KEYS = [
  { t: 0, pose: {} },
  { t: 0.18, pose: { 'pelvis@pos': [0, -0.07, -0.05], spine: [0.05, -0.2, 0.1], chest: [-0.15, -0.2, 0], neck: [0.1, 0.2, 0.1], head: [0.16, 0.24, 0.16], jaw: [0.5, 0, 0], upperArmL: [-0.9, 0, 0.52], forearmL: [-0.7, 0, -0.1], upperArmR: [-0.8, 0, -0.5], forearmR: [-0.65, 0, 0.1], thighL: [-0.3, 0, 0.08], shinL: [0.5, 0, 0], thighR: [-0.15, 0, -0.08], shinR: [0.4, 0, 0] } },
  { t: 0.5, pose: { 'pelvis@pos': [0, -0.34, -0.02], pelvis: [-0.28, 0, 0.12], spine: [0.16, 0, 0.06], chest: [0.12, 0, 0], neck: [-0.05, 0.1, 0.1], head: [-0.05, 0.15, 0.16], jaw: [0.55, 0, 0], thighL: [-0.4, 0, 0.12], shinL: [0.85, 0, 0], footL: [-0.35, 0, 0], thighR: [-0.28, 0, -0.12], shinR: [0.75, 0, 0], footR: [-0.32, 0, 0], upperArmL: [-0.35, 0, 0.75], forearmL: [-0.45, 0, -0.1], upperArmR: [-0.25, 0, -0.68], forearmR: [-0.45, 0, 0.1] } },
  { t: 0.85, pose: { 'pelvis@pos': [0, -0.82, -0.16], pelvis: [-1.42, 0.06, 0.08], spine: [0.12, 0.06, 0.04], chest: [0.06, 0.03, 0], neck: [-0.1, 0.16, 0.08], head: [-0.16, 0.36, 0.18], jaw: [0.6, 0, 0], thighL: [-0.22, 0, 0.22], shinL: [0.5, 0, 0], footL: [0.2, 0, 0], thighR: [0.1, 0, -0.16], shinR: [0.26, 0, 0], footR: [0.2, 0, 0], upperArmL: [-0.15, 0, 1.0], forearmL: [-0.32, 0, -0.12], upperArmR: [-0.18, 0, -0.88], forearmR: [-0.36, 0, 0.12], fingersL: [0.4, 0, 0], fingersR: [0.4, 0, 0] } },
  { t: 1.3, pose: { 'pelvis@pos': [0, -0.83, -0.16], pelvis: [-1.45, 0.06, 0.08], spine: [0.08, 0.06, 0.04], chest: [0.04, 0.03, 0], neck: [-0.14, 0.18, 0.08], head: [-0.2, 0.42, 0.22], jaw: [0.65, 0, 0], thighL: [-0.16, 0, 0.28], shinL: [0.4, 0, 0], footL: [0.25, 0, 0], thighR: [0.14, 0, -0.22], shinR: [0.2, 0, 0], footR: [0.25, 0, 0], upperArmL: [-0.1, 0, 1.05], forearmL: [-0.28, 0, -0.12], upperArmR: [-0.12, 0, -0.95], forearmR: [-0.3, 0, 0.12], fingersL: [0.35, 0, 0], fingersR: [0.35, 0, 0] } }
];

const Z_SCREAM_KEYS = [
  { t: 0, pose: {} },
  { t: 0.3, pose: { 'pelvis@pos': [0, -0.1, -0.04], pelvis: [-0.08, 0, 0], spine: [-0.12, 0, 0], chest: [-0.2, 0, 0], neck: [0.15, 0, 0], head: [0.32, 0, 0.05], jaw: [0.6, 0, 0], upperArmL: [-0.45, 0, 0.95], forearmL: [-0.75, 0, -0.15], upperArmR: [-0.45, 0, -0.95], forearmR: [-0.75, 0, 0.15], fingersL: [0.75, 0, 0], fingersR: [0.75, 0, 0], thighL: [-0.2, 0, 0.2], shinL: [0.35, 0, 0], thighR: [-0.2, 0, -0.2], shinR: [0.35, 0, 0] } },
  { t: 0.85, pose: { 'pelvis@pos': [0, -0.11, -0.04], pelvis: [-0.08, 0.04, 0.03], spine: [-0.1, -0.05, 0.03], chest: [-0.2, 0.05, 0], neck: [0.15, 0, 0.04], head: [0.34, 0.05, 0.08], jaw: [0.62, 0, 0], upperArmL: [-0.4, 0, 1.02], forearmL: [-0.7, 0, -0.2], upperArmR: [-0.5, 0, -0.9], forearmR: [-0.8, 0, 0.12], fingersL: [0.8, 0, 0], fingersR: [0.8, 0, 0], thighL: [-0.2, 0, 0.22], shinL: [0.38, 0, 0], thighR: [-0.2, 0, -0.22], shinR: [0.38, 0, 0] } },
  { t: 1.3, pose: {} }
];

// ── CHEFE: O CEIFADOR ───────────────────────────────────────
const BOSS_DEF = {
  'pelvis@pos': [0, -0.07, 0], pelvis: [0.04, 0, 0], spine: [0.12, 0, 0], chest: [0.08, 0, 0],
  neck: [-0.12, 0, 0], head: [-0.06, 0, 0], jaw: [0.15, 0, 0],
  upperArmL: [-0.25, 0, 0.38], forearmL: [-0.55, 0, 0.15], handL: [0, 0, 0.1], fingersL: [0.35, 0, 0],
  upperArmR: [-0.3, 0, -0.4], forearmR: [-0.6, 0, -0.15], handR: [0, 0, -0.1], fingersR: [0.45, 0, 0],
  thighL: [-0.12, 0, 0.17], shinL: [0.26, 0, 0], footL: [-0.14, 0, 0.06],
  thighR: [-0.08, 0, -0.17], shinR: [0.22, 0, 0], footR: [-0.14, 0, -0.06]
};

function bossIdle(t, d) {
  const w = TAU * t / d, br = Math.sin(w * 2), sw = Math.sin(w);
  return {
    ...BOSS_DEF,
    'pelvis@pos': [0.02 * sw, -0.07 + 0.014 * br, 0],
    pelvis: [0.04, 0.035 * sw, 0.025 * sw], spine: [0.12 + 0.03 * br, 0.04 * sw, -0.025 * sw],
    chest: [0.08 + 0.045 * br, 0.03 * sw, 0], neck: [-0.12 - 0.03 * br, -0.04 * sw, 0.03 * sw],
    head: [-0.06 - 0.02 * br, 0.08 * Math.sin(w - 0.7), 0.03 * sw], jaw: [0.15 + 0.1 * Math.max(0, br), 0, 0],
    upperArmL: [-0.25 + 0.05 * sw, 0, 0.38 + 0.03 * br], forearmL: [-0.55 - 0.06 * br, 0, 0.15],
    upperArmR: [-0.3 - 0.05 * sw, 0, -0.4 - 0.03 * br], forearmR: [-0.6 + 0.07 * br, 0, -0.15]
  };
}

function bossWalk(t, d) {
  const p = TAU * t / d, s = Math.sin(p), c = Math.cos(p);
  return {
    ...BOSS_DEF,
    'pelvis@pos': [0.055 * s, -0.085 + 0.035 * Math.abs(c), 0],
    pelvis: [0.06, -0.1 * c, 0.1 * s], spine: [0.16, 0.08 * c, -0.08 * s], chest: [0.1, 0.08 * c, -0.03 * s],
    neck: [-0.16, -0.06 * c, 0.05 * s], head: [-0.06, -0.08 * c, 0.06 * s], jaw: [0.18 + 0.06 * Math.sin(2 * p), 0, 0],
    upperArmL: [-0.32 + 0.2 * c, 0, 0.42 + 0.04 * s], forearmL: [-0.62 - 0.1 * Math.max(0, -c), 0, 0.15],
    upperArmR: [-0.36 - 0.22 * c, 0, -0.44 - 0.04 * s], forearmR: [-0.66 - 0.1 * Math.max(0, c), 0, -0.15],
    thighL: [-0.42 * c - 0.08, 0, 0.2], shinL: [0.14 + 0.68 * powmax(-s, 1.2), 0, 0], footL: [0.2 * c - 0.18 * powmax(-s, 1), 0, 0.06],
    thighR: [0.42 * c - 0.08, 0, -0.2], shinR: [0.14 + 0.68 * powmax(s, 1.2), 0, 0], footR: [-0.2 * c - 0.18 * powmax(s, 1), 0, 0.06]
  };
}

function bossCharge(t, d) {
  const p = TAU * t / d, s = Math.sin(p), c = Math.cos(p);
  return {
    ...BOSS_DEF,
    'pelvis@pos': [0.04 * s, -0.12 + 0.07 * Math.cos(2 * p), 0],
    pelvis: [0.2, -0.14 * c, 0.05 * s], spine: [0.36, 0.12 * c, -0.04 * s], chest: [0.24, 0.16 * c, 0],
    neck: [-0.32, -0.08 * c, 0], head: [-0.16, -0.05 * c, 0.04 * s], jaw: [0.38 + 0.1 * Math.sin(2 * p), 0, 0],
    upperArmL: [-0.9 + 0.5 * c, 0, 0.42], forearmL: [-0.95 - 0.15 * Math.max(0, -c), 0, 0.18],
    upperArmR: [-0.35 - 0.35 * c, 0, -0.52], forearmR: [-0.5 - 0.15 * Math.max(0, c), 0, -0.2],
    thighL: [-0.82 * c - 0.1, 0, 0.16], shinL: [0.25 + 1.15 * powmax(-s, 1.15), 0, 0], footL: [0.24 * c - 0.25 * powmax(-s, 1), 0, 0.06],
    thighR: [0.82 * c - 0.1, 0, -0.16], shinR: [0.25 + 1.15 * powmax(s, 1.15), 0, 0], footR: [-0.24 * c - 0.25 * powmax(s, 1), 0, 0.06]
  };
}

const BOSS_SLAM_KEYS = [
  { t: 0, pose: {} },
  { t: 0.32, pose: { 'pelvis@pos': [0, -0.18, -0.04], spine: [0.28, 0, 0], chest: [0.16, 0, 0], neck: [-0.2, 0, 0], head: [-0.1, 0, 0], upperArmL: [-1.05, 0, 0.42], forearmL: [-0.85, 0, 0.2], upperArmR: [-1.1, 0, -0.45], forearmR: [-0.9, 0, -0.2], jaw: [0.35, 0, 0], thighL: [-0.35, 0, 0.2], shinL: [0.55, 0, 0], footL: [-0.22, 0, 0], thighR: [-0.3, 0, -0.2], shinR: [0.5, 0, 0], footR: [-0.22, 0, 0] } },
  { t: 0.72, pose: { 'pelvis@pos': [0, -0.03, 0.04], spine: [-0.25, 0, 0], chest: [-0.26, 0, 0], neck: [0.08, 0, 0], head: [0.12, 0, 0], jaw: [0.55, 0, 0], upperArmL: [-2.62, 0, 0.3], forearmL: [-0.32, 0, 0.1], handL: [-0.2, 0, 0], upperArmR: [-2.66, 0, -0.33], forearmR: [-0.35, 0, -0.1], handR: [-0.2, 0, 0], thighL: [-0.15, 0, 0.22], shinL: [0.2, 0, 0], footL: [-0.08, 0, 0.08], thighR: [-0.1, 0, -0.22], shinR: [0.16, 0, 0], footR: [-0.08, 0, -0.08] } },
  { t: 1.45, pose: { 'pelvis@pos': [0, -0.02, 0.07], spine: [-0.3, 0, 0], chest: [-0.3, 0, 0], neck: [0.12, 0, 0], head: [0.16, 0, 0], jaw: [0.6, 0, 0], upperArmL: [-2.72, 0, 0.28], forearmL: [-0.25, 0, 0.1], upperArmR: [-2.76, 0, -0.3], forearmR: [-0.28, 0, -0.1], thighL: [-0.12, 0, 0.22], shinL: [0.18, 0, 0], footL: [-0.08, 0, 0.08], thighR: [-0.08, 0, -0.22], shinR: [0.14, 0, 0], footR: [-0.08, 0, -0.08] } },
  { t: 1.66, pose: { 'pelvis@pos': [0, -0.4, 0.28], pelvis: [0.16, 0, 0], spine: [0.52, 0, 0], chest: [0.36, 0, 0], neck: [-0.42, 0, 0], head: [-0.22, 0, 0], jaw: [0.62, 0, 0], upperArmL: [-0.72, 0, 0.38], forearmL: [-0.32, 0, 0.1], handL: [0.3, 0, 0], upperArmR: [-0.76, 0, -0.4], forearmR: [-0.35, 0, -0.1], handR: [0.3, 0, 0], thighL: [-1.02, 0, 0.22], shinL: [1.48, 0, 0], footL: [-0.46, 0, 0], thighR: [-0.95, 0, -0.22], shinR: [1.42, 0, 0], footR: [-0.46, 0, 0] } },
  { t: 2.35, pose: { 'pelvis@pos': [0, -0.38, 0.26], spine: [0.5, 0, 0], chest: [0.34, 0, 0], neck: [-0.4, 0, 0], head: [-0.2, 0, 0], jaw: [0.5, 0, 0], upperArmL: [-0.7, 0, 0.38], forearmL: [-0.34, 0, 0.1], handL: [0.3, 0, 0], upperArmR: [-0.74, 0, -0.4], forearmR: [-0.36, 0, -0.1], handR: [0.3, 0, 0], thighL: [-1.0, 0, 0.22], shinL: [1.46, 0, 0], footL: [-0.46, 0, 0], thighR: [-0.93, 0, -0.22], shinR: [1.4, 0, 0], footR: [-0.46, 0, 0] } },
  { t: 2.85, pose: {} }
];

const BOSS_SWIPE_KEYS = [
  { t: 0, pose: {} },
  { t: 0.3, pose: { 'pelvis@pos': [-0.05, -0.11, -0.04], pelvis: [0.04, -0.28, 0], spine: [0.12, -0.42, 0.06], chest: [0.04, -0.42, 0.05], neck: [-0.12, 0.4, 0], head: [-0.06, 0.42, -0.05], jaw: [0.42, 0, 0], upperArmR: [-1.55, 0.3, -1.0], forearmR: [-0.85, 0, -0.3], handR: [0, 0.3, -0.2], upperArmL: [-0.35, 0, 0.62], forearmL: [-0.85, 0, 0.25], thighL: [-0.2, 0, 0.2], shinL: [0.35, 0, 0], thighR: [-0.25, 0, -0.2], shinR: [0.35, 0, 0] } },
  { t: 0.5, pose: { 'pelvis@pos': [0.06, -0.14, 0.1], pelvis: [0.12, 0.32, 0], spine: [0.2, 0.48, -0.06], chest: [0.12, 0.46, -0.05], neck: [-0.18, -0.42, 0], head: [-0.1, -0.42, 0.05], jaw: [0.52, 0, 0], upperArmR: [-1.5, -0.2, 0.72], forearmR: [-0.32, 0, 0.32], handR: [0.1, -0.3, 0.25], upperArmL: [-0.1, 0, 0.75], forearmL: [-0.7, 0, 0.3], thighL: [-0.3, 0, 0.22], shinL: [0.48, 0, 0], thighR: [-0.15, 0, -0.22], shinR: [0.32, 0, 0] } },
  { t: 0.7, pose: { 'pelvis@pos': [0.07, -0.15, 0.1], pelvis: [0.14, 0.38, 0], spine: [0.22, 0.56, -0.08], chest: [0.12, 0.5, -0.06], neck: [-0.2, -0.48, 0], head: [-0.1, -0.48, 0.06], jaw: [0.5, 0, 0], upperArmR: [-1.35, -0.3, 0.95], forearmR: [-0.55, 0, 0.4], handR: [0.1, -0.3, 0.3], upperArmL: [-0.1, 0, 0.8], forearmL: [-0.72, 0, 0.3], thighL: [-0.32, 0, 0.22], shinL: [0.5, 0, 0], thighR: [-0.15, 0, -0.22], shinR: [0.32, 0, 0] } },
  { t: 0.92, pose: { 'pelvis@pos': [0, -0.09, 0.02], pelvis: [0.06, 0.1, 0], spine: [0.16, 0.15, 0], chest: [0.1, 0.12, 0], upperArmR: [-0.7, 0, -0.3], forearmR: [-0.65, 0, -0.15], upperArmL: [-0.28, 0, 0.45], forearmL: [-0.6, 0, 0.15], jaw: [0.25, 0, 0] } },
  { t: 1.15, pose: {} }
];

function bossRoar(tt) {
  const keys = [
    { t: 0, pose: {} },
    { t: 0.38, pose: { 'pelvis@pos': [0, -0.2, -0.04], spine: [0.25, 0, 0], chest: [0.12, 0, 0], neck: [-0.2, 0, 0], head: [-0.1, 0, 0], upperArmL: [-0.85, 0, 0.5], forearmL: [-0.95, 0, 0.25], upperArmR: [-0.9, 0, -0.52], forearmR: [-1.0, 0, -0.25], jaw: [0.3, 0, 0], thighL: [-0.35, 0, 0.22], shinL: [0.55, 0, 0], thighR: [-0.32, 0, -0.22], shinR: [0.5, 0, 0] } },
    { t: 0.85, pose: { 'pelvis@pos': [0, -0.04, 0], pelvis: [-0.1, 0, 0], spine: [-0.22, 0, 0], chest: [-0.26, 0, 0], neck: [0.2, 0, 0], head: [0.32, 0, 0], jaw: [0.68, 0, 0], upperArmL: [-0.35, 0, 1.05], forearmL: [-0.55, 0, -0.2], handL: [0, 0, 0.2], fingersL: [0.5, 0, 0], upperArmR: [-0.4, 0, -1.0], forearmR: [-0.5, 0, 0.2], handR: [0, 0, -0.2], fingersR: [0.55, 0, 0], thighL: [-0.15, 0, 0.28], shinL: [0.25, 0, 0], footL: [-0.1, 0, 0.1], thighR: [-0.12, 0, -0.28], shinR: [0.22, 0, 0], footR: [-0.1, 0, -0.1] } },
    { t: 1.65, pose: { 'pelvis@pos': [0, -0.04, 0], pelvis: [-0.1, 0.04, 0.03], spine: [-0.22, -0.05, -0.03], chest: [-0.26, 0.05, 0], neck: [0.2, 0, 0.05], head: [0.34, 0.05, 0.08], jaw: [0.7, 0, 0], upperArmL: [-0.3, 0, 1.12], forearmL: [-0.5, 0, -0.24], upperArmR: [-0.46, 0, -0.95], forearmR: [-0.58, 0, 0.16], thighL: [-0.15, 0, 0.28], shinL: [0.25, 0, 0], footL: [-0.1, 0, 0.1], thighR: [-0.12, 0, -0.28], shinR: [0.22, 0, 0], footR: [-0.1, 0, -0.1] } },
    { t: 2.1, pose: {} }
  ];
  return (t) => {
    const p = tl(2.1, keys, BOSS_DEF)(t);
    const sh = Math.sin(t * 38) * 0.018 * Math.min(1, t * 3) * (1 - Math.max(0, (t - 1.65) / 0.45));
    p.chest[1] += sh; p.head[2] += sh * 1.6; p.upperArmL[2] += sh; p.upperArmR[2] -= sh;
    return p;
  };
}

const BOSS_STAGGER_KEYS = [
  { t: 0, pose: {} },
  { t: 0.16, pose: { 'pelvis@pos': [0.04, -0.13, -0.1], pelvis: [-0.08, 0.1, -0.08], spine: [-0.2, 0.18, 0.14], chest: [-0.25, 0.15, 0.08], neck: [0.15, -0.2, -0.1], head: [0.28, -0.25, -0.12], jaw: [0.5, 0, 0], upperArmL: [-0.35, 0, 0.8], forearmL: [-0.9, 0, 0.2], upperArmR: [-0.25, 0, -0.72], forearmR: [-0.75, 0, -0.2], thighL: [-0.28, 0, 0.22], shinL: [0.5, 0, 0], thighR: [0.05, 0, -0.22], shinR: [0.35, 0, 0] } },
  { t: 0.42, pose: { 'pelvis@pos': [-0.02, -0.16, -0.04], spine: [0.28, -0.08, -0.08], chest: [0.18, -0.05, 0], neck: [-0.2, 0.1, 0.08], head: [-0.02, 0.12, 0.1], jaw: [0.35, 0, 0], upperArmL: [-0.5, 0, 0.5], forearmL: [-0.75, 0, 0.2], upperArmR: [-0.55, 0, -0.5], forearmR: [-0.8, 0, -0.2], thighL: [-0.35, 0, 0.22], shinL: [0.55, 0, 0], thighR: [-0.25, 0, -0.22], shinR: [0.45, 0, 0] } },
  { t: 0.8, pose: {} }
];

const BOSS_DEATH_KEYS = [
  { t: 0, pose: {} },
  { t: 0.28, pose: { 'pelvis@pos': [0, -0.12, -0.06], pelvis: [-0.1, 0, 0], spine: [-0.18, 0, 0.06], chest: [-0.2, 0, 0], neck: [0.2, 0, 0], head: [0.32, 0.1, 0.08], jaw: [0.65, 0, 0], upperArmL: [-0.4, 0, 0.95], forearmL: [-0.6, 0, -0.15], upperArmR: [-0.45, 0, -0.95], forearmR: [-0.55, 0, 0.15], thighL: [-0.25, 0, 0.25], shinL: [0.45, 0, 0], thighR: [-0.25, 0, -0.25], shinR: [0.42, 0, 0] } },
  { t: 0.85, pose: { 'pelvis@pos': [0, -0.46, 0.02], pelvis: [0.16, 0.05, 0.08], spine: [0.36, 0.08, 0.06], chest: [0.2, 0.06, 0], neck: [-0.2, -0.1, 0.06], head: [0.1, -0.15, 0.12], jaw: [0.55, 0, 0], upperArmL: [-0.55, 0, 0.5], forearmL: [-0.8, 0, 0.25], upperArmR: [-0.7, 0, -0.45], forearmR: [-0.5, 0, -0.1], thighL: [-1.35, 0, 0.25], shinL: [1.7, 0, 0], footL: [-0.35, 0, 0], thighR: [0.15, 0, -0.2], shinR: [1.55, 0, 0], footR: [-0.4, 0, 0] } },
  { t: 1.45, pose: { 'pelvis@pos': [0, -0.8, 0.2], pelvis: [1.38, 0.08, 0.06], spine: [0.12, 0.08, 0.04], chest: [0.08, 0.05, 0], neck: [-0.25, 0.1, 0.1], head: [-0.3, 0.2, 0.2], jaw: [0.6, 0, 0], upperArmL: [-0.75, 0, 0.9], forearmL: [-0.55, 0, 0.15], upperArmR: [-0.85, 0, -0.75], forearmR: [-0.45, 0, -0.1], thighL: [-0.12, 0, 0.28], shinL: [0.3, 0, 0], footL: [0.2, 0, 0], thighR: [0.1, 0, -0.24], shinR: [0.22, 0, 0], footR: [0.2, 0, 0] } },
  { t: 2.2, pose: { 'pelvis@pos': [0, -0.82, 0.2], pelvis: [1.42, 0.08, 0.06], spine: [0.08, 0.08, 0.04], chest: [0.05, 0.05, 0], neck: [-0.3, 0.1, 0.12], head: [-0.36, 0.22, 0.24], jaw: [0.62, 0, 0], upperArmL: [-0.7, 0, 0.98], forearmL: [-0.5, 0, 0.15], upperArmR: [-0.8, 0, -0.8], forearmR: [-0.42, 0, -0.1], thighL: [-0.08, 0, 0.32], shinL: [0.25, 0, 0], footL: [0.25, 0, 0], thighR: [0.14, 0, -0.28], shinR: [0.18, 0, 0], footR: [0.25, 0, 0] } }
];

export function buildEnemyClips() {
  const clips = [];
  const add = (name, dur, fn, opts) => clips.push(makeClip(name, dur, fn, opts));
  add('z_idle', 3.2, zIdle);
  add('z_walk', 1.3, (t, d) => zWalk(t, d, false));
  add('z_chase', 0.72, (t, d) => zWalk(t, d, true));
  add('z_attack', 0.95, tl(0.95, Z_ATTACK_KEYS, Z_ATTACK_DEF), { loop: false, userData: { hitTime: 0.42 } });
  add('z_attack_b', 0.95, tl(0.95, Z_ATTACK_B_KEYS, Z_ATTACK_B_DEF), { loop: false, userData: { hitTime: 0.42 } });
  add('z_hit', 0.42, tl(0.42, Z_HIT_KEYS, Z_DEF), { loop: false });
  add('z_death', 1.3, tl(1.3, Z_DEATH_KEYS, Z_DEF), { loop: false });
  add('z_scream', 1.3, tl(1.3, Z_SCREAM_KEYS, Z_DEF), { loop: false });
  add('boss_idle', 3.2, bossIdle);
  add('boss_walk', 1.2, bossWalk);
  add('boss_charge', 0.56, bossCharge);
  add('boss_slam', 2.85, tl(2.85, BOSS_SLAM_KEYS, BOSS_DEF), { loop: false, userData: { hitTime: 1.68 } });
  add('boss_swipe', 1.15, tl(1.15, BOSS_SWIPE_KEYS, BOSS_DEF), { loop: false, userData: { hitTime: 0.52 } });
  add('boss_roar', 2.1, bossRoar(), { loop: false });
  add('boss_stagger', 0.8, tl(0.8, BOSS_STAGGER_KEYS, BOSS_DEF), { loop: false });
  add('boss_death', 2.2, tl(2.2, BOSS_DEATH_KEYS, BOSS_DEF), { loop: false });
  return clips;
}
