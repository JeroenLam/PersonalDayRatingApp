# API reference

All endpoints are JSON over HTTP under `/api`. Dates are local calendar dates
written as `YYYY-MM-DD`. Errors have the shape
`{ "error": "<code>", "message": "<human readable>" }` with a 4xx or 5xx status.

| Status | `error` code | Meaning |
|--------|--------------|---------|
| 400 | `validation_error` | Invalid input; `message` says which field |
| 401 | `unauthorized` | Not logged in |
| 403 | `password_change_required` | Signed in with the default password: change it first |
| 404 | `not_found` | Unknown id or route |
| 409 | `name_taken`, `confirmation_required`, `category_archived` | Conflict with current data |
| 429 | `too_many_attempts` | Login rate limit hit |
| 503 | `not_configured` | No password stored yet: set `DIARY_PASSWORD` and restart |

## Authentication

Every endpoint except health, `GET /api/auth/status` and `POST /api/auth/login`
needs the `diary_session` cookie and answers `401 unauthorized` without it.

The cookie is HTTP-only and `SameSite=Strict`. It is marked `Secure` when the
request came in over HTTPS (with `TRUST_PROXY=true`, the proxy's
`X-Forwarded-Proto` header counts). It lasts 400 days, the most browsers allow,
and is renewed at most once a day while the app is used, so an active session
never runs out. The server stores only a SHA-256 hash of the token.

| Method and path | Body | Result |
|---|---|---|
| `GET /api/auth/status` | | `{ authenticated, passwordConfigured, mustChangePassword }` |
| `POST /api/auth/login` | `{ password }` | Sets the cookie and returns the status. `401 wrong_password`; after 5 failures in a minute from one IP, `429 too_many_attempts` |
| `POST /api/auth/logout` | | Ends this session and clears the cookie |
| `POST /api/auth/password` | `{ currentPassword, newPassword }` (new: at least 8 characters) | Ends **all** sessions, then signs this device in again with a new cookie. `400 wrong_password` if the current password is wrong, `400 same_password` if the new one equals the current or the default password. From then on `DIARY_PASSWORD` is ignored |

On start, `DIARY_PASSWORD` is stored as the password only when none is stored
yet. Without it the default password `changeme` is stored instead. With
`DIARY_RESET_PASSWORD=true` the stored password is overwritten the same way and
every session is signed out (for a forgotten password; unset it afterwards).
`GET /api/settings` reports `passwordSource`: `env`, `app` or `default`.

While the default password is in use, a signed-in session can only call
`POST /api/auth/password` and `POST /api/auth/logout`; everything else answers
`403 password_change_required`, and the web app shows only the "Choose a new
password" screen.

## Health

`GET /api/health` → `{ "status": "ok", "version": "1.2.0" }`. Never requires a login.

## Categories

A category:

```json
{
  "id": 1, "name": "Day score", "icon": "mdi-emoticon-happy-outline",
  "kind": "rating", "minValue": 1, "maxValue": 10,
  "placeholder": null, "reflectsCategoryId": null, "groupId": 2,
  "ratingStyle": "buttons", "fullWidth": false, "required": false,
  "options": [],
  "sortOrder": 0, "archived": false,
  "createdAt": "2026-12-03T20:00:00.000Z", "updatedAt": "2026-12-03T20:00:00.000Z"
}
```

- `kind` is `rating`, `boolean`, `text` or `tags` and cannot change after creation.
- Tag lists (`tags`) have `options`, every option including archived ones, in
  display order: `{ "id": 4, "name": "Happy", "icon": null, "color": "yellow",
  "sortOrder": 0, "archived": false }`. `icon` is an MDI name or null; `color`
  is null or one of `red, orange, yellow, green, teal, blue, purple, pink, grey`.
  Option names are at most 40 characters, cannot contain `;`, and are unique
  among the category's active options (409 `name_taken`). Other kinds always
  have `options: []` and reject a non-empty list.
- Ratings are whole numbers between `minValue` and `maxValue` (default 1 to 10).
- Text categories may have `placeholder` (example text) and `reflectsCategoryId`
  (another text category; the field then shows that category's value from the
  previous day and is titled `Reflection <title>`).
- `ratingStyle` is `buttons` (default) or `slider`; only ratings may use
  `slider`. Ranges of more than 11 values always show a slider.
- `fullWidth` makes the field span both columns of the day page on wide
  screens (or of its group, when the group is full width). It defaults to
  `true` for text categories and `false` for the others.
- `required` (default `false`): reminders that run "only if not filled" keep
  being sent until every required category has a value that day, and every
  reminder names the required categories still missing.
- Names are unique among active categories, ignoring case.

| Method and path | Body / query | Result |
|-----------------|--------------|--------|
| `GET /api/categories` | `?includeArchived=true` | Categories in display order |
| `GET /api/categories/:id` | | One category |
| `POST /api/categories` | `{ name, icon, kind, minValue?, maxValue?, placeholder?, reflectsCategoryId?, groupId?, ratingStyle?, fullWidth?, required?, options? }` | 201 with the category |
| `PATCH /api/categories/:id` | Any of `name, icon, minValue, maxValue, placeholder, reflectsCategoryId, groupId, ratingStyle, fullWidth, required, options` | `{ category, outOfRangeCount }` |
| `POST /api/categories/:id/options` | `{ name, icon?, color? }` | 201 with the new option, added last. Tag lists only; the name of an archived option restores that option |
| `GET /api/categories/:id/usage` | `?min=&max=` to preview a new range | `{ valueCount, outOfRangeCount }` |
| `POST /api/categories/:id/archive` | | The category |
| `POST /api/categories/:id/restore` | | The category (409 `name_taken` if an active one has its name) |
| `DELETE /api/categories/:id` | `?confirm=true` required when values exist | `{ deletedValues }` or 409 `confirmation_required` with `valueCount` |

Narrowing a rating range never deletes values; values outside the new range are
kept and counted in `outOfRangeCount`.

`options` in `POST`/`PATCH` is the whole option list in display order:
`[{ id?, name, icon?, color?, archived? }]`. Entries with an `id` update that
option (name, icon, colour, archived, position); entries without one add an
option. Existing options left out are deleted, which is refused with 409
`option_in_use` when a day has chosen them: archive them instead. Stored values
refer to option ids, so renaming, reordering and archiving never change them.

## Groups

A group: `{ "id": 2, "name": "Work", "fullWidth": false, "sortOrder": 0, "createdAt": "...", "updatedAt": "..." }`.
Names are unique, ignoring case, and at most 40 characters. A full-width group
spans both columns of the day page and lays its own categories out in two
columns.

| Method and path | Body | Result |
|-----------------|------|--------|
| `GET /api/groups` | | Groups in display order |
| `POST /api/groups` | `{ name, fullWidth? }` | 201 with the group |
| `PATCH /api/groups/:id` | `{ name?, fullWidth? }` (at least one) | The updated group |
| `DELETE /api/groups/:id` | | `{ ungroupedCategories }`; its categories become ungrouped, in the group's place |
| `PUT /api/order` | `{ items: [{ "type": "group" \| "category", "id": 2 }, ...] }` | `{ ok: true }`: the listed items swap places among the positions they hold |

**Order.** Groups and categories share one position counter (`sortOrder`).
The top level of the day page is the groups plus the categories without a
group, sorted by `sortOrder` (ties: groups first, then by id); the categories
of a group are sorted among themselves the same way. To reorder, send one
whole level to `PUT /api/order`: every top-level item, or every category of
one group. New items, categories moved to another group and restored
categories are placed last. Deleting a group puts its categories where the
group was.
## Goals

A goal: `{ "id": 1, "categoryId": 8, "condition": "yes", "threshold": null, "targetCount": 3, "period": "week", "active": true, "createdAt": "...", "updatedAt": "..." }`.

- `condition`: `yes` for a yes/no property (counts days marked yes);
  `atLeast` or `atMost` with a `threshold` on the rating's scale for a rating
  (counts days with a value ≥ or ≤ the threshold). Text categories cannot have
  goals (400).
- `period`: `day`, `week` (Monday to Sunday) or `month` (calendar month).
  `targetCount` is the number of days per period the condition must hold
  (1–7 for a week, 1–31 for a month); for `day` it is always 1.
- `active: false` means archived: kept but not tracked or shown. Deleting a
  category deletes its goals.

| Method and path | Body / query | Result |
|-----------------|--------------|--------|
| `GET /api/goals` | | All goals, archived ones included, oldest first |
| `POST /api/goals` | `{ categoryId, condition, threshold?, targetCount, period, active? }` | 201 with the goal |
| `PATCH /api/goals/:id` | any of the fields above (at least one) | The updated goal |
| `POST /api/goals/:id/archive` | | The goal, `active: false` |
| `POST /api/goals/:id/restore` | | The goal, `active: true` |
| `DELETE /api/goals/:id` | | `204` |
| `GET /api/goals/progress` | `?date=YYYY-MM-DD` (optional, default today) | `{ today, date, goals: GoalProgress[] }` |

`GoalProgress` is
`{ goal, periodStart, periodEnd, count, target, met, currentStreak, longestStreak }`
for every active goal of an active category: `count` is the number of days
in the period holding `date` on which the condition holds, and `met` is
`count >= target`. `today` is the date in the app's time zone (the one
reminders use, `PUT /api/notifications/time-zone`). Streaks count periods in a
row that reached the target, up to the period holding today: the period in
progress adds to `currentStreak` once met, and while not yet met it does not
break the streak. Progress and streaks are worked out from the recorded
values with the goal's current settings, so editing a goal also changes its
past.

## Days and values

| Method and path | Body / query | Result |
|-----------------|--------------|--------|
| `GET /api/days/:date` | | `{ date, values, reflections }` |
| `PUT /api/days/:date/values/:categoryId` | `{ value }` | `{ date, categoryId, value }` |
| `GET /api/days` | `?from=&to=&categoryId=&before=&limit=` | `{ days: [{ date, values }], nextBefore }` |
| `GET /api/values` | `?categoryId=&from=&to=` | `{ categoryId, from, to, points: [{ date, value }] }` |

- `values` in a day is keyed by category id and contains every active category;
  `null` means not recorded. A boolean is "no" unless `true`: `null` and `false`
  both mean no. The app sends `true` or `null`.
- A tag list value is an array of distinct option ids of that category, stored
  and returned sorted, e.g. `[4, 7]`. An empty array is stored as `null` (not
  recorded). Archived options stay allowed on a day that already has them but
  cannot be newly chosen (400).
- `reflections` is keyed by the id of each reflecting category:
  `{ date: <previous day>, value: <text or null> }`.
- `PUT` with `value: null` (or empty text) clears the value. Writing to an archived
  category returns 409 `category_archived`.
- `GET /api/values` for a boolean or a tag list reports every day with any
  value: `false` or `[]` when the category has none that day.
- `GET /api/days` lists days that have at least one value for an active category,
  newest first. Pass `nextBefore` as `before` to fetch the next page.

## Search

| Method and path | Query | Result |
|-----------------|-------|--------|
| `GET /api/search` | `?q=&categoryId=&from=&to=&offset=&limit=` | `{ query, total, results: [{ date, categoryId, snippet }], nextOffset }` |

- Full-text search over the text values of active categories, newest first
  (then in category order). `q` is required (at most 200 characters); every
  word must match, case and accents are ignored, words match as prefixes, and
  `"quoted text"` matches as a phrase. FTS5 operators in `q` have no special
  meaning. A `q` without letters or digits returns no results.
- `categoryId`, `from` and `to` narrow the search; `to` before `from` is a 400.
- `limit` is 1–100 (default 20). Pass `nextOffset` as `offset` for the next
  page; it is `null` on the last page. `total` counts all matches.
- `snippet` is an excerpt of about 24 words around the match, as parts
  `[{ text, match }]`; `match: true` marks the matching words. An excerpt that
  does not start or end with the entry has `…` there. Clients render the parts
  as text (no HTML).

## Export

Both need a login, answer with `Content-Disposition: attachment;
filename="diary-export-YYYY-MM-DD.<ext>"` and `Cache-Control: no-store`, and
never include the password hash or sessions.

`GET /api/export.json`: the `ExportFile` type in `shared/src/types.ts`.

```json
{
  "format": "day-rater-diary",
  "formatVersion": 2,
  "exportedAt": "2026-12-03T21:00:00.000Z",
  "settings": { "trackingStartDate": "2026-01-15" },
  "groups": [{ "id": 1, "name": "Health", "sortOrder": 0, ... }],
  "categories": [{ "id": 1, "name": "Day score", "kind": "rating", "archived": false, ... }],
  "goals": [{ "id": 1, "categoryId": 3, "condition": "yes", "threshold": null, "targetCount": 3, "period": "week", "active": true, ... }],
  "days": [{ "date": "2026-02-01", "values": { "1": 8, "3": false, "9": "Walk" } }]
}
```

`days` lists only days with at least one value, oldest first; `values` is keyed
by category id and leaves out categories without a value. Tag list values are
arrays of option ids; the options are in `categories[].options`.

Format version 2 added tag lists (`categories[].options` and array values)
and `goals`. A version 1 file is a version 2 file without tag lists and goals.

`GET /api/export.csv`: UTF-8 with a byte order mark, CRLF line ends, RFC 4180
quoting. The header is `date` followed by every category name (archived ones
included) in display order; one row per day with a value. Ratings are numbers,
booleans `yes` or `no` (no unless marked yes), text as written, tag lists as the
chosen option names in option order separated by `; ` (e.g. `Gym; Friends`);
empty means not recorded.

## Import and backups

All need a login. Types are in `shared/src/backup.ts`. Import bodies may be up
to 64 MB.

| Method and path | Body | Result |
|-----------------|------|--------|
| `POST /api/import/preview` | `{ file }`: the parsed export file | `ImportPreview`; changes nothing |
| `POST /api/import` | `{ file, mode: "merge" \| "replace", onConflict?: "keep" \| "replace" }` | `ImportResult` |
| `GET /api/backups` | | `BackupStatus` |
| `PUT /api/backups/settings` | `{ schedule?: "daily" \| "weekly" \| "off", keep?: 1–365 }` | `BackupStatus`; deletes backups beyond `keep` |
| `POST /api/backups` | | `{ file, status }`: makes a backup now |
| `GET /api/backups/:name` | | The backup file (`application/vnd.sqlite3`, attachment) |

The file is checked before anything changes. A 400 `validation_error` says why
it was rejected: not a Day Rater Diary export, an unknown or newer
`formatVersion` ("made by a newer version of the app … Update the app"), or
inconsistent data such as `Invalid export file: day 2026-02-01 has a value for
unknown category 9`. Format 1 files from older versions without `groups`,
`ratingStyle`, `fullWidth` or `required` get the defaults, listed in `notes`.
Tag values must be ids of that category's options in the file, and goals must
fit their category (as `POST /api/goals` checks).

*Replace* keeps the file's ids, also of tag options and goals. *Merge* matches
tag options by name within a matched category (missing ones are added at the
end) and maps the day values to them; a goal is added unless the category
already has one with the same condition, threshold, target and period.

```json
{
  "formatVersion": 2, "exportedAt": "2026-12-03T21:00:00.000Z",
  "categories": 12, "archivedCategories": 1, "groups": 2, "days": 340, "values": 2900,
  "firstDate": "2026-01-01", "lastDate": "2026-12-03", "trackingStartDate": "2026-01-01",
  "notes": [],
  "merge": { "newCategories": 0, "newGroups": 0, "newDays": 4, "newValues": 30, "conflicts": 2 }
}
```

- `mode: "replace"` deletes all categories, groups, days and values, then
  inserts the file's with their ids, order and settings, and sets the tracking
  start date. Password, sessions, reminders and devices are kept. A backup
  (`diary-<time>-before-import.db`) is made first; its name is in `backup`.
- `mode: "merge"` matches groups by name and categories by name and kind
  (case-insensitive), adds the missing ones at the end and fills empty fields.
  A value that differs from the recorded one is a conflict: `onConflict: "keep"`
  (default) keeps it, `"replace"` takes the imported one. The tracking start
  date is only set when none is set yet.
- Either way the import runs in one transaction.

```json
{ "mode": "merge", "categories": 1, "groups": 0, "days": 4, "values": 31, "keptExisting": 2, "backup": null }
```

Backups are SQLite copies made with `VACUUM INTO` in `$DATA_DIR/backups`, named
`diary-YYYY-MM-DD-HH-MM-SS.db` (UTC). The newest `keep` are kept; backups made
with `npm run backup` are listed and count too.

```json
{
  "schedule": "daily", "keep": 14, "lastBackupAt": "2026-12-03T21:00:00.000Z",
  "directory": "/data/backups",
  "backups": [{ "name": "diary-2026-12-03-21-00-00.db", "size": 98304, "createdAt": "2026-12-03T21:00:00.000Z" }]
}
```

## Summary and settings

| Method and path | Body / query | Result |
|-----------------|--------------|--------|
| `GET /api/summary` | `?today=YYYY-MM-DD` (the client's local date) | See below |
| `GET /api/settings` | | `{ trackingStartDate, passwordSource }` |
| `PUT /api/settings/tracking-start` | `{ date }` or `{ date: null }` to use the first entry | The settings |

The summary counts days from the tracking start date up to yesterday. A day is
filled in when it has any recorded value, of any kind. Today and future days are
never missing.

```json
{
  "trackingStartDate": "2026-11-05", "trackingStartIsDefault": true,
  "today": "2026-12-03", "countedDays": 28, "filledDays": 24,
  "missingDates": ["2026-11-27", "2026-11-21"], "todayFilled": false
}
```

The month calendar uses `GET /api/values` for a rating or yes/no category, and
`GET /api/days?from=&to=` for "filled in". For a yes/no category, `/api/values`
returns a point for every day with any value: `true` when marked yes, else
`false`.

## Trends

`GET /api/values?categoryId=&from=&to=` (documented above) gives the points of
one category for the chart; days without a value are absent, and the chart
draws them as breaks.

`GET /api/stats?today=YYYY-MM-DD` returns averages per active rating category
over the 7, 30 and 365 days up to and including `today`. Days without a value
are ignored, not counted as zero; `average` is rounded to two decimals and is
`null` when the period has no value.

```json
{
  "today": "2026-03-31",
  "averages": [
    { "categoryId": 1, "periods": [
      { "days": 7, "average": 7, "count": 2 },
      { "days": 30, "average": 5, "count": 3 },
      { "days": 365, "average": 4.5, "count": 4 }
    ] }
  ]
}
```

`GET /api/stats/booleans?from=YYYY-MM-DD&to=YYYY-MM-DD` counts, per active
yes/no category, the days it was yes in the range. `recordedDays` are the days
with any value (a category without a value counts as no on them, as in
`/api/values`); days with nothing recorded are left out. `buckets` split the
range into calendar weeks (Monday to Sunday) when it spans at most 92 days,
else into calendar months (`bucket` says which); the first and last are
clipped to the range. `400` when `to` is before `from`.

```json
{
  "from": "2026-03-02", "to": "2026-03-10", "bucket": "week", "recordedDays": 6,
  "categories": [
    { "categoryId": 3, "yesDays": 3, "recordedDays": 6, "buckets": [
      { "start": "2026-03-02", "end": "2026-03-08", "yesDays": 2, "recordedDays": 5 },
      { "start": "2026-03-09", "end": "2026-03-10", "yesDays": 1, "recordedDays": 1 }
    ] }
  ]
}
```


### Weekday averages and period reports

`GET /api/reports/weekdays?from=YYYY-MM-DD&to=YYYY-MM-DD` returns, per active
rating category, the average for each weekday (`weekday` 0 = Monday … 6 =
Sunday) in the range. Days without a value are ignored; `average` is rounded
to two decimals and `null` for a weekday without values. `400` when `to` is
before `from`.

```json
{
  "from": "2026-11-10",
  "to": "2026-12-09",
  "categories": [
    { "categoryId": 1, "weekdays": [
      { "weekday": 0, "average": 5.8, "count": 4 },
      { "weekday": 1, "average": null, "count": 0 }
    ] }
  ]
}
```

(`weekdays` always has seven entries; shortened here.)

`GET /api/reports/period?period=week|month|year&date=YYYY-MM-DD&today=YYYY-MM-DD`
returns the report of the week (Monday to Sunday), month or year that contains
`date`. `today` (optional) limits `countedDays` to the days up to and
including today; without it every day of the period counts.

- `filledDays`: days in the period with any recorded value.
- `ratings`: per active rating category its `average` (two decimals, `null`
  without values), `count`, and `highest` / `lowest` (`{ date, value }`, the
  earliest day wins a tie, `null` without values).
- `properties`: per active yes/no property the number of days marked yes
  (`yesCount`); on the other filled-in days it counts as no.
- `bestDay` / `worstDay`: the day with the highest / lowest `score`, the mean
  of its ratings each scaled to 0..1 within its category's range, with the
  rating values of that day; `null` when no day in the period has a rating.

```json
{
  "period": "week",
  "from": "2026-12-07",
  "to": "2026-12-13",
  "countedDays": 4,
  "filledDays": 3,
  "ratings": [
    { "categoryId": 1, "average": 7.5, "count": 2,
      "highest": { "date": "2026-12-08", "value": 9 },
      "lowest": { "date": "2026-12-07", "value": 6 } }
  ],
  "properties": [{ "categoryId": 3, "yesCount": 2 }],
  "bestDay": { "date": "2026-12-08", "score": 0.89, "values": { "1": 9 } },
  "worstDay": { "date": "2026-12-07", "score": 0.56, "values": { "1": 6 } }

### Insights

`GET /api/insights?from=YYYY-MM-DD&to=YYYY-MM-DD` compares active ratings with
active yes/no properties and with each other over `from` to `to` (inclusive).
`to` is required (the client's today); without `from` the period is all time
(`from: null` in the result). `to` before `from` is a 400.

Only days with anything recorded count (`days`). For each rating × property,
`yes` holds the days marked yes and `no` the other recorded days (FR-C4), both
limited to days with a value for the rating. `difference` is `yes.average -
no.average` and `relativeDifference` the same as a share of the rating's scale
(max − min); both are null when a group is empty. `enough` is true when both
groups have at least `minDays` (5) days. For each pair of ratings,
`correlation` is the Pearson coefficient over the `count` days with both values
(null with fewer than 2 days or when a rating does not vary); `enough` needs
`minDays` days and a coefficient. Averages and coefficients are rounded to two
decimals. Both lists are sorted with `enough` pairs first, then by the size of
`relativeDifference` or `correlation`.

```json
{
  "from": "2026-01-01", "to": "2026-03-31", "minDays": 5, "days": 84,
  "properties": [
    { "ratingId": 2, "propertyId": 8,
      "yes": { "count": 30, "average": 7.2 }, "no": { "count": 50, "average": 5.8 },
      "difference": 1.4, "relativeDifference": 0.16, "enough": true }
  ],
  "ratings": [ { "aId": 1, "bId": 2, "count": 80, "correlation": 0.62, "enough": true } ]
}
```

## Printable report

`GET /api/print-report?from=YYYY-MM-DD&to=YYYY-MM-DD` returns everything the
printable report shows for the period (inclusive; at most 3660 days, else
`400`). It answers with `Cache-Control: no-store`. `categories` lists the
active categories; `recordedDays` counts days with any value. A yes/no
property is no unless marked yes, so `noDays` is `recordedDays - yesDays`.
Rating `average` is rounded to two decimals and, like `lowest` and `highest`,
`null` without values. Types: `shared/src/printReport.ts`.

```json
{
  "from": "2026-03-01", "to": "2026-03-07", "periodDays": 7, "recordedDays": 4,
  "categories": [
    { "categoryId": 1, "name": "Mood", "icon": "mdi-star", "kind": "rating",
      "minValue": 1, "maxValue": 5, "count": 3, "average": 3.67, "lowest": 2, "highest": 5,
      "points": [{ "date": "2026-03-01", "value": 2 }] },
    { "categoryId": 2, "name": "Sick", "icon": "mdi-bed", "kind": "boolean", "yesDays": 1, "noDays": 3 },
    { "categoryId": 3, "name": "Notes", "icon": "mdi-note", "kind": "text",
      "entries": [{ "date": "2026-03-04", "text": "Long walk" }] }
  ]
}
```

## Reminders and notifications

Reminders are sent by the server as Web Push messages (VAPID). The key pair is
generated on first start and stored in the database; exports do not include it.

| Method and path | Body | Result |
|---|---|---|
| `GET /api/notifications` | | `{ publicKey, timeZone, reminders: Reminder[], devices: PushDevice[] }` |
| `PUT /api/notifications/time-zone` | `{ timeZone }` (IANA, e.g. `Europe/Amsterdam`) | `{ timeZone }`. The web app sends the browser's zone |
| `POST /api/notifications/devices` | `PushSubscription.toJSON()` fields `{ endpoint, keys: { p256dh, auth } }` and `label` | `201 PushDevice`. The same endpoint again updates it |
| `POST /api/notifications/devices/remove` | `{ endpoint }` | `{ removed }`. Used when a browser turns notifications off |
| `DELETE /api/notifications/devices/:id` | | `204` |
| `POST /api/notifications/test` | | `{ sent, failed, removed }`; `removed` counts expired subscriptions |
| `POST /api/reminders` | `{ time, days?, onlyIfNotFilled?, message?, enabled? }` | `201 Reminder` |
| `PUT /api/reminders/:id` | any of the fields above | `Reminder` |
| `DELETE /api/reminders/:id` | | `204` |

`message` (at most 500 characters) is a template:

| Tag | Result |
|---|---|
| `{{ Day score }}` or `{{ today.day_score }}` | today's value |
| `{{ yesterday.Goals for tomorrow }}` | the value of the day before |
| `{{ Sleep score \| default("-") }}` | the given text when there is no value |
| `{% if yesterday.Goals for tomorrow %}…{% endif %}` | the part in between only when there is a value |

Categories are matched by name, ignoring case, spacing and punctuation.
Unknown and empty fields render as nothing; if the whole message renders
empty, the default text is used. Long values are shortened. A template that
cannot be parsed is rejected with `400`.

`Reminder` is `{ id, time: "HH:MM", days: number[], onlyIfNotFilled, message, enabled, createdAt, updatedAt }`
with `days` 0 = Monday … 6 = Sunday (default all seven). `PushDevice` is
`{ id, label, createdAt, lastSuccessAt }`; endpoints and keys are never returned.

The server checks every 30 seconds. A reminder is due on its days from its time
until 15 minutes later, in the stored time zone, at most once per day; with
`onlyIfNotFilled` it is skipped when the day is complete: every required
category has a value, or, with none required, the day has any value. While
required categories are missing, `body` ends with a line
`Still to fill in: <names>`. It goes to every registered device. The notification
payload is `{ title, body, url, tag }`; the service worker shows it and opens
`url` when tapped.

