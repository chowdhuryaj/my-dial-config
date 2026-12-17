import {button,box,el,row,pair,hint,h2,h3,section,details,select,strong,tag,field,shortText,segments,armed,
  number,dialog,input,iconButton,warn} from './ui.mjs';
import {PROFILE_ID,TERMS,truncate} from './schema.mjs';
import {mark} from './icons.mjs';
import {profileFace} from './dial.mjs';
import {actionEditor,inputEditor} from './actions.mjs';
import {clone,ids} from './documents.mjs';
import {isiteProfile,reportKeys,reportWarning} from './reading.mjs';
import {iconChooser,iconLibrary} from './studio.mjs';
import {toQuickDeck} from './controls.mjs';
import {exportProfile,openFiles} from './files.mjs';

export function uniqueID(data,base) {
  let i=0, candidate=base.slice(0,19);
  while(ids(data).includes(candidate)) {
    const suffix='_'+(++i);
    candidate=base.slice(0,19-suffix.length)+suffix;
  }
  return candidate;
}
function choose(v,id) {
  Object.assign(v.ui,{profile:id,layer:0,tile:0,action:'tap'});
  v.render();
}
function newProfile(v,p,kind) {
  const data=v.ws.draft;
  const isCopy=['copy','quick'].includes(kind);
  const template=kind==='isite'?isiteProfile('isite_ct'):isCopy?clone(p):
    {id:'profile',name:'New profile',rev:1,tiles:6,layers:1,accent:'#00b8d9',slots:[[]]};
  if (isCopy) {
    template.name=truncate(p.name,14)+' copy';
    template.id=truncate(p.id,14)+'_copy';
    template.rev=1;
  }
  template.id=uniqueID(data,template.id);
  if (kind==='quick') toQuickDeck(template);
  const title={quick:'Convert a copy to Quick Deck',copy:'Duplicate profile',blank:'New profile',isite:'iSite CT example'}[kind];
  dialog(title,close=>{
    const name=shortText('New profile name',template.name,19,()=>{},{autofocus:true});
    const id=shortText('Profile ID',template.id,19,()=>{});
    return box('stack',
      kind==='quick' && hint('Uses each layer’s outer tap actions on a Quick Deck page. Center tiles, hold actions and the original profile stay intact.'),
      kind==='isite' && warn('Review local iSite bindings before use. Tap the center to switch layers. This example has no app detection.'),
      field('Profile name',name),field('Profile ID',id),hint('Use a unique lowercase ID with letters, numbers, dashes or underscores. The saved ID is permanent.'),
      button('Add to Draft',()=>{
        if (!PROFILE_ID.test(id.value) || ids(data).includes(id.value)) throw Error('Choose a valid, unused profile ID.');
        const next={...template,id:id.value,name:name.value.trim()};
        v.edit(title,d=>d.profiles.push(next));
        close();choose(v,next.id);
        v.ui.profileSection='tiles';
        if (kind==='quick') { Object.assign(v.ui,{scope:next.id,page:0,path:[],slot:0});v.go('trackpad'); }
        else v.render();
      },'primary')
    );
  });
}
function manage(v,p) {
  const w=v.ws,d=w.draft;
  const full=d.profiles.length>=Math.min(w.hello.caps.profiles ??16,16);
  const locked=d.locked && p.id===d.active;
  const reorder=(i,delta)=>v.edit('Profile order',next=>{
    next.profiles.splice(i+delta,0,...next.profiles.splice(i,1));
  });
  const remove=()=>v.edit('Deleted '+p.name,next=>{
    next.profiles=next.profiles.filter(q=>q.id!==p.id);
    if (next.active===p.id) {next.active=next.profiles[0].id;next.locked=false;}
  });
  const protects=['default_profile','hid_profile'].some(k=>d.config[k]===p.id);
  return [
    section(null,
      pair(h3('Selection'),tag(d.locked?'Locked · '+d.active:'Follow Mac')),
      row(button('Lock to '+p.name,()=>v.edit('Locked '+p.name,data=>{data.active=p.id;data.locked=true;}),'small',{disabled:locked}),
        button('Follow Mac',()=>v.edit('Follow Mac',data=>data.locked=false),'small',{disabled:!d.locked})),
      hint('Selection changes when you save. Follow Mac uses the standalone profile when there is no recent Mac context.')),
    details('Manage profiles',[
      row(button('New profile',()=>newProfile(v,p,'blank'),'',{disabled:full}),
        button('Duplicate',()=>newProfile(v,p,'copy'),'',{disabled:full}),
        button('Add iSite CT',()=>newProfile(v,p,'isite'),'',{disabled:full})),
      row(w.hello.caps.radial_trackpad && button('Convert a copy to Quick Deck',()=>newProfile(v,p,'quick'),'',{disabled:full})),
      row(button('Export profile',()=>exportProfile(v,p.id)),button('Import JSON',()=>openFiles(v))),
      h3('Profile order'),
      ...d.profiles.map((item,i)=>pair(button([String(i+1),item.name],()=>choose(v,item.id),'quiet',{'aria-pressed':item.id===p.id}),
        row(iconButton('Move '+item.name+' up','easy',()=>reorder(i,-1),{disabled:!i || w.rpc.legacy}),
          iconButton('Move '+item.name+' down','bury',()=>reorder(i,1),{disabled:i===d.profiles.length-1 || w.rpc.legacy})))),
      w.rpc.legacy?hint('Reorder and delete need the updated Bridge or Direct USB.'):
        protects?hint('Change the default and standalone selections in Device before deleting this profile.'):
        d.profiles.length>1?armed('Delete '+p.name,'Delete this profile?',remove):hint('Keep at least one profile.')
    ],false,d.profiles.length+' / 16')
  ];
}

function colorField(label,value,defaultValue,change) {
  return field(label,row(input(label,value||defaultValue,change,{type:'color'}),
    value && iconButton('Reset '+label,'close',()=>change(''))));
}
function tiles(v,p,update) {
  const u=v.ui,t=p.slots[u.layer]?.[u.tile] || {}, which=u.action;
  const edit=(key,value)=>update('Tile · '+(key==='l'?'label':key==='i'?'icon':key),q=>{
    const layer=q.slots[u.layer]??=[];
    const tile=layer[u.tile]??={};
    if (value) tile[key]=value;
    else delete tile[key];
  });
  const clear=()=>update('Cleared tile',q=>{ (q.slots[u.layer]??=[])[u.tile]={}; });
  const controls=box('selection',
    pair(h3(u.tile===8?'Center tile':'Tile '+(u.tile+1)),tag('Layer '+(u.layer+1))),
    row(field('Label',shortText('Tile label',t.l||'',13,val=>edit('l',val))),
      box('field',el('span',{},'Icon'),button([mark(t.i || 'tab_new'),t.i || 'Choose'],
        ()=>iconChooser(v,t.i||'',id=>edit('i',id)),'',{'aria-label':'Choose tile icon'}))),
    row(colorField('Icon color',t.c,p.accent,c=>edit('c',c)),colorField('Background',t.bg,'#0d1015',c=>edit('bg',c))),
    pair(segments('Tile action',{tap:'Tap',hold:'Hold'},which,key=>{u.action=key;v.render();}),
      Object.keys(t).length>0 && armed('Clear tile','Clear both actions?',clear,'small danger')),
    which==='hold' && !v.ws.draft.config.hold_ms && warn('Hold actions are disabled. Set a hold threshold in Trackpad.'),
    actionEditor(v,t[which],a=>edit(which,a)));
  return [controls,section('Profile layout',
    row(field('Outer tiles',select('Outer tiles',[4,6,8],p.tiles,n=>update('Tile count',q=>q.tiles=+n))),
      field('Layers',select('Layers',[1,2],p.layers,n=>update('Layer count',q=>q.layers=+n)))),
    hint('Hidden tiles stay in this Draft while you resize. Only visible tiles and the center are saved or exported.'),
    row(field('Name',shortText('Profile name',p.name,19,name=>update('Profile name',q=>q.name=name.trim()))),
      field('Accent',input('Profile accent',p.accent,color=>update('Accent',q=>q.accent=color),{type:'color'}))))];
}
function rules(p,update) {
  const labels={app:'App name',bundle:'Bundle ID',domain:'Page domain',title:'Window title'};
  const change=(key,value)=>update('Match rule',q=>{q.match??={};q.match[key]=value;});
  return section('Mac match rules',
    hint('The Bridge matches any term. Higher priority wins, then domain, title, bundle, app and profile order. Locked profiles bypass matching.'),
    field('Priority',number('Priority',p.match?.pri||0,-1000,1000,n=>change('pri',n))),
    Object.entries(TERMS).map(([key,limit])=>field(labels[key]+' · up to '+limit+' bytes per term',
      input(labels[key],p.match?.[key]?.join(', ')||'',s=>change(key,s.split(',').map(t=>t.trim()).filter(Boolean)),{placeholder:'Separate with commas'}))),
    hint('Up to six terms per field. Domain and title require extended Mac context. Avoid patient or report information.'));
}
export function profilesEditor(v) {
  const u=v.ui,w=v.ws,d=w.draft,p=d.profiles.find(q=>q.id===u.profile);
  if(u.layer>=p.layers)u.layer=0;
  if(u.tile>=p.tiles && u.tile!==8)u.tile=0;
  const update=(label,fn)=>v.edit(label,next=>fn(next.profiles.find(q=>q.id===p.id)));
  const type=u.profileSection;
  return {left:[
    box('preview-control',p.layers>1?segments('Layer',{0:'Layer 1',1:'Layer 2'},u.layer,l=>{u.layer=+l;v.render();}):tag('Layer 1')),
    profileFace(p,u.layer,u.tile,d.icons,i=>{u.tile=i;u.profileSection='tiles';v.render();}),
    box('preview-caption',strong(p.name),tag('ID · '+p.id),tag('Rev '+p.rev)),
    hint('Select a tile to edit it. A dot marks a hold action.'),
    w.hello.caps.radial_trackpad && button('Edit Trackpad overrides',()=>{
      Object.assign(u,{scope:p.id,page:-1,path:[],slot:0}); v.go('trackpad');
    },'quiet')
  ],right:[
    h2('Profiles',select('Edit profile',Object.fromEntries(d.profiles.map(q=>[q.id,q.name])),p.id,id=>choose(v,id))),
    hint('Editing a profile leaves the active profile unchanged. Open Manage profiles below to duplicate, export or reorder.'),
    ...reportKeys(p).map(hit=>warn(reportWarning(hit),' ',button('Inspect binding',()=>{
      if (hit.id) Object.assign(u,{profileSection:'inputs',input:hit.id});
      else Object.assign(u,{profileSection:'tiles',layer:hit.layer,tile:hit.tile,action:hit.action});
      v.render();
    },'small'))),
    pair(segments('Profile editor',{tiles:'Tiles',inputs:'Inputs',rules:'Match',icons:'Icons'},type,key=>{u.profileSection=key;v.render();}),
      button([mark('tab_new',15),'New'],()=>newProfile(v,p,'blank'),'small',{disabled:d.profiles.length>=16})),
    ...(type==='tiles'?tiles(v,p,update):[type==='inputs'?section('Profile overrides',inputEditor(v,p.id)):
      type==='rules'?rules(p,update):section(null,iconLibrary(v))]),
    ...manage(v,p)
  ]};
}
