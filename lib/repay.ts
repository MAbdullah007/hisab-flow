import type { MoneyTrackerDB } from './db';
import type { DebtRecord } from './types';

export async function repay(store: MoneyTrackerDB, records: DebtRecord[], amount: number, date: string) {
  const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  const updated: DebtRecord[] = [];
  await store.transaction('rw', store.debts, async () => {
    let left = Math.round(amount * 100);
    if (!Number.isSafeInteger(left) || left <= 0) throw Error('Invalid repayment');
    for (const expected of records) {
      if (!left) break;
      const row = await store.debts.get(expected.id!);
      if (!row || row.settled || row.paidAmount !== expected.paidAmount || row.amount !== expected.amount ||
        row.type !== expected.type || row.personName !== expected.personName) throw Error('Debt changed');
      const paid = Math.round(row.paidAmount * 100);
      const due = Math.round(row.amount * 100) - paid;
      const pay = Math.min(due, left);
      if (pay <= 0) continue;
      left -= pay;
      updated.push({...row, paidAmount:(paid + pay)/100, settled:pay === due,
        payments:[...(row.payments ?? []), { id, amount:pay/100, date }]});
    }
    if (left) throw Error('Balance changed');
    await store.debts.bulkPut(updated);
  });
  return () => store.transaction('rw', store.debts, async () => {
    for (const expected of updated) {
      const row = await store.debts.get(expected.id!);
      const payment = row?.payments?.find(p => p.id === id);
      if (!row || !payment || row.paidAmount < payment.amount) throw Error('Payment unavailable');
      const paidAmount = Math.round((row.paidAmount - payment.amount)*100)/100;
      await store.debts.update(row.id!, {paidAmount, settled: paidAmount >= row.amount, payments:row.payments?.filter(p => p.id !== id)});
    }
  });
}
