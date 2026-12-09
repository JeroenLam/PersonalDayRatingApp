/** Display helpers for `YYYY-MM-DD` dates in the user's locale. */

function toLocalDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
}

export function formatLongDate(date: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(
    toLocalDate(date),
  );
}

export function formatShortDate(date: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).format(
    toLocalDate(date),
  );
}

export function formatMonth(month: string): string {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(toLocalDate(`${month}-01`));
}

/** Narrow weekday names, Monday first. */
export function weekdayNames(): string[] {
  const fmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2024, 0, 1 + i, 12)));
}

/** Short and long month names, January first. */
export function monthNames(): { short: string; long: string }[] {
  const short = new Intl.DateTimeFormat(undefined, { month: 'short' });
  const long = new Intl.DateTimeFormat(undefined, { month: 'long' });
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(2024, i, 1, 12);
    return { short: short.format(d), long: long.format(d) };
  });
}

/** "today", "yesterday", "tomorrow" or null. */
export function relativeDay(date: string, today: string): string | null {
  const diff = Math.round((toLocalDate(date).getTime() - toLocalDate(today).getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  return null;
}

/** Compact date for chart axes: "3 Feb", or "3 Feb 2026" with the year. */
export function formatAxisDate(date: string, withYear = false): string {
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) }).format(
    toLocalDate(date),
  );
}
