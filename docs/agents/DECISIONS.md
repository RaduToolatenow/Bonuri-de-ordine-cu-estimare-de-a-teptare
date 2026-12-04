# Decisions — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> Constraints the code must obey. Status: `approved` (obey) · `proposed` (do not
> build on it) · `superseded-by <ID>` (kept to explain old code).
> Adding or changing an entry needs the user's OK (AGENTS.md → The gate).
<!-- graffino-agentic:end -->

## Index
- D-001 · TypeScript, NestJS 11 and React with Vite
- D-002 · PostgreSQL 17 with Prisma 7
- D-003 · Deploy on Render and Supabase
- D-004 · Live updates by Server-Sent Events

---

## D-001 · TypeScript, NestJS 11 and React with Vite
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** The API is TypeScript on Node with NestJS, kept on major version 11. The UI is React built with Vite. In production NestJS serves the React build and the API under `/api` from one origin; locally Vite proxies `/api`.
- **Why:** The user reuses the stack of their first project, which they already know and can change live at the defense. One origin keeps the session cookie free of CORS.
- **Rejected:** Express or Fastify directly; Laravel, Django, .NET or Go.
- **Evidence:** user's answer in the setup session, 2026-12-04; api/package.json and web/package.json come with the skeleton.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-04

## D-002 · PostgreSQL 17 with Prisma 7
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** All data lives in PostgreSQL 17. The schema and versioned SQL migrations use Prisma, pinned to a stable 7.x release. Background jobs use pg-boss on the same database.
- **Why:** Calling the next ticket needs row locks (`SELECT … FOR UPDATE SKIP LOCKED`) and unique constraints so two counters never get the same ticket; the queue must survive a restart, so its state lives in the database, not in memory.
- **Rejected:** SQLite (not persistent on Render's disk), Redis for the queue (a second service).
- **Evidence:** user's answer in the setup session, 2026-12-04; api/prisma/ comes with the skeleton.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-04

## D-003 · Deploy on Render and Supabase
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** One Render web service runs the app and the jobs; the database is Supabase Postgres. Every push to `main` deploys. A keep-alive cron opens `/api/health` so the free service never sleeps. Secrets are set only in the Render dashboard.
- **Why:** Lab 2 requires a real host with HTTPS from the first week and forbids tunnels to a laptop. The user deployed the first project the same way.
- **Rejected:** AWS Lightsail or a VPS with Docker Compose and Caddy; Railway or Fly.io.
- **Evidence:** user's answer in the setup session, 2026-12-04; docs/DEPLOY.md comes with the skeleton.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-04

## D-004 · Live updates by Server-Sent Events
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** The display screen, the ticket page on the phone and the counter console get live updates by SSE. The database is the source of truth: on every (re)connection a client first loads the current state by HTTP, then applies events. The public display stream carries no personal data.
- **Why:** The sheet requires SSE or WebSocket. Updates flow one way, from server to screens; actions go by HTTP POST. One Render instance, so an in-process event bus is enough.
- **Rejected:** WebSocket (two-way not needed); polling every second (forbidden by the sheet's spirit and wasteful).
- **Evidence:** user's answer in the setup session, 2026-12-04; the stream routes come with the skeleton.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-04
