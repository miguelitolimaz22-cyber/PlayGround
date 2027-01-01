// ─────────────────────────────────────────────────────────────
// ÚLTIMO ALVORECER — entrypoint: inicialização, renderização HDR,
// loop principal, fases da missão, ondas, chefe, extração, input
// desktop/mobile, progressão e pontuação.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { QUALITY_PRESETS, STORY_TEXT, ZOMBIE_TYPES } from './config.js';
import { clamp, rand, formatTime, formatNumber } from './utils.js';
import { loadTextures, buildEnvironment } from './assets.js';
import { PhysicsWorld } from './physics.js';
import { World } from './world.js';
import { FXSystem } from './blood.js';
import { AudioEngine } from './audio.js';
import { EnemyManager, PickupManager } from './enemies.js';
import { Player } from './player.js';
import { ElenaNPC } from './npc.js';
import { UIManager } from './ui.js';

const $ = id => document.getElementById(id);
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));

const EXTRACT_HOLD_SECONDS = 25;
const EXTRACT_RADIUS = 8.2;
const BEST_KEY = 'ultimo-alvorecer-best-v1';

// ─────────────────────────────────────────────────────────────
// Passe de acabamento: aberração cromática, vinheta, low-health,
// flash de dano e grão de filme. Roda em HDR antes do OutputPass.
// ─────────────────────────────────────────────────────────────
const GradeShader = {
  name: 'AuroraGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 }, uGrain: { value: 0.05 }, uVignette: { value: 0.56 },
    uChroma: { value: 0.0014 }, uDamage: { value: 0 }, uLowHealth: { value: 0 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uGrain, uVignette, uChroma, uDamage, uLowHealth;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 dir = c * (uChroma * (1.0 + r2 * 4.0) + uDamage * 0.004);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + dir).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - dir).b;

      float edge = smoothstep(0.20, 0.82, length(c * vec2(1.06, 1.0)));
      col *= 1.0 - uVignette * edge;

      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, vec3(lum) * vec3(1.14, 0.82, 0.78), uLowHealth * 0.30);
      col += vec3(0.55, 0.02, 0.0) * edge * uLowHealth * 0.24;
      col += vec3(0.55, 0.035, 0.015) * edge * edge * uDamage;

      float n = hash12(gl_FragCoord.xy + fract(uTime) * vec2(311.7, 183.3)) - 0.5;
      col += n * uGrain;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `
};

export class Game {
  constructor() {
    this.canvas = $('game-canvas');
    if (!this.canvas) throw new Error('Canvas do jogo não encontrado.');

    // Sistemas criados antes da UI porque o HUD consulta o mundo assim que existe.
    this.physics = new PhysicsWorld();
    this.audio = new AudioEngine();
    this.keys = new Set();

    // Estado de sessão / progressão (reiniciado a cada partida).
    this.level = 1;
    this.xp = 0;
    this.xpNeed = this._xpForLevel(1);
    this.totalXp = 0;
    this.score = 0;
    this.stats = this._blankStats();
    this.phase = 'boot';
    this.objectivePos = new THREE.Vector3(0, 0, 1.5);
    this.dialogueActive = false;
    this.interactPrompt = null;
    this.inventoryOpen = false;
    this.extractTimer = 0;
    this.extractHoldMax = EXTRACT_HOLD_SECONDS;
    this.spawnQueue = [];
    this.maxAlive = 5;
    this.spawnInterval = 0.9;
    this.spawnTimer = 0;
    this.intermission = 0;
    this.nextWave = 2;
    this.bossAddTimer = 0;
    this.holdSpawnTimer = 0;
    this.outsideTimer = 0;
    this.deathTimer = 0;
    this.gameoverShown = false;
    this.lastHealth = 100;
    this.damageFx = 0;
    this.time = 0;
    this.simTime = 0;
    this.renderScale = 1;
    this.adaptiveScale = 1;
    this._expectUnlock = false;
    this._lockFailed = false;
    this._perfAcc = 0;
    this._perfFrames = 0;
    this._perfGood = 0;
    this._usingFallbackRenderer = false;
    this._mmFrame = 0;
    // O callback de requestAnimationFrame é chamado sem receptor: garante o this.
    this._loop = this._loop.bind(this);

    // A UI lê e escreve em this.settings; compartilhamos a mesma referência.
    this.ui = new UIManager(this);
    this.settings = this.ui.settings;

    // Expõe a instância para depuração e testes automatizados.
    window.__ULTIMO_ALVORECER__ = this;

    this._bindInput();
    this._bindLifecycle();
    this._boot().catch(err => this._fatal(err));
  }

  _blankStats() { return { time: 0, kills: 0, headshots: 0, pickups: 0, levelUps: 0 }; }
  _xpForLevel(level) { return Math.round((80 * Math.pow(level, 1.28)) / 10) * 10; }

  _fatal(err) {
    console.error('[ÚLTIMO ALVORECER] falha fatal:', err);
    this.state = 'error';
    this.ready = false;
    try {
      this.ui.el.loading?.classList.add('hidden');
      this.ui.el.fatal?.classList.remove('hidden');
      if (this.ui.el.fatalMsg) this.ui.el.fatalMsg.textContent = err?.message || String(err);
    } catch { /* noop */ }
  }

  // ══════════════════════════════════════════════════════════
  // BOOT — renderizador, texturas, mundo, atores e pós-processamento
  // ══════════════════════════════════════════════════════════
  async _boot() {
    const ui = this.ui;
    ui.setLoading(0.03, 'Acordando o reator da Estação Aurora…');
    await nextFrame();

    this._setupRenderer();
    ui.setLoading(0.10, 'Carregando texturas PBR…');
    await nextFrame();

    const textures = await loadTextures(p => {
      ui.setLoading(0.10 + p * 0.24, `Carregando texturas PBR… ${Math.round(p * 100)}%`);
    });
    this.textures = textures;

    ui.setLoading(0.37, 'Cozinhando reflexos do ambiente…');
    await nextFrame();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / Math.max(1, window.innerHeight), 0.055, 280);
    this.scene.add(this.camera);
    this.envMap = buildEnvironment(this.renderer);
    this.scene.environment = this.envMap;

    ui.setLoading(0.46, 'Erguendo a Estação Aurora…');
    await nextFrame();

    this.fx = new FXSystem(this.scene, textures);
    this.world = new World(this.scene, this.physics, textures, this._preset(), this.fx);
    ui.refreshMinimap();

    ui.setLoading(0.64, 'Posicionando infectados e sobreviventes…');
    await nextFrame();

    this.enemies = new EnemyManager({
      scene: this.scene, physics: this.physics, fx: this.fx, audio: this.audio, game: this
    });
    this.enemies.prewarm({ walker: 6, runner: 3, brute: 1, boss: 1 });
    this.npc = new ElenaNPC(this.scene, this.physics);
    this.npc.setMarkerVisible(false);

    await nextFrame();
    ui.setLoading(0.80, 'Calibrando armas, IK e controles…');

    this.pickups = new PickupManager(this.scene, this.physics);
    this.player = new Player({
      camera: this.camera, physics: this.physics, fx: this.fx, audio: this.audio,
      world: this.world, enemies: this.enemies, game: this
    });
    this._applyPlayerSettings();
    this.audio.setVolume(this.settings.volume ?? 0.8);

    ui.setLoading(0.92, 'Compilando pós-processamento HDR…');
    await nextFrame();

    this._setQuality(this.settings.quality || 'auto', true);
    this._resetRunState();
    this.ui.setProgress(this.level, this.xp, this.xpNeed, this.totalXp);
    this.ui.setWeapon(this.player);

    ui.setLoading(1, 'Sistema pronto. Bem-vindo à Estação Aurora.');
    await nextFrame();

    this.ready = true;
    this.state = 'menu';
    this.phase = 'menu';
    this._placeMenuCamera(0);
    this.ui.hideLoading();
    this.ui.showMenu();
    this.ui.setTouchMode(false, true);

    this._lastTime = performance.now();
    requestAnimationFrame(this._loop);
  }

  _setupRenderer() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: false, alpha: false, stencil: false, depth: true,
      powerPreference: 'high-performance'
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x070d14, 1);
    renderer.info.autoReset = true;
    this.renderer = renderer;

    // Detecção de renderizador por software (SwiftShader/llvmpipe) para o modo AUTO.
    try {
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      this.gpuName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    } catch { this.gpuName = ''; }
    this.softwareGPU = /swiftshader|llvmpipe|software|basic render/i.test(this.gpuName);

    this.presetName = this._resolvePresetName(this.settings.quality || 'auto');
    this.preset = QUALITY_PRESETS[this.presetName];
    this.adaptiveScale = 1;
    this.renderScale = this.preset.renderScale;
  }

  _resolvePresetName(quality) {
    const q = quality || this.settings?.quality || 'auto';
    if (q !== 'auto' && QUALITY_PRESETS[q]) return q;
    if (this.softwareGPU) return 'low'; // renderização por CPU: preserva fluidez
    const coarse = this.ui?.touchMode || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    if (coarse || window.innerWidth < 820) return (mem >= 4 && cores >= 6) ? 'medium' : 'low';
    if (cores >= 8 && mem >= 4) return 'high';
    return 'medium';
  }

  _preset() { return this.preset || QUALITY_PRESETS.medium; }

  _effectivePR() {
    const dpr = Math.min(window.devicePixelRatio || 1, this._preset().pixelRatio);
    return Math.max(0.45, dpr * this._preset().renderScale * this.adaptiveScale);
  }

  _setQuality(quality, force = false) {
    const name = this._resolvePresetName(quality);
    if (!force && this.composer && name === this.presetName) {
      if (this.settings) this.settings.quality = quality || 'auto';
      return;
    }
    this.presetName = name;
    this.preset = QUALITY_PRESETS[name];
    if (this.settings) this.settings.quality = quality || 'auto';
    this.adaptiveScale = 1;
    this._perfAcc = 0; this._perfFrames = 0; this._perfGood = 0;

    if (this.renderer) this.renderer.shadowMap.enabled = true;
    const moon = this.world?.moon;
    if (moon) {
      const shadows = !!this.preset.shadows;
      moon.castShadow = shadows;
      if (moon.shadow) {
        moon.shadow.mapSize.set(this.preset.shadowSize, this.preset.shadowSize);
        moon.shadow.camera.left = -40; moon.shadow.camera.right = 40;
        moon.shadow.camera.top = 44; moon.shadow.camera.bottom = -44;
        moon.shadow.camera.near = 2; moon.shadow.camera.far = 110;
        moon.shadow.bias = -0.0007; moon.shadow.normalBias = 0.025;
        moon.shadow.camera.updateProjectionMatrix();
        if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
        moon.shadow.needsUpdate = true;
      }
    }
    this._buildComposer();
    this._applyRenderSize();
  }

  _buildComposer() {
    if (this.composer) {
      try {
        for (const p of this.composer.passes) p.dispose?.();
        this.composer.dispose?.();
      } catch { /* noop */ }
    }
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this._effectivePR());
    composer.setSize(w, h);

    composer.addPass(new RenderPass(this.scene, this.camera));

    let bloom = null;
    if (this.preset.bloom) {
      bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.62, 0.72, 0.78);
      composer.addPass(bloom);
    }
    const grade = new ShaderPass(GradeShader);
    grade.material.depthTest = false; grade.material.depthWrite = false;
    composer.addPass(grade);

    composer.addPass(new OutputPass());

    let fxaa = null;
    if (this.preset.msaa > 0) {
      fxaa = new ShaderPass(FXAAShader);
      fxaa.material.depthTest = false; fxaa.material.depthWrite = false;
      composer.addPass(fxaa);
    }

    this.composer = composer;
    this.bloomPass = bloom;
    this.gradePass = grade;
    this.fxaaPass = fxaa;
    this._usingFallbackRenderer = false;
    this._updateFXAAResolution();
  }

  _updateFXAAResolution() {
    if (!this.fxaaPass) return;
    const pr = this._effectivePR();
    const w = Math.max(1, window.innerWidth * pr), h = Math.max(1, window.innerHeight * pr);
    this.fxaaPass.material.uniforms.resolution.value.set(1 / w, 1 / h);
  }

  _applyRenderSize() {
    if (!this.renderer) return;
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const pr = this._effectivePR();
    this.renderScale = this._preset().renderScale * this.adaptiveScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    if (this.camera) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); }
    if (this.fx) { this.fx.setPixelRatio(pr); this.fx.setViewScale(h * pr * 0.66); }
    this._updateFXAAResolution();
  }

  _applyPlayerSettings() {
    if (!this.player) return;
    this.player.setSensitivity(this.settings.sensitivity ?? 1);
    this.player.setInvert(!!this.settings.invertY);
    this.player.shakeEnabled = this.settings.shake !== false;
  }

  // ══════════════════════════════════════════════════════════
  // AJUSTES, VOLUME E CICLO DE VIDA
  // ══════════════════════════════════════════════════════════
  setVolume(v) { this.audio.setVolume(clamp(Number(v) || 0, 0, 1)); }

  applySettings(s) {
    if (s) {
      if (this.ui && this.ui.settings !== s) Object.assign(this.ui.settings, s);
      this.settings = this.ui.settings;
    }
    this._applyPlayerSettings();
    this.audio.setVolume(this.settings.volume ?? 0.8);
    const adaptiveWas = this._adaptiveEnabled;
    this._adaptiveEnabled = this.settings.adaptive !== false;
    if (!this._adaptiveEnabled && adaptiveWas) {
      this.adaptiveScale = 1;
      this._applyRenderSize();
    }
    if (this.ready) {
      const resolved = this._resolvePresetName(this.settings.quality);
      if (resolved !== this.presetName || !this.composer) this._setQuality(this.settings.quality || 'auto');
    }
  }

  // Compatibilidade com UI.closeOverlay(): apenas recupera o mouse se a
  // simulação já estiver ativa. Não altera o estado de pausa.
  resume() {
    if (this.state === 'playing' && !this.inventoryOpen && !this.dialogueActive) this._requestLock();
  }

  _bindLifecycle() {
    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._onResize(), 80));
    document.addEventListener('fullscreenchange', () => setTimeout(() => this._onResize(), 60));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        if (this.state === 'playing' && !this.inventoryOpen && !this.dialogueActive) this.togglePause(true);
      }
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      if (this.player) { this.player.setFire(false); this.player.setAds(false); this.player.setSprint(false); }
    });
    document.addEventListener('pointerlockchange', () => this._onPointerLockChange());
    document.addEventListener('pointerlockerror', () => {
      this._lockFailed = true;
      if (this.state === 'playing' && !this.ui.touchMode && !this.ui.isDialogueOpen()) {
        this.ui.toast('Clique na cena para controlar a câmera', '', 2.2);
      }
    });
  }

  _onResize() {
    if (!this.ready) return;
    this._applyRenderSize();
    this.ui?.updateRotateHint();
    if (this.state === 'menu') this._placeMenuCamera(this.time);
  }

  // ══════════════════════════════════════════════════════════
  // ENTRADA — teclado, mouse, pointer lock e diálogo
  // ══════════════════════════════════════════════════════════
  _bindInput() {
    const canvas = this.canvas;

    window.addEventListener('keydown', e => this._onKeyDown(e));
    window.addEventListener('keyup', e => this._onKeyUp(e));

    document.addEventListener('mousemove', e => {
      if (this.state !== 'playing' || this.inventoryOpen || this.dialogueActive || !this.player) return;
      if (this.ui.touchMode) return;
      if (document.pointerLockElement === canvas) {
        this.player.addLook(e.movementX || 0, e.movementY || 0, false);
      } else {
        // fallback quando o navegador bloqueia pointer lock (iframes etc.)
        this.player.addLook(clamp(e.movementX || 0, -80, 80), clamp(e.movementY || 0, -80, 80), false);
      }
    });

    canvas.addEventListener('mousedown', e => {
      if (this.state !== 'playing' || this.inventoryOpen || this.dialogueActive) return;
      if (!this.ui.touchMode && document.pointerLockElement !== canvas) this._requestLock();
      if (e.button === 0) this.player?.setFire(true);
      else if (e.button === 2) this.player?.setAds(true);
    });
    window.addEventListener('mouseup', e => {
      if (!this.player) return;
      if (e.button === 0) this.player.setFire(false);
      else if (e.button === 2) this.player.setAds(false);
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    canvas.addEventListener('wheel', e => {
      if (this.state !== 'playing' || this.inventoryOpen || this.dialogueActive) return;
      e.preventDefault();
      this.player?.cycleWeapon(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    // Diálogo: clique/toque avança a fala.
    this.ui.el.dialogue?.addEventListener('pointerdown', e => {
      if (!this.ui.isDialogueOpen()) return;
      e.preventDefault(); e.stopPropagation();
      this.ui.advanceDialogue();
    });
  }

  _onKeyDown(e) {
    if (this.state === 'error') return;
    const code = e.code;
    const target = e.target;
    const typing = target && target.matches && target.matches('input, select, textarea');
    if (typing) return;

    // Menu principal: Enter/Espaço inicia a operação.
    if (this.state === 'menu') {
      if (code === 'Enter' || code === 'Space') {
        const openOverlay = ['help', 'settings'].some(k => !this.ui.overlays[k].classList.contains('hidden'));
        if (!openOverlay) { e.preventDefault(); this.startGame(); }
      }
      if (code === 'Escape') this._closeReadOverlay();
      return;
    }

    if (this.state === 'paused') {
      if (code === 'Escape') {
        e.preventDefault();
        if (this._closeReadOverlay()) return;
        this.togglePause(false);
      }
      return;
    }

    if (this.state !== 'playing') {
      if (code === 'Escape') this._closeReadOverlay();
      return;
    }

    // Inventário aberto: fecha com Tab/Esc.
    if (this.inventoryOpen) {
      if (code === 'Tab' || code === 'Escape') { e.preventDefault(); this.toggleInventory(false); }
      return;
    }

    // Diálogo aberto: E / Enter / Espaço avançam a fala.
    if (this.ui.isDialogueOpen()) {
      if (code === 'KeyE' || code === 'Enter' || code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.ui.advanceDialogue();
      }
      return;
    }

    if (code === 'Escape') { e.preventDefault(); this.togglePause(true); return; }
    if (code === 'Tab') { e.preventDefault(); if (!e.repeat) this.toggleInventory(true); return; }

    // Teclas de movimento ficam no Set lido pelo Player.
    const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (moveKeys.includes(code)) {
      this.keys.add(code);
      e.preventDefault();
      return;
    }

    if (e.repeat) {
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') e.preventDefault();
      return;
    }

    switch (code) {
      case 'ShiftLeft': case 'ShiftRight': this.keys.add(code); break;
      case 'Space': e.preventDefault(); this.player?.queueJump(); break;
      case 'KeyC': this.player?.toggleCrouch(); break;
      case 'KeyR': this.player?.startReload(); break;
      case 'KeyH': this.player?.useHeal(); break;
      case 'KeyE': this.tryInteract(); break;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4':
        this.player?.selectSlot(Number(code.slice(-1)));
        break;
      case 'KeyQ': this.player?.cycleWeapon(-1); break;
      default: break;
    }
  }

  _onKeyUp(e) {
    const code = e.code;
    this.keys.delete(code);
    if (code === 'ShiftLeft' || code === 'ShiftRight') this.keys.delete('ShiftLeft'), this.keys.delete('ShiftRight');
  }

  _closeReadOverlay() {
    if (!this.ui) return false;
    if (!this.ui.overlays.help.classList.contains('hidden')) { this.ui.closeOverlay(); return true; }
    if (!this.ui.overlays.settings.classList.contains('hidden')) { this.ui.applySettings(); this.ui.closeOverlay(); return true; }
    return false;
  }

  _requestLock() {
    if (!this.ready || this.ui.touchMode || this.state !== 'playing' || this.inventoryOpen || this.dialogueActive) return;
    if (document.pointerLockElement === this.canvas) return;
    try {
      const p = this.canvas.requestPointerLock?.();
      if (p && typeof p.catch === 'function') p.catch(() => { this._lockFailed = true; });
    } catch { this._lockFailed = true; }
  }

  _releasePointerLock() {
    if (document.pointerLockElement === this.canvas) {
      this._expectUnlock = true;
      try { document.exitPointerLock?.(); } catch { /* noop */ }
    }
  }

  _onPointerLockChange() {
    const locked = document.pointerLockElement === this.canvas;
    if (locked) { this._expectUnlock = false; this._lockFailed = false; return; }
    if (this.player) { this.player.setFire(false); this.player.setAds(false); }
    this.keys.clear();
    if (this._expectUnlock) { this._expectUnlock = false; return; }
    if (this.state === 'playing' && !this.inventoryOpen && !this.ui.touchMode && !this.ui.isDialogueOpen()) {
      this.togglePause(true);
    }
  }

  // ══════════════════════════════════════════════════════════
  // ESTADOS DE JOGO — menu, partida, pausa, inventário, fim
  // ══════════════════════════════════════════════════════════
  startGame() {
    if (!this.ready) return;
    this.audio.init();
    this.audio.setVolume(this.settings.volume ?? 0.8);
    this.ui.hideAllOverlays();
    this.ui.hideMenu();
    this.ui.hideLoading();
    this.ui.setHudVisible(true);
    this.inventoryOpen = false;
    this.state = 'playing';
    this._resetRunState();
    this.player?.setActive(true);
    this.ui.setTouchMode(!!this.settings.touch);
    this.ui.updateRotateHint();

    // Breve transmissão de abertura; a primeira onda começa ao terminar.
    this.phase = 'intro';
    this.objectivePos.copy(this.world.landmarks.center);
    this.ui.setObjective(STORY_TEXT.wave1.chapter, STORY_TEXT.wave1.title, 'Escute a transmissão de Elena');
    this.ui.setWaveBadge('BRIEFING');
    this.ui.setEnemyCount(0);
    this.dialogueActive = true;
    this.ui.startDialogue(STORY_TEXT.intro, () => {
      this.dialogueActive = false;
      if (this.state === 'playing') this._beginWave(1);
      this._requestLock();
    });
  }

  restart() {
    if (!this.ready) return;
    this.startGame();
  }

  toMenu() {
    if (!this.ready) return;
    this._releasePointerLock();
    this._clearInputs();
    this.dialogueActive = false;
    if (this.ui.isDialogueOpen()) { this.ui.dialogue = null; this.ui.el.dialogue.classList.add('hidden'); }
    this.ui.hideRadio();
    this.enemies?.clearAll();
    this.pickups?.clear();
    this.spawnQueue.length = 0;
    this.player?.setActive(false);
    this.ui.setReloading(false);
    this.interactPrompt = null;
    this.ui.closeOverlay?.();
    this.state = 'menu';
    this.phase = 'menu';
    this.inventoryOpen = false;
    this.extractTimer = 0;
    try { this.audio.setIntensity(0); } catch { /* noop */ }
    this.ui.showMenu();
    this._placeMenuCamera(this.time);
  }

  togglePause(force) {
    const want = force === undefined ? this.state !== 'paused' : !!force;
    if (want) {
      if (this.state !== 'playing' || this.ui.isDialogueOpen()) return;
      if (this.inventoryOpen) { this.toggleInventory(false); return; }
      this.state = 'paused';
      this._clearInputs();
      this._releasePointerLock();
      this.ui.showPause();
    } else {
      if (this.state !== 'paused') return;
      // Se as opções foram abertas a partir da pausa, o botão CONTINUAR não está visível.
      if (!this.ui.overlays.settings.classList.contains('hidden')) return;
      this.ui.hidePause();
      this.state = 'playing';
      this.ui.setTouchMode(!!this.settings.touch);
      this.ui.updateRotateHint();
      this._requestLock();
    }
  }

  toggleInventory(force) {
    if (this.state !== 'playing' || this.ui.isDialogueOpen()) return;
    const open = force === undefined ? !this.inventoryOpen : !!force;
    if (open === this.inventoryOpen) return;
    this.inventoryOpen = open;
    this._clearInputs();
    if (open) {
      this._releasePointerLock();
      this.ui.renderInventory();
      this.ui.openOverlay('inventory');
    } else {
      this.ui.overlays.inventory.classList.add('hidden');
      if (this.state === 'playing') this._requestLock();
    }
  }

  _clearInputs() {
    this.keys.clear();
    if (!this.player) return;
    this.player.setFire(false); this.player.setAds(false); this.player.setSprint(false);
    this.player.input.jumpQueued = false;
  }

  _resetRunState() {
    this.enemies?.clearAll();
    this.pickups?.clear();
    this._clearInputs();
    this.player?.reset();
    this.player?.setActive(false);
    if (this.player) this.player.input.usingTouch = !!this.ui.touchMode;

    this.level = 1; this.xp = 0; this.totalXp = 0; this.xpNeed = this._xpForLevel(1); this.score = 0;
    this.stats = this._blankStats();
    this.phase = 'intro';
    this.dialogueActive = false;
    this.interactPrompt = null;
    this.inventoryOpen = false;
    this.extractTimer = 0; this.extractHoldMax = EXTRACT_HOLD_SECONDS;
    this.spawnQueue = []; this.maxAlive = 5; this.spawnInterval = 0.9; this.spawnTimer = 0;
    this.intermission = 0; this.nextWave = 2; this.bossAddTimer = 0; this.holdSpawnTimer = 0; this.outsideTimer = 0;
    this.deathTimer = 0; this.gameoverShown = false; this.lastHealth = this.player?.maxHealth ?? 100;
    this.damageFx = 0; this.simTime = 0;
    this.objectivePos.copy(this.world?.landmarks?.center || new THREE.Vector3(0, 0, 1.5));

    if (this.npc) { this.npc.setVisible(true); this.npc.setMarkerVisible(false); this.npc.setState('idle'); }
    if (this.ui) {
      this.ui.setReloading(false);
      this.ui.hideRadio();
      this.ui.radioQueue = [];
      this.ui.setWaveBadge('EM ESPERA');
      this.ui.setEnemyCount(0);
      this.ui.setObjective(STORY_TEXT.wave1.chapter, STORY_TEXT.wave1.title, 'Prepare-se para defender a praça');
      this.ui.setProgress(this.level, this.xp, this.xpNeed, this.totalXp);
      this.ui.setWeapon(this.player);
    }
    if (this.world?.landmarks) {
      // câmera do jogador fica pronta mesmo antes do primeiro quadro da partida
      this.player.syncCamera(0);
    }
  }

  // ══════════════════════════════════════════════════════════
  // LOOP PRINCIPAL
  // ══════════════════════════════════════════════════════════
  _placeMenuCamera(t) {
    const dx = Math.sin(t * 0.07), dy = Math.sin(t * 0.043 + 1.3);
    if (this.camera.fov !== 62) { this.camera.fov = 62; this.camera.updateProjectionMatrix(); }
    this.camera.position.set(9.8 + dx * 3.0, 4.3 + dy * 0.32, 22.8 + dx * 1.1);
    this.camera.lookAt(-1.2, 2.2, -9.5);
  }

  _loop(now) {
    if (!this.ready) return;
    requestAnimationFrame(this._loop);
    const rawDt = Math.max(0, (now - (this._lastTime ?? now)) / 1000);
    this._lastTime = now;
    const dt = Math.min(0.06, rawDt);
    this._realDt = rawDt;
    this.time += dt;

    if (this.state === 'playing' && !this.inventoryOpen) this._updatePerformance(rawDt);

    switch (this.state) {
      case 'menu': this._updateMenu(dt); break;
      case 'playing': this._updatePlayingFrame(dt); break;
      case 'dead': this._updateDead(dt); break;
      case 'victory':
      case 'gameover': this._updateEnd(dt); break;
      default: break; // pausa / erro: congela a simulação
    }

    this._updatePost();
    this._render(dt);
  }

  _updatePerformance(rawDt) {
    if (rawDt > 0.6 || document.hidden) return; // ignora saltos de aba/retomada
    this._perfAcc += rawDt; this._perfFrames++;
    if (this._perfAcc < 1.6) return;
    const fps = this._perfFrames / this._perfAcc;
    this._perfAcc = 0; this._perfFrames = 0;

    if (this.settings.adaptive === false) {
      this.adaptiveScale = 1; this._perfGood = 0;
      return;
    }
    let changed = false;
    if (fps < 46 && this.adaptiveScale > 0.62) {
      this.adaptiveScale = Math.max(0.62, this.adaptiveScale - 0.08);
      this._perfGood = 0; changed = true;
    } else if (fps > 57) {
      this._perfGood++;
      if (this._perfGood >= 2 && this.adaptiveScale < 1) {
        this.adaptiveScale = Math.min(1, this.adaptiveScale + 0.04);
        this._perfGood = 0; changed = true;
      }
    } else {
      this._perfGood = 0;
    }
    if (changed) this._applyRenderSize();
  }

  _updateMenu(dt) {
    this._placeMenuCamera(this.time);
    if (this.world) this.world.update(dt, this.camera.position);
    if (this.npc && this.player) this.npc.update(dt, this.player);
    if (this.fx) this.fx.update(dt);
    if (this.audio?.ctx) this.audio.update(dt, { playing: false, health: 1 });
  }

  _updateEnd(dt) {
    this.damageFx = Math.max(0, this.damageFx - dt * 1.5);
    if (this.world && this.player) this.world.update(dt, this.player.position);
    if (this.fx) this.fx.update(dt);
    if (this.npc && this.player) this.npc.update(dt, this.player);
    if (this.audio?.ctx) this.audio.update(dt, { playing: false, health: 1 });
  }

  _updateDead(dt) {
    this.deathTimer += dt;
    this.damageFx = Math.max(0.35, this.damageFx - dt * 1.2);
    if (this.world) this.world.update(dt, this.player.position);
    if (this.fx) this.fx.update(dt);
    if (this.npc) this.npc.update(dt, this.player);
    if (this.ui.isDialogueOpen()) this.dialogueActive = true;
    if (!this.gameoverShown && this.deathTimer > 0.9) {
      this.gameoverShown = true;
      this._finishRun(false);
    }
  }

  _updatePlayingFrame(dt) {
    this.dialogueActive = this.ui.isDialogueOpen();
    if (this.inventoryOpen) {
      this.ui.update(dt, this);
      return;
    }
    this._updatePlaying(dt);
  }

  _updatePlaying(dt) {
    const p = this.player;
    this.stats.time += dt;
    this.simTime += dt;

    // Corrida: Shift no desktop; no touch, empurrar o analógico até o fim.
    if (this.ui.touchMode) {
      const ax = p.input.touchAxisX, ay = p.input.touchAxisY;
      p.setSprint(ay < -0.88 && Math.abs(ax) < 0.55);
    } else {
      p.setSprint(this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    }

    // Feedback de dano no passe de pós-processamento.
    if (p.health < this.lastHealth - 0.25) {
      this.damageFx = Math.min(1, this.damageFx + (this.lastHealth - p.health) / 30 + 0.25);
    }
    this.lastHealth = p.health;
    this.damageFx = Math.max(0, this.damageFx - dt * 2.8);

    p.update(dt);
    if (this.state !== 'playing' || !p.alive) return;

    this._updatePhase(dt);
    if (this.state !== 'playing') { this.fx.update(dt); this.ui.update(dt, this); return; }

    this.enemies.update(dt, p);
    if (this.state !== 'playing') { this.fx.update(dt); return; }

    this.pickups.update(dt, p.position, it => this._onPickup(it));
    this.world.update(dt, p.position);
    this.npc.update(dt, p);
    this.fx.update(dt);

    this._updateInteraction();
    this.ui.setEnemyCount(this.enemies.aliveCount);
    this.audio.update(dt, { playing: true, health: p.health / p.maxHealth });
    this.ui.update(dt, this);
  }

  _updatePost() {
    if (!this.gradePass) return;
    const u = this.gradePass.uniforms;
    const p = this.player;
    const hf = p && p.alive ? p.health / p.maxHealth : 0;
    const preset = this._preset();
    u.uTime.value = this.time;
    u.uGrain.value = preset.grain ? 0.05 : 0.0;
    u.uChroma.value = preset.grain ? 0.0014 : 0.0006;
    u.uVignette.value = 0.56;
    u.uLowHealth.value = p ? clamp((0.36 - hf) / 0.36, 0, 1) : 0;
    u.uDamage.value = clamp(this.damageFx, 0, 1);
  }

  _render(dt) {
    if (!this.renderer || !this.scene || !this.camera) return;
    if (this.composer && !this._usingFallbackRenderer) {
      try { this.composer.render(dt); return; }
      catch (err) {
        console.error('[ÚLTIMO ALVORECER] pós-processamento falhou; usando render direto:', err);
        this._usingFallbackRenderer = true;
      }
    }
    try {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    } catch (err) {
      if (!this._renderErrorShown) { this._renderErrorShown = true; console.error('[ÚLTIMO ALVORECER] erro de render:', err); }
    }
  }

  // ══════════════════════════════════════════════════════════
  // DIRETOR DA MISSÃO — ondas, clínica, chefe, extração
  // ══════════════════════════════════════════════════════════
  _setStory(key) {
    const s = STORY_TEXT[key];
    if (!s) return;
    this.ui.setObjective(s.chapter, s.title, s.objective);
    if (s.radio) {
      const dur = clamp(3.2 + s.radio.length / 22, 4.4, 8.2);
      this.ui.radio('ELENA', s.radio, dur);
    }
  }

  _shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  _enqueue(types, maxAlive, interval) {
    for (const t of types) this.spawnQueue.push(t);
    if (maxAlive) this.maxAlive = maxAlive;
    if (interval) this.spawnInterval = interval;
  }

  _processSpawnQueue(dt) {
    if (this.spawnQueue.length === 0) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    if (this.enemies.aliveCount >= this.maxAlive) return;
    const type = this.spawnQueue[0];
    const at = this._pickSpawn();
    if (!at) return;
    this.spawnQueue.shift();
    this.spawnTimer = this.spawnInterval * rand(0.72, 1.2);
    const opts = { scream: Math.random() < 0.4 };
    if (this.phase === 'extract' || this.phase === 'extractHold') opts.hpScale = 0.9;
    this.enemies.spawn(type, at.x, at.z, opts);
  }

  _pickSpawn() {
    const pts = this.world.spawnPoints;
    const px = this.player.position.x, pz = this.player.position.z;
    const ext = this.world.landmarks.extraction;
    const hold = this.phase === 'extractHold';
    const valid = [];
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i][0], z = pts[i][1];
      const dp = Math.hypot(x - px, z - pz);
      if (dp < 12.5) continue;
      if (hold) {
        const de = Math.hypot(x - ext.x, z - ext.z);
        if (de < 11 || de > 33) continue;
      } else if (this.phase === 'extract') {
        if (Math.hypot(x - ext.x, z - ext.z) < 12) continue;
      }
      valid.push(pts[i]);
    }
    let base;
    if (valid.length) base = valid[Math.floor(Math.random() * valid.length)];
    else if (hold) base = Math.random() < 0.5 ? [-21, 16] : [21, 16];
    else base = pts[Math.floor(Math.random() * pts.length)];
    const b = this.physics.bounds;
    return {
      x: clamp(base[0] + rand(-1.4, 1.4), b.minX + 1.2, b.maxX - 1.2),
      z: clamp(base[1] + rand(-1.4, 1.4), b.minZ + 1.2, b.maxZ - 1.2)
    };
  }

  _beginWave(n) {
    if (this.state !== 'playing') return;
    this.spawnQueue = [];
    this.intermission = 0;
    this.objectivePos.copy(this.world.landmarks.center);
    let list;
    if (n === 1) {
      this.phase = 'wave1';
      list = [];
      for (let i = 0; i < 10; i++) list.push('walker');
      this._enqueue(list, 5, 0.85);
      this.spawnTimer = 0.7;
      this._setStory('wave1');
      this.ui.setWaveBadge('ONDA 1');
      this.ui.toast('ONDA 1 — DEFENDA A PRAÇA', 'warn', 2.8);
      this.audio.setIntensity(1);
      this.audio.objective?.();
    } else {
      this.phase = 'wave2';
      list = [];
      for (let i = 0; i < 6; i++) list.push('walker');
      const fast = [];
      for (let i = 0; i < 5; i++) fast.push('runner');
      this._shuffle(fast);
      list = list.concat(fast);
      list.push('brute');
      this._enqueue(list, 6, 0.72);
      this.spawnTimer = 0.6;
      this._setStory('wave2');
      this.ui.setWaveBadge('ONDA 2');
      this.ui.toast('ONDA 2 — CORREDORES E BRUTAMONTES', 'danger', 3.0);
      this.audio.setIntensity(2);
      this.audio.objective?.();
    }
  }

  _onWaveCleared() {
    if (this.phase === 'wave1') {
      this.spawnQueue = [];
      this.phase = 'intermission';
      this.nextWave = 2;
      this.intermission = 3.8;
      this.score += 300;
      this.ui.setWaveBadge('PREPARANDO');
      this.ui.setObjective(STORY_TEXT.wave1.chapter, STORY_TEXT.wave1.title, 'Reagrupe — próxima onda em instantes');
      this.ui.toast('ONDA 1 NEUTRALIZADA  +300', 'good', 2.6);
      this.audio.objective?.();
      // pequeno alívio: uma bandagem no centro da praça
      this._spawnPickup('medkit', 3.2, 6.0, 1);
    } else if (this.phase === 'wave2') {
      this.spawnQueue = [];
      this.phase = 'toClinic';
      this.score += 500;
      this.objectivePos.set(this.npc.position.x, this.npc.position.y, this.npc.position.z + 1.15);
      this._setStory('toClinic');
      this.ui.setWaveBadge('DESLOCAMENTO');
      this.ui.toast('PRAÇA GARANTIDA — SIGA PARA A CLÍNICA', 'good', 3.2);
      this.npc.setMarkerVisible(true);
      this.npc.setState('idle');
      this.audio.setIntensity(1);
      this.audio.objective?.();
      // suprimentos deixados junto à entrada da clínica
      this._spawnPickup('ammo', -2.6, -29.0, 1);
      this._spawnPickup('medkit', 2.6, -29.0, 1);
    }
  }

  _updatePhase(dt) {
    const p = this.player;
    switch (this.phase) {
      case 'wave1':
      case 'wave2':
        this._processSpawnQueue(dt);
        if (this.spawnQueue.length === 0 && this.enemies.aliveCount === 0) this._onWaveCleared();
        break;
      case 'intermission':
        this.intermission -= dt;
        if (this.intermission <= 0) this._beginWave(this.nextWave);
        break;
      case 'toClinic':
        this.objectivePos.set(this.npc.position.x, this.npc.position.y, this.npc.position.z + 1.15);
        break;
      case 'elenaDialogue':
        break;
      case 'boss': {
        const boss = this.enemies.boss;
        if (boss && boss.alive) this.objectivePos.copy(boss.pos);
        this._processSpawnQueue(dt);
        this.bossAddTimer -= dt;
        if (this.bossAddTimer <= 0) {
          this.bossAddTimer = 9.5;
          if (this.spawnQueue.length === 0 && this.enemies.aliveCount < 4) {
            this._enqueue(Math.random() < 0.45 ? ['runner', 'runner'] : ['runner', 'walker'], 5, 1.3);
          }
        }
        break;
      }
      case 'extract': {
        this._processSpawnQueue(dt);
        const ext = this.world.landmarks.extraction;
        if (Math.hypot(p.position.x - ext.x, p.position.z - ext.z) <= 5.6) this._startExtractHold();
        break;
      }
      case 'extractHold': {
        this._processSpawnQueue(dt);
        const ext = this.world.landmarks.extraction;
        const dist = Math.hypot(p.position.x - ext.x, p.position.z - ext.z);
        if (dist <= EXTRACT_RADIUS) {
          this.outsideTimer = 0;
          this.extractTimer = Math.max(0, this.extractTimer - dt);
          this.holdSpawnTimer -= dt;
          if (this.holdSpawnTimer <= 0) {
            this.holdSpawnTimer = 3.3;
            if (this.spawnQueue.length < 3) {
              const r = Math.random();
              const group = r < 0.34 ? ['runner'] : r < 0.68 ? ['walker', 'walker'] : ['runner', 'walker'];
              this._enqueue(group, 6, 1.15);
            }
          }
          if (this.extractTimer <= 0) { this.extractTimer = 0; this._victory(); }
        } else {
          this.outsideTimer += dt;
          if (this.outsideTimer > 2.4) {
            this.outsideTimer = 0;
            this.ui.toast('Volte ao heliponto!', 'warn', 2.0);
          }
        }
        break;
      }
      default: break;
    }
  }

  _updateInteraction() {
    let prompt = null;
    if (this.phase === 'toClinic' && this.npc?.visible) {
      const d = Math.hypot(this.player.position.x - this.npc.position.x, this.player.position.z - this.npc.position.z);
      if (d < 4.2) prompt = 'Falar com Elena';
    }
    this.interactPrompt = prompt;
  }

  tryInteract() {
    if (this.state !== 'playing' || this.inventoryOpen) return;
    if (this.ui.isDialogueOpen()) { this.ui.advanceDialogue(); return; }
    if (this.phase === 'toClinic' && this.npc?.visible) {
      const d = Math.hypot(this.player.position.x - this.npc.position.x, this.player.position.z - this.npc.position.z);
      if (d < 4.2) this._startElenaDialogue();
    }
  }

  _startElenaDialogue() {
    this.phase = 'elenaDialogue';
    this.interactPrompt = null;
    this.npc.setMarkerVisible(false);
    this.npc.setState('talk');
    this._clearInputs();
    this.dialogueActive = true;
    this.ui.startDialogue(STORY_TEXT.elenaDialogue, () => {
      this.dialogueActive = false;
      if (this.state === 'playing') this._beginBossFight();
      this._requestLock();
    });
  }

  _beginBossFight() {
    if (this.state !== 'playing') return;
    this.phase = 'boss';
    this.spawnQueue = [];
    this.maxAlive = 4; this.spawnInterval = 1.35; this.spawnTimer = 0.8;
    this.bossAddTimer = 9.0;
    this.npc.setState('fear');
    this.npc.setMarkerVisible(false);
    const boss = this.enemies.spawn('boss', 0, -13.5, { hpScale: 1, yaw: Math.PI });
    this.objectivePos.copy(boss.pos);
    this._setStory('boss');
    this.ui.setWaveBadge('CHEFE');
    this.ui.toast('O CEIFADOR DESPERTOU', 'danger', 3.2);
    this.audio.setIntensity(3);
  }

  _startExtractHold() {
    this.phase = 'extractHold';
    this.extractTimer = EXTRACT_HOLD_SECONDS;
    this.extractHoldMax = EXTRACT_HOLD_SECONDS;
    this.holdSpawnTimer = 2.0;
    this.outsideTimer = 0;
    this.spawnTimer = 0.5;
    this.maxAlive = 6; this.spawnInterval = 1.15;
    this.objectivePos.copy(this.world.landmarks.extraction);
    this._setStory('extractHold');
    this.ui.setWaveBadge('EXTRAÇÃO');
    this.ui.toast('HELICÓPTERO A CAMINHO — MANTENHA POSIÇÃO', 'warn', 3.0);
    this.audio.setIntensity(3);
    this.audio.objective?.();
  }

  // ══════════════════════════════════════════════════════════
  // ABATES, XP, DROPS E PICKUPS
  // ══════════════════════════════════════════════════════════
  _spawnPickup(type, x, z, amount = 1) {
    const b = this.physics.bounds;
    return this.pickups.spawn(type, clamp(x, b.minX + 0.8, b.maxX - 0.8), clamp(z, b.minZ + 0.8, b.maxZ - 0.8), amount);
  }

  _maybeDropPickup(enemy, type) {
    const x = enemy.pos.x, z = enemy.pos.z;
    const r = Math.random();
    if (type === 'boss') {
      this._spawnPickup('medkit', x - 1.5, z + 1.2, 1);
      this._spawnPickup('ammo', x + 1.5, z + 1.2, 1);
      return;
    }
    if (type === 'brute') {
      this._spawnPickup('ammo', x, z, 1);
      if (r < 0.72) this._spawnPickup('medkit', x + 1.0, z + 0.5, 1);
      return;
    }
    if (type === 'runner') {
      if (r < 0.27) this._spawnPickup('ammo', x, z, 1);
      else if (r < 0.35) this._spawnPickup('medkit', x, z, 1);
      return;
    }
    if (r < 0.17) this._spawnPickup('ammo', x, z, 1);
    else if (r < 0.24) this._spawnPickup('medkit', x, z, 1);
  }

  _onPickup(it) {
    const p = this.player;
    if (!p || !p.alive) return false;
    if (it.type === 'medkit') {
      if (p.heals < p.maxHeals) {
        p.addHeals(it.amount || 1);
        this.ui.toast('Bandagem coletada', 'good', 1.8);
      } else if (p.health < p.maxHealth) {
        const before = p.health;
        p.health = Math.min(p.maxHealth, p.health + 30);
        this.ui.healFlash();
        this.ui.toast(`Vida restaurada +${Math.round(p.health - before)}`, 'good', 1.8);
      } else return false;
    } else {
      p.addAmmo(0.28 * (it.amount || 1));
      this.ui.toast('Munição de reserva coletada', 'teal', 1.8);
    }
    this.stats.pickups += 1;
    this.audio.pickup?.();
    return true;
  }

  _awardXP(amount) {
    this.xp += amount; this.totalXp += amount;
    let leveled = false;
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed;
      this.level += 1;
      this.xpNeed = this._xpForLevel(this.level);
      this.player.onLevelUp(this.level);
      this.stats.levelUps += 1;
      this.ui.toast(`NÍVEL ${this.level} — VIDA E DANO APRIMORADOS`, 'good', 2.8);
      this.ui.healFlash();
      this.audio.objective?.();
      leveled = true;
    }
    this.ui.setProgress(this.level, this.xp, this.xpNeed, this.totalXp);
    if (leveled) this.lastHealth = this.player.health;
  }

  onEnemyKilled(enemy, headshot = false, info = {}) {
    if (!enemy || this.state !== 'playing') return;
    const type = enemy.type;
    const def = ZOMBIE_TYPES[type] || {};
    const p = this.player;
    if (!p) return;

    p.stats.kills += 1;
    this.stats.kills += 1;
    if (headshot) this.stats.headshots += 1;
    const basePoints = type === 'boss' ? 1500 : type === 'brute' ? 420 : type === 'runner' ? 160 : 110;
    this.score += Math.round(basePoints * (headshot ? 1.25 : 1));
    this._awardXP(Math.round((def.xp || 10) * (headshot ? 1.15 : 1)));
    this._maybeDropPickup(enemy, type);
    if (type === 'boss') this._onBossDefeated(enemy);
  }

  _onBossDefeated() {
    if (this.phase !== 'boss') return;
    this.spawnQueue = [];
    this.phase = 'extract';
    this.score += 750;
    this.objectivePos.copy(this.world.landmarks.extraction);
    this._setStory('extract');
    this.ui.setWaveBadge('EXTRAÇÃO');
    this.ui.toast('O CEIFADOR FOI ELIMINADO', 'good', 3.2);
    this.extractTimer = 0;
    this.outsideTimer = 0;
    this.maxAlive = 5; this.spawnInterval = 1.3; this.spawnTimer = 0.9;
    this._enqueue(['runner', 'walker', 'runner'], 5, 1.3);
    this.audio.setIntensity(2);
    this.audio.objective?.();
  }

  // Ganchos chamados pelos inimigos / jogador.
  onBossEnrage() {
    if (this.state !== 'playing') return;
    this.ui.toast('O CEIFADOR ENTROU EM FÚRIA!', 'danger', 2.8);
    this.ui.radio('ELENA', 'Ele está furioso! Não fique perto quando ele erguer os braços!', 4.8);
    const boss = this.enemies.boss;
    if (boss && this.player) {
      const d = boss.pos.distanceTo(this.player.position);
      if (d < 16) this.player.addShake(clamp(1 - d / 16, 0, 1) * 0.6);
    }
  }

  onBossSlamWindup() {
    if (this.state !== 'playing') return;
    this.ui.toast('O CEIFADOR VAI BATER NO CHÃO — AFASTE-SE!', 'danger', 1.9);
  }

  onBossSlam(ix, iz) {
    if (this.state !== 'playing' || !this.player) return;
    const d = Math.hypot(this.player.position.x - ix, this.player.position.z - iz);
    if (d < 14) this.player.addShake(clamp(1 - d / 14, 0, 1) * 1.1);
    if (this.fx) this.fx.embersBurst({ x: ix, y: 0.15, z: iz }, 18, [2.2, 0.75, 0.28]);
  }

  onPlayerShot() { /* gancho reservado para telemetria/desafios */ }

  onPlayerDeath() {
    if (this.state !== 'playing') return;
    this.state = 'dead';
    this.deathTimer = 0;
    this.gameoverShown = false;
    this.dialogueActive = false;
    this.interactPrompt = null;
    this._clearInputs();
    this._releasePointerLock();
    this.ui.setReloading(false);
    this.ui.hideRadio();
    try { this.audio.setIntensity(0); } catch { /* noop */ }
  }

  // ══════════════════════════════════════════════════════════
  // FIM DE JOGO — pontuação, recorde e telas
  // ══════════════════════════════════════════════════════════
  _victory() {
    if (this.state !== 'playing') return;
    const bonus = Math.max(0, Math.round(1500 - this.stats.time * 2.5)) + Math.round(Math.max(0, this.player.health) * 4);
    this.score += bonus;
    this._finishRun(true);
  }

  _resultRows() {
    const p = this.player;
    const shots = p.stats.shots || 0, hits = p.stats.hits || 0;
    const acc = shots > 0 ? Math.min(100, Math.round(100 * hits / shots)) : 0;
    return [
      ['PONTUAÇÃO', formatNumber(this.score), ' PTS'],
      ['ABATES', formatNumber(this.stats.kills), ''],
      ['PRECISÃO', acc, '%'],
      ['ABATES NA CABEÇA', formatNumber(this.stats.headshots), ''],
      ['TEMPO EM CAMPO', formatTime(this.stats.time), ''],
      ['NÍVEL ALCANÇADO', this.level, ''],
      ['DANO CAUSADO', formatNumber(p.stats.damageDealt), ''],
      ['DANO SOFRIDO', formatNumber(p.stats.damageTaken), '']
    ];
  }

  _saveBest() {
    try {
      const prev = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
      if (this.score > prev) localStorage.setItem(BEST_KEY, String(Math.round(this.score)));
    } catch { /* noop */ }
  }

  _finishRun(won) {
    this._releasePointerLock();
    this._clearInputs();
    this.player?.setActive(false);
    this.interactPrompt = null;
    this.dialogueActive = false;
    this.inventoryOpen = false;
    this.ui.setReloading(false);
    this.ui.hideRadio();
    this.score = Math.max(0, Math.round(this.score));
    if (won) {
      this.phase = 'victory';
      this.ui.setWaveBadge('MISSÃO CUMPRIDA');
      this.ui.setEnemyCount(0);
      this.ui.toast('O AMANHECER CHEGOU', 'good', 3.0);
    }
    this._saveBest();
    try { this.audio.setIntensity(0); this.audio.objective?.(); } catch { /* noop */ }
    const rows = this._resultRows();
    this.state = won ? 'victory' : 'gameover';
    if (won) this.ui.showVictory(rows); else this.ui.showGameOver(rows);
    this.ui.updateBest();
  }
}

// ─────────────────────────────────────────────────────────────
// Bootstrap
// ─────────────────────────────────────────────────────────────
function boot() {
  try {
    const game = new Game();
    return game;
  } catch (err) {
    console.error('[ÚLTIMO ALVORECER] não foi possível criar o jogo:', err);
    const loading = document.getElementById('loading');
    const fatal = document.getElementById('fatal');
    const msg = document.getElementById('fatal-msg');
    loading?.classList.add('hidden');
    fatal?.classList.remove('hidden');
    if (msg) msg.textContent = err?.message || String(err);
    return null;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
