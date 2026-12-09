import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { migrate, openDatabase } from '../src/db/database';
import { seedIfEmpty } from '../src/seed';
import {
  CHECK_INTERVAL_MS,
  createBackup,
  getBackupSettings,
  isBackupDue,
  listBackups,
  pruneBackups,
  runScheduledBackup,
  setBackupSettings,
  startBackupScheduler,
} from '../src/services/backups';
import { createTestApp, TEST_PASSWORD, type TestContext } from './helpers';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const script = path.resolve(__dirname, '../scripts/backup.cjs');
let dir: string;
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const run = (args: string[]) =>
  execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', script, ...args], {
    env: { ...process.env, DATA_DIR: dir },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

it('backs up a database that is open and in use', () => {
  dir = mkdtempSync(path.join(tmpdir(), 'diary-backup-'));
  const live = openDatabase(path.join(dir, 'diary.db'));
  migrate(live);
  seedIfEmpty(live);
  live.prepare("INSERT INTO day (date, created_at, updated_at) VALUES ('2026-01-01', 'x', 'x')").run();

  const target = run([]);
  expect(target).toMatch(/backups[/\\]diary-[\d-]+\.db$/);
  const copy = openDatabase(target);
  expect(copy.prepare('SELECT count(*) AS n FROM category').get()).toEqual({ n: 10 });
  expect(copy.prepare('SELECT date FROM day').all()).toEqual([{ date: '2026-01-01' }]);
  copy.close();
  // The app lists the script's backups too.
  expect(listBackups(path.join(dir, 'backups')).map((b) => b.name)).toEqual([path.basename(target)]);

  // Never overwrites an existing file.
  expect(() => run([target])).toThrow();
  live.close();
});

describe('automatic backups', () => {
  const setup = () => {
    dir = mkdtempSync(path.join(tmpdir(), 'diary-backup-'));
    const db = openDatabase(':memory:');
    migrate(db);
    seedIfEmpty(db);
    return { db, backups: path.join(dir, 'backups') };
  };

  it('backs up daily by default and keeps the newest 14, tested with a fake clock', () => {
    const { db, backups } = setup();
    expect(getBackupSettings(db)).toEqual({ schedule: 'daily', keep: 14 });
    // Check every 10 minutes for 20 days, starting at 21:00 UTC.
    const start = Date.parse('2026-03-01T21:00:00Z');
    const made: string[] = [];
    for (let t = start; t < start + 20 * DAY; t += CHECK_INTERVAL_MS) {
      const file = runScheduledBackup(db, backups, new Date(t));
      if (file) made.push(file.name);
    }
    // One a day, at the same time of day.
    expect(made).toHaveLength(20);
    expect(made[0]).toBe('diary-2026-03-01-21-00-00.db');
    expect(made[19]).toBe('diary-2026-03-20-21-00-00.db');
    expect(made.every((n) => n.endsWith('-21-00-00.db'))).toBe(true);

    // After the server was down for two days, a backup is made at once, and then daily from that time.
    const later = start + 22 * DAY + 3 * HOUR + 5 * 60 * 1000;
    expect(runScheduledBackup(db, backups, new Date(later))?.name).toBe('diary-2026-03-24-00-05-00.db');
    expect(runScheduledBackup(db, backups, new Date(later + DAY - CHECK_INTERVAL_MS))).toBeNull();
    expect(runScheduledBackup(db, backups, new Date(later + DAY))?.name).toBe('diary-2026-03-25-00-05-00.db');
    const kept = listBackups(backups).map((b) => b.name);
    expect(kept.slice(2)).toEqual(made.slice(8).reverse());
    expect(readdirSync(backups)).toHaveLength(14);
    // The copies are complete databases.
    const copy = openDatabase(path.join(backups, kept[0]!));
    expect(copy.prepare('SELECT count(*) AS n FROM category').get()).toEqual({ n: 10 });
    copy.close();
  });

  it('follows the schedule and number kept', () => {
    const { db, backups } = setup();
    setBackupSettings(db, { schedule: 'weekly', keep: 2 });
    const start = Date.parse('2026-03-01T08:00:00Z');
    let count = 0;
    for (let t = start; t < start + 30 * DAY; t += HOUR) if (runScheduledBackup(db, backups, new Date(t))) count++;
    expect(count).toBe(5); // days 0, 7, 14, 21, 28
    expect(listBackups(backups)).toHaveLength(2);

    setBackupSettings(db, { schedule: 'off' });
    expect(runScheduledBackup(db, backups, new Date(start + 90 * DAY))).toBeNull();
    expect(isBackupDue('daily', null, new Date())).toBe(true);
    // A last backup "in the future" (the clock was changed) does not stop backups.
    expect(isBackupDue('daily', '2026-03-02T00:00:00Z', new Date('2026-03-01T00:00:00Z'))).toBe(true);
  });

  it('runs the scheduler, never overwrites, and lists and prunes only backup files', () => {
    const { db, backups } = setup();
    const logs: string[] = [];
    const stop = startBackupScheduler(
      db,
      backups,
      { info: (m) => logs.push(m), error: () => undefined },
      () => new Date('2026-04-01T10:00:00Z'),
    );
    stop();
    expect(logs).toEqual(['Automatic backup written: diary-2026-04-01-10-00-00.db']);
    expect(createBackup(db, backups, new Date('2026-04-01T10:00:00Z')).name).toBe('diary-2026-04-01-10-00-00-2.db');
    writeFileSync(path.join(backups, 'diary-2026-03-01-10-00-00.db'), 'x');
    writeFileSync(path.join(backups, 'notes.txt'), 'x');
    expect(listBackups(backups).map((b) => b.name)).toEqual([
      'diary-2026-04-01-10-00-00.db',
      'diary-2026-04-01-10-00-00-2.db',
      'diary-2026-03-01-10-00-00.db',
    ]);
    expect(pruneBackups(backups, 1)).toEqual(['diary-2026-04-01-10-00-00-2.db', 'diary-2026-03-01-10-00-00.db']);
    expect(readdirSync(backups).sort()).toEqual(['diary-2026-04-01-10-00-00.db', 'notes.txt']);
  });
});

describe('backup API', () => {
  it('shows the status, backs up now, downloads and changes settings', async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'diary-backup-'));
    const t = await createTestApp({ seed: true, config: { dataDir: dir } });
    const empty = await t.call('GET', '/api/backups');
    expect(empty.body).toEqual({
      schedule: 'daily',
      keep: 14,
      lastBackupAt: null,
      directory: path.join(dir, 'backups'),
      backups: [],
    });

    const made = await t.call('POST', '/api/backups');
    expect(made.status).toBe(200);
    expect(made.body.file.name).toMatch(/^diary-[\d-]+\.db$/);
    expect(made.body.status.lastBackupAt).not.toBeNull();
    expect(made.body.status.backups).toHaveLength(1);

    const res = await t.app.inject({
      method: 'GET',
      url: `/api/backups/${made.body.file.name}`,
      headers: { cookie: await cookie(t) },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toBe(`attachment; filename="${made.body.file.name}"`);
    expect(res.rawPayload.subarray(0, 15).toString()).toBe('SQLite format 3');
    expect((await t.call('GET', '/api/backups/..%2Fdiary.db')).status).toBe(404);
    expect((await t.call('GET', '/api/backups/diary-2020-01-01-00-00-00.db')).status).toBe(404);

    const changed = await t.call('PUT', '/api/backups/settings', { schedule: 'weekly', keep: 3 });
    expect(changed.body).toMatchObject({ schedule: 'weekly', keep: 3 });
    expect((await t.call('PUT', '/api/backups/settings', { keep: 0 })).status).toBe(400);
    expect((await t.call('PUT', '/api/backups/settings', { schedule: 'hourly' })).status).toBe(400);
    expect((await t.call('PUT', '/api/backups/settings', {})).status).toBe(400);
  });
});

async function cookie(t: TestContext): Promise<string> {
  const res = await t.app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: TEST_PASSWORD } });
  return `diary_session=${res.cookies[0]!.value}`;
}
