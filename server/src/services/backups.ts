import fs from 'node:fs';
import path from 'node:path';
import {
  BACKUP_KEEP_DEFAULT,
  BACKUP_SCHEDULES,
  type BackupFile,
  type BackupSchedule,
  type BackupStatus,
} from '@shared/backup';
import type { Db } from '../db/database';
import { getSetting, setSetting } from './settings';

export const SETTING_BACKUP_SCHEDULE = 'backup_schedule';
export const SETTING_BACKUP_KEEP = 'backup_keep';
export const SETTING_BACKUP_LAST = 'backup_last_at';
/** When the last backup was due; the next one is due an interval later, so the time of day does not creep. */
export const SETTING_BACKUP_SLOT = 'backup_slot_at';

/**
 * Backup files: `diary-<UTC date and time>[-<label>].db`, the same names
 * `npm run backup` (server/scripts/backup.cjs) writes, so its copies are
 * listed and count towards the number kept as well.
 */
export const BACKUP_NAME_RE = /^diary-(\d{4}-\d{2}-\d{2})-(\d{2})-(\d{2})-(\d{2})(?:-[a-z0-9-]+)?\.db$/;

const HOUR = 60 * 60 * 1000;
const INTERVAL: Record<Exclude<BackupSchedule, 'off'>, number> = { daily: 24 * HOUR, weekly: 7 * 24 * HOUR };
/** How often the scheduler checks whether a backup is due. */
export const CHECK_INTERVAL_MS = 10 * 60 * 1000;

export const backupDir = (dataDir: string) => path.join(dataDir, 'backups');

const stamp = (now: Date) => now.toISOString().slice(0, 19).replace(/[:T]/g, '-');

export function getBackupSettings(db: Db): { schedule: BackupSchedule; keep: number } {
  const schedule = getSetting(db, SETTING_BACKUP_SCHEDULE) as BackupSchedule | null;
  const keep = Number(getSetting(db, SETTING_BACKUP_KEEP));
  return {
    schedule: schedule && BACKUP_SCHEDULES.includes(schedule) ? schedule : 'daily',
    keep: Number.isInteger(keep) && keep > 0 ? keep : BACKUP_KEEP_DEFAULT,
  };
}

export function setBackupSettings(db: Db, input: { schedule?: BackupSchedule; keep?: number }): void {
  if (input.schedule) setSetting(db, SETTING_BACKUP_SCHEDULE, input.schedule);
  if (input.keep !== undefined) setSetting(db, SETTING_BACKUP_KEEP, String(input.keep));
}

/** Backups in `dir`, newest first. The time comes from the file name. */
export function listBackups(dir: string): BackupFile[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const files: BackupFile[] = [];
  for (const name of names) {
    const m = BACKUP_NAME_RE.exec(name);
    if (!m) continue;
    const stat = fs.statSync(path.join(dir, name), { throwIfNoEntry: false });
    if (!stat?.isFile()) continue;
    files.push({ name, size: stat.size, createdAt: `${m[1]}T${m[2]}:${m[3]}:${m[4]}.000Z` });
  }
  return files.sort((a, b) => (a.createdAt === b.createdAt ? b.name.localeCompare(a.name) : b.createdAt.localeCompare(a.createdAt)));
}

/**
 * Write a consistent, compacted copy of the database with `VACUUM INTO`
 * (safe while the app is in use). Never overwrites a file. Must not run
 * inside a transaction.
 */
export function createBackup(db: Db, dir: string, now = new Date(), label?: string): BackupFile {
  fs.mkdirSync(dir, { recursive: true, mode: 0o750 });
  const base = `diary-${stamp(now)}${label ? `-${label}` : ''}`;
  let name = `${base}.db`;
  for (let i = 2; fs.existsSync(path.join(dir, name)); i++) name = `${base}-${i}.db`;
  const target = path.join(dir, name);
  db.prepare('VACUUM INTO ?').run(target);
  setSetting(db, SETTING_BACKUP_LAST, now.toISOString());
  setSetting(db, SETTING_BACKUP_SLOT, now.toISOString());
  return listBackups(dir).find((b) => b.name === name) ?? { name, size: fs.statSync(target).size, createdAt: now.toISOString() };
}

/** Delete all but the newest `keep` backups. Returns the names deleted. */
export function pruneBackups(dir: string, keep: number): string[] {
  const old = listBackups(dir).slice(Math.max(keep, 1));
  for (const b of old) fs.rmSync(path.join(dir, b.name), { force: true });
  return old.map((b) => b.name);
}

/** The time the next backup is due after one that was due at `lastAt`, or null when due now. */
function nextDue(schedule: Exclude<BackupSchedule, 'off'>, lastAt: string | null, now: Date): number | null {
  const last = lastAt ? Date.parse(lastAt) : NaN;
  // Never backed up, or a last time in the future (the clock was changed): due now.
  if (Number.isNaN(last) || last > now.getTime()) return null;
  return last + INTERVAL[schedule];
}

export function isBackupDue(schedule: BackupSchedule, lastAt: string | null, now: Date): boolean {
  if (schedule === 'off') return false;
  const due = nextDue(schedule, lastAt, now);
  return due === null || now.getTime() >= due;
}

/** Make a backup when one is due, then delete the oldest beyond the number kept. */
export function runScheduledBackup(db: Db, dir: string, now = new Date()): BackupFile | null {
  const { schedule, keep } = getBackupSettings(db);
  if (schedule === 'off') return null;
  const slot = getSetting(db, SETTING_BACKUP_SLOT) ?? getSetting(db, SETTING_BACKUP_LAST);
  if (!isBackupDue(schedule, slot, now)) return null;
  const file = createBackup(db, dir, now);
  // Checked soon after the time it was due (not after a long downtime): keep that time of day.
  const due = nextDue(schedule, slot, now);
  if (due !== null && now.getTime() - due < INTERVAL[schedule]) setSetting(db, SETTING_BACKUP_SLOT, new Date(due).toISOString());
  pruneBackups(dir, keep);
  return file;
}

export function backupStatus(db: Db, dir: string): BackupStatus {
  return {
    ...getBackupSettings(db),
    lastBackupAt: getSetting(db, SETTING_BACKUP_LAST),
    directory: dir,
    backups: listBackups(dir),
  };
}

/** Check for a due backup now and every 10 minutes. Returns a function that stops it. */
export function startBackupScheduler(
  db: Db,
  dir: string,
  log: { info: (msg: string) => void; error: (obj: unknown, msg: string) => void },
  clock: () => Date = () => new Date(),
): () => void {
  const tick = () => {
    try {
      const file = runScheduledBackup(db, dir, clock());
      if (file) log.info(`Automatic backup written: ${file.name}`);
    } catch (err) {
      log.error({ err }, 'Automatic backup failed');
    }
  };
  const timer = setInterval(tick, CHECK_INTERVAL_MS);
  timer.unref();
  tick();
  return () => clearInterval(timer);
}
