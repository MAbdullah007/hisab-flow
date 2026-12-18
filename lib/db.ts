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

export class MoneyTrackerDB extends Dexie {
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
    super('MoneyTrackerPWADB');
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

const DEFAULT_CATEGORIES: Omit<Category, 'id'>[] = [
  { name: 'Food & Dining', type: 'expense', icon: 'Utensils', color: '#f59e0b' },
  { name: 'Tea & Snacks', type: 'expense', icon: 'Coffee', color: '#f97316' },
  { name: 'Groceries', type: 'expense', icon: 'ShoppingCart', color: '#10b981' },
  { name: 'Home & Rent', type: 'expense', icon: 'Home', color: '#3b82f6' },
  { name: 'Bills & Utilities', type: 'expense', icon: 'Zap', color: '#eab308' },
  { name: 'Transport', type: 'expense', icon: 'Car', color: '#06b6d4' },
  { name: 'Fuel', type: 'expense', icon: 'Fuel', color: '#6366f1' },
  { name: 'Health & Meds', type: 'expense', icon: 'HeartPulse', color: '#ef4444' },
  { name: 'Shopping', type: 'expense', icon: 'ShoppingBag', color: '#ec4899' },
  { name: 'Mobile & Net', type: 'expense', icon: 'Smartphone', color: '#8b5cf6' },
  { name: 'Family & Kids', type: 'expense', icon: 'Baby', color: '#14b8a6' },
  { name: 'Gifts & Charity', type: 'expense', icon: 'Gift', color: '#f43f5e' },
  { name: 'Education', type: 'expense', icon: 'BookOpen', color: '#0ea5e9' },
  { name: 'Fitness & Gym', type: 'expense', icon: 'Dumbbell', color: '#84cc16' },
  { name: 'Other Expense', type: 'expense', icon: 'Tag', color: '#64748b' },

  { name: 'Salary', type: 'income', icon: 'Briefcase', color: '#10b981' },
  { name: 'Freelance', type: 'income', icon: 'Laptop', color: '#3b82f6' },
  { name: 'Business', type: 'income', icon: 'TrendingUp', color: '#8b5cf6' },
  { name: 'Bonus', type: 'income', icon: 'Award', color: '#f59e0b' },
  { name: 'Other Income', type: 'income', icon: 'Coins', color: '#14b8a6' },
];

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
      const [catCount, accCount, setCount] = await Promise.all([
        db.categories.count(),
        db.accounts.count(),
        db.settings.count(),
      ]);

      if (catCount === 0) {
        await db.categories.bulkAdd(DEFAULT_CATEGORIES);
      }
      if (accCount === 0) {
        await db.accounts.bulkAdd(DEFAULT_ACCOUNTS);
      }
      if (setCount === 0) {
        await db.settings.add({
          profileName: 'My Wallet',
          currency: 'Rs',
          hideBalances: false,
          theme: 'system',
          fontSize: 'md',
          pinHash: null,
        });
      }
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
