import React, { useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { fieldTypes, optionTypes, sectionTitles, maxSeats } from '../shared/rules';
import { api, istInput, toIst } from './api';
import { Alert, Field, Upload } from './ui';
import { LandingPage } from './public';

const steps = ['Event details', 'Landing page', 'Registration form', 'Tickets & capacity'];
const dateKeys = ['starts', 'ends', 'opens', 'closes'];

function initialEvent(event, organization) {
  if (event) return {
    ...event, ...Object.fromEntries(dateKeys.map(key => [key, istInput(event[key])])),
    fields: event.fields.map(field => ({ ...field, optionsText: field.options.join('\n') })),
  };
  const now = Date.now();
  return {
    name: '', description: '', category: '', mode: 'In person', venue: '',
    organizer: organization.name, contact: organization.email, banner: '', logo: '',
    starts: istInput(now + 86400000 * 7), ends: istInput(now + 86400000 * 7 + 3600000 * 2),
    opens: istInput(now), closes: istInput(now + 86400000 * 7),
    headline: '', highlights: '', color: '#234b3c', font: 'sans', layout: 'classic',
    sections: [], fields: [], limit: 100,
    tickets: [{ id: crypto.randomUUID(), name: 'General Admission', capacity: 100, sold: 0 }],
  };
}

export function EventEditor({ event }) {
  const organization = useOutletContext();
  const [form, setForm] = useState(() => initialEvent(event, organization));
  const [step, setStep] = useState(0);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [error, setError] = useState('');
  const [draggedSection, setDraggedSection] = useState(null);
  const navigate = useNavigate();
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const bind = key => ({ value: form[key], onChange: event => set(key, event.target.value) });
  const trackUpload = delta => setUploads(value => value + delta);

  function changeList(list, transform) {
    setForm(current => ({ ...current, [list]: transform(current[list]) }));
  }
  function changeItem(list, id, key, value) {
    changeList(list, items => items.map(item => item.id === id ? { ...item, [key]: value } : item));
  }
  function removeItem(list, id) {
    changeList(list, items => items.filter(item => item.id !== id));
  }
  function addItem(list, defaults) {
    changeList(list, items => [...items, { id: crypto.randomUUID(), ...defaults }]);
  }
  function moveSection(index, direction) {
    changeList('sections', items => {
      const result = [...items];
      const destination = index + direction;
      const [section] = result.splice(index, 1);
      result.splice(destination, 0, section);
      return result;
    });
  }

  function payload() {
    return {
      ...form, ...Object.fromEntries(dateKeys.map(key => [key, toIst(form[key])])),
      fields: form.fields.map(field => ({
        ...field, options: field.optionsText.split('\n').map(option => option.trim()).filter(Boolean),
      })),
    };
  }

  function goTo(index) {
    setError('');
    if (index > 0) {
      if (!form.starts || !form.ends) {
        setStep(0);
        setError('Enter the event start and end times in IST.');
        window.scrollTo({ top: 0, behavior: 'instant' });
        return false;
      }
      if (form.ends <= form.starts) {
        setStep(0);
        setError('Set Ends (IST) to a date and time after Starts (IST).');
        window.scrollTo({ top: 0, behavior: 'instant' });
        return false;
      }
    }
    setStep(index);
    window.scrollTo({ top: 0, behavior: 'instant' });
    return true;
  }
  async function submit(eventObject) {
    eventObject.preventDefault();
    if (busy || uploads) return;
    if (step < steps.length - 1) return goTo(step + 1);
    if (!goTo(step)) return;
    if (!form.opens || !form.closes || form.closes <= form.opens || form.closes > form.ends) {
      setError('Set Registration closes (IST) after registration opens and no later than the event end.');
      return;
    }
    setBusy(true);
    try {
      const result = await api(event ? '/events/' + event._id : '/events', {
        method: event ? 'PUT' : 'POST', body: payload(),
      });
      navigate('/dashboard/events/' + (event?._id || result._id));
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  const back = event ? '/dashboard/events/' + event._id : '/dashboard';
  return <>
    <Link className="back" to={back}>← {event ? 'Event overview' : 'Dashboard'}</Link>
    <div className="page-heading"><div><p className="eyebrow">Organizer workspace</p><h1>{event ? 'Edit event' : 'Create an event'}</h1></div>
      <button className="secondary" type="button" onClick={() => setPreview(value => !value)}>{preview ? 'Back to editor' : 'Preview landing page'}</button></div>
    {preview ? <div className="preview-frame"><p className="preview-label">Draft preview</p><LandingPage event={payload()} preview /></div> :
      <div className="editor-grid">
      <nav className="steps" aria-label="Event builder steps">{steps.map((label, index) =>
        <button key={label} type="button" aria-current={step === index ? 'step' : undefined} onClick={() => goTo(index)}><span>{index + 1}</span>{label}</button>)}</nav>
      <form className="panel editor" onSubmit={submit}>
        <h2>{steps[step]}</h2>
        <Alert error={error} />
        {step === 0 && <>
          <Field label="Event name"><input required maxLength={120} {...bind('name')} /></Field>
          <Field label="Event description"><textarea required maxLength={1200} {...bind('description')} /></Field>
          <div className="columns">
            <Field label="Category"><input required placeholder="Technology, community, arts…" maxLength={60} {...bind('category')} /></Field>
            <Field label="Format"><select {...bind('mode')}><option>In person</option><option>Online</option></select></Field>
            <Field label="Starts (IST)"><input required type="datetime-local" {...bind('starts')} /></Field>
            <Field label="Ends (IST)"><input required type="datetime-local" {...bind('ends')} /></Field>
          </div>
          <Field label="Venue or online location"><input required maxLength={200} {...bind('venue')} /></Field>
          <div className="columns">
            <Field label="Organizer name"><input required maxLength={120} {...bind('organizer')} /></Field>
            <Field label="Contact email"><input required type="email" maxLength={200} {...bind('contact')} /></Field>
            <Upload label="Event banner" value={form.banner} onChange={value => set('banner', value)} onBusy={trackUpload} />
            <Upload label="Event logo" value={form.logo} onChange={value => set('logo', value)} onBusy={trackUpload} />
          </div>
        </>}
        {step === 1 && <>
          <Field label="Page headline (optional)"><input maxLength={120} placeholder={form.name || 'Uses your event name by default'} {...bind('headline')} /></Field>
          <Field label="Event highlights (optional)"><textarea maxLength={700} {...bind('highlights')} /></Field>
          <div className="columns columns-three">
            <Field label="Accent color"><input type="color" {...bind('color')} /></Field>
            <Field label="Typography"><select {...bind('font')}><option value="sans">Sans serif</option><option value="serif">Serif headings</option></select></Field>
            <Field label="Template"><select {...bind('layout')}><option value="classic">Classic</option><option value="feature">Feature</option></select></Field>
          </div>
          <Upload label="Landing banner" value={form.banner} onChange={value => set('banner', value)} onBusy={trackUpload} />
          <div className="section-heading"><h3>Page sections</h3>
          <select aria-label="Add a section" value="" disabled={form.sections.length >= 14} onChange={event => addItem('sections', { title: event.target.value, content: '', image: '' })}>
            <option value="" disabled>Add a section</option>{[...sectionTitles, 'Custom section'].map(title => <option key={title}>{title}</option>)}
          </select></div>
          {form.sections.length === 0 && <p className="empty">Add sections to tell visitors more about the event.</p>}
          {form.sections.map((section, index) => <div className={'item-editor' + (draggedSection === section.id ? ' section-dragging' : '')} key={section.id}
            onDragOver={event => {
              if (event.dataTransfer.types.includes('application/x-gather-section')) event.preventDefault();
            }}
            onDrop={event => {
              const sectionId = event.dataTransfer.getData('application/x-gather-section');
              if (!sectionId) return;
              event.preventDefault();
              const from = form.sections.findIndex(item => item.id === sectionId);
              if (from >= 0 && from !== index) moveSection(from, index - from);
              setDraggedSection(null);
            }}>
            <div className="section-heading"><strong>Section {index + 1}</strong><div className="actions">
              <button type="button" className="secondary small" aria-label="Move section up" disabled={index === 0} onClick={() => moveSection(index, -1)}>↑</button>
              <span className="drag-handle" draggable="true" title="Drag to reorder section"
                onDragStart={event => {
                  event.dataTransfer.setData('application/x-gather-section', section.id);
                  event.dataTransfer.effectAllowed = 'move';
                  setDraggedSection(section.id);
                }}
                onDragEnd={() => setDraggedSection(null)} aria-hidden="true">⠿</span>
              <button type="button" className="secondary small" aria-label="Move section down" disabled={index === form.sections.length - 1} onClick={() => moveSection(index, 1)}>↓</button>
              <button type="button" className="text-button danger" onClick={() => removeItem('sections', section.id)}>Remove</button>
            </div></div>
            <Field label="Section title"><input required maxLength={80} value={section.title} onChange={event => changeItem('sections', section.id, 'title', event.target.value)} /></Field>
            <Field label="Content"><textarea maxLength={1800} value={section.content} onChange={event => changeItem('sections', section.id, 'content', event.target.value)} /></Field>
            <Upload label="Section image" value={section.image} onChange={value => changeItem('sections', section.id, 'image', value)} onBusy={trackUpload} />
          </div>)}
        </>}
        {step === 2 && <>
          <p className="muted">Every form collects full name and email. Phone is optional.</p>
          {form.fields.map(field => <div className="item-editor" key={field.id}>
            <div className="columns">
              <Field label="Field label"><input required maxLength={60} value={field.label} onChange={event => changeItem('fields', field.id, 'label', event.target.value)} /></Field>
              <Field label="Field type"><select value={field.type} onChange={event => changeItem('fields', field.id, 'type', event.target.value)}>{fieldTypes.map(type => <option key={type}>{type}</option>)}</select></Field>
            </div>
            {optionTypes.includes(field.type) && <Field label="Options (one per line, 2–8 distinct options)"><textarea required value={field.optionsText} onChange={event => changeItem('fields', field.id, 'optionsText', event.target.value)} /></Field>}
            <div className="section-heading"><label className="choice"><input type="checkbox" checked={field.required} onChange={event => changeItem('fields', field.id, 'required', event.target.checked)} /> Required</label>
            <button className="text-button danger" type="button" onClick={() => removeItem('fields', field.id)}>Remove field</button></div>
          </div>)}
          <button type="button" className="secondary" disabled={form.fields.length >= 14} onClick={() => addItem('fields', { label: '', type: 'short text', required: false, optionsText: '' })}>＋ Add field</button>
        </>}
        {step === 3 && <>
          <div className="columns">
            <Field label="Registration opens (IST)"><input required type="datetime-local" {...bind('opens')} /></Field>
            <Field label="Registration closes (IST)"><input required type="datetime-local" {...bind('closes')} /></Field>
          </div>
          <Field label="Total capacity"><input required type="number" min={Math.max(1, event?.registered || 0)} max={maxSeats} {...bind('limit')} /></Field>
          <div className="section-heading"><h3>Free ticket categories</h3><button className="secondary small" type="button" disabled={form.tickets.length >= 12} onClick={() => addItem('tickets', { name: '', capacity: 10, sold: 0 })}>＋ Add ticket</button></div>
          {form.tickets.map(ticket => <div className="item-editor" key={ticket.id}><div className="columns">
            <Field label="Ticket name"><input required maxLength={60} value={ticket.name} onChange={event => changeItem('tickets', ticket.id, 'name', event.target.value)} /></Field>
            <Field label="Ticket capacity"><input required type="number" min={Math.max(1, ticket.sold)} max={maxSeats} value={ticket.capacity} onChange={event => changeItem('tickets', ticket.id, 'capacity', event.target.value)} /></Field>
          </div><button type="button" className="text-button danger" disabled={form.tickets.length === 1 || ticket.sold > 0} onClick={() => removeItem('tickets', ticket.id)}>Remove ticket</button></div>)}
        </>}
        <div className="editor-footer">
          {step > 0 ? <button type="button" className="secondary" onClick={() => goTo(step - 1)}>Back</button> : <Link to={back}>Cancel</Link>}
          <button disabled={busy || uploads > 0}>{busy ? 'Saving…' : step < steps.length - 1 ? 'Continue →' : event ? 'Save changes' : 'Save draft'}</button>
        </div>
      </form></div>}
  </>;
}
