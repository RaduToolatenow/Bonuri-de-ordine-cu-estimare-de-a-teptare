# Bonuri de ordine cu estimare de așteptare

Proiectul P50 (Web Avansat, anul 3, Runda 2). Un sistem de coadă pentru o instituție reală:
clientul ia un bon pentru un serviciu de la un chioșc sau de pe telefon, ghișeele cheamă
bonurile, afișajul din sală și pagina bonului de pe telefon se actualizează live, iar fiecare
bon arată un interval estimat de așteptare calculat din duratele măsurate.

- **Live:** https://bonuri-de-ordine-cu-estimare-de-a-teptare.onrender.com (Render + Supabase, deploys on every merge to `main`; see `docs/DEPLOY.md`).
- **Fișa proiectului:** [docs/brief.md](docs/brief.md) · **Cerințe și dovezi:** [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)

## Scope
Must: services and counters, tickets from kiosk or phone, live display, phone page with
position and estimate, counter console, priorities, absent rule, notifications, reports, four
roles. Twist: interleaving that never starves normal tickets, late appointments lose priority,
and the wait estimate is an honest interval validated against timed field observations.

**Built so far:** health check, login with an attempt limit, roles checked on the server,
security headers, the full queue schema, the login screen, CI with
end-to-end tests, the admin configuration API and its screen for services, counters and their breaks (an admin
lands on it after login), taking a ticket, and the counter console (API and screen: other staff
land on it after login), and live updates by SSE: the console, the phone page of a ticket
(`/bon/<token>`) and the room display (`/afisaj`) follow the queue without a reload. A client
takes a ticket at the kiosk (`/chiosc`, with a QR to the ticket page) or on the phone (`/bon`).
The phone page shows the estimated wait as an interval (8–15 min), simulated from the open
counters, their breaks and the measured service times. Every screen has a theme switch in its
corner (Auto, Luminos, Întunecat), kept on the device. Tickets are called in lanes: urgent first,
then appointments and priority categories, at most 1 after every 2 normal tickets (D-026); staff
mark a ticket at the console and the admin manages the categories. Staff book appointments; the client
types the code at the kiosk or on the phone to take the ticket (D-031). A client
with an account, created at `/cont/nou`, also books online: a free hour, Monday to Friday 08:00–20:00, up to 30 days
ahead, at most 3 at a time; on-time appointments are called by their booked time (D-026, D-031, D-032). A supervisor or admin sees reports: mean
wait and service times per service, counter and hour, the peak hour, absent and never-called tickets (D-029). On the ticket page a client can
turn on phone notifications (Web Push, D-027): one when 3 tickets are ahead, one when called. The
room display plays a chime on each call and recall (D-030). The public home page (`/`) shows how many
people wait for each service, live, and leads to taking a ticket; login is at `/cont` (D-033).

## Personal variables
| Variable | Value |
|---|---|
| Institution, services, counters | not chosen yet (Q-001) |
| Interleaving rule, priority categories | 1 priority ticket after every 2 normal ones, urgent first, appointments tolerated 15 min (D-026, after the interview); categories set by the admin |
| Field data for the estimate | after the 2-hour observation (FIELD.md) |

## Stack
TypeScript, NestJS 11, React + Vite (D-001) · PostgreSQL 17, Prisma 7, pg-boss (D-002) ·
Render + Supabase (D-003) · live updates by SSE (D-004).

```text
Kiosk / phone ──POST ticket──┐
Counter console ─POST call──>│ NestJS /api ──> PostgreSQL
Display / ticket page <─SSE──┘
```

## Run locally (5 minutes)
Needs Node 22+, Docker and Python 3.
```bash
cp .env.example .env          # replace every change_me
docker compose up -d --wait   # PostgreSQL on localhost:5433, plus a test database
npm ci
npm run db:migrate
npm run db:seed               # admin@, supervizor@, operator@, client@bonuri.test
npm run build && npm start    # http://localhost:3000
npm test                      # API (253) and web (178) tests; needs the database running
npm run e2e                   # Playwright: once, npx playwright install chromium; needs the seed
bash scripts/smoke.sh http://localhost:3000
```
**Sound on the room display:** browsers block audio until someone taps the page, so after `/afisaj`
is opened or reloaded, tap **Pornește sunetul** once. To skip the tap on the TV's computer, start
Chrome with `chrome --kiosk --autoplay-policy=no-user-gesture-required <url>/afisaj`.

Development: `npm run dev:api` and `npm run dev:web` (http://localhost:5173, proxies `/api`).

## Environment variables
| Variable | Purpose |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | local Docker database |
| `DATABASE_URL`, `TEST_DATABASE_URL` | app and test database |
| `SESSION_SECRET` | signs the session cookie; required |
| `PORT` | default 3000 |
| `SEED_ADMIN_PASSWORD`, `SEED_SUPERVISOR_PASSWORD`, `SEED_OPERATOR_PASSWORD`, `SEED_CLIENT_PASSWORD` | test accounts (seed and smoke test) |

## Docs
API: [docs/API.md](docs/API.md) · Schema: [docs/db-schema.md](docs/db-schema.md) ·
Deploy: [docs/DEPLOY.md](docs/DEPLOY.md) · Decisions: [docs/agents/DECISIONS.md](docs/agents/DECISIONS.md)
