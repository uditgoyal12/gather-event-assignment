import { Router } from 'express';
import { createHash } from 'node:crypto';
import { Event, Organization } from './models.js';
import { login, logout, sessionId, verifyPassword } from './auth.js';
import { email, fail, text } from './validation.js';

export const admin = Router();

function credentials() {
  const email = process.env.GATHER_ADMIN_EMAIL?.trim().toLowerCase();
  const hash = process.env.GATHER_ADMIN_PASSWORD_HASH;
  if (!email || !hash || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash)) fail('Platform admin is unavailable.', 503);
  const id = createHash('sha256').update(email + ':' + hash).digest('hex').slice(0, 24);
  return { email, hash, id };
}

admin.post('/login', async (req, res) => {
  const account = credentials();
  const password = text(req.body.password, 'Password', 128);
  if (email(req.body.email) !== account.email || !(await verifyPassword(password, account.hash))) {
    fail('Email or password is incorrect.', 401);
  }
  login(res, account.id, 'admin');
  res.json({ ok: true });
});

admin.use((req, res, next) => {
  if (sessionId(req, 'admin') !== credentials().id) fail('Sign in as platform admin.', 401);
  next();
});

admin.post('/logout', (req, res) => {
  logout(res, 'admin');
  res.json({ ok: true });
});

admin.get('/overview', async (req, res) => {
  const [organizations, events, totals] = await Promise.all([
    Organization.find().select('name email disabled').sort('name').lean(),
    Event.find().select('name owner status moderated registered slug').sort('-createdAt').lean(),
    Event.aggregate([{ $group: { _id: null, registered: { $sum: '$registered' } } }]),
  ]);
  res.json({ organizations, events, registered: totals[0]?.registered ?? 0 });
});

function moderationRoute(path, model, key, message) {
  admin.patch(path, async (req, res) => {
    const id = req.params.id;
    if (!/^[a-f0-9]{24}$/.test(id)) fail(message, 404);
    if (typeof req.body[key] !== 'boolean') fail('Choose a valid moderation action.');
    const update = { $set: { [key]: req.body[key] } };
    if (key === 'moderated') update.$inc = { __v: 1 };
    const changed = await model.updateOne({ _id: id }, update);
    if (!changed.matchedCount) fail(message, 404);
    res.json({ ok: true });
  });
}

moderationRoute('/organizations/:id', Organization, 'disabled', 'Organization not found.');
moderationRoute('/events/:id', Event, 'moderated', 'Event not found.');
