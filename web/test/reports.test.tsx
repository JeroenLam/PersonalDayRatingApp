import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Category } from '@shared/types';
import { formatPeriod, hasNextPeriod, percent, reportSelection } from '../src/lib/reports';
import { WeekdayChart } from '../src/pages/trends/WeekdaySection';

describe('report helpers', () => {
  it('reads the selection from the URL, defaulting to the current month', () => {
    expect(reportSelection({}, '2026-12-09')).toEqual({ period: 'month', date: '2026-12-01' });
    expect(reportSelection({ period: 'week', date: '2026-12-09' }, '2026-12-20')).toEqual({
      period: 'week',
      date: '2026-12-07',
    });
    expect(reportSelection({ period: 'decade', date: 'nonsense' }, '2026-12-09')).toEqual({
      period: 'month',
      date: '2026-12-01',
    });
    expect(reportSelection({ period: 'year' }, '2026-12-09').date).toBe('2026-01-01');
  });

  it('only allows moving to periods that have started', () => {
    expect(hasNextPeriod('month', '2026-12-01', '2026-12-09')).toBe(false);
    expect(hasNextPeriod('month', '2026-11-01', '2026-12-09')).toBe(true);
    expect(hasNextPeriod('week', '2026-11-30', '2026-12-07')).toBe(true);
    expect(hasNextPeriod('week', '2026-11-30', '2026-12-06')).toBe(false);
  });

  it('formats periods and percentages', () => {
    expect(formatPeriod('year', '2026-05-05')).toBe('2026');
    expect(formatPeriod('month', '2026-05-05')).toMatch(/May/);
    expect(formatPeriod('week', '2026-12-09')).toMatch(/7.*13/);
    expect(percent(1, 3)).toBe(33);
    expect(percent(1, 0)).toBeNull();
  });
});

describe('WeekdayChart', () => {
  const category = { id: 1, name: 'Mood', icon: 'mdi-star', kind: 'rating', minValue: 1, maxValue: 10 } as Category;
  const empty = Array.from({ length: 7 }, (_, weekday) => ({ weekday, average: null, count: 0 }));

  it('lists an average for each weekday and names the highest and lowest', () => {
    const weekdays = empty.map((w) =>
      w.weekday === 0 ? { ...w, average: 5.8, count: 4 } : w.weekday === 5 ? { ...w, average: 8, count: 1 } : w,
    );
    const { container } = render(<WeekdayChart category={category} weekdays={weekdays} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(7);
    expect(screen.getByRole('list', { name: 'Mood' })).toBeInTheDocument();
    expect(items[0]).toHaveTextContent('Monday: average 5.8 over 4 days');
    expect(items[1]).toHaveTextContent('Tuesday: no values');
    expect(items[5]).toHaveClass('best');
    expect(container.querySelectorAll('.weekday-fill')).toHaveLength(2);
    expect(screen.getByText(/Highest on Saturday \(8\), lowest on Monday \(5\.8\)/)).toBeInTheDocument();
  });

  it('says when there are no values', () => {
    render(<WeekdayChart category={category} weekdays={empty} />);
    expect(screen.getByText('No values in this period.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
  });
});
