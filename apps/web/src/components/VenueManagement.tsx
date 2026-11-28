import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Check, ChevronDown, Layers3, MapPin, Pencil, Plus, RefreshCw, X } from 'lucide-react';

type RegistryStatus = 'active' | 'inactive';
type Venue = {
  _id: string;
  name: string;
  code: string;
  description: string;
  timezone: string;
  status: RegistryStatus;
  address?: { city?: string; countryCode?: string };
};
type Facility = {
  _id: string;
  name: string;
  code: string;
  type: 'building' | 'hall' | 'room' | 'zone' | 'stage';
  description: string;
  floorLabel: string;
  capacity: number | null;
  status: RegistryStatus;
  parentFacilityId?: string | null;
};
type ApiEnvelope<T> = { success: boolean; data?: T; error?: { message?: string } };

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

async function registryRequest<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API_URL}/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });
  const payload = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error?.message ?? 'The registry request could not be completed.');
  }
  return payload.data;
}

type Props = { organizationId: string; organizationName: string; accessToken: string; canWrite: boolean };

export default function VenueManagement({ organizationId, organizationName, accessToken, canWrite }: Props) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [selectedVenueId, setSelectedVenueId] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueCode, setVenueCode] = useState('');
  const [venueCity, setVenueCity] = useState('');
  const [venueCountry, setVenueCountry] = useState('');
  const [facilityName, setFacilityName] = useState('');
  const [facilityCode, setFacilityCode] = useState('');
  const [facilityType, setFacilityType] = useState<Facility['type']>('hall');
  const [facilityCapacity, setFacilityCapacity] = useState('');
  const [parentFacilityId, setParentFacilityId] = useState('');
  const [editingVenueId, setEditingVenueId] = useState('');
  const [editingVenueName, setEditingVenueName] = useState('');
  const [editingVenueDescription, setEditingVenueDescription] = useState('');
  const [editingFacilityId, setEditingFacilityId] = useState('');
  const [editingFacilityName, setEditingFacilityName] = useState('');
  const [editingFacilityDescription, setEditingFacilityDescription] = useState('');
  const [editingFacilityCapacity, setEditingFacilityCapacity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadVenues = useCallback(async () => {
    const result = await registryRequest<{ venues: Venue[] }>(
      `/organizations/${organizationId}/venues?limit=100&sort=name&order=asc`,
      accessToken,
    );
    setVenues(result.venues);
    setSelectedVenueId((current) => current && result.venues.some((venue) => venue._id === current) ? current : result.venues.find((venue) => venue.status === 'active')?._id ?? result.venues[0]?._id ?? '');
  }, [accessToken, organizationId]);

  const loadFacilities = useCallback(async () => {
    if (!selectedVenueId) {
      setFacilities([]);
      return;
    }
    const result = await registryRequest<{ facilities: Facility[] }>(
      `/organizations/${organizationId}/venues/${selectedVenueId}/facilities?limit=100&sort=name&order=asc`,
      accessToken,
    );
    setFacilities(result.facilities);
  }, [accessToken, organizationId, selectedVenueId]);

  useEffect(() => {
    let active = true;
    void loadVenues().catch((requestError: unknown) => {
      if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load venues.');
    });
    return () => { active = false; };
  }, [loadVenues]);

  useEffect(() => {
    let active = true;
    void loadFacilities().catch((requestError: unknown) => {
      if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load facilities.');
    });
    return () => { active = false; };
  }, [loadFacilities]);

  async function handleCreateVenue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await registryRequest(`/organizations/${organizationId}/venues`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          name: venueName,
          code: venueCode,
          address: { city: venueCity, ...(venueCountry ? { countryCode: venueCountry.toUpperCase() } : {}) },
        }),
      });
      setVenueName('');
      setVenueCode('');
      setVenueCity('');
      setVenueCountry('');
      await loadVenues();
      setNotice('Venue added to this organization.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create venue.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateFacility(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedVenueId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await registryRequest(`/organizations/${organizationId}/venues/${selectedVenueId}/facilities`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          name: facilityName,
          code: facilityCode,
          type: facilityType,
          ...(facilityCapacity ? { capacity: Number(facilityCapacity) } : {}),
          ...(parentFacilityId ? { parentFacilityId } : {}),
        }),
      });
      setFacilityName('');
      setFacilityCode('');
      setFacilityCapacity('');
      setParentFacilityId('');
      await loadFacilities();
      setNotice('Facility added to the selected venue.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create facility.');
    } finally {
      setBusy(false);
    }
  }

  async function deactivateVenue(venue: Venue) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await registryRequest(`/organizations/${organizationId}/venues/${venue._id}`, accessToken, { method: 'DELETE' });
      await loadVenues();
      setNotice('Venue marked inactive. Its records remain available for audit history.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to deactivate venue.');
    } finally {
      setBusy(false);
    }
  }

  async function deactivateFacility(facility: Facility) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await registryRequest(`/organizations/${organizationId}/venues/${selectedVenueId}/facilities/${facility._id}`, accessToken, { method: 'DELETE' });
      await loadFacilities();
      setNotice('Facility marked inactive.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to deactivate facility.');
    } finally {
      setBusy(false);
    }
  }

  async function saveVenue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await registryRequest(`/organizations/${organizationId}/venues/${editingVenueId}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ name: editingVenueName, description: editingVenueDescription }),
      });
      setEditingVenueId('');
      await loadVenues();
      setNotice('Venue details updated.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update venue.');
    } finally {
      setBusy(false);
    }
  }

  async function saveFacility(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await registryRequest(`/organizations/${organizationId}/venues/${selectedVenueId}/facilities/${editingFacilityId}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingFacilityName,
          description: editingFacilityDescription,
          capacity: editingFacilityCapacity ? Number(editingFacilityCapacity) : null,
        }),
      });
      setEditingFacilityId('');
      await loadFacilities();
      setNotice('Facility details updated.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update facility.');
    } finally {
      setBusy(false);
    }
  }

  const selectedVenue = venues.find((venue) => venue._id === selectedVenueId);
  const activeParentFacilities = facilities.filter((facility) => facility.status === 'active' && ['building', 'hall', 'room'].includes(facility.type));

  return (
    <section className="registry">
      <div className="registry-heading">
        <div>
          <p className="eyebrow"><span /> MILESTONE 3 · VENUE OPERATIONS</p>
          <h2>Venue & facility registry</h2>
          <p className="registry-intro">Manage physical locations and their operational spaces inside <strong>{organizationName}</strong>.</p>
        </div>
        <span className="registry-count"><Building2 size={16} /> {venues.length} venues</span>
      </div>

      {error && <p className="alert error" role="alert">{error}</p>}
      {notice && <p className="alert success" role="status">{notice}</p>}

      <div className="registry-grid">
        <section className="registry-panel">
          <div className="registry-panel-heading"><div><Building2 size={18} /><h3>Venues</h3></div><span>{venues.filter((venue) => venue.status === 'active').length} active</span></div>
          {canWrite && (
            <form className="registry-form" onSubmit={handleCreateVenue}>
              <div className="registry-form-title"><Plus size={15} /> Add a venue</div>
              <label>Venue name<input value={venueName} onChange={(event) => setVenueName(event.target.value)} minLength={2} maxLength={120} required placeholder="e.g. Northstar Convention Center" /></label>
              <div className="registry-form-row">
                <label>Unique code<input value={venueCode} onChange={(event) => setVenueCode(event.target.value.toUpperCase())} minLength={2} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]*" required placeholder="NORTHSTAR" /></label>
                <label>City<input value={venueCity} onChange={(event) => setVenueCity(event.target.value)} maxLength={100} placeholder="Kolkata" /></label>
              </div>
              <label>Country code<input value={venueCountry} onChange={(event) => setVenueCountry(event.target.value.toUpperCase())} minLength={2} maxLength={2} placeholder="IN" /></label>
              <button className="primary-button compact" type="submit" disabled={busy}>Create venue</button>
            </form>
          )}

          <div className="registry-list">
            {venues.length === 0 ? <div className="registry-empty"><Building2 size={24} /><p>No venues have been registered yet.</p></div> : venues.map((venue) => (
              <article className={`registry-item ${selectedVenueId === venue._id ? 'selected' : ''}`} key={venue._id}>
                {editingVenueId === venue._id ? (
                  <form className="registry-edit-form" onSubmit={saveVenue}>
                    <label>Name<input value={editingVenueName} onChange={(event) => setEditingVenueName(event.target.value)} required minLength={2} maxLength={120} /></label>
                    <label>Description<input value={editingVenueDescription} onChange={(event) => setEditingVenueDescription(event.target.value)} maxLength={1000} /></label>
                    <div className="registry-actions"><button className="text-action" type="submit" disabled={busy}><Check size={14} /> Save</button><button className="text-action muted-action" type="button" onClick={() => setEditingVenueId('')}><X size={14} /> Cancel</button></div>
                  </form>
                ) : (
                  <>
                    <button className="registry-item-main" type="button" onClick={() => setSelectedVenueId(venue._id)}>
                      <span className="registry-item-icon"><MapPin size={17} /></span>
                      <span className="registry-item-copy"><strong>{venue.name}</strong><small>{venue.code} · {venue.address?.city || 'Location not set'}</small></span>
                      <span className={`registry-status ${venue.status}`}>{venue.status}</span>
                      <ChevronDown size={15} />
                    </button>
                    {canWrite && <div className="registry-actions">
                      <button className="text-action" type="button" onClick={() => { setEditingVenueId(venue._id); setEditingVenueName(venue.name); setEditingVenueDescription(venue.description ?? ''); }}><Pencil size={13} /> Edit</button>
                      {venue.status === 'active' && <button className="text-action danger-action" type="button" disabled={busy} onClick={() => void deactivateVenue(venue)}>Deactivate</button>}
                    </div>}
                  </>
                )}
              </article>
            ))}
          </div>
        </section>

        <section className="registry-panel">
          <div className="registry-panel-heading"><div><Layers3 size={18} /><h3>Facilities</h3></div><span>{facilities.filter((facility) => facility.status === 'active').length} active</span></div>
          <label className="registry-select-label">Selected venue
            <select value={selectedVenueId} onChange={(event) => setSelectedVenueId(event.target.value)} disabled={venues.length === 0}>
              {venues.map((venue) => <option key={venue._id} value={venue._id}>{venue.name} · {venue.status}</option>)}
            </select>
          </label>
          {canWrite && selectedVenue?.status === 'active' && (
            <form className="registry-form" onSubmit={handleCreateFacility}>
              <div className="registry-form-title"><Plus size={15} /> Add a facility</div>
              <label>Facility name<input value={facilityName} onChange={(event) => setFacilityName(event.target.value)} minLength={2} maxLength={120} required placeholder="e.g. Grand Hall" /></label>
              <div className="registry-form-row">
                <label>Unique code<input value={facilityCode} onChange={(event) => setFacilityCode(event.target.value.toUpperCase())} minLength={2} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]*" required placeholder="GRAND-HALL" /></label>
                <label>Type<select value={facilityType} onChange={(event) => setFacilityType(event.target.value as Facility['type'])}><option value="building">Building</option><option value="hall">Hall</option><option value="room">Room</option><option value="zone">Zone</option><option value="stage">Stage</option></select></label>
              </div>
              <div className="registry-form-row">
                <label>Capacity<input type="number" min="1" max="1000000" value={facilityCapacity} onChange={(event) => setFacilityCapacity(event.target.value)} placeholder="Optional" /></label>
                <label>Parent space<select value={parentFacilityId} onChange={(event) => setParentFacilityId(event.target.value)}><option value="">No parent</option>{activeParentFacilities.map((facility) => <option value={facility._id} key={facility._id}>{facility.name} · {facility.type}</option>)}</select></label>
              </div>
              <button className="primary-button compact" type="submit" disabled={busy}>Create facility</button>
            </form>
          )}

          <div className="registry-list">
            {facilities.length === 0 ? <div className="registry-empty"><Layers3 size={24} /><p>{selectedVenue ? 'No facilities have been added to this venue.' : 'Select or create a venue to manage its facilities.'}</p></div> : facilities.map((facility) => (
              <article className="registry-item" key={facility._id}>
                {editingFacilityId === facility._id ? (
                  <form className="registry-edit-form" onSubmit={saveFacility}>
                    <label>Name<input value={editingFacilityName} onChange={(event) => setEditingFacilityName(event.target.value)} required minLength={2} maxLength={120} /></label>
                    <label>Description<input value={editingFacilityDescription} onChange={(event) => setEditingFacilityDescription(event.target.value)} maxLength={1000} /></label>
                    <label>Capacity<input type="number" min="1" max="1000000" value={editingFacilityCapacity} onChange={(event) => setEditingFacilityCapacity(event.target.value)} placeholder="No capacity set" /></label>
                    <div className="registry-actions"><button className="text-action" type="submit" disabled={busy}><Check size={14} /> Save</button><button className="text-action muted-action" type="button" onClick={() => setEditingFacilityId('')}><X size={14} /> Cancel</button></div>
                  </form>
                ) : (
                  <>
                    <div className="registry-item-main static">
                      <span className="registry-item-icon"><Layers3 size={17} /></span>
                      <span className="registry-item-copy"><strong>{facility.name}</strong><small>{facility.code} · {facility.type} · {facility.capacity ?? 'Capacity n/a'}</small></span>
                      <span className={`registry-status ${facility.status}`}>{facility.status}</span>
                    </div>
                    {canWrite && <div className="registry-actions">
                      <button className="text-action" type="button" onClick={() => { setEditingFacilityId(facility._id); setEditingFacilityName(facility.name); setEditingFacilityDescription(facility.description ?? ''); setEditingFacilityCapacity(facility.capacity == null ? '' : String(facility.capacity)); }}><Pencil size={13} /> Edit</button>
                      {facility.status === 'active' && <button className="text-action danger-action" type="button" disabled={busy} onClick={() => void deactivateFacility(facility)}>Deactivate</button>}
                    </div>}
                  </>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
      <div className="registry-footnote"><RefreshCw size={14} /> Registry changes are tenant-scoped and recorded in the organization audit history. Deactivation preserves records instead of hard-deleting them.</div>
    </section>
  );
}
