import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { access, unlink } from 'node:fs/promises';
import mongoose from 'mongoose';
import { createApp } from '../server/app.js';
import { Event, Organization } from '../server/models.js';
import { connectDatabase } from '../server/config.js';
import { hashPassword } from '../server/auth.js';

const uri = process.env.GATHER_TEST_MONGODB_URI;
const useConfiguredDatabase = process.env.GATHER_TEST_CONFIGURED_DATABASE === '1';
test('organization isolation, builder, publishing, competing registrations and CSV', { skip: !uri && !useConfiguredDatabase }, async () => {
  process.env.SMTP_HOST = '';
  const runId = randomUUID().replaceAll('-', '');
  const testEmail = name => name.toLowerCase() + '-' + runId + '@example.test';
  if (useConfiguredDatabase) {
    if (!process.env.GATHER_MONGODB_URI) process.loadEnvFile('.env');
    process.env.SMTP_HOST = '';
    assert.ok(process.env.GATHER_MONGODB_URI, 'Set the dedicated Gather URI before using the configured database.');
    await connectDatabase();
  } else {
    assert.match(uri, /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/?$/, 'Use a dedicated local MongoDB instance for tests.');
    await mongoose.connect(uri, { dbName: 'gather_test_' + runId, serverSelectionTimeoutMS: 5000 });
  }
  const server = createApp().listen(0, '127.0.0.1');
  let outboxFile;
  try {
    await Promise.all([Event.init(), Organization.init(), once(server, 'listening')]);
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    async function call(path, method = 'GET', body, cookie) {
      return fetch(base + path, {
        method,
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    }
    async function signup(name) {
      const response = await call('/auth/signup', 'POST', {
        name, email: testEmail(name), phone: '+919876543210', password: 'Password123!',
      });
      assert.equal(response.status, 201);
      return response.headers.get('set-cookie').split(';')[0];
    }
    const owner = await signup('Owner');
    const stranger = await signup('Stranger');
    const adminPassword = randomUUID();
    process.env.GATHER_ADMIN_EMAIL = testEmail('Admin');
    process.env.GATHER_ADMIN_PASSWORD_HASH = await hashPassword(adminPassword);
    const admin = await call('/admin/login', 'POST', { email: testEmail('Admin'), password: adminPassword });
    assert.equal(admin.status, 200);
    const adminCookie = admin.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('/admin/overview', 'GET', undefined, owner)).status, 401);
    assert.equal((await call('/auth/me', 'GET', undefined, adminCookie)).status, 401);
    const now = Date.now();
    const draft = {
      name: 'Test workshop', description: 'Practice with the builder', category: 'Learning', mode: 'Online',
      starts: new Date(now + 86400000).toISOString(), ends: new Date(now + 90000000).toISOString(),
      opens: new Date(now - 60000).toISOString(), closes: new Date(now + 80000000).toISOString(),
      venue: 'Online', organizer: 'Owner', contact: 'owner@example.test', limit: 1,
      sections: [{ id: 'schedule', title: 'Schedule', content: '10 AM' }],
      fields: [{ id: 'track', label: 'Track', type: 'radio', required: true, options: ['React', 'MongoDB'] }],
      tickets: [{ id: 'general', name: 'General', capacity: 1 }],
    };
    const created = await call('/events', 'POST', draft, owner);
    assert.equal(created.status, 201, await created.clone().text());
    const { _id, slug } = await created.json();
    const manage = '/events/' + _id;
    const publicPath = '/public/' + slug;
    assert.equal((await call(manage, 'GET', undefined, stranger)).status, 404);
    assert.equal((await call(manage + '/export', 'GET', undefined, stranger)).status, 404);
    assert.equal((await call(manage, 'PUT', draft, stranger)).status, 404);
    assert.equal((await call(publicPath)).status, 404);
    assert.equal((await call(manage + '/status', 'POST', { action: 'publish' }, owner)).status, 200);
    const page = await (await call(publicPath)).json();
    assert.equal(page.sections[0].title, 'Schedule');
    assert.equal(page.owner, undefined);
    assert.equal(page.registrations, undefined);
    const payload = { name: '=example', ticketId: 'general', answers: { track: 'React' } };
    assert.equal((await call(publicPath + '/register', 'POST', {
      ...payload, email: 'invalid@example.test', answers: { track: 'Unknown' },
    })).status, 400);
    const results = await Promise.all(['one', 'two'].map(local => call(publicPath + '/register', 'POST', {
      ...payload, email: local + '@example.test',
    })));
    assert.deepEqual(results.map(response => response.status).sort(), [201, 409]);
    const registration = await results.find(response => response.status === 201).json();
    const receiptPath = registration.path.replace('/event/', '/public/');
    const receipt = await (await call(receiptPath)).json();
    assert.match(receipt.id, /^GTH-/);
    const ticket = await call(receiptPath + '/ticket.pdf');
    assert.equal(ticket.headers.get('content-type'), 'application/pdf');
    assert.equal((await ticket.text()).slice(0, 5), '%PDF-');
    assert.equal(registration.delivery, 'outbox');
    outboxFile = 'instance/outbox/' + receipt.id + '.txt';
    await access(outboxFile);
    const participants = await (await call(manage + '/participants', 'GET', undefined, owner)).json();
    assert.equal(participants.length, 1);
    assert.equal(participants[0].answers[0].value, 'React');
    assert.equal(participants[0].receipt, undefined);
    const registeredDay = new Date(participants[0].createdAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
    const filtered = await (await call(manage + '/participants?' + new URLSearchParams({
      ticket: 'general', q: participants[0].email, from: registeredDay, to: registeredDay,
    }), 'GET', undefined, owner)).json();
    assert.equal(filtered.length, 1);
    const dashboard = await (await call('/events', 'GET', undefined, owner)).json();
    assert.equal(dashboard.events[0].registered, 1);
    assert.equal(dashboard.recent[0].registrationId, receipt.id);
    const csv = await (await call(manage + '/export', 'GET', undefined, owner)).text();
    assert.match(csv, /"'=example"/);
    assert.match(csv, /"Track"/);
    assert.equal((await call(manage, 'DELETE', undefined, owner)).status, 409);
    const adminOverview = await (await call('/admin/overview', 'GET', undefined, adminCookie)).json();
    const ownerId = adminOverview.organizations.find(row => row.email === testEmail('Owner'))._id;
    assert.equal((await call('/admin/events/' + _id, 'PATCH', { moderated: true }, adminCookie)).status, 200);
    assert.equal((await call(publicPath)).status, 404);
    assert.equal((await call(receiptPath + '/ticket.pdf')).status, 409);
    assert.equal((await call('/admin/events/' + _id, 'PATCH', { moderated: false }, adminCookie)).status, 200);
    assert.equal((await call('/admin/organizations/' + ownerId, 'PATCH', { disabled: true }, adminCookie)).status, 200);
    assert.equal((await call('/auth/me', 'GET', undefined, owner)).status, 403);
    assert.equal((await call(publicPath)).status, 404);
    assert.equal((await call('/admin/organizations/' + ownerId, 'PATCH', { disabled: false }, adminCookie)).status, 200);
    assert.equal((await call(manage + '/status', 'POST', { action: 'unpublish' }, owner)).status, 200);
    assert.equal((await call(publicPath)).status, 404);
    assert.equal((await call(receiptPath)).status, 200);
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (outboxFile) await unlink(outboxFile);
    try {
      if (useConfiguredDatabase) {
        const accounts = { email: { $in: [testEmail('Owner'), testEmail('Stranger')] } };
        const owners = await Organization.find(accounts).distinct('_id');
        await Event.deleteMany({ owner: { $in: owners } });
        await Organization.deleteMany(accounts);
      } else {
        await mongoose.connection.dropDatabase();
      }
    } finally {
      await mongoose.disconnect();
    }
  }
});

