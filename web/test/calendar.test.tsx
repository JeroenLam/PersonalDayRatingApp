import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BOOLEAN_NO_COLOR, BOOLEAN_YES_COLOR, ratingColor } from '@shared/colors';
import { addMonths } from '@shared/dates';
import { MonthCalendar } from '../src/components/MonthCalendar';
import { YearCalendar } from '../src/components/YearCalendar';
import { calendarLegend, dayHighlight, isValidYear, monthGrid, yearGrid } from '../src/lib/calendar';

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

describe('yearGrid', () => {
  it('has 31 rows of 12 months with only real dates', () => {
    const rows = yearGrid('2026');
    expect(rows).toHaveLength(31);
    expect(rows.every((r) => r.length === 12)).toBe(true);
    expect(rows.flat().filter(Boolean)).toHaveLength(365);
    expect(rows[0]![0]).toBe('2026-01-01');
    expect(rows[30]![11]).toBe('2026-12-31');
    expect(rows[28]![1]).toBeNull(); // no 29 February in 2026
    expect(rows[30]![3]).toBeNull(); // no 31 April
  });

  it('includes 29 February in leap years', () => {
    expect(yearGrid('2028')[28]![1]).toBe('2028-02-29');
    expect(yearGrid('2028').flat().filter(Boolean)).toHaveLength(366);
  });
});

describe('isValidYear', () => {
  it('accepts four-digit years only', () => {
    expect(isValidYear('2026')).toBe(true);
    expect(isValidYear('26')).toBe(false);
    expect(isValidYear('2026-01')).toBe(false);
    expect(isValidYear(null)).toBe(false);
  });
});

describe('calendarLegend', () => {
  it('lists every rating step and not recorded', () => {
    const items = calendarLegend({ type: 'rating', name: 'Mood', min: 1, max: 5 });
    expect(items.map((i) => i.label)).toEqual(['1', '2', '3', '4', '5', 'Not recorded']);
    expect(items[0]!.color).toBe(ratingColor(1, 1, 5));
    expect(items[5]!.color).toBeNull();
  });
});

describe('YearCalendar', () => {
  it('renders one labelled square per day in the month calendar colours', () => {
    const mode = { type: 'rating', name: 'Mood', min: 1, max: 10 } as const;
    render(
      <MemoryRouter>
        <YearCalendar
          year="2026"
          today="2026-12-10"
          trackingStart="2026-03-01"
          mode={mode}
          values={new Map([
            ['2026-02-15', 3],
            ['2026-05-04', 8],
          ])}
        />
      </MemoryRouter>,
    );
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(365);
    const scored = screen.getByRole('link', { name: /May 4, 2026, Mood: 8$/ });
    expect(scored).toHaveAttribute('href', '/day/2026-05-04');
    expect(scored.style.background).not.toBe('');
    expect(scored).toHaveClass('marked');
    // Before the tracking start and in the future: no colour, even with a value.
    const early = screen.getByRole('link', { name: /February 15, 2026, before tracking started$/ });
    expect(early).not.toHaveClass('marked');
    expect(early).toHaveClass('inactive');
    expect(screen.getByRole('link', { name: /December 11, 2026, future$/ })).toHaveClass('inactive');
    expect(screen.getByRole('link', { name: /June 1, 2026, Mood not recorded$/ })).not.toHaveClass('marked');
    expect(screen.getByRole('columnheader', { name: /Jan/ })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent('Not recorded');
  });
});
