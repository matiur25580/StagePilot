# StagePilot

**Enterprise Event & Venue Operations Orchestration Platform**

StagePilot is a multi-tenant platform for event production companies, convention centers, stadium operators, exhibition organizers, concert organizers, and large-scale event teams. Its product direction brings venue planning, event scheduling, production, technical resources, workforce, vendors, attendee operations, and incident workflows into one auditable workspace.

> **Scope and safety:** StagePilot is a portfolio software project using synthetic/demo data. It is not a certified crowd-safety, emergency-response, ticketing, or venue-security system. Configured venue/facility capacity is a planning attribute, not a certified safe occupancy limit. Production adoption requires domain-expert review, security and privacy assessment, operational testing, and validated integrations.

## Current implementation status

As of November 29, 2026:

- **M1 — Enterprise foundation:** integrated into `main`.
- **M2 — Identity, organizations and multi-tenancy:** integrated into `main`.
- **M3 — Venue & Facility Registry:** integrated into `main`.
- **M4 — Event Portfolio & Scheduling:** under development in [open draft PR #5](https://github.com/matiur25580/StagePilot/pull/5), stacked on the M3 branch. Not yet part of `main`.
- Run of show, technical equipment, workforce, vendors, attendee access, incident coordination, and operational analytics remain roadmap areas.

The dependency history matters: PRs #2 and #3 were merged into their parent feature branches, then PR #6 integrated the M2+M3 dependency chain into `main`. PR #5 remains a draft based on `feat/milestone-3-venue-facility-registry`; it must not be mistaken for a feature already shipped on `main`.

## Product vision and users

Large-scale events coordinate many teams, spaces, schedules, vendors, and technical dependencies. StagePilot aims to give operators a shared system for planning and coordinating these moving parts with validated workflows, explicit ownership, tenant boundaries, and traceable decisions.

**Intended users**
- Event production companies and production managers
- Convention center and stadium operators
- Exhibition, concert, festival, and conference organizers
- Venue and facility operations teams
- Technical production and stage management teams
- Workforce, vendor, and event operations administrators

These are target personas; only the foundation, organization/tenant layer, venue/facility registry, and the proposed M4 event workflow have implementation evidence.

## Dashboard concept gallery

The following 12 original SVGs are **illustrative product mockups**, not screenshots of a deployed product. All event codes, venue names, counts, percentages, statuses, and other sample values are synthetic. Views representing M4 and later milestones are concepts only and are not implemented on `main`.

### 01. Event Operations Command Center

Illustrative multi-event portfolio overview, venue utilization, readiness indicators, and operations review queue.

<img src="docs/readme-dashboard/01-event-operations-command-center.svg" alt="Illustrative StagePilot event operations command center" width="100%" />

### 02. Venue & Facility Portfolio

Conceptual view of the tenant-scoped venue and nested facility registry integrated on `main`.

<img src="docs/readme-dashboard/02-venue-and-facility-portfolio.svg" alt="Illustrative StagePilot venue and facility portfolio" width="100%" />

### 03. Event Calendar & Scheduling

Roadmap concept for event time windows and conflict-aware scheduling from open draft PR #5; not on `main`.

<img src="docs/readme-dashboard/03-event-calendar-and-scheduling.svg" alt="Illustrative StagePilot event calendar and scheduling" width="100%" />

### 04. Event Lifecycle & Approvals

Illustrative event lifecycle proposed in M4 draft PR #5. It is not yet an integrated workflow.

<img src="docs/readme-dashboard/04-event-lifecycle-and-approvals.svg" alt="Illustrative StagePilot event lifecycle and approvals" width="100%" />

### 05. Production Run of Show

Future run-sheet, show-caller cue sequence, and production checkpoint concept.

<img src="docs/readme-dashboard/05-production-run-of-show.svg" alt="Illustrative StagePilot production run of show" width="100%" />

### 06. Technical Equipment Registry

Roadmap concept for staging, lighting, audio, rigging, and technical equipment inventory.

<img src="docs/readme-dashboard/06-technical-equipment-registry.svg" alt="Illustrative StagePilot technical equipment registry" width="100%" />

### 07. Crew Workforce & Shifts

Future crew assignment, shift coverage, and role coordination concept.

<img src="docs/readme-dashboard/07-crew-workforce-and-shifts.svg" alt="Illustrative StagePilot crew workforce and shifts" width="100%" />

### 08. Vendor & Contract Operations

Planned vendor onboarding, contract dates, service scope, and delivery review concept.

<img src="docs/readme-dashboard/08-vendor-and-contract-operations.svg" alt="Illustrative StagePilot vendor and contract operations" width="100%" />

### 09. Attendee Access & Capacity

Future access-zone and occupancy visibility concept. This is not a certified crowd-safety or occupancy system.

<img src="docs/readme-dashboard/09-attendee-access-and-capacity.svg" alt="Illustrative StagePilot attendee access and capacity" width="100%" />

### 10. Incident & Safety Coordination

Roadmap concept for incident intake, accountable ownership, corrective actions, and human-led closure.

<img src="docs/readme-dashboard/10-incident-safety-and-response.svg" alt="Illustrative StagePilot incident and safety coordination" width="100%" />

### 11. Budget & Performance Insights

Future event budget, expenditure, resource utilization, and post-event reporting concept.

<img src="docs/readme-dashboard/11-budget-and-performance-insights.svg" alt="Illustrative StagePilot budget and performance insights" width="100%" />

### 12. Tenant Governance & Audit

Illustrative view of organization roles, permission boundaries, and traceable administrative activity.

<img src="docs/readme-dashboard/12-tenant-governance-and-audit.svg" alt="Illustrative StagePilot tenant governance and audit" width="100%" />

## Implemented capabilities on main

### M1 — Enterprise foundation

- npm workspaces with separate API and web applications
- TypeScript monorepo
- React 18, Vite 6 frontend
- Node.js and Express 4 API
- MongoDB 7 development service with Mongoose 8
- Environment validation, health and readiness endpoints
- Helmet, CORS policy, bounded request bodies, and centralized error handling
- Dockerfiles and Docker Compose
- ESLint, Prettier, TypeScript checks, Node test runner, and GitHub Actions CI

### M2 — Identity and multi-tenancy

- Registration and login with bcrypt password hashing
- Short-lived signed access tokens
- Opaque high-entropy refresh tokens with only cryptographic hashes persisted
- Refresh-token rotation, reuse detection, and revocation
- HttpOnly refresh cookie; no bearer-token persistence in localStorage
- Organization creation and membership management
- Server-side organization membership and permission checks
- Roles include owner, admin, operations_manager, member, and viewer
- Central permission map and reusable authorization middleware
- Audit events for organization and membership changes

### M3 — Venue & Facility Registry

- Tenant-scoped venue create, read, update, list, and deactivate operations
- Venue name, organization-local code, description, timezone, and structured address
- Facility registry within a venue: building, hall, room, zone, and stage
- Optional parent-child facility hierarchy with type and capacity validation
- Unique venue code within an organization and facility code within a venue
- Search, status/type filters, bounded pagination, allow-listed sorting
- Server-side membership and permission enforcement for each organization-scoped request
- Cross-tenant/non-member access hidden as not found
- Append-only audit events for venue/facility creation, update, and deactivation
- Responsive venue/facility management UI with role-aware mutation controls

### API surface on main

All endpoints use the `/api/v1` prefix.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1` | API identity and version |
| GET | `/api/v1/health` | Liveness |
| GET | `/api/v1/health/ready` | Readiness including MongoDB |
| POST | `/api/v1/auth/register` | Register account |
| POST | `/api/v1/auth/login` | Authenticate |
| POST | `/api/v1/auth/refresh` | Rotate refresh session |
| POST | `/api/v1/auth/logout` | Revoke refresh session |
| GET | `/api/v1/auth/me` | Current authenticated user |
| POST | `/api/v1/organizations` | Create organization |
| GET | `/api/v1/organizations` | List current user's organizations |
| GET | `/api/v1/organizations/:organizationId` | Read authorized organization |
| GET | `/api/v1/organizations/:organizationId/members` | List members |
| PATCH | `/api/v1/organizations/:organizationId/members/:membershipId/role` | Change member role (owner-only) |
| PATCH | `/api/v1/organizations/:organizationId/members/:membershipId/status` | Change member status |
| GET | `/api/v1/organizations/:organizationId/venues` | Search/paginate venues |
| POST | `/api/v1/organizations/:organizationId/venues` | Create venue |
| GET | `/api/v1/organizations/:organizationId/venues/:venueId` | Read venue |
| PATCH | `/api/v1/organizations/:organizationId/venues/:venueId` | Update venue |
| DELETE | `/api/v1/organizations/:organizationId/venues/:venueId` | Deactivate venue |
| GET | `/api/v1/organizations/:organizationId/venues/:venueId/facilities` | Search/paginate facilities |
| POST | `/api/v1/organizations/:organizationId/venues/:venueId/facilities` | Create facility |
| GET | `/api/v1/organizations/:organizationId/venues/:venueId/facilities/:facilityId` | Read facility |
| PATCH | `/api/v1/organizations/:organizationId/venues/:venueId/facilities/:facilityId` | Update facility |
| DELETE | `/api/v1/organizations/:organizationId/venues/:venueId/facilities/:facilityId` | Deactivate facility |

Registry list endpoints support bounded pagination, search, status filters, allow-listed sorting, and facility type filters. Organization ID in a URL is only a selector; access is authorized against the authenticated user's active membership.

## M4 proposal — Event Portfolio & Scheduling

[Open draft PR #5](https://github.com/matiur25580/StagePilot/pull/5) proposes the first event planning workflow on top of the venue/facility registry:

- Tenant-scoped event register, detail, create, update, and list APIs
- Organization-local unique event codes
- Event type, description, venue/facility assignment, attendance, timezone, and schedule window
- Validation that venue and facility references are active and belong to the same organization
- Attendance validation against configured facility capacity
- Overlap checks for venue-wide and facility-specific reservations
- Explicit lifecycle: draft → planned → confirmed → in progress → completed, with controlled cancellation
- Status history with actor, time, reason, optimistic update guard, and append-only audit events
- Responsive event creation/register UI with role-aware controls and conflict feedback
- MongoDB-backed tests for lifecycle, schedule conflicts, capacity, tenant isolation, viewer RBAC, and audit events

**M4 limitations:** it is still a draft and not part of `main`. Facility capacity is a planning attribute, not a certified safe occupancy limit. Application-level overlap checks are not a distributed reservation lock for high-concurrency production use. No recurrence, ticketing, attendee management, run-of-show, crew/equipment allocation, or external calendar integration is included.

## Roadmap

| Milestone | Scope | Status |
| --- | --- | --- |
| M1 | Enterprise foundation, API/web, MongoDB, Docker, CI | Integrated on main |
| M2 | Identity, organizations, membership, RBAC, refresh rotation | Integrated on main |
| M3 | Venue/facility registry, hierarchy, capacity validation, audit | Integrated on main |
| M4 | Event portfolio, scheduling, lifecycle | Mainline integration PR pending |
| M5 | Production plans, run of show, milestones and dependencies | Planned |
| M6 | Equipment registry, allocation and maintenance | Planned |
| M7 | Workforce, crew scheduling and shift coordination | Planned |
| M8 | Vendor onboarding, contracts and service tracking | Planned |
| M9 | Attendee access operations and capacity visibility | Planned |
| M10 | Incidents, inspections and corrective actions | Planned |
| M11 | Budgets, event performance and operational reporting | Planned |
| M12 | Explainable advisory operational intelligence | Planned |

Realtime Socket.IO and background jobs with Redis/BullMQ are planned, not current integrations. AI features, when introduced, are intended to be advisory, explainable, and subject to qualified human review.

## Technology stack

Verified from the default-branch manifests and configuration:

| Layer | Technology |
| --- | --- |
| Language | TypeScript |
| Frontend | React 18, Vite 6, Lucide React |
| Backend | Node.js 22+, Express 4 |
| Database | MongoDB 7, Mongoose 8 |
| Validation | Zod |
| Authentication | bcryptjs, JWT, HttpOnly refresh cookies |
| Security | Helmet, CORS, express-rate-limit |
| Tests | Node.js test runner, tsx, MongoDB Memory Server |
| Tooling | npm workspaces, ESLint 9, Prettier 3 |
| Infrastructure | Docker, Docker Compose |
| CI | GitHub Actions |

## Local development

### Prerequisites

- Node.js 22 or newer
- npm 10 or newer
- Docker Desktop / Docker Engine (recommended)

### Install and configure

```bash
git clone https://github.com/matiur25580/StagePilot.git
cd StagePilot
npm install
cp apps/api/.env.example apps/api/.env
docker compose up -d mongodb
npm run dev
```

The API reads its environment from `apps/api/.env`. Configure these variables:

| Variable | Purpose | Development example |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode | `development` |
| `PORT` | API port | `4000` |
| `HOST` | Bind address | `0.0.0.0` |
| `MONGODB_URI` | MongoDB connection | `mongodb://127.0.0.1:27017/stagepilot` |
| `CORS_ORIGIN` | Trusted frontend origin | `http://localhost:5173` |
| `JWT_ACCESS_SECRET` | Access token signing secret | Replace with a unique random secret (32+ chars) |
| `JWT_REFRESH_SECRET` | Refresh token signing secret | Use a different unique random secret (32+ chars) |
| `ACCESS_TOKEN_TTL_SECONDS` | Access-token lifetime | `900` |
| `REFRESH_TOKEN_TTL_DAYS` | Refresh-session lifetime | `30` |
| `COOKIE_SECURE` | Secure cookie setting | `false` for local HTTP; `true` behind HTTPS |

The frontend reads `VITE_API_URL` and defaults to `http://localhost:4000`. Do not commit secrets or real attendee, workforce, vendor, customer, or venue-security information.

### Run

- Web application: [http://localhost:5173](http://localhost:5173)
- API: [http://localhost:4000](http://localhost:4000)
- Liveness: [http://localhost:4000/api/v1/health](http://localhost:4000/api/v1/health)
- Readiness: [http://localhost:4000/api/v1/health/ready](http://localhost:4000/api/v1/health/ready)

To start the full containerized stack:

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

GitHub Actions runs lint, typecheck, API tests, and build for pull requests and pushes to `main`. Check the run for the exact commit before treating a change as validated.

## Security and engineering principles

1. Resolve tenant scope from verified authentication and database-backed membership; never trust organization IDs or roles in request payloads.
2. Enforce tenant scope on every tenant-owned read, write, aggregate, export, background job, and realtime subscription.
3. Validate domain state transitions server-side and attribute them to an actor.
4. Keep sensitive business history auditable; application-level append-only audit behavior is not a substitute for independent tamper-proof storage.
5. Authorize realtime room membership server-side before introducing realtime features.
6. Keep AI outputs advisory, explainable, and subject to qualified human review.
7. Use synthetic/demo data only.
8. Treat venue capacity as planning metadata, never as a certified crowd-safety limit.

See [docs/MILESTONE_2.md](docs/MILESTONE_2.md), [docs/MILESTONE_3.md](docs/MILESTONE_3.md), [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md), and [docs/ROADMAP.md](docs/ROADMAP.md).

## Contributing

StagePilot uses dependency-ordered milestone branches. M1–M3 are integrated on `main`; M4 remains an open draft PR based on the M3 feature branch. Keep subsequent milestones stacked on the correct dependency branch, and do not describe a draft feature as integrated until its dependency chain is merged and its checks pass.

## License

No license file is present in the current repository. All rights remain with the repository owner unless a license is added.
