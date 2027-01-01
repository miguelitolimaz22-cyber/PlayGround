// ─────────────────────────────────────────────────────────────
// MUNDO — Praça da Estação Aurora: prédios, clínica, heliponto,
// props, iluminação, névoa, fogo, cinzas, placas neon e colisores.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { canvasTexture, signTexture, rand, TAU, easeOut } from './utils.js';
import { buildSky } from './assets.js';

function flameTexture() {
  return canvasTexture(128, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h * 0.68, 4, w / 2, h * 0.62, w * 0.62);
    g.addColorStop(0, 'rgba(255,246,210,1)');
    g.addColorStop(0.22, 'rgba(255,196,92,.95)');
    g.addColorStop(0.5, 'rgba(255,112,28,.7)');
    g.addColorStop(0.8, 'rgba(190,40,10,.25)');
    g.addColorStop(1, 'rgba(120,10,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.04);
    ctx.bezierCurveTo(w * 0.82, h * 0.34, w * 0.94, h * 0.64, w * 0.66, h * 0.9);
    ctx.bezierCurveTo(w * 0.54, h * 1.0, w * 0.46, h * 1.0, w * 0.34, h * 0.9);
    ctx.bezierCurveTo(w * 0.06, h * 0.64, w * 0.18, h * 0.34, w / 2, h * 0.04);
    ctx.fill();
  });
}

const WARM = [1.0, 0.72, 0.42];
const COLD = [0.48, 0.82, 0.92];

export class World {
  constructor(scene, physics, tex, quality, fx) {
    this.scene = scene; this.physics = physics; this.tex = tex; this.quality = quality; this.fx = fx;
    this.time = 0; this.flames = []; this.flickerLights = []; this.emberAcc = 0;
    this.landmarks = {
      clinic: new THREE.Vector3(0, 0, -31.6),
      clinicDoor: new THREE.Vector3(0, 0.22, -32.0),
      extraction: new THREE.Vector3(0, 0, 26.4),
      center: new THREE.Vector3(0, 0, 1.5),
      relay: new THREE.Vector3(0, 0, 9.5)
    };
    this.spawnPoints = [
      [-29, -17], [29, -17], [-29, 3], [29, 3], [-29, 21], [29, 21],
      [-9, -22], [9, -22], [-21, 16], [21, 16], [-18, -25], [18, -25],
      [-24, -8], [24, -7], [-10, 26], [10, 26]
    ];
    this._build();
  }

  // ── helpers ──────────────────────────────────────────────
  _mat(color, opts = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.86, metalness: opts.metal ?? 0.05, ...opts.extra });
  }
  _box(w, h, d, mat, x, y, z, opts = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast ?? false; m.receiveShadow = opts.recv ?? true;
    (opts.parent || this.scene).add(m);
    return m;
  }
  _cyl(rt, rb, h, mat, x, y, z, opts = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, opts.seg || 12), mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast ?? false; m.receiveShadow = opts.recv ?? true;
    (opts.parent || this.scene).add(m);
    return m;
  }
  _solid(minX, maxX, minZ, maxZ, h, tag = 'world', y0 = 0) {
    return this.physics.addBox(minX, maxX, y0, y0 + h, minZ, maxZ, { tag });
  }
  _spriteText(text, opts) {
    const t = signTexture(text, opts);
    const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide, blending: opts?.additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const w = opts.worldW || 8, h = opts.worldH || 2;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    if (opts.pos) m.position.set(...opts.pos);
    if (opts.ry !== undefined) m.rotation.y = opts.ry;
    this.scene.add(m);
    return m;
  }

  // ── construção da cena ───────────────────────────────────
  _build() {
    const { scene, physics, quality } = this;
    const q = quality;
    scene.fog = new THREE.FogExp2(0x0a141c, 0.0135);
    scene.background = new THREE.Color(0x070d14);

    // Céu
    this.sky = buildSky(260);
    this.sky.position.set(0, 0, 0);
    scene.add(this.sky);

    // Luzes globais
    this.hemi = new THREE.HemisphereLight(0x466b95, 0x2a1a12, 0.85);
    scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0xa8c8ff, 1.55);
    this.moon.position.set(-26, 38, -32);
    this.moon.target.position.set(0, 0, 0);
    scene.add(this.moon, this.moon.target);
    if (q.shadows) {
      this.moon.castShadow = true;
      this.moon.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      this.moon.shadow.camera.left = -40; this.moon.shadow.camera.right = 40;
      this.moon.shadow.camera.top = 44; this.moon.shadow.camera.bottom = -44;
      this.moon.shadow.camera.near = 2; this.moon.shadow.camera.far = 110;
      this.moon.shadow.bias = -0.0007;
      this.moon.shadow.normalBias = 0.025;
    }
    // Luz quente do poente / incêndios ao sul
    this.dusk = new THREE.DirectionalLight(0xff8a4c, 0.62);
    this.dusk.position.set(18, 14, 36);
    scene.add(this.dusk);
    this.fill = new THREE.DirectionalLight(0x2d6fa3, 0.35);
    this.fill.position.set(20, 18, 10);
    scene.add(this.fill);

    // ── chão ────────────────────────────────────────────────
    const asphaltMap = this.tex.asphalt.clone(); asphaltMap.needsUpdate = true; asphaltMap.wrapS = asphaltMap.wrapT = THREE.RepeatWrapping; asphaltMap.repeat.set(7, 8);
    const groundMat = new THREE.MeshStandardMaterial({ map: asphaltMap, color: 0x6b7276, roughness: 0.9, metalness: 0.08, envMapIntensity: 0.4 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 130), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    scene.add(ground);
    // asfalto molhado: manchas escuras refletivas
    const puddleMat = new THREE.MeshStandardMaterial({ color: 0x101a22, roughness: 0.12, metalness: 0.65, transparent: true, opacity: 0.6, envMapIntensity: 1.3 });
    for (const [x, z, sx, sz, rot] of [[-6, 13, 5, 2.4, 0.2], [8, -4, 4.4, 2, -0.3], [-11, -11, 4, 2.2, 0.5], [13, 16, 4.5, 2, 0.1], [-18, 5, 3.4, 1.7, -0.2], [3, -22, 5, 2.2, 0.15]]) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(1, 20), puddleMat);
      p.rotation.x = -Math.PI / 2; p.rotation.z = rot; p.scale.set(sx, sz, 1); p.position.set(x, 0.012, z); p.receiveShadow = true; scene.add(p);
    }

    // faixas / círculo central
    const paintW = new THREE.MeshStandardMaterial({ color: 0xb8b4a4, roughness: 0.85, transparent: true, opacity: 0.45 });
    const paintY = new THREE.MeshStandardMaterial({ color: 0xc79a45, roughness: 0.85, transparent: true, opacity: 0.5 });
    // faixa amarela central (eixo norte-sul)
    for (let z = -28; z < 24; z += 4.3) {
      if (Math.abs(z - 1.5) < 5) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.2), paintY); m.rotation.x = -Math.PI / 2; m.position.set(-1.9, 0.013, z); scene.add(m);
      const m2 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.2), paintY); m2.rotation.x = -Math.PI / 2; m2.position.set(1.9, 0.013, z); scene.add(m2);
    }
    // faixas de pedestres diante da clínica
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.8), paintW); m.rotation.x = -Math.PI / 2; m.position.set(-4.2 + i * 1.4, 0.014, -27.5); scene.add(m);
    }
    // anel da praça
    const ringMat = new THREE.MeshStandardMaterial({ map: this.tex.concrete, color: 0x7d7f7c, roughness: 0.88 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(7.2, 8.6, 48), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.011, 1.5); ring.receiveShadow = true; scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(11.5, 11.85, 48), paintY);
    ring2.rotation.x = -Math.PI / 2; ring2.position.set(0, 0.012, 1.5); scene.add(ring2);

    // ── prédios e janelas ───────────────────────────────────
    this._buildBuildings();

    // ── clínica ─────────────────────────────────────────────
    this._buildClinic();

    // ── heliponto / extração ────────────────────────────────
    this._buildHelipad();

    // ── props / cobertura ───────────────────────────────────
    this._buildProps();

    // ── postes e luzes ──────────────────────────────────────
    this._buildLamps();

    // ── placas e neon ───────────────────────────────────────
    this._buildSigns();

    // ── fogo, fumaça, cinzas ────────────────────────────────
    this._buildFire();
    this._buildAsh();

    // ── decalques de sangue antigos no chão ─────────────────
    const bloodMat1 = new THREE.MeshBasicMaterial({ map: this.tex.blood1, transparent: true, opacity: 0.65, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const bloodMat2 = new THREE.MeshBasicMaterial({ map: this.tex.blood2, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const [x, z, s, r, k] of [[-6.5, 13.5, 2.6, 0.4, 1], [5, -5, 2.2, 2.1, 2], [-12, -12, 3.0, 1.2, 1], [13, 15, 2.4, 0.2, 2], [3.5, 20, 1.8, 2.6, 1], [-18, 6, 2.2, 0.9, 2], [10, -18, 2.6, 1.8, 1], [-2, -24, 2.0, 0.6, 2], [21, 2, 1.9, 2.9, 1], [-23, 18, 2.1, 1.1, 2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), k === 1 ? bloodMat1 : bloodMat2);
      m.rotation.x = -Math.PI / 2; m.rotation.z = r; m.scale.set(s, s, 1); m.position.set(x, 0.016 + (k * 0.0008), z); m.renderOrder = 2; scene.add(m);
    }
  }

  _buildBuildings() {
    const { scene, physics } = this;
    const bodies = [
      // [cx, cz, w, d, h, cor, lado]
      [-38.6, -25.5, 11, 11.5, 15, 0x26323a, 'W'],
      [-38.2, -9.8, 11, 12.5, 10.5, 0x2f3a40, 'W'],
      [-38.8, 6.0, 11.5, 12.5, 17, 0x222d35, 'W'],
      [-38.4, 21.0, 11, 12.0, 11.5, 0x2c353b, 'W'],
      [-37.8, 31.8, 10, 7.0, 8.5, 0x1f282e, 'W'],
      [38.6, -26.5, 11, 12.0, 12.5, 0x28343b, 'E'],
      [38.2, -11.0, 11, 13.0, 16.5, 0x303b41, 'E'],
      [38.6, 3.8, 11.5, 11.0, 10.0, 0x232e36, 'E'],
      [38.4, 18.0, 11, 14.0, 18.5, 0x262f36, 'E'],
      [37.8, 30.6, 10, 8.5, 9.0, 0x1d262c, 'E'],
      // norte — alas ao lado da clínica
      [-22.5, -40.2, 14, 9.5, 12.0, 0x27323a, 'S'],
      [22.5, -40.2, 14, 9.5, 16.0, 0x2b353c, 'S'],
      // sul — muro / prédios baixos com vão central
      [-19.5, 37.6, 26, 8.0, 9.5, 0x252e34, 'N'],
      [19.5, 37.6, 26, 8.0, 11.0, 0x202a31, 'N']
    ];
    const winGeo = new THREE.PlaneGeometry(1.05, 1.45);
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const windows = [];
    const rng = (() => { let s = 1337; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();

    for (const [cx, cz, w, d, h, color, side] of bodies) {
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.05, map: this.tex.concrete, envMapIntensity: 0.35 });
      const matClone = mat.clone(); matClone.map = this.tex.concrete.clone(); matClone.map.needsUpdate = true;
      matClone.map.wrapS = matClone.map.wrapT = THREE.RepeatWrapping; matClone.map.repeat.set(Math.max(1, w / 5), Math.max(1, h / 5));
      const body = this._box(w, h, d, matClone, cx, h / 2, cz, { cast: false, recv: false });
      // coroamento
      this._box(w + 0.35, 0.35, d + 0.35, new THREE.MeshStandardMaterial({ color: 0x141b20, roughness: 0.8 }), cx, h + 0.15, cz);
      // colisor (paredes externas)
      physics.addBox(cx - w / 2, cx + w / 2, 0, h, cz - d / 2, cz + d / 2, { tag: 'building' });

      // fachada voltada para a praça: gera janelas
      let fx, fz, ry;
      if (side === 'W') { fx = cx + w / 2 + 0.012; fz = cz; ry = Math.PI / 2; }
      else if (side === 'E') { fx = cx - w / 2 - 0.012; fz = cz; ry = -Math.PI / 2; }
      else if (side === 'S') { fx = cx; fz = cz + d / 2 + 0.012; ry = 0; }
      else { fx = cx; fz = cz - d / 2 - 0.012; ry = Math.PI; }
      const span = (side === 'W' || side === 'E') ? d : w;
      const cols = Math.max(2, Math.floor((span - 1.4) / 2.25));
      const rows = Math.max(2, Math.floor((h - 3.4) / 2.75));
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const off = (c - (cols - 1) / 2) * 2.25;
        const y = 3.6 + r * 2.75;
        if (y > h - 1.2) continue;
        const px = (side === 'W' || side === 'E') ? fx : fx + off;
        const pz = (side === 'W' || side === 'E') ? fz + off : fz;
        const roll = rng();
        let col;
        if (roll < 0.2) col = new THREE.Color(1.5, 0.95, 0.48);        // janela quente acesa
        else if (roll < 0.27) col = new THREE.Color(0.35, 1.1, 1.25);  // luz fria
        else if (roll < 0.46) col = new THREE.Color(0.025, 0.035, 0.05); // janela apagada
        else col = new THREE.Color(0.008, 0.013, 0.02);
        windows.push({ x: px, y, z: pz, ry, col, scale: [1, 1, 1] });
      }
      // varandas / detalhes em alguns prédios
      if ((side === 'W' || side === 'E') && h > 12) {
        const bx = side === 'W' ? cx + w / 2 + 0.35 : cx - w / 2 - 0.35;
        this._box(0.7, 0.25, span * 0.86, new THREE.MeshStandardMaterial({ color: 0x161e24, roughness: 0.8 }), bx, h * 0.56, cz);
      }
    }

    const inst = new THREE.InstancedMesh(winGeo, winMat, windows.length);
    inst.frustumCulled = false;
    const dummy = new THREE.Object3D();
    windows.forEach((w, i) => {
      dummy.position.set(w.x, w.y, w.z); dummy.rotation.set(0, w.ry, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix); inst.setColorAt(i, w.col);
    });
    inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.scene.add(inst);

    // grades / escadas de incêndio (detalhes baratos em prédios oeste/leste)
    const railMat = new THREE.MeshStandardMaterial({ color: 0x0f1418, metalness: 0.6, roughness: 0.5 });
    for (const [x, z, h] of [[-33.0, -25.5, 12], [-33.0, 6.0, 14], [33.0, -11, 13], [33.0, 18, 15]]) {
      for (let k = 0; k < 3; k++) {
        this._box(0.9, 0.08, 2.2, railMat, x + (x < 0 ? 0.35 : -0.35), 4.2 + k * 3.6, z + 1.4);
        this._box(0.06, 1.0, 2.2, railMat, x + (x < 0 ? 0.82 : -0.82), 4.7 + k * 3.6, z + 1.4);
      }
    }
  }

  _buildClinic() {
    const { scene, physics } = this;
    const cx = 0, front = -33.8;
    // corpo principal
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3c4a52, roughness: 0.82, metalness: 0.08, map: this.tex.concrete.clone() });
    bodyMat.map.wrapS = bodyMat.map.wrapT = THREE.RepeatWrapping; bodyMat.map.repeat.set(5, 3); bodyMat.map.needsUpdate = true;
    this._box(27, 14.5, 10, bodyMat, cx, 7.25, front - 5, { recv: false });
    this._box(27.8, 0.6, 10.8, new THREE.MeshStandardMaterial({ color: 0x1a2228, roughness: 0.8 }), cx, 14.8, front - 5);
    physics.addBox(-14, 14, 0, 14.5, front - 10, front, { tag: 'clinic' });
    // faixa de identidade visual
    this._box(27.1, 0.5, 0.25, new THREE.MeshStandardMaterial({ color: 0x1b6a74, roughness: 0.6, emissive: 0x0d3a42, emissiveIntensity: 0.6 }), cx, 8.6, front + 0.06);
    // entrada: pórtico
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x12191e, roughness: 0.6, metalness: 0.3 });
    this._box(0.55, 4.6, 1.4, frameMat, -2.55, 2.3, front + 0.6, { cast: true });
    this._box(0.55, 4.6, 1.4, frameMat, 2.55, 2.3, front + 0.6, { cast: true });
    this._box(6.1, 0.55, 1.8, frameMat, 0, 4.7, front + 0.75, { cast: true });
    // porta de vidro iluminada
    const glassMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.24, 0.62, 0.72), toneMapped: false });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.2), glassMat);
    door.position.set(0, 2.15, front + 0.03); scene.add(door);
    const doorBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.2, 0.1), frameMat); doorBar.position.set(0, 2.15, front + 0.06); scene.add(doorBar);
    // cruz médica luminosa
    const crossMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 1.1, 1.2), toneMapped: false });
    this._box(0.42, 1.45, 0.12, crossMat, 0, 11.2, front + 0.1);
    this._box(1.45, 0.42, 0.12, crossMat, 0, 11.2, front + 0.1);
    // toldo / iluminação de entrada
    this._box(6.4, 0.16, 3.2, new THREE.MeshStandardMaterial({ color: 0x232d33, roughness: 0.7 }), 0, 5.4, front + 1.5, { rx: 0.08 });
    // placa principal
    this._spriteText('CLÍNICA AURORA', {
      w: 1024, h: 192, color: '#d9fbff', glow: 'rgba(80,220,240,.95)', font: '800 118px "Barlow Condensed", sans-serif',
      sub: 'ATENDIMENTO DE EMERGÊNCIA — ANTÍGENO', subColor: '#6fd6e8', worldW: 12.5, worldH: 2.35, pos: [0, 9.95, front + 0.22], additive: false
    });
    // plataforma de entrada (degrau baixo, andável)
    const platMat = new THREE.MeshStandardMaterial({ color: 0x596167, roughness: 0.86, map: this.tex.concrete.clone() });
    platMat.map.wrapS = platMat.map.wrapT = THREE.RepeatWrapping; platMat.map.repeat.set(3, 1); platMat.map.needsUpdate = true;
    this._box(13.5, 0.22, 3.3, platMat, 0, 0.11, -32.05, { recv: true });
    physics.addBox(-6.75, 6.75, 0, 0.22, -33.7, -30.4, { walkable: true, tag: 'clinicStep' });
    this._box(14.4, 0.11, 0.5, platMat, 0, 0.055, -30.15);
    physics.addBox(-7.2, 7.2, 0, 0.11, -30.4, -29.9, { walkable: true, tag: 'clinicStep' });
    // luz da clínica
    const clinicLight = new THREE.PointLight(0x66d9e8, 55, 24, 1.8); clinicLight.position.set(0, 4.4, -31.6); scene.add(clinicLight);
    this.clinicLight = clinicLight;
    this.flickerLights.push({ light: clinicLight, base: 55, speed: 1.3, amount: 0.08, phase: 0 });

    // jarros / macas / caixas na frente da clínica
    const metal = new THREE.MeshStandardMaterial({ color: 0x2b3338, metalness: 0.7, roughness: 0.4 });
    this._box(2.6, 0.08, 0.9, metal, 4.9, 0.62, -32.1, { cast: true });
    for (const dx of [-1.1, 1.1]) for (const dz of [-0.32, 0.32]) this._cyl(0.035, 0.035, 0.6, metal, 4.9 + dx, 0.3, -32.1 + dz, { seg: 6 });
    this._box(1.9, 0.06, 0.8, new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.9 }), 4.9, 0.67, -32.1);
  }

  _buildHelipad() {
    const { scene } = this;
    const tex = canvasTexture(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(242,163,74,.85)'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, 228, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(230,235,230,.5)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, 196, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(242,235,220,.92)';
      ctx.font = '900 230px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('H', w / 2, h / 2 - 8);
      ctx.font = '700 34px "Barlow Condensed", sans-serif'; ctx.fillStyle = 'rgba(242,163,74,.95)';
      ctx.fillText('PONTO DE EXTRAÇÃO', w / 2, h / 2 + 148);
      // setas
      for (let i = 0; i < 4; i++) {
        ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(i * Math.PI / 2 + Math.PI / 4);
        ctx.beginPath(); ctx.moveTo(0, -212); ctx.lineTo(-14, -186); ctx.lineTo(14, -186); ctx.closePath(); ctx.fillStyle = 'rgba(182,227,108,.8)'; ctx.fill(); ctx.restore();
      }
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
    const pad = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40), mat);
    pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.02, 26.4); pad.renderOrder = 1; scene.add(pad);
    // luz de extração (feixe vertical suave)
    const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.9, 0.65), transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.6, 16, 24, 1, true), beamMat);
    beam.position.set(0, 8, 26.4); scene.add(beam);
    const exLight = new THREE.PointLight(0xcfe6ff, 42, 28, 1.8); exLight.position.set(0, 8.5, 26.4); scene.add(exLight);
    this.extractLight = exLight; this.flickerLights.push({ light: exLight, base: 42, speed: 0.9, amount: 0.12, phase: 1.7 });
    // postes de balizamento
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1a2126, metalness: 0.5, roughness: 0.5 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.4, 0.6), toneMapped: false });
    for (const [x, z] of [[-4.8, 23], [4.8, 23], [-4.8, 29.8], [4.8, 29.8]]) {
      this._cyl(0.06, 0.09, 1.1, poleMat, x, 0.55, z, { seg: 8 });
      this._box(0.16, 0.16, 0.16, bulbMat, x, 1.16, z);
    }
    // barreira de contenção ao sul (muro baixo decorativo, fora dos limites)
    this._box(8.5, 0.9, 0.25, new THREE.MeshStandardMaterial({ color: 0xb08a3c, roughness: 0.8 }), 0, 0.45, 31.9, { cast: true });
  }

  _buildProps() {
    const { scene, physics } = this;
    const rustMap = this.tex.metalRust.clone(); rustMap.wrapS = rustMap.wrapT = THREE.RepeatWrapping; rustMap.repeat.set(1, 1); rustMap.needsUpdate = true;
    const metalRust = new THREE.MeshStandardMaterial({ map: rustMap, color: 0x8b8378, roughness: 0.62, metalness: 0.72, envMapIntensity: 0.9 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x20272c, roughness: 0.48, metalness: 0.78, envMapIntensity: 1.0 });
    const concrete = new THREE.MeshStandardMaterial({ map: this.tex.concrete, color: 0x8c8d88, roughness: 0.92 });
    const sandbag = new THREE.MeshStandardMaterial({ color: 0x8f7d5c, roughness: 0.96 });
    const orange = new THREE.MeshStandardMaterial({ color: 0xd05a24, roughness: 0.78 });
    const whiteStripe = new THREE.MeshStandardMaterial({ color: 0xe6e1d2, roughness: 0.8 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x16242d, roughness: 0.12, metalness: 0.7, envMapIntensity: 1.5, transparent: true, opacity: 0.82 });

    // ── fonte / monumento central ──
    const fMat = new THREE.MeshStandardMaterial({ map: this.tex.concrete, color: 0x7b7e7d, roughness: 0.9 });
    this._cyl(3.0, 3.25, 0.82, fMat, 0, 0.41, 1.5, { seg: 20, cast: true });
    this._cyl(2.55, 2.55, 0.08, new THREE.MeshStandardMaterial({ color: 0x1b2e36, roughness: 0.08, metalness: 0.8 }), 0, 0.85, 1.5, { seg: 20 });
    this._cyl(0.7, 0.9, 1.1, fMat, 0, 1.38, 1.5, { seg: 12, cast: true });
    // estátua abstrata quebrada
    const stMat = new THREE.MeshStandardMaterial({ color: 0x3c4b41, roughness: 0.5, metalness: 0.55, envMapIntensity: 0.8 });
    this._box(0.9, 2.3, 0.65, stMat, 0.05, 3.05, 1.5, { rz: 0.16, cast: true });
    this._box(0.7, 0.9, 0.6, stMat, -0.08, 4.35, 1.5, { rz: -0.3, cast: true });
    this._cyl(0.22, 0.28, 0.55, stMat, 0.38, 4.95, 1.5, { rz: -0.9, seg: 8, cast: true });
    physics.addBox(-2.7, 2.7, 0, 1.0, -1.2, 4.2, { tag: 'fountain' });

    // ── ônibus acidentado ──
    const bus = new THREE.Group(); bus.position.set(-11.2, 0, 10.8); bus.rotation.y = 0.46; scene.add(bus);
    const busMat = new THREE.MeshStandardMaterial({ color: 0xb27a2a, roughness: 0.58, metalness: 0.32, envMapIntensity: 0.9 });
    const busBody = this._box(2.7, 2.5, 9.2, busMat, 0, 1.65, 0, { parent: bus, cast: true });
    this._box(2.6, 0.55, 9.0, darkMetal, 0, 0.48, 0, { parent: bus, cast: true });
    this._box(2.72, 0.18, 9.22, whiteStripe, 0, 2.35, 0, { parent: bus });
    // janelas
    const winMat = new THREE.MeshStandardMaterial({ color: 0x0d1a20, roughness: 0.15, metalness: 0.7, envMapIntensity: 1.2 });
    for (let i = 0; i < 6; i++) {
      this._box(2.74, 0.78, 1.12, winMat, 0, 2.0, -3.6 + i * 1.42, { parent: bus });
    }
    this._box(2.3, 0.9, 0.1, winMat, 0, 2.0, 4.62, { parent: bus });
    // faróis
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.7), toneMapped: false });
    this._box(0.36, 0.2, 0.06, lamp, 0.8, 0.85, 4.62, { parent: bus });
    this._box(0.36, 0.2, 0.06, lamp, -0.8, 0.85, 4.62, { parent: bus });
    // rodas
    for (const z of [-3.1, 3.1]) for (const x of [-1.3, 1.3]) {
      const w = this._cyl(0.5, 0.5, 0.3, new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: 0.9 }), x, 0.5, z, { parent: bus, seg: 14 }); w.rotation.z = Math.PI / 2;
    }
    // traseira amassada
    this._box(2.6, 1.6, 1.6, busMat, 0.3, 1.5, 5.1, { parent: bus, ry: 0.22, rx: -0.14, cast: true });
    physics.addBox(-16.2, -6.2, 0, 3.05, 7.2, 14.4, { tag: 'bus' });

    // ── carros ──
    const makeCar = (x, z, ry, color, hx, hz) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
      const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.65, envMapIntensity: 1.2 });
      this._box(1.86, 0.62, 4.3, paint, 0, 0.66, 0, { parent: g, cast: true });
      this._box(1.68, 0.56, 2.1, paint, 0, 1.2, -0.15, { parent: g, cast: true });
      this._box(1.72, 0.42, 1.9, winMat, 0, 1.22, -0.15, { parent: g });
      this._box(1.74, 0.42, 0.08, winMat, 0, 1.22, 0.9, { parent: g });
      for (const zz of [-1.35, 1.35]) for (const xx of [-0.95, 0.95]) {
        const w = this._cyl(0.34, 0.34, 0.24, new THREE.MeshStandardMaterial({ color: 0x0a0c0e, roughness: 0.92 }), xx, 0.34, zz, { parent: g, seg: 12 }); w.rotation.z = Math.PI / 2;
      }
      // luz de posição fraca
      const rear = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.1, 0.06), toneMapped: false });
      this._box(0.34, 0.12, 0.05, rear, 0.6, 0.74, -2.16, { parent: g });
      this._box(0.34, 0.12, 0.05, rear, -0.6, 0.74, -2.16, { parent: g });
      physics.addBox(x - hx, x + hx, 0, 1.55, z - hz, z + hz, { tag: 'car' });
    };
    makeCar(10.6, 9.2, -0.42, 0x3e4d5a, 2.5, 2.2);
    makeCar(-15.2, -3.4, 1.18, 0x6a2d26, 2.6, 2.4);
    makeCar(16.8, 21.8, 0.18, 0x4a5258, 2.4, 2.2);
    makeCar(-6.4, -23.4, 1.42, 0x394a3e, 2.5, 2.3);
    makeCar(22.5, -5.6, 0.2, 0x54514a, 2.5, 2.3);

    // ── quiosques ──
    const makeKiosk = (x, z, w, d, h, bodyColor, signText, signColor) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
      const m = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.72, metalness: 0.24, map: this.tex.concrete });
      this._box(w, h, d, m, 0, h / 2, 0, { parent: g, cast: true });
      this._box(w + 0.8, 0.22, d + 0.8, darkMetal, 0, h + 0.1, 0, { parent: g, cast: true });
      // balcão / janela
      const shutter = new THREE.MeshStandardMaterial({ color: 0x141b20, roughness: 0.7, metalness: 0.4 });
      this._box(w * 0.72, h * 0.42, 0.08, shutter, 0, h * 0.56, d / 2 + 0.02, { parent: g });
      for (let i = 0; i < 4; i++) this._box(w * 0.72, 0.04, 0.12, darkMetal, 0, h * 0.38 + i * h * 0.1, d / 2 + 0.05, { parent: g });
      this._box(w * 0.8, 0.1, 0.55, darkMetal, 0, h * 0.4, d / 2 + 0.3, { parent: g });
      // placa
      const t = signTexture(signText, { w: 512, h: 128, color: '#fff1d8', glow: signColor, font: '800 76px "Barlow Condensed", sans-serif' });
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, w * 0.86 * 0.25), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false }));
      s.position.set(0, h * 0.86, d / 2 + 0.09); g.add(s);
      physics.addBox(x - w / 2, x + w / 2, 0, h + 0.2, z - d / 2, z + d / 2, { tag: 'kiosk' });
    };
    makeKiosk(15.4, -7.4, 4.6, 3.4, 3.1, 0x3d4a4c, 'MERCADO 24H', 'rgba(255,170,70,.9)');
    makeKiosk(-17.4, 19.6, 4.2, 3.2, 2.8, 0x4b3d36, 'CAFÉ DA PRAÇA', 'rgba(255,130,80,.85)');

    // ── contêineres ──
    const makeContainer = (x, z, w, d, h, color, ry, hx, hz) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.5, map: this.tex.metalRust });
      this._box(w, h, d, m, 0, h / 2 + 0.08, 0, { parent: g, cast: true });
      for (let i = 0; i < Math.floor((w > d ? w : d) / 0.6); i++) {
        if (w > d) this._box(0.08, h * 0.94, d + 0.06, darkMetal, -w / 2 + 0.35 + i * 0.6, h / 2 + 0.08, 0, { parent: g });
        else this._box(w + 0.06, h * 0.94, 0.08, darkMetal, 0, h / 2 + 0.08, -d / 2 + 0.35 + i * 0.6, { parent: g });
      }
      physics.addBox(x - hx, x + hx, 0, h + 0.08, z - hz, z + hz, { tag: 'container' });
    };
    makeContainer(21.2, -17.4, 6.0, 2.6, 2.7, 0x2f5a5e, 0.16, 3.3, 1.75);
    makeContainer(-21.5, -20.6, 2.6, 6.2, 2.6, 0x6b3a2c, -0.1, 1.75, 3.3);
    makeContainer(23.0, 1.2, 5.4, 2.5, 2.4, 0x40525a, 1.42, 1.9, 3.0);

    // ── barreiras / sacos de areia ──
    const makeSandbags = (x, z, len, ry, h = 1.0) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
      const rows = 3, cols = Math.round(len / 0.62);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols - (r === rows - 1 ? 1 : 0); c++) {
        const bag = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), sandbag);
        bag.scale.set(1.05, 0.46, 0.66); bag.position.set(-len / 2 + 0.34 + c * 0.62 + (r % 2) * 0.12, 0.17 + r * 0.3, (r % 2) * 0.05);
        bag.rotation.y = rand(-0.12, 0.12); bag.castShadow = true; bag.receiveShadow = true; g.add(bag);
      }
      const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
      const hx = (len / 2) * c + 0.34 * s, hz = (len / 2) * s + 0.34 * c;
      physics.addBox(x - hx, x + hx, 0, h, z - hz, z + hz, { tag: 'sandbag' });
    };
    makeSandbags(-6.6, 16.4, 4.6, 0.12);
    makeSandbags(6.6, 16.4, 4.6, -0.12);
    makeSandbags(-13.4, 1.6, 4.2, 0.02);
    makeSandbags(14.2, 13.6, 3.8, -0.3);
    makeSandbags(-9.5, -15.8, 4.4, 0.25);
    makeSandbags(9.6, -15.6, 4.0, -0.2);

    const makeBarrier = (x, z, ry) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
      this._box(2.0, 0.72, 0.34, orange, 0, 0.52, 0, { parent: g, cast: true });
      for (let i = 0; i < 3; i++) this._box(0.3, 0.5, 0.36, whiteStripe, -0.62 + i * 0.62, 0.56, 0, { parent: g });
      this._box(2.0, 0.1, 0.72, darkMetal, 0, 0.06, 0, { parent: g });
      for (const sx of [-0.7, 0.7]) this._box(0.1, 0.4, 0.56, darkMetal, sx, 0.2, 0, { parent: g });
      const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
      const hx = 1.05 * c + 0.38 * s, hz = 1.05 * s + 0.38 * c;
      physics.addBox(x - hx, x + hx, 0, 0.95, z - hz, z + hz, { tag: 'barrier' });
    };
    makeBarrier(-3.4, 6.9, 0.18);
    makeBarrier(3.6, 6.8, -0.15);
    makeBarrier(-22.6, -8.4, 0.7);
    makeBarrier(22.0, -12.6, -0.5);
    makeBarrier(-12.6, 25.4, 0.9);
    makeBarrier(12.4, 25.2, -0.8);

    // ── caixas / entulho / lixeiras ──
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x6f5a3c, roughness: 0.9, map: this.tex.concrete });
    const cratePositions = [[13.0, -10.6, 1.05, 0.3], [14.1, -10.3, 0.8, 0.1], [13.4, -10.5, 0.7, 0.7], [-16.2, 16.4, 1.0, 0.2], [-15.2, 16.8, 0.75, -0.3], [20.0, -13.8, 1.1, 0.5], [-22.6, -14.8, 1.0, 0.3], [16.8, 14.6, 0.9, 0.1]];
    cratePositions.forEach(([x, z, s, ry], i) => {
      const y = i === 2 ? 1.05 + s / 2 - 0.28 : s / 2;
      this._box(s, s, s, crateMat, x, y, z, { ry, cast: true });
      if (i === 2) physics.addBox(x - s / 2, x + s / 2, 0, 1.45, z - s / 2, z + s / 2, { tag: 'crate' });
    });

    // barris (alguns em chamas — os fogos são adicionados em _buildFire)
    const barrelMat = new THREE.MeshStandardMaterial({ map: this.tex.metalRust, color: 0x5a4034, roughness: 0.7, metalness: 0.55 });
    this.fireSpots = [[4.6, 15.4], [-12.8, 8.6], [12.6, -1.8], [-18.6, -12.7]];
    for (const [x, z] of this.fireSpots) {
      this._cyl(0.36, 0.34, 0.95, barrelMat, x, 0.475, z, { seg: 12, cast: true });
      this._cyl(0.3, 0.3, 0.05, new THREE.MeshStandardMaterial({ color: 0x1a0f08, roughness: 0.9, emissive: 0xff5a1a, emissiveIntensity: 1.4 }), x, 0.94, z, { seg: 12 });
      physics.addBox(x - 0.36, x + 0.36, 0, 0.95, z - 0.36, z + 0.36, { tag: 'barrel' });
    }
    // lixeiras / sacos de lixo
    const trashMat = new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 0.62, metalness: 0.3 });
    for (const [x, z] of [[18.2, -10.4], [-20.4, 15.2], [14.0, 6.2], [-9.4, -19.2], [11.6, -23.0]]) {
      this._cyl(0.42, 0.36, 1.05, trashMat, x, 0.525, z, { seg: 10, cast: true });
      this._box(0.56, 0.4, 0.5, trashMat, x + 0.72, 0.2, z + 0.3, { ry: 0.5, cast: true });
      physics.addBox(x - 0.45, x + 0.45, 0, 1.05, z - 0.45, z + 0.45, { tag: 'trash' });
    }
    // hidrante
    const hyd = new THREE.MeshStandardMaterial({ color: 0xa93a25, roughness: 0.6, metalness: 0.4 });
    this._cyl(0.14, 0.18, 0.62, hyd, 5.8, 0.31, 19.2, { seg: 8, cast: true });
    this._cyl(0.2, 0.2, 0.12, hyd, 5.8, 0.52, 19.2, { seg: 8, cast: true });
  }

  _buildLamps() {
    const { scene } = this;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1c2328, roughness: 0.55, metalness: 0.72 });
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.5, 0.95), toneMapped: false });
    const spots = [[-10.2, 17.2, 1], [10.2, 17.2, -1], [-10.2, -13.4, 1], [10.2, -13.4, -1], [-24.5, 5.4, 1], [24.5, 5.6, -1], [-24.5, -13, 1], [24.5, 18.2, -1]];
    for (const [x, z, dir] of spots) {
      this._cyl(0.09, 0.14, 6.2, poleMat, x, 3.1, z, { seg: 8, cast: true });
      this._box(1.5, 0.09, 0.09, poleMat, x + dir * 0.7, 6.15, z);
      const head = this._box(0.72, 0.16, 0.3, lampMat, x + dir * 1.4, 6.02, z);
      // cone de luz falso (barato)
      const coneMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6.0, 18, 1, true), coneMat);
      cone.position.set(x + dir * 1.4, 3.02, z); scene.add(cone);
      // colisor do poste
      this.physics.addBox(x - 0.14, x + 0.14, 0, 6.2, z - 0.14, z + 0.14, { tag: 'lamp' });
    }
    // duas luzes pontuais com flicker suave (economia de luzes)
    const l1 = new THREE.PointLight(0xffc98a, 46, 24, 1.9); l1.position.set(-8.8, 5.7, 17.2); scene.add(l1);
    this.flickerLights.push({ light: l1, base: 46, speed: 7.0, amount: 0.035, phase: 0.4 });
    const l2 = new THREE.PointLight(0xffc98a, 46, 24, 1.9); l2.position.set(8.8, 5.7, -13.4); scene.add(l2);
    this.flickerLights.push({ light: l2, base: 46, speed: 6.2, amount: 0.035, phase: 2.2 });
  }

  _buildSigns() {
    // placas nas laterais dos prédios (voltadas para a praça)
    this._spriteText('MERCADO', { w: 512, h: 128, color: '#ffe4b5', glow: 'rgba(255,150,60,.85)', font: '800 82px "Barlow Condensed", sans-serif', worldW: 7.2, worldH: 1.8, pos: [-32.95, 5.4, -9.8], ry: Math.PI / 2 });
    this._spriteText('HOTEL AURORA', { w: 640, h: 128, color: '#f5f1e6', glow: 'rgba(255,190,110,.7)', font: '800 74px "Barlow Condensed", sans-serif', worldW: 9.5, worldH: 1.9, pos: [-32.95, 7.2, 6.0], ry: Math.PI / 2 });
    this._spriteText('ABRIGO', { w: 512, h: 128, color: '#d8fbff', glow: 'rgba(80,200,230,.8)', font: '800 84px "Barlow Condensed", sans-serif', worldW: 6.8, worldH: 1.7, pos: [32.95, 6.8, 18.0], ry: -Math.PI / 2 });
    this._spriteText('FARMÁCIA', { w: 512, h: 128, color: '#e6ffd8', glow: 'rgba(140,230,110,.8)', font: '800 78px "Barlow Condensed", sans-serif', worldW: 6.8, worldH: 1.7, pos: [32.95, 5.2, 3.8], ry: -Math.PI / 2 });
    // letreiro da estação / praça
    this._spriteText('PRAÇA DA ESTAÇÃO AURORA', { w: 900, h: 160, color: '#f2ead9', glow: 'rgba(255,170,90,.7)', font: '800 82px "Barlow Condensed", sans-serif', sub: 'SETOR CENTRAL — ZONA DE QUARENTENA', subColor: '#f2a34a', worldW: 11.5, worldH: 2.05, pos: [0, 6.6, -30.9], ry: 0 });
    // placas de aviso
    this._spriteText('PERIGO\nINFECTADOS', { w: 512, h: 256, bg: 'rgba(150,28,20,.88)', color: '#fff2e6', border: true, font: '800 78px "Barlow Condensed", sans-serif', worldW: 2.6, worldH: 1.3, pos: [16.1, 2.45, -9.14] });
    this._spriteText('NÃO PASSE', { w: 512, h: 128, bg: 'rgba(214,160,42,.9)', color: '#171006', font: '900 86px "Barlow Condensed", sans-serif', worldW: 2.4, worldH: 0.6, pos: [-3.4, 1.12, 6.9], ry: 0.18 });
    this._spriteText('EXTRAÇÃO →', { w: 512, h: 128, color: '#dff5c2', glow: 'rgba(182,227,108,.85)', font: '800 84px "Barlow Condensed", sans-serif', worldW: 4.6, worldH: 1.15, pos: [0, 3.4, 33.1], ry: Math.PI });
    // outdoor iluminado no topo da ala leste
    const billTex = canvasTexture(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#1c3a48'); g.addColorStop(1, '#0c1c26');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f2a34a'; ctx.fillRect(26, 26, 10, h - 52);
      ctx.fillStyle = '#f6efe0'; ctx.font = '900 88px "Barlow Condensed", sans-serif'; ctx.fillText('ESTAÇÃO', 58, 110);
      ctx.fillStyle = '#f2a34a'; ctx.font = '900 104px "Barlow Condensed", sans-serif'; ctx.fillText('AURORA', 58, 205);
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, w - 20, h - 20);
    });
    const bill = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 4.75), new THREE.MeshBasicMaterial({ map: billTex, toneMapped: false }));
    bill.position.set(-33.0, 15.0, 6.0); bill.rotation.y = Math.PI / 2; this.scene.add(bill);
    this._box(0.35, 0.3, 9.8, new THREE.MeshStandardMaterial({ color: 0x0f1519, metalness: 0.6, roughness: 0.5 }), -33.2, 17.4, 6.0);
  }

  _buildFire() {
    const tex = flameTexture();
    for (let i = 0; i < this.fireSpots.length; i++) {
      const [x, z] = this.fireSpots[i];
      const g = new THREE.Group(); g.position.set(x, 0.95, z); this.scene.add(g);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, color: new THREE.Color(1.7, 1.15, 0.7) });
      const planes = [];
      for (let k = 0; k < 3; k++) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.55), mat);
        p.position.y = 0.62; p.rotation.y = (k / 3) * Math.PI; p.renderOrder = 8; g.add(p); planes.push(p);
      }
      this.flames.push({ group: g, planes, phase: i * 1.9, light: i === 0 ? null : null });
    }
    // luz do fogo principal
    const fireLight = new THREE.PointLight(0xff7a30, 52, 22, 1.9); fireLight.position.set(4.6, 2.2, 15.4); this.scene.add(fireLight);
    this.flickerLights.push({ light: fireLight, base: 52, speed: 11, amount: 0.18, phase: 0.9, noise: true });
    this.fireLight = fireLight;
  }

  _buildAsh() {
    const N = 150;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = rand(-34, 34); pos[i * 3 + 1] = rand(0.3, 11); pos[i * 3 + 2] = rand(-36, 32); seed[i] = Math.random() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({ map: this.tex.soft, color: 0xffb070, size: 0.085, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false });
    this.ash = new THREE.Points(geo, mat); this.ash.frustumCulled = false; this.ash.renderOrder = 7;
    this.ashSeed = seed; this.scene.add(this.ash);
  }

  // ── update ──────────────────────────────────────────────
  update(dt, playerPos) {
    this.time += dt; const t = this.time;
    if (this.sky) this.sky.material.uniforms.uTime.value = t;
    // chamas
    for (const f of this.flames) {
      const s = 0.86 + 0.2 * Math.sin(t * 9.7 + f.phase) + 0.09 * Math.sin(t * 23.3 + f.phase * 2);
      f.group.scale.set(0.9 + 0.12 * Math.sin(t * 12 + f.phase), s, 0.9 + 0.12 * Math.cos(t * 10 + f.phase));
      f.planes.forEach((p, k) => { p.rotation.z = Math.sin(t * 6 + f.phase + k * 2.1) * 0.08; p.position.x = Math.sin(t * 8 + k * 2.0 + f.phase) * 0.04; });
    }
    // luzes
    for (const l of this.flickerLights) {
      let fl = 1;
      if (l.noise) fl = 1 + Math.sin(t * l.speed + l.phase) * l.amount + Math.sin(t * l.speed * 2.7 + l.phase * 3) * l.amount * 0.6 + Math.sin(t * 31 + l.phase) * l.amount * 0.25;
      else fl = 1 + Math.sin(t * l.speed + l.phase) * l.amount + Math.sin(t * l.speed * 3.1 + l.phase) * l.amount * 0.15;
      l.light.intensity = l.base * fl;
    }
    // cinzas
    if (this.ash) {
      const p = this.ash.geometry.attributes.position.array, s = this.ashSeed;
      for (let i = 0; i < s.length; i++) {
        const i3 = i * 3;
        p[i3] += (0.35 + Math.sin(t * 0.7 + s[i]) * 0.3) * dt;
        p[i3 + 1] += (0.25 + Math.sin(t * 1.3 + s[i] * 2) * 0.16) * dt;
        p[i3 + 2] += Math.sin(t * 0.5 + s[i] * 1.7) * 0.35 * dt;
        if (p[i3 + 1] > 12) p[i3 + 1] = 0.2;
        if (p[i3] > 35) p[i3] = -35;
        if (p[i3] < -35) p[i3] = 35;
      }
      this.ash.geometry.attributes.position.needsUpdate = true;
    }
    // fagulhas ocasionais
    if (this.fx && playerPos) {
      this.emberAcc += dt;
      if (this.emberAcc > 0.16) {
        this.emberAcc = 0;
        for (const [x, z] of this.fireSpots) {
          const dx = x - playerPos.x, dz = z - playerPos.z;
          if (dx * dx + dz * dz < 900) this.fx.embersBurst({ x, y: 1.05, z }, 2, [1.9, 0.72, 0.24]);
        }
      }
    }
  }
}
