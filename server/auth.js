import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fail } from './validation.js';

const derive = promisify(scrypt);
const lifetime = 7 * 24 * 60 * 60 * 1000;
const production = process.env.NODE_ENV === 'production';
const secret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
const cookie = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' };

if (production && (process.env.SESSION_SECRET || '').length < 32) {
  throw new Error('Set SESSION_SECRET to at least 32 characters before hosting.');
}

function equal(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await derive(password, salt, 64)).toString('hex');
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return equal((await derive(password, salt, 64)).toString('hex'), hash);
}

function signature(payload) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function login(res, id) {
  const payload = id + '.' + (Date.now() + lifetime);
  res.cookie('gather_session', payload + '.' + signature(payload), { ...cookie, maxAge: lifetime });
}

export function logout(res) {
  res.clearCookie('gather_session', cookie);
}

export function requireOrganization(req, res, next) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)gather_session=([^;]+)/)?.[1] ?? '';
  const [id, expires, mac, extra] = token.split('.');
  if (!/^[a-f0-9]{24}$/.test(id) || !mac || extra !== undefined || !/^\d+$/.test(expires) ||
      Number(expires) <= Date.now() || !equal(mac, signature(id + '.' + expires))) {
    fail('Sign in to continue.', 401);
  }
  req.organization = id;
  next();
}
