// ─────────────────────────────────────────────────────────────
// ÚLTIMO ALVORECER — configuração central de gameplay
// ─────────────────────────────────────────────────────────────

export const GAME_TITLE = 'ÚLTIMO ALVORECER';

export const SETTINGS_KEY = 'ultimo-alvorcecer-settings-v1';

export const QUALITY_PRESETS = {
  ultra: {
    label: 'ULTRA', pixelRatio: 1.5, renderScale: 1, shadows: true, shadowSize: 2048,
    ssao: true, bloom: true, grain: true, motionBlur: true, particles: 1.25, shadowDistance: 55,
    msaa: 4
  },
  high: {
    label: 'ALTO', pixelRatio: 1.25, renderScale: 1, shadows: true, shadowSize: 2048,
    ssao: true, bloom: true, grain: true, motionBlur: true, particles: 1, shadowDistance: 48,
    msaa: 2
  },
  medium: {
    label: 'MÉDIO', pixelRatio: 1, renderScale: 0.9, shadows: true, shadowSize: 1024,
    ssao: false, bloom: true, grain: true, motionBlur: false, particles: 0.8, shadowDistance: 42,
    msaa: 0
  },
  low: {
    label: 'BAIXO', pixelRatio: 0.8, renderScale: 0.78, shadows: false, shadowSize: 512,
    ssao: false, bloom: false, grain: false, motionBlur: false, particles: 0.5, shadowDistance: 30,
    msaa: 0
  }
};

export const WEAPONS = [
  {
    id: 'pistol', slot: 1, name: 'AURORA-9', cls: 'PISTOLA', tag: 'PRECISÃO',
    desc: 'Semiautomática de serviço. Confiável, precisa e letal em disparos na cabeça.',
    damage: 36, pellets: 1, rate: 4.6, mag: 12, reserveStart: 96, reserveMax: 144, reload: 1.25,
    spreadHip: 0.011, spreadAds: 0.003, moveSpread: 0.012, bloom: 0.006, maxBloom: 0.035,
    recoilPitch: 0.032, recoilYaw: 0.009, kick: 0.050, kickRot: 0.10, shake: 0.012,
    range: 68, falloffStart: 22, falloffEnd: 48, minMult: 0.55, headMult: 2.4,
    auto: false, adsZoom: 1.18, sound: 'pistol', stats: [55, 62, 78, 70, 82],
    tint: '#f6a545'
  },
  {
    id: 'shotgun', slot: 2, name: 'BODE-12', cls: 'ESPINGARDA', tag: 'CURTA DISTÂNCIA',
    desc: 'Calibre 12 com bomba. Devastadora de perto, inofensiva à distância.',
    damage: 17, pellets: 9, rate: 1.15, mag: 6, reserveStart: 30, reserveMax: 54, reload: 2.05,
    spreadHip: 0.062, spreadAds: 0.048, moveSpread: 0.012, bloom: 0.02, maxBloom: 0.085,
    recoilPitch: 0.085, recoilYaw: 0.018, kick: 0.105, kickRot: 0.22, shake: 0.035,
    range: 34, falloffStart: 8, falloffEnd: 24, minMult: 0.18, headMult: 1.55,
    auto: false, adsZoom: 1.12, sound: 'shotgun', stats: [95, 22, 35, 25, 55],
    tint: '#e0743a'
  },
  {
    id: 'smg', slot: 3, name: 'VESPER-9', cls: 'SUBMETRALHADORA', tag: 'CADÊNCIA ALTA',
    desc: 'Rajadas rápidas e pente generoso. Perfeita para controlar a horda.',
    damage: 18, pellets: 1, rate: 11.5, mag: 32, reserveStart: 192, reserveMax: 288, reload: 1.7,
    spreadHip: 0.023, spreadAds: 0.011, moveSpread: 0.016, bloom: 0.0038, maxBloom: 0.052,
    recoilPitch: 0.015, recoilYaw: 0.011, kick: 0.030, kickRot: 0.055, shake: 0.008,
    range: 44, falloffStart: 15, falloffEnd: 34, minMult: 0.5, headMult: 1.9,
    auto: true, adsZoom: 1.22, sound: 'smg', stats: [38, 78, 92, 60, 58],
    tint: '#54d5cf'
  },
  {
    id: 'rifle', slot: 4, name: 'ÁGUIA-7', cls: 'FUZIL DE PRECISÃO', tag: 'LONGA DISTÂNCIA',
    desc: 'Fuzil de batalha com luneta. Um tiro certeiro muda o curso da noite.',
    damage: 88, pellets: 1, rate: 3.1, mag: 10, reserveStart: 40, reserveMax: 80, reload: 2.0,
    spreadHip: 0.028, spreadAds: 0.0015, moveSpread: 0.024, bloom: 0.015, maxBloom: 0.06,
    recoilPitch: 0.068, recoilYaw: 0.012, kick: 0.085, kickRot: 0.16, shake: 0.028,
    range: 120, falloffStart: 50, falloffEnd: 105, minMult: 0.72, headMult: 3.1,
    auto: false, adsZoom: 1.72, sound: 'rifle', stats: [98, 30, 42, 86, 40],
    tint: '#d9c26a'
  }
];

export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));

export const PLAYER = {
  walkSpeed: 4.25, sprintSpeed: 6.75, crouchSpeed: 2.35, aimSpeed: 2.85,
  accelGround: 42, accelAir: 10, friction: 12,
  jumpSpeed: 6.3, gravity: 19.5, stepHeight: 0.36,
  eyeHeight: 1.67, crouchEyeHeight: 1.1, radius: 0.38,
  maxHealth: 100, maxStamina: 100,
  sprintDrain: 15, staminaRegen: 24, staminaDelay: 0.65, jumpStamina: 9,
  fieldOfView: 74, crouchFieldOfView: 72, sprintFieldOfView: 80,
  interactRange: 3.0
};

export const ZOMBIE_TYPES = {
  walker: {
    label: 'Andarilho', hp: 95, speed: 1.38, runSpeed: 2.1, damage: 9, range: 1.45,
    attackCooldown: 1.35, attackHitTime: 0.46, scale: 1.0, xp: 10, staggerResist: 0,
    headMult: 1.0, radius: 0.4, turnRate: 5.0, look: 'walker'
  },
  runner: {
    label: 'Corredor', hp: 62, speed: 3.65, runSpeed: 4.55, damage: 7, range: 1.35,
    attackCooldown: 0.95, attackHitTime: 0.34, scale: 0.94, xp: 16, staggerResist: 0,
    headMult: 1.0, radius: 0.36, turnRate: 8.5, look: 'runner'
  },
  brute: {
    label: 'Brutamontes', hp: 330, speed: 1.85, runSpeed: 2.7, damage: 19, range: 1.9,
    attackCooldown: 1.8, attackHitTime: 0.62, scale: 1.24, xp: 40, staggerResist: 0.55,
    headMult: 0.8, radius: 0.55, turnRate: 3.6, look: 'brute'
  },
  boss: {
    label: 'O Ceifador', hp: 1900, speed: 2.25, runSpeed: 5.4, damage: 30, range: 3.1,
    attackCooldown: 2.4, attackHitTime: 0.9, scale: 1.58, xp: 250, staggerResist: 0.86,
    headMult: 0.7, radius: 0.78, turnRate: 2.8, look: 'boss'
  }
};

export const STORY_TEXT = {
  intro: [
    { speaker: 'ELENA', text: 'Kai? Me escuta... A Estação Aurora caiu na última hora. Os infectados tomaram a praça.' },
    { speaker: 'KAI', text: 'Estou na entrada sul. Ainda tenho o arsenal do esquadrão.' },
    { speaker: 'ELENA', text: 'Preciso de tempo para estabilizar o antígeno. Segura a praça central. Depois vem até a clínica.' }
  ],
  wave1: { chapter: 'ATO I', title: 'RUÍDO NA ESTAÇÃO', objective: 'Defenda a praça central', radio: 'Eles estão vindo pelos becos. Não deixa a horda atravessar a avenida!' },
  wave2: { chapter: 'ATO I', title: 'RUÍDO NA ESTAÇÃO', objective: 'Resista à segunda onda', radio: 'Tem corredores com eles agora. Mire na cabeça e mantenha distância!' },
  toClinic: { chapter: 'ATO I', title: 'RUÍDO NA ESTAÇÃO', objective: 'Alcance a Clínica Aurora', radio: 'A praça está limpa. Venha para a clínica, ao norte. Estou na entrada.' },
  elenaDialogue: [
    { speaker: 'ELENA', text: 'Você conseguiu. O antígeno está estável — mas tem algo muito maior vindo pela avenida.' },
    { speaker: 'KAI', text: 'O que é?' },
    { speaker: 'ELENA', text: 'Eles chamavam de Ceifador no relatório do laboratório. Uma aberração. Não deixa ele te acertar.' },
    { speaker: 'KAI', text: 'Fica atrás de mim. Isso acaba hoje.' }
  ],
  boss: { chapter: 'ATO II', title: 'O CEIFADOR', objective: 'Elimine o Ceifador', radio: 'Ali está ele! Atire na máscara quando ele erguer os braços — e corra quando bater no chão!' },
  extract: { chapter: 'ATO III', title: 'ÚLTIMO ALVORECER', objective: 'Chegue ao ponto de extração ao sul', radio: 'O Ceifador caiu! O portão sul está aberto. Corre para o heliponto, Kai!' },
  extractHold: { chapter: 'ATO III', title: 'ÚLTIMO ALVORECER', objective: 'Mantenha posição no heliponto', radio: 'O helicóptero está quase aí. Aguenta só mais alguns segundos!' },
  victory: { chapter: 'FIM', title: 'O AMANHECER CHEGOU', objective: 'Você sobreviveu à noite' }
};

export const SPAWN_POINTS = [
  [-29, -17], [29, -17], [-29, 3], [29, 3], [-29, 21], [29, 21],
  [-9, -21], [9, -21], [-21, 16], [21, 16], [-17, -22], [17, -22]
];

export function loadSettings() {
  const fallback = { quality: 'auto', sensitivity: 1, volume: 0.8, invertY: false, showFps: false };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return fallback;
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* noop */ }
}
