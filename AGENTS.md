# AGENTS.md — Bonuri-de-ordine-cu-estimare-de-a-teptare

<!-- graffino-agentic:begin v1 -->
## How we work here

**Before any work:** `git fetch --all --prune`, then `git pull --ff-only`. Stop on a
non-fast-forward or on uncommitted changes you did not make.

**Always load** (indexes; open the entry, or its topic file, before you rely on it):
`docs/agents/DECISIONS.md`, `docs/agents/PATTERNS.md`,
`docs/agents/CONTRACTS.md`, `docs/agents/OPEN-QUESTIONS.md`, `CONTEXT.md`.

**Load on demand:**

| When | Load |
|---|---|
| You rely on an entry | the entry, or its topic file under `docs/agents/<kind>/` |
| Structural work | `docs/agents/ARCHITECTURE.md` |
| Old code or a past decision needs explaining | `docs/agents/DECISIONS-SUPERSEDED.md`, `PATTERNS-SUPERSEDED.md` (never obeyed) |
| UI work | `docs/design/DESIGN.md`, `docs/design/registry.yaml` |
| You plan a feature or check a requirement | `docs/brief.md` |

**Flow:** a change to more than a few lines, or one with a design choice, starts with
`/plan`. The approved plan runs with `/build`. Small fixes go straight to build, with
tests first where tests exist.

### The gate
Ask yourself: **does this change something already approved?**
- **Do, then report:** add a `candidate` pattern; add or answer an open question
  (only with an answer the user gave); write a `Proposed answer` the evidence
  supports (the question stays `investigating` until the user confirms it); fix a
  typo, link or moved path; code that follows the approved entries.
- **Propose and wait:** change, supersede or delete an `approved` pattern or
  decision; promote `candidate → approved`; add a decision; code that contradicts an
  entry. Use this shape, then stop:

```text
PROPOSAL: <add-decision | change | supersede | promote | delete>
- Existing: <ID and what it says, or "none">
- Proposed: <the new rule>
- Why now: <what changed>
- Impact: <files that follow the old rule>
- If approved: <old ID> → superseded-by <new ID> (kept, not deleted)
```
Before you propose, check `docs/agents/REJECTED.md`: never re-propose a rejected item
without new evidence. A rejected proposal is added there with the reason.

### Hard rules
- Build only from `approved` entries. Unanswered means out of scope: record a Q-,
  never invent a value, a requirement or a behaviour.
- Add nothing nobody asked for. Note it as a suggestion instead.
- Build the smallest change that meets the approved criteria, reusing existing code.
  A new abstraction, dependency, configuration option, extension point or broad
  refactor needs a concrete reason today. Never at the cost of tests or error handling.
- Tests first where the repo has tests. Never change what an existing test asserts
  to make code pass; an assertion you think is wrong goes to the user.
- Never write a secret, token, password or personal data into a file, commit or log.
- Never push, tag, release, or deploy without the user's go for that action.
- When you cite past work, label the intent: **replicate** (only for an `approved`
  pattern) or **for awareness only**. History is not a template.
- The code wins over any document. When they disagree, say so and fix the document.
- Report honestly: a failed check is reported with its output; a skipped step is
  named with its reason.

### Ledger rules
- IDs are one sequence per kind in this repo: `D-`, `PATTERN-`, `C-`, `Q-`. Never renumber.
- A provided contract (C-) lives here only; consumers link to it. Changing one is a
  PROPOSAL, and the plan names the consumer files too.
- Superseded entries stay (`status: superseded-by <ID>`) so old code stays explainable.
  Their index lines live in `DECISIONS-SUPERSEDED.md` / `PATTERNS-SUPERSEDED.md`, not
  in the always-loaded indexes; the lint (`--fix`) moves them.
- After any ledger change: `python3 docs/agents/tools/ledger-lint.py --fix` (next free
  ID: `--next D`). It must pass.
- **Confirmed:** when the user confirms an entry in a plan, set `- **Confirmed:** <date>`
  on it. Any edit to an entry removes its Confirmed line.
- A new reusable practice becomes a `candidate` pattern in the same session.
- A settled constraint becomes a decision PROPOSAL in the same session.
<!-- graffino-agentic:end -->


## 1. What this repo is
**P50 · Bonuri de ordine cu estimare de așteptare** (course catalog, Runda 2, Categoria D ·
Real-time). A queue system for a real institution: clients take a ticket for a service from
a kiosk or their phone, counters call tickets, a display in the room and a page on each
client's phone update live, and each ticket shows an estimated wait learned from measured
service times. The full sheet is in `docs/brief.md`; the requirement rows are in
`docs/REQUIREMENTS.md`; the words are in `CONTEXT.md`.
- **Roles:** client (no account, a ticket code; Q-007), counter operator, supervisor, admin.
- **Twist:** interleaving that never starves normal tickets, late appointments losing
  priority after a tolerance, and a wait estimate shown as an honest interval, validated
  against timed field observations.
- **Client:** not chosen yet (Q-001). Personal variables stay blank until the interview.
- **Built so far:** health check, login with an attempt limit (D-022, D-023), four roles checked on
  the server (D-032), security headers (D-007), the full queue schema with its database rules
  (D-009), CI with lint, audit and end-to-end tests (D-008, D-011), the design tokens (D-025),
  the login screen (DS-001), the admin configuration API,
  taking a ticket with daily numbers and an IP limit (D-012), and the counter console API: call,
  recall, start, finish, absent, transfer (D-013 to D-016), with its screen (DS-003), and the
  admin screen for services, counters and their breaks (DS-004, D-020): an admin lands on it after login, other staff
  on the console. Live updates by SSE (D-017): one public stream that the console, the phone
  page (`/bon/<token>`, DS-005) and the room display (`/afisaj`, DS-006) follow. Taking a
  ticket at the kiosk (`/chiosc`, with a QR) or on the phone (`/bon`), DS-007, D-018. The phone page shows the
  wait estimate as an interval (D-021). Every screen has a theme switch (DS-008, D-025): Auto
  follows the device, Luminos and Întunecat force a theme, kept in `localStorage`. The call order (D-026):
  urgent tickets first, then on-time appointments and priority categories, at most 1 after every 2 normal
  calls per service, with a 15-minute tolerance for late appointments; staff mark a waiting ticket at the
  console (DS-009) and the admin manages the categories (DS-010). Staff book
  appointments (DS-011) and the client takes the ticket with a code (D-031); a client who came late is told so.
  Reports for supervisor and admin (DS-012, D-029): mean wait and service times per service, counter and hour,
  the peak hour, absent and never-called tickets.
  Phone notifications by Web Push (D-027): the client turns them on from the ticket page; "turn is
  near" once at 3 tickets ahead, "your turn" on each call and recall.
  The room display chimes on each call and recall, after one tap on Pornește sunetul (D-030).
  The public home page at `/` (DS-013, D-033) shows how many people wait for each service, live; login and the
  staff screens are at `/cont`. Clients sign up at `/cont/nou` (DS-014, D-032)
  and book a free hour themselves (DS-015, D-031): one client per slot, at most 3 upcoming; on-time
  appointments are called by booked time (D-026).

## 2. Stack and commands
TypeScript with NestJS 11 and React + Vite, one origin (D-001); PostgreSQL 17 with Prisma 7
and pg-boss (D-002); Render + Supabase (D-003); live updates by SSE (D-004).

```bash
docker compose up -d --wait   # PostgreSQL on localhost:5433; needs .env, copied from .env.example
npm ci                        # install
npm run db:migrate            # apply migrations
npm run db:seed               # test accounts, one per role
npm run lint                  # ESLint on api and web
npm run typecheck             # type-check api and web
npm test                      # 253 API + 178 web tests; needs PostgreSQL running
npm run e2e                   # 16 Playwright tests on the built app; needs npm run db:seed
npm run build                 # build web, then api
npm start                     # http://localhost:3000
npm run dev:api               # API in watch mode
npm run dev:web               # http://localhost:5173, proxies /api
bash scripts/smoke.sh <url>   # health, login page, 401 on a protected route, each test account
python3 docs/agents/tools/ledger-lint.py   # on Windows PowerShell set PYTHONUTF8=1 first
npx playwright@1.56.1 screenshot -b chromium --color-scheme=dark --viewport-size=1280,800 --wait-for-selector=h1 http://localhost:3000/ out.png
```

## 3. Layout
Paths marked * do not exist yet.
- `api/`: NestJS API, Prisma schema, migrations and tests. Queue rules (call order,
  interleaving, estimate, absent) live as pure functions in `api/src/queue/domain/`.
- `web/`: React interface: kiosk, display, ticket page, counter console, admin.
- `scripts/smoke.sh`: smoke test against a live URL.
- `docker-compose.yml`: local PostgreSQL.
- `docs/brief.md`: the project sheet. `docs/REQUIREMENTS.md`: the traceability matrix.
  `docs/API.md`, `docs/db-schema.md`, `docs/DEPLOY.md`: routes, schema, deploy steps.
- `docs/agents/`: the decisions, patterns, contracts and questions ledger.
- `docs/design/`: UI rules and tokens (`DESIGN.md`), screen registry, mocks and screenshots.
  Token values live only in `web/src/tokens.css` (D-025).
- `.claude/`: the `/plan` and `/build` skills and their agents.
- `.github/workflows/ci.yml`, `.github/pull_request_template.md`: CI and the PR checklist.
- Root, written by the user: `INTERVIEW.md`, `FIELD.md`, `AI_LOG.md`, `SUBMISSION.md`,
  `RESPONSE.md`.

## 4. Rules for this repo

### Human input and honesty
- `INTERVIEW.md` and `FIELD.md` record only events that really happened, as the user
  reports them. The agent prepares questions and turns notes into proposals; it never
  writes answers, quotes, timings or field data.
- `AI_LOG.md`, `RESPONSE.md` and the OK rows of `SUBMISSION.md` are the user's words.
- Every technical decision is the user's. The user must be able to explain each line
  without AI at the defense.

### Clean code
- Business rules (call order, interleaving, appointment tolerance, absent, estimate) are
  pure functions in `api/src/queue/domain/`: no NestJS, Prisma or clock imports; the
  current time and the data come in as arguments. Each has unit tests with edge cases.
- Controllers validate input with DTOs and map to the service; services orchestrate
  (load, call the domain function, save in one transaction, emit the event). No business
  rule in a controller or a React component.
- One rule, one place: what the database can guarantee (unique ticket per call, a row
  lock, a CHECK) lives in the migration, and the code does not repeat it.
- Nothing unused: every exported function is reached from a route, a job or a page. No
  dead code, no commented-out code, no `any`, no leftover `console.log`.
- No magic numbers: thresholds (interleave ratio, appointment tolerance, absent calls and
  window, estimate confidence) are settings the admin changes, with defaults from the
  interview, never invented (Q-003, Q-004, Q-005).
- Names: English in code, using the terms in `CONTEXT.md`; Romanian only in the interface.
- Small units: a function does one thing (about 40 lines at most); a file has one
  responsibility. Lint and typecheck are clean before a commit.
- Times are stored in UTC and shown in Europe/Bucharest.
- Errors: bad or missing input answers 4xx with a clear message, never 500; raw errors
  and stack traces never reach the client.
- Secrets come only from the environment; in production the app refuses to start when
  one is missing. No fallback values in code.
- Tests name the behaviour they check, fail first without the implementation, and hit the
  real PostgreSQL where state or concurrency matters. No mocking the code under test.

### GitHub traceability
- Every row in `docs/REQUIREMENTS.md` has an ID (R-, T-, W-, DoD-, G-) and, once the repo
  exists, a GitHub issue whose number goes in the Issue column.
- One branch per change, named `feat/<slug>`, `fix/<slug>`, `chore/<slug>` or
  `docs/<slug>`. Never commit on `main`.
- Commit message: `type(scope): what changed` (types: feat, fix, test, refactor, chore,
  docs, ci), then a body line `Refs: <row IDs>, <D-/Q- IDs>, #<issue>`. One logical change
  per commit; no dumps of unrelated files.
- Real dates only: no backdated, empty or amended-after-push commits, no force push to
  `main`. Commit on every working day (the course asks for 25+ commits on 8+ days).
- Every branch reaches `main` through a pull request that fills
  `.github/pull_request_template.md`: rows touched, tests by name, screenshots light and
  dark, ledger changes, smoke result on live. CI must be green before merging. Merge with
  a merge commit, not squash, so the daily commits stay visible. `Closes #<issue>` only
  when the row is really done.
- A row becomes OK in `docs/REQUIREMENTS.md` or `SUBMISSION.md` only with a `file:line`, a
  test name and a live step. Otherwise it is PARTIAL, with the reason.

## 5. Release
Render web service with a Supabase database (D-003). Every push to `main` deploys, so the
user says go for every push.
- Build command: `npm ci --include=dev && npm run build && npm run db:migrate`.
- Start command: `npm start`. Health check path: `/api/health` (checks the database).
- Variables are set in the Render dashboard only: `DATABASE_URL` (Supabase session pooler),
  `SESSION_SECRET`, `NODE_ENV=production`, and the rest listed in `docs/DEPLOY.md`.
- Seed accounts are created from the user's PC with the variables in the shell, never
  from the build.
- Keep-alive: an external cron opens `/api/health` every 10 minutes so the free service
  never sleeps. Open the live URL and run `scripts/smoke.sh` the morning of the defense.

## 6. Definition of done
- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass, and CI is green
  on the pull request.
- After deploy, `bash scripts/smoke.sh <live url>` prints PASS on every line.
- Screenshots of every changed screen, light and dark, compared with `docs/design/DESIGN.md`.
- The rows of `docs/REQUIREMENTS.md` the change touches are updated, with code, test and
  live proof.
- New practices recorded as candidate patterns; open points recorded as Q- entries; the
  ledger lint passes.
- Documentation updated for the change: `README.md`, `docs/API.md`, `docs/db-schema.md`,
  `docs/agents/ARCHITECTURE.md`, section 1 here, and the Evidence of each entry it
  implements.
