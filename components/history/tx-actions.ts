// Row + bulk actions on transactions. Each action = ONE Dexie transaction and ONE undo toast.

import { db } from '@/lib/db';
import { localDate, localTime } from '@/lib/date';
import { translate } from '@/lib/i18n';
import type { Transaction } from '@/lib/types';
import { showUndo, toast, toastError } from '@/lib/ui/toast';

const undoLabel = () => translate('common.undo');

function copyForToday(tx: Transaction, now: number): Transaction {
  const copy: Transaction = {
    ...tx,
    date: localDate(),
    time: localTime(),
    createdAt: now,
    hasReceipt: false,
  };
  delete copy.id;
  delete copy.receiptImage;
  return copy;
}

/** Swipe-right: same entry again, dated today. */
export async function duplicateToToday(tx: Transaction): Promise<boolean> {
  try {
    const id = await db.transactions.add(copyForToday(tx, Date.now()));
    showUndo(
      translate('home.duplicated', { title: tx.title }),
      async () => {
        await db.transactions.delete(id);
      },
      { label: undoLabel() }
    );
    return true;
  } catch (err) {
    console.warn('[HisabFlow] duplicate failed', err);
    toastError(translate('common.saveFailed'));
    return false;
  }
}

export async function bulkDelete(txs: Transaction[], message?: string): Promise<boolean> {
  const rows = txs.filter((t) => t.id != null);
  if (!rows.length) return false;
  const ids = rows.map((t) => t.id as number);
  try {
    let receipts: { id: number; data: string }[] = [];
    await db.transaction('rw', db.transactions, db.receipts, db.trash, async () => {
      const withReceipt = rows.filter((t) => t.hasReceipt).map((t) => t.id as number);
      if (withReceipt.length) {
        receipts = (await db.receipts.bulkGet(withReceipt)).filter(
          (r): r is { id: number; data: string } => !!r
        );
        await db.receipts.bulkDelete(withReceipt);
      }
      const images = new Map(receipts.map(r => [r.id,r.data]));
      const deletedAt = Date.now();
      await db.trash.bulkPut(rows.map(tx => ({id:tx.id!, tx, deletedAt, image:images.get(tx.id!)})));
      await db.transactions.bulkDelete(ids);
    });
    showUndo(
      message ?? translate('home.bulkDeleted', { n: rows.length }),
      async () => {
        await db.transaction('rw', db.transactions, db.receipts, db.trash, async () => {
          await db.trash.bulkDelete(ids);
          await db.transactions.bulkPut(rows);
          if (receipts.length) await db.receipts.bulkPut(receipts);
        });
      },
      { label: undoLabel() }
    );
    return true;
  } catch (err) {
    console.warn('[HisabFlow] bulk delete failed', err);
    toastError(translate('home.deleteFailed'));
    return false;
  }
}

/**
 * Apply a patch to many rows. `accept` skips rows the patch does not fit (e.g. an expense category
 * on an income row). Toast says how many changed and how many were skipped.
 */
export async function bulkPatch(
  txs: Transaction[],
  patch: Partial<Transaction>,
  accept: (t: Transaction) => boolean = () => true
): Promise<boolean> {
  const rows = txs.filter((t) => t.id != null);
  const fit = rows.filter(accept);
  const skipped = rows.length - fit.length;
  if (!fit.length) {
    toast(translate('home.bulkNothingFits'), { kind: 'info' });
    return false;
  }
  const originals = fit.map((t) => ({ ...t }));
  const updated = fit.map((t) => ({ ...t, ...patch }));
  try {
    await db.transaction('rw', db.transactions, async () => {
      await db.transactions.bulkPut(updated);
    });
    const msg =
      translate('home.bulkChanged', { n: fit.length }) +
      (skipped ? ' · ' + translate('home.bulkSkipped', { n: skipped }) : '');
    showUndo(
      msg,
      async () => {
        await db.transaction('rw', db.transactions, async () => {
          await db.transactions.bulkPut(originals);
        });
      },
      { label: undoLabel() }
    );
    return true;
  } catch (err) {
    console.warn('[HisabFlow] bulk change failed', err);
    toastError(translate('common.saveFailed'));
    return false;
  }
}

export async function bulkDuplicate(txs: Transaction[]): Promise<boolean> {
  if (!txs.length) return false;
  const now = Date.now();
  const copies = txs.map((t, i) => copyForToday(t, now + i));
  try {
    let keys: number[] = [];
    await db.transaction('rw', db.transactions, async () => {
      keys = (await db.transactions.bulkAdd(copies, { allKeys: true })) as number[];
    });
    showUndo(
      translate('home.bulkDuplicated', { n: copies.length }),
      async () => {
        await db.transaction('rw', db.transactions, async () => {
          await db.transactions.bulkDelete(keys);
        });
      },
      { label: undoLabel() }
    );
    return true;
  } catch (err) {
    console.warn('[HisabFlow] bulk duplicate failed', err);
    toastError(translate('common.saveFailed'));
    return false;
  }
}

/** Swipe-left / edit delete for one row. */
export function deleteOne(tx: Transaction): Promise<boolean> {
  return bulkDelete([tx], translate('home.deletedOne', { title: tx.title || translate('common.expense') }));
}
