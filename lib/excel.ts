import * as XLSX from 'xlsx';
import { computeAccountBalances, db } from './db';
import type { Account, Category, Transaction, TransactionType } from './types';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportToExcel(currency = 'Rs') {
  const [transactions, categories, accounts] = await Promise.all([
    db.transactions.orderBy('date').reverse().toArray(),
    db.categories.toArray(),
    db.accounts.toArray(),
  ]);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const liveBalances = computeAccountBalances(accounts, transactions);

  // 1. Monthly Summary Sheet
  const monthlyMap = new Map<string, { income: number; expense: number; count: number }>();
  // 2. Category Monthly Summary Sheet
  const catMonthlyMap = new Map<
    string,
    { month: string; category: string; type: string; total: number; count: number }
  >();

  for (const tx of transactions) {
    const month = tx.date.slice(0, 7);
    const mEntry = monthlyMap.get(month) || { income: 0, expense: 0, count: 0 };
    mEntry.count += 1;
    if (tx.type === 'income') mEntry.income += tx.amount;
    if (tx.type === 'expense') mEntry.expense += tx.amount;
    monthlyMap.set(month, mEntry);

    if (tx.type !== 'transfer') {
      const catName = tx.categoryId ? catMap.get(tx.categoryId) || 'Other' : 'Other';
      const key = `${month}::${tx.type}::${catName}`;
      const cEntry = catMonthlyMap.get(key) || {
        month,
        category: catName,
        type: tx.type.toUpperCase(),
        total: 0,
        count: 0,
      };
      cEntry.total += tx.amount;
      cEntry.count += 1;
      catMonthlyMap.set(key, cEntry);
    }
  }

  const monthlyRows = Array.from(monthlyMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, stats]) => ({
      Month: month,
      [`Total Income (${currency})`]: stats.income,
      [`Total Expense (${currency})`]: stats.expense,
      [`Net Balance (${currency})`]: stats.income - stats.expense,
      'Total Entries': stats.count,
    }));

  const catMonthlyRows = Array.from(catMonthlyMap.values())
    .sort((a, b) =>
      b.month !== a.month ? b.month.localeCompare(a.month) : b.total - a.total
    )
    .map((r) => ({
      Month: r.month,
      Type: r.type,
      Category: r.category,
      [`Total (${currency})`]: r.total,
      Entries: r.count,
    }));

  const txRows = transactions.map((tx) => ({
    Date: tx.date,
    Time: tx.time || '12:00',
    Type: tx.type.toUpperCase(),
    Description: tx.title,
    Notes: tx.description || '',
    Category: tx.categoryId ? catMap.get(tx.categoryId) || 'Other' : 'Transfer',
    Account: accMap.get(tx.accountId) || 'Cash',
    'To Account': tx.toAccountId ? accMap.get(tx.toAccountId) || '' : '',
    [`Amount (${currency})`]: tx.amount,
  }));

  const accRows = accounts.map((a) => ({
    Account: a.name,
    Type: a.type.toUpperCase(),
    [`Opening Balance (${currency})`]: a.openingBalance,
    [`Current Balance (${currency})`]: a.id != null ? liveBalances.get(a.id) ?? 0 : 0,
    'Include In Net Worth': a.includeInNetWorth ? 'Yes' : 'No',
  }));

  const wb = XLSX.utils.book_new();

  const wsMonthly = XLSX.utils.json_to_sheet(
    monthlyRows.length ? monthlyRows : [{ Info: 'No transactions yet' }]
  );
  wsMonthly['!cols'] = [{ wch: 12 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 14 }];
  if (wsMonthly['!ref']) wsMonthly['!autofilter'] = { ref: wsMonthly['!ref'] };
  XLSX.utils.book_append_sheet(wb, wsMonthly, 'Monthly Summary');

  const wsCat = XLSX.utils.json_to_sheet(
    catMonthlyRows.length ? catMonthlyRows : [{ Info: 'No category data yet' }]
  );
  wsCat['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 24 }, { wch: 18 }, { wch: 10 }];
  if (wsCat['!ref']) wsCat['!autofilter'] = { ref: wsCat['!ref'] };
  XLSX.utils.book_append_sheet(wb, wsCat, 'Category Summary');

  const wsTx = XLSX.utils.json_to_sheet(
    txRows.length ? txRows : [{ Info: 'No transactions yet' }]
  );
  wsTx['!cols'] = [
    { wch: 12 },
    { wch: 8 },
    { wch: 10 },
    { wch: 28 },
    { wch: 26 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
  ];
  if (wsTx['!ref']) wsTx['!autofilter'] = { ref: wsTx['!ref'] };
  XLSX.utils.book_append_sheet(wb, wsTx, 'Transactions');

  const wsAcc = XLSX.utils.json_to_sheet(accRows);
  wsAcc['!cols'] = [{ wch: 20 }, { wch: 12 }, { wch: 22 }, { wch: 22 }, { wch: 20 }];
  if (wsAcc['!ref']) wsAcc['!autofilter'] = { ref: wsAcc['!ref'] };
  XLSX.utils.book_append_sheet(wb, wsAcc, 'Accounts');

  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `hisabflow-report-${today}.xlsx`);
}

export async function exportToCSV() {
  const [transactions, categories, accounts] = await Promise.all([
    db.transactions.orderBy('date').reverse().toArray(),
    db.categories.toArray(),
    db.accounts.toArray(),
  ]);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));

  const rows = transactions.map((tx) => ({
    Date: tx.date,
    Time: tx.time || '12:00',
    Type: tx.type,
    Description: tx.title,
    Notes: tx.description || '',
    Category: tx.categoryId ? catMap.get(tx.categoryId) || 'Other' : 'Transfer',
    Account: accMap.get(tx.accountId) || 'Cash',
    ToAccount: tx.toAccountId ? accMap.get(tx.toAccountId) || '' : '',
    Amount: tx.amount,
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const today = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `hisabflow-google-sheets-${today}.csv`);
}

function normalizeDate(raw: unknown): string {
  if (typeof raw === 'number') {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed) {
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${m}-${d}`;
    }
  }
  const str = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function pickField(row: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const match = keys.find((k) => k.toLowerCase().includes(cand.toLowerCase()));
    if (match && row[match] !== undefined && row[match] !== '') {
      return row[match];
    }
  }
  return undefined;
}

export async function importFromSpreadsheet(file: File): Promise<{ imported: number }> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames.includes('Transactions')
    ? 'Transactions'
    : wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName]);

  if (!rows.length) return { imported: 0 };

  const existingCats = await db.categories.toArray();
  const existingAccs = await db.accounts.toArray();

  const catByName = new Map<string, Category>(
    existingCats.map((c) => [`${c.type}:${c.name.toLowerCase()}`, c])
  );
  const accByName = new Map<string, Account>(
    existingAccs.map((a) => [a.name.toLowerCase(), a])
  );

  let defaultAccountId = existingAccs[0]?.id;
  if (!defaultAccountId) {
    defaultAccountId = await db.accounts.add({
      name: 'Cash',
      type: 'cash',
      openingBalance: 0,
      includeInNetWorth: true,
      icon: 'Wallet',
      color: '#10b981',
    });
  }

  const toInsert: Omit<Transaction, 'id'>[] = [];
  const now = Date.now();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rawAmount = pickField(row, ['amount', 'price', 'value', 'total']);
    const amountNum = Math.abs(
      parseFloat(String(rawAmount ?? '0').replace(/[^\d.-]/g, ''))
    );
    if (!Number.isFinite(amountNum) || amountNum <= 0) continue;

    const rawType = String(pickField(row, ['type', 'kind']) || 'expense').toLowerCase();
    let type: TransactionType = 'expense';
    if (rawType.includes('income') || rawType.includes('credit')) type = 'income';
    else if (rawType.includes('transfer')) type = 'transfer';

    const title = String(
      pickField(row, ['description', 'title', 'note', 'memo', 'item', 'name', 'remark']) ||
        'Imported entry'
    ).trim();
    const description = String(
      pickField(row, ['notes', 'details', 'comment']) || ''
    ).trim();
    const date = normalizeDate(pickField(row, ['date', 'day', 'time']));
    const time = String(pickField(row, ['time']) || '12:00').slice(0, 5);

    const catName = String(pickField(row, ['category', 'group']) || 'Other').trim();
    let categoryId: number | undefined;
    if (type !== 'transfer') {
      const catKey = `${type}:${catName.toLowerCase()}`;
      let cat = catByName.get(catKey);
      if (!cat) {
        const newCat: Category = {
          name: catName,
          type,
          icon: type === 'income' ? 'Coins' : 'Tag',
          color: type === 'income' ? '#10b981' : '#f59e0b',
        };
        const id = await db.categories.add(newCat);
        cat = { ...newCat, id };
        catByName.set(catKey, cat);
      }
      categoryId = cat.id;
    }

    const accName = String(pickField(row, ['account', 'wallet', 'payment']) || 'Cash').trim();
    let acc = accByName.get(accName.toLowerCase());
    if (!acc) {
      const newAcc: Account = {
        name: accName,
        type: 'cash',
        openingBalance: 0,
        includeInNetWorth: true,
        icon: 'Wallet',
        color: '#3b82f6',
      };
      const id = await db.accounts.add(newAcc);
      acc = { ...newAcc, id };
      accByName.set(accName.toLowerCase(), acc);
    }

    toInsert.push({
      type,
      amount: amountNum,
      title,
      description,
      categoryId,
      accountId: acc.id ?? defaultAccountId,
      date,
      time: /^\d{2}:\d{2}$/.test(time) ? time : '12:00',
      createdAt: now - i,
    });
  }

  if (toInsert.length > 0) {
    await db.transactions.bulkAdd(toInsert);
  }
  return { imported: toInsert.length };
}

export async function exportFullJsonBackup() {
  const [transactions, categories, accounts, budgets, debts, recurring, settings] =
    await Promise.all([
      db.transactions.toArray(),
      db.categories.toArray(),
      db.accounts.toArray(),
      db.budgets.toArray(),
      db.debts.toArray(),
      db.recurring.toArray(),
      db.settings.toArray(),
    ]);

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { transactions, categories, accounts, budgets, debts, recurring, settings },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const today = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `hisabflow-backup-${today}.json`);
}

export async function restoreFullJsonBackup(file: File): Promise<{ imported: number }> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const d = parsed?.data;
  if (!d || !Array.isArray(d.transactions)) {
    throw new Error('Invalid backup file format');
  }

  await db.transaction(
    'rw',
    [db.transactions, db.categories, db.accounts, db.budgets, db.debts, db.recurring],
    async () => {
      await Promise.all([
        db.transactions.clear(),
        db.categories.clear(),
        db.accounts.clear(),
        db.budgets.clear(),
        db.debts.clear(),
        db.recurring.clear(),
      ]);

      if (d.categories?.length) await db.categories.bulkAdd(d.categories);
      if (d.accounts?.length) await db.accounts.bulkAdd(d.accounts);
      if (d.budgets?.length) await db.budgets.bulkAdd(d.budgets);
      if (d.debts?.length) await db.debts.bulkAdd(d.debts);
      if (d.recurring?.length) await db.recurring.bulkAdd(d.recurring);
      if (d.transactions?.length) await db.transactions.bulkAdd(d.transactions);
    }
  );

  return { imported: d.transactions.length };
}
