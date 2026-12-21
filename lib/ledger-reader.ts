import type { MoneyTrackerDB } from './db';
import type { Transaction } from './types';
import { revisionKey } from './summaries';

// Cache belongs to one book and one mounted hook. Only patch a direct successor.
// A missed revision, restore, range delete or import requires a fresh read.
export function createLedgerReader(db: MoneyTrackerDB) {
  let cache: { rev: string; rows: Transaction[] } | undefined;
  return async function readLedger(): Promise<Transaction[]> {
    const previous = cache;
    const marker = await db.transaction('r', db.transactions, db.summaries, async () => {
      // Observe ledger writes from older clients too.
      const [current] = await Promise.all([db.summaries.get(revisionKey), db.transactions.count()]);
      if (previous && current?.previous === previous.rev && current.rev && current.ids) {
        const changes = await db.transactions.bulkGet(current.ids);
        const rows = previous.rows.slice();
        current.ids.forEach((id,i) => {
          let low = 0, high = rows.length;
          while (low < high) {
            const mid = Math.floor((low + high) / 2);
            if (rows[mid].id! < id) low = mid + 1;
            else high = mid;
          }
          const found = rows[low]?.id === id;
          const tx = changes[i];
          if (tx) rows.splice(low, found ? 1 : 0, tx);
          else if (found) rows.splice(low, 1);
        });
        return {rev:current.rev, rows};
      }
      return {rev:current?.rev, rows:undefined};
    });
    if (marker.rows) {
      cache = {rev:marker.rev, rows:marker.rows};
      return marker.rows;
    }
    const rows: Transaction[] = [];
    let key: number | undefined;
    // Keep the initial read small so an early tap can save during hydration.
    for (;;) {
      const size = key === undefined ? 512 : 4096;
      const page: Transaction[] = await (key === undefined ? db.transactions.toCollection()
        : db.transactions.where(':id').above(key)).limit(size).toArray();
      rows.push(...page);
      if (page.length < size) break;
      key = page[page.length-1].id!;
    }
    cache = marker.rev && (await db.summaries.get(revisionKey))?.rev === marker.rev
      ? {rev:marker.rev, rows} : undefined;
    return rows;
  };
}
