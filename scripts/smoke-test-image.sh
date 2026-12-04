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
expect "backup owned by the app user" '1000:1000' "$(docker exec "$NAME" sh -c 'stat -c %u:%g /data/backups/*.db')"
docker rm -f "$NAME" >/dev/null

# A host folder mounted at /data that belongs to another user (often root).
BIND=$(mktemp -d)
chmod 755 "$BIND"
# The container takes ownership of the folder, so empty it and hand it back from
# inside a container before removing it. Cleanup never fails the test.
cleanup_bind() {
  docker run --rm --entrypoint sh -v "$BIND:/data" "$IMAGE" \
    -c "rm -rf /data/* /data/.[!.]*; chown $(id -u):$(id -g) /data" >/dev/null 2>&1 || true
  rm -rf "$BIND" || true
}
trap 'cleanup; cleanup_bind' EXIT
docker run -d --name "$NAME" -p "127.0.0.1:$PORT:8080" -v "$BIND:/data" "$IMAGE" >/dev/null
for _ in $(seq 1 30); do
  curl -fsS "$URL/api/health" >/dev/null 2>&1 && break
  sleep 1
done
expect "starts with a host folder owned by another user" '"status":"ok"' "$(curl -fsS "$URL/api/health")"
expect "database owned by the app user" '1000:1000' "$(docker exec "$NAME" stat -c %u:%g /data/diary.db)"
expect "app does not run as root" '1000' "$(docker exec "$NAME" sh -c 'stat -c %u /proc/1')"
docker rm -f "$NAME" >/dev/null

# Forced to run as a user who cannot write the folder: a clear message, not a stack trace.
OUT=$(docker run --rm --user 4321:4321 -v "$BIND:/data" "$IMAGE" 2>&1 || true)
expect "clear error when /data is not writable" 'is not writable by user 4321:4321' "$OUT"

# A share where owners cannot be changed (NFS root squash, SMB), simulated by
# dropping CAP_CHOWN. Fresh folders owned by the runner, so it can delete them.
SHARE_OPEN=$(mktemp -d)
SHARE_CLOSED=$(mktemp -d)
chmod 777 "$SHARE_OPEN"
chmod 755 "$SHARE_CLOSED"
trap 'cleanup; cleanup_bind; rm -rf "$SHARE_OPEN" "$SHARE_CLOSED" || true' EXIT

docker run -d --name "$NAME" --cap-drop CHOWN -p "127.0.0.1:$PORT:8080" -v "$SHARE_OPEN:/data" "$IMAGE" >/dev/null
for _ in $(seq 1 30); do
  curl -fsS "$URL/api/health" >/dev/null 2>&1 && break
  sleep 1
done
expect "starts on a writable share that refuses chown" '"status":"ok"' "$(curl -fsS "$URL/api/health")"
docker rm -f "$NAME" >/dev/null

OUT=$(docker run --rm --cap-drop CHOWN -v "$SHARE_CLOSED:/data" "$IMAGE" 2>&1 || true)
expect "clear error on an unwritable share that refuses chown" 'is not writable by user 1000:1000' "$OUT"

echo "Image $IMAGE passed the smoke test"
