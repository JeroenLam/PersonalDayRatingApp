import { useId, useState, type FormEvent } from 'react';
import { tagColor } from '@shared/colors';
import { TAG_NAME_MAX } from '@shared/fields';
import type { TagOption } from '@shared/types';
import { Icon } from './Icon';

/** Options shown on the day page: active ones, plus archived ones chosen on this day. */
export function visibleOptions(options: readonly TagOption[], selected: readonly number[]): TagOption[] {
  return options.filter((o) => !o.archived || selected.includes(o.id));
}

/** Toggle one option in a set of chosen option ids (kept sorted). */
export function toggleTag(selected: readonly number[], id: number): number[] {
  return selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id].sort((a, b) => a - b);
}

interface TagInputProps {
  labelledBy: string;
  /** The category's name, for labels like "New tag for Emotions". */
  name: string;
  options: readonly TagOption[];
  value: readonly number[];
  onChange: (value: number[]) => void;
  /** Add a new option; resolves with it. Without this, no inline add. */
  onAdd?: (name: string) => Promise<TagOption>;
}

/**
 * Multi-select chips: each option is a toggle button (pressed when chosen).
 * A "New tag" chip adds an option inline and chooses it.
 */
export function TagInput({ labelledBy, name, options, value, onChange, onAdd }: TagInputProps) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Options added here, until the category list has been reloaded with them.
  const [added, setAdded] = useState<TagOption[]>([]);
  const inputId = useId();
  const shown = visibleOptions([...options, ...added.filter((a) => !options.some((o) => o.id === a.id))], value);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || !onAdd) return;
    setBusy(true);
    try {
      const option = await onAdd(trimmed);
      setAdded((list) => [...list, option]);
      setNewName('');
      setAdding(false);
      setError(null);
      if (!value.includes(option.id)) onChange(toggleTag(value, option.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the tag');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tag-input">
      <div className="tag-chips" role="group" aria-labelledby={labelledBy}>
        {shown.map((o) => {
          const on = value.includes(o.id);
          const color = tagColor(o.color);
          return (
            <button
              key={o.id}
              type="button"
              className={`tag-chip${on ? ' selected' : ''}`}
              aria-pressed={on}
              onClick={() => onChange(toggleTag(value, o.id))}
            >
              {color && <span className="tag-dot" style={{ background: color }} aria-hidden="true" />}
              {o.icon && <Icon name={o.icon} />}
              <span>{o.name}</span>
              {on && <span className="mdi mdi-check tag-check" aria-hidden="true" />}
            </button>
          );
        })}
        {onAdd && !adding && (
          <button type="button" className="tag-chip tag-add" onClick={() => setAdding(true)}>
            <Icon name="mdi-plus" />
            <span>New tag</span>
          </button>
        )}
      </div>
      {shown.length === 0 && !adding && <p className="muted tag-empty">No tags yet.</p>}
      {onAdd && adding && (
        <form className="inline-form tag-add-form" onSubmit={(e) => void submit(e)}>
          <label htmlFor={inputId} className="visually-hidden">
            New tag for {name}
          </label>
          <input
            id={inputId}
            className="input"
            value={newName}
            maxLength={TAG_NAME_MAX}
            placeholder="New tag"
            autoFocus
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setAdding(false);
            }}
          />
          <button type="submit" className="button" disabled={busy || !newName.trim()}>
            Add
          </button>
          <button type="button" className="button subtle" onClick={() => setAdding(false)}>
            Cancel
          </button>
        </form>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
