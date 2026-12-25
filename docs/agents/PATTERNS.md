# Patterns — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · A mock links the app's tokens file, never copies values · candidate
- PATTERN-002 · A configuration form shows the server's message, never its own copy of the rule · candidate
- PATTERN-003 · A live screen reloads through useLiveRefresh and keeps its last state when a reload fails · candidate
- PATTERN-004 · A rate limit counts and records under an advisory lock · candidate
- PATTERN-005 · Framework errors get their Romanian text in one place · candidate

---

## PATTERN-001 · A mock links the app's tokens file, never copies values
- **Status:** candidate
- **Use when:** Drawing a screen mock in `docs/design/mocks/`.
- **How:** Link `../../../web/src/tokens.css` and `../../../node_modules/@fontsource-variable/inter/index.css` from the mock, and write its styles only with the `var(--…)` tokens; check with a grep that the mock has no hex or px value.
- **Example:** docs/design/mocks/DS-001-login.html
- **Why:** The mock and the app read the same values, so a confirmed mock cannot drift from what gets built (D-010).
- **Source:** code · confidence medium
- **Confirmed:** 2026-12-25

## PATTERN-002 · A configuration form shows the server's message, never its own copy of the rule
- **Status:** candidate
- **Use when:** A screen loads a list and saves changes through the API (the admin screen, later the breaks and settings).
- **How:** Load with `useLoad` and save with `useSave` from `web/src/admin-shared.tsx`; on a refusal show `useSave().error`, the server's Romanian message, and keep what was typed. The browser checks only what the server cannot see, such as turning typed minutes into seconds.
- **Example:** web/src/ServicesTab.tsx, web/src/CountersTab.tsx
- **Why:** One rule, one place (AGENTS.md → Clean code): the DTO messages in `api/src/admin/admin.dto.ts` stay the only source of the limits and their wording.
- **Source:** code · confidence medium
- **Confirmed:** 2026-12-25


## PATTERN-003 · A live screen reloads through useLiveRefresh and keeps its last state when a reload fails
- **Status:** candidate
- **Use when:** A screen shows queue state that others change (the console, the phone page, the display, the kiosk).
- **How:** Load the screen's own HTTP route in a `useCallback`; pass it to `useLiveRefresh(enabled, load)` (D-017). When a reload fails after a first success, keep the last state (`setView((current) => current.kind === 'ready' ? current : failed)`), and show the hook's `lost` flag as a "Reconectare…" notice. In tests, `fakeServer` installs a fake `EventSource` and `liveStream.send('changed' | 'open' | 'error')` drives it.
- **Example:** web/src/TicketPage.tsx, web/src/DisplayPage.tsx, web/src/TakeTicketPage.tsx, web/test/fake-server.ts
- **Why:** The database is the only source of state (D-004): a dropped stream or a failed reload must never blank a screen people are watching.
- **Source:** code · confidence medium
- **Confirmed:** 2026-12-25

## PATTERN-004 · A rate limit counts and records under an advisory lock
- **Status:** candidate
- **Use when:** A new limit counts rows per IP, per account or per other key (for example a limit on `GET /api/stream`, Q-010).
- **How:** In one `prisma.$transaction`, first lock the key with `tx.$executeRaw` running `SELECT pg_advisory_xact_lock(hashtextextended('<kind>:<key>', 0))`, then prune, count, and insert the attempt row or throw 429. Do slow work (a password hash) after the commit, never under the lock. With several keys, take the locks in one fixed order.
- **Example:** api/src/queue/ticket-limit.ts take, api/src/auth/auth.service.ts recordAttemptUnlessBlocked
- **Why:** D-023: without the lock, requests arriving at once all see a count under the limit. An advisory lock does for a key what `SELECT … FOR UPDATE` does for a row (console.service.ts).
- **Source:** code · confidence medium
- **Confirmed:** 2026-12-23

## PATTERN-005 · Framework errors get their Romanian text in one place
- **Status:** candidate
- **Use when:** A new kind of error from Nest, Express or a library reaches the client with its own English text.
- **How:** Give it a Romanian text where it is raised when the framework allows it (an `exceptionFactory` on a pipe, as `ID_PIPE` in admin.controller.ts and `TOKEN_PIPE` in tickets.controller.ts); otherwise add one case to `api/src/error-messages.ts` (`bodyErrors` for the body parsers, `ErrorMessagesFilter` for the rest). Leave every message the app sets itself untouched, and add a test in api/test/error-messages.spec.ts that checks the status and the Romanian text.
- **Example:** api/src/error-messages.ts, api/test/error-messages.spec.ts
- **Why:** C-001 promises a Romanian `message`, and AGENTS.md forbids raw errors reaching the client; one place keeps the words together and stops each controller from translating on its own.
- **Source:** code · confidence medium
- **Confirmed:** 2026-12-23
