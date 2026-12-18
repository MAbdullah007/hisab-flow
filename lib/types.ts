export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Transaction {
  id?: number;
  type: TransactionType;
  amount: number;
  title: string;
  description: string;
  categoryId?: number;
  accountId: number;
  toAccountId?: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  /** @deprecated v1 only: receipts now live in db.receipts (see getReceipt). Kept for old backups. */
  receiptImage?: string;
  /** true when a receipt image is stored in db.receipts under this tx id */
  hasReceipt?: boolean;
  createdAt: number;
}

export interface Category {
  id?: number;
  name: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
}

export type AccountType = 'cash' | 'bank' | 'wallet' | 'card' | 'savings';

export interface Account {
  id?: number;
  name: string;
  type: AccountType;
  openingBalance: number;
  includeInNetWorth: boolean;
  icon: string;
  color: string;
}

export interface Budget {
  id?: number;
  categoryId: number | null; // null = overall monthly budget
  amount: number;
}

export interface DebtRecord {
  id?: number;
  personName: string;
  type: 'lent' | 'borrowed';
  amount: number;
  paidAmount: number;
  note: string;
  date: string;
  settled: boolean;
}

export interface RecurringRule {
  id?: number;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  categoryId: number;
  accountId: number;
  dayOfMonth: number;
  lastAppliedMonth?: string; // YYYY-MM
}

export interface AppSettings {
  id?: number;
  profileName?: string;
  currency: string;
  hideBalances: boolean;
  theme: 'system' | 'light' | 'dark';
  fontSize?: 'sm' | 'md' | 'lg';
  pinHash: string | null;
  /** base64 random salt for PBKDF2 PIN hash (per device) */
  pinSalt?: string;
  /** 4 or 6 digit PIN (legacy PINs are 4) */
  pinLength?: 4 | 6;
  /** wrong PIN attempts since last success */
  pinFails?: number;
  /** epoch ms until which PIN entry is blocked */
  pinLockUntil?: number;
}

export interface ReceiptRecord {
  id: number; // = transaction id
  data: string; // data: URL (jpeg)
}

export interface TitleSuggestion {
  title: string;
  count: number;
  lastAmount: number;
  categoryId?: number;
  accountId: number;
  type: TransactionType;
}
