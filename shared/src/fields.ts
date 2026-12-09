/**
 * Limits and helpers shared by server and web. Kept free of zod so the web
 * bundle does not pull in the validation library.
 */
import type { Category } from './types';

export const NAME_MAX = 60;
export const PLACEHOLDER_MAX = 200;
export const TEXT_MAX = 10_000;
export const RATING_DEFAULT_MIN = 1;
export const RATING_DEFAULT_MAX = 10;
export const RATING_LIMIT = 1000;
export const PASSWORD_MIN = 8;
/** Password used when DIARY_PASSWORD is not set. Must be changed at first login. */
export const DEFAULT_PASSWORD = 'changeme';
export const ICON_RE = /^mdi-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const GROUP_NAME_MAX = 40;
export const TAG_NAME_MAX = 40;
/** Most options a tag list category can have, archived ones included. */
export const TAG_OPTIONS_MAX = 100;

/** Header shown above a category's field. Reflecting text categories read "Reflection <title>". */
export function fieldTitle(category: Category, all: readonly Category[]): string {
  if (category.kind === 'text' && category.reflectsCategoryId !== null) {
    const source = all.find((c) => c.id === category.reflectsCategoryId);
    if (source) return `Reflection ${source.name}`;
  }
  return category.name;
}

export const REMINDER_MESSAGE_MAX = 120;
export const DEFAULT_REMINDER_MESSAGE = 'How was your day? Take a minute to fill in your diary.';
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export const WEEKDAYS = [0, 1, 2, 3, 4] as const;
export const WEEKEND = [5, 6] as const;
