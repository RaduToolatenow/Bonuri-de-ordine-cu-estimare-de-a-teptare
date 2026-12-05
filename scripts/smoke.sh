#!/usr/bin/env bash
# Smoke test against a running app, local or live (Lab 2).
# Usage: bash scripts/smoke.sh https://<app-url>
# The test account passwords come from the SEED_*_PASSWORD variables (shell or .env).
set -u

BASE="${1:?usage: bash scripts/smoke.sh <base url>}"
BASE="${BASE%/}"
cd "$(dirname "$0")/.."
# Values already set in the shell win; .env only fills in the ones that are missing.
if [ -f .env ]; then
  while IFS='=' read -r key value; do
    case "$key" in ''|\#*) continue ;; esac
    value="${value%[[:cntrl:]]}"  # drop a Windows line ending
    if [ -z "${!key:-}" ]; then
      export "$key=$value"
    fi
  done < .env
fi

failures=0

check() {
  local label="$1" expected="$2" actual="$3"
  if [ "$actual" = "$expected" ]; then
    echo "PASS  $label ($actual)"
  else
    echo "FAIL  $label (expected $expected, got $actual)"
    failures=$((failures + 1))
  fi
}

status() {
  curl -sS -o /dev/null -w '%{http_code}' "$@"
}

check "GET /api/health" 200 "$(status "$BASE/api/health")"
check "GET / (web app)" 200 "$(status "$BASE/")"
check "GET /api/users without a session" 401 "$(status "$BASE/api/users")"

login() {
  local email="$1" password="$2"
  status -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
    --data "{\"email\":\"$email\",\"password\":\"$password\"}"
}

for account in admin:SEED_ADMIN_PASSWORD supervizor:SEED_SUPERVISOR_PASSWORD operator:SEED_OPERATOR_PASSWORD client:SEED_CLIENT_PASSWORD; do
  name="${account%%:*}"
  variable="${account#*:}"
  password="${!variable:-}"
  if [ -z "$password" ]; then
    echo "FAIL  login $name@bonuri.test ($variable is not set)"
    failures=$((failures + 1))
    continue
  fi
  check "login $name@bonuri.test" 200 "$(login "$name@bonuri.test" "$password")"
done

if [ "$failures" -eq 0 ]; then
  echo "All checks passed."
else
  echo "$failures check(s) failed."
  exit 1
fi
