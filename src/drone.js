import * as THREE from 'three';
import { toonMesh } from './toon.js';

/** カベハカニについて回る小さなドローン。鳥瞰時は上空へ飛ぶ */
export class Drone {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const body = toonMesh(new THREE.CylinderGeometry(0.32, 0.38, 0.18, 6), 0xffc83a);
    this.group.add(body);
    const cam = toonMesh(new THREE.SphereGeometry(0.14, 12, 10), 0x2a3038);
    cam.position.set(0, -0.12, 0.22);
    this.group.add(cam);
    this.led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x4fff8a }));
    this.led.position.set(0, 0.12, 0.25);
    this.group.add(this.led);
    this.rotors = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const arm = toonMesh(new THREE.BoxGeometry(0.5, 0.05, 0.07), 0x3a3f46, { outline: false });
      arm.position.set(Math.cos(a) * 0.38, 0.02, Math.sin(a) * 0.38);
      arm.rotation.y = -a;
      this.group.add(arm);
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 16),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }));
      rotor.position.set(Math.cos(a) * 0.62, 0.1, Math.sin(a) * 0.62);
      this.group.add(rotor);
      this.rotors.push(rotor);
    }
    this.time = 0;
    this.bird = 0;     // 0: 追従, 1: 上空
    this.height = 75;
  }

  get pos() { return this.group.position; }

  /** follow: 追従位置 (カニ)、yaw: 向き、birdHeld: 鳥瞰キー */
  update(dt, crabPos, yaw, birdHeld) {
    this.time += dt;
    this.bird = THREE.MathUtils.clamp(this.bird + (birdHeld ? dt : -dt) / 0.6, 0, 1);
    const k = this.bird * this.bird * (3 - 2 * this.bird);
    // 普段は右肩の上あたりでふわふわ
    const side = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    const follow = crabPos.clone().addScaledVector(side, 1.8)
      .add(new THREE.Vector3(-Math.sin(yaw) * 0.8, 3.4 + Math.sin(this.time * 2.3) * 0.2, -Math.cos(yaw) * 0.8));
    const high = crabPos.clone().setY(this.height);
    const target = follow.lerp(high, k);
    this.group.position.lerp(target, 1 - Math.exp(-dt * (6 + k * 10)));
    this.group.rotation.y = yaw;
    this.group.rotation.z = Math.sin(this.time * 1.7) * 0.06;
    for (const r of this.rotors) r.rotation.y += dt * 40;
    this.led.material.color.setHex(this.bird > 0 ? 0xff5a4a : 0x4fff8a);
  }
}
