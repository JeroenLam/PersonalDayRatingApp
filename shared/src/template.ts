/**
 * A small Jinja-like template language for reminder messages:
 *
 *   {{ Goals for tomorrow }}                    today's value of a category
 *   {{ yesterday.Goals for tomorrow }}          the value of the day before
 *   {{ yesterday.day_score | default("-") }}    text to use when there is none
 *   {% if yesterday.Sleep score %}…{% endif %}  only when there is a value
 *
 * Nothing is evaluated: a template can only read category values.
 */

export type TemplateDay = 'today' | 'yesterday';

export interface FieldRef {
  day: TemplateDay;
  /** Category name as written in the template. */
  field: string;
}

export type TemplateNode =
  | { type: 'text'; text: string }
  | ({ type: 'value'; fallback: string } & FieldRef)
  | ({ type: 'if'; children: TemplateNode[] } & FieldRef);

export class TemplateError extends Error {}

const TAG_RE = /(\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\})/;

/** Names match ignoring case, spacing and punctuation: "Day score" = "day_score". */
export function fieldKey(name: string): string {
  const lower = name.trim().toLowerCase();
  return lower.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || lower;
}

/** How to write a category name inside a tag. */
export function fieldName(name: string): string {
  return /[{}|%]|^(today|yesterday)\./i.test(name) ? fieldKey(name) : name;
}

function parseRef(source: string): FieldRef {
  const m = /^(?:(today|yesterday)\s*\.\s*)?([\s\S]*)$/i.exec(source.trim())!;
  const field = m[2]!.trim();
  if (!field) throw new TemplateError('A tag is missing the field name');
  return { day: (m[1]?.toLowerCase() as TemplateDay | undefined) ?? 'today', field };
}

function parseValue(source: string): TemplateNode {
  const pipe = source.indexOf('|');
  if (pipe < 0) return { type: 'value', fallback: '', ...parseRef(source) };
  const filter = /^\s*default\s*\(\s*(?:"([^"]*)"|'([^']*)')\s*\)\s*$/.exec(source.slice(pipe + 1));
  if (!filter) throw new TemplateError('The only filter is default("text")');
  return { type: 'value', fallback: filter[1] ?? filter[2] ?? '', ...parseRef(source.slice(0, pipe)) };
}

export function parseTemplate(template: string): TemplateNode[] {
  const root: TemplateNode[] = [];
  const stack = [root];
  // split() with a capture group puts the tags at the odd positions.
  template.split(TAG_RE).forEach((part, i) => {
    const nodes = stack[stack.length - 1]!;
    if (i % 2 === 0) {
      if (part.includes('{{') || part.includes('{%')) throw new TemplateError('A tag is not closed');
      if (part) nodes.push({ type: 'text', text: part });
    } else if (part.startsWith('{{')) {
      nodes.push(parseValue(part.slice(2, -2)));
    } else {
      const statement = part.slice(2, -2).trim();
      const condition = /^if\s+([\s\S]+)$/.exec(statement);
      if (condition) {
        const children: TemplateNode[] = [];
        nodes.push({ type: 'if', children, ...parseRef(condition[1]!) });
        stack.push(children);
      } else if (statement === 'endif') {
        if (stack.length === 1) throw new TemplateError('{% endif %} without {% if %}');
        stack.pop();
      } else {
        throw new TemplateError('Only {% if field %} and {% endif %} are supported');
      }
    }
  });
  if (stack.length > 1) throw new TemplateError('{% if %} without {% endif %}');
  return root;
}

/** Why a template cannot be used, or null when it can. */
export function templateError(template: string): string | null {
  try {
    parseTemplate(template);
    return null;
  } catch (err) {
    if (err instanceof TemplateError) return err.message;
    throw err;
  }
}

/** Every field a template reads. */
export function templateRefs(nodes: readonly TemplateNode[]): FieldRef[] {
  return nodes.flatMap((n) => {
    if (n.type === 'text') return [];
    const own = { day: n.day, field: n.field };
    return n.type === 'if' ? [own, ...templateRefs(n.children)] : [own];
  });
}

/** Fill in a parsed template; `lookup` returns '' for a field without a value. */
export function renderTemplate(nodes: readonly TemplateNode[], lookup: (ref: FieldRef) => string): string {
  return nodes
    .map((n) => {
      if (n.type === 'text') return n.text;
      const value = lookup(n);
      if (n.type === 'value') return value || n.fallback;
      return value ? renderTemplate(n.children, lookup) : '';
    })
    .join('');
}
