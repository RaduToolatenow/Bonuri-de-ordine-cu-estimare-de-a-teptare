# Decisions — Accounts and security

> Part of [DECISIONS.md](../DECISIONS.md), whose index lists every live decision. Status `approved` means obey.

## D-005 · Client accounts are optional
- **Status:** superseded-by D-032
- **Date:** 2026-12-04
- **Rule:** Taking a ticket never needs an account. A client may have a CLIENT account, used to leave reviews. Staff roles are OPERATOR, SUPERVISOR and ADMIN. The server sets the role; a request body never does.
- **Why:** The sheet gives each ticket a public code and a phone page. The user wants clients to be able to leave reviews, which needs an identity.
- **Rejected:** Mandatory client accounts (a kiosk ticket must take seconds); no client accounts at all (no reviews).
- **Evidence:** api/prisma/schema.prisma (enum Role, tickets.client_user_id optional), api/src/users/seed-accounts.ts; test api/test/seed.spec.ts › creates one account per role, with argon2id hashes, and can run twice.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-09

## D-006 · Login attempt limit
- **Status:** superseded-by D-022
- **Date:** 2026-12-04
- **Rule:** 5 failed logins per email and IP, or 50 per IP, within 15 minutes block login with 429 until the window has passed since the latest failure. An unknown email gets the same 401 message and takes as long as a wrong password. Failures are stored in the database.
- **Why:** Lab 2's security checklist asks for a rate limit on login; it was the most common gap in the first projects.
- **Rejected:** An in-memory limit (lost on restart); no limit.
- **Evidence:** api/src/auth/auth.service.ts:33 refuseIfBlocked; tests api/test/auth.spec.ts › blocks the sixth attempt after 5 failures with 429, and › answers a wrong password and an unknown email with the same 401 message. Live (2026-12-09 15:52 UTC, after #48): with made-up emails, the 6th wrong login answered 429, both without and with a different forged X-Forwarded-For on each attempt. Before #48 it never blocked on live (D-019).
- **Source:** user · confidence high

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

## D-022 · Login attempt limit, also per account
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** 5 failed logins per email and IP, 50 per IP, or 20 for one email from any IP, within 15 minutes block login with 429 until the window has passed since the latest failure that counts toward the limit reached. The per-email block applies to every IP and refuses a correct password too. An unknown email gets the same 401 message, the same 429 and takes as long as a wrong password. Failures are stored in the database.
- **Why:** The live audit of 2026-12-10: both limits of D-006 include the IP, so someone with many IPs could keep guessing one account; the four account emails are public in the repo docs.
- **Rejected:** Keeping D-006 and relying only on strong passwords (no limit on guessing); a lower per-email limit (a staff member on several devices would lock themselves out sooner). Accepted trade-off: anyone who knows a staff email can lock that account out for 15 minutes at a time.
- **Evidence:** api/src/auth/auth.service.ts refuseIfBlocked; tests api/test/auth.spec.ts › blocks an email after 20 failures spread over different IPs, even with the right password (D-022), › blocks the sixth attempt after 5 failures with 429, even with the right password (D-006), › answers a wrong password and an unknown email with the same 401 message. Live (2026-12-10 11:55 UTC, after #54): from one IP with a made-up email, after 5 failures (see D-023) one more wrong login answered 429 `Prea multe încercări. Mai încearcă peste 15 min.`, and another made-up email from the same IP still answered 401. The limit of 20 per email across IPs was not probed on live: Cloudflare refuses a forged CF-Connecting-IP (D-019), so it needs 20 real client addresses.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-023 · A rate limit checks and records an attempt in one step
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** A per-IP or per-account limit counts and records the attempt in one transaction, under a PostgreSQL advisory lock (`pg_advisory_xact_lock(hashtextextended(key, 0))`) on each limited key, before the slow or committing work. Tickets (D-012): lock `ticket-ip:<ip>`, count, then insert the `ticket_requests` row or refuse with 429. Login (D-022): lock `login-ip:<ip>`, then `login-email:<email>` (always in that order), count, then insert a `login_failures` row or refuse with 429, and commit; only then check the password, outside the lock, and delete the email-and-IP rows when it is right.
- **Why:** The live audit of 2026-12-10: the code counted first and inserted after, so parallel requests from one IP all saw a count under the limit; for login the gap was the whole argon2 check, which also let a burst run many 64 MiB hashes at once.
- **Rejected:** Counting and inserting without a lock (the race above); holding the lock during the password check (every login from one IP would wait about 1.6 s on the previous one); an in-memory lock (several instances, lost on restart).
- **Evidence:** api/src/queue/ticket-limit.ts take, api/src/auth/auth.service.ts recordAttemptUnlessBlocked; tests api/test/tickets-api.spec.ts › never takes more tickets than the limit when requests arrive at once (D-023), api/test/auth.spec.ts › refuses parallel attempts past the limit before checking any password (D-023). Live (2026-12-10 11:55 UTC, after #54): 12 parallel wrong logins for a made-up email answered 5 × 401 and 7 × 429. The ticket limit was not probed on live, to keep test tickets out of the real queue.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-024 · The live stream is limited per IP and in total
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** `GET /api/stream` refuses a new connection with 429 `Prea multe conexiuni de aici. Reîncarcă pagina mai târziu.` when this IP already holds 200 open streams, or when the server already holds 2000 in all. The count lives in memory: +1 when a stream opens, -1 when it closes. The IP is `clientIp()` (D-019). Both numbers are constants in code.
- **Why:** The live audit of 2026-12-10: anyone could hold thousands of long-lived connections open, which on a free Render instance can stop the display and the consoles (Q-010). One IP must cover a whole waiting room on the clinic's Wi-Fi (D-012) with a wide margin. In memory, unlike D-006, because the streams themselves live in this process (D-004): a restart drops them and resets the count together.
- **Rejected:** No limit; an admin setting (the admin cannot see open connections, so has nothing to tune it by); a count in the database (it would outlive the connections after a restart). Accepted side effect: a browser refused with 429 does not retry on its own; the screen shows its connection-lost state until the page is reloaded.
- **Evidence:** api/src/queue/stream-connections.ts, api/src/queue/stream.controller.ts; tests api/test/stream.spec.ts › refuses a stream past the per-IP limit with 429, and accepts one again after a stream closes (D-024); › refuses past the total limit across IPs, and frees a place when a stream closes; › refuses past the per-IP limit without affecting another IP; › keeps the limits approved in D-024. Live (2026-12-10 12:40 UTC, after #56 and #57): a stream opened normally (200, `text/event-stream`), and the display, kiosk and login pages were served. The 429 was not probed on live: it needs 200 open streams from one IP, which would load the live service; the test above covers it.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-032 · Client accounts are optional, and needed to book online
- **Status:** approved
- **Date:** 2026-12-30
- **Rule:** Taking a ticket never needs an account. A client may create a CLIENT account themselves, with a name, an email and a password of at least 10 characters; it is needed to book an appointment online (D-031) and to leave a review. At most 10 sign-ups per IP per hour, counted as in D-023. Staff roles are OPERATOR, SUPERVISOR and ADMIN. The server sets the role; a request body never does.
- **Why:** the user chose on 2026-12-30 that booking needs an account; D-005 had client accounts only for reviews and no way to create one.
- **Rejected:** mandatory accounts for tickets (a kiosk ticket must take seconds); online booking without an account.
- **Evidence:** api/prisma/schema.prisma (enum Role), api/src/users/seed-accounts.ts; test api/test/seed.spec.ts › creates one account per role, with argon2id hashes, and can run twice. Sign-up: api/src/auth/signup.service.ts:18, api/src/auth/auth.controller.ts:25, web/src/RegisterPage.tsx:11; tests signup-api.spec.ts › allows 10 sign-ups per IP per hour, also when they arrive at once; › never lets the body choose the role; RegisterPage.test.tsx. There is no email service, so an address is not verified and a password cannot be reset.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-30
