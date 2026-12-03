import { z } from 'zod';
import { dateSchema } from '@shared/validation';

export const idParam = z.coerce.number().int().positive();
export const dateParam = dateSchema;

/** Optional query string number, e.g. `?categoryId=3`. */
export const optionalInt = z.coerce.number().int().optional();
export const optionalDate = dateSchema.optional();

export const boolQuery = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');
