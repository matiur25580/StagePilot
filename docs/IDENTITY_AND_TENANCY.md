# Identity and tenant access

## Account lifecycle

- Registration validates a strict payload, hashes passwords with bcrypt (cost factor 12), creates an organization and owner membership, and issues a short-lived access token plus an opaque refresh cookie.
- Login verifies an active account and password, then returns the user's active organizations.
- Access tokens are signed with the configured JWT secret, issuer and audience; the API checks the active user record on each authenticated request.
- Refresh tokens are random opaque values. Only SHA-256 digests are stored in MongoDB. Rotation revokes the previous token and links it to its replacement.
- Reuse of a revoked refresh token revokes the remaining active sessions in that token family.
- Logout revokes the current refresh session and clears the cookie.

## Cookie and secret configuration

The refresh cookie is HttpOnly, SameSite=Strict, scoped to /api/v1/auth, and Secure when COOKIE_SECURE=true. Use HTTPS and COOKIE_SECURE=true in production. JWT_ACCESS_SECRET must be a unique random secret of at least 32 characters. Never use the checked-in development placeholder outside a local sandbox.

Login and registration have separate rate limits. Passwords are never returned by the API and the password hash is excluded from ordinary User queries.

## Tenant context

The browser selects an organization using X-Organization-Id. This value is not authorization. The API verifies:
1. The bearer token is valid and belongs to an active user.
2. The user has an active Membership for the selected organization.
3. The Organization record is active.
4. If a route declares allowed roles, the membership role is permitted.

Only then does middleware attach a server-verified tenant context to the request. Tenant-owned routes must use that context for all reads and writes; they must not trust organization IDs in request bodies or query parameters.

## Roles

The initial role vocabulary is owner, admin, event_manager, venue_manager, operations_manager, crew_lead, crew, vendor and viewer. This milestone uses owner/admin for organization profile changes; domain permissions will be introduced with the corresponding event and venue modules.

## Audit events

Registration, login and organization profile changes create actor-attributed AuditEvent records. Audit records are append-only by application convention; no update/delete API is exposed in this milestone.

## Known limitations

- Organization invitations, membership administration, role editing, MFA, SSO, account recovery and step-up authentication are not included yet.
- Refresh-session cleanup/retention and security alerting need an operational policy before production.
- MongoDB-backed cross-tenant integration tests and browser-level auth tests are still required.
- This milestone is a portfolio implementation and is not a production security certification.
