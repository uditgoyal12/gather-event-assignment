export const fieldTypes = ['short text', 'long text', 'email', 'phone', 'number', 'dropdown', 'radio', 'checkbox', 'date'];
export const optionTypes = ['dropdown', 'radio', 'checkbox'];
export const sectionTitles = ['About the Event', 'Event Schedule', 'Speakers / Guests', 'Sponsors', 'Venue Details', 'FAQs', 'Contact Information'];
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const phonePattern = /^\+?[0-9][0-9 ()-]{6,18}$/;
export const maxSeats = 500;

export function registrationStatus(event, now = new Date()) {
  if (event.status !== 'published' || event.closed) return 'Registration is closed.';
  if (now < new Date(event.opens)) return 'Registration has not opened yet.';
  if (now >= new Date(event.closes)) return 'Registration has ended.';
  if (event.registered >= event.limit || event.tickets.every(ticket => ticket.sold >= ticket.capacity)) {
    return 'This event is sold out.';
  }
  return '';
}

export function validateAnswers(fields, answers) {
  return fields.map(field => {
    const raw = answers?.[field.id];
    const value = field.type === 'checkbox' ? (raw ?? []) : (typeof raw === 'string' ? raw.trim() : raw ?? '');
    const empty = value === '' || (Array.isArray(value) && value.length === 0);
    const fail = message => { throw new Error(field.label + ' ' + message); };
    if (empty && field.required) fail('is required.');
    if (field.type === 'checkbox') {
      if (!Array.isArray(value) || new Set(value).size !== value.length || value.some(item => !field.options.includes(item))) {
        fail('contains an invalid option.');
      }
    } else {
      if (typeof value !== 'string' || value.length > 400) fail('must be at most 400 characters.');
      if (!empty && optionTypes.includes(field.type) && !field.options.includes(value)) fail('contains an invalid option.');
      if (!empty && field.type === 'email' && !emailPattern.test(value)) fail('must be a valid email.');
      if (!empty && field.type === 'phone' && (!phonePattern.test(value) || value.replace(/\D/g, '').length < 7)) fail('must be a valid phone number.');
      if (!empty && field.type === 'number' && (!/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value)))) fail('must be a number.');
      if (!empty && field.type === 'date') {
        const date = new Date(value);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(+date) || date.toISOString().slice(0, 10) !== value) fail('must be a valid date.');
      }
    }
    return { label: field.label, value };
  });
}
