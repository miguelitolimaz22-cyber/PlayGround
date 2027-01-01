// ─────────────────────────────────────────────────────────────
// EFEITOS — sangue (partículas + decals), faíscas, poeira, tracers,
// cápsulas e ondas de choque. Tudo em pools com alocação zero.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { rand, clamp, TAU, _v1, _v2, _q1 } from './utils.js';

class PointParticles {
  constructor(scene, count, texture, additive, pixelRatio = 1) {
    this.count = count; this.cursor = 0; this.pixelRatio = pixelRatio;
    this.pos = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    this.siz = new Float32Array(count);
    this.alp = new Float32Array(count);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.grav = new Float32Array(count);
    this.drag = new Float32Array(count);
    this.grow = new Float32Array(count);
    this.baseSize = new Float32Array(count);
    this.baseAlpha = new Float32Array(count);
    this.bounce = new Uint8Array(count);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('psize', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('palpha', new THREE.BufferAttribute(this.alp, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 200);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture }, uScale: { value: 600 * pixelRatio } },
      vertexShader: `
        attribute vec3 pcolor; attribute float psize; attribute float palpha;
        varying vec3 vColor; varying float vAlpha; uniform float uScale;
        void main(){
          vColor = pcolor; vAlpha = palpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(psize * (uScale / max(0.2, -mv.z)), 1.0, 180.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uMap; varying vec3 vColor; varying float vAlpha;
        void main(){
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor * (0.35 + 0.65 * t.r), t.a * vAlpha);
          if (gl_FragColor.a < 0.012) discard;
        }`,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 12 : 11;
    scene.add(this.points);
    this.geo = geo;
  }

  spawn(o) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.count;
    const i3 = i * 3;
    this.pos[i3] = o.x; this.pos[i3 + 1] = o.y; this.pos[i3 + 2] = o.z;
    this.vel[i3] = o.vx || 0; this.vel[i3 + 1] = o.vy || 0; this.vel[i3 + 2] = o.vz || 0;
    const c = o.color || [1, 1, 1];
    this.col[i3] = c[0]; this.col[i3 + 1] = c[1]; this.col[i3 + 2] = c[2];
    this.life[i] = this.maxLife[i] = o.life || 0.6;
    this.baseSize[i] = this.siz[i] = o.size || 0.1;
    this.baseAlpha[i] = this.alp[i] = o.alpha ?? 1;
    this.grav[i] = o.gravity ?? 9; this.drag[i] = o.drag ?? 0.5;
    this.grow[i] = o.grow ?? 0; this.bounce[i] = o.bounce ? 1 : 0;
  }

  update(dt) {
    const { pos, vel, life, maxLife, siz, alp, grav, drag, grow, baseSize, baseAlpha, bounce } = this;
    let any = false;
    for (let i = 0; i < this.count; i++) {
      if (life[i] <= 0) { if (alp[i] !== 0) { alp[i] = 0; any = true; } continue; }
      any = true;
      life[i] -= dt;
      const i3 = i * 3;
      if (life[i] <= 0) { alp[i] = 0; continue; }
      const d = Math.exp(-drag[i] * dt);
      vel[i3] *= d; vel[i3 + 2] *= d; vel[i3 + 1] = vel[i3 + 1] * d - grav[i] * dt;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      if (pos[i3 + 1] < 0.025) {
        pos[i3 + 1] = 0.025;
        if (bounce[i] && vel[i3 + 1] < -0.6) { vel[i3 + 1] *= -0.32; vel[i3] *= 0.55; vel[i3 + 2] *= 0.55; }
        else { vel[i3] *= 0.2; vel[i3 + 1] = 0; vel[i3 + 2] *= 0.2; }
      }
      const t = life[i] / maxLife[i];
      siz[i] = baseSize[i] * (1 + grow[i] * (1 - t));
      alp[i] = baseAlpha[i] * Math.min(1, t * 3.2) * (grow[i] > 0 ? Math.min(1, (1 - t) * 6) * t : 1);
    }
    if (any) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.pcolor.needsUpdate = true;
      this.geo.attributes.psize.needsUpdate = true;
      this.geo.attributes.palpha.needsUpdate = true;
    }
  }

  setScale(s) { this.material.uniforms.uScale.value = s; }
}

export class FXSystem {
  constructor(scene, textures) {
    this.scene = scene;
    this.tex = textures;
    // partículas
    this.blood = new PointParticles(scene, 520, textures.bloodParticle, false);
    this.sparks = new PointParticles(scene, 260, textures.soft, true);
    this.dust = new PointParticles(scene, 220, textures.smoke, false);
    this.embers = new PointParticles(scene, 120, textures.soft, true);

    // decals de sangue
    this.decals = [];
    const dGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: i % 2 ? textures.blood1 : textures.blood2, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, opacity: 0.92, toneMapped: true });
      const m = new THREE.Mesh(dGeo, mat);
      m.visible = false; m.renderOrder = 3;
      scene.add(m); this.decals.push({ mesh: m, life: 0, maxLife: 1 });
    }
    this.decalCursor = 0;
    // buracos de bala
    this.holes = [];
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: textures.bulletHole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: 0.9 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), mat);
      m.visible = false; m.renderOrder = 4;
      scene.add(m); this.holes.push({ mesh: m, life: 0 });
    }
    this.holeCursor = 0;

    // tracers
    this.tracers = [];
    const tGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.0, 0.8), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const m = new THREE.Mesh(tGeo, mat); m.visible = false; m.frustumCulled = false;
      scene.add(m); this.tracers.push({ mesh: m, life: 0 });
    }
    this.tracerCursor = 0;

    // cápsulas
    this.casings = [];
    const cGeo = new THREE.CylinderGeometry(0.008, 0.009, 0.03, 6);
    const cMat = new THREE.MeshStandardMaterial({ color: '#c89b4a', metalness: 0.9, roughness: 0.3, envMapIntensity: 1.2 });
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(cGeo, cMat); m.visible = false; m.castShadow = false;
      scene.add(m); this.casings.push({ mesh: m, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, bounced: 0 });
    }
    this.casingCursor = 0;

    // ondas de choque
    this.rings = [];
    const rGeo = new THREE.RingGeometry(0.82, 1, 56);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const m = new THREE.Mesh(rGeo, mat); m.rotation.x = -Math.PI / 2; m.visible = false;
      scene.add(m); this.rings.push({ mesh: m, life: 0, maxLife: 1, from: 0.5, to: 5, color: new THREE.Color() });
    }
    this.ringCursor = 0;

    // luz de impacto (pool de 2 point lights)
    this.flashes = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 9, 2); scene.add(l);
      this.flashes.push({ light: l, life: 0 });
    }
    this.flashCursor = 0;
  }

  setPixelRatio(pr) {
    this.blood.pixelRatio = pr; this.sparks.pixelRatio = pr; this.dust.pixelRatio = pr; this.embers.pixelRatio = pr;
  }
  setViewScale(scale) { for (const p of [this.blood, this.sparks, this.dust, this.embers]) p.setScale(scale); }

  // ── Sangue ────────────────────────────────────────────────
  bloodBurst(pos, dir, amount = 1, headshot = false, upward = true) {
    const n = Math.round((headshot ? 22 : 11) * amount);
    for (let i = 0; i < n; i++) {
      const sp = rand(1.2, 4.8) * (headshot ? 1.25 : 1) * amount;
      const spread = 0.55;
      const vx = (dir.x + rand(-spread, spread)) * sp + rand(-0.7, 0.7);
      const vy = (dir.y + rand(-0.15, 0.75)) * sp + (upward ? rand(0.4, 2.2) : 0);
      const vz = (dir.z + rand(-spread, spread)) * sp + rand(-0.7, 0.7);
      const dark = rand(0.55, 1.0);
      this.blood.spawn({
        x: pos.x + rand(-0.08, 0.08), y: pos.y + rand(-0.08, 0.1), z: pos.z + rand(-0.08, 0.08),
        vx, vy, vz, color: [0.34 * dark + 0.1, 0.025 * dark, 0.02 * dark],
        life: rand(0.5, 1.05), size: rand(0.045, 0.11) * (headshot ? 1.2 : 1), gravity: 11, drag: 0.7, bounce: true, alpha: 0.95
      });
    }
    // névoa de sangue
    for (let i = 0; i < (headshot ? 5 : 2); i++) {
      this.dust.spawn({
        x: pos.x + rand(-0.05, 0.05), y: pos.y + rand(-0.03, 0.06), z: pos.z + rand(-0.05, 0.05),
        vx: dir.x * rand(0.4, 1.4) + rand(-0.3, 0.3), vy: rand(0.1, 0.6), vz: dir.z * rand(0.4, 1.4) + rand(-0.3, 0.3),
        color: [0.28, 0.02, 0.02], life: rand(0.28, 0.5), size: rand(0.14, 0.28), gravity: 0.2, drag: 2.5, grow: 1.6, alpha: 0.45
      });
    }
    if (upward) this.groundBlood(pos, headshot ? 1.35 : 0.85);
  }

  groundBlood(pos, scale = 1) {
    // mancha no chão próxima
    const d = this.decals[this.decalCursor]; this.decalCursor = (this.decalCursor + 1) % this.decals.length;
    d.mesh.material.map = Math.random() < 0.5 ? this.tex.blood1 : this.tex.blood2;
    d.mesh.material.opacity = rand(0.7, 0.95);
    d.mesh.position.set(pos.x + rand(-0.35, 0.35), 0.018 + (this.decalCursor % 5) * 0.0012, pos.z + rand(-0.35, 0.35));
    d.mesh.rotation.set(-Math.PI / 2, 0, rand(0, TAU));
    const s = rand(0.75, 1.35) * scale; d.mesh.scale.set(s, s, s);
    d.mesh.visible = true; d.life = d.maxLife = rand(22, 34);
  }

  // ── Impacto em superfície ─────────────────────────────────
  worldImpact(point, normal, kind = 'concrete') {
    const n = normal.clone();
    if (kind === 'metal') {
      for (let i = 0; i < 9; i++) {
        const s = rand(2.5, 7);
        this.sparks.spawn({
          x: point.x, y: point.y, z: point.z,
          vx: (n.x + rand(-0.7, 0.7)) * s, vy: (n.y + rand(-0.2, 0.9)) * s, vz: (n.z + rand(-0.7, 0.7)) * s,
          color: [1.8, 1.05, 0.38], life: rand(0.14, 0.36), size: rand(0.035, 0.075), gravity: 7, drag: 0.6, alpha: 1
        });
      }
      this.spawnFlash(point, 0xffb060, 6, 0.07);
    } else {
      for (let i = 0; i < 4; i++) {
        this.dust.spawn({
          x: point.x, y: point.y, z: point.z,
          vx: n.x * rand(0.4, 1.4) + rand(-0.5, 0.5), vy: n.y * rand(0.4, 1.0) + rand(0.1, 0.6), vz: n.z * rand(0.4, 1.4) + rand(-0.5, 0.5),
          color: [0.42, 0.38, 0.34], life: rand(0.45, 0.85), size: rand(0.12, 0.26), gravity: 0.1, drag: 2.2, grow: 2.0, alpha: 0.4
        });
      }
      for (let i = 0; i < 2; i++) {
        this.sparks.spawn({ x: point.x, y: point.y, z: point.z, vx: n.x * rand(1, 3) + rand(-1, 1), vy: rand(0.5, 2.2), vz: n.z * rand(1, 3) + rand(-1, 1), color: [1.4, 0.9, 0.5], life: rand(0.1, 0.25), size: rand(0.025, 0.05), gravity: 8, drag: 0.5 });
      }
    }
    // buraco de bala
    if (kind !== 'flesh') {
      const h = this.holes[this.holeCursor]; this.holeCursor = (this.holeCursor + 1) % this.holes.length;
      h.mesh.position.copy(point).addScaledVector(n, 0.012);
      h.mesh.lookAt(_v1.copy(point).add(n));
      h.mesh.rotateZ(rand(0, TAU));
      const sc = rand(0.75, 1.25); h.mesh.scale.set(sc, sc, sc);
      h.mesh.visible = true; h.life = 26;
    }
  }

  spawnFlash(pos, color = 0xffb060, intensity = 8, life = 0.08) {
    const f = this.flashes[this.flashCursor]; this.flashCursor = (this.flashCursor + 1) % this.flashes.length;
    f.light.position.copy(pos); f.light.color.setHex(color); f.light.intensity = intensity; f.life = life; f.maxLife = life; f.base = intensity;
  }

  muzzleSmoke(pos, dir) {
    for (let i = 0; i < 2; i++) {
      this.dust.spawn({
        x: pos.x, y: pos.y, z: pos.z, vx: dir.x * rand(0.8, 1.8) + rand(-0.2, 0.2), vy: rand(0.2, 0.7), vz: dir.z * rand(0.8, 1.8) + rand(-0.2, 0.2),
        color: [0.62, 0.6, 0.58], life: rand(0.5, 0.95), size: rand(0.1, 0.2), gravity: -0.25, drag: 2.8, grow: 2.6, alpha: 0.22
      });
    }
  }

  embersBurst(pos, count = 10, color = [1.8, 0.7, 0.22]) {
    for (let i = 0; i < count; i++) {
      this.embers.spawn({
        x: pos.x + rand(-0.2, 0.2), y: pos.y + rand(0, 0.3), z: pos.z + rand(-0.2, 0.2),
        vx: rand(-1.2, 1.2), vy: rand(0.8, 3.5), vz: rand(-1.2, 1.2),
        color, life: rand(0.5, 1.6), size: rand(0.03, 0.075), gravity: -0.25, drag: 0.6, alpha: 1, grow: 0.2
      });
    }
  }

  // ── Tracer / cápsula / anel ───────────────────────────────
  tracer(from, to, color = [3.2, 2.0, 0.8]) {
    const tr = this.tracers[this.tracerCursor]; this.tracerCursor = (this.tracerCursor + 1) % this.tracers.length;
    const d = _v1.subVectors(to, from); const len = d.length(); if (len < 0.2) return;
    tr.mesh.position.copy(from).addScaledVector(d, 0.5);
    _q1.setFromUnitVectors(_v2.set(0, 1, 0), d.normalize());
    tr.mesh.quaternion.copy(_q1);
    const r = rand(0.7, 1.1) * 0.65; // raio fino
    tr.mesh.scale.set(0.012 * r, len, 0.012 * r);
    tr.mesh.material.color.setRGB(color[0], color[1], color[2]);
    tr.mesh.visible = true; tr.life = 0.055;
  }

  casing(pos, vel) {
    const c = this.casings[this.casingCursor]; this.casingCursor = (this.casingCursor + 1) % this.casings.length;
    c.mesh.position.copy(pos); c.vel.copy(vel); c.spin.set(rand(-18, 18), rand(-12, 12), rand(-18, 18));
    c.mesh.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
    c.mesh.visible = true; c.life = 3.0; c.bounced = 0;
  }

  ring(pos, color = 0xff9a4a, from = 0.6, to = 5.5, life = 0.55) {
    const r = this.rings[this.ringCursor]; this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    r.mesh.position.set(pos.x, (pos.y || 0) + 0.06, pos.z);
    r.from = from; r.to = to; r.life = r.maxLife = life; r.color.setHex(color);
    r.mesh.visible = true;
  }

  update(dt) {
    this.blood.update(dt); this.sparks.update(dt); this.dust.update(dt); this.embers.update(dt);
    for (const d of this.decals) {
      if (d.life > 0) {
        d.life -= dt;
        if (d.life < 3) d.mesh.material.opacity = Math.max(0, d.life / 3) * 0.9;
        if (d.life <= 0) d.mesh.visible = false;
      }
    }
    for (const h of this.holes) {
      if (h.life > 0) { h.life -= dt; if (h.life <= 0) h.mesh.visible = false; }
    }
    for (const t of this.tracers) {
      if (t.life > 0) { t.life -= dt; if (t.life <= 0) t.mesh.visible = false; }
    }
    for (const c of this.casings) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) { c.mesh.visible = false; continue; }
      c.vel.y -= 14 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.spin.x * dt; c.mesh.rotation.y += c.spin.y * dt; c.mesh.rotation.z += c.spin.z * dt;
      if (c.mesh.position.y < 0.016) {
        c.mesh.position.y = 0.016;
        if (c.bounced < 2 && Math.abs(c.vel.y) > 0.8) { c.vel.y *= -0.38; c.vel.x *= 0.6; c.vel.z *= 0.6; c.spin.multiplyScalar(0.5); c.bounced++; }
        else { c.vel.set(0, 0, 0); c.spin.set(0, 0, 0); c.mesh.rotation.x = Math.PI / 2; }
      }
    }
    for (const r of this.rings) {
      if (r.life > 0) {
        r.life -= dt;
        const t = 1 - Math.max(0, r.life / r.maxLife);
        const s = r.from + (r.to - r.from) * (1 - Math.pow(1 - t, 2.4));
        r.mesh.scale.set(s, s, 1);
        r.mesh.material.color.copy(r.color).multiplyScalar(2.2);
        r.mesh.material.opacity = Math.pow(1 - t, 1.7) * 0.9;
        if (r.life <= 0) r.mesh.visible = false;
      }
    }
    for (const f of this.flashes) {
      if (f.life > 0) { f.life -= dt; f.light.intensity = Math.max(0, f.life / f.maxLife) * f.base; if (f.life <= 0) f.light.intensity = 0; }
    }
  }
}
