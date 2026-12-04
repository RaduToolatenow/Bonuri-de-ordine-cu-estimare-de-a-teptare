# Architecture — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
Nothing is built yet. The planned shape (D-001 to D-004): a React app (kiosk, display,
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
Filled in as the skeleton is built.
