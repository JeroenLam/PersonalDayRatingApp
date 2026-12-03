# Day Rater Diary

A self-hosted, single-user daily diary that runs in Docker and installs as a PWA
on your phone. Track daily ratings (day score, sleep score), yes/no properties
(was sick, worked from home) and free text (goals for tomorrow, reflection),
each with its own Material Design icon. All data stays in a SQLite file on your
own server.

See [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md), [`docs/PLAN.md`](docs/PLAN.md) and the [API reference](docs/API.md).

## Quick start (Docker)

```sh
cp .env.example .env        # set DIARY_PASSWORD
docker compose up -d --build
```

The app listens on port 8080. Data is stored in the `diary-data` volume.
Open it and log in with `DIARY_PASSWORD`. You can change the password under
Settings → Security; after that the variable is no longer used.

### Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `DIARY_PASSWORD` | (none) | Initial password, stored as a hash on first start |
| `DIARY_RESET_PASSWORD` | `false` | `true` overwrites the stored password with `DIARY_PASSWORD` and signs out all devices. Use it once if you forget the password, then set it back |
| `TRUST_PROXY` | `false` | Set to `true` behind a reverse proxy, so the app sees the real client IP and HTTPS |
| `DIARY_PORT` | `8080` | Host port in `docker-compose.yml` |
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
| `e2e/` | Playwright end-to-end tests |
