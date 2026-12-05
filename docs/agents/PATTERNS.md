# Patterns — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · A mock links the app's tokens file, never copies values · candidate

---

## PATTERN-001 · A mock links the app's tokens file, never copies values
- **Status:** candidate
- **Use when:** Drawing a screen mock in `docs/design/mocks/`.
- **How:** Link `../../../web/src/tokens.css` and `../../../node_modules/@fontsource-variable/inter/index.css` from the mock, and write its styles only with the `var(--…)` tokens; check with a grep that the mock has no hex or px value.
- **Example:** docs/design/mocks/DS-001-login.html
- **Why:** The mock and the app read the same values, so a confirmed mock cannot drift from what gets built (D-010).
- **Source:** code · confidence medium
