import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Check, Clock3, Plus, RefreshCw, ShieldAlert } from 'lucide-react';

type Venue = { _id: string; name: string; code: string; timezone: string; status: 'active' | 'inactive' };
type Facility = { _id: string; name: string; code: string; type: string; capacity: number | null; status: 'active' | 'inactive' };
type EventStatus = 'draft' | 'planned' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
type EventRecord = {
  _id: string; name: string; code: string; type: string; description: string; status: EventStatus;
  startAt: string; endAt: string; timezone: string; expectedAttendance: number;
  venueId: string | { name: string; code: string }; facilityId?: string | { name: string; code: string; type: string } | null;
  statusHistory: Array<{ from: EventStatus | null; to: EventStatus; at: string; reason: string }>;
};
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };
type Props = { organizationId: string; accessToken: string; canWrite: boolean };
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';
const statuses: EventStatus[] = ['draft', 'planned', 'confirmed', 'in_progress', 'completed', 'cancelled'];
const transitions: Record<EventStatus, EventStatus[]> = {
  draft: ['planned', 'cancelled'], planned: ['draft', 'confirmed', 'cancelled'],
  confirmed: ['in_progress', 'cancelled'], in_progress: ['completed', 'cancelled'],
  completed: [], cancelled: [],
};
function localDateTime() {
  const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
async function request<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', 'Bearer ' + token);
  if (options.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(API_URL + '/api/v1' + path, { ...options, headers, credentials: 'include' });
  const payload = await response.json() as Envelope<T>;
  if (!response.ok || !payload.success || !payload.data) throw new Error(payload.error?.message ?? 'The event request could not be completed.');
  return payload.data;
}

export default function EventManagement({ organizationId, accessToken, canWrite }: Props) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [form, setForm] = useState({
    venueId: '', facilityId: '', name: '', code: '', type: 'conference', description: '',
    startAt: localDateTime(), endAt: '', timezone: 'Asia/Kolkata', expectedAttendance: '0',
  });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [venueResult, eventResult] = await Promise.all([
        request<{ venues: Venue[] }>(`/organizations/${organizationId}/venues?limit=100&status=active`, accessToken),
        request<{ events: EventRecord[] }>(`/organizations/${organizationId}/events?limit=100&sort=startAt&order=asc`, accessToken),
      ]);
      setVenues(venueResult.venues);
      setEvents(eventResult.events);
      setForm(value => ({ ...value, venueId: value.venueId || venueResult.venues[0]?._id || '', timezone: value.timezone || venueResult.venues[0]?.timezone || 'UTC' }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load events.'); }
    finally { setLoading(false); }
  }, [organizationId, accessToken]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!form.venueId) { setFacilities([]); return; }
    let active = true;
    void request<{ facilities: Facility[] }>(`/organizations/${organizationId}/venues/${form.venueId}/facilities?limit=100&status=active`, accessToken)
      .then(result => { if (active) setFacilities(result.facilities); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to load venue facilities.'); });
    return () => { active = false; };
  }, [organizationId, accessToken, form.venueId]);

  const createEvent = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await request(`/organizations/${organizationId}/events`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          venueId: form.venueId, ...(form.facilityId ? { facilityId: form.facilityId } : {}),
          name: form.name, code: form.code, type: form.type, description: form.description,
          startAt: new Date(form.startAt).toISOString(), endAt: new Date(form.endAt).toISOString(),
          timezone: form.timezone, expectedAttendance: Number(form.expectedAttendance),
        }),
      });
      setForm(value => ({ ...value, name: '', code: '', description: '', expectedAttendance: '0' }));
      setNotice('Event created as a draft. Move it to planned after reviewing the venue and time slot.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create event.'); }
    finally { setBusy(false); }
  };

  const changeStatus = async (item: EventRecord, status: EventStatus) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await request(`/organizations/${organizationId}/events/${item._id}/status`, accessToken, {
        method: 'PATCH', body: JSON.stringify({ status, reason: 'Updated by authorized event operator' }),
      });
      setNotice(item.code + ' moved to ' + status.replace('_', ' ') + '.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update event status.'); }
    finally { setBusy(false); }
  };

  return <section className="event-workspace">
    <div className="section-heading"><div><p className="eyebrow">MILESTONE 4 · EVENT PORTFOLIO</p><h2>Event planning & scheduling</h2><p className="muted">Plan organization-owned events against registered venues and facilities.</p></div><span className="status"><CalendarDays size={15}/> Lifecycle controlled</span></div>
    <div className="event-safety"><ShieldAlert size={16}/><span>Schedule conflicts are checked before an event becomes planned. Capacity is a configured planning limit, not a certified safe-occupancy calculation.</span></div>
    {error && <p className="event-error" role="alert">{error}</p>}
    {notice && <p className="event-notice" role="status">{notice}</p>}
    <div className="event-layout">
      <article className="event-panel">
        <div className="panel-title"><Plus size={17}/><div><h3>Create event</h3><p>New events start in draft status.</p></div></div>
        {canWrite ? venues.length ? <form className="event-form" onSubmit={createEvent}>
          <label>Event name<input required minLength={3} maxLength={160} value={form.name} onChange={e => setForm(v => ({ ...v, name: e.target.value }))} placeholder="Northstar Product Summit"/></label>
          <div className="event-form-row"><label>Event code<input required minLength={2} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]*" value={form.code} onChange={e => setForm(v => ({ ...v, code: e.target.value.toUpperCase() }))} placeholder="NORTHSTAR-2027"/></label><label>Type<select value={form.type} onChange={e => setForm(v => ({ ...v, type: e.target.value }))}>{['conference','concert','exhibition','festival','sport','corporate','community','other'].map(type => <option key={type}>{type}</option>)}</select></label></div>
          <label>Venue<select required value={form.venueId} onChange={e => { const venue = venues.find(v => v._id === e.target.value); setForm(v => ({ ...v, venueId: e.target.value, facilityId: '', timezone: venue?.timezone ?? 'UTC' })); }}>{venues.map(venue => <option key={venue._id} value={venue._id}>{venue.name} ({venue.code})</option>)}</select></label>
          <label>Facility <span className="muted">Optional</span><select value={form.facilityId} onChange={e => setForm(v => ({ ...v, facilityId: e.target.value }))}><option value="">Venue-wide event</option>{facilities.map(f => <option key={f._id} value={f._id}>{f.name} ({f.type}{f.capacity ? ', cap. '+f.capacity : ''})</option>)}</select></label>
          <div className="event-form-row"><label>Starts<input type="datetime-local" required value={form.startAt} onChange={e => setForm(v => ({ ...v, startAt: e.target.value }))}/></label><label>Ends<input type="datetime-local" required value={form.endAt} onChange={e => setForm(v => ({ ...v, endAt: e.target.value }))}/></label></div>
          <div className="event-form-row"><label>Time zone<input required value={form.timezone} onChange={e => setForm(v => ({ ...v, timezone: e.target.value }))} placeholder="Asia/Kolkata"/></label><label>Expected attendance<input type="number" min="0" max="1000000" step="1" value={form.expectedAttendance} onChange={e => setForm(v => ({ ...v, expectedAttendance: e.target.value }))}/></label></div>
          <label>Description<textarea maxLength={2000} rows={3} value={form.description} onChange={e => setForm(v => ({ ...v, description: e.target.value }))} placeholder="Operational context and event scope"/></label>
          <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Create draft event'}</button>
        </form> : <p className="event-empty">Register an active venue before creating an event.</p> : <p className="event-empty">Your role is read-only for event operations.</p>}
      </article>
      <article className="event-panel">
        <div className="event-list-heading"><div><h3>Event register</h3><p>{events.length} event(s) in this organization</p></div><button className="subtle-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/>{loading ? 'Loading…' : 'Refresh'}</button></div>
        {events.length ? <div className="event-list">{events.map(item => {
          const actions = transitions[item.status];
          const venueName = typeof item.venueId === 'object' ? item.venueId.name : 'Venue';
          const facilityName = item.facilityId && typeof item.facilityId === 'object' ? item.facilityId.name : '';
          return <article className="event-card" key={item._id}>
            <div className="event-card-top"><div><strong>{item.name}</strong><span>{item.code} · {item.type}</span></div><span className={'event-status '+item.status}>{item.status.replace('_',' ')}</span></div>
            <div className="event-meta"><span>{venueName}{facilityName ? ' / '+facilityName : ''}</span><span><Clock3 size={13}/>{new Date(item.startAt).toLocaleString(undefined,{timeZone:item.timezone})} – {new Date(item.endAt).toLocaleTimeString(undefined,{timeZone:item.timezone})} ({item.timezone})</span><span>{item.expectedAttendance.toLocaleString()} expected</span></div>
            {item.description && <p className="event-description">{item.description}</p>}
            {canWrite && actions.length > 0 && <div className="event-actions">{actions.map(status => <button key={status} disabled={busy} onClick={() => void changeStatus(item,status)}>{status === 'planned' ? <Check size={13}/> : null}{status.replace('_',' ')}</button>)}</div>}
          </article>;
        })}</div> : <p className="event-empty">No events yet. Create a draft to begin planning.</p>}
      </article>
    </div>
  </section>;
}
