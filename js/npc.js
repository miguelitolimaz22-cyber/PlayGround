// ─────────────────────────────────────────────────────────────
// NPC — Dra. Elena Voss, pesquisadora da Clínica Aurora.
// Rig completo com skinning, blendshapes, foot IK, look-at e
// animações procedurais de conversa / medo.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { createRig, LOOK_PRESETS, EXPRESSION_PRESETS } from './rig.js';
import { createAnimationLayer } from './animation.js';
import { FootIK, applyLookAt, solveHandIK } from './ik.js';
import { signTexture, clamp, damp, _v1 } from './utils.js';

export class ElenaNPC {
  constructor(scene, physics) {
    this.scene = scene; this.physics = physics;
    this.position = new THREE.Vector3(1.7, 0.22, -32.15);
    this.yaw = 0.0;
    this.state = 'idle';
    this.rig = createRig(LOOK_PRESETS.elena);
    this.rig.group.position.copy(this.position);
    this.rig.group.rotation.y = this.yaw;
    scene.add(this.rig.group);
    this.layer = createAnimationLayer(this.rig.group, 'full', { fade: 0.3 });
    this.layer.play('npc_talk', 0.1);
    this.footIK = new FootIK(this.rig, (x, z) => physics.groundAt(x, z), { weight: 0.9 });
    this.rig.express(EXPRESSION_PRESETS.talk);
    this.talkPulse = 0;
    this.fidget = 0;

    // marcador no chão
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x6fd9e8, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 40), ringMat);
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.set(this.position.x, 0.235, this.position.z);
    scene.add(this.ring);
    // etiqueta
    const tex = signTexture('ELENA VOSS', {
      w: 512, h: 128, color: '#e9fcff', glow: 'rgba(90,210,235,.9)', font: '800 64px "Barlow Condensed", sans-serif',
      sub: 'PESQUISADORA — CLÍNICA AURORA', subColor: '#7fe3ef', subFont: '600 25px "Barlow Condensed", sans-serif'
    });
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, opacity: 0.95 }));
    this.label.scale.set(2.1, 0.525, 1);
    this.label.position.set(this.position.x, this.position.y + 2.25, this.position.z);
    this.label.renderOrder = 15;
    scene.add(this.label);
    this.visible = true;
    scene.updateMatrixWorld(true);
  }

  setState(state) {
    if (this.state === state) return;
    this.state = state;
    if (state === 'fear') {
      this.layer.play('npc_fear', 0.35);
      this.rig.express(EXPRESSION_PRESETS.fear);
    } else {
      this.layer.play('npc_talk', 0.35);
      this.rig.express(EXPRESSION_PRESETS.talk);
    }
  }

  setMarkerVisible(v) { this.ring.visible = v; this.label.visible = v && this.visible; }
  setVisible(v) { this.visible = v; this.rig.group.visible = v; this.ring.visible = v; this.label.visible = v; }

  pulseTalk() { this.talkPulse = 0.7; }

  update(dt, player) {
    if (!this.visible) return;
    this.layer.update(dt);
    this.fidget += dt;
    // pequena oscilação de peso
    const sway = Math.sin(this.fidget * 0.8) * 0.04;
    this.rig.group.rotation.y = this.yaw + (this.state === 'fear' ? Math.sin(this.fidget * 2.2) * 0.05 : sway * 0.4);
    this.rig.updateFace(dt, this.talkPulse > 0 ? 11 : 5);
    this.talkPulse = Math.max(0, this.talkPulse - dt);

    // olha para o jogador quando perto
    const dx = player.position.x - this.position.x, dz = player.position.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 18) {
      _v1.set(player.camera.position.x, player.camera.position.y - 0.15, player.camera.position.z);
      applyLookAt(this.rig, _v1, { weight: clamp(1 - dist / 20, 0, 1) * 0.8, yawLimit: 0.85, pitchLimit: 0.35 });
    }
    this.footIK.update(dt, 0.9, true);
    this.rig.group.updateMatrixWorld(true);

    // anel pulsante
    const s = 1 + Math.sin(this.fidget * 2.6) * 0.08;
    this.ring.scale.set(s, s, 1);
    this.ring.material.opacity = 0.4 + 0.2 * Math.sin(this.fidget * 2.6);
    this.label.position.y = this.position.y + 2.25 + Math.sin(this.fidget * 1.4) * 0.03;
  }
}
