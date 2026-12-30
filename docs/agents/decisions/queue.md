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
- **Evidence:** api/src/queue/console.controller.ts:21 pickCounter, api/src/queue/counter-session.ts sessionCounter (read on every request, so a closed counter stops at once), web/src/CounterPicker.tsx; tests console-api.spec.ts › answers 401 without a session, 403 to a CLIENT, and 409 before a counter is picked; › refuses an inactive counter with 400 and an unknown one with 404; ConsolePage.test.tsx › picks a counter, then shows its name and the waiting count.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-08

## D-014 · Calling order is arrival order until the priority rule is known
- **Status:** superseded-by D-026
- **Date:** 2026-12-07
- **Rule:** `nextTicket` picks the oldest WAITING ticket among the services the counter serves. Priority categories, urgency and appointments do not change the order until Q-003 and Q-004 are answered; only `nextTicket` and its tests change then.
- **Why:** The call action needs an order today, and inventing a priority rule is forbidden (AGENTS.md hard rules).
- **Rejected:** A guessed interleaving rule before the interview.
- **Evidence:** api/src/queue/domain/position.ts (arrival order for the people ahead), api/src/queue/domain/next-ticket.ts (the call); tests position.spec.ts, next-ticket.spec.ts › picks the oldest waiting ticket among the services the counter serves.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-015 · Console flow: call, start, finish
- **Status:** approved
- **Date:** 2026-12-08
- **Rule:** A ticket goes Call (CALLED) → Start (SERVING) → Finish (DONE). Recall and Absent work only while CALLED; Absent needs at least `absentAfterCalls` calls (an admin setting, default 2 from the sheet). Transfer works while CALLED or SERVING. A counter has one active ticket; calling while one is active answers 409. Service time is measured from STARTED to FINISHED.
- **Why:** Start marks the client present, so the time spent waiting for someone who never comes is not counted as service time; the estimate (T-03) needs clean durations.
- **Rejected:** Call → Finish without a start step (the walk to the counter and absent clients would count as service time).
- **Evidence:** api/src/queue/domain/console-actions.ts applyAction, api/src/queue/absent-setting.ts; tests console-actions.spec.ts › allows each action only from its statuses, console-api.spec.ts › refuses absent after one call and allows it after a recall, then follows the admin setting.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-016 · Transfer keeps the ticket's code and arrival time
- **Status:** approved
- **Date:** 2026-12-08
- **Rule:** A ticket transferred to another service keeps its code (A047) and its arrival time, so it lines up in the new service by when the client first took it. The number belongs to the issuing service (`tickets.issuing_service_id`), which also gives the letter.
- **Why:** A transferred client should not wait twice; the unique number per service and day would collide if the ticket moved to the new service's numbering.
- **Rejected:** Going to the back of the new queue; renumbering on transfer (the client's code would change).
- **Evidence:** api/prisma/migrations/20261208100000_ticket_issuing_service/migration.sql, api/src/queue/console.service.ts act; tests console-api.spec.ts › transfers a ticket to another service with its code and arrival time (D-016), tickets-api.spec.ts › numbers by the issuing service, so a ticket transferred into B leaves B its own numbers (D-016).
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-017 · Live events are bare signals
- **Status:** approved
- **Date:** 2026-12-08
- **Rule:** One public stream, `GET /api/stream`, sends the event `changed` with no data after every committed write to tickets, counters or services (taking a ticket, a console action, an admin change). A screen reloads its own HTTP route when it connects, when it reconnects and on each `changed`.
- **Why:** D-004 keeps the database as the only source of state; a signal carries nothing to leak on a public stream and no second format to keep in step with the HTTP routes. One institution's traffic makes the extra reloads cheap.
- **Rejected:** events that carry the new state (a second format per screen); a stream per ticket (more routes, no gain at this scale).
- **Evidence:** api/src/queue/queue-events.ts, api/src/queue/stream.controller.ts:10, the calls to `changed()` in api/src/queue/tickets.service.ts:71, api/src/queue/console.service.ts:109 and :153, api/src/admin/admin.controller.ts:144; web/src/useLiveRefresh.ts; tests stream.spec.ts › sends one signal for a call and for each console action; › sends nothing when the server refuses; › serves the signals as an event stream anyone can open, with no data in them; ConsolePage.test.tsx › reloads the console when the live stream says the queue changed, and when it reconnects (T-01).
- **Source:** user · confidence high
- **Confirmed:** 2026-12-09

## D-018 · Taking a ticket at the kiosk and on the phone
- **Status:** approved
- **Date:** 2026-12-09
- **Rule:** `/chiosc` (the tablet) and `/bon` (the phone) share one public screen that lists the active services. The kiosk shows the code and a QR to `/bon/<token>`, then returns to the list on Gata or after `kioskResetSec` seconds (an admin setting, default 20, allowed 10–300, read publicly at `GET /api/kiosk`). The phone goes straight to `/bon/<token>`. The QR is drawn with `qrcode-generator` (MIT, no dependencies). No printing.
- **Why:** R-02 asks for a ticket from the kiosk or the phone, and T-05 for a kiosk page; one screen keeps the list and its errors in one place. The QR lets the client follow the ticket on the phone (R-04). A timeout clears the previous client's ticket for the next person; its value is a setting, not a constant.
- **Rejected:** Two separate screens (duplicated list and errors); a button-only reset (the next person sees the previous ticket); the `qrcode` package (pulls `yargs` and `pngjs` for its CLI); printing (optional in the sheet, the institution is not known yet, Q-001).
- **Evidence:** web/src/TakeTicketPage.tsx, web/src/QrCode.tsx, api/src/queue/kiosk-setting.ts, api/src/queue/tickets.controller.ts:19, api/src/admin/admin.controller.ts:145; tests TakeTicketPage.test.tsx › lists the active services and, on a tap, shows the code, the service and a QR to the ticket page; › goes back to the services on its own after the seconds the admin set; › opens the ticket page at /bon/<token> right after a tap; admin-api.spec.ts › lets only an ADMIN set after how many seconds the kiosk goes back to the services, default 20 (D-018); tickets-api.spec.ts › tells the kiosk, without an account, after how many seconds to go back to the services (D-018); e2e/kiosk.spec.ts.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-020 · Breaks are one-off intervals per counter until the interview
- **Status:** approved
- **Date:** 2026-12-09
- **Rule:** A break has a date, a start and an end on the same day, typed and shown in Europe/Bucharest and stored in UTC. The admin adds and deletes a counter's breaks in the Ghișee tab; the list shows the breaks that end today or later (`GET /api/admin/counters/:id/breaks?from=<today's Bucharest midnight>`). No edit, no repeating breaks, no overlap rule.
- **Why:** R-01 needs a breaks screen; how breaks really work is still open (Q-002, interview question 9), so the screen uses the model the schema already has and adds nothing that the interview could contradict.
- **Rejected:** Waiting for the interview; a third Pauze tab; showing past breaks; editing a break.
- **Evidence:** api/src/admin/admin.controller.ts:105 (the list from `from`), web/src/CounterBreaks.tsx, web/src/bucharest-time.ts; tests admin-api.spec.ts › lists a counter's breaks that end at or after `from`, by start time (D-020), bucharest-time.test.tsx, CounterBreaks.test.tsx, e2e/admin.spec.ts › an admin adds a break to a counter in Bucharest time, sees it, and deletes it (D-020); screenshots docs/design/screens/DS-004-breaks*.png; on the live site the admin added and deleted a break (done by the user, 2026-12-10; PR #50).
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-021 · The wait estimate simulates the queue with measured service times
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** A waiting ticket's estimate is an interval in whole minutes. Short and long service times are the 25th and 75th percentile of the service times (STARTED → FINISHED, D-015) of DONE tickets finished in the last 14 days, per service + counter + hour of day (Europe/Bucharest); a group with fewer than 10 times falls back to service + hour, then to the service, then to the service's initial duration ± 50%. The open counters, their current tickets and their breaks (D-020) are simulated in the call order (D-026), once with the short and once with the long times; the wait ends when a counter calls the ticket. No open counter serving the service gives no estimate. The five values are one admin setting, `estimate`.
- **Why:** T-03, W-03 and W-04 ask for an estimate from measured times that counts the counters serving the service now, the breaks and the people ahead in other services, shown as an honest interval. The user chose the values on 2026-12-10.
- **Rejected:** a single number when the interval is narrow; the mean ± 1 standard deviation; the last 50 times per group; no estimate before measured times exist.
- **Evidence:** api/src/queue/domain/service-times.ts:42, api/src/queue/domain/wait-estimate.ts:68, api/src/queue/estimate.service.ts:18, api/src/queue/tickets.service.ts:97, api/src/queue/estimate-setting.ts, api/src/admin/admin.controller.ts:176, web/src/ticket-text.ts, web/src/TicketPage.tsx:79; tests service-times.spec.ts, wait-estimate.spec.ts (› counts an urgent ticket that arrived after mine as ahead of me (D-026)), tickets-api.spec.ts › estimates the wait from the initial duration ± 50% before any service time is measured (D-021); › estimates from the service times of the last 14 days and ignores older ones (D-021); admin-api.spec.ts › lets only an ADMIN set the estimate rule (D-021); TicketPage.test.tsx › shows the estimated wait as an interval while waiting, and says so when there is none (D-021); screenshots docs/design/screens/DS-005*.png; on the live site a ticket page showed the estimate (done by the user, 2026-12-10; PR #52).
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-026 · Calling order: lanes with interleaving and appointment tolerance
- **Status:** approved
- **Date:** 2026-12-23
- **Rule:** Per service, the WAITING tickets are called in four lanes: urgent tickets, outside the quota; appointments on time, by the start of their window, then by arrival (changed 2026-12-30); the other lanes by arrival: tickets of an active priority category; normal tickets. An appointment is on time when its ticket was taken at most `appointmentTolerance` minutes (default 15) after its window starts, and counts as priority only from the window start; before that, and when late, it is a normal ticket. After a priority call (appointment or category) in a service, the next priority ticket of that service waits until `interleave` normal tickets (default 2) were called, unless no normal ticket waits. A counter with several services takes the first ticket of each service's order and picks by lane, then by the order inside that lane. Each CALLED event records its lane. Only staff (operator, supervisor, admin) mark a waiting ticket urgent or set its category; the admin manages the categories. One function, `callOrder`, feeds the call, the position, the estimate and the display.
- **Why:** W-01, W-02 and R-06; the front desk interview (2026-12-22) asked for real emergencies at once and 1 priority ticket among 1–2 normal ones, with a 10–15 minute tolerance for late appointments; the user chose the values and the order on 2026-12-23 (Q-003, Q-004). On 2026-12-30 the user chose the booked time inside the appointment lane, so that booking sets the order.
- **Rejected:** priority growing with waiting time (harder to explain, and the interview asked for a ratio); a quota per counter (the display, position and estimate are per service); a job that drops late appointments (lateness is known when the ticket is taken); the client choosing a category at the kiosk.
- **Evidence:** api/src/queue/domain/call-order.ts:36 laneOf, :45 aheadInLane, :55 callOrder, :80 normalCallsSincePriority; api/src/queue/domain/next-ticket.ts:8, api/src/queue/domain/position.ts:27, api/src/queue/domain/wait-estimate.ts:44; api/src/queue/call-state.ts:53; api/src/queue/console.service.ts:94 (lane on the CALLED event); api/src/queue/priority-marks.service.ts:25; api/src/queue/display.service.ts:53; api/src/admin/admin.controller.ts:194 and :218; api/prisma/migrations/20261223110031_priority_lane/migration.sql (lane column, CHECK ticket_events_lane_only_on_called); web/src/PriorityForm.tsx:13, web/src/CategoriesTab.tsx:7; tests call-order.spec.ts › calls on-time appointments by their booked time, not by arrival; the same time goes by arrival; › calls 4 priority tickets arriving after 6 normal ones as P N N P N N P N N P; › does not let priority tickets block the queue: each normal ticket is called within 3 calls while priority ones keep arriving; › treats an early appointment as normal until its window starts, then as priority; priority-api.spec.ts › keeps the quota between calls from two counters of the same service; › calls an urgent ticket first, an on-time appointment before a category, and a late appointment as normal; › treats a ticket of an inactive category as normal; position.spec.ts › counts a ticket that arrived later but is called first, such as an urgent one (D-026); wait-estimate.spec.ts › counts an urgent ticket that arrived after mine as ahead of me (D-026); e2e/priority.spec.ts › an operator marks a waiting ticket urgent, and the next call brings it first; screenshots docs/design/screens/DS-009*.png, DS-010*.png.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-30

## D-027 · Phone notifications by Web Push
- **Status:** approved
- **Date:** 2026-12-23
- **Rule:** The client opts in with a button on the ticket page; the browser's push subscription is saved for that one ticket (replaced on a second opt-in). The server sends with VAPID keys from the environment (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`; production refuses to start without them): "Mai sunt N în fața ta" once, when `notifyAhead` (setting, default 3) or fewer tickets are ahead in the call order (D-026), also at once when that is already true at opt-in and never again after a transfer; and "E rândul tău: <code> la <counter>" on each call and recall. The subscription endpoint must be https on a known push host (FCM, Mozilla, Apple, Windows). A subscription is deleted when its ticket is no longer waiting or called, is from an earlier day, or the push service answers 404/410. Sending never blocks or fails a queue action; it runs in-process after the change is committed.
- **Why:** R-08; the front desk interview (2026-12-22) asked for a free browser notification with no app to install; the user chose Web Push, 3 ahead, the two moments and a button on 2026-12-23 (Q-006).
- **Rejected:** a notification from the open page only (it stops when the phone locks); a warning by minutes (the estimate's error is unknown, Q-008); an SMS mock (a phone number is personal data, and the interview's SMS costs money); pg-boss jobs (not installed; one Render instance needs no queue); asking for permission when the page opens (browsers block prompts not started by a tap).
- **Evidence:** api/src/queue/domain/near-turn.ts:2; api/src/queue/push-notifier.service.ts:69 subscribe, :82 check, :92 turn, :118 pass; api/src/queue/push-sender.ts:41; api/src/queue/console.service.ts:122 and :171; api/src/queue/tickets.controller.ts:47; api/src/queue/tickets.dto.ts (push hosts); api/src/admin/admin.controller.ts:248; the VAPID keys are read by `requireEnv` when PushSender is created (api/src/queue/push-sender.ts:31); api/prisma/migrations/20261223155221_push_subscription/migration.sql; web/src/usePushOptIn.ts:52, web/src/PushOptIn.tsx:7, web/public/sw.js; tests near-turn.spec.ts, push-sender.spec.ts › sends an encrypted message signed with the VAPID key; › refuses to start without the VAPID keys in the environment; › refuses to start with a public key that is not a VAPID key, such as a random hex value; › refuses to start when the two keys are not one pair; push-api.spec.ts › is sent once when 3 are ahead in the call order, and not again on later calls; › is sent at once when the ticket is already near at opt-in; › counts an urgent ticket that arrived later as ahead (D-026); › is sent with the counter on the call and on each recall; › refuses an endpoint that is not https on a known push service, and bad keys; › deletes the subscriptions of tickets no longer waiting or called, and of earlier days; PushOptIn.test.tsx › on a tap asks for permission, subscribes with the server key and saves the subscription; screenshots docs/design/screens/DS-005-push*.png.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-24

## D-028 · Appointments are booked by staff and claimed with a code
- **Status:** superseded-by D-031
- **Date:** 2026-12-25
- **Rule:** An operator, supervisor or admin books a service and a window (start and end on one day, typed in Europe/Bucharest, stored in UTC); no name or other personal data is stored. The database gives each appointment a unique 6-character code. At the kiosk or on the phone the client types the code and gets one ticket linked to the appointment, only on the appointment's day, counted under the ticket limit (D-012), wrong codes included. D-026 then decides whether it is on time or late. A client who loses priority for being late is told so on the kiosk ticket and the ticket page. An unused appointment can be deleted; none can be edited. The kiosk's code form closes after `kioskResetSec` (D-018) without typing.
- **Why:** R-06 and W-02 need real appointments; in the interview patients book by phone, online or in the clinic's app and confirm arrival at reception, so staff enter them and the code spares the desk extra clicks on arrival. The user chose this on 2026-12-25.
- **Rejected:** staff marking a normal ticket as an appointment (clicks per patient at a busy desk); clients booking online (needs working hours, slot length and capacity, Q-002); storing a name (personal data, not needed).
- **Evidence:** api/src/queue/appointments.service.ts, api/src/queue/tickets.service.ts (takeForAppointment), api/src/queue/domain/call-order.ts:27 (lostPriority), api/prisma/migrations/20261225190000_appointment_code/migration.sql, web/src/AppointmentsPage.tsx, web/src/AppointmentCodeForm.tsx; tests appointments-api.spec.ts, AppointmentsPage.test.tsx, TakeTicketPage.test.tsx, e2e/appointments.spec.ts; mocks DS-011, DS-007 (9-15), DS-005 (21), DS-003 (15-18).
- **Source:** user · confidence high
- **Confirmed:** 2026-12-25

## D-029 · What the reports measure
- **Status:** approved
- **Date:** 2026-12-25
- **Rule:** Only SUPERVISOR and ADMIN see the reports. The period is whole service days, today by default, at most 92 days. Mean wait time is from taking the ticket to its first call, counted for the service and counter of that call and the Bucharest hour the ticket was taken; a second wait after a transfer is not counted. Mean service time is STARTED to FINISHED of DONE tickets (D-015), by the hour started. The peak is the hour with the most tickets taken. Abandonment is two separate numbers: Absenți (ABSENT) and Nechemați (still WAITING after their service day). A ticket is counted as taken at the service it was taken for, and as Absent or Nechemat at the service it ended up in; Chemate, per counter, counts calls, not recalls. Hours that tie are all peaks.
- **Why:** R-09; a ticket never called may mean the desk closed, not that the client left, so the two are not added up. The user chose this on 2026-12-25.
- **Rejected:** absent tickets only (misses people who left before being called); one abandonment number (mixes two causes); reports for operators; averages in SQL (the rules belong in tested pure functions).
- **Evidence:** api/src/queue/domain/queue-report.ts:66, api/src/queue/reports.service.ts, api/src/queue/reports.controller.ts, web/src/ReportsPage.tsx; tests queue-report.spec.ts, reports-api.spec.ts, ReportsPage.test.tsx, App.test.tsx; mock DS-012. The waits come from the CALLED events (D-009), the service times from the ticket's start and finish.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-25

## D-030 · The display chimes on each call and recall
- **Status:** approved
- **Date:** 2026-12-25
- **Rule:** The room display plays a two-tone chime, made in the browser with Web Audio, on each call and recall; calls that arrive together give one chime, and the first load gives none. While the browser blocks audio, the display shows Pornește sunetul; one tap turns the sound on and plays the chime once. No spoken announcement.
- **Why:** R-03 asks for a sound or an announcement; browsers block audio until someone taps the page. The user chose the chime alone on 2026-12-25.
- **Rejected:** a spoken announcement (depends on a Romanian voice installed on the TV's computer); an audio file (one more asset, no gain).
- **Evidence:** web/src/useCallChime.ts, web/src/DisplayPage.tsx (Pornește sunetul), api/src/queue/display.service.ts (lastCallAt); tests display-api.spec.ts › moves lastCallAt on a call and on a recall, not when the ticket is started or finished (D-030); DisplayPage.test.tsx › chimes once on a new call or recall, not on the first load and not on an unchanged reload; › shows Pornește sunetul only while the browser blocks audio; a tap turns it on and chimes once; mock docs/design/mocks/DS-006-display.html; screenshots docs/design/screens/DS-006-sound-off*.png. Not heard on a real TV yet.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-25

## D-031 · Appointments are booked by staff or by a signed-in client, and claimed with a code
- **Status:** approved
- **Date:** 2026-12-30
- **Rule:** An operator, supervisor or admin books a service and a window (start and end on one day, typed in Europe/Bucharest, stored in UTC), also over a slot already taken. A signed-in client (D-032) books one free slot of an active service, Monday to Friday 08:00–20:00, at most 30 days ahead; a slot lasts 15–30 minutes, set per service by the admin (default 15), and is free when no appointment of that service, staff ones included, overlaps it. The booking hours and the 30 days are admin settings. A client holds at most 3 upcoming appointments, sees and cancels only their own, and cannot cancel once the ticket is taken. Staff screens show the code, never the client. The database gives each appointment a unique 6-character code. At the kiosk or on the phone the client types the code and gets one ticket linked to the appointment, only on the appointment's day, counted under the ticket limit (D-012), wrong codes included. D-026 then decides whether it is on time or late. A client who loses priority for being late is told so on the kiosk ticket and the ticket page. An unused appointment can be deleted; none can be edited. The kiosk's code form closes after `kioskResetSec` (D-018) without typing.
- **Why:** the user wants clients to book themselves, so that the queue knows in which order to take them. D-028 rejected it only for lack of hours, slot length and capacity, which the user gave on 2026-12-30.
- **Rejected:** booking without an account (the user chose accounts); a separate reservation next to appointments (duplicates the code and the call order); more than 1 client per slot.
- **Evidence:** staff booking and the code, as built for D-028: api/src/queue/appointments.service.ts, api/src/queue/tickets.service.ts (takeForAppointment); tests appointments-api.spec.ts, e2e/appointments.spec.ts. Client booking: api/src/queue/booking.service.ts:72 book, api/src/queue/domain/booking-slots.ts:26, api/src/queue/booking-setting.ts, api/src/queue/booking.controller.ts, web/src/MyAppointmentsPage.tsx:23, web/src/BookingForm.tsx:42; tests booking-slots.spec.ts, booking-api.spec.ts › gives a slot to exactly one of many clients who book it at once (R-13); › allows 3 upcoming appointments per client, also when they are booked at once; a cancelled one frees a place; MyAppointmentsPage.test.tsx, e2e/booking.spec.ts. The hours and the days ahead are changed only through the API: no screen was asked for. The hours are the user's choice, not the institution's answer (Q-002).
- **Source:** user · confidence high
- **Confirmed:** 2026-12-30
