import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { migrate, openDatabase } from '../src/db/database';
import { seedIfEmpty } from '../src/seed';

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

  // Never overwrites an existing file.
  expect(() => run([target])).toThrow();
  live.close();
});
