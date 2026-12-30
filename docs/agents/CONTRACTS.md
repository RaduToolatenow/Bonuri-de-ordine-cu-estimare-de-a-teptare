# Contracts — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
> Promises across a boundary. **Provided:** this repo owns the contract; the text
> lives here only. **Consumed:** a link to the provider's entry plus the fields this
> repo relies on. **External:** what we rely on from a third-party service.
> Changing a provided contract is a PROPOSAL (AGENTS.md → The gate) and the plan
> lists the consumers' files too. Status: `approved` · `proposed` · `superseded-by`.
<!-- graffino-agentic:end -->

## Index
- C-001 · HTTP API under /api · provided

---

## Provided

### C-001 · HTTP API under /api
- **Status:** approved
- **Interface:** HTTP routes under `/api`, JSON (D-018 added `GET /api/kiosk` and `/api/admin/settings/kiosk-reset`; D-020 added `GET /api/admin/counters/:id/breaks`; D-021 added `estimate` to `GET /api/tickets/:token` and `/api/admin/settings/estimate`; D-026 added `GET /api/console/priority-categories`, `PUT /api/console/tickets/:code/priority`, `/api/admin/priority-categories` and `/api/admin/settings/interleave` and `/appointment-tolerance`; D-027 added `GET /api/push`, `PUT /api/tickets/:token/push` and `/api/admin/settings/notify-ahead`; D-030 added `lastCallAt` to `GET /api/display`; D-028 added `GET` and `POST /api/appointments`, `DELETE /api/appointments/:id`, `POST /api/tickets/appointment`, and `late` to that answer and to `GET /api/tickets/:token`; D-029 added `GET /api/reports`; D-033 added `waiting` to `GET /api/display`; D-032 added `POST /api/auth/register`; D-031 added `/api/my-appointments`, `/api/admin/settings/booking` and `appointmentMin` on the admin services), and one server-sent event stream, `GET /api/stream` (D-017); session cookie `sid`; documented in [API.md](../API.md).
- **Consumers:** the React app in `web/` (same origin, D-001: `web/src/api.ts`, and `web/src/useLiveRefresh.ts` for the stream) and `scripts/smoke.sh`.
- **Evidence:** api/src/auth/auth.controller.ts, api/src/users/users.controller.ts, api/src/health/health.controller.ts; tests in api/test/.
- **Source:** code · confidence high
- **Confirmed:** 2026-12-30
