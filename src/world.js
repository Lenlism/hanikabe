import * as THREE from 'three';
import { toonMesh, toonMat } from './toon.js';

// ---- 壁の種類 ---------------------------------------------------------------
export const TIERS = [
  { name: 'チュートリアル壁', hp: 20,   value: 2,   pieces: 8,  tint: 0xffe2a0, chunk: 0xe6c070, map: '#f5d070' },
  { name: '石壁',     hp: 40,   value: 1,   pieces: 6,  tint: 0xffffff, chunk: 0x9d968a, map: '#b8b0a4' },
  { name: '砂岩壁',   hp: 130,  value: 4,   pieces: 8,  tint: 0xf0c890, chunk: 0xd7a868, map: '#e0b070' },
  { name: '花崗岩壁', hp: 450,  value: 15,  pieces: 10, tint: 0x9fc6e0, chunk: 0x7fa8c8, map: '#80aad0' },
  { name: '紫晶壁',   hp: 1600, value: 60,  pieces: 12, tint: 0xc4a0f0, chunk: 0xa078e0, map: '#a880e8' },
  { name: '黒曜壁',   hp: 6000, value: 220, pieces: 14, tint: 0x6a5a80, chunk: 0x4a3c60, map: '#6a5890' },
  { name: '星鉄壁',   hp: 24000, value: 850, pieces: 16, tint: 0x8fb0c0, chunk: 0x5f8090, map: '#7fa0b4' },
  { name: '虹晶壁',   hp: 90000, value: 3200, pieces: 18, tint: 0xffb0d8, chunk: 0xff80c0, map: '#ff90c8' },
  { name: '外殻壁',   hp: Infinity, solid: true, tint: 0x5a6070, map: '#3a3e48' },
  { name: 'ラスト壁', hp: Infinity, solid: true, last: true, tint: 0xa04050, map: '#e04050' },
];
export const T_TUT = 0, T_SOLID = 8, T_LAST = 9;

export const STAGES = [
  // tiers[i] = 内側から i 番目の輪の壁 (隣り合う部屋の内側の方で決まる)
  { id: 's1', name: '砂の巣', rings: 3, tiers: [1, 1, 2, 2],          pick: 5,  bg: 0xf2dcb0, floor: '#dcc79a', crystal: 0x5ff0ff },
  { id: 's2', name: '岩の巣', rings: 4, tiers: [2, 2, 3, 3, 4],       pick: 13, bg: 0xb4cde0, floor: '#b9bab2', crystal: 0x6aff9a },
  { id: 's3', name: '晶の巣', rings: 5, tiers: [4, 4, 5, 5, 6, 7],    pick: 22, bg: 0xd6c2f2, floor: '#c9bcd8', crystal: 0xff74ec },
];

const WALL_H = 3.6, WALL_T = 1.0, PILLAR_R = 0.85;
export const HUB_R = 15;
export const CLIFF_Z = -28;   // ラスト壁の先の崖のふち
export const STAGE_R = 13;

// ---- 手続き生成テクスチャ ---------------------------------------------
function brickCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#5f5a54';
  g.fillRect(0, 0, 256, 256);
  const rows = 6, rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 32;
    for (let x = -64; x < 256; x += 64) {
      const v = 150 + Math.random() * 35;
      g.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
      g.fillRect(x + off + 3, r * rh + 3, 58, rh - 6);
      for (let i = 0; i < 12; i++) {
        g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
        g.fillRect(x + off + 3 + Math.random() * 52, r * rh + 3 + Math.random() * (rh - 10), 6, 4);
      }
    }
  }
  return c;
}

function crackLines(g, n, seed) {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  g.strokeStyle = 'rgba(25,20,18,0.9)';
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let x = 128 + (rnd() - 0.5) * 60, y = 128 + (rnd() - 0.5) * 60;
    let a = rnd() * Math.PI * 2;
    g.lineWidth = 3 + rnd() * 2;
    g.beginPath();
    g.moveTo(x, y);
    const steps = 4 + Math.floor(rnd() * 4);
    for (let k = 0; k < steps; k++) {
      a += (rnd() - 0.5) * 1.2;
      x += Math.cos(a) * 22; y += Math.sin(a) * 22;
      g.lineTo(x, y);
      g.lineWidth = Math.max(1, g.lineWidth - 0.4);
    }
    g.stroke();
  }
}

function canvasTex(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}

function makeWallTextures() {
  const base = brickCanvas();
  return [0, 1, 2, 3].map((lv) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.drawImage(base, 0, 0);
    if (lv > 0) crackLines(g, lv * 4, 17);
    return canvasTex(c, 2, 1);
  });
}

function floorTexture(color, hex, rx = 0, ry = 0) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.07})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  if (hex) {
    // ハニカム模様の床タイル
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 3;
    const r = 32, w = r * 1.5, h = r * Math.sqrt(3);
    for (let i = -1; i < 7; i++) for (let j = -1; j < 6; j++) {
      const cx = i * w, cy = j * h + (i % 2 ? h / 2 : 0);
      g.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = (Math.PI / 3) * k;
        g[k ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a));
      }
      g.stroke();
    }
  }
  return canvasTex(c, rx || (hex ? 36 : 40), ry || rx || (hex ? 36 : 40));
}

export function labelTexture(lines, { w = 320, h = 150, bg = '#a8743f', fg = '#fff3c4' } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,.25)';
  g.lineWidth = 3;
  for (let y = 24; y < h; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((ln, i) => {
    const size = i === 0 ? 58 : 30;
    g.font = `bold ${size}px "M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif`;
    const y = lines.length === 1 ? h / 2 : i === 0 ? h * 0.38 : h * 0.78;
    g.lineWidth = i === 0 ? 10 : 7; g.strokeStyle = '#3a220d';
    g.strokeText(ln, w / 2, y);
    g.fillStyle = i === 0 ? fg : '#9ff4ff';
    g.fillText(ln, w / 2, y);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function sealTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.translate(128, 128);
  g.strokeStyle = '#ff5a6a';
  g.shadowColor = '#ff2040'; g.shadowBlur = 16;
  for (const [r, lw] of [[110, 8], [84, 5]]) {
    g.lineWidth = lw;
    g.beginPath();
    for (let k = 0; k <= 6; k++) {
      const a = (Math.PI / 3) * k + Math.PI / 6;
      g[k ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a));
    }
    g.stroke();
  }
  g.font = 'bold 96px "M PLUS Rounded 1c", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ff8a96';
  g.fillText('封', 0, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- 六角形ユーティリティ (フラットトップ / axial) -------------------------
export const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
export function hexCenter(q, r, R) {
  return new THREE.Vector2(R * 1.5 * q, R * Math.sqrt(3) * (r + q / 2));
}
export function pixelToHex(x, z, R) {
  const fx = (2 / 3) * x / R;
  const fz = (-1 / 3 * x + Math.sqrt(3) / 3 * z) / R;
  const fy = -fx - fz;
  let rx = Math.round(fx), ry = Math.round(fy), rz = Math.round(fz);
  const dx = Math.abs(rx - fx), dy = Math.abs(ry - fy), dz = Math.abs(rz - fz);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
  return { q: rx, r: rz };
}

/** 空から垂れるホース。curve: 根本(u=0) → 空(u=1)、padU が地上の乗り降り地点 */
function makeHose(scene, points, color = 0x3fa85a) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = toonMesh(new THREE.TubeGeometry(curve, 220, 0.32, 12), color);
  mesh.material = mesh.material.clone();
  scene.add(mesh);
  return { curve, mesh, padU: 0 };
}

// ---- エリア (ハブ / ステージ) -------------------------------------------
class Area {
  constructor(id, name, origin, R) {
    this.id = id; this.name = name; this.origin = origin; this.R = R;
    this.walls = []; this.circles = []; this.cells = [];
    this.pillars = new Map();
    this.bg = 0x9fd8e8;
  }
  cellOf(p) {
    const h = pixelToHex(p.x - this.origin.x, p.z - this.origin.z, this.R);
    return this.cells.find((c) => c.q === h.q && c.r === h.r) || null;
  }
}

// ---- ワールド ---------------------------------------------------------
export class World {
  constructor(scene) {
    this.scene = scene;
    this.wallTex = makeWallTextures();
    this.time = 0;
    this.torches = [];
    this.depotRims = [];
    this.areas = {};
    this.pillarGeo = new THREE.CylinderGeometry(PILLAR_R, PILLAR_R * 1.1, WALL_H + 0.5, 6);
    this.pillarMat = new THREE.MeshLambertMaterial({ color: 0x4d4944 });
    this.capGeo = new THREE.CylinderGeometry(PILLAR_R * 1.25, PILLAR_R * 1.25, 0.25, 6);
    this.capMat = new THREE.MeshLambertMaterial({ color: 0xe8b84a });
    this.iceMat = new THREE.MeshLambertMaterial({ color: 0xbff0ff, emissive: 0x3a90b0, transparent: true, opacity: 0.55, depthWrite: false });
    this.solidMat = new THREE.MeshLambertMaterial({ map: this.wallTex[0], color: TIERS[T_SOLID].tint });

    this.#buildHub();
    STAGES.forEach((s, i) => this.#buildStage(s, i));
    this.cur = this.areas.hub;
  }

  get walls() { return this.cur.walls; }
  /** 今のエリアの壊せる壁 [残り, 全部] */
  areaWalls(area = this.cur) {
    let left = 0, all = 0;
    for (const w of area.walls) if (!TIERS[w.tier].solid) { all++; if (w.alive) left++; }
    return [left, all];
  }
  /** 壊せる壁のうち残っている数 (全エリア) */
  get wallsLeft() {
    let n = 0;
    for (const a of Object.values(this.areas)) for (const w of a.walls) if (w.alive && !TIERS[w.tier].solid) n++;
    return n;
  }
  setArea(id) { this.cur = this.areas[id]; }

  // ---- 壁と柱 ----
  #pillar(area, v) {
    const k = `${Math.round(v.x * 10)},${Math.round(v.y * 10)}`;
    if (area.pillars.has(k)) return area.pillars.get(k);
    const p = new THREE.Mesh(this.pillarGeo, this.pillarMat);
    p.position.set(v.x, (WALL_H + 0.5) / 2, v.y);
    p.castShadow = p.receiveShadow = true;
    const cap = new THREE.Mesh(this.capGeo, this.capMat);
    cap.position.y = (WALL_H + 0.5) / 2 + 0.1;
    p.add(cap);
    this.scene.add(p);
    const circle = { x: v.x, z: v.y, r: PILLAR_R };
    area.circles.push(circle);
    const rec = { mesh: p, circle, walls: [] };
    area.pillars.set(k, rec);
    return rec;
  }

  #wall(area, a, b, tier) {
    const pa = this.#pillar(area, a), pb = this.#pillar(area, b);
    const T = TIERS[tier];
    const full = a.distanceTo(b);
    const len = full - PILLAR_R * 1.2;
    const geo = new THREE.BoxGeometry(len, WALL_H, WALL_T);
    const mat = T.solid && !T.last ? this.solidMat : new THREE.MeshLambertMaterial({
      map: this.wallTex[0], color: T.tint, emissive: 0xffd9a0, emissiveIntensity: 0,
    });
    const m = new THREE.Mesh(geo, mat);
    const cx = (a.x + b.x) / 2, cz = (a.y + b.y) / 2;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    m.position.set(cx, WALL_H / 2, cz);
    m.rotation.y = -ang;
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    const w = {
      id: `${area.id}:${area.walls.length}`, area, tier, mesh: m, maxHp: T.hp, hp: T.hp, alive: true, shake: 0, flash: 0,
      home: m.position.clone(), a: a.clone(), b: b.clone(),
      c: new THREE.Vector2(cx, cz), u: new THREE.Vector2(Math.cos(ang), Math.sin(ang)),
      hl: len / 2, ht: WALL_T / 2, h: WALL_H,
    };
    area.walls.push(w);
    w.pillars = [pa, pb];
    pa.walls.push(w); pb.walls.push(w);
    return w;
  }

  /** cells: [{q,r,ring}] のハニカムを作る。tierOf(ringsOfAdjacentCells) */
  #honeycomb(area, cells, tierOf) {
    const R = area.R, o = area.origin;
    const edges = new Map();
    const key = (v) => `${Math.round(v.x * 100)},${Math.round(v.y * 100)}`;
    for (const cell of cells) {
      const c = hexCenter(cell.q, cell.r, R).add(new THREE.Vector2(o.x, o.z));
      cell.center = c;
      area.cells.push(cell);
      const vs = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        vs.push(new THREE.Vector2(c.x + R * Math.cos(a), c.y + R * Math.sin(a)));
      }
      cell.verts = vs;
      for (let i = 0; i < 6; i++) {
        const a = vs[i], b = vs[(i + 1) % 6];
        const k = [key(a), key(b)].sort().join('|');
        if (!edges.has(k)) edges.set(k, { a, b, cells: [], side: i });
        edges.get(k).cells.push(cell);
      }
    }
    for (const c of cells) c.links = [];
    for (const e of edges.values()) {
      const w = this.#wall(area, e.a, e.b, tierOf(e));
      w.cells = e.cells;
      if (e.cells.length === 2) {
        e.cells[0].links.push({ w, to: e.cells[1] });
        e.cells[1].links.push({ w, to: e.cells[0] });
      }
    }
  }

  #floor(area, color, size, hex) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: floorTexture(color, hex, size / (hex ? 8.9 : 5)) }));
    f.rotation.x = -Math.PI / 2;
    f.position.copy(area.origin);
    f.receiveShadow = true;
    this.scene.add(f);
  }

  // ---- ハブ ----
  #buildHub() {
    const hub = new Area('hub', '母船の部屋', new THREE.Vector3(0, 0, 0), HUB_R);
    hub.bg = 0x9fd8e8;
    this.areas.hub = hub;
    // 床はラスト壁の先の崖で途切れる
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(320, 160 - CLIFF_Z), new THREE.MeshLambertMaterial({ map: floorTexture('#cdbf9e', true, 36, 36 * (160 - CLIFF_Z) / 320) }));
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(0, 0, (160 + CLIFF_Z) / 2);
    fl.receiveShadow = true;
    this.scene.add(fl);
    // 正面(+Z)の辺 = チュートリアル壁、背面(-Z) = ラスト壁、他は壊せない
    this.#honeycomb(hub, [{ q: 0, r: 0, ring: 0 }], (e) => (e.side === 1 ? T_TUT : e.side === 4 ? T_LAST : T_SOLID));
    this.tutorialWall = hub.walls.find((w) => w.tier === T_TUT);
    this.lastWall = hub.walls.find((w) => w.tier === T_LAST);

    // チュートリアル壁の裏の小部屋
    const v = (x, z) => new THREE.Vector2(x, z);
    const a = this.tutorialWall.a, b = this.tutorialWall.b;
    const [L, Rt] = a.x < b.x ? [a, b] : [b, a];
    const d = 4.5;
    this.#wall(hub, L, v(L.x + 2.5, L.y + d), T_SOLID);
    this.#wall(hub, v(L.x + 2.5, L.y + d), v(Rt.x - 2.5, Rt.y + d), T_SOLID);
    this.#wall(hub, v(Rt.x - 2.5, Rt.y + d), Rt, T_SOLID);

    // ラスト壁の封印
    const seal = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({ map: sealTexture(), transparent: true, depthWrite: false }));
    seal.position.set(this.lastWall.c.x, 1.9, this.lastWall.c.y + 0.56);
    this.scene.add(seal);
    this.seal = seal;
    this.lastWall.mesh.material.color.setHex(0x7a3040);

    this.#cliff(hub);

    // 納品所の松明 (母船のハッチ両脇)
    for (const s of [-1, 1]) this.#torch(hub, s * 3.4, 6.2);

    // ステージへのホース (母船から伸びる)。最初は縮んでいる
    this.hubHoses = {};
    const angs = [150, 30, 270];
    STAGES.forEach((st, i) => {
      const a = THREE.MathUtils.degToRad(angs[i]);
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const pad = dir.clone().multiplyScalar(9.5);
      const P = (k, y) => dir.clone().multiplyScalar(k).add(new THREE.Vector3(0, y, 0));
      const hose = makeHose(this.scene, [
        P(3.4, 1.8), P(4.8, 0.35), pad.clone().setY(0.35), pad.clone().addScaledVector(dir, 0.5).setY(3),
        pad.clone().addScaledVector(dir, 2.5).setY(18), pad.clone().addScaledVector(dir, 7).setY(48),
        pad.clone().addScaledVector(dir, 13).setY(95),
      ]);
      // 乗り降り地点 (地上のパッド) を探す
      let best = 0, bd = Infinity;
      for (let u = 0; u <= 1; u += 0.002) {
        const d2 = hose.curve.getPointAt(u).distanceTo(pad.clone().setY(0.35));
        if (d2 < bd) { bd = d2; best = u; }
      }
      hose.padU = best;
      hose.pad = pad;
      hose.dir = dir;
      hose.grow = 0;
      hose.mesh.geometry.setDrawRange(0, 0);
      // 乗り場のパッドと看板
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.14, 6), new THREE.MeshLambertMaterial({ color: 0x5aa86a }));
      plate.position.copy(pad).setY(0.07);
      plate.receiveShadow = true;
      this.scene.add(plate);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.22), new THREE.MeshLambertMaterial({ map: labelTexture([st.name]) }));
      sign.position.copy(pad).addScaledVector(dir, 1.4).setY(3.2);
      sign.lookAt(0, 3.2, 0);
      this.scene.add(sign);
      hose.sign = sign; hose.plate = plate;
      plate.visible = sign.visible = false;
      this.hubHoses[st.id] = hose;
    });
  }

  /** ラスト壁の先: 岩棚と崖。見えない柵で落ちないようにする */
  #cliff(hub) {
    const z0 = this.lastWall.c.y; // ≒ -13
    const face = new THREE.Mesh(new THREE.BoxGeometry(320, 200, 6), new THREE.MeshLambertMaterial({ color: 0x8a7458 }));
    face.position.set(0, -100.02, CLIFF_Z - 3);
    this.scene.add(face);
    // ふちの岩
    for (let x = -150; x <= 150; x += 3.2 + Math.random() * 2) {
      const r = toonMesh(new THREE.DodecahedronGeometry(0.6 + Math.random() * 0.7, 0), 0x9a8466, { outline: Math.abs(x) < 30 });
      r.position.set(x, 0.1, CLIFF_Z + 0.3 + Math.random() * 0.6);
      r.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      this.scene.add(r);
    }
    // 崖の下に立つ遠くの岩柱
    for (let i = 0; i < 30; i++) {
      const top = -40 + Math.random() * 50, h = 200;
      const rad = 4 + Math.random() * 9;
      const col = toonMesh(new THREE.CylinderGeometry(rad, rad * 1.3, h, 6), [0xa08868, 0x8a7a64, 0xb49a74][i % 3], { outline: i < 12, shadow: false });
      const near = i < 12;
      col.position.set((Math.random() - 0.5) * (near ? 140 : 360), top - h / 2, CLIFF_Z - (near ? 22 + Math.random() * 60 : 90 + Math.random() * 200));
      col.rotation.y = Math.random();
      this.scene.add(col);
    }
    // 見えない柵 (岩棚の外へ出られない)
    const P = (x, z) => new THREE.Vector2(x, z);
    const W = 13, e = CLIFF_Z + 1.2;
    hub.fences = [[P(-7.5, z0), P(-W, z0)], [P(-W, z0), P(-W, e)], [P(-W, e), P(W, e)], [P(W, e), P(W, z0)], [P(W, z0), P(7.5, z0)]];
  }

  setSignCrystal(stageId) {
    const st = STAGES.find((s) => s.id === stageId);
    const h = this.hubHoses[stageId];
    h.sign.material.map = labelTexture([st.name, '◆ クリスタル入手']);
  }

  /** ホースを伸ばす (k: 0..1) */
  setHoseGrow(k) {
    for (const h of Object.values(this.hubHoses)) {
      h.grow = k;
      const g = h.mesh.geometry;
      g.setDrawRange(0, Math.floor(g.index.count * k / 6) * 6);
      h.plate.visible = h.sign.visible = k > 0.3;
    }
  }

  // ---- ステージ ----
  #buildStage(st, i) {
    const origin = new THREE.Vector3(600 * (i + 1), 0, 0);
    const area = new Area(st.id, st.name, origin, STAGE_R);
    area.bg = st.bg;
    area.stage = st;
    this.areas[st.id] = area;
    this.#floor(area, st.floor, Math.ceil((st.rings * 1.5 + 1) * STAGE_R * 2 + 80), false);
    const cells = [];
    for (let q = -st.rings; q <= st.rings; q++) for (let r = -st.rings; r <= st.rings; r++) {
      const d = hexDist(q, r);
      if (d <= st.rings) cells.push({ q, r, ring: d });
    }
    this.#honeycomb(area, cells, (e) => (e.cells.length === 1 ? T_SOLID : st.tiers[Math.min(...e.cells.map((c) => c.ring))]));

    // 桶とホース
    const tubPos = origin.clone().add(new THREE.Vector3(5, 0, 2));
    this.#tub(area, tubPos);
    const P = (x, y, z) => tubPos.clone().add(new THREE.Vector3(x, y, z));
    area.hose = makeHose(this.scene, [P(0, 1.0, 0), P(0.2, 2.4, 0.2), P(1.0, 5.5, 1.2), P(3, 16, 4), P(6, 40, 9), P(10, 80, 16)]);
    area.tubPos = tubPos;
    area.land = origin.clone().add(new THREE.Vector3(-1.5, 0, -2.5));
    this.#depot(area, tubPos);

    // クリスタル (一番外側の部屋のどこか)
    const outer = area.cells.filter((c) => c.ring === st.rings);
    const cell = outer[st.pick % outer.length];
    area.crystalCell = cell;
    const pos = new THREE.Vector3(cell.center.x, 0, cell.center.y);
    const g = new THREE.Group();
    g.position.copy(pos);
    const ped = toonMesh(new THREE.CylinderGeometry(1.3, 1.6, 0.6, 6), 0x8a8478);
    ped.position.y = 0.3;
    g.add(ped);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: st.crystal, emissive: st.crystal, emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.1, flatShading: true }));
    gem.scale.set(0.8, 1.4, 0.8);
    gem.position.y = 2.4;
    g.add(gem);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.2, 70, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: st.crystal, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    beam.position.y = 35;
    g.add(beam);
    const light = new THREE.PointLight(st.crystal, 25, 14, 1.5);
    light.position.y = 2.5;
    g.add(light);
    this.scene.add(g);
    area.crystal = { group: g, gem, beam, pos, taken: false };
    area.circles.push({ x: pos.x, z: pos.z, r: 1.4 });
  }

  takeCrystal(area) {
    const c = area.crystal;
    c.taken = true;
    c.beam.visible = false;
    c.gem.visible = false;
    c.group.children.find((o) => o.isPointLight).visible = false;
  }

  #tub(area, pos) {
    const tub = new THREE.Group();
    const prof = [[0, 0], [1.35, 0], [1.5, 0.15], [1.62, 1.35], [1.45, 1.35], [1.32, 0.2], [0, 0.2]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    tub.add(toonMesh(new THREE.LatheGeometry(prof, 32), 0xb07a45));
    for (const y of [0.35, 1.05]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.55 + (y - 0.35) * 0.08, 0.06, 8, 40), toonMat(0x5a5e66));
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      tub.add(band);
    }
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.42, 32), new THREE.MeshLambertMaterial({ color: 0x3fb4d8, emissive: 0x0a3a50 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = 1.08;
    tub.add(water);
    tub.position.copy(pos);
    this.scene.add(tub);
    area.circles.push({ x: pos.x, z: pos.z, r: 1.65 });
  }

  #torch(area, x, z) {
    const g = new THREE.Group();
    g.position.set(area.origin.x + x, 0, area.origin.z + z);
    const stick = toonMesh(new THREE.CylinderGeometry(0.1, 0.14, 2.4, 8), 0x6e4521);
    stick.position.y = 1.2;
    g.add(stick);
    const cup = toonMesh(new THREE.CylinderGeometry(0.32, 0.16, 0.35, 8), 0x3e3f44);
    cup.position.y = 2.5;
    g.add(cup);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 10), new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, opacity: 0.9 }));
    flame.position.y = 3.05;
    g.add(flame);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.5, 8), new THREE.MeshBasicMaterial({ color: 0xfff2a0 }));
    core.position.y = 2.9;
    g.add(core);
    const light = new THREE.PointLight(0xff9a3c, 18, 14, 1.6);
    light.position.y = 3.2;
    g.add(light);
    this.scene.add(g);
    this.torches.push({ flame, core, light, seed: Math.random() * 10 });
    area.circles.push({ x: g.position.x, z: g.position.z, r: 0.35 });
  }

  // ---- 判定 ----
  /** 点(半径付き)に当たる壁 (壊せない壁も含む) */
  wallAt(p, r = 0.3) {
    let best = null, bestD = Infinity;
    for (const w of this.cur.walls) {
      if (!w.alive || p.y > w.h + r) continue;
      const dx = p.x - w.c.x, dz = p.z - w.c.y;
      const lu = dx * w.u.x + dz * w.u.y;
      const lv = -dx * w.u.y + dz * w.u.x;
      if (Math.abs(lu) < w.hl + r && Math.abs(lv) < w.ht + r && Math.abs(lv) < bestD) { bestD = Math.abs(lv); best = w; }
    }
    return best;
  }

  #closest(w, x, z) {
    const dx = x - w.c.x, dz = z - w.c.y;
    const lu = THREE.MathUtils.clamp(dx * w.u.x + dz * w.u.y, -w.hl, w.hl);
    const lv = THREE.MathUtils.clamp(-dx * w.u.y + dz * w.u.x, -w.ht, w.ht);
    return [w.c.x + w.u.x * lu - w.u.y * lv, w.c.y + w.u.y * lu + w.u.x * lv];
  }

  /** 範囲内の壊せる壁 */
  wallsNear(p, r) {
    return this.cur.walls.filter((w) => {
      if (!w.alive || TIERS[w.tier].solid) return false;
      const [cx, cz] = this.#closest(w, p.x, p.z);
      return Math.hypot(p.x - cx, p.z - cz) < r;
    });
  }

  /** 円と壁・柱などの押し戻し */
  collide(pos, r, extra = []) {
    for (const w of this.cur.walls) {
      if (!w.alive) continue;
      const dx = pos.x - w.c.x, dz = pos.z - w.c.y;
      if (dx * dx + dz * dz > (w.hl + r + 1) ** 2) continue;
      const [cx, cz] = this.#closest(w, pos.x, pos.z);
      const ex = pos.x - cx, ez = pos.z - cz;
      const d2 = ex * ex + ez * ez;
      if (d2 < r * r) {
        const d = Math.sqrt(d2) || 0.0001;
        pos.x += (ex / d) * (r - d);
        pos.z += (ez / d) * (r - d);
      }
    }
    for (const [a, b] of this.cur.fences || []) {
      const abx = b.x - a.x, abz = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((pos.x - a.x) * abx + (pos.z - a.y) * abz) / (abx * abx + abz * abz)));
      const ex = pos.x - (a.x + abx * t), ez = pos.z - (a.y + abz * t);
      const d = Math.hypot(ex, ez);
      if (d < r) { const k = d || 0.0001; pos.x += (ex / k) * (r - d); pos.z += (ez / k) * (r - d); }
    }
    for (const c of [...this.cur.circles, ...extra]) {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const d = Math.hypot(dx, dz), m = r + c.r;
      if (d < m) {
        const k = d || 0.0001;
        pos.x += (dx / k) * (m - d);
        pos.z += (dz / k) * (m - d);
      }
    }
  }

  /** ダメージ。壊れたら true。壊せない壁は何もしない */
  damage(w, amount) {
    if (!w.alive) return false;
    w.shake = 0.18;
    // 光り方はおだやかに積み上げる (速く殴っても点滅しない。殴り続けると明るいまま)
    w.flash = Math.min(1, w.flash + 0.45);
    if (TIERS[w.tier].solid) return false;
    w.hp -= amount;
    const ratio = Math.max(0, w.hp / w.maxHp);
    const lv = ratio > 0.75 ? 0 : ratio > 0.5 ? 1 : ratio > 0.25 ? 2 : 3;
    w.mesh.material.map = this.wallTex[lv];
    if (w.hp <= 0) { this.remove(w); return true; }
    return false;
  }

  remove(w) {
    if (w.ice) w.ice.visible = false;
    w.frozenT = 0;
    w.alive = false;
    w.hp = 0;
    w.mesh.visible = false;
    // つながる壁が全部なくなった柱も消す
    for (const pl of w.pillars || []) {
      if (pl.mesh.visible && pl.walls.every((x) => !x.alive)) {
        pl.mesh.visible = false;
        w.area.circles = w.area.circles.filter((c) => c !== pl.circle);
      }
    }
  }

  /**
   * from → to の道順 (壊れた壁を通る)。同じ部屋なら []、たどり着けなければ null。
   * 部屋の外(ハブの小部屋など)はまっすぐ進む。
   */
  path(from, to, area = this.cur) {
    const cf = area.cellOf(from), ct = area.cellOf(to);
    if (!cf || !ct || cf === ct) return [];
    const prev = new Map([[cf, null]]);
    const queue = [cf];
    while (queue.length) {
      const c = queue.shift();
      if (c === ct) break;
      for (const l of c.links) {
        if (l.w.alive || prev.has(l.to)) continue;
        prev.set(l.to, { from: c, w: l.w });
        queue.push(l.to);
      }
    }
    if (!prev.has(ct)) return null;
    const pts = [];
    for (let c = ct; prev.get(c); c = prev.get(c).from) {
      const w = prev.get(c).w;
      pts.unshift(new THREE.Vector3(w.c.x, 0, w.c.y));
    }
    return pts;
  }

  /** ステージの納品所 (六角の石板 + 松明 + 看板) */
  /** ステージの納品所 = 桶。足元の六角板 + 松明 + 看板 */
  #depot(area, pos) {
    area.depot = pos;
    area.depotR = 2.6;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.1, 6), new THREE.MeshLambertMaterial({ color: 0x8b8478 }));
    plate.position.copy(pos).setY(0.05);
    plate.receiveShadow = true;
    this.scene.add(plate);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.1, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffcf4a }));
    rim.rotation.x = Math.PI / 2;
    rim.position.copy(pos).setY(0.12);
    this.scene.add(rim);
    this.depotRims.push(rim);
    // どこからでも見える光の柱 (桶の目印)
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.6, 90, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.2, fog: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    beacon.position.copy(pos).setY(45);
    this.scene.add(beacon);
    area.beacon = beacon;
    const out = pos.clone().sub(area.origin).setY(0).normalize();
    const side = new THREE.Vector3(-out.z, 0, out.x);
    for (const s of [-1, 1]) {
      const t = pos.clone().addScaledVector(side, s * 3.4).addScaledVector(out, 0.6).sub(area.origin);
      this.#torch(area, t.x, t.z);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.0), new THREE.MeshLambertMaterial({ map: labelTexture(['納品所']), side: THREE.DoubleSide }));
    sign.position.copy(pos).addScaledVector(out, 2.4).setY(2.7);
    sign.lookAt(area.origin.x, 2.7, area.origin.z);
    this.scene.add(sign);
  }

  findWall(id) {
    const [aid] = id.split(':');
    return this.areas[aid]?.walls.find((w) => w.id === id);
  }

  /** クリスタルが揃った: 封印を解く */
  unseal() {
    this.sealOff = true;
    this.lastWall.mesh.material.color.setHex(0xe05a6a);
  }

  update(dt) {
    this.time += dt;
    for (const w of this.cur.walls) {
      if (!w.alive) continue;
      if (w.frozenT > 0) {
        w.frozenT -= dt;
        if (!w.ice) {
          w.ice = new THREE.Mesh(w.mesh.geometry, this.iceMat);
          w.ice.scale.set(1.04, 1.04, 1.5);
          w.mesh.add(w.ice);
        }
        w.ice.visible = w.frozenT > 0;
        if (w.frozenT < 1.5) w.ice.visible = Math.sin(this.time * 20) > 0;
      } else if (w.ice) w.ice.visible = false;
      if (w.shake > 0) {
        w.shake = Math.max(0, w.shake - dt);
        const a = w.shake * 0.6;
        w.mesh.position.set(w.home.x + (Math.random() - 0.5) * a, w.home.y, w.home.z + (Math.random() - 0.5) * a);
      } else if (w.flash > 0) {
        w.mesh.position.copy(w.home);
      }
      const mat = w.mesh.material;
      if (this.radar > 0 && !TIERS[w.tier].solid && mat.emissive) {
        // 壁レーダー: 壊せる壁を水色に光らせる
        if (!w.radarOn) { w.radarOn = true; mat.emissive.setHex(0x3fd8ff); }
        w.flash = Math.max(0, w.flash - dt * 2.5);
        mat.emissiveIntensity = Math.min(1, this.radar) * (0.38 + Math.sin(this.time * 6) * 0.14) + w.flash * 0.15;
        continue;
      }
      if (w.radarOn) { w.radarOn = false; mat.emissive.setHex(0xffd9a0); mat.emissiveIntensity = 0; }
      if (w.flash > 0 && mat.emissive) {
        w.flash = Math.max(0, w.flash - dt * 2.5);
        mat.emissiveIntensity = w.flash * 0.22;
      } else w.flash = 0;
    }
    for (const r of this.depotRims) r.material.color.setHSL(0.12, 1, 0.55 + Math.sin(this.time * 3) * 0.12);
    for (const t of this.torches) {
      const f = Math.sin(this.time * 13 + t.seed) * 0.5 + Math.sin(this.time * 7.3 + t.seed * 2) * 0.5;
      t.flame.scale.set(1 + f * 0.08, 1 + f * 0.18, 1 + f * 0.08);
      t.core.scale.y = 1 - f * 0.12;
      t.light.intensity = 18 + f * 5;
    }
    // 封印
    if (this.sealOff) {
      this.seal.material.opacity = Math.max(0, this.seal.material.opacity - dt * 0.8);
      this.seal.visible = this.seal.material.opacity > 0;
      if (this.lastWall.alive) this.lastWall.mesh.material.emissive.setHex(0xff3050), this.lastWall.mesh.material.emissiveIntensity = 0.25 + Math.sin(this.time * 4) * 0.15;
    } else {
      this.seal.material.opacity = 0.75 + Math.sin(this.time * 3) * 0.25;
    }
    for (const a of Object.values(this.areas)) {
      if (!a.crystal || a.crystal.taken) continue;
      a.crystal.gem.rotation.y += dt * 1.2;
      a.crystal.gem.position.y = 2.4 + Math.sin(this.time * 2) * 0.2;
    }
  }
}
