// ─────────────────────────────────────────────────────────────
// RIGS — esqueleto hierárquico, skinning GPU (até 4 influências),
// geometria procedural e blendshapes faciais.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, smoothstep, TAU, _v1, _q1 } from './utils.js';

// [nome, pai, posição local]
export const SKELETON_DEF = [
  ['root', null, [0, 0, 0]],
  ['pelvis', 'root', [0, 0.95, 0]],
  ['spine', 'pelvis', [0, 0.14, 0]],
  ['chest', 'spine', [0, 0.18, 0]],
  ['neck', 'chest', [0, 0.2, 0]],
  ['head', 'neck', [0, 0.1, 0]],
  ['jaw', 'head', [0, 0.065, 0.025]],
  ['clavicleL', 'chest', [0.055, 0.155, 0]],
  ['upperArmL', 'clavicleL', [0.125, 0, 0]],
  ['forearmL', 'upperArmL', [0, -0.27, 0]],
  ['handL', 'forearmL', [0, -0.25, 0]],
  ['fingersL', 'handL', [0, -0.085, 0]],
  ['thumbL', 'handL', [-0.04, -0.03, 0.02]],
  ['clavicleR', 'chest', [-0.055, 0.155, 0]],
  ['upperArmR', 'clavicleR', [-0.125, 0, 0]],
  ['forearmR', 'upperArmR', [0, -0.27, 0]],
  ['handR', 'forearmR', [0, -0.25, 0]],
  ['fingersR', 'handR', [0, -0.085, 0]],
  ['thumbR', 'handR', [0.04, -0.03, 0.02]],
  ['thighL', 'pelvis', [0.105, -0.06, 0]],
  ['shinL', 'thighL', [0, -0.44, 0]],
  ['footL', 'shinL', [0, -0.43, 0]],
  ['toeL', 'footL', [0, -0.03, 0.12]],
  ['thighR', 'pelvis', [-0.105, -0.06, 0]],
  ['shinR', 'thighR', [0, -0.44, 0]],
  ['footR', 'shinR', [0, -0.43, 0]],
  ['toeR', 'footR', [0, -0.03, 0.12]]
];

export const BONE_NAMES = SKELETON_DEF.map(d => d[0]);
export const UPPER_BONES = new Set(['chest', 'neck', 'head', 'jaw', 'clavicleL', 'upperArmL', 'forearmL', 'handL', 'fingersL', 'thumbL', 'clavicleR', 'upperArmR', 'forearmR', 'handR', 'fingersR', 'thumbR']);
export const LOWER_BONES = new Set(['root', 'pelvis', 'spine', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR']);
export const MORPH_NAMES = ['jawOpen', 'anger', 'fear', 'surprise', 'pain', 'death'];

// Posições de repouso no espaço do personagem
export const BONE_REST = {};
{
  const byName = Object.fromEntries(SKELETON_DEF.map(d => [d[0], d]));
  const resolve = (name) => {
    if (BONE_REST[name]) return BONE_REST[name];
    const [, parent, local] = byName[name];
    // resolve() devolve Vector3; soma-se componente a componente.
    const p = parent ? resolve(parent) : { x: 0, y: 0, z: 0 };
    const v = new THREE.Vector3(p.x + local[0], p.y + local[1], p.z + local[2]);
    BONE_REST[name] = v;
    return v;
  };
  BONE_NAMES.forEach(resolve);
}

const HEAD_POS = BONE_REST.head;

export const LOOK_PRESETS = {
  player: {
    skin: '#b98263', hair: '#2a211c', top: '#36413c', topDark: '#20282a', pants: '#252a31',
    boots: '#16181b', accent: '#d86a2c', glove: '#1c1e21', belt: '#1a1c1f', vest: '#1c2225',
    hairStyle: 'short', vestOn: true, backpack: true, sleeves: 'full', scarfTail: '#b9432b',
    bulk: 1.0, chest: 1.0, scale: 1.0, roughness: 0.86
  },
  elena: {
    skin: '#d29d7d', hair: '#7a3b25', top: '#2f6d75', topDark: '#1c3e47', pants: '#2c3340',
    boots: '#3b2a21', accent: '#f0d9b5', glove: '#d29d7d', belt: '#3b2a21', vest: null,
    hairStyle: 'bob', sleeves: 'full', scarf: '#e9dcc3', bulk: 0.9, chest: 0.92, scale: 0.96, roughness: 0.9
  },
  walker: {
    skin: '#7f917c', hair: '#241d1a', top: '#48504f', topDark: '#222627', pants: '#2e3238',
    boots: '#231f1b', accent: '#6b2b25', glove: '#7f917c', belt: '#1d1b19',
    hairStyle: 'zombie', sleeves: 'torn', zombie: true, blood: 0.8, tornPants: true,
    bulk: 1.0, chest: 1.0, scale: 1.0, roughness: 0.78, glowEyes: '#ffe08a'
  },
  walker2: {
    skin: '#8e8f81', hair: '#3a2e25', top: '#6b3a34', topDark: '#34211f', pants: '#30323a',
    boots: '#1e1a18', accent: '#9b8c6a', glove: '#8e8f81', belt: '#211d1a',
    hairStyle: 'zombie', sleeves: 'torn', zombie: true, blood: 0.65, tornPants: true,
    bulk: 0.97, chest: 0.97, scale: 0.97, roughness: 0.8, glowEyes: '#ffd57a'
  },
  runner: {
    skin: '#a1a89a', hair: '#2b2724', top: '#8eaab4', topDark: '#516c76', pants: '#73848c',
    boots: '#3b4b52', accent: '#7a2620', glove: '#a1a89a', belt: '#3c4a50',
    hairStyle: 'zombie', sleeves: 'torn', zombie: true, blood: 1.0, gown: true,
    bulk: 0.82, chest: 0.86, scale: 0.94, roughness: 0.74, glowEyes: '#ff9d4d'
  },
  brute: {
    skin: '#73786b', hair: '#1f1b19', top: '#2e3437', topDark: '#171a1c', pants: '#25292d',
    boots: '#141517', accent: '#a33b2b', glove: '#33383b', belt: '#141517', armor: '#3c4044',
    hairStyle: 'zombie', sleeves: 'none', zombie: true, blood: 1.1, vestOn: true, armor: 1,
    bulk: 1.22, chest: 1.2, scale: 1.24, roughness: 0.73, glowEyes: '#ff8a3a', weapon: 'pipe'
  },
  boss: {
    skin: '#7b8377', hair: '#141416', top: '#25252a', topDark: '#121316', pants: '#1a1b20',
    boots: '#0d0e10', accent: '#a31f1b', glove: '#2a2625', belt: '#0d0e10', apron: '#3a2b24',
    hairStyle: 'boss', mask: true, sleeves: 'none', zombie: true, blood: 1.2, armor: 1,
    bulk: 1.42, chest: 1.42, scale: 1.58, roughness: 0.68, glowEyes: '#ff3a22', weapon: 'cleaver'
  }
};

function shade(color, f) {
  const c = new THREE.Color(color);
  c.multiplyScalar(f);
  return c;
}

class RigBuilder {
  constructor() {
    this.parts = [];
    this.boneIndex = new Map(BONE_NAMES.map((n, i) => [n, i]));
  }

  _push(geo, color, matrix, weights, kind) {
    const indexed = !!geo.index;
    const g = indexed ? geo.toNonIndexed() : geo;
    if (indexed) geo.dispose();
    if (matrix) g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    }
    const pos = g.attributes.position;
    const count = pos.count;
    const col = color instanceof THREE.Color ? color : new THREE.Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const si = new Uint16Array(count * 4);
    const sw = new Float32Array(count * 4);
    const tmp = [];
    for (let i = 0; i < count; i++) {
      let list = weights;
      if (typeof weights === 'function') list = weights(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (!Array.isArray(list)) list = [[list, 1]];
      // list: [[boneName, w], ...] — até 4 influências, normalizadas
      let sum = 0;
      for (let k = 0; k < Math.min(4, list.length); k++) sum += Math.max(0, list[k][1]);
      if (sum <= 0) { si[i * 4] = this.boneIndex.get('pelvis'); sw[i * 4] = 1; continue; }
      for (let k = 0; k < Math.min(4, list.length); k++) {
        si[i * 4 + k] = this.boneIndex.get(list[k][0]);
        sw[i * 4 + k] = Math.max(0, list[k][1]) / sum;
      }
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.deleteAttribute('uv');
    this.parts.push({ geo: g, count, kind: kind || 'body' });
    return g;
  }

  sphere(center, radii, color, weights, opts = {}) {
    const r = Array.isArray(radii) ? radii : [radii, radii, radii];
    const geo = new THREE.SphereGeometry(1, opts.segs || 10, opts.segs ? Math.max(6, opts.segs - 2) : 8);
    _v1.set(center[0], center[1], center[2]);
    _q1.identity();
    if (opts.rot) _q1.setFromEuler(new THREE.Euler(opts.rot[0], opts.rot[1], opts.rot[2]));
    const m = new THREE.Matrix4().compose(_v1, _q1, new THREE.Vector3(r[0], r[1], r[2]));
    return this._push(geo, color, m, weights, opts.kind);
  }

  box(center, size, color, weights, opts = {}) {
    const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
    _v1.set(center[0], center[1], center[2]);
    _q1.identity();
    if (opts.rot) _q1.setFromEuler(new THREE.Euler(opts.rot[0], opts.rot[1], opts.rot[2]));
    const m = new THREE.Matrix4().compose(_v1, _q1, new THREE.Vector3(1, 1, 1));
    return this._push(geo, color, m, weights, opts.kind);
  }

  // Cilindro/cone de p1 (raio r1) até p2 (raio r2)
  cylinder(p1, p2, r1, r2, color, weights, opts = {}) {
    const a = new THREE.Vector3(p1[0], p1[1], p1[2]);
    const b = new THREE.Vector3(p2[0], p2[1], p2[2]);
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    const geo = new THREE.CylinderGeometry(r2, r1, len, opts.radial || 9, opts.heightSeg || 1, !!opts.open);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
    return this._push(geo, color, m, weights, opts.kind);
  }
}

// ── Pesos suaves para o tronco (pelvis ↔ spine ↔ chest) ────
const torsoWeights = (x, y) => {
  const chest = smoothstep(1.16, 1.33, y);
  const pelvis = 1 - smoothstep(1.01, 1.13, y);
  const spine = Math.max(0, 1 - chest - pelvis);
  return [['chest', chest], ['spine', spine], ['pelvis', pelvis]];
};
const collarWeights = (x, y) => {
  const chest = smoothstep(1.12, 1.3, y);
  return [['chest', chest], ['spine', Math.max(0, 1 - chest)]];
};

export function buildCharacterGeometry(look) {
  const B = new RigBuilder();
  const L = look;
  const b = L.bulk ?? 1;
  const ch = L.chest ?? b;
  const skin = new THREE.Color(L.skin);
  const skinDark = shade(L.skin, 0.78);
  const top = new THREE.Color(L.top);
  const topDark = new THREE.Color(L.topDark || L.top);
  const pants = new THREE.Color(L.pants);
  const pantsDark = shade(L.pants, 0.72);
  const boots = new THREE.Color(L.boots);
  const accent = new THREE.Color(L.accent);
  const glove = new THREE.Color(L.glove || L.skin);
  const blood = new THREE.Color('#4e120f');
  const bloodBright = new THREE.Color('#741b16');
  const belt = new THREE.Color(L.belt || '#18191b');

  // ── Pelve / quadril ───────────────────────────────────────
  B.sphere([0, 0.965, 0], [0.168 * b, 0.125, 0.118 * b], pants, 'pelvis');
  B.cylinder([0, 1.0, 0], [0, 1.045, 0], 0.166 * b, 0.162 * b, belt, [['pelvis', 0.75], ['spine', 0.25]], { radial: 12 });
  B.box([0, 1.025, 0.115 * b], [0.065, 0.05, 0.028], accent, 'pelvis');
  if (!L.apron) {
    B.box([-0.11 * b, 0.985, 0.095 * b], [0.07, 0.09, 0.04], pantsDark, 'pelvis');
    B.box([0.115 * b, 0.985, 0.095 * b], [0.065, 0.085, 0.04], pantsDark, 'pelvis');
  }

  // ── Tronco (pesos suaves em 3 ossos) ──────────────────────
  B.cylinder([0, 1.03, 0], [0, 1.49, 0], 0.152 * b, 0.21 * b * ch, top, torsoWeights, { radial: 14, heightSeg: 5 });
  // ombros
  B.sphere([-0.175 * b * ch, 1.455, 0], [0.085 * ch, 0.07, 0.105 * b], top, torsoWeights);
  B.sphere([0.175 * b * ch, 1.455, 0], [0.085 * ch, 0.07, 0.105 * b], top, torsoWeights);

  if (L.gown) {
    // avental de hospital esfarrapado
    B.cylinder([0, 0.62, 0], [0, 1.06, 0], 0.215, 0.175 * b, top, [['pelvis', 0.75], ['thighL', 0.125], ['thighR', 0.125]], { radial: 12, heightSeg: 3, open: true });
    B.sphere([0, 0.63, 0.02], [0.212, 0.03, 0.17], top, [['pelvis', 0.7], ['thighL', 0.15], ['thighR', 0.15]]);
  } else if (!L.zombie || L.apron) {
    // barra da jaqueta / casaco
    B.cylinder([0, 0.94, 0], [0, 1.055, 0], 0.175 * b, 0.16 * b, top, [['pelvis', 0.4], ['spine', 0.6]], { radial: 12, open: true });
  }

  if (L.apron) {
    const apron = new THREE.Color(L.apron);
    B.box([0, 1.24, 0.135 * b], [0.33 * ch, 0.5, 0.04], apron, torsoWeights);
    B.box([0, 0.93, 0.14 * b], [0.32 * b, 0.34, 0.04], apron, [['pelvis', 0.85], ['thighL', 0.075], ['thighR', 0.075]]);
    B.box([0, 1.42, 0.145 * b], [0.2, 0.05, 0.03], shade(L.apron, 0.65), torsoWeights);
    // manchas de sangue no avental
    B.sphere([-0.07, 1.2, 0.16 * b], [0.085, 0.13, 0.014], blood, torsoWeights);
    B.sphere([0.08, 1.04, 0.165 * b], [0.075, 0.095, 0.014], bloodBright, [['pelvis', 0.85], ['thighL', 0.075], ['thighR', 0.075]]);
    B.sphere([0.02, 1.33, 0.16 * b], [0.035, 0.055, 0.014], blood, torsoWeights);
  } else if (L.vestOn) {
    const vest = new THREE.Color(L.vest || topDark);
    B.box([0, 1.315, 0.095 * b], [0.325 * ch, 0.27, 0.1 * b], vest, torsoWeights);
    B.box([-0.088, 1.2, 0.152 * b], [0.085, 0.105, 0.055], shade(L.vest || topDark, 0.8), torsoWeights);
    B.box([0.088, 1.2, 0.152 * b], [0.085, 0.105, 0.055], shade(L.vest || topDark, 0.8), torsoWeights);
    B.box([0, 1.27, 0.15 * b], [0.024, 0.22, 0.022], topDark, torsoWeights);
    B.box([-0.06, 1.395, 0.152 * b], [0.07, 0.035, 0.02], accent, torsoWeights);
    B.box([0.065, 1.395, 0.152 * b], [0.025, 0.035, 0.02], accent, torsoWeights);
    // tiras dos ombros
    B.box([-0.11 * ch, 1.44, 0.11 * b], [0.055, 0.04, 0.12], vest, torsoWeights);
    B.box([0.11 * ch, 1.44, 0.11 * b], [0.055, 0.04, 0.12], vest, torsoWeights);
  } else {
    // zíper / gola
    B.box([0, 1.3, 0.165 * b], [0.02, 0.33, 0.02], topDark, torsoWeights);
    B.box([-0.065, 1.445, 0.131 * b], [0.105, 0.05, 0.035], topDark, torsoWeights, { rot: [0.25, 0, -0.3] });
    B.box([0.065, 1.445, 0.131 * b], [0.105, 0.05, 0.035], topDark, torsoWeights, { rot: [0.25, 0, 0.3] });
  }

  if (L.backpack) {
    const pack = shade(L.topDark || L.top, 0.8);
    B.box([0, 1.29, -0.16 * b], [0.3, 0.36, 0.17], pack, torsoWeights);
    B.sphere([0, 1.51, -0.155], [0.17, 0.065, 0.09], accent, torsoWeights, { rot: [0, 0, 0] });
    B.box([-0.11 * ch, 1.37, 0.155 * b], [0.04, 0.33, 0.025], accent, torsoWeights);
    B.box([0.11 * ch, 1.37, 0.155 * b], [0.04, 0.33, 0.025], accent, torsoWeights);
    B.box([0, 1.2, -0.252 * b], [0.2, 0.13, 0.05], topDark, torsoWeights);
  }

  // sangue no tronco
  if (L.blood) {
    B.sphere([0.07 * b, 1.3, 0.163 * (L.vestOn ? b : 1)], [0.09, 0.11, 0.012], blood, torsoWeights);
    B.sphere([-0.08 * b, 1.13, 0.145 * b], [0.06, 0.085, 0.012], bloodBright, torsoWeights);
    B.sphere([0.12 * b, 1.08, 0.125 * b], [0.045, 0.06, 0.012], blood, torsoWeights);
  }

  // ── Pernas ────────────────────────────────────────────────
  for (const s of [1, -1]) {
    const side = s > 0 ? 'L' : 'R';
    const thigh = 'thigh' + side, shin = 'shin' + side, foot = 'foot' + side;
    const hx = 0.105 * b;
    const hipW = (x, y) => { const p = 0.38 * smoothstep(0.86, 0.99, y); return [[thigh, 1 - p], ['pelvis', p]]; };
    B.cylinder([s * 0.098 * b, 0.91, 0], [s * hx, 0.47, 0], 0.098 * b, 0.078 * b, pants, hipW, { radial: 10, heightSeg: 3 });
    // bolso cargo
    if (!L.gown) B.box([s * (hx + 0.062 * b), 0.67, 0.02], [0.045, 0.13, 0.105], pantsDark, thigh);
    B.sphere([s * hx, 0.45, 0.008], [0.08 * b, 0.08 * b, 0.085 * b], pantsDark, shin);
    const shinColor = L.tornPants ? (L.zombie ? skinDark : pants) : pants;
    B.cylinder([s * hx, 0.45, 0], [s * hx, 0.16, 0], 0.076 * b, 0.058 * b, shinColor, shin, { radial: 9 });
    if (L.tornPants && L.zombie) {
      // carne exposta
      B.sphere([s * (hx + 0.03), 0.32, 0.045], [0.04, 0.075, 0.025], bloodBright, shin);
    }
    // bota
    B.cylinder([s * hx, 0.33, 0], [s * hx, 0.075, 0], 0.082 * b, 0.076 * b, boots, shin, { radial: 10 });
    B.cylinder([s * hx, 0.335, 0], [s * hx, 0.3, 0], 0.087 * b, 0.085 * b, shade(L.boots, 0.7), shin, { radial: 10 });
    B.sphere([s * hx, 0.06, 0.02], [0.072 * b, 0.062, 0.075], boots, foot);
    B.box([s * hx, 0.048, 0.075], [0.118 * b, 0.092, 0.255], boots, foot);
    B.box([s * hx, 0.058, 0.165], [0.108 * b, 0.068, 0.095], shade(L.boots, 1.25), foot);
    B.box([s * hx, 0.012, 0.07], [0.124 * b, 0.025, 0.28], shade('#0b0b0d', 1), foot);
  }

  // ── Braços ────────────────────────────────────────────────
  const armX = 0.18 * b * (0.92 + 0.08 * ch);
  for (const s of [1, -1]) {
    const side = s > 0 ? 'L' : 'R';
    const clav = 'clavicle' + side, up = 'upperArm' + side, fore = 'forearm' + side, hand = 'hand' + side;
    const sh = [s * armX, 1.425, 0];
    const el = [s * (armX + 0.012), 1.16, 0.005];
    const wr = [s * (armX + 0.016), 0.915, 0.012];
    const sleeveUpper = L.sleeves === 'full' || L.sleeves === 'torn';
    const upperColor = sleeveUpper ? top : skin;
    const foreColor = L.sleeves === 'full' ? topDark : (L.sleeves === 'none' ? skin : skinDark);
    // ombro
    B.sphere(sh, [0.085 * b * (0.85 + 0.15 * ch), 0.085 * b, 0.085 * b], sleeveUpper ? top : skin, [[up, 0.7], [clav, 0.3]]);
    if (L.armor) {
      B.sphere([s * (armX + s * 0.005), 1.45, 0], [0.12 * b, 0.075, 0.115 * b], new THREE.Color(L.armor), [[up, 0.55], [clav, 0.45]]);
      if (L.weapon === 'cleaver') {
        B.box([s * (armX + s * 0.03), 1.49, 0], [0.055, 0.11, 0.2], shade('#4b4e52', 0.85), [[up, 0.6], [clav, 0.4]], { rot: [0, 0, s * -0.3] });
      }
    }
    // braço
    B.cylinder(sh, el, 0.068 * b, 0.056 * b, upperColor, up, { radial: 9, heightSeg: 2 });
    B.sphere(el, [0.058 * b, 0.06 * b, 0.06 * b], foreColor, fore);
    B.cylinder(el, [s * (armX + 0.014), 1.24, 0.008], 0.056 * b, 0.052 * b, sleeveUpper && L.sleeves === 'torn' ? top : foreColor, fore, { radial: 9 });
    B.cylinder([s * (armX + 0.014), 1.24, 0.008], wr, 0.05 * b, 0.042 * b, foreColor, fore, { radial: 9 });
    // punho / luva
    B.cylinder([s * (armX + 0.016), 0.93, 0.01], [s * (armX + 0.016), 0.895, 0.012], 0.05 * b, 0.047 * b, sleeveUpper ? accent : skinDark, fore, { radial: 9 });
    B.sphere([s * (armX + 0.016), 0.855, 0.012], [0.048 * b, 0.065, 0.04 * b], glove, hand);
    // dedos simplificados
    B.box([s * (armX + 0.012), 0.792, 0.018], [0.07 * b, 0.075, 0.052], glove, 'fingers' + side, { rot: [-0.15, 0, 0] });
    B.box([s * (armX - 0.022), 0.84, 0.038], [0.03, 0.062, 0.034], glove, 'thumb' + side, { rot: [0.2, 0, s * 0.35] });
    // nós dos dedos (detalhe)
    B.sphere([s * (armX + 0.012), 0.77, 0.03], [0.038 * b, 0.026, 0.032], shade(glove.r > 0.3 ? '#8c8c8c' : '#111214', 1), 'fingers' + side);
    // sangue nas mãos/antebraços
    if (L.blood) {
      B.sphere([s * (armX + 0.03), 1.05, 0.025], [0.035, 0.06, 0.035], bloodBright, fore);
      B.sphere([s * (armX + 0.02), 0.84, 0.04], [0.04, 0.04, 0.03], blood, hand);
    }
  }

  // ── Pescoço e cabeça ──────────────────────────────────────
  B.cylinder([0, 1.455, 0], [0, 1.59, 0], 0.062, 0.055, skinDark, (x, y) => [['neck', smoothstep(1.45, 1.53, y)], ['chest', 1 - smoothstep(1.45, 1.53, y)]], { radial: 10 });
  if (L.scarf) {
    const sc = new THREE.Color(L.scarf);
    B.cylinder([0, 1.455, 0.005], [0, 1.52, 0.005], 0.11, 0.095, sc, [['chest', 0.4], ['neck', 0.6]], { radial: 12 });
    B.box([-0.08, 1.32, 0.14], [0.075, 0.3, 0.035], sc, torsoWeights, { rot: [0.05, 0, 0.08] });
  }
  if (L.scarfTail) {
    B.cylinder([0, 1.47, 0], [0, 1.53, 0], 0.096, 0.085, new THREE.Color(L.scarfTail), [['chest', 0.5], ['neck', 0.5]], { radial: 12 });
    B.box([0.085, 1.36, 0.13], [0.07, 0.25, 0.035], new THREE.Color(L.scarfTail), torsoWeights, { rot: [0.05, 0, -0.08] });
  }

  const hc = [0, 1.69, 0.005];
  B.sphere(hc, [0.108, 0.133, 0.118], skin, 'head', { segs: 14 });
  // orelhas
  B.sphere([-0.108, 1.688, 0.0], [0.022, 0.04, 0.028], skinDark, 'head');
  B.sphere([0.108, 1.688, 0.0], [0.022, 0.04, 0.028], skinDark, 'head');
  // nariz
  B.sphere([0, 1.675, 0.118], [0.024, 0.038, 0.03], skin, 'head');
  // maçãs do rosto
  B.sphere([-0.058, 1.662, 0.085], [0.035, 0.032, 0.03], skin, 'head');
  B.sphere([0.058, 1.662, 0.085], [0.035, 0.032, 0.03], skin, 'head');

  // mandíbula (osso jaw + blendshape jawOpen)
  B.box([0, 1.61, 0.062], [0.118, 0.058, 0.1], shade(L.skin, 0.93), 'jaw', { kind: 'jaw' });
  B.sphere([0, 1.6, 0.095], [0.064, 0.034, 0.038], shade(L.skin, 0.95), 'jaw', { kind: 'jaw' });
  // boca: lábio superior escuro, dentes e língua
  B.box([0, 1.648, 0.108], [0.078, 0.018, 0.026], new THREE.Color(L.zombie ? '#2a0c0b' : '#7a3c33'), 'head', { kind: 'upperLip' });
  B.box([0, 1.641, 0.118], [0.056, 0.012, 0.014], new THREE.Color(L.teeth || '#d9cfb8'), 'head', { kind: 'upperLip' });
  B.box([0, 1.628, 0.118], [0.052, 0.014, 0.016], new THREE.Color(L.teeth || '#cdbf9f'), 'jaw', { kind: 'lowerTeeth' });
  B.box([0, 1.62, 0.082], [0.055, 0.012, 0.04], new THREE.Color('#551418'), 'jaw', { kind: 'jaw' });
  if (L.zombie) {
    B.sphere([0.028, 1.602, 0.104], [0.04, 0.03, 0.02], bloodBright, 'jaw', { kind: 'jaw' });
    B.sphere([-0.05, 1.64, 0.108], [0.02, 0.025, 0.018], blood, 'jaw', { kind: 'jaw' });
  }

  if (!L.mask) {
    // olhos
    B.sphere([-0.043, 1.7, 0.098], [0.023, 0.018, 0.016], new THREE.Color(L.zombie ? '#d7cf9f' : '#e7dfd0'), 'head');
    B.sphere([0.043, 1.7, 0.098], [0.023, 0.018, 0.016], new THREE.Color(L.zombie ? '#d7cf9f' : '#e7dfd0'), 'head');
    B.sphere([-0.043, 1.7, 0.111], [0.0105, 0.0105, 0.007], new THREE.Color(L.zombie ? '#2a1a0a' : '#2a211d'), 'head');
    B.sphere([0.043, 1.7, 0.111], [0.0105, 0.0105, 0.007], new THREE.Color(L.zombie ? '#2a1a0a' : '#2a211d'), 'head');
    // pálpebras (blendshapes)
    B.box([-0.043, 1.719, 0.101], [0.052, 0.024, 0.028], shade(L.skin, 0.86), 'head', { kind: 'eyelidL' });
    B.box([0.043, 1.719, 0.101], [0.052, 0.024, 0.028], shade(L.skin, 0.86), 'head', { kind: 'eyelidR' });
    // sobrancelhas
    const browCol = L.zombie ? shade(L.hair, 0.8) : shade(L.hair, 0.75);
    B.box([-0.043, 1.741, 0.102], [0.056, 0.016, 0.022], browCol, 'head', { kind: 'browL', rot: [0, 0, -0.08] });
    B.box([0.043, 1.741, 0.102], [0.056, 0.016, 0.022], browCol, 'head', { kind: 'browR', rot: [0, 0, 0.08] });
  } else {
    // máscara de metal do Ceifador
    const maskCol = new THREE.Color('#4e5052');
    B.box([0, 1.685, 0.108], [0.192, 0.205, 0.05], maskCol, 'head');
    B.box([0, 1.748, 0.136], [0.2, 0.045, 0.03], shade('#4e5052', 0.72), 'head');
    B.box([-0.045, 1.705, 0.138], [0.062, 0.02, 0.022], new THREE.Color('#070505'), 'head', { kind: 'eyeSocketL' });
    B.box([0.045, 1.705, 0.138], [0.062, 0.02, 0.022], new THREE.Color('#070505'), 'head', { kind: 'eyeSocketR' });
    // fendas de respiração
    for (let i = -1; i <= 1; i++) B.box([i * 0.035, 1.625, 0.136], [0.017, 0.05, 0.018], new THREE.Color('#17181a'), 'head');
    // rebites
    for (const sx of [-1, 1]) for (const sy of [1.61, 1.75]) B.sphere([sx * 0.078, sy, 0.135], [0.012, 0.012, 0.012], new THREE.Color('#8a8d8e'), 'head');
    // mancha de sangue na máscara
    B.sphere([0.055, 1.64, 0.137], [0.045, 0.08, 0.008], bloodBright, 'head');
    B.sphere([-0.06, 1.725, 0.137], [0.03, 0.03, 0.008], blood, 'head');
  }

  // cabelo
  const hair = new THREE.Color(L.hair);
  if (L.hairStyle === 'short') {
    B.sphere([0, 1.755, -0.014], [0.114, 0.098, 0.126], hair, 'head');
    B.box([-0.096, 1.692, -0.025], [0.028, 0.095, 0.085], hair, 'head');
    B.box([0.096, 1.692, -0.025], [0.028, 0.095, 0.085], hair, 'head');
    B.box([0, 1.776, 0.07], [0.155, 0.04, 0.07], hair, 'head', { rot: [-0.28, 0, 0.05] });
    B.sphere([0, 1.72, -0.095], [0.104, 0.09, 0.05], hair, 'head');
  } else if (L.hairStyle === 'bob') {
    B.sphere([0, 1.758, -0.012], [0.118, 0.1, 0.128], hair, 'head');
    B.sphere([-0.1, 1.655, -0.005], [0.044, 0.125, 0.105], hair, 'head');
    B.sphere([0.1, 1.655, -0.005], [0.044, 0.125, 0.105], hair, 'head');
    B.sphere([0, 1.65, -0.068], [0.112, 0.13, 0.065], hair, 'head');
    B.box([0, 1.785, 0.075], [0.15, 0.045, 0.065], hair, 'head', { rot: [-0.25, 0, -0.08] });
  } else if (L.hairStyle === 'zombie') {
    B.sphere([-0.055, 1.785, -0.035], [0.06, 0.032, 0.075], hair, 'head', { rot: [0, 0, 0.2] });
    B.sphere([0.07, 1.775, -0.055], [0.04, 0.028, 0.05], hair, 'head', { rot: [0, 0, -0.3] });
    B.sphere([0.02, 1.72, -0.1], [0.09, 0.06, 0.035], hair, 'head');
  } else if (L.hairStyle === 'boss') {
    const hood = shade('#17171b', 1);
    B.sphere([0, 1.74, -0.028], [0.14, 0.142, 0.145], hood, 'head');
    B.box([0, 1.6, -0.12], [0.24, 0.18, 0.08], hood, 'head');
  }
  if (L.zombie && L.hairStyle !== 'boss') {
    // ferida exposta no couro cabeludo
    B.sphere([0.045, 1.79, 0.025], [0.04, 0.025, 0.045], bloodBright, 'head');
  }

  return B.parts;
}

// ── Blendshapes: expressões faciais (dor, raiva, medo, surpresa, morte) ──
function buildMorphTargets(parts, totalVerts) {
  const targets = MORPH_NAMES.map(() => new Float32Array(totalVerts * 3));
  const add = (mIdx, vi, dx, dy, dz) => {
    const a = targets[mIdx]; const o = vi * 3;
    a[o] += dx; a[o + 1] += dy; a[o + 2] += dz;
  };
  const idx = Object.fromEntries(MORPH_NAMES.map((n, i) => [n, i]));
  let offset = 0;
  for (const part of parts) {
    const pos = part.geo.attributes.position;
    const kind = part.kind;
    for (let i = 0; i < part.count; i++) {
      const vi = offset + i;
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const inner = 1 - clamp(Math.abs(x) / 0.095); // 1 no centro do rosto
      if (kind === 'jaw' || kind === 'lowerTeeth') {
        const front = 0.55 + 0.45 * clamp((z - 0.02) / 0.09);
        add(idx.jawOpen, vi, 0, -0.046 * front, -0.012 * front);
        add(idx.death, vi, 0, -0.036 * front, -0.01 * front);
        add(idx.surprise, vi, 0, -0.028 * front, -0.008 * front);
        add(idx.fear, vi, 0, -0.022 * front, -0.012 * front);
      } else if (kind === 'upperLip') {
        add(idx.anger, vi, x * 0.08, 0.011, 0.004);
        add(idx.fear, vi, x * 0.14, 0, -0.006);
        add(idx.pain, vi, x * 0.14, -0.003, 0.0);
      } else if (kind === 'browL' || kind === 'browR') {
        add(idx.anger, vi, 0, -0.024 * inner + 0.005 * (1 - inner), 0.002);
        add(idx.fear, vi, 0, 0.021 * inner + 0.012 * (1 - inner), 0.002);
        add(idx.surprise, vi, 0, 0.028, 0.004);
        add(idx.pain, vi, 0, 0.015 * inner - 0.006 * (1 - inner), 0.002);
        add(idx.death, vi, 0, -0.004, 0);
      } else if (kind === 'eyelidL' || kind === 'eyelidR') {
        add(idx.pain, vi, 0, -0.024, 0.004);
        add(idx.death, vi, 0, -0.026, 0.004);
        add(idx.anger, vi, 0, -0.008, 0.002);
        add(idx.fear, vi, 0, 0.011, 0.002);
        add(idx.surprise, vi, 0, 0.014, 0.002);
      } else if (kind === 'cheek') {
        add(idx.anger, vi, 0, 0.007, 0.004);
        add(idx.pain, vi, x * 0.08, 0.01, 0.004);
      }
    }
    offset += part.count;
  }
  return targets;
}

export const EXPRESSION_PRESETS = {
  neutral: {},
  anger: { anger: 0.85, jawOpen: 0.25 },
  pain: { pain: 0.9, jawOpen: 0.25 },
  fear: { fear: 0.9, jawOpen: 0.2 },
  surprise: { surprise: 0.9, jawOpen: 0.3 },
  shout: { anger: 0.75, jawOpen: 0.85 },
  zombie: { anger: 0.45, jawOpen: 0.35 },
  zombieChase: { anger: 0.7, jawOpen: 0.65 },
  death: { death: 0.95, jawOpen: 0.35 },
  talk: { jawOpen: 0.25, surprise: 0.15 }
};

// Arma corpo-a-corpo do chefe (cutelo) ou cano do brutamontes
function makeAttachmentMesh(kind) {
  const group = new THREE.Group();
  if (kind === 'cleaver') {
    const steel = new THREE.MeshStandardMaterial({ color: '#74777b', metalness: 0.9, roughness: 0.32, envMapIntensity: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: '#26272a', metalness: 0.5, roughness: 0.7 });
    const blood = new THREE.MeshStandardMaterial({ color: '#5c1712', metalness: 0.2, roughness: 0.5 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.36, 8), dark);
    handle.position.y = 0.0;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.72, 0.34), steel);
    blade.position.set(0, -0.5, 0.11);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0, 0.24, 0.24, 4), steel);
    tip.rotation.set(Math.PI / 2, Math.PI / 4, 0); tip.position.set(0, -0.86, 0.21); tip.scale.set(0.14, 1, 1);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.9, 0.035), blood);
    edge.position.set(0, -0.52, 0.275);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.26), dark);
    guard.position.set(0, -0.16, 0.03);
    group.add(handle, blade, tip, edge, guard);
    group.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  } else if (kind === 'pipe') {
    const steel = new THREE.MeshStandardMaterial({ color: '#5a5550', metalness: 0.8, roughness: 0.48 });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.82, 8), steel);
    pipe.position.set(0, -0.34, 0.02);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.2, 8), steel);
    head.position.set(0, -0.72, 0.02);
    group.add(pipe, head);
    group.traverse(o => { if (o.isMesh) o.castShadow = true; });
  }
  return group;
}

export function createRig(lookInput = {}) {
  const look = { ...LOOK_PRESETS.walker, ...lookInput };
  const group = new THREE.Group();
  group.name = 'rig';
  const bones = {};
  const boneList = [];
  for (const [name, parentName, local] of SKELETON_DEF) {
    const bone = new THREE.Bone(); bone.name = name;
    bone.position.set(local[0], local[1], local[2]);
    if (parentName) bones[parentName].add(bone);
    bones[name] = bone; boneList.push(bone);
  }
  group.add(bones.root);

  const parts = buildCharacterGeometry(look);
  const geos = parts.map(p => p.geo);
  const totalVerts = parts.reduce((s, p) => s + p.count, 0);
  const geo = BufferGeometryUtils.mergeGeometries(geos, false);
  for (const p of parts) p.geo.dispose();
  const morphs = buildMorphTargets(parts, totalVerts);
  geo.morphAttributes.position = morphs.map(a => new THREE.BufferAttribute(a, 3));
  geo.morphTargetsRelative = true;
  geo.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: look.roughness ?? 0.82, metalness: 0.03, envMapIntensity: 0.55
  });
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.name = 'rig-mesh';
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.morphTargetInfluences = MORPH_NAMES.map(() => 0);
  mesh.morphTargetDictionary = Object.fromEntries(MORPH_NAMES.map((n, i) => [n, i]));
  group.add(mesh);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);
  mesh.bind(skeleton);

  // olhos brilhantes (anexos rígidos ao osso da cabeça)
  if (look.glowEyes) {
    const eyeMat = new THREE.MeshBasicMaterial({ color: look.glowEyes, toneMapped: false });
    const eyeGeo = new THREE.SphereGeometry(0.012, 8, 6);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(s * 0.045, 0.137, 0.128);
      eye.scale.set(1.25, 0.75, 0.6);
      bones.head.add(eye);
    }
  }
  // arma / anexo
  const attachments = {};
  if (look.weapon) {
    const wp = makeAttachmentMesh(look.weapon);
    wp.position.set(0, -0.06, 0.015);
    bones.handR.add(wp);
    attachments.weapon = wp;
  }

  const scale = look.scale ?? 1;
  group.scale.setScalar(scale);

  // estado facial
  const face = { current: Object.fromEntries(MORPH_NAMES.map(n => [n, 0])), target: Object.fromEntries(MORPH_NAMES.map(n => [n, 0])) };

  const rig = {
    group, mesh, material, skeleton, bones, boneList, look, scale, morphNames: MORPH_NAMES,
    height: 1.83 * scale, headOffset: HEAD_POS.clone(),
    // define expressão alvo (interpolada suavemente em updateFace)
    express(weights) {
      for (const n of MORPH_NAMES) face.target[n] = weights[n] || 0;
    },
    setExpressionInstant(weights) {
      for (const n of MORPH_NAMES) { face.target[n] = weights[n] || 0; face.current[n] = weights[n] || 0; }
      mesh.morphTargetInfluences.forEach((_, i) => { mesh.morphTargetInfluences[i] = face.current[MORPH_NAMES[i]]; });
    },
    updateFace(dt, speed = 9) {
      const k = 1 - Math.exp(-speed * dt);
      for (let i = 0; i < MORPH_NAMES.length; i++) {
        const n = MORPH_NAMES[i];
        face.current[n] += (face.target[n] - face.current[n]) * k;
        mesh.morphTargetInfluences[i] = face.current[n];
      }
    },
    getFaceWeights() { return { ...face.current }; },
    dispose() {
      geo.dispose(); material.dispose();
      group.removeFromParent();
    }
  };
  // expressão inicial
  const preset = look.expression || (look.boss ? EXPRESSION_PRESETS.anger : look.zombie ? EXPRESSION_PRESETS.zombie : EXPRESSION_PRESETS.neutral);
  rig.setExpressionInstant(preset);
  return rig;
}

// Cabeças de hitbox em espaço de mundo (esferas por osso)
export function getRigHitSpheres(rig, out = []) {
  const b = rig.bones; const s = rig.scale;
  out.length = 0;
  const push = (kind, bone, ox, oy, oz, radius, mult) => {
    bone.getWorldPosition(_v1);
    out.push({ kind, center: new THREE.Vector3(_v1.x + ox * s, _v1.y + oy * s, _v1.z + oz * s), radius: radius * s, mult });
  };
  push('head', b.head, 0, 0.125, 0.02, 0.155, 2.2);
  push('torso', b.chest, 0, 0.03, 0.02, 0.255, 1.0);
  push('torso', b.spine, 0, 0.02, 0.0, 0.2, 0.9);
  push('limb', b.thighL, 0, -0.2, 0, 0.12, 0.65);
  push('limb', b.thighR, 0, -0.2, 0, 0.12, 0.65);
  return out;
}
