import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Category, CategoryGroup } from '@shared/types';
import { api } from '../src/api/client';
import { BooleanToggle, nextBooleanState } from '../src/components/BooleanToggle';
import { buildDayLayout } from '../src/lib/dayLayout';

const cat = (id: number, kind: Category['kind'], groupId: number | null = null): Category => ({
  id,
  name: `C${id}`,
  icon: 'mdi-star',
  kind,
  minValue: kind === 'rating' ? 1 : null,
  maxValue: kind === 'rating' ? 10 : null,
  placeholder: null,
  reflectsCategoryId: null,
  groupId,
  ratingStyle: 'buttons',
  fullWidth: false,
  sortOrder: id,
  archived: false,
  createdAt: '',
  updatedAt: '',
});
const group = (id: number, name: string): CategoryGroup => ({ id, name, fullWidth: false, sortOrder: id, createdAt: '', updatedAt: '' });

describe('buildDayLayout', () => {
  it('orders ungrouped ratings, groups, ungrouped yes/no, then ungrouped text', () => {
    const cats = [cat(1, 'text'), cat(2, 'boolean'), cat(3, 'rating'), cat(4, 'boolean', 10), cat(5, 'rating', 10)];
    const layout = buildDayLayout(cats, [group(10, 'Work'), group(11, 'Empty')]);
    expect(layout.map((s) => s.type)).toEqual(['field', 'group', 'ungrouped-booleans', 'field']);
    expect(layout[0]).toMatchObject({ category: { id: 3 } });
    expect(layout[1]).toMatchObject({ group: { name: 'Work' }, booleans: [{ id: 4 }], others: [{ id: 5 }] });
    expect(layout[2]).toMatchObject({ title: 'Other', booleans: [{ id: 2 }] });
    expect(layout[3]).toMatchObject({ category: { id: 1 } });
  });

  it('avoids a title clash with a user group called Other', () => {
    const layout = buildDayLayout([cat(1, 'boolean'), cat(2, 'boolean', 10)], [group(10, 'Other')]);
    expect(layout[1]).toMatchObject({ type: 'ungrouped-booleans', title: 'Ungrouped' });
  });

  it('treats categories of a deleted group as ungrouped', () => {
    const layout = buildDayLayout([cat(1, 'boolean', 99)], []);
    expect(layout).toEqual([expect.objectContaining({ type: 'ungrouped-booleans' })]);
  });
});

describe('BooleanToggle', () => {
  let setValue: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    setValue = vi.spyOn(api, 'setValue').mockImplementation(async (date, categoryId, value) => ({ date, categoryId, value }));
  });
  afterEach(() => vi.restoreAllMocks());

  it('cycles not recorded → yes → no → not recorded', async () => {
    expect(nextBooleanState(null)).toBe(true);
    expect(nextBooleanState(true)).toBe(false);
    expect(nextBooleanState(false)).toBeNull();

    render(<BooleanToggle category={{ ...cat(7, 'boolean'), name: 'Sport' }} date="2026-03-01" initial={null} />);
    const button = () => screen.getByRole('button', { name: /^Sport:/ });
    expect(button()).toHaveAccessibleName('Sport: not recorded');
    await userEvent.click(button());
    expect(button()).toHaveAccessibleName('Sport: yes');
    expect(setValue).toHaveBeenLastCalledWith('2026-03-01', 7, true);
    await userEvent.click(button());
    expect(button()).toHaveAccessibleName('Sport: no');
    expect(setValue).toHaveBeenLastCalledWith('2026-03-01', 7, false);
    await userEvent.click(button());
    expect(button()).toHaveAccessibleName('Sport: not recorded');
    expect(setValue).toHaveBeenLastCalledWith('2026-03-01', 7, null);
  });

  it('rolls back and offers a retry when saving fails', async () => {
    setValue.mockRejectedValueOnce(new Error('offline'));
    render(<BooleanToggle category={{ ...cat(7, 'boolean'), name: 'Sport' }} date="2026-03-01" initial={false} />);
    await userEvent.click(screen.getByRole('button', { name: /^Sport:/ }));
    expect(await screen.findByRole('button', { name: 'Not saved, retry' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Sport:/ })).toHaveAccessibleName('Sport: no');
  });
});
