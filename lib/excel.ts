// xlsx (~400 KB) is loaded only when the user exports/imports, never on app open.
import { activeBook } from './books';
import { db } from './db';
import { categoryLabel } from './categories';
import { displayDate, localDate } from './date';
import { getLang } from './i18n';
import { reportRtl, reportText as R } from './report-text';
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

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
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

// Read the requested period and its opening totals from one consistent snapshot.
export function readReport(range?: DateRange) {
  return db.transaction('r',db.transactions,db.categories,db.accounts,db.summaries, async () => {
    const [transactions, categories, accounts, days] = await Promise.all([
      db.transactions.where('date').between(range?.from || '',range?.to || '\uffff',true,true).reverse().toArray(),
      db.categories.toArray(), db.accounts.toArray(),
      range?.from ? db.summaries.where('key').between('day:', 'day:'+range.from).toArray() : [],
    ]);
    const totals = await db.summaries.bulkGet(accounts.map(a=>'account:'+a.id));
    const liveBalances = new Map(accounts.map((a,i)=>[a.id,(a.openingBalance || 0)+(totals[i]?.balance ?? 0)]));
    const opening = days.reduce((n,d)=>n+d.income-d.expense,accounts.reduce((n,a)=>n+(a.openingBalance || 0),0));
    return {transactions, categories, accounts, opening, liveBalances};
  });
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

function safeRows<T extends object>(rows: T[]): T[] {
  for (const row of rows) for (const key of Object.keys(row) as (keyof T)[]) {
    const value = row[key];
    if (typeof value === 'string' && /^\s*[=+@-]|^[\t\r\n]/.test(value)) row[key] = ("'" + value) as T[keyof T];
  }
  return rows;
}

export async function exportToExcel(currency = 'Rs', range?: DateRange) {
  const { transactions, categories, accounts, opening, liveBalances } = await readReport(range);

  const catMap = new Map(categories.map((c) => [c.id, categoryLabel(c, categories, 'en')]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));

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

  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HisabFlow';
  wb.created = new Date();
  const cur = currency.replace(/"/g, '');
  const MONEY = `"${cur} "#,##0.00;[Red]-"${cur} "#,##0.00;"–"`;
  const GREEN = 'FF047857', RED = 'FFB91C1C', BAND = 'FFF8FAFC', LINE = 'FFE2E8F0';
  const fill = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });
  // light tint of a category colour ("#f59e0b" -> 80% towards white) so text stays readable
  const tint = (hex?: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return 'FFF1F5F9';
    const n = parseInt(m[1], 16);
    const mix = (c: number) => Math.round(c + (255 - c) * 0.8).toString(16).padStart(2, '0');
    return ('FF' + mix(n >> 16) + mix((n >> 8) & 255) + mix(n & 255)).toUpperCase();
  };
  const catColor = new Map(categories.map((c) => {
    const root = c.parentId != null ? categories.find((p) => p.id === c.parentId) : undefined;
    return [c.id, c.color || root?.color];
  }));
  type Col = { header: string; key: string; width: number; money?: boolean; color?: string };
  const addSheet = (name: string, cols: Col[], tab: string) => {
    const ws = wb.addWorksheet(name, { properties: { tabColor: { argb: tab } }, views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width,
      style: c.money ? { numFmt: MONEY, font: c.color ? { color: { argb: c.color } } : undefined } : {} }));
    const head = ws.getRow(1);
    head.height = 26;
    head.eachCell((cell) => {
      cell.fill = fill(GREEN);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = { bottom: { style: 'medium', color: { argb: 'FF065F46' } } };
    });
    ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9,
      margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 }, printTitlesRow: '1:1' };
    return ws;
  };
  const finish = (ws: import('exceljs').Worksheet, cols: number) => {
    const last = ws.rowCount;
    for (let r = 2; r <= last; r++) {
      const row = ws.getRow(r);
      row.height = 20;
      for (let c = 1; c <= cols; c++) {
        const cell = row.getCell(c);
        if (r % 2 === 0 && !cell.fill?.type) cell.fill = fill(BAND);
        cell.border = { bottom: { style: 'thin', color: { argb: LINE } } };
        cell.alignment = { vertical: 'middle', ...(cell.alignment ?? {}) };
      }
    }
    if (last > 1) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: last, column: cols } };
  };
  const dropdown = (ws: import('exceljs').Worksheet, range: string, formula: string, title: string) =>
    (ws as unknown as { dataValidations: { add(a: string, v: object): void } }).dataValidations.add(range, {
      type: 'list', allowBlank: true, formulae: [formula], showErrorMessage: true, errorStyle: 'warning',
      errorTitle: title, error: 'Pick from the list, or type a new name.', showInputMessage: false,
    });

  const ledgers = withRunningBalance(transactions, opening).reverse();
  const cashIn = ledgers.reduce((sum, row) => sum + row.cashIn, 0);
  const cashOut = ledgers.reduce((sum, row) => sum + row.cashOut, 0);
  const firstDate = range?.from || ledgers[ledgers.length - 1]?.tx.date || localDate();
  const lastDate = range?.to || ledgers[0]?.tx.date || localDate();

  // 1. Summary: what a person wants first
  const sum = wb.addWorksheet('Summary', { properties: { tabColor: { argb: GREEN } }, views: [{ showGridLines: false }] });
  sum.columns = [{ width: 30 }, { width: 26 }];
  sum.mergeCells('A1:B1');
  sum.getCell('A1').value = 'HisabFlow · Money report';
  sum.getCell('A1').font = { bold: true, size: 18, color: { argb: 'FFFFFFFF' } };
  sum.getCell('A1').fill = fill(GREEN);
  sum.getCell('A1').alignment = { vertical: 'middle', indent: 1 };
  sum.getRow(1).height = 36;
  sum.mergeCells('A2:B2');
  sum.getCell('A2').value = `Dates: ${displayDate(firstDate)} to ${displayDate(lastDate)} · ${ledgers.length} entries`;
  sum.getCell('A2').font = { color: { argb: 'FF475569' } };
  sum.getCell('A2').alignment = { indent: 1 };
  const cards: Array<[string, number, string, string]> = [
    ['Money at start', opening, 'FFF1F5F9', 'FF0F172A'],
    ['Money in', cashIn, 'FFDCFCE7', GREEN],
    ['Money out', cashOut, 'FFFEE2E2', RED],
    ['Money left', opening + cashIn - cashOut, 'FFD1FAE5', 'FF065F46'],
  ];
  cards.forEach(([label, value, bg, fg], i) => {
    const row = sum.getRow(4 + i);
    row.height = 30;
    row.getCell(1).value = label;
    row.getCell(2).value = value;
    row.getCell(2).numFmt = MONEY;
    for (const c of [1, 2]) {
      const cell = row.getCell(c);
      cell.fill = fill(bg);
      cell.font = { bold: true, size: i === 3 ? 14 : 12, color: { argb: fg } };
      cell.alignment = { vertical: 'middle', indent: 1, horizontal: c === 2 ? 'right' : 'left' };
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFFFFFFF' } } };
    }
  });
  sum.getCell('A9').value = 'Tip: in "All entries" the Type, Category and Wallet columns have dropdowns.';
  sum.getCell('A9').font = { italic: true, color: { argb: 'FF64748B' } };

  // names for the dropdowns (written to a hidden "Lists" sheet at the end)
  const catNames = [...new Set([
    ...categories.filter((c) => c.type === 'expense').map((c) => catMap.get(c.id) || c.name),
    ...categories.filter((c) => c.type === 'income').map((c) => catMap.get(c.id) || c.name),
  ])];
  const accNames = [...new Set(accounts.map((a) => a.name))];

  // 2. All entries (the sheet "Import from Excel" reads back)
  const entryCols: Col[] = [
    { header: 'Date', key: 'date', width: 13 },
    { header: 'Time', key: 'time', width: 8 },
    { header: 'Type', key: 'type', width: 11 },
    { header: 'Item', key: 'item', width: 28 },
    { header: 'Note', key: 'note', width: 34 },
    { header: 'Category', key: 'cat', width: 24 },
    { header: 'Wallet / Bank', key: 'acc', width: 16 },
    { header: 'To wallet', key: 'to', width: 14 },
    { header: `Money in (${cur})`, key: 'in', width: 17, money: true, color: GREEN },
    { header: `Money out (${cur})`, key: 'out', width: 17, money: true, color: RED },
    { header: `Left after (${cur})`, key: 'bal', width: 18, money: true },
  ];
  const ent = addSheet('All entries', entryCols, 'FF0EA5E9');
  const typeFill: Record<string, string> = { expense: 'FFFEE2E2', income: 'FFDCFCE7', transfer: 'FFE0F2FE' };
  const typeFont: Record<string, string> = { expense: RED, income: GREEN, transfer: 'FF0369A1' };
  for (const { tx, cashIn: inn, cashOut: out, balance } of ledgers) {
    const [y, m, d] = tx.date.split('-').map(Number);
    const row = ent.addRow({
      date: new Date(Date.UTC(y, m - 1, d)),
      time: tx.time || '12:00',
      type: tx.type[0].toUpperCase() + tx.type.slice(1),
      item: tx.title,
      note: tx.description || '',
      cat: tx.type === 'transfer' ? 'Transfer' : catMap.get(tx.categoryId) || 'Other',
      acc: accMap.get(tx.accountId) || 'Cash',
      to: tx.toAccountId ? accMap.get(tx.toAccountId) || '' : '',
      in: inn || null,
      out: out || null,
      bal: balance,
    });
    row.getCell('date').numFmt = 'dd-mmm-yyyy';
    row.getCell('type').fill = fill(typeFill[tx.type]);
    row.getCell('type').font = { bold: true, color: { argb: typeFont[tx.type] } };
    row.getCell('type').alignment = { horizontal: 'center' };
    if (tx.type !== 'transfer') row.getCell('cat').fill = fill(tint(catColor.get(tx.categoryId)));
    row.getCell('note').alignment = { wrapText: true, vertical: 'top' };
    row.getCell('bal').font = { bold: true };
  }
  finish(ent, entryCols.length);
  // dropdowns also cover empty rows below, so new lines typed in Excel get them too
  const dvEnd = Math.max(ent.rowCount + 300, 500);
  dropdown(ent, `C2:C${dvEnd}`, `Lists!$A$2:$A$4`, 'Type');
  dropdown(ent, `F2:F${dvEnd}`, `Lists!$B$2:$B$${catNames.length + 1}`, 'Category');
  if (accNames.length) {
    dropdown(ent, `G2:G${dvEnd}`, `Lists!$C$2:$C$${accNames.length + 1}`, 'Wallet / Bank');
    dropdown(ent, `H2:H${dvEnd}`, `Lists!$C$2:$C$${accNames.length + 1}`, 'To wallet');
  }

  // 3. By month
  const monCols: Col[] = [
    { header: 'Month', key: 'm', width: 14 },
    { header: `Money in (${cur})`, key: 'in', width: 18, money: true, color: GREEN },
    { header: `Money out (${cur})`, key: 'out', width: 18, money: true, color: RED },
    { header: `Saved (${cur})`, key: 'net', width: 18, money: true },
    { header: 'Entries', key: 'n', width: 10 },
  ];
  const mon = addSheet('By month', monCols, 'FF8B5CF6');
  const monthName = (ym: string) => new Date(ym + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  for (const [month, st] of [...monthlyMap.entries()].sort((a, b) => b[0].localeCompare(a[0]))) {
    const row = mon.addRow({ m: monthName(month), in: st.income, out: st.expense, net: st.income - st.expense, n: st.count });
    row.getCell('net').font = { bold: true, color: { argb: st.income - st.expense < 0 ? RED : GREEN } };
  }
  finish(mon, monCols.length);

  // 4. By category
  const catCols: Col[] = [
    { header: 'Month', key: 'm', width: 14 },
    { header: 'Type', key: 't', width: 11 },
    { header: 'Category', key: 'c', width: 26 },
    { header: `Total (${cur})`, key: 'v', width: 18, money: true },
    { header: 'Entries', key: 'n', width: 10 },
  ];
  const byCat = addSheet('By category', catCols, 'FFF59E0B');
  const catByLabel = new Map(categories.map((c) => [catMap.get(c.id) || c.name, c]));
  for (const r of [...catMonthlyMap.values()].sort((a, b) => b.month !== a.month ? b.month.localeCompare(a.month) : b.total - a.total)) {
    const t = r.type.toLowerCase();
    const row = byCat.addRow({ m: monthName(r.month), t: t[0].toUpperCase() + t.slice(1), c: r.category, v: r.total, n: r.count });
    row.getCell('t').fill = fill(typeFill[t] ?? 'FFF1F5F9');
    row.getCell('t').font = { bold: true, color: { argb: typeFont[t] ?? 'FF0F172A' } };
    row.getCell('c').fill = fill(tint(catByLabel.get(r.category)?.color));
  }
  finish(byCat, catCols.length);

  // 5. Wallets & banks
  const accCols: Col[] = [
    { header: 'Wallet / Bank', key: 'a', width: 20 },
    { header: 'Kind', key: 'k', width: 12 },
    { header: `At start (${cur})`, key: 's', width: 18, money: true },
    { header: `Now (${cur})`, key: 'b', width: 18, money: true },
    { header: 'In total?', key: 'i', width: 12 },
  ];
  const acc = addSheet('Wallets & banks', accCols, 'FF64748B');
  for (const a of accounts) acc.addRow({ a: a.name, k: a.type[0].toUpperCase() + a.type.slice(1), s: a.openingBalance,
    b: a.id != null ? liveBalances.get(a.id) ?? 0 : 0, i: a.includeInNetWorth ? 'Yes' : 'No' });
  finish(acc, accCols.length);
  acc.getColumn('b').font = { bold: true };

  // hidden lists that feed the dropdowns, last so the visible sheets keep their order
  const hidden = wb.addWorksheet('Lists', { state: 'hidden' });
  hidden.getColumn(1).values = ['Type', 'Expense', 'Income', 'Transfer'];
  hidden.getColumn(2).values = ['Category', ...catNames];
  hidden.getColumn(3).values = ['Wallet', ...accNames];

  const buffer = await wb.xlsx.writeBuffer();
  const today = displayDate(localDate());
  downloadBlob(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `hisabflow-report${rangeTag(range) || `-${today}`}.xlsx`);
}

export async function exportToCSV(range?: DateRange, currency = 'Rs') {
  const XLSX = await loadXLSX();
  const { transactions, categories, accounts, opening } = await readReport(range);

  const catMap = new Map(categories.map((c) => [c.id, categoryLabel(c, categories, 'en')]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));

  const ledgers = withRunningBalance(transactions, opening).reverse();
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

  const ws = XLSX.utils.json_to_sheet(safeRows(rows));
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
  let report: Awaited<ReturnType<typeof readReport>>;
  try {
    report = await readReport(range);
  } catch (err) {
    w?.close(); // do not leave an empty tab behind
    throw err;
  }
  const { transactions, categories, accounts, opening } = report;
  const catMap = new Map(categories.map((c) => [c.id, categoryLabel(c, categories, getLang())]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const ledgers = withRunningBalance(transactions, opening);
  let totalIn = 0;
  let totalOut = 0;
  for (const r of ledgers) {
    totalIn += r.cashIn;
    totalOut += r.cashOut;
  }
  const net = opening + totalIn - totalOut;
  const fmt = (n: number) => `${n < 0 ? '-' : ''}${escHtml(currency)} ${Math.abs(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  // always real dates ("01-Dec-2026 to 22-Dec-2026"), never "All entries"
  const firstDate = range?.from || ledgers[0]?.tx.date || localDate();
  const lastDate = range?.to || ledgers[ledgers.length - 1]?.tx.date || localDate();
  const periodLabel = `${displayDate(firstDate)} ${R('to')} ${displayDate(lastDate)}`;

  const rowsHtml = ledgers.length
    ? ledgers
        .slice()
        .reverse()
        .map(({ tx, cashIn, cashOut, balance }) => {
          const cat = tx.type === 'transfer' ? R('transfer') : catMap.get(tx.categoryId) || R('other');
          const acc = accMap.get(tx.accountId) || 'Cash';
          return `<tr>
            <td><bdi>${escHtml(displayDate(tx.date))}</bdi><div class="sub">${escHtml(tx.time || '12:00')}</div></td>
            <td><strong>${escHtml(tx.title)}</strong>${tx.description ? `<div class="sub">${escHtml(tx.description)}</div>` : ''}</td>
            <td>${escHtml(cat)}</td>
            <td>${escHtml(acc)}${tx.type === 'transfer' ? `<div class="sub">→ ${escHtml(accMap.get(tx.toAccountId) || '—')} · ${fmt(tx.amount)}</div>` : ''}</td>
            <td class="num in"><bdi>${cashIn ? fmt(cashIn) : '–'}</bdi></td>
            <td class="num out"><bdi>${cashOut ? fmt(cashOut) : '–'}</bdi></td>
            <td class="num bal"><bdi>${fmt(balance)}</bdi></td>
          </tr>`;
        })
        .join('')
    : `<tr><td colspan="7" class="empty">${escHtml(R('none'))}</td></tr>`;

  const rtl = reportRtl();
  const html = `<!doctype html><html lang="${rtl ? 'ur' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HisabFlow ${escHtml(R('title'))} (${escHtml(periodLabel)})</title>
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
  th{background:#047857;color:#fff;text-align:start;padding:9px 8px;font-weight:700}
  thead tr{background:#047857}
  td{padding:8px;border-bottom:1px solid #e2e8f0;vertical-align:top}
  th.num,td.num{text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}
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
<div class="top"><div><h1>HisabFlow — ${escHtml(R('title'))}</h1><div class="period">${escHtml(R('dates'))}: <bdi>${escHtml(periodLabel)}</bdi> · ${ledgers.length} ${escHtml(R('entries'))}</div></div>
<button class="btn" onclick="window.print()">${escHtml(R('print'))}</button></div>
<div class="cards">
  <div class="card"><div class="lbl">${escHtml(R('start'))}</div><div class="val" dir="ltr">${fmt(opening)}</div></div>
  <div class="card"><div class="lbl">${escHtml(R('moneyIn'))}</div><div class="val in" dir="ltr">${fmt(totalIn)}</div></div>
  <div class="card"><div class="lbl">${escHtml(R('moneyOut'))}</div><div class="val out" dir="ltr">${fmt(totalOut)}</div></div>
  <div class="card"><div class="lbl">${escHtml(R('left'))}</div><div class="val" dir="ltr">${fmt(net)}</div></div>
</div>
<div class="ledger"><table><thead><tr><th>${escHtml(R('date'))}</th><th>${escHtml(R('item'))}</th><th>${escHtml(R('category'))}</th><th>${escHtml(R('wallet'))}</th><th class="num">${escHtml(R('moneyIn'))}</th><th class="num">${escHtml(R('moneyOut'))}</th><th class="num">${escHtml(R('leftAfter'))}</th></tr></thead>
<tbody>${rowsHtml}</tbody></table></div></body></html>`;

  if (w && !w.closed) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  } else {
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8;' }), `hisabflow-report${rangeTag(range) || `-${displayDate(localDate())}`}.html`);
  }
}

function validDate(s: unknown): boolean {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && localDate(new Date(s+'T12:00:00'))===s;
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
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const named = str.match(/^(\d{1,2})-([a-z]{3})-(\d{4})$/i);
  if (named) {
    const month = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(named[2].toLowerCase()) + 1;
    const iso = `${named[3]}-${String(month).padStart(2,'0')}-${named[1].padStart(2,'0')}`;
    return month && localDate(new Date(iso + 'T12:00:00')) === iso ? iso : '';
  }
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [,a,b,y] = dmy;
    if (+a <= 12 && +b <= 12 && +a !== +b) return '';
    const [day,month] = Number(b)>12 ? [b,a] : [a,b];
    return `${y}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`;
  }
  return '';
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
  dates?: string[];
  income?: number;
  expense?: number;
  invalid?: number[];
}

const dupKey = (t: Omit<Transaction,'createdAt'>) =>
  JSON.stringify([t.date,t.time,t.type,Math.round(t.amount*100),t.title.trim(),t.description?.trim() || '',t.accountId,t.categoryId,t.toAccountId]);

export async function importFromSpreadsheet(file: File, range?: DateRange, preview = false): Promise<ImportResult> {
  const XLSX = await loadXLSX();
  if (file.size > 12*1024*1024) throw Error('LIMIT');
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', raw:true, sheetRows:50002 });
  // our own files: "All entries" (new) or "Transactions" (older); anything else: the first sheet
  const sheetName = ['All entries', 'Transactions'].find((n) => wb.SheetNames.includes(n)) ?? wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const end = XLSX.utils.decode_range(sheet['!fullref'] || sheet['!ref'] || 'A1').e;
  if (end.r > 50000 || end.c >= 100) throw Error('LIMIT');
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName]);

  if (!rows.length) return { imported: 0, skipped: 0 };

  let temporary = -1;
  const invalid: number[] = [];
  return db.transaction(preview ? 'r' : 'rw',db.transactions,db.accounts,db.categories,async()=>{
  const existingCats = await db.categories.toArray();
  const existingAccs = await db.accounts.toArray();
  const seen = new Map<string, number>();
  await db.transactions.each((t) => {
    const key = dupKey(t);
    seen.set(key, (seen.get(key) ?? 0)+1);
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

  const toInsert: Omit<Transaction, 'id'>[] = [];
  const now = Date.now();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const cashInCell = pickField(row,['cash in','cashin','money in']);
    const cashOutCell = pickField(row,['cash out','cashout','money out']);
    const incoming = Number(cashInCell)===0 ? undefined : cashInCell;
    const outgoing = Number(cashOutCell)===0 ? undefined : cashOutCell;
    if (incoming != null && outgoing != null) {skipped++; continue;}
    const raw = String(pickField(row,['amount','price','value','total']) ?? incoming ?? outgoing ?? '').trim();
    const amountText = raw.replace(/^(?:rs\.?|pkr|₨|\$)\s*/i,'').replace(/^\((.+)\)$/,'-$1');
    if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(amountText)) {skipped++; continue;}
    const amountNum = Math.abs(Number(amountText.replaceAll(',','')));
    if (!(amountNum>0 && amountNum<=9999999999)) {skipped++;continue;}
    const rawType = String(pickField(row,['type','kind']) || '').toLowerCase();
    let type: TransactionType = 'expense';
    if (rawType.includes('transfer')) type = 'transfer';
    else if (!amountText.startsWith('-') && (rawType.includes('income') || rawType.includes('credit') || (!rawType && incoming!=null))) type = 'income';
    const accName = String(pickField(row,['account','wallet','payment']) || 'Cash').trim();
    const dest = String(pickField(row,['to account','toaccount','to wallet']) ?? '').trim();
    if (type==='transfer' && (!dest || dest.toLowerCase()===accName.toLowerCase())) {skipped++;continue;}

    const title = String(
      pickField(row, ['description', 'title', 'item', 'note', 'memo', 'name', 'remark']) ||
        'Imported entry'
    ).trim();
    const description = String(
      pickField(row, ['notes', 'details', 'comment', 'note']) || ''
    ).trim();
    const date = normalizeDate(XLSX, pickField(row, ['date', 'day']));
    if (!validDate(date)) invalid.push(i+2);
    if (!validDate(date) || !inRange(date, range)) {
      skipped++;
      continue;
    }
    const rawTime = pickField(row,['time']);
    const time = typeof rawTime === 'number' && rawTime>=0 && rawTime<1 ?
      new Date(Math.floor(rawTime*86400+0.00001)*1000).toISOString().slice(11,16) : String(rawTime ?? '12:00').trim();
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) {invalid.push(i+2); skipped++; continue;}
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
        const id = preview ? temporary-- : await db.categories.add(newCat);
        cat = { ...newCat, id };
        catByName.set(catKey, cat);
      }
      categoryId = cat.id;
    }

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
      const id = preview ? temporary-- : await db.accounts.add(newAcc);
      acc = { ...newAcc, id };
      accByName.set(accName.toLowerCase(), acc);
    }

    let toAccountId: number | undefined;
    if (type === 'transfer') {
      if (dest && dest.toLowerCase() !== accName.toLowerCase()) {
        const existing = accByName.get(dest.toLowerCase());
        if (existing) toAccountId = existing.id;
        else {
          const target: Account = {name: dest, type: 'cash', openingBalance: 0, includeInNetWorth: true, icon: 'Wallet', color: '#3b82f6'};
          toAccountId = preview ? temporary-- : await db.accounts.add(target);
          accByName.set(dest.toLowerCase(), {...target, id: toAccountId});
        }
      }
    }

    const entry = {
      toAccountId,
      type,
      amount: amountNum,
      title,
      description,
      categoryId,
      accountId: acc.id!,
      date,
      time: time.slice(0,5),
      createdAt: now - i,
    };
    const key = dupKey(entry);
    const count = seen.get(key) ?? 0;
    if (count) { seen.set(key,count-1); skipped++; continue; }
    toInsert.push(entry);
  }

  if (preview) return {
    imported:toInsert.length, skipped, invalid,
    dates:[...new Set(toInsert.map(tx=>tx.date))].sort(),
    income:toInsert.reduce((n,t)=>t.type==='income'?n+t.amount:n,0),
    expense:toInsert.reduce((n,t)=>t.type==='expense'?n+t.amount:n,0),
  };
  if (toInsert.length > 0) {
    await db.transactions.bulkAdd(toInsert);
  }
  return { imported: toInsert.length, skipped };
  });
}

export const backupBook = activeBook ?? { id: 'main', name: 'Personal' };
export interface BackupData {
  trash?: {id:number;deletedAt:number;tx:Transaction;image?:string}[];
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
  bookId?:string;
  bookName?:string;
  version: number;
  exportedAt: string;
  data: BackupData;
}

/** Build the full JSON backup in memory (used by download and by Web Share). */
export async function buildFullJsonBackup(
  filenamePrefix = 'hisabflow-backup'
): Promise<{ blob: Blob; filename: string; count: number }> {
  // Keep a consistent snapshot, without materialising all image data or one huge JSON string.
  const parts: Blob[] = [];
  let chunk = '', bytes = 0, count = 0;
  function flush() {
    const part = new Blob([chunk]);
    bytes += part.size;
    if (bytes > 256*1024*1024) throw Error('BACKUP_LIMIT');
    parts.push(part);
    chunk = '';
  }
  const header = {version:4, bookId:backupBook.id, bookName:backupBook.name, exportedAt:new Date().toISOString()};
  chunk = JSON.stringify(header).slice(0,-1) + ',"data":{';
  await db.transaction('r',db.tables,async()=>{
    const names = ['receipts','trash','transactions','categories','accounts','budgets','debts','recurring','settings','bills','committees'] as const;
    for (const name of names) {
      chunk += (name === 'receipts' ? '' : ',') + JSON.stringify(name) + ':[';
      let first = true;
      const table = db.table<Record<string,unknown>,number>(name);
      let last: number | undefined;
      const size = name === 'receipts' || name === 'trash' ? 4 : 512;
      for (;;) {
        const page: Record<string,unknown>[] = await (last === undefined ? table.toCollection() : table.where(':id').above(last)).limit(size).toArray();
        for (const item of page) {
          if (name === 'settings') for (const key of Object.keys(item)) if (/^pin/i.test(key)) delete item[key];
          if (name === 'transactions') count++;
          if (typeof item.data === 'string' && bytes+chunk.length+item.data.length > 256*1024*1024) throw Error('BACKUP_LIMIT');
          chunk += (first ? '' : ',') + JSON.stringify(item);
          first = false;
          if (chunk.length >= 512*1024) flush();
        }
        if (page.length < size) break;
        last = page[page.length-1].id as number;
        if (!Number.isSafeInteger(last)) throw Error('Invalid backup key');
      }
      chunk += ']';
    }
  });
  chunk += '}}';
  flush();
  const blob = new Blob(parts,{type:'application/json'});
  const stamp = `${displayDate(localDate())}-${String(Date.now()).slice(-6)}`;
  const prefix = typeof filenamePrefix === 'string' ? filenamePrefix : 'hisabflow-backup';
  return { blob, filename: `${prefix}-${backupBook.name.replace(/[^\p{L}\d_-]/gu,'_').slice(0,32)}-${backupBook.id}-${stamp}-${crypto.randomUUID().slice(0,8)}.json`, count };
}

/** Download a full JSON backup. `filenamePrefix` lets the restore flow save a safety copy. */
export async function exportFullJsonBackup(filenamePrefix = 'hisabflow-backup'): Promise<void> {
  const { blob, filename } = await buildFullJsonBackup(filenamePrefix);
  // A safety copy must pass the same checks as a later restore.
  if (filenamePrefix !== 'hisabflow-backup') await readBackupFile(new File([blob], filename));
  downloadBlob(blob, filename);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/**
 * Parse + validate a backup file without touching the DB.
 * Throws an Error with a user-readable message when the file is not a HisabFlow backup.
 */
export async function readBackupFile(file: File): Promise<BackupFile> {
  if(file.size > 256*1024*1024) throw Error('BACKUP_LIMIT');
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
  const fail = () => {throw Error('INVALID');};
  if (parsed.bookId != null && typeof parsed.bookId !== 'string') fail();
  if (Number(parsed.version)>4 || (Number(parsed.version)>=4 && !parsed.bookId)) fail();
  const ids = (key:string, required=false) => {
    const set = new Set<number>();
    if ((required || key in d) && !Array.isArray(d[key])) fail();
    for (const row of arr(d[key])) {
      if (!isObj(row) || typeof row.id!=='number' || !Number.isSafeInteger(row.id) || row.id<=0 || set.has(row.id)) throw Error('INVALID');
      set.add(row.id);
    }
    return set;
  };
  const accounts = ids('accounts',true), categories = ids('categories',true), entries = ids('transactions',true);
  for(const key of ['debts','budgets','recurring','receipts','bills','committees','trash']) ids(key,Number(parsed.version)>=4);
  const data = d as unknown as BackupData;
  const text = (v:unknown) => typeof v==='string' && v.trim().length>0;
  const positive = (v:number) => Number.isFinite(v) && v>0 && v<=Number.MAX_SAFE_INTEGER/100;
  const named = [...data.accounts,...data.categories,...data.bills??[],...data.committees??[]];
  if (named.some(r=>!text(r.name)) || data.accounts.some(a=>!Number.isFinite(a.openingBalance)||!text(a.type))) fail();
  for(const c of data.categories) if(!['income','expense'].includes(c.type) || (c.parentId!=null && (!categories.has(c.parentId)||c.parentId===c.id))) fail();
  const validTx = (t:Transaction) => t && text(t.title) && positive(t.amount) && validDate(t.date) && ['income','expense','transfer'].includes(t.type)
    && (t.description==null || typeof t.description==='string') && (t.time==null || typeof t.time==='string');
  for (const t of data.transactions) if (!validTx(t) || !accounts.has(t.accountId) || (t.categoryId!=null&&!categories.has(t.categoryId))
    || (t.type==='transfer' && (!accounts.has(t.toAccountId!)||t.toAccountId===t.accountId))) fail();
  for(const r of data.receipts??[]) if(!entries.has(r.id)||!text(r.data)) fail();
  for(const r of data.trash??[]) if(!validTx(r.tx)||r.id!==r.tx.id||!Number.isFinite(r.deletedAt)) fail();
  for(const r of data.debts??[]) if(!text(r.personName)||!positive(r.amount)||!validDate(r.date)||!Number.isFinite(r.paidAmount)||r.paidAmount<0||
    !['lent','borrowed'].includes(r.type)|| (r.payments!=null && (!Array.isArray(r.payments)||r.payments.some(p=>!positive(p.amount)||!validDate(p.date))))) fail();
  for(const r of [...data.budgets??[],...data.recurring??[]]) if(!positive(r.amount) || (r.categoryId!=null&&!categories.has(r.categoryId))) fail();
  for(const r of [...data.bills??[],...data.committees??[],...data.recurring??[]]) if(r.accountId!=null&&!accounts.has(r.accountId)) fail();
  const day = (n:number)=> Number.isInteger(n)&&n>=1&&n<=31;
  for(const r of data.bills??[]) if(!day(r.dueDay) || !(r.amount===0 || positive(r.amount)) || (r.categoryId!=null&&!categories.has(r.categoryId))) fail();
  for(const r of data.recurring??[]) if(!day(r.dayOfMonth)||!text(r.title)||!accounts.has(r.accountId)||!categories.has(r.categoryId)) fail();
  for(const r of data.committees??[]) if(!positive(r.monthlyAmount)||!Number.isInteger(r.members)||r.members<1||!validDate(r.startMonth+'-01')||
    !Array.isArray(r.paidMonths)||r.paidMonths.some(m=>!validDate(m+'-01'))) fail();
  if (d.settings!=null && (!Array.isArray(d.settings)||d.settings.length>1||d.settings.some(s=>!isObj(s)))) fail();
  const settings = data.settings?.[0] as {financePlans?:unknown[]; noSpend?:unknown[]} | undefined;
  if (settings?.financePlans != null && (!Array.isArray(settings.financePlans) || settings.financePlans.some(p =>
    !isObj(p) || !['goals','events','subscriptions'].includes(String(p.kind)) || !text(p.id) || !text(p.name) ||
    typeof p.amount !== 'number' || !positive(p.amount) || typeof p.saved !== 'number' || !Number.isFinite(p.saved) ||
    !validDate(p.start) || !validDate(p.end) || typeof p.yearly!=='boolean'))) fail();
  if (settings?.noSpend != null && (!Array.isArray(settings.noSpend) || settings.noSpend.some(v=>!validDate(v)))) fail();
  const txs=arr(d.transactions), cats=arr(d.categories), accs=arr(d.accounts);
  return {
    bookId: typeof parsed.bookId==='string'?parsed.bookId:undefined,
    bookName: typeof parsed.bookName==='string'?parsed.bookName:undefined,
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
    data: {
      trash: data.trash ?? [],
      settings: arr(d.settings).slice(0,1) as AppSettings[],
      transactions: txs as Transaction[],
      categories: cats as Category[],
      accounts: accs as Account[],
      budgets: arr(d.budgets) as Budget[],
      debts: arr(d.debts) as DebtRecord[],
      recurring: arr(d.recurring) as RecurringRule[],
      receipts: arr(d.receipts) as ReceiptRecord[],
      bills: data.bills??[],
      committees: data.committees??[],
    },
  };
}

/** Replace all data with a validated backup (one atomic DB transaction). Settings/PIN are kept. */
export async function restoreFullJsonBackup(backup: BackupFile, confirmedTargetId?: string): Promise<{ imported: number }> {
  if (backup.bookId && backup.bookId!==backupBook.id && confirmedTargetId!==backupBook.id) throw Error('BOOK');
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
      if (local?.id != null) {
        const patch: Partial<AppSettings> & {financePlans?: unknown[]} = {
          financePlans: extras?.financePlans ?? [], noSpend: extras?.noSpend ?? [],
        };
        await db.settings.update(local.id,patch);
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

      if(d.trash?.length) await db.trash.bulkAdd(d.trash);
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
