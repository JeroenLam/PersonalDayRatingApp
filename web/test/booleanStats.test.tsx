import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bucketLabel, summaryText, YesBarChart, yesShare } from '../src/pages/trends/BooleanStatsSection';

describe('yes/no stat helpers', () => {
  it('computes a whole percentage of recorded days', () => {
    expect(yesShare(12, 30)).toBe(40);
    expect(yesShare(1, 3)).toBe(33);
    expect(yesShare(2, 3)).toBe(67);
    expect(yesShare(0, 5)).toBe(0);
    expect(yesShare(0, 0)).toBeNull();
  });

  it('summarises counts', () => {
    expect(summaryText({ yesDays: 12, recordedDays: 30 })).toBe('Yes on 12 of 30 days, 40%');
    expect(summaryText({ yesDays: 1, recordedDays: 1 })).toBe('Yes on 1 of 1 day, 100%');
    expect(summaryText({ yesDays: 0, recordedDays: 0 })).toBe('Nothing recorded in this period');
  });

  it('names weeks and months', () => {
    const b = { start: '2026-03-02', end: '2026-03-08', yesDays: 0, recordedDays: 0 };
    expect(bucketLabel(b, 'week')).toMatch(/^Week of 2 Mar|^Week of Mar 2/);
    expect(bucketLabel(b, 'month')).toMatch(/March 2026/);
  });
});

describe('YesBarChart', () => {
  it('draws a bar per bucket scaled to the recorded days', () => {
    const { container } = render(
      <YesBarChart
        name="Exercise"
        unit="week"
        stats={{
          categoryId: 1,
          yesDays: 3,
          recordedDays: 8,
          buckets: [
            { start: '2026-03-02', end: '2026-03-08', yesDays: 2, recordedDays: 4 },
            { start: '2026-03-09', end: '2026-03-15', yesDays: 1, recordedDays: 4 },
            { start: '2026-03-16', end: '2026-03-17', yesDays: 0, recordedDays: 0 },
          ],
        }}
      />,
    );
    expect(screen.getByRole('img')).toHaveAccessibleName('Exercise: yes days per week. Yes on 3 of 8 days, 38%');
    const tracks = container.querySelectorAll<HTMLElement>('.yes-bar-track');
    expect(tracks).toHaveLength(3);
    expect(tracks[0]!.style.height).toBe('100%');
    expect(tracks[2]!.style.height).toBe('0%');
    expect(container.querySelector<HTMLElement>('.yes-bar-fill')!.style.height).toBe('50%');
    // Header plus one row per week.
    expect(screen.getAllByRole('row')).toHaveLength(4);
  });
});
