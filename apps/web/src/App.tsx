import { useEffect, useState, type FormEvent } from 'react';
import VenueManagement from './components/VenueManagement';
import EventManagement from './components/EventManagement';
import {
  Activity,
  Building2,
  CalendarDays,
  CheckCircle2,
  Command,
  LogOut,
  MapPinned,
  RadioTower,
  ShieldCheck,
  Users,
} from 'lucide-react';

type User = { id: string; email: string; displayName: string };
type Organization = { id: string; name: string; slug: string; role: string };
type ApiResult<T> = { success: boolean; data?: T; error?: { message?: string } };

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

async function apiRequest<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_URL}/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });
  const payload = (await response.json()) as ApiResult<T>;
  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error?.message ?? 'The request could not be completed.');
  }
  return payload.data;
}

function App() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [accessToken, setAccessToken] = useState<string>();
  const [user, setUser] = useState<User>();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrganization, setSelectedOrganization] = useState<Organization>();
  const [organizationName, setOrganizationName] = useState('');
  const [organizationSlug, setOrganizationSlug] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    void apiRequest<{ accessToken: string; user: User }>('/auth/refresh', { method: 'POST' })
      .then((result) => {
        if (active) {
          setAccessToken(result.accessToken);
          setUser(result.user);
        }
      })
      .catch(() => {
        if (active) {
          setAccessToken(undefined);
          setUser(undefined);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    void apiRequest<{ organizations: Organization[] }>('/organizations', {}, accessToken)
      .then((result) => {
        if (!active) return;
        setOrganizations(result.organizations);
        setSelectedOrganization((current) =>
          current ? result.organizations.find((item) => item.id === current.id) : result.organizations[0],
        );
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load organizations.');
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const path = mode === 'register' ? '/auth/register' : '/auth/login';
      const body = mode === 'register' ? { email, password, displayName } : { email, password };
      const result = await apiRequest<{ accessToken: string; user: User }>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setAccessToken(result.accessToken);
      setUser(result.user);
      setPassword('');
      setNotice(mode === 'register' ? 'Your StagePilot account is ready.' : 'Welcome back.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken) return;
    setError('');
    setLoading(true);
    try {
      const result = await apiRequest<{ organization: Organization }>('/organizations', {
        method: 'POST',
        body: JSON.stringify({ name: organizationName, ...(organizationSlug ? { slug: organizationSlug } : {}) }),
      }, accessToken);
      setOrganizations((current) => [...current, result.organization]);
      setSelectedOrganization(result.organization);
      setOrganizationName('');
      setOrganizationSlug('');
      setNotice('Organization created. You are its owner.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create organization.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await apiRequest<{ message: string }>('/auth/logout', { method: 'POST' });
    } finally {
      setAccessToken(undefined);
      setUser(undefined);
      setOrganizations([]);
      setSelectedOrganization(undefined);
      setNotice('You have been signed out.');
    }
  }

  const capabilities = [
    { icon: CalendarDays, title: 'Event orchestration', description: 'Coordinate event portfolios, schedules, production milestones, and dependencies.' },
    { icon: MapPinned, title: 'Venue operations', description: 'Organize venues, halls, zones, capacity, and technical resources.' },
    { icon: Users, title: 'Crew & vendor coordination', description: 'Bring workforce assignments and contractor collaboration into one workspace.' },
    { icon: RadioTower, title: 'Live command center', description: 'Build toward a real-time operational view across active events.' },
  ];

  return (
    <main className="shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="StagePilot home">
          <span className="brand-mark"><Command size={19} /></span>
          <span>stagepilot</span>
        </a>
        {user ? (
          <div className="account-bar">
            <span className="environment"><span className="pulse" /> Secure workspace</span>
            <span className="user-chip">{user.displayName}</span>
            <button className="icon-button" onClick={() => void handleLogout()} aria-label="Sign out"><LogOut size={17} /></button>
          </div>
        ) : (
          <span className="environment"><span className="pulse" /> Enterprise event operations</span>
        )}
      </nav>

      {!user ? (
        <section className="auth-layout">
          <div className="hero">
            <div className="eyebrow"><span /> ENTERPRISE EVENT OPERATIONS</div>
            <h1>Every event.<br /><span>In sync.</span></h1>
            <p className="intro">One operational workspace for venues, production teams, technical resources, and live event execution.</p>
            <div className="hero-meta">
              <span><ShieldCheck size={16} /> Organization-aware access</span>
              <span><Activity size={16} /> Built for operational visibility</span>
            </div>
          </div>
          <section className="auth-card">
            <p className="eyebrow">{mode === 'login' ? 'YOUR WORKSPACE' : 'GET STARTED'}</p>
            <h2>{mode === 'login' ? 'Sign in to StagePilot' : 'Create your account'}</h2>
            <p className="muted">{mode === 'login' ? 'Continue coordinating your event operations.' : 'Start with your identity, then create an organization.'}</p>
            <form onSubmit={handleAuth}>
              {mode === 'register' && (
                <label>Full name<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={100} required autoComplete="name" /></label>
              )}
              <label>Work email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required autoComplete="email" /></label>
              <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={10} maxLength={128} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
              <button className="primary-button" type="submit" disabled={loading}>{loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
            </form>
            <p className="switch-mode">{mode === 'login' ? 'New to StagePilot?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}> {mode === 'login' ? 'Create account' : 'Sign in'}</button></p>
            {error && <p className="alert error" role="alert">{error}</p>}
            {notice && <p className="alert success" role="status">{notice}</p>}
          </section>
        </section>
      ) : (
        <section className="workspace">
          <div className="section-heading">
            <div><p className="eyebrow">YOUR ORGANIZATIONS</p><h2>Good to have you here, {user.displayName.split(' ')[0]}.</h2></div>
            <span className="status"><CheckCircle2 size={15} /> Identity verified</span>
          </div>
          {error && <p className="alert error" role="alert">{error}</p>}
          {notice && <p className="alert success" role="status">{notice}</p>}
          {organizations.length > 0 ? (
            <div className="organization-panel">
              <div>
                <label htmlFor="organization-select">Active organization</label>
                <select id="organization-select" value={selectedOrganization?.id ?? ''} onChange={(event) => setSelectedOrganization(organizations.find((item) => item.id === event.target.value))}>
                  {organizations.map((organization) => <option value={organization.id} key={organization.id}>{organization.name} · {organization.role}</option>)}
                </select>
              </div>
              {selectedOrganization && <div className="organization-summary"><Building2 size={22} /><div><strong>{selectedOrganization.name}</strong><span>{selectedOrganization.slug} · {selectedOrganization.role.replace('_', ' ')}</span></div></div>}
            </div>
          ) : (
            <div className="empty-state"><Building2 size={28} /><h3>Create your first organization</h3><p>Organizations keep venue and event operations separated by tenant.</p></div>
          )}
          <form className="organization-form" onSubmit={handleCreateOrganization}>
            <h3>{organizations.length ? 'Add another organization' : 'Create an organization'}</h3>
            <div className="form-row">
              <label>Organization name<input value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} minLength={2} maxLength={120} required placeholder="e.g. Northstar Events" /></label>
              <label>Slug (optional)<input value={organizationSlug} onChange={(event) => setOrganizationSlug(event.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} placeholder="northstar-events" /></label>
            </div>
            <button className="primary-button compact" type="submit" disabled={loading}>{loading ? 'Creating…' : 'Create organization'}</button>
          </form>
          {selectedOrganization && accessToken && <VenueManagement organizationId={selectedOrganization.id} organizationName={selectedOrganization.name} accessToken={accessToken} canWrite={['owner', 'admin', 'operations_manager'].includes(selectedOrganization.role)} />}
          {selectedOrganization && accessToken && <EventManagement organizationId={selectedOrganization.id} accessToken={accessToken} canWrite={['owner', 'admin', 'operations_manager'].includes(selectedOrganization.role)} />}
          <div className="capability-grid">
            {capabilities.map(({ icon: Icon, title, description }) => (
              <article className="capability" key={title}><span className="capability-icon"><Icon size={20} /></span><h3>{title}</h3><p>{description}</p><span className="planned">Planned capability</span></article>
            ))}
          </div>
        </section>
      )}

      <footer><span>STAGEPILOT</span><span>Enterprise Event & Venue Operations Orchestration</span></footer>
    </main>
  );
}

export default App;
