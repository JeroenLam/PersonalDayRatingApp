import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Category, CategoryGroup } from '@shared/types';
import { api } from '../api/client';

interface CategoriesState {
  /** All categories including archived ones, in display order. */
  all: Category[];
  /** Active categories in display order. */
  active: Category[];
  /** Groups in display order. */
  groups: CategoryGroup[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const CategoriesContext = createContext<CategoriesState | null>(null);

export function CategoriesProvider({ children }: { children: ReactNode }) {
  const [all, setAll] = useState<Category[]>([]);
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [categories, groupList] = await Promise.all([api.categories(), api.groups()]);
      setAll(categories);
      setGroups(groupList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load categories');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo(
    () => ({ all, active: all.filter((c) => !c.archived), groups, loading, error, reload }),
    [all, groups, loading, error, reload],
  );
  return <CategoriesContext.Provider value={value}>{children}</CategoriesContext.Provider>;
}

/** The category state when inside CategoriesProvider, otherwise null (e.g. in component tests). */
export function useOptionalCategories(): CategoriesState | null {
  return useContext(CategoriesContext);
}

export function useCategories(): CategoriesState {
  const ctx = useContext(CategoriesContext);
  if (!ctx) throw new Error('useCategories must be used inside CategoriesProvider');
  return ctx;
}
