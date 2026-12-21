import { revision, revisionKey, rebuild, withSummaries, type Summary } from './summaries';
import { bookSuffix } from './books';
import Dexie, { type Table } from 'dexie';
import type {
  Account,
  AppSettings,
  Budget,
  Category,
  DebtRecord,
  Bill,
  Committee,
  ReceiptRecord,
  RecurringRule,
  Transaction,
} from './types';
import { mergeBuiltIns, type CategoryTableLike } from './default-categories';

const catTable = (t: Table<Category, number>): CategoryTableLike => ({
  toArray: () => t.toArray(),
  update: (id, changes) => t.update(id, changes),
  bulkAdd: (items) => t.bulkAdd(items, { allKeys: true }),
});

export class MoneyTrackerDB extends Dexie {
  summaries!: Table<Summary,string>;
  trash!: Table<{ id: number; deletedAt: number; tx: Transaction; image?: string }, number>;
  transactions!: Table<Transaction, number>;
  categories!: Table<Category, number>;
  accounts!: Table<Account, number>;
  budgets!: Table<Budget, number>;
  debts!: Table<DebtRecord, number>;
  recurring!: Table<RecurringRule, number>;
  settings!: Table<AppSettings, number>;
  receipts!: Table<ReceiptRecord, number>;
  bills!: Table<Bill, number>;
  committees!: Table<Committee, number>;

  constructor() {
    super('MoneyTrackerPWADB' + bookSuffix);
    this.version(1).stores({
      transactions: '++id, type, date, categoryId, accountId, toAccountId, title, createdAt',
      categories: '++id, name, type',
      accounts: '++id, name, type',
      budgets: '++id, categoryId',
      debts: '++id, personName, type, settled, date',
      recurring: '++id, type, dayOfMonth',
      settings: '++id',
    });
    // v2: receipts moved out of transactions (so loading the list does not pull every image)
    // + compound indexes for month queries.
    this.version(2)
      .stores({
        transactions:
          '++id, type, date, categoryId, accountId, toAccountId, title, createdAt, [type+date], [accountId+date]',
        receipts: 'id',
      })
      .upgrade(async (trans) => {
        const txTable = trans.table<Transaction, number>('transactions');
        const withImages = await txTable.filter((t) => !!t.receiptImage).toArray();
        if (withImages.length) {
          await trans
            .table<ReceiptRecord, number>('receipts')
            .bulkPut(
              withImages
                .filter((t) => t.id != null)
                .map((t) => ({ id: t.id as number, data: t.receiptImage as string }))
            );
          await txTable
            .filter((t) => !!t.receiptImage)
            .modify((t) => {
              t.hasReceipt = true;
              delete t.receiptImage;
            });
        }
      });
    // v3: bills + committees (BC). Settings/recurring get optional fields only (no index change).
    this.version(3).stores({
      bills: '++id, dueDay, active',
      committees: '++id, active',
    });
    // v4: sub-categories + stable keys for built-ins. Old default categories get their key (by name),
    // missing built-in parents/subs are added. Never deletes/renames anything, transactions untouched.
    this.version(4)
      .stores({ categories: '++id, name, type, parentId, key' })
      .upgrade(async (trans) => {
        await mergeBuiltIns(catTable(trans.table<Category, number>('categories')));
      });
    this.version(5).stores({ trash: "id, deletedAt" });
    this.version(6).stores({ summaries: 'key' }).upgrade(rebuild);
    this.use({stack:'dbcore', name:'financialSummaries', create:withSummaries});
  }

  rebuildSummaries() {
    return this.transaction('rw', this.transactions, this.summaries, rebuild);
  }
}

export const db = new MoneyTrackerDB();

// ---------- Receipts (separate table since DB v2) ----------

export async function getReceipt(txId: number): Promise<string | undefined> {
  const r = await db.receipts.get(txId);
  return r?.data;
}

/** Store (or replace) a receipt and flag the transaction. */
export async function setReceipt(txId: number, data: string): Promise<void> {
  await db.transaction('rw', db.receipts, db.transactions, async () => {
    await db.receipts.put({ id: txId, data });
    await db.transactions.update(txId, { hasReceipt: true });
  });
}

export async function deleteReceipt(txId: number): Promise<void> {
  await db.transaction('rw', db.receipts, db.transactions, async () => {
    await db.receipts.delete(txId);
    await db.transactions.update(txId, { hasReceipt: false });
  });
}

const DEFAULT_ACCOUNTS: Omit<Account, 'id'>[] = [
  {
    name: 'Cash',
    type: 'cash',
    openingBalance: 0,
    includeInNetWorth: true,
    icon: 'Wallet',
    color: '#10b981',
  },
  {
    name: 'Bank Account',
    type: 'bank',
    openingBalance: 0,
    includeInNetWorth: true,
    icon: 'Landmark',
    color: '#3b82f6',
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!seedPromise) {
    seedPromise = (async () => {
      // New install: full built-in set. Existing install: adds only built-ins that are still missing
      // (e.g. after restoring an old backup). Matched by key, so it never duplicates.
      try {
        await db.transaction('rw', db.categories, () => mergeBuiltIns(catTable(db.categories)));
      } catch (err) {
        console.warn('[HisabFlow] category seed failed', err);
      }
      await db.transaction('rw',db.accounts,db.settings,db.summaries,async () => {
      if (!await db.summaries.get(revisionKey)) await db.summaries.add(revision());
      if (await db.accounts.count() === 0) {
        await db.accounts.bulkAdd(DEFAULT_ACCOUNTS);
      }
      if (await db.settings.count() === 0) {
        await db.settings.add({
          profileName: 'My Wallet',
          currency: 'Rs',
          hideBalances: false,
          theme: 'system',
          fontSize: 'md',
          pinHash: null,
        });
      }
      });
    })();
  }
  return seedPromise;
}

export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[]
): Map<number, number> {
  const balances = new Map<number, number>();
  for (const acc of accounts) {
    if (acc.id != null) {
      balances.set(acc.id, acc.openingBalance || 0);
    }
  }
  for (const tx of transactions) {
    if (tx.type === 'expense') {
      balances.set(tx.accountId, (balances.get(tx.accountId) ?? 0) - tx.amount);
    } else if (tx.type === 'income') {
      balances.set(tx.accountId, (balances.get(tx.accountId) ?? 0) + tx.amount);
    } else if (tx.type === 'transfer') {
      balances.set(tx.accountId, (balances.get(tx.accountId) ?? 0) - tx.amount);
      if (tx.toAccountId != null) {
        balances.set(tx.toAccountId, (balances.get(tx.toAccountId) ?? 0) + tx.amount);
      }
    }
  }
  return balances;
}

export function formatMoney(
  amount: number,
  currency = 'Rs',
  hidden = false
): string {
  if (hidden) return `${currency} ••••`;
  const formatted = Math.abs(amount).toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${currency} ${formatted}` : `${currency} ${formatted}`;
}

export function formatCompactNumber(amount: number, hidden = false): string {
  if (hidden) return '••••';
  return amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
