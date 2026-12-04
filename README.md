# Day Rater Diary

A self-hosted, single-user daily diary that runs in Docker and installs as a PWA
on your phone. Track daily ratings (day score, sleep score), yes/no properties
(was sick, worked from home) and free text (goals for tomorrow, reflection),
each with its own Material Design icon. All data stays in a SQLite file on your
own server.

See [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md), [`docs/PLAN.md`](docs/PLAN.md) and the [API reference](docs/API.md).

## Getting started

You need a machine at home with Docker (a NAS, a Raspberry Pi 4 or newer, or
any Linux box), and for phone use a reverse proxy with HTTPS (see below).

CI publishes a ready image for amd64 and arm64 (Raspberry Pi) to
`ghcr.io/jeroenlam/day-rater-dairy`. You only need `docker-compose.yml` (and
optionally `.env`):

```sh
docker login ghcr.io        # only while the package is private: GitHub user
                            # and a token with the read:packages scope
docker compose pull
docker compose up -d
```

The app listens on port 8080. Data is stored in the `diary-data` volume.

**First login.** Without `DIARY_PASSWORD` the password is `changeme`. After
logging in with it, the app asks you to choose your own password before it
shows anything else. If you set `DIARY_PASSWORD` (in `.env`), that is the first
password instead and no change is forced. Either way you can change the
password later under Settings → Security.

| Image tag | Contents |
|---|---|
| `latest` | Latest build of the default branch |
| `1.1.0`, `1.1`, `1` | A release (pushed tag `v1.1.0`) |
| `<branch>`, `sha-<commit>` | A branch's latest build, or one exact commit |

To build the image yourself instead: `docker compose up -d --build`.

### Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `DIARY_PASSWORD` | (none) | Initial password, stored as a hash on first start. Empty: the default `changeme`, which must be changed at first login |
| `DIARY_RESET_PASSWORD` | `false` | `true` overwrites the stored password with `DIARY_PASSWORD` (or the default `changeme` when that is empty) and signs out all devices. Use it once if you forget the password, then set it back |
| `TRUST_PROXY` | `false` | Set to `true` behind a reverse proxy, so the app sees the real client IP and HTTPS |
| `DIARY_PORT` | `8080` | Host port in `docker-compose.yml` |
| `PUSH_SUBJECT` | `mailto:day-rater-diary@example.com` | Contact (`mailto:` or `https:`) sent to push services with reminders. Use your own address |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. Diary content is never logged |

### HTTPS with a reverse proxy

A phone only installs the app over HTTPS, and the login cookie is only marked
`Secure` over HTTPS. The app itself speaks plain HTTP; put it behind your
reverse proxy and reach it from home or over WireGuard.

1. Give the app a host name that resolves on your LAN and VPN (for example
   `diary.home.example.com`) and a certificate your phone trusts (for example
   from Let's Encrypt with a DNS challenge, which works without opening ports).
2. Set `TRUST_PROXY=true`.
3. Do not publish port 8080 beyond the proxy.

[`docker-compose.proxy.yml`](docker-compose.proxy.yml) is a ready example with
Caddy:

```sh
DIARY_HOST=diary.home.example.com docker compose -f docker-compose.proxy.yml up -d --build
```

With nginx, the essential part is:

```nginx
server {
    listen 443 ssl;
    server_name diary.home.example.com;
    # ssl_certificate ... ; ssl_certificate_key ... ;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Install on your phone

Open the HTTPS address in the phone's browser and log in.

- **Android (Chrome):** menu → *Install app* (or *Add to Home screen*). The
  app also offers an *Install app* button under Settings.
- **iPhone/iPad (Safari):** Share → *Add to Home Screen*. The app shows a hint
  for this the first time.

The installed app opens full screen and keeps you logged in. It needs a
connection to your server (at home or over WireGuard) to load and save data.

## Reminders (notifications)

Settings → Reminders sets daily notifications:

- **Time and frequency:** every day, weekdays, weekend, or chosen days. Add as
  many reminders as you like, for example one in the evening and a catch-up
  in the morning.
- **Only if the day is not filled in yet:** skips the reminder when you have
  already written something that day.
- **Message:** optional text instead of the default.

Each device turns notifications on for itself with *Turn on notifications*
(and can send a test). They arrive even when the app is closed.

What it needs:

- **HTTPS** (see the reverse proxy above).
- **iPhone/iPad:** iOS 16.4 or later, and the app added to the Home Screen;
  turn notifications on from the installed app.
- **Outgoing internet access from the server** to the browsers' push services
  (`fcm.googleapis.com` for Chrome/Android, `web.push.apple.com` for Safari/iOS,
  `updates.push.services.mozilla.com` for Firefox). Notifications go through
  these services; they contain only the reminder text, encrypted for your
  device. Your phone does not need to reach your server to receive them.
  If the server can only go out through a proxy, set `HTTPS_PROXY`.

Times follow the time zone of the browser where you last opened the reminder
settings. A reminder that could not be sent on time (server restarting) is
still sent up to 15 minutes late.

## Updating

```sh
docker compose pull && docker compose up -d
```

Database migrations run automatically on start. Make a backup first (below).
See [CHANGELOG.md](CHANGELOG.md) for what changed.

## Export and backup

**Export.** Settings → Your data has *Export CSV* (one row per day, one column
per category, booleans as `yes`/`no`) and *Export JSON* (categories, groups,
settings and all values, for a future import). Exports never contain the
password.

**Backup.** All data lives in `/data/diary.db` inside the `diary-data` volume.
Make a consistent copy while the app keeps running:

```sh
docker compose exec diary npm run backup --silent
# prints e.g. /data/backups/diary-2026-12-03-21-00-00.db
docker compose cp diary:/data/backups/diary-2026-12-03-21-00-00.db ./
```

The script uses SQLite's `VACUUM INTO`, so the copy is consistent even while
you are writing in the diary. Pass a path to choose the target
(`npm run backup -- /data/my-backup.db`). To run it nightly, call the first
command from cron on the host.

**Restore.**

```sh
docker compose stop diary
docker compose cp ./diary-2026-12-03-21-00-00.db diary:/data/diary.db
docker compose run --rm --entrypoint sh diary -c 'rm -f /data/diary.db-wal /data/diary.db-shm'
docker compose start diary
```

A backup contains the password hash from when it was taken: log in with the
password that was valid then, or start once with `DIARY_RESET_PASSWORD=true`.

## Development

Requires Node.js 22.13 or later (the server uses the built-in `node:sqlite`).

```sh
npm install
npm run dev          # API on :8080, web dev server on :5173 (proxies /api)
npm test             # unit and component tests (Vitest)
npm run typecheck
npm run build        # builds web/dist and server/dist
npm start            # runs the built server, serving web/dist
npm run e2e          # Playwright tests on phone and desktop viewports (build first)
scripts/smoke-test-image.sh <image>   # first-run checks against a built Docker image (also run by CI)
```

End-to-end tests start the built server on port 8199 with a throwaway database
and the test-only reset endpoint (`E2E_TEST_API=true`, never set this in
production).

## Project layout

| Path | Contents |
|------|----------|
| `shared/` | Types, validation, date and colour helpers used by both sides |
| `server/` | Fastify API and SQLite data layer, bundled with esbuild |
| `web/` | React + Vite single-page app and PWA |
| `e2e/` | Playwright end-to-end tests, including an axe accessibility scan |
| `scripts/` | Icon generation, build-time asset compression, Docker image smoke test |
| `server/scripts/backup.cjs` | Online database backup (`npm run backup`) |
| `docs/` | Requirements, plan and API reference |
