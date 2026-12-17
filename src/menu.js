// ポーズメニュー・設定・キャラ紹介
import { ACTIONS, settings, saveSettings, resetSettings, keyLabel, DEFAULTS } from './settings.js';

export const CHARS = [
  {
    id: 'crab', name: 'カベハカニ', color: '#14b0bf', always: true,
    role: '主人公・壁を殴るカニ',
    text: '宇宙船で冒険をしていたカニ。ハチのような生命体に船ごとつかまり、巣に閉じ込められてしまった。自慢のハサミで巣の壁を殴り、残骸を売って母船を直し、脱出の糸口を探す。',
    like: '好きなもの：壁が崩れる瞬間の手ごたえ',
  },
  {
    id: 'fish', name: 'ホコウオ', color: '#f08a4b',
    role: '運搬係',
    text: '陸を歩ける魚。背中のカゴに残骸を拾い集め、母船やステージの桶まで運んで納品してくれる働き者。',
    like: '好きなもの：カゴがいっぱいになる重さ',
  },
  {
    id: 'squid', name: 'ヒヤリイカ', color: '#9fe3ff',
    role: '凍結係',
    text: '冷気をまとったイカ。壁を凍らせてもろくする（凍った壁はダメージ2倍）。氷の弾で自分でも少しだけ壁を削る。',
    like: '好きなもの：ひんやりした場所、静かな時間',
  },
  {
    id: 'shrimp', name: 'エビピリ', color: '#ffd23a',
    role: '加速・破壊係',
    text: 'いつもビリビリしているエビ。電撃で周りのみんなの動きと作業を速くし、触角からのビームで壁を撃ち抜く。',
    like: '好きなもの：速いもの、まぶしいもの',
  },
];

const TABS = [
  { id: 'mouse', name: '操作' },
  { id: 'av', name: '音・画面' },
  { id: 'keys', name: 'キー割り当て' },
  { id: 'data', name: 'データ' },
];

export class Menu {
  /**
   * @param cb.onResume ゲームに戻る
   * @param cb.onTitle タイトルに戻る
   * @param cb.onApply 設定が変わった
   * @param cb.onDeleteSave セーブを消す
   * @param cb.known 仲間を解放済みか (id → bool)
   * @param cb.sfx 効果音 (クリック音)
   */
  constructor(cb) {
    this.cb = cb;
    this.el = document.getElementById('menu');
    this.body = document.getElementById('menuBody');
    this.titleEl = document.getElementById('menuTitle');
    this.backBtn = document.getElementById('menuBack');
    this.view = 'pause';
    this.from = 'pause';
    this.tab = 'mouse';
    this.capture = null;    // キー割り当て待ちの操作
    this.armed = false;
    this.backBtn.addEventListener('click', () => this.back());
    this.el.addEventListener('click', (e) => this.#click(e));
    this.el.addEventListener('input', (e) => this.#input(e));
    // キー割り当て: 次に押したキーを取る (ゲームの操作より先に受け取る)
    addEventListener('keydown', (e) => {
      if (!this.capture || !this.isOpen) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code !== 'Escape') {
        const id = this.capture;
        const prev = settings.keys[id];
        // ほかの操作と重なったら入れ替える
        for (const a of ACTIONS) if (a.id !== id && settings.keys[a.id] === e.code) settings.keys[a.id] = prev;
        settings.keys[id] = e.code;
        saveSettings();
        this.cb.onApply();
      }
      this.capture = null;
      this.render();
    }, true);
  }

  get isOpen() { return this.el.classList.contains('show'); }
  /** from: 'pause' (ポーズから) / 'title' (タイトルから) */
  open(view = 'pause', from = 'pause') {
    this.view = view; this.from = from; this.capture = null; this.armed = false;
    this.el.classList.add('show');
    this.el.classList.toggle('fromTitle', from === 'title');
    this.render();
  }
  close() { this.el.classList.remove('show'); this.capture = null; }

  /** Esc や「戻る」。メニューを閉じたら true を返す */
  back() {
    if (this.capture) { this.capture = null; this.render(); return false; }
    if (this.view !== 'pause' && this.from === 'pause') { this.view = 'pause'; this.render(); return false; }
    if (this.from === 'title') { this.close(); return true; }
    this.cb.onResume();
    return true;
  }

  #click(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { act, id, v } = b.dataset;
    this.cb.sfx?.();
    if (act === 'resume') this.cb.onResume();
    if (act === 'title') this.cb.onTitle();
    if (act === 'view') { this.view = id; this.render(); }
    if (act === 'tab') { this.tab = id; this.capture = null; this.render(); }
    if (act === 'toggle') { settings[id] = !settings[id]; this.#changed(); }
    if (act === 'quality') { settings.quality = v; this.#changed(); }
    if (act === 'bind') { this.capture = id; this.render(); }
    if (act === 'keysReset') { settings.keys = { ...DEFAULTS.keys }; this.#changed(); }
    if (act === 'allReset') { resetSettings(); this.cb.onApply(); this.render(); }
    if (act === 'full') {
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.().catch(() => {});
      } catch {}
      setTimeout(() => this.render(), 300);
    }
    if (act === 'delete') {
      if (this.armed) this.cb.onDeleteSave();
      else { this.armed = true; this.render(); }
    }
  }
  #input(e) {
    const t = e.target;
    if (!t.dataset.range) return;
    settings[t.dataset.range] = Number(t.value);
    saveSettings();
    this.cb.onApply();
    const out = this.el.querySelector(`[data-out="${t.dataset.range}"]`);
    if (out) out.textContent = this.#fmt(t.dataset.range);
  }
  #changed() { saveSettings(); this.cb.onApply(); this.render(); }

  #fmt(id) {
    const v = settings[id];
    if (id === 'sens') return `×${v.toFixed(1)}`;
    if (id === 'volume' || id === 'shake') return `${Math.round(v * 100)}%`;
    if (id === 'fov') return `${v}°`;
    return String(v);
  }

  render() {
    if (!this.isOpen) return;
    const names = { pause: 'ポーズ', settings: '設定', chars: 'キャラ紹介' };
    this.titleEl.textContent = names[this.view];
    this.backBtn.textContent = this.view === 'pause' ? 'ゲームに戻る' : '戻る';
    if (this.view === 'pause') this.body.innerHTML = this.#pause();
    if (this.view === 'settings') this.body.innerHTML = this.#settings();
    if (this.view === 'chars') this.body.innerHTML = this.#chars();
  }

  #pause() {
    return `<div class="menuList">
      <button class="big" data-act="resume">ゲームに戻る</button>
      <button class="big sub" data-act="view" data-id="settings">設定</button>
      <button class="big sub" data-act="view" data-id="chars">キャラ紹介</button>
      <button class="big sub" data-act="title">タイトルに戻る</button>
      <p class="menuNote">進行は自動でセーブされます</p>
    </div>`;
  }

  #chars() {
    const known = this.cb.known();
    return `<div class="chars"><div class="story"><b>ものがたり</b>
      宇宙船で冒険をしていたカベハカニたちは、ハチのような生命体につかまってしまった。
      ハニカム構造の巣に閉じ込められたカベハカニたちは、巣を壊して脱出の糸口を探す。
      納品所に置いた松明は、煙でハチを落ち着かせるためのもの。</div>${CHARS.map((c) => {
      const ok = c.always || known[c.id];
      return `<div class="char ${ok ? '' : 'unknown'}" style="--c:${c.color}">
        <div class="face">${ok ? c.name[0] : '？'}</div>
        <div class="cinfo">
          <b>${ok ? c.name : '？？？'}</b><small>${ok ? c.role : 'まだ会っていない'}</small>
          <p>${ok ? c.text : 'どこかのステージの檻に閉じ込められているらしい。'}</p>
          ${ok ? `<p class="like">${c.like}</p>` : ''}
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  #settings() {
    const tabs = `<div class="mtabs">${TABS.map((t) => `<button data-act="tab" data-id="${t.id}" class="${this.tab === t.id ? 'on' : ''}">${t.name}</button>`).join('')}</div>`;
    const range = (id, label, min, max, step, note = '') => `<div class="srow">
      <div class="sl"><b>${label}</b>${note ? `<small>${note}</small>` : ''}</div>
      <input type="range" data-range="${id}" min="${min}" max="${max}" step="${step}" value="${settings[id]}" />
      <span class="sv" data-out="${id}">${this.#fmt(id)}</span></div>`;
    const toggle = (id, label, note = '') => `<div class="srow">
      <div class="sl"><b>${label}</b>${note ? `<small>${note}</small>` : ''}</div>
      <button class="tog ${settings[id] ? 'on' : ''}" data-act="toggle" data-id="${id}">${settings[id] ? 'オン' : 'オフ'}</button><span></span></div>`;
    let rows = '';
    if (this.tab === 'mouse') {
      rows = range('sens', 'マウス感度', 0.2, 3, 0.1) +
        toggle('invertY', '上下の視点を反転') +
        `<p class="menuNote">マウスはクリックで画面に固定されます。Esc でポーズ。</p>`;
    } else if (this.tab === 'av') {
      const q = (v, n) => `<button class="${settings.quality === v ? 'on' : ''}" data-act="quality" data-v="${v}">${n}</button>`;
      rows = range('volume', '音量', 0, 1, 0.05) +
        `<div class="srow"><div class="sl"><b>画質</b><small>重いときは下げてください</small></div>
          <div class="seg">${q('low', '低')}${q('mid', '中')}${q('high', '高')}</div><span></span></div>` +
        toggle('shadows', '影') +
        range('fov', '視野角', 45, 80, 1) +
        range('shake', '画面の揺れ', 0, 1, 0.05) +
        toggle('numbers', 'ダメージの数字') +
        `<div class="srow"><div class="sl"><b>フルスクリーン</b></div>
          <button class="tog" data-act="full">${document.fullscreenElement ? '戻す' : '切り替え'}</button><span></span></div>`;
    } else if (this.tab === 'keys') {
      rows = ACTIONS.map((a) => `<div class="srow key">
        <div class="sl"><b>${a.label}</b></div>
        <button class="kbtn ${this.capture === a.id ? 'wait' : ''}" data-act="bind" data-id="${a.id}">${this.capture === a.id ? 'キーを押す…（Escで取消）' : keyLabel(settings.keys[a.id])}</button><span></span>
      </div>`).join('') +
        `<p class="menuNote">左クリックでもパンチできます。Esc はポーズ用で割り当てられません。</p>
         <div class="sfoot"><button class="tog" data-act="keysReset">キー割り当てを初期設定に戻す</button></div>`;
    } else {
      rows = `<div class="srow"><div class="sl"><b>設定をすべて初期状態に戻す</b><small>セーブデータは消えません</small></div>
          <button class="tog" data-act="allReset">戻す</button><span></span></div>
        <div class="srow"><div class="sl"><b>セーブデータを消す</b><small>お金・強化・クリスタルなどがすべて消え、最初からになります</small></div>
          <button class="tog danger ${this.armed ? 'armed' : ''}" data-act="delete">${this.armed ? 'もう一度押すと消す' : '消す'}</button><span></span></div>`;
    }
    return tabs + `<div class="slist">${rows}</div>`;
  }
}
