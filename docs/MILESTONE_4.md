# Milestone 4 — Event Portfolio & Scheduling

## Goal

Deliver the first event planning workflow on top of the tenant-scoped venue and facility registry. Authorized organization operators can create draft events, assign them to an active venue and optional facility, plan their time window, and move them through an explicit lifecycle.

## Included

### Event register
- Organization-scoped event CRUD/list/detail APIs.
- Organization-local unique event codes.
- Event name, type, description, venue, optional facility, start/end, IANA time zone and expected attendance.
- Search, status and venue filters, bounded pagination and deterministic sorting.
- Venue and facility references must be active and belong to the authenticated organization.
- Expected attendance cannot exceed a configured facility capacity.

### Scheduling integrity
- Event start must precede event end.
- Schedule windows are stored as UTC instants; the selected IANA timezone is retained for operator display.
- Planned, confirmed and in-progress events reserve their venue/facility time window.
- Overlapping events on the same facility are rejected.
- Venue-wide events conflict with every other active event in the venue; facility-specific events also conflict with a venue-wide reservation.
- Different facilities in the same venue may be scheduled concurrently.
- Schedule changes for planned events re-run conflict checks.

### Lifecycle and audit
- Lifecycle: draft → planned → confirmed → in_progress → completed.
- Draft/planned events may be cancelled; confirmed/in-progress events may be cancelled with a reason.
- Completed and cancelled events are terminal.
- Event details are locked after confirmation; rescheduling of confirmed events is deferred to a future approval workflow.
- Status history stores actor, from/to state, timestamp and reason.
- Creation, updates and transitions append audit events.
- Atomic status update filters prevent two concurrent operators from silently overwriting the same prior status.

### Frontend
- Event register with venue/facility selection, date/time, timezone and attendance.
- Draft creation and lifecycle controls based on the operator's organization role.
- Visible schedule conflict, validation and loading feedback.
- Read-only organization roles can view but cannot mutate events.

## API

Base path: /api/v1/organizations/:organizationId/events

- GET / — bounded event register.
- POST / — create a draft event.
- GET /:eventId — read event details.
- PATCH /:eventId — update draft/planned event details.
- PATCH /:eventId/status — perform a validated lifecycle transition.

All endpoints require a valid access token, active organization membership and operations:read or operations:write permission. Organization IDs in the URL are selectors only; authorization is resolved from the authenticated user and database membership.

## Tests

MongoDB-backed integration tests cover:
- Event creation and lifecycle progression.
- Invalid terminal transitions.
- Overlapping planned event conflict on the same facility.
- Facility attendance capacity.
- Cross-tenant read denial.
- Viewer mutation denial.
- Append-only audit events for create and status changes.

## Limitations

- Scheduling checks are application-level checks and do not provide a distributed reservation lock for concurrent event creation. A database-level reservation strategy is required for high-concurrency production scheduling.
- No recurrence, multi-day split sessions, event dependencies, milestone task plans, ticketing, attendee management, equipment allocation, staffing, run-of-show, payments, or external calendar integrations.
- Facility capacity is an operator-configured planning limit, not a certified safe occupancy limit.
- No real-time collaboration or live venue sensor integration.
- This is portfolio demonstration software, not a certified crowd-safety or event operations system.

## Dependency

Branch: feat/milestone-4-event-portfolio-scheduling
Base: feat/milestone-3-venue-facility-registry
