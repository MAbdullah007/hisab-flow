'use client';
import { useCallback, useMemo, useState } from 'react';
import type { Transaction } from '@/lib/types';

export function useSelection() {
  const [ids, setIds] = useState<Set<number>>(() => new Set());
  const start = useCallback((tx: Transaction) => {
    if (tx.id == null) return;
    setIds(new Set([tx.id]));
  }, []);
  const toggle = useCallback((tx: Transaction) => {
    if (tx.id == null) return;
    const id = tx.id;
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const setMany = useCallback((list: Transaction[], on: boolean) => {
    setIds((prev) => {
      const next = new Set(prev);
      for (const t of list) {
        if (t.id == null) continue;
        if (on) next.add(t.id);
        else next.delete(t.id);
      }
      return next;
    });
  }, []);
  const clear = useCallback(() => setIds(new Set()), []);
  return useMemo(() => ({ ids, selecting: ids.size > 0, start, toggle, setMany, clear }), [ids, start, toggle, setMany, clear]);
}
