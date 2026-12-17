import { TIERS, T_SOLID, T_LAST } from './world.js';

/** 六角形のミニマップ。カメラの向きが上になるよう回転する */
export class Minimap {
  constructor(canvas) {
    this.cv = canvas;
    this.g = canvas.getContext('2d');
    this.size = canvas.width / 2; // 高解像度キャンバス(2倍)
    this.range = 34; // 半径何mを表示するか
    this.zoom = 1;   // レーダー中は引いて全体を見せる
    this.radar = 0;  // レーダーの残り時間
    this.linkCache = { key: '', set: new Set() };
  }

  /** 行ったことはないが、壊れた壁でつながっている部屋 */
  #linked(area, seen) {
    let dead = 0;
    for (const w of area.walls) if (!w.alive) dead++;
    const key = `${area.id}:${dead}:${seen.size}`;
    if (this.linkCache.key === key) return this.linkCache.set;
    const out = new Set();
    const q = area.cells.filter((c) => seen.has(`${c.q},${c.r}`));
    const done = new Set(q);
    while (q.length) {
      const c = q.pop();
      for (const l of c.links || []) {
        if (l.w.alive || done.has(l.to)) continue;
        done.add(l.to);
        out.add(`${l.to.q},${l.to.r}`);
        q.push(l.to);
      }
    }
    this.linkCache = { key, set: out };
    return out;
  }

  draw({ world, crab, camYaw, loot, ship, state, hubHosesOpen, helpers }) {
    const g = this.g, S = this.size, C = S / 2;
    const area = world.cur;
    // レーダー中はエリア全体が入るまで引く
    const want = this.radar > 0 && area.stage ? Math.max(this.range, area.R * (area.stage.rings * 1.5 + 1) * 1.15) / this.range : 1;
    this.zoom += (want - this.zoom) * 0.12;
    const range = this.range * this.zoom;
    const sc = (C - 8) / range;
    const cx = crab.root.position.x, cz = crab.root.position.z;
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
    const P = (x, z) => {
      const dx = x - cx, dz = z - cz;
      return [C + (dx * rx + dz * rz) * sc, C - (dx * fx + dz * fz) * sc];
    };

    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, S, S);
    g.save();
    // 六角形でクリップ
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 3) * k + Math.PI / 6;
      g[k ? 'lineTo' : 'moveTo'](C + (C - 2) * Math.cos(a), C + (C - 2) * Math.sin(a));
    }
    g.closePath();
    g.fillStyle = 'rgba(20,16,12,0.82)';
    g.fill();
    g.clip();

    // 部屋 (行ったことのある部屋は明るく)
    // 壊れた壁でつながった部屋は、まだ入っていなくても色を変える
    const seen = new Set(state.seen[area.id] || []);
    const linked = this.#linked(area, seen);
    for (const cell of area.cells) {
      g.beginPath();
      cell.verts.forEach((v, i) => { const [x, y] = P(v.x, v.y); g[i ? 'lineTo' : 'moveTo'](x, y); });
      g.closePath();
      const k = `${cell.q},${cell.r}`;
      g.fillStyle = seen.has(k) || area.id === 'hub' ? 'rgba(240,220,170,0.38)' : linked.has(k) ? 'rgba(150,215,225,0.26)' : 'rgba(255,255,255,0.06)';
      g.fill();
    }

    // 壁
    g.lineCap = 'round';
    for (const w of area.walls) {
      if (!w.alive) continue;
      const [x1, y1] = P(w.a.x, w.a.y), [x2, y2] = P(w.b.x, w.b.y);
      const lit = this.radar > 0 && !TIERS[w.tier].solid;
      g.strokeStyle = lit ? '#5fe8ff' : TIERS[w.tier].map;
      g.lineWidth = w.tier === T_LAST ? 5 : w.tier === T_SOLID ? 4 : lit ? 4.5 : 3.2;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }

    // 残骸
    const pulse = this.radar > 0 ? 3 + Math.sin(performance.now() / 120) * 1.2 : 1.5;
    g.fillStyle = this.radar > 0 ? '#fff27a' : '#ffe680';
    for (const it of loot.items) {
      const p = it.m.position;
      if (Math.abs(p.x - cx) > range * 1.5 || Math.abs(p.z - cz) > range * 1.5) continue;
      const [x, y] = P(p.x, p.z);
      g.fillRect(x - pulse, y - pulse, pulse * 2, pulse * 2);
    }

    const icon = (x, z, color, r, shape = 'circle', label) => {
      const [px, py] = P(x, z);
      g.fillStyle = color;
      g.strokeStyle = '#1b1410';
      g.lineWidth = 2;
      g.beginPath();
      if (shape === 'diamond') { g.moveTo(px, py - r); g.lineTo(px + r * 0.7, py); g.lineTo(px, py + r); g.lineTo(px - r * 0.7, py); g.closePath(); }
      else g.arc(px, py, r, 0, Math.PI * 2);
      g.fill(); g.stroke();
      if (label) {
        g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff';
        g.fillText(label, px, py + r + 10);
      }
    };

    if (area.id === 'hub') {
      icon(ship.pos.x, ship.pos.z, '#6f93a0', 9, 'circle', '母船');
      if (hubHosesOpen) for (const h of Object.values(world.hubHoses)) icon(h.pad.x, h.pad.z, '#3fa85a', 5);
    } else {
      // 桶: 表示範囲の外なら、ふちに寄せて方向を示す
      const [tx, ty] = P(area.tubPos.x, area.tubPos.z);
      const dx = tx - C, dy = ty - C, d = Math.hypot(dx, dy), lim = C - 16;
      if (d <= lim) icon(area.tubPos.x, area.tubPos.z, '#ffc83a', 7, 'circle', '桶・納品');
      else {
        const ex = C + (dx / d) * lim, ey = C + (dy / d) * lim;
        g.save();
        g.translate(ex, ey);
        g.rotate(Math.atan2(dy, dx));
        g.fillStyle = '#ffc83a'; g.strokeStyle = '#1b1410'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(9, 0); g.lineTo(-5, -7); g.lineTo(-2, 0); g.lineTo(-5, 7); g.closePath();
        g.fill(); g.stroke();
        g.restore();
        g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffe9a0';
        g.fillText('桶', ex - (dx / d) * 14, ey - (dy / d) * 14 + 4);
      }
      const c = area.crystal;
      const cellSeen = seen.has(`${area.crystalCell.q},${area.crystalCell.r}`);
      if (!c.taken && cellSeen) icon(c.pos.x, c.pos.z, '#' + area.stage.crystal.toString(16).padStart(6, '0'), 7, 'diamond');
    }
    // 仲間
    for (const h of helpers.list) {
      if (h.state === 'caged') {
        if (h.def.stage === area.id && seen.has(`${h.cell.q},${h.cell.r}`)) icon(h.pos.x, h.pos.z, '#ffc83a', 6, 'circle', '!');
      } else if (h.areaId === area.id && h.group.visible) icon(h.pos.x, h.pos.z, h.def.color, 4.5);
    }
    g.restore();

    // カニ (中央の矢印)
    const rel = crab.root.rotation.y - camYaw;
    g.save();
    g.translate(C, C);
    g.rotate(-rel);
    g.fillStyle = '#14b0bf';
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath();
    g.fill(); g.stroke();
    g.restore();

    // 枠
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 3) * k + Math.PI / 6;
      g[k ? 'lineTo' : 'moveTo'](C + (C - 2) * Math.cos(a), C + (C - 2) * Math.sin(a));
    }
    g.closePath();
    g.strokeStyle = '#ffc83a';
    g.lineWidth = 4;
    g.stroke();
  }
}
