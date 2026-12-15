import * as THREE from 'three';

const GRAV = -22;

export class Effects {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.chunks = [];
    this.sparks = [];
    this.labels = [];
    this.layer = document.getElementById('labels');

    this.chunkGeo = new THREE.BoxGeometry(1, 1, 1);
    this.chunkMats = [0x8a847b, 0x9d968a, 0x6e6860, 0xb0a898].map(
      (c) => new THREE.MeshLambertMaterial({ color: c })
    );
    this.sparkGeo = new THREE.SphereGeometry(1, 10, 8);
    this.dustGeo = new THREE.SphereGeometry(1, 8, 6);
  }

  #chunk(pos, vel, size, life = 1.6, mat) {
    const m = new THREE.Mesh(this.chunkGeo, mat || this.chunkMats[(Math.random() * 4) | 0]);
    m.position.copy(pos);
    m.scale.setScalar(size);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    m.castShadow = true;
    this.scene.add(m);
    this.chunks.push({
      m, vel, size, life, maxLife: life,
      spin: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
    });
  }

  /** 殴った点から破片を散らす (dir: 飛ぶ方向の基準) */
  debris(pos, dir, n, size) {
    for (let i = 0; i < n; i++) {
      const v = dir.clone().multiplyScalar(3 + Math.random() * 4);
      v.x += (Math.random() - 0.5) * 6;
      v.z += (Math.random() - 0.5) * 6;
      v.y += 2 + Math.random() * 5;
      this.#chunk(pos, v, size * (0.5 + Math.random()), 1.0);
    }
  }

  /** 壁が崩れる */
  wallBreak(wall, fwd, color) {
    const mat = new THREE.MeshLambertMaterial({ color });
    const P = (a, b) => new THREE.Vector3(
      wall.c.x + wall.u.x * a - wall.u.y * b, Math.random() * wall.h, wall.c.y + wall.u.y * a + wall.u.x * b);
    for (let i = 0; i < 45; i++) {
      const p = P((Math.random() * 2 - 1) * wall.hl, (Math.random() * 2 - 1) * wall.ht);
      const v = fwd.clone().multiplyScalar(4 + Math.random() * 8);
      v.x += (Math.random() - 0.5) * 5;
      v.z += (Math.random() - 0.5) * 5;
      v.y += 1 + Math.random() * 6;
      this.#chunk(p, v, 0.25 + Math.random() * 0.45, 2.2 + Math.random(), mat);
    }
    for (let i = 0; i < 14; i++) {
      const p = P((Math.random() * 2 - 1) * wall.hl, 0);
      p.y = 0.4 + Math.random() * 1.5;
      this.#dust(p, 0.8 + Math.random() * 0.8);
    }
  }

  /** 回転攻撃の衝撃波リング */
  ring(pos, radius, color = 0xffffff) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    m.rotation.x = Math.PI / 2;
    m.position.copy(pos).setY(0.6);
    this.scene.add(m);
    this.sparks.push({ m, life: 0.35, maxLife: 0.35, grow: radius, vel: new THREE.Vector3() });
  }

  /** 水しぶき */
  splash(pos) {
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(this.dustGeo, new THREE.MeshBasicMaterial({ color: 0x9be3f5, transparent: true, opacity: 0.9, depthWrite: false }));
      m.position.copy(pos);
      m.scale.setScalar(0.15);
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a) * 3, 5 + Math.random() * 4, Math.sin(a) * 3);
      this.chunks.push({ m, vel: v, size: 0.15 + Math.random() * 0.15, life: 0.8, maxLife: 0.8, spin: new THREE.Vector3(), water: true });
    }
  }

  #dust(pos, size) {
    const m = new THREE.Mesh(this.dustGeo, new THREE.MeshBasicMaterial({ color: 0xe8dcc4, transparent: true, opacity: 0.7, depthWrite: false }));
    m.position.copy(pos);
    m.scale.setScalar(size * 0.4);
    this.scene.add(m);
    this.sparks.push({ m, life: 0.9, maxLife: 0.9, grow: size * 1.6, vel: new THREE.Vector3((Math.random() - 0.5), 0.8, (Math.random() - 0.5)) });
  }

  hitSpark(pos, crit) {
    const m = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({
      color: crit ? 0xffd640 : 0xffffff, transparent: true, opacity: 1, depthWrite: false,
    }));
    m.position.copy(pos);
    m.scale.setScalar(0.2);
    this.scene.add(m);
    this.sparks.push({ m, life: 0.14, maxLife: 0.14, grow: crit ? 1.6 : 1.0, vel: new THREE.Vector3() });
    for (let i = 0; i < 3; i++) this.#dust(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 0)), 0.4);
  }

  damageNumber(pos, dmg, crit) {
    this.popup(pos.clone().add(new THREE.Vector3(0, 0.6, 0)), crit ? `${dmg}!!` : `${dmg}`, crit ? '#ffcf33' : '#ffffff', crit ? 40 : 28);
  }

  popup(pos, text, color, size = 26) {
    const el = document.createElement('div');
    el.className = 'label';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = size + 'px';
    this.layer.appendChild(el);
    this.labels.push({ el, pos: pos.clone(), life: 0.9, maxLife: 0.9, vx: (Math.random() - 0.5) * 0.8 });
  }

  update(dt) {
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      c.life -= dt;
      c.vel.y += GRAV * dt;
      c.m.position.addScaledVector(c.vel, dt);
      const half = c.size * 0.5;
      if (c.water && c.m.position.y < 0.1) c.life = 0;
      if (c.m.position.y < half) {
        c.m.position.y = half;
        c.vel.y *= -0.3;
        c.vel.x *= 0.6; c.vel.z *= 0.6;
        c.spin.multiplyScalar(0.6);
      }
      c.m.rotation.x += c.spin.x * dt;
      c.m.rotation.y += c.spin.y * dt;
      c.m.rotation.z += c.spin.z * dt;
      if (c.life < 0.4) c.m.scale.setScalar(c.size * Math.max(0, c.life / 0.4));
      if (c.life <= 0) { this.scene.remove(c.m); if (c.water) c.m.material.dispose(); this.chunks.splice(i, 1); }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      const k = 1 - s.life / s.maxLife;
      s.m.scale.setScalar(0.2 + s.grow * k);
      s.m.material.opacity = Math.max(0, 1 - k) * 0.8;
      s.m.position.addScaledVector(s.vel, dt);
      if (s.life <= 0) { this.scene.remove(s.m); s.m.material.dispose(); this.sparks.splice(i, 1); }
    }
    for (const l of this.labels) {
      l.life -= dt;
      l.pos.y += dt * 1.6;
      l.pos.x += l.vx * dt;
    }
  }

  updateLabels() {
    const v = new THREE.Vector3();
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i];
      if (l.life <= 0) { l.el.remove(); this.labels.splice(i, 1); continue; }
      v.copy(l.pos).project(this.camera);
      const x = (v.x * 0.5 + 0.5) * innerWidth;
      const y = (-v.y * 0.5 + 0.5) * innerHeight;
      const k = 1 - l.life / l.maxLife;
      const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.6 : 1.2 - Math.min(0.2, (k - 0.15));
      l.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${pop})`;
      l.el.style.opacity = String(Math.min(1, l.life / 0.3));
    }
  }
}
