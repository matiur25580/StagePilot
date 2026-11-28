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
