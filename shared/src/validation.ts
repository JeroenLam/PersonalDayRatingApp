import { z } from 'zod';
import { CATEGORY_KINDS, RATING_STYLES, type Category, type CategoryKind, type EntryValue } from './types';
import { isValidDate } from './dates';
import { templateError } from './template';
import { TAG_COLOR_NAMES } from './colors';
import { NAME_MAX, PLACEHOLDER_MAX, TEXT_MAX, RATING_DEFAULT_MIN, RATING_DEFAULT_MAX, RATING_LIMIT, PASSWORD_MIN, DEFAULT_PASSWORD, ICON_RE, REMINDER_MESSAGE_MAX, GROUP_NAME_MAX, TAG_NAME_MAX, TAG_OPTIONS_MAX } from './fields';

export { NAME_MAX, PLACEHOLDER_MAX, TEXT_MAX, RATING_DEFAULT_MIN, RATING_DEFAULT_MAX, RATING_LIMIT, PASSWORD_MIN, DEFAULT_PASSWORD, ICON_RE, REMINDER_MESSAGE_MAX, GROUP_NAME_MAX, TAG_NAME_MAX, TAG_OPTIONS_MAX, fieldTitle } from './fields';

const ratingBound = z.number().int().min(-RATING_LIMIT).max(RATING_LIMIT);

export const dateSchema = z.string().refine(isValidDate, 'Expected a date as YYYY-MM-DD');

// A semicolon separates tags in the CSV export, so names cannot hold one.
const tagName = z
  .string()
  .trim()
  .min(1, 'Tag name is required')
  .max(TAG_NAME_MAX)
  .refine((n) => !n.includes(';'), 'Tag names cannot contain ";"');

/** A new tag option, e.g. added from the day page. */
export const tagOptionCreateSchema = z.object({
  name: tagName,
  icon: z.string().regex(ICON_RE, 'Icon must be an MDI name like mdi-sleep').nullable().optional(),
  color: z.enum(TAG_COLOR_NAMES).nullable().optional(),
});
export type TagOptionCreateInput = z.infer<typeof tagOptionCreateSchema>;

/** An option in a category's option list: with `id` an existing one, without a new one. */
export const tagOptionInputSchema = tagOptionCreateSchema.extend({
  id: z.number().int().positive().optional(),
  archived: z.boolean().optional(),
});
export type TagOptionInput = z.infer<typeof tagOptionInputSchema>;

const categoryFields = {
  name: z.string().trim().min(1, 'Name is required').max(NAME_MAX),
  icon: z.string().regex(ICON_RE, 'Icon must be an MDI name like mdi-sleep'),
  minValue: ratingBound.nullable().optional(),
  maxValue: ratingBound.nullable().optional(),
  placeholder: z.string().max(PLACEHOLDER_MAX).nullable().optional(),
  reflectsCategoryId: z.number().int().positive().nullable().optional(),
  groupId: z.number().int().positive().nullable().optional(),
  ratingStyle: z.enum(RATING_STYLES).optional(),
  fullWidth: z.boolean().optional(),
  required: z.boolean().optional(),
  /** Tags only: every option in display order. Existing options left out are deleted (only when unused). */
  options: z.array(tagOptionInputSchema).max(TAG_OPTIONS_MAX).optional(),
};

export const categoryCreateSchema = z.object({
  ...categoryFields,
  kind: z.enum(CATEGORY_KINDS),
});
export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;

/** The kind of a category cannot change after creation. */
export const categoryUpdateSchema = z.object(categoryFields).partial();
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;

/** `PUT /api/order`: the listed items take the positions they hold now, in the given order. */
export const orderSchema = z.object({
  items: z
    .array(z.object({ type: z.enum(['group', 'category']), id: z.number().int().positive() }))
    .min(1)
    .max(1000),
});


const groupName = z.string().trim().min(1, 'Name is required').max(GROUP_NAME_MAX);
export const groupCreateSchema = z.object({ name: groupName, fullWidth: z.boolean().optional() });
export const groupUpdateSchema = z
  .object({ name: groupName.optional(), fullWidth: z.boolean().optional() })
  .refine((v) => v.name !== undefined || v.fullWidth !== undefined, 'Nothing to change');
export type GroupUpdateInput = z.infer<typeof groupUpdateSchema>;

export const valueBodySchema = z.object({
  value: z.union([z.number(), z.boolean(), z.string(), z.array(z.number()).max(TAG_OPTIONS_MAX), z.null()]),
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

/**
 * Returns an error message when `value` is not valid for the category, otherwise
 * null. Tags must be distinct option ids; when the category's `options` are
 * given, each must be one of them.
 */
export function validateValue(
  category: Pick<Category, 'kind' | 'minValue' | 'maxValue'> & { options?: readonly { id: number }[] },
  value: EntryValue,
): string | null {
  if (value === null) return null;
  if (Array.isArray(value) !== (category.kind === 'tags')) {
    return category.kind === 'tags' ? 'Value must be a list of tags' : 'Unexpected list of tags';
  }
  switch (category.kind) {
    case 'tags': {
      const ids = value as number[];
      if (!ids.every((id) => Number.isInteger(id) && id > 0)) return 'Tags must be option ids';
      if (new Set(ids).size !== ids.length) return 'A tag can be chosen only once';
      if (ids.length > TAG_OPTIONS_MAX) return 'Too many tags';
      if (category.options) {
        const known = new Set(category.options.map((o) => o.id));
        if (!ids.every((id) => known.has(id))) return 'Unknown tag for this category';
      }
      return null;
    }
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


// ---- Notifications ----

export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected a time as HH:MM');

const daysSchema = z
  .array(z.number().int().min(0).max(6))
  .min(1, 'Choose at least one day')
  .max(7)
  .transform((days) => [...new Set(days)].sort((a, b) => a - b));

const reminderMessageSchema = z
  .string()
  .trim()
  .max(REMINDER_MESSAGE_MAX)
  .superRefine((message, ctx) => {
    const error = templateError(message);
    if (error) ctx.addIssue({ code: 'custom', message: error });
  });

export const reminderCreateSchema = z.object({
  time: timeOfDaySchema,
  days: daysSchema.default([0, 1, 2, 3, 4, 5, 6]),
  onlyIfNotFilled: z.boolean().default(false),
  message: reminderMessageSchema
    .nullable()
    .optional()
    .transform((m) => (m ? m : null)),
  enabled: z.boolean().default(true),
});
export type ReminderCreateInput = z.input<typeof reminderCreateSchema>;

export const reminderUpdateSchema = z.object({
  time: timeOfDaySchema.optional(),
  days: daysSchema.optional(),
  onlyIfNotFilled: z.boolean().optional(),
  message: reminderMessageSchema
    .nullable()
    .optional()
    .transform((m) => (m === undefined ? undefined : m || null)),
  enabled: z.boolean().optional(),
});
export type ReminderUpdateInput = z.input<typeof reminderUpdateSchema>;

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const timeZoneSchema = z.object({
  timeZone: z.string().min(1).max(100).refine(isValidTimeZone, 'Unknown time zone'),
});

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().startsWith('https://').max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  label: z.string().trim().min(1).max(60).default('This device'),
});

export const pushUnsubscribeSchema = z.object({ endpoint: z.string().max(2000) });
