import css from '@mdi/font/css/materialdesignicons.css?raw';

/** Parse every `mdi-*` icon class name from the bundled MDI stylesheet. */
export function parseIconNames(source: string): string[] {
  const names = new Set<string>();
  for (const m of source.matchAll(/\.(mdi-[a-z0-9-]+)::before/g)) names.add(m[1]!);
  return [...names].sort();
}

export const ICON_NAMES: string[] = parseIconNames(css);

/**
 * Icons matching every word of the query, best matches first:
 * exact name, then names starting with the query, then the rest.
 */
export function searchIcons(query: string, names: readonly string[] = ICON_NAMES, limit = 120): string[] {
  const words = query.toLowerCase().trim().replace(/^mdi-/, '').split(/[\s-]+/).filter(Boolean);
  if (words.length === 0) return names.slice(0, limit);
  const joined = words.join('-');
  const scored: { name: string; score: number }[] = [];
  for (const name of names) {
    const bare = name.slice(4);
    if (!words.every((w) => bare.includes(w))) continue;
    const score = bare === joined ? 0 : bare.startsWith(joined) ? 1 : bare.split('-').includes(words[0]!) ? 2 : 3;
    scored.push({ name, score });
  }
  scored.sort((a, b) => a.score - b.score || a.name.length - b.name.length || a.name.localeCompare(b.name));
  return scored.slice(0, limit).map((s) => s.name);
}
