import React, { useState } from 'react';
import { api } from './api';
import { Alert, Brand, Field, Loading, useResource } from './ui';

export function Admin() {
  const { data, error, reload } = useResource('/admin/overview');
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  async function request(path, method, body) {
    setFailure('');
    setBusy(true);
    try {
      await api('/admin' + path, { method, body });
      reload();
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }
  function signIn(event) {
    event.preventDefault();
    request('/login', 'POST', Object.fromEntries(new FormData(event.currentTarget)));
  }
  const names = new Map(data?.organizations.map(organization => [organization._id, organization.name]));
  return <><header className="topbar"><Brand /><span>Platform Admin</span></header>
    <main className="shell stack">
      <Alert error={failure} />
      {error?.status === 401 ? <div className="auth-wrap"><form className="panel auth" onSubmit={signIn}>
        <h1>Admin sign in</h1>
        <Field label="Email"><input name="email" type="email" autoComplete="username" required /></Field>
        <Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field>
        <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form></div> : error ? <Alert error={error} /> : !data ? <Loading /> : <>
        <div className="page-heading"><div><h1>Platform overview</h1><p>{data.registered} total registrations</p></div>
          <button className="secondary" disabled={busy} onClick={() => request('/logout', 'POST')}>Sign out</button></div>
        <section className="panel"><h2>Organizations</h2>
          {data.organizations.length === 0 ? <p className="empty">No organizations yet.</p> :
            <ul className="event-list">{data.organizations.map(row => <li className="section-heading" key={row._id}>
              <div><strong>{row.name}</strong><small>{row.email} · {row.disabled ? 'Deactivated' : 'Active'}</small></div>
              <button className="secondary small" disabled={busy} onClick={() => request('/organizations/' + row._id, 'PATCH', { disabled: !row.disabled })}>
                {row.disabled ? 'Activate' : 'Deactivate'}
              </button>
            </li>)}</ul>}
        </section>
        <section className="panel"><h2>Events</h2>
          {data.events.length === 0 ? <p className="empty">No events yet.</p> :
            <ul className="event-list">{data.events.map(row => <li className="section-heading" key={row._id}>
              <div><strong>{row.name}</strong><small>{names.get(row.owner)} · {row.moderated ? 'Taken down' : row.status} · {row.registered} registrations</small></div>
              <button className="secondary small" disabled={busy} onClick={() => request('/events/' + row._id, 'PATCH', { moderated: !row.moderated })}>
                {row.moderated ? 'Restore' : 'Take down'}
              </button>
            </li>)}</ul>}
        </section>
      </>}
    </main></>;
}
