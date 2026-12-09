import { addDays, diffDays, isValidDate } from '@shared/dates';
import { PRINT_REPORT_MAX_DAYS, type PrintReportCategory, type PrintReportText } from '@shared/printReport';

export type ReportRange = '30' | '90' | '365' | 'custom';
export const REPORT_RANGE_OPTIONS: { value: ReportRange; label: string }[] = [
  { value: '30', label: '30 days' },
  { value: '90', label: '3 months' },
  { value: '365', label: '1 year' },
  { value: 'custom', label: 'Custom' },
];

export interface ReportSettings {
  range: ReportRange;
  from: string;
  to: string;
  /** Categories left out of the report (so new categories are included by default). */
  hidden: Set<number>;
  /** Whether text entries are printed. */
  includeText: boolean;
}

/**
 * Read the report settings from the URL query, so a chosen report can be
 * bookmarked or reloaded. Invalid or too long custom periods fall back to 30
 * days ending today.
 */
export function parseReportSettings(params: URLSearchParams, today: string): ReportSettings {
  const raw = params.get('range');
  const range = REPORT_RANGE_OPTIONS.some((o) => o.value === raw) ? (raw as ReportRange) : '30';
  const from = params.get('from');
  const to = params.get('to');
  let period: { from: string; to: string };
  if (
    range === 'custom' &&
    isValidDate(from) &&
    isValidDate(to) &&
    from <= to &&
    diffDays(from, to) + 1 <= PRINT_REPORT_MAX_DAYS
  ) {
    period = { from, to };
  } else {
    const days = range === 'custom' ? 30 : Number(range);
    period = { from: addDays(today, -(days - 1)), to: today };
  }
  const hidden = new Set(
    (params.get('hide') ?? '')
      .split(',')
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0),
  );
  return { range, ...period, hidden, includeText: params.get('text') === '1' };
}

/** Write changed settings back into a query string. */
export function reportQuery(settings: ReportSettings): URLSearchParams {
  const q = new URLSearchParams({ range: settings.range });
  if (settings.range === 'custom') (q.set('from', settings.from), q.set('to', settings.to));
  if (settings.hidden.size) q.set('hide', [...settings.hidden].sort((a, b) => a - b).join(','));
  if (settings.includeText) q.set('text', '1');
  return q;
}

/** Share of `part` in `total` as a whole percentage, or null when total is 0. */
export function percent(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 100) : null;
}

/** Average with at most one decimal; a dash when there is none. */
export const formatReportNumber = (n: number | null) =>
  n === null ? '–' : (Math.round(n * 10) / 10).toString();

/**
 * Text entries of the chosen categories grouped by day, oldest first; each
 * day lists its entries in category order.
 */
export function textEntriesByDay(
  categories: PrintReportText[],
): { date: string; entries: { categoryId: number; name: string; text: string }[] }[] {
  const days = new Map<string, { categoryId: number; name: string; text: string }[]>();
  for (const c of categories) {
    for (const e of c.entries) {
      const list = days.get(e.date) ?? [];
      list.push({ categoryId: c.categoryId, name: c.name, text: e.text });
      days.set(e.date, list);
    }
  }
  return [...days.keys()].sort().map((date) => ({ date, entries: days.get(date)! }));
}

/** Sort report categories like the given display order; unknown ones go last. */
export function inDisplayOrder<T extends PrintReportCategory>(categories: T[], order: number[]): T[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  return [...categories].sort(
    (a, b) => (rank.get(a.categoryId) ?? Infinity) - (rank.get(b.categoryId) ?? Infinity) || a.categoryId - b.categoryId,
  );
}
