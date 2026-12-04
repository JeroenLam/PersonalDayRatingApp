# Day Rater Diary: Implementation Plan

Companion to `docs/REQUIREMENTS.md` (v0.2). Requirement IDs in brackets refer to
that document. Open questions in its section 9 may change issues marked
"depends on answer".

## Status

All stages are implemented (version 1.0.0, see `CHANGELOG.md`).

| Stage | Issues | Status |
|---|---|---|
| 0 Foundation | #1 to #3 | Done |
| 1 Data layer and API | #4 to #8 | Done |
| 2 MVP check-in | #9 to #13 | Done |
| 3 Category management | #14 to #16 | Done |
| 3b Groups and compact yes/no | #39, #40 | Done |
| 4 History, past days and summary | #17 to #19, #36 to #38 | Done |
| 5 Installable PWA | #20 to #22 | Done |
| 6 Login and HTTPS | #23 to #25 | Done (scrypt instead of argon2id: no native modules) |
| 7 Export | #26 to #28 | Done (backup via `npm run backup` / `VACUUM INTO`, as the image has no `sqlite3` CLI) |
| 8 Trends | #29, #30 | Done |
| 9 Polish and release | #31 to #34 | Done: axe finds no WCAG 2.1 AA violations; Today interactive in 0.84 s on an emulated mid-range phone; CI publishes the image to GHCR on every push |
| Follow-up (1.1.0) | | Image built, smoke-tested and published by CI; default password with forced change at first login (FR-A6) |
| Follow-up (1.2.0) | | Daily reminders with Web Push: configurable times, frequency, message and "only if not filled in" (FR-N1 to FR-N5) |

## 1. Approach

- Build vertically: each stage ends with something runnable in Docker and usable from a phone browser.
- The MVP (end of Stage 2) is the daily check-in with the starter categories.
- Stages 3 to 5 make the app complete for daily use, including the summary page.
- Stages 6 and 7 secure the app for VPN access and add export.
- Stage 8 adds trends. Stage 9 is polish and release.

## 2. Repository layout (target)

```
/
├── README.md
├── docker-compose.yml
├── docker-compose.proxy.yml    # HTTPS reverse proxy (Stage 6)
├── Dockerfile
├── docs/
│   ├── REQUIREMENTS.md
│   └── PLAN.md
├── shared/                     # types and validation shared by web and server
├── server/
│   ├── src/
│   │   ├── app.ts              # Fastify setup
│   │   ├── db/                 # connection, migrations runner
│   │   ├── migrations/         # 001_init.sql, ...
│   │   ├── routes/             # categories, days, values, summary, auth, export
│   │   ├── services/           # business rules (ranges, reflection links, completeness)
│   │   └── auth/
│   └── test/
├── web/
│   ├── src/
│   │   ├── api/                # typed client
│   │   ├── components/         # RatingInput, BooleanInput, TextInput, ReflectionInput, IconPicker, MonthCalendar
│   │   ├── features/
│   │   │   ├── today/
│   │   │   ├── history/
│   │   │   ├── summary/
│   │   │   ├── settings/
│   │   │   └── auth/
│   │   ├── layout/             # responsive shell (bottom nav / rail)
│   │   └── pwa/
│   ├── public/                 # icons, manifest assets
│   └── test/
└── e2e/                        # Playwright specs (phone + desktop projects)
```

## 3. Stages

Issue numbers are used in section 4. Durations are estimates for one developer.

### Stage 0: Foundation (1 to 2 days)

**Goal:** an empty app builds, runs in Docker, and CI checks it.

Issues: #1, #2, #3

Exit criteria:
- `docker compose up` serves a page on `http://localhost:8080`.
- Lint, unit tests and build pass in CI.
- Data volume survives a container restart.

### Stage 1: Data layer and API (3 to 4 days)

**Goal:** categories and daily values are stored and read through a tested API.

Issues: #4, #5, #6, #7, #8

Exit criteria:
- Migrations run on start and are idempotent.
- API covers category CRUD, archive, reorder, day and value read and write, and the reflection link.
- Validation rejects out-of-range ratings, unknown kinds, and invalid reflection links.
- Starter categories seeded on an empty database only.
- Unit tests cover "not recorded vs no" for booleans and the reflection rules.

### Stage 2: MVP check-in (4 to 5 days)

**Goal:** the user can record a full day from a phone browser.

Issues: #9, #10, #11, #12, #13

Exit criteria:
- Today view shows all active categories with the right input per kind.
- Reflection fields show the previous day's linked value above the input.
- Edits save automatically with a visible status.
- Layout works at phone width (bottom navigation) and desktop width.
- E2E: set a rating, tick a boolean, type goals, reload the page, values persist, the next day's reflection shows the goals.

**MVP milestone:** usable every day from a phone, on the home network or VPN, before login exists (Stage 6). Do not expose it beyond the trusted network until Stage 6.

### Stage 3: Category management (3 days)

**Goal:** the user can shape their own categories.

Issues: #14, #15, #16

Exit criteria:
- Create, edit, reorder, archive, restore and delete categories from Settings.
- Icon picker searches MDI names and previews the icon.
- Reflection link can be set to a text category only.
- Changing a rating range that would orphan values shows a warning and keeps the data.
- Deleting a category with values requires confirmation.

### Stage 4: History, past days and summary (6 to 7 days)

**Goal:** the user can find and correct any day, see which days are missing, and see patterns by property on a calendar.

Issues: #17, #18, #19, #36, #37, #38

Exit criteria:
- History list with date range and category filters.
- Any date can be opened and filled in after the fact, using the same editor as Today.
- Summary page shows the tracking start date, the filled-in count, and the list of missing days, each linking to its editor.
- Month calendar highlights days by a chosen boolean (green yes, red no, no circle when unrecorded) or rating (colour scale red to green with a legend).
- Text categories are not offered in the calendar property selector.
- Days before the tracking start and future days are not highlighted.

### Stage 5: Installable PWA (2 to 3 days)

**Goal:** the app installs to the home screen.

Issues: #20, #21, #22

Exit criteria:
- Lighthouse installability check passes on Android Chrome.
- Installs on iOS via Add to Home Screen and opens in standalone mode.
- Light and dark themes follow the system setting.

### Stage 6: Login and HTTPS (3 to 4 days)

**Goal:** the app is safe to reach over the VPN and is served over HTTPS.

Issues: #23, #24, #25

Exit criteria:
- `DIARY_PASSWORD` seeds the initial password on first start; it is stored as a salted scrypt hash.
- Sessions do not expire; logout and password change invalidate them.
- Password change in the app works and invalidates all sessions.
- All API routes except login and health require a session (test covers unauthenticated access).
- HTTPS works from the phone over the VPN, and the PWA installs from that address. Depends on open question 1.

### Stage 7: Export (1 to 2 days)

**Goal:** the user can take their data out.

Issues: #26, #27, #28

Exit criteria:
- JSON export of categories, days and values, versioned.
- CSV export of daily entries, one row per date, with boolean and rating columns and text columns.
- README documents an online SQLite backup and the restore procedure by file copy.
- Export never includes the password hash.

### Stage 8: Trends (3 to 4 days, optional)

**Goal:** the user can see rating trends over time.

Issues: #29, #30

Exit criteria:
- Line chart for any rating category over a selectable range (7 days, 30 days, 1 year, custom).
- Period averages per rating category, ignoring unrecorded days.

### Stage 9: Polish and release (3 days)

**Goal:** the app is pleasant to use every day and easy to deploy.

Issues: #31, #32, #33, #34

Exit criteria:
- Accessibility audit passes (keyboard, screen-reader labels, contrast, calendar not colour-only).
- Tablet layout reviewed at 768 px and 1024 px.
- Performance budget (NFR-4) met on a real phone over the VPN.
- Versioned Docker image built reproducibly; README getting-started section.

## 4. Issues

Size: S = under half a day, M = about a day, L = two to three days.

### Stage 0: Foundation

**#1 Scaffold server and web projects** (M)
- TypeScript monorepo layout as in section 2 with npm workspaces.
- Fastify server serving `/api/health` and the built web app.
- Vite React app with a placeholder page.
- Logger configured to never write request bodies or entry text.
- Acceptance: `npm run dev` starts both; `npm run build` produces both builds.

**#2 Docker image and compose file** (M)
- Multi-stage Dockerfile on Node 22 slim; non-root user; `better-sqlite3` built in the build stage.
- `docker-compose.yml`: port 8080, named volume `diary-data` at `/data`, `DATA_DIR=/data`, `DIARY_PASSWORD` passed from an env file.
- Acceptance: `docker compose up --build` serves the app; data persists across restarts.

**#3 CI pipeline** (S)
- Workflow runs install, lint, unit tests, build and Docker build (amd64 and arm64) on push.
- Acceptance: pipeline green on the initial commit.

### Stage 1: Data layer and API

**#4 Database connection and migration runner** (M)
- Opens `${DATA_DIR}/diary.db` with WAL mode and foreign keys on.
- Applies SQL files from `migrations/` in order in a transaction; records version.
- Acceptance: running twice applies nothing the second time; a failing migration rolls back.

**#5 Schema v1** (S)
- `001_init.sql` creates `category`, `day`, `entry_value`, `settings` per section 8 of requirements, including `placeholder`, `reflects_category_id` and the self-link check.
- Acceptance: CHECK constraints reject unknown kinds and self-links; deleting a category cascades to its values.

**#6 Category API** (M)
- `GET /api/categories` (`?includeArchived`), `POST`, `PATCH /:id`, `POST /:id/archive`, `POST /:id/restore`, `DELETE /:id` (requires `?confirm=true` when values exist), `PUT /api/categories/order`.
- Validation: name 1 to 60 characters, unique among active; icon matches `^mdi-[a-z0-9-]+$`; rating min less than max, both whole numbers, defaults 1 and 10; reflection link only from a text category to another text category.
- Acceptance: unit tests for each rule and status code.

**#7 Day and value API** (M)
- `GET /api/days/:date` returns the day with values for all active categories, missing values as `null`, and for reflecting categories the linked value from `date - 1`.
- `PUT /api/days/:date/values/:categoryId` sets or clears a value; creates the `day` row on first write; deletes the value row when cleared.
- `GET /api/days?from&to&categoryId` for history (#17).
- Validation per kind; out-of-range ratings rejected with a clear message.
- Acceptance: "not recorded" and "no" are distinct in responses and storage.

**#8 Starter data seed and shared types** (S)
- Seed the starter categories (FR-C11) on an empty database only, including a "Reflection" text category linked to "Goals for tomorrow". Depends on open question 5.
- Shared TypeScript types and validation in `shared/`.
- Acceptance: a second start does not duplicate seeded categories.

### Stage 2: MVP check-in

**#9 App shell and responsive navigation** (M)
- Bottom navigation (Today, History, Summary, Settings) below 600 px; navigation rail at 600 px and above.
- Content width capped on desktop.
- Acceptance: visual check at 390 px, 768 px and 1440 px; keyboard navigation works.

**#10 Typed API client and data hooks** (S)
- Fetch wrapper with error types; hooks for loading and saving with optimistic update and rollback.

**#11 Input components** (M)
- `RatingInput`: slider with a numeric readout and large touch target; for ranges up to 10 also a segmented button row.
- `BooleanInput`: switch with label and a distinct "not recorded" state.
- `TextInput`: header title, placeholder example text in the empty field, auto-growing multi-line, save after 800 ms pause and on blur.
- `ReflectionInput`: as `TextInput`, plus a read-only panel above showing the linked category's previous-day value with its date, or "Nothing recorded for <date>"; header `Reflection <title>`.
- Each input shows the category's MDI icon and name.
- Acceptance: unit tests for the three boolean states and for the reflection panel with and without a previous value; keyboard operable.

**#12 Today view** (M)
- Today's date with previous and next day arrows; active categories in sort order; save status ("Saving", "Saved", "Not saved").
- Acceptance: E2E on phone viewport: values persist after reload; reflection shows yesterday's goals.

**#13 MVP E2E and smoke test** (S)
- Playwright specs for phone and desktop projects covering the check-in flow.
- `--trace off` by default; trace on for debugging only.

### Stage 3: Category management

**#14 Category list and editor in Settings** (M)
- List with reorder (drag handles, with up and down buttons as fallback); create and edit dialog with name, kind, range or placeholder, reflection link and icon.
- Acceptance: create one of each kind; reorder persists across reload.

**#15 MDI icon picker** (M)
- Searchable grid of icons from bundled `@mdi/font` metadata; no network request.
- Shows the selected icon preview; keyboard and screen-reader support.
- Acceptance: search "sleep" returns `mdi-sleep`; no network request is made.

**#16 Archive, restore and delete flows** (M)
- Archive and restore toggle, with an "Archived" section.
- Delete with confirmation; when values exist, the dialog states how many will be removed.
- Rating range change that would exclude existing values: warning with count; values kept and flagged.
- Acceptance: E2E for archive, restore, and delete with values.

### Stage 3b: Groups and compact yes/no properties (added on request)

**#39 Category groups** (M)
- `category_group` table (migration 2) and `category.group_id`; API `GET/POST /api/groups`, `PATCH/DELETE /api/groups/:id`, `PUT /api/groups/order`; `groupId` on categories.
- Settings: add, rename, reorder and delete groups; group select in the category editor; starter groups Health and Work.
- Acceptance: deleting a group keeps its categories and values; API and e2e tests.

**#40 Compact yes/no toggles and grouped day layout** (M)
- Round icon toggles that cycle not recorded → yes → no; collapsible group cards with "+" and "n of m recorded" when collapsed.
- Acceptance: unit tests for the cycle and the layout order; e2e for toggles, collapsing and adding to a group.

### Stage 4: History, past days and summary

**#17 History list API and view** (M)
- Paginated list of days newest first, each with its non-empty values; filter by date range and category.
- Acceptance: days without values are absent; category filter shows only days with that value.

**#18 Day editor for any date** (S)
- Route `/day/:date` reuses the Today editor; date picker on desktop, calendar sheet on phone.
- Acceptance: a value set on a past date appears in History and on the summary.

**#19 Previous and next day navigation** (S)
- Left and right arrow keys on desktop; swipe on phone optional.
- Acceptance: navigation skips no days and crosses month boundaries.

**#36 Tracking start date and completeness API** (M)
- Setting `tracking_start_date`, defaulting to the earliest recorded value date when first set.
- `GET /api/summary` returns: tracking start, days elapsed up to yesterday (today excluded), filled-in count, missing dates list.
- A day is filled in when any value is recorded for it.
- Acceptance: unit tests with gaps, a start date with no entries, and days before the start date.

**#37 Summary page** (M)
- Shows the start date (editable), counts and the missing days list; each missing day links to `/day/:date`.
- Acceptance: E2E: skip a day, see it listed; fill it in, it disappears from the list.

**#38 Month calendar with property highlight** (L)
- `GET /api/calendar?month=YYYY-MM&categoryId` returns the value for each date of the month for the chosen property.
- Property selector lists active rating and boolean categories only.
- Boolean: green filled circle behind the date number for yes, red for no, none when unrecorded.
- Rating: colour from red (min) to green (max) through one distinct colour per integer step (a colour-blind-safe palette, e.g. a red to blue-green diverging scale), with a legend. Unrecorded days have no colour.
- Previous and next month navigation; days before the tracking start and future days have no highlight.
- Acceptance: unit tests for the colour mapping at min, mid and max and for boolean states; visual check at phone and desktop widths; tapping a day opens its editor.

### Stage 5: Installable PWA

**#20 Manifest and icons** (S)
- Name "Day Rater Diary", short name "Diary"; 192, 512 and maskable 512 PNG icons from an MDI icon on a solid background; theme and background colours.
- Acceptance: manifest validated; install prompt appears on Android Chrome.

**#21 Service worker for installability** (S)
- `vite-plugin-pwa` generates the service worker with the app shell precached. No caching of API data; offline use is not required.
- Acceptance: Lighthouse installability check passes.

**#22 Theme and install UX** (S)
- Light and dark theme following system preference; manual override in Settings.
- Install hint on iOS (Add to Home Screen instructions) shown until installed.
- Acceptance: iOS Safari shows the hint; standalone mode hides it.

### Stage 6: Login and HTTPS

**#23 Single-user authentication** (M)
- On start, if no password hash is stored, hash `DIARY_PASSWORD` into settings with `password_source = 'env'`.
- `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/password` (current password required; invalidates all sessions).
- Session cookie HTTP-only, Secure over HTTPS, SameSite=Strict; no expiry.
- Rate limit on login (e.g. 5 attempts per minute per IP).
- Acceptance: unit tests for hashing, sessions, password change and rate limit; wrong password gives a generic message.

**#24 Route protection** (S)
- Middleware requiring a session on all `/api` routes except auth and health.
- Acceptance: test matrix of routes returns 401 without a session.

**#25 Reverse proxy support for HTTPS over WireGuard** (S)
- HTTPS is the responsibility of the user's own reverse proxy. The app honours `X-Forwarded-*` headers when `TRUST_PROXY` is set, and marks cookies Secure when the request arrived over HTTPS.
- README documents example configurations (Caddy and nginx) and the `docker-compose.proxy.yml` example with Caddy.
- Acceptance: behind a proxy, the cookie is Secure and the PWA installs from the HTTPS address over the VPN.

### Stage 7: Export

**#26 JSON export** (S)
- `GET /api/export.json` returns versioned JSON (`formatVersion`, categories, days, values, settings excluding secrets). Filename includes the date.
- Acceptance: includes archived categories; contains no password hash.

**#27 CSV export** (S)
- `GET /api/export.csv` returns one row per date with a column per category (active and archived). Booleans as `yes`, `no`, empty; text quoted correctly.
- Acceptance: opens cleanly in a spreadsheet; round-trip parse test with commas, quotes and line breaks in text.

**#28 Backup documentation** (S)
- README section: `sqlite3 /data/diary.db ".backup ..."` example and restore steps by file copy; note that exports do not include the password.
- Acceptance: documented commands tested in the container.

### Stage 8: Trends (optional)

**#29 Rating trend chart** (M)
- Line chart per rating category with range selector; gaps shown as breaks, not zeros.
- Acceptance: renders at phone width; gaps verified.

**#30 Period averages** (S)
- Average per rating category for 7, 30 and 365 days, ignoring unrecorded days; `GET /api/stats`.
- Acceptance: unit tests with gaps and single data points.

### Stage 9: Polish and release

**#31 Accessibility audit** (M)
- Run axe on each main view; fix contrast, focus order and labels; check the calendar is readable without colour.
- Acceptance: no serious or critical axe violations.

**#32 Tablet and desktop layout review** (S)
- Two-column Today on tablet where it helps; check at 768 px and 1024 px.

**#33 Performance check** (S)
- Measure NFR-4 on a phone over the VPN; lazy-load Settings and Trends if over budget.

**#34 Release** (S)
- Version tag, Docker image build, release notes, README getting-started section.

## 5. Risks and mitigations

| Risk | Impact | Mitigation |
|------|--------|-----------|
| PWA needs HTTPS for every device except the host | Phone cannot install the app | Stage 6 HTTPS (#25) before install is tested on a phone; answer open question 1 first. |
| iOS PWA limitations (install prompt, storage) | Harder install on iPhone | In-app install hint (#22); data lives on the server, so no data is lost. |
| Native modules in Docker | Build breaks on other architectures (e.g. Raspberry Pi) | No native modules: built-in `node:sqlite` and `node:crypto` scrypt; arm64 build in CI (#3). |
| Losing data through a bad migration | Permanent loss of diary | Transactional migrations (#4); backup docs (#28). |
| Password only in environment variable | Lost or changed variable could lock the user out | Password change in app (#23); password hash stored, so the variable is needed only at first start or after a reset. |
| Sensitive text in logs | Privacy breach | Logger never writes bodies (#1). |
| Scope creep | Delays core use | Stage 8 trends optional; import not planned. |

## 6. Definition of done (per issue)

- Code, unit tests where logic exists, and E2E where UI flows change.
- Works at phone (390 px) and desktop (1440 px) widths.
- No new network calls to third parties; no entry text in logs.
- README updated if setup or usage changes.

## 7. Milestones

| Milestone | Contains | Usable as |
|-----------|----------|-----------|
| M1 MVP | Stages 0 to 2 | Daily check-in on the home network or VPN (no login yet) |
| M2 Complete | Stages 3 to 5 | Daily driver with history, summary and installable PWA |
| M3 Secure | Stages 6 to 7 | Login, HTTPS over VPN, export |
| M4 Insights | Stage 8 | Trends and averages |
| M5 Release | Stage 9 | Versioned Docker release |

## 8. Suggested order of work for the first session

1. Answer the open questions in `docs/REQUIREMENTS.md` section 9 (or accept the defaults), especially the VPN type.
2. Issues #1 to #3 (foundation).
3. Issues #4 to #8 (data layer).
4. Issues #9 to #13 (MVP check-in), then test on the phone over the VPN.

## 9. Open questions

Decided (see `docs/REQUIREMENTS.md` section 9): WireGuard with the user's own reverse
proxy for HTTPS (#25); the env password is only the initial password (#23); any filled-in
field makes a day filled in (#36, #37).

Still open, defaults used: tracking start date behaviour (#36) and the starter categories (#8).
