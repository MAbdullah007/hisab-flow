// Safe delete flows shared by all screens: undo toasts, confirm sheets, and
// "move entries first" for accounts/categories so no transaction is orphaned.

import { db } from '@/lib/db';
import type { Account, Category, DebtRecord, RecurringRule, Transaction } from '@/lib/types';
import { chooseSheet, confirmSheet } from './confirm';
import { showUndo, toast, toastError } from './toast';

/** Delete a transaction (and its receipt) with a 5 s UNDO toast. Returns true if deleted. */
export async function deleteTransactionWithUndo(tx: Transaction): Promise<boolean> {
  if (tx.id == null) return false;
  const id = tx.id;
  try {
    let receipt: string | undefined;
    await db.transaction('rw', db.transactions, db.receipts, async () => {
      receipt = (await db.receipts.get(id))?.data;
      await db.receipts.delete(id);
      await db.transactions.delete(id);
    });
    showUndo(`"${tx.title}" delete ho gaya`, async () => {
      await db.transaction('rw', db.transactions, db.receipts, async () => {
        await db.transactions.put({ ...tx, id });
        if (receipt) await db.receipts.put({ id, data: receipt });
      });
    });
    return true;
  } catch (err) {
    console.warn('[HisabFlow] delete tx failed', err);
    toastError('Delete nahi hua, dobara try karein');
    return false;
  }
}

export async function deleteDebtWithUndo(debt: DebtRecord): Promise<boolean> {
  if (debt.id == null) return false;
  const id = debt.id;
  try {
    await db.debts.delete(id);
    showUndo(`${debt.personName} ka udhaar delete ho gaya`, async () => {
      await db.debts.put({ ...debt, id });
    });
    return true;
  } catch {
    toastError('Delete nahi hua, dobara try karein');
    return false;
  }
}

export async function deleteRecurringWithUndo(rule: RecurringRule): Promise<boolean> {
  if (rule.id == null) return false;
  const id = rule.id;
  try {
    await db.recurring.delete(id);
    showUndo(`"${rule.title}" delete ho gaya`, async () => {
      await db.recurring.put({ ...rule, id });
    });
    return true;
  } catch {
    toastError('Delete nahi hua, dobara try karein');
    return false;
  }
}

/**
 * Delete an account safely.
 * - No entries: confirm, delete, offer UNDO.
 * - Has entries: ask which account to move them to, move entries + regular payments, then delete.
 */
export async function deleteAccountSafely(acc: Account, accounts: Account[]): Promise<boolean> {
  if (acc.id == null) return false;
  const id = acc.id;
  const others = accounts.filter((a) => a.id != null && a.id !== id);
  if (others.length === 0) {
    await confirmSheet({
      title: 'Ye aakhri account hai',
      message: 'Kam az kam ek account hona zaroori hai. Pehle naya account banayein.',
      cancelLabel: 'OK',
      hideConfirm: true,
    });
    return false;
  }

  try {
    const [fromCount, toCount, recCount] = await Promise.all([
      db.transactions.where('accountId').equals(id).count(),
      db.transactions.where('toAccountId').equals(id).count(),
      db.recurring.filter((r) => r.accountId === id).count(),
    ]);
    const entryCount = fromCount + toCount;

    if (entryCount === 0 && recCount === 0) {
      const ok = await confirmSheet({
        title: `"${acc.name}" delete karein?`,
        message: 'Is account mein koi entry nahi hai.',
        confirmLabel: 'Delete',
        tone: 'danger',
      });
      if (!ok) return false;
      await db.accounts.delete(id);
      showUndo(`"${acc.name}" delete ho gaya`, async () => {
        await db.accounts.put({ ...acc, id });
      });
      return true;
    }

    const target = await chooseSheet({
      title: `"${acc.name}" mein ${entryCount} entries hain`,
      message:
        'Account delete karne se pehle in entries ko kisi aur account mein move karna hoga, warna hisaab ghalat ho jayega.' +
        (acc.openingBalance ? `\nIs account ka opening balance (${acc.openingBalance}) hat jayega.` : ''),
      choices: {
        label: 'Entries yahan move karein',
        options: others.map((a) => ({ value: String(a.id), label: a.name })),
        defaultValue: String(others[0].id),
      },
      confirmLabel: 'Move & Delete',
      tone: 'danger',
    });
    if (target == null) return false;
    const targetId = Number(target);
    const targetName = others.find((a) => a.id === targetId)?.name ?? 'account';

    await db.transaction('rw', db.transactions, db.recurring, db.accounts, async () => {
      await db.transactions.where('accountId').equals(id).modify({ accountId: targetId });
      await db.transactions.where('toAccountId').equals(id).modify({ toAccountId: targetId });
      await db.recurring.filter((r) => r.accountId === id).modify({ accountId: targetId });
      await db.accounts.delete(id);
    });
    toast(`${entryCount} entries "${targetName}" mein move ho gayi, "${acc.name}" delete ho gaya`, {
      kind: 'success',
      duration: 4000,
    });
    return true;
  } catch (err) {
    console.warn('[HisabFlow] delete account failed', err);
    toastError('Delete nahi hua, dobara try karein');
    return false;
  }
}

/**
 * Delete a category safely.
 * - No entries: confirm, delete (and its budget), offer UNDO.
 * - Has entries: ask where to move them (default "Other Expense"/"Other Income"), then delete.
 */
export async function deleteCategorySafely(cat: Category, categories: Category[]): Promise<boolean> {
  if (cat.id == null) return false;
  const id = cat.id;
  const sameType = categories.filter((c) => c.id != null && c.id !== id && c.type === cat.type);

  try {
    const [txCount, recCount] = await Promise.all([
      db.transactions.where('categoryId').equals(id).count(),
      db.recurring.filter((r) => r.categoryId === id).count(),
    ]);
    const budgets = await db.budgets.where('categoryId').equals(id).toArray();

    if (txCount === 0 && recCount === 0) {
      const ok = await confirmSheet({
        title: `"${cat.name}" category delete karein?`,
        message: 'Is category mein koi entry nahi hai.',
        confirmLabel: 'Delete',
        tone: 'danger',
      });
      if (!ok) return false;
      await db.transaction('rw', db.categories, db.budgets, async () => {
        await db.budgets.where('categoryId').equals(id).delete();
        await db.categories.delete(id);
      });
      showUndo(`"${cat.name}" delete ho gayi`, async () => {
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
      options = [{ value: 'new-other', label: `${fallbackName} (naya)` }, ...options];
    }
    const target = await chooseSheet({
      title: `"${cat.name}" mein ${txCount} entries hain`,
      message: 'Category delete karne se pehle entries ko kisi aur category mein move karein.',
      choices: {
        label: 'Entries yahan move karein',
        options,
        defaultValue: fallback ? String(fallback.id) : 'new-other',
      },
      confirmLabel: 'Move & Delete',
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
      targetName = sameType.find((c) => c.id === targetId)?.name ?? 'category';
    }

    await db.transaction('rw', db.transactions, db.recurring, db.budgets, db.categories, async () => {
      await db.transactions.where('categoryId').equals(id).modify({ categoryId: targetId });
      await db.recurring.filter((r) => r.categoryId === id).modify({ categoryId: targetId });
      await db.budgets.where('categoryId').equals(id).delete();
      await db.categories.delete(id);
    });
    toast(`${txCount} entries "${targetName}" mein move ho gayi`, { kind: 'success', duration: 4000 });
    return true;
  } catch (err) {
    console.warn('[HisabFlow] delete category failed', err);
    toastError('Delete nahi hua, dobara try karein');
    return false;
  }
}
