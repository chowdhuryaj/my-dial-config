// One v2 JSON line at a time. The firmware has one upload buffer across all document types.
export const utf8 = new TextEncoder();
export const bytesOf = value => utf8.encode(JSON.stringify(value));
export const parseBytes = bytes => JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
export const base64 = bytes => btoa(String.fromCharCode(...bytes));
export function decode64(text) {
  if (typeof text !== 'string' || !text.length || text.length % 4) throw Error('Invalid base64 data.');
  const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
  if (base64(bytes) !== text) throw Error('Damaged base64 data.');
  return bytes;
}
export function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

export function line(msg) {
  const bytes = utf8.encode(JSON.stringify(msg) + '\n');
  if (bytes.length > 4097) throw Error('Command exceeds the 4096-byte dial limit.');
  return bytes;
}
export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const allowed = new Set(['hello', 'diag', 'dongle', 'test_haptic', 'toast', 'mode',
  'cfg_get', 'cfg_set', 'prof_get', 'prof_put', 'prof_list', 'prof_select', 'prof_del',
  'prof_reorder', 'icon_list', 'icon_get', 'icon_put', 'icon_del', 'get', 'set']);

export class RPC {
  #pending = Promise.resolve();
  constructor(transport) {
    this.transport = transport;
  }
  get legacy() { return !!this.transport.legacy; }
  get name() { return this.transport.name; }
  get receiver() { return this.transport.receiver !== false && !this.legacy; }
  call(msg) {
    const send = async () => {
      if (!allowed.has(msg.cmd)) throw Error('Unsupported dial command.');
      const safe = msg.cmd === 'dongle' || msg.cmd === 'hello' ? {cmd:msg.cmd} : msg;
      line(safe);
      const response = await this.transport.request(safe);
      if (response?.ok !== true) throw Error(response?.error || 'The dial did not confirm the request.');
      return response;
    };
    const result = this.#pending.then(send);
    this.#pending = result.catch(() => {});
    return result;
  }
  async close() {
    await this.#pending;
    await this.transport.close?.();
  }
  async read(cmd, args = {}) {
    const max = cmd === 'icon_get' ? 16384 : 32768;
    let buffer, crc, off = 0;
    do {
      const part = await this.call({cmd, ...args, off, len: 1536});
      if (!off) {
        if (!Number.isInteger(part.total) || part.total < 1 || part.total > max ||
            part.crc !== (part.crc >>> 0)) throw Error('Invalid size or checksum from dial.');
        buffer = new Uint8Array(part.total);
        crc = part.crc;
      }
      if (part.off !== off || part.total !== buffer.length || part.crc !== crc)
        throw Error('Data changed during download. Read the dial again.');
      const bytes = decode64(part.data);
      if (!bytes.length || bytes.length > 2400 || off + bytes.length > buffer.length)
        throw Error('Unexpected chunk size.');
      buffer.set(bytes, off);
      off += bytes.length;
      if (part.next !== (off < buffer.length ? off : undefined)) throw Error('Unexpected download offset.');
    } while (off < buffer.length);
    if (crc32(buffer) !== crc) throw Error('Readback CRC-32 mismatch.');
    return buffer;
  }
  async config() {
    if (this.legacy) return (await this.call({cmd: 'get'})).config;
    return parseBytes(await this.read('cfg_get'));
  }
  async profile(profile) { return parseBytes(await this.read('prof_get', {profile})); }
  async upload(cmd, bytes, args = {}) {
    const size = bytes.length, crc = crc32(bytes);
    if (!size || size > (cmd === 'icon_put' ? 16384 : 32768)) throw Error('Upload exceeds dial storage limits.');
    let part;
    for (let off = 0; off < size;) {
      const end = Math.min(off + 768, size);
      const request = {cmd, ...args, size, crc, off, data: base64(bytes.subarray(off, end))};
      try {
        part = await this.call(request);
      } catch (e) {
        // Duplicate nonzero chunks are acknowledged by v2. Do not restart an ambiguous one-chunk commit.
        if (!/timeout/i.test(e.message) || (!off && end === size)) throw e;
        part = await this.call(request);
      }
      if (part.next !== end || (part.done === true) !== (end === size))
        throw Error('The dial did not confirm the upload offset.');
      off = end;
    }
    return part;
  }
  async setConfig(config, persist) {
    const result = this.legacy
      ? await this.call({cmd: 'set', config, persist})
      : await this.upload('cfg_set', bytesOf(config), {persist});
    if (result.saved !== persist) throw Error(persist ? 'Flash write was not confirmed.' : 'Unexpected flash write.');
  }
}

export class Bridge {
  name = 'Bridge';
  constructor(base = '') { this.base = base; }
  async fetch(path, body) {
    if (this.lost) throw Error('Bridge disconnected. Reconnect to continue.');
    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), body ? 6500 : 2300);
    try {
      const response = await fetch(this.base + path, {
        method: body ? 'POST' : 'GET', signal: ctl.signal, cache: 'no-store', redirect: 'error',
        headers: body ? {'Content-Type': 'application/json'} : {}, body: body && JSON.stringify(body)
      });
      if (response.status === 503) this.disconnect();
      const result = await response.json();
      if (!response.ok) throw Error(result.error || `Bridge returned HTTP ${response.status}.`);
      return result;
    } catch (e) {
      if (ctl.signal.aborted) throw Error('Bridge timeout. Check the receiver.');
      if (e instanceof TypeError) this.disconnect();
      throw e;
    } finally { clearTimeout(timeout); }
  }
  disconnect() {
    if (this.lost) return;
    this.lost = true;
    this.onLost?.();
  }
  async open() {
    const status = await this.fetch('/api/status');
    if (!status.ok || !status.connected) throw Error('Bridge is running. Plug in the S3 receiver and reconnect.');
    this.legacy = !status.commands?.includes('cfg_get');
    return this;
  }
  request(msg) { return this.fetch('/api/cmd', msg); }
}

// Never request general access to 0x303a. The Svalboard shares that vendor ID.
export const RECEIVER = {usbVendorId: 0x303a, usbProductId: 0x1001};
export const UART = {usbVendorId: 0x1a86, usbProductId: 0x55d3};
export function checkPort(port, wired = false) {
  const info = port.getInfo();
  const target = wired ? UART : RECEIVER;
  if (!info || info.usbProductId !== target.usbProductId || info.usbVendorId !== target.usbVendorId ||
      /^sval:/i.test(info.serialNumber || '')) throw Error('Refusing this port. Select the My Dial device only.');
}
export class DirectUSB {
  name = 'Direct USB';
  next = Math.floor(Math.random() * 1000000) + 1;
  constructor(port, wired = false) {
    checkPort(port, wired);
    this.port = port;
    this.receiver = !wired;
  }
  static async choose(wired = false) {
    if (!globalThis.navigator?.serial) throw Error('Direct USB needs desktop Chrome or Edge with serial access enabled.');
    const port = await navigator.serial.requestPort({filters: [wired ? UART : RECEIVER]});
    const usb = new DirectUSB(port, wired);
    await usb.open();
    return usb;
  }
  async open() {
    await this.port.open({baudRate: 115200, bufferSize: 16384});
    try {
      this.reader = this.port.readable.getReader();
      this.writer = this.port.writable.getWriter();
      this.loop = this.listen();
      if (!this.receiver) await wait(1600); // Opening the CH343P can reboot the P4.
    } catch (e) { await this.close(); throw e; }
  }
  async listen() {
    let pending = '';
    const dec = new TextDecoder();
    try {
      while (!this.closing) {
        const {done, value} = await this.reader.read();
        if (done) break;
        pending += dec.decode(value, {stream: true});
        const rows = pending.split('\n');
        pending = rows.pop();
        if (pending.length > 16384) pending = '';
        for (const row of rows) {
          let reply;
          try { reply = JSON.parse(row); } catch { continue; } // boot log
          const job = this.job;
          if (!job || !reply || reply.ev || (reply.id !== job.id &&
              !(reply.from === 'dongle' && reply.ok === false && reply.id === undefined))) continue;
          job.resolve(reply);
        }
      }
    } catch (e) { this.fault = e; }
    finally {
      this.reader.releaseLock();
      this.job?.reject(Error('USB disconnected.'));
      this.disconnect();
    }
  }
  disconnect() {
    if (this.closing || this.lost) return;
    this.lost = true;
    this.onLost?.();
    void this.close();
  }
  async request(msg) {
    if (this.lost || this.closing) throw Error('USB disconnected. Reconnect to continue.');
    if (this.job) throw Error('Serial request in progress.');
    const id = this.next++;
    const bytes = line(msg.cmd === 'dongle' ? {cmd: 'dongle', to: 'dongle', id} : {...msg, to: 'dial', id});
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        this.job = {id, resolve, reject};
        timer = setTimeout(() => reject(Error('USB timeout. Check the receiver and dial.')), 4800);
        const write = async () => {
          for (let i = 0; i < bytes.length; i += 32) {
            if (this.job?.id !== id) return;
            await this.writer.write(bytes.subarray(i, i + 32));
            if (i + 32 < bytes.length) await wait(3);
          }
        };
        write().catch(e=>{reject(e);this.disconnect();});
      });
    } finally { clearTimeout(timer); this.job = null; }
  }
  close() {
    if (this.closing) return this.release;
    this.closing = true;
    this.job?.reject(Error('USB closed.'));
    this.release = (async()=>{
      try { await this.reader?.cancel(); } catch {}
      await this.loop;
      this.writer?.releaseLock();
      try { await this.port.close(); } catch {}
    })();
    return this.release;
  }
}
