// The one data object every top-level view receives (built in app/page.tsx by the shell owner).
import type {
  Account,
  AppSettings,
  Bill,
  Budget,
  Category,
  Committee,
  DebtRecord,
  RecurringRule,
  Transaction,
} from './types';

export interface AppData {
  previewDays?: Map<string,{income:number;expense:number}>;
  entryReady?: boolean;
  ready: boolean; // false while only the snapshot is available
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  debts: DebtRecord[];
  recurring: RecurringRule[];
  bills: Bill[];
  committees: Committee[];
  settings: AppSettings;
  balances: Map<number, number>; // accountId -> balance (computeAccountBalances)
}
