import type { Category, EntryValue } from '@shared/types';
import { Icon } from './Icon';
import { useFieldSaver } from './useFieldSaver';

/** Next state when tapped: not recorded → yes → no → not recorded. */
export function nextBooleanState(value: boolean | null): boolean | null {
  if (value === null) return true;
  if (value === true) return false;
  return null;
}

const STATE_TEXT = (v: boolean | null) => (v === null ? 'not recorded' : v ? 'yes' : 'no');

interface BooleanToggleProps {
  category: Category;
  date: string;
  initial: boolean | null;
  onSaved?: (value: EntryValue) => void;
}

/**
 * Compact yes/no property: a round icon button with its name underneath.
 * Tap once for yes (filled), twice for no (red, crossed), three times to clear.
 */
export function BooleanToggle({ category, date, initial, onSaved }: BooleanToggleProps) {
  const { value, status, error, change, retry } = useFieldSaver(date, category.id, initial, onSaved);
  const v = typeof value === 'boolean' ? value : null;
  const state = v === null ? 'unset' : v ? 'yes' : 'no';

  return (
    <div className={`toggle toggle-${state}${status === 'saving' ? ' saving' : ''}${status === 'error' ? ' failed' : ''}`}>
      <button
        type="button"
        className="toggle-button"
        aria-label={`${category.name}: ${STATE_TEXT(v)}`}
        title={`${category.name}${category.required ? ' (required)' : ''}: ${STATE_TEXT(v)} (tap to change)`}
        onClick={() => change(nextBooleanState(v))}
      >
        <Icon name={category.icon} />
        {v !== null && (
          <span className="toggle-badge" aria-hidden="true">
            <span className={`mdi ${v ? 'mdi-check' : 'mdi-close'}`} />
          </span>
        )}
      </button>
      <span className="toggle-label" aria-hidden="true">
        {category.name}
        {category.required && <span className="required-mark">*</span>}
      </span>
      {status === 'error' && (
        <button type="button" className="link-button toggle-retry" onClick={retry} title={error ?? undefined}>
          Not saved, retry
        </button>
      )}
    </div>
  );
}

/** Grid of compact yes/no toggles. */
export function BooleanGrid({
  categories,
  date,
  values,
  onSaved,
}: {
  categories: Category[];
  date: string;
  values: Record<string, unknown>;
  onSaved?: (categoryId: number, value: EntryValue) => void;
}) {
  if (categories.length === 0) return null;
  return (
    <div className="toggle-grid">
      {categories.map((c) => {
        const initial = values[c.id];
        return (
          <BooleanToggle
            key={`${date}:${c.id}`}
            category={c}
            date={date}
            initial={typeof initial === 'boolean' ? initial : null}
            onSaved={(v) => onSaved?.(c.id, v)}
          />
        );
      })}
    </div>
  );
}
