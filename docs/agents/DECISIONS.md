# Decisions — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> Constraints the code must obey. Status: `approved` (obey) · `proposed` (do not
> build on it) · `superseded-by <ID>` (kept to explain old code).
> Adding or changing an entry needs the user's OK (AGENTS.md → The gate).
<!-- graffino-agentic:end -->

## Index
### [Accounts and security](decisions/accounts-and-security.md)
- D-007 · Security headers on every response
- D-012 · Taking a ticket is public, limited per IP
- D-019 · The client IP is Cloudflare's CF-Connecting-IP in production
- D-022 · Login attempt limit, also per account
- D-023 · A rate limit checks and records an attempt in one step
- D-024 · The live stream is limited per IP and in total
- D-032 · Client accounts are optional, and needed to book online

### [Design](decisions/design.md)
- D-025 · Calm public-service visual style, with a theme switch
- D-033 · The home page is public at /, the account screens are at /cont

### [Queue](decisions/queue.md)
- D-009 · The ticket history is append-only
- D-013 · The operator picks the counter for the session
- D-015 · Console flow: call, start, finish
- D-016 · Transfer keeps the ticket's code and arrival time
- D-017 · Live events are bare signals
- D-018 · Taking a ticket at the kiosk and on the phone
- D-020 · Breaks are one-off intervals per counter until the interview
- D-021 · The wait estimate simulates the queue with measured service times
- D-026 · Calling order: lanes with interleaving and appointment tolerance
- D-027 · Phone notifications by Web Push
- D-029 · What the reports measure
- D-030 · The display chimes on each call and recall
- D-031 · Appointments are booked by staff or by a signed-in client, and claimed with a code

### [Stack and deploy](decisions/stack-and-deploy.md)
- D-001 · TypeScript, NestJS 11 and React with Vite
- D-002 · PostgreSQL 17 with Prisma 7
- D-003 · Deploy on Render and Supabase
- D-004 · Live updates by Server-Sent Events
- D-008 · ESLint and npm audit in CI
- D-011 · Web tests: Vitest with Testing Library, and Playwright end to end

