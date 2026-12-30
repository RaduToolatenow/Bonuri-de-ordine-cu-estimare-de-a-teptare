# Architecture — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
Built so far: health check, login with an attempt limit, roles, security headers, the queue schema, login and client sign-up, online booking, the admin configuration (API and screen), taking a ticket (API, the kiosk and the phone screen), the counter console (API and screen), and live updates for the console, the ticket page and the room display. The planned shape (D-001 to D-004): a React app (kiosk, display,
ticket page, counter console, admin) talks to a NestJS API under `/api`, which stores
everything in PostgreSQL and pushes live updates by SSE. One Render service runs the API
and the React build; the database is Supabase. No background jobs exist yet, so pg-boss (D-002) is not installed.

```text
Kiosk / phone ──POST ticket──┐
Counter console ─POST call──>│ NestJS /api ──> PostgreSQL (tickets, events, ...)
Display / ticket page <─SSE──┘
```

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| App setup | `api/src/main.ts`, `api/src/configure-app.ts` | prefix `/api`, the body parsers and validation with Romanian errors (`error-messages.ts`, C-001), security headers (D-007), sessions in PostgreSQL, serving `web/dist`; in production `trust proxy 1` and the D-019 client address rule (`api/src/client-ip.ts`: `clientIp`, used by the login and ticket limits) | PostgreSQL `session` |
| Config | `api/src/env.ts` | `requireEnv`: a missing variable stops the app | |
| Health | `api/src/health/` | `GET /api/health` runs `SELECT 1` | PrismaService |
| Auth | `api/src/auth/` | login, logout, me, attempt limit (D-022, D-023), `SessionGuard` + `@Roles`; client sign-up and its limit per IP in `signup.service.ts` (D-032) | PrismaService |
| Users | `api/src/users/` | public user shape, ADMIN list, seed accounts (D-032) | PrismaService |
| Data | `api/src/prisma/`, `api/prisma/` | Prisma client, schema, migrations, seed | PostgreSQL |
| Queue | `api/src/queue/` | public routes: active services, take a ticket (row lock on the service for the next number), the ticket page by token, with its wait estimate from `estimate.service.ts` and the rule in `estimate-setting.ts` (D-021); `ticket-limit.ts` (D-012); `GET /api/kiosk` and `kiosk-setting.ts` (D-018) | PrismaService |
| Live | `api/src/queue/queue-events.ts`, `stream.controller.ts`, `display.*` | `QueueEvents`, the in-process bus: a bare `changed` after each committed write (D-017); `GET /api/stream` (SSE), limited per IP and in total by `stream-connections.ts` (D-024); `GET /api/display` for the room display and the home page (`waiting`, D-033), with `lastCallAt`, which `web/src/useCallChime.ts` turns into the chime (D-030) | PrismaService |
| Console | `api/src/queue/console.*`, `counter-session.ts`, `absent-setting.ts` | the session's counter (D-013); call next with a row lock on today's WAITING tickets (T-02); recall, start, finish, absent, transfer, each with its event (D-015, D-016) | PrismaService |
| Appointments | `api/src/queue/appointments.*`, `web/src/AppointmentsPage.tsx`, `web/src/AppointmentCodeForm.tsx` | D-031: staff list, book and delete the appointments of a day (DS-011); the client's code becomes a ticket in `tickets.service.ts` (`takeForAppointment`); a row lock on the appointment keeps one ticket per code and stops a delete from racing the client | PrismaService, QueueEvents |
| Online booking | `api/src/queue/booking.*`, `booking-setting.ts`, `domain/booking-slots.ts`, `web/src/MyAppointmentsPage.tsx`, `web/src/BookingForm.tsx` | D-031: a client lists, books and cancels their own appointments (DS-015); `daySlots` and `freeSlots` give the free hours; a lock on the client's row and then on the service's row gives a slot once and keeps the limit of 3 | PrismaService, QueueEvents, AppointmentsService |
| Reports | `api/src/queue/reports.*`, `api/src/queue/domain/queue-report.ts`, `web/src/ReportsPage.tsx` | D-029: `GET /api/reports` loads the tickets of a period with their CALLED events; `queueReport`, a pure function, gives the means, the peak hours and the two abandonment counts; the screen (DS-012) is opened by a supervisor from the console and by an admin from the admin screen | PrismaService |
| Queue rules | `api/src/queue/domain/` | pure functions: `serviceDay` (Europe/Bucharest), `callOrder`, `laneOf` and `normalCallsSincePriority` (lanes, interleaving and appointment tolerance, D-026), `lostPriority` (who is told they came late, D-031), read by `nextTicket`, `position`, the estimate and the display; `applyAction` (console states, D-015), `serviceTimes` and `waitEstimate` (the estimate: service-time percentiles per group and a simulation of the open counters, D-021), `bucharestHour` | |
| Admin | `api/src/admin/` | ADMIN configuration of services, counters, breaks, the ticket limit, the absent calls and the kiosk reset and the estimate rule (D-021), the booking hours (D-031); staff list the counters | PrismaService, TicketLimitService |
| Notifications | `api/src/queue/push-notifier.service.ts`, `push-sender.ts`, `notify-setting.ts`, `web/public/sw.js` | D-027: the ticket page saves a browser push subscription per ticket; after each `changed` one pass deletes the subscriptions no longer useful and sends "turn is near" once (`nearTurnDue`, the call order's `position`); the console asks for "your turn" after a call or recall; `PushSender` encrypts and signs with the VAPID keys of the environment and never throws | PrismaService, QueueEvents, CallStateService, push services |
| DB errors | `api/src/prisma/db-errors.ts` | unique and CHECK violations become 409 and 400 | |
| Web | `web/src/` | `App.tsx` puts the theme switch (`ThemeSwitch.tsx`, DS-008, its storage in `theme.ts`, applied before the first render in `main.tsx`, D-025) on every screen and opens the public pages by address, with no session: the home page at `/` (`HomePage.tsx`, DS-013, D-033), the kiosk at `/chiosc` and taking a ticket on the phone at `/bon` (`TakeTicketPage.tsx`, DS-007, its QR in `QrCode.tsx` with `qrcode-generator`, D-018), the room display at `/afisaj` (`DisplayPage.tsx`, DS-006) and the phone page at `/bon/<token>` (`TicketPage.tsx`, DS-005, its words in `ticket-text.ts`); every other address, `/cont` first, asks `/api/auth/me` and shows the login form (`LoginPage.tsx`, DS-001) or, at `/cont/nou`, sign-up (`RegisterPage.tsx`, DS-014), the admin screen to an admin (`AdminPage.tsx`, DS-004: tabs `ServicesTab.tsx` and `CountersTab.tsx`, a counter's breaks in `CounterBreaks.tsx` with Bucharest time in `bucharest-time.ts` (D-020), their shared loading and saving in `admin-shared.tsx`), the counter console to other staff and to an admin who opens it (`ConsolePage.tsx`, DS-003) or a client's appointments (`MyAppointmentsPage.tsx`, DS-015); the console's state and actions live in `useConsole.ts`, which follows the live stream through `useLiveRefresh.ts` (also used by the public pages), the counter list in `CounterPicker.tsx`, the ticket and its actions in `TicketPanel.tsx`, its Romanian words in `console-text.ts`; `api.ts` is the client of C-001; `tokens.css` and `styles.css` (D-025) | API |
| Web tests | `web/test/`, `e2e/` | Vitest + Testing Library with only `fetch` replaced; Playwright against the built app (D-011) | |
| Scripts | `scripts/smoke.sh` | smoke test against a local or live URL | API |
