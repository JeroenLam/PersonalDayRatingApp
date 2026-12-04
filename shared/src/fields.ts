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

/** Header shown above a category's field. Reflecting text categories read "Reflection <title>". */
export function fieldTitle(category: Category, all: readonly Category[]): string {
  if (category.kind === 'text' && category.reflectsCategoryId !== null) {
    const source = all.find((c) => c.id === category.reflectsCategoryId);
    if (source) return `Reflection ${source.name}`;
  }
  return category.name;
}
