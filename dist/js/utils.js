import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a));
export const smoothstep = (a, b, v) => { const t = invLerp(a, b, v); return t * t * (3 - 2 * t); };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const chance = p => Math.random() < p;
export const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));
export const dampVec = (v, target, lambda, dt) => {
  const k = 1 - Math.exp(-lambda * dt);
  v.x += (target.x - v.x) * k; v.y += (target.y - v.y) * k; v.z += (target.z - v.z) * k;
  return v;
};
export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
export function dampAngle(current, target, lambda, dt) {
  return current + wrapAngle(target - current) * (1 - Math.exp(-lambda * dt));
}
export function moveToward(current, target, maxDelta) {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}
export const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const easeIn = t => t * t * t;
export const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
export function pulse(t, a, b, c, d) {
  // sobe em [a,b], segura, desce em [c,d]
  return smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
}
export function formatTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}
export function formatNumber(n) { return Math.round(n).toLocaleString('pt-BR'); }

export function makeRng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Canvas → textura (para placas, pichações, ícones e minimapa)
export function canvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = opts.anisotropy ?? 4;
  if (opts.repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return tex;
}

export function signTexture(text, opts = {}) {
  const {
    w = 512, h = 128, bg = 'rgba(0,0,0,0)', color = '#fff4df', accent = null,
    font = '800 74px "Barlow Condensed", sans-serif', sub = null, subColor = '#f0a14a',
    align = 'center', border = false, padding = 14, glow = null, lineHeight = 0.82
  } = opts;
  return canvasTexture(w, h, (ctx) => {
    ctx.clearRect(0, 0, w, h);
    if (bg !== 'rgba(0,0,0,0)') { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.shadowColor = glow || 'rgba(0,0,0,.55)'; ctx.shadowBlur = glow ? 22 : 6;
    const lines = String(text).split('\n');
    const cy = h / 2 - (sub ? h * 0.09 : 0);
    ctx.font = font; ctx.fillStyle = color;
    lines.forEach((ln, i) => {
      const y = lines.length === 1 ? cy : cy + (i - (lines.length - 1) / 2) * (h * lineHeight / lines.length);
      const x = align === 'center' ? w / 2 : align === 'left' ? padding : w - padding;
      ctx.fillText(ln, x, y);
    });
    if (sub) {
      ctx.shadowBlur = 0; ctx.font = opts.subFont || '600 22px "Barlow Condensed", sans-serif';
      ctx.fillStyle = subColor; ctx.fillText(sub, align === 'center' ? w / 2 : align === 'left' ? padding : w - padding, h - 24);
    }
    if (accent) { ctx.fillStyle = accent; ctx.fillRect(padding, h - 10, w * 0.22, 5); }
    if (border) { ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8); }
  });
}

export function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }

export function disposeObject(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => { m.dispose?.(); });
    }
  });
}

export function setShadow(obj, cast = true, receive = true) {
  obj.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
  return obj;
}

// Retorna um clone raso de vetor para evitar alocações em loops
export const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
export const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e1 = new THREE.Euler();
export const _m1 = new THREE.Matrix4();
