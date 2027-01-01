// ─────────────────────────────────────────────────────────────
// IK — Two-Bone IK analítico (pés, mãos), Look-At (cabeça/pescoço)
// com limites angulares e blend por peso.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { clamp } from './utils.js';

const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3();
const _T = new THREE.Vector3(), _dir = new THREE.Vector3(), _n = new THREE.Vector3();
const _pole = new THREE.Vector3(), _bDes = new THREE.Vector3(), _cur = new THREE.Vector3(), _tar = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _UP = new THREE.Vector3(0, 1, 0), _FWD = new THREE.Vector3(0, 0, 1);

// Rotaciona um osso no espaço do mundo por qDelta (aplicado com peso)
function rotateBoneWorld(bone, qDelta, weight) {
  if (weight < 0.999) {
    _qi.identity().slerp(qDelta, weight);
  } else _qi.copy(qDelta);
  bone.getWorldQuaternion(_qw);
  const parent = bone.parent;
  if (parent) parent.getWorldQuaternion(_qp); else _qp.identity();
  // novaQuatWorld = delta * atual; local = parent⁻¹ * novaQuatWorld
  _q1.copy(_qi).multiply(_qw);
  _qp.invert();
  _q2.copy(_qp).multiply(_q1);
  bone.quaternion.copy(_q2);
  bone.updateWorldMatrix(false, true);
}

// IK de dois ossos: upper → lower → end, com alvo mundial e vetor de polo
export function solveTwoBoneIK(upper, lower, end, target, poleDir, weight = 1) {
  if (weight <= 0.001) return;
  upper.updateWorldMatrix(true, false);
  upper.getWorldPosition(_A); lower.getWorldPosition(_B); end.getWorldPosition(_C);
  const l1 = _A.distanceTo(_B), l2 = _B.distanceTo(_C);
  _T.copy(target);
  _dir.subVectors(_T, _A);
  let d = _dir.length();
  if (d < 1e-4) return;
  const maxReach = (l1 + l2) * 0.998;
  if (d > maxReach) { _dir.multiplyScalar(maxReach / d); _T.copy(_A).add(_dir); d = maxReach; }
  _n.copy(_dir).normalize();
  // projeta o polo no plano perpendicular à direção
  _pole.copy(poleDir);
  _pole.addScaledVector(_n, -_pole.dot(_n));
  if (_pole.lengthSq() < 1e-6) _pole.crossVectors(_FWD, _n);
  _pole.normalize();
  const x = (d * d + l1 * l1 - l2 * l2) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _bDes.copy(_A).addScaledVector(_n, x).addScaledVector(_pole, h);

  // 1) gira o braço/coxa para levar o cotovelo/joelho à posição desejada
  _cur.subVectors(_B, _A); _tar.subVectors(_bDes, _A);
  _cur.normalize(); _tar.normalize();
  _q1.setFromUnitVectors(_cur, _tar);
  rotateBoneWorld(upper, _q1, weight);

  // 2) gira o antebraço/canela para levar a extremidade até o alvo
  lower.getWorldPosition(_B); end.getWorldPosition(_C);
  _cur.subVectors(_C, _B); _tar.subVectors(_T, _B);
  if (_cur.lengthSq() < 1e-8 || _tar.lengthSq() < 1e-8) return;
  _cur.normalize(); _tar.normalize();
  _q1.setFromUnitVectors(_cur, _tar);
  rotateBoneWorld(lower, _q1, weight);
}

// ── Foot IK: mantém os pés apoiados no solo (rampas, plataformas) ──
export class FootIK {
  constructor(rig, getGroundHeight, options = {}) {
    this.rig = rig;
    this.getGroundHeight = getGroundHeight;
    this.soleOffset = options.soleOffset ?? 0.03; // altura do tornozelo em repouso
    this.maxLift = options.maxLift ?? 0.45;
    this.enabled = true;
    this.weight = 1;
    this._fwd = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._pole = new THREE.Vector3();
    this._gq = new THREE.Quaternion();
  }

  update(dt = 0, weight = this.weight, grounded = true) {
    if (!this.enabled || weight <= 0.001) return;
    const rig = this.rig, b = rig.bones, s = rig.scale;
    rig.group.getWorldQuaternion(this._gq);
    for (const side of ['L', 'R']) {
      const thigh = b['thigh' + side], shin = b['shin' + side], foot = b['foot' + side];
      foot.getWorldPosition(_A);
      const gy = this.getGroundHeight(_A.x, _A.z);
      const targetY = gy + this.soleOffset * s;
      const diff = targetY - _A.y;
      // só corrige quando o pé está abaixo ou levemente acima do solo (não puxa durante voo/pulo)
      if (diff > 0.55 * s || (!grounded && diff < -0.02)) continue;
      if (Math.abs(diff) > this.maxLift * s) continue;
      this._target.set(_A.x, targetY, _A.z);
      // joelho aponta para frente (+Z local) com leve abertura lateral
      const lat = side === 'L' ? 0.22 : -0.22;
      this._pole.set(lat, 0.05, 1).applyQuaternion(this._gq);
      solveTwoBoneIK(thigh, shin, foot, this._target, this._pole, weight);
    }
  }
}

// ── Hand IK: mãos em armas, painéis, macas, etc. ────────────
export function solveHandIK(rig, targetLeftWorld, targetRightWorld, weight = 1, poleLeftLocal = null, poleRightLocal = null) {
  const b = rig.bones;
  rig.group.getWorldQuaternion(_qi);
  const pl = (poleLeftLocal || new THREE.Vector3(0.9, -0.4, -0.3)).clone().applyQuaternion(_qi);
  const pr = (poleRightLocal || new THREE.Vector3(-0.9, -0.4, -0.3)).clone().applyQuaternion(_qi);
  if (targetLeftWorld) solveTwoBoneIK(b.upperArmL, b.forearmL, b.handL, targetLeftWorld, pl, weight);
  if (targetRightWorld) solveTwoBoneIK(b.upperArmR, b.forearmR, b.handR, targetRightWorld, pr, weight);
}

// ── Look-At IK: pescoço/cabeça (e um pouco do tronco) olham para um alvo ──
export function applyLookAt(rig, targetWorld, options = {}) {
  const {
    weight = 1, yawLimit = 0.85, pitchLimit = 0.55, bodyShare = 0.18, neckShare = 0.35, headShare = 0.5
  } = options;
  if (weight <= 0.001) return;
  const b = rig.bones;
  b.head.getWorldPosition(_A);
  _dir.subVectors(targetWorld, _A);
  if (_dir.lengthSq() < 0.0001) return;
  rig.group.getWorldQuaternion(_qi);
  _qi.invert();
  _dir.applyQuaternion(_qi).normalize();
  const yaw = Math.atan2(_dir.x, _dir.z);
  const pitch = Math.atan2(_dir.y, Math.hypot(_dir.x, _dir.z));
  const cy = clamp(yaw, -yawLimit, yawLimit) * weight;
  const cp = clamp(pitch, -pitchLimit, pitchLimit) * weight;
  if (b.chest) b.chest.rotation.y += cy * bodyShare;
  if (b.neck) { b.neck.rotation.y += cy * neckShare; b.neck.rotation.x -= cp * neckShare; }
  if (b.head) { b.head.rotation.y += cy * headShare; b.head.rotation.x -= cp * headShare; }
}

// ── Alinhamento de arma / câmera: slerp suave de rotação ────
export function dampQuat(current, target, lambda, dt) {
  const k = 1 - Math.exp(-lambda * dt);
  current.slerp(target, k);
  return current;
}

export { _UP, _FWD };
