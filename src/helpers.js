import * as THREE from 'three';
import { toonMesh } from './toon.js';
import { TIERS } from './world.js';

// ---- 仲間の定義 ----------------------------------------------------------------
export const HELPERS = [
  { id: 'fish',   name: 'ホコウオ',   stage: 's1', color: '#f08a4b', role: '残骸を拾って納品してくれる' },
  { id: 'squid',  name: 'ヒヤリイカ', stage: 's2', color: '#9fe3ff', role: '壁を凍らせて壊しやすくする（凍った壁はダメージ2倍）' },
  { id: 'shrimp', name: 'エビピリ',   stage: 's3', color: '#ffd23a', role: '電撃で周りを加速し、ビームで壁を壊す' },
];

const UP = new THREE.Vector3(0, 1, 0);
const v3 = () => new THREE.Vector3();

function eye(parent, x, y, z, r = 0.16, look = 1) {
  const w = toonMesh(new THREE.SphereGeometry(r, 16, 12), 0xf6f6f2);
  w.position.set(x, y, z);
  parent.add(w);
  const p = new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0x10302f }));
  p.position.set(0, 0, r * 0.65 * look);
  w.add(p);
  return w;
}

// ---- モデル ----------------------------------------------------------------
function buildFish() {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const torso = toonMesh(new THREE.SphereGeometry(1, 28, 20), 0xf08a4b);
  torso.scale.set(0.55, 0.52, 0.85);
  torso.position.y = 1.0;
  body.add(torso);
  const belly = toonMesh(new THREE.SphereGeometry(1, 24, 16), 0xffe6c4);
  belly.scale.set(0.44, 0.34, 0.7);
  belly.position.set(0, 0.86, 0.12);
  body.add(belly);
  const tail = toonMesh(new THREE.ConeGeometry(0.42, 0.7, 12), 0xf06a3b);
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(0.25, 1, 1);
  tail.position.set(0, 1.0, -1.05);
  body.add(tail);
  const fin = toonMesh(new THREE.ConeGeometry(0.22, 0.5, 8), 0xf06a3b);
  fin.scale.z = 0.3;
  fin.position.set(0, 1.55, -0.1);
  fin.rotation.x = -0.4;
  body.add(fin);
  for (const s of [1, -1]) eye(body, s * 0.32, 1.18, 0.55, 0.15);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 12, Math.PI), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  mouth.position.set(0, 0.95, 0.84);
  mouth.rotation.z = Math.PI;
  body.add(mouth);
  // 背中のかご
  const basket = toonMesh(new THREE.CylinderGeometry(0.42, 0.32, 0.32, 8), 0xa8743f);
  basket.position.set(0, 1.55, -0.3);
  body.add(basket);
  const cargo = [];
  for (let i = 0; i < 6; i++) {
    const c = toonMesh(new THREE.BoxGeometry(0.2, 0.17, 0.2), 0x9d968a);
    const a = (i / 6) * Math.PI * 2;
    c.position.set(Math.cos(a) * 0.18, 1.78 + (i % 2) * 0.1, -0.3 + Math.sin(a) * 0.18);
    c.visible = false;
    body.add(c);
    cargo.push(c);
  }
  // 歩く足
  const legs = [-1, 1].map((s) => {
    const leg = new THREE.Group();
    leg.position.set(s * 0.25, 0.6, 0.05);
    const shin = toonMesh(new THREE.CylinderGeometry(0.07, 0.06, 0.55, 8), 0xf08a4b);
    shin.position.y = -0.27;
    leg.add(shin);
    const foot = toonMesh(new THREE.SphereGeometry(0.14, 10, 8), 0xf06a3b);
    foot.scale.set(1, 0.5, 1.5);
    foot.position.set(0, -0.55, 0.08);
    leg.add(foot);
    g.add(leg);
    return leg;
  });
  return { g, body, legs, cargo };
}

function buildSquid() {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const mantle = toonMesh(new THREE.CapsuleGeometry(0.42, 0.7, 8, 20), 0xcdeeff);
  mantle.position.y = 1.55;
  body.add(mantle);
  const tip = toonMesh(new THREE.ConeGeometry(0.4, 0.55, 16), 0xb0e2ff);
  tip.position.y = 2.25;
  body.add(tip);
  for (const s of [1, -1]) {
    const fin = toonMesh(new THREE.ConeGeometry(0.3, 0.6, 3), 0xb0e2ff);
    fin.scale.z = 0.25;
    fin.position.set(s * 0.45, 2.05, 0);
    fin.rotation.z = s * 1.1;
    body.add(fin);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: 0x4fd8ff }));
  gem.position.set(0, 1.75, 0.42);
  body.add(gem);
  for (const s of [1, -1]) eye(body, s * 0.22, 1.35, 0.33, 0.14);
  const tentacles = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const t = new THREE.Group();
    t.position.set(Math.cos(a) * 0.25, 1.05, Math.sin(a) * 0.25);
    const m = toonMesh(new THREE.CylinderGeometry(0.07, 0.03, 0.75, 6), 0xcdeeff);
    m.position.y = -0.37;
    t.add(m);
    body.add(t);
    tentacles.push({ t, a });
  }
  return { g, body, tentacles };
}

function buildShrimp() {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  // 丸まった胴体 (節)
  const segs = [[0, 1.0, 0.35, 0.42], [0, 1.05, -0.15, 0.38], [0, 0.95, -0.58, 0.32], [0, 0.75, -0.9, 0.26]];
  segs.forEach(([x, y, z, r], i) => {
    const m = toonMesh(new THREE.SphereGeometry(r, 20, 14), i % 2 ? 0xffc23a : 0xff9a30);
    m.position.set(x, y, z);
    m.scale.set(1, 0.9, 0.9);
    body.add(m);
  });
  const fan = toonMesh(new THREE.ConeGeometry(0.35, 0.5, 5), 0xffd23a);
  fan.rotation.x = Math.PI / 2 + 0.8;
  fan.scale.set(1, 1, 0.3);
  fan.position.set(0, 0.5, -1.1);
  body.add(fan);
  for (const s of [1, -1]) {
    const e = eye(body, s * 0.2, 1.45, 0.55, 0.12);
    const stalk = toonMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.25, 6), 0xff9a30);
    stalk.position.set(s * 0.2, 1.3, 0.52);
    body.add(stalk);
  }
  // 電気のヒゲ
  const tips = [];
  for (const s of [1, -1]) {
    const ant = toonMesh(new THREE.CylinderGeometry(0.025, 0.02, 1.3, 6), 0xffd23a);
    ant.position.set(s * 0.25, 1.75, 0.75);
    ant.rotation.set(0.7, 0, -s * 0.35);
    body.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff4a0 }));
    tip.position.set(s * 0.47, 2.25, 1.22);
    body.add(tip);
    tips.push(tip);
  }
  const legs = [];
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
    const l = toonMesh(new THREE.CylinderGeometry(0.04, 0.03, 0.55, 6), 0xff9a30);
    l.position.set(s * 0.22, 0.42, 0.25 - i * 0.3);
    body.add(l);
    legs.push(l);
  }
  const aura = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0xfff06a, transparent: true, opacity: 0 }));
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 1;
  g.add(aura);
  return { g, body, tips, legs, aura };
}

function buildCage() {
  const g = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const bar = toonMesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6), 0x707a84);
    bar.position.set(Math.cos(a) * 1.5, 1.3, Math.sin(a) * 1.5);
    g.add(bar);
  }
  for (const y of [0.05, 2.6]) {
    const ring = toonMesh(new THREE.CylinderGeometry(1.65, 1.65, 0.16, 6), 0x5a6068);
    ring.position.y = y;
    g.add(ring);
  }
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.font = 'bold 110px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 14; x.strokeStyle = '#1b1410'; x.strokeText('!', 64, 70);
  x.fillStyle = '#ffc83a'; x.fillText('!', 64, 70);
  const t = new THREE.CanvasTexture(c);
  const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  mark.scale.set(1.4, 1.4, 1);
  mark.position.y = 3.6;
  g.add(mark);
  return { g, mark };
}

// ---- 仲間 ------------------------------------------------------------------
class Helper {
  constructor(def, scene) {
    this.def = def;
    this.id = def.id;
    this.scene = scene;
    const m = def.id === 'fish' ? buildFish() : def.id === 'squid' ? buildSquid() : buildShrimp();
    this.m = m;
    this.group = m.g;
    scene.add(this.group);
    this.vel = v3();
    this.time = Math.random() * 10;
    this.buffT = 0;
    this.stuckT = 0;
    this.side = 1;
    this.routeT = 0;
    this.ignore = new Map();   // たどり着けなかった残骸 → 無視する期限
    this.state = 'caged';
    this.areaId = def.stage;
    this.walk = 0;
    this.speed = def.id === 'fish' ? 5.5 : def.id === 'squid' ? 4.5 : 5.2;
    // 仲間ごとの状態
    this.cargo = [];
    this.wanderT = 0;
    this.wander = v3();
    this.castT = 1;
    this.zapT = 3;
    this.beamT = 2;
  }
  get pos() { return this.group.position; }

  /** 目標に向かって歩く。壁に詰まったら飛び越える */
  /**
   * 目標へ歩く。壊れた壁を通る道順をたどる。
   * 戻り値: true=到着 / false=移動中 / 'blocked'=たどり着けない・詰まった
   */
  moveTo(target, dt, ctx, stopDist = 0.8) {
    const p = this.pos;
    // 道順を時々引き直す
    this.routeT -= dt;
    if (!this.route || this.routeT <= 0 || !this.routeTo || this.routeTo.distanceTo(target) > 1) {
      this.route = ctx.world.path(p, target);
      this.routeT = 0.6;
      this.routeTo = target.clone();
    }
    if (this.route === null) { this.vel.multiplyScalar(0.8); return 'blocked'; }
    while (this.route.length && Math.hypot(this.route[0].x - p.x, this.route[0].z - p.z) < 1.3) this.route.shift();
    const next = this.route.length ? this.route[0] : target;
    const dx = next.x - p.x, dz = next.z - p.z;
    const d = Math.hypot(dx, dz);
    if (!this.route.length && d < stopDist) { this.vel.multiplyScalar(0.8); this.stuckT = 0; return true; }
    // 目的地(桶など)に押し付けられて進めないときは到着扱い
    if (!this.route.length && this.stuckT > 0.4 && d < stopDist + 1.5) { this.stuckT = 0; return true; }
    const sp = this.speed * (this.id === 'fish' ? ctx.hstat('fishSpeed') : 1) * (this.buffT > 0 ? ctx.buffK() : 1);
    const want = v3().set(dx / d * sp, 0, dz / d * sp);
    // 詰まりかけたら横にずれて柱などをよける
    if (this.stuckT > 0.35) want.add(v3().set(-dz / d, 0, dx / d).multiplyScalar(sp * 0.8 * this.side));
    this.vel.lerp(want, 1 - Math.exp(-dt * 8));
    const before = p.clone();
    p.addScaledVector(this.vel, dt);
    ctx.collide(p, 0.8);
    const moved = p.distanceTo(before);
    if (moved < sp * dt * 0.3) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    if (this.stuckT > 0.35 && this.stuckT - dt <= 0.35) this.side = Math.random() < 0.5 ? -1 : 1;
    this.walk += moved * 3;
    if (this.stuckT > 1.5) { this.stuckT = 0; this.route = null; return 'blocked'; }
    return false;
  }

  face(dt, dir) {
    if (dir.lengthSq() < 0.01) return;
    const yaw = Math.atan2(dir.x, dir.z);
    const diff = Math.atan2(Math.sin(yaw - this.group.rotation.y), Math.cos(yaw - this.group.rotation.y));
    this.group.rotation.y += diff * (1 - Math.exp(-dt * 8));
  }

  /** 仲間になった直後・エリア移動後に近くへ置く */
  placeNear(p, i, world) {
    const cell = world.cur.cellOf(p);
    for (let k = 0; k < 12; k++) {
      const a = i * 2.1 + 1 + k * 0.52, r = k < 6 ? 3 : 2;
      const q = v3().set(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
      if (world.cur.cellOf(q) !== cell) continue;
      const before = q.clone();
      world.collide(q, 0.8);
      if (q.distanceTo(before) < 0.05) { this.pos.copy(q); break; }
      if (k === 11) this.pos.copy(p);
    }
    this.vel.set(0, 0, 0);
    this.route = null;
  }

  update(dt, ctx) {
    this.time += dt;
    this.buffT = Math.max(0, this.buffT - dt);
    const p = this.pos;
    if (this.state === 'caged') {
      this.m.body.position.y = Math.abs(Math.sin(this.time * 2)) * 0.1;
      this.group.rotation.y = Math.sin(this.time * 0.7) * 0.6;
      this.animate(dt, 0);
      return;
    }
    if (this.id === 'fish') this.#fish(dt, ctx);
    if (this.id === 'squid') this.#squid(dt, ctx);
    if (this.id === 'shrimp') this.#shrimp(dt, ctx);
    this.face(dt, this.vel);
    this.animate(dt, Math.min(1, this.vel.length() / this.speed));
  }

  /** カニから離れすぎたら戻る。普段はカニの近くをうろうろ */
  #roam(dt, ctx, radius = 6) {
    const c = ctx.crab.root.position;
    this.wanderT -= dt;
    if (this.wanderT <= 0 || this.wander.distanceTo(c) > radius + 4) {
      const a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * radius;
      this.wander.set(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r);
      this.wanderT = 3 + Math.random() * 3;
      ctx.collide(this.wander, 1.0); // 障害物の中を目的地にしない
      if (ctx.world.path(this.pos, this.wander) === null) this.wander.copy(c);
    }
    if (this.moveTo(this.wander, dt, ctx, 1.2) === 'blocked') this.wanderT = 0;
  }

  // ホコウオ: 残骸を拾い、満杯になったら納品
  #fish(dt, ctx) {
    const CAP = ctx.hstat('fishCap');
    this.m.cargo.forEach((c, i) => (c.visible = i < Math.ceil(this.cargo.length * 6 / CAP)));
    const now = this.time;
    const items = ctx.loot.items;
    if (this.target && (!items.includes(this.target) || this.target.state !== 'rest')) this.target = null;
    // 拾いに行ける残骸を探す (少し間隔をあけて)
    this.searchT = (this.searchT || 0) - dt;
    if (!this.target && this.searchT <= 0 && this.cargo.length < CAP) {
      this.searchT = 0.4;
      this.target = this.#nearestItem(ctx, 30);
      if (this.target) this.target.claimed = this;
    }
    this.noLootT = this.target ? 0 : (this.noLootT || 0) + dt;
    const delivering = this.cargo.length >= CAP || (this.cargo.length > 0 && this.noLootT > 2.5);
    if (delivering) {
      // ハブは母船、ステージはそのステージの納品所へ
      const area = ctx.world.cur;
      const hub = area.id === 'hub';
      const dest = hub ? ctx.ship.pos : area.depot;
      const r = this.moveTo(dest, dt, ctx, hub ? ctx.ship.radius + 1.6 : area.depotR + 0.6);
      if (r === true) {
        ctx.payout(this.cargo, dest.clone().setY(hub ? 5 : 3), this.def.name);
        this.cargo = [];
      } else if (r === 'blocked') this.#roam(dt, ctx, 4);
      return;
    }
    if (this.target) {
      const r = this.moveTo(this.target.m.position, dt, ctx, 1.1);
      if (r === true) {
        this.cargo.push(this.target.tier);
        ctx.loot.take(this.target);
        ctx.sfx.pickup(0.2);
        this.target = null;
      } else if (r === 'blocked') {
        // 壁の向こうなど取れない残骸はしばらく無視
        this.ignore.set(this.target, now + 8);
        this.target.claimed = null;
        this.target = null;
      }
    } else this.#roam(dt, ctx, 7);
  }
  #nearestItem(ctx, range) {
    const c = ctx.crab.root.position;
    const cand = [];
    for (const it of ctx.loot.items) {
      if (it.state !== 'rest' || (it.claimed && it.claimed !== this)) continue;
      if ((this.ignore.get(it) || 0) > this.time) continue;
      const d = it.m.position.distanceTo(this.pos);
      if (d < range && it.m.position.distanceTo(c) < 40) cand.push([d, it]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    // 近い順に、壊れた壁を通って行けるものを選ぶ
    for (const [, it] of cand.slice(0, 12)) {
      if (ctx.world.path(this.pos, it.m.position) !== null) return it;
      this.ignore.set(it, this.time + 3);
    }
    return null;
  }

  // ヒヤリイカ: カニの近くの壁を凍らせ、少しダメージ
  #squid(dt, ctx) {
    if (this.wall && (!this.wall.alive || this.wall.area !== ctx.world.cur || this.wall.c.distanceTo(new THREE.Vector2(ctx.crab.root.position.x, ctx.crab.root.position.z)) > 16)) this.wall = null;
    if (!this.wall) this.wall = ctx.pickWall(this, 11);
    if (!this.wall) { this.#roam(dt, ctx, 5); return; }
    const w = this.wall;
    // 壁のカニ側 3.2m に立つ
    const c = ctx.crab.root.position;
    const n = new THREE.Vector2(-w.u.y, w.u.x);
    if ((c.x - w.c.x) * n.x + (c.z - w.c.y) * n.y < 0) n.negate();
    const off = ((this.time * 0.15) % 1 - 0.5) * w.hl;
    const stand = v3().set(w.c.x + n.x * 3.2 + w.u.x * off, 0, w.c.y + n.y * 3.2 + w.u.y * off);
    const there = this.moveTo(stand, dt, ctx, 1.0);
    if (there === 'blocked') { this.wall = null; return; }
    this.castT -= dt * (this.buffT > 0 ? ctx.buffK() : 1);
    if (there === true || this.pos.distanceTo(v3().set(w.c.x, 0, w.c.y)) < 6) {
      this.face(dt, v3().set(w.c.x - this.pos.x, 0, w.c.y - this.pos.z));
      if (this.castT <= 0) {
        this.castT = ctx.hstat('squidRate');
        ctx.iceShot(this, w);
      }
    }
  }

  // エビピリ: 電撃で加速、ビームで壁破壊
  #shrimp(dt, ctx) {
    this.#roam(dt, ctx, 6);
    const k = this.buffT > 0 ? ctx.buffK() : 1;
    this.zapT -= dt;
    this.beamT -= dt * k;
    if (this.zapT <= 0) { this.zapT = 9; ctx.zap(this); this.m.aura.material.opacity = 1; }
    this.m.aura.material.opacity = Math.max(0, this.m.aura.material.opacity - dt * 1.5);
    this.m.aura.scale.setScalar(1 + (1 - this.m.aura.material.opacity) * 6);
    if (this.beamT <= 0) {
      const w = ctx.pickWall(this, 10, this.pos);
      if (w) { this.beamT = 6; ctx.beam(this, w); } else this.beamT = 1;
    }
    for (const t of this.m.tips) t.material.color.setHex(Math.random() < 0.5 ? 0xfff4a0 : 0xffffff);
  }

  animate(dt, moving) {
    const m = this.m, t = this.time;
    if (this.id === 'fish') {
      m.legs.forEach((l, i) => (l.rotation.x = Math.sin(this.walk + i * Math.PI) * 0.7 * moving));
      m.body.position.y = Math.abs(Math.sin(this.walk)) * 0.1 * moving;
      m.body.rotation.z = Math.sin(this.walk) * 0.08 * moving;
    } else if (this.id === 'squid') {
      m.body.position.y = 0.4 + Math.sin(t * 2.5) * 0.15;
      m.tentacles.forEach(({ t: tt, a }, i) => {
        tt.rotation.x = Math.sin(t * 5 + i) * 0.3 + Math.sin(a) * 0.3;
        tt.rotation.z = -Math.cos(a) * 0.3;
      });
      m.body.rotation.x = moving * 0.3;
    } else {
      m.body.position.y = Math.abs(Math.sin(this.walk * 1.5)) * 0.08;
      m.legs.forEach((l, i) => (l.rotation.x = Math.sin(this.walk * 2 + i) * 0.6 * moving));
      m.body.rotation.x = Math.sin(t * 3) * 0.04;
    }
  }
}

// ---- 管理 ------------------------------------------------------------------
export class Helpers {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.list = HELPERS.map((d) => new Helper(d, scene));
    this.cages = {};
    this.shots = [];
    this.beams = [];
    // 檻に入れて各ステージの部屋に配置
    this.list.forEach((h, i) => {
      const area = world.areas[h.def.stage];
      const cand = area.cells.filter((c) => c.ring === 1 && c !== area.crystalCell);
      const cell = cand[(i * 2 + 1) % cand.length];
      h.cell = cell;
      h.pos.set(cell.center.x, 0, cell.center.y);
      const cage = buildCage();
      cage.g.position.copy(h.pos);
      scene.add(cage.g);
      this.cages[h.id] = cage;
      area.circles.push({ x: h.pos.x, z: h.pos.z, r: 1.6, cage: h.id });
    });
  }

  get active() { return this.list.filter((h) => h.state !== 'caged'); }

  /** 仲間になる */
  free(h) {
    const area = this.world.areas[h.def.stage];
    const cage = this.cages[h.id];
    this.scene.remove(cage.g);
    area.circles = area.circles.filter((c) => c.cage !== h.id);
    h.state = 'work';
  }

  /** セーブから復元: 檻をなくして非表示に */
  restore(h) {
    this.free(h);
    h.group.visible = false;
  }

  /** エリアに着いたら近くに並べる */
  arrive(crabPos) {
    this.active.forEach((h, i) => {
      if (h.state === 'away') h.state = 'work';
      h.group.visible = true;
      h.areaId = this.world.cur.id;
      h.target = null; h.wall = null;
      h.placeNear(crabPos, i, this.world);
    });
  }
  hideActive() { for (const h of this.active) h.group.visible = false; }

  update(dt, ctx, playing) {
    for (const h of this.list) {
      if (h.state === 'caged') { h.update(dt, ctx); continue; }
      if (!playing || h.areaId !== this.world.cur.id) continue;
      h.update(dt, ctx);
    }
    for (const c of Object.values(this.cages)) c.mark.position.y = 3.6 + Math.sin(performance.now() / 300) * 0.2;
    // 氷の弾
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt / 0.45;
      s.m.position.lerpVectors(s.from, s.to, Math.min(1, s.t));
      s.m.position.y += Math.sin(Math.min(1, s.t) * Math.PI) * 1.2;
      s.m.rotation.x += dt * 10;
      if (s.t >= 1) { this.scene.remove(s.m); this.shots.splice(i, 1); s.done(); }
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      b.m.material.opacity = Math.max(0, b.life / b.max);
      b.m.scale.x = b.m.scale.z = 0.5 + Math.random();
      if (b.life <= 0) { this.scene.remove(b.m); b.m.material.dispose(); this.beams.splice(i, 1); }
    }
  }

  shoot(from, to, done) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0xbff4ff }));
    m.position.copy(from);
    this.scene.add(m);
    this.shots.push({ m, from: from.clone(), to: to.clone(), t: 0, done });
  }

  beam(from, to, color = 0xfff06a, life = 0.35, width = 0.12) {
    const d = to.clone().sub(from);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(width, width, d.length(), 8, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(from).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    this.scene.add(m);
    this.beams.push({ m, life, max: life });
  }
}

export function chunkColor(tier) { return TIERS[tier].chunk; }
