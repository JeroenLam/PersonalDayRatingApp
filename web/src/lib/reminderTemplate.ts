import type { Category } from '@shared/types';
import { fieldKey, fieldName, parseTemplate, templateError, templateRefs } from '@shared/template';

const MORNING_GREETING = 'Good morning!';

/** The category holding the goals: the one a reflection looks back on, else by name. */
export function goalsCategory(categories: readonly Category[]): Category | undefined {
  const texts = categories.filter((c) => c.kind === 'text');
  return (
    texts.find((c) => fieldKey(c.name) === 'goals_for_tomorrow') ??
    texts.find((c) => texts.some((r) => r.reflectsCategoryId === c.id))
  );
}

export function includesGoals(message: string, name: string): boolean {
  if (templateError(message)) return false;
  return templateRefs(parseTemplate(message)).some((r) => r.day === 'yesterday' && fieldKey(r.field) === fieldKey(name));
}

/** Append the previous day's goals to a message; the line is left out when there are none. */
export function addGoals(message: string, name: string): string {
  const ref = `yesterday.${fieldName(name)}`;
  return `${message.trim() || MORNING_GREETING}\n{% if ${ref} %}Yesterday's goals: {{ ${ref} }}{% endif %}`;
}

/** Take the goals out again, along with the line or block that shows them. */
export function removeGoals(message: string, name: string): string {
  const isGoals = (ref: string) => {
    const m = /^\s*yesterday\s*\.([^|]*)/i.exec(ref);
    return !!m && fieldKey(m[1]!) === fieldKey(name);
  };
  const result = message
    .replace(/\n?\{%\s*if\s+([^%]*?)\s*%\}(?:(?!\{%)[\s\S])*\{%\s*endif\s*%\}/g, (block, ref) =>
      isGoals(ref) ? '' : block,
    )
    .replace(/\{\{([\s\S]*?)\}\}/g, (tag, ref) => (isGoals(ref) ? '' : tag))
    .trim();
  return result === MORNING_GREETING ? '' : result;
}
