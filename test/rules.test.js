import test from 'node:test';
import assert from 'node:assert/strict';
import { registrationStatus, validateAnswers } from '../shared/rules.js';
import { hashPassword, verifyPassword } from '../server/auth.js';

const event = {
  status: 'published', closed: false, registered: 0, limit: 2,
  opens: '2027-01-01T00:00:00Z', closes: '2027-01-10T00:00:00Z', tickets: [{ sold: 0, capacity: 1 }],
};
const now = new Date('2027-01-02T12:00:00Z');

test('registration observes the event limit, category limit, and exact deadline', () => {
  assert.equal(registrationStatus(event, now), '');
  assert.match(registrationStatus({ ...event, tickets: [{ sold: 1, capacity: 1 }] }, now), /sold out/);
  assert.match(registrationStatus({ ...event, registered: 2 }, now), /sold out/);
  assert.match(registrationStatus(event, new Date(event.closes)), /ended/);
  assert.match(registrationStatus(event, new Date('2026-12-31')), /not opened/);
  assert.match(registrationStatus({ ...event, closed: true }, now), /closed/);
});

test('dynamic answers validate types and preserve labels', () => {
  const fields = [
    { id: 'contact', label: 'Contact email', type: 'email', required: true },
    { id: 'tracks', label: 'Tracks', type: 'checkbox', options: ['Design', 'Code'], required: true },
    { id: 'day', label: 'Available date', type: 'date' },
  ];
  const input = { contact: ' user@example.test ', tracks: ['Code'], day: '2028-02-29' };
  assert.deepEqual(validateAnswers(fields, input), [
    { label: 'Contact email', value: 'user@example.test' },
    { label: 'Tracks', value: ['Code'] },
    { label: 'Available date', value: '2028-02-29' },
  ]);
  assert.throws(() => validateAnswers(fields, { ...input, tracks: [] }), /Tracks is required/);
  assert.throws(() => validateAnswers(fields, { ...input, tracks: ['Other'] }), /invalid option/);
  assert.throws(() => validateAnswers(fields, { ...input, contact: 'invalid' }), /valid email/);
  assert.throws(() => validateAnswers(fields, { ...input, day: '2027-02-29' }), /valid date/);
});

test('passwords have unique salts and authenticate correctly', async () => {
  const first = await hashPassword('GatherDemo123!');
  assert.notEqual(first, await hashPassword('GatherDemo123!'));
  assert.equal(await verifyPassword('GatherDemo123!', first), true);
  assert.equal(await verifyPassword('wrong-password', first), false);
});
