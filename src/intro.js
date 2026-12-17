// オープニングムービー
// 1. 宇宙を旅する母船が、ハチのような生命体につかまる
// 2. 巣の中で目覚めたカベハカニが、ろうの檻を殴って壊す
import * as THREE from 'three';
import { toonMesh } from './toon.js';

const SPACE = new THREE.Vector3(-2600, 0, 0);    // 宇宙の場面を撮る場所 (ワールドから遠く離れた所)
export const CAGE_POS = new THREE.Vector3(0, 0, 7.6); // ハブで目覚める場所

const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const seg = (t, a, b) => clamp01((t - a) / (b - a));

function buildBee(scale = 1) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  // おしり (しま模様)
  const abd = toonMesh(new THREE.SphereGeometry(1, 20, 14), 0xffc21a);
  abd.scale.set(1.15, 1.05, 1.6);
  abd.position.z = -1.5;
  body.add(abd);
  for (const z of [-0.8, -1.5, -2.2]) {
    const s = toonMesh(new THREE.CylinderGeometry(1.08, 1.08, 0.3, 20), 0x1b1410, { outline: false });
    s.rotation.x = Math.PI / 2;
    s.position.z = z;
    s.scale.set(z === -2.2 ? 0.72 : 1, 1, z === -1.5 ? 1.02 : 0.95);
    body.add(s);
  }
  const sting = toonMesh(new THREE.ConeGeometry(0.22, 0.8, 8), 0x1b1410);
  sting.rotation.x = -Math.PI / 2;
  sting.position.z = -3.3;
  body.add(sting);
  // 胸と頭
  const tho = toonMesh(new THREE.SphereGeometry(0.75, 16, 12), 0x3a2a14);
  tho.position.z = 0.2;
  body.add(tho);
  const head = toonMesh(new THREE.SphereGeometry(0.7, 16, 12), 0xffc21a);
  head.position.set(0, 0.15, 1.05);
  body.add(head);
  for (const s of [1, -1]) {
    // 大きな複眼 (赤く光る)
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff3a2a }));
    eye.position.set(s * 0.42, 0.3, 1.45);
    eye.scale.set(1, 1.3, 0.8);
    body.add(eye);
    const ant = toonMesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), 0x1b1410, { outline: false });
    ant.position.set(s * 0.3, 1.0, 1.35);
    ant.rotation.set(0.5, 0, -s * 0.4);
    body.add(ant);
  }
  // 羽
  const wingMat = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const wings = [];
  for (const s of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.4, 0.6, 0.1);
    const w = new THREE.Mesh(new THREE.CircleGeometry(1, 16), wingMat);
    w.scale.set(1.6, 0.7, 1);
    w.position.x = s * 1.5;
    w.rotation.x = -Math.PI / 2;
    pivot.add(w);
    body.add(pivot);
    wings.push({ pivot, s });
  }
  // 脚
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
    const l = toonMesh(new THREE.CylinderGeometry(0.06, 0.05, 1.1, 6), 0x1b1410, { outline: false });
    l.position.set(s * 0.5, -0.7, 0.5 - i * 0.35);
    l.rotation.z = s * 0.5;
    body.add(l);
  }
  g.scale.setScalar(scale);
  return { g, body, wings };
}

/** 蜜ろうでできた六角形の檻 */
function buildCage() {
  const g = new THREE.Group();
  const bars = [];
  const R = 2.3, H = 3.2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const bar = toonMesh(new THREE.CylinderGeometry(0.13, 0.16, H, 6), 0xe0a030);
    bar.position.set(Math.cos(a) * R, H / 2, Math.sin(a) * R);
    g.add(bar);
    bars.push(bar);
  }
  for (const y of [0.1, H]) {
    const ring = toonMesh(new THREE.CylinderGeometry(R + 0.25, R + 0.25, 0.25, 6), 0xc8861c);
    ring.position.y = y;
    g.add(ring);
    bars.push(ring);
  }
  // 天井のろう (少し垂れる)
  const top = toonMesh(new THREE.CylinderGeometry(R + 0.2, R + 0.4, 0.4, 6), 0xf2b640);
  top.position.y = H + 0.25;
  g.add(top);
  bars.push(top);
  return { g, bars };
}

export class Intro {
  constructor(scene, deps) {
    this.scene = scene;
    this.d = deps; // { ship, crab, fx, sfx, caption, fade, hubBg, onShake }
    this.active = false;
  }

  start() {
    const { ship, crab } = this.d;
    this.active = true;
    this.t = 0;
    this.scene2 = false;
    this.events = new Set();
    // 宇宙
    this.saved = { bg: this.scene.background.clone(), fog: this.scene.fog };
    this.scene.background.setHex(0x070818);
    this.scene.fog = null;
    const n = 1400, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(160 + Math.random() * 200);
      pos.set([SPACE.x + v.x, SPACE.y + v.y, SPACE.z + v.z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false }));
    this.scene.add(this.stars);
    // 遠くの惑星
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 20), new THREE.MeshLambertMaterial({ color: 0x5a7ad0, emissive: 0x1a2a60 }));
    this.planet.position.copy(SPACE).add(new THREE.Vector3(-90, -30, -220));
    this.scene.add(this.planet);
    this.bees = [buildBee(1.3), buildBee(1.1), buildBee(1.2)];
    this.beeOff = [new THREE.Vector3(0, 6.5, 0.5), new THREE.Vector3(-5.5, 1.8, 4), new THREE.Vector3(5.5, 2.2, -3.5)];
    this.beeFrom = [new THREE.Vector3(60, 25, -40), new THREE.Vector3(70, 5, 30), new THREE.Vector3(55, -15, -60)];
    for (const b of this.bees) this.scene.add(b.g);
    ship.setRepair(2);
    ship.hatchTarget = 0;
    crab.root.visible = false;
    this.d.caption('');
  }

  skip() { if (this.active) this.t = Math.max(this.t, 999); }

  #once(id, fn) { if (!this.events.has(id)) { this.events.add(id); fn(); } }

  #toScene2() {
    const { ship, crab } = this.d;
    this.scene2 = true;
    this.scene.remove(this.stars, this.planet);
    for (const b of this.bees) this.scene.remove(b.g);
    this.scene.background.copy(this.saved.bg);
    this.scene.fog = this.saved.fog;
    ship.group.position.set(0, 0, 0);
    ship.glow = 0;
    ship.body.rotation.set(0, 0, 0);
    ship.setRepair(this.d.repair());
    // 檻の中で眠るカベハカニ
    this.cage = buildCage();
    this.cage.g.position.copy(CAGE_POS);
    this.scene.add(this.cage.g);
    crab.root.visible = true;
    crab.root.position.copy(CAGE_POS);
    crab.root.rotation.set(0, -0.9, 1.15);
    crab.eyesClosed = true;
    this.cageHits = 0;
    this.cageShake = 0;
  }

  #breakCage() {
    const { fx, sfx } = this.d;
    for (const b of this.cage.bars) {
      const p = b.getWorldPosition(new THREE.Vector3());
      fx.debris(p.setY(Math.max(0.6, p.y)), p.clone().sub(CAGE_POS).setY(0.4).normalize(), 4, 0.22);
    }
    this.scene.remove(this.cage.g);
    this.cage = null;
    sfx.crumble(); sfx.crumble();
    fx.ring(CAGE_POS, 5, 0xffd060);
    fx.popup(CAGE_POS.clone().setY(4), 'バキッ！', '#ffe680', 40);
    this.d.onShake(0.8);
  }

  /** 檻を殴った時 (カニの onStrike から) */
  strike(tip) {
    const { fx, sfx } = this.d;
    if (!this.cage) return;
    this.cageHits++;
    fx.hitSpark(tip, this.cageHits >= 3);
    fx.debris(tip, new THREE.Vector3(0, 0, -1), 5, 0.16);
    sfx.hit(this.cageHits >= 3);
    this.cageShake = 0.3;
    this.d.onShake(0.3);
    if (this.cageHits >= 3) this.#breakCage();
  }

  /** 終わったら true */
  update(dt, camera) {
    const { ship, crab, fx, sfx, caption, fade } = this.d;
    this.t += dt;
    const t = this.t;
    if (t >= 999) {
      // スキップ: 檻を壊したところまで飛ばす
      if (!this.scene2) this.#toScene2();
      if (this.cage) { this.scene.remove(this.cage.g); this.cage = null; }
      return this.#finish();
    }
    // ---- 1. 宇宙 ----
    if (t < 10.2) {
      for (const b of this.bees) for (const w of b.wings) w.pivot.rotation.z = w.s * Math.sin(t * 60) * 0.6;
      const sp = ship.group.position;
      const drift = Math.min(t, 6.4) * 7;
      sp.copy(SPACE).add(new THREE.Vector3(-25 + drift, Math.sin(t * 1.3) * 0.6, 0));
      ship.glow = 1;
      ship.body.rotation.z = Math.sin(t * 1.1) * 0.05;
      fade(t < 0.8 ? 1 - t / 0.8 : t > 8.4 ? seg(t, 8.4, 9.2) : 0);
      if (t < 3.3) caption('宇宙を旅していた、カベハカニたちの船。');
      else if (t < 6.4) caption('そこへ現れた、ハチのような生命体――');
      else if (t < 9.2) caption('船ごと、巣へと連れ去られてしまった。');
      else caption('');
      // ハチがやって来て、船をつかむ
      const k = ease(seg(t, 3.2, 5.8));
      this.bees.forEach((b, i) => {
        const target = sp.clone().add(this.beeOff[i]);
        const from = sp.clone().add(this.beeFrom[i]);
        b.g.position.lerpVectors(from, target, k);
        b.g.position.y += Math.sin(t * 3 + i) * 0.3;
        b.g.lookAt(k < 0.98 ? target : sp.clone().setY(b.g.position.y));
      });
      if (t > 3.2) this.#once('buzz', () => sfx.buzz(2.6, 0.14));
      if (t > 5.6) this.#once('grab', () => { sfx.clank(); this.d.onShake(0.4); });
      if (t > 5.8) ship.body.rotation.z += Math.sin(t * 25) * 0.04;
      // まとめて遠くへ運ばれていく
      const away = ease(seg(t, 6.4, 9.2));
      if (away > 0) {
        const off = new THREE.Vector3(40, 18, -120).multiplyScalar(away);
        sp.add(off);
        this.bees.forEach((b, i) => { b.g.position.copy(sp).add(this.beeOff[i]); });
        this.#once('buzz2', () => sfx.buzz(2.4, 0.1));
      }
      camera.up.set(0, 1, 0);
      camera.position.copy(SPACE).add(new THREE.Vector3(4, 5, 30));
      camera.lookAt(sp.x * 0.3 + (SPACE.x + 4) * 0.7, sp.y * 0.4 + 2, sp.z * 0.5);
      return false;
    }
    // ---- 2. 巣の中で目覚める ----
    if (!this.scene2) this.#toScene2();
    const s = t - 10.2;
    fade(s < 1.2 ? 1 - s / 1.2 : 0);
    const C = CAGE_POS;
    if (this.cage) {
      this.cageShake = Math.max(0, this.cageShake - dt);
      this.cage.g.position.set(C.x + (Math.random() - 0.5) * this.cageShake, 0, C.z + (Math.random() - 0.5) * this.cageShake * 0.5);
    }
    const r = crab.root.rotation;
    if (s < 2) {
      caption('…………');
      if (Math.floor(s * 1.4) !== this.zz) { this.zz = Math.floor(s * 1.4); fx.popup(C.clone().add(new THREE.Vector3(0.6, 2.2, 0)), 'Z', '#cfe8ff', 22); }
    } else if (s < 3.4) {
      crab.eyesClosed = false;
      caption('……ここは？');
      const k = ease(seg(s, 2.4, 3.2));
      r.z = 1.15 * (1 - k);
      if (k >= 1) this.#once('up', () => { crab.squash = 0.8; sfx.hop(); });
    } else if (s < 5.6) {
      r.z = 0;
      r.y = -0.9 + Math.sin((s - 3.4) * 3) * 0.9;
      caption('ハチの巣……!? 閉じ込められている！');
      this.#once('surprise', () => { fx.popup(C.clone().setY(3.6), '!?', '#ffe680', 44); sfx.buzz(1.4, 0.06); });
    } else if (s < 8.4) {
      r.y += (0 - r.y) * (1 - Math.exp(-dt * 10));
      caption('こんなもの……殴って、壊す！');
      for (const [i, at] of [[0, 6.0], [1, 6.7], [2, 7.4]]) if (s > at) this.#once(`p${i}`, () => crab.punch());
    } else if (s < 10.4) {
      caption('巣を壊して、脱出の糸口を探そう！');
      if (this.cage) this.#breakCage();
    } else {
      return this.#finish();
    }
    // カメラ: 檻の正面 (松明の手前) から、だんだん寄る
    const k = ease(seg(s, 0, 9));
    camera.up.set(0, 1, 0);
    camera.position.set(C.x - 4.2 + k * 1.2, 3.6 - k * 0.3, C.z + 5.2 - k * 0.4);
    camera.lookAt(C.x, 1.3, C.z);
    return false;
  }

  #finish() {
    const { crab, caption, fade } = this.d;
    this.active = false;
    crab.eyesClosed = false;
    crab.root.rotation.set(0, 0, 0);
    crab.root.position.copy(CAGE_POS);
    caption('');
    fade(0);
    return true;
  }
}
