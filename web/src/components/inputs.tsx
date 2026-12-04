import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { ratingColor } from '@shared/colors';

interface RatingInputProps {
  labelledBy: string;
  value: number | null;
  min: number;
  max: number;
  /** `slider` always shows a slider; `buttons` shows buttons for up to 11 steps. */
  display?: 'buttons' | 'slider';
  onChange: (value: number | null) => void;
}

/** Ranges with more steps than this always use a slider: the buttons would not fit. */
export const MAX_BUTTON_STEPS = 11;

/** Numbers under a slider: every value for small ranges, otherwise about six evenly spaced ones. */
export function scaleLabels(min: number, max: number): number[] {
  const steps = max - min;
  if (steps <= 0) return [min];
  if (steps < MAX_BUTTON_STEPS) return Array.from({ length: steps + 1 }, (_, i) => min + i);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((s) => steps / s <= 6) ?? Math.ceil(steps / 6);
  const labels = [min];
  for (let n = Math.ceil(min / step) * step; n < max; n += step) if (n > min && (n - min) / steps > 0.08 && (max - n) / steps > 0.08) labels.push(n);
  labels.push(max);
  return labels;
}

/**
 * Whole-number rating: a row of buttons, or a slider with a numeric readout
 * when chosen or when the range is too large for buttons.
 */
export function RatingInput({ labelledBy, value, min, max, display = 'buttons', onChange }: RatingInputProps) {
  const steps = max - min + 1;
  const outOfRange = value !== null && (value < min || value > max);

  if (display === 'slider' || steps > MAX_BUTTON_STEPS) {
    const shown = value === null ? null : Math.min(max, Math.max(min, value));
    return (
      <div className="rating-slider">
        <div className="rating-slider-row">
          <div className="rating-slider-track">
            <input
              type="range"
              min={min}
              max={max}
              step={1}
              value={shown ?? Math.round((min + max) / 2)}
              aria-labelledby={labelledBy}
              aria-valuetext={value === null ? 'Not recorded' : String(value)}
              className={value === null ? 'unset' : ''}
              style={shown !== null ? { accentColor: ratingColor(shown, min, max) } : undefined}
              onChange={(e) => onChange(Number(e.target.value))}
              // A tap on the thumb of an unset slider records the value it shows.
              onClick={(e) => value === null && onChange(Number(e.currentTarget.value))}
            />
            <div className="rating-scale" aria-hidden="true">
              {scaleLabels(min, max).map((n) => (
                <span key={n} style={{ left: `${((n - min) / (max - min)) * 100}%` }}>
                  {n}
                </span>
              ))}
            </div>
          </div>
          {value === null ? (
            <output className="rating-readout unset">Not set</output>
          ) : (
            <output
              className="rating-readout"
              style={{ background: ratingColor(shown!, min, max), borderColor: 'transparent' }}
            >
              {value}
            </output>
          )}
        </div>
        {value === null ? (
          <p className="slider-hint">Slide or tap the bar to record a value.</p>
        ) : (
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
