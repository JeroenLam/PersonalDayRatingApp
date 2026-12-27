import { addDays } from '@shared/dates';
import { fieldKey, parseTemplate, renderTemplate, templateError, type FieldRef } from '@shared/template';
import type { Category, DayResponse, EntryValue } from '@shared/types';
import type { Db } from '../db/database';
import { listCategories } from './categories';
import { getDay } from './days';

/** Longest value put into a notification, and longest message as a whole. */
export const FIELD_MAX = 300;
export const MESSAGE_MAX = 1000;

const truncate = (text: string, max: number) => {
  const chars = [...text];
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join('').trimEnd()}…`;
};

function formatValue(category: Category, value: EntryValue): string {
  if (value === null) return '';
  if (Array.isArray(value)) {
    return category.options.filter((o) => value.includes(o.id)).map((o) => o.name).join(', ');
  }
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return String(value).trim();
}

/**
 * Fill the template tags of a reminder message with diary values, where
 * "today" is `date`. Fields without a value, and unknown ones, are empty.
 */
export function renderReminderMessage(db: Db, template: string, date: string): string {
  // Messages saved before templates existed may hold stray braces: send as written.
  if (templateError(template)) return template;
  const categories = new Map(listCategories(db).map((c) => [fieldKey(c.name), c]));
  const days = new Map<string, { day: DayResponse; recorded: boolean }>();
  const load = (on: string) => {
    let entry = days.get(on);
    if (!entry) {
      const day = getDay(db, on);
      entry = { day, recorded: Object.values(day.values).some((v) => v !== null) };
      days.set(on, entry);
    }
    return entry;
  };
  const lookup = ({ day, field }: FieldRef) => {
    const category = categories.get(fieldKey(field));
    if (!category) return '';
    const { day: values, recorded } = load(day === 'today' ? date : addDays(date, -1));
    let value = values.values[category.id] ?? null;
    // A yes/no property is "no" unless marked yes, on days with anything recorded.
    if (value === null && recorded && category.kind === 'boolean') value = false;
    return truncate(formatValue(category, value), FIELD_MAX);
  };
  const text = renderTemplate(parseTemplate(template), lookup)
    .replace(/\n{2,}/g, '\n')
    .trim();
  return truncate(text, MESSAGE_MAX);
}
