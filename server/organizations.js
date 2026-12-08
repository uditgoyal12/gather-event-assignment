import { Router } from 'express';
import { Organization } from './models.js';
import { requireOrganization, hashPassword, verifyPassword, login, logout } from './auth.js';
import { email, phone, text, media, fail } from './validation.js';

export const organizations = Router();
const publicProfile = organization => ({
  id: organization.id, name: organization.name, email: organization.email,
  phone: organization.phone, logo: organization.logo, description: organization.description,
});

organizations.post('/signup', async (req, res) => {
  const password = text(req.body.password, 'Password', 128);
  if (password.length < 8) fail('Use at least 8 characters for your password.');
  const organization = await Organization.create({
    name: text(req.body.name, 'Organization name', 120), email: email(req.body.email),
    phone: phone(req.body.phone), description: text(req.body.description, 'Description', 600, false),
    logo: media(req.body.logo), passwordHash: await hashPassword(password),
  });
  login(res, organization.id);
  res.status(201).json(publicProfile(organization));
});

organizations.post('/login', async (req, res) => {
  const account = await Organization.findOne({ email: email(req.body.email) }).select('+passwordHash');
  const password = text(req.body.password, 'Password', 128);
  if (!account || !(await verifyPassword(password, account.passwordHash))) fail('Email or password is incorrect.', 401);
  if (account.disabled) fail('This organization has been deactivated.', 403);
  login(res, account.id);
  res.json(publicProfile(account));
});

organizations.get('/me', requireOrganization, async (req, res) => {
  const account = await Organization.findById(req.organization);
  if (!account) fail('Sign in to continue.', 401);
  res.json(publicProfile(account));
});

organizations.post('/logout', (req, res) => {
  logout(res);
  res.json({ ok: true });
});
