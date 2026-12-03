import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrendChart } from '../src/components/TrendChart';
import { formatAverage, mean, rangeDates, segments } from '../src/lib/trends';

describe('trend helpers', () => {
  it('splits points into runs of consecutive days', () => {
    const p = (date: string, value = 5) => ({ date, value });
    const runs = segments([p('2026-01-30'), p('2026-01-31'), p('2026-02-01'), p('2026-02-03'), p('2026-02-05'), p('2026-02-06')]);
    expect(runs.map((r) => r.map((x) => x.date))).toEqual([
      ['2026-01-30', '2026-01-31', '2026-02-01'],
      ['2026-02-03'],
      ['2026-02-05', '2026-02-06'],
    ]);
    expect(segments([])).toEqual([]);
  });

  it('computes ranges ending today, and valid custom ranges', () => {
    expect(rangeDates('7', '2026-03-10')).toEqual({ from: '2026-03-04', to: '2026-03-10' });
    expect(rangeDates('365', '2026-03-10').from).toBe('2025-03-11');
    expect(rangeDates('custom', '2026-03-10', { from: '2026-01-01', to: '2026-01-31' })).toEqual({
      from: '2026-01-01',
      to: '2026-01-31',
    });
    // Reversed or invalid custom ranges fall back to 30 days.
    expect(rangeDates('custom', '2026-03-10', { from: '2026-02-01', to: '2026-01-01' }).from).toBe('2026-02-09');
  });

  it('averages and formats', () => {
    expect(mean([])).toBeNull();
    expect(mean([{ date: 'a', value: 2 }, { date: 'b', value: 5 }])).toBe(3.5);
    expect(formatAverage(null)).toBe('–');
    expect(formatAverage(7)).toBe('7');
    expect(formatAverage(6.666)).toBe('6.7');
  });
});

describe('TrendChart', () => {
  it('draws a line per run and a dot for a lone value', () => {
    const { container } = render(
      <TrendChart
        name="Mood"
        from="2026-01-01"
        to="2026-01-10"
        min={1}
        max={10}
        points={[
          { date: '2026-01-01', value: 4 },
          { date: '2026-01-02', value: 6 },
          { date: '2026-01-05', value: 8 },
          { date: '2026-01-09', value: 3 },
          { date: '2026-01-10', value: 5 },
        ]}
      />,
    );
    expect(container.querySelectorAll('polyline.trend-line')).toHaveLength(2);
    expect(container.querySelectorAll('circle.trend-dot')).toHaveLength(5);
    expect(screen.getByRole('img')).toHaveAccessibleName(/Mood: 5 values .* average 5\.2/);
    expect(screen.getAllByRole('row')).toHaveLength(6);
  });

  it('describes an empty period', () => {
    render(<TrendChart name="Mood" from="2026-01-01" to="2026-01-10" min={1} max={10} points={[]} />);
    expect(screen.getByRole('img')).toHaveAccessibleName(/Mood: no values/);
    expect(screen.getByText('No values in this period.')).toBeInTheDocument();
  });
});
