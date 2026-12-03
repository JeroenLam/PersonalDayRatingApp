import { booleanColor, ratingColor } from '@shared/colors';
import { dateRange, firstOfMonth, lastOfMonth, weekdayMondayFirst } from '@shared/dates';
import type { RecordedValue } from '@shared/types';

/** What the calendar highlights. */
export type CalendarMode =
  | { type: 'filled' }
  | { type: 'boolean'; name: string }
  | { type: 'rating'; name: string; min: number; max: number };

export interface Highlight {
  /** Circle colour, or null for no circle. */
  color: string | null;
  /** Spoken description of the day's state. */
  text: string;
}

/** Weeks of the month, Monday first; null pads days outside the month. */
export function monthGrid(month: string): (string | null)[][] {
  const days = dateRange(firstOfMonth(month), lastOfMonth(month));
  const cells: (string | null)[] = [...Array(weekdayMondayFirst(days[0]!)).fill(null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/**
 * Highlight for one day. Future days and days before the tracking start are
 * never highlighted (FR-S8).
 */
export function dayHighlight(
  mode: CalendarMode,
  date: string,
  value: RecordedValue | undefined,
  today: string,
  trackingStart: string | null,
): Highlight {
  if (date > today) return { color: null, text: 'future' };
  if (trackingStart && date < trackingStart) return { color: null, text: 'before tracking started' };

  if (mode.type === 'filled') {
    if (value !== undefined) return { color: booleanColor(true), text: 'filled in' };
    if (date === today) return { color: null, text: 'not filled in yet' };
    if (!trackingStart) return { color: null, text: 'no entries' };
    return { color: booleanColor(false), text: 'missing' };
  }
  if (value === undefined) return { color: null, text: `${mode.name} not recorded` };
  if (mode.type === 'boolean') {
    return { color: booleanColor(value === true), text: `${mode.name}: ${value === true ? 'yes' : 'no'}` };
  }
  const n = Number(value);
  return { color: ratingColor(n, mode.min, mode.max), text: `${mode.name}: ${n}` };
}
