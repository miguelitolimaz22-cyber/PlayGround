// ─────────────────────────────────────────────────────────────
// JOGADOR — controlador em primeira pessoa: movimento com
// aceleração/atrito, pulo, agachar, corrida com stamina, câmera
// com sway/bob/recuo/shake, armas hitscan com pellets, recarga,
// ADS, troca de armas, dano, cura e estatísticas.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { PLAYER, WEAPONS, WEAPON_BY_ID } from './config.js';
import { clamp, lerp, damp, rand, wrapAngle, smoothstep, _v1, _v2, _v3, _q1 } from './utils.js';
import { WeaponRig, getCasingLaunch } from './weapons.js';

const _origin = new THREE.Vector3(), _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3();
const _end = new THREE.Vector3(), _muzzle = new THREE.Vector3(), _casingPos = new THREE.Vector3(), _casingVel = new THREE.Vector3();
const _normal = new THREE.Vector3();
const METAL_TAGS = new Set(['car', 'bus', 'container', 'barrel', 'lamp', 'trash', 'barrier', 'kiosk', 'bus']);

export class Player {
  constructor({ camera, physics, fx, audio, world, enemies, game }) {
    this.camera = camera; this.physics = physics; this.fx = fx; this.audio = audio;
    this.world = world; this.enemies = enemies; this.game = game;

    this.position = new THREE.Vector3(0, 0, 21.5);
    this.velocity = new THREE.Vector3();
    this.yaw = 0; this.pitch = -0.02;
    this.eyeHeight = PLAYER.eyeHeight; this.eyeTarget = PLAYER.eyeHeight;
    this.radius = PLAYER.radius;

    this.maxHealth = PLAYER.maxHealth; this.health = PLAYER.maxHealth;
    this.maxStamina = PLAYER.maxStamina; this.stamina = PLAYER.maxStamina;
    this.alive = true; this.godMode = false;
    this.heals = 1; this.maxHeals = 3;
    this.grounded = true; this.crouched = false; this.sprinting = false; this.sprintT = 0;
    this.staminaDelay = 0; this.jumpHeld = false;
    this.bobT = 0; this.bobAmp = 0; this.landDip = 0; this.landVel = 0; this.stepPhase = 0;
    this.shake = 0; this.shakeSeed = Math.random() * 100;
    this.hurtInvuln = 0;

    // câmera / olhar
    this.sensitivity = 1; this.invertY = false; this.shakeEnabled = true;
    this._lookTX = 0; this._lookTY = 0; this.lookSmoothX = 0; this.lookSmoothY = 0;
    this.recoilPitch = 0; this.recoilYaw = 0;
    this.baseFov = PLAYER.fieldOfView; this.fov = this.baseFov;
    this.adsT = 0; this.sprintFov = 0;

    // armas
    this.weaponOrder = WEAPONS.map(w => w.id);
    this.ammo = {};
    for (const w of WEAPONS) this.ammo[w.id] = { mag: w.mag, reserve: w.reserveStart };
    this.currentWeapon = 'pistol'; this.weapon = WEAPON_BY_ID.pistol;
    this.weaponRig = new WeaponRig(camera);
    this.weaponRig.root.visible = false;
    this.cooldown = 0; this.reloading = false; this.reloadT = 0; this.reloadDur = 1; this.reloadStage = 0;
    this.equipT = 1; this.bloom = 0; this._firePrev = false; this._fireBuffer = 0;
    this.emptyClickCd = 0;

    this.input = { fwd: 0, strafe: 0, sprint: false, fire: false, ads: false, jumpQueued: false, touchAxisX: 0, touchAxisY: 0, usingTouch: false };
    this.lowered = false;
    this.stats = { shots: 0, hits: 0, headshots: 0, kills: 0, damageDealt: 0, damageTaken: 0, distance: 0 };
    this.knockT = 0;
    this._tmpHit = null;
  }

  reset() {
    this.position.set(0, 0, 21.5); this.velocity.set(0, 0, 0);
    this.yaw = 0; this.pitch = -0.02;
    this.eyeHeight = PLAYER.eyeHeight; this.eyeTarget = PLAYER.eyeHeight;
    this.maxHealth = PLAYER.maxHealth; this.health = this.maxHealth;
    this.stamina = this.maxStamina; this.alive = true; this.godMode = false;
    this.heals = 1; this.crouched = false; this.sprinting = false; this.sprintT = 0; this.grounded = true;
    this.bobT = 0; this.landDip = 0; this.landVel = 0; this.shake = 0; this.hurtInvuln = 0;
    this.recoilPitch = 0; this.recoilYaw = 0; this.adsT = 0; this.sprintFov = 0; this.fov = this.baseFov;
    for (const w of WEAPONS) this.ammo[w.id] = { mag: w.mag, reserve: w.reserveStart };
    this.currentWeapon = 'pistol'; this.weapon = WEAPON_BY_ID.pistol;
    this.weaponRig.setWeapon('pistol'); this.weaponRig.setReload(null); this.weaponRig.equip = 0.35;
    this.cooldown = 0; this.reloading = false; this.reloadStage = 0; this.equipT = 1; this.bloom = 0;
    this._firePrev = false; this._fireBuffer = 0; this.lowered = false;
    this.input.fwd = 0; this.input.strafe = 0; this.input.sprint = false; this.input.fire = false; this.input.ads = false;
    this.input.touchAxisX = 0; this.input.touchAxisY = 0; this.input.jumpQueued = false;
    this.stats = { shots: 0, hits: 0, headshots: 0, kills: 0, damageDealt: 0, damageTaken: 0, distance: 0 };
    this.weaponRig.root.visible = false;
  }

  setActive(v) {
    this.weaponRig.root.visible = v && this.alive;
    if (v) this.syncCamera(0);
  }
  setSensitivity(s) { this.sensitivity = s; }
  setInvert(v) { this.invertY = v; }

  addLook(dx, dy, touch = false) {
    const adsMul = lerp(1, 0.6, this.adsT);
    const k = (touch ? 0.0044 : 0.00205) * this.sensitivity * adsMul;
    this.yaw -= dx * k;
    const inv = this.invertY ? -1 : 1;
    this.pitch -= dy * k * inv;
    this.pitch = clamp(this.pitch, -1.45, 1.45);
    this._lookTX = clamp(this._lookTX + dx * (touch ? 0.035 : 0.012), -1.6, 1.6);
    this._lookTY = clamp(this._lookTY + dy * (touch ? 0.035 : 0.012), -1.6, 1.6);
  }

  queueJump() { this.input.jumpQueued = true; }
  toggleCrouch() { if (!this.alive) return; this.crouched = !this.crouched; if (this.crouched) this.sprinting = false; }
  setCrouch(v) { this.crouched = v; }
  setAds(v) { this.input.ads = v; }
  setFire(v) { this.input.fire = v; if (v) this._fireBuffer = 0.18; }
  setSprint(v) { this.input.sprint = v; }
  setMoveAxis(x, y) { this.input.touchAxisX = x; this.input.touchAxisY = y; this.input.usingTouch = true; }

  // ── troca de arma ────────────────────────────────────────
  switchWeapon(id) {
    if (!this.alive || id === this.currentWeapon || !WEAPON_BY_ID[id]) return;
    if (this.lowered) return;
    this.reloading = false; this.weaponRig.setReload(null);
    this.currentWeapon = id; this.weapon = WEAPON_BY_ID[id];
    this.equipT = 0; this.cooldown = Math.max(this.cooldown, 0.12);
    this.weaponRig.setWeapon(id); this.weaponRig.equip = 0; this.weaponRig.setReload(null);
    this.audio.equip?.();
    this.game.ui?.setWeapon?.(this);
    this.game.ui?.toast?.(`${this.weapon.name} — ${this.weapon.cls}`, 'teal', 1.4);
  }
  cycleWeapon(dir = 1) {
    const i = this.weaponOrder.indexOf(this.currentWeapon);
    const n = this.weaponOrder.length;
    this.switchWeapon(this.weaponOrder[(i + dir + n) % n]);
  }
  selectSlot(slot) {
    const w = WEAPONS.find(w => w.slot === slot);
    if (w) this.switchWeapon(w.id);
  }

  // ── recarga ──────────────────────────────────────────────
  startReload() {
    if (!this.alive || this.reloading || this.equipT < 0.75) return;
    const a = this.ammo[this.currentWeapon], def = this.weapon;
    if (a.mag >= def.mag || a.reserve <= 0) return;
    this.reloading = true; this.reloadT = 0; this.reloadDur = def.reload; this.reloadStage = 0;
    this.weaponRig.setReload(0, this.currentWeapon);
    this.audio.reload?.(def.reload);
    this.game.ui?.setReloading?.(true);
  }
  cancelReload() {
    if (!this.reloading) return;
    this.reloading = false; this.weaponRig.setReload(null);
    this.game.ui?.setReloading?.(false);
    this.reloadT = 0;
  }
  _finishReload() {
    const a = this.ammo[this.currentWeapon], def = this.weapon;
    const need = def.mag - a.mag, take = Math.min(need, a.reserve);
    a.mag += take; a.reserve -= take;
    this.reloading = false; this.weaponRig.setReload(null);
    this.game.ui?.setReloading?.(false);
    this.game.ui?.setWeapon?.(this);
  }

  // ── cura ─────────────────────────────────────────────────
  useHeal() {
    if (!this.alive || this.heals <= 0 || this.health >= this.maxHealth || this.lowered) return false;
    this.heals -= 1;
    const before = this.health;
    this.health = Math.min(this.maxHealth, this.health + 45);
    this.audio.heal?.();
    this.game.ui?.healFlash?.();
    this.game.ui?.toast?.(`Bandagem usada (+${Math.round(this.health - before)} vida)`, 'good', 2);
    this.game.ui?.setVitals?.(this);
    return true;
  }
  addHeals(n) { this.heals = Math.min(this.maxHeals, this.heals + n); }

  // ── dano ─────────────────────────────────────────────────
  takeDamage(amount, fromPos, kind = 'claw', enemy = null) {
    if (!this.alive || this.godMode) return;
    if (this.hurtInvuln > 0) return;
    let dmg = amount;
    if (kind === 'slam') dmg *= 0.9;
    dmg = Math.max(1, dmg);
    this.health -= dmg; this.stats.damageTaken += dmg;
    this.hurtInvuln = 0.12;
    this.addShake(clamp(dmg / 45, 0.25, 1));
    this.audio.hurt?.(dmg);
    this.game.ui?.damageFlash?.(dmg, this.health / this.maxHealth, fromPos, this);
    if (this.health <= 0) {
      this.health = 0; this.alive = false;
      this.reloading = false; this.weaponRig.setReload(null);
      this.weaponRig.root.visible = false;
      this.game.onPlayerDeath?.();
    }
  }

  knockback(dx, dz, up = 2) {
    this.velocity.x += dx; this.velocity.z += dz;
    this.velocity.y = Math.max(this.velocity.y, up);
    this.grounded = false;
    this.addShake(0.55);
  }

  addShake(a) { this.shake = Math.min(1.4, this.shake + a); }

  onLevelUp(level) {
    this.maxHealth = PLAYER.maxHealth + (level - 1) * 12;
    this.health = Math.min(this.maxHealth, this.health + 35);
    this.stamina = this.maxStamina;
  }
  get damageMult() { return 1 + (this.game.level - 1) * 0.05; }

  addAmmo(frac = 0.25) {
    // distribui munição entre as armas (proporcional à reserva máxima)
    for (const w of WEAPONS) {
      const a = this.ammo[w.id];
      a.reserve = Math.min(w.reserveMax, a.reserve + Math.ceil((w.reserveMax - w.reserveStart) * frac) + 2);
    }
  }

  // ── atualização principal ────────────────────────────────
  update(dt) {
    if (!this.alive) return;
    const inp = this.input;
    this.hurtInvuln = Math.max(0, this.hurtInvuln - dt);
    this.lowered = !!this.game.dialogueActive;

    // ── entrada de movimento ──
    let fwd = 0, strafe = 0;
    const kF = (this.game.keys.has('KeyW') || this.game.keys.has('ArrowUp') ? 1 : 0) - (this.game.keys.has('KeyS') || this.game.keys.has('ArrowDown') ? 1 : 0);
    const kS = (this.game.keys.has('KeyD') || this.game.keys.has('ArrowRight') ? 1 : 0) - (this.game.keys.has('KeyA') || this.game.keys.has('ArrowLeft') ? 1 : 0);
    if (this.lowered) { fwd = 0; strafe = 0; inp.fire = false; inp.sprint = false; }
    else if (inp.usingTouch && Math.hypot(inp.touchAxisX, inp.touchAxisY) > 0.05) { strafe = inp.touchAxisX; fwd = -inp.touchAxisY; }
    else { fwd = kF; strafe = kS; }
    const mag = Math.hypot(fwd, strafe);
    if (mag > 1) { fwd /= mag; strafe /= mag; }

    // ── estado de corrida / agachar ──
    const wantSprint = inp.sprint && fwd > 0.45 && !this.crouched && !inp.ads && !this.reloading && this.stamina > 0.5 && !this.lowered;
    if (wantSprint && !this.sprinting && this.stamina > 0) this.sprinting = true;
    if (!wantSprint) this.sprinting = false;
    this.sprintT = damp(this.sprintT, this.sprinting ? 1 : 0, 9, dt);

    // olhar
    this.lookSmoothX = damp(this.lookSmoothX, this._lookTX, 14, dt);
    this.lookSmoothY = damp(this.lookSmoothY, this._lookTY, 14, dt);
    this._lookTX = damp(this._lookTX, 0, 16, dt);
    this._lookTY = damp(this._lookTY, 0, 16, dt);

    // ADS
    const canAds = inp.ads && !this.reloading && !this.sprinting && !this.lowered && this.equipT > 0.6;
    this.adsT = damp(this.adsT, canAds ? 1 : 0, 15, dt);
    const adsOn = this.adsT > 0.55;

    // câmera: altura dos olhos
    this.eyeTarget = this.crouched ? PLAYER.crouchEyeHeight : PLAYER.eyeHeight;
    this.eyeHeight = damp(this.eyeHeight, this.eyeTarget, 12, dt);

    // velocidade desejada
    const weapon = this.weapon;
    const moveSlide = clamp(1 - this.adsT * 0.55, 0, 1);
    let maxSpeed = this.crouched ? PLAYER.crouchSpeed : this.sprinting ? PLAYER.sprintSpeed : (adsOn ? PLAYER.aimSpeed : PLAYER.walkSpeed);
    maxSpeed *= moveSlide;
    if (this.reloading) maxSpeed *= 0.86;
    // move axes to world
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const fx = -sy, fz = -cy, rx = cy, rz = -sy;
    let wx = fx * fwd + rx * strafe, wz = fz * fwd + rz * strafe;
    const wish = mag > 1 ? 1 : mag;
    const wishVX = wx * maxSpeed, wishVZ = wz * maxSpeed;

    // aceleração / atrito
    const accel = this.grounded ? PLAYER.accelGround : PLAYER.accelAir;
    const k = 1 - Math.exp(-accel * dt * (this.grounded ? 1 : 0.55));
    this.velocity.x += (wishVX - this.velocity.x) * (wish > 0.05 || !this.grounded ? k : 1 - Math.exp(-PLAYER.friction * 1.6 * dt));
    this.velocity.z += (wishVZ - this.velocity.z) * (wish > 0.05 || !this.grounded ? k : 1 - Math.exp(-PLAYER.friction * 1.6 * dt));

    // pulo
    if (inp.jumpQueued) {
      inp.jumpQueued = false;
      if (this.grounded && !this.lowered && this.stamina >= 4) {
        this.velocity.y = PLAYER.jumpSpeed; this.grounded = false;
        this.stamina = Math.max(0, this.stamina - PLAYER.jumpStamina); this.staminaDelay = PLAYER.staminaDelay;
        if (this.crouched) this.crouched = false;
        this.audio.jump?.();
      }
    }
    if (!this.grounded) this.velocity.y -= PLAYER.gravity * dt;

    // integra posição horizontal + colisão
    const oldX = this.position.x, oldZ = this.position.z;
    this.position.x += this.velocity.x * dt; this.position.z += this.velocity.z * dt;
    this.physics.resolveCircle(this.position, this.radius, PLAYER.stepHeight);
    // se colidiu, zera velocidade na direção bloqueada
    const realDX = this.position.x - oldX, realDZ = this.position.z - oldZ;
    if (dt > 0) {
      if (Math.abs(realDX - this.velocity.x * dt) > 0.02) this.velocity.x = realDX / dt;
      if (Math.abs(realDZ - this.velocity.z * dt) > 0.02) this.velocity.z = realDZ / dt;
    }
    this.stats.distance += Math.hypot(realDX, realDZ);

    // vertical
    this.position.y += this.velocity.y * dt;
    const ground = this.physics.groundAt(this.position.x, this.position.z);
    if (this.position.y <= ground) {
      if (!this.grounded) {
        const impact = -this.velocity.y;
        if (impact > 3.2) {
          this.audio.land?.(impact > 8);
          this.landVel -= Math.min(0.09, impact * 0.012);
          this.addShake(clamp(impact * 0.025, 0, 0.3) * (this.shakeEnabled ? 1 : 0));
        }
      }
      this.position.y = ground; this.velocity.y = 0; this.grounded = true;
    } else if (this.position.y > ground + 0.06) {
      this.grounded = false;
    } else if (this.grounded && ground > this.position.y) {
      // sobe degrau
      if (ground - this.position.y <= PLAYER.stepHeight) { this.position.y = ground; this.velocity.y = 0; }
    }

    // stamina
    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - PLAYER.sprintDrain * dt); this.staminaDelay = PLAYER.staminaDelay;
      if (this.stamina <= 0) this.sprinting = false;
    } else {
      this.staminaDelay = Math.max(0, this.staminaDelay - dt);
      if (this.staminaDelay <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + PLAYER.staminaRegen * dt);
    }

    // head bob + passos
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const moveAmt = clamp(hSpeed / PLAYER.walkSpeed, 0, 1.5);
    if (this.grounded && moveAmt > 0.1) {
      const prev = this.bobT;
      this.bobT += dt * (this.sprinting ? 12.2 : this.crouched ? 7.0 : 9.2) * clamp(hSpeed / PLAYER.walkSpeed, 0.55, 1.25);
      // passos a cada meia fase
      if (Math.floor(prev / Math.PI) !== Math.floor(this.bobT / Math.PI)) {
        this.audio.footstep?.(this.sprinting || hSpeed > 5, this.crouched);
        if (this.sprinting) this.addShake(0.03);
      }
    } else this.bobT += dt * 0.6;
    this.bobAmp = damp(this.bobAmp, this.grounded ? moveAmt : 0, 8, dt);

    // mola do dip de pouso
    this.landVel += (-this.landDip * 160 - this.landVel * 16) * dt;
    this.landDip += this.landVel * dt;

    // shake
    this.shake = Math.max(0, this.shake - dt * 2.4 * (0.6 + this.shake));
    if (!this.shakeEnabled) this.shake = 0;

    // ── armas: timers ──
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.equipT = Math.min(1, this.equipT + dt / 0.34);
    this.emptyClickCd = Math.max(0, this.emptyClickCd - dt);
    this.bloom = Math.max(0, this.bloom - dt * (this.weapon.maxBloom * 2.4));
    this._fireBuffer = Math.max(0, this._fireBuffer - dt);
    if (this.reloading) {
      this.reloadT += dt;
      const p = clamp(this.reloadT / this.reloadDur);
      this.weaponRig.setReload(p, this.currentWeapon);
      // sons de etapa
      if (this.reloadStage === 0 && p > 0.2) { this.reloadStage = 1; this.audio.shellDrop?.(); }
      if (p >= 1) this._finishReload();
    }

    // recuo (retorna suavemente)
    this.recoilPitch = damp(this.recoilPitch, 0, 9, dt);
    this.recoilYaw = damp(this.recoilYaw, 0, 9, dt);

    // ── câmera ──
    this.syncCamera(dt, hSpeed, moveAmt);

    // ── arma: viewmodel ──
    const def = this.weapon;
    this.weaponRig.update(dt, {
      ads: adsOn, sprinting: this.sprinting, crouched: this.crouched, lowered: this.lowered,
      speed: hSpeed, grounded: this.grounded, vertVel: this.velocity.y,
      lookDX: clamp(this._lookTX, -1, 1), lookDY: clamp(this._lookTY, -1, 1), strafe
    });

    // ── disparo ──
    if (!this.lowered) {
      const auto = def.auto;
      const held = inp.fire;
      const pressed = held && !this._firePrev;
      this._firePrev = held;
      const wantShot = auto ? held : (pressed || this._fireBuffer > 0);
      if (wantShot) {
        if (this._fireBuffer > 0 && !pressed && !auto) { /* buffer de clique */ }
        if (this.cooldown <= 0 && this.equipT > 0.8 && !this.reloading) {
          this._fireBuffer = 0;
          this._fire();
        } else if (pressed && !auto && this.equipT > 0.8) this._fireBuffer = 0.16; // buffer curto p/ semi
        else if (pressed && this.reloading) { /* ignora */ }
      }
      // recarga automática ao esvaziar o pente
      if (!this.reloading && this.ammo[this.currentWeapon].mag === 0 && this.ammo[this.currentWeapon].reserve > 0 && this.cooldown <= 0) {
        this.startReload();
      }
    }
  }

  syncCamera(dt, hSpeed = 0, moveAmt = 0) {
    const cam = this.camera;
    // FOV
    const adsZoom = this.weapon?.adsZoom || 1;
    const targetFov = (this.baseFov + this.sprintT * 5.5) / lerp(1, adsZoom, this.adsT);
    this.fov = dt > 0 ? damp(this.fov, targetFov, 12, dt) : targetFov;
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }

    // shake
    let shP = 0, shY = 0, shR = 0;
    if (this.shake > 0.001) {
      const t = performance.now() * 0.001;
      const a = this.shake * this.shake;
      shP = Math.sin(t * 47 + this.shakeSeed) * 0.03 * a * (1 - this.adsT * 0.4);
      shY = Math.sin(t * 39 + this.shakeSeed * 2.1) * 0.034 * a * (1 - this.adsT * 0.4);
      shR = Math.sin(t * 31 + this.shakeSeed * 0.7) * 0.035 * a;
    }
    // bob
    const adsMul = 1 - this.adsT * 0.78;
    const bobY = Math.sin(this.bobT * 2) * 0.028 * this.bobAmp * adsMul;
    const bobX = Math.cos(this.bobT) * 0.022 * this.bobAmp * adsMul;
    const roll = -this.input.strafe * 0.014 * (1 - this.adsT * 0.7) + Math.sin(this.bobT) * 0.006 * this.bobAmp * adsMul + shR;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);

    cam.position.set(
      this.position.x + cy * bobX + shY,
      this.position.y + this.eyeHeight + this.landDip + bobY + shP,
      this.position.z - sy * bobX
    );
    cam.rotation.order = 'YXZ';
    cam.rotation.set(clamp(this.pitch + this.recoilPitch, -1.5, 1.5), this.yaw + this.recoilYaw, roll);
    cam.updateMatrixWorld(true);
  }

  _fire() {
    const def = this.weapon, a = this.ammo[this.currentWeapon];
    if (a.mag <= 0) {
      if (this.emptyClickCd <= 0) { this.audio.dryFire?.(); this.emptyClickCd = 0.28; }
      return;
    }
    a.mag -= 1;
    this.cooldown = 1 / def.rate;
    this.stats.shots += def.pellets;

    const cam = this.camera;
    cam.getWorldPosition(_origin);
    _dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    _up.set(0, 1, 0).applyQuaternion(cam.quaternion);

    // dispersão
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const moveFactor = clamp(hSpeed / PLAYER.walkSpeed, 0, 1.4);
    const baseSpread = lerp(def.spreadHip, def.spreadAds, this.adsT) + def.moveSpread * moveFactor * (1 - this.adsT * 0.5) + this.bloom + (this.grounded ? 0 : 0.025) + (this.crouched ? -0.004 : 0);
    const spread = Math.max(0.0008, baseSpread);

    // boca do cano (para tracer / flash)
    this.weaponRig.muzzleWorldPos(_muzzle);
    this.weaponRig.fire(clamp(def.kick * 1.6, 0, 1));
    this.fx.spawnFlash(_muzzle, 0xffb060, def.id === 'shotgun' ? 16 : 11, 0.06);
    this.fx.muzzleSmoke(_muzzle, _dir);
    const casingChance = def.id === 'shotgun' ? 1 : 1;
    getCasingLaunch(cam, _casingPos, _casingVel);
    this.fx.casing(_casingPos, _casingVel);
    this.audio.shot(def.sound);
    this.audio.shellDrop?.();
    this.audio.hitmarker?.(false) === undefined; // no-op (mantém API)
    // recuo
    this.recoilPitch += def.recoilPitch * rand(0.82, 1.18) * lerp(1, 0.72, this.adsT);
    this.recoilYaw += rand(-1, 1) * def.recoilYaw * lerp(1, 0.7, this.adsT);
    this.bloom = Math.min(def.maxBloom, this.bloom + def.bloom);
    this.addShake(def.shake * (this.shakeEnabled ? 1 : 0));

    let anyHit = false, anyHead = false, anyKill = false, killHead = false;
    const tracers = def.pellets > 1 ? 3 : 1;
    let lastEnd = null;

    for (let p = 0; p < def.pellets; p++) {
      // direção do pellet (disco aleatório)
      const ang = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * spread;
      const ox = Math.cos(ang) * rad, oy = Math.sin(ang) * rad;
      const dx = _dir.x + _right.x * ox + _up.x * oy;
      const dy = _dir.y + _right.y * ox + _up.y * oy;
      const dz = _dir.z + _right.z * ox + _up.z * oy;
      _v3.set(dx, dy, dz).normalize();
      _end.copy(_origin).addScaledVector(_v3, def.range);

      let wallDist = def.range, wall = null;
      const wallHit = this.physics.raycast(_origin, _v3, def.range, { groundY: 0 });
      if (wallHit) { wallDist = wallHit.distance; wall = wallHit; }
      const enemyHit = this.enemies.raycast(_origin, _v3, wallDist);
      let hitPoint = _end;

      if (enemyHit) {
        hitPoint = enemyHit.point;
        // queda de dano
        let fall = 1;
        if (enemyHit.t > def.falloffStart) fall = lerp(1, def.minMult, clamp((enemyHit.t - def.falloffStart) / Math.max(0.01, def.falloffEnd - def.falloffStart)));
        const isHead = enemyHit.kind === 'head';
        let mult = enemyHit.mult * fall * this.damageMult;
        if (isHead) mult *= def.headMult / 2.2;
        const res = enemyHit.enemy.takeDamage(def.damage, hitPoint, _v3, mult, isHead, { weapon: def.id, heavy: def.id === 'shotgun' || def.id === 'rifle' });
        this.stats.hits += 1; this.stats.damageDealt += res.damage;
        if (res.headshot) this.stats.headshots += 1;
        anyHit = true; if (isHead) anyHead = true;
        if (res.killed) { anyKill = true; if (isHead) killHead = true; }
        this.fx.sparksBurst?.(hitPoint, 3);
        if (p < tracers) this.fx.tracer(_muzzle, hitPoint, [3.1, 2.1, 0.9]);
      } else if (wall) {
        hitPoint = wall.point;
        const kind = METAL_TAGS.has(wall.tag) ? 'metal' : 'concrete';
        this.fx.worldImpact(wall.point, wall.normal, kind);
        if (p < tracers) this.fx.tracer(_muzzle, wall.point, [3.1, 2.1, 0.9]);
      } else if (p < tracers) {
        this.fx.tracer(_muzzle, _end, [2.4, 1.6, 0.7]);
      }
      lastEnd = hitPoint;
    }

    if (anyHit) {
      this.audio.hitmarker?.(anyHead);
      this.game.ui?.showHitmarker?.(anyHead, anyKill);
    }
    if (anyKill) this.game.ui?.showHitmarker?.(killHead, true);
    this.game.ui?.setWeapon?.(this, true);
    this.game.onPlayerShot?.(anyKill, anyHead);
    // luz do tiro ilumina a cena brevemente
    this.fx.spawnFlash(_origin.clone().addScaledVector(_dir, 0.8), 0xffa050, def.id === 'shotgun' ? 22 : 14, 0.07);
  }
}
