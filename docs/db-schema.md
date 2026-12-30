# Database schema

Source of truth: `api/prisma/schema.prisma` and `api/prisma/migrations/`. PostgreSQL 17 (D-002).

```mermaid
erDiagram
  users ||--o{ tickets : "client (optional, D-032)"
  users |o--o{ appointments : "booked by the client (D-031)"
  users ||--o{ ticket_events : "actor"
  ticket_requests {
    text ip
  }
  signup_attempts {
    text ip
  }
  services ||--o{ counter_services : ""
  counters ||--o{ counter_services : ""
  counters ||--o{ counter_breaks : ""
  services ||--o{ tickets : "queue now"
  services ||--o{ tickets : "issued the number (D-016)"
  services ||--o{ appointments : ""
  appointments |o--o| tickets : ""
  priority_categories |o--o{ tickets : ""
  counters |o--o{ tickets : "called at"
  tickets ||--o{ ticket_events : "history (D-009)"
  tickets ||--o| push_subscriptions : "phone notifications (D-027)"
```

| Table | Purpose |
|---|---|
| `users` | accounts: CLIENT, OPERATOR, SUPERVISOR, ADMIN (D-032); argon2id password hash |
| `login_failures` | failed logins per email and IP, for the attempt limit (D-022); a row is written before the password check and removed on success (D-023) |
| `session` | express-session sessions (connect-pg-simple) |
| `services` | what a client comes for: letter (A, B…), name, initial duration in seconds, `appointment_min`: the length of an online appointment (D-031) |
| `counters` | the desks (ghișee) |
| `counter_services` | which services each counter serves |
| `counter_breaks` | scheduled breaks per counter (used by the estimate, W-03) |
| `priority_categories` | configurable priority groups (R-06) |
| `appointments` | a service, a time window and a unique 6-character `code`, given by the database, that the client types to take the ticket (D-031); linked to the ticket when the client arrives; `client_user_id` when a client booked it, empty when staff did |
| `tickets` | number per issuing service and day (a transfer changes `service_id`, never `issuing_service_id`, D-016), public token for the phone page, status, priority, urgency, counter, times |
| `ticket_events` | append-only history of every ticket change; measured durations come from here (D-009, T-03); a CALLED event records its `lane` (URGENT, APPOINTMENT, CATEGORY, NORMAL), which the interleaving quota reads; `PRIORITY_SET` records a mark set at the console (D-026) |
| `settings` | thresholds the admin changes (key → JSON): `ticketRateLimit` (D-012), `absentAfterCalls` (D-015), `notifyAhead` (D-027), `booking` (D-031); the queue rules' values come after the interview (Q-003, Q-004, Q-005) |
| `push_subscriptions` | one browser push subscription per ticket (endpoint, p256dh, auth) and when "turn is near" was sent (`near_sent_at`, once per ticket); deleted with the ticket, and by the notifier once the ticket is no longer WAITING or CALLED or is from an earlier day (D-027) |
| `ticket_requests` | tickets taken per IP, for the limit of D-012, counted and written under a lock (D-023); rows older than the window are pruned |
| `signup_attempts` | sign-ups tried per IP, for the limit of D-032, counted and written under a lock (D-023); rows older than an hour are pruned |

## Rules held by the database
- `tickets (issuing_service_id, service_day, number)` unique: no two tickets share a number on a day.
- `tickets_one_active_per_counter`: at most one CALLED or SERVING ticket per counter (T-02).
- `ticket_events` rejects UPDATE and DELETE (trigger `ticket_events_no_update_or_delete`); its
  foreign keys restrict deletes, so history is never rewritten.
- Every function the migrations define pins its `search_path` (the trigger function's is empty),
  so a caller cannot redirect its lookups (Supabase linter 0011).
- CHECKs: positive service duration, an online appointment of 15 to 30 minutes, one uppercase service letter, breaks and appointment
  windows end after they start, positive ticket numbers, non-negative call count, and
  `ticket_events_lane_only_on_called`: only a CALLED event has a lane (D-026).
