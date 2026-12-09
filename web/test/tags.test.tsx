import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Category, TagOption } from '@shared/types';
import { api } from '../src/api/client';
import { CategoryField } from '../src/components/CategoryField';
import { TagInput, toggleTag, visibleOptions } from '../src/components/TagInput';
import {
  draftsError,
  draftsFrom,
  draftsToInput,
  TagOptionsEditor,
  type OptionDraft,
} from '../src/components/TagOptionsEditor';
import { choiceMode, choiceValue, propertyChoices } from '../src/lib/calendar';

const option = (id: number, name: string, extra: Partial<TagOption> = {}): TagOption => ({
  id,
  name,
  icon: null,
  color: null,
  sortOrder: id,
  archived: false,
  ...extra,
});

const emotions: Category = {
  id: 5,
  name: 'Emotions',
  icon: 'mdi-emoticon-outline',
  kind: 'tags',
  minValue: null,
  maxValue: null,
  placeholder: null,
  reflectsCategoryId: null,
  groupId: null,
  ratingStyle: 'buttons',
  fullWidth: false,
  required: false,
  options: [option(1, 'Happy', { color: 'yellow' }), option(2, 'Anxious'), option(3, 'Old', { archived: true })],
  sortOrder: 0,
  archived: false,
  createdAt: '',
  updatedAt: '',
};

afterEach(() => vi.restoreAllMocks());

describe('tag helpers', () => {
  it('toggles ids and keeps them sorted', () => {
    expect(toggleTag([3], 1)).toEqual([1, 3]);
    expect(toggleTag([1, 3], 3)).toEqual([1]);
  });

  it('hides archived options unless chosen', () => {
    expect(visibleOptions(emotions.options, []).map((o) => o.name)).toEqual(['Happy', 'Anxious']);
    expect(visibleOptions(emotions.options, [3]).map((o) => o.name)).toEqual(['Happy', 'Anxious', 'Old']);
  });
});

describe('TagInput', () => {
  function Harness({ onAdd }: { onAdd?: (name: string) => Promise<TagOption> }) {
    const [value, setValue] = useState<number[]>([2]);
    return (
      <>
        <h2 id="t">Emotions</h2>
        <TagInput labelledBy="t" name="Emotions" options={emotions.options} value={value} onChange={setValue} onAdd={onAdd} />
        <output data-testid="value">{value.join(',')}</output>
      </>
    );
  }

  it('shows chips as toggle buttons in a labelled group', async () => {
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'Emotions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anxious' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Happy' }));
    expect(screen.getByTestId('value')).toHaveTextContent('1,2');
    await userEvent.click(screen.getByRole('button', { name: 'Anxious' }));
    expect(screen.getByTestId('value')).toHaveTextContent(/^1$/);
    expect(screen.queryByRole('button', { name: 'Old' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New tag' })).not.toBeInTheDocument();
  });

  it('adds a new tag inline and chooses it', async () => {
    const onAdd = vi.fn(async (name: string) => option(9, name));
    render(<Harness onAdd={onAdd} />);
    await userEvent.click(screen.getByRole('button', { name: 'New tag' }));
    await userEvent.type(screen.getByLabelText('New tag for Emotions'), 'Calm{Enter}');
    expect(onAdd).toHaveBeenCalledWith('Calm');
    expect(await screen.findByRole('button', { name: 'Calm' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('value')).toHaveTextContent('2,9');
  });

  it('shows why adding failed', async () => {
    render(<Harness onAdd={async () => Promise.reject(new Error('There is already a tag named "Happy"'))} />);
    await userEvent.click(screen.getByRole('button', { name: 'New tag' }));
    await userEvent.type(screen.getByLabelText('New tag for Emotions'), 'happy{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('already a tag');
  });
});

describe('CategoryField with a tag list', () => {
  it('saves the chosen set immediately', async () => {
    const setValue = vi.spyOn(api, 'setValue').mockImplementation(async (date, categoryId, value) => ({ date, categoryId, value }));
    render(<CategoryField category={emotions} all={[emotions]} date="2026-03-01" initial={null} />);
    await userEvent.click(screen.getByRole('button', { name: 'Anxious' }));
    await waitFor(() => expect(setValue).toHaveBeenCalledWith('2026-03-01', 5, [2]));
    await userEvent.click(screen.getByRole('button', { name: 'Anxious' }));
    await waitFor(() => expect(setValue).toHaveBeenLastCalledWith('2026-03-01', 5, []));
  });
});

describe('TagOptionsEditor', () => {
  function Harness({ initial }: { initial: OptionDraft[] }) {
    const [options, setOptions] = useState(initial);
    return (
      <>
        <TagOptionsEditor options={options} onChange={setOptions} />
        <output data-testid="json">{JSON.stringify(draftsToInput(options))}</output>
      </>
    );
  }
  const json = () => JSON.parse(screen.getByTestId('json').textContent!) as unknown[];

  it('adds, renames, reorders, colours and archives options', async () => {
    render(<Harness initial={draftsFrom(emotions.options.slice(0, 2))} />);
    await userEvent.type(screen.getByLabelText('New tag'), 'Tired{Enter}');
    fireEvent.change(screen.getByLabelText('Name of tag 1'), { target: { value: 'Joyful' } });
    await userEvent.click(screen.getByRole('button', { name: 'Move Tired up' }));
    await userEvent.selectOptions(screen.getByLabelText('Colour of Tired'), 'blue');
    await userEvent.click(screen.getByRole('button', { name: 'Archive Anxious' }));
    expect(json()).toEqual([
      { id: 1, name: 'Joyful', icon: null, color: 'yellow', archived: false },
      { name: 'Tired', icon: null, color: 'blue', archived: false },
      { id: 2, name: 'Anxious', icon: null, color: null, archived: true },
    ]);
    expect(screen.queryByRole('button', { name: 'Archive Tired' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Tired' }));
    expect(json()).toHaveLength(2);
  });

  it('reports names that cannot be saved', () => {
    const d = (name: string, archived = false): OptionDraft => ({ key: name, name, icon: null, color: null, archived });
    expect(draftsError([d('a'), d(' ')])).toMatch(/needs a name/);
    expect(draftsError([d('a;b')])).toMatch(/;/);
    expect(draftsError([d('Happy'), d('happy ')])).toMatch(/same name/);
    expect(draftsError([d('Happy'), d('happy', true)])).toBeNull();
  });
});

describe('summary calendar choices', () => {
  const rating: Category = { ...emotions, id: 1, name: 'Day score', kind: 'rating', minValue: 1, maxValue: 5, options: [] };
  const text: Category = { ...emotions, id: 2, name: 'Goals', kind: 'text', options: [] };

  it('offers each active tag as a yes/no property', () => {
    const choices = propertyChoices([rating, text, emotions]);
    expect(choices.map((c) => [c.value, c.label])).toEqual([
      ['1', 'Day score'],
      ['5:1', 'Happy'],
      ['5:2', 'Anxious'],
    ]);
    expect(choiceMode(choices[1])).toEqual({ type: 'boolean', name: 'Emotions: Happy' });
    expect(choiceMode(choices[0])).toEqual({ type: 'rating', name: 'Day score', min: 1, max: 5 });
    expect(choiceMode(undefined)).toEqual({ type: 'filled' });
    expect(choiceValue(choices[1]!, [1, 2])).toBe(true);
    expect(choiceValue(choices[1]!, [])).toBe(false);
    expect(choiceValue(choices[0]!, 4)).toBe(4);
  });
});
