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
  "sortOrder": 0, "archived": false,
  "createdAt": "2026-12-03T20:00:00.000Z", "updatedAt": "2026-12-03T20:00:00.000Z"
}
```

- `kind` is `rating`, `boolean` or `text` and cannot change after creation.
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
| `POST /api/categories` | `{ name, icon, kind, minValue?, maxValue?, placeholder?, reflectsCategoryId?, groupId?, ratingStyle?, fullWidth?, required? }` | 201 with the category |
| `PATCH /api/categories/:id` | Any of `name, icon, minValue, maxValue, placeholder, reflectsCategoryId, groupId, ratingStyle, fullWidth, required` | `{ category, outOfRangeCount }` |
| `GET /api/categories/:id/usage` | `?min=&max=` to preview a new range | `{ valueCount, outOfRangeCount }` |
| `POST /api/categories/:id/archive` | | The category |
| `POST /api/categories/:id/restore` | | The category (409 `name_taken` if an active one has its name) |
| `DELETE /api/categories/:id` | `?confirm=true` required when values exist | `{ deletedValues }` or 409 `confirmation_required` with `valueCount` |

Narrowing a rating range never deletes values; values outside the new range are
kept and counted in `outOfRangeCount`.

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
- `reflections` is keyed by the id of each reflecting category:
  `{ date: <previous day>, value: <text or null> }`.
- `PUT` with `value: null` (or empty text) clears the value. Writing to an archived
  category returns 409 `category_archived`.
- `GET /api/days` lists days that have at least one value for an active category,
  newest first. Pass `nextBefore` as `before` to fetch the next page.

## Export

Both need a login, answer with `Content-Disposition: attachment;
filename="diary-export-YYYY-MM-DD.<ext>"` and `Cache-Control: no-store`, and
never include the password hash or sessions.

`GET /api/export.json`: the `ExportFile` type in `shared/src/types.ts`.

```json
{
  "format": "day-rater-diary",
  "formatVersion": 1,
  "exportedAt": "2026-12-03T21:00:00.000Z",
  "settings": { "trackingStartDate": "2026-01-15" },
  "groups": [{ "id": 1, "name": "Health", "sortOrder": 0, ... }],
  "categories": [{ "id": 1, "name": "Day score", "kind": "rating", "archived": false, ... }],
  "days": [{ "date": "2026-02-01", "values": { "1": 8, "3": false, "9": "Walk" } }]
}
```

`days` lists only days with at least one value, oldest first; `values` is keyed
by category id and leaves out categories without a value.

`GET /api/export.csv`: UTF-8 with a byte order mark, CRLF line ends, RFC 4180
quoting. The header is `date` followed by every category name (archived ones
included) in display order; one row per day with a value. Ratings are numbers,
booleans `yes` or `no` (no unless marked yes), text as written; empty means not
recorded.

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

```json
{
  "formatVersion": 1, "exportedAt": "2026-12-03T21:00:00.000Z",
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

