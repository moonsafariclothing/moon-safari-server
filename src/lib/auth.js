import crypto from 'node:crypto';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return { salt, hash };
}
export function verifyPassword(pw, { salt, hash }) {
  const h = crypto.scryptSync(pw, salt, 64);
  const ref = Buffer.from(hash, 'hex');
  return h.length === ref.length && crypto.timingSafeEqual(h, ref);
}

// Sesiones en memoria con expiración por inactividad.
const SESSIONS = new Map();
const IDLE_MS = 2 * 60 * 60 * 1000;
const COOKIE = 'ms_admin';

export function createSession(res, user) {
  const id = crypto.randomBytes(32).toString('hex');
  SESSIONS.set(id, { user, last: Date.now() });
  const secure = process.env.HTTPS === '1' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${IDLE_MS / 1000}${secure}`);
}
export function destroySession(req, res) {
  const id = readCookie(req);
  if (id) SESSIONS.delete(id);
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
}
function readCookie(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
  return m ? m[1] : null;
}
export function requireAdmin(req, res, next) {
  const id = readCookie(req);
  const s = id && SESSIONS.get(id);
  if (!s || Date.now() - s.last > IDLE_MS) {
    if (id) SESSIONS.delete(id);
    return res.status(401).json({ error: 'Sesión expirada. Ingresa nuevamente.' });
  }
  s.last = Date.now();
  req.admin = s.user;
  next();
}

// Bloqueo por intentos fallidos (por IP).
const FAILS = new Map();
export function isLocked(ip) {
  const f = FAILS.get(ip);
  return f && f.until > Date.now();
}
export function registerFail(ip) {
  const f = FAILS.get(ip) || { n: 0, until: 0 };
  f.n += 1;
  if (f.n >= 5) { f.until = Date.now() + 15 * 60 * 1000; f.n = 0; }
  FAILS.set(ip, f);
}
export function clearFails(ip) { FAILS.delete(ip); }

export function hashIp(ip) {
  return crypto.createHash('sha256').update(`${ip}|${process.env.DATA_KEY || 'ms-salt'}`).digest('hex').slice(0, 24);
}
