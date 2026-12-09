import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { isValidDate } from '@shared/dates';
import { fieldTitle } from '@shared/fields';
import { SEARCH_QUERY_MAX, searchTerms, type SearchHit } from '@shared/search';
import { api } from '../api/client';
import { formatLongDate } from '../lib/format';
import { useCategories } from '../state/categories';
import { Icon } from './Icon';

const PAGE_SIZE = 20;
const DEBOUNCE_MS = 300;

export interface SearchFilters {
  from: string;
  to: string;
  /** Category id as a string, '' for all. */
  categoryId: string;
}

export interface NoteSearch {
  /** The query as typed; kept in the URL (`?q=`) so it survives opening a day. */
  query: string;
  setQuery: (q: string) => void;
  /** Search right away instead of after the typing pause. */
  submit: () => void;
  /** True while the query has something to search for. */
  active: boolean;
  results: SearchHit[];
  total: number;
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  filtered: boolean;
}

/** Full-text search of text entries, using the History page's filters. */
export function useNoteSearch(filters: SearchFilters): NoteSearch {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const [searched, setSearched] = useState(query.trim());
  const [results, setResults] = useState<SearchHit[]>([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setQuery = useCallback(
    (q: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (q) next.set('q', q);
          else next.delete('q');
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  // Wait for a pause in typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => setSearched(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const { from, to, categoryId } = filters;
  const fetchPage = useCallback(
    (offset: number) =>
      api.search({
        q: searched,
        from: isValidDate(from) ? from : undefined,
        to: isValidDate(to) ? to : undefined,
        categoryId: categoryId ? Number(categoryId) : undefined,
        offset,
        limit: PAGE_SIZE,
      }),
    [searched, from, to, categoryId],
  );

  useEffect(() => {
    if (searchTerms(searched).length === 0) {
      setResults([]);
      setTotal(0);
      setNextOffset(null);
      setError(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchPage(0)
      .then((res) => {
        if (cancelled) return;
        setResults(res.results);
        setTotal(res.total);
        setNextOffset(res.nextOffset);
        setError(null);
      })
      .catch((err: Error) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [searched, fetchPage]);

  const loadMore = async () => {
    if (nextOffset === null) return;
    setLoading(true);
    try {
      const res = await fetchPage(nextOffset);
      setResults((r) => [...r, ...res.results]);
      setNextOffset(res.nextOffset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more');
    } finally {
      setLoading(false);
    }
  };

  return {
    query,
    setQuery,
    submit: () => setSearched(query.trim()),
    active: searchTerms(query).length > 0,
    results,
    total,
    // Still typing counts as loading: the results are for an older query.
    loading: loading || query.trim() !== searched,
    error,
    hasMore: nextOffset !== null,
    loadMore,
    filtered: !!(from || to || categoryId),
  };
}

/** The search field. */
export function NoteSearchBox({ search }: { search: NoteSearch }) {
  return (
    <form
      role="search"
      aria-label="Search notes"
      className="card note-search"
      onSubmit={(e) => {
        e.preventDefault();
        search.submit();
        // Close the on-screen keyboard on phones.
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <label htmlFor="note-search-input" className="visually-hidden">
        Search notes
      </label>
      <Icon name="mdi-magnify" className="note-search-icon" />
      <input
        id="note-search-input"
        className="input"
        type="search"
        enterKeyHint="search"
        placeholder="Search notes"
        autoComplete="off"
        maxLength={SEARCH_QUERY_MAX}
        value={search.query}
        onChange={(e) => search.setQuery(e.target.value)}
      />
      {search.query && (
        <button type="button" className="icon-button" aria-label="Clear search" onClick={() => search.setQuery('')}>
          <Icon name="mdi-close" />
        </button>
      )}
    </form>
  );
}

/** Matching notes with highlighted snippets; each opens its day. */
export function NoteSearchResults({ search }: { search: NoteSearch }) {
  const { all } = useCategories();
  const term = search.query.trim();
  let status: string;
  if (search.loading && search.results.length === 0) status = 'Searching…';
  else if (search.total === 0)
    status = `No notes match “${term}”${search.filtered ? ' with these filters' : ''}.`;
  else status = `${search.total} ${search.total === 1 ? 'note matches' : 'notes match'} “${term}”.`;

  return (
    <section className="search-results" aria-label="Search results">
      {search.error ? (
        <p className="banner error" role="alert">
          {search.error}
        </p>
      ) : (
        <p className={search.total === 0 && !search.loading ? 'empty' : 'search-status'} role="status">
          {status}
        </p>
      )}
      <ol className="history-list">
        {search.results.map((hit) => {
          const category = all.find((c) => c.id === hit.categoryId);
          return (
            <li key={`${hit.date}-${hit.categoryId}`}>
              <Link to={`/day/${hit.date}`} className="card search-hit">
                <span className="search-hit-meta">
                  <strong>{formatLongDate(hit.date)}</strong>
                  {category && (
                    <span className="search-hit-category">
                      <Icon name={category.icon} /> {fieldTitle(category, all)}
                    </span>
                  )}
                </span>
                <span className="search-hit-snippet">
                  {hit.snippet.map((part, i) => (part.match ? <mark key={i}>{part.text}</mark> : part.text))}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      {search.hasMore && !search.loading && (
        <button type="button" className="button subtle load-more" onClick={() => void search.loadMore()}>
          Load more results
        </button>
      )}
    </section>
  );
}
