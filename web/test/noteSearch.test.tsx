import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SearchResponse } from '@shared/search';
import { api } from '../src/api/client';
import { NoteSearchBox, NoteSearchResults, useNoteSearch, type SearchFilters } from '../src/components/NoteSearch';

const notes = { id: 3, name: 'Notes', icon: 'mdi-note', kind: 'text', reflectsCategoryId: null };
vi.mock('../src/state/categories', () => ({ useCategories: () => ({ all: [notes], active: [notes] }) }));

function Harness({ filters = { from: '', to: '', categoryId: '' } }: { filters?: SearchFilters }) {
  const search = useNoteSearch(filters);
  return (
    <>
      <NoteSearchBox search={search} />
      {search.active ? <NoteSearchResults search={search} /> : <p>history list</p>}
    </>
  );
}

const response = (over: Partial<SearchResponse> = {}): SearchResponse => ({
  query: 'cafe',
  total: 1,
  results: [
    {
      date: '2026-03-02',
      categoryId: 3,
      snippet: [
        { text: 'Went to the ', match: false },
        { text: 'Café', match: true },
        { text: ' again', match: false },
      ],
    },
  ],
  nextOffset: null,
  ...over,
});

describe('note search', () => {
  afterEach(() => vi.restoreAllMocks());

  it('searches after typing and shows highlighted snippets linking to the day', async () => {
    const spy = vi.spyOn(api, 'search').mockResolvedValue(response());
    render(
      <MemoryRouter initialEntries={['/history']}>
        <Harness filters={{ from: '2026-03-01', to: '', categoryId: '3' }} />
      </MemoryRouter>,
    );
    expect(screen.getByText('history list')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search notes' }), 'cafe');
    expect(screen.queryByText('history list')).not.toBeInTheDocument();

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('1 note matches “cafe”.'));
    expect(spy).toHaveBeenLastCalledWith({ q: 'cafe', from: '2026-03-01', to: undefined, categoryId: 3, offset: 0, limit: 20 });
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/day/2026-03-02');
    expect(link).toHaveTextContent('Notes');
    expect(link.querySelector('mark')).toHaveTextContent('Café');

    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('history list')).toBeInTheDocument();
  });

  it('says so when nothing matches, and pages through more results', async () => {
    const spy = vi.spyOn(api, 'search').mockResolvedValueOnce(response({ total: 0, results: [] }));
    render(
      <MemoryRouter initialEntries={['/history?q=zebra']}>
        <Harness />
      </MemoryRouter>,
    );
    expect(screen.getByRole('searchbox')).toHaveValue('zebra');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No notes match “zebra”.'));

    spy.mockResolvedValueOnce(response({ total: 2, nextOffset: 1 }));
    spy.mockResolvedValueOnce(response({ total: 2, results: [{ ...response().results[0]!, date: '2026-03-01' }] }));
    const box = screen.getByRole('searchbox');
    await userEvent.clear(box);
    await userEvent.type(box, 'cafe{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Load more results' }));
    await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(2));
    expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'cafe', offset: 1 }));
    expect(screen.queryByRole('button', { name: 'Load more results' })).not.toBeInTheDocument();
  });
});
