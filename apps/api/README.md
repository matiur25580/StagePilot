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
