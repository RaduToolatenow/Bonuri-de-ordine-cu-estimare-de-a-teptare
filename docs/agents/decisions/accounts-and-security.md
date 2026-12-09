# Decisions — Accounts and security

> Part of [DECISIONS.md](../DECISIONS.md), whose index lists every live decision. Status `approved` means obey.

## D-005 · Client accounts are optional
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** Taking a ticket never needs an account. A client may have a CLIENT account, used to leave reviews. Staff roles are OPERATOR, SUPERVISOR and ADMIN. The server sets the role; a request body never does.
- **Why:** The sheet gives each ticket a public code and a phone page. The user wants clients to be able to leave reviews, which needs an identity.
- **Rejected:** Mandatory client accounts (a kiosk ticket must take seconds); no client accounts at all (no reviews).
- **Evidence:** api/prisma/schema.prisma (enum Role, tickets.client_user_id optional), api/src/users/seed-accounts.ts; test api/test/seed.spec.ts › creates one account per role, with argon2id hashes, and can run twice.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-09

## D-006 · Login attempt limit
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** 5 failed logins per email and IP, or 50 per IP, within 15 minutes block login with 429 until the window has passed since the latest failure. An unknown email gets the same 401 message and takes as long as a wrong password. Failures are stored in the database.
- **Why:** Lab 2's security checklist asks for a rate limit on login; it was the most common gap in the first projects.
- **Rejected:** An in-memory limit (lost on restart); no limit.
- **Evidence:** api/src/auth/auth.service.ts:33 refuseIfBlocked; tests api/test/auth.spec.ts › blocks the sixth attempt after 5 failures with 429, and › answers a wrong password and an unknown email with the same 401 message. Live (2026-12-09 15:52 UTC, after #48): with made-up emails, the 6th wrong login answered 429, both without and with a different forged X-Forwarded-For on each attempt. Before #48 it never blocked on live (D-019).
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

## D-012 · Taking a ticket is public, limited per IP
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** `POST /api/tickets` needs no login. At most 30 tickets per IP in 10 minutes, then 429 with a message. Requests are counted in `ticket_requests`, pruned after the window. Both numbers are settings the admin can change.
- **Why:** The kiosk and the phone page create tickets without accounts (Q-007); a public endpoint without a limit could flood the queue. The kiosk and phones on the clinic's Wi-Fi share one IP, so the limit is set for a whole room.
- **Rejected:** A staff login on the kiosk; no limit.
- **Evidence:** api/src/queue/ticket-limit.ts:33, api/prisma/migrations/20261207194127_ticket_requests/migration.sql; tests tickets-api.spec.ts › limits tickets per IP with 429 after the limit the admin set (D-012), admin-api.spec.ts › lets an ADMIN change the ticket limit per IP, within sane bounds (D-012). The address counted is the client's from D-019 (tickets-api.spec.ts › counts tickets by the address Cloudflare names, whatever X-Forwarded-For says); not probed on live, to keep test tickets out of the real queue.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-08

## D-019 · The client IP is Cloudflare's CF-Connecting-IP in production
- **Status:** approved
- **Date:** 2026-12-09
- **Rule:** In production, `clientIp(request)` returns the `CF-Connecting-IP` header when it holds one valid IP address, otherwise `request.ip`. Outside production (local runs and tests) it returns `request.ip`, unless a test turns the production rule on. The login limit (D-006) and the ticket limit (D-012) count this address. `trust proxy 1` stays, for secure cookies.
- **Why:** On live the per-IP limits never blocked: with one trusted hop, `request.ip` was a proxy's address, different from request to request. The diagnosis of 2026-12-09 (PR #47) showed that X-Forwarded-For has 3 entries (the client, then 2 proxies) and forged entries go in front of them; CF-Connecting-IP always equals the real client; Cloudflare overwrites a forged True-Client-IP and refuses a forged CF-Connecting-IP with 403; the app's direct peer is always private, so it is reachable only through Render's edge.
- **Rejected:** `trust proxy true` (anyone can forge their address); `trust proxy 3` (correct today, silently wrong if Render changes its proxy count); True-Client-IP (on some Cloudflare plans only an alias).
- **Evidence:** api/src/client-ip.ts, api/src/configure-app.ts (sets the rule in production), api/src/auth/auth.controller.ts:16, api/src/queue/tickets.controller.ts:31; tests client-ip.spec.ts › answers Cloudflare's CF-Connecting-IP in production; › ignores a forged X-Forwarded-For and True-Client-IP; auth.spec.ts › counts failures by the address Cloudflare names, so a forged X-Forwarded-For does not escape the limit (D-019); tickets-api.spec.ts › counts tickets by the address Cloudflare names, whatever X-Forwarded-For says (D-019). Live (2026-12-09 15:52 UTC, after #48): with made-up emails, the 6th wrong login answered 429, both without and with a different forged X-Forwarded-For on each attempt.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-09
