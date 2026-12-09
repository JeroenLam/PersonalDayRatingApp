import { searchTerms, type SearchHit, type SearchResponse, type SnippetPart } from '@shared/search';
import type { Db } from '../db/database';

export interface SearchQuery {
  q: string;
  categoryId?: number;
  from?: string;
  to?: string;
  offset?: number;
  limit?: number;
}

// Control characters cannot appear in a match, so they safely mark its bounds.
const OPEN = '\u0002';
const CLOSE = '\u0003';
const SNIPPET_TOKENS = 24;

/**
 * Turn the user's query into an FTS5 MATCH expression. Every term must match
 * (AND); words match as prefixes ("walk" finds "walking"), quoted phrases
 * match as a whole. Terms are quoted, so FTS5 syntax in the input is inert.
 * Returns null when the query has nothing to search for.
 */
export function ftsQuery(query: string): string | null {
  const terms = searchTerms(query);
  if (terms.length === 0) return null;
  return terms.map((t) => `"${t.text.replace(/"/g, '""')}"${t.phrase ? '' : '*'}`).join(' ');
}

/** Split an FTS5 snippet with OPEN/CLOSE markers into parts. */
export function snippetParts(snippet: string): SnippetPart[] {
  const parts: SnippetPart[] = [];
  const push = (text: string, match: boolean) => {
    if (!text) return;
    const last = parts[parts.length - 1];
    if (last && last.match === match) last.text += text;
    else parts.push({ text, match });
  };
  let rest = snippet;
  while (rest) {
    const open = rest.indexOf(OPEN);
    if (open < 0) {
      push(rest, false);
      break;
    }
    push(rest.slice(0, open), false);
    const close = rest.indexOf(CLOSE, open + 1);
    const end = close < 0 ? rest.length : close;
    push(rest.slice(open + 1, end), true);
    rest = rest.slice(end + 1);
  }
  return parts;
}

/** Text entries of active categories matching `q`, newest first. */
export function searchEntries(db: Db, query: SearchQuery): SearchResponse {
  const q = query.q.trim();
  const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
  const offset = Math.max(query.offset ?? 0, 0);
  const match = ftsQuery(q);
  if (!match) return { query: q, total: 0, results: [], nextOffset: null };

  const conditions = ['entry_search MATCH ?', 'c.archived_at IS NULL'];
  const params: (string | number)[] = [match];
  if (query.categoryId !== undefined) (conditions.push('s.category_id = ?'), params.push(query.categoryId));
  if (query.from) (conditions.push('s.date >= ?'), params.push(query.from));
  if (query.to) (conditions.push('s.date <= ?'), params.push(query.to));
  const from = `FROM entry_search s JOIN category c ON c.id = s.category_id WHERE ${conditions.join(' AND ')}`;

  const { total } = db.prepare(`SELECT count(*) AS total ${from}`).get(...params) as { total: number };
  const rows = db
    .prepare(
      `SELECT s.date, s.category_id,
         snippet(entry_search, 0, '${OPEN}', '${CLOSE}', '…', ${SNIPPET_TOKENS}) AS snippet
       ${from} ORDER BY s.date DESC, c.sort_order, c.id LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset) as { date: string; category_id: number; snippet: string }[];

  const results: SearchHit[] = rows.map((r) => ({
    date: r.date,
    categoryId: r.category_id,
    snippet: snippetParts(r.snippet),
  }));
  const next = offset + results.length;
  return { query: q, total, results, nextOffset: next < total ? next : null };
}
