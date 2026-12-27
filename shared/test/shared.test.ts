import { textOn } from '../src/colors';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  dateRange,
  diffDays,
  isValidDate,
  isValidMonth,
  lastOfMonth,
  localDate,
  weekdayMondayFirst,
} from '../src/dates';
import { booleanColor, ratingColor, ratingHue, ratingLegend } from '../src/colors';
import { fieldTitle, resolveKindFields, validateValue } from '../src/validation';
import type { Category } from '../src/types';

describe('dates', () => {
  it('validates dates and months', () => {
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2026-1-01')).toBe(false);
    expect(isValidDate(20260101)).toBe(false);
    expect(isValidMonth('2026-12')).toBe(true);
    expect(isValidMonth('2026-13')).toBe(false);
  });

  it('adds days across month, year and DST boundaries', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(diffDays('2026-01-01', '2026-12-31')).toBe(364);
  });

  it('builds ranges and month helpers', () => {
    expect(dateRange('2026-01-30', '2026-02-02')).toEqual(['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-02']);
    expect(dateRange('2026-01-02', '2026-01-01')).toEqual([]);
    expect(lastOfMonth('2026-02')).toBe('2026-02-28');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(weekdayMondayFirst('2026-12-07')).toBe(0); // a Monday
    expect(weekdayMondayFirst('2026-12-06')).toBe(6); // a Sunday
  });

  it('formats the local date', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('colours', () => {
  it('runs from red at the minimum to green at the maximum', () => {
    expect(ratingHue(1, 1, 10)).toBe(0);
    expect(ratingHue(10, 1, 10)).toBe(130);
    expect(ratingHue(0, 1, 10)).toBe(0);
    expect(ratingHue(12, 1, 10)).toBe(130);
  });

  it('gives every integer step a distinct colour', () => {
    const legend = ratingLegend(1, 10);
    expect(legend).toHaveLength(10);
    expect(new Set(legend.map((l) => l.color)).size).toBe(10);
    expect(ratingColor(5, 1, 10)).toMatch(/^hsl\(/);
  });

  it('uses green for yes and red for no', () => {
    expect(booleanColor(true)).not.toBe(booleanColor(false));
  });
});

const cat = (over: Partial<Category>): Category => ({
  id: 1,
  name: 'X',
  icon: 'mdi-x',
  kind: 'rating',
  minValue: 1,
  maxValue: 10,
  placeholder: null,
  reflectsCategoryId: null,
  groupId: null,
  sortOrder: 0,
  archived: false,
  createdAt: '',
  updatedAt: '',
  ...over,
});

describe('validation', () => {
  it('validates values per kind', () => {
    expect(validateValue(cat({}), 5)).toBeNull();
    expect(validateValue(cat({}), 11)).toMatch(/between 1 and 10/);
    expect(validateValue(cat({}), 2.5)).toMatch(/whole/);
    expect(validateValue(cat({ kind: 'boolean' }), true)).toBeNull();
    expect(validateValue(cat({ kind: 'boolean' }), 'yes')).not.toBeNull();
    expect(validateValue(cat({ kind: 'text' }), 'hi')).toBeNull();
    expect(validateValue(cat({ kind: 'text' }), 3)).not.toBeNull();
    expect(validateValue(cat({}), null)).toBeNull();
  });

  it('applies kind defaults', () => {
    expect(resolveKindFields('rating', {})).toEqual({
      ok: true,
      fields: { minValue: 1, maxValue: 10, placeholder: null, reflectsCategoryId: null },
    });
    expect(resolveKindFields('rating', { minValue: 3, maxValue: 2 }).ok).toBe(false);
    expect(resolveKindFields('boolean', { minValue: 3, placeholder: 'x' })).toEqual({
      ok: true,
      fields: { minValue: null, maxValue: null, placeholder: null, reflectsCategoryId: null },
    });
  });

  it('titles reflecting fields "Reflection <title>"', () => {
    const goals = cat({ id: 1, kind: 'text', name: 'Goals for tomorrow' });
    const reflection = cat({ id: 2, kind: 'text', name: 'Reflection', reflectsCategoryId: 1 });
    expect(fieldTitle(reflection, [goals, reflection])).toBe('Reflection Goals for tomorrow');
    expect(fieldTitle(goals, [goals, reflection])).toBe('Goals for tomorrow');
  });
});

describe('textOn', () => {
  it('picks black on light colours and white on dark ones', () => {
    expect(textOn('hsl(58 65% 48%)')).toBe('#000');
    expect(textOn('hsl(140 55% 42%)')).toBe('#000');
    expect(textOn('hsl(270 55% 40%)')).toBe('#fff');
  });
});
