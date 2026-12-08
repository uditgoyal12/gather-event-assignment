import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { registrationStatus, validateAnswers, phonePattern } from '../shared/rules';
import { api, dateTime } from './api';
import { Alert, Brand, Field, Loading, useResource } from './ui';

const htmlTypes = { email: 'email', phone: 'tel', number: 'number', date: 'date' };

function CustomField({ field, value, onChange }) {
  const label = field.label + (field.required ? ' *' : '');
  if (['checkbox', 'radio'].includes(field.type)) {
    const checkbox = field.type === 'checkbox';
    return <fieldset className="choice-group"><legend>{label}</legend>
      {field.options.map(option => <label className="choice" key={option}>
        <input type={field.type} name={field.id} value={option}
          required={!checkbox && field.required} checked={checkbox ? (value || []).includes(option) : value === option}
          onChange={event => onChange(checkbox
            ? (event.target.checked ? [...(value || []), option] : (value || []).filter(item => item !== option))
            : option)} />{option}
      </label>)}
    </fieldset>;
  }
  const props = { required: field.required, value: value ?? '', onChange: event => onChange(event.target.value) };
  if (field.type === 'dropdown') return <Field label={label}><select {...props}>
    <option value="">Select an option</option>{field.options.map(option => <option key={option}>{option}</option>)}</select></Field>;
  if (field.type === 'long text') return <Field label={label}><textarea maxLength={400} {...props} /></Field>;
  return <Field label={label}><input type={htmlTypes[field.type] || 'text'} step={field.type === 'number' ? 'any' : undefined} maxLength={400} {...props} /></Field>;
}

function RegistrationForm({ event, preview, unavailable, refresh }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', ticketId: '', answers: {} });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const bind = key => ({ value: form[key], onChange: event => setForm(current => ({ ...current, [key]: event.target.value })) });

  async function register(submitEvent) {
    submitEvent.preventDefault();
    if (preview || unavailable || busy) return;
    setError('');
    setBusy(true);
    try {
      const phone = form.phone.trim();
      if (phone && (!phonePattern.test(phone) || phone.replace(/\D/g, '').length < 7)) throw new Error('Enter a valid phone number.');
      validateAnswers(event.fields, form.answers);
      const result = await api('/public/' + event.slug + '/register', { method: 'POST', body: form });
      navigate(result.path, { state: { delivery: result.delivery } });
    } catch (error) {
      setError(error.message);
      if (error.status === 409) refresh?.();
    } finally { setBusy(false); }
  }
  return <form className="panel register-card" id="register" onSubmit={register}>
    <p className="eyebrow">Free registration</p><h2>Reserve your spot</h2>
    {unavailable && <p className="empty" role="status">{unavailable}</p>}
    {(!unavailable || preview) && <>
      <Field label="Full name *"><input required autoComplete="name" maxLength={120} {...bind('name')} /></Field>
      <Field label="Email *"><input required autoComplete="email" type="email" maxLength={200} {...bind('email')} /></Field>
      <Field label="Phone (optional)"><input autoComplete="tel" type="tel" maxLength={20} {...bind('phone')} /></Field>
      {event.fields.map(field => <CustomField key={field.id} field={field} value={form.answers[field.id]}
        onChange={value => setForm(current => ({ ...current, answers: { ...current.answers, [field.id]: value } }))} />)}
      <Field label="Ticket category *"><select required {...bind('ticketId')}><option value="">Choose a ticket</option>
        {event.tickets.map(ticket => {
          const remaining = Math.max(0, Math.min(ticket.capacity - ticket.sold, event.limit - (event.registered || 0)));
          return <option key={ticket.id} value={ticket.id} disabled={!remaining}>{ticket.name || 'Untitled ticket'} · {remaining} left</option>;
        })}
      </select></Field>
      <button type="submit" disabled={preview || busy}>{busy ? 'Reserving…' : preview ? 'Registration preview' : 'Confirm registration'}</button>
    </>}
    <Alert error={error} />
  </form>;
}

export function LandingPage({ event, preview = false, refresh }) {
  const unavailable = preview ? '' : event.registrationStatus ?? registrationStatus(event);
  const seats = Math.max(0, Math.min(event.limit - (event.registered || 0), event.tickets.reduce((total, ticket) => total + ticket.capacity - ticket.sold, 0)));
  return <div className={'landing ' + event.layout + (event.font === 'serif' ? ' serif' : '')} style={{ '--event-accent': event.color }}>
    <header className="landing-hero">
      <div className="hero-content">
        {event.logo && <img src={event.logo} className="event-logo" alt="" />}
        <p className="eyebrow">{event.category || 'Event'} · {event.mode}</p>
        <h1>{event.headline || event.name || 'Your event headline'}</h1>
        <p>{event.description || 'Your event description appears here.'}</p>
        {event.starts && <p className="event-date">{dateTime(event.starts)}{event.ends && <> – {dateTime(event.ends)}</>}</p>}
        <p className="event-date">{event.venue}</p>
        {!unavailable && <a className="button" href="#register">Register for free ↓</a>}
      </div>
      {event.banner ? <img className="event-banner" src={event.banner} alt="" /> : <div className="event-placeholder" aria-hidden="true">✳</div>}
    </header>
    <div className="landing-body">
      <div className="landing-sections">
        {event.highlights && <section><h2>Highlights</h2><p>{event.highlights}</p></section>}
        {event.sections.map(section => <section key={section.id}><h2>{section.title}</h2><p>{section.content}</p>{section.image && <img src={section.image} alt="" />}</section>)}
        <section><h2>Event details</h2><p>{event.mode} · {event.venue}</p><p>Organized by {event.organizer}</p>
          {event.contact && <a href={'mailto:' + event.contact}>{event.contact}</a>}</section>
        <section><h2>Tickets</h2><p>{seats} seats available across {event.tickets.length} {event.tickets.length === 1 ? 'category' : 'categories'}.</p></section>
      </div>
      <RegistrationForm event={event} preview={preview} unavailable={unavailable} refresh={refresh} />
    </div>
  </div>;
}

export function PublicEvent() {
  const { slug } = useParams();
  const { data, error, reload } = useResource('/public/' + encodeURIComponent(slug));
  const [event, setEvent] = useState(null);
  React.useEffect(() => { if (data) setEvent(data); }, [data]);
  const current = data || (event?.slug === slug ? event : null);
  return <><header className="topbar"><Brand /></header><main className="shell">
    {error ? <Alert error={error} /> : current ? <LandingPage key={slug} event={current} refresh={reload} /> : <Loading />}
  </main></>;
}

export function Confirmation() {
  const { slug, receipt } = useParams();
  const { state } = useLocation();
  const { data, error } = useResource('/public/' + encodeURIComponent(slug) + '/confirmation/' + encodeURIComponent(receipt));
  return <><header className="topbar"><Brand /></header><main className="auth-wrap">
    {error ? <Alert error={error} /> : !data ? <Loading /> : <div className="panel confirmation">
      <div className="confirmation-mark" aria-hidden="true">✓</div>
      <h1>{data.status === 'cancelled' ? 'Event cancelled' : 'Registration confirmed'}</h1>
      <p>{data.name}, your registration for <strong>{data.event}</strong> is on record.</p>
      <dl><dt>Registration ID</dt><dd>{data.id}</dd><dt>Ticket</dt><dd>{data.ticket}</dd><dt>Begins</dt><dd>{dateTime(data.starts)}</dd><dt>Location</dt><dd>{data.venue}</dd></dl>
      {state?.delivery === 'sent' && <p>We sent a confirmation to your email.</p>}
      {state?.delivery === 'outbox' && <p className="muted">Confirmation saved in the local email outbox.</p>}
      {state?.delivery === 'failed' && <Alert error="Email delivery failed. Keep this page or save your registration ID." />}
      {state?.delivery === 'unconfigured' && <p className="muted">Email is unavailable. Download your ticket or save this receipt link.</p>}
      <div className="actions">
        {data.status !== 'cancelled' && <a className="button" href={'/api/public/' + encodeURIComponent(slug) + '/confirmation/' + encodeURIComponent(receipt) + '/ticket.pdf'}>Download QR ticket</a>}
        {data.status === 'published' && <Link className="button secondary" to={'/event/' + slug}>Back to event</Link>}
      </div>
    </div>}
  </main></>;
}
