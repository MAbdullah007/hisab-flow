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
  // ---- v4 (sub-categories, additive; old rows simply lack these) ----
  /** set = this is a sub-category of that parent (same type as the parent) */
  parentId?: number;
  /** stable id of a built-in ('food', 'food.lunch'); display name comes from strings/categories.ts */
  key?: string;
  /** default sort position (built-ins); user categories have none and sort after */
  order?: number;
  /** hidden from pickers (built-ins are hidden instead of deleted) */
  hidden?: boolean;
  /** true once the user renamed a built-in: show `name` instead of the translated label */
  customName?: boolean;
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
  /** v3 (additive): carry last month's unspent (or overspent) amount into this month */
  rollover?: boolean;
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
  /** v3 (additive): dated repayments for the chat-style ledger. Sum may be < paidAmount for old records. */
  payments?: { id?: string; amount: number; date: string }[];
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
  /** v3: create the entry automatically on/after dayOfMonth (once per month, on app open) */
  autoAdd?: boolean;
}

export interface AppSettings {
  id?: number;
  profileName?: string;
  currency: string;
  hideBalances: boolean;
  theme: 'system' | 'light' | 'dark' | 'black';
  greeting?: boolean;
  avatar?: string;
  dailyCheck?: string;
  noSpend?: string[];
  hideSmart?: boolean;
  hideQuick?: boolean;
  hideRings?: boolean;
  compactHome?: boolean;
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
  // ---- v3 (UI redesign) ----
  numberFormat?: 'pk' | 'intl';
  haptics?: boolean;
  lastBackupAt?: number; // epoch ms
  entriesSinceBackup?: number;
  backupReminders?: boolean;
  voiceLang?: 'en-IN' | 'ur-PK' | 'hi-IN';
  /** smart card id -> YYYY-MM-DD it was dismissed (hidden for that day) */
  dismissedCards?: Record<string, string>;
  onboardingDone?: boolean;
}

/** v3: utility / fixed bill with a monthly due day (LESCO, K-Electric, SNGPL, PTCL, school fee...) */
export interface Bill {
  id?: number;
  name: string;
  company?: string; // e.g. 'LESCO', 'K-Electric', 'SNGPL', 'PTCL', 'Internet', 'School', 'Custom'
  amount: number; // usual amount (last paid amount is learned)
  dueDay: number; // 1..31
  categoryId?: number;
  accountId?: number;
  active: boolean;
  lastPaidMonth?: string; // YYYY-MM
  referenceNo?: string; // consumer / reference number
}

/** v3: committee / BC */
export interface Committee {
  id?: number;
  name: string;
  monthlyAmount: number;
  members: number;
  startMonth: string; // YYYY-MM
  myPayoutMonth?: string; // YYYY-MM
  dueDay?: number; // day of month the installment is due
  paidMonths: string[]; // YYYY-MM months I paid
  received?: boolean; // got my payout
  accountId?: number;
  active: boolean;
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
