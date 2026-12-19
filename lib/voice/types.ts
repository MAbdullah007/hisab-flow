// CONTRACT between the voice engine (lib/voice/*) and the UI.
// The parser is PURE: it never writes to the database. It returns a plan.
// The UI shows the plan as an editable confirm card, then calls applyVoicePlan()
// (lib/voice/execute.ts), which writes to Dexie and returns an undo function.

import type { Account, Category, DebtRecord, Transaction, TransactionType } from '../types';

export interface VoiceContext {
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[]; // used to learn title -> category/account and for edit/delete targets
  debts: DebtRecord[];
  today: string; // YYYY-MM-DD local (lib/date.ts localDate())
  currency: string;
  /** app language for answers / help text (default 'roman') */
  lang?: 'en' | 'roman' | 'ur';
}

/** One money entry the user described. Every field the UI shows is editable. */
export interface DraftEntry {
  type: TransactionType;
  amount: number | null; // null = not understood, UI must ask
  title: string; // clean, capitalised, e.g. "Aata 2 kilo"
  categoryId?: number; // existing category
  newCategory?: { name: string; type: 'expense' | 'income'; icon: string }; // create on save
  accountId?: number;
  toAccountId?: number; // transfers only
  date: string; // YYYY-MM-DD, defaults to ctx.today
  foreignAmount?: { value: number; currency: string }; // "300 dollar" -> kept, amount stays null unless rate known
  confidence: number; // 0..1, UI highlights low-confidence chips
  why?: string; // short reason, e.g. "chai -> Tea & Snacks (learned)"
}

export type VoiceIntent =
  | { kind: 'add'; entries: DraftEntry[] }
  | { kind: 'debt'; person: string; debtType: 'lent' | 'borrowed'; amount: number | null; date: string; note: string }
  | { kind: 'debt-settle'; person: string; amount: number | null; debtId?: number }
  | { kind: 'delete'; targetTxId: number | null; description: string } // null = none found
  | { kind: 'edit'; targetTxId: number | null; patch: Partial<Pick<Transaction, 'amount' | 'categoryId' | 'date' | 'title' | 'accountId'>>; newCategory?: DraftEntry['newCategory']; description: string }
  | { kind: 'question'; answer: string }
  | { kind: 'unknown'; message: string }; // Roman Urdu help text

export interface VoicePlan {
  transcript: string;
  intents: VoiceIntent[];
}

export interface ApplyResult {
  summary: string; // Roman Urdu, e.g. "2 entries add ho gayi: Chai Rs 50, Samosa Rs 80"
  undo: () => Promise<void>;
}
