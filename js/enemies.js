// ─────────────────────────────────────────────────────────────
// INIMIGOS — infectados com rigs proceduralmente animados (skinning,
// blendshapes, foot IK, look-at), FSM de IA, chefe com fases,
// pooling, hit spheres para tiros, separação e drops.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { createRig, LOOK_PRESETS, EXPRESSION_PRESETS, getRigHitSpheres } from './rig.js';
import { createAnimationLayer } from './animation.js';
import { FootIK, applyLookAt } from './ik.js';
import { ZOMBIE_TYPES } from './config.js';
import { clamp, rand, TAU, wrapAngle, dampAngle, _v1 } from './utils.js';

const _v = new THREE.Vector3(), _dir = new THREE.Vector3(), _point = new THREE.Vector3();
const CORPSE_TIME = { walker: 5.5, runner: 5.0, brute: 7.0, boss: 14.0 };

export class Enemy {
  constructor(manager, type = 'walker') {
    this.mgr = manager;
    this.type = type; this.def = ZOMBIE_TYPES[type]; this.isBoss = type === 'boss'; this.headMult = this.def.headMult ?? 1;
    this.rig = null; this.layer = null; this.footIK = null;
    this.spheres = [];
    this.state = 'inactive';
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.hp = 0; this.maxHp = 0;
    this.alive = false;
    this.cooldown = 0; this.attackTimer = 0; this.attackHit = false; this.attackKind = null; this.attackClip = null;
    this.staggerTimer = 0; this.stuckT = 0; this.strafeDir = 1; this.strafeT = 0;
    this.growlT = rand(1, 5);
    this.deathTimer = 0; this.flash = 0; this.enraged = false;
    this.slamCd = 0; this.chargeCd = 0; this.chargeTime = 0; this.chargeHit = false; this.swingCd = 0;
    this.lastHitHead = false;
    this.rig = createRig(LOOK_PRESETS[this.def.look] || LOOK_PRESETS.walker);
    this.layer = createAnimationLayer(this.rig.group, 'full', { fade: 0.2 });
    this.footIK = new FootIK(this.rig, (x, z) => manager.physics.groundAt(x, z), { weight: 0.8 });
    this.rig.group.visible = false;
    manager.scene.add(this.rig.group);
  }

  configure(type) {
    if (this.type === type) return;
    this.type = type;
    this.def = ZOMBIE_TYPES[type];
    this.isBoss = type === 'boss';
    this.headMult = this.def.headMult ?? 1;
  }

  spawn(x, z, type, opts = {}) {
    this.configure(type);
    const def = this.def;
    this.maxHp = Math.round(def.hp * (opts.hpScale || 1));
    this.hp = this.maxHp;
    this.pos.set(x, this.mgr.physics.groundAt(x, z), z);
    this.yaw = opts.yaw ?? rand(-Math.PI, Math.PI);
    this.alive = true; this.state = opts.state || 'chase'; this.deathTimer = 0; this.flash = 0;
    this.cooldown = rand(0.2, 0.9); this.attackTimer = 0; this.attackHit = false; this.attackKind = null;
    this.staggerTimer = 0; this.stuckT = 0; this.strafeT = 0; this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.growlT = rand(1.5, 5); this.enraged = false;
    this.slamCd = 2.4; this.chargeCd = 4.5; this.chargeTime = 0; this.chargeHit = false; this.swingCd = 0;
    this.speedMul = opts.speedMul || 1;
    const rig = this.rig;
    rig.group.visible = true;
    rig.group.position.copy(this.pos);
    rig.group.rotation.set(0, this.yaw, 0);
    rig.material.emissive.setHex(0x000000); rig.material.emissiveIntensity = 0;
    rig.express(this.isBoss ? EXPRESSION_PRESETS.zombieChase : (opts.expression || EXPRESSION_PRESETS.zombie));
    this._resetAnim();
    if (this.isBoss) {
      rig.express(EXPRESSION_PRESETS.shout);
      this.state = 'intro'; this.introTimer = 0;
      this.layer.playOneShot('boss_roar', { fadeIn: 0.1, dimBase: false, onDone: () => { if (this.alive && this.state === 'intro') { this.state = 'chase'; this.layer.play('boss_walk', 0.25); } } });
      this.mgr.audio.bossRoar?.();
      this.mgr.fx?.ring(this.pos, 0xff5a30, 1, 9, 0.9);
    } else {
      if (opts.scream && Math.random() < 0.35) {
        this.layer.playOneShot('z_scream', { fadeIn: 0.08, dimBase: false });
        this.state = 'spawn'; this.introTimer = 0;
      } else {
        this.layer.play(this.state === 'idle' ? 'z_idle' : 'z_walk', 0.2);
      }
    }
    this.mgr.scene.updateMatrixWorld(true);
    return this;
  }

  _resetAnim() {
    const l = this.layer;
    l.mixer.stopAllAction();
    l.actions.clear(); l.additives.clear();
    l.current = null; l.currentName = null; l.oneShot = null; l.oneShotName = null; l.oneShotCallback = null; l.blend = null;
  }

  _setLoop(name, fade = 0.25, timeScale = 1) {
    if (this.layer.currentName === name && !this.layer.oneShot) { if (this.layer.current) this.layer.current.timeScale = timeScale; return; }
    this.layer.play(name, fade, { timeScale });
  }

  // ── dano ─────────────────────────────────────────────────
  takeDamage(amount, point, dir, mult = 1, isHead = false, info = {}) {
    if (!this.alive) return { killed: false, damage: 0 };
    const def = this.def;
    let dmg = amount * mult;
    if (isHead) dmg *= (def.headMult ?? 1);
    dmg = Math.max(1, dmg);
    this.hp -= dmg;
    this.flash = 1;
    this.lastHitHead = isHead;
    this.lastHit = { x: point.x, y: point.y, z: point.z };
    // sangue e faíscas de impacto
    const fx = this.mgr.fx;
    if (fx) {
      fx.bloodBurst(point, dir, isHead ? 1.25 : 0.9, isHead, true);
      if (this.type === 'brute' || this.isBoss) fx.sparksBurst?.(point, 5);
    }
    const dist = this.mgr.player ? this.pos.distanceTo(this.mgr.player.position) : 10;
    this.mgr.audio.fleshHit?.(isHead);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(dir, isHead, info);
      return { killed: true, damage: dmg, headshot: isHead };
    }
    // stagger
    const resist = def.staggerResist || 0;
    if (this.state !== 'attack' && this.state !== 'charge' && this.state !== 'intro') {
      const heavy = info.heavy || isHead || dmg > 45;
      if (heavy && Math.random() > resist) {
        this._stagger(0.38 + Math.min(0.3, dmg / 220));
      } else if (this.isBoss && this.hp / this.maxHp < 0.5 && !this.enraged) {
        this.enrage();
      }
    }
    if (this.isBoss && !this.enraged && this.hp / this.maxHp < 0.5) this.enrage();
    return { killed: false, damage: dmg, headshot: isHead };
  }

  enrage() {
    this.enraged = true;
    this.mgr.audio.bossRoar?.();
    this.mgr.fx?.ring(this.pos, 0xff3a18, 1, 10, 0.8);
    this.rig.express(EXPRESSION_PRESETS.shout);
    this.mgr.game?.onBossEnrage?.();
  }

  _stagger(t) {
    this.state = 'stagger'; this.staggerTimer = t;
    this.layer.cancelOneShot?.(0.06);
    this.layer.playOneShot('z_hit', { fadeIn: 0.05, dimBase: false, onDone: () => { if (this.alive && this.state === 'stagger') { this.state = 'chase'; } } });
  }

  die(dir, isHead, info = {}) {
    this.alive = false;
    this.state = 'dead'; this.deathTimer = 0;
    const fx = this.mgr.fx;
    if (fx) {
      if (isHead) {
        fx.bloodBurst(_v.set(this.pos.x, this.pos.y + 1.55 * this.rig.scale, this.pos.z), dir || _v, 2.2, true, true);
        fx.bloodBurst(pointOr(this.lastHit, this.pos), dir || _v, 1.6, true, false);
      } else {
        fx.bloodBurst(pointOr(this.lastHit, this.pos), dir || _v, 1.4, false, true);
      }
    }
    this.mgr.audio.zombieDeath?.(this.type, 0);
    this.rig.express(EXPRESSION_PRESETS.death);
    this.layer.cancelOneShot?.(0.05);
    const clip = this.isBoss ? 'boss_death' : 'z_death';
    this.layer.playOneShot(clip, { fadeIn: 0.08, dimBase: false, fadeOut: 0.3 });
    // empurra o corpo na direção do tiro
    this.fallDir = dir ? new THREE.Vector3(dir.x, 0, dir.z).normalize() : new THREE.Vector3(0, 0, 1);
    this.mgr.onEnemyKilled(this, isHead, info);
  }

  // ── atualização ──────────────────────────────────────────
  update(dt, player) {
    if (this.state === 'inactive') return;
    const def = this.def, rig = this.rig, layer = this.layer, phys = this.mgr.physics;
    const px = player.position.x, pz = player.position.z, py = player.position.y;
    const dx = px - this.pos.x, dz = pz - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const dy = py - this.pos.y;

    if (this.state === 'dead') {
      this.deathTimer += dt;
      layer.update(dt);
      rig.updateFace(dt, 4);
      if (this.deathTimer > CORPSE_TIME[this.type] - 0.7) {
        const k = clamp((this.deathTimer - (CORPSE_TIME[this.type] - 0.7)) / 0.7);
        rig.group.position.y = this.pos.y - k * 0.85;
      }
      rig.group.updateMatrixWorld(true);
      if (this.deathTimer > CORPSE_TIME[this.type]) this.mgr.release(this);
      return;
    }

    // temporizadores
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.slamCd = Math.max(0, this.slamCd - dt);
    this.chargeCd = Math.max(0, this.chargeCd - dt);
    this.swingCd = Math.max(0, this.swingCd - dt);
    this.growlT -= dt;
    if (this.growlT <= 0) {
      this.growlT = rand(3.2, 7.5) + (this.isBoss ? 0 : 1.5);
      if (dist < 28) this.mgr.audio.zombieGrowl?.(this.type, dist, rand(-0.6, 0.6));
    }
    if (this.flash > 0.01) {
      this.flash = Math.max(0, this.flash - dt * 4.5);
      rig.material.emissive.setRGB(1, 0.3, 0.12);
      rig.material.emissiveIntensity = this.flash * 0.9;
    }

    const speedBase = (def.speed) * this.speedMul * (this.enraged ? 1.22 : 1);
    const speedRun = (def.runSpeed) * this.speedMul * (this.enraged ? 1.2 : 1);
    let moveSpeed = 0, faceTarget = true, turn = def.turnRate;

    // olhar na direção do player
    const wantYaw = Math.atan2(dx, dz);
    const angDiff = wrapAngle(wantYaw - this.yaw);

    switch (this.state) {
      case 'intro': {
        this.introTimer += dt;
        turn = 1.5;
        if (this.introTimer > 1.7) { this.state = 'chase'; }
        break;
      }
      case 'spawn': {
        this.introTimer += dt;
        if (this.introTimer > 0.8) { this.state = 'chase'; }
        break;
      }
      case 'idle': {
        // modo menu / vitrine: vagueia devagar
        moveSpeed = 0.55;
        this.cooldown -= 0;
        if (Math.random() < dt * 0.15) this.ambientTarget = rand(-1, 1);
        this.yaw = wrapAngle(this.yaw + Math.sin(this.mgr.time * 0.3 + this.pos.x) * 0.25 * dt);
        if (dist < 22 && Math.random() < dt * 0.04) { this.state = 'chase'; }
        break;
      }
      case 'chase': {
        if (this.isBoss) {
          // chefe: investida, golpe de cutelo ou impacto sísmico
          if (dist > 9.5 && this.chargeCd <= 0) {
            this.state = 'charge'; this.chargeTime = 0; this.chargeHit = false;
            this.layer.cancelOneShot?.(0.1);
            this._setLoop('boss_charge', 0.16, 1.25);
            this.mgr.audio.zombieAttack?.('brute', 0);
            break;
          }
          if (dist < 4.4 && this.cooldown <= 0) { this._startAttack(dist < 3.2 ? 'boss_swipe' : (this.slamCd <= 0 ? 'boss_slam' : 'boss_swipe')); break; }
          if (dist >= 4.4 && dist < 8.5 && this.slamCd <= 0 && this.cooldown <= 0) { this._startAttack('boss_slam'); break; }
          moveSpeed = dist < 3.2 ? 0 : (dist < 7 ? speedBase * 1.12 : speedRun);
          turn = def.turnRate + (this.enraged ? 0.8 : 0);
        } else {
          if (dist <= def.range + 0.25 && this.cooldown <= 0 && Math.abs(angDiff) < 1.0) { this._startAttack('z_attack'); break; }
          moveSpeed = dist < 7.5 ? speedRun : speedBase;
          if (dist < def.range * 0.72) moveSpeed = 0;
          // corredores dão pequenos saltos laterais
          if (this.type === 'runner' && dist < 9) moveSpeed *= 1.04;
        }
        break;
      }
      case 'attack': {
        faceTarget = false; turn = 1.6;
        this.attackTimer += dt;
        if (!this.attackHit && this.attackTimer >= this.attackHitTime) {
          this.attackHit = true;
          this._resolveAttack(player, dist, angDiff);
        }
        if (this.attackTimer >= this.attackDuration - 0.08) {
          this.state = 'chase'; this.cooldown = def.attackCooldown * rand(0.85, 1.15) * (this.enraged ? 0.74 : 1);
          if (this.attackClip === 'boss_slam') this.cooldown += 0.5;
        }
        break;
      }
      case 'charge': {
        faceTarget = false;
        this.chargeTime += dt;
        turn = 2.2;
        // trava a direção no início (leve correção)
        this.yaw = dampAngle(this.yaw, wantYaw, 2.6, dt);
        moveSpeed = speedRun * 1.28;
        if (!this.chargeHit && dist < 2.5 && Math.abs(angDiff) < 0.9) {
          this.chargeHit = true;
          this._hitPlayer(player, def.damage * 0.8, 'charge');
          this.mgr.fx?.ring(this.pos, 0xff7a40, 0.6, 4, 0.4);
          this.chargeTime = Math.max(this.chargeTime, 0.95);
        }
        if (this.chargeTime > 1.35) {
          this.state = 'chase'; this.chargeCd = this.enraged ? 4.2 : 6.2; this.cooldown = 0.5; this.slamCd = Math.max(0, this.slamCd);
          this._setLoop('boss_walk', 0.25);
        }
        break;
      }
      case 'stagger': {
        faceTarget = false;
        this.staggerTimer -= dt;
        if (this.staggerTimer <= 0) { this.state = 'chase'; }
        break;
      }
    }

    if (faceTarget && (moveSpeed > 0 || this.state === 'chase' || this.state === 'intro' || this.state === 'spawn')) {
      this.yaw = dampAngle(this.yaw, wantYaw, turn, dt);
    }

    // animação de locomoção
    if (this.state === 'chase' || this.state === 'spawn' || this.state === 'intro') {
      if (this.isBoss) {
        if (this.state === 'chase') this._setLoop(moveSpeed > 0.2 ? 'boss_walk' : 'boss_idle', 0.28, moveSpeed > 0.2 ? clamp(moveSpeed / 2.6, 0.65, 1.5) : 1);
      } else if (this.state === 'chase' || (this.state === 'idle')) {
        const chaseClip = this.state === 'idle' ? 'z_idle' : (this.type === 'runner' ? 'z_chase' : (moveSpeed > 2.6 ? 'z_chase' : 'z_walk'));
        this._setLoop(chaseClip, 0.28, clamp(moveSpeed / (this.type === 'runner' ? 3.6 : 1.45), 0.55, 1.65));
      }
    }

    // movimento + colisão
    if (moveSpeed > 0.01 && this.state !== 'stagger' && this.state !== 'intro' && this.state !== 'spawn') {
      let mx = Math.sin(this.yaw), mz = Math.cos(this.yaw);
      // desvio quando preso em obstáculo
      if (this.strafeT > 0) {
        this.strafeT -= dt;
        const sx = Math.cos(this.yaw) * this.strafeDir, sz = -Math.sin(this.yaw) * this.strafeDir;
        mx = mx * 0.35 + sx * 0.95; mz = mz * 0.35 + sz * 0.95;
        const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
      }
      const ox = this.pos.x, oz = this.pos.z;
      this.pos.x += mx * moveSpeed * dt; this.pos.z += mz * moveSpeed * dt;
      phys.resolveCircle(this.pos, def.radius, 0.36);
      const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz);
      if (moved < moveSpeed * dt * 0.35) {
        this.stuckT += dt;
        if (this.stuckT > 0.35 && this.strafeT <= 0) { this.stuckT = 0; this.strafeT = rand(0.5, 0.9); this.strafeDir = Math.random() < 0.5 ? 1 : -1; }
      } else this.stuckT = Math.max(0, this.stuckT - dt * 0.5);
    }
    this.pos.y = phys.groundAt(this.pos.x, this.pos.z);

    rig.group.position.copy(this.pos);
    rig.group.rotation.y = this.yaw;

    // animação: camada + blendshapes
    layer.update(dt);
    rig.updateFace(dt, this.state === 'attack' ? 10 : 5);

    // look-at no player
    const lk = clamp(1 - dist / 26, 0, 1) * (this.state === 'chase' || this.state === 'attack' ? 1 : 0);
    if (lk > 0.02 && !this.isBoss) {
      _v.set(player.camera.position.x, player.camera.position.y - 0.1, player.camera.position.z);
      applyLookAt(rig, _v, { weight: lk * 0.55, yawLimit: 0.7, pitchLimit: 0.45 });
    }

    // IK de pés
    if (dist < 34) {
      this.footIK.update(dt, 0.72, true);
    }
    rig.group.updateMatrixWorld(true);
  }

  _startAttack(clip) {
    const layer = this.layer, isBoss = this.isBoss;
    this.state = 'attack'; this.attackTimer = 0; this.attackHit = false; this.attackClip = clip;
    if (clip === 'z_attack') {
      const useB = Math.random() < 0.5;
      this.attackKind = useB ? 'z_attack_b' : 'z_attack';
      this.attackDuration = 0.95; this.attackHitTime = 0.42;
      layer.playOneShot(this.attackKind, { fadeIn: 0.08, dimBase: false, fadeOut: 0.15 });
      this.mgr.audio.zombieAttack?.(this.type, 0);
    } else if (clip === 'boss_swipe') {
      this.attackKind = 'swipe'; this.attackDuration = 1.15; this.attackHitTime = 0.52;
      layer.playOneShot('boss_swipe', { fadeIn: 0.08, dimBase: false, fadeOut: 0.18 });
      this.mgr.audio.zombieAttack?.('brute', 0);
    } else {
      this.attackKind = 'slam'; this.attackDuration = 2.85; this.attackHitTime = 1.68;
      this.slamCd = this.enraged ? 4.6 : 6.2;
      layer.playOneShot('boss_slam', { fadeIn: 0.1, dimBase: false, fadeOut: 0.2 });
      this.mgr.audio.bossRoar?.();
      this.mgr.game?.onBossSlamWindup?.(this);
    }
    this.rig.express(EXPRESSION_PRESETS.shout);
  }

  _resolveAttack(player, dist, angDiff) {
    const def = this.def;
    if (!player.alive) return;
    if (this.attackKind === 'slam') {
      // impacto em área à frente do chefe
      const ix = this.pos.x + Math.sin(this.yaw) * 2.3, iz = this.pos.z + Math.cos(this.yaw) * 2.3;
      const fx = this.mgr.fx;
      fx?.ring({ x: ix, y: this.pos.y, z: iz }, 0xff6a30, 0.7, 6.6, 0.7);
      fx?.ring({ x: ix, y: this.pos.y, z: iz }, 0xffd08a, 0.4, 4.6, 0.45);
      fx?.shockwave?.(ix, this.pos.y, iz, 4.6);
      this.mgr.audio.bossSlam?.(dist);
      this.mgr.game?.onBossSlam?.(ix, iz);
      const pdx = player.position.x - ix, pdz = player.position.z - iz;
      const pd = Math.hypot(pdx, pdz);
      if (pd < 5.0 && Math.abs(player.position.y - this.pos.y) < 2.4) {
        const falloff = clamp(1 - pd / 6.2, 0.45, 1);
        this._hitPlayer(player, def.damage * falloff, 'slam');
        // empurrão
        player.knockback?.(pdx / (pd || 1) * 8.5, pdz / (pd || 1) * 8.5, 4.2);
      }
    } else if (this.attackKind === 'swipe') {
      this.mgr.audio.zombieAttack?.('brute', 0);
      this.mgr.fx?.embersBurst?.({ x: this.pos.x + Math.sin(this.yaw) * 1.6, y: this.pos.y + 1.3, z: this.pos.z + Math.cos(this.yaw) * 1.6 }, 14, [2.2, 0.7, 0.25]);
      if (dist < def.range + 0.5 && Math.abs(angDiff) < 1.15) {
        this._hitPlayer(player, def.damage, 'swipe');
        player.knockback?.(Math.sin(this.yaw) * 5.5, Math.cos(this.yaw) * 5.5, 2.2);
      }
    } else {
      if (dist <= def.range + 0.65 && Math.abs(angDiff) < 1.1) this._hitPlayer(player, def.damage, 'claw');
    }
  }

  _hitPlayer(player, dmg, kind) {
    const d = clamp(1 - this.pos.distanceTo(player.position) / 40, 0.35, 1);
    player.takeDamage?.(dmg, { x: this.pos.x, y: this.pos.y + 1.2 * this.rig.scale, z: this.pos.z }, kind, this);
  }
}

function pointOr(p, fallback) {
  if (p && Number.isFinite(p.x)) { _point.set(p.x, p.y, p.z); return _point; }
  _point.set(fallback.x, fallback.y + 1.2, fallback.z); return _point;
}

// ═════════════════════════════════════════════════════════════
export class EnemyManager {
  constructor({ scene, physics, fx, audio, game }) {
    this.scene = scene; this.physics = physics; this.fx = fx; this.audio = audio; this.game = game;
    this.player = null;
    this.pools = { walker: [], runner: [], brute: [], boss: [] };
    this.active = [];
    this.boss = null;
    this.time = 0;
    this._growlTimer = 2.5;
    this._tmpSpheres = [];
    this.onKilled = null;      // (enemy, headshot, info) => void
  }

  prewarm(counts = { walker: 8, runner: 4, brute: 1, boss: 1 }) {
    for (const k in counts) for (let i = 0; i < counts[k]; i++) {
      const e = new Enemy(this, k); e.rig.group.visible = false; this.pools[k].push(e);
    }
  }

  spawn(type, x, z, opts = {}) {
    let e = this.pools[type]?.pop();
    if (!e) { e = new Enemy(this, type); }
    e.spawn(x, z, type, opts);
    this.active.push(e);
    if (type === 'boss') this.boss = e;
    return e;
  }

  // Ponto único de notificação de abate: repassa ao diretor do jogo e a
  // qualquer ouvinte externo registrado em onKilled.
  onEnemyKilled(enemy, headshot = false, info = {}) {
    try { this.onKilled?.(enemy, headshot, info); } catch (err) { console.error(err); }
    try { this.game?.onEnemyKilled?.(enemy, headshot, info); } catch (err) { console.error(err); }
  }

  release(e) {
    e.state = 'inactive'; e.alive = false; e.rig.group.visible = false;
    const i = this.active.indexOf(e); if (i >= 0) this.active.splice(i, 1);
    if (this.boss === e) this.boss = null;
    if (this.pools[e.type]) this.pools[e.type].push(e);
  }

  clearAll() {
    for (let i = this.active.length - 1; i >= 0; i--) this.release(this.active[i]);
    this.boss = null;
  }

  get aliveCount() { let n = 0; for (const e of this.active) if (e.alive) n++; return n; }

  // Raycast contra hit spheres (cabeça, tronco, membros)
  raycast(origin, dir, maxDist = 100) {
    let best = null, bestT = maxDist;
    for (const e of this.active) {
      if (!e.alive) continue;
      // descarte rápido: distância ao plano do raio
      const dx = e.pos.x - origin.x, dz = e.pos.z - origin.z;
      const along = dx * dir.x + dz * dir.z;
      if (along < -1.5 || along > maxDist + 2) continue;
      e.rig.group.updateMatrixWorld(true);
      const spheres = getRigHitSpheres(e.rig, this._tmpSpheres);
      for (let i = 0; i < spheres.length; i++) {
        const s = spheres[i];
        const t = raySphereHit(origin, dir, s.center, s.radius);
        if (t > 0 && t < bestT) {
          bestT = t; best = { enemy: e, t, kind: s.kind, mult: s.mult, sphere: s };
        }
      }
    }
    if (!best) return null;
    best.point = new THREE.Vector3().copy(origin).addScaledVector(dir, best.t);
    return best;
  }

  resolveSeparation() {
    const list = this.active;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]; if (!b.alive) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const min = (a.def.radius + b.def.radius) * 0.92;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2), push = (min - d) * 0.5;
          const nx = dx / d, nz = dz / d;
          const wa = b.isBoss ? 0 : 1, wb = a.isBoss ? 0 : 1;
          const wa2 = a.isBoss ? 0 : (b.isBoss ? 2 : 1), wb2 = b.isBoss ? 0 : (a.isBoss ? 2 : 1);
          if (!a.isBoss) { a.pos.x -= nx * push * wa; a.pos.z -= nz * push * wa; }
          if (!b.isBoss) { b.pos.x += nx * push * (a.isBoss ? 2 : 1); b.pos.z += nz * push * (a.isBoss ? 2 : 1); }
        }
      }
    }
  }

  update(dt, player) {
    this.time += dt;
    this.player = player;
    for (let i = 0; i < this.active.length; i++) this.active[i].update(dt, player);
    this.resolveSeparation();
    // fecha posições após separação
    for (const e of this.active) {
      if (e.state === 'inactive' || e.state === 'dead' || e.state === 'attack' || e.state === 'stagger' || e.state === 'charge') continue;
      if (!e.alive) continue;
    }
  }
}

// Interseção raio × esfera
function raySphereHit(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const s = Math.sqrt(disc);
  const t = -b - s;
  if (t > 0) return t;
  const t2 = -b + s;
  if (t2 > 0) return 0.05;
  return -1;
}

// ═════════════════════════════════════════════════════════════
// PICKUPS — munição e bandagens deixadas pelos infectados
// ═════════════════════════════════════════════════════════════
export class PickupManager {
  constructor(scene, physics) {
    this.scene = scene; this.physics = physics; this.items = [];
    const boxGeo = new THREE.BoxGeometry(0.34, 0.22, 0.24);
    const medMat = new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.6, emissive: 0x55ff99, emissiveIntensity: 0.35 });
    const ammoMat = new THREE.MeshStandardMaterial({ color: 0x9a7a3c, roughness: 0.55, metalness: 0.5, emissive: 0xffa030, emissiveIntensity: 0.35 });
    this.mats = { medkit: medMat, ammo: ammoMat };
    this.boxGeo = boxGeo;
    this.crossGeo = new THREE.BoxGeometry(0.2, 0.06, 0.25);
    this.beamGeo = new THREE.CylinderGeometry(0.12, 0.4, 2.6, 10, 1, true);
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(boxGeo, medMat); body.position.y = 0.22; g.add(body);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.255), new THREE.MeshBasicMaterial({ color: 0x2fbf6a, toneMapped: false })); crossH.position.y = 0.22; g.add(crossH);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.2, 0.257), new THREE.MeshBasicMaterial({ color: 0x2fbf6a, toneMapped: false })); crossV.position.y = 0.22; g.add(crossV);
      const beamMat = new THREE.MeshBasicMaterial({ color: 0x8effc0, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const beam = new THREE.Mesh(this.beamGeo, beamMat); beam.position.y = 1.3; g.add(beam);
      g.visible = false; scene.add(g);
      this.items.push({ group: g, body, crossH, crossV, beam, type: 'medkit', active: false, t: 0, life: 0, baseY: 0, amount: 0 });
    }
  }

  spawn(type, x, z, amount = 1) {
    let it = this.items.find(i => !i.active);
    if (!it) { const old = this.items.reduce((a, b) => a.life < b.life ? a : b); it = old; }
    it.active = true; it.type = type; it.t = 0; it.life = 32; it.amount = amount;
    it.baseY = this.physics.groundAt(x, z);
    it.group.position.set(x, it.baseY, z);
    const isMed = type === 'medkit';
    it.body.material = isMed ? this.mats.medkit : this.mats.ammo;
    it.crossH.visible = isMed; it.crossV.visible = isMed;
    if (!isMed) {
      // munição: caixa + dois "cartuchos" brilhantes
      it.body.scale.set(1.15, 0.8, 0.85);
    } else it.body.scale.set(1, 1, 1);
    it.beam.material.color.setHex(isMed ? 0x8effc0 : 0xffb060);
    it.group.visible = true;
    return it;
  }

  update(dt, playerPos, onCollect) {
    for (const it of this.items) {
      if (!it.active) continue;
      it.t += dt; it.life -= dt;
      it.group.position.y = it.baseY + 0.16 + Math.sin(it.t * 3.2) * 0.07;
      it.group.rotation.y += dt * 1.8;
      it.beam.rotation.y -= dt * 0.8;
      const dx = playerPos.x - it.group.position.x, dz = playerPos.z - it.group.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.55 && Math.abs(playerPos.y - it.baseY) < 1.8) {
        if (onCollect(it)) { it.active = false; it.group.visible = false; }
      } else if (it.life <= 0) { it.active = false; it.group.visible = false; }
    }
  }

  clear() { for (const it of this.items) { it.active = false; it.group.visible = false; } }
}
