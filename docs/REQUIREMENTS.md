# Requirements — traceability matrix

One row per must, technical requirement, twist rule, Definition of Done item and gate, from
`docs/brief.md`. A row is **OK** only with a `file:line`, a test name and a live step;
otherwise it stays **TODO** or **PARTIAL** (AGENTS.md → GitHub traceability). Each row gets a
GitHub issue once the repo exists; put its number in the Issue column.

| ID | Requirement | Status | Code (file:line) | Test (name) | Live proof | Issue |
|---|---|---|---|---|---|---|
| R-01 | Services with an initial estimated duration; counters with the services they serve; working hours and breaks | PARTIAL: the admin API for services, counters, their services and breaks exists; no admin screen yet; working hours not modelled yet | api/src/admin/admin.controller.ts:48, api/src/admin/admin.controller.ts:96 | admin-api.spec.ts › creates and edits a service; the public list shows only active ones; › sets the services a counter serves | `GET https://bonuri-de-ordine-cu-estimare-de-a-teptare.onrender.com/api/services` | #6 |
| R-02 | Ticket from the kiosk (tablet, optional print) or the phone (QR / link), with the chosen service and a public code | PARTIAL: the API takes a ticket and shows it by token; no kiosk or phone screen yet | api/src/queue/tickets.service.ts:48, api/src/queue/tickets.service.ts:71 | tickets-api.spec.ts › gives 10 tickets taken at the same moment 10 different numbers; › numbers tickets per service | `POST https://bonuri-de-ordine-cu-estimare-de-a-teptare.onrender.com/api/tickets` | #7 |
| R-03 | Live display: called tickets per counter, the next ones, sound / announcement | TODO |  |  |  | #8 |
| R-04 | Phone page per ticket with position and estimated wait | TODO |  |  |  | #9 |
| R-05 | Counter console: call next, recall, mark absent, transfer to another service / counter, record real duration | PARTIAL: the console API exists (call, recall, start, finish, absent after N calls, transfer to another service); no console screen yet; transfer to a counter waits for Q-009; reactivating an absent ticket waits for Q-005; not deployed yet | api/src/queue/console.controller.ts:11, api/src/queue/console.service.ts:89, api/src/queue/console.service.ts:123, api/src/queue/domain/console-actions.ts:20 | console-api.spec.ts › calls, starts and finishes a ticket, with one event each naming the counter and the operator; › transfers a ticket to another service with its code and arrival time (D-016); console-actions.spec.ts › allows each action only from its statuses |  | #10 |
| R-06 | Priorities: appointments arriving in their window go first, configurable priority categories, urgencies marked by staff | TODO |  |  |  | #11 |
| R-07 | Absent: a ticket called twice without answer loses its turn, can be reactivated within a configurable window | TODO |  |  |  | #12 |
| R-08 | Phone notifications: "3 ahead of you", "your turn" (Web Push or SMS mock) | TODO |  |  |  | #13 |
| R-09 | Reports: mean wait and service time per service / counter / hour, peaks, abandonment | TODO |  |  |  | #14 |
| R-10 | Roles: client, counter operator, supervisor, admin; checked on the server | PARTIAL: roles, the guard and the login screens exist; only `/api/users` is limited by role so far | api/src/auth/session.guard.ts:25, web/src/roles.ts, web/src/App.tsx | users-api.spec.ts › answers 403 to every role except ADMIN; e2e/login.spec.ts › an operator logs in, sees the signed-in card, and logs out | https://bonuri-de-ordine-cu-estimare-de-a-teptare.onrender.com (log in, the card shows the role) | #15 |
| T-01 | Display and ticket pages update by SSE / WebSocket | TODO |  |  |  | #16 |
| T-02 | Two counters calling at the same time never get the same ticket (test on real Postgres) | PARTIAL: tested on real PostgreSQL; not deployed yet | api/src/queue/console.service.ts:113 (row lock), api/prisma/migrations/20261204161359_init/migration.sql:254 | console-api.spec.ts › never gives two counters calling at the same moment the same ticket (T-02) |  | #17 |
| T-03 | Estimate from measured durations (moving averages per service, counter, hour of day), tested on FIELD.md data | TODO |  |  |  | #18 |
| T-04 | Queue state persisted; a server restart loses no ticket and no order (test) | PARTIAL: tested by closing and starting the app on the same PostgreSQL; not deployed yet | api/src/queue/console.service.ts:89, api/src/queue/domain/next-ticket.ts:7 | restart.spec.ts › loses no ticket and no order: the called ticket stays called and the next call follows arrival order |  | #19 |
| T-05 | Kiosk and display are kiosk pages: full screen, no navigation, recover after reconnect | TODO |  |  |  | #20 |
| W-01 | Interleaving: a normal ticket never waits forever when priority tickets keep arriving | TODO |  |  |  | #21 |
| W-02 | A late appointment loses its priority after a tolerance | TODO |  |  |  | #22 |
| W-03 | Estimate accounts for counters serving the service now, scheduled breaks and people ahead with other services | TODO |  |  |  | #23 |
| W-04 | Estimate shown as an interval when uncertainty is high, never a falsely precise number | TODO |  |  |  | #24 |
| DoD-01 | Ran at the real institution (or a simulation with 15+ colleagues and real times) on live, with display and phone tickets | TODO |  |  |  | #25 |
| DoD-02 | Interleaving rule has at least 5 tests, including "priority tickets do not block the queue" | TODO |  |  |  | #26 |
| DoD-03 | Two counters cannot call the same ticket (test); restart does not lose the queue (test) | PARTIAL: both tests exist and pass locally; CI on the pull request and live proof still to come | api/src/queue/console.service.ts:113 | console-api.spec.ts › never gives two counters calling at the same moment the same ticket (T-02); restart.spec.ts › loses no ticket and no order: the called ticket stays called and the next call follows arrival order |  | #27 |
| DoD-04 | Estimates compared with field times; the error documented | TODO |  |  |  | #28 |
| DoD-05 | The counter person used the console; feedback in INTERVIEW.md | TODO |  |  |  | #29 |
| G-01 | Live on a hosting service with HTTPS, `/api/health`, test accounts per role (gate) | OK | api/src/health/health.controller.ts:10, scripts/smoke.sh | health.spec.ts › answers 200 and says the database is reachable | https://bonuri-de-ordine-cu-estimare-de-a-teptare.onrender.com/api/health returns ok; `scripts/smoke.sh` on the live URL, all PASS (run by the user, 2026-12-05) | #30 |
| G-02 | Real human input: INTERVIEW.md and FIELD.md with person, role, date, consent (gate) | TODO |  |  |  | #31 |
| G-03 | At least 10 tests pass in CI on GitHub Actions, with ledger-lint (gate) | OK | .github/workflows/ci.yml | api/test/*.spec.ts (64), web/test/*.test.tsx (10), e2e/login.spec.ts (2) | CI green on PR #1 and on main: https://github.com/RaduToolatenow/Bonuri-de-ordine-cu-estimare-de-a-teptare/actions/runs/47375479399 | #32 |
| R-11 | A client with an optional account leaves a review (D-005; not in the sheet, asked by the user) | TODO |  |  |  | #33 |
