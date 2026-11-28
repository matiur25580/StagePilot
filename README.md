# StagePilot

**Enterprise Event & Venue Operations Orchestration Platform**

StagePilot is a multi-tenant operations platform for event production companies, convention centers, stadium operators, exhibition organizers, and large-scale event teams. Its goal is to connect venue planning, event production, technical resources, workforce, vendors, live operations, and incident workflows in one auditable workspace.

> **Project status:** Milestones 1–2 are implemented on stacked feature branches (PRs #1 and #2 remain open); Milestone 3 — Venue & Facility Registry is being delivered on a branch stacked on M2. This is an evolving portfolio engineering project. Capabilities are described as implemented only after their API/UI behavior, tests, and documentation are complete.

## Product vision

Large events depend on many interconnected teams and resources. StagePilot is designed to help organizations coordinate those moving parts with explicit ownership, validated workflows, real-time operational visibility, and traceable decisions.

### Planned product areas

- Enterprise identity, organizations, membership, and permission policies
- Venue, facility, hall, room, zone, and capacity management
- Event portfolio, scheduling, milestones, and dependencies
- Production plans and run-of-show execution
- Equipment registry, allocation, and maintenance
- Workforce, crew scheduling, and shift coordination
- Vendor onboarding, contracts, and service tracking
- Attendee access operations and venue capacity monitoring
- Real-time multi-event operations command center
- Incident, safety inspection, and corrective-action workflows
- Event budgets, expenditure, and performance reporting
- Explainable advisory operational intelligence

## Technology

- **Web:** React, TypeScript, Vite
- **API:** Node.js, Express, TypeScript
- **Database:** MongoDB with Mongoose
- **Validation:** Zod
- **Security baseline:** Helmet, CORS policy, bounded request bodies
- **Realtime (planned):** Socket.IO
- **Background jobs (planned):** Redis and BullMQ
- **Testing:** Node.js test runner, tsx; additional integration and browser tests as modules mature
- **Delivery:** Docker, Docker Compose, GitHub Actions

## Repository structure

```text
apps/
  api/                 Express + TypeScript API
  web/                 React + TypeScript frontend
docs/
  ARCHITECTURE.md
  SECURITY.md
  ROADMAP.md
  LOCAL_DEVELOPMENT.md
.github/
  workflows/ci.yml
```

## Getting started

### Requirements

- Node.js 22+
- npm 10+
- Docker Desktop (recommended)

### Install and run

```bash
npm install
cp apps/api/.env.example apps/api/.env
docker compose up -d mongodb
npm run dev
```

- Web application: http://localhost:5173
- API: http://localhost:4000
- Liveness: http://localhost:4000/api/v1/health
- Readiness: http://localhost:4000/api/v1/health/ready

To run the full containerized stack:

```bash
docker compose up --build
```

### Quality checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run format:check
```

## Engineering principles

1. Tenant identity must be derived from verified server-side authentication, never trusted from request payloads.
2. Every tenant-owned read, write, aggregate, export, background job, and realtime subscription must enforce tenant scope.
3. Domain state transitions must be validated server-side and attributed to an actor.
4. Sensitive business history must be auditable and append-only at the application layer.
5. Real-time room membership must be authorized server-side.
6. AI outputs, when introduced, are advisory, explainable, and subject to qualified human review.
7. Use synthetic/demo data only. Do not commit real attendee, workforce, vendor, customer, or venue-security information.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md) for milestone sequencing and acceptance principles. Architecture decisions are documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), with baseline security requirements in [docs/SECURITY.md](docs/SECURITY.md).

## Scope disclaimer

StagePilot is a portfolio software project. It is not a certified crowd-safety, emergency-response, ticketing, or venue-security system. Production adoption would require domain expert review, security assessment, privacy and regulatory analysis, operational testing, and validated integrations.
