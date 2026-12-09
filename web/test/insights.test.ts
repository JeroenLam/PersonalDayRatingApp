import { describe, expect, it } from 'vitest';
import type { InsightsResponse, PropertyInsight, RatingInsight } from '@shared/insights';
import {
  insightLists,
  insightRange,
  isInsightPeriod,
  propertyDetail,
  propertyLabel,
  propertySentence,
  ratingDetail,
  ratingSentence,
} from '../src/lib/insights';

const prop = (difference: number | null, enough = true, propertyId = 10): PropertyInsight => ({
  ratingId: 1,
  propertyId,
  yes: { count: 12, average: 7.2 },
  no: { count: 1, average: 5.8 },
  difference,
  relativeDifference: difference === null ? null : difference / 9,
  enough,
});
const pair = (correlation: number | null, enough = true): RatingInsight => ({ aId: 1, bId: 2, count: 40, correlation, enough });

describe('insight helpers', () => {
  it('computes periods ending today', () => {
    expect(insightRange('30', '2026-03-31')).toEqual({ from: '2026-03-02', to: '2026-03-31' });
    expect(insightRange('90', '2026-03-31').from).toBe('2026-01-01');
    expect(insightRange('all', '2026-03-31')).toEqual({ from: null, to: '2026-03-31' });
    expect(isInsightPeriod('365')).toBe(true);
    expect(isInsightPeriod('7')).toBe(false);
  });

  it('phrases findings in plain language', () => {
    expect(propertySentence(prop(1.4), 'Sleep score', 'Exercised')).toBe(
      'Sleep score averages 1.4 higher on days with “Exercised”',
    );
    expect(propertySentence(prop(-2), 'Day score', 'Was sick')).toBe('Day score averages 2 lower on days with “Was sick”');
    expect(propertyDetail(prop(1.4))).toBe('7.2 with (12 days), 5.8 without (1 day)');
    expect(ratingSentence(pair(0.62), 'A', 'B')).toBe('A and B tend to go up and down together');
    expect(ratingSentence(pair(-0.4), 'A', 'B')).toBe('A and B tend to move in opposite directions');
    expect(ratingSentence(pair(0.05), 'A', 'B')).toBe('A and B show no clear link');
    expect(propertyLabel('Day score', 'Was sick')).toBe('Day score with “Was sick”');
    expect(ratingDetail(pair(0.6))).toBe('correlation 0.60, 40 days with both');
  });

  it('splits pairs into higher, lower, together and uncertain lists', () => {
    const data: InsightsResponse = {
      from: null,
      to: '2026-03-31',
      minDays: 5,
      days: 50,
      properties: [
        prop(2, true, 1),
        prop(-1.5, true, 2),
        prop(0.01, true, 3),
        prop(1, true, 4),
        prop(3, false, 5),
        prop(null, false, 6),
      ],
      ratings: [pair(0.8), pair(0.05), pair(0.9, false), { ...pair(null, false), count: 1 }],
    };
    const lists = insightLists(data, 1);
    expect(lists.higher.map((p) => p.propertyId)).toEqual([1]);
    expect(lists.lower.map((p) => p.propertyId)).toEqual([2]);
    expect(lists.together.map((r) => r.correlation)).toEqual([0.8]);
    expect(lists.uncertainProperties.map((p) => p.propertyId)).toEqual([5]);
    expect(lists.uncertainRatings.map((r) => r.correlation)).toEqual([0.9]);
    expect(insightLists(data).higher.map((p) => p.propertyId)).toEqual([1, 4]);
  });
});
