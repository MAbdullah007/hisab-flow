// xlsx (~400 KB) is loaded only when the user exports/imports, never on app open.
import { computeAccountBalances, db } from './db';
import { categoryLabel } from './categories';
import { displayDate, localDate } from './date';
import type {
  Account,
  AppSettings,
  Bill,
  Budget,
  Category,
  Committee,
  DebtRecord,
  ReceiptRecord,
  RecurringRule,
  Transaction,
  TransactionType,
} from './types';

type XLSXModule = typeof import('xlsx');
let xlsxPromise: Promise<XLSXModule> | null = null;
function loadXLSX(): Promise<XLSXModule> {
  if (!xlsxPromise) {
    xlsxPromise = import('xlsx').catch((err) => {
      xlsxPromise = null; // allow retry (e.g. offline before first cache)
      throw err;
    });
  }
  return xlsxPromise;
}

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

// [Antigravity] Date-range filter + Cash In / Cash Out / Running Balance helpers for custom export & import
export interface DateRange {
  from?: string;
  to?: string;
}

function inRange(date: string, range?: DateRange): boolean {
  if (!range) return true;
  if (range.from && date < range.from) return false;
  if (range.to && date > range.to) return false;
  return true;
}

function rangeTag(range?: DateRange): string {
  if (!range || (!range.from && !range.to)) return '';
  return `-${range.from ? displayDate(range.from) : 'start'}-to-${displayDate(range.to || localDate())}`;
}

/** Net (cash in - cash out) of every entry before the period starts, so a period's running balance carries on from it. */
function openingBefore(all: Transaction[], range?: DateRange): number {
  if (!range?.from) return 0;
  let bal = 0;
  for (const tx of all) {
    if (tx.date >= range.from) continue;
    if (tx.type === 'income') bal += tx.amount;
    else if (tx.type === 'expense') bal -= tx.amount;
  }
  return bal;
}

function withRunningBalance(transactions: Transaction[], opening = 0) {
  // Sort oldest -> newest so running balance flows forward naturally, then return with cashIn / cashOut / balance.
  const asc = [...transactions].sort((a, b) =>
    a.date.localeCompare(b.date) ||
    (a.time || '').localeCompare(b.time || '') ||
    (a.createdAt ?? 0) - (b.createdAt ?? 0) ||
    (a.id ?? 0) - (b.id ?? 0)
  );
  let bal = opening;
  return asc.map((tx) => {
    const cashIn = tx.type === 'income' ? tx.amount : 0;
    const cashOut = tx.type === 'expense' ? tx.amount : 0;
    bal += cashIn - cashOut;
    return { tx, cashIn, cashOut, balance: bal };
  });
}

export async function exportToExcel(currency = 'Rs', range?: DateRange) {
  const XLSX = await loadXLSX();
  const [allTransactions, categories, accounts] = await Promise.all([
    db.transactions.orderBy('date').reverse().toArray(),
    db.categories.toArray(),
    db.accounts.toArray(),
  ]);
  const transactions = allTransactions.filter((tx) => inRange(tx.date, range));

  const catMap = new Map(categories.map((c) => [c.id, categoryLabel(c, categories, 'en')]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const liveBalances = computeAccountBalances(accounts, allTransactions);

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

  const ledgers = withRunningBalance(transactions, openingBefore(allTransactions, range)).reverse();
  const txRows = ledgers.map(({ tx, cashIn, cashOut, balance }) => ({
    Date: displayDate(tx.date),
    Time: tx.time || '12:00',
    Type: tx.type.toUpperCase(),
    Description: tx.title,
    Notes: tx.description || '',
    Category: tx.type === 'transfer' ? 'Transfer' : catMap.get(tx.categoryId) || 'Other',
    Account: accMap.get(tx.accountId) || 'Cash',
    'To Account': tx.toAccountId ? accMap.get(tx.toAccountId) || '' : '',
    [`Cash In (${currency})`]: cashIn || '',
    [`Cash Out (${currency})`]: cashOut || '',
    [`Balance (${currency})`]: balance,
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
  const opening = openingBefore(allTransactions, range);
  const cashIn = ledgers.reduce((sum, row) => sum + row.cashIn, 0);
  const cashOut = ledgers.reduce((sum, row) => sum + row.cashOut, 0);
  const overview = XLSX.utils.aoa_to_sheet([
    ['HisabFlow · Cash report', currency],
    ['From', range?.from ? displayDate(range.from) : 'Start'],
    ['Through', range?.to ? displayDate(range.to) : 'All entries'],
    ['Entries', ledgers.length],
    ['Opening balance', opening],
    ['Cash In', cashIn],
    ['Cash Out', cashOut],
    ['Closing balance', opening + cashIn - cashOut],
  ]);
  overview['!cols'] = [{wch: 32}, {wch: 24}];
  XLSX.utils.book_append_sheet(wb, overview, 'Overview');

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
    ...[17, 10, 14, 32, 42, 32, 20, 20, 21, 21, 21, 21].map(wch => ({ wch })),
  ];
  if (wsTx['!ref']) wsTx['!autofilter'] = { ref: wsTx['!ref'] };
  XLSX.utils.book_append_sheet(wb, wsTx, 'Transactions');

  const wsAcc = XLSX.utils.json_to_sheet(accRows);
  wsAcc['!cols'] = [{ wch: 20 }, { wch: 12 }, { wch: 22 }, { wch: 22 }, { wch: 20 }];
  if (wsAcc['!ref']) wsAcc['!autofilter'] = { ref: wsAcc['!ref'] };
  XLSX.utils.book_append_sheet(wb, wsAcc, 'Accounts');

  const today = displayDate(localDate());
  for (const [sheet, columns, start] of [
    [overview, [1], 4], [wsMonthly, [1,2,3], 1], [wsCat, [3], 1],
    [wsTx, [8,9,10,11], 1], [wsAcc, [2,3], 1],
  ] as const) {
    sheet['!rows'] = [{hpt: 24}];
    sheet['!margins'] = { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 };
    const end = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1').e.r;
    for (let r = start; r <= end; r++) for (const c of columns) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      if (cell?.t === 'n') cell.z = '#,##0.00;[Red](#,##0.00);0.00';
    }
  }
  XLSX.writeFile(wb, `hisabflow-report${rangeTag(range) || `-${today}`}.xlsx`);
}

export async function exportToCSV(range?: DateRange, currency = 'Rs') {
  const XLSX = await loadXLSX();
  const [allTransactions, categories, accounts] = await Promise.all([
    db.transactions.orderBy('date').reverse().toArray(),
    db.categories.toArray(),
    db.accounts.toArray(),
  ]);
  const transactions = allTransactions.filter((tx) => inRange(tx.date, range));

  const catMap = new Map(categories.map((c) => [c.id, categoryLabel(c, categories, 'en')]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));

  const ledgers = withRunningBalance(transactions, openingBefore(allTransactions, range)).reverse();
  const rows = ledgers.map(({ tx, cashIn, cashOut, balance }) => ({
    Date: displayDate(tx.date),
    Time: tx.time || '12:00',
    Type: tx.type.toUpperCase(),
    Description: tx.title,
    Notes: tx.description || '',
    Category: tx.type === 'transfer' ? 'Transfer' : catMap.get(tx.categoryId) || 'Other',
    Account: accMap.get(tx.accountId) || 'Cash',
    'To Account': tx.toAccountId ? accMap.get(tx.toAccountId) || '' : '',
    [`Cash In (${currency})`]: cashIn || '',
    [`Cash Out (${currency})`]: cashOut || '',
    [`Balance (${currency})`]: balance,
    [`Amount (${currency})`]: tx.amount,
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
  const today = displayDate(localDate());
  downloadBlob(blob, `hisabflow-google-sheets${rangeTag(range) || `-${today}`}.csv`);
}

function escHtml(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// [Antigravity] Clean printable / Save-as-PDF Cash In, Cash Out & Running Balance report
export async function exportPrintReport(currency = 'Rs', range?: DateRange) {
  // Open the tab before any await so it still counts as the user's tap (iPhone/Safari blocks it otherwise).
  const w = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  const [allTransactions, categories, accounts] = await Promise.all([
    db.transactions.orderBy('date').reverse().toArray(),
    db.categories.toArray(),
    db.accounts.toArray(),
  ]);
  const transactions = allTransactions.filter((tx) => inRange(tx.date, range));
  const catMap = new Map(categories.map((c) => [c.id, categoryLabel(c, categories, 'en')]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const opening = openingBefore(allTransactions, range);
  const ledgers = withRunningBalance(transactions, opening);
  let totalIn = 0;
  let totalOut = 0;
  for (const r of ledgers) {
    totalIn += r.cashIn;
    totalOut += r.cashOut;
  }
  const net = opening + totalIn - totalOut;
  const fmt = (n: number) => `${n < 0 ? '-' : ''}${escHtml(currency)} ${Math.abs(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const periodLabel = range?.from || range?.to ? `${range.from ? displayDate(range.from) : 'Start'} to ${displayDate(range.to || localDate())}` : 'All entries';

  const rowsHtml = ledgers.length
    ? ledgers
        .slice()
        .reverse()
        .map(({ tx, cashIn, cashOut, balance }) => {
          const cat = tx.type === 'transfer' ? 'Transfer' : catMap.get(tx.categoryId) || 'Other';
          const acc = accMap.get(tx.accountId) || 'Cash';
          return `<tr>
            <td>${escHtml(displayDate(tx.date))}<div class="sub">${escHtml(tx.time || '12:00')}</div></td>
            <td><strong>${escHtml(tx.title)}</strong>${tx.description ? `<div class="sub">${escHtml(tx.description)}</div>` : ''}</td>
            <td>${escHtml(cat)}</td>
            <td>${escHtml(acc)}${tx.type === 'transfer' ? `<div class="sub">→ ${escHtml(accMap.get(tx.toAccountId) || '—')} · ${fmt(tx.amount)}</div>` : ''}</td>
            <td class="num in">${cashIn ? fmt(cashIn) : '–'}</td>
            <td class="num out">${cashOut ? fmt(cashOut) : '–'}</td>
            <td class="num bal">${fmt(balance)}</td>
          </tr>`;
        })
        .join('')
    : `<tr><td colspan="7" class="empty">No entries in this period.</td></tr>`;

  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HisabFlow Report (${escHtml(periodLabel)})</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;color:#0f172a;margin:24px;background:#fff}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px}
  h1{margin:0;font-size:20px} .period{color:#64748b;font-size:13px;margin-top:2px}
  .btn{background:#059669;color:#fff;border:0;border-radius:10px;padding:10px 16px;font-weight:600;cursor:pointer}
  .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:18px}
  .card{border:1px solid #e2e8f0;border-radius:12px;padding:12px}
  .lbl{font-size:12px;color:#64748b;font-weight:600} .val{font-size:18px;font-weight:700;margin-top:4px;font-variant-numeric:tabular-nums}
  .in{color:#047857} .out{color:#b91c1c} .bal{font-weight:600}
  table{width:100%;border-collapse:collapse;font-size:13px}
  th{background:#f8fafc;text-align:left;padding:9px 8px;border-bottom:2px solid #cbd5e1;font-weight:700}
  td{padding:8px;border-bottom:1px solid #e2e8f0;vertical-align:top}
  th.num,td.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  .sub{font-size:11px;color:#64748b;margin-top:2px} .empty{text-align:center;color:#64748b;padding:24px}
  .ledger{overflow:auto} tr:nth-child(even){background:#f8fafc}
  td:not(.num){overflow-wrap:anywhere;min-width:7em}td:nth-child(2){min-width:12em}
  .card{border-top:3px solid #047857;overflow-wrap:anywhere}
  @page{size:A4 landscape;margin:12mm}
  @media print{.btn{display:none} body{margin:0} .ledger{overflow:visible}
    thead{display:table-header-group}tr,.cards{break-inside:avoid}
    table{font-size:9pt}th,td{padding:5pt} .val{font-size:12pt}
    .cards{grid-template-columns:repeat(4,1fr)}
    td:not(.num){min-width:0}td:first-child{white-space:nowrap}
    th.num,td.num{white-space:normal;overflow-wrap:anywhere}
  }
</style></head><body>
<div class="top"><div><h1>HisabFlow — Cash Report</h1><div class="period">Period: ${escHtml(periodLabel)} · ${ledgers.length} entries</div></div>
<button class="btn" onclick="window.print()">Print / Save PDF</button></div>
<div class="cards">
  <div class="card"><div class="lbl">Opening balance</div><div class="val">${fmt(opening)}</div></div>
  <div class="card"><div class="lbl">Cash In</div><div class="val in">${fmt(totalIn)}</div></div>
  <div class="card"><div class="lbl">Cash Out</div><div class="val out">${fmt(totalOut)}</div></div>
  <div class="card"><div class="lbl">Balance</div><div class="val">${fmt(net)}</div></div>
</div>
<div class="ledger"><table><thead><tr><th>Date</th><th>Item</th><th>Category</th><th>Account</th><th class="num">Cash In</th><th class="num">Cash Out</th><th class="num">Balance</th></tr></thead>
<tbody>${rowsHtml}</tbody></table></div></body></html>`;

  if (w && !w.closed) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  } else {
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8;' }), `hisabflow-report${rangeTag(range) || `-${displayDate(localDate())}`}.html`);
  }
}

function normalizeDate(XLSX: XLSXModule, raw: unknown): string {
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
  const named = str.match(/^(\d{1,2})-([a-z]{3})-(\d{4})$/i);
  if (named) {
    const month = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(named[2].toLowerCase()) + 1;
    const iso = `${named[3]}-${String(month).padStart(2,'0')}-${named[1].padStart(2,'0')}`;
    return month && localDate(new Date(iso + 'T12:00:00')) === iso ? iso : '';
  }
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    return localDate(d);
  }
  return localDate();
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

export interface ImportResult {
  imported: number;
  /** rows skipped because an identical entry (date, amount, title, type) already exists */
  skipped: number;
}

const dupKey = (t: Pick<Transaction, 'date' | 'amount' | 'title' | 'type'>) =>
  `${t.date}|${Math.round(t.amount * 100)}|${t.title.trim().toLowerCase()}|${t.type}`;

export async function importFromSpreadsheet(file: File, range?: DateRange): Promise<ImportResult> {
  const XLSX = await loadXLSX();
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames.includes('Transactions')
    ? 'Transactions'
    : wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName]);

  if (!rows.length) return { imported: 0, skipped: 0 };

  const existingCats = await db.categories.toArray();
  const existingAccs = await db.accounts.toArray();
  const seen = new Set<string>();
  await db.transactions.each((t) => {
    seen.add(dupKey(t));
  });
  let skipped = 0;

  const catByName = new Map<string, Category>(
    existingCats.map((c) => [`${c.type}:${c.name.toLowerCase()}`, c])
  );
  // our own export writes sub-categories as "Food › Lunch"
  for (const c of existingCats) catByName.set(`${c.type}:${categoryLabel(c, existingCats, 'en').toLowerCase()}`, c);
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
    const date = normalizeDate(XLSX, pickField(row, ['date', 'day', 'time']));
    if (!date || !inRange(date, range)) {
      skipped++;
      continue;
    }
    const time = String(pickField(row, ['time']) || '12:00').slice(0, 5);

    const key = dupKey({ date, amount: amountNum, title, type });
    if (seen.has(key)) {
      skipped++;
      continue;
    }
    seen.add(key);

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

    let toAccountId: number | undefined;
    if (type === 'transfer') {
      const dest = String(pickField(row, ['to account', 'toaccount']) ?? '').trim();
      if (dest && dest.toLowerCase() !== accName.toLowerCase()) {
        const existing = accByName.get(dest.toLowerCase());
        if (existing) toAccountId = existing.id;
        else {
          const target: Account = {name: dest, type: 'cash', openingBalance: 0, includeInNetWorth: true, icon: 'Wallet', color: '#3b82f6'};
          toAccountId = await db.accounts.add(target);
          accByName.set(dest.toLowerCase(), {...target, id: toAccountId});
        }
      }
    }

    toInsert.push({
      toAccountId,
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
  return { imported: toInsert.length, skipped };
}

export interface BackupData {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  debts: DebtRecord[];
  recurring: RecurringRule[];
  settings?: AppSettings[];
  receipts?: ReceiptRecord[];
  /** v3 (optional so older backups still load) */
  bills?: Bill[];
  committees?: Committee[];
}

export interface BackupFile {
  version: number;
  exportedAt: string;
  data: BackupData;
}

/** Build the full JSON backup in memory (used by download and by Web Share). */
export async function buildFullJsonBackup(
  filenamePrefix = 'hisabflow-backup'
): Promise<{ blob: Blob; filename: string; count: number }> {
  const [transactions, categories, accounts, budgets, debts, recurring, settings, receipts, bills, committees] =
    await Promise.all([
      db.transactions.toArray(),
      db.categories.toArray(),
      db.accounts.toArray(),
      db.budgets.toArray(),
      db.debts.toArray(),
      db.recurring.toArray(),
      db.settings.toArray(),
      db.receipts.toArray(),
      db.bills.toArray(),
      db.committees.toArray(),
    ]);

  const payload: BackupFile = {
    version: 3,
    exportedAt: new Date().toISOString(),
    data: { transactions, categories, accounts, budgets, debts, recurring, settings, receipts, bills, committees },
  };
  const blob = new Blob([JSON.stringify(payload)], {
    type: 'application/json',
  });
  const stamp = `${displayDate(localDate())}-${String(Date.now()).slice(-6)}`;
  const prefix = typeof filenamePrefix === 'string' ? filenamePrefix : 'hisabflow-backup';
  return { blob, filename: `${prefix}-${stamp}.json`, count: transactions.length };
}

/** Download a full JSON backup. `filenamePrefix` lets the restore flow save a safety copy. */
export async function exportFullJsonBackup(filenamePrefix = 'hisabflow-backup'): Promise<void> {
  const { blob, filename } = await buildFullJsonBackup(filenamePrefix);
  downloadBlob(blob, filename);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/**
 * Parse + validate a backup file without touching the DB.
 * Throws an Error with a user-readable message when the file is not a HisabFlow backup.
 */
export async function readBackupFile(file: File): Promise<BackupFile> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('Ye file JSON nahi hai. HisabFlow ki backup (.json) file chunein.');
  }
  if (!isObj(parsed) || !isObj(parsed.data) || !Array.isArray(parsed.data.transactions)) {
    throw new Error('Ye HisabFlow backup file nahi lagti.');
  }
  const d = parsed.data;
  const txs = arr(d.transactions);
  const badTx = txs.find(
    (t) =>
      !isObj(t) ||
      typeof t.amount !== 'number' ||
      !Number.isFinite(t.amount) ||
      typeof t.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(t.date) ||
      !['expense', 'income', 'transfer'].includes(String(t.type)) ||
      typeof t.accountId !== 'number'
  );
  if (badTx) throw new Error('Backup file kharab hai (kuch entries ghalat hain).');
  const cats = arr(d.categories);
  const accs = arr(d.accounts);
  if (cats.some((c) => !isObj(c) || typeof c.name !== 'string')) {
    throw new Error('Backup file kharab hai (categories ghalat hain).');
  }
  if (accs.some((a) => !isObj(a) || typeof a.name !== 'string')) {
    throw new Error('Backup file kharab hai (accounts ghalat hain).');
  }
  if (txs.length > 0 && accs.length === 0) {
    throw new Error('Backup file mein accounts nahi hain.');
  }
  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
    data: {
      settings: arr(d.settings).slice(0,1) as AppSettings[],
      transactions: txs as Transaction[],
      categories: cats as Category[],
      accounts: accs as Account[],
      budgets: arr(d.budgets) as Budget[],
      debts: arr(d.debts) as DebtRecord[],
      recurring: arr(d.recurring) as RecurringRule[],
      receipts: arr(d.receipts) as ReceiptRecord[],
      // only present in v3+ backups; undefined = keep this phone's bills/committees
      bills: Array.isArray(d.bills) ? (d.bills as Bill[]) : undefined,
      committees: Array.isArray(d.committees) ? (d.committees as Committee[]) : undefined,
    },
  };
}

/** Replace all data with a validated backup (one atomic DB transaction). Settings/PIN are kept. */
export async function restoreFullJsonBackup(backup: BackupFile): Promise<{ imported: number }> {
  const d = backup.data;
  // v1 backups kept receipts inline on transactions: move them to the receipts table.
  const receipts: ReceiptRecord[] = [...(d.receipts ?? [])];
  const transactions = d.transactions.map((t) => {
    if (t.receiptImage && t.id != null) {
      receipts.push({ id: t.id, data: t.receiptImage });
      const copy: Transaction = { ...t, hasReceipt: true };
      delete copy.receiptImage;
      return copy;
    }
    return t;
  });

  await db.transaction(
    'rw',
    [db.settings, db.trash, db.transactions, db.categories, db.accounts, db.budgets, db.debts, db.recurring, db.receipts, db.bills, db.committees],
    async () => {
      // Restore planning records without importing another device's PIN or lock state.
      const extras = d.settings?.[0] as {financePlans?: unknown[]; noSpend?: string[]} | undefined;
      const local = await db.settings.toCollection().first();
      if (local?.id != null && extras) {
        const patch: Partial<AppSettings> & {financePlans?: unknown[]} = {};
        if (Array.isArray(extras.financePlans)) {
          patch.financePlans = extras.financePlans.filter(p => isObj(p) &&
            ['goals','events','subscriptions'].includes(String(p.kind)) && typeof p.name === 'string' &&
            typeof p.id === 'string' && typeof p.amount === 'number' && typeof p.saved === 'number' &&
            typeof p.start === 'string' && typeof p.end === 'string' && typeof p.yearly === 'boolean');
        }
        if (Array.isArray(extras.noSpend)) patch.noSpend = extras.noSpend.filter(x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x));
        if (Object.keys(patch).length) await db.settings.update(local.id,patch);
      }
      if (d.bills) {
        await db.bills.clear();
        if (d.bills.length) await db.bills.bulkAdd(d.bills);
      }
      if (d.committees) {
        await db.committees.clear();
        if (d.committees.length) await db.committees.bulkAdd(d.committees);
      }
      await Promise.all([
        db.trash.clear(),
        db.transactions.clear(),
        db.categories.clear(),
        db.accounts.clear(),
        db.budgets.clear(),
        db.debts.clear(),
        db.recurring.clear(),
        db.receipts.clear(),
      ]);

      if (d.categories.length) await db.categories.bulkAdd(d.categories);
      if (d.accounts.length) await db.accounts.bulkAdd(d.accounts);
      if (d.budgets.length) await db.budgets.bulkAdd(d.budgets);
      if (d.debts.length) await db.debts.bulkAdd(d.debts);
      if (d.recurring.length) await db.recurring.bulkAdd(d.recurring);
      if (transactions.length) await db.transactions.bulkAdd(transactions);
      if (receipts.length) await db.receipts.bulkPut(receipts);
    }
  );

  return { imported: transactions.length };
}
