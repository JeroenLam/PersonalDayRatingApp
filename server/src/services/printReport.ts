import { diffDays } from '@shared/dates';
import type { PrintReportCategory, PrintReportResponse } from '@shared/printReport';
import type { Db } from '../db/database';
import { listCategories } from './categories';

/**
 * Everything the printable report shows for [from, to], per active category:
 * rating values with average, lowest and highest; yes and no day counts; or
 * the text entries. Only data, no interpretation.
 *
 * A yes/no property is "no" unless marked yes, so on every day with any
 * recorded value it counts as no when not marked yes (FR-C4).
 */
export function getPrintReport(db: Db, from: string, to: string): PrintReportResponse {
  const recordedDays = (
    db.prepare('SELECT count(*) AS n FROM day WHERE date >= ? AND date <= ?').get(from, to) as { n: number }
  ).n;
  const ratingRows = db.prepare(
    `SELECT date, num_value AS value FROM entry_value
     WHERE category_id = ? AND date >= ? AND date <= ? AND num_value IS NOT NULL ORDER BY date`,
  );
  const yesCount = db.prepare(
    `SELECT count(*) AS n FROM entry_value
     WHERE category_id = ? AND date >= ? AND date <= ? AND bool_value = 1`,
  );
  const textRows = db.prepare(
    `SELECT date, text_value AS text FROM entry_value
     WHERE category_id = ? AND date >= ? AND date <= ? AND text_value IS NOT NULL ORDER BY date`,
  );

  // Tag lists are not part of the report (yet).
  const categories = listCategories(db)
    .filter((c) => c.kind !== 'tags')
    .map((c): PrintReportCategory => {
    const base = { categoryId: c.id, name: c.name, icon: c.icon };
    if (c.kind === 'rating') {
      const points = (ratingRows.all(c.id, from, to) as { date: string; value: number }[]).map((r) => ({
        date: r.date,
        value: r.value,
      }));
      const values = points.map((p) => p.value);
      const sum = values.reduce((s, v) => s + v, 0);
      return {
        ...base,
        kind: 'rating',
        minValue: c.minValue ?? 1,
        maxValue: c.maxValue ?? 10,
        count: values.length,
        average: values.length ? Math.round((sum / values.length) * 100) / 100 : null,
        lowest: values.length ? Math.min(...values) : null,
        highest: values.length ? Math.max(...values) : null,
        points,
      };
    }
    if (c.kind === 'boolean') {
      const yesDays = (yesCount.get(c.id, from, to) as { n: number }).n;
      return { ...base, kind: 'boolean', yesDays, noDays: Math.max(recordedDays - yesDays, 0) };
    }
    const entries = (textRows.all(c.id, from, to) as { date: string; text: string }[]).map((r) => ({
      date: r.date,
      text: r.text,
    }));
    return { ...base, kind: 'text', entries };
  });

  return { from, to, periodDays: diffDays(from, to) + 1, recordedDays, categories };
}
