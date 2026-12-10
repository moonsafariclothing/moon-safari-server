// Base de datos en archivo JSON cifrado (AES-256-GCM), escrituras atómicas y en serie.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'db.enc');
const KEY_FILE = path.join(DATA_DIR, '.key');

fs.mkdirSync(DATA_DIR, { recursive: true });

function loadKey() {
  const env = (process.env.DATA_KEY || '').trim();
  if (/^[0-9a-f]{64}$/i.test(env)) return Buffer.from(env, 'hex');
  if (fs.existsSync(KEY_FILE)) return Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'hex');
  const k = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, k.toString('hex'), { mode: 0o600 });
  return k;
}
const KEY = loadKey();

function encrypt(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([Buffer.from('MS1'), iv, c.getAuthTag(), enc]);
}
function decrypt(buf) {
  if (buf.subarray(0, 3).toString() !== 'MS1') throw new Error('Formato de base desconocido');
  const iv = buf.subarray(3, 15), tag = buf.subarray(15, 31), data = buf.subarray(31);
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString('utf8'));
}

let db = null;
export function exists() { return fs.existsSync(DB_FILE); }
export function load() {
  if (!db) db = exists() ? decrypt(fs.readFileSync(DB_FILE)) : null;
  return db;
}
export function get() { if (!db) load(); return db; }
export function replace(next) { db = next; return save(); }

let chain = Promise.resolve();
export function save() {
  const snapshot = encrypt(db);
  chain = chain.then(() => {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, snapshot, { mode: 0o600 });
    fs.renameSync(tmp, DB_FILE);
  }).catch((e) => console.error('[store] error al guardar', e));
  return chain;
}

/** Modifica la base de forma síncrona y la persiste. */
export function mutate(fn) {
  const r = fn(get());
  save();
  return r;
}

export function audit(actor, action, detail = '') {
  mutate((d) => {
    d.audit.unshift({ at: new Date().toISOString(), actor, action, detail: String(detail).slice(0, 300) });
    d.audit.length = Math.min(d.audit.length, 2000);
  });
}
