# Requirements — traceability matrix

One row per must, technical requirement, twist rule, Definition of Done item and gate, from
`docs/brief.md`. A row is **OK** only with a `file:line`, a test name and a live step;
otherwise it stays **TODO** or **PARTIAL** (AGENTS.md → GitHub traceability). Each row gets a
GitHub issue once the repo exists; put its number in the Issue column.

| ID | Requirement | Status | Code (file:line) | Test (name) | Live proof | Issue |
|---|---|---|---|---|---|---|
| R-01 | Services with an initial estimated duration; counters with the services they serve; working hours and breaks | TODO | | | | |
| R-02 | Ticket from the kiosk (tablet, optional print) or the phone (QR / link), with the chosen service and a public code | TODO | | | | |
| R-03 | Live display: called tickets per counter, the next ones, sound / announcement | TODO | | | | |
| R-04 | Phone page per ticket with position and estimated wait | TODO | | | | |
| R-05 | Counter console: call next, recall, mark absent, transfer to another service / counter, record real duration | TODO | | | | |
| R-06 | Priorities: appointments arriving in their window go first, configurable priority categories, urgencies marked by staff | TODO | | | | |
| R-07 | Absent: a ticket called twice without answer loses its turn, can be reactivated within a configurable window | TODO | | | | |
| R-08 | Phone notifications: "3 ahead of you", "your turn" (Web Push or SMS mock) | TODO | | | | |
| R-09 | Reports: mean wait and service time per service / counter / hour, peaks, abandonment | TODO | | | | |
| R-10 | Roles: client, counter operator, supervisor, admin; checked on the server | PARTIAL: roles, the guard and the login screens exist; only `/api/users` is limited by role so far | api/src/auth/session.guard.ts:25, web/src/roles.ts, web/src/App.tsx | users-api.spec.ts › answers 403 to every role except ADMIN; e2e/login.spec.ts › an operator logs in, sees the signed-in card, and logs out | https://bonuri-de-ordine-cu-estimare-de-a-teptare.onrender.com (log in, the card shows the role) | |
| T-01 | Display and ticket pages update by SSE / WebSocket | TODO | | | | |
| T-02 | Two counters calling at the same time never get the same ticket (test on real Postgres) | TODO | | | | |
| T-03 | Estimate from measured durations (moving averages per service, counter, hour of day), tested on FIELD.md data | TODO | | | | |
| T-04 | Queue state persisted; a server restart loses no ticket and no order (test) | TODO | | | | |
| T-05 | Kiosk and display are kiosk pages: full screen, no navigation, recover after reconnect | TODO | | | | |
| W-01 | Interleaving: a normal ticket never waits forever when priority tickets keep arriving | TODO | | | | |
| W-02 | A late appointment loses its priority after a tolerance | TODO | | | | |
| W-03 | Estimate accounts for counters serving the service now, scheduled breaks and people ahead with other services | TODO | | | | |
| W-04 | Estimate shown as an interval when uncertainty is high, never a falsely precise number | TODO | | | | |
| DoD-01 | Ran at the real institution (or a simulation with 15+ colleagues and real times) on live, with display and phone tickets | TODO | | | | |
| DoD-02 | Interleaving rule has at least 5 tests, including "priority tickets do not block the queue" | TODO | | | | |
| DoD-03 | Two counters cannot call the same ticket (test); restart does not lose the queue (test) | TODO | | | | |
| DoD-04 | Estimates compared with field times; the error documented | TODO | | | | |
| DoD-05 | The counter person used the console; feedback in INTERVIEW.md | TODO | | | | |
| G-01 | Live on a hosting service with HTTPS, `/api/health`, test accounts per role (gate) | OK | api/src/health/health.controller.ts:10, scripts/smoke.sh | health.spec.ts › answers 200 and says the database is reachable | https://bonuri-de-ordine-cu-estimare-de-a-teptare.onrender.com/api/health returns ok; `scripts/smoke.sh` on the live URL, all PASS (run by the user, 2026-12-05) | |
| G-02 | Real human input: INTERVIEW.md and FIELD.md with person, role, date, consent (gate) | TODO | | | | |
| G-03 | At least 10 tests pass in CI on GitHub Actions, with ledger-lint (gate) | OK | .github/workflows/ci.yml | api/test/*.spec.ts (17), web/test/*.test.tsx (10), e2e/login.spec.ts (2) | CI green on PR #1 and on main: https://github.com/RaduToolatenow/Bonuri-de-ordine-cu-estimare-de-a-teptare/actions/runs/47375479399 | |
| R-11 | A client with an optional account leaves a review (D-005; not in the sheet, asked by the user) | TODO | | | | |
