# Day Rater Diary: Requirements

Status: v0.4 (adds groups and compact yes/no properties). Answers from the owner are incorporated. Decisions and remaining
open questions are in section 9. Defaults chosen without an answer are marked
**[ASSUMPTION]**.

## 1. Purpose

A self-hosted, single-user daily diary. Each day the user records a set of
ratings (e.g. mental-health day score, sleep score), yes/no facts (e.g. "was sick",
"worked from home") and free text (e.g. goals for tomorrow, reflection on those
goals). The user chooses which categories exist. All data stays on the host the
app runs on. The app is installed as a PWA on a phone and also used in a browser
on a tablet or desktop.

## 2. Scope

### In scope (v1)
- Docker-based deployment on a host the user controls.
- Access from the home network or through a VPN to the home network.
- Browser UI that is responsive for phone, tablet and desktop.
- Installable PWA (manifest, icons, service worker).
- User-defined categories of three kinds: rating, boolean, free text.
- Daily entries: one record per calendar date, editable at any time, including past days.
- Linked reflection text fields (see FR-C5 and FR-E8).
- Category management: create, edit, reorder, archive, delete.
- Icons for every category from the Material Design Icons (MDI) set.
- History view for browsing and editing past days.
- Summary page: which days are filled in, and a month calendar highlighting days by a chosen property.
- Export of all data as JSON and CSV, and import (restore) of the JSON export.
- Automatic, scheduled backups of the database.
- Local storage only (SQLite file in a Docker volume).
- Single-user access control with a password supplied through an environment variable.

### Out of scope (v1)
- Multiple users, accounts, sharing or multi-device sync conflict handling.
- Import from other apps (CSV, Daylio). Only the app's own JSON export can be imported.
- Cloud services, third-party analytics, external fonts or CDNs.
- Push notifications and reminders. **[ASSUMPTION]**
- Offline use. The server is always reachable, so offline data handling is not needed.
- Medical advice, diagnosis or automated interpretation of scores.
- Native iOS or Android apps. The PWA is the mobile client.
- Summary highlighting for free-text fields.

## 3. Users and key scenarios

The single user (the owner of the host) uses the app:

1. **Evening check-in (phone):** open the PWA from the home screen, see today's
   categories, set the day score with a slider, tick "worked from home", type
   tomorrow's goals. Done in under a minute.
2. **Next morning (phone):** the reflection field for today shows yesterday's goals
   above the input, so the user can reflect on them.
3. **Filling in a missed day (tablet or desktop):** open the summary page, see the
   gap, open that day, fill in the values that were forgotten.
4. **Seeing patterns:** on the month calendar, choose "Was sick" and see red and green
   circles on each date, or choose "Day score" and see each day coloured from red (low)
   to green (high).
5. **Adding a category:** open Settings, add "Did exercise" as a boolean with an MDI
   icon (`mdi-run`), place it at the top of the list.
6. **Retiring a category:** archive "Was sick" so it no longer appears in daily
   entry, but its historical values are kept.
7. **Exporting:** download a full JSON export, or a CSV for a spreadsheet.

## 4. Functional requirements

### 4.1 Categories

| ID | Requirement |
|----|-------------|
| FR-C1 | A category has: name (required, unique among active categories), MDI icon name (required), kind, sort order, archived flag. |
| FR-C2 | Kind is one of `rating`, `boolean`, `text`, `tags`. |
| FR-C3 | A `rating` category has a minimum and a maximum whole number. Default 1 to 10 with integer steps. Min and max are configurable per category. It is entered with a row of buttons (default) or a slider showing the numbers of its scale, chosen per category; ranges of more than 11 values always use a slider. An empty slider reads "Not set". |
| FR-C4 | A `boolean` category is "no" unless the user marks it yes. On a day with any recorded value, a yes/no property without a value counts as no; a day with nothing recorded stays "not recorded". (Older data may hold an explicit "no", which means the same.) |
| FR-C5 | A `text` category holds multi-line text and has: a header title (the category name), example text shown as the placeholder inside the empty field, and optionally a link to another text category (see FR-C12). **[ASSUMPTION]** no length limit beyond 10,000 characters. |
| FR-C14 | A `tags` category (tag list, e.g. *Emotions* or *Activities*) has an ordered list of options to choose from. Each option has a name (unique among the category's active options, at most 40 characters, no `;`) and an optional MDI icon and colour (one of a fixed palette). Options can be added, renamed, reordered and archived in the category editor without changing stored values. Archived options are hidden on the day page, except on days that already have them, and stay in history and exports. An option chosen on any day cannot be removed, only archived; unused options can be removed. |
| FR-C6 | The user can create, rename, change icon, reorder (drag or up/down), archive, restore and delete categories. |
| FR-C7 | Archiving hides a category from daily entry, history and summary, but keeps its stored values. Restoring brings it back unchanged. |
| FR-C8 | Deleting a category that has stored values requires explicit confirmation and removes those values. |
| FR-C9 | Changing a rating's min or max must not silently discard existing values. Values outside the new range are shown with a warning. |
| FR-C10 | The icon picker supports searching the MDI icon set by name and shows a preview. The chosen icon is stored by its MDI name (e.g. `mdi-sleep`). |
| FR-C11 | The app ships with starter categories the user can edit or remove on first run (e.g. Day score, Sleep score, Was sick, Worked from home, Ate healthy, Goals for tomorrow, Reflection). **[ASSUMPTION]** |
| FR-C13 | The user can create, rename, reorder and delete **groups** (e.g. Work, Health, Sleep). Any category can be placed in at most one group. Deleting a group ungroups its categories; no values are lost. Settings shows groups and their categories as one tree (group rows tinted, categories nested below with tree lines); ungrouped categories sit on the top level next to the groups and are reordered among them, grouped categories within their group. |
| FR-C12 | A text category may reflect on another text category. The reflecting category's header reads `Reflection <title>`, where `<title>` is the name of the linked category. The linked category must be a text category; a category cannot link to itself. |

### 4.2 Daily entries

| ID | Requirement |
|----|-------------|
| FR-E1 | There is exactly one entry per calendar date. The date is the user's local date, not UTC. |
| FR-E2 | The Today view shows all active categories for today's date, in sort order. |
| FR-E3 | Changing a value saves it without a separate save action. Text fields save after a short pause and on leaving the field. A visible saved or error indicator is shown. |
| FR-E4 | Each category value for a date is one of: not recorded, or a value. Clearing a value returns it to "not recorded"; for booleans that means "no" (FR-C4). |
| FR-E5 | Any past or future date can be opened and filled in or edited after the fact. |
| FR-E6 | Days with no values at all are not shown as entries in History. |
| FR-E7 | Free-text fields support multi-line input and keep line breaks. |
| FR-E9 | Yes/no properties are shown compactly as round icon buttons with the name underneath, several per row. They show "no" (plain outline) until tapped; a tap marks yes (filled green, check badge) and the next tap sets it back to no. |
| FR-E10 | The day editor shows groups and ungrouped categories in one order set by the user in Settings (groups can sit between ungrouped categories). Each group is a collapsible card (with a "+" to add a category to that group); ungrouped yes/no properties next to each other share one compact card. Collapsed groups are remembered per device and show a summary such as "2 yes · 1 of 2 filled". On wide screens the editor has two columns: each category and each group is half or full width (set per category and per group; text fields default to full width, everything else to half). A full-width group lays its own categories out in two columns the same way. |
| FR-E11 | A tag list is shown as chips that toggle on and off (several per day); a *New tag* chip adds an option inline and chooses it. The chosen set is stored as a set of option ids; choosing none is "not recorded". A required tag list is missing until at least one tag is chosen. Tag lists work in groups and with half or full width like other fields. |
| FR-E8 | For a reflecting text category (FR-C12), the field shows the linked category's value for the previous day as read-only text above the input, labelled with that date. If nothing was recorded, it shows "Nothing recorded for <date>". |

### 4.3 History

| ID | Requirement |
|----|-------------|
| FR-H1 | History lists days in reverse chronological order with each day's values. Tag lists show the chosen tags as chips. |
| FR-H2 | The user can open any day from History and edit it (same editor as Today). |
| FR-H3 | History can be filtered by date range and by category. |
| FR-H4 | Rating categories can be plotted over time (line chart with a date range). Stage 8. |
| FR-H5 | Averages per rating category over a selected period are shown. Stage 8. |
| FR-H6 | History has a search box that finds text entries (any text category of an active category) containing all the words typed, ignoring case and accents ("cafe" finds "Café"). Words match as prefixes ("walk" finds "walking"); text in double quotes matches as a phrase. The History date range and category filters also apply. |
| FR-H7 | Search results are listed newest first with date, category and a short snippet with the matching words highlighted; tapping a result opens that day. Results come in pages ("Load more results"); with no match the page says so. The query is kept in the address (`/history?q=`), so it is still there after going back from a day. |
| FR-H8 | The Trends page shows a section per active yes/no property with, for the selected period, the number of yes days and their share of the recorded days (days with any value; a property without a value counts as no on them, FR-C4). A bar chart shows the yes days per calendar week (Monday to Sunday) for periods up to 92 days, else per calendar month, over the recorded days of that week or month, with a table view of the counts. |
| FR-H9 | Trends shows, per active rating category, the average for each weekday (Monday to Sunday) over the selected range as a bar chart, with the highest and lowest weekday named. Days without a value are left out, not counted as zero. |
| FR-H10 | A report page (Trends → *Reports*, `/reports`) summarises one week (Monday to Sunday), month or year: days filled in out of the days so far, and for each active rating its average, number of days, highest and lowest value with their dates. |
| FR-H11 | The report lists, for each active yes/no property, the number of days marked yes out of the days filled in, and names the best and worst day: the day with the highest and lowest mean of its ratings, each scaled to its category's own range (the earliest day wins a tie). Both link to the day's editor. |
| FR-H12 | The report moves to the previous or next period (not past the current one), can jump back to the current period, and keeps the selected period in the URL. |
| FR-H13 | An **Insights** section on the Trends page has its own period: last 30 days, 90 days, 1 year or all time (default 90 days). Only days with anything recorded count; a yes/no property is "no" on those days unless marked yes (FR-C4). |
| FR-H14 | For every active rating × yes/no property it shows the average rating on yes days and on no days, the difference and the number of days in each group. The largest positive and negative differences (up to 5 each, ranked by difference relative to the rating's scale) are listed in plain language, e.g. "Sleep score averages 1.4 higher on days with "Did exercise"". |
| FR-H15 | For every pair of active ratings it shows the Pearson correlation over days with both values, phrased as "tend to go up and down together" or "tend to move in opposite directions" (up to 5 pairs; below 0.1 is not listed). |
| FR-H16 | Pairs with fewer than 5 days in either group (rating pairs: fewer than 5 days with both) are not listed as findings; they are counted and can be opened as "uncertain". A note states that going together does not mean one causes the other and that this is no medical interpretation (see Out of scope). |

### 4.4 Summary

| ID | Requirement |
|----|-------------|
| FR-S1 | A summary page shows whether every day since the tracking start date has been filled in. |
| FR-S2 | A day is **filled in** when at least one value of any kind is recorded for it. Not every category needs a value every day. |
| FR-S3 | The tracking start date is a setting, defaulting to the date of the first recorded value. Days before it are not counted as missing. Today and future days are not counted as missing. |
| FR-S4 | The summary lists the missing days (count and dates), each linking to that day's editor. |
| FR-S5 | A month calendar shows each day of the selected month. The user selects one property (a rating or boolean category, or one tag of a tag list) to highlight by. Text categories cannot be selected. A tag is highlighted like a boolean: yes when chosen, no on any other recorded day. |
| FR-S6 | For a **boolean** property: a green circle behind the date number for yes, a red circle for no (any recorded day where it is not yes), and no circle for days with nothing recorded. |
| FR-S7 | For a **rating** property: the date is coloured on a scale from red (minimum) to green (maximum), one distinct colour per integer step. Days not recorded have no colour. A legend shows the scale. |
| FR-S8 | The calendar can move between months. Days before the tracking start date and future days are shown without highlight. |
| FR-S9 | Tapping a day opens its editor. |
| FR-S10 | A Month/Year switch next to the calendar shows a **Year in Pixels** view: one small square per day of the selected year, with months as columns and days of the month as rows. It shares the property picker, colours (FR-S6, FR-S7, filled/missing) and legend with the month calendar. |
| FR-S11 | The year view can move between years. Days before the tracking start date and future days are shown without colour; tapping a square opens that day's editor. Each square has an accessible label with its date and value. It fits a phone screen and works in light and dark theme. |

### Printable report

| ID | Requirement |
|----|-------------|
| FR-R1 | A report page (Settings → Your data, or Trends → *Printable report*) shows a chosen period (30 days, 3 months, 1 year or custom dates, at most about ten years) and lets the user choose which rating and yes/no categories to include. The choices are kept in the page address. |
| FR-R2 | The report lists the period, the days with entries, per rating category the average, lowest and highest value, the number of days recorded and a line chart, and per yes/no property the yes and no days (no unless marked yes, counted over the days with entries) and the yes share. |
| FR-R3 | Text entries are left out by default; the user can include them, per text category. They are listed per day, oldest first. |
| FR-R4 | *Print / save as PDF* uses the browser's print dialog, so no PDF library is needed. The print layout shows only the report (no navigation or controls), black on white in either theme, fits A4 and Letter, keeps charts and table rows whole and starts the text entries on a new page. |
| FR-R5 | The report shows only the recorded data; it contains no interpretation or advice. |

### Goals

| ID | Requirement |
|----|-------------|
| FR-G1 | The user can create, edit, archive, restore and delete **goals** in Settings. A goal has a yes/no or rating category, a condition (yes for a yes/no property; rating at least or at most a value on its scale), a period (day, week or month), a target number of days per period (always 1 for a day) and an active flag (archived goals are kept but not tracked). Text categories cannot have goals. Deleting a category deletes its goals. |
| FR-G2 | A day counts towards a goal when the condition holds for its recorded value (yes/no: marked yes). Weeks run from Monday to Sunday; months are calendar months. A period is met when at least the target number of its days count. |
| FR-G3 | The day page shows the progress of each active goal in the period holding that day (e.g. "Exercise 2/3 this week"), updated as values are entered. Goals of archived categories are not shown. |
| FR-G4 | The summary page shows an overview of active goals with this period's progress, the current streak (met periods in a row up to today; the period in progress counts once met and does not break the streak while not yet met) and the longest streak. |
| FR-G5 | Progress and streaks are calculated on the server. "Today" is the date in the app's time zone (the one reminders use). |

### 4.5 Access and security

| ID | Requirement |
|----|-------------|
| FR-A1 | The app requires a single-user login. The initial password is taken from the environment variable `DIARY_PASSWORD`. It is used as the password until the user changes it in the app. |
| FR-A2 | The login does not expire. The session stays valid on the device until the user logs out or the password is changed. |
| FR-A3 | The password is stored only as a salted hash (scrypt from Node's built-in crypto, so the image needs no native modules). The environment variable is not stored in plain text in the database. |
| FR-A4 | All API calls except login and the app shell require a valid session. |
| FR-A5 | The user can change the password in the app. Changing it invalidates all existing sessions. |
| FR-A6 | When `DIARY_PASSWORD` is not set, the app starts with the default password `changeme`. After logging in with it, the user must choose a new password before any data is shown or changed. |

### 4.6 Data management

| ID | Requirement |
|----|-------------|
| FR-D1 | All data is stored in one SQLite database file inside a Docker volume. |
| FR-D2 | The app exports all categories (with tag list options), goals and entries as a single JSON file, versioned, that can be imported again (FR-D5). Format version 2 added tag lists and goals. |
| FR-D3 | The app exports daily entries as a CSV file: one row per date, one column per active or archived category. Boolean columns use `yes` or `no` (no unless marked yes). Tag list columns hold the chosen option names in option order, separated by `; `. |
| FR-D4 | Database schema changes are applied through versioned migrations on start-up. |
| FR-D5 | Settings → Import and backups imports a JSON export. The file is validated first (format, version, consistent ids, names, links and values) and a preview shows the number of categories (archived ones), groups, days and values, the date range, and what a merge would add. Nothing changes until the user confirms. |
| FR-D6 | Import has two modes. *Replace everything* (with a warning and a confirmation) replaces all categories, groups, tag options, goals, days and the tracking start date with the file's, keeping ids, order, groups, kinds, ranges, rating style, width, required, archived state and text links, so export → import → export gives the same data; password, sessions, reminders and devices stay, and a backup is made first. *Merge* matches groups by name and categories by name and kind, adds the missing ones (renamed "Name (imported)" when an active category of another kind has the name) and adds values for empty fields; where a recorded value differs, the user chooses to keep the existing value or take the imported one. An import runs in one transaction: nothing changes if it fails. |
| FR-D7 | The app reads format versions 1 and 2 (2 adds tag lists and goals; in a merge, tags are matched by name and a goal is added unless the same one exists). Exports of format version 1 made by older app versions (without groups, rating style, width or required) are converted with the defaults, and the preview says so. Files that are not an export, or have an unknown or newer format version, are rejected with a message saying why. |
| FR-D8 | The app backs up the database automatically with SQLite's `VACUUM INTO` into `<data>/backups/diary-<UTC date and time>.db`: daily by default, weekly or off (setting), keeping the newest N backups (setting, default 14; backups made with `npm run backup` count too). Settings shows the last backup time, a *Back up now* button and the backups for download. |

### Reminders

| ID | Requirement |
|----|-------------|
| FR-N1 | The user can set any number of daily reminders, each with a time (HH:MM) and a frequency: every day, weekdays, weekend, or chosen weekdays. |
| FR-N2 | A reminder can be limited to days that are not complete, can carry its own message, and can be switched off without deleting it. A day is complete when every required rating, text and tag list category has a value (a tag list: at least one tag); yes/no properties cannot be missing (FR-C4), so they are not required. With no required categories, a day is complete when anything is recorded. |
| FR-N6 | Categories can be marked **required**. While required categories have no value for today, reminders sent to every registered device name them ("Still to fill in: …"), and the day editor marks required fields and lists the missing ones. Archived categories never count. |
| FR-N7 | A reminder message can show diary values of the day or the day before through Jinja-like tags, and each reminder has a setting to include the previous day's goals. A broken template cannot be saved. |
| FR-N3 | Reminders arrive as push notifications on every device the user turned them on for, also when the app is closed. Tapping one opens the app. |
| FR-N4 | Reminder times follow the user's time zone. Each reminder is sent at most once a day; one missed during a restart is sent up to 15 minutes late. |
| FR-N5 | Expired device subscriptions are removed automatically; the user can remove devices and send a test notification. |

### 4.7 Installation and presentation

| ID | Requirement |
|----|-------------|
| FR-P1 | The app has a valid web app manifest with name, short name, icons (192, 512 and maskable), theme colour and standalone display. |
| FR-P2 | The app is installable from Chrome or Edge on Android and from Safari on iOS (Add to Home Screen). |
| FR-P3 | The service worker exists to make the app installable. Offline data is not required. |
| FR-P4 | The UI supports light and dark themes, following the system setting by default. |
| FR-P5 | Layout adapts to three breakpoints: phone (navigation at bottom, single column), tablet (navigation rail, two-column where useful), desktop (navigation rail, content width capped). Phones are detected (browser mobile hint, user agent, or a small touch screen) and always get the phone layout, scaled to about a phone's width (at least 110%), whatever width they report. Each device can override the layout (automatic, phone, standard) and the size (automatic, 100–150%) in Settings; the choice is stored in that browser. |
| FR-P6 | Touch targets are at least 44 by 44 CSS pixels. |

## 5. Non-functional requirements

| ID | Requirement |
|----|-------------|
| NFR-1 | **Privacy:** no outbound network calls from the app at run time, no analytics, no third-party scripts, fonts or images. MDI icons are bundled. |
| NFR-2 | **Deployment:** runs with `docker compose up`. A single container for app and API. Configuration through environment variables. |
| NFR-3 | **Storage footprint:** a database with 10 years of daily entries and 50 categories stays under 50 MB. |
| NFR-4 | **Performance:** Today view interactive within 1 second on a mid-range phone over the home network or VPN. Saving a value acknowledged within 300 ms. |
| NFR-5 | **Accessibility:** WCAG 2.1 AA contrast, all controls keyboard and screen-reader accessible. Colour in the summary calendar is never the only signal: the date number and a legend are always shown. |
| NFR-6 | **Browser support:** current versions of Chrome, Edge, Firefox, Safari (desktop and iOS). |
| NFR-7 | **Maintainability:** typed code (TypeScript), automated unit tests for the API and data layer, end-to-end tests for the core flows. |
| NFR-8 | **Backups:** the database is a single file, so a consistent copy can be taken with SQLite's online backup. The app makes one automatically (FR-D8); restoring is documented in the README. |
| NFR-9 | **Transport security:** the app is served over HTTPS to every device other than the host itself, because PWA install requires a secure context. HTTPS is terminated by the user's reverse proxy; the app container serves HTTP on the internal network only. |

## 6. Constraints and decisions

- Single user, single process, single SQLite file. No horizontal scaling. **[ASSUMPTION]**
- Data is never sent to any party other than the user's own devices reaching the host.
- MDI icon names are stored as strings so the icon set can be upgraded later without a data migration.
- Mental-health data is sensitive: logs must not contain entry text, and error reports must not leave the host.
- The app is always reachable by the user (home network or VPN). No mitigation for downtime is required.

## 7. Proposed technology (to confirm)

| Area | Proposal | Reason |
|------|----------|--------|
| Language | TypeScript on Node.js 22 LTS | One language for front and back end. |
| Backend | Fastify | Small, fast, schema validation. |
| Database | SQLite via `better-sqlite3`, migrations in SQL files | Single local file, simple backup. |
| Frontend | React, Vite, React Router | Common, well-supported PWA tooling. |
| UI | Component library with responsive layout (e.g. Mantine or MUI), MDI icons via `@mdi/font` (self-hosted) | Touch-friendly inputs. |
| PWA | `vite-plugin-pwa` (Workbox) | Standard manifest and service worker generation. |
| Auth | Password hash with scrypt (`node:crypto`), long-lived session cookie (HTTP-only, SameSite=Strict, Secure over HTTPS) | Simple, single user. |
| Tests | Vitest (unit), Playwright (end-to-end, phone and desktop viewports) | Matches the stack. |
| Packaging | Multi-stage Dockerfile, `docker-compose.yml` with a named volume | Matches NFR-2. |

## 8. Data model (draft)

```
category(
  id                    INTEGER PRIMARY KEY,
  name                  TEXT NOT NULL,
  icon                  TEXT NOT NULL,      -- e.g. 'mdi-sleep'
  kind                  TEXT NOT NULL CHECK (kind IN ('rating','boolean','text','tags')),
  min_value             INTEGER,            -- rating only, default 1
  max_value             INTEGER,            -- rating only, default 10
  placeholder           TEXT,               -- text only: example text in empty field
  reflects_category_id  INTEGER REFERENCES category(id),  -- text only, FR-C12
  group_id              INTEGER REFERENCES category_group(id) ON DELETE SET NULL,  -- FR-C13
  sort_order            INTEGER NOT NULL,
  archived_at           TEXT,               -- NULL when active
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  CHECK (reflects_category_id IS NULL OR reflects_category_id <> id)
)

category_group(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE (case-insensitive),
  sort_order INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
)

day(
  date          TEXT PRIMARY KEY,           -- 'YYYY-MM-DD' local date
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
)

entry_value(
  date          TEXT NOT NULL REFERENCES day(date) ON DELETE CASCADE,
  category_id   INTEGER NOT NULL REFERENCES category(id) ON DELETE CASCADE,
  num_value     INTEGER,                    -- rating
  bool_value    INTEGER,                    -- boolean: 0 or 1; no row = not recorded
  text_value    TEXT,                       -- text
  tags_value    TEXT,                       -- tags: JSON array of tag_option ids, sorted
  updated_at    TEXT NOT NULL,
  PRIMARY KEY (date, category_id)
)

goal(
  id INTEGER PRIMARY KEY,
  category_id  INTEGER NOT NULL REFERENCES category(id) ON DELETE CASCADE,
  condition    TEXT NOT NULL,   -- 'yes' | 'atLeast' | 'atMost'
  threshold    INTEGER,         -- rating goals only
  target_count INTEGER NOT NULL,
  period       TEXT NOT NULL,   -- 'day' | 'week' | 'month'
  active       INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
)  -- FR-G1
tag_option(                                 -- FR-C14
  id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES category(id) ON DELETE CASCADE,
  name TEXT NOT NULL, icon TEXT, color TEXT, sort_order INTEGER NOT NULL,
  archived_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
)

settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)
  -- keys: timezone, tracking_start_date, password_hash, password_source ('env' | 'app')
schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)
entry_search  -- FTS5 index (unicode61, diacritics removed) of every text_value
              -- with its date and category_id; kept in sync by triggers on entry_value
```

A boolean without a row is "no" on any day that has other values (FR-C4). The app now clears a boolean instead of storing `bool_value = 0`; such older rows also mean "no".

## 9. Decisions and open questions

### Decided
1. **VPN and HTTPS:** the user reaches home through a WireGuard VPN. HTTPS is handled by a
   reverse proxy that the user runs in front of the app. The app itself serves plain HTTP
   inside the trusted network and trusts the proxy's forwarded headers (`TRUST_PROXY`).
2. **Password change in the app:** after the first change in the app, `DIARY_PASSWORD` is
   no longer used; the stored hash is what counts.
3. **"Filled in" definition:** a day is filled in when any field has a value. Not every
   category needs a value every day.

### Still open (defaults used)
4. **Tracking start date.** Defaults to the first recorded value and is editable in
   Settings.
5. **Starter categories.** The examples in FR-C11 are seeded, with "Reflection" linked to
   "Goals for tomorrow". They can be edited or deleted.
