import {base64, bytesOf, crc32, decode64} from './wire.mjs';
import {ICON_ID, PROFILE_ID, FEEL, cleanState, checkReferences} from './schema.mjs';
import {checkCapabilities, clone, configPatch, equal, ids, packIcon, sameSelection, sameState} from './documents.mjs';

const readAgain = 'Read the dial again before saving.';
const noMatch = () => Error('The dial changed elsewhere. ' + readAgain);
const identity = (hello,expected) => {
  if (hello.proto !== 2 || !hello.caps || !hello.mac || !hello.fw?.startsWith('mydial-'))
    throw Error('Expected a My Dial v2 device. Check the selected port.');
  if (expected && hello.mac !== expected) throw Error('The connected dial changed. Reconnect before continuing.');
};

export async function inspect(rpc, progress = () => {}, expected) {
  progress('Checking the dial');
  const hello = await rpc.call({cmd:'hello'});
  identity(hello, expected);
  const config = await rpc.config();
  if (config?.v !== 2) throw Error('Could not read v2 settings. Restart with the current Bridge or use Direct USB.');
  const list = await rpc.call({cmd:'prof_list'});
  if (!Array.isArray(list.profiles) || list.profiles.length > 16) throw Error('Unexpected profile list.');
  const profiles = [], icons = [];
  for (const item of list.profiles) {
    if (!PROFILE_ID.test(item.id)) throw Error('Invalid profile ID on dial.');
    progress(`Reading profile ${profiles.length + 1} of ${list.profiles.length}`);
    const p = await rpc.profile(item.id);
    if (p.id !== item.id || p.rev !== item.rev) throw noMatch();
    profiles.push(p);
  }
  const iconList = await rpc.call({cmd:'icon_list'});
  if (!Array.isArray(iconList.icons) || iconList.icons.length > 48) throw Error('Unexpected icon list.');
  for (const icon of iconList.icons) {
    if (!ICON_ID.test(icon.name)) throw Error('Invalid icon ID on dial.');
    progress(`Reading icon ${icons.length + 1} of ${iconList.icons.length}`);
    const bytes = await rpc.read('icon_get', {icon:icon.name});
    const item = packIcon(icon.name,bytes);
    if (icon.size !== item.size || icon.crc !== item.crc) throw noMatch();
    icons.push(item);
  }
  const raw = {config,profiles,icons,active:list.active,locked:list.locked};
  const data = cleanState(raw);
  if (!equal(data.config, config) || !equal(data.profiles,profiles))
    throw Error('The dial returned unrecognized settings. Editing stopped to preserve them.');
  hello.persistent = !!(hello.persistent && list.persistent && iconList.persistent);
  return {hello,data};
}

const EXPIRED = 'Use the updated Bridge or Direct USB for ';
function planChanges(base, next, legacy) {
  const before = ids(base), after = ids(next);
  const put = next.profiles.filter(p => !equal(base.profiles.find(q => q.id === p.id),p));
  const removed = before.filter(id => !after.includes(id));
  const added = after.filter(id => !before.includes(id));
  const reorder = !equal(after,[...before.filter(id => after.includes(id)),...added]);
  const removeIcons = base.icons.filter(i => !next.icons.some(v => v.name === i.name));
  const putIcons = next.icons.filter(i => !equal(i,base.icons.find(v => v.name === i.name)));
  if (legacy && (removed.length || removeIcons.length || reorder))
    throw Error(EXPIRED + 'deletes and profile ordering. No writes started.');
  if (legacy && bytesOf(next.config).length > 3000 && !equal(base.config,next.config))
    throw Error(EXPIRED + 'settings larger than 3000 bytes. No writes started.');
  // Never delete first to make space. The user can take a Snapshot and remove unused entries separately.
  if (before.length + added.length > 16 || new Set([...base.icons,...next.icons].map(i => i.name)).size > 48)
    throw Error('Insufficient staging space. Back up, remove unused profiles or icons, save, then restore.');
  return {put,removed,reorder,putIcons,removeIcons, after};
}

const content = ({rev,radial,quick_pages,...rest}) => rest;
async function storeProfile(rpc, old, p) {
  let reply;
  if (old && equal(content(old), content(p))) {
    reply = await rpc.call({cmd:'prof_put',pad_only:true,profile:p.id,rev:old.rev,
      radial:p.radial || '',quick_pages:p.quick_pages || ''});
  } else {
    if (old && !equal(await rpc.profile(old.id),old)) throw noMatch();
    reply = await rpc.upload('prof_put',bytesOf(p));
  }
  if (reply.profile !== p.id || reply.rev !== (old?.rev ?? 0) + 1)
    throw Error(`Missing or unexpected revision for ${p.name}.`);
  p.rev = reply.rev;
  if (!equal(await rpc.profile(p.id),p)) throw Error(`Readback mismatch in ${p.name}.`);
}

// Firmware operations commit independently. Check the plan before writing and the entire result afterwards.
export async function saveState(rpc, hello, base, draft, ram, progress = () => {}) {
  if (!hello.persistent) throw Error('Flash storage is unavailable. Export the Draft first.');
  const next = clone(cleanState(draft));
  for (const p of next.profiles) p.rev = base.profiles.find(q => q.id === p.id)?.rev ?? 1;
  checkCapabilities(next,base,hello.caps);
  checkReferences(next,base);
  const plan = planChanges(base,next,rpc.legacy);
  const current = await inspect(rpc, msg => progress('Preflight · ' + msg),hello.mac);
  if (!current.hello.persistent) throw Error('Flash storage is unavailable.');
  if (!sameState(current.data,{...base,config:ram})) throw noMatch();
  let operation = '';
  const step = text => { operation = text; progress(text); };
  try {
    for (const icon of plan.putIcons) {
      step('Saving icon ' + icon.name);
      await rpc.upload('icon_put',decode64(icon.data),{icon:icon.name});
      if (base64(await rpc.read('icon_get',{icon:icon.name})) !== icon.data) throw Error('Icon readback mismatch.');
    }
    for (const p of plan.put) {
      step('Saving profile ' + p.name);
      await storeProfile(rpc,base.profiles.find(old => old.id === p.id),p);
    }
    if (!equal(base.config,next.config) || !equal(ram,next.config)) {
      step('Saving settings to flash');
      await rpc.setConfig(configPatch(ram,next.config),true);
      if (!equal(await rpc.config(),next.config)) throw Error('Settings readback mismatch.');
    }
    if (!sameSelection(base,next)) {
      step('Updating profile lock');
      const selection = await rpc.call({cmd:'prof_select',lock:next.locked,...(next.locked && {profile:next.active})});
      if (!sameSelection(selection,next)) throw Error('Profile selection did not match.');
    }
    for (const id of plan.removed) {
      step('Deleting profile ' + id);
      await rpc.call({cmd:'prof_del',profile:id});
    }
    if (plan.reorder) {
      step('Updating profile order');
      await rpc.call({cmd:'prof_reorder',order:plan.after});
    }
    for (const icon of plan.removeIcons) {
      step('Deleting icon ' + icon.name);
      await rpc.call({cmd:'icon_del',icon:icon.name});
    }
    step('Verifying the complete dial');
    const after = await inspect(rpc, msg => progress('Verifying · ' + msg),hello.mac);
    if (!after.hello.persistent || !sameState(after.data,next)) throw Error('Full readback mismatch.');
    return after;
  } catch (cause) {
    const error = Error(`${operation} failed. ${cause.message} Some changes may be on the dial. Export the Draft and read the dial again.`,{cause});
    error.uncertain = true;
    throw error;
  }
}

export class Workspace {
  history = [];
  previewed = new Set();
  #live = Promise.resolve();
  constructor(rpc, {hello,data}, storage) {
    this.rpc = rpc;
    this.hello = hello;
    this.base = data;
    this.draft = clone(data);
    this.ram = clone(data.config);
    this.demo = rpc.transport.demo === true;
    this.storage = this.demo ? null : storage;
    this.key = 'my-dial:draft:v2:' + crc32(bytesOf(hello.mac)).toString(16);
  }
  get dirty() {
    try { return !sameState(this.base,cleanState(this.draft)); }
    catch { return true; }
  }
  get preview() { return !!this.attempted || !equal(this.ram,this.base.config); }
  recovery() {
    if (this.demo || (!this.dirty && !this.preview && !this.uncertain)) return;
    return {mac:this.hello.mac,base:this.base,draft:this.draft,ram:this.ram,attempted:this.attempted};
  }
  pending(previous) {
    try {
      const item = previous?.mac === this.hello.mac ? previous : JSON.parse(this.storage?.getItem(this.key) ?? 'null');
      if (!item || item.mac !== this.hello.mac) return;
      const base = cleanState(item.base);
      const draft = clone(item.draft);
      cleanState(draft);
      const unchanged = sameState(base,this.base);
      const replayed = [item.ram,item.attempted].some(config=>config &&
        sameState({...base,config},this.base) &&
        Object.keys(configPatch(base.config,config)).every(k => FEEL.includes(k)));
      const applied = sameState(cleanState(draft),this.base);
      if (applied && unchanged) { this.storage?.removeItem(this.key); return; }
      return {base,draft,valid:unchanged || replayed,preview:replayed && !unchanged};
    } catch { this.storageBlocked = true; }
  }
  resume(item) {
    if (!item.valid) throw noMatch();
    if (item.preview) {
      this.base = item.base;
      this.draft = clone(item.base);
      this.previewed = new Set(Object.keys(configPatch(this.base.config,this.ram)));
    }
    this.edit('Restored Draft',data => Object.assign(data,item.draft));
  }
  remember() {
    if (!this.storage) return;
    try {
      const data = this.recovery();
      if (data) this.storage.setItem(this.key, JSON.stringify(data));
      else this.storage.removeItem(this.key);
      this.storageBlocked = false;
    } catch { this.storageBlocked = true; }
  }
  edit(label,mutate,group) {
    if (this.saving) throw Error('Wait for verification to finish.');
    const data = clone(this.draft);
    mutate(data);
    cleanState(data);
    if (equal(data,this.draft)) return false;
    const previous = this.history.at(-1);
    if (!group || previous?.group !== group || Date.now() - previous.time > 850) {
      this.history.push({label,group,time:Date.now(),data:this.draft});
      if (this.history.length > 30) this.history.shift();
    }
    this.draft = data;
    this.remember();
    return true;
  }
  undo() {
    if (this.saving) return;
    const entry = this.history.pop();
    if (entry) { this.draft = entry.data; this.remember(); }
    return entry;
  }
  async discard() {
    if (this.saving) throw Error('Save in progress.');
    await this.revertPreview();
    this.history = [];
    this.draft = clone(this.base);
    this.remember();
  }
  tune(fields) {
    if (this.uncertain || this.saving) return Promise.reject(Error(readAgain));
    const values = {};
    for (const k of fields) {
      if (!FEEL.includes(k) || !Object.hasOwn(this.base.config,k)) throw Error('Only feel sliders can run in Live tuning.');
      values[k] = this.draft.config[k];
    }
    // Undo must include any queued slider, even before its write has been acknowledged.
    for (const k of fields) this.previewed.add(k);
    return this.#queue(values);
  }
  async revertPreview() {
    await this.#live;
    if (this.uncertain) throw Error(readAgain);
    if (this.preview) await this.#queue(Object.fromEntries([...this.previewed].map(k => [k,this.base.config[k]])));
    this.previewed.clear();
  }
  #queue(values) {
    const run = async () => {
      if (this.uncertain) throw Error(readAgain);
      const patch = configPatch(this.ram,values);
      if (!Object.keys(patch).length) return;
      const info = await this.rpc.call({cmd:'hello'});
      identity(info,this.hello.mac);
      if (!equal(await this.rpc.config(),this.ram)) throw noMatch();
      try {
        this.attempted = {...this.ram,...patch};
        this.remember();
        await this.rpc.setConfig(patch,false);
        if (!equal(await this.rpc.config(),this.attempted)) throw Error('RAM readback mismatch.');
        this.ram = this.attempted;
        this.attempted = null;
        this.remember();
      } catch (err) {
        this.uncertain = true;
        this.remember();
        throw Error(`Live tuning was interrupted. ${err.message} ${readAgain}`);
      }
    };
    const done = this.#live.then(run);
    this.#live = done.catch(() => {});
    return done;
  }
  async save(progress) {
    if (this.saving) throw Error('Save in progress.');
    this.saving = true;
    try {
      await this.#live;
      if (this.uncertain) throw Error(readAgain);
      const result = await saveState(this.rpc,this.hello,this.base,this.draft,this.ram,progress);
      this.hello = result.hello;
      this.base = result.data;
      this.ram = clone(this.base.config);
      this.draft = clone(this.base);
      this.previewed.clear();
      this.history = [];
      this.remember();
    } catch (e) {
      if (e.uncertain) { this.uncertain = true; this.remember(); }
      throw e;
    } finally { this.saving = false; }
  }
}
