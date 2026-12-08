# Patterns — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · A mock links the app's tokens file, never copies values · candidate
- PATTERN-002 · A configuration form shows the server's message, never its own copy of the rule · candidate

---

## PATTERN-001 · A mock links the app's tokens file, never copies values
- **Status:** candidate
- **Use when:** Drawing a screen mock in `docs/design/mocks/`.
- **How:** Link `../../../web/src/tokens.css` and `../../../node_modules/@fontsource-variable/inter/index.css` from the mock, and write its styles only with the `var(--…)` tokens; check with a grep that the mock has no hex or px value.
- **Example:** docs/design/mocks/DS-001-login.html
- **Why:** The mock and the app read the same values, so a confirmed mock cannot drift from what gets built (D-010).
- **Source:** code · confidence medium

## PATTERN-002 · A configuration form shows the server's message, never its own copy of the rule
- **Status:** candidate
- **Use when:** A screen loads a list and saves changes through the API (the admin screen, later the breaks and settings).
- **How:** Load with `useLoad` and save with `useSave` from `web/src/admin-shared.tsx`; on a refusal show `useSave().error`, the server's Romanian message, and keep what was typed. The browser checks only what the server cannot see, such as turning typed minutes into seconds.
- **Example:** web/src/ServicesTab.tsx, web/src/CountersTab.tsx
- **Why:** One rule, one place (AGENTS.md → Clean code): the DTO messages in `api/src/admin/admin.dto.ts` stay the only source of the limits and their wording.
- **Source:** code · confidence medium
