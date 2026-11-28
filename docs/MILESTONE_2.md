# Milestone 2 — Enterprise Identity, Organizations & Multi-Tenancy

## Goal

Introduce a secure identity and organization boundary that later StagePilot modules can rely on. This milestone is the prerequisite for venue, event, workforce, vendor, and operations workflows.

## Delivery scope

### Identity and sessions
- User registration and login with normalized email addresses and strong password hashing (bcrypt).
- Short-lived signed access tokens and opaque, high-entropy refresh tokens.
- Persist only a cryptographic hash of each refresh token.
- Refresh-token rotation on every successful refresh; revoke the presented token and detect reuse.
- Logout revokes the active refresh-token family/session.
- Passwords, access tokens, and refresh tokens are never logged or returned in API responses.

### Organizations and membership
- Authenticated users can create an organization and become its initial owner.
- Organization membership is represented separately from user identity.
- Membership states: invited, active, suspended.
- Organization context is selected from memberships the authenticated user actually holds.
- The server derives tenant scope from the verified identity and active membership; client-supplied organization IDs are selectors only and must be authorized.

### Authorization
- Initial organization roles: owner, admin, operations_manager, member, viewer.
- Central permission map and reusable authorization middleware.
- Every organization-scoped route checks active membership and the required permission.
- Owner-only operations include transferring ownership and deleting/closing an organization; those workflows must be audited.

### Frontend
- Registration and login forms with server-side validation feedback.
- Authenticated application shell and protected-route handling.
- Organization creation and organization switcher limited to the current user's memberships.
- Session-aware logout and refresh handling; no token persistence in localStorage.

## API contract (initial target)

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

All request bodies and route parameters must be validated. API responses use the existing success/error envelope.

## Data and security requirements

- Unique normalized user email index.
- Tenant-scoped unique organization slug.
- Unique (organizationId, userId) membership index.
- Refresh-token hashes indexed for lookup and expiry; expired sessions are safely cleaned up.
- Never trust a user ID, role, or organization membership supplied by the client.
- Password hashing uses a modern work factor and is covered by tests.
- Token signing keys are validated from environment variables and documented as secrets; no default production secret.
- Rate-limit registration, login, and refresh endpoints.
- Use generic login errors to avoid account enumeration.
- Audit security-sensitive membership and organization changes without storing credentials or tokens.

## Required tests

- Registration, duplicate email, login success/failure, and password-hash behavior.
- Access-token verification, expiry, invalid signature, and missing-token behavior.
- Refresh rotation, revoked-token rejection, reuse detection, and logout revocation.
- Organization creation and membership listing.
- RBAC allow/deny cases for each initial role.
- Cross-tenant access attempts are denied even when a valid organization ID is supplied.
- Suspended membership cannot access organization resources.
- Validation and safe error-response behavior.

## Acceptance criteria

1. All identity and organization endpoints are authenticated or explicitly public as specified above.
2. Tenant scope is derived exclusively from verified server-side identity plus a database-backed active membership.
3. Every protected organization endpoint enforces permission checks.
4. Refresh-token rotation and revocation are persisted and tested.
5. Frontend auth and organization flows work against the API without storing bearer tokens in localStorage.
6. Lint, typecheck, API tests, and production builds pass in CI.
7. Documentation describes token lifecycle, role permissions, tenant boundary, and local setup.
8. No real personal, attendee, workforce, or customer data is introduced.

## Out of scope

- Venue/event domain models and workflows.
- SSO/SAML/OIDC enterprise federation, MFA, and SCIM provisioning.
- Billing, subscriptions, and organization plan enforcement.
- Realtime subscriptions, background jobs, and AI features.
- Production security certification or compliance claims.

## Dependency

This is a stacked milestone branch based on feat/milestone-1-enterprise-foundation. Merge Milestone 1 before merging Milestone 2. Do not retarget or merge this milestone directly into main ahead of its foundation dependency.
