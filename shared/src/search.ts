/** Full-text search across text entries (`GET /api/search`). */

/** Longest accepted search query, in characters. */
export const SEARCH_QUERY_MAX = 200;

/** A piece of a snippet; `match` marks the parts that matched the query. */
export interface SnippetPart {
  text: string;
  match: boolean;
}

export interface SearchHit {
  date: string;
  categoryId: number;
  /** A short excerpt around the match, split into matched and unmatched parts. */
  snippet: SnippetPart[];
}

export interface SearchResponse {
  query: string;
  /** Number of matching entries in total (all pages). */
  total: number;
  results: SearchHit[];
  /** Pass as `offset` to fetch the next page, or null when done. */
  nextOffset: number | null;
}

/**
 * Split a query into search terms: `"quoted phrases"` stay together, other
 * words are split on whitespace. Terms without a letter or digit are dropped.
 */
export function searchTerms(query: string): { text: string; phrase: boolean }[] {
  const terms: { text: string; phrase: boolean }[] = [];
  const re = /"([^"]*)"?|(\S+)/g;
  for (const m of query.slice(0, SEARCH_QUERY_MAX).matchAll(re)) {
    const phrase = m[1] !== undefined;
    const text = (phrase ? m[1]! : m[2]!).replace(/"/g, '').trim();
    if (/[\p{L}\p{N}]/u.test(text)) terms.push({ text, phrase });
  }
  return terms;
}
