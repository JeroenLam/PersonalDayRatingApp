# Changelog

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
