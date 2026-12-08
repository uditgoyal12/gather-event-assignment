import React, { useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { api, dateTime } from './api';
import { Alert, Field, Loading, useResource } from './ui';

function Stats({ items }) {
  return <div className="stats">{items.map(([label, number]) => <div className="panel stat" key={label}><span>{label}</span><strong>{number}</strong></div>)}</div>;
}

function EventsList({ title, events }) {
  return <section className="panel"><h2>{title}</h2>
    {events.length ? <ul className="event-list">{events.map(event =>
      <li key={event._id}><Link to={'/dashboard/events/' + event._id}>
        <div><strong>{event.name}</strong><small>{event.category} · {dateTime(event.starts)}</small></div>
        <span className={'pill ' + event.status}>{event.status}</span>
      </Link></li>)}</ul> : <p className="empty">No {title.toLowerCase()} yet.</p>}
  </section>;
}

export function Dashboard() {
  const organization = useOutletContext();
  const { data, error } = useResource('/events');
  if (error) return <Alert error={error} />;
  if (!data) return <Loading />;
  const now = Date.now();
  const active = data.events.filter(event => event.status === 'published' && +new Date(event.ends) >= now);
  return <><div className="page-heading"><div><p className="eyebrow">{organization.name}</p><h1>Event dashboard</h1></div>
    <Link className="button" to="/dashboard/new">＋ Create event</Link></div>
    <Stats items={[
      ['Total events', data.events.length], ['Active events', active.length],
      ['Registrations', data.events.reduce((total, event) => total + event.registered, 0)],
    ]} />
    <div className="dashboard-grid"><div className="stack">
      <EventsList title="Upcoming events" events={data.events.filter(event => +new Date(event.ends) >= now)} />
      <EventsList title="Past events" events={data.events.filter(event => +new Date(event.ends) < now).reverse()} />
    </div><section className="panel"><h2>Recent registrations</h2>
      {data.recent.length ? <ul className="event-list">{data.recent.map(row => <li key={row.registrationId}>
        <strong>{row.name}</strong><small>{row.event} · {dateTime(row.createdAt)}</small>
      </li>)}</ul> : <p className="empty">New participants will appear here.</p>}
    </section></div>
  </>;
}

const defaultFilters = { q: '', ticket: '', from: '', to: '' };

function Participants({ event, endpoint, revision }) {
  const [inputs, setInputs] = useState(defaultFilters);
  const [filters, setFilters] = useState('');
  const [selected, setSelected] = useState(null);
  const { data, error } = useResource(endpoint + '/participants?rev=' + revision + '&' + filters);
  const bind = key => ({ value: inputs[key], onChange: event => setInputs(current => ({ ...current, [key]: event.target.value })) });
  const ticketName = id => event.tickets.find(ticket => ticket.id === id)?.name;
  const details = data?.find(row => row.id === selected);

  return <section className="panel"><div className="section-heading"><h2>Participants</h2>
    <a className="button secondary small" href={'/api' + endpoint + '/export?' + filters}>Export CSV</a></div>
    <form className="filters" onSubmit={submit => { submit.preventDefault(); setFilters(new URLSearchParams(inputs).toString()); setSelected(null); }}>
      <Field label="Search"><input placeholder="Name, email, or phone" {...bind('q')} /></Field>
      <Field label="Ticket"><select {...bind('ticket')}><option value="">All categories</option>{event.tickets.map(ticket => <option key={ticket.id} value={ticket.id}>{ticket.name}</option>)}</select></Field>
      <Field label="From (IST)"><input type="date" max={inputs.to || undefined} {...bind('from')} /></Field>
      <Field label="To (IST)"><input type="date" min={inputs.from || undefined} {...bind('to')} /></Field>
      <button type="submit">Apply</button><button type="button" className="secondary" onClick={() => { setInputs(defaultFilters); setFilters(''); setSelected(null); }}>Clear</button>
    </form>
    {error ? <Alert error={error} /> : !data ? <Loading /> : !data.length ? <p className="empty">No registrations match these filters.</p> :
      <div className="table-scroll"><table className="participants-table" role="table" aria-label="Event participants">
      <thead role="rowgroup"><tr role="row">{['Name', 'Email', 'Phone', 'Ticket', 'Registered', 'Details'].map(label => <th key={label} role="columnheader" scope="col">{label}</th>)}</tr></thead>
      <tbody role="rowgroup">{data.map(row => <tr key={row.id} role="row">
        <th role="rowheader" scope="row">{row.name}</th>
        <td role="cell"><span className="participant-label" aria-hidden="true">Email</span><span>{row.email}</span></td>
        <td role="cell"><span className="participant-label" aria-hidden="true">Phone</span><span>{row.phone || '—'}</span></td>
        <td role="cell"><span className="participant-label" aria-hidden="true">Ticket</span><span>{ticketName(row.ticketId)}</span></td>
        <td role="cell"><span className="participant-label" aria-hidden="true">Registered</span><span>{dateTime(row.createdAt)}</span></td>
        <td role="cell"><button type="button" className="text-button" aria-expanded={selected === row.id} onClick={() => setSelected(selected === row.id ? null : row.id)}>{selected === row.id ? 'Hide' : 'View'}</button></td></tr>)}</tbody></table></div>}
    {details && <div className="item-editor"><div className="section-heading"><h3>{details.name}</h3><button type="button" className="text-button" onClick={() => setSelected(null)}>Close details</button></div>
      <dl><dt>Registration ID</dt><dd>{details.id}</dd><dt>Email</dt><dd>{details.email}</dd><dt>Phone</dt><dd>{details.phone || '—'}</dd>
        <dt>Ticket</dt><dd>{ticketName(details.ticketId)}</dd><dt>Registered</dt><dd>{dateTime(details.createdAt)}</dd>
        {details.answers.map((answer, index) => <React.Fragment key={index}><dt>{answer.label}</dt><dd>{(Array.isArray(answer.value) ? answer.value.join(', ') : answer.value) || '—'}</dd></React.Fragment>)}
      </dl></div>}
  </section>;
}

export function ManageEvent() {
  const { id } = useParams();
  const endpoint = '/events/' + id;
  const resource = useResource(endpoint);
  const [lastEvent, setLastEvent] = useState(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const navigate = useNavigate();
  React.useEffect(() => { if (resource.data) setLastEvent(resource.data); }, [resource.data]);
  const event = resource.data || (lastEvent?._id === id ? lastEvent : null);

  async function action(name) {
    if (name === 'delete' && !window.confirm('Permanently delete this event?')) return;
    if (name === 'cancel' && !window.confirm('Cancel this event and remove its public page?')) return;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      if (name === 'delete') {
        await api(endpoint, { method: 'DELETE' });
        navigate('/dashboard');
      } else {
        await api(endpoint + '/status', { method: 'POST', body: { action: name } });
        setNotice('Event updated.');
        resource.reload();
        setRevision(value => value + 1);
      }
    } catch (error) { setActionError(error.message); }
    finally { setBusy(false); }
  }

  if (resource.error) return <Alert error={resource.error} />;
  if (!event) return <Loading />;
  const publicPath = '/event/' + event.slug;
  const remaining = Math.min(event.limit - event.registered, event.tickets.reduce((total, ticket) => total + ticket.capacity - ticket.sold, 0));
  const publishAction = event.status === 'published' ? 'unpublish' : 'publish';
  return <div className="stack"><Link className="back" to="/dashboard">← Dashboard</Link>
    <div className="page-heading compact"><div><p className="eyebrow">{event.category}</p><h1>{event.name}</h1><p className="muted">{dateTime(event.starts)} · {event.venue}</p></div>
      <Link className="button secondary" to={'/dashboard/events/' + id + '/edit'}>Edit event</Link></div>
    <section className="panel event-actions">
      <div className="section-heading"><h2>Publishing</h2><span className={'pill ' + event.status}>{event.status}</span></div>
      {event.status === 'published' && <p className="public-link"><Link target="_blank" rel="noreferrer" to={publicPath}>Open public page ↗</Link><input aria-label="Shareable event URL" readOnly value={new URL(publicPath, location.origin).href} onFocus={event => event.target.select()} /></p>}
      {event.status !== 'cancelled' && <div className="actions">
        <button type="button" disabled={busy} onClick={() => action(publishAction)}>{event.status === 'published' ? 'Unpublish' : 'Publish event'}</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => action(event.closed ? 'reopen' : 'close')}>{event.closed ? 'Reopen registration' : 'Close registration'}</button>
        <button type="button" className="secondary danger" disabled={busy} onClick={() => action('cancel')}>Cancel event</button>
      </div>}
      {event.registered === 0 && <button type="button" className="text-button danger" disabled={busy} onClick={() => action('delete')}>Delete event</button>}
      {busy && <p role="status">Updating event…</p>}
      {notice && <p role="status">{notice}</p>}
      <Alert error={actionError} />
    </section>
    <Stats items={[[ 'Registrations', event.registered ], [ 'Seats available', remaining ], [ 'Ticket categories', event.tickets.length ]]} />
    <section className="panel"><h2>Registration by ticket</h2>
      <ul className="event-list">{event.tickets.map(ticket => <li className="ticket-row" key={ticket.id}>
        <strong>{ticket.name}</strong><span>{ticket.sold} booked / {ticket.capacity} capacity</span>
        <progress value={ticket.sold} max={ticket.capacity} aria-label={ticket.name + ' booking progress'} />
      </li>)}</ul>
    </section>
    <Participants event={event} endpoint={endpoint} revision={revision} />
  </div>;
}
