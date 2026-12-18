// Test fixture: default categories/accounts plus a small history (for learning, edit, delete, questions).
import type { Account, Category, DebtRecord, Transaction } from '../../lib/types';
import type { VoiceContext } from '../../lib/voice/types';

export const TODAY = '2026-12-19'; // Saturday

const EXP = ['Food & Dining', 'Tea & Snacks', 'Groceries', 'Home & Rent', 'Bills & Utilities', 'Transport', 'Fuel', 'Health & Meds',
  'Shopping', 'Mobile & Net', 'Family & Kids', 'Gifts & Charity', 'Education', 'Fitness & Gym', 'Other Expense'];
const INC = ['Salary', 'Freelance', 'Business', 'Bonus', 'Other Income'];

export const categories: Category[] = [
  ...EXP.map((name, i) => ({ id: i + 1, name, type: 'expense' as const, icon: 'Tag', color: '#000' })),
  ...INC.map((name, i) => ({ id: 100 + i, name, type: 'income' as const, icon: 'Coins', color: '#000' })),
  { id: 200, name: 'Bike', type: 'expense', icon: 'Wrench', color: '#000' },
];

export const accounts: Account[] = [
  { id: 1, name: 'Cash', type: 'cash', openingBalance: 10000, includeInNetWorth: true, icon: 'Wallet', color: '#000' },
  { id: 2, name: 'Bank Account', type: 'bank', openingBalance: 50000, includeInNetWorth: true, icon: 'Landmark', color: '#000' },
  { id: 3, name: 'JazzCash', type: 'wallet', openingBalance: 0, includeInNetWorth: true, icon: 'Smartphone', color: '#000' },
  { id: 4, name: 'Easypaisa', type: 'wallet', openingBalance: 0, includeInNetWorth: true, icon: 'Smartphone', color: '#000' },
];

let ts = 1_700_000_000_000;
const tx = (id: number, title: string, amount: number, categoryId: number, date: string, accountId = 1, type: Transaction['type'] = 'expense'): Transaction => ({
  id, title, amount, categoryId, date, accountId, type, description: '', time: '10:00', createdAt: (ts += 60_000),
});

export const transactions: Transaction[] = [
  tx(1, 'Salary', 85000, 100, '2026-12-01', 2, 'income'),
  tx(2, 'Kashif tuition', 5000, 13, '2026-12-05'),
  tx(3, 'Paan', 100, 15, '2026-12-08'),
  tx(4, 'Bike tuning', 1200, 200, '2026-12-10'),
  tx(5, 'Biryani', 450, 1, '2026-12-17'),
  tx(6, 'Chai', 50, 2, '2026-12-18'),
  tx(7, 'Petrol', 3000, 7, '2026-12-18'),
  tx(8, 'Doodh', 180, 3, '2026-12-19'),
  tx(9, 'Sabzi', 250, 3, '2026-12-19'),
];

export const debts: DebtRecord[] = [
  { id: 1, personName: 'Ahmed', type: 'lent', amount: 5000, paidAmount: 0, note: '', date: '2026-12-10', settled: false },
  { id: 2, personName: 'Bilal', type: 'borrowed', amount: 3000, paidAmount: 0, note: '', date: '2026-12-12', settled: false },
];

export function makeCtx(over: Partial<VoiceContext> = {}): VoiceContext {
  return { categories, accounts, transactions, debts, today: TODAY, currency: 'Rs', ...over };
}
