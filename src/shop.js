// 強化とスキルの定義、納品所ショップのUI
const pct = (v) => `${Math.round(v * 100)}%`;

export const UPGRADES = [
  { id: 'power',  name: 'パンチ力',   desc: '1発のダメージ',           max: 60, cost: (L) => 10 * 1.55 ** L, val: (L) => Math.round(4 * 1.3 ** L), fmt: (v) => v.toLocaleString() },
  { id: 'speed',  name: 'パンチ速度', desc: 'ハサミを振る速さ',         max: 12, cost: (L) => 15 * 1.75 ** L, val: (L) => 1 + 0.15 * L, fmt: (v) => `×${v.toFixed(2)}` },
  { id: 'cap',    name: '運搬量',     desc: '背中に積める残骸の数',     max: 30, cost: (L) => 8 * 1.5 ** L,   val: (L) => 10 + 6 * L, fmt: (v) => `${v}個` },
  { id: 'magnet', name: '回収範囲',   desc: '残骸を吸い寄せる距離',     max: 10, cost: (L) => 10 * 1.6 ** L,  val: (L) => 2.5 + 0.7 * L, fmt: (v) => `${v.toFixed(1)}m` },
  { id: 'move',   name: '横歩き',     desc: '移動の速さ',               max: 10, cost: (L) => 12 * 1.65 ** L, val: (L) => 1 + 0.08 * L, fmt: (v) => `×${v.toFixed(2)}` },
  { id: 'value',  name: '目利き',     desc: '納品した残骸の買取額',       max: 40, cost: (L) => 30 * 1.7 ** L,  val: (L) => 1 + 0.25 * L, fmt: (v) => `×${v.toFixed(2)}` },
  { id: 'crit',   name: '会心率',     desc: 'ダメージ3倍の確率',         max: 15, cost: (L) => 20 * 1.7 ** L,  val: (L) => 0.05 + 0.03 * L, fmt: pct },
];

export const SKILLS = [
  { id: 'home',  key: '1', name: '帰巣ホース',     desc: 'ステージのどこからでも母船へ戻る',         cost: 60,  cd: 15 },
  { id: 'spin',  key: '2', name: '回転ハサミ',     desc: '周りの壁すべてにパンチ力×4のダメージ',     cost: 150, cd: 8 },
  { id: 'rush',  key: '3', name: 'ハサミラッシュ', desc: '5秒間パンチ速度×2.5',                       cost: 400, cd: 25 },
  { id: 'remote', key: '4', name: '母船通信機',  desc: 'どこにいても母船のショップを開ける',         cost: 250 },
  { id: 'quake', key: null, name: '衝撃波',        desc: '常時: パンチが近くの壁にも40%のダメージ',  cost: 900 },
];

// 仲間の強化 (解放した仲間だけ買える)
export const HELPER_UPS = [
  { id: 'fishCap',    who: 'fish',   name: 'ホコウオのカゴ',     desc: '一度に運べる残骸の数',       max: 10, cost: (L) => 40 * 1.6 ** L,  val: (L) => 8 + 4 * L, fmt: (v) => `${v}個` },
  { id: 'fishSpeed',  who: 'fish',   name: 'ホコウオの足',       desc: '歩く速さ',                   max: 10, cost: (L) => 50 * 1.65 ** L, val: (L) => 1 + 0.12 * L, fmt: (v) => `×${v.toFixed(2)}` },
  { id: 'squidRate',  who: 'squid',  name: 'ヒヤリイカの連射',   desc: '凍らせる間隔',               max: 10, cost: (L) => 80 * 1.65 ** L, val: (L) => 3 / (1 + 0.18 * L), fmt: (v) => `${v.toFixed(1)}秒` },
  { id: 'squidPower', who: 'squid',  name: 'ヒヤリイカの冷気',   desc: '氷のダメージと凍る時間',     max: 15, cost: (L) => 100 * 1.6 ** L, val: (L) => 1 + 0.4 * L, fmt: (v) => `×${v.toFixed(1)}` },
  { id: 'shrimpBeam', who: 'shrimp', name: 'エビピリのビーム',   desc: 'ビームのダメージ',     max: 15, cost: (L) => 150 * 1.6 ** L, val: (L) => 1 + 0.45 * L, fmt: (v) => `×${v.toFixed(2)}` },
  { id: 'shrimpZap',  who: 'shrimp', name: 'エビピリの電撃',     desc: '加速の強さと届く範囲',       max: 10, cost: (L) => 200 * 1.7 ** L, val: (L) => 1.3 + 0.06 * L, fmt: (v) => `×${v.toFixed(2)}` },
];
const WHO = { fish: 'ホコウオ', squid: 'ヒヤリイカ', shrimp: 'エビピリ' };

export const REPAIRS = [
  { name: '船体の修理',       desc: '穴をふさいで煙を止める',                 cost: 400 },
  { name: 'エンジンの修理',   desc: 'エンジンと明かりがよみがえる',           cost: 3000 },
  { name: '突撃ラムの取り付け', desc: 'ラスト壁を突き破るための衝角',         cost: 15000 },
];

const costOf = (u, L) => Math.round(u.cost(L));

export class Shop {
  constructor(state, { onBuy, onFail, onReset }) {
    this.state = state;
    this.onBuy = onBuy; this.onFail = onFail; this.onReset = onReset;
    this.el = document.getElementById('shop');
    this.body = document.getElementById('shopBody');
    this.tab = 'up';
    this.resetArmed = false;
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      const { act, id } = b.dataset;
      if (act === 'tab') { this.tab = id; this.render(); }
      if (act === 'up') this.#buyUp(id);
      if (act === 'skill') this.#buySkill(id);
      if (act === 'help') this.#buyHelp(id);
      if (act === 'repair') this.#buyRepair();
      if (act === 'reset') {
        if (this.resetArmed) this.onReset();
        else { this.resetArmed = true; this.render(); }
      }
    });
  }

  get isOpen() { return this.el.classList.contains('show'); }
  open() { this.resetArmed = false; this.el.classList.add('show'); this.render(); }
  close() { this.el.classList.remove('show'); }

  #buyUp(id) {
    const u = UPGRADES.find((x) => x.id === id);
    const L = this.state.lv[id];
    const c = costOf(u, L);
    if (L >= u.max || this.state.money < c) return this.onFail();
    this.state.money -= c;
    this.state.lv[id]++;
    this.onBuy();
  }
  #buyHelp(id) {
    const u = HELPER_UPS.find((x) => x.id === id);
    const L = this.state.hlv[id] || 0;
    const c = costOf(u, L);
    if (!this.state.helpers[u.who] || L >= u.max || this.state.money < c) return this.onFail();
    this.state.money -= c;
    this.state.hlv[id] = L + 1;
    this.onBuy('help');
  }
  #buySkill(id) {
    const s = SKILLS.find((x) => x.id === id);
    if (this.state.skills[id] || this.state.money < s.cost) return this.onFail();
    this.state.money -= s.cost;
    this.state.skills[id] = true;
    this.onBuy();
  }

  #buyRepair() {
    const r = REPAIRS[this.state.repair];
    if (!r || this.state.money < r.cost) return this.onFail();
    this.state.money -= r.cost;
    this.state.repair++;
    this.onBuy('repair');
  }

  render() {
    if (!this.isOpen) return;
    const st = this.state;
    document.getElementById('shopMoney').textContent = st.money.toLocaleString();
    for (const b of this.el.querySelectorAll('.tabs button')) b.classList.toggle('on', b.dataset.id === this.tab);
    let rows;
    if (this.tab === 'up') {
      rows = UPGRADES.map((u) => {
        const L = st.lv[u.id], maxed = L >= u.max, c = costOf(u, L);
        return `<div class="row">
          <div class="info"><b>${u.name}</b><small>Lv ${L}${maxed ? ' (最大)' : ''} ・ ${u.desc}</small></div>
          <div class="val">${u.fmt(u.val(L))}${maxed ? '' : ` → <em>${u.fmt(u.val(L + 1))}</em>`}</div>
          <button data-act="up" data-id="${u.id}" ${maxed || st.money < c ? 'disabled' : ''}>${maxed ? '最大' : `${c.toLocaleString()} G`}</button>
        </div>`;
      });
    } else if (this.tab === 'friend') {
      rows = HELPER_UPS.map((u) => {
        const L = st.hlv[u.id] || 0, maxed = L >= u.max, c = costOf(u, L), free = st.helpers[u.who];
        if (!free) return `<div class="row lockedrow">
          <div class="info"><b>${u.name}</b><small>ステージで${WHO[u.who]}を助けると強化できる</small></div>
          <div class="val">？</div><button disabled>未解放</button></div>`;
        return `<div class="row">
          <div class="info"><b>${u.name}</b><small>Lv ${L}${maxed ? ' (最大)' : ''} ・ ${u.desc}</small></div>
          <div class="val">${u.fmt(u.val(L))}${maxed ? '' : ` → <em>${u.fmt(u.val(L + 1))}</em>`}</div>
          <button data-act="help" data-id="${u.id}" ${maxed || st.money < c ? 'disabled' : ''}>${maxed ? '最大' : `${c.toLocaleString()} G`}</button>
        </div>`;
      });
    } else if (this.tab === 'ship') {
      const n = Object.keys(st.crystals).length;
      rows = REPAIRS.map((r, i) => {
        const done = st.repair > i, next = st.repair === i;
        return `<div class="row">
          <div class="info"><b>${r.name}</b><small>${r.desc}</small></div>
          <div class="val">${done ? '完了' : ''}</div>
          <button data-act="repair" ${!next || st.money < r.cost ? 'disabled' : ''}>${done ? '修理済み' : `${r.cost.toLocaleString()} G`}</button>
        </div>`;
      });
      rows.unshift(`<div class="row note"><div class="info"><b>脱出の条件</b><small>母船を全部修理し、ステージのクリスタル3個でラスト壁の封印を解く</small></div>
        <div class="val">◆ ${n} / 3</div><div></div></div>`);
    } else {
      rows = SKILLS.map((s) => {
        const own = st.skills[s.id];
        return `<div class="row">
          <div class="info"><b>${s.name}${s.key ? ` <kbd>${s.key}</kbd>` : ''}</b><small>${s.desc}${s.cd ? ` ・ 再使用 ${s.cd}秒` : ''}</small></div>
          <div class="val"></div>
          <button data-act="skill" data-id="${s.id}" ${own || st.money < s.cost ? 'disabled' : ''}>${own ? '習得済み' : `${s.cost.toLocaleString()} G`}</button>
        </div>`;
      });
    }
    this.body.innerHTML = rows.join('') +
      `<div class="reset"><button data-act="reset" class="${this.resetArmed ? 'armed' : ''}">${this.resetArmed ? 'もう一度押すと最初から' : 'データを消して最初から'}</button></div>`;
  }
}
