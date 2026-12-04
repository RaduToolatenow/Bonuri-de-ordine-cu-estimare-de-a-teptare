# Architecture — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
Built so far: health check, login with an attempt limit, roles, security headers and the queue schema. The planned shape (D-001 to D-004): a React app (kiosk, display,
ticket page, counter console, admin) talks to a NestJS API under `/api`, which stores
everything in PostgreSQL and pushes live updates by SSE. One Render service runs the API,
the React build and the pg-boss jobs; the database is Supabase.

```text
Kiosk / phone ──POST ticket──┐
Counter console ─POST call──>│ NestJS /api ──> PostgreSQL (tickets, events, ...)
Display / ticket page <─SSE──┘      │
                                     └── pg-boss jobs (absent, appointment tolerance)
```

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| App setup | `api/src/main.ts`, `api/src/configure-app.ts` | prefix `/api`, validation, security headers (D-007), sessions in PostgreSQL, serving `web/dist` | PostgreSQL `session` |
| Config | `api/src/env.ts` | `requireEnv`: a missing variable stops the app | |
| Health | `api/src/health/` | `GET /api/health` runs `SELECT 1` | PrismaService |
| Auth | `api/src/auth/` | login, logout, me, attempt limit (D-006), `SessionGuard` + `@Roles` | PrismaService |
| Users | `api/src/users/` | public user shape, ADMIN list, seed accounts (D-005) | PrismaService |
| Data | `api/src/prisma/`, `api/prisma/` | Prisma client, schema, migrations, seed | PostgreSQL |
| Web | `web/src/` | placeholder page until the login screen (DS-001) is confirmed | API |
| Scripts | `scripts/smoke.sh` | smoke test against a local or live URL | API |
