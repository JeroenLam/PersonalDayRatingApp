import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Category, CategoryGroup } from '@shared/types';
import { api } from '../src/api/client';
import { CategoryTreeSection, swapInOrder } from '../src/pages/settings/CategoryTreeSection';

const cat = (id: number, name: string, groupId: number | null, archived = false): Category => ({
  id,
  name,
  icon: 'mdi-star',
  kind: 'boolean',
  minValue: null,
  maxValue: null,
  placeholder: null,
  reflectsCategoryId: null,
  groupId,
  ratingStyle: 'buttons',
  fullWidth: false,
  sortOrder: id,
  archived,
  createdAt: '',
  updatedAt: '',
});
const group = (id: number, name: string): CategoryGroup => ({ id, name, fullWidth: false, sortOrder: id, createdAt: '', updatedAt: '' });

const state = vi.hoisted(() => ({
  value: { all: [] as Category[], active: [] as Category[], groups: [] as CategoryGroup[], reload: async () => {} },
}));
vi.mock('../src/state/categories', () => ({ useCategories: () => state.value }));

function setup(all: Category[], groups: CategoryGroup[]) {
  state.value = { all, active: all.filter((c) => !c.archived), groups, reload: vi.fn(async () => {}) };
  return render(
    <MemoryRouter>
      <CategoryTreeSection />
    </MemoryRouter>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('swapInOrder', () => {
  it('swaps only the two ids and keeps every other position', () => {
    expect(swapInOrder([1, 2, 3, 4, 5], 2, 5)).toEqual([1, 5, 3, 4, 2]);
    expect(swapInOrder([1, 2], 1, 9)).toEqual([1, 2]);
  });
});

describe('CategoryTreeSection', () => {
  // Global order interleaves groups: Sport(W) · Read(-) · Mail(W) · Gym(H) · Meet(W)
  const all = [
    cat(1, 'Sport', 10),
    cat(2, 'Read', null),
    cat(3, 'Mail', 10),
    cat(4, 'Gym', 11),
    cat(5, 'Meet', 10),
    cat(6, 'Old', 10, true),
  ];
  const groups = [group(10, 'Work'), group(11, 'Health'), group(12, 'Empty')];

  it('nests categories under their group, in order, with ungrouped ones last', () => {
    setup(all, groups);
    const tree = screen.getByRole('list', { name: 'Categories and groups' });
    const names = (label: string) =>
      within(screen.getByRole('list', { name: label }))
        .getAllByRole('listitem')
        .map((li) => li.textContent);

    expect(names('Categories in Work')).toEqual([
      expect.stringContaining('Sport'),
      expect.stringContaining('Mail'),
      expect.stringContaining('Meet'),
    ]);
    expect(names('Categories in Health')).toEqual([expect.stringContaining('Gym')]);
    expect(names('Categories in Empty')).toEqual(['No categories yet']);
    expect(names('Categories not in a group')).toEqual([expect.stringContaining('Read')]);
    expect(tree).toHaveTextContent('Group · 3 categories');
    expect(tree).toHaveTextContent('Group · 1 category');
    // Archived categories are not in the tree.
    expect(tree).not.toHaveTextContent('Old');

    // Branches in order: groups, then "Not in a group".
    const branches = tree.querySelectorAll(':scope > li > .tree-row');
    expect([...branches].map((b) => b.className)).toEqual([
      'tree-row group-node',
      'tree-row group-node',
      'tree-row group-node',
      'tree-row ungrouped-node',
    ]);
    expect(tree.querySelectorAll('.tree-leaf .category-node')).toHaveLength(5);
  });

  it('hides "Not in a group" when every category has a group', () => {
    setup([cat(1, 'Sport', 10)], [group(10, 'Work')]);
    expect(screen.queryByRole('list', { name: 'Categories not in a group' })).toBeNull();
  });

  it('moves a category among its siblings only', async () => {
    const reorder = vi.spyOn(api, 'reorderCategories').mockResolvedValue(undefined as never);
    setup(all, groups);
    expect(screen.getByRole('button', { name: 'Move Sport up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Meet down' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Gym up' })).toBeDisabled();

    // Mail swaps with Sport, its sibling in Work, skipping nothing else.
    await userEvent.click(screen.getByRole('button', { name: 'Move Mail up' }));
    expect(reorder).toHaveBeenCalledWith([3, 2, 1, 4, 5]);
    // Mail swaps with Meet, jumping over Gym of another group.
    await userEvent.click(screen.getByRole('button', { name: 'Move Mail down' }));
    expect(reorder).toHaveBeenLastCalledWith([1, 2, 5, 4, 3]);
  });

  it('offers group actions, including adding a category to that group', async () => {
    const reorderGroups = vi.spyOn(api, 'reorderGroups').mockResolvedValue(undefined as never);
    setup(all, groups);
    expect(screen.getByRole('link', { name: 'Add category to Health' })).toHaveAttribute(
      'href',
      '/settings/categories/new?group=11',
    );
    expect(screen.getByRole('button', { name: 'Move Work up' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Move Health up' }));
    expect(reorderGroups).toHaveBeenCalledWith([11, 10, 12]);

    await userEvent.click(screen.getByRole('button', { name: 'Rename Work' }));
    expect(screen.getByLabelText('Group name')).toHaveValue('Work');
  });
});
