import {inputCheck} from './input-check.mjs';
import {button,el,box,row,pair,hint,h2,h3,section,details,select,toggle,tag,warn,download,notice,titleCase} from './ui.mjs';
import {HAPTICS,MODES,INPUTS,ROTARY,POWER_HELP,BOOT_HELP,VOICE_FALLBACK,describe,prettyKey,pageSize,resolveSlot,slotLabel,DECK} from './controls.mjs';
import {enterRads,faceButtons,focusNote,ringKeys,micNote,shortcutWarnings,reportKeys,reportWarning} from './reading.mjs';
import {canRads,presetDialog,radsPreview} from './rads.mjs';
import {statusFace,profileFace} from './dial.mjs';
import {mark} from './icons.mjs';

const bool = v => v == null?'Unknown':v?'Yes':'No';
function readings(data) {
  return el('dl',{className:'readings'},Object.entries(data).map(([k,v])=>[el('dt',{},k),el('dd',{},String(v ?? '—'))]));
}
function diagPanel(v) {
  const w = v.ws, h = w.hello, d = h.diag || {}, u = v.ui;
  const rpc = (cmd,fn,args={}) => v.run('Checking dial',async()=>{
    const info = await w.rpc.call({cmd:'diag'});
    if (info.mac !== w.hello.mac) throw Error('Dial changed. Reconnect.');
    w.hello=info;
    fn(cmd === 'diag' ? info : await w.rpc.call({cmd,...args}));
  });
  const disabled = w.demo || w.lost;
  const dongle = u.dongle;
  return section(null,
    pair(h3('Connection'),button([mark('reload',16),'Refresh'],()=>rpc('diag',()=>notice('Diagnostics refreshed')),'small',{disabled})),
    w.demo ? hint('No device in Demo. Connect for battery, radio, storage and haptic data.') :
      readings({'Controller':h.fw,'Mode':titleCase(h.mode),'Battery':h.batt==null?'Unknown':h.batt+'%'+(h.charging?' · charging':''),
        'USB power':bool(h.powered),'Screen':h.screen ? titleCase(h.screen) : 'Unknown',
        'Linked':bool(h.linked),'Paired / encrypted':bool(h.paired)+' / '+bool(h.encrypt),'Flash available':bool(h.persistent),
        'Radio signal':h.rssi!=null?h.rssi+' dBm':'—','Input failures':h.input_failures,'Last fault':d.last_input_fault,
        'Haptic driver ready':bool(d.haptics?.ready),'Rotation':d.rotation_deg!=null?d.rotation_deg+'°':'—'}),
    !w.demo && (!h.linked || !h.encrypt || !h.paired) && warn('Check the paired, encrypted link before using input controls.'),
    row(select('Haptic preset',HAPTICS.filter(n=>n!=='off'),u.haptic || 'tap',value=>u.haptic=value),
      button('Test haptic',()=>rpc('test_haptic',r=>notice(r.started?'Haptic started. Check by feel.':'No haptic started. Check Device settings.',
        r.started?'ok':'error'),{h:u.haptic || 'tap'}),'',{disabled:disabled||h.caps.haptics===false}),
      button('Show test message',()=>rpc('toast',()=>notice('Look for the test message on the dial.'),{text:'Dial check'}),'',
        {disabled:disabled||w.rpc.legacy})),
    row(button('Read receiver status',()=>rpc('dongle',r=>u.dongle=r),'',{disabled:disabled||!w.rpc.receiver}),
      !w.rpc.receiver && hint('Needs the updated Bridge or S3 receiver over Direct USB.')),
    dongle && details('Receiver status',el('pre',{},JSON.stringify(dongle,null,2)),true),
    !w.demo && details('Diagnostic details',el('pre',{},JSON.stringify(d,null,2))),
    pair(h3('Switch dial mode'),select('Mode on dial',MODES.filter((m,i)=>w.base.config.modes&(1<<i)),h.mode,v.switchMode,
      {disabled:w.lost})),hint(w.demo?'Mode changes here are simulated.':'Changes the hardware immediately. Stop dictation in PowerScribe first.'));
}
export function diagnostics(v) {
  const w=v.ws,h=w.hello;
  const rads=canRads(w) && w.base.config.rads;
  const check = rads && inputCheck(v,w.base.config);
  const tasks = [
    'Site allows this receiver and connection method.',
    'Receiver paired, encrypted and linked. No new input failures.',
    'In a training report, the Dictate shortcut starts and stops the mic as expected.',
    'Previous and next field move correctly on a training template.',
    'On a training study, each PACS button and both Ring directions match this site.'
  ];
  const results=tag(''), count=()=>{results.textContent=`${v.checks.size} / ${tasks.length} reviewed`;};
  count();
  return {left:rads ? radsPreview(v,rads,false) : [statusFace(h,w.demo,'Diagnostics')],right:[
    h2('Test & Diag',tag(w.demo?'Simulation':'Last read',w.demo?'warn':'')),
    hint('Use a training workspace with no patient information. Select the same face on the dial first.'),
    check,
    diagPanel(v),
    rads && details('Reading-room checklist',[
      hint(micNote),results,...tasks.map((s,i)=>toggle(s,v.checks.has(i),checked=>{
        if (checked) v.checks.add(i);else v.checks.delete(i);count();
      },{disabled:w.demo||w.lost})),hint(w.demo||w.lost?'Connect a real device to use this checklist.':'Self-check only. Cleared after saving or reconnecting.')
    ],!w.demo),
    w.rpc.legacy && hint('Older Bridge connected. Receiver status and screen messages require an update.')
  ]};
}

function radsList(cfg,pacs) {
  const r=cfg.rads;
  const rows=faceButtons(r,pacs).map(item => [item.label,prettyKey(item.key)]);
  ringKeys(r,pacs,cfg.knob_dir).forEach((k,i)=>rows.push([i?'Ring clockwise':'Ring counterclockwise',prettyKey(k)]));
  return rows;
}
function tileList(p,l,host) {
  return [...Array.from({length:p.tiles},(_,i)=>i),8].map(i=>{
    const tile=p.slots[l]?.[i];
    return [(i===8?'Center':(i+1))+' · '+(tile?.l || 'Untitled'),describe(tile?.tap,host) +
      (tile?.hold ? ' / hold '+describe(tile.hold,host) : '')];
  });
}
function layoutList(cfg,p,page) {
  return Array.from({length:page<0?8:pageSize(cfg,p,page)},(_,i)=>{
    const {code,source}=resolveSlot(cfg,p,page<0?i:DECK+12*page+i);
    return [(page<0?'Shortcut ':'Wedge ')+(i+1),slotLabel(code,p)+' · '+source];
  });
}
function fanList(c,p) {
  // Include each initial Fan plus deeper Fans with a custom binding.
  const parents = new Set(Array.from({length:8},(_,i)=>i));
  for (let i=48;i<DECK;i++) {
    if ([p.radial?.[i],c.radial?.[i]].some(ch=>ch && ch!=='.')) {
      let parent = Math.floor((i-8)/5);
      while(parent>=8) { parents.add(parent); parent=Math.floor((parent-8)/5); }
    }
  }
  const label = index=>slotLabel(resolveSlot(c,p,index).code,p);
  return [...parents].sort((a,b)=>a-b).map(i=>{
    const path = [label(i)];
    for(let n=i;n>=8;) { n=Math.floor((n-8)/5); path.unshift(label(n)); }
    return [path.join(' › '),Array.from({length:5},(_,k)=>label(8+5*i+k)).join(' · ')];
  });
}
export function sheet(data,p,canUseRads,radial=true) {
  const c=data.config, sections=[];
  if (canUseRads) {
    for (const face of [false,true]) sections.push([face?'PACS':'PowerScribe',radsList(c,face)]);
  }
  for(let l=0;l<p.layers;l++) sections.push([p.name+' · Layer '+(l+1),tileList(p,l,c.host_os)]);
  sections.push(['Profile inputs',Object.entries(INPUTS).map(([k,label])=>{
    const a=p.in?.[k] || c.defaults[k];
    if (k==='boot1' && !a) return [label,VOICE_FALLBACK];
    if (a?.m==='keys') return [label,['ccw','cw'].map(dir=>describe(a[dir],c.host_os)).join(' / ')];
    return [label,a?.m ? ROTARY[a.m] || a.m : describe(a,c.host_os)];
  })]);
  if (radial) {
    sections.push(['Trackpad',layoutList(c,p,-1)],['Fans',fanList(c,p)]);
    for(let page=0;page<4;page++) sections.push(['Quick Deck · Page '+(page+1),layoutList(c,p,page)]);
  }
  return sections;
}
function table(rows) {
  return el('dl',{className:'readings'},rows.map(([k,v])=>[el('dt',{},k),el('dd',{},v)]));
}
export function learn(v) {
  const w=v.ws,c=w.draft.config,u=v.ui;
  const p=w.draft.profiles.find(p=>p.id===u.profile), rads=canRads(w), items=sheet(w.draft,p,rads,!!w.hello.caps.radial_trackpad);
  const warnings=[...(rads?shortcutWarnings(c.rads,c.knob_dir):[]),...reportKeys(p).map(reportWarning),
    ...reportKeys(null,c.defaults).map(reportWarning)];
  const title = 'My Dial · '+(w.demo?'Demo':w.dirty?'Draft':'Last read')+' · '+p.name+' · '+(c.host_os==='win'?'Windows':'Mac');
  const notes = [POWER_HELP,BOOT_HELP,'Outside Trackpad and Rads, BOOT uses the double-tap and hold bindings below.',rads && enterRads,rads && focusNote,rads && micNote,
    rads && (c.rads.ptt_ms ? 'From Ready, hold past '+c.rads.ptt_ms+' ms and lift to send the second toggle.' : 'Tap once to start, again to stop.'),
    ...warnings].filter(Boolean);
  const text = [title,...notes,
    ...items.map(([title,rows])=>'\n'+title+'\n'+rows.map(([name,value])=>name+'    '+value).join('\n'))].filter(Boolean).join('\n');
  const chooseProfile=select('Cheat sheet profile',Object.fromEntries(w.draft.profiles.map(p=>[p.id,p.name])),p.id,id=>{u.profile=id;v.render();});
  return {left:rads?radsPreview(v,c.rads,false):[profileFace(p,0,-1,w.draft.icons,()=>v.go('profiles'))],right:[
    box('printSheet',h2(title),...notes.map(note=>hint(note)),...items.map(([label,rows])=>section(label,table(rows)))),
    h2('Cheat sheet',row(button([mark('save',15),'Text'],()=>download('my-dial-'+p.id+'.txt',text,'text/plain'),'small'),
      button([mark('print',15),'Print'],()=>{
        const native=window.webkit?.messageHandlers?.dial;
        if (native) native.postMessage({kind:'print'});
        else window.print();
      },'small'))),
    hint(w.demo?'Generated from the Demo.':w.dirty?'Includes unsaved Draft edits.':'Generated from the last verified read.'),
    rads && section('Reading room',
      hint(enterRads),hint(focusNote),hint(micNote),hint(c.rads.ptt_ms?
        `Tap Dictate to toggle. From Ready, hold past ${c.rads.ptt_ms} ms, then lift to send a second toggle.`:'Tap to start and tap again to stop.'),
      ...warnings.map(s=>warn(s)),
      row(button('Reading-room setup',()=>presetDialog(v)),button('Test inputs',()=>v.go('diag'),'quiet'))),
    ...items.slice(0,rads?2:0).map(([title,rows],i)=>details(title,table(rows),Boolean(i)===u.pacs)),
    section(null,pair(h3('Profile reference'),chooseProfile),
      hint('Tiles run clockwise from 12 o’clock. The center tile is separate. Disabled shortcuts show Off.')),
    ...items.slice(rads?2:0).map(([title,rows],i)=>details(title,table(rows),i===0)),
    details('PWR and BOOT',[
      hint(POWER_HELP),hint(BOOT_HELP),
      hint('Outside Trackpad and Rads, BOOT uses the double-tap and hold bindings under Profile inputs. In Rads, tap BOOT for the Picker.'),
      hint('If the screen is blank, touch it or turn the Ring once to wake it. After shutdown, use PWR.')
    ]),
    details('Trackpad gestures',[
      hint('Slide inside the Rim to point. Tap for a click. Two fingers scroll. Turn around the touch Rim to scroll vertically.'),
      hint('Hold a shortcut to open its Fan. Slide to a choice and lift. Pause over a choice for 220 ms to open a deeper Fan.')
    ]),
    details('Moving to Windows',[
      hint('Save and verify settings on your Mac first. Where approved, the paired receiver sends input without the configurator open. Do not run the Mac Bridge on a reading-room computer.'),
      hint('If you need edits there, open the portable file in Chrome or Edge, choose Connect USB and select the S3 receiver. If serial access is blocked, keep using your approved workstation controls.'),
      hint('Rads always uses Windows modifiers. Deck shortcuts use the host selected in Device. Mac-only actions and automatic context matching require the Mac Bridge.')
    ])
  ]};
}
