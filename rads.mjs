import {MODES, RINGS, prettyKey} from './controls.mjs';
import {radsFace} from './dial.mjs';
import {faceButtons, focusNote, micNote, preset, ringKeys, shortcutWarnings,reportKeys,reportWarning} from './reading.mjs';
import {mark} from './icons.mjs';
import {el, box, button, row, pair, h2, h3, hint, strong, kbd, section, select, segments, dialog, field, shortText, chordField, toggle, number, warn, tag, details} from './ui.mjs';

export const canRads = w => !!(w.hello.caps.rads && w.draft.config.rads);
export function faceSwitch(v) {
  return segments('Rads face',{dictate:'Dictate',pacs:'PACS'},v.ui.pacs ? 'pacs' : 'dictate',key=>{
    v.ui.pacs = key === 'pacs';
    v.ui.testHold = false;
    v.ui.radsKey = v.ui.pacs ? 'pacs0' : 'dictate';
    v.render();
  });
}
export function radsPreview(v,r,interactive = true) {
  const u = v.ui;
  const selectKey = id => {
    if (u.tab==='diag' && !faceButtons(r,u.pacs).find(b=>b.id===id)?.key) {
      const status=document.querySelector('#inspector [role="status"]');
      if (status) status.textContent='This control is off. There is no shortcut to check.';
      return;
    }
    u.testHold = false;
    u.radsKey = id;
    v.render();
    if (interactive && window.innerWidth < 800) document.getElementById('binding')?.scrollIntoView({block:'nearest'});
  };
  const page = () => { u.pacs = !u.pacs; u.radsKey = u.pacs ? 'pacs0' : 'dictate';u.testHold=false;v.render(); };
  const direction = u.tab==='diag' ? v.ws?.base.config.knob_dir ?? v.direction : v.ws.draft.config.knob_dir;
  return [box('preview-control',faceSwitch(v)),radsFace(r,u.pacs,u.radsKey,selectKey,page),
    box('preview-caption',mark('ring',16),strong('Ring'),RINGS[u.pacs ? r.pacs_ring : r.ring],
      ...ringKeys(r,u.pacs,direction).map((k,i)=>{
        const id = i?'cw':'ccw', key = prettyKey(k);
        const label = (i?'clockwise':'counterclockwise')+' · '+key;
        return u.tab==='diag' && k ? button([mark(id,16),key],()=>{
          u.radsKey=id;u.testHold=false;v.render();
        },'small',{title:label,'aria-label':'Check '+label,'aria-pressed':u.radsKey===id}) :
          el('span',{className:'turn-key',role:'group',title:label,'aria-label':label},mark(id,16),kbd(key));
      }))];
}
export function presetDialog(v) {
  const w = v.ws;
  if (!canRads(w)) throw Error('This dial does not advertise Rads support.');
  dialog('Reading-room setup',close=>{
    const options = {
      essential:['PowerScribe essentials','F4 toggles dictation. Shift+Tab and Tab move between fields. The Ring follows fields. Other keys and the PACS Ring are off.'],
      combined:['PowerScribe + iSite 4.7','Adds the seven iSite keys below and Ring scrolling to the essentials.'],
      pacs:['iSite 4.7 only','Keep the current dictation controls. Replace the seven PACS buttons and set the PACS Ring to scroll.'],
      factory:['Firmware defaults','Restore all factory Rads shortcuts, including Backspace, word navigation and the generic PACS face.']
    };
    return box('stack',hint('Stage one layout and review the differences before saving. This enables Rads and leaves your host OS and profiles alone.'),
      Object.entries(options).map(([key,[title,desc]])=>button([box('',strong(title),hint(desc)),mark('next')],()=>{
        v.edit(title,d=>{
          d.config.rads = preset(key,d.config.rads);
          d.config.modes |= 32;
        });
        close();
        v.ui.pacs = key === 'pacs';
        v.ui.radsKey = key === 'pacs' ? 'pacs0' : 'dictate';
        v.go('rads');
      },'option')),
      hint('The iSite example uses Ruler (R), ROI (Shift+R), Previous (F7), Next (F8), Tissue (1), Brain (3) and Lung narrow (9).'),
      warn('Match shortcuts to your workstation first. F11 and F12 are omitted because they can reject or sign a report in PowerScribe.'));
  });
}

export function radsEditor(v) {
  const w = v.ws, u = v.ui;
  if (!canRads(w)) return {left:[],right:[h2('Rads'),hint('Rads requires firmware with the Rads capability. Other editors are available.')]};
  const r = w.draft.config.rads, pacs = u.pacs;
  const items = faceButtons(r,pacs);
  const active = items.find(b => b.id === u.radsKey) || items[3];
  const update = (label,fn) => v.edit(label,d=>fn(d.config.rads));
  const changeKey = key => update(active.label, value => {
    if (active.slot != null) value.pacs[active.slot].k = key;
    else value[active.id] = key;
  });
  const mic = active.id === 'dictate';
  const selected = el('section',{className:'selection',id:'binding'},
    pair(h3(active.label),tag(active.slot != null ? 'PACS · '+(active.slot+1) : mic ? 'Both faces' : 'Dictate face')),
    active.slot != null && field('Button label',shortText('Button label',r.pacs[active.slot].l,9,
      text => update('PACS label',cfg=>cfg.pacs[active.slot].l=text))),
    chordField('Windows shortcut',active.key,changeKey,{windows:true,optional:true}),
    mic && box('mic-options',
      toggle('Push to talk',r.ptt_ms>0,on=>update('Push to talk',cfg=>cfg.ptt_ms=on?320:0)),
      r.ptt_ms > 0 && row(number('Hold threshold in milliseconds',r.ptt_ms,150,800,
        n=>update('Hold threshold',cfg=>cfg.ptt_ms=n)),el('span',{},'ms'))),
    mic ? hint(r.ptt_ms ? 'Tap to toggle. From Ready, hold past the threshold and lift to send the second toggle.' :
      'Tap once to start, again to stop. Holding sends a single toggle.') :
      hint(active.slot != null ? 'Choose a site-verified shortcut. An empty key turns this button off.' :
        'Clear the shortcut to turn this button off. Rads always uses Windows modifier keys.'));
  const ringKey = pacs ? 'pacs_ring' : 'ring', dir = pacs ? 'pacs' : 'ring';
  const mode = r[ringKey], warnings = shortcutWarnings(r,w.draft.config.knob_dir);
  const deck = w.draft.profiles.find(p=>p.id==='readingroom');
  const deckRisks = deck ? reportKeys(deck) : [];
  const status = !(w.draft.config.modes & 32) ? warn('Rads is disabled. ',
    button('Enable Rads',()=>v.edit('Enable Rads',d=>d.config.modes |= 32),'small')) : null;
  const ring = section(null,pair(row(mark('ring'),h3((pacs ? 'PACS' : 'Dictate') + ' Ring')),
    select('Ring behavior',RINGS,mode,value=>update('Ring behavior',cfg=>cfg[ringKey]=value))),
    mode === 'custom' ? ['ccw','cw'].map((direction,i)=>{
      const k = dir + '_' + direction;
      return chordField(i ? 'Clockwise' : 'Counterclockwise',r[k],
        value=>update('Custom Ring',cfg=>cfg[k]=value),{windows:true,optional:true});
    }) : hint(({field:'Turns use the previous and next field shortcuts.',word:'Turns use the previous and next word shortcuts.',
      zoom:'Sends Ctrl+− and Ctrl+=. Check how your viewer handles zoom.',scroll:'Wheel direction follows Device → Ring direction.',
      off:'Turns send nothing on this face.'})[mode]));
  const table = details('All '+(pacs ? 'PACS' : 'Dictate')+' shortcuts',items.map(item=>button([item.label,kbd(prettyKey(item.key))],
    ()=>{ u.radsKey = item.id;v.render();document.getElementById('binding')?.scrollIntoView({block:'nearest'}); },
    'line',{'aria-pressed':item.id===active.id})));
  return {left:radsPreview(v,r),right:[
    h2(pacs ? 'PACS controls' : 'PowerScribe',button([mark('open',16),'Presets'],()=>presetDialog(v),'small')),
    hint(focusNote),status,
    !w.demo && w.hello.mode!=='rads' && (w.base.config.modes & 32)!==0 &&
      pair(hint('The dial is still in '+w.hello.mode+'.'),button('Switch dial to Rads',()=>v.switchMode('rads'),'small',{disabled:w.lost})),
    selected,ring,table,
    warnings.length > 0 && warn(warnings.map(s=>el('p',{},s))),
    section(null,pair(h3('Workstation check'),button(['Test inputs',mark('next',15)],()=>v.go('diag'),'quiet')),hint(micNote),
      v.pages && hint(el('a',{href:'./room.html',target:'_blank',rel:'noopener noreferrer'},'Open standalone input check'),
        ' in a new tab to test a reference layout without serial access.')),
    deckRisks.length>0 && warn(strong('Use Rads for PowerScribe.'), ' The separate Deck profile has a Windows shortcut to check.',
      deckRisks.map(t=>el('p',{},reportWarning(t))),button('Inspect Deck profile',()=>{
        Object.assign(u,{profile:deck.id,profileSection:'tiles',layer:0,tile:0});
        v.go('profiles');
      },'quiet')),
    !(w.base.config.modes & (1<<MODES.indexOf('rads'))) && w.draft.config.modes&32 ?
      hint('Save to flash before switching the dial to Rads.') :
      w.demo && w.hello.mode !== 'rads' && button('Simulate Rads',()=>v.switchMode('rads'))
  ]};
}
