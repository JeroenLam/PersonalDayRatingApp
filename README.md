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
