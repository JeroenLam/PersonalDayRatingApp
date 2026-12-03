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
