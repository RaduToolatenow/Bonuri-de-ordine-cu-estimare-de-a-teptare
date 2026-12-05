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
- D-005 · Client accounts are optional
- D-006 · Login attempt limit
- D-007 · Security headers on every response
- D-008 · ESLint and npm audit in CI
- D-009 · The ticket history is append-only
- D-010 · Calm public-service visual style
- D-011 · Web tests: Vitest with Testing Library, and Playwright end to end

---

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

## D-005 · Client accounts are optional
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** Taking a ticket never needs an account. A client may have a CLIENT account, used to leave reviews. Staff roles are OPERATOR, SUPERVISOR and ADMIN. The server sets the role; a request body never does.
- **Why:** The sheet gives each ticket a public code and a phone page. The user wants clients to be able to leave reviews, which needs an identity.
- **Rejected:** Mandatory client accounts (a kiosk ticket must take seconds); no client accounts at all (no reviews).
- **Evidence:** api/prisma/schema.prisma (enum Role, tickets.client_user_id optional), api/src/users/seed-accounts.ts; test api/test/seed.spec.ts › creates one account per role, with argon2id hashes, and can run twice.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-05

## D-006 · Login attempt limit
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** 5 failed logins per email and IP, or 50 per IP, within 15 minutes block login with 429 until the window has passed since the latest failure. An unknown email gets the same 401 message and takes as long as a wrong password. Failures are stored in the database.
- **Why:** Lab 2's security checklist asks for a rate limit on login; it was the most common gap in the first projects.
- **Rejected:** An in-memory limit (lost on restart); no limit.
- **Evidence:** api/src/auth/auth.service.ts:33 refuseIfBlocked; tests api/test/auth.spec.ts › blocks the sixth attempt after 5 failures with 429, and › answers a wrong password and an unknown email with the same 401 message.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-05

## D-007 · Security headers on every response
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** Every response carries a Content-Security-Policy that loads only from this origin and forbids framing, X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy no-referrer, and HSTS in production. The X-Powered-By header is removed.
- **Why:** Lab 2's security checklist; the app is served from one origin (D-001), so a same-origin policy costs nothing.
- **Rejected:** The helmet package (one more dependency for a handful of headers).
- **Evidence:** api/src/configure-app.ts:38; test api/test/security-headers.spec.ts › sends them on every response and hides the framework.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-05

## D-008 · ESLint and npm audit in CI
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** `npm run lint` runs typescript-eslint's recommended rules plus no-explicit-any and no-console. CI fails on a lint error and on a high or critical finding in production dependencies (`npm audit --omit=dev --audit-level=high`). An accepted finding is explained in a decision.
- **Why:** The clean code rules in AGENTS.md need a check that runs, not a promise; Lab 2 asks for npm audit in CI.
- **Rejected:** Prettier (formatting is not a requirement); auditing dev dependencies (build tools never run in production).
- **Evidence:** eslint.config.mjs, .github/workflows/ci.yml (lint and npm audit steps); package.json overrides effect to ^3.22.6 so the Prisma CLI's dependency has no high advisory.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-05

## D-009 · The ticket history is append-only
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** Every change to a ticket adds a row to `ticket_events`; a database trigger rejects UPDATE and DELETE on that table. Measured service and wait times are computed from these rows.
- **Why:** The estimate must come from measured durations (T-03), and the history explains each ticket's path to the counter person and the committee.
- **Rejected:** Only timestamps on the ticket row (a recall or transfer overwrites them).
- **Evidence:** api/prisma/migrations/20261204161359_init/migration.sql (trigger ticket_events_no_update_or_delete); test api/test/schema.spec.ts › keeps the ticket history append-only (D-009).
- **Source:** user · confidence high

## D-010 · Calm public-service visual style
- **Status:** approved
- **Date:** 2026-12-05
- **Rule:** Light theme by default; dark follows `prefers-color-scheme` with its own values. One teal accent. Inter Variable served by the app, with tabular numbers. Token values live only in `web/src/tokens.css`; components use classes and tokens, never inline styles (the CSP of D-007 blocks them). Text contrast ≥ 4.5:1, borders and focus ring ≥ 3:1, in both themes.
- **Why:** The display must be readable across a waiting room, and the same look runs on a kiosk tablet, phones and the counter PC.
- **Rejected:** P1's dark glow style (hard to read on a TV); the institution's colors (not chosen yet, Q-001); system fonts only (digits differ by device).
- **Evidence:** web/src/tokens.css, docs/design/DESIGN.md (contrast table), docs/design/mocks/DS-001-login.html, docs/design/screens/DS-001-mock.*.png.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-05

## D-011 · Web tests: Vitest with Testing Library, and Playwright end to end
- **Status:** approved
- **Date:** 2026-12-05
- **Rule:** Web components are tested with Vitest, jsdom and Testing Library, replacing only `fetch`. Every user flow that crosses the API gets a Playwright test against the built app and a real PostgreSQL, run in CI on every push.
- **Why:** The first screen; Lab 2 asks for end-to-end tests that run in CI, not only on a laptop.
- **Rejected:** Jest for the web (Vitest shares Vite's config); only one of the two kinds.
- **Evidence:** web/vite.config.ts (test), web/test/fake-server.ts, web/test/*.test.tsx, playwright.config.ts, e2e/login.spec.ts, .github/workflows/ci.yml (End-to-end tests step).
- **Source:** user · confidence high
