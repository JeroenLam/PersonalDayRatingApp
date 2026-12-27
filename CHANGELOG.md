# Changelog

## Unreleased

- Yesterday's goals in your morning reminder. Each reminder has a setting
  *Include “Goals for tomorrow” from the day before*. Reminder messages are
  now templates that can show any category, e.g.
  `{{ yesterday.Sleep score | default("-") }}`; *Insert a field* writes the
  tag for you. Messages can be up to 500 characters and span several lines.
- Search your notes. History has a search box that finds goals, reflections
  and any other text entries containing the words you type, ignoring case and
  accents (*cafe* finds *Café*); words also match longer words (*walk* finds
  *walking*) and `"quoted words"` match as a phrase. Results show the date,
  category and a snippet with the matches highlighted; tap one to open the day.
  The date and category filters also apply. Existing notes are indexed
  automatically on the first start after updating. API: `GET /api/search`.
- Statistics for yes/no properties on the Trends page. Under *Yes/no
  properties* each active property gets a card showing how often it was yes
  in the chosen period, e.g. "40% Yes on 12 of 30 days", with a small bar
  chart of the yes days per week (periods up to about three months) or per
  month (longer periods). Only days with something recorded count; on those a
  property you did not mark yes counts as no. Tap *Show counts as a table* for
  the numbers. API: `GET /api/stats/booleans?from=&to=`.
- Averages by weekday and period reports. Trends now shows, below the charts,
  a bar chart per rating with its average for each weekday in the selected
  range (e.g. "Highest on Saturday (7.2), lowest on Monday (5.1)"). The new
  *Reports* button on Trends opens a week, month or year report: days filled
  in, each rating's average with its highest and lowest day, how many days
  each yes/no property was yes, and the best and worst day, each linking to
  that day. Switch between Week, Month and Year and use the arrows to go to
  the previous or next period.
- New **Insights** section on the Trends page: see which yes/no properties and
  ratings go together, e.g. "Sleep score averages 1.4 higher on days with
  "Did exercise"". Choose 30 days, 90 days, 1 year or all time; it lists the
  biggest higher and lower differences (with the averages and number of days
  on each side) and which ratings tend to move together. Pairs with fewer than
  5 days on either side are left out and can be opened as "uncertain". A note
  reminds you that going together does not mean one causes the other. API:
  `GET /api/insights`.

- Year in Pixels. On the Summary page, switch the calendar from *Month* to
  *Year* to see the whole year at once: one small square per day (months
  across, days down), coloured by the property chosen under *Highlight* with
  the same colours and legend as the month calendar. Use the arrows to move
  between years and tap a square to open that day. Days before you started
  tracking and days still to come stay blank.
- Printable report. Settings → Your data → *Printable report* (or the link at
  the bottom of Trends) builds a clean report of a period you choose (30 days,
  3 months, 1 year or custom dates) to share with a doctor or therapist. Tick
  the categories to include; it shows per rating the average, lowest and
  highest value with a chart, and per yes/no property the yes and no days.
  Text entries are left out unless you tick *Include text entries* (per text
  category). *Print / save as PDF* opens the browser's print dialog: the
  printout has no menus or buttons, is black on white also in dark mode and
  fits A4 and Letter. It shows only your data, no interpretation. API:
  `GET /api/print-report`.
- Goals and streaks. Settings → *Goals* sets targets for yes/no properties
  and ratings, such as "Did exercise on 3 days a week", "Ate healthy every
  day" or "Day score ≥ 7 on 5 days a month" (per day, per week from Monday to
  Sunday, or per month). The day page shows how far you are in that day's
  period ("2/3 this week"), and the summary page lists all goals with their
  current and longest streak. Goals can be edited, archived, restored and
  deleted. API: `/api/goals` and `GET /api/goals/progress`.

- Import and automatic backups. Settings → Import and backups can restore a
  JSON export: choose the file, check the preview (categories, groups, days and
  date range), then *Merge* (adds missing categories, days and values; where a
  day has a different value you choose to keep yours or take the imported one)
  or *Replace everything* (after a warning and a confirmation; a backup is made
  first; password and reminders stay). Nothing changes if an import fails.
  Exports from older versions are converted, files from newer versions are
  refused with a clear message. The app now also backs up its database every
  day into `/data/backups` and keeps the newest 14: choose daily, weekly or off
  and how many to keep, see when the last backup was made, *Back up now*, and
  download any backup. See the README for restoring one.
- Tag lists: a new category type for picking several tags per day, e.g.
  *Emotions* (happy, anxious, tired …) or *Activities* (gym, friends, gaming
  …). Choose *Tag list* when adding a category and add its tags in the editor;
  tags can be renamed, reordered, given a colour or icon, and archived later
  without losing what you recorded. On the day page, tap the chips to choose
  tags, or *New tag* to add one on the spot. Tag lists work inside groups, at
  half or full width, and can be required (at least one tag). History shows
  the chosen tags, the summary calendar can highlight by one tag, the CSV
  export lists them separated by `; `, and the JSON export (now format
  version 2) includes the tags of each category and your goals. Importing a
  format 2 export restores tag lists and goals too; a merge matches tags by
  name and skips goals you already have.
- Yes/no properties are "no" unless you mark them yes. A tap marks yes, the
  next tap sets it back to no (no more separate "not recorded" state or red
  "no" look). On any day with something recorded, an untouched property counts
  as no in the summary calendar, the CSV export and the API's values; days with
  nothing recorded stay "not recorded". History lists only the yes ones, and a
  collapsed group shows e.g. "2 yes · 1 of 2 filled". Yes/no properties can
  no longer be required, as they are never missing. Stored "no" values from
  before keep meaning no.
- Required categories. Tick *Required* in a category's editor. Reminders set
  to "Only if the day is not complete" (previously "not filled in yet") keep
  being sent until every required category has a value for the day ("No"
  counts), and every reminder lists the ones still missing ("Still to fill in:
  …") on all devices with notifications on. The day page marks required
  fields with a red * and shows which are still missing. With no required
  categories, the old rule applies (nothing recorded yet).
- Better phone layout. Phones are detected and always get one column with the
  menu at the bottom, enlarged to about the width of a regular phone screen
  (at least 110%), also when they report a wide screen ("desktop site" mode,
  large or foldable phones, landscape). Settings → Appearance has *Layout on
  this device* (Automatic, Phone, Standard) and *Size on this device*
  (Automatic, 100–150%), stored per device.
- Categories without a group now sit on the top level of the Settings tree,
  next to the groups, so they can be moved between groups; the day page
  follows that order. Ungrouped yes/no properties next to each other share one
  compact card. Existing data keeps its current day-page order. API:
  `PUT /api/order` replaces `PUT /api/categories/order` and
  `PUT /api/groups/order`.
- The slider shows the numbers of its scale, a coloured value once recorded,
  and "Not set" (instead of "–") while empty; a tap on an empty slider records
  the value it shows.
- Ratings can use a slider instead of number buttons: choose *Input → Slider*
  when editing a rating category.
- Layout width is configurable. On wide screens the day page has two columns;
  every category has a *Full width* option (text fields start full width,
  everything else half), and each group has a full/half width button in the
  Settings tree. A full-width group places its own categories in two columns,
  where they follow the same setting. Phones keep one column.
- Settings shows categories as a tree under their groups, like the `tree`
  command: group rows are tinted folders with their own actions (add a
  category to the group, rename, move, delete), categories hang below them
  with tree lines, and categories without a group sit on the top level next
  to the groups. The up/down arrows move an item within its level. This
  replaces the separate Categories and Groups lists.
- The repository is public and renamed to
  [JeroenLam/PersonalDayRatingApp](https://github.com/JeroenLam/PersonalDayRatingApp).
  The image is now `ghcr.io/jeroenlam/personaldayratingapp` and can be pulled
  without logging in; the compose files use it. The old
  `ghcr.io/jeroenlam/day-rater-dairy` image is no longer updated.
- Fix: the container failed with `unable to open database file` when `/data`
  was a host folder owned by another user (often root). The container now
  makes `/data` writable on start and then runs the app as `PUID:PGID`
  (default 1000:1000), never as root. A folder that still cannot be written
  gives a clear message instead of a stack trace. `npm run backup` keeps the
  file ownership right when run through `docker compose exec`.
- Network shares (NFS with root squashing, SMB) that refuse changing owners no
  longer stop the container: it warns and starts if the folder is writable,
  and otherwise says which user needs write access.

## 1.2.0 (2026-12-04)

- Daily reminders as push notifications, also when the app is closed.
  Settings → Reminders: any number of reminders, each with its own time,
  frequency (every day, weekdays, weekend or chosen days), optional message
  and "only if the day is not filled in yet". Each device (phone, tablet,
  computer) turns notifications on for itself; a test button sends one now.
- The server sends them with Web Push (VAPID keys are generated on first
  start); times follow the time zone of the browser used in Settings.

## 1.1.0 (2026-12-04)

- CI builds the Docker image on every push, smoke-tests it, and publishes it
  for amd64 and arm64 to GitHub Container Registry
  (`ghcr.io/jeroenlam/day-rater-dairy`: `latest`, branch, commit and version
  tags). The separate release workflow is gone.
- `DIARY_PASSWORD` is now optional. Without it the app starts with the
  default password `changeme`; after logging in with it, the only thing the
  app allows is choosing a new password. `DIARY_RESET_PASSWORD=true` without
  `DIARY_PASSWORD` goes back to the default password.
- `docker-compose.yml` uses the published image.

## 1.0.0 (2026-12-03)

First release.

### Diary
- Today view with ratings (1 to 10 by default, any integer range), compact
  yes/no toggles and text fields, each with its own Material Design icon.
- Linked text fields: "Goals for tomorrow" shows up the next day as
  "Reflection Goals for tomorrow", with yesterday's text above the field.
- Fill in or change any past day; changes save automatically.
- User-defined groups of properties in collapsible cards.
- Categories can be added, edited, reordered, archived, restored and deleted.

### Overview
- History of past days with filters.
- Summary: how many days are filled in since tracking started, the missing
  days, and a month calendar coloured by a chosen yes/no or rating property.
- Trends: line chart per rating with gaps for missing days, and 7, 30 and
  365-day averages.

### Data and security
- One SQLite file in a Docker volume, versioned migrations.
- Password login seeded from `DIARY_PASSWORD`, changeable in the app;
  long-lived HTTP-only session cookie; login rate limit.
- CSV and JSON export; `npm run backup` for an online database copy.

### App
- Installable PWA with icons, offline-capable shell, light and dark theme,
  iOS install hint.
- Layouts for phone, tablet and desktop; axe-checked for WCAG 2.1 AA.
- Docker image for amd64 and arm64; Caddy example for HTTPS.
