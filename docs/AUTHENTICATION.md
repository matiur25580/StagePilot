# Authentication, Sessions & Organization Access

## Session design

- Registration and login return a short-lived signed access token in the JSON response.
- The refresh token is a random opaque value delivered only in an HttpOnly cookie named stagepilot_rt.
- The browser should keep the access token in memory only. Do not write access or refresh tokens to localStorage, sessionStorage, URLs, or logs.
- Refresh-token records store SHA-256 hashes, not raw refresh tokens. Each successful refresh revokes the presented token and creates a replacement in the same session family.
- Reuse of a revoked refresh token revokes all still-active sessions in that family and requires a fresh login.
- Logout revokes the current refresh-token family and clears the cookie.
- Access tokens identify a user only. Organization roles and memberships are loaded from MongoDB for each organization-scoped request; they are not trusted from token claims.

## Cookie and deployment settings

The API reads JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_DAYS, and COOKIE_SECURE from environment configuration.

Production startup rejects the development-only signing secret values and requires COOKIE_SECURE=true. Serve the web application and API over HTTPS in production. Configure CORS with the exact trusted web origin and credentials enabled.

## Organization authorization

- An authenticated request selects an organization through its URL parameter.
- The API verifies that the organization exists and is active, then loads an active Membership for both the selected organization and the authenticated user.
- Missing membership is reported as not found to avoid disclosing tenant existence.
- Permissions are resolved from the membership's database-backed role.
- The client cannot submit a role or user ID to elevate its own access.
- The owner role cannot be assigned through the member-role endpoint; ownership transfer requires a separately designed audited workflow.

## Initial role matrix

| Role | Organization read | Member read | Member manage | Operations read/write |
| --- | --- | --- | --- | --- |
| owner | Yes | Yes | Yes | Yes |
| admin | Yes | Yes | Yes | Yes |
| operations_manager | Yes | Yes | No | Yes |
| member | Yes | No | No | Read only |
| viewer | Yes | No | No | Read only |

## Current API routes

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

## Security limitations still to address

This milestone does not yet include email verification, password reset, invitation delivery, MFA, SSO/SAML/OIDC, SCIM, ownership transfer, or a full audit-event subsystem. Before production use, add CSRF protections appropriate to the deployment topology, trusted-proxy configuration for rate limiting, and transactional consistency for organization creation. The current integration suite uses an ephemeral single-node MongoDB instance; introduce a replica-set test fixture if future workflows depend on MongoDB transactions.

## Automated integration coverage

The API integration suite starts an ephemeral MongoDB instance and verifies that refresh-token rotation stores only token hashes, a reused revoked token revokes the active family, logout revokes the family, the HTTP refresh endpoint rotates an HttpOnly cookie without exposing the refresh token in JSON, normalized email login works, and organization/member endpoints enforce tenant isolation and role permissions (including suspended memberships). Run it with `npm test` from the repository root; the first run may download the MongoDB test binary.
