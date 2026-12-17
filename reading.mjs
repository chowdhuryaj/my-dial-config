import {INPUTS, RADS_KEYS, RINGS, prettyKey} from './controls.mjs';
import {factoryConfig} from './starters.mjs';

// Opt-in iSite PACS 4.7 example. F11, F12 and Delete are deliberately absent.
const tools = [
  ['Ruler','r'],['ROI','shift+r'],['Previous','F7'],['Next','F8'],['Tissue','1'],['Brain','3'],['Lung N','9']
];
const ct = ['Soft tissue','Bone','Brain','Liver','Infarct','Subdural','PE','Lung wide','Lung narrow','Default'];
export const PACS_LABELS = tools.map(([l]) => l);
export const DICTATE = ['undo','redo','field_prev','dictate','field_next','word_prev','del','word_next'];
export const micNote = 'The dial estimates mic state. Check PowerScribe before and after speaking, especially after a focus or link change.';
export const focusNote = 'Keys go to the focused window. Changing faces never switches applications.';
export const enterRads = 'From Trackpad, press BOOT once and tap Rads at 6 o’clock.';
const risky = k => /(^|\+)F1[12]$/.test(k);
// Deck shortcuts (including Windows overrides) are separate from the two Rads faces.
export function reportKeys(profile, defaults) {
  const results = [];
  function scan(action,where) {
    if (!action) return;
    if (action.t === 'macro') {
      action.st.forEach((step,i)=>scan(step,{...where,control:where.control+' · step '+(i+1)}));
      return;
    }
    if (action.m) {
      for (const dir of ['cw','ccw']) scan(action[dir],{...where,control:where.control+(dir==='cw'?' right':' left')});
      return;
    }
    const key = action.w || action.k;
    if (risky(key)) results.push({...where,key});
  }
  if (profile) {
    for(let layer=0;layer<profile.layers;layer++) {
      const level=profile.slots[layer] || [];
      for(const tile of [...Array.from({length:profile.tiles},(_,i)=>i),8]) {
        const t=level[tile];
        if(!t)continue;
        const slot = tile===8 ? 'center' : 'tile '+(tile+1);
        for(const action of ['tap','hold']) scan(t[action],{layer,tile,action,
          control:profile.name+' · layer '+(layer+1)+' · '+slot+(t.l?' “'+t.l+'”':'')+' · '+action});
      }
    }
  }
  for(const [id,a] of Object.entries(profile?.in || defaults || {})) if (Object.hasOwn(INPUTS,id)) scan(a,{id,
    control:(profile?.name || 'Shared')+' · '+INPUTS[id]});
  return results;
}
export function reportWarning({control,key}) {
  const issue = key==='F11' ? 'can reject a report' : key==='F12' || key==='shift+F12' ?
    'can sign or finish a report' : 'needs a site shortcut check';
  return control+' sends '+prettyKey(key)+' on Windows. This '+issue+' in PowerScribe.';
}
export function faceButtons(r,pacs = false) {
  return DICTATE.map((id,i) => {
    if (!pacs || id === 'dictate') return {id, label:RADS_KEYS[id], key:r[id]};
    const slot = i > 3 ? i-1 : i;
    return {id:'pacs'+slot, slot, label:r.pacs[slot].l || 'Button ' + (slot+1), key:r.pacs[slot].k};
  });
}
export function ringKeys(r, pacs = false, direction = 1) {
  const m = r[pacs ? 'pacs_ring':'ring'];
  if (m === 'field') return [r.field_prev,r.field_next];
  if (m === 'word') return [r.word_prev,r.word_next];
  if (m === 'custom') return pacs ? [r.pacs_ccw,r.pacs_cw] : [r.ring_ccw,r.ring_cw];
  if (m === 'zoom') return ['ctrl+-','ctrl+='];
  if (m === 'scroll') return direction === -1 ? ['Wheel up','Wheel down'] : ['Wheel down','Wheel up'];
  return ['',''];
}
export function preset(name, current) {
  const result = structuredClone(factoryConfig.rads);
  if (name === 'factory') return result;
  if (name === 'pacs') {
    const next = structuredClone(current);
    next.pacs = tools.map(([l,k]) => ({l,k}));
    next.pacs_ring = 'scroll';
    return next;
  }
  if (name !== 'essential' && name !== 'combined') throw Error('Unknown preset.');
  for (const key of ['undo','redo','del','word_prev','word_next','pacs_ccw','pacs_cw']) result[key] = '';
  result.pacs = tools.map(() => ({l:'',k:''}));
  result.pacs_ring = 'off';
  return name === 'essential' ? result : preset('pacs',result);
}
export function isiteProfile(id) {
  const tile = (l,k) => ({l,tap:{t:'key',k}});
  const windows = ct.map((l,i) => tile(l,String((i+1)%10)));
  const toggle = {l:'Switch layer',i:'flip',tap:{t:'dial',op:'layer_toggle'}};
  return {id,name:'iSite CT',accent:'#00b8d9',rev:1,tiles:8,layers:2,
    slots:[[...windows.slice(0,8),toggle],[...windows.slice(8),...tools.slice(0,4).map(a => tile(...a)),{},{},toggle]],
    in:{knob:{m:'scroll_v'}}};
}
export function shortcutWarnings(r, direction) {
  const warnings = new Set();
  if (r.dictate !== 'F4') warnings.add(r.dictate ?
    'Dictate differs from the PowerScribe One default F4. Check your site shortcut.' : 'Dictate is off on both faces.');
  for (const pacs of [false,true]) {
    const name = pacs ? 'PACS' : 'Dictate';
    const seen = new Map();
    const items = faceButtons(r,pacs);
    const ring = ringKeys(r,pacs,direction);
    for (const [i,k] of ring.entries()) items.push({label:i ? 'Ring right' : 'Ring left',key:k,turn:true});
    for (const {key,label,turn} of items) {
      if (!key) continue;
      if (risky(key)) warnings.add(`${prettyKey(key)} can reject or sign a report in PowerScribe. Remove it before use.`);
      if (key === 'F9' || key === 'F7') warnings.add(`${key} can ${key === 'F9' ? 'save a draft' : 'run spell check'} in PowerScribe. Verify focus first.`);
      if (['alt+F4','ctrl+alt+Delete','gui+l','ctrl+w','ctrl+F4','Delete'].includes(key))
        warnings.add(`Review ${prettyKey(key)} on ${name}. It can close, lock or delete in the focused app.`);
      if (/^(ctrl|shift|alt|gui)(\+(ctrl|shift|alt|gui))*$/.test(key))
        warnings.add(`${name} · ${label} sends only a modifier.`);
      if (seen.has(key) && (!turn || key === r.dictate))
        warnings.add(`${name} · ${seen.get(key)} and ${label} both send ${prettyKey(key)}.`);
      seen.set(key,label);
    }
    if (ring[0] && ring[0] === ring[1]) warnings.add(name + ' · both Ring directions send the same key.');
  }
  return [...warnings];
}

// A focused, short-lived input check. The caller keeps counts only, never raw events or arbitrary text.
export function checkSteps(config,pacs = false) {
  const r = config.rads;
  const items = [];
  for (const button of faceButtons(r,pacs)) {
    if (!button.key) continue;
    if (button.id === 'dictate') {
      items.unshift({id:button.id,label:'Tap Dictate twice',key:button.key,count:2,desc:'Tap, release, then tap again. Start with the dial showing Ready.'});
      if (r.ptt_ms) items.splice(1,0,{id:button.id,hold:r.ptt_ms,label:'Hold Dictate and release',key:button.key,count:2,
        desc:`From Ready, hold past ${r.ptt_ms} ms, then lift. Expect one key on press and one on release.`});
    } else items.push({id:button.id,label:'Tap ' + button.label, key:button.key,count:1});
  }
  const mode = r[pacs ? 'pacs_ring' : 'ring'];
  ringKeys(r,pacs,config.knob_dir).forEach((key,i) => {
    if (key) items.push({id:i?'cw':'ccw',label:'Ring ' + (i ? 'clockwise' : 'counterclockwise'),key,count:1,
      desc:RINGS[mode] + ' · turn one detent.'});
  });
  // Put the six basic checks first, in the same order on full and reduced layouts.
  if (!pacs) {
    const order = ['dictate','field_prev','field_next','ccw','cw','undo','redo','word_prev','del','word_next'];
    items.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
  }
  return items;
}
export function checkEvent(step, event, previous = 0, elapsed = 0) {
  if (!event || event !== step.key) return {count:0,match:false,passed:false};
  const count = previous + 1;
  if (count === step.count && step.hold && elapsed < step.hold)
    return {count:0,match:false,passed:false,early:true};
  return {count,match:true,passed:count === step.count};
}
