import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Command,
  MapPinned,
  RadioTower,
  ShieldCheck,
  Users,
} from 'lucide-react';

const capabilities = [
  {
    icon: CalendarDays,
    title: 'Event orchestration',
    description: 'Coordinate event portfolios, schedules, production milestones, and dependencies.',
  },
  {
    icon: MapPinned,
    title: 'Venue operations',
    description: 'Organize venues, halls, zones, capacity, and technical resources.',
  },
  {
    icon: Users,
    title: 'Crew & vendor coordination',
    description: 'Bring workforce assignments and contractor collaboration into one workspace.',
  },
  {
    icon: RadioTower,
    title: 'Live command center',
    description: 'Build toward a real-time operational view across active events.',
  },
];

function App() {
  return (
    <main className="shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="StagePilot home">
          <span className="brand-mark">
            <Command size={19} />
          </span>
          <span>stagepilot</span>
        </a>
        <span className="environment">
          <span className="pulse" /> Platform foundation
        </span>
      </nav>

      <section className="hero">
        <div className="eyebrow">
          <span /> ENTERPRISE EVENT OPERATIONS
        </div>
        <h1>
          Every event.
          <br />
          <span>In sync.</span>
        </h1>
        <p className="intro">
          One operational workspace for venues, production teams, technical resources, and live
          event execution.
        </p>
        <div className="hero-meta">
          <span>
            <ShieldCheck size={16} /> Tenant-aware by design
          </span>
          <span>
            <Activity size={16} /> Built for operational visibility
          </span>
        </div>
      </section>

      <section className="workspace">
        <div className="section-heading">
          <div>
            <p className="eyebrow">THE PLATFORM</p>
            <h2>One connected operation.</h2>
          </div>
          <span className="status">
            <CheckCircle2 size={15} /> Foundation initialized
          </span>
        </div>
        <div className="capability-grid">
          {capabilities.map(({ icon: Icon, title, description }) => (
            <article className="capability" key={title}>
              <span className="capability-icon">
                <Icon size={20} />
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="planned">Planned capability</span>
            </article>
          ))}
        </div>
      </section>

      <footer>
        <span>STAGEPILOT</span>
        <span>Enterprise Event & Venue Operations Orchestration</span>
      </footer>
    </main>
  );
}

export default App;
