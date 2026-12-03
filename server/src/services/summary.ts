import { addDays, dateRange } from '@shared/dates';
import type { SummaryResponse } from '@shared/types';
import type { Db } from '../db/database';
import { getSetting, setSetting, SETTING_TRACKING_START } from './settings';

/** The explicit tracking start date, or null when the default (first entry) is used. */
export function getTrackingStart(db: Db): string | null {
  return getSetting(db, SETTING_TRACKING_START);
}

export function setTrackingStart(db: Db, date: string | null): void {
  setSetting(db, SETTING_TRACKING_START, date);
}

function firstEntryDate(db: Db): string | null {
  const row = db.prepare('SELECT MIN(date) AS first FROM entry_value').get() as { first: string | null };
  return row.first;
}

/**
 * Completeness from the tracking start date up to yesterday. A day is filled in
 * when it has any recorded value (FR-S2). Today and future days never count as
 * missing (FR-S3).
 */
export function getSummary(db: Db, today: string): SummaryResponse {
  const explicit = getTrackingStart(db);
  const start = explicit ?? firstEntryDate(db);
  const yesterday = addDays(today, -1);
  const todayFilled = !!db.prepare('SELECT 1 FROM entry_value WHERE date = ? LIMIT 1').get(today);

  if (!start || start > yesterday) {
    return {
      trackingStartDate: start,
      trackingStartIsDefault: explicit === null,
      today,
      countedDays: 0,
      filledDays: 0,
      missingDates: [],
      todayFilled,
    };
  }

  const filled = new Set(
    (
      db
        .prepare('SELECT DISTINCT date FROM entry_value WHERE date >= ? AND date <= ?')
        .all(start, yesterday) as { date: string }[]
    ).map((r) => r.date),
  );
  const counted = dateRange(start, yesterday);
  const missingDates = counted.filter((d) => !filled.has(d)).reverse();
  return {
    trackingStartDate: start,
    trackingStartIsDefault: explicit === null,
    today,
    countedDays: counted.length,
    filledDays: counted.length - missingDates.length,
    missingDates,
    todayFilled,
  };
}
