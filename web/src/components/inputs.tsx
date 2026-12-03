import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { ratingColor } from '@shared/colors';

interface RatingInputProps {
  labelledBy: string;
  value: number | null;
  min: number;
  max: number;
  onChange: (value: number | null) => void;
}

/**
 * Whole-number rating. Small ranges (up to 11 steps) show a row of buttons;
 * larger ranges show a slider with a numeric readout.
 */
export function RatingInput({ labelledBy, value, min, max, onChange }: RatingInputProps) {
  const steps = max - min + 1;
  const outOfRange = value !== null && (value < min || value > max);

  if (steps > 11) {
    return (
      <div className="rating-slider">
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          value={value ?? Math.round((min + max) / 2)}
          aria-labelledby={labelledBy}
          aria-valuetext={value === null ? 'Not recorded' : String(value)}
          className={value === null ? 'unset' : ''}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <output className="rating-readout">{value ?? '–'}</output>
        {value !== null && (
          <button type="button" className="link-button" onClick={() => onChange(null)}>
            Clear
          </button>
        )}
        {outOfRange && <p className="field-warning">{value} is outside the current range</p>}
      </div>
    );
  }

  const options = Array.from({ length: steps }, (_, i) => min + i);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const current = value ?? (e.key === 'ArrowRight' ? min - 1 : max + 1);
    const next = Math.min(max, Math.max(min, current + (e.key === 'ArrowRight' ? 1 : -1)));
    onChange(next);
    const group = e.currentTarget;
    requestAnimationFrame(() => group.querySelector<HTMLButtonElement>(`[data-value="${next}"]`)?.focus());
  };

  return (
    <div>
      <div
        className={`rating-buttons${steps > 5 ? ' many' : ''}`}
        role="radiogroup"
        aria-labelledby={labelledBy}
        style={{ '--steps': steps } as CSSProperties}
        onKeyDown={onKeyDown}
      >
        {options.map((n) => {
          const selected = value === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={selected}
              data-value={n}
              tabIndex={selected || (value === null && n === min) ? 0 : -1}
              className={selected ? 'selected' : ''}
              style={selected ? { background: ratingColor(n, min, max), borderColor: 'transparent' } : undefined}
              onClick={() => onChange(selected ? null : n)}
            >
              {n}
            </button>
          );
        })}
      </div>
      {outOfRange && <p className="field-warning">Recorded value {value} is outside the current range {min}–{max}</p>}
    </div>
  );
}

interface BooleanInputProps {
  labelledBy: string;
  value: boolean | null;
  onChange: (value: boolean | null) => void;
}

/** Yes / No buttons. Pressing the selected one again clears it back to "not recorded". */
export function BooleanInput({ labelledBy, value, onChange }: BooleanInputProps) {
  return (
    <div className="boolean-buttons" role="group" aria-labelledby={labelledBy}>
      <button
        type="button"
        aria-pressed={value === true}
        className={value === true ? 'selected yes' : ''}
        onClick={() => onChange(value === true ? null : true)}
      >
        <span className="mdi mdi-check" aria-hidden="true" /> Yes
      </button>
      <button
        type="button"
        aria-pressed={value === false}
        className={value === false ? 'selected no' : ''}
        onClick={() => onChange(value === false ? null : false)}
      >
        <span className="mdi mdi-close" aria-hidden="true" /> No
      </button>
      {value === null && <span className="not-recorded">Not recorded</span>}
    </div>
  );
}

interface TextInputProps {
  labelledBy: string;
  value: string;
  placeholder: string | null;
  onChange: (value: string) => void;
  onBlur: () => void;
}

/** Multi-line text that grows with its content. */
export function TextInput({ labelledBy, value, placeholder, onChange, onBlur }: TextInputProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      className="text-input"
      rows={3}
      value={value}
      placeholder={placeholder ?? undefined}
      aria-labelledby={labelledBy}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
    />
  );
}
