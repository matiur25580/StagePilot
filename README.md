# StagePilot

Enterprise Event & Venue Operations Orchestration Platform.

StagePilot is a multi-tenant operations platform for event production companies, venues, convention centers, stadium operators, and event organizers. It brings venue planning, event production, technical resources, workforce, vendors, live operations, and incident workflows into one auditable workspace.

> Project status: repository initialized. Milestone 1 (enterprise foundation) is being developed in a dedicated pull request. Domain capabilities will be delivered incrementally and will not be described as implemented until verified.

## Product principles

- Tenant identity is derived from verified server-side authentication, never trusted from request payloads.
- Domain workflows use explicit state transitions and permission checks.
- Real-time updates are scoped to authorized organization and event membership.
- AI-assisted recommendations, when introduced, are advisory and explainable.
- Synthetic/demo data only; do not commit real customer, attendee, staff, or venue-sensitive data.

## Technology direction

- React, TypeScript, Vite
- Node.js, Express, TypeScript
- MongoDB, Mongoose
- Docker, Docker Compose, GitHub Actions

See the milestone pull requests and `docs/` for implementation details.
