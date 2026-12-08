# Decisions — Queue

> Part of [DECISIONS.md](../DECISIONS.md), whose index lists every live decision. Status `approved` means obey.

## D-009 · The ticket history is append-only
- **Status:** approved
- **Date:** 2026-12-04
- **Rule:** Every change to a ticket adds a row to `ticket_events`; a database trigger rejects UPDATE and DELETE on that table. Measured service and wait times are computed from these rows.
- **Why:** The estimate must come from measured durations (T-03), and the history explains each ticket's path to the counter person and the committee.
- **Rejected:** Only timestamps on the ticket row (a recall or transfer overwrites them).
- **Evidence:** api/prisma/migrations/20261204161359_init/migration.sql (trigger ticket_events_no_update_or_delete); test api/test/schema.spec.ts › keeps the ticket history append-only (D-009).
- **Source:** user · confidence high
- **Confirmed:** 2026-12-07

## D-013 · The operator picks the counter for the session
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** After login, an operator, supervisor or admin picks an active counter; it is stored in the session. Console actions work only on the session's counter.
- **Why:** People change desks between shifts; a fixed counter per account would need the admin for every change.
- **Rejected:** A fixed counter per account.
- **Evidence:** queue core plan approved 2026-12-07; the console routes come with the build.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-07

## D-014 · Calling order is arrival order until the priority rule is known
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** `nextTicket` picks the oldest WAITING ticket among the services the counter serves. Priority categories, urgency and appointments do not change the order until Q-003 and Q-004 are answered; only `nextTicket` and its tests change then.
- **Why:** The call action needs an order today, and inventing a priority rule is forbidden (AGENTS.md hard rules).
- **Rejected:** A guessed interleaving rule before the interview.
- **Evidence:** api/src/queue/domain/position.ts (arrival order for the people ahead); test position.spec.ts. next-ticket.ts comes with the console pull request.
- **Source:** user · confidence high
