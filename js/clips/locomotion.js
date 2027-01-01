// Clipes de locomoção e ações do corpo (compartilhados entre personagens)
import { makeClip, tl, mirrorFn, TAU, powmax } from './core.js';

// ── IDLE ────────────────────────────────────────────────────
function idlePose(t, d) {
  const w = TAU * t / d;
  const br = Math.sin(w * 2);
  const sway = Math.sin(w);
  const scan = Math.sin(w - 0.8);
  return {
    'pelvis@pos': [0, -0.006 + 0.007 * br, 0],
    pelvis: [0.01, 0.03 * sway, 0.012 * sway],
    spine: [0.022 + 0.014 * br, 0.025 * sway, -0.012 * sway],
    chest: [0.012 + 0.026 * br, 0.02 * sway, 0],
    neck: [-0.015 - 0.012 * br, 0.06 + 0.12 * scan, 0],
    head: [-0.02, 0.05 + 0.17 * scan, 0.018 * sway],
    upperArmL: [0.03 + 0.015 * sway, 0, 0.095 + 0.018 * br],
    forearmL: [-0.15 - 0.02 * br, 0, -0.04],
    handL: [0, 0, 0.05], fingersL: [0.38, 0, 0], thumbL: [0.22, 0, 0],
    upperArmR: [0.03 - 0.015 * sway, 0, -0.095 - 0.018 * br],
    forearmR: [-0.15 - 0.02 * br, 0, 0.04],
    handR: [0, 0, -0.05], fingersR: [0.38, 0, 0], thumbR: [0.22, 0, 0],
    thighL: [-0.02 + 0.012 * sway, 0.02, 0.035], shinL: [0.045, 0, 0], footL: [-0.025, 0, 0],
    thighR: [-0.015 - 0.012 * sway, -0.02, -0.035], shinR: [0.045, 0, 0], footR: [-0.03, 0, 0]
  };
}

// ── WALK ────────────────────────────────────────────────────
function walkPose(t, d, speedMul = 1) {
  const p = TAU * t / d, s = Math.sin(p), c = Math.cos(p);
  const A = 0.5, K = 0.9;
  const thL = -A * c + 0.05, thR = A * c + 0.05;
  const knL = 0.1 + K * powmax(-s, 1.3), knR = 0.1 + K * powmax(s, 1.3);
  return {
    'pelvis@pos': [0.014 * s, -0.036 + 0.022 * Math.cos(2 * p), 0],
    pelvis: [-0.02, -0.075 * c, 0.035 * s],
    spine: [0.045, 0.065 * c, -0.022 * s],
    chest: [0.02, 0.09 * c, 0],
    neck: [-0.03, -0.075 * c, 0],
    head: [-0.02, -0.055 * c, -0.01 * s],
    upperArmL: [0.4 * c, 0, 0.085], forearmL: [-0.3 - 0.14 * Math.max(0, c), 0, -0.035],
    handL: [0, 0, 0.05], fingersL: [0.42, 0, 0], thumbL: [0.25, 0, 0],
    upperArmR: [-0.4 * c, 0, -0.085], forearmR: [-0.3 - 0.14 * Math.max(0, -c), 0, 0.035],
    handR: [0, 0, -0.05], fingersR: [0.42, 0, 0], thumbR: [0.25, 0, 0],
    thighL: [thL, 0, 0.035], shinL: [knL, 0, 0], footL: [0.2 * c - 0.17 * powmax(-s, 1), 0, 0], toeL: [0.15 * powmax(s, 1), 0, 0],
    thighR: [thR, 0, -0.035], shinR: [knR, 0, 0], footR: [-0.2 * c - 0.17 * powmax(s, 1), 0, 0], toeR: [0.15 * powmax(-s, 1), 0, 0]
  };
}

// ── RUN / SPRINT ────────────────────────────────────────────
function runPose(t, d, A = 0.82, K = 1.32, lean = 0.22, armAmp = 0.7, bob = 0.048, basePelvis = -0.05) {
  const p = TAU * t / d, s = Math.sin(p), c = Math.cos(p);
  const thL = -A * c - 0.1, thR = A * c - 0.1;
  const knL = 0.22 + K * powmax(-s, 1.15) + 0.18 * powmax(c, 1.5);
  const knR = 0.22 + K * powmax(s, 1.15) + 0.18 * powmax(-c, 1.5);
  return {
    'pelvis@pos': [0.016 * s, basePelvis + bob * Math.cos(2 * p), 0],
    pelvis: [-0.05, -0.13 * c, 0.035 * s],
    spine: [lean + 0.025 * Math.cos(2 * p), 0.11 * c, -0.03 * s],
    chest: [lean * 0.38, 0.15 * c, -0.015 * s],
    neck: [-lean * 0.72, -0.1 * c, 0],
    head: [-lean * 0.36, -0.08 * c, 0],
    upperArmL: [armAmp * c - 0.1, 0, 0.13], forearmL: [-1.12 - 0.22 * Math.max(0, c), 0, -0.05],
    handL: [-0.18, 0, 0.08], fingersL: [0.65, 0, 0], thumbL: [0.35, 0, 0],
    upperArmR: [-armAmp * c - 0.1, 0, -0.13], forearmR: [-1.12 - 0.22 * Math.max(0, -c), 0, 0.05],
    handR: [-0.18, 0, -0.08], fingersR: [0.65, 0, 0], thumbR: [0.35, 0, 0],
    thighL: [thL, 0, 0.04], shinL: [knL, 0, 0], footL: [0.22 * c - 0.28 * powmax(-s, 1), 0, 0], toeL: [0.22 * powmax(c, 1), 0, 0],
    thighR: [thR, 0, -0.04], shinR: [knR, 0, 0], footR: [-0.22 * c - 0.28 * powmax(s, 1), 0, 0], toeR: [0.22 * powmax(-c, 1), 0, 0]
  };
}

// ── STRAFE (esquerda; direita = espelho) ────────────────────
function strafeLeftPose(t, d, back = false) {
  const p = TAU * t / d, s = Math.sin(p), c = Math.cos(p);
  const liftL = powmax(-s, 1.1), liftR = powmax(s, 1.1);
  return {
    'pelvis@pos': [0.028 * s, -0.045 + 0.02 * Math.cos(2 * p), 0],
    pelvis: [0.03, 0, -0.055 - 0.035 * s],
    spine: [0.06, 0.04 * c, -0.045 - 0.025 * s],
    chest: [0.02, 0.05 * c, -0.02],
    neck: [-0.03, -0.05 * c, 0.04], head: [-0.02, -0.06 * c, 0.04],
    upperArmL: [-0.32, 0, 0.28], forearmL: [-0.72, 0, -0.16], fingersL: [0.5, 0, 0],
    upperArmR: [-0.42, 0, -0.24], forearmR: [-0.86, 0, 0.18], fingersR: [0.5, 0, 0],
    thighL: [-0.13, 0, 0.14 + 0.22 * s], shinL: [0.2 + 0.5 * liftL, 0, 0], footL: [-0.1 * s, 0, -0.08 * s],
    thighR: [-0.1, 0, 0.06 + 0.12 * s], shinR: [0.2 + 0.52 * liftR, 0, 0], footR: [-0.12 * s, 0, 0]
  };
}

// ── CROUCH ──────────────────────────────────────────────────
function crouchBase(breath = 0, sway = 0) {
  return {
    'pelvis@pos': [0.008 * sway, -0.36 + 0.012 * breath, 0.015],
    pelvis: [0.09, 0.025 * sway, 0], spine: [0.3 + 0.02 * breath, 0.03 * sway, 0], chest: [0.13 + 0.02 * breath, 0, 0],
    neck: [-0.28, 0.05 * sway, 0], head: [-0.23, 0.08 * sway, 0],
    thighL: [-1.0, 0.02, 0.075], shinL: [1.6, 0, 0], footL: [-0.6, 0, 0],
    thighR: [-1.0, -0.02, -0.075], shinR: [1.6, 0, 0], footR: [-0.6, 0, 0],
    upperArmL: [-0.65, 0, 0.24], forearmL: [-0.88, 0, -0.12], fingersL: [0.55, 0, 0],
    upperArmR: [-0.72, 0, -0.2], forearmR: [-0.95, 0, 0.12], fingersR: [0.55, 0, 0]
  };
}
function crouchIdlePose(t, d) {
  const w = TAU * t / d, sway = Math.sin(w), breath = Math.sin(w * 2);
  const pose = crouchBase(breath, sway);
  pose.head[1] += 0.13 * Math.sin(w - 0.6); pose.neck[1] += 0.07 * Math.sin(w - 0.6);
  return pose;
}
function crouchWalkPose(t, d) {
  const p = TAU * t / d, s = Math.sin(p), c = Math.cos(p);
  const pose = crouchBase(0.5 * Math.sin(2 * p), s);
  const thL = -1.0 - 0.27 * c, thR = -1.0 + 0.27 * c;
  const knL = 1.6 + 0.17 * powmax(-s, 1) + 0.07 * Math.max(0, c);
  const knR = 1.6 + 0.17 * powmax(s, 1) + 0.07 * Math.max(0, -c);
  pose.thighL = [thL, 0.02, 0.075]; pose.shinL = [knL, 0, 0]; pose.footL = [-(thL + knL) * 0.95 - 0.03, 0, 0];
  pose.thighR = [thR, -0.02, -0.075]; pose.shinR = [knR, 0, 0]; pose.footR = [-(thR + knR) * 0.95 - 0.03, 0, 0];
  pose.upperArmL = [-0.65 + 0.1 * c, 0, 0.24]; pose.upperArmR = [-0.72 - 0.08 * c, 0, -0.2];
  pose['pelvis@pos'] = [0.014 * s, -0.355 + 0.018 * Math.cos(2 * p), 0.015];
  pose.spine = [0.31, -0.06 * c, 0]; pose.chest = [0.13, -0.08 * c, 0];
  return pose;
}

// ── PULO / QUEDA / POUSO ────────────────────────────────────
const JUMP_KEYS = [
  { t: 0, pose: {} },
  { t: 0.14, pose: { 'pelvis@pos': [0, -0.24, 0], pelvis: [0.13, 0, 0], spine: [0.3, 0, 0], chest: [0.12, 0, 0], neck: [-0.25, 0, 0], head: [-0.16, 0, 0], thighL: [-0.95, 0, 0.08], thighR: [-0.95, 0, -0.08], shinL: [1.6, 0, 0], shinR: [1.6, 0, 0], footL: [-0.62, 0, 0], footR: [-0.62, 0, 0], upperArmL: [0.55, 0, 0.2], upperArmR: [0.55, 0, -0.2], forearmL: [-0.25, 0, 0], forearmR: [-0.25, 0, 0] } },
  { t: 0.27, pose: { 'pelvis@pos': [0, 0.04, 0], pelvis: [-0.06, 0, 0], spine: [-0.06, 0, 0], chest: [-0.02, 0, 0], neck: [0.04, 0, 0], head: [0.04, 0, 0], thighL: [-0.08, 0, 0.04], thighR: [-0.22, 0, -0.04], shinL: [0.1, 0, 0], shinR: [0.4, 0, 0], footL: [0.25, 0, 0], footR: [0.1, 0, 0], upperArmL: [-1.05, 0, 0.3], upperArmR: [-1.05, 0, -0.3], forearmL: [-0.35, 0, 0], forearmR: [-0.35, 0, 0] } },
  { t: 0.42, pose: { 'pelvis@pos': [0, 0.02, 0], pelvis: [0.05, 0, 0], spine: [0.08, 0, 0], chest: [0.03, 0, 0], neck: [-0.06, 0, 0], head: [-0.04, 0, 0], thighL: [-0.68, 0, 0.06], thighR: [-0.3, 0, -0.06], shinL: [1.05, 0, 0], shinR: [0.62, 0, 0], footL: [-0.2, 0, 0], footR: [-0.1, 0, 0], upperArmL: [-0.85, 0, 0.42], upperArmR: [-0.8, 0, -0.42], forearmL: [-0.55, 0, 0], forearmR: [-0.55, 0, 0] } },
  { t: 0.62, pose: { 'pelvis@pos': [0, 0.01, 0], pelvis: [0.08, 0, 0], spine: [0.12, 0, 0], chest: [0.04, 0, 0], neck: [-0.08, 0, 0], head: [-0.05, 0, 0], thighL: [-0.36, 0, 0.06], thighR: [-0.18, 0, -0.06], shinL: [0.5, 0, 0], shinR: [0.36, 0, 0], footL: [-0.1, 0, 0], footR: [-0.08, 0, 0], upperArmL: [-0.58, 0, 0.45], upperArmR: [-0.55, 0, -0.45], forearmL: [-0.45, 0, 0], forearmR: [-0.45, 0, 0] } },
  { t: 0.77, pose: { 'pelvis@pos': [0, -0.22, 0], pelvis: [0.14, 0, 0], spine: [0.28, 0, 0], chest: [0.11, 0, 0], neck: [-0.22, 0, 0], head: [-0.14, 0, 0], thighL: [-0.9, 0, 0.08], thighR: [-0.9, 0, -0.08], shinL: [1.52, 0, 0], shinR: [1.52, 0, 0], footL: [-0.58, 0, 0], footR: [-0.58, 0, 0], upperArmL: [-0.2, 0, 0.36], upperArmR: [-0.2, 0, -0.36], forearmL: [-0.6, 0, 0], forearmR: [-0.6, 0, 0] } },
  { t: 0.9, pose: {} }
];
const LAND_KEYS = [
  { t: 0, pose: { 'pelvis@pos': [0, -0.2, 0], pelvis: [0.13, 0, 0], spine: [0.26, 0, 0], chest: [0.1, 0, 0], neck: [-0.2, 0, 0], head: [-0.12, 0, 0], thighL: [-0.86, 0, 0.08], thighR: [-0.86, 0, -0.08], shinL: [1.46, 0, 0], shinR: [1.46, 0, 0], footL: [-0.56, 0, 0], footR: [-0.56, 0, 0] } },
  { t: 0.16, pose: { 'pelvis@pos': [0, -0.09, 0], pelvis: [0.06, 0, 0], spine: [0.13, 0, 0], chest: [0.05, 0, 0], thighL: [-0.45, 0, 0.05], thighR: [-0.45, 0, -0.05], shinL: [0.82, 0, 0], shinR: [0.82, 0, 0], footL: [-0.32, 0, 0], footR: [-0.32, 0, 0] } },
  { t: 0.4, pose: {} }
];
function fallPose(t, d) {
  const w = TAU * t / d, s = Math.sin(w);
  return {
    'pelvis@pos': [0.01 * s, 0.01, 0], pelvis: [-0.04, 0.03 * s, 0.02 * s], spine: [-0.05, 0.04 * s, 0], chest: [-0.03, 0.04 * s, 0],
    neck: [0.06, -0.04 * s, 0], head: [0.08, -0.04 * s, 0],
    upperArmL: [-0.55 + 0.12 * s, 0, 0.72], forearmL: [-0.5, 0, -0.1], upperArmR: [-0.5 - 0.12 * s, 0, -0.72], forearmR: [-0.5, 0, 0.1],
    fingersL: [0.35, 0, 0], fingersR: [0.35, 0, 0],
    thighL: [-0.38 + 0.12 * s, 0, 0.14], shinL: [0.72 + 0.12 * s, 0, 0], footL: [-0.25, 0, 0],
    thighR: [-0.2 - 0.12 * s, 0, -0.14], shinR: [0.52 - 0.12 * s, 0, 0], footR: [-0.22, 0, 0]
  };
}

// ── DANO / MORTE ────────────────────────────────────────────
const HIT_KEYS = [
  { t: 0, pose: {} },
  { t: 0.07, pose: { 'pelvis@pos': [0.03, -0.035, -0.04], pelvis: [-0.08, 0.14, -0.06], spine: [-0.16, 0.24, 0.12], chest: [-0.12, 0.22, 0.08], neck: [0.12, -0.2, -0.12], head: [0.16, -0.25, -0.12], upperArmL: [-0.25, 0, 0.48], forearmL: [-0.7, 0, 0], upperArmR: [-0.15, 0, -0.4], forearmR: [-0.6, 0, 0], thighL: [-0.2, 0, 0.06], shinL: [0.35, 0, 0], thighR: [0.12, 0, -0.06], shinR: [0.22, 0, 0] } },
  { t: 0.2, pose: { 'pelvis@pos': [-0.015, -0.02, -0.02], pelvis: [0.04, -0.06, 0.03], spine: [0.1, -0.1, -0.05], chest: [0.06, -0.08, -0.03], head: [0.06, 0.1, 0.06], upperArmL: [0.08, 0, 0.24], forearmL: [-0.4, 0, 0], upperArmR: [0.1, 0, -0.24], forearmR: [-0.4, 0, 0] } },
  { t: 0.42, pose: {} }
];
const DEATH_KEYS = [
  { t: 0, pose: {} },
  { t: 0.16, pose: { 'pelvis@pos': [0, -0.05, -0.04], spine: [0.05, -0.2, 0.12], chest: [-0.15, -0.2, 0], neck: [0.1, 0.2, 0.1], head: [0.15, 0.28, 0.16], upperArmL: [-0.8, 0, 0.55], forearmL: [-0.7, 0, -0.1], upperArmR: [-0.65, 0, -0.5], forearmR: [-0.65, 0, 0.1], thighL: [-0.25, 0, 0.08], shinL: [0.45, 0, 0], thighR: [-0.15, 0, -0.08], shinR: [0.35, 0, 0] } },
  { t: 0.48, pose: { 'pelvis@pos': [0, -0.33, -0.04], pelvis: [-0.28, 0, 0.1], spine: [0.18, 0, 0.06], chest: [0.12, 0, 0], neck: [-0.05, 0.1, 0.1], head: [-0.05, 0.15, 0.12], thighL: [-0.42, 0, 0.12], shinL: [0.85, 0, 0], footL: [-0.35, 0, 0], thighR: [-0.3, 0, -0.12], shinR: [0.75, 0, 0], footR: [-0.32, 0, 0], upperArmL: [-0.35, 0, 0.72], forearmL: [-0.45, 0, -0.1], upperArmR: [-0.25, 0, -0.65], forearmR: [-0.45, 0, 0.1] } },
  { t: 0.86, pose: { 'pelvis@pos': [0, -0.81, -0.16], pelvis: [-1.43, 0.08, 0.06], spine: [0.14, 0.06, 0.04], chest: [0.05, 0.03, 0], neck: [-0.12, 0.12, 0.08], head: [-0.16, 0.3, 0.1], thighL: [-0.24, 0, 0.2], shinL: [0.5, 0, 0], footL: [0.25, 0, 0], thighR: [0.08, 0, -0.12], shinR: [0.28, 0, 0], footR: [0.25, 0, 0], upperArmL: [-0.12, 0, 0.95], forearmL: [-0.3, 0, -0.1], upperArmR: [-0.15, 0, -0.85], forearmR: [-0.35, 0, 0.1], fingersL: [0.25, 0, 0], fingersR: [0.25, 0, 0] } },
  { t: 1.3, pose: { 'pelvis@pos': [0, -0.82, -0.16], pelvis: [-1.45, 0.08, 0.06], spine: [0.1, 0.06, 0.04], chest: [0.03, 0.03, 0], neck: [-0.15, 0.12, 0.08], head: [-0.2, 0.35, 0.14], thighL: [-0.18, 0, 0.24], shinL: [0.42, 0, 0], footL: [0.3, 0, 0], thighR: [0.12, 0, -0.14], shinR: [0.22, 0, 0], footR: [0.3, 0, 0], upperArmL: [-0.08, 0, 1.02], forearmL: [-0.25, 0, -0.1], upperArmR: [-0.1, 0, -0.92], forearmR: [-0.3, 0, 0.1], fingersL: [0.2, 0, 0], fingersR: [0.2, 0, 0] } }
];

export function buildLocomotionClips() {
  const clips = [];
  const add = (name, dur, fn, opts) => clips.push(makeClip(name, dur, fn, opts));
  add('idle', 3.0, idlePose);
  add('walk', 1.0, (t, d) => walkPose(t, d));
  add('run', 0.66, (t, d) => runPose(t, d, 0.82, 1.32, 0.22, 0.7, 0.048, -0.05));
  add('sprint', 0.52, (t, d) => runPose(t, d, 1.02, 1.52, 0.34, 0.9, 0.06, -0.075));
  add('walkBack', 1.05, (t, d) => {
    const p = TAU * t / d, s = Math.sin(p), c = Math.cos(p);
    return {
      'pelvis@pos': [0.01 * s, -0.035 + 0.02 * Math.cos(2 * p), 0], pelvis: [0.02, 0.06 * c, 0.03 * s],
      spine: [-0.03, -0.05 * c, -0.02 * s], chest: [0, -0.06 * c, 0], neck: [0.04, 0.05 * c, 0], head: [0.03, 0.05 * c, 0],
      upperArmL: [-0.24 * c, 0, 0.12], forearmL: [-0.45, 0, -0.04], upperArmR: [0.24 * c, 0, -0.12], forearmR: [-0.45, 0, 0.04],
      fingersL: [0.5, 0, 0], fingersR: [0.5, 0, 0],
      thighL: [0.36 * c + 0.03, 0, 0.035], shinL: [0.12 + 0.62 * powmax(s, 1.2), 0, 0], footL: [-0.14 * c - 0.18 * powmax(s, 1), 0, 0],
      thighR: [-0.36 * c + 0.03, 0, -0.035], shinR: [0.12 + 0.62 * powmax(-s, 1.2), 0, 0], footR: [0.14 * c - 0.18 * powmax(-s, 1), 0, 0]
    };
  });
  add('strafeL', 0.92, (t, d) => strafeLeftPose(t, d));
  add('strafeR', 0.92, mirrorFn((t, d) => strafeLeftPose(t, d)));
  add('crouchIdle', 3.0, crouchIdlePose);
  add('crouchWalk', 1.1, crouchWalkPose);
  add('jump', 0.9, tl(0.9, JUMP_KEYS), { loop: false });
  add('fall', 0.8, fallPose);
  add('land', 0.4, tl(0.4, LAND_KEYS), { loop: false });
  add('hit', 0.42, tl(0.42, HIT_KEYS), { loop: false });
  add('death', 1.3, tl(1.3, DEATH_KEYS), { loop: false });
  return clips;
}
