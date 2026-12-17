import {base64, bytesOf, crc32} from './wire.mjs';
import {profile, iconRefs, cleanState, checkReferences, names, checkIcon, importSettings, supported} from './schema.mjs';
import {DECK, MODES, radialName} from './controls.mjs';

export const clone = value => structuredClone(value);
export const ids = state => state.profiles.map(p => p.id);
export function equal(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b,k) && equal(a[k],b[k]));
}
export const sameSelection = (a,b) => a.locked === b.locked && (!a.locked || a.active === b.active);
export const sameState = (a,b) => sameSelection(a,b) && equal(a.config,b.config)
  && equal(a.profiles,b.profiles) && equal(a.icons,b.icons);
export function packIcon(name, bytes) {
  return checkIcon({name, size:bytes.length, crc:crc32(bytes), data:base64(bytes)});
}
export function createSnapshot(state, kind = 'snapshot') {
  const data = cleanState(state);
  return {format:'my-dial', version:2, kind, created:new Date().toISOString(), crc:crc32(bytesOf(data)), data};
}
export function profileFile(state, id) {
  const p = profile(state.profiles.find(item => item.id === id)), refs = iconRefs(p);
  const data = {profile:p,icons:state.icons.filter(i => refs.has(i.name)).map(checkIcon)};
  return {format:'my-dial', version:2, kind:'profile', created:new Date().toISOString(), crc:crc32(bytesOf(data)), data};
}
export function parseFile(text, current, caps) {
  if (text.length > 5 * 1024 * 1024) throw Error('File exceeds 5 MiB.');
  let doc;
  try { doc = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw Error('Choose a valid My Dial JSON file.'); }
  if (doc?.format !== undefined) {
    if (doc.format !== 'my-dial' || doc.version !== 2 || !doc.data ||
        !['snapshot','draft','profile'].includes(doc.kind)) throw Error('Incompatible file. Use a My Dial v2 Snapshot or profile.');
    if (crc32(bytesOf(doc.data)) !== doc.crc) throw Error('File CRC-32 mismatch. Restore an intact copy.');
    if (doc.kind === 'profile') {
      if (!Array.isArray(doc.data.icons) || doc.data.icons.length > 48) throw Error('Invalid icon list.');
      const icons = doc.data.icons.map(checkIcon);
      if (new Set(icons.map(i => i.name)).size !== icons.length) throw Error('Duplicate icon name.');
      return {kind:'profile', profiles:[profile(doc.data.profile)], icons};
    }
    const data = cleanState(doc.data);
    if (!equal(doc.data,data)) throw Error('Snapshot contains settings outside the v2 limits.');
    return {kind:doc.kind,...data};
  }
  // Standalone v2 profile JSON from the original Mac editor, or a tuning-only export.
  if (Array.isArray(doc)) {
    const profiles = doc.map(profile);
    if (!profiles.length || profiles.length > 256 || new Set(profiles.map(p=>p.id)).size !== profiles.length)
      throw Error('Expected a Mac library with unique profile IDs.');
    return {kind:'profile',profiles,icons:[]};
  }
  if (doc?.id && doc.slots || doc?.profile?.slots)
    return {kind:'profile',profiles:[profile(doc.profile ?? doc)],icons:[]};
  return {kind:'settings',...importSettings(doc,current.config,caps)};
}
export function restoreAll(doc, current, caps) {
  const {config,profiles,icons,active,locked} = doc;
  const state = cleanState({config,profiles,icons,active,locked});
  for (const k of Object.keys(current.config)) {
    if (!Object.hasOwn(config,k)) throw Error(`Snapshot lacks ${names[k] || k}. Restore individual profiles instead.`);
  }
  checkCapabilities(state,current,caps);
  checkReferences(state,current);
  // The hardware owns revision numbers. An old Snapshot must never roll these back.
  for (const p of state.profiles) p.rev = current.profiles.find(q => q.id === p.id)?.rev ?? 1;
  return clone(state);
}
export function restoreProfile(state, doc, id, asId = id) {
  const p = clone(doc.profiles.find(item => item.id === id));
  if (!p) throw Error('Select a profile.');
  const i = state.profiles.findIndex(item => item.id === asId);
  p.id = asId;
  p.rev = state.profiles[i]?.rev ?? 1;
  const incoming = profile(p);
  for (const name of iconRefs(incoming)) {
    const icon = doc.icons.find(ic => ic.name === name);
    const existing = state.icons.findIndex(ic => ic.name === name);
    if (!icon && existing === -1) throw Error(`This profile needs icon “${name}”. Import a file that includes it.`);
    if (!icon || equal(icon,state.icons[existing])) continue;
    if (existing === -1) state.icons.push(clone(icon));
    else {
      const other = state.profiles.find(q => q.id !== asId && iconRefs(q).has(name));
      if (other) throw Error(`${other.name} uses a different “${name}” icon. Rename that icon before restoring.`);
      state.icons[existing] = clone(icon);
    }
  }
  if (i < 0) state.profiles.push(incoming);
  else state.profiles[i] = incoming;
  cleanState(state);
}
export function checkCapabilities(next,base,caps) {
  for (const k of Object.keys(next.config)) {
    if ((!supported(k,caps) || !Object.hasOwn(base.config,k)) && !equal(next.config[k],base.config[k]))
      throw Error(`This firmware does not support changing ${names[k] || k}.`);
  }
  if (!caps.radial_trackpad) for (const p of next.profiles) {
    const before = base.profiles.find(q => q.id === p.id);
    for (const key of ['radial','quick_pages']) if (p[key] !== before?.[key])
      throw Error('This firmware does not support Trackpad layouts.');
  }
  if (next.profiles.length > (caps.profiles ?? 16)) throw Error('Profile capacity exceeded.');
}
export function configPatch(current, next) {
  const patch = {};
  for (const [key,value] of Object.entries(next)) {
    if (equal(current[key], value)) continue;
    // The v2 store merges defaults by input name. Empty action objects explicitly clear bindings.
    if (key === 'defaults') {
      patch.defaults = {};
      for (const k of new Set([...Object.keys(current.defaults),...Object.keys(value)])) {
        if (!equal(current.defaults[k],value[k])) patch.defaults[k] = value[k] ?? {};
      }
    } else patch[key] = value;
  }
  return patch;
}

function slotPath(i) {
  if (i >= DECK) return `Quick Deck ${1+Math.floor((i-DECK)/12)} · wedge ${(i-DECK)%12+1}`;
  const path = [];
  while (i >= 8) { path.unshift((i-8)%5+1); i = Math.floor((i-8)/5); }
  return `Shortcut ${[i+1,...path].join(' › ')}`;
}
function printable(value) {
  if (value == null) return 'None';
  if (value === '') return 'Off';
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
function summarize(mode) { return MODES.filter((m,i) => mode & (1<<i)).join(', '); }
export function differences(before, after) {
  const rows = [];
  const add = (name,from,to) => rows.push({name,from:printable(from),to:printable(to)});
  function walk(a,b,path,k = '') {
    if (equal(a,b)) return;
    if (k === 'modes') return add(path,summarize(a),summarize(b));
    if (k === 'radial' || k === 'quick_pages') {
      for (let i=0;i<Math.max(a?.length || 0,b?.length || 0);i++) {
        const val = s => !s?.[i] || s[i] === '.' ? 'Inherited' : k === 'radial' ? radialName(s[i])
          : s[i] === 'D' ? 'Directional' : parseInt(s[i],16);
        if (val(a) !== val(b)) add(path + ' · ' + (k === 'radial' ? slotPath(i) : 'Page ' + (i+1)),val(a),val(b));
      }
      return;
    }
    if ((a || b) && typeof (a ?? b) === 'object' && typeof (b ?? a) === 'object') {
      for (const key of new Set([...Object.keys(a || {}),...Object.keys(b || {})])) {
        const field = k === 'slots' ? 'Layer ' + (+key+1) : k === 'pacs' ? 'Button ' + (+key+1) :
          k === 'st' ? 'Step ' + (+key+1) :
          k === 'layer' ? (+key === 8 ? 'Center' : 'Tile ' + (+key+1)) :
          ({l:'Label',i:'Icon',bg:'Background',c:'Color or code',k:'Key',t:'Action',w:'Windows key',
            st:'Steps',ms:'Delay',d:'Direction',s:'Target',h:'Haptic',pacs:'PACS',rads:'Rads',in:'Inputs'}[key] ||
          names[key] || key);
        walk(a?.[key],b?.[key],path ? path + ' · ' + field : field,k === 'slots' ? 'layer' : key);
      }
    } else add(path,a,b);
  }
  walk(before.config,after.config,'');
  for (const p of after.profiles) {
    const old = before.profiles.find(v => v.id === p.id);
    if (!old) {
      add('New profile',undefined,p.name);
      const {slots,radial,quick_pages,match,in:bindings} = p;
      walk({}, {slots,radial,quick_pages,match,in:bindings},p.name);
    } else walk(old,p,old.name);
  }
  for (const p of before.profiles) if (!ids(after).includes(p.id)) add('Delete profile',p.name,undefined);
  if (!equal(ids(after),[...ids(before).filter(id => ids(after).includes(id)),...ids(after).filter(id => !ids(before).includes(id))]))
    add('Order',ids(before).join(' · '),ids(after).join(' · '));
  if (!sameSelection(before,after)) add('Profile lock',before.locked ? before.active : 'Auto',after.locked ? after.active : 'Auto');
  for (const i of after.icons) {
    const old = before.icons.find(icon => icon.name === i.name);
    if (!equal(old,i)) add('Icon · ' + i.name,old?.crc.toString(16),i.crc.toString(16));
  }
  for (const i of before.icons) if (!after.icons.some(v => v.name === i.name)) add('Delete icon',i.name,undefined);
  if (!rows.length && !sameState(before,after)) add('Layout data','Explicit inheritance','Normalized');
  return rows;
}
