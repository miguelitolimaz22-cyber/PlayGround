// ─────────────────────────────────────────────────────────────
// INTERFACE — HUD, bússola, minimapa, munição, vitais, rádio,
// diálogos com máquina de escrever, inventário, menus, opções,
// telas de fim e controles touch (joystick + botões + olhar).
// ─────────────────────────────────────────────────────────────
import { formatTime, clamp, wrapAngle, TAU, _v1 } from './utils.js';
import { WEAPONS, WEAPON_BY_ID, STORY_TEXT, loadSettings, saveSettings } from './config.js';

const $ = id => document.getElementById(id);
const DEG = 180 / Math.PI;
const COMPASS_LABELS = { 0: 'N', 45: 'NE', 90: 'L', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };

function signedDeg(a) { a = ((a % 360) + 360) % 360; return a > 180 ? a - 360 : a; }
function normDeg(a) { return ((a % 360) + 360) % 360; }

export class UIManager {
  constructor(game) {
    this.game = game;
    this.settings = loadSettings();
    this.touchMode = false;
    this.touchForcedOn = false;
    this.dialogue = null;
    this.radioTimer = 0; this.radioQueue = [];
    this.radioFull = ''; this.radioChars = 0;
    this.dialogueChars = 0;
    this.hitT = 0;
    this.damageT = 0; this.healT = 0;
    this.fpsShown = 0; this._fpsAcc = 0; this._fpsFrames = 0; this._fpsVal = 60;
    this._cache = {};
    this.compassHeading = 0; this.compassPx = 2; this.compassCenter = 0;

    this._bindElements();
    this._bindButtons();
    this._bindSettings();
    this._initCompass();
    this._initMinimap();
    this._bindTouch();
    this._initWeaponSlots();

    // detecção de dispositivo touch
    const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    this.hasTouch = coarse || window.innerWidth < 820;
    this.settings.touch = this.settings.touch !== undefined ? this.settings.touch : coarse;
    this.setTouchMode(!!this.settings.touch);
  }

  _bindElements() {
    const ids = ['app','hud','loading','load-fill','load-log','menu','menu-best','pause','settings','help','inventory','gameover','victory','rotate-hint','fatal','fatal-msg',
      'hud-chapter','hud-title','objective-text','wave-badge','enemy-count','xp-fill','xp-text','level-num',
      'compass-wrap','compass-strip','compass-waypoint','waypoint-dist','waypoint-icon','minimap','boss-bar','boss-fill','boss-name','boss-tag',
      'crosshair','hitmarker','reload-ring','reload-arc','interact-prompt','interact-text','interact-key',
      'health-fill','health-ghost','health-num','stamina-fill','heal-count','weapon-slots',
      'weapon-name','weapon-mode','ammo-mag','ammo-reserve','weapon-class','reload-hint',
      'radio','radio-speaker','radio-text','dialogue','dlg-speaker','dlg-text','dlg-portrait',
      'extract-timer','extract-time','extract-fill','toasts','fps-counter','blood-vignette','low-health',
      'touch-ui','stick-zone','stick-base','stick-knob','look-zone','t-ads','t-crouch','t-interact',
      'fx-damage','fx-heal','fx-flash','gameover-stats','victory-stats',
      'inv-weapons','inv-level','inv-dmg','inv-hp','inv-kills','inv-heals','inv-acc','inv-time',
      'set-sens','set-sens-out','set-vol','set-vol-out','set-quality','set-invert','set-fps','set-shake','set-touch','set-adaptive'];
    this.el = {};
    for (const id of ids) this.el[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = $(id);
    // id com acrônimo não segue a conversão automática (touch-ui → touchUI)
    this.el.touchUI = $('touch-ui');
    this.overlays = { menu: $('menu'), pause: $('pause'), settings: $('settings'), help: $('help'), inventory: $('inventory'), gameover: $('gameover'), victory: $('victory') };
    this.overlayReturn = null;
  }

  // ══════════════ botões / menus ══════════════
  _bindButtons() {
    const g = this.game;
    const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', (e) => { e.preventDefault(); this.audioClick(); fn(e); }); };
    bind('btn-start', () => g.startGame());
    bind('btn-help', () => this.openOverlay('help'));
    bind('btn-settings', () => this.openOverlay('settings'));
    bind('btn-help-close', () => this.closeOverlay());
    bind('btn-settings-close', () => { this.applySettings(); this.closeOverlay(); });
    bind('btn-fullscreen', () => this.toggleFullscreen());
    bind('btn-pause-hud', () => g.togglePause());
    bind('btn-resume', () => g.togglePause(false));
    bind('btn-pause-settings', () => this.openOverlay('settings', 'pause'));
    bind('btn-pause-restart', () => { this.closeOverlay(); g.restart(); });
    bind('btn-pause-menu', () => { this.closeOverlay(); g.toMenu(); });
    bind('btn-inventory-close', () => g.toggleInventory(false));
    bind('btn-use-heal', () => { g.player?.useHeal(); this.renderInventory(); });
    bind('btn-retry', () => g.restart());
    bind('btn-gameover-menu', () => g.toMenu());
    bind('btn-victory-again', () => g.restart());
    bind('btn-victory-menu', () => g.toMenu());

    // Hover sonoro
    document.querySelectorAll('.btn, .ghost-btn, .icon-btn').forEach(b => b.addEventListener('mouseenter', () => this.audioHover()));

    // incompatibilidade: clique fora fecha overlays de leitura
    for (const k of ['settings', 'help']) {
      this.overlays[k].addEventListener('pointerdown', (e) => { if (e.target === this.overlays[k]) { this.applySettings(); this.closeOverlay(); } });
    }
    // inventário: fecha ao clicar fora
    this.overlays.inventory.addEventListener('pointerdown', (e) => { if (e.target === this.overlays.inventory) g.toggleInventory(false); });

    // botões de armas (event delegation)
    this.el.invWeapons.addEventListener('click', (e) => {
      const card = e.target.closest('.inv-weapon'); if (!card) return;
      const id = card.dataset.id;
      g.player?.switchWeapon(id); this.audioClick(); this.renderInventory();
    });
  }

  audioClick() { try { this.game.audio.uiClick?.(); } catch { /* noop */ } }
  audioHover() { try { this.game.audio.uiHover?.(); } catch { /* noop */ } }

  openOverlay(name, returnTo = null) {
    for (const k in this.overlays) this.overlays[k].classList.add('hidden');
    this.overlays[name]?.classList.remove('hidden');
    this.overlayReturn = returnTo;
    if (name === 'settings') this.loadSettingsToUI();
  }
  closeOverlay() {
    for (const k in this.overlays) this.overlays[k].classList.add('hidden');
    const r = this.overlayReturn; this.overlayReturn = null;
    if (r) { this.overlays[r]?.classList.remove('hidden'); this.game.resume?.(); }
    else if (this.game.state === 'playing') this.game.resume?.();
  }
  anyModalOpen() {
    return ['pause', 'settings', 'help', 'inventory', 'gameover', 'victory', 'menu'].some(k => !this.overlays[k].classList.contains('hidden'));
  }

  showMenu() {
    for (const k in this.overlays) this.overlays[k].classList.add('hidden');
    this.overlays.menu.classList.remove('hidden');
    this.el.hud.classList.add('hidden');
    this.el.app.classList.add('menu-mode');
    this.el.touchUI?.classList.remove('dialogue-open');
    this.el.dialogue?.classList.add('hidden');
    this.dialogue = null;
    this.setTouchMode(false, true);
    this.updateBest();
  }
  hideMenu() { this.overlays.menu.classList.add('hidden'); this.el.app.classList.remove('menu-mode'); }
  hideAllOverlays() { for (const k in this.overlays) this.overlays[k].classList.add('hidden'); }
  updateBest() {
    let best = 0;
    try { best = parseInt(localStorage.getItem('ultimo-alvorecer-best-v1') || '0', 10) || 0; } catch { /* noop */ }
    if (this.el.menuBest) this.el.menuBest.textContent = `MELHOR PONTUAÇÃO — ${best.toLocaleString('pt-BR')}`;
  }
  setHudVisible(v) { this.el.hud.classList.toggle('hidden', !v); }

  showPause() { this.openOverlay('pause'); }
  hidePause() { this.overlays.pause.classList.add('hidden'); }

  setLoading(p, msg) {
    if (this.el.loadFill) this.el.loadFill.style.width = `${Math.round(clamp(p, 0, 1) * 100)}%`;
    if (msg && this.el.loadLog) this.el.loadLog.textContent = msg;
  }
  hideLoading() { this.el.loading.classList.add('hidden'); }

  // ══════════════ configurações ══════════════
  loadSettingsToUI() {
    const s = this.settings;
    this.el.setSens.value = s.sensitivity; this.el.setSensOut.textContent = Number(s.sensitivity).toFixed(2);
    this.el.setVol.value = s.volume; this.el.setVolOut.textContent = `${Math.round(s.volume * 100)}%`;
    this.el.setQuality.value = s.quality || 'auto';
    this.el.setInvert.checked = !!s.invertY; this.el.setFps.checked = !!s.showFps;
    this.el.setShake.checked = s.shake !== false; this.el.setTouch.checked = this.touchMode;
    this.el.setAdaptive.checked = s.adaptive !== false;
  }
  _bindSettings() {
    this.loadSettingsToUI();
    this.el.setSens.addEventListener('input', () => { this.el.setSensOut.textContent = Number(this.el.setSens.value).toFixed(2); });
    this.el.setVol.addEventListener('input', () => { this.el.setVolOut.textContent = `${Math.round(this.el.setVol.value * 100)}%`; this.game.setVolume?.(Number(this.el.setVol.value)); });
    this.el.setQuality.addEventListener('change', () => { this.applySettings(); });
    this.el.setTouch.addEventListener('change', () => { this.setTouchMode(this.el.setTouch.checked); });
  }
  applySettings() {
    const s = this.settings;
    s.sensitivity = Number(this.el.setSens.value); s.volume = Number(this.el.setVol.value);
    s.quality = this.el.setQuality.value; s.invertY = this.el.setInvert.checked;
    s.showFps = this.el.setFps.checked; s.shake = this.el.setShake.checked;
    s.touch = this.el.setTouch.checked; s.adaptive = this.el.setAdaptive.checked;
    saveSettings(s);
    this.game.applySettings?.(s);
  }
  toggleFullscreen() {
    const d = document.documentElement;
    if (!document.fullscreenElement) { (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d).catch?.(() => {}); }
    else { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document).catch?.(() => {}); }
  }

  // ══════════════ touch ══════════════
  setTouchMode(on, forceOff = false) {
    this.touchMode = forceOff ? false : !!on;
    if (forceOff) this.touchMode = false;
    this.el.hud.classList.toggle('touch-on', this.touchMode);
    // o container nasce com a classe .hidden (display:none !important)
    this.el.touchUI.classList.toggle('hidden', !this.touchMode);
    this.el.touchUI.classList.toggle('touch-active', this.touchMode);
    if (this.el.setTouch) this.el.setTouch.checked = this.touchMode;
    if (!this.touchMode) {
      this.el.stickKnob.style.transform = 'translate(0px, 0px)';
      this.game.player?.setMoveAxis?.(0, 0);
    } else {
      this.el.stickKnob.style.transform = 'translate(0px, 0px)';
    }
    this.updateRotateHint();
  }
  updateRotateHint() {
    const show = this.touchMode && this.game.state === 'playing' && window.innerHeight > window.innerWidth && window.innerWidth < 760;
    this.el.rotateHint.classList.toggle('hidden', !show);
  }
  _bindTouch() {
    const g = this.game;
    const zone = this.el.stickZone, base = this.el.stickBase, knob = this.el.stickKnob;
    let stickId = null; let cx = 0, cy = 0;
    const setStick = (e) => {
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const max = 48; const len = Math.hypot(dx, dy);
      const k = len > max ? max / len : 1;
      const nx = dx * k, ny = dy * k;
      knob.style.transform = `translate(${nx}px, ${ny}px)`;
      g.player?.setMoveAxis?.(nx / max, ny / max);
    };
    zone.addEventListener('pointerdown', (e) => {
      if (stickId !== null) return; e.preventDefault(); stickId = e.pointerId;
      const r = zone.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      zone.setPointerCapture?.(e.pointerId);
      base.style.borderColor = 'rgba(242,163,74,.8)';
      setStick(e);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) { e.preventDefault(); setStick(e); } });
    const endStick = (e) => {
      if (e.pointerId !== stickId) return; stickId = null;
      knob.style.transform = 'translate(0px, 0px)'; base.style.borderColor = '';
      g.player?.setMoveAxis?.(0, 0);
    };
    zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);

    // olhar (arrastar na zona direita)
    const look = this.el.lookZone; let lookId = null, lx = 0, ly = 0;
    look.addEventListener('pointerdown', (e) => {
      if (lookId !== null) return; e.preventDefault(); lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
      look.setPointerCapture?.(e.pointerId);
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId) return; e.preventDefault();
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
      if (g.state === 'playing' && !g.dialogueActive) g.player?.addLook?.(dx, dy, true);
    });
    const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
    look.addEventListener('pointerup', endLook); look.addEventListener('pointercancel', endLook);

    // botões de ação
    const hold = (id, down, up) => {
      const el = $(id); if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); el.setPointerCapture?.(e.pointerId); down(); });
      const end = (e) => { el.classList.remove('down'); up?.(); };
      el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
    };
    hold('t-fire', () => g.player?.setFire?.(true), () => g.player?.setFire?.(false));
    hold('t-ads', () => g.player?.setAds?.(true), () => g.player?.setAds?.(false));
    hold('t-jump', () => g.player?.queueJump?.());
    hold('t-crouch', () => g.player?.toggleCrouch?.());
    hold('t-reload', () => g.player?.startReload?.());
    hold('t-switch', () => g.player?.cycleWeapon?.(1));
    hold('t-heal', () => g.player?.useHeal?.());
    hold('t-interact', () => g.tryInteract?.());
    // impede que o toque nos botões dispare olhar
    for (const el of this.el.touchUI.querySelectorAll('.tbtn')) el.addEventListener('pointerdown', e => e.stopPropagation());
  }

  // ══════════════ bússola ══════════════
  _initCompass() {
    const strip = this.el.compassStrip;
    strip.innerHTML = '';
    const add = (deg) => {
      const d = document.createElement('div');
      const n = normDeg(deg);
      const label = COMPASS_LABELS[n] || '';
      d.className = 'comp-tick' + (label ? ' card' : '') + (n === 0 ? ' north' : '');
      d.textContent = label || (n % 45 === 0 ? '·' : '');
      d.dataset.deg = deg;
      d.style.left = `${deg * 2.2}px`;
      strip.appendChild(d);
    };
    for (let a = 0; a < 360; a += 15) { add(a - 360); add(a); add(a + 360); }
  }
  updateCompass(player, objectivePos) {
    const wrap = this.el.compassWrap; const W = wrap.clientWidth || 360;
    this.compassPx = W / 112; this.compassCenter = W / 2;
    const heading = normDeg(-player.yaw * DEG);
    this.compassHeading = heading;
    const strip = this.el.compassStrip;
    // os ticks foram posicionados com 2.2 px/grau; reescala o container
    const scale = this.compassPx / 2.2;
    strip.style.transform = `translateX(${this.compassCenter - heading * this.compassPx}px) scaleX(${scale})`;
    strip.style.transformOrigin = '0 0';
    // marcador de objetivo
    const wp = this.el.compassWaypoint;
    if (objectivePos) {
      const dx = objectivePos.x - player.position.x, dz = objectivePos.z - player.position.z;
      const bearing = Math.atan2(dx, -dz) * DEG;
      const rel = signedDeg(bearing - heading);
      const lim = 52;
      const clamped = clamp(rel, -lim, lim);
      const off = clamped * this.compassPx;
      wp.style.opacity = '1';
      wp.style.transform = `translateX(calc(-50% + ${off}px))`;
      wp.style.left = this.compassCenter + 'px';
      this.el.waypointIcon.textContent = Math.abs(rel) > lim ? (rel > 0 ? '▶' : '◀') : '◆';
      const dist = Math.hypot(dx, dz);
      const txt = `${Math.round(dist)}m`;
      if (this._cache.wpDist !== txt) { this._cache.wpDist = txt; this.el.waypointDist.textContent = txt; }
    } else wp.style.opacity = '0';
  }

  // ══════════════ minimapa ══════════════
  _initMinimap() {
    const c = this.el.minimap; this.mmCtx = c.getContext('2d');
    this.mmStatic = document.createElement('canvas'); this.mmStatic.width = 164; this.mmStatic.height = 164;
    const s = this.mmStatic.getContext('2d');
    this.mmScale = 2.18; this.mmCX = 82; this.mmCZ = 82 + 3 * this.mmScale; // centro do mundo (0,-3)
    this._drawMinimapStatic(s);
  }
  // Recria o mapa estático depois que o mundo e seus colisores existem.
  refreshMinimap() { this._initMinimap(); }
  _mm(x, z) { return [this.mmCX + x * this.mmScale, this.mmCZ + z * this.mmScale]; }
  _drawMinimapStatic(s) {
    const W = 164, cx = 82, cy = 82;
    s.clearRect(0, 0, W, W);
    s.save(); s.beginPath(); s.arc(cx, cy, 81, 0, TAU); s.clip();
    const g = s.createRadialGradient(cx, cy, 10, cx, cy, 84);
    g.addColorStop(0, '#122029'); g.addColorStop(1, '#080f14');
    s.fillStyle = g; s.fillRect(0, 0, W, W);
    // grade
    s.strokeStyle = 'rgba(120,160,170,.08)'; s.lineWidth = 1;
    for (let i = -34; i <= 34; i += 6) { const [x, z] = this._mm(i, -3); s.beginPath(); s.moveTo(x, 0); s.lineTo(x, W); s.moveTo(0, z); s.lineTo(W, z); s.stroke(); }
    // área da praça
    const [px, pz] = this._mm(-31.2, -37.4); const [px2, pz2] = this._mm(31.2, 31.4);
    s.fillStyle = 'rgba(44,70,82,.35)'; s.fillRect(px, pz, px2 - px, pz2 - pz);
    s.strokeStyle = 'rgba(242,163,74,.28)'; s.strokeRect(px, pz, px2 - px, pz2 - pz);
    // caixas do mundo
    const boxes = this.game.physics?.boxes || [];
    for (const b of boxes) {
      if (b.maxY === Infinity) continue;
      const [x1, z1] = this._mm(b.minX, b.minZ), [x2, z2] = this._mm(b.maxX, b.maxZ);
      const w = x2 - x1, h = z2 - z1;
      if (b.tag === 'building' || b.tag === 'clinic') { if (w < 11 || h < 11) continue; s.fillStyle = '#1c2d38'; s.fillRect(x1, z1, w, h); s.strokeStyle = 'rgba(110,160,180,.35)'; s.lineWidth = 1; s.strokeRect(x1, z1, w, h); }
    }
    // heliponto
    const [hx, hz] = this._mm(0, 26.4);
    s.strokeStyle = 'rgba(182,227,108,.8)'; s.lineWidth = 2; s.beginPath(); s.arc(hx, hz, 4.1 * this.mmScale, 0, TAU); s.stroke();
    s.fillStyle = 'rgba(182,227,108,.9)'; s.font = '700 9px "Barlow Condensed",sans-serif'; s.textAlign = 'center'; s.fillText('H', hx, hz + 3);
    // props
    for (const b of boxes) {
      const tag = b.tag;
      if (['building', 'clinic', 'clinicStep', 'ground'].includes(tag)) continue;
      const [x1, z1] = this._mm(b.minX, b.minZ), [x2, z2] = this._mm(b.maxX, b.maxZ);
      let col = '#3d4a51';
      if (tag === 'car' || tag === 'bus') col = '#6e4a2d';
      else if (tag === 'sandbag') col = '#6e634b';
      else if (tag === 'barrel') col = '#a05d2c';
      else if (tag === 'container') col = '#37545a';
      else if (tag === 'kiosk') col = '#4f4a3d';
      else if (tag === 'lamp') { s.fillStyle = '#c8b07a'; s.beginPath(); s.arc((x1 + x2) / 2, (z1 + z2) / 2, 1.2, 0, TAU); s.fill(); continue; }
      else if (tag === 'fountain') { s.fillStyle = '#3f5a63'; s.beginPath(); s.arc((x1 + x2) / 2, (z1 + z2) / 2, Math.max(3, (x2 - x1) / 2), 0, TAU); s.fill(); continue; }
      s.fillStyle = col; s.fillRect(x1, z1, Math.max(1.5, x2 - x1), Math.max(1.5, z2 - z1));
    }
    // rótulos
    s.fillStyle = 'rgba(120,220,235,.85)'; s.font = '700 8px "Barlow Condensed",sans-serif'; s.textAlign = 'center';
    const [cx1, cz1] = this._mm(0, -33.2); s.fillText('CLÍNICA', cx1, cz1 + 9);
    const [ex, ez] = this._mm(0, 29.4); s.fillStyle = 'rgba(182,227,108,.85)'; s.fillText('EXTRAÇÃO', ex, ez);
    s.restore();
    // moldura interna
    s.strokeStyle = 'rgba(255,255,255,.12)'; s.lineWidth = 1; s.beginPath(); s.arc(cx, cy, 70, 0, TAU); s.stroke();
    // norte
    s.fillStyle = 'rgba(242,163,74,.95)'; s.font = '800 11px "Barlow Condensed",sans-serif'; s.textAlign = 'center'; s.fillText('N', cx, 17);
  }
  updateMinimap(game) {
    const ctx = this.mmCtx, c = this.el.minimap, W = 164;
    ctx.clearRect(0, 0, W, W);
    ctx.drawImage(this.mmStatic, 0, 0);
    ctx.save(); ctx.beginPath(); ctx.arc(82, 82, 80, 0, TAU); ctx.clip();
    const t = performance.now() * 0.001;
    // varredura de radar
    const ang = (t * 0.6) % TAU;
    const grd = ctx.createConicGradient ? ctx.createConicGradient(ang, 82, 82) : null;
    if (grd) { grd.addColorStop(0, 'rgba(120,220,235,.16)'); grd.addColorStop(0.12, 'rgba(120,220,235,0)'); grd.addColorStop(1, 'rgba(120,220,235,0)'); ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(82, 82, 80, 0, TAU); ctx.fill(); }
    const p = game.player; if (!p) { ctx.restore(); return; }
    // objetivo
    const obj = game.objectivePos;
    if (obj) {
      const [ox, oz] = this._mm(obj.x, obj.z);
      const pr = 4 + Math.sin(t * 4) * 1.5;
      ctx.strokeStyle = 'rgba(242,163,74,.9)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(ox, oz, pr + 2, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ffc46e'; ctx.save(); ctx.translate(ox, oz); ctx.rotate(Math.PI / 4); ctx.fillRect(-3, -3, 6, 6); ctx.restore();
    }
    // NPC
    if (game.npc?.visible) {
      const [nx, nz] = this._mm(game.npc.position.x, game.npc.position.z);
      ctx.fillStyle = '#6fe3ef'; ctx.beginPath(); ctx.arc(nx, nz, 2.6, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(111,227,239,.5)'; ctx.beginPath(); ctx.arc(nx, nz, 5 + Math.sin(t * 3) * 1.2, 0, TAU); ctx.stroke();
    }
    // pickups
    if (game.pickups) for (const it of game.pickups.items) {
      if (!it.active) continue;
      const [ix, iz] = this._mm(it.group.position.x, it.group.position.z);
      ctx.fillStyle = it.type === 'medkit' ? '#9dffc2' : '#ffbe6e';
      ctx.fillRect(ix - 1.5, iz - 1.5, 3, 3);
    }
    // inimigos
    if (game.enemies) for (const e of game.enemies.active) {
      if (!e.alive) continue;
      const [ex, ez] = this._mm(e.pos.x, e.pos.z);
      const r = e.isBoss ? 5.2 : e.type === 'brute' ? 3.4 : 2.3;
      ctx.fillStyle = e.isBoss ? '#ff4a30' : e.type === 'runner' ? '#ffb14a' : '#ff6a5a';
      ctx.beginPath(); ctx.arc(ex, ez, r + (e.isBoss ? Math.sin(t * 8) * 0.8 : 0), 0, TAU); ctx.fill();
      if (e.isBoss) { ctx.strokeStyle = 'rgba(255,80,50,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ex, ez, 8 + Math.sin(t * 5) * 2, 0, TAU); ctx.stroke(); }
    }
    // jogador (seta)
    const [px, pz] = this._mm(p.position.x, p.position.z);
    // cone de visão
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const vr = 22;
    const grad = ctx.createRadialGradient(px, pz, 2, px, pz, vr);
    grad.addColorStop(0, 'rgba(255,220,150,.28)'); grad.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(px, pz);
    const a0 = Math.atan2(fz, fx) - 0.55, a1 = Math.atan2(fz, fx) + 0.55;
    ctx.arc(px, pz, vr, a0, a1); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(px, pz); ctx.rotate(Math.atan2(fz, fx) + Math.PI / 2);
    ctx.fillStyle = '#fff4e0'; ctx.strokeStyle = '#1a1208'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.2, 4.5); ctx.lineTo(0, 2.6); ctx.lineTo(-4.2, 4.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  // ══════════════ armas / vitais ══════════════
  _initWeaponSlots() {
    const box = this.el.weaponSlots; box.innerHTML = '';
    this.wslotEls = {};
    for (const w of WEAPONS) {
      const d = document.createElement('div'); d.className = 'wslot';
      d.innerHTML = `<span>${w.slot} · ${w.name.split('-')[0]}</span><b>${w.mag}</b>`;
      box.appendChild(d); this.wslotEls[w.id] = d;
    }
  }
  setWeapon(player) {
    const def = player.weapon, a = player.ammo[player.currentWeapon];
    this.el.weaponName.textContent = def.name;
    this.el.weaponMode.textContent = def.auto ? 'AUTOMÁTICO' : 'SEMIAUTOMÁTICO';
    this.el.weaponClass.textContent = `${def.cls} · ${def.tag}`;
    this._cache.mode = def.mode;
    for (const w of WEAPONS) {
      const el = this.wslotEls[w.id]; const aa = player.ammo[w.id];
      el.classList.toggle('active', w.id === player.currentWeapon);
      el.classList.toggle('empty', aa.mag === 0 && aa.reserve === 0);
      const ammoEl = el.lastElementChild;
      ammoEl.textContent = `${aa.mag}`;
    }
    this._updateAmmo(player);
  }
  _updateAmmo(player) {
    const a = player.ammo[player.currentWeapon];
    const magTxt = String(a.mag), resTxt = String(a.reserve);
    if (this._cache.mag !== magTxt) { this._cache.mag = magTxt; this.el.ammoMag.textContent = magTxt; }
    if (this._cache.res !== resTxt) { this._cache.res = resTxt; this.el.ammoReserve.textContent = resTxt; }
    const low = a.mag <= Math.max(1, Math.floor(player.weapon.mag * 0.22));
    if (this._cache.low !== low) { this._cache.low = low; this.el.ammoMag.classList.toggle('low', low); }
  }
  setReloading(on) { this.el.reloadRing.classList.toggle('show', !!on); if (!on) this.el.reloadArc.style.strokeDashoffset = '113'; }

  // hitmarker
  showHitmarker(head = false, kill = false) {
    const hm = this.el.hitmarker;
    hm.classList.remove('show', 'head'); void hm.offsetWidth;
    hm.classList.add('show'); if (head || kill) hm.classList.add('head');
  }
  damageFlash(dmg, healthFrac, fromPos, player) {
    const fx = this.el.fxDamage; fx.style.opacity = String(clamp(0.35 + dmg / 60, 0.35, 0.95));
    this.damageT = 0.45;
    const v = this.el.bloodVignette; v.classList.add('on');
    clearTimeout(this._bloodTimer); this._bloodTimer = setTimeout(() => v.classList.remove('on'), 150);
    this.el.lowHealth.classList.toggle('on', healthFrac < 0.34);
    this._cache.health = null;
  }
  healFlash() { this.el.fxHeal.style.opacity = '0.9'; this.healT = 0.45; }

  // ══════════════ rádio / toasts / diálogo ══════════════
  toast(text, kind = '', dur = 2.6) {
    const t = document.createElement('div'); t.className = `toast ${kind}`; t.textContent = text;
    this.el.toasts.appendChild(t);
    while (this.el.toasts.children.length > 5) this.el.toasts.firstChild.remove();
    setTimeout(() => t.remove(), (dur + 0.8) * 1000);
  }
  radio(speaker, text, duration = 6.5) {
    if (this.radioTimer > 0.5) { this.radioQueue.push({ speaker, text, duration }); if (this.radioQueue.length > 3) this.radioQueue.shift(); return; }
    this._showRadio(speaker, text, duration);
  }
  _showRadio(speaker, text, duration) {
    this.radioFull = text; this.radioChars = 0; this.radioTimer = duration;
    this.el.radioSpeaker.textContent = speaker; this.el.radioText.textContent = '';
    this.el.radio.classList.remove('hidden');
    this.el.radio.style.animation = 'none'; void this.el.radio.offsetWidth; this.el.radio.style.animation = '';
    try { this.game.audio.radio?.(); } catch { /* noop */ }
  }
  hideRadio() { this.el.radio.classList.add('hidden'); this.radioTimer = 0; this.radioFull = ''; }

  startDialogue(lines, onDone = null) {
    this.dialogue = { lines, index: 0, onDone, chars: 0 };
    this.el.dialogue.classList.remove('hidden');
    this.el.touchUI?.classList.add('dialogue-open');
    this._showDialogueLine();
  }
  _showDialogueLine() {
    const d = this.dialogue; if (!d) return;
    const line = d.lines[d.index];
    this.el.dlgSpeaker.textContent = line.speaker;
    this.el.dlgPortrait.textContent = line.speaker === 'KAI' ? 'K' : 'E';
    this.el.dlgPortrait.classList.toggle('kai', line.speaker === 'KAI');
    this.el.dlgText.textContent = '';
    d.chars = 0;
    try { this.game.audio.radio?.(); } catch { /* noop */ }
    if (this.game.npc) this.game.npc.pulseTalk?.();
  }
  advanceDialogue() {
    const d = this.dialogue; if (!d) return;
    const line = d.lines[d.index];
    const full = line.text;
    if (d.chars < full.length) { d.chars = full.length; this.el.dlgText.textContent = full; return; }
    d.index++;
    if (d.index >= d.lines.length) {
      const cb = d.onDone; this.dialogue = null;
      this.el.dialogue.classList.add('hidden');
      this.el.touchUI?.classList.remove('dialogue-open');
      cb?.();
    } else this._showDialogueLine();
  }
  isDialogueOpen() { return !!this.dialogue; }

  // ══════════════ inventário ══════════════
  renderInventory() {
    const p = this.game.player; if (!p) return;
    const wrap = this.el.invWeapons; wrap.innerHTML = '';
    for (const w of WEAPONS) {
      const a = p.ammo[w.id];
      const card = document.createElement('button');
      card.className = 'inv-weapon' + (p.currentWeapon === w.id ? ' active' : '');
      card.dataset.id = w.id;
      card.innerHTML = `
        <div class="iw-slot">${w.slot}</div>
        <div><div class="iw-name">${w.name}</div><div class="iw-cls">${w.cls} · ${w.tag}</div></div>
        <div class="iw-ammo">${a.mag}<small> / ${a.reserve}</small></div>
        <div class="iw-stats">
          ${['DANO', 'CADÊNCIA', 'ALCANCE', 'MIRA', 'ESTABILIDADE'].map((lb, i) => `<div class="iw-stat"><span>${lb}</span><div class="iw-bar"><i style="width:${w.stats[i]}%"></i></div></div>`).join('')}
        </div>`;
      wrap.appendChild(card);
    }
    this.el.invLevel.textContent = this.game.level;
    this.el.invDmg.textContent = `+${Math.round((this.game.level - 1) * 5)}%`;
    this.el.invHp.textContent = Math.round(p.maxHealth);
    this.el.invKills.textContent = p.stats.kills;
    this.el.invHeals.textContent = p.heals;
    this.el.invAcc.textContent = p.stats.shots ? `${Math.round(100 * p.stats.hits / p.stats.shots)}%` : '—';
    this.el.invTime.textContent = formatTime(this.game.stats.time);
  }

  // ══════════════ telas de fim ══════════════
  _fillStats(el, rows) {
    el.innerHTML = rows.map(r => `<div class="stat-cell"><span>${r[0]}</span><b>${r[1]}${r[2] ? `<em>${r[2]}</em>` : ''}</b></div>`).join('');
  }
  showGameOver(rows) { this._fillStats(this.el.gameoverStats, rows); this.openOverlay('gameover'); }
  showVictory(rows) { this._fillStats(this.el.victoryStats, rows); this.openOverlay('victory'); }

  // ══════════════ atualização por quadro ══════════════
  update(dt, game) {
    const p = game.player; if (!p) return;
    // FPS (usa o delta real do quadro, não o dt limitado da simulação)
    const fpsDt = Math.max(0, game._realDt ?? dt);
    this._fpsFrames++; this._fpsAcc += fpsDt;
    if (this._fpsAcc >= 0.5) { this._fpsVal = Math.round(this._fpsFrames / this._fpsAcc); this._fpsFrames = 0; this._fpsAcc = 0; }
    if (this.settings.showFps) { this.el.fpsCounter.classList.remove('hidden'); this.el.fpsCounter.textContent = `${this._fpsVal} FPS · ${game.renderScale?.toFixed?.(2) ?? '1.00'}x`; }
    else if (!this.el.fpsCounter.classList.contains('hidden')) this.el.fpsCounter.classList.add('hidden');

    // vitais
    const hp = Math.max(0, Math.ceil(p.health)), hpPct = clamp(p.health / p.maxHealth, 0, 1) * 100;
    if (this._cache.hp !== hp) { this._cache.hp = hp; this.el.healthNum.textContent = hp; }
    if (this._cache.hpPct !== hpPct) {
      this._cache.hpPct = hpPct; this.el.healthFill.style.width = `${hpPct}%`; this.el.healthGhost.style.width = `${hpPct}%`;
    }
    this.el.staminaFill.style.width = `${clamp(p.stamina / p.maxStamina, 0, 1) * 100}%`;
    const heals = p.heals;
    if (this._cache.heals !== heals) { this._cache.heals = heals; this.el.healCount.textContent = `✚ ${heals}`; }
    this.el.lowHealth.classList.toggle('on', p.alive && hpPct < 34);

    // munição
    this._updateAmmo(p);
    // recarga
    if (p.reloading) {
      const prog = clamp(p.reloadT / p.reloadDur, 0, 1);
      this.el.reloadArc.style.strokeDashoffset = String(113 * (1 - prog));
      if (this._cache.reloadHint !== 'RECARREGANDO') { this._cache.reloadHint = 'RECARREGANDO'; this.el.reloadHint.textContent = 'RECARREGANDO…'; }
    } else if (this._cache.reloadHint !== 'R — RECARREGAR') { this._cache.reloadHint = 'R — RECARREGAR'; this.el.reloadHint.textContent = this.touchMode ? 'RECARREGAR' : 'R — RECARREGAR'; }

    // mira: gap conforme spread
    const gap = 6 + (p.bloom * 380 + (p.sprinting ? 9 : 0) + (p.grounded ? 0 : 7)) * (1 - p.adsT * 0.5) + (p.adsT > 0.6 ? 2 : 0);
    this.el.crosshair.style.setProperty('--gap', gap.toFixed(1) + 'px');
    this.el.crosshair.style.setProperty('--op', (p.adsT > 0.75 && (p.currentWeapon === 'rifle') ? 0.15 : 0.95).toString());

    // bússola / minimapa
    this.updateCompass(p, game.objectivePos);
    if (!this._mmFrame || (this._mmFrame = (this._mmFrame + 1) % 2) === 0) this.updateMinimap(game);

    // boss
    const boss = game.enemies?.boss;
    if (boss && boss.alive) {
      this.el.bossBar.classList.remove('hidden');
      const f = clamp(boss.hp / boss.maxHp, 0, 1) * 100;
      if (this._cache.bossPct !== f) { this._cache.bossPct = f; this.el.bossFill.style.width = `${f}%`; }
      this.el.bossTag.textContent = boss.enraged ? 'FÚRIA — NÃO FIQUE PERTO' : 'ABERRAÇÃO';
    } else if (!this.el.bossBar.classList.contains('hidden')) this.el.bossBar.classList.add('hidden');

    // extração
    if (game.phase === 'extractHold') {
      this.el.extractTimer.classList.remove('hidden');
      const txt = formatTime(Math.ceil(game.extractTimer));
      if (this._cache.exTimer !== txt) { this._cache.exTimer = txt; this.el.extractTime.textContent = txt; }
      this.el.extractFill.style.width = `${clamp(game.extractTimer / game.extractHoldMax, 0, 1) * 100}%`;
    } else if (!this.el.extractTimer.classList.contains('hidden')) this.el.extractTimer.classList.add('hidden');

    // rádio (máquina de escrever + fila)
    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioFull && this.radioChars < this.radioFull.length) {
        this.radioChars = Math.min(this.radioFull.length, this.radioChars + dt * 62);
        const n = Math.floor(this.radioChars);
        if (this._cache.radioN !== n) { this._cache.radioN = n; this.el.radioText.textContent = this.radioFull.slice(0, n) + (n < this.radioFull.length ? '▌' : ''); }
      }
      if (this.radioTimer <= 0) {
        this.hideRadio();
        if (this.radioQueue.length) { const q = this.radioQueue.shift(); this._showRadio(q.speaker, q.text, q.duration); }
      }
    }
    // diálogo: typewriter + avanço automático
    if (this.dialogue) {
      const d = this.dialogue, line = d.lines[d.index], full = line.text;
      if (d.chars < full.length) {
        d.chars = Math.min(full.length, d.chars + dt * 46);
        const n = Math.floor(d.chars);
        if (this._cache.dlgChars !== n || this._cache.dlgIdx !== d.index) { this._cache.dlgChars = n; this._cache.dlgIdx = d.index; this.el.dlgText.textContent = full.slice(0, n); }
      } else if (this._cache.dlgIdx !== d.index + 0.5) { this._cache.dlgIdx = d.index + 0.5; this.el.dlgText.textContent = full; }
    }

    // fx overlays
    if (this.damageT > 0) { this.damageT -= dt; if (this.damageT <= 0) this.el.fxDamage.style.opacity = '0'; }
    if (this.healT > 0) { this.healT -= dt; if (this.healT <= 0) this.el.fxHeal.style.opacity = '0'; }

    // prompt de interação / botão touch
    const prompt = game.interactPrompt;
    if (prompt) {
      this.el.interactPrompt.classList.remove('hidden');
      if (this._cache.prompt !== prompt) { this._cache.prompt = prompt; this.el.interactText.textContent = prompt; }
      this.el.touchUI.classList.add('has-interact');
    } else {
      this.el.interactPrompt.classList.add('hidden');
      this.el.touchUI.classList.remove('has-interact');
      this._cache.prompt = null;
    }
  }

  // ══════════════ objetivos / XP ══════════════
  setObjective(chapter, title, text) {
    this.el.hudChapter.textContent = chapter; this.el.hudTitle.textContent = title; this.el.objectiveText.textContent = text;
    this.el.objectiveText.style.animation = 'none'; void this.el.objectiveText.offsetWidth; this.el.objectiveText.style.animation = 'slideUp .35s ease-out';
  }
  setWaveBadge(text) { this.el.waveBadge.textContent = text; }
  setEnemyCount(n) { const t = `HOSTIS ${n}`; if (this._cache.enemyCount !== t) { this._cache.enemyCount = t; this.el.enemyCount.textContent = t; } }
  setProgress(level, xp, xpNeed, xpTotal) {
    this.el.levelNum.textContent = `NV ${level}`;
    this.el.xpFill.style.width = `${clamp(xp / xpNeed, 0, 1) * 100}%`;
    this.el.xpText.textContent = `${Math.floor(xp)} / ${xpNeed} XP`;
  }
  setText(id, text) { if (this._cache[id] !== text) { this._cache[id] = text; const el = $(id); if (el) el.textContent = text; } }
}
