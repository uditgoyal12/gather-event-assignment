import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api';

export function useResource(path) {
  const [state, setState] = useState({});
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api(path, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ path, revision, data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ path, revision, error });
    });
    return () => controller.abort();
  }, [path, revision]);
  const current = state.path === path && state.revision === revision;
  return { data: current ? state.data : undefined, error: current ? state.error : undefined,
    reload: () => setRevision(value => value + 1) };
}

export function Brand() {
  return <Link className="brand" to="/"><span aria-hidden="true">✳</span> gather<span className="brand-dot">.</span></Link>;
}

export function Alert({ error }) {
  return error ? <p className="alert" role="alert">{error.message || error}</p> : null;
}

export function Loading() {
  return <p className="empty" role="status">Loading…</p>;
}

export function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

export function Upload({ label, value, onChange, onBusy = () => {} }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function upload(event) {
    const image = event.target.files[0];
    if (!image) return;
    event.target.value = '';
    setBusy(true);
    onBusy(1);
    setError('');
    try {
      const body = new FormData();
      body.set('image', image);
      const response = await api('/uploads', { method: 'POST', body });
      onChange(response.path);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); onBusy(-1); }
  }
  return <div className="upload">
    <Field label={label}><input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={upload} /></Field>
    {busy && <small role="status">Uploading…</small>}
    {value && <div className="media-preview"><img src={value} alt="" /><button type="button" className="text-button" onClick={() => onChange('')} disabled={busy}>Remove image</button></div>}
    <Alert error={error} />
  </div>;
}


