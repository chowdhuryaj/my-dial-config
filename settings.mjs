import {MODES,POWER_HELP,BOOT_HELP,pageSize,radialGroups,radialName,resolveSlot,setChar,slotLabel} from './controls.mjs';
import {radialFace,statusFace,slotIndex} from './dial.mjs';
import {names,enums,FEEL,clamp,ranges,supported} from './schema.mjs';
import {factoryConfig} from './starters.mjs';
import {inputEditor} from './actions.mjs';
import {mark} from './icons.mjs';
import {button,el,box,row,pair,hint,h2,h3,section,details,select,strong,toggle,tag,titleCase,field,
  picker,number,armed,dialog} from './ui.mjs';
import {openFiles} from './files.mjs';
import {clone} from './documents.mjs';

const layouts = {'-1':'Idle Rim',0:'Quick Deck · Home',1:'Quick Deck · Page 2',2:'Quick Deck · Page 3',3:'Quick Deck · Page 4'};
const sizes = {'.':'Inherited',D:'Directional · 4',4:'4 wedges',5:'5 wedges',6:'6 wedges',7:'7 wedges',8:'8 wedges',9:'9 wedges',
  A:'10 wedges',B:'11 wedges',C:'12 wedges'};
const feelPresets = {
  'Rim first':{pad_ring_mode:'ring',pad_ring_r:165,ring_lock_deg:8,cursor_speed:1},
  'Balanced':{pad_ring_mode:'balanced',pad_ring_r:192,ring_lock_deg:12},
  'Pure trackpad':{pad_ring_mode:'off'},
  'Low inertia':{ring_inertia:280,scroll_inertia:280,knob_inertia:220}
};
const choices = (w,shared=false)=>Object.fromEntries([...(shared?[['','Shared']]:[]),...w.draft.profiles.map(p=>[p.id,p.name])]);
function liveToggle(v) {
  return row(toggle('Live tuning',v.ui.live,v.toggleLive,{disabled:v.ws.uncertain||v.ws.lost}),v.ui.live && tag('RAM only','warn'));
}
const supports = (v,k) => supported(k,v.ws.hello.caps) && Object.hasOwn(v.ws.draft.config,k);
// Match power::target in src/remote/power.h. Times are measured from the last activity.
export function idleSummary(seconds) {
  if (!seconds) return 'Idle dimming, screen blanking and automatic shutdown are off.';
  const duration = s => s<60 ? s+' s' : Math.floor(s/60)+' min'+(s%60 ? ' '+s%60+' s' : '');
  return 'On battery, the dial dims after '+duration(seconds)+', turns the screen off after '+duration(2*seconds)+
    ' and powers down after '+duration(Math.max(600,3*seconds))+'. On USB, only the screen dims.';
}
export function dictationSummary(bright) {
  const level=bright>45 ? 'brightness drops to 45% after 2 seconds' : 'brightness stays at '+bright+'%';
  return 'Rads stays awake during dictation. On battery, '+level+'.';
}
function controls(v,list) {
  const w=v.ws,c=w.draft.config;
  return list.filter(k=>supports(v,k)).map(k=>{
    const label=names[k];
    const apply=(val,partial=false)=>{
      v.edit(label,d=>d.config[k]=val,{group:k,partial,quiet:partial});
      if (FEEL.includes(k)) v.live(k);
    };
    if (enums[k]) return pair(label,select(label,enums[k],c[k],val=>apply(val)));
    if (k.endsWith('_dir')) return pair(label,select(label,{'1':'Normal','-1':'Reversed'},c[k],val=>apply(+val)));
    if (typeof c[k]==='boolean') return toggle(label,c[k],on=>apply(on));
    const [min,max,step,unit,off] = ranges[k];
    const value = c[k] || (off?factoryConfig[k]:0);
    const numeric = number(label+' value',c[k],off?0:min,max,n=>apply(clamp(k,n)), 'any');
    numeric.disabled = off && !c[k];
    const describePower = k==='idle_s' ? idleSummary : k==='bright' && w.hello.caps.rads ? dictationSummary : null;
    const summary = describePower && hint(describePower(c[k]));
    const slider = el('input',{type:'range',min,max,step,value,'aria-label':label,disabled:off&&!c[k],
      oninput:e=>{
        const n=clamp(k,e.target.valueAsNumber);
        numeric.value=n;
        if (summary) summary.textContent=describePower(n);
        apply(n,true);
      },onchange:()=>{ if (k==='pad_ring_r') v.render(); }});
    const input = box('slider',el('span',{},label),slider,row(numeric,el('small',{},unit)));
    if (off) input.prepend(toggle('Enable '+label,!!c[k],on=>apply(on?factoryConfig[k]:0),{'aria-label':'Enable '+label}));
    if (!summary) return input;
    summary.id=k==='idle_s' ? 'idle-summary' : 'dictation-summary';
    for (const control of [numeric,slider]) control.setAttribute('aria-describedby',summary.id);
    return [input,summary];
  });
}
function tuning(v) {
  const options = Object.keys(feelPresets);
  const show = () => dialog('Feel presets',close=>box('stack',hint('These changes stay in your Draft until saved.'),
    options.map(key=>button([key,mark('next')],()=>{
      v.edit(key,d=>{for (const [k,n] of Object.entries(feelPresets[key])) if (supports(v,k)) d.config[k]=n;});
      close();
    },'option'))));
  return [
    section(null,pair(h3('Feel'),liveToggle(v)),hint('Preview sliders in dial RAM. Undo or turn Live tuning off to restore the previous values.'),
      controls(v,['cursor_speed','scroll_sens','pad_ring_r']),row(button('Feel presets',show,'small'),
        button('Reset feel',()=>v.edit('Reset feel',d=>{for(const k of FEEL) if (supports(v,k)) d.config[k]=factoryConfig[k];}),'quiet'))),
    details('Pointer & drag',controls(v,['cursor_accel','cursor_deadzone','tap_drag','hold_ms'])),
    details('Touch Rim',[
      hint('The Rim is the touch zone around the screen. The start value is its inner radius. A smaller radius makes a wider zone.'),
      ...controls(v,['pad_ring_mode','deck_ring_r','ring_lock_deg','ring_sens','ring_accel','ring_fling','ring_dir','ring_inertia'])]),
    details('Ring & two-finger scroll',controls(v,['pad_touch_knob','knob_dir','knob_inertia','scroll_dir','scroll_inertia'])),
    details('Legacy gesture settings',[hint('Fixed Trackpad forces vertical Rim scrolling. In Deck, Shared inputs or profile bindings can override these settings.'),
      ...controls(v,['rim_mode','rim_step_deg'])])
  ];
}
function actionPicker(v,change,selected,p) {
  const sets={Behavior:[{value:'.',label:'Inherit'},{value:'-',label:'Off'}]};
  for (const [name,chars] of Object.entries(radialGroups)) sets[name]=[...chars].map(code=>{
    const title=radialName(code), label=slotLabel(code,p);
    return {value:code,label,hint:title!==label?title:null};
  });
  picker('Assign shortcut',sets,selected,change);
}
function layout(v) {
  const w=v.ws,u=v.ui,c=w.draft.config;
  const p=w.draft.profiles.find(q=>q.id===u.scope);
  const page=u.page,path=u.path;
  const isQuick=page>=0;
  const count=isQuick?pageSize(c,p,page):path.length?5:8;
  if (u.slot>=count) u.slot=0;
  const idx=slotIndex(page,path,u.slot);
  const slot=resolveSlot(c,p,idx);
  const name=slotLabel(slot.code,p), title=isQuick?'Wedge':'Shortcut';
  const assign=(k,i,val)=>v.edit(k==='quick_pages'?'Page size':title+' '+(u.slot+1),d=>{
    const target = p?d.profiles.find(q=>q.id===p.id):d.config;
    setChar(target,k,i,val);
  });
  const choose=val=>assign('radial',idx,val);
  const changeScope=id=>{u.scope=id;u.path=[];u.slot=0;v.render();};
  const changeLayout=id=>{u.page=+id;u.path=[];u.slot=0;v.render();};
  const pop=level=>{u.slot=u.path[level]??0;u.path=u.path.slice(0,level);v.render();};
  const chooseSlot=i=>{u.slot=i;v.render();};
  const trail=[button(layouts[page],()=>pop(0),'quiet',{disabled:!path.length})];
  for (let i=0;i<path.length;i++) {
    const where=slotIndex(-1,path.slice(0,i),path[i]);
    const text=radialName(resolveSlot(c,p,where).code);
    trail.push(mark('next',14),button(text,()=>pop(i+1),'quiet',{disabled:i===path.length-1}));
  }
  const fan=path.length<3 && !isQuick && button(['Open Fan · 5',mark('next',15)],()=>{
    u.path.push(u.slot); u.slot=0; v.render();
  },'small');
  const layoutSize=(p||c).quick_pages?.[page] || '.';
  const factory=resolveSlot({},null,idx);
  return {
    left:[
      box('preview-control',select('Trackpad layout',layouts,page,changeLayout)),
      radialFace(c,p,page,path,u.slot,chooseSlot,()=>isQuick?changeLayout((page+1)%4):pop(path.length-1),w.draft.icons),
      box('preview-caption',el('span',{className:'legend inherited'}),'Inherited',el('span',{className:'legend'}),'Override',
        !isQuick && path.length<3 ? tag('5 · opens a Fan'):null),
      hint(isQuick?'Choose a Wedge to assign it. The center cycles preview pages.':'Select a shortcut, then open its Fan for five more choices.')
    ],
    right:[
      h2('Trackpad',select('Layout scope',choices(w,true),u.scope,changeScope)),
      hint(p?`Editing ${p.name}. Inherited slots follow Shared and then factory settings.`:
        'Shared shortcuts apply to all profiles unless a profile overrides a slot.'),
      box('trail',trail),
      isQuick && pair('Page size',select('Page size',sizes,layoutSize,val=>assign('quick_pages',page,val))),
      box('selection',
        pair(h3(name),tag(title+' '+(u.slot+1)+' / '+count)),
        row(tag(slot.override?'Override':'Inherited from '+slot.source,slot.override?'ok':''),
          button('Inherit',()=>choose('.'),'small',{disabled:!slot.override}),
          button('Off',()=>choose('-'),'small',{disabled:slot.code==='-'&&slot.override})),
        pair(button([mark('search',16),'Assign action'],()=>actionPicker(v,choose,slot.override?slot.code:'.',p),'primary'),fan),
        !path.length && hint('Factory · '+radialName(factory.code)),
        p && /^[1-8r-y]$/.test(slot.code) && hint('This uses the profile tile’s tap action. Hold actions stay in Deck.')),
      details('All '+(isQuick?'wedges':'shortcuts'),Array.from({length:count},(_,i)=>{
        const s=resolveSlot(c,p,slotIndex(page,path,i));
        return button([strong((i+1)+' · '+slotLabel(s.code,p)),tag(s.override?'Override':s.source)],()=>chooseSlot(i),'line',
          {'aria-pressed':i===u.slot});
      })),...tuning(v)]
  };
}
export function trackpadEditor(v) {
  if (v.ws.hello.caps.radial_trackpad) return layout(v);
  return {left:[statusFace(v.ws.hello,v.ws.demo,'Trackpad')],right:[h2('Trackpad'),
    hint('This firmware supports feel controls without editable layouts.'),...tuning(v)]};
}

export function deviceEditor(v) {
  const w=v.ws,c=w.draft.config;
  const fields=choices(w);
  const reset = () => v.edit('Reset device settings',d=>{
    for (const [k,value] of Object.entries(factoryConfig)) if (supports(v,k)) d.config[k]=clone(value);
    for (const k of ['default_profile','hid_profile']) if (!fields[d.config[k]]) d.config[k]=d.profiles[0].id;
  });
  return {left:[statusFace(w.hello,w.demo,titleCase(w.hello.mode)),box('preview-caption',w.demo?'Demo':
    `${w.hello.batt??'–'}% battery`,tag(w.base.locked?'Locked · '+w.base.active:'Follow Mac'),tag('v2')),
    box('preview-caption',button('Snapshots & files',()=>openFiles(v)),button('Test & Diag',()=>v.go('diag'),'quiet'))],
  right:[
    h2('Device',liveToggle(v)),hint('Settings apply across profiles. Rads always sends Windows shortcuts.'),
    section(null,controls(v,['host_os','bright','idle_s']),
      row(controls(v,['reduce_motion','haptics','speaker']))),
    details('PWR and BOOT',[
      hint(POWER_HELP),hint(BOOT_HELP),
      hint('A touch, a Ring turn or BOOT wakes a blank screen. After shutdown, use PWR. A running focus timer prevents automatic shutdown.'),
      hint('During Rads dictation on battery, brightness is capped at 45% after 2 seconds. Opening the Picker, connecting USB or stopping dictation restores normal brightness. Check the PowerScribe mic before turning off.'),
      hint('These controls require the updated dial firmware. Saving settings here does not update firmware.')
    ]),
    details('Enabled modes',[
      hint('Deck stays available. Disabling the current mode returns the dial to Deck after saving.'),
      box('modeList',MODES.map((mode,i)=>(w.hello.caps.modes??MODES).includes(mode) &&
        toggle(titleCase(mode),!!(c.modes & (1<<i)),on=>v.edit('Mode · '+mode,d=>{
          if(on) d.config.modes|=1<<i;
          else d.config.modes&=~(1<<i);
        }),{disabled:i===0})))
    ],true),
    details('Profile fallback',[
      ...['default_profile','hid_profile'].map(key=>field(names[key],select(names[key],fields,c[key],
        id=>v.edit(names[key],d=>d.config[key]=id)))),
      hint('When unlocked, the first profile is for unmatched Mac context. Standalone applies without recent Mac context. Firmware redirects the special “mac” fallback to standalone or HID.')
    ]),
    details('Shared inputs',[hint('Choose the defaults that profile inputs inherit.'),inputEditor(v,null)]),
    details('Motion, clock & tools',[row(controls(v,['imu_flip','imu_flick','clock_analog'])),...controls(v,['pomo_min','switcher_idle_ms'])]),
    section('Backup and reset',row(button([mark('save'),'Snapshots & files'],()=>openFiles(v)),
      armed('Reset settings','Stage factory settings?',reset)),
      hint('Reset restores factory settings, including Shared shortcuts and Rads. It leaves profiles and custom icons in place.'))
  ]};
}
