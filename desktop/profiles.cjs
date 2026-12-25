'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID, randomBytes, scrypt, timingSafeEqual, createCipheriv, createDecipheriv } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const MAX_STATE = 8 * 1024 * 1024;
const MAX_ENVELOPE = 12 * 1024 * 1024;

function initial() {
  return {
    version: 1, courses: [], threads: [], activeCourse: null, activeThread: null,
    theme: 'system', pip: { visible: true, pin: false, motion: true, size: 'normal', hat: 'none', glasses: 'round' },
    panes: { index: 14, assistant: 30 }, retention: 0,
  };
}

async function atomicJson(file, value) {
  const pending = file + '.' + randomUUID() + '.tmp';
  try {
    const handle = await fs.open(pending, 'wx', 0o600);
    try { await handle.writeFile(JSON.stringify(value)); await handle.sync(); }
    finally { await handle.close(); }
    await fs.rename(pending, file);
  } finally { await fs.rm(pending, { force: true }); }
}

async function readJson(file, limit) {
  const handle = await fs.open(file, 'r');
  try {
    const data = Buffer.alloc(limit + 1);
    const { bytesRead } = await handle.read(data, 0, data.length, 0);
    if (bytesRead > limit) throw Error('Profile data is too large.');
    return JSON.parse(data.subarray(0, bytesRead));
  } finally { await handle.close(); }
}

function checkState(data) {
  if (data?.version !== 1 || !Array.isArray(data.courses) || !Array.isArray(data.threads)
      || !data.pip || !data.panes || !['light', 'dark', 'system'].includes(data.theme)) throw Error('Invalid profile data.');
  return data;
}
const aad = id => Buffer.from('StudyPilot profile v2:' + id);
function seal(id, key, plain) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(aad(id));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return { envelope: 2, nonce: nonce.toString('hex'), tag: cipher.getAuthTag().toString('hex'), body: body.toString('base64') };
}
function open(id, key, value) {
  if (!/^[a-f0-9]{24}$/.test(value.nonce) || !/^[a-f0-9]{32}$/.test(value.tag)
    || typeof value.body !== 'string') throw Error('Invalid encrypted profile file.');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(value.nonce, 'hex'), { authTagLength: 16 });
  decipher.setAAD(aad(id));
  decipher.setAuthTag(Buffer.from(value.tag, 'hex'));
  const clear = Buffer.concat([decipher.update(Buffer.from(value.body, 'base64')), decipher.final()]);
  try { return checkState(JSON.parse(clear)); }
  finally { clear.fill(0); }
}

class Profiles {
  constructor(root) { this.root = root; this.keys = new Map(); }
  lock(id) {
    this.keys.get(id)?.fill(0);
    this.keys.delete(id);
  }
  directory(id) {
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) throw Error('Unknown profile.');
    return path.join(this.root, id);
  }
  async list() {
    await fs.mkdir(this.root, { recursive: true, mode: 0o700 });
    const folders = await fs.readdir(this.root, { withFileTypes: true });
    const profiles = [];
    for (const dir of folders.filter(dir => dir.isDirectory()).slice(0, 40)) {
      try {
        const { name } = await readJson(path.join(this.directory(dir.name), 'profile.json'), 2000);
        if (typeof name === 'string') profiles.push({ id: dir.name, name });
      } catch {}
    }
    return profiles.sort((a, b) => a.name.localeCompare(b.name));
  }
  async create(name, passphrase) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 45
      || typeof passphrase !== 'string' || passphrase.length < 8 || passphrase.length > 200) {
      throw Error('Use a name and a passphrase of 8 to 200 characters.');
    }
    if ((await this.list()).length >= 20) throw Error('This device has reached its profile limit.');
    const id = randomUUID(), salt = randomBytes(16), folder = this.directory(id);
    const derived = await derive(passphrase, salt, 64);
    try {
      await fs.mkdir(folder, { mode: 0o700 });
      this.keys.set(id, Buffer.from(derived.subarray(32)));
      const state = initial();
      await this.write(id, state);
      await atomicJson(path.join(folder, 'profile.json'), { name: name.trim(), salt: salt.toString('hex'),
        key: derived.subarray(0, 32).toString('hex'), storage: 2 });
      return { id, name: name.trim(), state };
    } catch (error) { this.lock(id); throw error; }
    finally { derived.fill(0); }
  }
  async unlock(id, passphrase) {
    if (typeof passphrase !== 'string' || passphrase.length > 200) throw Error('Incorrect passphrase.');
    const folder = this.directory(id);
    const metadata = await readJson(path.join(folder, 'profile.json'), 2000);
    const { salt, key } = metadata;
    if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{64}$/.test(key)) throw Error('Invalid profile credentials.');
    const derived = await derive(passphrase, Buffer.from(salt, 'hex'), 64);
    try {
      if (!timingSafeEqual(derived.subarray(0, 32), Buffer.from(key, 'hex'))) throw Error('Incorrect passphrase.');
      this.lock(id);
      this.keys.set(id, Buffer.from(derived.subarray(32)));
    } finally { derived.fill(0); }
    let restored, previousError;
    for (const name of ['learning.json', 'recovery.json']) {
      try {
        const stored = await readJson(path.join(folder, name), MAX_ENVELOPE);
        const encrypted = stored?.envelope === 2;
        if (!encrypted && metadata.storage === 2) throw Error('Expected encrypted profile data.');
        restored = { name, state: encrypted ? open(id, this.keys.get(id), stored) : checkState(stored), encrypted };
        break;
      } catch (error) { previousError = error; }
    }
    try {
      if (!restored) throw Error('This profile could not be recovered. The original files were kept.', { cause: previousError });
      if (metadata.storage !== 2 || !restored.encrypted || restored.name !== 'learning.json') {
        const recoveredBackup = await this.write(id, restored.state);
        if (metadata.storage !== 2) {
          if (!recoveredBackup) await fs.rm(path.join(folder, 'recovery.json'), { force: true });
          await atomicJson(path.join(folder, 'profile.json'), { ...metadata, storage: 2 });
        }
      }
      return restored.state;
    } catch (error) { this.lock(id); throw error; }
  }
  async write(id, state, removePrevious = false) {
    checkState(state);
    const key = this.keys.get(id);
    if (!key) throw Error('Unlock this profile before saving.');
    const plain = JSON.stringify(state);
    if (Buffer.byteLength(plain) > MAX_STATE) throw Error('Profile storage is full. Export or remove older material.');
    const envelope = seal(id, key, plain);
    const folder = this.directory(id), backup = path.join(folder, 'recovery.json');
    if (removePrevious) await fs.rm(backup, { force: true });
    await atomicJson(path.join(folder, 'learning.json'), envelope);
    // The main file is authoritative. A failed recovery copy must not undo a successful save.
    try { await atomicJson(backup, envelope); return true; }
    catch { return false; }
  }
}

module.exports = { Profiles };
