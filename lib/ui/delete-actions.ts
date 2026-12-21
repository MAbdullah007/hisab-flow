// Safe delete flows shared by all screens: undo toasts, confirm sheets, and
// "move entries first" for accounts/categories so no transaction is orphaned.

import { db } from '@/lib/db';
import type { Account, Category, DebtRecord, RecurringRule, Transaction } from '@/lib/types';
import { chooseSheet, confirmSheet } from './confirm';
import { translate as tr } from '@/lib/i18n';
import { showUndo, toast, toastError } from './toast';
import { displayName } from '@/lib/categories';

/** Delete a transaction (and its receipt) with a 5 s Undo toast. Returns true if deleted. */
export async function deleteTransactionWithUndo(tx: Transaction): Promise<boolean> {
  if (tx.id == null) return false;
  const id = tx.id;
  try {
    let receipt: string | undefined;
    await db.transaction('rw', db.transactions, db.receipts, db.trash, async () => {
      receipt = (await db.receipts.get(id))?.data;
      await db.trash.put({ id, deletedAt: Date.now(), tx, image: receipt });
      await db.receipts.delete(id);
      await db.transactions.delete(id);
    });
    showUndo(tr('common.itemDeleted', { name: tx.title }), async () => {
      await db.transaction('rw', db.transactions, db.receipts, db.trash, async () => {
        await db.trash.delete(id);
        await db.transactions.put({ ...tx, id });
        if (receipt) await db.receipts.put({ id, data: receipt });
      });
    });
    return true;
  } catch (err) {
    console.warn('[HisabFlow] delete tx failed', err);
    toastError(tr('common.deleteFailed'));
    return false;
  }
}

export async function deleteDebtWithUndo(debt: DebtRecord): Promise<boolean> {
  if (debt.id == null) return false;
  const id = debt.id;
  try {
    await db.debts.delete(id);
    showUndo(tr('common.debtDeleted', { name: debt.personName }), async () => {
      await db.debts.put({ ...debt, id });
    });
    return true;
  } catch {
    toastError(tr('common.deleteFailed'));
    return false;
  }
}

export async function deleteRecurringWithUndo(rule: RecurringRule): Promise<boolean> {
  if (rule.id == null) return false;
  const id = rule.id;
  try {
    await db.recurring.delete(id);
    showUndo(tr('common.itemDeleted', { name: rule.title }), async () => {
      await db.recurring.put({ ...rule, id });
    });
    return true;
  } catch {
    toastError(tr('common.deleteFailed'));
    return false;
  }
}

/**
 * Delete an account safely.
 * - No entries: confirm, delete, offer Undo.
 * - Has entries: ask which account to move them to, move entries + regular payments, then delete.
 */
export async function deleteAccountSafely(acc: Account, accounts: Account[]): Promise<boolean> {
  if (acc.id == null) return false;
  const id = acc.id;
  const others = accounts.filter((a) => a.id != null && a.id !== id);
  if (others.length === 0) {
    await confirmSheet({
      title: tr('common.lastAccountTitle'),
      message: tr('common.lastAccountBody'),
      cancelLabel: tr('common.ok'),
      hideConfirm: true,
    });
    return false;
  }

  try {
    const [fromCount, toCount, recCount, bills, committees] = await Promise.all([
      db.transactions.where('accountId').equals(id).count(),
      db.transactions.where('toAccountId').equals(id).count(),
      db.recurring.filter((r) => r.accountId === id).count(),
      db.bills.filter(r=>r.accountId===id).count(), db.committees.filter(r=>r.accountId===id).count(),
    ]);
    const entryCount = fromCount + toCount;

    if (entryCount === 0 && recCount === 0 && !bills && !committees) {
      const ok = await confirmSheet({
        title: tr('common.deleteNameQ', { name: acc.name }),
        message: tr('common.accountEmpty'),
        confirmLabel: tr('common.delete'),
        tone: 'danger',
      });
      if (!ok) return false;
      await db.accounts.delete(id);
      showUndo(tr('common.itemDeleted', { name: acc.name }), async () => {
        await db.accounts.put({ ...acc, id });
      });
      return true;
    }

    const target = await chooseSheet({
      title: tr('common.hasEntries', { name: acc.name, n: entryCount }),
      message:
        tr('common.accountMoveBody') +
        (acc.openingBalance ? '\n' + tr('common.openingGone', { amount: acc.openingBalance }) : ''),
      choices: {
        label: tr('common.moveHere'),
        options: others.map((a) => ({ value: String(a.id), label: a.name })),
        defaultValue: String(others[0].id),
      },
      confirmLabel: tr('common.moveDelete'),
      tone: 'danger',
    });
    if (target == null) return false;
    const targetId = Number(target);
    const targetName = others.find((a) => a.id === targetId)?.name ?? 'account';

    await db.transaction('rw', [db.transactions, db.recurring, db.accounts, db.bills, db.committees], async () => {
      const transfers = await db.transactions.where('accountId').anyOf(id,targetId).filter(t=>t.type==='transfer' && ((t.accountId===id && t.toAccountId===targetId) || (t.accountId===targetId && t.toAccountId===id))).count();
      if (transfers) throw Error('Cannot merge accounts with transfers between them');
      await db.bills.filter(r=>r.accountId===id).modify({accountId:targetId});
      await db.committees.filter(r=>r.accountId===id).modify({accountId:targetId});
      await db.transactions.where('accountId').equals(id).modify({ accountId: targetId });
      await db.transactions.where('toAccountId').equals(id).modify({ toAccountId: targetId });
      await db.recurring.filter((r) => r.accountId === id).modify({ accountId: targetId });
      await db.accounts.delete(id);
    });
    toast(tr('common.movedAndDeleted', { n: entryCount, to: targetName, name: acc.name }), {
      kind: 'success',
      duration: 4000,
    });
    return true;
  } catch (err) {
    console.warn('[HisabFlow] delete account failed', err);
    toastError(tr('common.deleteFailed'));
    return false;
  }
}

/**
 * Delete a category safely.
 * - No entries: confirm, delete (and its budget), offer Undo.
 * - Has entries: ask where to move them (default "Other Expense"/"Other Income"), then delete.
 */
export async function deleteCategorySafely(cat: Category, categories: Category[]): Promise<boolean> {
  if (cat.id == null) return false;
  const id = cat.id;
  const sameType = categories.filter((c) => c.id != null && c.id !== id && c.type === cat.type);

  try {
    const [txCount, recCount, billCount] = await Promise.all([
      db.transactions.where('categoryId').equals(id).count(),
      db.recurring.filter((r) => r.categoryId === id).count(),
      db.bills.filter(r=>r.categoryId===id).count(),
    ]);
    const budgets = await db.budgets.where('categoryId').equals(id).toArray();

    if (txCount === 0 && recCount === 0 && !billCount) {
      const ok = await confirmSheet({
        title: tr('common.deleteCategoryQ', { name: displayName(cat) }),
        message: tr('common.categoryEmpty'),
        confirmLabel: tr('common.delete'),
        tone: 'danger',
      });
      if (!ok) return false;
      await db.transaction('rw', db.categories, db.budgets, async () => {
        await db.budgets.where('categoryId').equals(id).delete();
        await db.categories.delete(id);
      });
      showUndo(tr('common.itemDeleted', { name: displayName(cat) }), async () => {
        await db.transaction('rw', db.categories, db.budgets, async () => {
          await db.categories.put({ ...cat, id });
          if (budgets.length) await db.budgets.bulkPut(budgets);
        });
      });
      return true;
    }

    const fallbackName = cat.type === 'income' ? 'Other Income' : 'Other Expense';
    let options = sameType.map((c) => ({ value: String(c.id), label: c.name }));
    const fallback = sameType.find((c) => c.name.toLowerCase() === fallbackName.toLowerCase());
    if (!fallback) {
      // offer to create the fallback on the fly
      options = [{ value: 'new-other', label: tr('common.newOption', { name: fallbackName }) }, ...options];
    }
    const target = await chooseSheet({
      title: tr('common.hasEntries', { name: displayName(cat), n: txCount }),
      message: tr('common.categoryMoveBody'),
      choices: {
        label: tr('common.moveHere'),
        options,
        defaultValue: fallback ? String(fallback.id) : 'new-other',
      },
      confirmLabel: tr('common.moveDelete'),
      tone: 'danger',
    });
    if (target == null) return false;

    let targetId: number;
    let targetName: string;
    if (target === 'new-other') {
      targetId = await db.categories.add({
        name: fallbackName,
        type: cat.type,
        icon: cat.type === 'income' ? 'Coins' : 'Tag',
        color: '#64748b',
      });
      targetName = fallbackName;
    } else {
      targetId = Number(target);
      targetName = displayName(sameType.find((c) => c.id === targetId)) || 'category';
    }

    await db.transaction('rw', [db.transactions, db.recurring, db.budgets, db.categories, db.bills], async () => {
      await db.bills.filter(r=>r.categoryId===id).modify({categoryId:targetId});
      await db.transactions.where('categoryId').equals(id).modify({ categoryId: targetId });
      await db.recurring.filter((r) => r.categoryId === id).modify({ categoryId: targetId });
      await db.budgets.where('categoryId').equals(id).delete();
      await db.categories.delete(id);
    });
    toast(tr('common.movedN', { n: txCount, to: targetName }), { kind: 'success', duration: 4000 });
    return true;
  } catch (err) {
    console.warn('[HisabFlow] delete category failed', err);
    toastError(tr('common.deleteFailed'));
    return false;
  }
}
