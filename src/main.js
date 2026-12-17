import * as THREE from 'three';
import { Crab } from './crab.js';
import { World, TIERS, STAGES, T_TUT, T_LAST } from './world.js';
import { Effects } from './effects.js';
import { Loot } from './loot.js';
import { Sfx } from './sfx.js';
import { Ship } from './ship.js';
import { Minimap } from './minimap.js';
import { UPGRADES, SKILLS, REPAIRS, HELPER_UPS, Shop } from './shop.js';
import { Drone } from './drone.js';
import { Helpers, HELPERS } from './helpers.js';
import { settings, actionOf, keyLabel } from './settings.js';
import { Menu, CHARS } from './menu.js';
import { Talks } from './talk.js';
import { Intro } from './intro.js';

// ---- 基本セットアップ ----------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd8e8);
scene.fog = new THREE.Fog(0x9fd8e8, 50, 130);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);

scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x8a7a60, 1.3));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 90 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

const world = new World(scene);
const ship = new Ship(scene);
const fx = new Effects(scene, camera);
const loot = new Loot(scene);
const sfx = new Sfx();
const minimap = new Minimap(document.getElementById('minimap'));
const drone = new Drone(scene);
const helpers = new Helpers(scene, world);

const crab = new Crab();
scene.add(crab.root);
crab.root.visible = false;

const $ = (id) => document.getElementById(id);

// ---- ゲーム状態 / セーブ -------------------------------------------------
const SAVE_KEY = 'hanikabe-save-2';
const state = {
  money: 0,
  carried: [],
  lv: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
  skills: {},
  broken: [],
  totalEarned: 0,
  tutorialBroken: false,
  hosesOpen: false,
  crystals: {},
  repair: 0,
  escaped: false,
  seen: {},
  helpers: {},
  hlv: {},
  playTime: 0,
  layout: 2,       // ステージの形の版 (変わったらステージの壁を元に戻す)
  trueEnd: false,
  introSeen: false,
};
let layoutReset = false;
const hstat = (id) => { const u = HELPER_UPS.find((x) => x.id === id); return u.val(state.hlv[id] || 0); };
const stat = (id) => UPGRADES.find((u) => u.id === id).val(state.lv[id]);
const crystalCount = () => Object.keys(state.crystals).length;
const readyToEscape = () => crystalCount() >= STAGES.length && state.repair >= REPAIRS.length && !state.escaped;

function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!d) return false;
    if ((d.layout || 1) < 2) {
      // ステージが広くなった: 壁の並びが変わるので、ステージの壁は元に戻す (お金・強化などはそのまま)
      d.broken = (d.broken || []).filter((id) => id.startsWith('hub:'));
      d.seen = {};
      d.layout = 2;
      layoutReset = true;
    }
    // 帰巣ホースは壁レーダーに置き換え (買っていた人はそのまま使える)
    if (d.skills?.home) { d.skills.radar = true; delete d.skills.home; }
    Object.assign(state.lv, d.lv || {});
    Object.assign(state, { ...d, lv: state.lv });
    return true;
  } catch { return false; }
}
const hasSave = load();
// セーブ内容をワールドへ反映
for (const id of state.broken) { const w = world.findWall(id); if (w) world.remove(w); }
if (state.hosesOpen) world.setHoseGrow(1);
for (const id of Object.keys(state.crystals)) { world.takeCrystal(world.areas[id]); world.setSignCrystal(id); }
if (crystalCount() >= STAGES.length) { world.unseal(); world.seal.material.opacity = 0; }
if (state.escaped) world.remove(world.lastWall);
ship.setRepair(state.repair);
for (const h of helpers.list) if (state.helpers?.[h.id]) helpers.restore(h);

// ---- 入力 ---------------------------------------------------------------
const keys = new Set();   // 押されている操作 (settings.js の ACTIONS の id)
let punchHeld = false;
let birdHeld = false;
let camYaw = 0, camPitch = 0.42, camDist = 11;
let viewOffset = 0; // デバッグ: カメラだけ回り込む
let dragging = false, lastX = 0, lastY = 0;
let mode = 'title';  // title | travel | play | shop | talk | pause | ending | result
setInterval(() => mode !== 'title' && save(), 5000);
const held = (id) => keys.has(id);

addEventListener('keydown', (e) => {
  sfx.resume();
  if (e.code === 'Escape') { e.preventDefault(); onEscape(); return; }
  if (mode === 'title') {
    if (!menu.isOpen && (e.code === 'Enter' || e.code === 'Space')) startGame();
    return;
  }
  if (menu.isOpen || mode === 'pause' || mode === 'result') return;
  if (mode === 'intro') { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); intro.skip(); } return; }
  const act = actionOf(e.code);
  if (act === 'punch' || act === 'dash' || e.code === 'Tab') e.preventDefault();
  if (mode === 'shop') { if (!e.repeat && (act === 'interact' || act === 'skill4')) closeShop(); return; }
  if (mode === 'talk') { if (!e.repeat && (act === 'interact' || act === 'punch')) advanceTalk(); return; }
  if (mode !== 'play') return;
  if (act !== 'interact' && act !== 'skill4') lockPointer(); // 固定が外れていても次のキー入力で戻す (画面を開く操作では固定しない)
  if (!act) return;
  keys.add(act);
  if (act === 'bird') birdHeld = true;
  if (act === 'punch') punchHeld = true;
  if (e.repeat) return;
  if (act === 'interact') interact();
  if (act === 'dash') tryDash();
  const m = /^skill(\d)$/.exec(act);
  if (m) { const sk = SKILLS.find((x) => x.key === m[1]); if (sk) useSkill(sk.id); }
});
addEventListener('keyup', (e) => {
  const act = actionOf(e.code);
  if (!act) return;
  keys.delete(act);
  if (act === 'bird') birdHeld = false;
  if (act === 'punch') punchHeld = false;
});
addEventListener('blur', () => { keys.clear(); punchHeld = false; birdHeld = false; });
const canvas = renderer.domElement;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// マウスで視点操作。クリックで画面に固定し、Esc (固定が外れた時) はポーズ。
// 固定されていない時も、マウスを動かすだけで視点は回る。
const locked = () => document.pointerLockElement === canvas;
let lockEver = false, lockErrors = 0, lockReqT = 0, quietUnlock = false, escIgnoreUntil = 0;
function lockPointer() {
  if (locked() || !canvas.requestPointerLock || lockFailed) return;
  const now = performance.now();
  if (now - lockReqT < 300) return;
  lockReqT = now;
  try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch {}
}
/** ゲーム側から固定を外す (ポーズにはしない) */
function unlockPointer() { if (locked()) { quietUnlock = true; document.exitPointerLock(); } }
let lockFailed = false;
document.addEventListener('pointerlockchange', () => {
  if (locked()) {
    lockEver = true; lockErrors = 0;
    // 固定の要求が遅れて通った時、ショップやエンディング中なら外す (カーソルが使えなくなるのを防ぐ)
    if (mode !== 'play' && mode !== 'travel') unlockPointer();
    return;
  }
  punchHeld = false;
  // Esc などでブラウザが固定を外した → ポーズメニュー
  if (!quietUnlock && (mode === 'play' || mode === 'travel' || mode === 'talk')) {
    openPause();
    escIgnoreUntil = performance.now() + 300; // 同じ Esc でメニューがすぐ閉じないように
  }
  quietUnlock = false;
});
document.addEventListener('pointerlockerror', () => {
  // 一度も固定できないまま失敗が続く時は、固定なしで遊ぶ (マウス移動だけで視点が回る)
  if (lockEver || ++lockErrors < 3) return;
  lockFailed = true;
  toast('この画面ではマウスを固定できないため、固定なしで視点を動かします');
});
canvas.addEventListener('mousedown', (e) => {
  sfx.resume();
  if (mode === 'talk' && e.button === 0) { advanceTalk(); return; }
  if (mode === 'play' && e.button === 0 && !locked()) lockPointer();
  if (e.button === 0 && mode === 'play') punchHeld = true;
  if (e.button === 2) { dragging = true; lastX = e.clientX; lastY = e.clientY; }
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) punchHeld = false;
  if (e.button === 2) dragging = false;
});
function turnCamera(dx, dy) {
  const k = settings.sens;
  camYaw -= dx * 0.0028 * k;
  camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0022 * k * (settings.invertY ? -1 : 1), 0.05, 1.25);
}
addEventListener('mousemove', (e) => {
  if (locked()) { turnCamera(e.movementX, e.movementY); return; }
  if (mode !== 'play' && mode !== 'travel' && !dragging) return;
  // 固定されていない時もマウスの動きで視点を回す
  const dx = e.movementX ?? e.clientX - lastX, dy = e.movementY ?? e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  if (Math.abs(dx) > 200 || Math.abs(dy) > 200) return; // 画面外から戻った時の跳びを無視
  turnCamera(dx, dy);
});
canvas.addEventListener('wheel', (e) => {
  camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.01, 6, 22);
}, { passive: true });

// ---- ポーズ・メニュー -----------------------------------------------------
let pauseFrom = 'play';
const menu = new Menu({
  onResume: resume,
  onTitle: () => { save(); location.reload(); },
  onApply: applySettings,
  onDeleteSave: () => { try { localStorage.removeItem(SAVE_KEY); } catch {} location.reload(); },
  known: () => state.helpers,
  sfx: () => sfx.click(),
});
function onEscape() {
  if (performance.now() < escIgnoreUntil) return;
  if (mode === 'intro') { intro.skip(); return; }
  if (menu.isOpen) { menu.back(); return; }
  if (mode === 'shop') { closeShop(); return; }
  if (mode === 'talk') { endTalk(); return; }
  if (mode === 'play' || mode === 'travel') openPause();
}
function openPause() {
  if (mode === 'pause') return;
  pauseFrom = mode === 'talk' ? 'play' : mode;
  if (mode === 'talk') endTalk();
  mode = 'pause';
  keys.clear(); punchHeld = false; birdHeld = false;
  unlockPointer();
  menu.open('pause', 'pause');
  document.body.classList.add('paused');
}
function resume() {
  menu.close();
  document.body.classList.remove('paused');
  mode = pauseFrom;
  lockPointer();
}

function applySettings() {
  const pr = settings.quality === 'low' ? 0.6 : settings.quality === 'mid' ? 1 : Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  sun.castShadow = settings.shadows;
  camera.fov = settings.fov;
  camera.updateProjectionMatrix();
  sfx.setVolume(settings.volume);
  renderHelp();
  renderSkillBar();
  $('promptKey').textContent = keyLabel(settings.keys.interact);
  $('birdBadge').textContent = `ドローン鳥瞰中（${keyLabel(settings.keys.bird)} を離すと戻る）`;
}
function renderHelp() {
  const K = (id) => `<kbd>${keyLabel(settings.keys[id])}</kbd>`;
  $('help').innerHTML = `${K('up')}${K('left')}${K('down')}${K('right')} 移動（横歩きが速い）<br />
    <kbd>クリック</kbd>/${K('punch')} パンチ${state.lv.dash ? ` / ${K('dash')} ダッシュ` : ''}<br />
    <kbd>マウス</kbd> 視点 / <kbd>Esc</kbd> ポーズ<br />
    ${K('interact')} 調べる・仲間と話す<br />
    ${K('skill1')}${K('skill2')}${K('skill3')} スキル / ${K('skill4')} 通信機<br />
    ${K('bird')} 長押し：ドローンで上空から見る`;
}

// ---- エリア切り替え -------------------------------------------------------
function switchArea(id) {
  world.setArea(id);
  chainQ.length = 0;
  scene.background.setHex(world.cur.bg);
  scene.fog.color.setHex(world.cur.bg);
  $('areaName').textContent = world.cur.name;
  updateWallCount();
  // 部屋の広さに合わせてミニマップとドローンの高さを変える
  const rings = world.cur.stage ? world.cur.stage.rings : 0;
  minimap.range = world.cur.id === 'hub' ? 30 : world.cur.R * 3.4;
  drone.height = world.cur.id === 'hub' ? 60 : world.cur.R * (rings * 1.5 + 1) * 1.45;
}

// ---- 移動演出 (母船から出る / ホースを登る・滑り降りる) -----------------------
const tr = { phase: '', t: 0 };
const easeIn = (t) => t * t;

// ---- タイトル -------------------------------------------------------------
$('contBtn').disabled = !hasSave;
if (hasSave) $('contBtn').classList.add('main'); else $('newBtn').classList.add('main');
let newArmed = false;
$('newBtn').addEventListener('click', () => {
  sfx.resume(); sfx.click();
  if (!hasSave) { lockPointer(); startGame(); return; }
  if (!newArmed) { newArmed = true; $('newBtn').textContent = 'セーブを消して始める？（もう一度押す）'; return; }
  try { localStorage.removeItem(SAVE_KEY); sessionStorage.setItem('hanikabe-autostart', '1'); } catch {}
  location.reload();
});
$('contBtn').addEventListener('click', () => { sfx.resume(); sfx.click(); lockPointer(); startGame(); });
$('setBtn').addEventListener('click', () => { sfx.resume(); sfx.click(); menu.open('settings', 'title'); });

function startGame() {
  if (mode !== 'title') return;
  menu.close();
  $('title').classList.add('hide');
  switchArea('hub');
  // 新しく始めた時はオープニングムービー
  if (!hasSave && !state.introSeen) { startIntro(); return; }
  document.body.classList.add('playing');
  spawnFromShip();
  if (layoutReset) setTimeout(() => toast('ステージが広くなったので、ステージの壁が元に戻りました（お金・強化はそのまま）'), 1500);
}

// ---- オープニングムービー ----
const intro = new Intro(scene, {
  ship, crab, fx, sfx,
  repair: () => state.repair,
  caption: (t) => { if ($('introCap').textContent !== t) { $('introCap').textContent = t; $('introCap').classList.toggle('show', !!t); } },
  fade: (v) => { $('introFade').style.opacity = v; },
  onShake: (v) => { shake = Math.max(shake, v); },
});
function startIntro() {
  mode = 'intro';
  keys.clear(); punchHeld = false;
  $('intro').classList.add('show');
  intro.start();
}
function endIntro() {
  $('intro').classList.remove('show');
  state.introSeen = true;
  document.body.classList.add('playing');
  camYaw = 0;
  camTarget.copy(crab.root.position).setY(1.6);
  land();
  save();
  setTimeout(() => toast('クリックするとマウスで視点を動かせます'), 800);
}
$('introSkip').addEventListener('click', () => intro.skip());

function spawnFromShip() {
  mode = 'travel';
  camYaw = 0;
  Object.assign(tr, { phase: 'spawn', t: 0 });
  crab.root.visible = true;
  crab.root.rotation.y = 0;
  ship.hatchTarget = 1;
  keys.clear(); punchHeld = false;
  helpers.hideActive();
}

/** toId のエリアへホースで移動。climb=false なら登る演出を省く(スキル) */
function travelTo(toId, climb = true) {
  helpers.hideActive();
  const fromId = world.cur.id;
  const fromHose = !climb ? null : fromId === 'hub' ? world.hubHoses[toId] : world.cur.hose;
  const toHose = toId === 'hub' ? world.hubHoses[fromId] : world.areas[toId].hose;
  const viaTub = toId !== 'hub';
  const land = viaTub ? world.areas[toId].land.clone() : toHose.pad.clone().addScaledVector(toHose.dir, -2.6).setY(0);
  Object.assign(tr, { phase: fromHose ? 'climb' : 'warp', t: 0, fromHose, toHose, toId, viaTub, land });
  mode = 'travel';
  crab.velocity.set(0, 0, 0);
  keys.clear(); punchHeld = false;
  sfx.slide(fromHose ? 1.1 : 0.2);
}

function hosePoint(hose, u, out) {
  out.copy(hose.curve.getPointAt(THREE.MathUtils.clamp(u, 0, 1)));
  out.y = Math.max(0, out.y - 1.3);
  return out;
}

function updateTravel(dt) {
  tr.t += dt;
  const p = crab.root.position;
  if (tr.phase === 'spawn') {
    const k = Math.min(1, tr.t / 0.9);
    const from = new THREE.Vector3(0, 0.8, 2.6), to = new THREE.Vector3(0, 0, 7.4);
    p.lerpVectors(from, to, k);
    p.y = from.y * (1 - k) + Math.sin(k * Math.PI) * 2.2;
    if (k >= 1) { land(); ship.hatchTarget = 0; }
  } else if (tr.phase === 'climb') {
    const h = tr.fromHose, k = Math.min(1, tr.t / 1.1);
    hosePoint(h, h.padU + 0.45 * easeIn(k), p);
    crab.root.rotation.y += dt * 5;
    if (k >= 1) tr.phase = 'warp', tr.t = 0;
  } else if (tr.phase === 'warp') {
    flash();
    switchArea(tr.toId);
    Object.assign(tr, { phase: 'slide', t: 0 });
    hosePoint(tr.toHose, 1, p);
    camTarget.copy(p);
    sfx.slide(1.6);
  } else if (tr.phase === 'slide') {
    const h = tr.toHose, k = Math.min(1, tr.t / 1.6);
    hosePoint(h, 1 - (1 - h.padU) * easeIn(k), p);
    crab.root.rotation.y += dt * 4;
    if (k >= 1) {
      tr.t = 0;
      if (tr.viaTub) {
        tr.phase = 'tub';
        fx.splash(world.cur.tubPos.clone().setY(1.2));
        sfx.splash();
        shake = 0.3;
      } else { tr.phase = 'hop'; tr.from = p.clone(); sfx.hop(); }
    }
  } else if (tr.phase === 'tub') {
    p.copy(world.cur.tubPos).setY(-0.3 + Math.sin(tr.t * 20) * 0.05);
    if (tr.t > 0.4) { tr.phase = 'hop'; tr.t = 0; tr.from = p.clone(); sfx.hop(); }
  } else if (tr.phase === 'hop') {
    const k = Math.min(1, tr.t / 0.6);
    p.lerpVectors(tr.from, tr.land, k);
    p.y = tr.from.y * (1 - k) + Math.sin(k * Math.PI) * 3;
    if (k >= 1) land();
  }
  if (tr.phase === 'tub' || tr.phase === 'hop' || tr.phase === 'spawn') {
    const diff = Math.atan2(Math.sin(camYaw - crab.root.rotation.y), Math.cos(camYaw - crab.root.rotation.y));
    crab.root.rotation.y += diff * (1 - Math.exp(-dt * 10));
  }
}

function land() {
  crab.root.position.y = 0;
  if (world.cur.id !== 'hub' && !state.depotTip) { state.depotTip = true; setTimeout(() => toast('残骸はステージの桶（納品所）でも納品できる'), 600); }
  helpers.arrive(crab.root.position);
  crab.squash = 0.8;
  mode = 'play';
  refreshObjective(true);
}

// ---- パンチ命中処理 -------------------------------------------------------
const tmp = new THREE.Vector3();
const fwd = new THREE.Vector3();
let hpWall = null, hpTimer = 0, solidMsgT = 0;

function hitWall(wall, dmg, crit, at, dir, depth = 0) {
  const T = TIERS[wall.tier];
  if (T.solid) {
    sfx.clank();
    if (solidMsgT <= 0) {
      solidMsgT = 1.2;
      if (T.last) toast(world.sealOff ? '母船で突撃しないと壊せない！' : '封印されている…3つのクリスタルを集めよう');
      else fx.popup(at.clone().setY(at.y + 0.6), 'びくともしない', '#c8ccd8', 22);
    }
    return false;
  }
  if (wall.frozenT > 0) dmg *= 2; // 凍った壁は2倍
  const destroyed = world.damage(wall, dmg);
  if (settings.numbers) fx.damageNumber(at, dmg, crit);
  hpWall = wall; hpTimer = 2.5;
  if (!destroyed && Math.random() < 0.2) loot.spawn(at, wall.tier, 1, dir.clone().negate());
  if (destroyed) {
    state.broken.push(wall.id);
    fx.wallBreak(wall, dir, T.chunk);
    loot.spawn(new THREE.Vector3(wall.c.x, 1.6, wall.c.y), wall.tier, T.pieces, dir.clone().negate());
    fx.popup(new THREE.Vector3(wall.c.x, 3.6, wall.c.y), `${T.name} 撃破！`, '#ffe680', 30);
    sfx.crumble();
    shake = Math.max(shake, depth ? 0.45 : 0.6);
    hitstop = Math.max(hitstop, depth ? 0.05 : 0.12);
    queueChain(wall, depth);
    updateWallCount();
    if (wall.tier === T_TUT) { state.tutorialBroken = true; refreshObjective(true); }
    else if (state.escaped) refreshObjective(false);
    save();
  }
  return destroyed;
}

// ---- 連鎖崩壊: 壊れた壁から、柱でつながる隣の壁へ衝撃が走る ----
const chainQ = [];
function queueChain(wall, depth) {
  const chance = stat('chain');
  if (chance <= 0 || depth >= stat('chainMax')) return;
  const near = new Set();
  for (const pl of wall.pillars || []) for (const w of pl.walls) {
    if (w !== wall && w.alive && !TIERS[w.tier].solid && !chainQ.some((c) => c.w === w)) near.add(w);
  }
  let n = 0;
  for (const w of [...near].sort(() => Math.random() - 0.5)) {
    if (n >= 2) break; // 1枚から伸びるのは2本まで
    if (Math.random() < chance) chainQ.push({ w, from: wall, depth: depth + 1, t: 0.13 + n++ * 0.09 });
  }
}
function updateChain(dt) {
  for (let i = chainQ.length - 1; i >= 0; i--) {
    const c = chainQ[i];
    if ((c.t -= dt) > 0) continue;
    chainQ.splice(i, 1);
    const w = c.w;
    if (!w.alive || w.area !== world.cur) continue;
    const from = wallMid(c.from), at = wallMid(w);
    helpers.beam(from.setY(2.4), at.clone().setY(2.4), 0xffa63c, 0.3, 0.16);
    fx.hitSpark(at, true);
    fx.debris(at, at.clone().sub(from).setY(0).normalize(), 6, 0.16);
    // ダメージはカベハカニのパンチ力しだい。連鎖が続くほど強くなる
    // 連鎖ダメージ = 壊れた壁の最大体力 (同じ格の壁は必ず壊れ、上の格の壁は削るだけ)
    const dmg = Math.max(1, Math.round(c.from.maxHp));
    const hue = ['#ffd34a', '#ffaa3c', '#ff7a3c', '#ff4a6a', '#e05aff'][Math.min(4, Math.floor((c.depth - 1) / 2))];
    fx.popup(at.clone().setY(4.2 + Math.min(c.depth, 8) * 0.15), `連鎖×${c.depth}！`, hue, 26 + Math.min(c.depth, 10) * 2.5);
    sfx.chain(c.depth);
    shake = Math.max(shake, 0.2 + Math.min(c.depth, 8) * 0.04);
    hitWall(w, dmg, false, at, at.clone().sub(from).setY(0).normalize(), c.depth);
  }
  if (chainQ.length) updateHud();
}

// ---- ダッシュ ----
const DASH_MAX = UPGRADES.find((u) => u.id === 'dash').max;
let dashT = 0, dashCd = 0;
const dashDir = new THREE.Vector3();
function tryDash() {
  if (!state.lv.dash) { toast('ダッシュは母船ショップの「強化」で習得できます'); sfx.error(); return; }
  if (dashCd > 0 || dashT > 0) return;
  const ml = new THREE.Vector3((held('left') ? 1 : 0) - (held('right') ? 1 : 0), 0, (held('up') ? 1 : 0) - (held('down') ? 1 : 0));
  if (ml.lengthSq() < 0.01) ml.set(0, 0, 1);
  dashDir.copy(ml.normalize()).applyAxisAngle(THREE.Object3D.DEFAULT_UP, crab.root.rotation.y);
  dashT = 0.22;
  dashCd = stat('dash');
  sfx.whoosh(); sfx.hop();
  crab.squash = 0.6;
}

// ---- 桶の目印: 画面内なら桶の上、画面外なら端に矢印 ----
const tubEl = $('tubMark');
const tubV = new THREE.Vector3();
function updateTubMark() {
  const area = world.cur;
  if (!area.stage || (mode !== 'play' && mode !== 'talk') || drone.bird > 0.5) { tubEl.classList.remove('show'); return; }
  const p = crab.root.position;
  const dist = Math.hypot(area.tubPos.x - p.x, area.tubPos.z - p.z);
  if (dist < 7) { tubEl.classList.remove('show'); return; }
  tubV.copy(area.tubPos).setY(3.2).project(camera);
  let x = tubV.x, y = tubV.y;
  const behind = tubV.z > 1;
  if (behind) { x = -x; y = -y; }
  const out = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.86;
  if (out) {
    // 画面のふち (左の情報パネルと右上のミニマップを避けた枠) に寄せる
    const xl = -0.42, xr = 0.55, yb = -0.62, yt = 0.7;
    const kx = x < 0 ? x / xl : x / xr, ky = y < 0 ? y / yb : y / yt;
    const k = Math.max(kx, ky) || 1;
    x /= k; y /= k;
  }
  tubEl.classList.add('show');
  tubEl.classList.toggle('edge', out);
  tubEl.style.transform = `translate(${(x * 0.5 + 0.5) * innerWidth}px, ${(-y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%)`;
  tubEl.querySelector('span').textContent = `${Math.round(dist)}m`;
  tubEl.querySelector('i').style.transform = `rotate(${Math.atan2(-y, x)}rad)`;
}

// 今のエリアの残りの壁 (ミニマップの下に常に出す)
function updateWallCount() {
  const [left, all] = world.areaWalls();
  $('wallCount').textContent = left ? `残りの壁 ${left} / ${all}` : `壁はすべて壊した！`;
  $('wallCount').classList.toggle('done', left === 0);
}

function rollDamage(mul = 1) {
  const crit = Math.random() < stat('crit');
  return { dmg: Math.max(1, Math.round(stat('power') * mul * (crit ? 3 : 1))), crit };
}

crab.onStrike = (side, tip) => {
  if (mode === 'intro') { intro.strike(tip); return; }
  fwd.set(Math.sin(crab.root.rotation.y), 0, Math.cos(crab.root.rotation.y));
  const wall = world.wallAt(tip, 0.45) || world.wallAt(tmp.copy(tip).addScaledVector(fwd, 0.6), 0.35);
  if (!wall) { sfx.whoosh(); return; }
  const { dmg, crit } = rollDamage();
  const solid = TIERS[wall.tier].solid;
  fx.hitSpark(tip, crit && !solid);
  fx.debris(tip, fwd.clone().negate(), solid ? 2 : crit ? 10 : 5, 0.18);
  if (!solid) sfx.hit(crit);
  hitstop = Math.max(hitstop, crit ? 0.09 : 0.05);
  shake = Math.max(shake, crit ? 0.35 : 0.18);
  hitWall(wall, dmg, crit, tip, fwd);
  if (state.skills.quake && !solid) {
    for (const w of world.wallsNear(tip, 3.2)) {
      if (w === wall) continue;
      hitWall(w, Math.max(1, Math.round(dmg * 0.4)), false, new THREE.Vector3(w.c.x, 2, w.c.y), fwd);
    }
  }
  updateHud();
};

crab.onSpin = () => {
  const c = crab.root.position;
  fx.ring(c, 4.5, 0xfff0a0);
  sfx.spin();
  shake = 0.4;
  for (const w of world.wallsNear(c, 4.3)) {
    const { dmg, crit } = rollDamage(4);
    const dir = new THREE.Vector3(w.c.x - c.x, 0, w.c.y - c.z).normalize();
    const at = new THREE.Vector3(w.c.x, 2, w.c.y);
    fx.hitSpark(at, crit);
    hitWall(w, dmg, crit, at, dir);
  }
  updateHud();
};

// ---- スキル -------------------------------------------------------------
const cooldowns = {};
let rushT = 0;
function useSkill(id) {
  const sk = SKILLS.find((s) => s.id === id);
  if (!state.skills[id]) { toast(`「${sk.name}」は母船のショップで購入できます`); sfx.error(); return; }
  if ((cooldowns[id] || 0) > 0) { sfx.error(); return; }
  if (id === 'remote') { openShop(); return; }
  if (id === 'radar') startRadar();
  if (id === 'spin' && !crab.spin()) return;
  if (id === 'rush') { rushT = 5; fx.popup(crab.root.position.clone().setY(3.4), 'ハサミラッシュ！', '#ff9a3c', 30); sfx.buy(); }
  cooldowns[id] = sk.cd;
}

// ---- 壁レーダー: 残っている壁 (水色) と残骸 (黄色) を光らせる ----
const RADAR_MAX = 500;
const wallBeams = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.35, 0.6, 26, 6, 1, true),
  new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, opacity: 0.4, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }),
  RADAR_MAX);
wallBeams.count = 0;
wallBeams.frustumCulled = false;
scene.add(wallBeams);
const radarBeams = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.18, 0.35, 30, 6, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.45, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }),
  RADAR_MAX);
radarBeams.count = 0;
radarBeams.frustumCulled = false;
scene.add(radarBeams);
let radarT = 0;
const radarM = new THREE.Matrix4();
function startRadar() {
  radarT = 10;
  fx.ring(crab.root.position, 14, 0xfff27a);
  sfx.zap();
  const n = loot.items.length, [w] = world.areaWalls();
  toast(`壁レーダー：残りの壁 ${w} 枚・残骸 ${n} 個`);
}
function updateRadar(dt) {
  radarT = Math.max(0, radarT - dt);
  minimap.radar = radarT;
  world.radar = radarT;
  if (radarT <= 0) { radarBeams.count = 0; wallBeams.count = 0; return; }
  let j = 0;
  for (const w of world.cur.walls) {
    if (j >= RADAR_MAX) break;
    if (!w.alive || TIERS[w.tier].solid) continue;
    radarM.makeTranslation(w.c.x, 13 + w.h / 2, w.c.y);
    wallBeams.setMatrixAt(j++, radarM);
  }
  wallBeams.count = j;
  wallBeams.instanceMatrix.needsUpdate = true;
  wallBeams.material.opacity = Math.min(1, radarT) * (0.3 + Math.sin(performance.now() / 170) * 0.08);
  let i = 0;
  for (const it of loot.items) {
    if (i >= RADAR_MAX) break;
    const p = it.m.position;
    radarM.makeTranslation(p.x, 15, p.z);
    radarBeams.setMatrixAt(i++, radarM);
  }
  radarBeams.count = i;
  radarBeams.instanceMatrix.needsUpdate = true;
  radarBeams.material.opacity = Math.min(1, radarT) * (0.35 + Math.sin(performance.now() / 150) * 0.1);
}

// ---- 回収・納品・クリスタル --------------------------------------------------
const capacity = () => stat('cap');
function collect(tier) {
  state.carried.push(tier);
  sfx.pickup(state.carried.length / capacity());
  if (state.carried.length >= capacity()) fx.popup(crab.root.position.clone().setY(3.6), 'いっぱい！', '#ff7a6a', 26);
  updateHud();
}

function deliver(dest = ship.pos, popY = 5) {
  if (!state.carried.length) return;
  let gain = 0;
  const from = crab.root.position.clone().setY(2);
  const to = dest.clone().setY(popY === 5 ? 2.5 : 0.5);
  state.carried.forEach((t, i) => {
    gain += TIERS[t].value;
    if (i < 24) loot.fling(from, to, t, i * 0.035);
  });
  state.carried = [];
  gain = Math.round(gain * stat('value'));
  state.money += gain;
  state.totalEarned += gain;
  fx.popup(dest.clone().setY(popY), `+${gain.toLocaleString()} G`, '#ffd84a', 38);
  sfx.cash();
  if (state.tutorialBroken && !state.hosesOpen) openHoses();
  save();
  updateHud();
}

let hoseGrowT = -1;
function openHoses() {
  state.hosesOpen = true;
  hoseGrowT = 0;
  shake = 0.5;
  sfx.spin();
  setTimeout(() => { toast('母船がホースを伸ばした！ ホースからステージへ行こう'); refreshObjective(true); }, 900);
}

function takeCrystal(area) {
  state.crystals[area.id] = true;
  world.takeCrystal(area);
  world.setSignCrystal(area.id);
  fx.ring(area.crystal.pos, 6, area.stage.crystal);
  fx.popup(area.crystal.pos.clone().setY(4), 'クリスタル獲得！', '#9ff4ff', 40);
  sfx.fanfare();
  shake = 0.4;
  const n = crystalCount();
  if (n >= STAGES.length) {
    world.unseal();
    toast('クリスタルが揃った！ ラスト壁の封印が解けた');
  } else toast(`クリスタル ${n} / ${STAGES.length}`);
  save();
  updateHud();
  refreshObjective(true);
}

// ---- 仲間 -----------------------------------------------------------------
let buffT = 0, buffK = 1.3;
function freeHelper(h) {
  helpers.free(h, world.cur);
  h.areaId = world.cur.id;
  state.helpers[h.id] = true;
  fx.ring(h.pos, 4, 0xffe680);
  fx.popup(h.pos.clone().setY(3.4), `${h.def.name}が仲間になった！`, h.def.color, 32);
  toast(`${h.def.name}：${h.def.role}`);
  sfx.fanfare();
  save();
  updateHud();
}

function wallMid(w) { return new THREE.Vector3(w.c.x, 2, w.c.y); }
const helperCtx = {
  world, crab, loot, fx, sfx, ship,
  collide: (pos, r) => world.collide(pos, r, world.cur.id === 'hub' ? [{ x: ship.pos.x, z: ship.pos.z, r: ship.radius }] : []),
  /** 仲間が狙う壁: カニが殴っている壁を優先、なければカニ(またはcenter)に近い壁 */
  pickWall(h, range, center = crab.root.position) {
    const list = world.wallsNear(center, range);
    if (!list.length) return null;
    if (h.id === 'squid' && hpWall && list.includes(hpWall) && !(hpWall.frozenT > 1)) return hpWall;
    if (h.id === 'shrimp') { const fz = list.find((w) => w.frozenT > 0); if (fz) return fz; }
    const unfrozen = h.id === 'squid' ? list.filter((w) => !(w.frozenT > 1)) : list;
    const pool = unfrozen.length ? unfrozen : list;
    const d = (w) => Math.hypot(w.c.x - center.x, w.c.y - center.z);
    return pool.sort((a, b) => d(a) - d(b))[0];
  },
  iceShot(h, w) {
    sfx.freeze();
    helpers.shoot(h.pos.clone().setY(2), wallMid(w), () => {
      if (!w.alive) return;
      w.frozenT = 7 + (state.hlv.squidPower || 0) * 0.5;
      const at = wallMid(w);
      fx.ring(at, 2, 0xbff4ff);
      hitWall(w, Math.max(1, Math.round(stat('power') * 0.3 * hstat('squidPower'))), false, at, at.clone().sub(h.pos).setY(0).normalize());
      updateHud();
    });
  },
  zap(h) {
    sfx.zap();
    const R = 7 + (state.hlv.shrimpZap || 0) * 0.6;
    buffK = hstat('shrimpZap');
    fx.ring(h.pos, R, 0xfff06a);
    if (crab.root.position.distanceTo(h.pos) < R + 0.5) {
      if (buffT <= 0) fx.popup(crab.root.position.clone().setY(3.4), '加速！', '#fff06a', 26);
      buffT = 6;
    }
    for (const o of helpers.active) if (o.pos.distanceTo(h.pos) < R + 0.5) o.buffT = 6;
  },
  beam(h, w) {
    sfx.beam();
    const from = h.m.tips[0].getWorldPosition(new THREE.Vector3());
    const at = wallMid(w);
    helpers.beam(from, at);
    fx.hitSpark(at, true);
    hitWall(w, Math.max(1, Math.round(stat('power') * 3 * hstat('shrimpBeam'))), false, at, at.clone().sub(h.pos).setY(0).normalize());
    shake = Math.max(shake, 0.15);
    updateHud();
  },
  hstat,
  buffK: () => buffK,
  applyUps() { for (const h of helpers.list) h.applyUps?.(this); },
  payout(tiers, at, name) {
    if (!tiers.length) return;
    const gain = Math.round(tiers.reduce((s, t) => s + TIERS[t].value, 0) * stat('value'));
    state.money += gain;
    state.totalEarned += gain;
    fx.popup(at, `+${gain.toLocaleString()} G（${name}）`, '#ffd84a', 28);
    sfx.cash();
    save();
    updateHud();
  },
};

// ---- 調べる (F) ----------------------------------------------------------
function interactTarget() {
  const p = crab.root.position;
  if (world.cur.id === 'hub') {
    if (p.distanceTo(ship.pos) < ship.radius + 2.8) {
      return readyToEscape() ? { kind: 'board', label: world.wallsLeft === 0 ? '母船に乗り込む（すべての壁を壊した！）' : '母船に乗り込む' }
        : { kind: 'shop', label: state.escaped ? '母船ショップ（飛び立つ）' : '母船ショップ' };
    }
    if (state.hosesOpen) {
      for (const st of STAGES) {
        const h = world.hubHoses[st.id];
        if (p.distanceTo(h.pad) < 2.8) return { kind: 'go', id: st.id, label: `ホースで「${st.name}」へ` };
      }
    }
  } else if (p.distanceTo(world.cur.tubPos) < 3.8) {
    return { kind: 'back', label: 'ホースで母船へ戻る' };
  }
  // 仲間に話しかける (ほかの操作より優先度は低い)
  let best = null, bd = 3.4;
  for (const h of helpers.active) {
    if (!h.group.visible || h.areaId !== world.cur.id) continue;
    const d = p.distanceTo(h.pos);
    if (d < bd) { bd = d; best = h; }
  }
  if (best) return { kind: 'talk', h: best, label: `${best.def.name}と話す` };
  return null;
}
function interact() {
  const t = interactTarget();
  if (!t) return;
  if (t.kind === 'shop') openShop();
  if (t.kind === 'go') travelTo(t.id);
  if (t.kind === 'back') travelTo('hub');
  if (t.kind === 'board') startEnding();
  if (t.kind === 'talk') startTalk(t.h);
}

// ---- 仲間との会話 ---------------------------------------------------------
const talks = new Talks();
let talk = null;
function startTalk(h) {
  mode = 'talk';
  keys.clear(); punchHeld = false;
  crab.velocity.set(0, 0, 0);
  const s = {
    crystals: state.crystals, hlv: state.hlv, lv: state.lv, broken: state.broken.length,
    carriedFull: state.carried.length >= capacity(), ready: readyToEscape(), escaped: state.escaped,
  };
  talk = { h, pages: talks.next(h.id, s), i: 0, shown: 0 };
  showTalkPage();
}
function showTalkPage() {
  const [who] = talk.pages[talk.i];
  const def = who === 'crab' ? { name: 'カベハカニ', color: '#14b0bf' } : talk.h.def;
  $('talkName').textContent = def.name;
  $('talkName').style.background = def.color;
  $('talkText').textContent = '';
  talk.shown = 0;
  $('talk').classList.add('show');
  sfx.talk();
}
function advanceTalk() {
  if (!talk) return;
  const text = talk.pages[talk.i][1];
  if (talk.shown < text.length) { talk.shown = text.length; $('talkText').textContent = text; return; } // 文字送りを飛ばす
  talk.i++;
  if (talk.i >= talk.pages.length) endTalk(); else showTalkPage();
}
function endTalk() {
  $('talk').classList.remove('show');
  talk = null;
  if (mode === 'talk') mode = 'play';
}
function updateTalk(dt) {
  if (!talk) return;
  const text = talk.pages[talk.i][1];
  if (talk.shown < text.length) {
    const before = Math.floor(talk.shown);
    talk.shown = Math.min(text.length, talk.shown + dt * 38);
    if (Math.floor(talk.shown) !== before) {
      $('talkText').textContent = text.slice(0, Math.floor(talk.shown));
      if (Math.floor(talk.shown) % 3 === 0) sfx.talk();
    }
  }
  // 向かい合う
  const h = talk.h, p = crab.root.position;
  const toCrab = new THREE.Vector3(p.x - h.pos.x, 0, p.z - h.pos.z);
  h.face(dt, toCrab);
  h.animate(dt, 0);
  const yaw = Math.atan2(-toCrab.x, -toCrab.z);
  crab.root.rotation.y += Math.atan2(Math.sin(yaw - crab.root.rotation.y), Math.cos(yaw - crab.root.rotation.y)) * (1 - Math.exp(-dt * 8));
}

// ---- ショップ -------------------------------------------------------------
const shop = new Shop(state, {
  onBuy: (what) => {
    sfx.buy();
    if (what === 'repair') {
      ship.setRepair(state.repair);
      shake = 0.3;
      if (readyToEscape()) toast('母船の準備ができた！ 乗り込んで突撃しよう');
      refreshObjective(true);
    }
    if (what === 'help') helperCtx.applyUps();
    save(); renderSkillBar(); renderHelp(); updateHud();
  },
  onFail: () => sfx.error(),
  canFly: () => {
    const left = world.wallsLeft;
    const near = world.cur.id === 'hub' && crab.root.position.distanceTo(ship.pos) < ship.radius + 4;
    return { ok: state.escaped && near, left, why: '母船のそばでショップを開いたときに飛び立てます' };
  },
  onFly: () => { closeShop(); startEnding(); },
});
function openShop() { keys.clear(); punchHeld = false; unlockPointer(); shop.open(); mode = 'shop'; }
function closeShop() { shop.close(); mode = 'play'; lockPointer(); }
$('shopClose').addEventListener('click', closeShop);

// ---- エンディング: 母船で突撃 ------------------------------------------------
const en = { phase: '', t: 0 };
const HATCH = new THREE.Vector3(0, 1.2, 3.0);
function startEnding() {
  unlockPointer();
  mode = 'ending';
  // 仲間も一緒に乗り込む (近い順に)
  const crew = helpers.active.filter((h) => h.group.visible && h.areaId === 'hub')
    .sort((a, b) => a.pos.distanceTo(HATCH) - b.pos.distanceTo(HATCH));
  let t0 = 0.2;
  const list = crew.map((h) => {
    const c = { h, from: h.pos.clone(), start: t0, dur: 0.55 + h.pos.distanceTo(HATCH) * 0.035 };
    t0 += 0.35;
    return c;
  });
  const left = world.wallsLeft;
  const kind = left === 0 ? 'true' : state.escaped ? 'flight' : 'escape';
  Object.assign(en, { phase: 'board', t: 0, from: crab.root.position.clone(), crew: list, crabStart: t0, kind, left });
  ship.hatchTarget = 1;
  keys.clear(); punchHeld = false;
  $('prompt').classList.remove('show');
  document.body.classList.remove('playing');
}

function updateEnding(dt) {
  en.t += dt;
  const sp = ship.group.position;
  if (en.phase === 'board') {
    // 仲間が順番に跳び乗り、最後にカベハカニ
    for (const c of en.crew) {
      const k = THREE.MathUtils.clamp((en.t - c.start) / c.dur, 0, 1);
      if (k <= 0) { c.h.face(dt, HATCH.clone().sub(c.h.pos).setY(0)); c.h.animate(dt, 0); continue; }
      if (!c.jumped) { c.jumped = true; sfx.hop(); }
      if (!c.h.group.visible) continue;
      c.h.pos.lerpVectors(c.from, HATCH, k);
      c.h.pos.y += Math.sin(k * Math.PI) * 2.6;
      c.h.group.scale.setScalar(1 - k * 0.5);
      if (k >= 1) c.h.group.visible = false;
    }
    const k = THREE.MathUtils.clamp((en.t - en.crabStart) / 0.9, 0, 1);
    if (k > 0) {
      crab.root.position.lerpVectors(en.from, HATCH, k);
      crab.root.position.y += Math.sin(k * Math.PI) * 2.5;
      crab.root.scale.setScalar(1 - k * 0.5);
    }
    if (k >= 1) {
      crab.root.visible = false; crab.root.scale.setScalar(1); ship.hatchTarget = 0; sfx.hop();
      en.phase = 'reel'; en.t = 0;
      sfx.reel(1.4);
    }
  } else if (en.phase === 'reel') {
    // 飛び立つ前にホースを巻き取る
    const k = Math.min(1, en.t / 1.4);
    world.setHoseGrow(1 - k * k);
    shake = Math.max(shake, 0.08);
    if (k >= 1) { en.phase = 'lift'; en.t = 0; }
  } else if (en.phase === 'lift') {
    const k = Math.min(1, en.t / 1.6);
    sp.y = THREE.MathUtils.smoothstep(k, 0, 1) * 3;
    ship.glow = k * 0.6;
    ship.body.rotation.z = Math.sin(en.t * 6) * 0.02;
    shake = Math.max(shake, 0.15);
    if (k >= 1) { en.phase = 'charge'; en.t = 0; sfx.charge(); }
  } else if (en.phase === 'charge') {
    const k = Math.min(1, en.t / 1.2);
    sp.z = k * 3;
    ship.glow = 0.6 + k * 1.2;
    shake = Math.max(shake, 0.1 + k * 0.3);
    if (k >= 1) { en.phase = 'ram'; en.t = 0; en.z0 = sp.z; sfx.dash(); }
  } else if (en.phase === 'ram') {
    sp.z = en.z0 - 70 * en.t * en.t - 8 * en.t;
    ship.glow = 2;
    if (world.lastWall.alive && sp.z - 5.5 < world.lastWall.c.y) {
      const w = world.lastWall;
      world.remove(w);
      const dir = new THREE.Vector3(0, 0, -1);
      fx.wallBreak(w, dir, 0xc04050);
      fx.wallBreak(w, dir, 0x8a3040);
      fx.ring(new THREE.Vector3(w.c.x, 0, w.c.y), 10, 0xffe680);
      sfx.crumble(); sfx.crumble();
      shake = 1.2;
      hitstop = 0.25;
      flash();
    }
    if (sp.z < -30) { en.phase = 'fly'; en.t = 0; }
  } else if (en.phase === 'fly') {
    // 崖の向こうへ
    sp.z -= dt * 40;
    sp.y += dt * (6 + en.t * (en.kind === 'true' ? 4 : 10));
    if (en.kind === 'true') {
      // 夜明けの空へ
      const k = Math.min(1, en.t / 5);
      scene.background.lerpColors(HUB_SKY, DAWN, k);
      scene.fog.color.copy(scene.background);
      ship.body.rotation.z = Math.sin(en.t * 1.5) * 0.06;
      if (en.t > 6.5) showResult(en.kind);
    } else if (en.t > 2.6) showResult(en.kind);
  }
}
const HUB_SKY = new THREE.Color(0x9fd8e8), DAWN = new THREE.Color(0xffc08a);

function showResult(kind = 'escape') {
  mode = 'result';
  unlockPointer();
  state.escaped = true;
  if (kind === 'true') state.trueEnd = true;
  save();
  const m = Math.floor(state.playTime / 60), s = Math.floor(state.playTime % 60);
  const left = world.wallsLeft;
  $('resultStats').innerHTML = `
    <div><span>壊した壁</span><b>${state.broken.length.toLocaleString()}</b></div>
    ${kind === 'true' ? '' : `<div><span>残りの壁</span><b>${left.toLocaleString()}</b></div>`}
    <div><span>稼いだお金</span><b>${state.totalEarned.toLocaleString()} G</b></div>
    <div><span>プレイ時間</span><b>${Math.floor(m / 60) ? `${Math.floor(m / 60)}時間` : ''}${m % 60}分${String(s).padStart(2, '0')}秒</b></div>`;
  const title = { escape: '脱出成功！', flight: 'ひとっ飛び！', true: '真エンディング' }[kind];
  const msg = {
    escape: 'カベハカニたちは母船でハチの巣の外壁を突き破り、崖の向こうへ飛び出した！<br>……でも迷宮には、まだ壊していない壁が残っている。<b>すべての壁を壊してから飛び立つと……？</b>',
    flight: `崖の向こうをひと回りして、母船の部屋に戻ってきた。<br>すべての壁を壊してから飛び立つと……？（残り ${left.toLocaleString()} 枚）`,
    true: 'ハチの巣は、壁という壁がすべて崩れ去った。<br>もう閉じ込めるものは何もない。カベハカニと仲間たちを乗せた母船は、<br>夜明けの空を突き抜けて、ふたたび宇宙の冒険へと旅立っていった。',
  }[kind];
  $('resultTitle').textContent = title;
  $('resultMsg').innerHTML = msg;
  $('resultCrew').innerHTML = kind === 'true'
    ? CHARS.filter((c) => c.always || state.helpers[c.id]).map((c) => `<div class="crew" style="--c:${c.color}"><i>${c.name[0]}</i><b>${c.name}</b><small>${c.role}</small></div>`).join('')
    : '';
  $('resultThanks').style.display = kind === 'true' ? '' : 'none';
  $('continueBtn').textContent = '母船の部屋に戻る';
  $('result').classList.toggle('true', kind === 'true');
  $('result').classList.add('show');
  sfx.fanfare();
  if (kind === 'true') setTimeout(() => sfx.fanfare(), 700);
}
$('continueBtn').addEventListener('click', () => {
  lockPointer();
  $('result').classList.remove('show');
  ship.group.position.set(0, 0, 0);
  ship.glow = 0;
  for (const h of helpers.list) h.group.scale.setScalar(1);
  hoseGrowT = 0; // ホースをまた伸ばす
  switchArea('hub'); // 空の色を戻す
  document.body.classList.add('playing');
  spawnFromShip();
  refreshObjective(true);
  setTimeout(() => toast('母船ショップの「母船」タブから、いつでも飛び立てます'), 1800);
});
$('restartBtn').addEventListener('click', () => { try { localStorage.removeItem(SAVE_KEY); } catch {} location.reload(); });

// ---- HUD ------------------------------------------------------------------
function updateHud() {
  $('money').textContent = state.money.toLocaleString();
  const cap = capacity(), n = state.carried.length;
  $('loadText').textContent = `${n} / ${cap}`;
  $('loadBar').style.width = `${Math.min(100, (n / cap) * 100)}%`;
  $('loadBar').classList.toggle('full', n >= cap);
  $('crystals').innerHTML = STAGES.map((s) =>
    `<i style="--c:#${s.crystal.toString(16).padStart(6, '0')}" class="${state.crystals[s.id] ? 'on' : ''}"></i>`).join('');
  $('friends').innerHTML = HELPERS.map((h) =>
    `<i style="--c:${h.color}" class="${state.helpers[h.id] ? 'on' : ''}" title="${h.name}">${state.helpers[h.id] ? h.name[0] : '?'}</i>`).join('');
  $('repairs').innerHTML = REPAIRS.map((r, i) => `<i class="${state.repair > i ? 'on' : ''}"></i>`).join('');
  crab.setLoad(Math.min(1, n / cap), state.carried.slice(-crab.pile.length).map((t) => TIERS[t].chunk));
  shop.render();
}

function objectiveText() {
  if (!state.tutorialBroken) return '正面のチュートリアル壁を殴って壊そう';
  if (!state.hosesOpen) return '残骸を拾って、母船に納品しよう';
  if (crystalCount() < STAGES.length) return 'ホースでステージへ行き、クリスタルを探そう';
  if (state.repair < REPAIRS.length) return 'ショップの「母船」タブで母船を修理しよう';
  if (!state.escaped) return '母船に乗り込み、ラスト壁を突き破れ！';
  if (!state.trueEnd) {
    const n = world.wallsLeft;
    return n > 0 ? `すべての壁を壊して、母船で飛び立とう（残り ${n.toLocaleString()} 枚）` : 'すべての壁を壊した！ 母船ショップから飛び立とう';
  }
  return '真エンディング達成！ おつかれさま';
}
let lastObjective = '';
function refreshObjective(pulse) {
  const t = objectiveText();
  $('objText').textContent = t;
  if (pulse && t !== lastObjective) {
    $('objective').classList.remove('pulse');
    void $('objective').offsetWidth;
    $('objective').classList.add('pulse');
  }
  lastObjective = t;
}

function renderSkillBar() {
  $('skills').innerHTML = (state.lv.dash ? `<div class="slot" id="slot-dash"><kbd>${keyLabel(settings.keys.dash)}</kbd><span>ダッシュ</span><i></i></div>` : '') +
    SKILLS.filter((s) => s.key).map((s) => `
    <div class="slot ${state.skills[s.id] ? '' : 'locked'}" id="slot-${s.id}">
      <kbd>${keyLabel(settings.keys['skill' + s.key])}</kbd><span>${s.name}</span><i></i>
    </div>`).join('');
}

let toastTimer = 0;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('show');
  toastTimer = 3.2;
}
function flash() {
  $('flash').classList.remove('go');
  void $('flash').offsetWidth;
  $('flash').classList.add('go');
}
updateHud();
refreshObjective(false);
applySettings();

// ---- メインループ -----------------------------------------------------------
let hitstop = 0, shake = 0;
const moveLocal = new THREE.Vector3();
const moveWorld = new THREE.Vector3();
const camTarget = new THREE.Vector3(0, 30, 0);
const clock = new THREE.Clock();
let titleT = 0;
const rushRing = new THREE.Mesh(
  new THREE.RingGeometry(1.6, 2.0, 32),
  new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
);
rushRing.rotation.x = -Math.PI / 2;
rushRing.visible = false;
scene.add(rushRing);

function frame() {
  let dt = Math.min(clock.getDelta(), 1 / 20);
  if (window.__game?.paused) dt = 0;
  const realDt = dt;

  if (held('camL')) camYaw += dt * 2.2;
  if (held('camR')) camYaw -= dt * 2.2;
  if (hitstop > 0) { hitstop -= dt; dt *= 0.05; }
  if (mode === 'shop' || mode === 'result' || mode === 'pause') dt = 0;

  const p = crab.root.position;

  if (mode === 'play') {
    state.playTime += dt;
    moveLocal.set(
      (held('left') ? 1 : 0) - (held('right') ? 1 : 0),
      0,
      (held('up') ? 1 : 0) - (held('down') ? 1 : 0)
    );
    if (moveLocal.lengthSq() > 1) moveLocal.normalize();

    const yaw = crab.root.rotation.y;
    const diff = Math.atan2(Math.sin(camYaw - yaw), Math.cos(camYaw - yaw));
    crab.root.rotation.y = yaw + diff * (1 - Math.exp(-dt * 14));

    const punching = crab.punches.length > 0;
    const speed = (Math.abs(moveLocal.x) > 0.1 ? 6.5 : 4.2) * stat('move') * (punching ? 0.35 : 1) * (buffT > 0 ? buffK : 1);
    moveWorld.copy(moveLocal).applyAxisAngle(THREE.Object3D.DEFAULT_UP, crab.root.rotation.y).multiplyScalar(speed);
    if (dashT > 0) {
      dashT -= dt;
      crab.velocity.copy(dashDir).multiplyScalar(24 * stat('move'));
      if (Math.random() < 0.6) fx.debris(p.clone().setY(0.3), dashDir.clone().negate(), 2, 0.12);
    } else crab.velocity.lerp(moveWorld, 1 - Math.exp(-dt * 14));
    // 速いときは細かく分けて動かし、壁をすり抜けないようにする
    const extra = world.cur.id === 'hub' ? [{ x: ship.pos.x, z: ship.pos.z, r: ship.radius }] : [];
    const steps = Math.max(1, Math.ceil((crab.velocity.length() * dt) / 0.4));
    for (let i = 0; i < steps; i++) {
      p.addScaledVector(crab.velocity, dt / steps);
      world.collide(p, 1.25, extra);
    }

    crab.punchSpeed = stat('speed') * (rushT > 0 ? 2.5 : 1) * (buffT > 0 ? buffK : 1);
    if (punchHeld && crab.punch()) sfx.swing();

    const area = world.cur;
    if (area.id === 'hub') {
      if (state.carried.length && p.distanceTo(ship.pos) < ship.radius + 1.8) deliver();
    } else {
      // ステージの納品所
      if (state.carried.length && Math.hypot(p.x - area.depot.x, p.z - area.depot.z) < area.depotR + 0.7) deliver(area.depot, 3.2);
      const c = area.crystal;
      if (!c.taken && Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 3.2) takeCrystal(area);
    }
    // 檻の仲間に出会ったら解放
    for (const h of helpers.list) {
      if (h.state === 'caged' && h.def.stage === area.id && p.distanceTo(h.pos) < 3.6) freeHelper(h);
    }
    // 訪れた部屋を記録 (ミニマップ用)
    const cell = area.cellOf(p);
    if (cell) {
      const k = `${cell.q},${cell.r}`;
      const seen = (state.seen[area.id] ||= []);
      if (!seen.includes(k)) seen.push(k);
    }
  } else {
    moveLocal.set(0, 0, 0);
  }
  if (mode === 'travel') updateTravel(dt);
  if (mode === 'ending') updateEnding(dt);
  if (mode === 'talk') updateTalk(realDt);
  updateChain(dt);
  updateRadar(dt);
  updateTubMark();
  dashCd = Math.max(0, dashCd - dt);
  // ダッシュ最大強化: 押しっぱなしで連続ダッシュ
  if (mode === 'play' && held('dash') && state.lv.dash >= DASH_MAX && dashCd <= 0 && dashT <= 0) tryDash();
  const dashEl = document.querySelector('#slot-dash i');
  if (dashEl) dashEl.style.height = `${state.lv.dash ? (dashCd / stat('dash')) * 100 : 0}%`;

  if (mode !== 'title' && crab.root.visible) crab.update(dt, moveLocal);
  world.update(dt);
  ship.update(dt);
  fx.update(dt);
  helpers.update(dt, helperCtx, mode === 'play');
  drone.update(mode === 'pause' ? 0 : realDt, p, camYaw, birdHeld && (mode === 'play' || mode === 'shop' || mode === 'talk'));
  drone.group.visible = crab.root.visible && drone.bird < 0.4 && mode !== 'intro';
  buffT = Math.max(0, buffT - dt);
  $('buff').classList.toggle('show', buffT > 0 && (mode === 'play' || mode === 'talk'));
  $('birdBadge').classList.toggle('show', drone.bird > 0.5);
  $('lockHint').classList.toggle('show', mode === 'play' && !locked() && !lockFailed);
  if (buffT > 0 && Math.random() < dt * 8) fx.hitSpark(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4)), true);
  loot.update(dt, p, mode === 'play' ? stat('magnet') : 0, () => capacity() - state.carried.length, collect);

  if (hoseGrowT >= 0) {
    hoseGrowT = Math.min(1, hoseGrowT + dt / 2.5);
    world.setHoseGrow(hoseGrowT);
    if (hoseGrowT >= 1) hoseGrowT = -1;
  }

  for (const s of SKILLS) {
    if (!s.key) continue;
    cooldowns[s.id] = Math.max(0, (cooldowns[s.id] || 0) - dt);
    const el = document.querySelector(`#slot-${s.id} i`);
    if (el) el.style.height = `${(cooldowns[s.id] / s.cd) * 100}%`;
  }
  rushT = Math.max(0, rushT - dt);
  rushRing.visible = rushT > 0;
  if (rushT > 0) {
    rushRing.position.set(p.x, 0.08, p.z);
    rushRing.rotation.z += dt * 4;
  }

  // UI
  solidMsgT -= realDt;
  if (toastTimer > 0 && (toastTimer -= realDt) <= 0) $('toast').classList.remove('show');
  const it = mode === 'play' ? interactTarget() : null;
  $('prompt').classList.toggle('show', !!it);
  if (it) $('promptText').textContent = it.label;

  // カメラ
  if (mode === 'intro') {
    if (intro.update(realDt, camera)) endIntro();
  } else if (mode === 'title') {
    titleT += realDt;
    camera.position.set(Math.sin(titleT * 0.08) * 40, 30, Math.cos(titleT * 0.08) * 40);
    camera.lookAt(0, 0, 0);
  } else if (mode === 'ending' || mode === 'result') {
    // 飛び立った後は母船を追いかける
    if (en.phase === 'fly' || (mode === 'result' && ship.pos.z < -30)) camera.position.lerp(tmp.set(ship.pos.x + 14, ship.pos.y + 5, ship.pos.z + 26), 1 - Math.exp(-realDt * 2));
    else camera.position.lerp(tmp.set(15, 7, -3), 1 - Math.exp(-realDt * 3));
    camera.lookAt(ship.pos.x, ship.pos.y + 2, ship.pos.z);
  } else if (mode === 'travel' && (tr.phase === 'climb' || tr.phase === 'slide')) {
    camTarget.copy(p).setY(p.y + 1.2);
    camera.position.set(camTarget.x - 11, camTarget.y + 2.5, camTarget.z + 7);
    camera.lookAt(camTarget);
  } else {
    camTarget.lerp(tmp.copy(p).setY(p.y + 1.6), 1 - Math.exp(-realDt * 10));
    const cp = Math.cos(camPitch), cy = camYaw + viewOffset;
    camera.position.set(
      camTarget.x - Math.sin(cy) * camDist * cp,
      camTarget.y + Math.sin(camPitch) * camDist,
      camTarget.z - Math.cos(cy) * camDist * cp
    );
    // ドローン鳥瞰: カメラをドローンの位置へ寄せて真下を見る
    const k = drone.bird * drone.bird * (3 - 2 * drone.bird);
    if (k > 0) {
      camera.position.lerp(drone.pos, k);
      camera.up.set(Math.sin(camYaw) * k, 1 - k, Math.cos(camYaw) * k).normalize();
    } else camera.up.set(0, 1, 0);
    camera.lookAt(camTarget.x, camTarget.y + 0.6 * (1 - k), camTarget.z);
    scene.fog.near = 50 + k * 60;
    scene.fog.far = 130 + k * 150;
  }
  if (shake > 0) {
    if (mode !== 'pause') shake = Math.max(0, shake - realDt * 2.5);
    const a = shake * shake * 0.6 * settings.shake;
    camera.position.x += (Math.random() - 0.5) * a;
    camera.position.y += (Math.random() - 0.5) * a;
  }

  fadeOccluders();
  const sc = mode === 'title' || mode === 'ending' ? world.cur.origin : p;
  sun.position.set(sc.x + 12, 30, sc.z + 8);
  sun.target.position.set(sc.x, 0, sc.z);

  renderer.render(scene, camera);
  fx.updateLabels();
  updateHpBar(realDt);
  if (mode !== 'title' && mode !== 'intro') minimap.draw({ world, crab, camYaw, loot, ship, state, hubHosesOpen: state.hosesOpen, helpers });
  requestAnimationFrame(frame);
}

// カメラとカニの間にある壁・ホース・母船を半透明にする
const ray = new THREE.Raycaster();
const faded = new Set();
const camDir = new THREE.Vector3();
function fadeOccluders() {
  const now = new Set();
  if ((mode === 'play' || mode === 'travel' || mode === 'talk' || mode === 'pause') && drone.bird < 0.3) {
    const meshes = world.cur.walls.filter((w) => w.alive).map((w) => w.mesh);
    if (world.cur.id === 'hub') {
      for (const h of Object.values(world.hubHoses)) meshes.push(h.mesh);
    } else meshes.push(world.cur.hose.mesh);
    for (const y of [0.4, 1.4]) {
      const target = tmp.copy(crab.root.position).setY(crab.root.position.y + y);
      camDir.subVectors(camera.position, target);
      ray.set(target, camDir.normalize());
      ray.far = camera.position.distanceTo(target);
      for (const h of ray.intersectObjects(meshes, false)) now.add(h.object);
    }
  }
  // 母船がカメラとカニの間にある・カメラが中に入る時は隠す
  if (mode === 'play' || mode === 'travel' || mode === 'talk' || mode === 'pause') {
    const c = crab.root.position;
    const sp = ship.pos;
    const t = THREE.MathUtils.clamp(((sp.x - c.x) * (camera.position.x - c.x) + (sp.z - c.z) * (camera.position.z - c.z)) /
      (((camera.position.x - c.x) ** 2 + (camera.position.z - c.z) ** 2) || 1), 0, 1);
    const qx = c.x + (camera.position.x - c.x) * t, qz = c.z + (camera.position.z - c.z) * t;
    const qy = c.y + 1 + (camera.position.y - c.y - 1) * t;
    ship.group.visible = !(world.cur.id === 'hub' && Math.hypot(qx - sp.x, qz - sp.z) < ship.radius + 0.6 && qy < 7);
  } else ship.group.visible = true;
  const setFade = (m, on) => {
    if (m.material === world.solidMat) { m.material = m.material.clone(); }
    m.material.transparent = on; m.material.opacity = on ? 0.28 : 1; m.material.depthWrite = !on; m.material.needsUpdate = true;
    for (const c of m.children) c.visible = !on;
  };
  for (const m of faded) if (!now.has(m)) setFade(m, false);
  for (const m of now) if (!faded.has(m)) setFade(m, true);
  faded.clear();
  for (const m of now) faded.add(m);
}

// 殴っている壁のHPバー
const hpEl = $('wallhp');
function updateHpBar(dt) {
  hpTimer -= dt;
  if (!hpWall || hpTimer <= 0 || !hpWall.alive || hpWall.area !== world.cur) { hpEl.classList.remove('show'); return; }
  const v = tmp.set(hpWall.c.x, hpWall.h + 0.9, hpWall.c.y).project(camera);
  if (v.z > 1) { hpEl.classList.remove('show'); return; }
  hpEl.classList.add('show');
  hpEl.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%)`;
  hpEl.querySelector('b').textContent = TIERS[hpWall.tier].name;
  hpEl.querySelector('span').textContent = `${Math.max(0, Math.ceil(hpWall.hp)).toLocaleString()} / ${hpWall.maxHp.toLocaleString()}`;
  hpEl.querySelector('i').style.width = `${Math.max(0, hpWall.hp / hpWall.maxHp) * 100}%`;
}

requestAnimationFrame(frame);
// 「はじめから」でセーブを消した後はそのまま始める
try { if (sessionStorage.getItem('hanikabe-autostart')) { sessionStorage.removeItem('hanikabe-autostart'); startGame(); } } catch {}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// デバッグ・確認用
window.__game = {
  helpers, drone, freeHelper, setBird: (v) => (birdHeld = v),
  /** テスト用: 描画なしで仲間と残骸だけ進める */
  simulate: (sec, dt = 0.05) => { for (let t = 0; t < sec; t += dt) { loot.update(dt, crab.root.position, 0, () => 0, () => {}); helpers.update(dt, helperCtx, true); world.update(dt); } },
  crab, world, ship, state, keys, loot, startGame, useSkill, travelTo, interact, updateHud, takeCrystal, startEnding,
  get mode() { return mode; },
  get yaw() { return camYaw; }, openShop, closeShop, hstat, openPause, resume, menu, startTalk, advanceTalk, tryDash,
  get talk() { return talk; }, intro, en, showResult, get chainQ() { return chainQ; }, hitWall, settings,
  setPunch: (v) => (punchHeld = v), setYaw: (v) => (camYaw = v),
  setView: (v, d = camDist, pitch = camPitch) => { viewOffset = v; camDist = d; camPitch = pitch; },
};
