import { useDeferredValue, useId, useMemo, useState } from 'react';
import { searchIcons } from '../lib/mdiNames';
import { Icon } from './Icon';

interface IconPickerProps {
  value: string;
  onChange: (icon: string) => void;
}

/** Searchable grid of the bundled Material Design Icons. No network requests. */
export default function IconPicker({ value, onChange }: IconPickerProps) {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const results = useMemo(() => searchIcons(deferred), [deferred]);
  const searchId = useId();

  return (
    <div className="icon-picker">
      <div className="icon-picker-current">
        <Icon name={value} className="icon-preview" />
        <code>{value}</code>
      </div>
      <label htmlFor={searchId} className="visually-hidden">
        Search icons
      </label>
      <input
        id={searchId}
        className="input"
        type="search"
        placeholder="Search icons, e.g. sleep, run, food"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="icon-grid" role="group" aria-label="Icons">
        {results.map((name) => (
          <button
            key={name}
            type="button"
            className={name === value ? 'selected' : ''}
            aria-pressed={name === value}
            aria-label={name.slice(4).replace(/-/g, ' ')}
            title={name}
            onClick={() => onChange(name)}
          >
            <Icon name={name} />
          </button>
        ))}
      </div>
      {results.length === 0 && <p className="empty">No icons match “{query}”.</p>}
    </div>
  );
}
