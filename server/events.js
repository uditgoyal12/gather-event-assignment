import { randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { Event, Organization } from './models.js';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { requireOrganization } from './auth.js';
import { eventInput, registrationInput, fail } from './validation.js';
import { registrationStatus } from '../shared/rules.js';
import { emailConfirmation } from './email.js';
import { appOrigin } from './config.js';

export const organizerEvents = Router();
export const publicEvents = Router();
organizerEvents.use(requireOrganization);

function ownerFilter(req) {
  if (!/^[a-f0-9]{24}$/.test(req.params.id)) fail('Event not found.', 404);
  return { _id: req.params.id, owner: req.organization };
}

async function findEvent(filter, registrations = false) {
  const query = Event.findOne(filter);
  if (registrations) query.select('+registrations');
  const event = await query.lean();
  if (!event) fail('Event not found.', 404);
  return event;
}

// All edits and registrations compare the revision they read before writing.
async function changeEvent(filter, createUpdate, registrations = false) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const event = await findEvent(filter, registrations);
    const { update, result } = createUpdate(event);
    const applied = await Event.updateOne({ ...filter, __v: event.__v }, {
      ...update, $inc: { ...update.$inc, __v: 1 },
    });
    if (applied.matchedCount) return result;
  }
  fail('The event is busy. Please try again.', 409);
}

organizerEvents.get('/', async (req, res) => {
  const events = await Event.find({ owner: req.organization })
    .select('name category starts ends status closed registered limit tickets slug venue')
    .sort('starts').lean();
  const [recent] = await Event.aggregate([
    { $match: { owner: new mongoose.Types.ObjectId(req.organization) } },
    { $unwind: '$registrations' },
    { $sort: { 'registrations.createdAt': -1 } },
    { $limit: 6 },
    { $project: { event: '$name', name: '$registrations.name', createdAt: '$registrations.createdAt', registrationId: '$registrations.id' } },
    { $group: { _id: null, items: { $push: '$$ROOT' } } },
  ]);
  res.json({ events, recent: recent?.items || [] });
});

organizerEvents.post('/', async (req, res) => {
  const data = eventInput(req.body);
  const slugBase = data.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 68).replace(/-$/, '') || 'event';
  const slug = slugBase + '-' + randomBytes(4).toString('hex');
  const event = await Event.create({ ...data, slug, owner: req.organization });
  res.status(201).json({ _id: event.id, slug });
});

organizerEvents.get('/:id', async (req, res) => res.json(await findEvent(ownerFilter(req))));

organizerEvents.put('/:id', async (req, res) => {
  const data = eventInput(req.body);
  await changeEvent(ownerFilter(req), event => {
    if (data.limit < event.registered) fail('Event limit cannot be less than existing registrations.');
    for (const old of event.tickets) {
      const ticket = data.tickets.find(item => item.id === old.id);
      if (old.sold && (!ticket || ticket.capacity < old.sold)) fail('Keep booked ticket categories and capacity for existing bookings.');
      if (ticket) ticket.sold = old.sold;
    }
    return { update: { $set: data } };
  });
  res.json({ ok: true });
});

organizerEvents.post('/:id/status', async (req, res) => {
  const changes = {
    publish: { status: 'published' }, unpublish: { status: 'draft' },
    close: { closed: true }, reopen: { closed: false }, cancel: { status: 'cancelled', closed: true },
  };
  const action = req.body.action;
  if (!Object.hasOwn(changes, action)) fail('Choose a valid event action.');
  await changeEvent(ownerFilter(req), event => {
    if (event.status === 'cancelled') fail('This event has been cancelled.', 409);
    return { update: { $set: changes[action] } };
  });
  res.json({ ok: true });
});

organizerEvents.delete('/:id', async (req, res) => {
  const filter = ownerFilter(req);
  const deleted = await Event.deleteOne({ ...filter, registered: 0 });
  if (!deleted.deletedCount) {
    await findEvent(filter);
    fail('This event has participants. Cancel it to preserve their records.', 409);
  }
  res.json({ ok: true });
});

function filterParticipants(event, query) {
  const search = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
  return [...event.registrations].reverse().filter(row => {
    const date = row.createdAt.toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
    return (!search || [row.name, row.email, row.phone].some(value => value.toLowerCase().includes(search))) &&
      (!query.ticket || row.ticketId === query.ticket) &&
      (!query.from || date >= query.from) && (!query.to || date <= query.to);
  }).map(({ receipt, ...row }) => row);
}

organizerEvents.get('/:id/participants', async (req, res) => {
  const event = await findEvent(ownerFilter(req), true);
  res.json(filterParticipants(event, req.query));
});

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

organizerEvents.get('/:id/export', async (req, res) => {
  const event = await findEvent(ownerFilter(req), true);
  const rows = filterParticipants(event, req.query);
  const labels = [...new Set(rows.flatMap(row => row.answers.map(answer => answer.label)))];
  const records = [
    ['Registration ID', 'Name', 'Email', 'Phone', 'Ticket', 'Registered (UTC)', ...labels],
    ...rows.map(row => {
      const ticket = event.tickets.find(ticket => ticket.id === row.ticketId);
      return [row.id, row.name, row.email, row.phone, ticket.name, row.createdAt.toISOString(),
        ...labels.map(label => row.answers.filter(answer => answer.label === label).flatMap(answer => answer.value).join(', '))];
    }),
  ];
  res.attachment(event.slug + '-participants.csv').type('text/csv')
    .send('\ufeff' + records.map(record => record.map(csvCell).join(',')).join('\r\n'));
});

function publicView(event) {
  const { owner, __v, _id, ...data } = event;
  return { ...data, registrationStatus: registrationStatus(event) };
}

const published = slug => ({ slug, status: 'published', moderated: { $ne: true } });

async function requireActiveOwner(event) {
  if (!(await Organization.exists({ _id: event.owner, disabled: { $ne: true } }))) fail('Event not found.', 404);
}

publicEvents.get('/:slug', async (req, res) => {
  const event = await findEvent(published(req.params.slug));
  await requireActiveOwner(event);
  res.json(publicView(event));
});

publicEvents.post('/:slug/register', async (req, res) => {
  const filter = published(req.params.slug);
  await requireActiveOwner(await findEvent(filter));
  const { event, registration } = await changeEvent(filter, event => {
    const unavailable = registrationStatus(event);
    if (unavailable) fail(unavailable, 409);
    const input = registrationInput(event, req.body);
    const ticket = event.tickets.find(item => item.id === input.ticketId);
    if (!ticket) fail('Select an available ticket category.');
    if (ticket.sold >= ticket.capacity) fail('This ticket category is sold out.', 409);
    if (event.registrations.some(row => row.email === input.email)) fail('This email is already registered for this event.', 409);
    const registration = {
      ...input, id: 'GTH-' + randomUUID().toUpperCase(),
      receipt: randomBytes(24).toString('hex'), createdAt: new Date(),
    };
    const tickets = event.tickets.map(item => item.id === ticket.id ? { ...item, sold: item.sold + 1 } : item);
    return {
      update: { $set: { tickets }, $inc: { registered: 1 }, $push: { registrations: registration } },
      result: { event, registration },
    };
  }, true);
  const path = '/event/' + event.slug + '/confirmation/' + registration.receipt;
  let delivery = 'failed';
  try { delivery = await emailConfirmation(event, registration, new URL(path, appOrigin).href); }
  catch (error) { console.error('Confirmation delivery failed', error.code || error.name); }
  res.status(201).json({ path, delivery });
});

async function receiptDetails(req) {
  const event = await findEvent({ slug: req.params.slug, 'registrations.receipt': req.params.receipt }, true);
  const row = event.registrations.find(item => item.receipt === req.params.receipt);
  const owner = await Organization.findById(event.owner).select('disabled').lean();
  return {
    id: row.id, name: row.name, event: event.name, starts: event.starts, venue: event.venue,
    ticket: event.tickets.find(ticket => ticket.id === row.ticketId).name,
    status: event.moderated || owner?.disabled ? 'cancelled' : event.status,
  };
}

publicEvents.get('/:slug/confirmation/:receipt', async (req, res) => {
  res.json(await receiptDetails(req));
});

publicEvents.get('/:slug/confirmation/:receipt/ticket.pdf', async (req, res) => {
  const details = await receiptDetails(req);
  if (details.status === 'cancelled') fail('Tickets are unavailable for this event.', 409);
  const receiptPath = '/event/' + encodeURIComponent(req.params.slug) + '/confirmation/' + encodeURIComponent(req.params.receipt);
  const qr = await QRCode.toBuffer(new URL(receiptPath, appOrigin).href, { width: 280, margin: 2 });
  const doc = new PDFDocument({ size: 'A5', margin: 36 });
  res.attachment(details.id + '.pdf').type('application/pdf');
  doc.pipe(res);
  doc.fontSize(28).text('Gather | Event ticket').moveDown();
  doc.fontSize(19).text(details.event).moveDown();
  doc.fontSize(12).text(details.name).text(details.ticket).text(details.venue)
    .text(new Date(details.starts).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST')
    .text(details.id).moveDown();
  doc.image(qr, { width: 160 });
  doc.end();
});
