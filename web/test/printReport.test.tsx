import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PrintReportText } from '@shared/printReport';
import { ReportChart } from '../src/components/ReportChart';
import {
  formatReportNumber,
  inDisplayOrder,
  parseReportSettings,
  percent,
  reportQuery,
  textEntriesByDay,
} from '../src/lib/printReport';

const TODAY = '2026-03-31';
const parse = (q: string) => parseReportSettings(new URLSearchParams(q), TODAY);

describe('report settings', () => {
  it('defaults to the last 30 days with everything but text', () => {
    const s = parse('');
    expect(s).toMatchObject({ range: '30', from: '2026-03-02', to: TODAY, includeText: false });
    expect(s.hidden.size).toBe(0);
  });

  it('reads ranges, hidden categories and the text choice', () => {
    expect(parse('range=90').from).toBe('2026-01-01');
    expect(parse('range=365').from).toBe('2025-04-01');
    const s = parse('range=custom&from=2026-01-01&to=2026-01-31&hide=3,x,1&text=1');
    expect(s).toMatchObject({ range: 'custom', from: '2026-01-01', to: '2026-01-31', includeText: true });
    expect([...s.hidden]).toEqual([3, 1]);
  });

  it('falls back to 30 days for invalid, reversed or too long custom periods', () => {
    expect(parse('range=custom&from=2026-02-01&to=2026-01-01').from).toBe('2026-03-02');
    expect(parse('range=custom&from=nope&to=2026-01-01').from).toBe('2026-03-02');
    expect(parse('range=custom&from=2000-01-01&to=2026-01-01').from).toBe('2026-03-02');
    expect(parse('range=weird').range).toBe('30');
  });

  it('writes settings back to a query that parses the same', () => {
    const s = parse('range=custom&from=2026-01-01&to=2026-01-31&hide=3,1&text=1');
    const q = reportQuery(s).toString();
    expect(q).toBe('range=custom&from=2026-01-01&to=2026-01-31&hide=1%2C3&text=1');
    expect(reportQuery(parse('range=90')).toString()).toBe('range=90');
  });
});

describe('report helpers', () => {
  it('computes percentages and formats numbers', () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBeNull();
    expect(formatReportNumber(3.67)).toBe('3.7');
    expect(formatReportNumber(4)).toBe('4');
    expect(formatReportNumber(null)).toBe('–');
  });

  it('groups text entries by day in category order', () => {
    const text = (categoryId: number, name: string, entries: { date: string; text: string }[]): PrintReportText => ({
      categoryId,
      name,
      icon: 'mdi-note',
      kind: 'text',
      entries,
    });
    const days = textEntriesByDay([
      text(1, 'Goals', [
        { date: '2026-03-02', text: 'Run' },
        { date: '2026-03-01', text: 'Read' },
      ]),
      text(2, 'Notes', [{ date: '2026-03-02', text: 'Rain' }]),
    ]);
    expect(days).toEqual([
      { date: '2026-03-01', entries: [{ categoryId: 1, name: 'Goals', text: 'Read' }] },
      {
        date: '2026-03-02',
        entries: [
          { categoryId: 1, name: 'Goals', text: 'Run' },
          { categoryId: 2, name: 'Notes', text: 'Rain' },
        ],
      },
    ]);
  });

  it('sorts categories in display order', () => {
    const c = (categoryId: number) => ({ categoryId, name: '', icon: '', kind: 'text' as const, entries: [] });
    expect(inDisplayOrder([c(1), c(2), c(3), c(9)], [3, 1, 2]).map((x) => x.categoryId)).toEqual([3, 1, 2, 9]);
  });
});

describe('ReportChart', () => {
  it('draws lines with breaks and describes the data', () => {
    const { container } = render(
      <ReportChart
        name="Mood"
        points={[
          { date: '2026-03-01', value: 2 },
          { date: '2026-03-02', value: 4 },
          { date: '2026-03-05', value: 5 },
        ]}
        average={3.67}
        from="2026-03-01"
        to="2026-03-07"
        min={1}
        max={5}
      />,
    );
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^Mood: 3 values .* average 3\.7$/);
    expect(container.querySelectorAll('polyline')).toHaveLength(1);
    expect(container.querySelectorAll('circle')).toHaveLength(3);
    expect(container.querySelector('.report-chart-average')).not.toBeNull();
  });
});
