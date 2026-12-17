import {el, box, row, strong, hint, h3, button, armed, dialog, download, field, select, shortText, warn} from './ui.mjs';
import {createSnapshot, parseFile, profileFile, restoreAll, restoreProfile, checkCapabilities, packIcon} from './documents.mjs';
import {mark} from './icons.mjs';
import {checkReferences} from './schema.mjs';

export function exportSnapshot(v,draft=false) {
  const w = v.ws, data = draft ? w.draft : w.base;
  const type = draft ? 'draft' : 'snapshot';
  const suffix = new Date().toISOString().slice(0,19).replaceAll(':','-');
  download(`my-dial-${w.demo?'demo-':''}${type}-${suffix}.json`,createSnapshot(data,type));
}
export function exportProfile(v,id) {
  download(id+'.json',profileFile(v.ws.draft,id));
}
function applyFile(v,doc,close) {
  const w = v.ws;
  const wrap = box('stack');
  const status = el('div',{role:'alert',className:'error'});
  const apply = (label,fn,tab) => {
    try {
      v.edit(label, d => {
        fn(d);
        checkCapabilities(d,w.base,w.hello.caps);
        checkReferences(d,w.base);
      });
      close();
      v.go(tab);
      if (w.dirty) v.review();
    } catch (e) { status.textContent = e.message; }
  };
  if (doc.kind === 'settings') {
    wrap.append(strong('Settings import'),hint('Only recognized settings will change. Profiles, icons and selection stay in place.'),
      button('Stage settings',()=>apply('Imported settings',d=>d.config=doc.config,'device'),'primary'));
    if (doc.skipped.length) wrap.append(warn('Skipped fields · ' + doc.skipped.join(', ')));
  } else {
    wrap.append(hint(`${doc.profiles.length} profiles · ${doc.icons.length} custom icons. Restores are staged for review.`));
    if (doc.kind !== 'profile') {
      wrap.append(armed('Restore entire '+(doc.kind==='draft'?'Draft':'Snapshot'),'Replace the entire Draft?',
        ()=>apply('Restored Snapshot',d=>Object.assign(d,restoreAll(doc,w.base,w.hello.caps)),'device')));
      wrap.append(hint('Replaces all settings, profiles, icons and profile selection in the Draft, including any unsaved edits.'));
    }
    let source = doc.profiles[0].id;
    const target = shortText('Destination ID',source,19,() => {});
    const action = box('stack');
    const refresh = () => {
      const id = target.value, old = w.draft.profiles.find(p=>p.id === id);
      const handle = () => apply('Restored profile ' + id,d=>{
        restoreProfile(d,doc,source,id);
        v.ui.profile = id;
      },'profiles');
      action.replaceChildren(old ? armed('Replace '+old.name,'Replace this profile?',handle) : button('Add to Draft',handle,'primary'),
        hint(old?'Type a new destination ID to keep both copies.':'Imports this profile and only the custom icons it uses.'));
    };
    target.addEventListener('input',refresh);
    refresh();
    wrap.append(h3('Restore one profile'),row(field('Source profile', select('Source profile',
      Object.fromEntries(doc.profiles.map(p=>[p.id,p.name+' · '+p.id])),source,id=>{
        source = target.value = id;
        refresh();
      })),field('Destination ID',target)),action);
  }
  wrap.append(status);
  return wrap;
}
export function openFiles(v) {
  const w = v.ws;
  dialog('Snapshots & files',close=>{
    const form = box('stack');
    const issue = el('p',{className:'error',role:'alert'});
    const upload = el('input',{type:'file',multiple:true,accept:'.json,.a8,application/json','aria-label':'Import file',onchange:async ()=>{
      const files = [...upload.files];
      const file = files.find(f=>f.name.toLowerCase().endsWith('.json'));
      if (files.length && !file) { issue.textContent = 'Include one JSON file with any A8 masks.';return; }
      if (!file) return;
      try {
        if (file.size > 5*1024*1024) throw Error('The file exceeds 5 MiB.');
        const doc = parseFile(await file.text(),w.draft,w.hello.caps);
        if (files.length > 1) {
          if (files.length>49 || doc.kind!=='profile' || doc.icons.length) throw Error('Choose a legacy library or profile and up to 48 A8 masks.');
          for (const f of files.filter(f=>f!==file)) {
            if (!f.name.endsWith('.a8') || f.size!==784) throw Error('Additional files must be 784-byte .a8 masks.');
            doc.icons.push(packIcon(f.name.slice(0,-3),new Uint8Array(await f.arrayBuffer())));
          }
        }
        form.replaceChildren(applyFile(v,doc,close));
      } catch (e) { issue.textContent = e.message; upload.value = ''; }
    }});
    form.append(hint(w.demo?'Demo files reflect the simulation. Connect before backing up your dial.':
      'A Snapshot includes settings, profile order, selection and all custom icons from the last verified read. It excludes unsaved edits, pairing secrets and workstation context.'),
      button([mark('save'),'Export '+(w.demo?'demo ':'')+'Snapshot'],()=>exportSnapshot(v),'primary'),
      w.dirty ? button('Export Draft instead',()=>exportSnapshot(v,true)) :
        hint(`${w.base.profiles.length} profiles · ${w.base.icons.length} custom icons`),
      h3('Import JSON'),hint('Select a Snapshot, Draft, profile or earlier tuning export. For an old Mac library, select profiles.json and any .a8 masks together.'),upload,issue);
    return form;
  });
}
