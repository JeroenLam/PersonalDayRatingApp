import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Category, CategoryGroup } from '@shared/types';
import { api } from '../src/api/client';
import { CategoryTreeSection } from '../src/pages/settings/CategoryTreeSection';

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
  required: false,
  options: [],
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

describe('CategoryTreeSection', () => {
  // Top level: [Work] · Read · [Health] · [Empty] · Write. Work holds Sport, Mail, Meet.
  const at = (c: Category, sortOrder: number): Category => ({ ...c, sortOrder });
  const all = [
    at(cat(1, 'Sport', 10), 10),
    at(cat(2, 'Read', null), 1),
    at(cat(3, 'Mail', 10), 11),
    at(cat(4, 'Gym', 11), 13),
    at(cat(5, 'Meet', 10), 14),
    at(cat(6, 'Old', 10, true), 15),
    at(cat(7, 'Write', null), 4),
  ];
  const groups = [
    { ...group(10, 'Work'), sortOrder: 0 },
    { ...group(11, 'Health'), sortOrder: 2 },
    { ...group(12, 'Empty'), sortOrder: 3 },
  ];
  const tree = () => screen.getByRole('list', { name: 'Categories and groups' });
  const topLevel = () =>
    [...tree().querySelectorAll(':scope > li > .tree-row')].map(
      (row) => `${row.classList.contains('group-node') ? 'group' : 'category'}:${row.querySelector('.category-name span')!.textContent}`,
    );

  it('shows groups and ungrouped categories on one level, with group members nested', () => {
    setup(all, groups);
    expect(topLevel()).toEqual(['group:Work', 'category:Read', 'group:Health', 'group:Empty', 'category:Write']);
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
    expect(tree()).toHaveTextContent('Group · 3 categories');
    expect(tree()).toHaveTextContent('Group · 1 category');
    // Archived categories are not in the tree.
    expect(tree()).not.toHaveTextContent('Old');
    // Nested rows hang from tree lines; top-level categories do not.
    expect(tree().querySelectorAll('.tree-leaf .category-node')).toHaveLength(4);
    expect(tree().querySelectorAll(':scope > li.top-category')).toHaveLength(2);
  });

  it('moves a top-level category past a group, sending the whole top level', async () => {
    const reorder = vi.spyOn(api, 'reorder').mockResolvedValue({ ok: true });
    setup(all, groups);
    expect(screen.getByRole('button', { name: 'Move Work up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Write down' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Move Read up' }));
    expect(reorder).toHaveBeenCalledWith([
      { type: 'category', id: 2 },
      { type: 'group', id: 10 },
      { type: 'group', id: 11 },
      { type: 'group', id: 12 },
      { type: 'category', id: 7 },
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Move Health up' }));
    expect(reorder).toHaveBeenLastCalledWith([
      { type: 'group', id: 10 },
      { type: 'group', id: 11 },
      { type: 'category', id: 2 },
      { type: 'group', id: 12 },
      { type: 'category', id: 7 },
    ]);
  });

  it('moves a category among the members of its group only', async () => {
    const reorder = vi.spyOn(api, 'reorder').mockResolvedValue({ ok: true });
    setup(all, groups);
    expect(screen.getByRole('button', { name: 'Move Sport up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Meet down' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Gym up' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Move Mail down' }));
    expect(reorder).toHaveBeenCalledWith([
      { type: 'category', id: 1 },
      { type: 'category', id: 5 },
      { type: 'category', id: 3 },
    ]);
  });

  it('offers group actions, including adding a category to that group', async () => {
    setup(all, groups);
    expect(screen.getByRole('link', { name: 'Add category to Health' })).toHaveAttribute(
      'href',
      '/settings/categories/new?group=11',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Rename Work' }));
    expect(screen.getByLabelText('Group name')).toHaveValue('Work');
  });
});
