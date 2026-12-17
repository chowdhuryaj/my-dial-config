import {Bridge, DirectUSB, RPC} from './wire.mjs';
import {FakeDial} from './fake.mjs';
import {inspect, Workspace} from './device.mjs';
import {MODES} from './controls.mjs';
import {differences, equal, createSnapshot, sameSelection} from './documents.mjs';
import {cleanState, FEEL} from './schema.mjs';
import {shortcutWarnings,reportKeys,reportWarning} from './reading.mjs';
import {mark} from './icons.mjs';
import {$, el, box, row, pair, button, iconButton, armed, hint, h2, strong, notice, dialog, tag, warn,
  titleCase, download} from './ui.mjs';
import {openFiles, exportSnapshot} from './files.mjs';
import {radsEditor,canRads} from './rads.mjs';
import {trackpadEditor,deviceEditor} from './settings.mjs';
import {profilesEditor} from './profiles.mjs';
import {diagnostics,learn} from './diagnostics.mjs';

const tabs = {trackpad:['Trackpad',trackpadEditor],profiles:['Profiles',profilesEditor],rads:['Rads',radsEditor],
  device:['Device',deviceEditor],diag:['Test & Diag',diagnostics],learn:['Learn',learn]};
const native = window.webkit?.messageHandlers?.dial;
// The Pages release is a static Web Serial client, even if served locally for a test.
const pages = document.documentElement.hasAttribute('data-pages');
const atBridge = !pages && (!!native || (['localhost','127.0.0.1'].includes(location.hostname) && location.protocol === 'http:'));
const bridgeURL = native ? document.baseURI.replace(/\/$/,'') : '';
const v = {ws:null, ui:{}, busy:false, run, edit, render, go, review, switchMode, live, toggleLive, reload, connect,
  pages, problem:'', checks:new Set(), results:new Set()};
let reviewing = false, liveTimer, dirtyKeys = new Set(), liveOn = false, previewError = '';
let movingFocus = false, pendingRefresh = false;
// A text field commits on blur, between pointerdown and click. Replacing its neighbors
// there loses the click (or Tab destination). Wait until the browser finishes focus transfer.
const editable = '#editor input:is([type=text],[type=number])';
function finishTransfer() {
  movingFocus = false;
  if (pendingRefresh && !v.busy) {
    const active = document.activeElement;
    if (active?.matches('#editor select, #editor input[type=color], #editor input[type=range]')) {
      active.addEventListener('blur',()=>setTimeout(finishTransfer,0),{once:true});
      return;
    }
    render();
  }
}
window.addEventListener('pointerdown',e=>{
  movingFocus = document.activeElement?.matches(editable) && e.target !== document.activeElement;
},true);
window.addEventListener('pointerup',()=>{
  movingFocus = false;
  if (pendingRefresh) setTimeout(finishTransfer,0);
},true);
window.addEventListener('pointercancel',finishTransfer);
window.addEventListener('click',finishTransfer);
window.addEventListener('keydown',e=>{
  if (e.key==='Tab' && e.target.matches(editable)) {
    movingFocus = true;
    setTimeout(finishTransfer,0);
  }
},true);
window.addEventListener('input',e=>{
  if (!e.target.matches(editable) || v.busy || v.ws.lost || v.ws.uncertain || !v.ws.hello.persistent) return;
  // Clicking Review commits the field first, even if it was the only edit.
  $('connection').querySelector('.primary')?.classList.remove('primary');
  const action = $('actions').querySelector('.review');
  action.disabled=false;
  action.classList.add('primary');
});
window.addEventListener('focusout',e=>{
  if (e.target.matches(editable)) setTimeout(()=>{
    if (!movingFocus && !v.busy && !v.ws.dirty) renderActions();
  },0);
});
const state = tab => ({tab,profile:'',layer:0,tile:0,scope:'',page:-1,path:[],slot:0,pacs:false,radsKey:'dictate',
  profileSection:'tiles', action:'tap', input:'knob', inputDirection:'cw', live:false});
// Project sites on the same GitHub account share an origin. Limit recovery there to the tab.
const readStorage = () => { try { return pages ? window.sessionStorage : window.localStorage; } catch { return null; } };
const currentTab = () => location.hash.slice(1).toLowerCase();
const safeTab = k => Object.hasOwn(tabs,k) ? k : 'rads';

function setProgress(text) {
  $('progress').hidden = !text;
  $('progress').textContent = text;
}
function issue(error) {
  const text = error?.message || String(error);
  if (document.querySelector('dialog[open]')) {
    const d = [...document.querySelectorAll('dialog[open]')].at(-1);
    d.querySelector('.dialog-error')?.remove();
    d.append(el('p',{className:'error dialog-error',role:'alert'},text));
    return;
  }
  notice(text,'error');
}
window.addEventListener('error',e=>{ if (e.error) issue(e.error); });
window.addEventListener('unhandledrejection',e=>issue(e.reason));
async function run(label,fn) {
  if (v.busy) return;
  v.busy = true;
  v.problem = '';
  setProgress(label);
  const blocked = ['connection','actions','tabs','review','editor','notices','footer'].map($);
  blocked.forEach(n=>n.inert=true);
  try { return await fn(setProgress); }
  catch (error) {
    if (error.name !== 'NotFoundError') {
      v.problem = error.message || String(error);
      issue(error);
    }
  } finally {
    v.busy = false;
    blocked.forEach(n=>n.inert=false);
    setProgress('');
    if (v.ws) render();
  }
}
function cancelLive() {
  clearTimeout(liveTimer);
  dirtyKeys.clear();
}
async function toggleLive(enabled) {
  const w = v.ws;
  cancelLive();
  liveOn = v.ui.live = enabled;
  if (!enabled) {
    await run('Restoring the previous feel',()=>w.revertPreview());
  } else render();
}
function live(k) {
  if (!liveOn || v.ws.uncertain || !FEEL.includes(k)) return;
  dirtyKeys.add(k);
  clearTimeout(liveTimer);
  liveTimer = setTimeout(async()=>{
    const w = v.ws, keys = [...dirtyKeys];
    dirtyKeys.clear();
    try { await w.tune(keys); previewError = ''; }
    catch (e) { previewError=e.message; v.ui.live=liveOn=false; }
    if (w === v.ws) { renderNotices(); renderActions(); }
  },220);
}
function edit(label,fn,{group,partial=false,quiet=false}={}) {
  const w = v.ws;
  if (v.busy) return;
  if (!w.edit(label,fn,group)) return false;
  v.problem = '';
  if (reviewing) {
    reviewing = false;
    $('review').hidden = true;
  }
  if (partial) { renderActions(); renderNotices(); }
  else render();
  if (!quiet) notice(label + ' · staged','',undo);
  return true;
}
function undo() {
  if (v.busy) return;
  const w = v.ws;
  const queued = [...dirtyKeys];
  cancelLive();
  const result = w.undo();
  if (!result) return;
  reviewing = false;
  $('messages').querySelector('.undo')?.remove();
  if (liveOn && !w.uncertain) {
    const keys = [...new Set([...w.previewed,...queued])];
    if (keys.length) run('Restoring feel',()=>w.tune(keys));
  }
  render();
  notice('Undid '+result.label);
}
function discard() {
  cancelLive();
  run('Discarding Draft',async()=>{
    await v.ws.discard();
    reviewing = false;
    $('messages').replaceChildren();
    notice('Draft discarded');
  });
}
function pushMenu() {
  const w = v.ws;
  native?.postMessage({kind:'state',connected:!w.demo&&!w.lost,mode:w.hello.mode,
    modes:MODES.filter((m,i)=>w.base.config.modes & (1<<i)),
    profiles:w.base.profiles.map(({name,id})=>({name,id})),active:w.base.active,locked:w.base.locked,
    dirty:w.dirty,live:w.preview,saving:!!w.saving});
}
function renderActions() {
  const w = v.ws;
  const dirty = w.dirty, demo = w.demo;
  const status = w.lost ? 'Disconnected' : demo ? 'Demo' : w.rpc.name;
  const connectLabel = !demo ? status : atBridge ? 'Connect' : 'Connect USB';
  const canSave = dirty && !w.lost && !w.uncertain && w.hello.persistent;
  $('connection').replaceChildren(
    demo ? el('span',{className:'status warn'},status) : nullNode(),
    button([demo ? mark('usb',16) : el('span',{className:'status '+(w.lost ? 'error':'ok')}),connectLabel,mark('bury',14)],
      connectionDialog,demo && !canSave ? 'small primary' : 'small',{'aria-label':connectLabel+' · connection options'}),
    !demo ? button([titleCase(w.hello.mode),mark('bury',14)],modeDialog,'small',
      {'aria-label':'Switch mode · '+w.hello.mode,disabled:w.lost}) : nullNode()
  );
  const changes = dirty ? differences(w.base,cleanState(w.draft)).length : 0;
  const saveLabel = demo ? 'Save demo' : 'Save to flash';
  $('actions').replaceChildren(
    dirty ? tag(`Draft · ${changes}`,'warn') :
      el('span',{className:'wideLabel tag'},demo ? 'Simulation only' : w.lost ? 'Last read' : w.uncertain ? 'Read again' : 'Up to date'),
    button([mark('undo'),'Undo'],undo,'small',{disabled:!w.history.length,title:'Undo last edit'}),
    button([mark('save'),'Files'],()=>openFiles(v),'small',{title:'Snapshots and files'}),
    button(reviewing ? saveLabel : 'Review & save',reviewing ? save : review,canSave ? 'review primary' : 'review',{
      disabled:!canSave,title:'Review changes · ⌘S / Ctrl+S'})
  );
  pushMenu();
}
function nullNode() { return document.createTextNode(''); }
function renderNotices() {
  const w = v.ws, nodes = [];
  if (v.problem) nodes.push(box('message error',mark('hard'),box('',v.problem),
    iconButton('Dismiss error','close',()=>{ v.problem='';renderNotices(); })));
  if (w.uncertain || w.lost) nodes.push(warn(
    w.lost ? 'Connection lost. Changes are still in this editor.' : 'The last operation could not be verified. Some changes may have reached the dial.',
    row(button('Export Draft',()=>exportSnapshot(v,true),'small'),
      button(w.lost ? 'Reconnect' : 'Read again',w.lost ? connectionDialog : reload,'small'))));
  else if (!w.hello.persistent) nodes.push(warn('Storage is unavailable. Export the Draft to keep these edits.'));
  if (w.rpc.legacy) nodes.push(box('message',mark('info'),box('',
    'Older Bridge connected. Use Direct USB or the updated Bridge for reordering, deletes, large settings and receiver status.')));
  if (w.storageBlocked || (!w.demo && !w.storage)) nodes.push(warn('Local recovery is unavailable. Export your Draft before closing.'));
  else if (pages && !w.demo && w.dirty) nodes.push(hint('This Draft stays in this tab. Save or export it before closing.'));
  if (previewError) nodes.push(warn(previewError));
  else if (w.preview) nodes.push(box('message',mark('device'),box('','Live tuning is in dial RAM. Save to keep it, or turn Live tuning off to revert.')));
  $('notices').replaceChildren(...nodes);
}
function render() {
  if (!v.ws) return;
  if (movingFocus) { pendingRefresh = true; return; }
  pendingRefresh = false;
  const u = v.ui, w = v.ws;
  if (!w.draft.profiles.some(p=>p.id===u.profile)) u.profile=w.draft.active;
  if (u.scope && !w.draft.profiles.some(p=>p.id===u.scope)) u.scope='';
  const focus = document.activeElement;
  const key = focus?.getAttribute('data-key') || focus?.getAttribute('aria-label');
  const sameTab = $('editor').dataset.tab === u.tab;
  const sameFace = $('editor').dataset.face === String(u.pacs);
  const opened = new Map([...$('inspector').querySelectorAll('details')].map(n=>[n.dataset.group,n.open]));
  $('editor').dataset.tab = u.tab;
  $('editor').dataset.face = String(u.pacs);
  $('tabs').replaceChildren(...Object.entries(tabs).map(([name,[label]])=>button([mark(name,17),label],()=>go(name),'',
    {'data-key':'tab-'+name,'aria-current':name===u.tab?'page':null})));
  renderActions();
  renderNotices();
  const {left,right} = tabs[u.tab][1](v);
  $('preview').replaceChildren(...left.filter(Boolean));
  $('inspector').replaceChildren(...right.filter(Boolean));
  if (sameTab && (u.tab!=='learn' || sameFace)) for (const group of $('inspector').querySelectorAll('details')) {
    if (opened.has(group.dataset.group)) group.open = opened.get(group.dataset.group);
  }
  $('footer').replaceChildren(pair(el('span',{},w.demo ? 'Demo · edits stay in this tab' :
    `${w.hello.fw} · ${w.hello.batt ?? '–'}% battery · ${w.lost?'Disconnected':w.hello.linked?'Linked':'Link down'}`),
    row(w.demo ? null : button('Read dial',reload,'quiet'),button('Snapshots & files',()=>openFiles(v),'quiet'))));
  if (reviewing && w.dirty) renderReview();
  else { reviewing = false; $('review').hidden = true; $('review').replaceChildren(); }
  if (sameTab && key) {
    const next = document.querySelector(`[data-key="${CSS.escape(key)}"],[aria-label="${CSS.escape(key)}"]`);
    next?.focus({preventScroll:true});
  }
}
function go(tab) {
  if (v.busy) return;
  reviewing = false;
  v.ui.tab = safeTab(tab);
  if (!native) {
    try { history.replaceState(null,'','#'+v.ui.tab); } catch {}
  }
  render();
  window.scrollTo(0,0);
  $('tabs').querySelector('[aria-current]')?.scrollIntoView({inline:'nearest',block:'nearest'});
}
function renderReview() {
  const w = v.ws, next=cleanState(w.draft);
  const rows = differences(w.base,next), d=$('review');
  const warnings = next.config.rads && !equal(next.config.rads,w.base.config.rads) ?
    shortcutWarnings(next.config.rads,next.config.knob_dir) : [];
  const enteringWindows = next.config.host_os==='win' && w.base.config.host_os!=='win';
  if (enteringWindows || !equal(next.config.defaults,w.base.config.defaults))
    warnings.push(...reportKeys(null,next.config.defaults).map(reportWarning));
  for (const p of next.profiles) {
    const old = w.base.profiles.find(q=>q.id===p.id);
    if (enteringWindows || !equal(old,p) || next.locked && next.active===p.id && !sameSelection(w.base,next))
      warnings.push(...reportKeys(p).map(reportWarning));
  }
  const label = w.demo ? 'Save demo' : 'Save to flash';
  const close = ()=>{reviewing=false;render();};
  d.hidden=false;
  d.tabIndex=-1;
  d.replaceChildren(h2(`Review ${rows.length} change${rows.length===1?'':'s'}`,iconButton('Close review','close',close)),
    hint(w.demo ? 'Simulation only. Saving changes this demo until the page closes or you connect.' :
      'Keep the dial connected. Each item saves separately. Readback checks the final result.'),
    box('diff',box('',strong('Setting'),strong('Before'),strong('Draft')),rows.map(item=>
      box('',el('span',{},item.name),el('span',{className:'old'},item.from),el('span',{className:'new'},item.to)))),
    warnings.length ? warn(warnings.map(s=>el('p',{},s))) : nullNode(),
    pair(row(button('Keep editing',close),armed('Discard','Discard all?',discard)),
      row(button('Export backup',()=>exportSnapshot(v)),button(label,save,'primary',{disabled:w.uncertain||w.lost||!w.hello.persistent}))));
}
function review() {
  if (v.busy || !v.ws.dirty) return;
  reviewing = true;
  render();
  $('review').focus({preventScroll:true});
  $('review').scrollIntoView({block:'start'});
}
function save() {
  if (!reviewing) return review();
  const w = v.ws;
  if (w.uncertain || w.lost || !w.dirty) return;
  cancelLive();
  run('Checking for external changes',async progress=>{
    const pending = w.save(progress);
    pushMenu();
    await pending;
    reviewing = false;
    v.checks.clear();
    v.results.clear();
    $('messages').replaceChildren();
    notice(w.demo ? 'Demo saved and verified. No device was changed.' : 'Saved to flash and verified by readback.','ok');
  });
}
function recover(w,previous) {
  const item = w.pending(previous);
  if (!item) return;
  const modal = dialog('Previous Draft',(close,d)=>{
    d.addEventListener('cancel',e=>e.preventDefault());
    const forget = () => {
      if (item.preview) {
        w.resume(item);
        close();
        discard();
      } else {
        w.remember();
        close();
        render();
      }
    };
    return box('stack',hint(item.valid?'A Draft for this dial is stored here. Restore it to review the changes.':
      'The dial has changed. Export this earlier Draft to inspect or selectively restore it later.'),
      item.preview && warn('The dial matches a previous RAM preview. Restoring the Draft lets you save or revert those values.'),
      item.valid && button('Restore Draft',()=>{
        w.resume(item);
        liveOn = v.ui.live = item.preview;
        close();
        render();
      },'primary'),
      button('Export earlier Draft',()=>download('my-dial-earlier.json',createSnapshot(item.draft,'draft'))),
      armed(item.preview?'Discard and revert tuning':'Forget Draft','Discard this copy?',forget));
  });
  modal.querySelector('[aria-label="Close"]').remove();
  modal.querySelector('button')?.focus();
}
async function install(rpc,progress) {
  const info = await inspect(rpc,progress);
  const old = v.ws;
  const w = new Workspace(rpc,info,rpc.transport.demo ? null : readStorage());
  v.ws = w;
  if (old && old.rpc !== rpc) await old.rpc.close().catch(()=>{});
  const tab = old?.demo && !w.demo ? v.ui.tab : safeTab(currentTab());
  v.ui = state(tab === 'rads' && !canRads(w) ? 'trackpad' : tab);
  v.ui.profile = w.draft.active;
  v.results.clear();v.checks.clear();
  liveOn = reviewing = false;
  previewError = '';
  $('messages').replaceChildren();
  rpc.transport.onLost = ()=>{
    if (w !== v.ws) return;
    cancelLive();
    w.lost = true;
    v.ui.live = liveOn = false;
    v.results.clear();
    v.checks.clear();
    w.remember();
    render();
  };
  render();
  recover(w,old?.recovery());
}
function connect(kind = 'usb') {
  cancelLive();
  return run('Connecting',async progress=>{
    // Call requestPort synchronously from the user's gesture.
    const transport = kind === 'demo' ? new FakeDial() : kind === 'bridge' ?
      await new Bridge(bridgeURL).open() : await DirectUSB.choose(kind==='wired');
    const rpc = new RPC(transport);
    try {
      if (v.ws && !v.ws.lost && !v.ws.uncertain) await v.ws.revertPreview();
      await install(rpc,progress);
    } catch (e) { await rpc.close();throw e; }
  });
}
function connectionDialog() {
  const w = v.ws;
  dialog(w.demo ? 'Connect My Dial' : 'Connection',close=>{
    function choice(label,kind,risk=false) {
      const fn = () => { close();connect(kind); };
      if (risk || w.dirty && w.demo) return armed(label,risk?'Open wired port?':'Leave demo edits?',fn,'');
      return button(label,fn,kind==='usb' && !atBridge || kind==='bridge'?'primary':'');
    }
    return box('stack',
      w.dirty && (w.demo ? warn('Export your Demo Draft first to keep it. Connecting loads the physical dial.') :
        hint(pages ? 'Export your Draft before closing this tab.' :
          'Your Draft stays local to this device. Export it first if local storage is unavailable.')),
      !w.demo && !w.lost && button('Read this dial again',()=>{ close();reload(); }),
      atBridge && choice([mark('reload'),'Connect Mac Bridge'],'bridge'),
      !native && navigator.serial && choice([mark('usb'),'Choose S3 receiver'],'usb'),
      !native && hint(navigator.serial ? 'Use the S3-GEEK receiver. Close other serial clients first. Select only the port you recognize.' :
        'Direct USB needs desktop Chrome or Edge with serial access enabled. You can keep using Demo.'),
      pages && hint('Use an approved computer. This page connects directly to the dial. Draft recovery lasts for this tab only.'),
      !native && navigator.serial && el('details',{},el('summary',{},'Wired P4 connection',mark('bury',15)),
        box('stack',warn('Opening the CH343P port can restart the dial. Use only a known P4 connection.'),
          choice('Connect directly to P4','wired',true))),
      !w.demo && choice('Disconnect and use Demo','demo'),
      w.demo && button('Stay in Demo',close,'quiet'));
  });
}
function reload() {
  const w = v.ws;
  if (w.lost) return connectionDialog();
  cancelLive();
  return run('Reading dial',async progress=>{
    if (!w.uncertain) await w.revertPreview();
    await install(w.rpc,progress);
  });
}
function switchMode(mode) {
  run('Switching mode',async()=>{
    const w = v.ws;
    if (w.lost) throw Error('Reconnect your dial.');
    const check = await w.rpc.call({cmd:'hello'});
    if (check.mac !== w.hello.mac) throw Error('Connected dial changed. Reconnect.');
    const result = await w.rpc.call({cmd:'mode',m:mode});
    if (result.mode !== mode) throw Error('Switch was not confirmed.');
    w.hello.mode=mode;
    notice((w.demo?'Simulated mode · ':'Mode · ')+titleCase(mode),'ok');
  });
}
function modeDialog() {
  const w = v.ws;
  dialog('Switch dial mode',close=>box('stack',hint('This changes the dial immediately. Opening an editor tab only changes the preview.'),
    box('choices',MODES.map((mode,i)=>button(titleCase(mode),()=>{close();switchMode(mode);},'',
      {'aria-pressed':mode===w.hello.mode,disabled:!(w.base.config.modes & (1<<i)) || w.lost})))));
}
if (native) {
  window.dialMenu = (action,value)=>{
    const w = v.ws;
    if (!w || v.busy || w.demo || w.lost) return;
    if (action === 'mode' && MODES.includes(value)) switchMode(value);
    if (action === 'profile') run('Updating active profile',async()=>{
      if (w.dirty) throw Error('Save or discard the Draft before changing the active profile.');
      if (value !== '' && !w.base.profiles.some(p=>p.id===value)) throw Error('Read the profile list again.');
      if ((await w.rpc.call({cmd:'hello'})).mac !== w.hello.mac) throw Error('Dial changed. Reconnect.');
      const target = {active:value,locked:!!value};
      await w.rpc.call({cmd:'prof_select',...(value?{profile:value}:{}),lock:!!value});
      const list=await w.rpc.call({cmd:'prof_list'});
      if (!sameSelection(list,target)) throw Error('Profile change was not confirmed.');
      for (const o of [w.base,w.draft]) { o.active=list.active;o.locked=list.locked; }
      v.ui.profile=list.active;
    });
  };
  window.dialReconnect = ()=>{ if (!v.busy && (v.ws?.lost || v.ws?.demo && !v.ws.dirty)) connect('bridge'); };
  window.dialSave = ()=>{
    if (v.busy || document.querySelector('dialog[open]')) return;
    document.activeElement?.blur();
    reviewing ? save() : review();
  };
}
window.addEventListener('keydown',e=>{
  if (e.defaultPrevented || !v.ws || document.querySelector('dialog[open]') || v.busy) return;
  if (e.key==='Escape' && reviewing) { reviewing=false;render();return; }
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  if (e.code==='KeyS') {
    e.preventDefault();
    if (e.repeat) return;
    document.activeElement?.blur();
    if (reviewing) save(); else review();
  } else if (e.code==='KeyZ' && !e.target.closest('input,textarea,[contenteditable]')) {
    e.preventDefault();undo();
  }
});
document.querySelector('.skip').addEventListener('click',e=>{
  e.preventDefault();
  $('inspector').focus();
  $('inspector').scrollIntoView({block:'start'});
});
window.addEventListener('hashchange',()=>{ if (v.ws && Object.hasOwn(tabs,currentTab())) go(currentTab()); });
window.addEventListener('beforeunload',e=>{
  if (!native && v.ws && (v.ws.saving || v.ws.preview || (!v.ws.demo && v.ws.dirty && (pages || !v.ws.storage || v.ws.storageBlocked)))) {
    e.preventDefault(); e.returnValue = '';
  }
});
const header = document.querySelector('header');
new ResizeObserver(()=>{
  document.documentElement.style.setProperty('--sticky',(getComputedStyle(header).position==='sticky' ? header.offsetHeight : 0)+'px');
}).observe(header);
await connect('demo');
if (atBridge && new URLSearchParams(location.search).get('demo') !== '1') await connect('bridge');
