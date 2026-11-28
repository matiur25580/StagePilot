# StagePilot API

Express + TypeScript API workspace.

## Commands

- `npm run dev --workspace @stagepilot/api`
- `npm run typecheck --workspace @stagepilot/api`
- `npm test --workspace @stagepilot/api`
- `npm run build --workspace @stagepilot/api`

Copy `.env.example` to `.env` at `apps/api/.env`. MongoDB must be reachable before starting the API server.

## Current routes

- `GET /`
- `GET /api/v1/health`
- `GET /api/v1/health/ready`

This milestone provides the application foundation only; domain APIs are introduced in later milestones.


## Identity and organization API

Milestone 2 adds:
- POST /api/v1/auth/register
- POST /api/v1/auth/login
- POST /api/v1/auth/refresh
- POST /api/v1/auth/logout
- GET /api/v1/auth/me
- POST /api/v1/organizations
- GET /api/v1/organizations
- GET /api/v1/organizations/:organizationId
- GET /api/v1/organizations/:organizationId/members
- PATCH /api/v1/organizations/:organizationId/members/:membershipId/role
- PATCH /api/v1/organizations/:organizationId/members/:membershipId/status

Authentication returns a short-lived access token in the response body and sets a rotating refresh token in an HttpOnly cookie. Keep access tokens in memory in the web client. Do not store either token in localStorage or log them. Organization routes require a bearer access token and a database-backed active membership.

See ../../docs/AUTHENTICATION.md for the session lifecycle, initial role permissions, and current security limitations. See ../../docs/MILESTONE_2.md for acceptance criteria and explicit out-of-scope features.

## Integration tests

The API test suite includes MongoDB-backed integration coverage using an ephemeral `mongodb-memory-server` instance. The first test run may download a MongoDB binary. Coverage includes refresh-token rotation and reuse-family revocation, logout revocation, normalized-email login, and organization tenant isolation including suspended memberships.


## Venue and facility registry (Milestone 3)

All registry routes require a bearer access token and an active organization membership. The selected organization in the URL is only a selector; the API derives authorization from the authenticated user and database membership.

- GET /api/v1/organizations/:organizationId/venues
- POST /api/v1/organizations/:organizationId/venues
- GET /api/v1/organizations/:organizationId/venues/:venueId
- PATCH /api/v1/organizations/:organizationId/venues/:venueId
- DELETE /api/v1/organizations/:organizationId/venues/:venueId (soft deactivation)
- GET /api/v1/organizations/:organizationId/venues/:venueId/facilities
- POST /api/v1/organizations/:organizationId/venues/:venueId/facilities
- GET /api/v1/organizations/:organizationId/venues/:venueId/facilities/:facilityId
- PATCH /api/v1/organizations/:organizationId/venues/:venueId/facilities/:facilityId
- DELETE /api/v1/organizations/:organizationId/venues/:venueId/facilities/:facilityId (soft deactivation)

Reads require operations:read; mutations require operations:write. Venue codes are unique within an organization and facility codes are unique within a venue. Lists support bounded pagination, search, status filters, and sorting. Facility lists also support a facility type filter.

Facility types are building, hall, room, zone, and stage. Parent-child compatibility and configured capacity bounds are validated on the server. Capacity is an operational planning field, not a certified safe occupancy limit. Deactivation preserves records and is blocked while active child facilities remain.

See ../../docs/MILESTONE_3.md for the data model, acceptance criteria, limitations, and test coverage.
