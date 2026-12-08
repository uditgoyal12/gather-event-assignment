import { emailPattern, phonePattern, fieldTypes, optionTypes, maxSeats, validateAnswers } from '../shared/rules.js';

export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

export function text(value, label, max, required = true) {
  const result = typeof value === 'string' ? value.trim() : '';
  if ((required && !result) || result.length > max) fail(label + ' must be ' + (required ? '1–' : 'at most ') + max + ' characters.');
  return result;
}

export function email(value) {
  const result = text(value, 'Email', 200).toLowerCase();
  if (!emailPattern.test(result)) fail('Enter a valid email address.');
  return result;
}

export function phone(value, required = true) {
  const result = text(value, 'Phone', 20, required);
  if (result && (!phonePattern.test(result) || result.replace(/\D/g, '').length < 7)) fail('Enter a valid phone number.');
  return result;
}

export function media(value) {
  if (!value) return '';
  if (typeof value !== 'string' || !/^\/(?:uploads|api\/media)\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(value)) fail('Upload an image to use it here.');
  return value;
}

function date(value, label) {
  const invalid = () => fail('Enter a valid ' + label + '.');
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) invalid();
  const day = value.slice(0, 10);
  const midnight = new Date(day + 'T00:00:00Z');
  const result = new Date(value);
  if (!Number.isFinite(+result) || !Number.isFinite(+midnight) || midnight.toISOString().slice(0, 10) !== day) invalid();
  return result;
}

function count(value, label) {
  const result = Number(value);
  if (!Number.isInteger(result) || result < 1 || result > maxSeats) fail(label + ' must be between 1 and ' + maxSeats + '.');
  return result;
}

function items(value, label, max, min = 0) {
  if (!Array.isArray(value) || value.length < min || value.length > max || value.some(item => !item || typeof item !== 'object')) fail('Invalid ' + label + ' list.');
  const ids = value.map(item => text(item.id, 'Item ID', 50));
  if (ids.some(id => !/^[\w-]+$/.test(id)) || new Set(ids).size !== ids.length) fail('Invalid item IDs.');
  return value;
}

export function eventInput(input) {
  const starts = date(input.starts, 'event start');
  const ends = date(input.ends, 'event end');
  const opens = date(input.opens, 'registration start');
  const closes = date(input.closes, 'registration end');
  if (ends <= starts) fail('Event end must be after its start.');
  if (closes <= opens || closes > ends) fail('Registration must close after it opens and by the event end.');
  if (!['Online', 'In person'].includes(input.mode)) fail('Choose an event format.');
  const sections = items(input.sections, 'sections', 14).map(item => ({
    id: item.id.trim(), title: text(item.title, 'Section title', 80),
    content: text(item.content, 'Section content', 1800, false), image: media(item.image),
  }));
  const fields = items(input.fields, 'fields', 14).map(item => {
    if (!fieldTypes.includes(item.type)) fail('Choose a valid field type.');
    const options = optionTypes.includes(item.type) && Array.isArray(item.options)
      ? item.options.map(option => text(option, 'Option', 40)) : [];
    if (optionTypes.includes(item.type) && (options.length < 2 || options.length > 8 || new Set(options).size !== options.length)) fail('Choice fields need 2–8 distinct options.');
    return { id: item.id.trim(), label: text(item.label, 'Field label', 60), type: item.type, required: item.required === true, options };
  });
  const tickets = items(input.tickets, 'tickets', 12, 1).map(item => ({
    id: item.id.trim(), name: text(item.name, 'Ticket name', 60), capacity: count(item.capacity, 'Ticket capacity'), sold: 0,
  }));
  if (new Set(tickets.map(ticket => ticket.name.toLowerCase())).size !== tickets.length) fail('Ticket names must be unique.');
  return {
    name: text(input.name, 'Event name', 120), description: text(input.description, 'Description', 1200),
    category: text(input.category, 'Category', 60), mode: input.mode, starts, ends,
    venue: text(input.venue, 'Venue or online location', 200), organizer: text(input.organizer, 'Organizer', 120),
    contact: email(input.contact), banner: media(input.banner), logo: media(input.logo),
    headline: text(input.headline, 'Headline', 120, false), highlights: text(input.highlights, 'Highlights', 700, false),
    color: /^#[a-f0-9]{6}$/i.test(input.color) ? input.color : '#234b3c',
    font: input.font === 'serif' ? 'serif' : 'sans', layout: input.layout === 'feature' ? 'feature' : 'classic',
    sections, fields, tickets, limit: count(input.limit, 'Event limit'), opens, closes,
  };
}

export function registrationInput(event, input) {
  let answers;
  try { answers = validateAnswers(event.fields, input.answers); }
  catch (error) { fail(error.message); }
  return {
    name: text(input.name, 'Full name', 120), email: email(input.email), phone: phone(input.phone, false),
    ticketId: text(input.ticketId, 'Ticket category', 50), answers,
  };
}
