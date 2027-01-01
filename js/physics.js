// ─────────────────────────────────────────────────────────────
// Física leve: colisão círculo × AABB, rampas, solos e raycast
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { clamp } from './utils.js';

export class PhysicsWorld {
  constructor() {
    this.boxes = [];      // { minX,maxX,minY,maxY,minZ,maxZ, tag, solid, walkable, top, bulletBlock, enabled }
    this.ramps = [];      // { minX,maxX,minZ,maxZ, axis:'z'|'x', from, to, y0, y1 }
    this.bounds = { minX: -31.2, maxX: 31.2, minZ: -37.4, maxZ: 31.4 };
    this._hit = { distance: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), box: null, tag: '' };
  }

  addBox(minX, maxX, minY, maxY, minZ, maxZ, opts = {}) {
    const b = {
      minX, maxX, minY, maxY, minZ, maxZ,
      tag: opts.tag || 'world', solid: opts.solid !== false, walkable: opts.walkable || false,
      bulletBlock: opts.bulletBlock !== false, enabled: true, userData: opts.data || null
    };
    this.boxes.push(b);
    return b;
  }

  // Caixa definida pelo centro e tamanho
  addBlock(cx, cy, cz, w, h, d, opts = {}) {
    return this.addBox(cx - w / 2, cx + w / 2, cy, cy + h, cz - d / 2, cz + d / 2, opts);
  }

  addRamp(minX, maxX, minZ, maxZ, axis, from, to, y0, y1) {
    const r = { minX, maxX, minZ, maxZ, axis, from, to, y0, y1 };
    this.ramps.push(r);
    return r;
  }

  // Altura do piso em (x,z) considerando lajes e rampas
  groundAt(x, z) {
    let h = 0;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!b.enabled || !b.walkable) continue;
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        if (b.maxY > h) h = b.maxY;
      }
    }
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const v = r.axis === 'z' ? z : x;
        const t = clamp((v - r.from) / (r.to - r.from));
        const ry = r.y0 + (r.y1 - r.y0) * t;
        if (ry > h) h = ry;
      }
    }
    return h;
  }

  // Normal aproximada do solo (para foot IK / alinhamento)
  groundNormal(x, z, out = new THREE.Vector3()) {
    const e = 0.18;
    const hL = this.groundAt(x - e, z), hR = this.groundAt(x + e, z);
    const hD = this.groundAt(x, z - e), hU = this.groundAt(x, z + e);
    out.set(hL - hR, 2 * e, hD - hU).normalize();
    return out;
  }

  // Empurra um círculo (pos: pés) para fora das caixas sólidas
  resolveCircle(pos, radius, stepHeight = 0.36, bounds = null) {
    const b = bounds || this.bounds;
    pos.x = clamp(pos.x, b.minX + radius, b.maxX - radius);
    pos.z = clamp(pos.z, b.minZ + radius, b.maxZ - radius);
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < this.boxes.length; i++) {
        const box = this.boxes[i];
        if (!box.enabled || !box.solid) continue;
        // Se os pés já estão acima do topo (dentro da margem de degrau), pode andar sobre
        if (pos.y >= box.maxY - stepHeight) continue;
        if (pos.y + 1.7 < box.minY) continue;
        const cx = clamp(pos.x, box.minX, box.maxX);
        const cz = clamp(pos.z, box.minZ, box.maxZ);
        let dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2), push = radius - d;
          pos.x += (dx / d) * push; pos.z += (dz / d) * push;
        } else {
          // centro dentro da caixa: expulsa pelo lado mais próximo
          const pL = pos.x - box.minX, pR = box.maxX - pos.x;
          const pB = pos.z - box.minZ, pF = box.maxZ - pos.z;
          const m = Math.min(pL, pR, pB, pF);
          if (m === pL) pos.x = box.minX - radius;
          else if (m === pR) pos.x = box.maxX + radius;
          else if (m === pB) pos.z = box.minZ - radius;
          else pos.z = box.maxZ + radius;
        }
      }
    }
    pos.x = clamp(pos.x, b.minX + radius, b.maxX - radius);
    pos.z = clamp(pos.z, b.minZ + radius, b.maxZ - radius);
    return pos;
  }

  // Raycast contra caixas e contra o plano do chão (y = groundY)
  raycast(origin, dir, maxDist = 100, opts = {}) {
    let best = maxDist, bestBox = null, nx = 0, ny = 1, nz = 0, hit = false;
    const useGround = opts.ground !== false;
    const groundY = opts.groundY ?? 0;
    if (useGround && dir.y < -1e-5) {
      const t = (groundY - origin.y) / dir.y;
      if (t > 0.02 && t < best) { best = t; bestBox = null; nx = 0; ny = 1; nz = 0; hit = true; }
    }
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!b.enabled || !b.bulletBlock) continue;
      const t = rayBox(origin, dir, b, best);
      if (t && t.t < best) {
        best = t.t; bestBox = b; nx = t.nx; ny = t.ny; nz = t.nz; hit = true;
      }
    }
    if (!hit) return null;
    const res = this._hit;
    res.distance = best;
    res.point.copy(dir).multiplyScalar(best).add(origin);
    res.normal.set(nx, ny, nz);
    res.box = bestBox; res.tag = bestBox ? bestBox.tag : 'ground';
    return res;
  }
}

// Interseção raio × AABB (slab). Retorna {t, nx, ny, nz} ou null.
export function rayBox(o, d, b, maxT = Infinity) {
  let tmin = 0, tmax = maxT, nAxis = -1, nSign = 0;
  // X
  if (Math.abs(d.x) < 1e-7) { if (o.x < b.minX || o.x > b.maxX) return null; }
  else {
    const inv = 1 / d.x; let t1 = (b.minX - o.x) * inv, t2 = (b.maxX - o.x) * inv;
    let s = -1; if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; nAxis = 0; nSign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  // Y
  if (Math.abs(d.y) < 1e-7) { if (o.y < b.minY || o.y > b.maxY) return null; }
  else {
    const inv = 1 / d.y; let t1 = (b.minY - o.y) * inv, t2 = (b.maxY - o.y) * inv;
    let s = -1; if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; nAxis = 1; nSign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  // Z
  if (Math.abs(d.z) < 1e-7) { if (o.z < b.minZ || o.z > b.maxZ) return null; }
  else {
    const inv = 1 / d.z; let t1 = (b.minZ - o.z) * inv, t2 = (b.maxZ - o.z) * inv;
    let s = -1; if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; nAxis = 2; nSign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (nAxis === -1) return null; // origem dentro da caixa
  return {
    t: tmin,
    nx: nAxis === 0 ? nSign : 0,
    ny: nAxis === 1 ? nSign : 0,
    nz: nAxis === 2 ? nSign : 0
  };
}

// Interseção raio × esfera — retorna distância ou -1
export function raySphere(origin, dir, center, radius) {
  const ox = origin.x - center.x, oy = origin.y - center.y, oz = origin.z - center.z;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const s = Math.sqrt(disc);
  const t = -b - s;
  return t > 0 ? t : (-b + s > 0 ? 0.01 : -1);
}
