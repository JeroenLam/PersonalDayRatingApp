# Day Rater Diary: Implementation Plan

Companion to `docs/REQUIREMENTS.md`. Requirement IDs in brackets refer to that
document. Open questions in section 9 of the requirements may change the issues
marked "depends on answer".

## 1. Approach

- Build vertically: each stage ends with something runnable in Docker and
  usable from a phone browser.
- The first useful version (end of Stage 2) is the daily check-in with the
  starter categories. Everything after it adds features or hardens the app.
- Stages 0 to 2 are the MVP. Stages 3 to 5 make it complete for daily use.
  Stages 6 and 7 make it safe to expose and keep. Stage 8 adds analysis.
  Stage 9 is polish and release.

## 2. Repository layout (target)

```
/
├── README.md
├── docker-compose.yml
├── Dockerfile
├── docs/
│   ├── REQUIREMENTS.md
│   └── PLAN.md
├── server/
│   ├── src/
│   │   ├── app.ts              # Fastify setup
│   │   ├── db/                 # connection, migrations runner
│   │   ├── migrations/         # 001_init.sql, ...
│   │   ├── routes/             # categories, days, values, auth, export
│   │   ├── services/           # business rules (ranges, archive rules)
│   │   └── auth/
│   └── test/
├── web/
│   ├── src/
│   │   ├── api/                # typed client
│   │   ├── components/         # RatingInput, BooleanInput, TextInput, IconPicker
│   │   ├── features/
│   │   │   ├── today/
│   │   │   ├── history/
│   │   │   ├── settings/categories/
│   │   │   └── auth/
│   │   ├── layout/             # responsive shell (bottom nav / rail)
│   │   └── pwa/
│   ├── public/                 # icons, manifest assets
│   └── test/
└── e2e/                        # Playwright specs (phone + desktop projects)
```

## 3. Stages

Each stage lists its goal, the issues in it, and the exit criteria. Issue
numbers are provisional and are used in section 4.

### Stage 0: Foundation (1 to 2 days)

**Goal:** an empty app builds, runs in Docker, and the CI pipeline checks it.

Issues: #1, #2, #3

Exit criteria:
- `docker compose up` serves a page on `http://localhost:8080`.
- `npm test` and `npm run build` pass in CI.
- Data volume is created and survives a container restart.

### Stage 1: Data layer and API (3 to 4 days)

**Goal:** categories and daily values can be stored and read through a tested API.

Issues: #4, #5, #6, #7, #8

Exit criteria:
- Migrations run on start and are idempotent.
- API covers categories CRUD, archive, reorder, and day/value read and write.
- Validation rejects out-of-range ratings and unknown kinds.
- Starter categories are seeded on an empty database only.
- Unit tests cover the validation rules and the "not recorded vs no" boolean rule.

### Stage 2: MVP check-in on phone and desktop (4 to 5 days)

**Goal:** the user can record a full day from a phone browser.

Issues: #9, #10, #11, #12, #13

Exit criteria:
- Today view shows all active categories with the right input per kind.
- Edits save automatically with a visible status.
- Layout works at phone width (bottom navigation) and desktop width.
- E2E test: open Today, set a rating, tick a boolean, type goals, reload, values persist.

**MVP milestone:** usable every day from a phone browser, with no authentication
yet, so it must only be run on a trusted local network until Stage 6.

### Stage 3: Category management (3 days)

**Goal:** the user can shape their own set of categories.

Issues: #14, #15, #16

Exit criteria:
- Create, edit, reorder, archive, restore and delete categories from Settings.
- Icon picker searches MDI names and previews the icon.
- Changing a rating range that would orphan values shows a warning and keeps the data.
- Deleting a category with values requires confirmation.

### Stage 4: History and editing the past (3 days)

**Goal:** the user can find and correct any day.

Issues: #17, #18, #19

Exit criteria:
- History list with date range and category filters.
- Selecting a day opens the same editor as Today, for any date.
- Days without values are not listed.
- Date navigation (previous and next day) works on all breakpoints.

### Stage 5: Installable PWA (2 to 3 days)

**Goal:** the app installs to the home screen and opens offline.

Issues: #20, #21, #22

Exit criteria:
- Lighthouse PWA installability check passes on Android Chrome.
- Installs on iOS via Add to Home Screen and opens in standalone mode.
- App shell is cached. Offline start shows the last-known data and an offline banner. Writes show a clear "not saved, server unreachable" message.
- Light and dark themes follow the system setting.

### Stage 6: Login and HTTPS (3 days)

**Goal:** the app is safe to reach from outside the home network.

Issues: #23, #24, #25

Exit criteria:
- Setup of the password on first run, or from an environment variable.
- Login, logout and session expiry work. Sessions are cookie-based and HTTP-only.
- All API routes except login require a session (test covers unauthenticated access).
- A documented reverse proxy example (Caddy) provides HTTPS. Depends on answer to open question 1.

### Stage 7: Backup, export and import (2 to 3 days)

**Goal:** the user can take their data out and put it back.

Issues: #26, #27, #28

Exit criteria:
- Export downloads a JSON file with categories, days and values.
- Import of a file from the same version in "merge" or "replace" mode, with a preview of counts.
- README documents an online SQLite backup using `sqlite3 .backup` and a restore procedure.
- Round-trip test: export, wipe, import, data equal. Depends on answer to open question 7.

### Stage 8: Trends (4 to 5 days, optional)

**Goal:** the user can see patterns over time.

Issues: #29, #30, #31

Exit criteria:
- Line chart for any rating category over a selectable range (7 days, 30 days, 1 year, custom).
- Period averages per rating category.
- Month calendar view with a day score marker. Depends on answer to open question 8.

### Stage 9: Polish and release (3 days)

**Goal:** the app is pleasant to use every day and easy to deploy.

Issues: #32, #33, #34, #35

Exit criteria:
- Accessibility audit passes (keyboard, screen reader labels, contrast).
- Tablet layout reviewed at 768 px and 1024 px.
- Performance budget met (NFR-4) on a real phone over LAN.
- Versioned Docker image published or built reproducibly. Release notes and a README getting-started section.

## 4. Issues

Size: S = under half a day, M = about a day, L = two to three days.

### Stage 0: Foundation

**#1 Scaffold server and web projects** (M)
- TypeScript monorepo layout as in section 2 with npm workspaces.
- Fastify server serving `/api/health` and the built web app from `web/dist`.
- Vite React app with a placeholder page.
- Acceptance: `npm run dev` starts both; `npm run build` produces `server/dist` and `web/dist`.

**#2 Docker image and compose file** (M)
- Multi-stage Dockerfile on Node 22 slim; non-root user; `better-sqlite3` native build in the build stage.
- `docker-compose.yml` with port 8080, named volume `diary-data` mounted at `/data`, env `DATA_DIR=/data`.
- Acceptance: `docker compose up --build` serves the app; data directory persists across restarts.

**#3 CI pipeline** (S)
- Workflow runs install, lint, unit tests, build and Docker build on push.
- Acceptance: pipeline green on the initial commit.

### Stage 1: Data layer and API

**#4 Database connection and migration runner** (M)
- Opens `${DATA_DIR}/diary.db` with WAL mode and foreign keys on.
- Applies SQL files from `migrations/` in order inside a transaction; records version in `schema_migrations`.
- Acceptance: running twice applies nothing the second time; a failing migration rolls back.

**#5 Schema v1** (S)
- `001_init.sql` creates `category`, `day`, `entry_value`, `settings` per section 8 of requirements.
- Acceptance: CHECK constraints reject unknown kinds; deleting a category cascades to values.

**#6 Category API** (M)
- `GET /api/categories` (with `?includeArchived`), `POST`, `PATCH /:id`, `POST /:id/archive`, `POST /:id/restore`, `DELETE /:id` (requires `?confirm=true` when values exist), `PUT /api/categories/order`.
- Validation: name 1 to 60 characters, unique among active; icon matches `^mdi-[a-z0-9-]+$`; rating min less than max.
- Acceptance: unit tests for each rule and each status code.

**#7 Day and value API** (M)
- `GET /api/days/:date` returns the day with values for all active categories (missing values as `null`).
- `PUT /api/days/:date/values/:categoryId` sets or clears a value; creates the `day` row on first write; deletes the value row when cleared.
- `GET /api/days?from&to&categoryId` for history (issue #17).
- Validation per kind; ratings outside range rejected with a clear message.
- Acceptance: "not recorded" and "no" are distinct in responses and storage.

**#8 Starter data seed and export of types** (S)
- Seed the starter categories (FR-C11) on an empty database only. Depends on answer to open question 11.
- Share TypeScript types between server and web via a `shared/` package.
- Acceptance: a second start does not duplicate seeded categories.

### Stage 2: MVP check-in

**#9 App shell and responsive navigation** (M)
- Bottom navigation (Today, History, Settings) below 600 px; navigation rail at 600 px and above.
- Content width capped on desktop.
- Acceptance: visual check at 390 px, 768 px and 1440 px; keyboard navigation works.

**#10 Typed API client and data hooks** (S)
- Fetch wrapper with error types; hooks for loading and saving with optimistic update and rollback.

**#11 Input components** (M)
- `RatingInput`: slider with a numeric readout and large touch target; for small ranges (up to 10) also a segmented button row.
- `BooleanInput`: switch with label and "not recorded" visual state (e.g. outline vs filled).
- `TextInput`: auto-growing multi-line field with debounced save (800 ms) and a flush on blur.
- Each input shows the category's MDI icon and name.
- Acceptance: unit tests for the three states of a boolean; keyboard operable.

**#12 Today view** (M)
- Shows today's date (local) with prev and next day arrows; lists active categories in sort order using the input components; save status indicator ("Saving", "Saved", "Not saved").
- Acceptance: E2E: set values on phone viewport; reload; values persist.

**#13 MVP E2E and smoke test** (S)
- Playwright specs for phone and desktop projects covering the check-in flow.
- `--trace off` by default in CI; trace on for debugging only.

### Stage 3: Category management

**#14 Category list and editor in Settings** (M)
- List with drag handles (or up and down buttons on touch if drag is unreliable); create and edit dialog with name, kind, range and icon.
- Acceptance: create one of each kind; reorder persists across reload.

**#15 MDI icon picker** (M)
- Searchable grid of icons bundled via `@mdi/font` metadata (`mdi-*` names, no network).
- Shows selected icon preview; keyboard and screen-reader support.
- Acceptance: search "sleep" returns `mdi-sleep`; no network request is made.

**#16 Archive, restore and delete flows** (M)
- Archive and restore toggle, with an "Archived" section.
- Delete with confirmation; when values exist, the dialog states how many values will be removed.
- Rating range change that would exclude existing values: warning with count, values kept and flagged on the Today/History view.
- Acceptance: E2E covering archive, restore, and delete with values.

### Stage 4: History and editing the past

**#17 History list API and view** (M)
- Paginated list of days newest first, each with its non-empty values; filter by date range and category.
- Acceptance: days without values are absent; filter by category shows only days with that value.

**#18 Day editor for any date** (S)
- Route `/day/:date` reuses the Today editor; date picker on desktop, calendar sheet on phone.
- Acceptance: a value set on a past date appears in History.

**#19 Previous and next day navigation** (S)
- Keyboard shortcuts on desktop (left and right arrows); swipe on phone is optional.
- Acceptance: navigation skips no days and crosses month boundaries.

### Stage 5: Installable PWA

**#20 Manifest and icons** (S)
- Name "Day Rater Diary", short name "Diary"; 192, 512 and maskable 512 PNG icons generated from an MDI icon on a solid background; theme and background colours.
- Acceptance: manifest validated; install prompt appears on Android Chrome.

**#21 Service worker and offline shell** (M)
- `vite-plugin-pwa` with Workbox precaching of the app shell; runtime cache strategy: network-first for `/api/days` with fallback to the last response; banner when offline.
- Writes while offline: blocked with a clear message, not queued.
- Acceptance: app opens in airplane mode after first visit; no stale-data silent overwrite.

**#22 Theme and install UX** (S)
- Light and dark theme following system preference; manual override in Settings.
- Install hint on iOS (Add to Home Screen instructions) shown once.
- Acceptance: iOS Safari shows the hint; standalone mode hides it.

### Stage 6: Login and HTTPS

**#23 Single-user authentication** (M)
- Password set on first run via a setup page or `DIARY_PASSWORD` env var (env var wins when set); stored as argon2id hash.
- `POST /api/auth/login`, `POST /api/auth/logout`, session table with expiry; cookie HTTP-only, Secure when behind HTTPS, SameSite=Strict.
- Rate limit on login (e.g. 5 attempts per minute per IP).
- Acceptance: unit tests for hash, expiry and rate limit; wrong password gives a generic message.

**#24 Route protection** (S)
- Middleware requiring a session on all `/api` routes except auth and health.
- Acceptance: test matrix of routes returns 401 without a session.

**#25 HTTPS deployment example** (S)
- `docker-compose.proxy.yml` with Caddy and automatic certificates for a configured domain, or a Tailscale variant. Depends on answer to open question 1.
- Acceptance: PWA installs from the HTTPS address on Android and iOS.

### Stage 7: Backup, export and import

**#26 JSON export** (S)
- `GET /api/export` returns versioned JSON (`formatVersion`, categories, days, values). Filename includes date.
- Acceptance: export contains every active and archived category.

**#27 JSON import** (M)
- `POST /api/import` with preview endpoint returning counts; modes "merge" (keep existing values on conflict, user chooses per day later) and "replace" (confirmation required).
- Acceptance: round-trip test; invalid files rejected without partial writes (single transaction).

**#28 Backup documentation** (S)
- README section: scheduled `sqlite3 /data/diary.db ".backup ..."` example and restore steps; warning that the export does not include the password hash.
- Acceptance: documented commands tested on the container.

### Stage 8: Trends (optional)

**#29 Rating trend chart** (M)
- Line chart per rating category with range selector; data from `/api/days` with aggregation for long ranges.
- Acceptance: chart renders on phone width; gaps shown as breaks, not zeros.

**#30 Period averages** (S)
- Average per rating category for 7, 30 and 365 days, ignoring unrecorded days; API endpoint `GET /api/stats`.
- Acceptance: unit tests with gaps and single data points.

**#31 Month calendar** (M)
- Month grid with day score colour and entry marker; tap opens the day.
- Acceptance: correct on months starting on each weekday; keyboard accessible.

### Stage 9: Polish and release

**#32 Accessibility audit** (M)
- Run axe on each main view; fix contrast, focus order, labels.
- Acceptance: no serious or critical axe violations.

**#33 Tablet and desktop layout review** (S)
- Two-column Today on tablet where it helps (e.g. text fields alongside ratings); check at 768 px and 1024 px.

**#34 Performance check** (S)
- Measure NFR-4 on a phone over LAN; reduce bundle size if over budget (lazy-load Settings and Trends).

**#35 Release** (S)
- Version tag, Docker image build, release notes, README getting-started section.

## 5. Risks and mitigations

| Risk | Impact | Mitigation |
|------|--------|-----------|
| iOS PWA limitations (no install prompt, storage eviction) | Users may not get a home screen icon or may lose cache | Install instructions in-app (#22); data lives on server, so cache loss costs no data. |
| PWA needs HTTPS off localhost | Phone cannot install the app | Decide on access method first (question 1); plan HTTPS in Stage 6 at the latest, or use Stage 0 HTTP only on LAN for testing. |
| `better-sqlite3` native build in Docker | Build breakage on other architectures (e.g. Raspberry Pi) | Multi-stage build; test on `linux/arm64` in CI (#3). |
| Losing data through a bad migration | Permanent loss of diary | Migrations transactional (#4); backup docs (#28); import round-trip test. |
| Sensitive text in logs | Privacy breach | Logger redacts request bodies and text values (set in #1). |
| Scope creep into analytics | Delays core use | Stage 8 is optional and kept after release-ready MVP. |

## 6. Definition of done (per issue)

- Code, unit tests where logic exists, and E2E where UI flows change.
- Works at phone (390 px) and desktop (1440 px) widths.
- No new network calls to third parties; no entry text in logs.
- README updated if the setup or usage changes.

## 7. Milestones

| Milestone | Contains | Usable as |
|-----------|----------|-----------|
| M1 MVP | Stages 0 to 2 | Daily check-in on trusted LAN |
| M2 Complete | Stages 3 to 5 | Daily driver, installable PWA |
| M3 Secure | Stages 6 to 7 | Reachable from outside, with backups |
| M4 Insights | Stage 8 | Trends and calendar |
| M5 Release | Stage 9 | Versioned Docker release |

## 8. Suggested order of work for the first session

1. Answer the open questions in `docs/REQUIREMENTS.md` section 9 (or accept the defaults).
2. Issues #1 to #3 (foundation).
3. Issues #4 to #8 (data layer).
4. Issues #9 to #13 (MVP check-in), then test on the phone over LAN.

## 9. Open questions

The plan depends on the answers listed in `docs/REQUIREMENTS.md` section 9.
The ones that change issues are:

- Q1 (access method): affects #25 and when HTTPS is needed.
- Q3 (rating scale): affects #6, #7, #11.
- Q4 (goals and reflection link): affects #11 and #12 only if an explicit link is wanted.
- Q7 (import): affects Stage 7.
- Q8 (charts timing): affects Stage 8 ordering.
- Q11 (starter categories): affects #8.
