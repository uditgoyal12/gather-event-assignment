import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { api } from './api';
import { Alert, Brand, Field, Loading, Upload, useResource } from './ui';
import { Dashboard, ManageEvent } from './organizer';
import { EventEditor } from './editor';
import { Confirmation, PublicEvent } from './public';
import { Admin } from './admin';
import { phonePattern } from '../shared/rules';
import './styles.css';

function Home() {
  return <><header className="topbar"><Brand /><nav><Link to="/login">Sign in</Link><Link className="button small" to="/signup">Get started</Link></nav></header>
    <main className="welcome">
      <div><p className="eyebrow">Event management for organizers</p><h1>Bring good<br />people together<span>.</span></h1>
      <p className="intro">Create an event page, open free registrations, and manage your guest list in one workspace.</p>
      <div className="actions"><Link className="button" to="/signup">Create your workspace <span aria-hidden="true">↗</span></Link><Link to="/login">Sign in</Link></div></div>
      <div className="welcome-art" aria-hidden="true"><div className="orbit one" /><div className="orbit two" /><div className="orbit three" /><div className="art-star">✳</div></div>
    </main></>;
}

function Auth({ signup }) {
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const bind = key => ({ value: form[key] ?? '', onChange: event => set(key, event.target.value) });

  async function submit(event) {
    event.preventDefault();
    if (uploads || busy) return;
    if (signup && (!phonePattern.test(form.phone?.trim()) || form.phone.replace(/\D/g, '').length < 7)) {
      setError('Enter a valid phone number.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api(signup ? '/auth/signup' : '/auth/login', { method: 'POST', body: form });
      navigate('/dashboard', { replace: true });
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  return <><header className="topbar"><Brand /></header><main className="auth-wrap">
    <form className="panel auth" onSubmit={submit}>
      <p className="eyebrow">Organizer workspace</p>
      <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
      {signup && <Field label="Organization name"><input required maxLength={120} {...bind('name')} /></Field>}
      <Field label="Email"><input autoComplete="email" required type="email" maxLength={200} {...bind('email')} /></Field>
      {signup && <Field label="Phone"><input required type="tel" maxLength={20} {...bind('phone')} /></Field>}
      <Field label="Password"><input required minLength={signup ? 8 : undefined} maxLength={128} autoComplete={signup ? 'new-password' : 'current-password'} type="password" {...bind('password')} /></Field>
      {signup && <><Field label="Organization description (optional)"><textarea maxLength={600} {...bind('description')} /></Field>
        <Upload label="Organization logo (optional)" value={form.logo} onChange={value => set('logo', value)} onBusy={delta => setUploads(count => count + delta)} /></>}
      <Alert error={error} />
      <button disabled={busy || uploads > 0}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button>
      <p className="muted">{signup ? 'Already have an account?' : 'New to Gather?'} <Link to={signup ? '/login' : '/signup'}>{signup ? 'Sign in' : 'Create an account'}</Link></p>
    </form>
  </main></>;
}

function Workspace() {
  const { data: organization, error } = useResource('/auth/me');
  const [logoutError, setLogoutError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  if (error?.status === 401) return <Navigate to="/login" replace />;
  if (error) return <Alert error={error} />;
  if (!organization) return <Loading />;
  async function logout() {
    setBusy(true);
    setLogoutError('');
    try {
      await api('/auth/logout', { method: 'POST' });
      navigate('/login', { replace: true });
    } catch (error) { setLogoutError(error.message); }
    finally { setBusy(false); }
  }
  return <><header className="topbar"><Brand /><nav><Link to="/dashboard">Dashboard</Link>
    <span className="organization">{organization.logo && <img src={organization.logo} alt="" />}{organization.name}</span>
    <button type="button" className="button secondary small" disabled={busy} onClick={logout}>{busy ? 'Signing out…' : 'Sign out'}</button>
  </nav></header><main className="shell"><Alert error={logoutError} /><Outlet context={organization} /></main></>;
}

function EditRoute() {
  const { id } = useParams();
  const { data, error } = useResource(id && '/events/' + id);
  if (error) return <Alert error={error} />;
  if (id && !data) return <Loading />;
  return <EventEditor key={id || 'new'} event={data} />;
}

function App() {
  return <Routes>
    <Route path="/" element={<Home />} />
    <Route path="/login" element={<Auth key="login" />} />
    <Route path="/signup" element={<Auth key="signup" signup />} />
    <Route path="/admin" element={<Admin />} />
    <Route element={<Workspace />}>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/dashboard/new" element={<EditRoute />} />
      <Route path="/dashboard/events/:id" element={<ManageEvent />} />
      <Route path="/dashboard/events/:id/edit" element={<EditRoute />} />
    </Route>
    <Route path="/event/:slug" element={<PublicEvent />} />
    <Route path="/event/:slug/confirmation/:receipt" element={<Confirmation />} />
    <Route path="*" element={<main className="shell"><h1>Page not found</h1><Link to="/">Back to Gather</Link></main>} />
  </Routes>;
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
