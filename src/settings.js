// 設定 (マウス・キー割り当て・音・画面) の保存と読み込み
const KEY = 'hanikabe-settings-1';

export const ACTIONS = [
  { id: 'up',       label: '前へ移動',             def: 'KeyW' },
  { id: 'down',     label: '後ろへ移動',           def: 'KeyS' },
  { id: 'left',     label: '左へ移動',             def: 'KeyA' },
  { id: 'right',    label: '右へ移動',             def: 'KeyD' },
  { id: 'punch',    label: 'パンチ',               def: 'Space' },
  { id: 'dash',     label: 'ダッシュ',             def: 'ShiftLeft' },
  { id: 'interact', label: '調べる・話しかける',   def: 'KeyF' },
  { id: 'bird',     label: 'ドローン鳥瞰（長押し）', def: 'KeyC' },
  { id: 'skill1',   label: 'スキル1',              def: 'Digit1' },
  { id: 'skill2',   label: 'スキル2',              def: 'Digit2' },
  { id: 'skill3',   label: 'スキル3',              def: 'Digit3' },
  { id: 'skill4',   label: 'スキル4（通信機）',    def: 'Digit4' },
  { id: 'camL',     label: 'カメラを左に回す',     def: 'KeyQ' },
  { id: 'camR',     label: 'カメラを右に回す',     def: 'KeyE' },
];

// 割り当てとは別に、いつでも使える予備のキー
export const ALT = {
  up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], punch: ['KeyJ'], dash: ['ShiftRight'],
};

export const DEFAULTS = {
  sens: 1,
  invertY: false,
  volume: 0.7,
  quality: 'high',   // low | mid | high
  shadows: true,
  fov: 55,
  shake: 1,
  numbers: true,
  keys: Object.fromEntries(ACTIONS.map((a) => [a.id, a.def])),
};

export const settings = structuredClone(DEFAULTS);
try {
  const d = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (d) {
    Object.assign(settings, d, { keys: { ...DEFAULTS.keys, ...(d.keys || {}) } });
  }
} catch {}

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
}
export function resetSettings() {
  Object.assign(settings, structuredClone(DEFAULTS));
  saveSettings();
}

/** このキーがその操作に割り当てられているか */
export function isAction(id, code) {
  return settings.keys[id] === code || (ALT[id] || []).includes(code);
}
/** code に割り当てられた操作 (なければ null) */
export function actionOf(code) {
  for (const a of ACTIONS) if (isAction(a.id, code)) return a.id;
  return null;
}

/** キーコードを画面表示用の文字に */
export function keyLabel(code) {
  if (!code) return '―';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `テンキー${code.slice(6)}`;
  const map = {
    Space: 'Space', ShiftLeft: 'Shift', ShiftRight: '右Shift', ControlLeft: 'Ctrl', ControlRight: '右Ctrl',
    AltLeft: 'Alt', AltRight: '右Alt', Tab: 'Tab', Enter: 'Enter', Backspace: 'BS', CapsLock: 'Caps',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=',
    BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
  };
  return map[code] || code;
}
