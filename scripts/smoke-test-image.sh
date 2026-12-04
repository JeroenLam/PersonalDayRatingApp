#!/usr/bin/env bash
# Starts a built image without DIARY_PASSWORD and checks the first-run flow:
# health, login with the default password, forced password change, data access.
#   scripts/smoke-test-image.sh <image>
set -euo pipefail
IMAGE=${1:?usage: smoke-test-image.sh <image>}
NAME=diary-smoke-$$
PORT=${SMOKE_PORT:-18080}
JAR=$(mktemp)
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; rm -f "$JAR"; }
trap cleanup EXIT

docker run -d --name "$NAME" -p "127.0.0.1:$PORT:8080" "$IMAGE" >/dev/null
URL="http://127.0.0.1:$PORT"

for _ in $(seq 1 30); do
  curl -fsS "$URL/api/health" >/dev/null 2>&1 && break
  sleep 1
done
fail() { echo "FAIL: $*" >&2; docker logs "$NAME" >&2 || true; exit 1; }
expect() { # expect <description> <expected> <actual>
  [[ "$3" == *"$2"* ]] || fail "$1: expected '$2', got '$3'"
  echo "ok - $1"
}
api() { # api <method> <path> [json] -> "<status> <body>"
  local args=(-s -b "$JAR" -c "$JAR" -X "$1" -w ' %{http_code}' "$URL$2")
  [[ $# -ge 3 ]] && args+=(-H 'Content-Type: application/json' -d "$3")
  curl "${args[@]}"
}

expect "health" '"status":"ok"' "$(curl -fsS "$URL/api/health")"
expect "web app is served" '<div id="root">' "$(curl -fsS "$URL/")"
expect "compressed assets" 'br' "$(curl -fsS -o /dev/null -D - -H 'Accept-Encoding: br' "$URL/$(curl -fsS "$URL/" | grep -o 'assets/index-[^"]*\.js' | head -1)" | tr -d '\r' | grep -i '^content-encoding')"
expect "API needs login" ' 401' "$(api GET /api/categories)"
expect "default password works" '"mustChangePassword":true' "$(api POST /api/auth/login '{"password":"changeme"}')"
expect "data blocked until password changed" 'password_change_required' "$(api GET /api/categories)"
expect "password change" ' 200' "$(api POST /api/auth/password '{"currentPassword":"changeme","newPassword":"smoke-test-pass"}')"
expect "data available afterwards" '"Day score"' "$(api GET /api/categories)"
expect "push keys and reminders" '"publicKey":"' "$(api GET /api/notifications)"
expect "reminder can be created" '"time":"20:00"' "$(api POST /api/reminders '{"time":"20:00","onlyIfNotFilled":true}')"
expect "default password no longer works" ' 401' "$(api POST /api/auth/login '{"password":"changeme"}')"
expect "backup script" '/data/backups/' "$(docker exec "$NAME" npm run backup --silent)"
echo "Image $IMAGE passed the smoke test"
