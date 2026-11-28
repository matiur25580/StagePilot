# StagePilot Delivery Roadmap

StagePilot is delivered as dependency-ordered, reviewable milestones. A milestone is integrated into main only after its prerequisites and its own PR are reviewed and merged.

## Milestone sequence

| Milestone | Scope | Current branch / status |
| --- | --- | --- |
| M1 | Enterprise foundation: MERN TypeScript monorepo, API/web shells, configuration, CI, Docker, baseline security | Integrated on main (PR #1 merged) |
| M2 | Identity, organizations, memberships, database-backed RBAC, refresh rotation, tenant boundary | Implemented on feat/milestone-2-enterprise-identity; PR #2 merged into M1 branch, not main |
| M3 | Tenant-scoped venue and facility registry, capacity validation, audit events, management UI | Implemented on feat/milestone-3-venue-facility-registry; PR #3 merged into M2 branch, not main |
| M4 | Event portfolio, event scheduling, venue/facility allocation, lifecycle, overlap checks and audit history | In progress on feat/milestone-4-event-portfolio-scheduling; stacked on M3 |
| M5 | Production plans, run-of-show, technical resources, and equipment allocation | Planned; depends on M4 |
| M6 | Workforce, crew scheduling, shift coordination, and vendor operations | Planned; depends on M5 |
| M7 | Operations command center, incidents, inspections, and corrective actions | Planned; depends on preceding operational modules |
| M8 | Reporting, budget visibility, and explainable advisory intelligence | Planned; depends on validated domain data and workflows |

## Dependency rules

1. M1 is integrated on main.
2. M2 must be reviewed and integrated after M1.
3. M3 must be reviewed and integrated after M2.
4. M4 must be reviewed and integrated after M3.
5. A stacked PR must target its immediate prerequisite branch until the dependency chain is integrated. Do not merge a later milestone directly into main.
6. A green workflow validates only the exact commit it ran against; it does not imply a PR is merged or a feature is deployed.

## Engineering acceptance principles

- Every tenant-owned read and write is scoped by the authenticated user's active membership.
- Authorization is enforced server-side using database-backed permissions.
- Domain state transitions are validated on the server and attributed to an actor.
- Sensitive business history is auditable.
- Search, sorting, and pagination are server-side and bounded.
- Tests cover successful behavior and tenant/permission boundary failures.
- Only synthetic/demo data is used.
- Portfolio scope and limitations are documented; do not claim certification or production adoption without evidence.
