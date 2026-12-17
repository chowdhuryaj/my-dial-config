// The names and byte offsets below are the v2 vocabulary in keys.cpp and radial.h.
export const MODES = ['deck', 'media', 'trackpad', 'clock', 'tools', 'rads'];
export const HAPTICS = ['tick', 'tap', 'double', 'heavy', 'mode', 'confirm', 'off'];
export const CONSUMER = {
  vol_up: 0xe9, vol_down: 0xea, mute: 0xe2, play_pause: 0xcd, next: 0xb5, prev: 0xb6,
  bright_up: 0x6f, bright_down: 0x70, dictation: 0xcf, stop: 0xb7, fast_fwd: 0xb3, rewind: 0xb4
};
export const DIAL_OPS = {
  mode: 'Switch mode', profile: 'Select profile', profile_lock: 'Toggle profile lock',
  layer_toggle: 'Toggle layer', layer_mom: 'Hold layer', knob_tool: 'Turn tool', pomo_toggle: 'Start / pause Pomodoro',
  pomo_reset: 'Reset Pomodoro', quick_settings: 'Open picker', tool_open: 'Open tool', home: 'Deck home'
};
export const ROTARY = {
  scroll_v: 'Vertical scroll', scroll_h: 'Horizontal scroll', volume: 'Volume', zoom: 'Zoom',
  app_switch: 'Switch apps', shuttle: 'Shuttle', keys: 'Custom actions', off: 'Off'
};
export const POWER_HELP = 'With the updated firmware, press and release PWR to turn off. Press it again to start. Tap BOOT to open or close the Picker or to go back.';
export const BOOT_HELP = 'In Trackpad with the Picker closed, double-tap BOOT for Apps or hold it for 700 ms for Voice.';
export const VOICE_FALLBACK = 'Backtick (Voice fallback)';
export const INPUTS = {
  knob: 'Ring', rim: 'Rim', center: 'Hold center + turn',
  boot1: 'Trackpad · BOOT hold (Voice)', boot2: 'BOOT · double tap', bootH: 'BOOT · hold',
  tap2: 'Two-finger tap', swL: 'Swipe left', swR: 'Swipe right', swU: 'Swipe up', swD: 'Swipe down',
  flip: 'Flip', flick: 'Flick'
};
export const ROTARIES = ['knob', 'rim', 'center'];
export const RINGS = {field: 'Fields', word: 'Words', scroll: 'Scroll', zoom: 'Zoom', custom: 'Custom keys', off: 'Off'};
export const RADS_KEYS = {
  dictate: 'Dictate', field_prev: 'Previous field', field_next: 'Next field', undo: 'Undo', redo: 'Redo',
  word_prev: 'Previous word', del: 'Delete', word_next: 'Next word', ring_ccw: 'Turn left', ring_cw: 'Turn right',
  pacs_ccw: 'PACS left', pacs_cw: 'PACS right'
};

const keyCodes = {
  Enter: 'Enter', Escape: 'Esc', Backspace: 'Backspace', Tab: 'Tab', Space: 'Space', Minus: '-', Equal: '=',
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`',
  Comma: ',', Period: '.', Slash: '/', Insert: 'Insert', Home: 'Home', PageUp: 'PageUp', Delete: 'Delete',
  End: 'End', PageDown: 'PageDown', ArrowRight: 'Right', ArrowLeft: 'Left', ArrowDown: 'Down', ArrowUp: 'Up',
  NumLock: 'NumLock', NumpadDivide: 'KP/', NumpadMultiply: 'KP*', NumpadSubtract: 'KP-', NumpadAdd: 'KP+',
  NumpadEnter: 'KPEnter', NumpadDecimal: 'KP.'
};
const digits = [...'1234567890'];
const letters = [...'abcdefghijklmnopqrstuvwxyz'];
const fn = Array.from({length: 24}, (_, i) => 'F' + (i + 1));
const keys = Object.values(keyCodes);
export const KEY_GROUPS = {
  Navigation: [...keys.slice(0, 5), ...keys.slice(16, 26)],
  'Function keys': fn, Letters: letters, Numbers: digits, Punctuation: keys.slice(5, 16),
  Keypad: [...keys.slice(26, -1), ...digits.map(n => 'KP' + n), 'KP.']
};
const usages = new Map();
function addKeys(start, names) { names.forEach((name, i) => usages.set(start + i, name)); }
addKeys(4, [...letters, ...digits, ...keys.slice(0, 10)]);
addKeys(0x33, [...keys.slice(10, 16), ...fn.slice(0, 12)]);
addKeys(0x49, [...keys.slice(16, 26), ...KEY_GROUPS.Keypad]);
addKeys(0x68, fn.slice(12));
const modNames = ['primary', 'ctrl', 'shift', 'alt', 'gui'];
const aliases = {mod: 'primary', control: 'ctrl', opt: 'alt', option: 'alt', cmd: 'gui', win: 'gui', super: 'gui'};
export function chord(value, windows = false) {
  if (typeof value !== 'string') return null;
  if (value === '') return '';
  let s = value.toLowerCase().trim();
  const mods = new Set();
  while (s) {
    const token = s.split('+', 1)[0];
    let mod = Object.hasOwn(aliases, token) ? aliases[token] : token;
    if (!modNames.includes(mod)) break;
    if (windows && mod === 'primary') mod = 'ctrl';
    mods.add(mod);
    if (s === token) { s = ''; break; }
    s = s.slice(token.length + 1);
    if (!s) return null;
  }
  const out = modNames.filter(m => mods.has(m));
  if (s) {
    let name = [...usages.values()].find(n => n.toLowerCase() === s);
    if (/^0x[0-9a-f]{1,2}$/.test(s) && +s) name = usages.get(+s) || '0x' + s.slice(2).padStart(2, '0');
    if (!name) return null;
    out.push(name);
  }
  return out.length ? out.join('+') : null;
}
export function eventToChord(e) {
  const code = e.code || '';
  if (e.isComposing || e.repeat || /^(Control|Shift|Alt|Meta)(Left|Right)$/.test(code)) return null;
  let key = Object.hasOwn(keyCodes, code) ? keyCodes[code] : null;
  if (/^Key[A-Z]$/.test(code)) key = code.slice(-1).toLowerCase();
  if (/^Digit\d$/.test(code)) key = code.slice(-1);
  if (/^Numpad\d$/.test(code)) key = 'KP' + code.slice(-1);
  if (fn.includes(code)) key = code;
  if (!code && e.key) key = chord(e.key);
  if (!key) return null;
  return ['ctrl','shift','alt','gui'].filter((_,i) => [e.ctrlKey,e.shiftKey,e.altKey,e.metaKey][i]).concat(key).join('+');
}
export function prettyKey(k) {
  if (!k) return 'Off';
  return k.replace(/\b(primary|ctrl|shift|alt|gui)\b/g, s => s[0].toUpperCase() + s.slice(1))
    .replace(/(^|\+)([a-z])$/, (_, a, b) => a + b.toUpperCase());
}
export function describe(a, host = 'mac') {
  if (!a?.t) return 'None';
  const key = k => prettyKey(k?.replace(/^primary(?=\+|$)/, host === 'win' ? 'ctrl' : 'gui'));
  switch (a.t) {
    case 'key': return key(host === 'win' && a.w ? a.w : a.k);
    case 'cc': return a.c.replaceAll('_', ' ');
    case 'switch': return (a.d === -1 ? 'Previous ' : 'Next ') + (a.win ? 'window' : 'app');
    case 'mouse': return a.wh || a.pn ? [a.wh && 'Wheel ' + a.wh, a.pn && 'Pan ' + a.pn].filter(Boolean).join(' · ')
      : `Button ${a.b || 1} × ${a.n || 1}`;
    case 'mac': return a.s?.replaceAll('_', ' ');
    case 'dial': return [DIAL_OPS[a.op], a.s, a.d === -1 && 'reverse'].filter(Boolean).join(' · ');
    case 'macro': return a.st.map(s => [s.k ? key(s.k) : s.c || (s.b || s.wh || s.pn ? describe({...s, t:'mouse'}) : ''),
      s.ms && s.ms + ' ms'].filter(Boolean).join(' ')).join(' → ');
  }
}

export const CODES = '-DATZKVEFBCPXURYNSLMQHIWOGJ<>12345678abcdefghijklmnopqrstuvwxy';
const names = 'Off|Deck|Apps|Tabs|Zoom|Keys|Audio|Edit|Find|Back|Copy|Paste|Cut|Undo|Redo|All|New|Save|Left|Mute|Play|Right|In|Windows|Out|Settings|Next|Prev|Forward|Slot 1|Slot 2|Slot 3|Slot 4|Slot 5|Slot 6|Slot 7|Slot 8|Home|Page 2|Page 3|Page 4|Up|Down|Enter|Escape|Close|Reload|Save as|Speed|Haptics|Swap|Done|Softer|Louder|L2 1|L2 2|L2 3|L2 4|L2 5|L2 6|L2 7|L2 8'.split('|');
export const radialName = code => names[CODES.indexOf(code)] || 'Off';
export const radialGroups = {
  Navigation: 'DAKVEZGTabcdW', Editing: 'FCPXURYNSgk', Browser: 'BJ<>ij',
  Movement: 'LHefhIO', 'Audio & settings': 'MQlmnopq',
  'Deck · layer 1': '12345678', 'Deck · layer 2': 'rstuvwxy'
};
export const DECK = 1248;
const fans = {D:'BTGA>', K:'UCPXR', T:'<NjiJ', V:'pMQqJ', Z:'OBYIH', A:'LWAHJ', E:'UCXPR',
  F:'BYCP>', P:'UYSCX', C:'YFkSN', G:'lmnVo'};
export function fallback(index, parent) {
  if (index < 0 || index > 1295) return '-';
  if (index < 8) return 'DTZVKAEF'[index];
  if (index >= DECK) return 'EAZKVT------12345678----UCPXRS------eHfLgY------'[index - DECK];
  return (fans[parent] || 'FSYNB')[(index - 8) % 5];
}
function read(s, index) { return s?.[index] === '.' ? '' : s?.[index]; }
export function resolveSlot(shared, profile, index) {
  const parent = index >= 8 && index < DECK ? resolveSlot(shared, profile, Math.floor((index - 8) / 5)).code : null;
  const inherited = read(shared?.radial, index);
  const local = read(profile?.radial, index);
  return {code: local || inherited || fallback(index, parent),
    source: local ? 'Profile' : inherited ? 'Shared' : 'Factory', override: !!(profile ? local : inherited)};
}
export function pageSize(shared, profile, page) {
  const char = read(profile?.quick_pages, page) || read(shared?.quick_pages, page) || '6864'[page];
  return char === 'D' ? 4 : parseInt(char, 16);
}
export function setChar(target, field, index, char) {
  const max = field === 'quick_pages' ? 4 : 1296;
  if (!Number.isInteger(index) || index < 0 || index >= max || char.length !== 1 ||
      !(field === 'quick_pages' ? '.456789ABCD' : '.' + CODES).includes(char)) throw Error('Invalid layout slot.');
  const text = (target[field] || '').padEnd(index + 1, '.');
  target[field] = (text.slice(0,index) + char + text.slice(index + 1)).replace(/\.+$/, '');
}
export function toQuickDeck(p) {
  for (let l = 0; l < p.layers; l++) {
    setChar(p, 'quick_pages', l, String(p.tiles));
    for (let i = 0; i < p.tiles; i++) setChar(p, 'radial', DECK + 12*l + i, (l ? 'rstuvwxy' : '12345678')[i]);
  }
}
export function slotLabel(code, profile) {
  if (!profile || !/^[1-8r-y]$/.test(code)) return radialName(code);
  const level = code >= 'r' ? 1 : 0, index = level ? code.charCodeAt(0) - 114 : +code - 1;
  if (level >= profile.layers || index >= profile.tiles) return radialName(code) + ' · off';
  return profile.slots[level]?.[index]?.l || radialName(code);
}
