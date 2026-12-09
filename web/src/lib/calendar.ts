import { booleanColor, ratingColor, ratingLegend } from '@shared/colors';
import { dateRange, firstOfMonth, lastOfMonth, weekdayMondayFirst } from '@shared/dates';
import type { Category, RecordedValue, TagOption } from '@shared/types';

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

/** True if `value` is a four-digit year. */
export function isValidYear(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}$/.test(value) && Number(value) >= 1000;
}

/**
 * Year in Pixels grid: 31 rows (day of the month) by 12 columns (months).
 * Cells for dates that do not exist (e.g. 30 February) are null.
 */
export function yearGrid(year: string): (string | null)[][] {
  const rows: (string | null)[][] = [];
  for (let day = 1; day <= 31; day++) {
    const row: (string | null)[] = [];
    for (let month = 1; month <= 12; month++) {
      const m = `${year}-${String(month).padStart(2, '0')}`;
      row.push(day <= Number(lastOfMonth(m).slice(8)) ? `${m}-${String(day).padStart(2, '0')}` : null);
    }
    rows.push(row);
  }
  return rows;
}

/** Legend entries for the calendar colours; a null colour means no colour. */
export function calendarLegend(mode: CalendarMode): { color: string | null; label: string }[] {
  if (mode.type === 'filled') {
    return [
      { color: booleanColor(true), label: 'Filled in' },
      { color: booleanColor(false), label: 'Missing' },
    ];
  }
  if (mode.type === 'boolean') {
    return [
      { color: booleanColor(true), label: 'Yes' },
      { color: booleanColor(false), label: 'No' },
      { color: null, label: 'Not recorded' },
    ];
  }
  return [
    ...ratingLegend(mode.min, mode.max).map((l) => ({ color: l.color, label: String(l.value) })),
    { color: null, label: 'Not recorded' },
  ];
}

/** Something the summary calendar can highlight: a rating, a yes/no property or one tag of a tag list. */
export interface PropertyChoice {
  /** The `property` URL parameter: the category id, or `<category id>:<option id>` for a tag. */
  value: string;
  label: string;
  category: Category;
  option?: TagOption;
}

/** Highlightable properties in display order. Each active tag counts as a yes/no property. */
export function propertyChoices(categories: readonly Category[]): PropertyChoice[] {
  return categories.flatMap((c): PropertyChoice[] => {
    if (c.kind === 'text') return [];
    if (c.kind !== 'tags') return [{ value: String(c.id), label: c.name, category: c }];
    return c.options
      .filter((o) => !o.archived)
      .map((o) => ({ value: `${c.id}:${o.id}`, label: o.name, category: c, option: o }));
  });
}

export function choiceMode(choice: PropertyChoice | undefined): CalendarMode {
  if (!choice) return { type: 'filled' };
  const { category, option } = choice;
  if (option) return { type: 'boolean', name: `${category.name}: ${option.name}` };
  if (category.kind === 'boolean') return { type: 'boolean', name: category.name };
  return { type: 'rating', name: category.name, min: category.minValue ?? 1, max: category.maxValue ?? 10 };
}

/** A day's value as the calendar shows it: for a tag, whether it was chosen. */
export function choiceValue(choice: PropertyChoice, value: RecordedValue): RecordedValue {
  return choice.option ? Array.isArray(value) && value.includes(choice.option.id) : value;
}
