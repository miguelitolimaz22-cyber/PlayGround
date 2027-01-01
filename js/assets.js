// ─────────────────────────────────────────────────────────────
// ASSETS — carregamento de texturas locais (PBR e efeitos) com
// fallback procedural para nunca travar a inicialização.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';

const TEX_BASE = './assets/textures/';

function makeFallback(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (kind === 'bloodParticle' || kind === 'soft') {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  } else if (kind === 'smoke') {
    for (let i = 0; i < 16; i++) {
      const x = 20 + Math.random() * 88, y = 20 + Math.random() * 88, r = 16 + Math.random() * 26;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    }
  } else if (kind === 'blood1' || kind === 'blood2') {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * 44;
      const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 4 + Math.random() * 18;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(120,10,8,.95)'); g.addColorStop(0.7, 'rgba(96,6,5,.75)'); g.addColorStop(1, 'rgba(80,4,4,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  } else if (kind === 'bulletHole') {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(0.4, 'rgba(10,10,10,.75)'); g.addColorStop(0.75, 'rgba(40,40,40,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  } else {
    ctx.fillStyle = '#555'; ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(${Math.random() * 255 | 0},${Math.random() * 255 | 0},${Math.random() * 255 | 0},.08)`; ctx.fillRect(Math.random() * 128, Math.random() * 128, 3 + Math.random() * 8, 3 + Math.random() * 8); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = kind === 'bloodParticle' || kind === 'soft' || kind === 'smoke' || kind === 'blood1' || kind === 'blood2' || kind === 'bulletHole' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export async function loadTextures(onProgress) {
  const loader = new THREE.TextureLoader();
  const defs = [
    ['asphalt', 'asphalt.jpg', { srgb: true, repeat: [8, 8] }],
    ['concrete', 'concrete.jpg', { srgb: true, repeat: [2, 2] }],
    ['metalRust', 'metal_rust.jpg', { srgb: true, repeat: [2, 2] }],
    ['bloodParticle', 'blood_1.png', { srgb: false, fx: true }],
    ['soft', 'soft_particle.png', { srgb: false, fx: true }],
    ['smoke', 'smoke.png', { srgb: false, fx: true }],
    ['blood1', 'blood_1.png', { srgb: false, fx: true }],
    ['blood2', 'blood_2.png', { srgb: false, fx: true }],
    ['bulletHole', 'bullet_hole.png', { srgb: false, fx: true }]
  ];
  const out = {};
  let done = 0;
  await Promise.all(defs.map(([key, file, opt]) => new Promise(resolve => {
    loader.load(TEX_BASE + file, tex => {
      if (opt.fx) {
        tex.colorSpace = THREE.NoColorSpace;
      } else if (opt.srgb) {
        tex.colorSpace = THREE.SRGBColorSpace;
      }
      if (opt.repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(opt.repeat[0], opt.repeat[1]); }
      tex.anisotropy = 4;
      out[key] = tex;
      done++; onProgress?.(done / defs.length);
      resolve();
    }, undefined, () => {
      out[key] = makeFallback(key);
      if (opt.repeat) { out[key].wrapS = out[key].wrapT = THREE.RepeatWrapping; out[key].repeat.set(opt.repeat[0], opt.repeat[1]); }
      done++; onProgress?.(done / defs.length);
      resolve();
    });
  })));
  // textura de partícula de sangue dedicada (usa o canal alpha do PNG de sangue)
  out.bloodParticle = out.soft;
  return out;
}

// Gera um environment map PBR (reflexos metálicos) a partir de uma cena simples.
export function buildEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0a1620);
  const geo = new THREE.SphereGeometry(20, 16, 12);
  const mat = new THREE.MeshBasicMaterial({ color: 0x16324a, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(geo, mat));
  const add = (color, intensity, pos, scale, rot) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(scale[0], scale[1]), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(pos[0], pos[1], pos[2]); m.lookAt(0, 0, 0); if (rot) m.rotation.z = rot; envScene.add(m);
  };
  add(0xffa04a, 5.5, [10, 3, 8], [10, 6]);      // sol/luz âmbar
  add(0x2c7fbf, 1.8, [-12, 10, -8], [14, 10]);   // céu frio
  add(0xff5a2a, 3, [-8, -4, 10], [8, 5]);        // brilho quente baixo
  add(0x9fe7ff, 2, [0, 14, 0], [8, 8]);
  add(0x1a2430, 0.6, [0, -12, 0], [30, 30]);
  const rt = pmrem.fromScene(envScene, 0.04, 0.1, 60);
  pmrem.dispose();
  envScene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return rt.texture;
}

// Céu procedural noturno com lua e estrelas (esfera invertida)
export function buildSky(radius = 240) {
  const geo = new THREE.SphereGeometry(radius, 28, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color('#050b14') },
      uMid: { value: new THREE.Color('#122536') },
      uHorizon: { value: new THREE.Color('#4a3020') },
      uGlow: { value: new THREE.Color('#ff8a3c') }
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform float uTime; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uGlow;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.22, h));
        col = mix(col, uTop, smoothstep(0.18, 0.72, h));
        // brilho de incêndio no horizonte
        float fire = pow(max(0.0, 1.0 - abs(d.y + 0.02) * 7.0), 3.0) * pow(max(0.0, -d.z * 0.5 + 0.75), 3.0);
        col += uGlow * fire * 0.32;
        // estrelas
        vec2 uv = d.xz / (abs(d.y) + 0.35) * 42.0;
        vec2 cell = floor(uv);
        float rnd = hash(cell);
        float star = step(0.994, rnd) * smoothstep(0.06, 0.0, length(fract(uv) - 0.5 + (rnd - 0.5) * 0.5));
        float tw = 0.6 + 0.4 * sin(uTime * (0.7 + rnd * 2.3) + rnd * 33.0);
        col += vec3(0.8, 0.88, 1.0) * star * tw * smoothstep(0.1, 0.4, h) * 0.9;
        // lua
        vec3 moonDir = normalize(vec3(0.42, 0.44, -0.79));
        float md = distance(d, moonDir);
        float moon = smoothstep(0.085, 0.078, md);
        float halo = pow(max(0.0, 1.0 - md * 2.6), 3.0);
        // crateras
        float crater = 0.86 + 0.14 * sin(d.x * 410.0 + d.z * 290.0) * sin(d.y * 380.0);
        col += vec3(1.0, 0.9, 0.74) * (moon * 1.25 * crater + halo * 0.24);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
