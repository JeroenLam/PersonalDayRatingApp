/** Insights: which ratings and yes/no properties tend to go together (`GET /api/insights`). */

/** A pair is shown as a finding only with at least this many days in each group. */
export const INSIGHT_MIN_DAYS = 5;

export interface InsightGroup {
  /** Days in the group that have a value for the rating. */
  count: number;
  /** Average rating on those days, two decimals; null without days. */
  average: number | null;
}

/** One rating × yes/no property pair. */
export interface PropertyInsight {
  ratingId: number;
  propertyId: number;
  /** Days marked yes. */
  yes: InsightGroup;
  /** Days with something recorded where the property is not yes (FR-C4). */
  no: InsightGroup;
  /** `yes.average - no.average`, two decimals; null when a group is empty. */
  difference: number | null;
  /** `difference` as a share of the rating's scale (max − min), used for sorting. */
  relativeDifference: number | null;
  /** Both groups have at least `minDays` days. */
  enough: boolean;
}

/** One rating × rating pair. */
export interface RatingInsight {
  aId: number;
  bId: number;
  /** Days with a value for both ratings. */
  count: number;
  /** Pearson correlation coefficient, two decimals; null with fewer than 2 days or no variation. */
  correlation: number | null;
  /** At least `minDays` days and a correlation could be calculated. */
  enough: boolean;
}

export interface InsightsResponse {
  /** First date of the period; null means "all time". */
  from: string | null;
  to: string;
  minDays: number;
  /** Days in the period with anything recorded. */
  days: number;
  /** Sorted: pairs with enough data first, then by size of the relative difference. */
  properties: PropertyInsight[];
  /** Sorted: pairs with enough data first, then by size of the correlation. */
  ratings: RatingInsight[];
}
