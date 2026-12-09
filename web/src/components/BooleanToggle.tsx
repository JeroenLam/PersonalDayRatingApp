import type { Category, EntryValue } from '@shared/types';
import { Icon } from './Icon';
import { useFieldSaver } from './useFieldSaver';

/**
 * Next value when tapped. A yes/no property is "no" unless marked yes, so a
 * tap marks it yes and the next tap clears it again. An explicit "no" stored
 * by older versions behaves like a cleared value.
 */
export function nextBooleanState(value: boolean | null): boolean | null {
  return value === true ? null : true;
}

const STATE_TEXT = (yes: boolean) => (yes ? 'yes' : 'no');

interface BooleanToggleProps {
  category: Category;
  date: string;
  initial: boolean | null;
  onSaved?: (value: EntryValue) => void;
}

/**
 * Compact yes/no property: a round icon button with its name underneath.
 * It is "no" until tapped; a tap marks it yes (filled, with a check) and the
 * next tap sets it back to no.
 */
export function BooleanToggle({ category, date, initial, onSaved }: BooleanToggleProps) {
  const { value, status, error, change, retry } = useFieldSaver(date, category.id, initial, onSaved);
  const v = typeof value === 'boolean' ? value : null;
  const yes = v === true;
  const state = yes ? 'yes' : 'no';

  return (
    <div className={`toggle toggle-${state}${status === 'saving' ? ' saving' : ''}${status === 'error' ? ' failed' : ''}`}>
      <button
        type="button"
        className="toggle-button"
        aria-label={`${category.name}: ${STATE_TEXT(yes)}`}
        aria-pressed={yes}
        title={`${category.name}: ${STATE_TEXT(yes)} (tap to change)`}
        onClick={() => change(nextBooleanState(v))}
      >
        <Icon name={category.icon} />
        {yes && (
          <span className="toggle-badge" aria-hidden="true">
            <span className="mdi mdi-check" />
          </span>
        )}
      </button>
      <span className="toggle-label" aria-hidden="true">
        {category.name}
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
