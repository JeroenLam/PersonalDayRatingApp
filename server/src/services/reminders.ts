import { DEFAULT_REMINDER_MESSAGE } from '@shared/fields';
import type { Reminder } from '@shared/types';
import type { ReminderCreateInput, ReminderUpdateInput } from '@shared/validation';
import { reminderCreateSchema, reminderUpdateSchema } from '@shared/validation';
import { nowIso, type Db } from '../db/database';
import { notFound } from '../errors';
import { renderReminderMessage } from './reminderMessage';
import { sendToAllDevices, type PushSender } from './push';
import { getSetting, setSetting } from './settings';

export const SETTING_TIME_ZONE = 'time_zone';
/** A reminder is still sent if the server was busy or restarting, up to this late. */
export const LATE_WINDOW_MINUTES = 15;

interface ReminderRow {
  id: number;
  time: string;
  days: string;
  only_if_not_filled: number;
  message: string | null;
  enabled: number;
  last_sent_date: string | null;
  created_at: string;
  updated_at: string;
}

const toReminder = (r: ReminderRow): Reminder => ({
  id: r.id,
  time: r.time,
  days: r.days === '' ? [] : r.days.split(',').map(Number),
  onlyIfNotFilled: r.only_if_not_filled === 1,
  message: r.message,
  enabled: r.enabled === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export function listReminders(db: Db): Reminder[] {
  return (db.prepare('SELECT * FROM reminder ORDER BY time, id').all() as unknown as ReminderRow[]).map(toReminder);
}

function getRow(db: Db, id: number): ReminderRow {
  const row = db.prepare('SELECT * FROM reminder WHERE id = ?').get(id) as ReminderRow | undefined;
  if (!row) throw notFound('Reminder not found');
  return row;
}

export function createReminder(db: Db, raw: ReminderCreateInput): Reminder {
  const input = reminderCreateSchema.parse(raw);
  const now = nowIso();
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO reminder (time, days, only_if_not_filled, message, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(input.time, input.days.join(','), input.onlyIfNotFilled ? 1 : 0, input.message, input.enabled ? 1 : 0, now, now);
  return toReminder(getRow(db, Number(lastInsertRowid)));
}

export function updateReminder(db: Db, id: number, raw: ReminderUpdateInput): Reminder {
  const current = toReminder(getRow(db, id));
  const input = reminderUpdateSchema.parse(raw);
  const next = {
    time: input.time ?? current.time,
    days: input.days ?? current.days,
    onlyIfNotFilled: input.onlyIfNotFilled ?? current.onlyIfNotFilled,
    message: input.message === undefined ? current.message : input.message,
    enabled: input.enabled ?? current.enabled,
  };
  // A new time may fall later today: allow it to be sent again.
  const resetSent = next.time !== current.time || (next.enabled && !current.enabled);
  db.prepare(
    `UPDATE reminder SET time = ?, days = ?, only_if_not_filled = ?, message = ?, enabled = ?, updated_at = ?
     ${resetSent ? ', last_sent_date = NULL' : ''} WHERE id = ?`,
  ).run(next.time, next.days.join(','), next.onlyIfNotFilled ? 1 : 0, next.message, next.enabled ? 1 : 0, nowIso(), id);
  return toReminder(getRow(db, id));
}

export function deleteReminder(db: Db, id: number): void {
  getRow(db, id);
  db.prepare('DELETE FROM reminder WHERE id = ?').run(id);
}

/** The time zone reminder times are in: the user's browser zone once known, else the server's. */
export function getTimeZone(db: Db): string {
  return getSetting(db, SETTING_TIME_ZONE) ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function setTimeZone(db: Db, timeZone: string): void {
  setSetting(db, SETTING_TIME_ZONE, timeZone);
}

export interface LocalMoment {
  date: string;
  /** HH:MM */
  time: string;
  /** 0 = Monday … 6 = Sunday */
  weekday: number;
}

const WEEKDAY_INDEX: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** Wall-clock date, time and weekday of `now` in a time zone. */
export function localMoment(now: Date, timeZone: string): LocalMoment {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    weekday: WEEKDAY_INDEX[parts.weekday!]!,
  };
}

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Whether a reminder should go out at this local moment (and has not yet today). */
export function isDue(reminder: Reminder, lastSentDate: string | null, at: LocalMoment): boolean {
  if (!reminder.enabled || !reminder.days.includes(at.weekday) || lastSentDate === at.date) return false;
  const late = minutes(at.time) - minutes(reminder.time);
  return late >= 0 && late < LATE_WINDOW_MINUTES;
}

const dayHasValues = (db: Db, date: string) => !!db.prepare('SELECT 1 FROM day WHERE date = ?').get(date);

/**
 * Names of the active required categories without a value on `date`, in
 * display order. Yes/no properties are "no" unless marked yes, so they are
 * never missing.
 */
export function missingRequired(db: Db, date: string): string[] {
  const rows = db
    .prepare(
      `SELECT c.name FROM category c
       LEFT JOIN entry_value v ON v.category_id = c.id AND v.date = ?
       LEFT JOIN category_group g ON g.id = c.group_id
       WHERE c.required = 1 AND c.kind <> 'boolean' AND c.archived_at IS NULL AND v.category_id IS NULL
       ORDER BY COALESCE(g.sort_order, c.sort_order), g.id IS NOT NULL, c.sort_order, c.id`,
    )
    .all(date) as { name: string }[];
  return rows.map((r) => r.name);
}

const hasRequired = (db: Db) =>
  !!db.prepare(`SELECT 1 FROM category WHERE required = 1 AND kind <> 'boolean' AND archived_at IS NULL`).get();

/**
 * Whether a day still needs filling in: a required category has no value, or,
 * when no category is required, nothing has been recorded at all.
 */
export function dayIsComplete(db: Db, date: string): boolean {
  return hasRequired(db) ? missingRequired(db, date).length === 0 : dayHasValues(db, date);
}

/** Reminder text, followed by the required categories still missing. */
export function reminderBody(message: string | null, missing: string[]): string {
  const base = message || DEFAULT_REMINDER_MESSAGE;
  return missing.length === 0 ? base : `${base}\nStill to fill in: ${missing.join(', ')}`;
}

export interface ReminderRun {
  due: number;
  skippedFilled: number;
  sent: number;
}

/**
 * Send every reminder that is due now. Each reminder is marked as sent for the
 * day before sending, so a slow push service never causes a duplicate.
 */
export async function runDueReminders(
  db: Db,
  send: PushSender,
  now = new Date(),
  onError?: (err: unknown) => void,
): Promise<ReminderRun> {
  const at = localMoment(now, getTimeZone(db));
  const rows = db.prepare('SELECT * FROM reminder WHERE enabled = 1').all() as unknown as ReminderRow[];
  const run: ReminderRun = { due: 0, skippedFilled: 0, sent: 0 };
  for (const row of rows) {
    const reminder = toReminder(row);
    if (!isDue(reminder, row.last_sent_date, at)) continue;
    run.due++;
    db.prepare('UPDATE reminder SET last_sent_date = ? WHERE id = ?').run(at.date, row.id);
    if (reminder.onlyIfNotFilled && dayIsComplete(db, at.date)) {
      run.skippedFilled++;
      continue;
    }
    const message = reminder.message && renderReminderMessage(db, reminder.message, at.date);
    const body = reminderBody(message, missingRequired(db, at.date));
    const result = await sendToAllDevices(
      db,
      send,
      { title: 'Day Rater Diary', body, url: '/', tag: `reminder-${at.date}` },
      onError,
    );
    run.sent += result.sent;
  }
  return run;
}

/** Check for due reminders every 30 seconds. Returns a function that stops it. */
export function startReminderScheduler(db: Db, send: PushSender, log: { error: (obj: unknown, msg: string) => void }): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runDueReminders(db, send, new Date(), (err) => log.error({ err }, 'Push notification failed'));
    } catch (err) {
      log.error({ err }, 'Reminder check failed');
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), 30_000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
