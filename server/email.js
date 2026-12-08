import { mkdir, writeFile } from 'node:fs/promises';
import nodemailer from 'nodemailer';

export async function emailConfirmation(event, registration, link) {
  const to = registration.email;
  const subject = 'Registration confirmed for ' + event.name.replace(/[\r\n]+/g, ' ');
  const ticket = event.tickets.find(item => item.id === registration.ticketId);
  const text = [
    'Hi ' + registration.name + ',', '',
    'You are registered for ' + event.name + '.',
    'Ticket: ' + ticket.name,
    'Registration ID: ' + registration.id,
    'Starts: ' + new Date(event.starts).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
    'Location: ' + event.venue,
    'Confirmation: ' + link,
  ].join('\n');
  if (!process.env.SMTP_HOST) {
    if (process.env.VERCEL) return 'unconfigured';
    await mkdir('instance/outbox', { recursive: true });
    await writeFile('instance/outbox/' + registration.id + '.txt', 'To: ' + to + '\nSubject: ' + subject + '\n\n' + text);
    return 'outbox';
  }
  const port = Number(process.env.SMTP_PORT || 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465,
    requireTLS: port !== 465,
    auth: process.env.SMTP_USERNAME ? { user: process.env.SMTP_USERNAME, pass: process.env.SMTP_PASSWORD } : undefined,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
  });
  await transport.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USERNAME, to, subject, text });
  return 'sent';
}
