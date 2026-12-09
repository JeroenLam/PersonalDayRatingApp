/**
 * Colours used to highlight days in the summary calendar.
 * Ratings run from red (minimum) through amber to green (maximum), one
 * distinct colour per integer step. Booleans are green (yes) or red (no).
 */

export const BOOLEAN_YES_COLOR = 'hsl(140 55% 42%)';
export const BOOLEAN_NO_COLOR = 'hsl(0 70% 52%)';

/** Hue for a rating: 0 (red) at `min`, 130 (green) at `max`. */
export function ratingHue(value: number, min: number, max: number): number {
  if (max <= min) return 130;
  const clamped = Math.min(max, Math.max(min, value));
  const t = (clamped - min) / (max - min);
  return Math.round(t * 130);
}

export function ratingColor(value: number, min: number, max: number): string {
  return `hsl(${ratingHue(value, min, max)} 65% 48%)`;
}

/** Legend entries for every integer step of a rating range. */
export function ratingLegend(min: number, max: number): { value: number; color: string }[] {
  const out: { value: number; color: string }[] = [];
  for (let v = min; v <= max; v++) out.push({ value: v, color: ratingColor(v, min, max) });
  return out;
}

export function booleanColor(value: boolean): string {
  return value ? BOOLEAN_YES_COLOR : BOOLEAN_NO_COLOR;
}

/** Colours a tag option can have; stored by name. */
export const TAG_COLORS = {
  red: 'hsl(0 70% 52%)',
  orange: 'hsl(28 85% 52%)',
  yellow: 'hsl(46 90% 48%)',
  green: 'hsl(140 55% 42%)',
  teal: 'hsl(175 60% 38%)',
  blue: 'hsl(212 75% 52%)',
  purple: 'hsl(270 55% 56%)',
  pink: 'hsl(330 70% 58%)',
  grey: 'hsl(220 8% 55%)',
} as const;
export type TagColor = keyof typeof TAG_COLORS;
export const TAG_COLOR_NAMES = Object.keys(TAG_COLORS) as TagColor[];

export function tagColor(name: string | null): string | null {
  return name && name in TAG_COLORS ? TAG_COLORS[name as TagColor] : null;
}
