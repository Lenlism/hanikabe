import * as THREE from 'three';
import { toonMesh } from './toon.js';
import { TIERS } from './world.js';

const GRAV = -22;
const MAX_ITEMS = 500;

/** 床に落ちる残骸(拾える) と、納品時に飛んでいく演出 */
export class Loot {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.flying = [];
    this.geo = new THREE.BoxGeometry(0.4, 0.32, 0.4);
    this.time = 0;
    this.inFly = 0;
  }

  /** 残骸をばらまく */
  spawn(pos, tier, count, dir) {
    for (let i = 0; i < count; i++) {
      if (this.items.length >= MAX_ITEMS) this.#drop(this.items[0]);
      const m = toonMesh(this.geo, TIERS[tier].chunk);
      m.position.copy(pos);
      m.position.y = Math.max(0.5, pos.y);
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      m.scale.setScalar(0.8 + tier * 0.08);
      this.scene.add(m);
      const v = new THREE.Vector3((Math.random() - 0.5) * 5, 3 + Math.random() * 4, (Math.random() - 0.5) * 5);
      if (dir) v.addScaledVector(dir, 2 + Math.random() * 3);
      this.items.push({ m, tier, vel: v, state: 'fall', t: 0, seed: Math.random() * 10 });
    }
  }

  #drop(it) {
    if (it.state === 'fly') this.inFly--;
    this.scene.remove(it.m);
    this.items.splice(this.items.indexOf(it), 1);
  }

  /** 仲間が拾う */
  take(it) {
    if (this.items.includes(it)) this.#drop(it);
  }

  /** from → to へ飛んで消える (納品演出) */
  fling(from, to, tier, delay) {
    const m = toonMesh(this.geo, TIERS[tier].chunk, { shadow: false });
    m.visible = false;
    m.position.copy(from);
    this.scene.add(m);
    this.flying.push({ m, from: from.clone(), to: to.clone(), t: -delay, dur: 0.45 });
  }

  /**
   * @param target 回収先 (カニの位置)
   * @param magnet 吸い寄せ半径
   * @param room 残り何個持てるか (関数)
   * @param onCollect 拾った時
   */
  update(dt, target, magnet, room, onCollect) {
    this.time += dt;
    const tgt = new THREE.Vector3(target.x, target.y + 1.9, target.z);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const p = it.m.position;
      if (it.state === 'fall') {
        it.vel.y += GRAV * dt;
        p.addScaledVector(it.vel, dt);
        if (p.y < 0.2) {
          p.y = 0.2;
          if (Math.abs(it.vel.y) < 2) { it.state = 'rest'; it.vel.set(0, 0, 0); }
          else { it.vel.y *= -0.35; it.vel.x *= 0.5; it.vel.z *= 0.5; }
        }
        it.m.rotation.x += dt * 6;
      }
      if (it.state === 'rest') {
        p.y = 0.25 + Math.sin(this.time * 3 + it.seed) * 0.08;
        it.m.rotation.y += dt * 1.5;
        const d = Math.hypot(p.x - target.x, p.z - target.z);
        // ホコウオが狙っている残骸でもカニが優先して拾える (ホコウオは狙いを変える)
        if (d < magnet && room() - this.inFly > 0) { it.state = 'fly'; it.t = 0; this.inFly++; }
      }
      if (it.state === 'fly') {
        it.t += dt;
        const k = Math.min(1, dt * (6 + it.t * 25));
        p.lerp(tgt, k);
        p.y += Math.sin(Math.min(1, it.t * 3) * Math.PI) * dt * 6;
        it.m.scale.multiplyScalar(1 - dt * 1.5);
        if (p.distanceTo(tgt) < 0.5 || it.t > 1.5) {
          onCollect(it.tier, p.clone());
          this.#drop(it);
        }
      }
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt;
      if (f.t < 0) continue;
      f.m.visible = true;
      const k = Math.min(1, f.t / f.dur);
      f.m.position.lerpVectors(f.from, f.to, k);
      f.m.position.y += Math.sin(k * Math.PI) * 2.5;
      f.m.rotation.x += dt * 10;
      if (k >= 1) { this.scene.remove(f.m); this.flying.splice(i, 1); }
    }
  }
}
