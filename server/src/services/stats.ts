import { addDays } from '@shared/dates';
import type { StatsResponse } from '@shared/types';
import type { Db } from '../db/database';
import { listCategories } from './categories';

export const STAT_PERIODS = [7, 30, 365] as const;

/**
 * Average of each active rating category over the last 7, 30 and 365 days
 * up to and including `today`. Days without a value are left out, not counted
 * as zero; `average` is null when there is no value in the period.
 */
export function getStats(db: Db, today: string): StatsResponse {
  const stmt = db.prepare(
    `SELECT avg(num_value) AS average, count(num_value) AS count FROM entry_value
     WHERE category_id = ? AND date >= ? AND date <= ? AND num_value IS NOT NULL`,
  );
  const averages = listCategories(db)
    .filter((c) => c.kind === 'rating')
    .map((c) => ({
      categoryId: c.id,
      periods: STAT_PERIODS.map((days) => {
        const row = stmt.get(c.id, addDays(today, -(days - 1)), today) as { average: number | null; count: number };
        return {
          days,
          average: row.average === null ? null : Math.round(row.average * 100) / 100,
          count: row.count,
        };
      }),
    }));
  return { today, averages };
}
