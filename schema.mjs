import {CODES, CONSUMER, DIAL_OPS, HAPTICS, INPUTS, RADS_KEYS, RINGS, ROTARY, ROTARIES, chord} from './controls.mjs';
import {factoryConfig} from './starters.mjs';
import {bytesOf, crc32, decode64, utf8} from './wire.mjs';

export const PROFILE_ID = /^[a-z0-9_-]{1,19}$/;
export const ICON_ID = /^[a-z0-9_-]{1,15}$/;
export const BUILTINS = 'rocket clipboard note camera text mic command tab_prev tab_next tab_new close back reload next prev eye zoom_in zoom_out search copy paste undo redo fullscreen again hard good easy flip edit bury pause flag replay star open calendar play'.split(' ');
export const TERMS = {app: 27, bundle: 39, domain: 39, title: 31};
// Minimum, maximum, UI increment, unit, supports zero as a separate Off setting.
export const ranges = {
  pad_ring_r: [120,215,1,'px'], deck_ring_r: [110,210,1,'px'], ring_lock_deg: [4,24,1,'°'],
  ring_sens: [.3,3,.05,'×'], ring_accel: [0,3,.05,'×'], ring_inertia: [150,1000,10,'ms',true],
  ring_fling: [1,5,1,''], cursor_speed: [.3,3,.05,'×'], cursor_accel: [0,2.5,.05,'×'],
  cursor_deadzone: [2,16,1,'px'], scroll_sens: [.3,3,.05,'×'], scroll_inertia: [150,1000,10,'ms',true],
  knob_inertia: [150,900,10,'ms',true], hold_ms: [200,1200,10,'ms',true], rim_step_deg: [6,45,1,'°'],
  bright: [15,100,1,'%'], idle_s: [10,600,5,'s',true], switcher_idle_ms: [200,5000,50,'ms'],
  pomo_min: [5,90,1,'min']
};
export const FEEL = Object.keys(ranges).filter(k => !['idle_s','switcher_idle_ms','pomo_min'].includes(k));
export const names = {
  pad_ring_r: 'Trackpad Rim start', deck_ring_r: 'Deck Rim start', ring_lock_deg: 'Rim lock angle',
  ring_sens: 'Rim sensitivity', ring_accel: 'Rim acceleration', ring_inertia: 'Rim inertia', ring_fling: 'Rim fling',
  cursor_speed: 'Pointer speed', cursor_accel: 'Pointer acceleration', cursor_deadzone: 'Pointer dead zone',
  scroll_sens: 'Scroll sensitivity', scroll_inertia: 'Scroll inertia', knob_inertia: 'Ring inertia',
  hold_ms: 'Hold threshold', rim_step_deg: 'Angle per step', bright: 'Brightness', idle_s: 'Screen timeout',
  switcher_idle_ms: 'Switcher timeout', pomo_min: 'Focus timer', ring_dir: 'Rim direction', knob_dir: 'Ring direction',
  scroll_dir: 'Scroll direction', pad_ring_mode: 'Rim bias', tap_drag: 'Tap to drag', rim_mode: 'Rim behavior',
  pad_touch_knob: 'Touch + turn Ring', haptics: 'Haptics', speaker: 'Speaker', reduce_motion: 'Reduce motion',
  imu_flip: 'Flip gesture', imu_flick: 'Flick gesture', clock_analog: 'Analog clock', host_os: 'Host system',
  default_profile: 'Default profile', hid_profile: 'Standalone profile', modes: 'Enabled modes',
  radial: 'Shortcuts', quick_pages: 'Quick Deck sizes', defaults: 'Shared inputs',
  ptt_ms: 'Push-to-talk threshold', ring: 'Dictate Ring', pacs_ring: 'PACS Ring', ...RADS_KEYS
};
export const enums = {
  pad_ring_mode: {off: 'Off', balanced: 'Balanced', ring: 'Rim first'},
  rim_mode: {scroll_v: 'Vertical scroll', scroll_h: 'Horizontal scroll', steps: 'Steps', off: 'Off'},
  pad_touch_knob: {scroll_v: 'Vertical scroll', scroll_h: 'Horizontal scroll', zoom: 'Zoom', volume: 'Volume', off: 'Off'},
  host_os: {mac: 'macOS', win: 'Windows'}
};
const floats = new Set(['pad_ring_r','deck_ring_r','ring_lock_deg','ring_sens','ring_accel','cursor_speed',
  'cursor_accel','cursor_deadzone','scroll_sens','rim_step_deg']);

export function supported(k, caps = {}) {
  if (k === 'pad_ring_mode' || k === 'pad_ring_r') return !caps.fixed_trackpad || !!caps.trackpad_rim;
  if (['radial','quick_pages'].includes(k)) return !!caps.radial_trackpad;
  if (['ring_fling','pad_touch_knob','rads'].includes(k)) return !!caps[k];
  if (k === 'imu_flip' || k === 'imu_flick') return caps.imu !== false;
  if (k === 'haptics') return caps.haptics !== false;
  return Object.hasOwn(factoryConfig,k);
}
export function clamp(k, value) {
  if (!Number.isFinite(value)) return undefined;
  if (k === 'ptt_ms') return value < 75 ? 0 : Math.min(800, Math.max(150, Math.round(value)));
  if (k === 'modes') return (Math.max(0, Math.min(255, Math.round(value))) & 63) | 1;
  if (k.endsWith('_dir')) return value < 0 ? -1 : 1;
  const [min,max,,,zero] = ranges[k];
  if (zero && Math.round(value) <= 0) return 0;
  const num = Math.min(max, Math.max(min, value));
  return floats.has(k) ? Math.round(num * 100) / 100 : Math.round(num);
}

export const object = o => !!o && typeof o === 'object' && !Array.isArray(o);
export const length = s => utf8.encode(s).length;
export function truncate(value, max) {
  let s = '';
  for (const c of value) {
    if (length(s + c) > max) break;
    s += c;
  }
  return s;
}
function requireValue(condition, message) { if (!condition) throw Error(message); }
function string(s, limit, label, empty = false) {
  requireValue(typeof s === 'string' && (empty || s.trim()) && !/[\u0000-\u001f\u007f\ud800-\udfff]/u.test(s)
    && length(s) <= limit, `${label} needs ${empty ? '0' : '1'}–${limit} UTF-8 bytes.`);
  return s;
}
function keys(o, allowed, label) {
  requireValue(object(o), `Missing or invalid ${label}.`);
  for (const k of Object.keys(o)) requireValue(allowed.includes(k), `Unexpected ${label} field “${k}”.`);
}
function integer(value, lo, hi, label) {
  requireValue(Number.isInteger(value) && lo <= value && value <= hi, `${label} must be ${lo}–${hi}.`);
  return value;
}
function color(value) {
  requireValue(typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value), 'Expected a color like #00b8d9.');
  return value.toLowerCase();
}
function checkedChord(value, win = false, optional = false) {
  const k = chord(value, win);
  requireValue(k !== null && (k || optional), `Unknown shortcut “${value || ''}”. Use a key name like Ctrl+Tab.`);
  return k;
}
function consumer(c) {
  if (typeof c === 'string' && Object.hasOwn(CONSUMER,c)) return c;
  requireValue(typeof c === 'string' && /^0x[a-f0-9]{1,4}$/i.test(c) && Number(c), 'Invalid consumer usage.');
  return Object.keys(CONSUMER).find(k => CONSUMER[k] === Number(c)) || '0x' + Number(c).toString(16);
}
function mouse(m, step) {
  const o = {};
  if (m.wh || m.pn) {
    requireValue(!m.b && !m.n, 'Choose wheel movement or click for this action.');
    for (const k of ['wh','pn']) if (m[k]) o[k] = integer(m[k],-127,127,'Wheel movement');
  } else {
    const b = integer(m.b ?? 1, 1,31,'Button mask'), n = integer(m.n ?? 1,1,3,'Clicks');
    if (step || b !== 1) o.b = b;
    if (n !== 1) o.n = n;
  }
  return o;
}
function macroStep(s) {
  const result = {};
  if (s?.k != null) { keys(s, ['k','ms'], 'key step'); result.k = checkedChord(s.k); }
  else if (s?.c != null) { keys(s, ['c','ms'], 'consumer step'); result.c = consumer(s.c); }
  else {
    keys(s, ['b','n','wh','pn','ms'], 'mouse or pause step');
    if (s.b != null || s.wh || s.pn) Object.assign(result, mouse(s,true));
    else requireValue(!s.n, 'A mouse step needs a button.');
  }
  if (s.ms != null && s.ms !== 0) result.ms = integer(s.ms,1,5000,'Step delay');
  return result;
}
export function action(a) {
  const fields = {
    key:['k','w'], cc:['c'], mouse:['b','n','wh','pn'], switch:['win','d'],
    mac:['s'], dial:['op','s','d'], macro:['st']
  };
  requireValue(typeof a?.t === 'string' && Object.hasOwn(fields, a.t), 'Unknown action kind.');
  keys(a, ['t','h',...fields[a.t]], a.t + ' action');
  const o = {t:a.t};
  switch (a.t) {
    case 'key':
      o.k = checkedChord(a.k);
      if (a.w) o.w = checkedChord(a.w,true);
      break;
    case 'cc': o.c = consumer(a.c); break;
    case 'mouse': Object.assign(o, mouse(a,false)); break;
    case 'switch':
      if (a.win !== undefined) requireValue(typeof a.win === 'boolean', 'Invalid switch type.');
      if (a.win) o.win = true;
      break;
    case 'mac': o.s = string(a.s,27,'Mac action'); break;
    case 'dial':
      requireValue(typeof a.op === 'string' && Object.hasOwn(DIAL_OPS, a.op), 'Invalid dial operation.');
      o.op = a.op;
      if (a.s) o.s = string(a.s,27,'Target');
      break;
    case 'macro':
      requireValue(Array.isArray(a.st) && a.st.length > 0 && a.st.length <= 8, 'A macro needs 1–8 steps.');
      o.st = a.st.map(macroStep);
      break;
  }
  if (a.d !== undefined) {
    requireValue([-1,1].includes(a.d), 'Invalid direction.');
    if (a.d === -1) o.d = -1;
  }
  if (a.h) {
    requireValue(HAPTICS.includes(a.h), 'Unknown haptic.');
    o.h = a.h;
  }
  return o;
}
function inputs(map, shared) {
  // Round-trip old profiles without offering reserved power controls.
  keys(map, [...Object.keys(INPUTS), 'pwr1', 'pwr2', 'pwrH'], 'input');
  const out = {};
  for (const [k,value] of Object.entries(map)) {
    if (!ROTARIES.includes(k)) { out[k] = action(value); continue; }
    keys(value, ['m','deg','cw','ccw'], 'rotary');
    requireValue(typeof value.m === 'string' && (Object.hasOwn(ROTARY,value.m) ||
      (!shared && value.m === 'inherit')), `Invalid ${INPUTS[k]} behavior.`);
    if (value.m === 'inherit' && !value.cw && !value.ccw) continue;
    const rot = out[k] = {m:value.m};
    if (value.deg != null && value.deg !== 15) rot.deg = integer(value.deg,6,45,'Angle');
    for (const dir of ['cw','ccw']) if (value[dir]) rot[dir] = action(value[dir]);
  }
  if (shared) for (const k of ROTARIES) requireValue(out[k], `Missing shared ${INPUTS[k]}.`);
  return out;
}
function checkMap(k, s) {
  const pages = k === 'quick_pages';
  requireValue(typeof s === 'string' && s.length <= (pages ? 4 : 1296)
    && [...s].every(c => (pages ? '.456789ABCD' : '.' + CODES).includes(c)), 'Invalid ' + names[k] + '.');
  return s;
}
function slot(s) {
  keys(s, ['l','i','c','bg','tap','hold'], 'tile');
  const out = {};
  if (s.l) out.l = string(s.l,13,'Tile label');
  if (s.i) {
    out.i = string(s.i,17,'Tile icon');
    if (s.i.startsWith('u:')) requireValue(ICON_ID.test(s.i.slice(2)), 'Invalid custom icon name.');
  }
  for (const k of ['c','bg']) if (s[k] && s[k] !== '#000000') out[k] = color(s[k]);
  for (const k of ['tap','hold']) if (s[k]) out[k] = action(s[k]);
  return out;
}
export function profile(p) {
  keys(p,['id','name','accent','rev','tiles','layers','slots','match','in','radial','quick_pages'],'profile');
  requireValue(typeof p.id === 'string' && PROFILE_ID.test(p.id), 'Use 1–19 lowercase letters, numbers, dashes or underscores in a profile ID.');
  requireValue([4,6,8].includes(p.tiles) && [1,2].includes(p.layers), 'Choose 4, 6 or 8 tiles and 1 or 2 layers.');
  requireValue(Array.isArray(p.slots) && p.slots.length <= 2,'A profile needs rows of tiles.');
  const out = {id:p.id, name:string(p.name,19,'Profile name'), accent:color(p.accent),
    rev:integer(p.rev ?? 1,1,2147483647,'Revision'), tiles:p.tiles, layers:p.layers, slots:[]};
  for (let l = 0; l < p.layers; l++) {
    const row = p.slots[l] ?? [];
    requireValue(Array.isArray(row) && row.length <= 9, 'A layer has up to eight tiles and a center.');
    const visible = Array.from(row, (s,i) => i < p.tiles || i === 8 ? slot(s ?? {}) : {});
    while (visible.length && !Object.keys(visible.at(-1)).length) visible.pop();
    out.slots.push(visible);
  }
  if (p.match) {
    const match = {};
    keys(p.match,['pri',...Object.keys(TERMS)],'match rule');
    if (p.match.pri) match.pri = integer(p.match.pri,-1000,1000,'Priority');
    for (const [k,limit] of Object.entries(TERMS)) {
      const terms = p.match[k] ?? [];
      requireValue(Array.isArray(terms) && terms.length <= 6, `Use up to 6 ${k} terms.`);
      if (terms.length) match[k] = terms.map(term => string(term,limit,k));
    }
    if (Object.keys(match).length) out.match = match;
  }
  for (const k of ['radial','quick_pages']) if (p[k]) out[k] = checkMap(k,p[k]);
  const bindings = inputs(p.in ?? {}, false);
  if (Object.keys(bindings).length) out.in = bindings;
  requireValue(bytesOf(out).length <= 32768, 'Profile exceeds 32 KiB.');
  return out;
}
export function radsConfig(r) {
  keys(r, Object.keys(factoryConfig.rads), 'Rads');
  requireValue(Number.isInteger(r.ptt_ms) && r.ptt_ms === clamp('ptt_ms',r.ptt_ms), 'Hold must be off or 150–800 ms.');
  for (const k of ['ring','pacs_ring']) requireValue(typeof r[k] === 'string' && Object.hasOwn(RINGS,r[k]), 'Unknown Ring behavior.');
  const out = {...r};
  for (const key of Object.keys(RADS_KEYS)) out[key] = checkedChord(r[key],true,true);
  requireValue(Array.isArray(r.pacs) && r.pacs.length === 7, 'Rads needs seven PACS buttons.');
  out.pacs = r.pacs.map(s => {
    keys(s,['l','k'],'PACS button');
    return {l:string(s.l,9,'PACS label',true), k:checkedChord(s.k,true,true)};
  });
  return out;
}
function setting(k, value) {
  if (k === 'v') { requireValue(value === 2,'Expected v2 settings.'); return 2; }
  if (k === 'defaults') return inputs(value, true);
  if (k === 'rads') return radsConfig(value);
  if (k === 'quick_pages' || k === 'radial') return checkMap(k, value);
  if (k.endsWith('_profile')) {
    requireValue(typeof value === 'string' && (PROFILE_ID.test(value) || !value), 'Invalid profile ID.');
    return value;
  }
  if (Object.hasOwn(enums,k)) {
    requireValue(typeof value === 'string' && Object.hasOwn(enums[k],value), `Invalid ${names[k]}.`);
    return value;
  }
  if (typeof factoryConfig[k] === 'boolean') {
    requireValue(typeof value === 'boolean', `Invalid ${names[k]}.`);
    return value;
  }
  requireValue(Number.isFinite(value), `Check ${names[k]}.`);
  return clamp(k,value);
}
export function config(c) {
  keys(c, Object.keys(factoryConfig), 'settings');
  requireValue(c.v === 2 && object(c.defaults), 'Expected complete v2 settings.');
  const next = {};
  for (const [k,value] of Object.entries(c)) next[k] = setting(k, value);
  requireValue(bytesOf(next).length <= 32768,'Settings exceed 32 KiB.');
  return next;
}

// Read older tuning-only exports without losing valid neighboring fields.
export function importSettings(raw, current, caps) {
  const values = raw?.config ?? raw;
  requireValue(object(values), 'Choose a My Dial settings file.');
  const next = structuredClone(current), skipped = [];
  let accepted = 0;
  for (const [k,v] of Object.entries(values)) {
    if (k === 'v') continue;
    if (!supported(k,caps) || !Object.hasOwn(current,k)) { skipped.push(k); continue; }
    try {
      if (k === 'rads') {
        requireValue(object(v), 'Invalid Rads.');
        for (const [key,value] of Object.entries(v)) {
          if (key === 'pacs' && Array.isArray(value)) {
            value.forEach((s,i) => {
              if (!object(s) || i > 6) { skipped.push('pacs ' + (i+1)); return; }
              for (const field of Object.keys(s)) {
                try {
                  if (field === 'k') next.rads.pacs[i].k = checkedChord(s.k,true,true);
                  else if (field === 'l' && typeof s.l === 'string') next.rads.pacs[i].l = string(truncate(s.l,9),9,'PACS label',true);
                  else throw Error('Bad PACS field');
                  accepted++;
                } catch { skipped.push(`PACS ${i+1} ${field}`); }
              }
            });
          } else {
            try {
              const item = key === 'ptt_ms' ? clamp(key,value) : value;
              next.rads = radsConfig({...next.rads,[key]:item});
              accepted++;
            } catch { skipped.push('rads.' + key); }
          }
        }
      } else { next[k] = setting(k,v); accepted++; }
    } catch { skipped.push(k); }
  }
  requireValue(accepted, 'No supported settings in this file.');
  return {config:next,skipped};
}

export function checkIcon(icon) {
  keys(icon,['name','size','crc','data'],'icon');
  requireValue(typeof icon.name === 'string' && ICON_ID.test(icon.name), 'Use 1–15 lowercase letters, numbers, dashes or underscores for the icon.');
  requireValue(typeof icon.data === 'string' && icon.data.length <= 21848, 'Icon exceeds 16 KiB.');
  const bytes = decode64(icon.data);
  requireValue(bytes.length === icon.size && icon.size <= 16384 && crc32(bytes) === icon.crc, `Damaged icon “${icon.name}”.`);
  return icon;
}
export function iconRefs(p) {
  return new Set(p.slots.flat().filter(s => s?.i?.startsWith('u:')).map(s => s.i.slice(2)));
}
export function cleanState(state) {
  keys(state,['config','profiles','icons','active','locked'],'snapshot');
  const {profiles,icons,active,locked} = state;
  requireValue(Array.isArray(profiles) && profiles.length && profiles.length <= 16, 'Keep 1–16 profiles.');
  requireValue(Array.isArray(icons) && icons.length <= 48, 'Up to 48 icons fit on the dial.');
  const ids = new Set(profiles.map(p => p.id));
  requireValue(ids.size === profiles.length, 'Duplicate profile ID.');
  requireValue(new Set(icons.map(i => i.name)).size === icons.length, 'Duplicate icon name.');
  requireValue(typeof locked === 'boolean' && ids.has(active), 'Invalid active profile.');
  return {config:config(state.config), profiles:profiles.map(profile), icons:icons.map(checkIcon).slice().sort((a,b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0), active, locked};
}
export function checkReferences(state, baseline) {
  const ids = new Set(state.profiles.map(p => p.id));
  const targets = (inputs,slots=[]) => {
    const refs = new Set();
    const add = a => { if (a?.t==='dial' && a.op==='profile' && a.s) refs.add(a.s); };
    for (const [id,a] of Object.entries(inputs || {})) {
      if (!Object.hasOwn(INPUTS,id)) continue;
      add(a);
      add(a.cw);
      add(a.ccw);
    }
    for (const tile of slots.flat()) {
      add(tile?.tap);
      add(tile?.hold);
    }
    return refs;
  };
  function check(owner,after,before) {
    for (const id of after) if (!ids.has(id) && (!before.has(id) || baseline?.profiles.some(p=>p.id===id)))
      throw Error(`${owner} points to missing profile “${id}”. Change that action or restore the profile.`);
  }
  check('Shared inputs',targets(state.config.defaults),targets(baseline?.config.defaults));
  for (const k of ['default_profile','hid_profile']) {
    const id = state.config[k];
    if (id && !ids.has(id) && (baseline?.config[k] !== id || baseline?.profiles.some(p => p.id === id)))
      throw Error(`Choose a valid ${names[k]} in Device.`);
  }
  for (const p of state.profiles) {
    const used = iconRefs(p), before = baseline?.profiles.find(old => old.id === p.id);
    check(p.name,targets(p.in,p.slots),targets(before?.in,before?.slots));
    for (const icon of used) if (!state.icons.some(i => i.name === icon) &&
        (!before || !iconRefs(before).has(icon) || baseline.icons.some(i => i.name === icon)))
      throw Error(`${p.name} uses missing icon “${icon}”. Change that tile or restore the icon.`);
  }
}
