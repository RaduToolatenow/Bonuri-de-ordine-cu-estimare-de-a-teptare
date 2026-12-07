# Decisions — Design

> Part of [DECISIONS.md](../DECISIONS.md), whose index lists every live decision. Status `approved` means obey.

## D-010 · Calm public-service visual style
- **Status:** approved
- **Date:** 2026-12-05
- **Rule:** Light theme by default; dark follows `prefers-color-scheme` with its own values. One teal accent. Inter Variable served by the app, with tabular numbers. Token values live only in `web/src/tokens.css`; components use classes and tokens, never inline styles (the CSP of D-007 blocks them). Text contrast ≥ 4.5:1, borders and focus ring ≥ 3:1, in both themes.
- **Why:** The display must be readable across a waiting room, and the same look runs on a kiosk tablet, phones and the counter PC.
- **Rejected:** P1's dark glow style (hard to read on a TV); the institution's colors (not chosen yet, Q-001); system fonts only (digits differ by device).
- **Evidence:** web/src/tokens.css, docs/design/DESIGN.md (contrast table), docs/design/mocks/DS-001-login.html, docs/design/screens/DS-001-mock.*.png.
- **Source:** user · confidence high
- **Confirmed:** 2026-12-05
