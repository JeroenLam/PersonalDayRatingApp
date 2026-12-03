import { z } from 'zod';
import { CATEGORY_KINDS, type Category, type CategoryKind, type EntryValue } from './types';
import { isValidDate } from './dates';

export const NAME_MAX = 60;
export const PLACEHOLDER_MAX = 200;
export const TEXT_MAX = 10_000;
export const RATING_DEFAULT_MIN = 1;
export const RATING_DEFAULT_MAX = 10;
export const RATING_LIMIT = 1000;
export const PASSWORD_MIN = 8;
export const ICON_RE = /^mdi-[a-z0-9]+(?:-[a-z0-9]+)*$/;

const ratingBound = z.number().int().min(-RATING_LIMIT).max(RATING_LIMIT);

export const dateSchema = z.string().refine(isValidDate, 'Expected a date as YYYY-MM-DD');

const categoryFields = {
  name: z.string().trim().min(1, 'Name is required').max(NAME_MAX),
  icon: z.string().regex(ICON_RE, 'Icon must be an MDI name like mdi-sleep'),
  minValue: ratingBound.nullable().optional(),
  maxValue: ratingBound.nullable().optional(),
  placeholder: z.string().max(PLACEHOLDER_MAX).nullable().optional(),
  reflectsCategoryId: z.number().int().positive().nullable().optional(),
  groupId: z.number().int().positive().nullable().optional(),
};

export const categoryCreateSchema = z.object({
  ...categoryFields,
  kind: z.enum(CATEGORY_KINDS),
});
export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;

/** The kind of a category cannot change after creation. */
export const categoryUpdateSchema = z.object(categoryFields).partial();
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;

export const categoryOrderSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1),
});

export const GROUP_NAME_MAX = 40;

export const groupCreateSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(GROUP_NAME_MAX),
});
export const groupUpdateSchema = groupCreateSchema;
export const groupOrderSchema = categoryOrderSchema;

export const valueBodySchema = z.object({
  value: z.union([z.number(), z.boolean(), z.string(), z.null()]),
});

export const loginSchema = z.object({ password: z.string().min(1).max(1000) });

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(1000),
  newPassword: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`).max(1000),
});

export const trackingStartSchema = z.object({ date: dateSchema.nullable() });

/** Kind-specific fields after defaults are applied. */
export interface KindFields {
  minValue: number | null;
  maxValue: number | null;
  placeholder: string | null;
  reflectsCategoryId: number | null;
}

/**
 * Apply defaults and clear fields that do not belong to the kind.
 * Returns an error message when the combination is invalid.
 */
export function resolveKindFields(
  kind: CategoryKind,
  input: Partial<KindFields>,
): { ok: true; fields: KindFields } | { ok: false; message: string } {
  if (kind === 'rating') {
    const minValue = input.minValue ?? RATING_DEFAULT_MIN;
    const maxValue = input.maxValue ?? RATING_DEFAULT_MAX;
    if (minValue >= maxValue) return { ok: false, message: 'Minimum must be lower than maximum' };
    return { ok: true, fields: { minValue, maxValue, placeholder: null, reflectsCategoryId: null } };
  }
  if (kind === 'text') {
    const placeholder = input.placeholder?.trim() ? input.placeholder : null;
    return {
      ok: true,
      fields: { minValue: null, maxValue: null, placeholder, reflectsCategoryId: input.reflectsCategoryId ?? null },
    };
  }
  return { ok: true, fields: { minValue: null, maxValue: null, placeholder: null, reflectsCategoryId: null } };
}

/** Returns an error message when `value` is not valid for the category, otherwise null. */
export function validateValue(category: Pick<Category, 'kind' | 'minValue' | 'maxValue'>, value: EntryValue): string | null {
  if (value === null) return null;
  switch (category.kind) {
    case 'rating': {
      if (typeof value !== 'number' || !Number.isInteger(value)) return 'Rating must be a whole number';
      const min = category.minValue ?? RATING_DEFAULT_MIN;
      const max = category.maxValue ?? RATING_DEFAULT_MAX;
      if (value < min || value > max) return `Rating must be between ${min} and ${max}`;
      return null;
    }
    case 'boolean':
      return typeof value === 'boolean' ? null : 'Value must be true or false';
    case 'text':
      if (typeof value !== 'string') return 'Value must be text';
      if (value.length > TEXT_MAX) return `Text must be at most ${TEXT_MAX} characters`;
      return null;
  }
}

/** Header shown above a category's field. Reflecting text categories read "Reflection <title>". */
export function fieldTitle(category: Category, all: readonly Category[]): string {
  if (category.kind === 'text' && category.reflectsCategoryId !== null) {
    const source = all.find((c) => c.id === category.reflectsCategoryId);
    if (source) return `Reflection ${source.name}`;
  }
  return category.name;
}
