// In-memory v2 endpoint. Shares the codec and validators, never touches USB, fetch or browser storage.
import {base64, bytesOf, crc32, decode64, parseBytes} from './wire.mjs';
import {MODES} from './controls.mjs';
import {config,profile,cleanState} from './schema.mjs';
import {clone,equal,packIcon,ids} from './documents.mjs';
import {factoryConfig,starterProfiles} from './starters.mjs';

export const demoCaps = {
  fixed_trackpad:true, radial_trackpad:true, trackpad_rim:true, ring_fling:true, pad_touch_knob:true,
  game_wasd:true, rads:true, line:4096, profiles:16, layers:2, tiles:[4,6,8], macro_steps:8, match_terms:6,
  modes:MODES, imu:true, auto_rotate:false, haptics:true
};
const ok = result => ({ok:true,...result});
const fail = error => ({ok:false,error});
const require = (v,err) => { if (!v) throw Error(err); };

function chunk(msg, bytes) {
  const off = msg.off || 0, len = Math.min(msg.len || 2400,2400);
  if (off < 0 || off >= bytes.length || len < 1) return fail('bad offset');
  const end = Math.min(bytes.length,off+len);
  return ok({off,total:bytes.length,crc:crc32(bytes),data:base64(bytes.subarray(off,end)),...(end < bytes.length && {next:end})});
}
export class FakeDial {
  demo = true;
  name = 'Demo';
  mode = 'rads';
  gen = 1;
  constructor(seed = {config:factoryConfig, profiles:starterProfiles, active:'hid', locked:true, icons:[]}) {
    this.data = clone(cleanState(seed));
    this.flash = clone(this.data.config);
  }
  async request(msg) {
    try { return clone(this.handle(msg)); }
    catch (error) { return fail(error.message); }
  }
  handle(msg) {
    const data = this.data, p = data.profiles.find(q => q.id === msg.profile);
    switch (msg.cmd) {
      case 'diag': case 'hello': return ok({proto:2,wire:2,fw:'mydial-demo',mac:'SIMULATION',mode:this.mode,
        persistent:true,profile:data.active,locked:data.locked,linked:false,gen:this.gen,caps:demoCaps,diag:{link:'Simulation'}});
      case 'get': return ok({config:data.config});
      case 'cfg_get': return chunk(msg,bytesOf(data.config));
      case 'prof_list': return ok({profiles:data.profiles.map(({name,id,accent,rev,tiles,layers}) => ({name,id,accent,rev,tiles,layers})),
        active:data.active,locked:data.locked,persistent:true,max:16,gen:this.gen});
      case 'prof_get':
        require(p,'unknown profile');
        return chunk(msg,bytesOf(p));
      case 'icon_list': return ok({icons:data.icons.map(({name,size,crc}) => ({name,size,crc})),persistent:true});
      case 'icon_get': {
        const icon = data.icons.find(i => i.name === msg.icon);
        require(icon,'unknown icon');
        return chunk(msg,decode64(icon.data));
      }
      case 'prof_select':
        require(p || msg.lock === false,'unknown profile');
        if (p) data.active = p.id;
        data.locked = msg.lock !== false;
        return ok({active:data.active,locked:data.locked,gen:++this.gen});
      case 'prof_del':
        if (!p) return ok({missing:true});
        require(data.profiles.length > 1,'last profile');
        data.profiles = data.profiles.filter(q => q !== p);
        if (p.id === data.active) {
          data.active = ids(data).includes(data.config.default_profile) ? data.config.default_profile : data.profiles[0].id;
          data.locked = false;
        }
        return ok({gen:++this.gen});
      case 'prof_reorder': {
        require(equal(msg.order.slice().sort(),ids(data).sort()),'bad order');
        data.profiles = msg.order.map(id => data.profiles.find(item => item.id === id));
        return ok({gen:++this.gen});
      }
      case 'icon_del':
        data.icons = data.icons.filter(i => i.name !== msg.icon);
        return ok({gen:++this.gen});
      case 'prof_put':
        if (msg.pad_only) {
          require(p && p.rev === msg.rev, 'profile changed, reload');
          return this.putProfile({...p,radial:msg.radial,quick_pages:msg.quick_pages});
        }
        return this.receive(msg);
      case 'cfg_set': case 'icon_put': return this.receive(msg);
      case 'set': return this.set(msg.config,!!msg.persist);
      case 'mode':
        require(MODES.includes(msg.m) && (data.config.modes & (1<<MODES.indexOf(msg.m))), 'mode disabled');
        this.mode = msg.m;
        return ok({mode:this.mode});
      case 'test_haptic': return ok({started:false});
      case 'toast': return ok({});
      case 'dongle': return ok({demo:true,linked:false});
      default: return fail('unsupported command');
    }
  }
  set(patch, persist) {
    const previous = this.data.config, defaults = {...previous.defaults};
    for (const [k,v] of Object.entries(patch.defaults ?? {})) {
      if (Object.keys(v).length) defaults[k] = v;
      else delete defaults[k];
    }
    this.data.config = config({...previous,...patch,defaults});
    if (persist) this.flash = clone(this.data.config);
    return ok({saved:persist,gen:++this.gen});
  }
  putProfile(doc) {
    const i = this.data.profiles.findIndex(item => item.id === doc.id);
    require(i >= 0 || this.data.profiles.length < 16,'profile limit');
    const prev = this.data.profiles[i];
    const next = profile({...doc,rev:prev?.rev ?? 1});
    if (prev && !equal(prev,next)) next.rev++;
    if (i === -1) this.data.profiles.push(next);
    else this.data.profiles[i] = next;
    return ok({profile:next.id,rev:next.rev,gen:++this.gen});
  }
  receive({cmd,icon,off,size,crc,data,persist}) {
    require(Number.isInteger(size) && size > 0 && size <= (cmd === 'icon_put' ? 16384 : 32768),'bad size');
    if (off === 0) this.upload = {cmd,icon,size,crc,bytes:new Uint8Array(size),got:0};
    const up = this.upload;
    require(up && up.cmd === cmd && up.icon === icon && up.size === size && up.crc === crc,'no such upload');
    if (up.done) return ok({done:true,next:size});
    const payload = decode64(data);
    require(off >= 0 && payload.length <= 2400 && off + payload.length <= size,'past the end');
    if (off < up.got) {
      require(off + payload.length <= up.got && base64(up.bytes.subarray(off,off + payload.length)) === data,'chunk mismatch');
      return ok({next:up.got});
    }
    require(off === up.got,'bad offset');
    up.bytes.set(payload,off);
    up.got += payload.length;
    if (up.got < size) return ok({next:up.got});
    require(crc32(up.bytes) === crc,'crc mismatch');
    let result;
    if (cmd === 'icon_put') {
      const next = packIcon(icon,up.bytes), i = this.data.icons.findIndex(v => v.name === icon);
      require(i >= 0 || this.data.icons.length < 48,'icon limit');
      if (i === -1) this.data.icons.push(next);
      else this.data.icons[i] = next;
      result = ok({gen:++this.gen});
    } else if (cmd === 'prof_put') result = this.putProfile(parseBytes(up.bytes));
    else result = this.set(parseBytes(up.bytes),persist !== false);
    up.done = true;
    return {...result,done:true,next:size};
  }
}
