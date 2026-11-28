import { useEffect, useState, type FormEvent } from 'react';
import { Activity, CalendarDays, CheckCircle2, Command, MapPinned, RadioTower, ShieldCheck, Users, LogOut, Building2 } from 'lucide-react';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
type Organization = { id: string; name: string; slug: string; role: string };
type User = { id: string; email: string; fullName: string };
type Session = { accessToken: string; user: User; organizations: Organization[] };
type OrganizationProfile = { id: string; name: string; slug: string; role: string };

const capabilities = [
  { icon: CalendarDays, title: 'Event orchestration', description: 'Coordinate event portfolios, schedules, production milestones, and dependencies.' },
  { icon: MapPinned, title: 'Venue operations', description: 'Organize venues, halls, zones, capacity, and technical resources.' },
  { icon: Users, title: 'Crew & vendor coordination', description: 'Bring workforce assignments and contractor collaboration into one workspace.' },
  { icon: RadioTower, title: 'Live command center', description: 'Build toward a real-time operational view across active events.' },
];

async function json<T>(response: Response): Promise<T> {
  const body = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(body?.error?.message ?? 'The request could not be completed.');
  return body as T;
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [organizationId, setOrganizationId] = useState('');
  const [organization, setOrganization] = useState<OrganizationProfile | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ fullName: '', organizationName: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        const refresh = await fetch(API + '/auth/refresh', { method: 'POST', credentials: 'include' });
        if (!refresh.ok) return;
        const refreshed = await json<{ data: { accessToken: string } }>(refresh);
        const profileResponse = await fetch(API + '/auth/me', { headers: { Authorization: 'Bearer ' + refreshed.data.accessToken }, credentials: 'include' });
        const profile = await json<{ data: { user: { _id: string; email: string; fullName: string }; organizations: Organization[] } }>(profileResponse);
        if (!active) return;
        const next = { accessToken: refreshed.data.accessToken, user: { id: profile.data.user._id, email: profile.data.user.email, fullName: profile.data.user.fullName }, organizations: profile.data.organizations };
        setSession(next); setOrganizationId(next.organizations[0]?.id ?? '');
      } catch { /* No active refresh session; show the sign-in screen. */ }
      finally { if (active) setRestoring(false); }
    };
    void restore();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!session || !organizationId) { setOrganization(null); return; }
    let active = true;
    void fetch(API + '/organizations/current', { headers: { Authorization: 'Bearer ' + session.accessToken, 'X-Organization-Id': organizationId }, credentials: 'include' })
      .then(response => json<{ data: OrganizationProfile }>(response))
      .then(result => { if (active) setOrganization(result.data); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to load organization.'); });
    return () => { active = false; };
  }, [session, organizationId]);

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload = mode === 'login'
        ? { email: form.email, password: form.password }
        : { fullName: form.fullName, email: form.email, password: form.password, organizationName: form.organizationName };
      const response = await fetch(API + endpoint, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await json<{ data: { accessToken: string; user: User; organizations: Organization[] } }>(response);
      setSession({ accessToken: result.data.accessToken, user: result.data.user, organizations: result.data.organizations });
      setOrganizationId(result.data.organizations[0]?.id ?? '');
    } catch (e) { setError(e instanceof Error ? e.message : 'Authentication failed.'); }
    finally { setBusy(false); }
  };

  const logout = async () => {
    try { await fetch(API + '/auth/logout', { method: 'POST', credentials: 'include' }); }
    finally { setSession(null); setOrganizationId(''); setOrganization(null); }
  };

  if (restoring) return <main className="auth-shell"><div className="auth-card">Restoring your secure session…</div></main>;

  if (!session) return (
    <main className="auth-shell">
      <section className="auth-card">
        <a className="brand" href="/"><span className="brand-mark"><Command size={19}/></span><span>stagepilot</span></a>
        <p className="eyebrow"><span/> ENTERPRISE EVENT OPERATIONS</p>
        <h1>{mode === 'login' ? 'Your operation, in sync.' : 'Create your workspace.'}</h1>
        <p className="intro auth-intro">Secure organization workspaces for event, venue, and production teams.</p>
        <div className="auth-tabs"><button className={mode === 'login' ? 'selected' : ''} onClick={() => { setMode('login'); setError(''); }}>Sign in</button><button className={mode === 'register' ? 'selected' : ''} onClick={() => { setMode('register'); setError(''); }}>Create account</button></div>
        <form className="auth-form" onSubmit={submitAuth}>
          {mode === 'register' && <>
            <label>Full name<input required minLength={2} maxLength={120} value={form.fullName} onChange={e => setForm(v => ({ ...v, fullName: e.target.value }))}/></label>
            <label>Organization name<input required minLength={2} maxLength={160} value={form.organizationName} onChange={e => setForm(v => ({ ...v, organizationName: e.target.value }))}/></label>
          </>}
          <label>Work email<input type="email" required value={form.email} onChange={e => setForm(v => ({ ...v, email: e.target.value }))}/></label>
          <label>Password<input type="password" required minLength={mode === 'register' ? 12 : 1} maxLength={128} value={form.password} onChange={e => setForm(v => ({ ...v, password: e.target.value }))}/></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in securely' : 'Create organization'}</button>
        </form>
        <p className="auth-note">Refresh tokens are stored in HttpOnly cookies. Use synthetic data in this portfolio environment.</p>
      </section>
    </main>
  );

  return (
    <main className="shell">
      <nav className="topbar">
        <a className="brand" href="/"><span className="brand-mark"><Command size={19}/></span><span>stagepilot</span></a>
        <div className="session-tools">
          <label className="org-switch"><Building2 size={14}/><select value={organizationId} onChange={e => setOrganizationId(e.target.value)}>{session.organizations.map(org => <option key={org.id} value={org.id}>{org.name} · {org.role}</option>)}</select></label>
          <span className="user-label">{session.user.fullName}</span>
          <button className="logout-button" onClick={() => void logout()}><LogOut size={14}/> Sign out</button>
        </div>
      </nav>
      <section className="workspace-session">
        <p className="eyebrow"><span/> AUTHENTICATED ORGANIZATION WORKSPACE</p>
        <h1>{organization?.name ?? 'Organization workspace'}</h1>
        <p className="intro">Your tenant context is verified from the signed-in membership before organization data is returned.</p>
        <div className="session-facts"><span><ShieldCheck size={16}/> Active membership verified</span><span><Building2 size={16}/> Role: {organization?.role ?? 'Loading'}</span><span><Activity size={16}/> Session: access token + rotating refresh cookie</span></div>
      </section>
      <section className="workspace">
        <div className="section-heading"><div><p className="eyebrow">PLATFORM ROADMAP</p><h2>One connected operation.</h2></div><span className="status"><CheckCircle2 size={15}/> Identity milestone delivered</span></div>
        <div className="capability-grid">{capabilities.map(({ icon: Icon, title, description }) => <article className="capability" key={title}><span className="capability-icon"><Icon size={20}/></span><h3>{title}</h3><p>{description}</p><span className="planned">Planned domain milestone</span></article>)}</div>
      </section>
      <footer><span>STAGEPILOT</span><span>Enterprise Event & Venue Operations Orchestration · Demo environment</span></footer>
    </main>
  );
}
export default App;
