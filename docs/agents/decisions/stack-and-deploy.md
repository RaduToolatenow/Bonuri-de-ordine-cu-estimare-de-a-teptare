# Decisions — Stack and deploy

> Part of [DECISIONS.md](../DECISIONS.md), whose index lists every live decision. Status `approved` means obey.

## D-001 · TypeScript, NestJS 11 and React with Vite
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** The API is TypeScript on Node with NestJS, kept on major version 11. The UI is React built with Vite. In production NestJS serves the React build and the API under `/api` from one origin; locally Vite proxies `/api`.
- **Why:** The user reuses the stack of their first project, which they already know and can change live at the defense. One origin keeps the session cookie free of CORS.
- **Rejected:** Express or Fastify directly; Laravel, Django, .NET or Go.
- **Evidence:** api/package.json, web/package.json, api/src/main.ts (serves web/dist), web/vite.config.ts (proxy).
- **Source:** user · confidence high
- **Confirmed:** 2026-12-05

## D-002 · PostgreSQL 17 with Prisma 7
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** All data lives in PostgreSQL 17. The schema and versioned SQL migrations use Prisma, pinned to a stable 7.x release. Background jobs use pg-boss on the same database.
- **Why:** Calling the next ticket needs row locks (`SELECT … FOR UPDATE SKIP LOCKED`) and unique constraints so two counters never get the same ticket; the queue must survive a restart, so its state lives in the database, not in memory.
- **Rejected:** SQLite (not persistent on Render's disk), Redis for the queue (a second service).
- **Evidence:** api/prisma/schema.prisma, api/prisma/migrations/20261204161359_init/migration.sql; pg-boss is added with the first job.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-07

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

## D-008 · ESLint and npm audit in CI
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** `npm run lint` runs typescript-eslint's recommended rules plus no-explicit-any and no-console. CI fails on a lint error and on a high or critical finding in production dependencies (`npm audit --omit=dev --audit-level=high`). An accepted finding is explained in a decision.
- **Why:** The clean code rules in AGENTS.md need a check that runs, not a promise; Lab 2 asks for npm audit in CI.
- **Rejected:** Prettier (formatting is not a requirement); auditing dev dependencies (build tools never run in production).
- **Evidence:** eslint.config.mjs, .github/workflows/ci.yml (lint and npm audit steps); package.json overrides effect to ^3.22.6 and mysql2 to ^3.24.7 (GHSA-f763-mv98-7rv9) so the Prisma CLI's dependencies have no high advisory.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-011 · Web tests: Vitest with Testing Library, and Playwright end to end
- **Status:** approved
- **Date:** 2026-12-05
- **Rule:** Web components are tested with Vitest, jsdom and Testing Library, replacing only the network: `fetch` and `EventSource` (D-017). Every user flow that crosses the API gets a Playwright test against the built app and a real PostgreSQL, run in CI on every push.
- **Why:** The first screen; Lab 2 asks for end-to-end tests that run in CI, not only on a laptop.
- **Rejected:** Jest for the web (Vitest shares Vite's config); only one of the two kinds.
- **Evidence:** web/vite.config.ts (test), web/test/fake-server.ts, web/test/*.test.tsx, playwright.config.ts, e2e/login.spec.ts, .github/workflows/ci.yml (End-to-end tests step).
- **Source:** user · confidence high
- **Confirmed:** 2026-12-08
