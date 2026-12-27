# Personal Day Rating App

A self-hosted, single-user daily diary that runs in Docker and installs as a PWA
on your phone. Track daily ratings (day score, sleep score), yes/no properties
(was sick, worked from home), tag lists (emotions, activities: pick several
per day) and free text (goals for tomorrow, reflection), each with its own
Material Design icon, and set goals such as "exercise on 3 days a week" with
progress and streaks. The summary shows which days are missing and colours a
month calendar or a whole-year "Year in Pixels" grid by any rating, yes/no
property or tag. All data stays in a SQLite file on your own server.

See [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md), [`docs/PLAN.md`](docs/PLAN.md) and the [API reference](docs/API.md).

## Installation

You need a machine at home with Docker and Docker Compose (a NAS, a Raspberry
Pi 4 or newer, or any Linux box). For use on a phone you also need HTTPS
through a reverse proxy (step 4).

The source is at <https://github.com/JeroenLam/PersonalDayRatingApp>. CI
publishes a ready image for amd64 and arm64 (Raspberry Pi) to the public
registry as `ghcr.io/jeroenlam/personaldayratingapp` on every push, so you do
not need to build anything and no login is needed to pull it.

### 1. Get the compose file

```sh
mkdir personal-day-rating-app && cd personal-day-rating-app
curl -fsSLO https://raw.githubusercontent.com/JeroenLam/PersonalDayRatingApp/HEAD/docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/JeroenLam/PersonalDayRatingApp/HEAD/.env.example -o .env   # optional
```

Every setting in `.env` has a sensible default; edit it if you want to set
`DIARY_PASSWORD`, the port or the reverse-proxy options. To use the bundled
Caddy proxy from step 4, download `docker-compose.proxy.yml` the same way.

### 2. Start the app

```sh
docker compose pull
docker compose up -d
```

The app listens on port 8080 (`DIARY_PORT` changes that). Data is stored in the
`diary-data` volume. `docker compose logs -f` shows the log.

To keep the data in a folder on the host instead (for example on a NAS share),
mount it at `/data`, e.g. `./data:/data` (see the comment in
`docker-compose.yml`). The container makes the folder writable for the app on
start, whoever owns it; set `PUID`/`PGID` to your own ids to own the files
yourself. The app itself never runs as root.

### 3. First login

Open `http://<server>:8080`. Without `DIARY_PASSWORD` the password is
`changeme`; after logging in with it the app asks you to choose your own
password before it shows anything else. If you set `DIARY_PASSWORD` in `.env`,
that is the first password instead and no change is forced. You can change the
password later under Settings → Security.

### 4. HTTPS for your phone

Phones install the app, and receive reminders, only over HTTPS. Put the app
behind your reverse proxy and set `TRUST_PROXY=true`; see
[HTTPS with a reverse proxy](#https-with-a-reverse-proxy) below.

### 5. Install on your phone and turn on reminders

Open the HTTPS address on your phone, log in, and add the app to the home
screen ([Install on your phone](#install-on-your-phone)). Then open
Settings → Reminders in the installed app, tap *Turn on notifications* and add
your reminders ([Reminders](#reminders-notifications)).

### Image tags

| Tag | Contents |
|---|---|
| `latest` | Latest build of the default branch (use this) |
| `sha-<commit>` | One exact commit, to pin a version |
| `<branch>` | Latest build of a branch |
| `1.2.0`, `1.2`, `1` | A release, once a tag such as `v1.2.0` is pushed |

To build the image yourself instead of pulling it:

```sh
git clone https://github.com/JeroenLam/PersonalDayRatingApp.git
cd PersonalDayRatingApp
docker compose up -d --build
```

### Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `DIARY_PASSWORD` | (none) | Initial password, stored as a hash on first start. Empty: the default `changeme`, which must be changed at first login |
| `DIARY_RESET_PASSWORD` | `false` | `true` overwrites the stored password with `DIARY_PASSWORD` (or the default `changeme` when that is empty) and signs out all devices. Use it once if you forget the password, then set it back |
| `TRUST_PROXY` | `false` | Set to `true` behind a reverse proxy, so the app sees the real client IP and HTTPS |
| `PUID` / `PGID` | `1000` / `1000` | User and group that own the data files; the app runs as them. Set to your own ids (`id -u`, `id -g`) when `/data` is a host folder |
| `DIARY_PORT` | `8080` | Host port in `docker-compose.yml` |
| `HTTPS_PROXY` | (none) | Proxy for outgoing push notifications, if the server can only reach the internet through one |
| `PUSH_SUBJECT` | `mailto:day-rater-diary@example.com` | Contact (`mailto:` or `https:`) sent to push services with reminders. Use your own address |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. Diary content is never logged |

### HTTPS with a reverse proxy

A phone only installs the app over HTTPS, and the login cookie is only marked
`Secure` over HTTPS. The app itself speaks plain HTTP; put it behind your
reverse proxy and reach it from home or over WireGuard.

1. Give the app a host name that resolves on your LAN and VPN (for example
   `diary.home.example.com`) and a certificate your phone trusts (for example
   from Let's Encrypt with a DNS challenge, which works without opening ports).
2. Set `TRUST_PROXY=true`.
3. Do not publish port 8080 beyond the proxy.

[`docker-compose.proxy.yml`](docker-compose.proxy.yml) is a ready example with
Caddy:

```sh
DIARY_HOST=diary.home.example.com docker compose -f docker-compose.proxy.yml up -d --build
```

With nginx, the essential part is:

```nginx
server {
    listen 443 ssl;
    server_name diary.home.example.com;
    # ssl_certificate ... ; ssl_certificate_key ... ;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Install on your phone

Open the HTTPS address in the phone's browser and log in.

- **Android (Chrome):** menu → *Install app* (or *Add to Home screen*). The
  app also offers an *Install app* button under Settings.
- **iPhone/iPad (Safari):** Share → *Add to Home Screen*. The app shows a hint
  for this the first time.

The installed app opens full screen and keeps you logged in. It needs a
connection to your server (at home or over WireGuard) to load and save data.

**Layout and size.** Phones get the phone layout automatically: one column,
the menu at the bottom, and everything enlarged to about the width of a
regular phone screen (at least 110%). This also works on phones that report a
wide screen, such as large or foldable phones, landscape, a small display zoom
or "desktop site" mode. To change it, go to Settings → *Appearance and app*:

- *Layout on this device*: Automatic, Phone (always), or Standard (adapts to
  the window width, as on a computer).
- *Size on this device*: Automatic, 100%, 115%, 130% or 150%.

Both are stored in the browser, so each device keeps its own choice.

## Categories and groups

Settings → *Categories and groups* shows everything you track as a tree, like
the `tree` command:

```
  Day score
  Sleep score
▣ Health          (tinted group row: +, rename, width, move, delete)
├── Was sick
├── Ate healthy
└── Did exercise
▣ Work
├── …
  Goals for tomorrow
  Reflection
```

The tree shows the order of the day page. Groups and categories without a
group sit on the same top level, so the arrows move an ungrouped category
past a group just like past another category. A group's own categories hang
below it and move within the group. Group rows are tinted; categories use the
plain background. Tap a category to edit it (including which group it is in),
or use the *+* on a group to add a category to it. Ungrouped yes/no properties
next to each other share one compact card on the day page.

**Layout.** On wide screens the day page has two columns. Each category has a
*Full width* option in its editor (text fields start full width, everything
else half), and each group has a width button (↔) in the tree. A full-width
group places its own categories side by side in two columns, following the
same option. Phones always use one column.

**Ratings** are entered with number buttons or, if you choose *Input → Slider*
in the editor, with a slider that shows the numbers of its scale. An empty
slider reads *Not set*; slide or tap it to record a value. Ranges of more than
11 values always use a slider.

**Tag lists** (type *Tag list*) hold several choices per day, e.g. *Emotions*
(happy, anxious, tired) or *Activities* (gym, friends, gaming). Add the tags in
the category's editor, where each can be renamed, moved, given a colour or an
icon, and archived; on the day page, tap chips to choose them and use *New tag*
to add one on the spot. Archived tags disappear from the day page but stay in
your history. History shows the chosen tags, the summary calendar can
highlight one tag like a yes/no property, and the CSV export lists them as
`Gym; Friends`.

## Search

The search box at the top of History finds notes in any text category. Type
one or more words: entries containing all of them are listed newest first with
the date, the category and a snippet with the matches highlighted; tap one to
open that day. Case and accents do not matter (*cafe* finds *Café*), words
also match longer words (*walk* finds *walking*), and `"quoted words"` match as
a phrase. The From, To and Category filters narrow the search. Clear the box to
get the normal History list back.

## Trends and reports

*Trends* plots each rating over 7 days, 30 days, a year or a custom range,
with its averages. Below the charts:

- *Yes/no properties* has a card per active yes/no property: how often it was
  yes, e.g. *"40% Yes on 12 of 30 days"*, and a bar per week (periods up to 92
  days) or per month (longer periods) with the yes days over the days
  recorded. Only days with something recorded count; on those, a property you
  did not mark yes counts as no. *Show counts as a table* lists the numbers.
- *Averages by weekday* shows a bar per weekday for each rating ("Mondays
  average 5.8") over the same range, and names the highest and lowest weekday.

The *Reports* button on Trends opens a report for a week (Monday to Sunday),
month or year: how many days you filled in, each rating's average, highest and
lowest day, how often each yes/no property was marked yes, and your best and
worst day (by the average of all ratings, each relative to its own scale).
Use the arrows to move to the previous or next period.

## Insights

The **Insights** section at the bottom of the Trends page shows which yes/no
properties and ratings go together in your entries, for the last 30 or 90
days, the last year or all time. For each rating and property it compares the
average rating on days marked yes with days that are not, e.g. *"Sleep score
averages 1.4 higher on days with "Did exercise""*, and lists the biggest
higher and lower differences. Pairs of ratings that tend to go up and down
together (or in opposite directions) are listed with their correlation.
Only days with something recorded count, and a pair needs at least 5 days on
each side; pairs with less data are left out and can be shown as uncertain.
Going together does not mean one causes the other, and the app gives no
medical interpretation.

## Goals and streaks

Settings → *Goals* sets targets for yes/no properties and ratings, for
example *Did exercise on 3 days a week*, *Ate healthy every day* or
*Day score ≥ 7 on 5 days a month*:

- **Category:** any yes/no property (counts the days marked yes) or rating
  (choose *At least* or *At most* and a value).
- **How often:** every day, per week (Monday to Sunday) or per month, with the
  number of days per week or month.

The day page shows the progress of each goal in that day's week or month
(e.g. "2/3 this week") and updates as you fill in the day. The summary page
lists every goal with its progress, its current streak (weeks, months or days
in a row that reached the target; the period still in progress does not break
it) and its longest streak. Goals can be edited, archived (kept but hidden),
restored and deleted. "Today" follows the time zone used for reminders.

## Reminders (notifications)

Settings → Reminders sets daily notifications:

- **Time and frequency:** every day, weekdays, weekend, or chosen days. Add as
  many reminders as you like, for example one in the evening and a catch-up
  in the morning.
- **Only if the day is not complete:** skips the reminder once the day is
  complete. Mark categories as **required** (the *Required* checkbox in a
  category's editor) and a day is complete only when every required category
  has a value. Yes/no properties are "no" unless you mark them yes, so they
  are never missing and cannot be required. Without required categories, a
  day is complete once anything is recorded.
- **Missing items:** while required categories are empty, every reminder ends
  with "Still to fill in: …" naming them. It goes to every device that turned
  notifications on. The day page shows the same list at the top, and marks
  required fields with a red *.
- **Message:** optional text instead of the default.
- **Yesterday's goals:** tick *Include “Goals for tomorrow” from the day
  before*, for example on a morning reminder, and the notification shows what
  you wrote the evening before. The line is left out when you wrote nothing.
- **Other fields:** *Insert a field* puts any category in the message, using
  Jinja-like tags such as `{{ yesterday.Sleep score | default("-") }}` or
  `{% if Day score %}Already rated{% endif %}` (see
  [docs/API.md](docs/API.md#reminders-and-notifications)). What you include
  is visible wherever the notification shows, such as your lock screen.

Each device turns notifications on for itself with *Turn on notifications*
(and can send a test). They arrive even when the app is closed.

What it needs:

- **HTTPS** (see the reverse proxy above).
- **iPhone/iPad:** iOS 16.4 or later, and the app added to the Home Screen;
  turn notifications on from the installed app.
- **Outgoing internet access from the server** to the browsers' push services
  (`fcm.googleapis.com` for Chrome/Android, `web.push.apple.com` for Safari/iOS,
  `updates.push.services.mozilla.com` for Firefox). Notifications go through
  these services; they contain only the reminder text (with any
  diary fields you included), encrypted for your device. Your phone does not need to reach your server to receive them.
  If the server can only go out through a proxy, set `HTTPS_PROXY`.

Times follow the time zone of the browser where you last opened the reminder
settings. A reminder that could not be sent on time (server restarting) is
still sent up to 15 minutes late.

## Troubleshooting

**`unable to open database file` or `/data is not writable`.** The app cannot
write to the data folder. Update to the current image, which fixes the
ownership of `/data` on start. If your compose file sets `user:`, remove it (use
`PUID`/`PGID` instead) or make the host folder writable for that user:
`sudo chown -R <uid>:<gid> ./data`.

On a network share (NFS, SMB) the container usually cannot change owners; it
then says so in the log and uses the folder's permissions. Set `PUID`/`PGID`
to the user and group that may write the share, or make the folder writable
for uid 1000.

**Everything looks too small (or too large) on my phone.** Settings →
*Appearance and app* → choose *Phone* layout and a larger *Size*. The choice
applies to that device only.

**Reminders do not arrive.** Use *Send test notification* in Settings →
Reminders. If it reports failures, `docker compose logs` shows why; usually
the server cannot reach the push services (see [Reminders](#reminders-notifications)).

## Updating

```sh
docker compose pull && docker compose up -d
```

Database migrations run automatically on start. Make a backup first (below).
See [CHANGELOG.md](CHANGELOG.md) for what changed.

## Export, import and backup

**Export.** Settings → Your data has *Export CSV* (one row per day, one column
per category, booleans as `yes`/`no`, tag lists as `Gym; Friends`) and
*Export JSON* (categories, groups, tag options, goals, settings and all values,
which can be imported again). Exports never contain the password.

**Printable report.** Settings → Your data → *Printable report* (also linked
at the bottom of Trends) shows a chosen period on one page, for example to
share with a doctor or therapist: averages, lowest and highest values and a
chart per rating, yes and no days per yes/no property, and, if you tick
*Include text entries*, your text entries per day. *Print / save as PDF*
opens the browser's print dialog; choose "Save as PDF" to get a file. The
printed version shows only the report, black on white, on A4 or Letter. It
lists your data only, without interpretation.

**Import (restore from a JSON export).** Settings → Import and backups →
choose the JSON file. The app checks it and shows what it contains (categories,
groups, days, date range) before anything changes. Then choose:

- *Merge: add what is missing*: categories and groups are matched by name,
  missing ones are added, and values are added for empty fields. When a day
  already has a different value, choose *Keep my current values* or *Use the
  imported values*.
- *Replace everything*: all categories, groups and days are replaced by the
  file's. A backup of the current database is made first. Your password,
  reminders and devices stay.

An import either completes or changes nothing. Exports from older versions are
converted; a file from a newer version asks you to update the app first.

**Automatic backups.** The app copies the database into `/data/backups`
(inside the `diary-data` volume) every day, as `diary-<date>-<time>.db` (UTC),
and keeps the newest 14. Settings → Import and backups shows the last backup,
lets you choose *Daily*, *Weekly* or *Off* and how many to keep, has *Back up
now*, and lists the backups for download. Keep a copy somewhere else too: the
backups live on the same disk.

**Backup from the command line.** All data lives in `/data/diary.db` inside
the `diary-data` volume. Make a consistent copy while the app keeps running:

```sh
docker compose exec diary npm run backup --silent
# prints e.g. /data/backups/diary-2026-12-03-21-00-00.db
docker compose cp diary:/data/backups/diary-2026-12-03-21-00-00.db ./
```

The script uses SQLite's `VACUUM INTO`, so the copy is consistent even while
you are writing in the diary. Pass a path to choose the target
(`npm run backup -- /data/my-backup.db`). Backups in `/data/backups` count
towards the number the app keeps.

**Restore a backup.** Download it in Settings (or copy it out with
`docker compose cp diary:/data/backups/<name> ./`), then put it in place of the
database:

```sh
docker compose stop diary
docker compose cp ./diary-2026-12-03-21-00-00.db diary:/data/diary.db
docker compose run --rm --entrypoint sh diary -c 'rm -f /data/diary.db-wal /data/diary.db-shm'
docker compose start diary
```

A backup contains the password hash from when it was taken: log in with the
password that was valid then, or start once with `DIARY_RESET_PASSWORD=true`.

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
scripts/smoke-test-image.sh <image>   # first-run checks against a built Docker image (also run by CI)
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
| `e2e/` | Playwright end-to-end tests, including an axe accessibility scan |
| `scripts/` | Icon generation, build-time asset compression, Docker image smoke test |
| `server/scripts/backup.cjs` | Online database backup (`npm run backup`); automatic backups and import are in `server/src/services/backups.ts` and `import.ts` |
| `docs/` | Requirements, plan and API reference |
