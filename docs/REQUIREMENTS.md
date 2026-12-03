# Day Rater Diary: Requirements

Status: Draft v0.1. Open questions are listed in section 9. Each assumption made
in the absence of an answer is marked **[ASSUMPTION]** and can be changed.

## 1. Purpose

A self-hosted, single-user daily diary. Each day the user records a set of
ratings (e.g. mental-health day score, sleep score), yes/no facts (e.g. "was sick",
"worked from home") and free text (e.g. goals for tomorrow, reflection on goals).
The user chooses which categories exist. All data stays on the host running the
app. The app is installed as a PWA on a phone and also used in a browser on a
tablet or desktop.

## 2. Scope

### In scope (v1)
- Docker-based deployment on a host the user controls.
- Browser UI that is responsive for phone, tablet and desktop.
- Installable PWA (manifest, icons, service worker, offline app shell).
- User-defined categories of three kinds: rating, boolean, free text.
- Daily entries: one record per calendar date, editable at any time.
- Category management: create, edit, reorder, archive, delete.
- Icons for every category from the Material Design Icons (MDI) set.
- History view for browsing and editing past days.
- Local storage only (SQLite file in a Docker volume).
- Single-user access control.
- Backup and export of all data.

### Out of scope (v1)
- Multiple users, accounts, sharing or multi-device sync conflict handling.
- Cloud services, third-party analytics, external fonts or CDNs.
- Push notifications and reminders. **[ASSUMPTION]**
- Medical advice, diagnosis or automated interpretation of scores.
- Native iOS or Android apps. The PWA is the mobile client.

## 3. Users and key scenarios

The single user (the owner of the host) uses the app:

1. **Evening check-in (phone):** open the PWA from the home screen, see today's
   categories, set the day score with a slider, tick "worked from home",
   type tomorrow's goals. Done in under a minute.
2. **Filling in a missed day (tablet or desktop):** open History, pick last
   Tuesday, fill in the values that were forgotten.
3. **Adding a category:** open Settings, add "Did exercise" as a boolean with
   an MDI icon (`mdi-run`), place it at the top of the list.
4. **Retiring a category:** archive "Was sick" so it no longer appears in daily
   entry but its historical values are kept.
5. **Backing up:** download a full export (JSON) or copy the SQLite file from
   the Docker volume.

## 4. Functional requirements

### 4.1 Categories

| ID | Requirement |
|----|-------------|
| FR-C1 | A category has: name (required, unique among active categories), MDI icon name (required), kind, sort order, archived flag. |
| FR-C2 | Kind is one of `rating`, `boolean`, `text`. |
| FR-C3 | A `rating` category has a minimum and maximum value. **[ASSUMPTION]** integers 1 to 10 by default, configurable per category. |
| FR-C4 | A `boolean` category is stored as yes or no. Not yet answered is distinct from "no" (see FR-E4). |
| FR-C5 | A `text` category holds free-form multi-line text. **[ASSUMPTION]** no length limit beyond 10,000 characters. |
| FR-C6 | The user can create, rename, change icon, reorder (drag or up/down), archive, restore and delete categories. |
| FR-C7 | Archiving hides a category from daily entry and history forms but keeps its stored values. Restoring brings it back unchanged. |
| FR-C8 | Deleting a category that has stored values requires explicit confirmation and removes those values. Deleting an unused category does not need confirmation beyond a single prompt. |
| FR-C9 | Changing a rating's min or max must not silently discard existing values. Values outside the new range are shown with a warning. |
| FR-C10 | The icon picker supports searching the MDI icon set by name and shows a preview. The chosen icon is stored by its MDI name (e.g. `mdi-sleep`). |
| FR-C11 | The app ships with a starter set of categories the user can edit or remove on first run (e.g. Day score, Sleep score, Was sick, Worked from home, Ate healthy, Goals for tomorrow). **[ASSUMPTION]** |

### 4.2 Daily entries

| ID | Requirement |
|----|-------------|
| FR-E1 | There is exactly one entry per calendar date. The date is the user's local date, not UTC. |
| FR-E2 | The Today view shows all active categories for today's date, in sort order. |
| FR-E3 | Changing a value saves it without a separate save action. Saves are debounced for text fields. A visible saved or error indicator is shown. |
| FR-E4 | Each category value for a date is one of: not recorded, or a value. For booleans, "not recorded" and "no" are different. Clearing a value returns it to "not recorded". |
| FR-E5 | Any past or future date can be opened and edited. |
| FR-E6 | Days with no values at all are not shown as entries in History. |
| FR-E7 | Free-text fields support a multi-line input and keep line breaks. |

### 4.3 History and trends

| ID | Requirement |
|----|-------------|
| FR-H1 | History lists days in reverse chronological order with each day's values. |
| FR-H2 | The user can open any day from History and edit it (same editor as Today). |
| FR-H3 | History can be filtered by date range and by category. |
| FR-H4 | A calendar or compact month view shows which days have entries and the day score. **[ASSUMPTION]** nice to have, Stage 8. |
| FR-H5 | Rating categories can be plotted over time (line chart with a date range). **[ASSUMPTION]** Stage 8, after core stages. |
| FR-H6 | Averages per rating category over a selected period are shown. Stage 8. |

### 4.4 Access and security

| ID | Requirement |
|----|-------------|
| FR-A1 | The app requires a single-user login with a password set during setup or via an environment variable. **[ASSUMPTION]** |
| FR-A2 | Sessions expire after a configurable period, default 30 days, and can be revoked by changing the password. |
| FR-A3 | The password is stored only as a salted hash (e.g. argon2id or scrypt). |
| FR-A4 | All API calls except login and the app shell require a valid session. |

### 4.5 Data management

| ID | Requirement |
|----|-------------|
| FR-D1 | All data is stored in one SQLite database file inside a Docker volume. |
| FR-D2 | The app can export all categories and entries as a single JSON file. |
| FR-D3 | The app can import a JSON export produced by the same app version (merge or replace, user chooses). **[ASSUMPTION]** may be deferred to Stage 7. |
| FR-D4 | Database schema changes are applied through versioned migrations on start-up. |
| FR-D5 | The app works with no internet connection once loaded, except for reading the list of MDI icons, which is bundled with the app. |

### 4.6 Installation and presentation

| ID | Requirement |
|----|-------------|
| FR-P1 | The app has a valid web app manifest with name, short name, icons (192, 512 and maskable), theme colour and standalone display. |
| FR-P2 | The app is installable from Chrome or Edge on Android and from Safari on iOS (Add to Home Screen). |
| FR-P3 | The service worker caches the app shell so it opens offline and shows the last-known data with a clear "offline" banner. Writes while offline are a v1 non-goal. **[ASSUMPTION]** |
| FR-P4 | The UI supports light and dark themes, following the system setting by default. |
| FR-P5 | Layout adapts to three breakpoints: phone (navigation at bottom, single column), tablet (navigation rail, two-column where useful), desktop (navigation rail, content width capped). |
| FR-P6 | Touch targets are at least 44 by 44 CSS pixels. |

## 5. Non-functional requirements

| ID | Requirement |
|----|-------------|
| NFR-1 | **Privacy:** no outbound network calls from the app at run time, no analytics, no third-party scripts, fonts or images. MDI icons are bundled. |
| NFR-2 | **Deployment:** runs with `docker compose up`. A single container for app and API. Configuration through environment variables. |
| NFR-3 | **Storage footprint:** a database with 10 years of daily entries and 50 categories stays under 50 MB. |
| NFR-4 | **Performance:** Today view interactive within 1 second on a mid-range phone over LAN. Saving a value acknowledged within 300 ms on LAN. |
| NFR-5 | **Accessibility:** WCAG 2.1 AA contrast, all controls keyboard and screen-reader accessible, labelled icons. |
| NFR-6 | **Browser support:** current versions of Chrome, Edge, Firefox, Safari (desktop and iOS). |
| NFR-7 | **Maintainability:** typed code (TypeScript), automated unit tests for the API and data layer, end-to-end tests for the core check-in flow. |
| NFR-8 | **Backups:** the database is a single file, so a consistent copy can be taken with SQLite's online backup, documented in the README. |
| NFR-9 | **Transport security:** the app must be served over HTTPS when reached from another device, because PWA install and service workers require a secure context. Plain HTTP is accepted only on localhost. |

## 6. Constraints and decisions

- Single user, single process, single SQLite file. No horizontal scaling. **[ASSUMPTION]**
- Data is never transmitted to any party other than the user's own devices
  accessing the host.
- MDI icon names are stored as strings so the icon set can be upgraded later
  without a data migration.
- Mental-health data is sensitive: logs must not contain entry text, and error
  reports must not leave the host.

## 7. Proposed technology (to confirm)

| Area | Proposal | Reason |
|------|----------|--------|
| Language | TypeScript on Node.js 22 LTS | One language for front and back end. |
| Backend | Fastify | Small, fast, schema validation. |
| Database | SQLite via `better-sqlite3`, migrations in SQL files | Single local file, simple backup. |
| Frontend | React, Vite, React Router | Common, well-supported PWA tooling. |
| UI | Component library with responsive layout (e.g. Mantine or MUI), MDI icons via `@mdi/font` (self-hosted) | Ready touch-friendly inputs. |
| PWA | `vite-plugin-pwa` (Workbox) | Standard manifest and service worker generation. |
| Auth | Password hash with `argon2`, session cookie (HTTP-only, SameSite=Strict) | Simple, single user. |
| Tests | Vitest (unit), Playwright (end-to-end, phone and desktop viewports) | Matches the stack. |
| Packaging | Multi-stage Dockerfile, `docker-compose.yml` with a named volume | Matches NFR-2. |

## 8. Data model (draft)

```
category(
  id            INTEGER PRIMARY KEY,
  name          TEXT NOT NULL,
  icon          TEXT NOT NULL,           -- e.g. 'mdi-sleep'
  kind          TEXT NOT NULL CHECK (kind IN ('rating','boolean','text')),
  min_value     INTEGER,                 -- rating only
  max_value     INTEGER,                 -- rating only
  sort_order    INTEGER NOT NULL,
  archived_at   TEXT,                    -- NULL when active
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
)

day(
  date          TEXT PRIMARY KEY,        -- 'YYYY-MM-DD' local date
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
)

entry_value(
  date          TEXT NOT NULL REFERENCES day(date) ON DELETE CASCADE,
  category_id   INTEGER NOT NULL REFERENCES category(id) ON DELETE CASCADE,
  num_value     INTEGER,                 -- rating
  bool_value    INTEGER,                 -- boolean: 0 or 1; no row = not recorded
  text_value    TEXT,                    -- text
  updated_at    TEXT NOT NULL,
  PRIMARY KEY (date, category_id)
)

settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)   -- timezone, session length, etc.
schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)
```

A boolean "not recorded" is the absence of a row. A row with `bool_value = 0` is "no".

## 9. Open questions

These affect the plan. The plan assumes the defaults shown in brackets.

1. **Where will the app be reached from?** Only at home on the local network, or also
   from outside (e.g. via Tailscale, WireGuard, or a reverse proxy such as Caddy)?
   [Assumed: reachable from phone on LAN and away from home via a reverse proxy with
   HTTPS.] This decides how HTTPS is provided, which is required for PWA install.
2. **Do you want a login?** [Assumed: yes, single password.]
3. **Rating scale:** integers 1 to 10 as default, or a different range or half steps
   (e.g. 0 to 10 in 0.5 steps)? [Assumed: integers 1 to 10, min and max configurable.]
4. **Goals and reflection:** should tomorrow's goals and the reflection on them be
   linked explicitly (the reflection is shown next to the goals it refers to), or are
   they just two text categories on their own dates? [Assumed: separate text categories,
   no explicit link in v1.]
5. **Offline writes:** is it acceptable that entries cannot be saved while the server is
   unreachable? [Assumed: yes in v1. Offline queueing is a later stage.]
6. **Stack:** any preference, or are the proposals in section 7 acceptable?
   [Assumed: acceptable.]
7. **Import and export:** is export needed in v1, and is import needed at all?
   [Assumed: export in v1, import in Stage 7.]
8. **Charts and averages:** needed in v1 or after the core app works?
   [Assumed: after the core app, Stage 8.]
9. **Reminders:** would a daily reminder notification be wanted later? [Assumed: no.]
10. **Timezone:** fixed timezone in settings, or taken from the device? [Assumed: a
    timezone setting, default from the server's `TZ` environment variable.]
11. **Starter categories:** do the example categories in FR-C11 match what you want to
    start with?
12. **Deleting history:** should deleting a category ever be allowed, or should archive
    be the only option? [Assumed: both, delete asks for confirmation.]
