import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BOOLEAN_NO_COLOR, BOOLEAN_YES_COLOR, ratingColor } from '@shared/colors';
import { addMonths } from '@shared/dates';
import { MonthCalendar } from '../src/components/MonthCalendar';
import { dayHighlight, monthGrid } from '../src/lib/calendar';

describe('monthGrid', () => {
  it('starts on the right weekday for months starting on every weekday', () => {
    // Consecutive months starting 2026-01 cover every weekday as a first day.
    const firstWeekdays = new Set<number>();
    let month = '2026-01';
    for (let i = 0; i < 14; i++) {
      const weeks = monthGrid(month);
      const offset = weeks[0]!.findIndex((d) => d !== null);
      firstWeekdays.add(offset);
      expect(weeks[0]![offset]).toBe(`${month}-01`);
      expect(weeks.every((w) => w.length === 7)).toBe(true);
      expect(weeks.flat().filter(Boolean)).toHaveLength(new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate());
      month = addMonths(month, 1);
    }
    expect(firstWeekdays.size).toBe(7);
  });

  it('puts 1 December 2026 on a Tuesday', () => {
    expect(monthGrid('2026-12')[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  });
});

describe('dayHighlight', () => {
  const today = '2026-12-10';
  const start = '2026-12-02';

  it('marks filled and missing days only from the start until yesterday', () => {
    const filled = { type: 'filled' } as const;
    expect(dayHighlight(filled, '2026-12-05', true, today, start).color).toBe(BOOLEAN_YES_COLOR);
    expect(dayHighlight(filled, '2026-12-06', undefined, today, start)).toEqual({ color: BOOLEAN_NO_COLOR, text: 'missing' });
    expect(dayHighlight(filled, '2026-12-01', undefined, today, start).color).toBeNull();
    expect(dayHighlight(filled, today, undefined, today, start).color).toBeNull();
    expect(dayHighlight(filled, '2026-12-11', undefined, today, start).color).toBeNull();
  });

  it('uses green for yes, red for no and nothing for not recorded', () => {
    const mode = { type: 'boolean', name: 'Sick' } as const;
    expect(dayHighlight(mode, '2026-12-05', true, today, start)).toEqual({ color: BOOLEAN_YES_COLOR, text: 'Sick: yes' });
    expect(dayHighlight(mode, '2026-12-05', false, today, start)).toEqual({ color: BOOLEAN_NO_COLOR, text: 'Sick: no' });
    expect(dayHighlight(mode, '2026-12-05', undefined, today, start).color).toBeNull();
  });

  it('colours ratings on the scale', () => {
    const mode = { type: 'rating', name: 'Mood', min: 1, max: 10 } as const;
    expect(dayHighlight(mode, '2026-12-05', 1, today, start).color).toBe(ratingColor(1, 1, 10));
    expect(dayHighlight(mode, '2026-12-05', 10, today, start).color).toBe(ratingColor(10, 1, 10));
    expect(dayHighlight(mode, '2026-12-05', 10, today, start).text).toBe('Mood: 10');
  });
});

describe('MonthCalendar', () => {
  it('links each day to its editor with a spoken description and shows a legend', () => {
    render(
      <MemoryRouter>
        <MonthCalendar
          month="2026-12"
          today="2026-12-10"
          trackingStart="2026-12-01"
          mode={{ type: 'boolean', name: 'Sick' }}
          values={new Map([['2026-12-03', true]])}
        />
      </MemoryRouter>,
    );
    const day = screen.getByRole('link', { name: /December 3, 2026, Sick: yes/ });
    expect(day).toHaveAttribute('href', '/day/2026-12-03');
    expect(screen.getAllByRole('link')).toHaveLength(31);
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent('YesNoNot recorded');
  });
});
