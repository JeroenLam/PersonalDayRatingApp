# API reference

All endpoints are JSON over HTTP under `/api`. Dates are local calendar dates
written as `YYYY-MM-DD`. Errors have the shape
`{ "error": "<code>", "message": "<human readable>" }` with a 4xx or 5xx status.

| Status | `error` code | Meaning |
|--------|--------------|---------|
| 400 | `validation_error` | Invalid input; `message` says which field |
| 401 | `unauthorized` | Not logged in |
| 404 | `not_found` | Unknown id or route |
| 409 | `name_taken`, `confirmation_required`, `category_archived` | Conflict with current data |
| 429 | `too_many_attempts` | Login rate limit hit |

## Health

`GET /api/health` → `{ "status": "ok" }`. Never requires a login.

## Categories

A category:

```json
{
  "id": 1, "name": "Day score", "icon": "mdi-emoticon-happy-outline",
  "kind": "rating", "minValue": 1, "maxValue": 10,
  "placeholder": null, "reflectsCategoryId": null, "groupId": 2,
  "sortOrder": 0, "archived": false,
  "createdAt": "2026-12-03T20:00:00.000Z", "updatedAt": "2026-12-03T20:00:00.000Z"
}
```

- `kind` is `rating`, `boolean` or `text` and cannot change after creation.
- Ratings are whole numbers between `minValue` and `maxValue` (default 1 to 10).
- Text categories may have `placeholder` (example text) and `reflectsCategoryId`
  (another text category; the field then shows that category's value from the
  previous day and is titled `Reflection <title>`).
- Names are unique among active categories, ignoring case.

| Method and path | Body / query | Result |
|-----------------|--------------|--------|
| `GET /api/categories` | `?includeArchived=true` | Categories in display order |
| `GET /api/categories/:id` | | One category |
| `POST /api/categories` | `{ name, icon, kind, minValue?, maxValue?, placeholder?, reflectsCategoryId?, groupId? }` | 201 with the category |
| `PATCH /api/categories/:id` | Any of `name, icon, minValue, maxValue, placeholder, reflectsCategoryId, groupId` | `{ category, outOfRangeCount }` |
| `GET /api/categories/:id/usage` | `?min=&max=` to preview a new range | `{ valueCount, outOfRangeCount }` |
| `POST /api/categories/:id/archive` | | The category |
| `POST /api/categories/:id/restore` | | The category (409 `name_taken` if an active one has its name) |
| `DELETE /api/categories/:id` | `?confirm=true` required when values exist | `{ deletedValues }` or 409 `confirmation_required` with `valueCount` |
| `PUT /api/categories/order` | `{ ids: [3, 1, 2] }` | All categories; listed ids first, the rest keep their order |

Narrowing a rating range never deletes values; values outside the new range are
kept and counted in `outOfRangeCount`.

## Groups

A group: `{ "id": 2, "name": "Work", "sortOrder": 0, "createdAt": "...", "updatedAt": "..." }`.
Names are unique, ignoring case, and at most 40 characters.

| Method and path | Body | Result |
|-----------------|------|--------|
| `GET /api/groups` | | Groups in display order |
| `POST /api/groups` | `{ name }` | 201 with the group |
| `PATCH /api/groups/:id` | `{ name }` | The renamed group |
| `DELETE /api/groups/:id` | | `{ ungroupedCategories }`; its categories become ungrouped |
| `PUT /api/groups/order` | `{ ids: [...] }` | All groups; listed ids first |

## Days and values

| Method and path | Body / query | Result |
|-----------------|--------------|--------|
| `GET /api/days/:date` | | `{ date, values, reflections }` |
| `PUT /api/days/:date/values/:categoryId` | `{ value }` | `{ date, categoryId, value }` |
| `GET /api/days` | `?from=&to=&categoryId=&before=&limit=` | `{ days: [{ date, values }], nextBefore }` |
| `GET /api/values` | `?categoryId=&from=&to=` | `{ categoryId, from, to, points: [{ date, value }] }` |

- `values` in a day is keyed by category id and contains every active category;
  `null` means not recorded. For booleans, `false` ("no") is different from `null`.
- `reflections` is keyed by the id of each reflecting category:
  `{ date: <previous day>, value: <text or null> }`.
- `PUT` with `value: null` (or empty text) clears the value. Writing to an archived
  category returns 409 `category_archived`.
- `GET /api/days` lists days that have at least one value for an active category,
  newest first. Pass `nextBefore` as `before` to fetch the next page.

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
`GET /api/days?from=&to=` for "filled in".
