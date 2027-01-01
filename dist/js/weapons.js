// ─────────────────────────────────────────────────────────────
// ARMAS — viewmodel em primeira pessoa (rig procedural de câmera),
// modelos PBR distintos, muzzle flash, sway, bob, ADS, recuo,
// recarga com pente móvel e troca de arma.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { clamp, lerp, damp, rand, smoothstep, pulse, easeInOut, canvasTexture, _v1, _v2, _q1 } from './utils.js';
import { WEAPON_BY_ID } from './config.js';

function metal(color = '#1b1e23', rough = 0.34, metal = 0.86) {
  return new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, envMapIntensity: 1.35 });
}
function flashTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h); ctx.translate(w / 2, h / 2);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 60);
    g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.22, 'rgba(255,210,120,.95)');
    g.addColorStop(0.55, 'rgba(255,120,30,.45)'); g.addColorStop(1, 'rgba(255,80,10,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      ctx.save(); ctx.rotate((i / 7) * Math.PI * 2 + (i % 2) * 0.2);
      const len = i % 2 ? 60 : 42;
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, 'rgba(255,245,200,.95)'); grad.addColorStop(1, 'rgba(255,120,20,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(len, 0); ctx.lineTo(0, 8); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  });
}
function box(parent, size, pos, mat, rot = null) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  m.position.set(pos[0], pos[1], pos[2]); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  parent.add(m); return m;
}
function cylZ(parent, r1, r2, len, pos, mat, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), mat);
  m.rotation.x = Math.PI / 2; m.position.set(pos[0], pos[1], pos[2]); parent.add(m); return m;
}
function cylX(parent, r, len, pos, mat, seg = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.rotation.z = Math.PI / 2; m.position.set(pos[0], pos[1], pos[2]); parent.add(m); return m;
}

export function buildWeaponModel(type) {
  const g = new THREE.Group();
  const def = WEAPON_BY_ID[type];
  const dark = metal('#1a1d22', 0.36, 0.82), steel = metal('#5e636b', 0.28, 0.92), poly = metal('#111317', 0.62, 0.25), rubber = metal('#0c0d0f', 0.85, 0.05);
  const accent = new THREE.MeshStandardMaterial({ color: def.tint, metalness: 0.35, roughness: 0.38, emissive: new THREE.Color(def.tint), emissiveIntensity: 0.25 });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(def.tint), toneMapped: false });
  const wood = metal('#5b3a26', 0.55, 0.15);
  const data = { group: g, mag: null, pump: null, flash: null, muzzle: new THREE.Vector3(), flashScale: 1 };

  if (type === 'pistol') {
    box(g, [0.046, 0.052, 0.24], [0, 0.036, -0.055], steel);
    box(g, [0.04, 0.04, 0.2], [0, -0.006, -0.05], poly);
    box(g, [0.048, 0.012, 0.05], [0, 0.036, -0.155], dark);
    for (let i = 0; i < 3; i++) box(g, [0.049, 0.024, 0.012], [0, 0.04, -0.07 - i * 0.032], dark);
    cylZ(g, 0.013, 0.013, 0.07, [0, 0.036, -0.205], dark, 10);
    cylZ(g, 0.018, 0.018, 0.045, [0, 0.036, -0.245], steel, 10);
    box(g, [0.043, 0.14, 0.072], [0, -0.088, 0.035], poly, [-0.22, 0, 0]);
    box(g, [0.036, 0.03, 0.085], [0, -0.154, 0.05], accent, [-0.22, 0, 0]);
    box(g, [0.05, 0.02, 0.085], [0, -0.03, 0.005], dark);
    box(g, [0.022, 0.012, 0.038], [0, -0.04, -0.055], dark, [-0.25, 0, 0]);
    box(g, [0.012, 0.014, 0.014], [0, 0.07, -0.16], steel); box(g, [0.034, 0.012, 0.014], [0, 0.07, 0.04], steel);
    box(g, [0.006, 0.008, 0.008], [0, 0.079, 0.048], glow); box(g, [0.006, 0.008, 0.008], [0, 0.079, -0.163], glow);
    data.muzzle.set(0, 0.036, -0.275); data.gripR = new THREE.Vector3(0, -0.1, 0.058); data.gripL = new THREE.Vector3(0.012, -0.115, 0.065);
    data.hipPos = new THREE.Vector3(0.17, -0.155, -0.38); data.adsPos = new THREE.Vector3(0, -0.075, -0.34); data.flashScale = 0.5;
    data.magRest = new THREE.Vector3(0, -0.15, 0.055);
  } else if (type === 'shotgun') {
    box(g, [0.062, 0.092, 0.3], [0, 0.018, -0.05], dark);
    box(g, [0.066, 0.02, 0.22], [0, -0.025, -0.065], poly);
    cylZ(g, 0.017, 0.017, 0.74, [0, 0.045, -0.41], steel, 12);
    cylZ(g, 0.0145, 0.0145, 0.62, [0, 0.004, -0.36], dark, 10);
    box(g, [0.07, 0.058, 0.72], [0, 0.048, -0.40], accent, [0, 0, 0]).scale.set(1, 0.18, 1);
    // bomba / forend
    const pump = new THREE.Group();
    box(pump, [0.072, 0.062, 0.22], [0, 0.008, -0.38], wood);
    for (let i = 0; i < 5; i++) box(pump, [0.074, 0.066, 0.012], [0, 0.008, -0.3 - i * 0.04], rubber);
    g.add(pump); data.pump = pump; data.pumpRest = pump.position.clone();
    // coronha
    box(g, [0.052, 0.1, 0.32], [0, -0.03, 0.22], wood, [0.1, 0, 0]);
    box(g, [0.058, 0.125, 0.03], [0, -0.05, 0.385], rubber, [0.1, 0, 0]);
    box(g, [0.046, 0.062, 0.09], [0, -0.02, 0.09], poly, [0.28, 0, 0]);
    box(g, [0.025, 0.012, 0.022], [0, 0.076, -0.765], accent);
    // cartuchos no lado
    for (let i = 0; i < 4; i++) { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.055, 8), accent); sh.position.set(0.045, -0.005, -0.02 + i * 0.05); sh.rotation.z = 0.1; g.add(sh); }
    data.muzzle.set(0, 0.045, -0.795); data.gripR = new THREE.Vector3(0, -0.06, 0.115); data.gripL = new THREE.Vector3(0, -0.025, -0.38);
    data.hipPos = new THREE.Vector3(0.17, -0.185, -0.33); data.adsPos = new THREE.Vector3(0, -0.1, -0.28); data.flashScale = 0.95;
    data.leftMode = 'pump';
  } else if (type === 'smg') {
    box(g, [0.058, 0.1, 0.34], [0, 0.02, -0.06], dark);
    box(g, [0.062, 0.06, 0.18], [0, 0.03, -0.27], poly);
    for (let i = 0; i < 5; i++) box(g, [0.064, 0.062, 0.009], [0, 0.03, -0.2 - i * 0.035], accent);
    cylZ(g, 0.016, 0.016, 0.13, [0, 0.03, -0.405], steel, 12);
    cylZ(g, 0.027, 0.025, 0.09, [0, 0.03, -0.48], dark, 12);
    box(g, [0.048, 0.13, 0.07], [0, -0.085, 0.085], poly, [-0.24, 0, 0]);
    box(g, [0.04, 0.205, 0.078], [0, -0.13, -0.06], dark, [0.12, 0, 0]);
    box(g, [0.042, 0.03, 0.082], [0, -0.235, -0.045], accent, [0.12, 0, 0]);
    // empunhadura frontal
    const fg = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.027, 0.11, 10), poly); fg.position.set(0, -0.075, -0.25); fg.rotation.x = 0.2; g.add(fg);
    // coronha esqueleto
    box(g, [0.018, 0.022, 0.24], [0.03, 0.045, 0.23], steel); box(g, [0.018, 0.022, 0.24], [-0.03, 0.045, 0.23], steel);
    box(g, [0.075, 0.1, 0.028], [0, -0.015, 0.36], rubber);
    // mira holográfica
    box(g, [0.052, 0.018, 0.075], [0, 0.086, -0.12], dark);
    const frameM = new THREE.MeshStandardMaterial({ color: '#1b1e22', metalness: 0.8, roughness: 0.35 });
    box(g, [0.008, 0.055, 0.05], [-0.032, 0.115, -0.12], frameM); box(g, [0.008, 0.055, 0.05], [0.032, 0.115, -0.12], frameM);
    box(g, [0.072, 0.008, 0.05], [0, 0.143, -0.12], frameM);
    const lens = box(g, [0.05, 0.045, 0.004], [0, 0.115, -0.146], glow); lens.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(def.tint).multiplyScalar(1.6), transparent: true, opacity: 0.55, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 4; i++) box(g, [0.022, 0.015, 0.03], [0.04, 0.012, 0.08 + i * 0.045], accent);
    data.muzzle.set(0, 0.03, -0.54); data.gripR = new THREE.Vector3(0, -0.1, 0.1); data.gripL = new THREE.Vector3(0, -0.08, -0.25);
    data.hipPos = new THREE.Vector3(0.17, -0.17, -0.35); data.adsPos = new THREE.Vector3(0, -0.135, -0.29); data.flashScale = 0.6;
  } else if (type === 'rifle') {
    box(g, [0.058, 0.095, 0.4], [0, 0.02, -0.05], dark);
    box(g, [0.064, 0.072, 0.34], [0, 0.025, -0.39], poly);
    for (let i = 0; i < 6; i++) box(g, [0.068, 0.02, 0.025], [0, 0.04, -0.25 - i * 0.055], dark);
    cylZ(g, 0.0145, 0.0145, 0.56, [0, 0.032, -0.83], steel, 12);
    cylZ(g, 0.024, 0.022, 0.11, [0, 0.032, -1.13], dark, 10);
    box(g, [0.04, 0.012, 2.1], [0, -0.012, -0.42], accent).scale.set(1, 1, 0.22);
    box(g, [0.05, 0.12, 0.072], [0, -0.085, 0.085], poly, [-0.24, 0, 0]);
    box(g, [0.042, 0.17, 0.09], [0, -0.11, -0.055], dark, [0.12, 0, 0]);
    box(g, [0.044, 0.03, 0.094], [0, -0.2, -0.038], accent, [0.12, 0, 0]);
    // coronha de precisão
    box(g, [0.05, 0.065, 0.26], [0, 0.01, 0.26], poly);
    box(g, [0.058, 0.12, 0.03], [0, -0.025, 0.405], rubber);
    box(g, [0.054, 0.038, 0.13], [0, 0.05, 0.21], rubber);
    box(g, [0.035, 0.03, 0.17], [0, -0.05, 0.19], dark, [0.18, 0, 0]);
    // luneta
    cylZ(g, 0.03, 0.026, 0.2, [0, 0.108, -0.07], dark, 14);
    cylZ(g, 0.032, 0.036, 0.09, [0, 0.108, -0.21], dark, 14);
    cylZ(g, 0.03, 0.026, 0.09, [0, 0.108, 0.07], dark, 14);
    const lensF = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#6fd6e8').multiplyScalar(1.2), toneMapped: false, transparent: true, opacity: 0.85 }));
    lensF.position.set(0, 0.108, -0.2555); lensF.rotation.y = Math.PI; g.add(lensF);
    box(g, [0.036, 0.035, 0.03], [0, 0.075, -0.14], dark); box(g, [0.036, 0.035, 0.03], [0, 0.075, 0.01], dark);
    box(g, [0.026, 0.018, 0.025], [0.042, 0.1, -0.04], accent);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.07, 8), steel); bolt.position.set(0.04, 0.042, 0.07); bolt.rotation.z = 1.1; g.add(bolt);
    data.muzzle.set(0, 0.032, -1.2); data.gripR = new THREE.Vector3(0, -0.1, 0.1); data.gripL = new THREE.Vector3(0, -0.015, -0.39);
    data.hipPos = new THREE.Vector3(0.17, -0.18, -0.31); data.adsPos = new THREE.Vector3(0, -0.108, -0.24); data.flashScale = 0.72;
  }

  // pente móvel (pistola, smg, rifle)
  const isPump = type === 'shotgun';
  if (!isPump) {
    const mag = new THREE.Group();
    if (type === 'smg') box(mag, [0.038, 0.2, 0.075], [0, -0.13, -0.06], dark, [0.12, 0, 0]);
    else if (type === 'rifle') box(mag, [0.04, 0.16, 0.085], [0, -0.105, -0.05], dark, [0.12, 0, 0]);
    else box(mag, [0.03, 0.075, 0.052], [0, -0.175, 0.068], dark, [-0.22, 0, 0]);
    box(mag, [0.044, 0.022, 0.08], [0, -0.2, -0.05], accent, [0.12, 0, 0]);
    g.add(mag); data.mag = mag; data.magRest = mag.position.clone();
  }

  // flash de boca (2 planos cruzados)
  const ft = flashTexture();
  const fm = new THREE.MeshBasicMaterial({ map: ft, color: new THREE.Color(3.0, 2.0, 1.0), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false });
  const flash = new THREE.Group();
  const p1 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fm); p1.rotation.z = Math.random() * Math.PI;
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fm); p2.rotation.y = Math.PI / 2; p2.rotation.z = Math.random() * Math.PI;
  flash.add(p1, p2); flash.position.copy(data.muzzle); flash.visible = false; flash.renderOrder = 20;
  flash.scale.setScalar(data.flashScale);
  g.add(flash); data.flash = flash;

  // sombras do viewmodel são desligadas (fica dentro da câmera)
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
  return data;
}

function buildGlove(side) {
  const g = new THREE.Group();
  const gloveMat = new THREE.MeshStandardMaterial({ color: '#1b1e22', roughness: 0.72, metalness: 0.08 });
  const padMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.6, metalness: 0.1 });
  const accent = new THREE.MeshStandardMaterial({ color: '#c8622d', roughness: 0.65 });
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 9), gloveMat); palm.scale.set(0.95, 0.8, 1.12); g.add(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.055, 3, 6), gloveMat);
    f.position.set((side === 'R' ? -0.028 : 0.028) + (i - 1.5) * 0.0, -0.012 - i * 0.002, -0.038 - i * 0.014);
    f.rotation.set(-1.15 + (i - 1.5) * 0.12, side === 'R' ? -0.35 : 0.35, 0);
    g.add(f);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.045, 3, 6), gloveMat);
  thumb.position.set(side === 'R' ? 0.038 : -0.038, 0.02, -0.012); thumb.rotation.set(-0.7, 0, side === 'R' ? -0.85 : 0.85); g.add(thumb);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.055), padMat); back.position.set(0, 0.034, -0.008); g.add(back);
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.014, 0.02), accent); knuckle.position.set(0, 0.038, -0.045); g.add(knuckle);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return g;
}

function buildSleeve() {
  const g = new THREE.Group();
  const sleeveMat = new THREE.MeshStandardMaterial({ color: '#343f3a', roughness: 0.9, metalness: 0.03 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: '#20282a', roughness: 0.86 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#c8622d', roughness: 0.7 });
  const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.043, 1, 4, 10), sleeveMat); sleeve.scale.set(0.92, 1, 1); g.add(sleeve);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.05, 0.065, 12), cuffMat); cuff.position.y = 0.5; g.add(cuff);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0505, 0.0515, 0.022, 12), stripeMat); stripe.position.y = 0.56; g.add(stripe);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return g;
}

const _anchorWorld = new THREE.Vector3(), _anchorRoot = new THREE.Vector3(), _elbowRoot = new THREE.Vector3(), _mid = new THREE.Vector3(), _dir = new THREE.Vector3();

export class WeaponRig {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group(); this.root.name = 'viewmodel';
    camera.add(this.root);
    this.gunWrap = new THREE.Group();
    this.root.add(this.gunWrap);
    this.models = {};
    for (const id of ['pistol', 'shotgun', 'smg', 'rifle']) {
      const m = buildWeaponModel(id);
      m.group.visible = false; this.gunWrap.add(m.group); this.models[id] = m;
    }
    // mãos (luvas) e braços (mangas) — as mangas vivem no espaço da câmera
    this.handR = buildGlove('R'); this.handL = buildGlove('L'); this.gunWrap.add(this.handR, this.handL);
    this.armR = buildSleeve(); this.armL = buildSleeve(); this.root.add(this.armR, this.armL);
    this.current = 'pistol';
    this.models.pistol.group.visible = true;
    this.handR.position.copy(this.models.pistol.gripR);
    this.handL.position.copy(this.models.pistol.gripL);
    this.handL.rotation.set(0.25, -0.35, -0.3);
    this.handR.rotation.set(0.1, 0.2, 0.1);

    // estado procedural
    this.bobT = 0; this.swayX = 0; this.swayY = 0; this.recoilZ = 0; this.recoilRot = 0; this.recoilSide = 0;
    this.recoilSpin = 0; this.flashT = 0; this.idleT = rand(0, 6);
    this.ads = 0; this.sprint = 0; this.crouch = 0; this.equip = 1; this.lower = 0; this.speed = 0;
    this.reload = null; // { p, def, type }
    this.visible = true;
    this._emit = { kind: 'casing', pos: new THREE.Vector3(), vel: new THREE.Vector3() };
    this._lastModel = this.models.pistol;
  }

  setWeapon(id) {
    if (!this.models[id]) return;
    for (const k in this.models) this.models[k].group.visible = k === id;
    this.current = id; this._lastModel = this.models[id];
    this.reload = null; this.cancelHandPose();
  }
  cancelHandPose() {
    const m = this.models[this.current];
    this.handR.position.copy(m.gripR); this.handL.position.copy(m.gripL);
  }
  setReload(progress, type) { this.reload = progress == null ? null : { p: clamp(progress), type: type || this.current }; }
  fire(kick = 1) {
    const m = this.models[this.current];
    this.recoilZ = Math.min(0.13, this.recoilZ + 0.055 * kick);
    this.recoilRot = Math.min(0.38, this.recoilRot + 0.16 * kick);
    this.recoilSide = rand(-1, 1) * 0.035 * kick;
    this.recoilSpin = rand(-1, 1) * 0.1 * kick;
    this.flashT = 0.055;
    m.flash.visible = true; m.flash.rotation.z = rand(0, Math.PI * 2); const s = m.flashScale * rand(0.8, 1.25); m.flash.scale.setScalar(s);
    m.flash.children.forEach(c => { c.rotation.z = rand(0, Math.PI * 2); });
  }
  muzzleWorldPos(out = new THREE.Vector3()) {
    const m = this.models[this.current];
    out.copy(m.muzzle); m.group.localToWorld(out); return out;
  }

  update(dt, st) {
    const m = this.models[this.current];
    const def = WEAPON_BY_ID[this.current];
    this.idleT += dt;
    const adsT = st.ads ? 1 : 0;
    this.ads = damp(this.ads, adsT, 14, dt);
    this.sprint = damp(this.sprint, st.sprinting ? 1 : 0, 9, dt);
    this.crouch = damp(this.crouch, st.crouched ? 1 : 0, 9, dt);
    this.equip = damp(this.equip, 1, 11, dt);
    this.lower = damp(this.lower, st.lowered ? 1 : 0, 10, dt);
    this.speed = damp(this.speed, st.speed ?? 0, 8, dt);

    // sway pela rotação da câmera
    const lookX = st.lookDX || 0, lookY = st.lookDY || 0;
    const swayScale = lerp(1, 0.45, this.ads) * lerp(1, 0.65, this.sprint);
    const tSwayX = clamp(-lookX * 2.2, -0.12, 0.12) * swayScale;
    const tSwayY = clamp(lookY * 1.8, -0.1, 0.1) * swayScale;
    this.swayX = damp(this.swayX, tSwayX, 10, dt); this.swayY = damp(this.swayY, tSwayY, 10, dt);

    // bob e respiração
    const moveAmt = clamp(this.speed / 6.5, 0, 1.2);
    const grounded = st.grounded ? 1 : 0;
    this.bobT += dt * (3.6 + (st.speed || 0) * 1.05);
    const bobW = moveAmt * grounded * (1 - this.ads * 0.72) * lerp(1, 0.55, this.sprint);
    const bx = Math.sin(this.bobT) * 0.011 * bobW;
    const by = -Math.abs(Math.cos(this.bobT)) * 0.013 * bobW + 0.005 * bobW;
    const breath = Math.sin(this.idleT * 1.7);
    const idleAmt = clamp(1 - moveAmt * 2, 0, 1) * (1 - this.ads * 0.65);

    // posição base (hip → ADS)
    const hip = m.hipPos, adsP = m.adsPos;
    let px = lerp(hip.x, adsP.x, this.ads);
    let py = lerp(hip.y, adsP.y, this.ads);
    let pz = lerp(hip.z, adsP.z, this.ads);
    let rx = 0, ry = 0, rz = 0;

    // respiração + bob + inércia
    px += bx + this.swayX * 0.12;
    py += by + breath * 0.0035 * idleAmt + this.swayY * 0.07;
    rz += Math.sin(this.bobT) * 0.02 * bobW + this.swayX * 0.9 - (st.strafe || 0) * 0.05 * (1 - this.ads * 0.5);
    ry += -this.swayX * 1.1;
    rx += this.swayY * 0.9 + breath * 0.004 * idleAmt;

    // pulo / queda: arma acompanha com leve atraso
    py += clamp((st.vertVel || 0) * -0.009, -0.035, 0.045) * (1 - this.ads * 0.6);
    rx += clamp((st.vertVel || 0) * 0.012, -0.08, 0.08);

    // corrida: arma baixa e cruza o corpo
    const sp = this.sprint * (1 - this.ads);
    px += sp * 0.045; py -= sp * 0.095; pz += sp * 0.045;
    rx += sp * 0.24; ry += sp * 0.52; rz += sp * 0.24;
    px += Math.sin(this.bobT) * 0.012 * sp; py += Math.abs(Math.cos(this.bobT)) * 0.016 * sp;

    // agachado
    py -= this.crouch * 0.01 * (1 - this.ads);

    // recuo (molas)
    this.recoilZ = damp(this.recoilZ, 0, 18, dt);
    this.recoilRot = damp(this.recoilRot, 0, 15, dt);
    this.recoilSide = damp(this.recoilSide, 0, 14, dt);
    this.recoilSpin = damp(this.recoilSpin, 0, 13, dt);
    pz += this.recoilZ; py += this.recoilZ * 0.12; rx += this.recoilRot; ry += this.recoilSide * 0.6; px += this.recoilSide * 0.12; rz += this.recoilSpin;

    // recarga
    let reloadP = null;
    if (this.reload) { reloadP = clamp(this.reload.p); }
    let handLTarget = _v1.copy(m.gripL);
    let handLRot = { x: 0.25, y: -0.35, z: -0.3 };
    let handRY = 0.2;
    let reloadTilt = 0;
    if (reloadP !== null) {
      const p = reloadP;
      const env = smoothstep(0, 0.12, p) * (1 - smoothstep(0.86, 1, p));
      reloadTilt = env;
      // inclina a arma para a esquerda e mostra a ação
      rz += env * 0.5; rx += env * 0.22 - Math.sin(p * Math.PI * 2) * 0.03 * env; ry += env * 0.18;
      px -= env * 0.035; py -= env * 0.02;
      if (m.mag) {
        const drop = pulse(p, 0.2, 0.3, 0.47, 0.62);
        m.mag.position.copy(m.magRest);
        m.mag.position.y -= drop * 0.2; m.mag.position.z += drop * 0.07; m.mag.rotation.x = drop * 0.45;
        const reach = pulse(p, 0.06, 0.18, 0.68, 0.84);
        handLTarget.lerp(_v2.set(m.magRest.x - 0.015, m.magRest.y - 0.11 - drop * 0.2, m.magRest.z + 0.06 + drop * 0.06), reach);
        handLRot = { x: 0.25 + reach * 0.5, y: -0.35 + reach * 0.45, z: -0.3 + reach * 0.4 };
      } else if (m.pump) {
        const rack = pulse(p, 0.28, 0.42, 0.5, 0.74);
        m.pump.position.copy(m.pumpRest); m.pump.position.z += rack * 0.13;
        handLTarget.copy(m.gripL); handLTarget.z += rack * 0.13;
        handLRot = { x: 0.25, y: -0.35, z: -0.3 };
        // segunda mão dá um tranco extra
        rx += Math.sin(rack * Math.PI) * (p > 0.4 ? -0.09 : 0.05);
      }
      // mão direita ajusta o punho
      handRY = 0.2 + env * 0.25;
    } else if (m.mag) {
      m.mag.position.copy(m.magRest); m.mag.rotation.x = 0;
    }
    if (m.pump) { m.pump.position.copy(m.pumpRest); m.pump.position.z += 0; }

    // troca de arma / entrada
    const eq = 1 - smoothstep(0, 0.28, this.equip);
    py -= eq * 0.32; rx += eq * 0.55; rz += eq * 0.18; pz += eq * 0.06;
    // cutscene / lowered
    py -= this.lower * 0.4; rx += this.lower * 0.3;

    // aplica
    this.gunWrap.position.set(px, py, pz);
    this.gunWrap.rotation.set(rx, ry, rz, 'YXZ');

    // mãos
    this.handR.position.copy(m.gripR); this.handR.rotation.set(0.08, handRY, 0.12);
    this.handR.rotation.x += this.sprint * 0.2;
    this.handR.rotation.z -= this.sprint * 0.15;
    this.handL.position.copy(handLTarget);
    this.handL.rotation.set(handLRot.x, handLRot.y, handLRot.z);

    // flash decai
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) m.flash.visible = false; }

    // segmentos de braço (espaço da câmera)
    this.gunWrap.updateWorldMatrix(true, true);
    this._updateArm(this.armR, this.handR, 0.36, -0.58, -0.02, 1);
    const lElbowX = lerp(-0.34, -0.2, this.ads), lElbowY = lerp(-0.56, -0.42, this.ads), lElbowZ = lerp(-0.0, -0.12, this.ads);
    this._updateArm(this.armL, this.handL, lElbowX, lElbowY, lElbowZ, -1);

    // cápsula ejetada (para o player chamar fx.casing) + flash do disparo
    return null;
  }

  _updateArm(arm, hand, ex, ey, ez, side) {
    hand.getWorldPosition(_anchorWorld);
    this.root.worldToLocal(_anchorWorld); // posição do punho no espaço da câmera
    _elbowRoot.set(ex, ey, ez);
    _dir.subVectors(_elbowRoot, _anchorWorld); const len = _dir.length(); _dir.normalize();
    _mid.addVectors(_anchorWorld, _elbowRoot).multiplyScalar(0.5);
    arm.position.copy(_mid);
    _q1.setFromUnitVectors(_v2.set(0, 1, 0), _dir);
    arm.quaternion.copy(_q1);
    arm.scale.set(1, len, 1);
    // gola da manga fica próxima ao punho
    arm.children[1].position.y = 0.5; arm.children[2].position.y = 0.56;
  }
}

// Ponto de saída da cápsula (câmera-local → mundo) para o player
export function getCasingLaunch(camera, outPos, outVel) {
  outPos.set(0.26, -0.2, -0.32).applyMatrix4(camera.matrixWorld);
  const right = _v1.set(1, 0, 0).transformDirection(camera.matrixWorld);
  const up = _v2.set(0, 1, 0).transformDirection(camera.matrixWorld);
  const fwd = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
  outVel.copy(right).multiplyScalar(rand(2.0, 3.4)).addScaledVector(up, rand(1.2, 2.2)).addScaledVector(fwd, rand(-0.6, 0.2));
  return outVel;
}
