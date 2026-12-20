import type { Transaction } from '@/lib/types';

// A live query returns a new array for each revision. Old revisions can be collected.
const cache = new WeakMap<Transaction[], Map<string, ReturnType<typeof summarize>>>();

function summarize(rows: Transaction[], month: string) {
  let income = 0, expense = 0;
  const items: Transaction[] = [];
  const byCategory = new Map<number,number>();
  const byDay = new Map<string,number>();
  const largestIncome = new Map<string,number>();
  for (const tx of rows) {
    if (!tx.date.startsWith(month)) continue;
    items.push(tx);
    if (tx.type === 'income') {
      income += tx.amount;
      largestIncome.set(tx.date,Math.max(largestIncome.get(tx.date) ?? 0,tx.amount));
    } else if (tx.type === 'expense') {
      expense += tx.amount;
      byDay.set(tx.date,(byDay.get(tx.date) ?? 0)+tx.amount);
      if (tx.categoryId != null) byCategory.set(tx.categoryId,(byCategory.get(tx.categoryId) ?? 0)+tx.amount);
    }
  }
  return {income,expense,items,byCategory,byDay,largestIncome};
}

export function monthData(rows: Transaction[], month: string) {
  let months = cache.get(rows);
  if (!months) { months = new Map(); cache.set(rows, months); }
  let result = months.get(month);
  if (!result) {
    result = summarize(rows, month);
    if (months.size >= 6) months.delete(months.keys().next().value!);
    months.set(month,result);
  }
  return result;
}
