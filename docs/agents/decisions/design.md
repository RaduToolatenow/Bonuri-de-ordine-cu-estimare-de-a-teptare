# Decisions — Design

> Part of [DECISIONS.md](../DECISIONS.md), whose index lists every live decision. Status `approved` means obey.

## D-010 · Calm public-service visual style
- **Status:** superseded-by D-025
- **Date:** 2026-12-05
- **Rule:** Light theme by default; dark follows `prefers-color-scheme` with its own values. One teal accent. Inter Variable served by the app, with tabular numbers. Token values live only in `web/src/tokens.css`; components use classes and tokens, never inline styles (the CSP of D-007 blocks them). Text contrast ≥ 4.5:1, borders and focus ring ≥ 3:1, in both themes.
- **Why:** The display must be readable across a waiting room, and the same look runs on a kiosk tablet, phones and the counter PC.
- **Rejected:** P1's dark glow style (hard to read on a TV); the institution's colors (not chosen yet, Q-001); system fonts only (digits differ by device).
- **Evidence:** web/src/tokens.css, docs/design/DESIGN.md (contrast table), docs/design/mocks/DS-001-login.html, docs/design/screens/DS-001-mock.*.png.
- **Source:** user · confidence high

## D-025 · Calm public-service visual style, with a theme switch
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** The theme follows the device by default (`prefers-color-scheme`); a switch on every screen (Auto · Luminos · Întunecat) lets the person force light or dark, stored on the device in `localStorage`, never on the account. Each color token is written once, as `light-dark(<light>, <dark>)`; the choice only sets `color-scheme` through `data-theme` on `<html>`. Dark has its own values, not inverted ones. One teal accent. Inter Variable served by the app, with tabular numbers. Token values live only in `web/src/tokens.css`; components use classes and tokens, never inline styles (the CSP of D-007 blocks them). Text contrast ≥ 4.5:1, borders and focus ring ≥ 3:1, in both themes.
- **Why:** The user could not choose a theme in the browser without changing the system setting; the switch is on every screen by the user's choice. The display must still be readable across a waiting room, and the same look runs on a kiosk tablet, phones and the counter PC.
- **Rejected:** writing the dark values twice (for the attribute and for the media query); JavaScript always setting light or dark (the mocks, without JS, would lose dark); a button in each screen's header (seven edits instead of one); storing the choice on the account (the public screens have none). From D-010: P1's dark glow style, the institution's colors (Q-001), system fonts only.
- **Evidence:** web/src/tokens.css, web/src/theme.ts, web/src/ThemeSwitch.tsx, web/src/main.tsx, web/test/ThemeSwitch.test.tsx, e2e/theme.spec.ts, docs/design/mocks/DS-008-theme-switch.html, docs/design/screens/DS-008.*.png. Live (2026-12-10, after #59): in Chromium with the device set to light, the switch was shown on `/`, `/afisaj`, `/chiosc` and `/bon`; choosing Întunecat turned the page background to the dark value and it stayed after a reload; `bash scripts/smoke.sh` passed on every line (run by the user). `/bon/<token>` was not checked on live: it needs a real ticket in the live queue; App.test.tsx › shows the switch at /bon/<token> covers it.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-033 · The home page is public at /, the account screens are at /cont
- **Status:** approved
- **Date:** 2026-12-30
- **Rule:** `/` shows the same public home page to everyone, without asking who is logged in: taking a ticket, how many people wait for each active service, live, and a link to `/cont`. Login and the staff and client screens are at `/cont`.
- **Why:** the user asked on 2026-12-30 for a home page that people who are not logged in can see; `/` was the login form.
- **Rejected:** a home page only for people without a session (staff would never see what clients see); a new route for the numbers (`GET /api/display` already computes the queues).
- **Evidence:** web/src/HomePage.tsx, web/src/App.tsx, api/src/queue/display.service.ts (waiting); tests HomePage.test.tsx, App.test.tsx › opens without asking who is logged in, and links to the account at /cont, display-api.spec.ts › counts everyone waiting today for each active service, past the 3 codes it lists (DS-013), e2e/live.spec.ts › the home page needs no login, counts a new ticket without a reload, and leads to taking one (DS-013); mock DS-013. "Fă o programare" is added with D-031.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-30
