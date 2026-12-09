/** Yes/no statistics for the Trends page (`GET /api/stats/booleans`). */

export type BooleanStatsBucketUnit = 'week' | 'month';

export interface BooleanStatsBucket {
  /** First date of the bucket, clipped to the requested range. */
  start: string;
  /** Last date of the bucket, clipped to the requested range. */
  end: string;
  yesDays: number;
  /** Days with anything recorded in this bucket. */
  recordedDays: number;
}

export interface BooleanCategoryStats {
  categoryId: number;
  yesDays: number;
  /** Days with anything recorded; a property without a value counts as no on them. */
  recordedDays: number;
  buckets: BooleanStatsBucket[];
}

export interface BooleanStatsResponse {
  from: string;
  to: string;
  bucket: BooleanStatsBucketUnit;
  /** Days in the range with anything recorded. */
  recordedDays: number;
  categories: BooleanCategoryStats[];
}

/** Ranges of up to this many days are split into weeks, longer ones into months. */
export const WEEK_BUCKET_MAX_DAYS = 92;
