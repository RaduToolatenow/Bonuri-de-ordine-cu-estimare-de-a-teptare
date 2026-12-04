# API · contract C-001

All routes are under `/api`, JSON in and out. Authentication is a session cookie `sid`
(HttpOnly, SameSite=Lax, Secure in production). Errors have the shape
`{ "statusCode": 4xx, "message": "…" }`; `message` is Romanian text for the user (a list of
texts for a 400 validation error).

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
- 429 after 5 failures per email and IP, or 50 per IP, in 15 minutes (D-006).

## POST /api/auth/logout
Signed in. 204, the session is destroyed and the cookie cleared. 401 without a session.

## GET /api/auth/me
Signed in. 200 the public user. 401 without a session.

## GET /api/users
ADMIN only. 200 a list of public users, by email. 401 without a session, 403 for any other role.

Roles (D-005): `CLIENT`, `OPERATOR`, `SUPERVISOR`, `ADMIN`. The server sets the role; no
route accepts it from a request body.
