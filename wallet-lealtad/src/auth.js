import crypto from 'node:crypto';
import { env } from './config.js';

const COOKIE = 'staff';
const TTL = 1000 * 60 * 60 * 24 * 30; // 30 días

const sign = (v) => crypto.createHmac('sha256', env.sessionSecret).update(v).digest('base64url');
const safeEqual = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

function cookies(req) {
  return Object.fromEntries((req.get('cookie') || '').split(';').map((p) => {
    const i = p.indexOf('=');
    return [p.slice(0, i).trim(), decodeURIComponent(p.slice(i + 1).trim())];
  }));
}

const attempts = new Map(); // ip -> [timestamps]
function tooManyAttempts(ip) {
  const recent = (attempts.get(ip) || []).filter((t) => Date.now() - t < 10 * 60_000);
  attempts.set(ip, recent);
  return recent.length >= 8;
}

export function login(req, res) {
  if (tooManyAttempts(req.ip)) return res.status(429).json({ error: 'Demasiados intentos. Espera 10 minutos.' });
  if (!safeEqual(String(req.body?.pin || ''), env.staffPin)) {
    attempts.get(req.ip).push(Date.now());
    return res.status(401).json({ error: 'PIN incorrecto.' });
  }
  attempts.delete(req.ip);
  const exp = String(Date.now() + TTL);
  res.cookie(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true, sameSite: 'strict', secure: env.baseUrl.startsWith('https'), maxAge: TTL, path: '/',
  });
  res.json({ ok: true });
}

export function logout(req, res) {
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
}

export function isStaff(req) {
  const [exp, mac] = (cookies(req)[COOKIE] || '').split('.');
  return Boolean(exp && mac && safeEqual(mac, sign(exp)) && Number(exp) > Date.now());
}

export function requireStaff(req, res, next) {
  if (!isStaff(req)) return res.status(401).json({ error: 'Sesión expirada. Vuelve a entrar con el PIN.' });
  next();
}
