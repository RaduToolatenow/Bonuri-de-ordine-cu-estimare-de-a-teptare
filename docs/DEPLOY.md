# Deploy · Render + Supabase (D-003)

One Render web service runs the API, the React build and (later) the jobs. The database is
Supabase Postgres. Every push to `main` deploys. These steps are done once, by the owner of
the accounts; no secret is ever written in the repo.

## 1. Supabase (database)
1. Create a project at supabase.com (region: Frankfurt, close to Render's Frankfurt region).
2. Project → Connect → **Session pooler** (port 5432). Copy the URI; it is `DATABASE_URL`.
   The session pooler works with Prisma migrations; the transaction pooler (6543) does not.

## 2. Render (web service)
1. New → Web Service → connect `RaduToolatenow/Bonuri-de-ordine-cu-estimare-de-a-teptare`,
   branch `main`, region Frankfurt, plan Free.
2. Settings:
   - Build command: `npm ci --include=dev && npm run build && npm run db:migrate`
   - Start command: `npm start`
   - Health check path: `/api/health`
3. Environment variables (dashboard only):

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | the Supabase session pooler URI |
   | `SESSION_SECRET` | a long random value (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
   | `NODE_ENV` | `production` |
   | `NODE_VERSION` | `24` |
   | `VAPID_PUBLIC_KEY` | from `npx web-push generate-vapid-keys`, run once on your PC (D-027) |
   | `VAPID_PRIVATE_KEY` | the private key of the same pair; never in a file or a commit |
   | `VAPID_SUBJECT` | the live site's address, `https://<service>.onrender.com` (never a personal email) |

   The app refuses to start if `DATABASE_URL`, `SESSION_SECRET` or a `VAPID_` variable is missing,
   and if the two VAPID keys are not one valid pair from `npx web-push generate-vapid-keys` (a random
   hex value, as for `SESSION_SECRET`, is not a VAPID key) or `VAPID_SUBJECT` is not an https: address.
   Keep the VAPID pair: a new pair makes every saved subscription stop working.
4. Deploy. Open `https://<service>.onrender.com/api/health`: `{"status":"ok","database":"ok"}`.
5. Client address (D-019): Render sits behind Cloudflare, so in production the per-IP limits
   (login D-022, tickets D-012) count Cloudflare's `CF-Connecting-IP`, not `X-Forwarded-For`.
   Nothing to set; if the app ever moves off Render, check this rule first.

## 3. Test accounts (from your PC, never from the build)
```bash
DATABASE_URL='<supabase session pooler uri>' \
SEED_ADMIN_PASSWORD='…' SEED_SUPERVISOR_PASSWORD='…' SEED_OPERATOR_PASSWORD='…' SEED_CLIENT_PASSWORD='…' \
npm run db:seed
```
Accounts: `admin@bonuri.test`, `supervizor@bonuri.test`, `operator@bonuri.test`,
`client@bonuri.test`. Keep the passwords outside the repo; SUBMISSION.md lists them for the
evaluator at delivery.

## 4. Keep-alive
Render's free service sleeps after 15 minutes without traffic. On cron-job.org (your account)
add a job that opens `https://<service>.onrender.com/api/health` every 10 minutes.

## 5. Check after every deploy
```bash
SEED_ADMIN_PASSWORD='…' SEED_SUPERVISOR_PASSWORD='…' SEED_OPERATOR_PASSWORD='…' SEED_CLIENT_PASSWORD='…' \
bash scripts/smoke.sh https://<service>.onrender.com
```
Every line must print PASS. Run it again the morning of the defense.

After a change to proxies or limits, also check the login limit (made-up email, any password):
the 6th wrong login within 15 minutes answers 429, also with a forged `X-Forwarded-For` header.
