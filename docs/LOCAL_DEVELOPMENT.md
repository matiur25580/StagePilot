# Local Development

## Requirements

- Node.js 22+
- npm 10+
- Docker Desktop (recommended)

## Setup

```bash
npm install
cp apps/api/.env.example apps/api/.env
docker compose up -d mongodb
npm run dev
```

The web application runs at http://localhost:5173. The API runs at http://localhost:4000.

## API endpoints

- `GET /` — API identity and version.
- `GET /api/v1/health` — process liveness.
- `GET /api/v1/health/ready` — readiness including MongoDB connectivity.

The readiness endpoint returns HTTP 503 until MongoDB is connected.

## Full container stack

```bash
docker compose up --build
```

The web container is served at http://localhost:5173 and the API at http://localhost:4000.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Never place production credentials or real attendee, crew, vendor, or venue security information in local development files.


## Identity and organization workspace (Milestone 2)

Copy the API environment example and set a unique JWT secret of at least 32 characters. Do not reuse the example placeholder in production.

- POST /api/v1/auth/register — create a user, organization, owner membership and refresh session.
- POST /api/v1/auth/login — authenticate and return the user's active organizations.
- POST /api/v1/auth/refresh — rotate the HttpOnly refresh cookie and issue a new short-lived access token.
- POST /api/v1/auth/logout — revoke the current refresh session.
- GET /api/v1/auth/me — return the authenticated profile and active organizations.
- GET /api/v1/organizations — list organizations available to the authenticated user.
- GET /api/v1/organizations/current — read the selected organization after membership verification.
- PATCH /api/v1/organizations/current — update the organization name (owner/admin only).

Tenant routes require the X-Organization-Id header, but the header is only a selector. The API verifies active membership and active organization status before setting request tenant context. Never accept a role or tenant authorization decision from the browser.

Passwords are hashed with bcrypt. Refresh tokens are opaque random values; only SHA-256 digests are stored. Refresh sessions rotate and reuse of a revoked token revokes the remaining active sessions in its token family. Cookies are HttpOnly, SameSite=Strict and Secure in production.

The web app uses the API at VITE_API_URL (defaults to http://localhost:4000/api/v1). The local .env.example includes a placeholder signing secret; replace it with a cryptographically random secret for any shared environment.
