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
    const deletedAt = Date.now();
    await db.transaction('rw', db.transactions, db.receipts, db.trash, async () => {
      // Bound receipt memory even for Select All. Read the live values before moving.
      for (let i = 0; i < ids.length; i += 64) {
        const batch = ids.slice(i, i + 64);
        const current = await db.transactions.bulkGet(batch);
        const images = await db.receipts.bulkGet(batch);
        await db.trash.bulkAdd(batch.map((id, j) => {
          const tx = current[j];
          if (!tx) throw Error('Selection changed');
          return {id, tx, deletedAt, image:images[j]?.data};
        }));
        await db.receipts.bulkDelete(batch);
        await db.transactions.bulkDelete(batch);
      }
    });
    showUndo(
      message ?? translate('home.bulkDeleted', { n: rows.length }),
      async () => { await restoreDeleted(ids, deletedAt); },
      { label: undoLabel(), duration: 15000 }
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

export async function restoreDeleted(ids: number[], stamp?: number) {
  return db.transaction('rw', [db.trash, db.transactions, db.receipts, db.accounts, db.categories], async () => {
    const accounts = new Set(await db.accounts.toCollection().primaryKeys());
    const categories = new Set(await db.categories.toCollection().primaryKeys());
    let skipped = 0;
    for (let i = 0; i < ids.length; i += 64) {
      const rows = await db.trash.bulkGet(ids.slice(i, i + 64));
      const batch = [];
      const images = [];
      for (const row of rows) {
        if (!row || (stamp != null && row.deletedAt !== stamp)) continue;
        const tx = row.tx;
        if (!accounts.has(tx.accountId) || (tx.toAccountId != null && !accounts.has(tx.toAccountId)) ||
          (tx.categoryId != null && !categories.has(tx.categoryId))) {
          if (stamp != null) throw Error('Missing reference');
          skipped++;
          continue;
        }
        batch.push(tx);
        if (row.image) images.push({ id: row.id, data: row.image });
      }
      if (batch.length) {
        await db.transactions.bulkAdd(batch);
        if (images.length) await db.receipts.bulkAdd(images);
        await db.trash.bulkDelete(batch.map(tx => tx.id!));
      }
    }
    return skipped;
  });
}