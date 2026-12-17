import {CONSUMER,DIAL_OPS,MODES,INPUTS,ROTARIES,ROTARY,HAPTICS,POWER_HELP,BOOT_HELP,VOICE_FALLBACK,describe} from './controls.mjs';
import {box,button,el,field,hint,h3,iconButton,number,pair,row,shortText,strong,select,segments,tag,toggle,chordField,titleCase,armed,picker} from './ui.mjs';
import {mark} from './icons.mjs';
import {clone} from './documents.mjs';

const kinds={none:'None',key:'Keyboard shortcut',cc:'Media & system',mouse:'Mouse',switch:'App switcher',
  mac:'Mac action',dial:'Dial control',macro:'Macro'};
const fresh = {
  key:{t:'key',k:'Space'},cc:{t:'cc',c:'play_pause'},mouse:{t:'mouse'},switch:{t:'switch'},
  mac:{t:'mac',s:'audio_cycle'},dial:{t:'dial',op:'mode'},macro:{t:'macro',st:[{k:'Space'}]}
};
const consumerNames=Object.fromEntries(Object.keys(CONSUMER).map(k=>[k,titleCase(k)]));
const groupNames = {key:'Key',cc:'Media',click:'Click',wheel:'Wheel',delay:'Delay'};
const stepDefaults = {key:{k:'Space'},cc:{c:'play_pause'},click:{b:1},wheel:{wh:1},delay:{ms:100}};
const targetNames={mode:MODES,profile:[],knob_tool:['timer','stopwatch','counter'],tool_open:['timer','stopwatch','counter']};
function set(o,key,value) {
  if (value === undefined || value === '') delete o[key];
  else o[key] = value;
  return o;
}
function enumWithCurrent(values,current) {
  return !current || Object.hasOwn(values,current) ? values : {...values,[current]:current};
}
function chooseAction(current,change) {
  const options = {
    'Action type':Object.entries(kinds).map(([k,label])=>({label,value:k})),
    'Common shortcuts':Object.entries({Copy:'primary+c',Paste:'primary+v',Cut:'primary+x',Undo:'primary+z',Redo:'primary+shift+z',
      'Find':'primary+f','Select all':'primary+a','Next field':'Tab','Previous field':'shift+Tab','Dictate':'F4'})
      .map(([label,k])=>({label,hint:k,value:{t:'key',k}})),
    'Media & system':Object.entries(consumerNames).map(([c,label])=>({label,value:{t:'cc',c}})),
    'Dial controls':Object.entries(DIAL_OPS).map(([op,label])=>({label,value:{t:'dial',op}}))
  };
  picker('Choose an action',options,current?.t || 'none',val=>{
    if (val==='none') return change(undefined);
    const next = typeof val==='string' ? clone(fresh[val]) : val;
    if (current?.h) next.h=current.h;
    change(next);
  });
}
function mediaControl(value,onChange) {
  const selectUsage = select('Media action',{...consumerNames,raw:'Other HID usage'},Object.hasOwn(CONSUMER,value)?value:'raw',
    v=>onChange(v==='raw'?'0x4e':v));
  return row(field('Media action',selectUsage),!Object.hasOwn(CONSUMER,value) &&
    field('HID usage',shortText('HID usage',value,6,onChange,{placeholder:'0x4e'})));
}
function mouseControl(obj,change,isStep) {
  const wheel=Boolean(obj.wh || obj.pn);
  const replace=patch => change({...(!isStep && {t:'mouse'}),...(obj.h && {h:obj.h}),...(obj.ms && {ms:obj.ms}),...patch});
  const switcher=!isStep && segments('Mouse action',{click:'Click',wheel:'Wheel'},wheel?'wheel':'click',
    s=>replace(s==='wheel'?{wh:1}:{}));
  const setAxis=(k,n)=>{
    const axes={wh:obj.wh||0,pn:obj.pn||0,[k]:n};
    if (!axes.wh && !axes.pn) throw Error('Use a nonzero wheel or pan value.');
    replace(axes);
  };
  return box('stack',switcher,wheel ? [
    row(field('Vertical wheel',number('Vertical wheel',obj.wh||0,-127,127,n=>setAxis('wh',n))),
      field('Horizontal pan',number('Horizontal pan',obj.pn||0,-127,127,n=>setAxis('pn',n)))),
    hint('Set the other axis first when switching between vertical and horizontal.')
  ] : [
    row(field('Button mask',number('Mouse button mask',obj.b || 1,1,31,b=>replace({b,n:obj.n || 1}))),
      field('Clicks',select('Clicks',{1:'Single',2:'Double',3:'Triple'},obj.n||1,n=>replace({b:obj.b||1,n:+n})))),
    hint('Use 1 for left, 2 for right, 4 for middle, 8 for back and 16 for forward. Add values to combine.')
  ]);
}
function macroControl(a,change) {
  const update=(i,s)=>{
    const steps=clone(a.st);
    if (!s) steps.splice(i,1); else steps[i]=s;
    change({...a,st:steps});
  };
  const move=(i,d)=>{
    const steps=clone(a.st);
    steps.splice(i+d,0,...steps.splice(i,1));
    change({...a,st:steps});
  };
  const add=()=>picker('Add a step',{'Step type':Object.entries(groupNames).map(([k,name])=>({label:name,value:k}))},null,
    k=>update(a.st.length,clone(stepDefaults[k])));
  return box('timeline',
    a.st.map((s,i)=>{
      const kind = s.k?'key':s.c?'cc':s.wh||s.pn?'wheel':s.b?'click':'delay';
      const swap=k=>update(i,{...stepDefaults[k],...(s.ms && {ms:s.ms})});
      const title = row(strong(String(i+1)),select('Step '+(i+1)+' type',groupNames,kind,swap),
        iconButton('Move step up','easy',()=>move(i,-1),{disabled:i===0}),
        iconButton('Move step down','bury',()=>move(i,1),{disabled:i===a.st.length-1}),
        a.st.length>1 && armed('Remove','Remove step?',()=>update(i,null),'small danger'));
      return box('step',title,
        kind==='key' ? chordField('Step '+(i+1)+' key',s.k,k=>update(i,{...s,k})) :
        kind==='cc' ? mediaControl(s.c,c=>update(i,{...s,c})) :
        kind!=='delay' ? mouseControl(s,n=>update(i,n),true):null,
        pair(el('span',{className:'caption'},kind==='delay'?'Pause (ms)':'Delay after (ms)'),
          number('Step '+(i+1)+' delay',s.ms||0,0,5000,ms=>update(i,{...s,ms}))));
    }),
    pair(button([mark('tab_new',15),'Add step'],add,'small',{disabled:a.st.length>=8}),tag(a.st.length+' / 8 steps')));
}
export function actionEditor(v,a,change,inheritLabel='None') {
  const type = a?.t || 'none';
  const update=(key,value)=>change(set({...a},key,value));
  const changeType=k=>{
    if (k==='none') return change(undefined);
    const next=clone(fresh[k]);
    if (a?.h) next.h=a.h;
    change(next);
  };
  const host=v.ws.draft.config.host_os;
  const out = box('actionEditor',pair(select('Action type',{...kinds,none:inheritLabel},type,changeType),
    button([mark('search',15),'Find action'],()=>chooseAction(a,change),'small')));
  if (!a) return out;
  switch (type) {
    case 'key':
      out.append(chordField('Shortcut',a.k,k=>update('k',k)),
        chordField('Windows override',a.w ?? '',k=>update('w',k),{windows:true,optional:true}),
        hint('Primary uses Command on Mac and Ctrl on Windows. Leave the override empty to use the first shortcut on both.'));
      break;
    case 'cc': out.append(mediaControl(a.c,val=>update('c',val))); break;
    case 'mouse': out.append(mouseControl(a,change,false)); break;
    case 'switch': out.append(toggle('Switch windows within an app',!!a.win,on=>update('win',on || undefined))); break;
    case 'mac':
      out.append(field('Bridge action',select('Bridge action',enumWithCurrent({
        audio_cycle:'Cycle audio output',obsidian_daily:'Open daily note',anki_sync:'Sync Anki'
      },a.s),a.s,s=>update('s',s))),hint('Requires a running Mac Bridge. No action on standalone Windows.'));
      break;
    case 'dial': {
      out.append(field('Dial operation',select('Dial operation',DIAL_OPS,a.op,op=>change({...a,op,s:undefined}))));
      if (Object.hasOwn(targetNames,a.op)) {
        const targets=a.op==='profile'?Object.fromEntries(v.ws.draft.profiles.map(p=>[p.id,p.name])):
          Object.fromEntries(targetNames[a.op].map(name=>[name,titleCase(name)]));
        out.append(field('Target',select('Target',enumWithCurrent({'':a.op==='tool_open'?'Current tool':'Step through',...targets},a.s),
          a.s || '',id=>update('s',id))));
      }
      break;
    }
    case 'macro': out.append(macroControl(a,change));break;
  }
  if (type==='switch' || type==='dial') out.append(toggle('Reverse direction',a.d===-1,on=>update('d',on?-1:undefined)));
  out.append(pair(field('Haptic',select('Haptic',{'':'Default',...Object.fromEntries(HAPTICS.map(k=>[k,titleCase(k)]))},
    a.h || '',h=>update('h',h))),tag(describe(a,host))));
  return out;
}

export function inputEditor(v,id) {
  const w=v.ws,u=v.ui,k=u.input,rot=ROTARIES.includes(k);
  const current=id?w.draft.profiles.find(p=>p.id===id).in:w.draft.config.defaults;
  const shared = w.draft.config.defaults[k], a=current?.[k];
  const change=value=>v.edit(INPUTS[k],d=>{
    const target=id ? d.profiles.find(p=>p.id===id) : d.config;
    const ref=id?'in':'defaults';
    target[ref] ??= {};
    set(target[ref],k,value);
  });
  const host = w.draft.config.host_os;
  const empty = k==='boot1' ? VOICE_FALLBACK : 'None';
  const inherited = rot ? ROTARY[shared?.m] : shared ? describe(shared,host) : empty;
  const options=id?{inherit:'Inherit · '+inherited,...ROTARY}:ROTARY;
  const dir=u.inputDirection;
  return box('stack',field('Input',select('Input',INPUTS,k,key=>{u.input=key;v.render();})),
    hint(k==='boot1' ? BOOT_HELP+' Without an assigned action, Voice sends the backtick key.' :
      k==='boot2'||k==='bootH' ? 'This binding applies outside Trackpad and Rads. '+BOOT_HELP :
      POWER_HELP),
    rot ? [
      field('Behavior',select('Behavior',options,a?.m || 'inherit',m=>change(m==='inherit'?undefined:{...a,m}))),
      a && k==='rim' && pair('Angle per step (°)',number('Input step angle',a.deg??15,6,45,deg=>change({...a,deg}))),
      a?.m==='keys' && [
        segments('Turn action',{ccw:'Counterclockwise',cw:'Clockwise'},dir,d=>{u.inputDirection=d;v.render();}),
        actionEditor(v,a[dir],act=>change(set({...a},dir,act)))
      ]
    ] : actionEditor(v,a,change,id?'Inherit · '+inherited:empty),
    id && a && button('Use Shared input',()=>change(undefined),'quiet'));
}
