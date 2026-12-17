import * as THREE from 'three';
import { toonMesh } from './toon.js';

const C = {
  shell: 0x14b0bf,
  belly: 0xcfdeea,
  arm: 0xc5dbe8,
  crest: 0xfde39a,
  eye: 0xf4f4f0,
  pupil: 0x10302f,
};

const lerp = THREE.MathUtils.lerp;
const easeOut = (t) => 1 - (1 - t) * (1 - t);
const easeIn = (t) => t * t;

/** 2点間に円柱(テーパー付き)を張る */
function limb(a, b, r1, r2, color) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r2, r1, len, 14);
  const m = toonMesh(geo, color);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/** 切れ込み(V字)の入った丸いハサミ */
function clawGeometry(r = 0.5, depth = 0.26) {
  const notch = Math.PI / 2; // 上向きに切れ込み
  const gap = 0.42;
  const s = new THREE.Shape();
  const inner = r * 0.35;
  s.moveTo(Math.cos(notch) * inner, Math.sin(notch) * inner);
  s.absarc(0, 0, r, notch + gap, notch - gap + Math.PI * 2, false);
  s.lineTo(Math.cos(notch) * inner, Math.sin(notch) * inner);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 32,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export class Crab {
  constructor() {
    this.root = new THREE.Group();   // 位置・向き
    this.body = new THREE.Group();   // 揺れ・つぶれ
    this.root.add(this.body);

    this.velocity = new THREE.Vector3();
    this.walkPhase = 0;
    this.walkAmount = 0;
    this.time = 0;
    this.blinkTimer = 2;

    // 攻撃関連
    this.punchSpeed = 1;      // 倍率 (将来のアップグレード用)
    this.nextSide = 1;
    this.punches = [];        // 進行中のパンチ
    this.onStrike = null;     // (side, worldPos) => void
    this.squash = 0;

    this.spinT = -1;          // 回転攻撃の経過時間 (-1 = していない)
    this.spinDur = 0.55;
    this.onSpin = null;

    this.#buildBody();
    this.#buildPile();
    this.arms = { [1]: this.#buildArm(1), [-1]: this.#buildArm(-1) };
    this.legs = [];
    for (const s of [1, -1]) {
      [0.5, 0.0, -0.45].forEach((z, i) => this.legs.push(this.#buildLeg(s, z, i)));
    }
  }

  #buildBody() {
    const b = this.body;
    // 胴体(お腹側の色)
    const torso = toonMesh(new THREE.SphereGeometry(1, 40, 28), C.belly);
    torso.scale.set(1.15, 0.82, 0.95);
    torso.position.y = 1.05;
    b.add(torso);

    // 甲羅(上半分を後ろに傾けて前のお腹を見せる)
    const shellGeo = new THREE.SphereGeometry(1.08, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const shell = toonMesh(shellGeo, C.shell);
    shell.scale.set(1.15, 0.84, 0.97);
    shell.position.y = 1.07;
    shell.rotation.x = -0.5;
    b.add(shell);

    // お腹のライン
    const lineGeo = new THREE.TorusGeometry(0.55, 0.025, 6, 24, Math.PI * 0.7);
    const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0x111111 }));
    line.rotation.set(0.25, 0, Math.PI * 1.15);
    line.position.set(0, 0.95, 0.72);
    line.scale.set(1, 0.6, 1);
    b.add(line);

    // 黄色いV字のトサカ
    const crest = new THREE.Group();
    crest.position.set(0, 1.2, 0.86);
    crest.rotation.x = -0.18;
    b.add(crest);
    for (const s of [1, -1]) {
      const horn = toonMesh(new THREE.ConeGeometry(0.24, 1.75, 16), C.crest);
      horn.scale.z = 0.4;
      horn.position.set(s * 0.3, 0.72, -0.1);
      horn.rotation.set(-0.2, 0, -s * 0.42);
      crest.add(horn);
    }
    const plate = toonMesh(new THREE.ConeGeometry(0.4, 0.85, 20), C.crest);
    plate.rotation.z = Math.PI;
    plate.scale.z = 0.5;
    plate.position.set(0, -0.05, 0.03);
    crest.add(plate);
    // 口
    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.035, 0.04),
      new THREE.MeshBasicMaterial({ color: 0x111111 })
    );
    mouth.position.set(0, 0.12, 0.19);
    crest.add(mouth);

    // 目
    this.eyes = [];
    for (const s of [1, -1]) {
      const eye = new THREE.Group();
      eye.position.set(s * 0.56, 1.3, 0.7);
      eye.rotation.y = s * 0.35;
      const white = toonMesh(new THREE.SphereGeometry(0.3, 24, 18), C.eye);
      white.scale.set(0.9, 1.05, 0.75);
      eye.add(white);
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 16, 12),
        new THREE.MeshBasicMaterial({ color: C.pupil })
      );
      pupil.scale.set(0.75, 1.25, 0.5);
      pupil.position.set(-s * 0.05, 0, 0.2);
      const hl = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      hl.position.set(0.03, 0.08, 0.06);
      pupil.add(hl);
      eye.add(pupil);
      b.add(eye);
      this.eyes.push(eye);
    }
  }

  /** 背中に積む残骸の山 */
  #buildPile() {
    this.pile = [];
    const geo = new THREE.BoxGeometry(0.34, 0.28, 0.34);
    const spots = [];
    for (let layer = 0; layer < 3; layer++) {
      const n = 6 - layer * 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + layer;
        const rr = layer === 2 ? 0.1 : 0.42 - layer * 0.15;
        spots.push([Math.cos(a) * rr, 1.95 + layer * 0.24, -0.3 + Math.sin(a) * rr * 0.8, a]);
      }
    }
    for (const [x, y, z, a] of spots) {
      const m = toonMesh(geo, 0x9d968a);
      m.position.set(x, y, z);
      m.rotation.set(a * 0.7, a, a * 0.3);
      m.visible = false;
      this.body.add(m);
      this.pile.push(m);
    }
  }

  /** 積載率 0..1 と、色(直近に拾った残骸) */
  setLoad(ratio, colors) {
    const n = Math.round(ratio * this.pile.length);
    this.pile.forEach((m, i) => {
      m.visible = i < n;
      if (colors && colors[i] !== undefined && m.material.color.getHex() !== colors[i]) {
        m.material = m.material.clone();
        m.material.color.setHex(colors[i]);
      }
    });
  }

  /** 回転ハサミ */
  spin() {
    if (this.spinT >= 0) return false;
    this.spinT = 0;
    this.punches = [];
    this.spinHit = false;
    return true;
  }

  #buildArm(s) {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.92, 1.25, 0.15);
    this.body.add(shoulder);

    shoulder.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.75, 0), 0.14, 0.12, C.arm));
    const elbow = new THREE.Group();
    elbow.position.y = 0.75;
    shoulder.add(elbow);
    elbow.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.55, 0), 0.12, 0.11, C.arm));

    const claw = new THREE.Group();
    claw.position.y = 0.55 + 0.42;
    elbow.add(claw);
    const clawMesh = toonMesh(clawGeometry(0.52, 0.24), C.shell);
    claw.add(clawMesh);

    // 当たり判定用のハサミ先端
    const tip = new THREE.Object3D();
    tip.position.y = 0.45;
    claw.add(tip);

    const arm = { s, shoulder, elbow, claw, tip };
    this.#poseArm(arm, this.#idlePose(s, 0));
    return arm;
  }

  #buildLeg(s, z, i) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.78, 0.78, z);
    this.body.add(hip);
    // +X方向に組み立て、左側はY軸180°回転で反転
    const leg = new THREE.Group();
    leg.rotation.y = (s === 1 ? 0 : Math.PI) + s * -z * 0.9;
    hip.add(leg);
    const knee = new THREE.Vector3(0.6, 0.3, 0);
    leg.add(limb(new THREE.Vector3(0, 0, 0), knee, 0.15, 0.13, C.shell));
    const foot = new THREE.Vector3(0.85, -0.78, 0);
    const shin = limb(knee, foot, 0.17, 0.02, C.shell);
    leg.add(shin);
    return { s, hip, leg, baseY: leg.rotation.y, phase: (i % 2 === 0 ? 0 : Math.PI) + (s === 1 ? 0 : Math.PI) };
  }

  // ---- 腕のポーズ --------------------------------------------------
  #idlePose(s, t) {
    const breathe = Math.sin(t * 2.2) * 0.05;
    return { sx: 0.1, sz: -s * (0.75 + breathe), ez: s * 1.0, cz: -s * 0.75, cx: 0 };
  }
  #windupPose(s) {
    return { sx: -0.45, sz: -s * 1.05, ez: s * 1.6, cz: -s * 0.9, cx: 0 };
  }
  #strikePose(s) {
    return { sx: Math.PI / 2 - 0.05, sz: s * 0.18, ez: 0, cz: 0, cx: 0 };
  }
  #poseArm(arm, p) {
    arm.shoulder.rotation.set(p.sx, 0, p.sz);
    arm.elbow.rotation.set(0, 0, p.ez);
    arm.claw.rotation.set(p.cx, 0, p.cz);
  }
  #mixPose(a, b, t) {
    const o = {};
    for (const k in a) o[k] = lerp(a[k], b[k], t);
    return o;
  }

  // ---- 攻撃 --------------------------------------------------------
  get punchDur() {
    const k = 1 / this.punchSpeed;
    return { wind: 0.07 * k, strike: 0.06 * k, hold: 0.06 * k, back: 0.14 * k };
  }

  /** パンチ要求。受け付けたら true */
  punch() {
    if (this.spinT >= 0) return false;
    const d = this.punchDur;
    // 前のパンチが戻りに入っていれば次を出せる
    const busy = this.punches.some((p) => p.t < d.wind + d.strike + d.hold);
    if (busy) return false;
    const side = this.nextSide;
    this.nextSide *= -1;
    // 同じ腕が動いていたら上書き
    this.punches = this.punches.filter((p) => p.side !== side);
    this.punches.push({ side, t: 0, struck: false });
    return true;
  }

  clawTipWorld(side, out = new THREE.Vector3()) {
    return this.arms[side].tip.getWorldPosition(out);
  }

  // ---- 更新 --------------------------------------------------------
  /**
   * @param dt
   * @param moveLocal ローカル座標での移動入力 (x:横, z:前)
   */
  update(dt, moveLocal) {
    this.time += dt;
    const moving = moveLocal.lengthSq() > 0.001;
    this.walkAmount = lerp(this.walkAmount, moving ? 1 : 0, 1 - Math.exp(-dt * 10));
    // 横歩きの方が速い(カニなので)
    const speed = moving ? (Math.abs(moveLocal.x) > Math.abs(moveLocal.z) ? 9 : 6) : 0;
    this.walkPhase += dt * (speed * 2.2 + 0.0001);

    // 脚
    for (const L of this.legs) {
      const ph = this.walkPhase + L.phase;
      const lift = Math.max(0, Math.sin(ph)) * 0.45 * this.walkAmount;
      const swing = Math.cos(ph) * 0.3 * this.walkAmount;
      L.leg.rotation.z = lift;
      L.leg.rotation.y = L.baseY + swing * L.s;
    }

    // 胴体の揺れ
    const bob = Math.abs(Math.sin(this.walkPhase)) * 0.08 * this.walkAmount;
    const breathe = Math.sin(this.time * 2.2) * 0.02;
    this.squash = lerp(this.squash, 0, 1 - Math.exp(-dt * 12));
    this.body.position.y = bob - this.squash * 0.15;
    this.body.scale.set(1 + this.squash * 0.12, 1 + breathe - this.squash * 0.15, 1 + this.squash * 0.08);
    this.body.rotation.z = Math.sin(this.walkPhase) * 0.06 * this.walkAmount * Math.sign(moveLocal.x || 0);

    // まばたき
    this.blinkTimer -= dt;
    let eyeY = 1;
    if (this.blinkTimer < 0.12) eyeY = Math.max(0.1, Math.abs(this.blinkTimer - 0.06) / 0.06);
    if (this.blinkTimer < 0) this.blinkTimer = 2 + Math.random() * 3;
    if (this.eyesClosed) eyeY = 0.1; // 眠っている (オープニング)
    for (const e of this.eyes) e.scale.y = eyeY;

    // 回転攻撃中は腕を左右に広げて回る
    if (this.spinT >= 0) {
      this.spinT += dt;
      const k = Math.min(1, this.spinT / this.spinDur);
      for (const side of [1, -1]) {
        this.#poseArm(this.arms[side], { sx: 0.2, sz: -side * 1.45, ez: 0, cz: -side * 0.3, cx: 0 });
      }
      this.body.rotation.y = easeOut(k) * Math.PI * 4;
      this.body.position.y += Math.sin(k * Math.PI) * 0.4;
      if (!this.spinHit && k > 0.3) {
        this.spinHit = true;
        this.onSpin?.();
      }
      if (k >= 1) { this.spinT = -1; this.body.rotation.y = 0; }
      return;
    }

    // 腕
    const d = this.punchDur;
    const total = d.wind + d.strike + d.hold + d.back;
    let twist = 0;
    for (const side of [1, -1]) {
      const arm = this.arms[side];
      const idle = this.#idlePose(side, this.time + (side === 1 ? 0 : 0.4));
      const p = this.punches.find((q) => q.side === side);
      if (!p) { this.#poseArm(arm, idle); continue; }
      p.t += dt;
      let pose;
      const t = p.t;
      if (t < d.wind) {
        pose = this.#mixPose(idle, this.#windupPose(side), easeOut(t / d.wind));
        twist += side * 0.15 * (t / d.wind);
      } else if (t < d.wind + d.strike) {
        const k = easeIn((t - d.wind) / d.strike);
        pose = this.#mixPose(this.#windupPose(side), this.#strikePose(side), k);
        twist += side * lerp(0.15, -0.25, k);
      } else if (t < d.wind + d.strike + d.hold) {
        pose = this.#strikePose(side);
        twist += -side * 0.25;
        if (!p.struck) {
          p.struck = true;
          this.squash = 0.6;
          this.#poseArm(arm, pose);
          this.root.updateMatrixWorld(true);
          this.onStrike?.(side, this.clawTipWorld(side));
        }
      } else if (t < total) {
        const k = easeOut((t - d.wind - d.strike - d.hold) / d.back);
        pose = this.#mixPose(this.#strikePose(side), idle, k);
        twist += -side * 0.25 * (1 - k);
      } else {
        pose = idle;
        this.punches = this.punches.filter((q) => q !== p);
      }
      this.#poseArm(arm, pose);
    }
    // パンチに合わせて体をひねる
    this.body.rotation.y = lerp(this.body.rotation.y, twist, 1 - Math.exp(-dt * 30));
  }
}
