# Milestone 3 — Venue & Facility Registry

## Goal

Deliver the first operational domain module on top of StagePilot's organization identity and tenant authorization boundary. Organizations can register physical venues and model the facilities inside each venue without exposing records across tenants.

## Delivery scope

### Venue registry
- Create, read, update, list, and deactivate organization-owned venues.
- Store name, organization-scoped code, description, timezone, and structured address fields.
- Enforce unique venue codes within an organization.
- Search by venue name or code; filter by active/inactive status; paginate and sort server-side.
- Preserve deactivated venue records rather than hard-deleting operational history.

### Facility registry
- Create, read, update, list, and deactivate facilities inside a venue.
- Supported facility types: building, hall, room, zone, and stage.
- Optional parent-child hierarchy with type compatibility rules.
- Store name, venue-scoped code, description, floor label, capacity, and area.
- Enforce unique facility codes within a venue.
- Validate positive integer capacity (maximum 1,000,000), area bounds, parent ownership, parent type, and child capacity against parent capacity.
- Prevent deactivating a venue while active facilities remain, and prevent deactivating a facility while active children remain.
- Prevent reducing a container's capacity below any active direct child's configured capacity.

### Security and tenancy
- All registry routes require a valid access token.
- Every request resolves active organization membership from the authenticated user and organization URL selector.
- operations:read protects reads; operations:write protects mutations.
- Tenant-owned queries include the server-resolved organization ID. Client-supplied organization IDs are never treated as authorization.
- Cross-tenant and non-member access is hidden as not found.
- Audit events are appended for venue/facility creation, updates, and deactivation.

### Frontend
- Organization-scoped venue list and creation form.
- Venue selection and facility list/creation.
- Inline editing and deactivation controls for authorized roles.
- Read-only roles can browse the registry but cannot see mutation forms.
- Loading/error/confirmation states and responsive layout.

## API routes

All routes are under /api/v1/organizations/:organizationId.

| Method | Route | Permission | Purpose |
| --- | --- | --- | --- |
| GET | /venues | operations:read | Search and paginate venues |
| POST | /venues | operations:write | Create venue |
| GET | /venues/:venueId | operations:read | Read venue |
| PATCH | /venues/:venueId | operations:write | Update venue |
| DELETE | /venues/:venueId | operations:write | Deactivate venue |
| GET | /venues/:venueId/facilities | operations:read | Search and paginate facilities |
| POST | /venues/:venueId/facilities | operations:write | Create facility |
| GET | /venues/:venueId/facilities/:facilityId | operations:read | Read facility |
| PATCH | /venues/:venueId/facilities/:facilityId | operations:write | Update facility |
| DELETE | /venues/:venueId/facilities/:facilityId | operations:write | Deactivate facility |

List query parameters: page (default 1), limit (default 20, maximum 100), search, status, sort (name, createdAt, or updatedAt), and order (asc or desc). Facility lists also accept type.

## Data model and indexes

- Venue: organizationId, name, code, description, timezone, address, status, creator/updater, timestamps.
- Facility: organizationId, venueId, optional parentFacilityId, name, code, type, description, floorLabel, capacity, areaSqM, status, creator/updater, timestamps.
- Unique venue index: (organizationId, code).
- Unique facility index: (organizationId, venueId, code).
- Additional tenant, status, hierarchy, and sorting indexes support common list queries.

## Validation and tests

The MongoDB-backed integration suite covers:
- Venue creation, listing/search, update, and deactivation.
- Facility creation, listing, update, and deactivation.
- Parent/child hierarchy and capacity constraints.
- Duplicate venue codes and invalid capacity.
- Tenant isolation and read-only role mutation denial.
- Audit event creation for registry mutations.

Run the full checks from the repository root:

    npm run lint
    npm run typecheck
    npm test
    npm run build
    npm run format:check

## Explicit limitations and out of scope

- Capacity is a planning attribute, not a certified safe occupancy limit or crowd-safety calculation.
- No floorplan editor, geospatial routing, fire-code validation, occupancy sensors, ticketing, or emergency-response automation.
- No file upload or document storage in this milestone.
- No facility booking, event scheduling, equipment allocation, or maintenance workflows.
- No hard-delete endpoint; deactivation preserves historical references.
- No claims of production certification or regulatory compliance.

## Dependency and merge order

This is a stacked milestone branch based on feat/milestone-2-enterprise-identity. Merge order remains M1 into main, then M2 into the M1 foundation, then M3 into M2. Do not retarget or merge this branch directly into main ahead of its dependencies.
