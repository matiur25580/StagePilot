# StagePilot Delivery Roadmap

StagePilot is delivered as dependency-ordered, reviewable milestones. A milestone is considered integrated only after its prerequisite branch is merged and its own pull request is reviewed and merged.

## Milestone sequence

| Milestone | Scope | Current branch / status |
| --- | --- | --- |
| M1 | Enterprise foundation: MERN TypeScript monorepo, API/web shells, configuration, CI, Docker, baseline security | Implemented on feat/milestone-1-enterprise-foundation; PR #1 open |
| M2 | Identity, organizations, memberships, database-backed RBAC, refresh rotation, tenant boundary | Implemented on feat/milestone-2-enterprise-identity; PR #2 open and stacked on M1 |
| M3 | Tenant-scoped venue and facility registry, capacity validation, audit events, management UI | Implemented on feat/milestone-3-venue-facility-registry; stacked on M2 and awaiting CI/review |
| M4 | Event portfolio, event scheduling, milestones, dependencies, and event lifecycle | Planned; depends on M3 |
| M5 | Production plans, run-of-show, technical resources, and equipment allocation | Planned; depends on M4 |
| M6 | Workforce, crew scheduling, shift coordination, and vendor operations | Planned; depends on M5 |
| M7 | Operations command center, incidents, inspections, and corrective actions | Planned; depends on preceding operational modules |
| M8 | Reporting, budget visibility, and explainable advisory intelligence | Planned; depends on validated domain data and workflows |

## Dependency rules

1. M1 must merge into main before M2 is retargeted and merged.
2. M2 must merge after M1 and before M3 is retargeted and merged.
3. M3 must merge after M2 and before M4 begins integration.
4. Never merge a stacked milestone directly into main while its base dependency remains unmerged.
5. A green workflow on a feature branch is evidence for that commit only; it does not imply the PR is merged or the feature is deployed.

## Engineering acceptance principles

- Every tenant-owned read and write is scoped by the authenticated user's active membership.
- Authorization is enforced server-side using database-backed permissions.
- Domain transitions are validated on the server and attributed to an actor.
- Sensitive business changes are auditable.
- Search, sorting, and pagination are server-side and bounded.
- Tests cover both successful behavior and tenant/permission boundary failures.
- Only synthetic/demo data is used.
- Portfolio scope and limitations are documented; do not claim certification or production adoption without evidence.
