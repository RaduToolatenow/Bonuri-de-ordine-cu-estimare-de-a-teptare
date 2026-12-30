# API · contract C-001

All routes are under `/api`, JSON in and out. Authentication is a session cookie `sid`
(HttpOnly, SameSite=Lax, Secure in production). Errors have the shape
`{ "statusCode": 4xx, "message": "…" }`; `message` is Romanian text for the user (a list of
texts for a 400 validation error).

Errors the framework raises answer in Romanian too (`api/src/error-messages.ts`):
- 400 `Cererea nu poate fi citită.` for a body that is not valid JSON.
- 400 `Cererea conține un câmp necunoscut.` in the list, for each field a route does not accept.
- 400 `Id-ul nu este valid.` for an admin path id that is not a UUID.
- 413 `Cererea este prea mare.` for a body over 100 KB.
- 404 `Adresa nu există.` for an unknown `/api` route.
- 500 `A apărut o eroare. Încearcă din nou.` for an unexpected error; the details go only to the server log.

## GET /api/health
Public. Checks the database.
- 200 `{ "status": "ok", "database": "ok" }`
- 503 when the database does not answer.

## POST /api/auth/login
Public. Body `{ "email": "operator@bonuri.test", "password": "…" }`; unknown fields are
rejected.
- 200 the public user: `{ "id": "uuid", "email": "…", "fullName": "…", "role": "OPERATOR" }`,
  and a new `sid` cookie.
- 400 invalid body. 401 `Email sau parolă greșite.` (same text for an unknown email).
- 429 after 5 failures per email and IP, 50 per IP, or 20 per email from any IP, in 15 minutes (D-022).
  Each attempt counts before the password is checked, so attempts arriving at once never pass the limit (D-023).

## POST /api/auth/register
Public. A client creates their own account (D-032). Body `{ "email": "…", "password": "…", "fullName": "…" }`;
the password has at least 10 characters.
- 201 the public user, always `CLIENT`, and a new `sid` cookie: the client is signed in at once.
- 400 invalid body or an unknown field, `role` included. 409 `Există deja un cont cu acest email. Intră în cont.`
- 429 after 10 sign-ups per IP in an hour; refused ones count too.

## POST /api/auth/logout
Signed in. 204, the session is destroyed and the cookie cleared. 401 without a session.

## GET /api/auth/me
Signed in. 200 the public user. 401 without a session.

## GET /api/users
ADMIN only. 200 a list of public users, by email. 401 without a session, 403 for any other role.

Roles (D-032): `CLIENT`, `OPERATOR`, `SUPERVISOR`, `ADMIN`. The server sets the role; no
route accepts it from a request body.

## Queue: public routes (no account; Q-007, D-012)

### GET /api/services
The active services, for the kiosk and the phone page.
- 200 `[{ "id": "uuid", "letter": "A", "name": "Recoltare analize" }]`, by letter.

### POST /api/tickets
Body `{ "serviceId": "uuid" }`.
- 201 `{ "code": "A001", "publicToken": "uuid" }`. Numbers restart each day in Europe/Bucharest;
  the `publicToken` is the phone page link (the code alone is easy to guess).
- 400 unknown or inactive service. 409 when the service used all 999 numbers of the day.
- 429 `Prea multe bonuri luate de aici. Mai încearcă peste 10 min.` after the IP limit (D-012).

### POST /api/tickets/appointment
Takes the ticket of an appointment (D-031). Body `{ "code": "3F7 A9C" }`; spaces and small letters are fine.
- 201 `{ "code": "A004", "publicToken": "uuid", "serviceName": "Recoltare analize", "late": false }`. `late` is true when
  the client came after `appointmentTolerance` and lost the priority (D-026).
- 400 a code that is not 6 letters and digits, an appointment on another day (the message says which), or a
  service closed now. 404 unknown code. 409 a ticket was already taken for it.
- 429 the IP limit of `POST /api/tickets`; wrong codes count too (D-012).

### GET /api/tickets/:token
- 200 `{ "code": "A003", "serviceName": "Recoltare analize", "status": "WAITING", "ahead": 2, "counterName": null, "estimate": { "lowMin": 8, "highMin": 15 }, "late": false }`.
  `ahead` is set only while WAITING; `counterName` only while CALLED or SERVING. No personal data.
  `estimate` (D-021) is set only while WAITING, and is `null` when no open counter serves the service: the
  wait in whole minutes, simulated over the open counters, their current tickets and breaks, with the
  short and long service times of the estimate rule.
  `late` (D-031) is true only while WAITING, when a late appointment lost its priority and staff gave it no other.
- 400 a token that is not a UUID. 404 unknown token.

### GET /api/push
What the ticket page needs to turn on phone notifications (D-027).
- 200 `{ "publicKey": "<VAPID public key, base64url>", "ahead": 3 }`: `ahead` is the admin setting
  `notifyAhead`, how many tickets ahead send "turn is near".

### PUT /api/tickets/:token/push
Saves the browser's push subscription for this ticket, replacing an earlier one (D-027).
- Body `{ "endpoint": "https://fcm.googleapis.com/fcm/send/…", "keys": { "p256dh": "…", "auth": "…" } }`;
  the endpoint must be https on the push service of Chrome (`fcm.googleapis.com`), Firefox
  (`*.push.services.mozilla.com`), Safari (`web.push.apple.com`) or Edge (`*.notify.windows.com`).
- 204. 400 `Linkul bonului nu este valid.`, `Adresa de notificare nu este validă.`,
  `Cheile de notificare nu sunt valide.`; 404 `Bonul nu există.`; 409 `Bonul nu mai este în coadă.`
  (only a WAITING or CALLED ticket).
- Then the server sends, by Web Push: "Rândul tău se apropie" once, when `ahead` or fewer tickets are
  ahead in the call order (D-026), at once if that is already true; and "E rândul tău" (`Bonul A001:
  mergi la Ghișeul 1.`) on each call and recall. The subscription is deleted when the ticket is no
  longer WAITING or CALLED, is from an earlier day, or the push service answers 404/410.

### GET /api/kiosk
What the kiosk needs before anyone signs in (D-018).
- 200 `{ "resetAfterSec": 20 }`: after how many seconds the kiosk goes back from a taken ticket to the services.

## Live updates and the display (public; T-01, D-017)

### GET /api/stream
A server-sent event stream (`text/event-stream`) anyone can open. After every committed
write to tickets, counters or services it sends `event: changed` with an empty `data:` line.
The event carries nothing: a screen reloads its own route when the stream opens, when it
reopens (the browser reconnects on its own) and on each `changed`.
- 429 `Prea multe conexiuni de aici. Reîncarcă pagina mai târziu.` when this IP already holds 200 open
  streams, or the server 2000 in all (D-024). A browser does not retry a refused stream on its own.

### GET /api/display
What the room display (R-03) and the home page (DS-013) show, codes only.
- 200 `{ "counters": [{ "name": "Ghișeul 1", "ticket": { "code": "A003", "status": "CALLED", "calledAt": "ISO" } }], "services": [{ "letter": "A", "name": "Recoltare analize", "next": ["A004", "A005", "A006"] }], "waiting": { "A": 6 }, "lastCallAt": "ISO" }`.
  `counters`: the open counters by name, each with its CALLED or SERVING ticket, or `null`.
  `services`: the active services by letter, each with its next 3 WAITING codes of today in
  call order (D-026: urgent, then priority interleaved with normal tickets); a transferred ticket keeps its code and arrival time (D-016).
  `waiting`: how many tickets wait today for each active service, by its letter (D-033).
  `lastCallAt`: when today's newest call or recall was made, or `null`; the display chimes when it
  moves on (D-030).

## Counters (staff)

### GET /api/counters
OPERATOR, SUPERVISOR, ADMIN. 200 `[{ "id": "uuid", "name": "Ghișeul 1", "active": true, "serviceIds": ["uuid"] }]`.

## Appointments (staff; R-06, D-031)
OPERATOR, SUPERVISOR, ADMIN. 401 without a session, 403 for CLIENT. The answers never say which client booked.

An appointment: `{ "id": "uuid", "code": "3F7A9C", "windowStart": "ISO", "windowEnd": "ISO", "service": { "letter", "name" }, "ticketCode": "A012" or null }`.

| Route | Body | Answers |
|---|---|---|
| `GET /api/appointments?day=2027-01-08` | | 200 the appointments of that day in Europe/Bucharest, by start time; 400 a bad day |
| `POST /api/appointments` | `{ "serviceId": "uuid", "windowStart": "ISO", "windowEnd": "ISO" }` | 201 the appointment with its new code; 400 an unknown or closed service, a window that ends before it starts or is not within one day |
| `DELETE /api/appointments/:id` | | 204; 404 unknown; 409 once the client took the ticket |

## My appointments (client; R-13, D-031)
CLIENT only. 401 without a session, 403 for staff. A client sees and cancels only their own appointments.
An appointment here has the shape above plus `ticketToken`, the ticket page link once the ticket is taken, or `null`.

| Route | Body | Answers |
|---|---|---|
| `GET /api/my-appointments` | | 200 `{ "appointments": […], "maxUpcoming": 3, "canBook": true }`: from today on, by start time |
| `GET /api/my-appointments/slots?serviceId=uuid&day=2027-01-07` | | 200 `{ "slots": [{ "windowStart": "ISO", "windowEnd": "ISO" }], "closed": null }`: the free slots of that day; `closed` says why a day cannot be booked at all; 400 a bad day, an unknown or closed service |
| `POST /api/my-appointments` | `{ "serviceId": "uuid", "windowStart": "ISO" }` | 201 the appointment with its code; 400 a time that is not one of the slots, a day that cannot be booked, an unknown or closed service; 409 the slot was just taken, or the client already has 3 upcoming |
| `DELETE /api/my-appointments/:id` | | 204; 404 unknown or someone else's; 409 once the ticket is taken |

## Reports (supervisor and admin; R-09, D-029)

### GET /api/reports?from=2027-01-04&to=2027-01-08
SUPERVISOR, ADMIN. 401 without a session, 403 for OPERATOR and CLIENT. `from` and `to` are service days in
Europe/Bucharest, both included, at most 92 days.
- 200 `{ "from", "to", "totals": { "taken": 150, "absent": 11, "neverCalled": 10 }, "peakHours": [8], "services": [{ "id", "letter": "A", "name", "taken", "meanWaitMin": 10, "meanServiceMin": 6, "absent", "neverCalled" }], "counters": [{ "id", "name", "called", "meanWaitMin", "meanServiceMin" }], "hours": [{ "hour": 8, "taken", "meanWaitMin", "meanServiceMin" }] }`.
  Means are whole minutes, `null` when nothing was measured. The wait is from taking the ticket to its first
  call; the service time from start to finish. `taken` counts a ticket at the service it was taken for, `absent`
  and `neverCalled` at the one it ended up in; `called` counts calls, not recalls. `peakHours` has several hours
  when they tie. A service, counter or hour with nothing to report is left out. Today's waiting tickets are not
  in `neverCalled` yet.
- 400 `Alege prima zi.`, `Alege ultima zi.`, `Prima zi trebuie să fie înaintea ultimei zile sau aceeași.` or
  `Alege cel mult 92 de zile.`

## Counter console (staff; R-05, D-013, D-015)
OPERATOR, SUPERVISOR, ADMIN. 401 without a session, 403 for CLIENT. Every route except
`PUT /api/console/counter` answers 409 `Alege ghișeul.` until a counter is picked, or when
the admin closed it. Actions work on the counter's current ticket (CALLED or SERVING).

A console ticket: `{ "id": "uuid", "code": "A001", "serviceName": "…", "status": "CALLED", "callCount": 1, "calledAt": "ISO", "startedAt": null }`.

| Route | Body | Answers |
|---|---|---|
| `PUT /api/console/counter` | `{ "counterId": "uuid" }` | 200 `{ "id", "name" }`, stored in the session; 400 a closed counter; 404 unknown |
| `GET /api/console` | | 200 `{ "counter": { "id", "name" }, "current": console ticket or null, "waiting": 3 }` (today's WAITING tickets of its services) |
| `POST /api/console/call` | | 200 the next WAITING ticket of today among the counter's services in call order (D-026), now CALLED, its CALLED event recording the lane; 404 `Nu este niciun bon în așteptare.`; 409 a ticket is already active at the counter |
| `POST /api/console/recall` | | 200, one more call; only while CALLED |
| `POST /api/console/start` | | 200, SERVING (the client is at the counter); only while CALLED |
| `POST /api/console/finish` | | 200, DONE; only while SERVING |
| `POST /api/console/absent` | | 200, ABSENT; only while CALLED and after `absentAfterCalls` calls (default 2) |
| `POST /api/console/transfer` | `{ "serviceId": "uuid" }` | 200, WAITING in that service with the same code and arrival time (D-016); 400 unknown or closed service; 409 the same service |

| `GET /api/console/priority-categories` | | 200 the active categories `[{ "id", "name" }]`, by name (D-026); needs no counter |
| `PUT /api/console/tickets/:code/priority` | `{ "urgent": true, "priorityCategoryId": "uuid" or null }` | 200 `{ "code", "urgent", "priorityCategoryId" }` on a WAITING ticket of today, with a `PRIORITY_SET` event; not urgent and no category clears both; 400 a code that is not a letter and three digits, or `Categoria aleasă nu este disponibilă.`; 404 `Bonul A099 nu există azi.`; 409 `Bonul A002 nu mai este în așteptare.`; needs no counter |

An action that does not fit the ticket's status, or no ticket at the counter, answers 409.
Two counters calling at once never get the same ticket (T-02). Each action writes one
`ticket_events` row with the counter and the operator (D-009).

## Admin configuration (ADMIN only; R-01)
Every route: 401 without a session, 403 for any other role, 404 for an unknown id.

| Route | Body | Answers |
|---|---|---|
| `GET /api/admin/services` | | 200 every service, active or not |
| `POST /api/admin/services` | `{ "letter": "A", "name": "…", "initialDurationSec": 180, "appointmentMin": 15 }`; `appointmentMin` (D-031) is optional, 15 by default | 201 the service; 400 bad input, `appointmentMin` outside 15–30 included; 409 letter already used |
| `PATCH /api/admin/services/:id` | any of `name`, `initialDurationSec`, `appointmentMin`, `active` | 200 the service |
| `POST /api/admin/counters` | `{ "name": "Ghișeul 1" }` | 201 the counter; 409 name already used |
| `PATCH /api/admin/counters/:id` | any of `name`, `active` | 200 the counter |
| `PUT /api/admin/counters/:id/services` | `{ "serviceIds": ["uuid"] }` | 200; 400 an unknown service |
| `GET /api/admin/counters/:id/breaks?from=ISO` | | 200 the counter's breaks that end at or after `from`, by start (D-020; the screen sends today's Bucharest midnight); 400 without a valid `from`; 404 an unknown counter |
| `POST /api/admin/counters/:id/breaks` | `{ "startsAt": "ISO", "endsAt": "ISO" }` | 201 the break; 400 when it ends before it starts |
| `DELETE /api/admin/counters/:id/breaks/:breakId` | | 204; 404 |
| `GET /api/admin/settings/ticket-rate-limit` | | 200 `{ "max": 30, "windowMinutes": 10 }` (D-012 default) |
| `PUT /api/admin/settings/ticket-rate-limit` | `{ "max": 50, "windowMinutes": 15 }` | 200; 400 outside 1–1000 tickets or 1–1440 minutes |
| `GET /api/admin/settings/absent-after-calls` | | 200 `{ "calls": 2 }` (D-015 default) |
| `PUT /api/admin/settings/absent-after-calls` | `{ "calls": 3 }` | 200; 400 outside 1–10 |
| `GET /api/admin/settings/kiosk-reset` | | 200 `{ "seconds": 20 }` (D-018 default) |
| `PUT /api/admin/settings/kiosk-reset` | `{ "seconds": 30 }` | 200; 400 outside 10–300 |
| `GET /api/admin/settings/estimate` | | 200 `{ "windowDays": 14, "minSamples": 10, "lowPercentile": 25, "highPercentile": 75, "initialSpreadPercent": 50 }` (D-021 defaults) |
| `GET /api/admin/priority-categories` | | 200 every category `[{ "id", "name", "active" }]`, by name (D-026) |
| `POST /api/admin/priority-categories` | `{ "name": "Gravide" }` | 201 the category; 400 an empty name or over 60 characters; 409 `Categoria Gravide există deja.` |
| `PATCH /api/admin/priority-categories/:id` | any of `name`, `active` | 200 the category; 404 `Categoria nu există.`; a ticket of an inactive category is called as a normal one |
| `GET /api/admin/settings/interleave` | | 200 `{ "normalPerPriority": 2 }` (D-026 default) |
| `PUT /api/admin/settings/interleave` | `{ "normalPerPriority": 3 }` | 200; 400 under 1 |
| `GET /api/admin/settings/appointment-tolerance` | | 200 `{ "minutes": 15 }` (D-026 default) |
| `PUT /api/admin/settings/appointment-tolerance` | `{ "minutes": 10 }` | 200; 400 under 1 |
| `GET /api/admin/settings/booking` | | 200 `{ "opensAt": "08:00", "closesAt": "20:00", "daysAhead": 30 }` (D-031 defaults) |
| `PUT /api/admin/settings/booking` | the same shape | 200; 400 a bad hour, closing before opening, or daysAhead outside 1–365 |
| `GET /api/admin/settings/notify-ahead` | | 200 `{ "count": 3 }` (D-027 default) |
| `PUT /api/admin/settings/notify-ahead` | `{ "count": 2 }` | 200; 400 under 1 (`Anunțul vine când mai este cel puțin un bon înainte.`) |
| `PUT /api/admin/settings/estimate` | the same shape | 200; 400 outside windowDays 1–90, minSamples 1–100, percentiles 0–100, initialSpreadPercent 0–99, or `Percentila de jos trebuie să fie mai mică decât cea de sus.` |
