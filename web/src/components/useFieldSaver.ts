import { useCallback, useEffect, useRef, useState } from 'react';
import type { EntryValue } from '@shared/types';
import { api } from '../api/client';

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

export const TEXT_SAVE_DELAY_MS = 800;

/**
 * Local state for one field with automatic saving. Ratings and booleans save
 * immediately (and roll back on failure); text saves after a short pause or on
 * blur, and keeps what was typed if saving fails.
 */
export function useFieldSaver(
  date: string,
  categoryId: number,
  initial: EntryValue,
  onSaved?: (value: EntryValue) => void,
) {
  const [value, setValue] = useState<EntryValue>(initial);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const saved = useRef<EntryValue>(initial);
  const seq = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<{ value: EntryValue } | null>(null);
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  const save = useCallback(
    async (next: EntryValue, rollback: boolean) => {
      const n = ++seq.current;
      setStatus('saving');
      try {
        const res = await api.setValue(date, categoryId, next);
        if (n !== seq.current) return;
        saved.current = res.value;
        setStatus('saved');
        setError(null);
        onSavedRef.current?.(res.value);
      } catch (err) {
        if (n !== seq.current) return;
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not save');
        if (rollback) setValue(saved.current);
      }
    },
    [date, categoryId],
  );

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    if (pending.current) {
      const next = pending.current.value;
      pending.current = null;
      void save(next, false);
    }
  }, [save]);

  /** Change the value. `debounce` is used for text. */
  const change = useCallback(
    (next: EntryValue, debounce = false) => {
      setValue(next);
      window.clearTimeout(timer.current);
      if (debounce) {
        pending.current = { value: next };
        setStatus('pending');
        timer.current = window.setTimeout(flush, TEXT_SAVE_DELAY_MS);
      } else {
        pending.current = null;
        void save(next, true);
      }
    },
    [flush, save],
  );

  const retry = useCallback(() => void save(value, false), [save, value]);

  // Save typed text when the field unmounts (e.g. navigating to another day).
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);

  return { value, status, error, change, flush, retry };
}
