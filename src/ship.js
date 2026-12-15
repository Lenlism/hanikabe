import * as THREE from 'three';
import { toonMesh } from './toon.js';

/** 母船: 前(-Z)にラム、後ろ(+Z)にハッチ。修理段階で見た目が変わる */
export class Ship {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();     // 位置・向き
    this.body = new THREE.Group();      // 傾き・揺れ
    this.group.add(this.body);
    scene.add(this.group);
    this.time = 0;
    this.repair = 0;
    this.glow = 0;
    this.smoke = [];
    this.smokeT = 0;
    this.hatchOpen = 0;
    this.hatchTarget = 0;
    this.radius = 3.9;

    const b = this.body;
    const hullGeo = new THREE.SphereGeometry(1, 48, 28);
    const hull = toonMesh(hullGeo, 0x6f93a0);
    hull.scale.set(3.4, 1.55, 4.0);
    hull.position.y = 2.1;
    b.add(hull);
    this.hull = hull;
    const belly = toonMesh(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), 0xcfdeea);
    belly.scale.set(3.42, 1.57, 4.02);
    belly.position.y = 2.1;
    b.add(belly);
    const band = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 64), new THREE.MeshLambertMaterial({ color: 0xffc83a }));
    band.rotation.x = Math.PI / 2;
    band.scale.set(3.45, 4.05, 2);
    band.position.y = 2.25;
    b.add(band);

    // ガラスのドーム
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.25, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x9ff0ff, transparent: true, opacity: 0.55, roughness: 0.1, emissive: 0x104050 }));
    dome.position.set(0, 3.3, -0.9);
    b.add(dome);

    // 舷窓
    this.windowMat = new THREE.MeshBasicMaterial({ color: 0x223038 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14), this.windowMat);
      const x = Math.cos(a) * 3.2, z = Math.sin(a) * 3.78;
      w.position.set(x, 2.55, z);
      w.lookAt(x * 2, 2.55, z * 2);
      b.add(w);
    }

    // 脚
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = toonMesh(new THREE.CylinderGeometry(0.16, 0.2, 1.6, 8), 0x55606a);
      leg.position.set(sx * 2.1, 0.7, sz * 2.4);
      leg.rotation.set(sz * 0.35, 0, -sx * 0.35);
      b.add(leg);
      const foot = toonMesh(new THREE.CylinderGeometry(0.45, 0.5, 0.15, 6), 0x55606a);
      foot.position.set(sx * 2.4, 0.08, sz * 2.7);
      b.add(foot);
    }

    // エンジン (後ろ)
    this.nozzleMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
    for (const sx of [-1, 1]) {
      const eng = toonMesh(new THREE.CylinderGeometry(0.55, 0.7, 1.6, 16), 0x50606c);
      eng.rotation.x = Math.PI / 2;
      eng.position.set(sx * 2.2, 2.3, 3.1);
      b.add(eng);
      const noz = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), this.nozzleMat);
      noz.position.set(sx * 2.2, 2.3, 3.92);
      b.add(noz);
    }
    this.flames = [-1, 1].map((sx) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.6, 14),
        new THREE.MeshBasicMaterial({ color: 0x7ae8ff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
      f.rotation.x = -Math.PI / 2;
      f.position.set(sx * 2.2, 2.3, 5.2);
      f.visible = false;
      b.add(f);
      return f;
    });

    // ハッチ (後ろ)
    this.hatch = new THREE.Group();
    this.hatch.position.set(0, 0.95, 3.55);
    const door = toonMesh(new THREE.BoxGeometry(1.7, 1.7, 0.15), 0xffc83a);
    door.position.y = 0.85;
    this.hatch.add(door);
    b.add(this.hatch);

    // 突撃用ラム (前)
    this.ram = new THREE.Group();
    const cone = toonMesh(new THREE.ConeGeometry(1.25, 3.2, 6), 0xffc83a);
    cone.rotation.x = -Math.PI / 2;
    cone.position.z = -1.4;
    this.ram.add(cone);
    this.ram.position.set(0, 2.1, -3.8);
    b.add(this.ram);

    // アンテナ
    this.antenna = new THREE.Group();
    const rod = toonMesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), 0x8899a0);
    rod.position.y = 0.7;
    this.antenna.add(rod);
    this.antennaBall = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: 0x552222 }));
    this.antennaBall.position.y = 1.45;
    this.antenna.add(this.antennaBall);
    this.antenna.position.set(1.0, 3.45, 0.8);
    b.add(this.antenna);

    // 損傷 (黒い穴とむき出しの板)
    this.damage = [];
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x1b1410 });
    const spots = [[0.9, 2.6], [2.4, 2.0], [4.0, 2.4], [5.3, 1.8]];
    for (const [a, y] of spots) {
      const x = Math.cos(a) * 3.3, z = Math.sin(a) * 3.88;
      const h = new THREE.Mesh(new THREE.CircleGeometry(0.45 + Math.random() * 0.2, 7), holeMat);
      h.position.set(x, y, z);
      h.lookAt(x * 2, y, z * 2);
      b.add(h);
      const plate = toonMesh(new THREE.BoxGeometry(0.9, 0.08, 0.6), 0x8aa4ae);
      plate.position.set(x * 1.03, y + 0.35, z * 1.03);
      plate.rotation.set(0.6, a, 0.8);
      b.add(plate);
      this.damage.push(h, plate);
    }

    this.smokeGeo = new THREE.SphereGeometry(1, 8, 6);
    this.setRepair(0);
  }

  get pos() { return this.group.position; }
  /** ハッチの外 (カニの出入り口) */
  hatchPoint(out = new THREE.Vector3()) { return out.set(0, 0, 4.2).applyMatrix4(this.group.matrixWorld); }

  setRepair(level) {
    this.repair = level;
    this.damage.forEach((m) => (m.visible = level < 1));
    this.body.rotation.z = level < 1 ? 0.1 : level < 2 ? 0.05 : 0;
    this.body.rotation.x = level < 1 ? -0.05 : 0;
    this.windowMat.color.setHex(level >= 2 ? 0xfff2a0 : 0x223038);
    this.nozzleMat.color.setHex(level >= 2 ? 0x7ae8ff : 0x333333);
    this.antennaBall.material.color.setHex(level >= 2 ? 0xff4050 : 0x552222);
    this.antenna.rotation.z = level < 1 ? 0.9 : 0;
    this.ram.visible = level >= 3;
  }

  update(dt) {
    this.time += dt;
    this.hatchOpen += (this.hatchTarget - this.hatchOpen) * (1 - Math.exp(-dt * 8));
    this.hatch.rotation.x = this.hatchOpen * 1.4;
    if (this.repair >= 2) this.antennaBall.visible = Math.sin(this.time * 4) > -0.3;
    for (const f of this.flames) {
      f.visible = this.glow > 0.05;
      f.scale.set(1, this.glow * (0.8 + Math.random() * 0.4), 1);
    }
    // 修理前は煙を吹く
    this.smokeT -= dt;
    const rate = this.repair === 0 ? 0.12 : this.repair === 1 ? 0.45 : Infinity;
    if (this.smokeT < 0 && rate < Infinity) {
      this.smokeT = rate;
      const m = new THREE.Mesh(this.smokeGeo, new THREE.MeshBasicMaterial({ color: 0x55504a, transparent: true, opacity: 0.55, depthWrite: false }));
      m.position.copy(this.group.position).add(new THREE.Vector3(1.6 + Math.random() * 0.6, 3.2, 1.6));
      m.scale.setScalar(0.3);
      this.scene.add(m);
      this.smoke.push({ m, life: 2.2 });
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const s = this.smoke[i];
      s.life -= dt;
      s.m.position.y += dt * 1.6;
      s.m.position.x += dt * 0.4;
      s.m.scale.addScalar(dt * 0.5);
      s.m.material.opacity = Math.max(0, s.life / 2.2) * 0.55;
      if (s.life <= 0) { this.scene.remove(s.m); s.m.material.dispose(); this.smoke.splice(i, 1); }
    }
  }
}
