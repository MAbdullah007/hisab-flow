// Actions behind Home smart cards: mark a bill paid, dismiss a card for today,
// share a backup (Web Share with download fallback), share a month-summary image.

import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { displayDate, localDate, localMonth, localTime } from '@/lib/date';
import { formatMoney, type NumberFormat } from '@/lib/format';
import { translate } from '@/lib/i18n';
import type { Bill, Transaction } from '@/lib/types';
import { showUndo, toast, toastError } from '@/lib/ui/toast';

export async function dismissCard(data: AppData, cardId: string): Promise<void> {
  const s = data.settings;
  if (s.id == null) return;
  const today = localDate();
  // keep only today's entries so the map never grows
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(s.dismissedCards ?? {})) if (v === today) next[k] = v;
  next[cardId] = today;
  try {
    await db.settings.update(s.id, { dismissedCards: next });
  } catch {
    toastError(translate('common.saveFailed'));
  }
}

export async function markBillPaid(data: AppData, bill: Bill): Promise<void> {
  if (bill.id == null) return;
  const billId = bill.id;
  const month = localMonth();
  const categoryId =
    bill.categoryId ??
    data.categories.find((c) => c.type === 'expense' && /bill|utilit/i.test(c.name))?.id ??
    data.categories.find((c) => c.type === 'expense')?.id;
  const accountId = bill.accountId ?? data.accounts[0]?.id;
  if (accountId == null) {
    toastError(translate('home.noAccount'));
    return;
  }
  const tx: Transaction = {
    type: 'expense',
    amount: bill.amount || 0,
    title: bill.name,
    description: bill.company && bill.company !== bill.name ? bill.company : '',
    categoryId,
    accountId,
    date: localDate(),
    time: localTime(),
    createdAt: Date.now(),
  };
  const prevPaid = bill.lastPaidMonth;
  try {
    let txId = 0;
    await db.transaction('rw', db.transactions, db.bills, async () => {
      txId = await db.transactions.add(tx);
      await db.bills.update(billId, { lastPaidMonth: month });
    });
    const fmt: NumberFormat = data.settings.numberFormat === 'intl' ? 'intl' : 'pk';
    showUndo(
      translate('home.billPaidToast', { name: bill.name, amount: formatMoney(tx.amount, data.settings.currency, false, fmt) }),
      async () => {
        await db.transaction('rw', db.transactions, db.bills, async () => {
          await db.transactions.delete(txId);
          await db.bills.update(billId, { lastPaidMonth: prevPaid });
        });
      },
      { label: translate('common.undo') }
    );
  } catch (err) {
    console.warn('[HisabFlow] mark bill paid failed', err);
    toastError(translate('common.saveFailed'));
  }
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Share via the system sheet when files can be shared, else download. Returns false if the user cancelled. */
async function shareOrDownload(blob: Blob, name: string, title: string): Promise<boolean> {
  try {
    if (typeof File !== 'undefined' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      const file = new File([blob], name, { type: blob.type });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title });
        return true;
      }
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') return false;
    // fall through to download
  }
  downloadBlob(blob, name);
  return true;
}

export async function shareBackup(data: AppData): Promise<void> {
  try {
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
    // Same shape as lib/excel.ts exportFullJsonBackup (version 2) + v3 tables.
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      data: { transactions, categories, accounts, budgets, debts, recurring, settings, receipts, bills, committees },
    };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const done = await shareOrDownload(blob, `hisabflow-backup-${displayDate(localDate())}.json`, 'HisabFlow backup');
    if (!done) return;
    if (data.settings.id != null) {
      await db.settings.update(data.settings.id, { lastBackupAt: Date.now(), entriesSinceBackup: 0 });
    }
    toast(translate('home.backupDone'), { kind: 'success' });
  } catch (err) {
    console.warn('[HisabFlow] backup failed', err);
    toastError(translate('home.backupFailed'));
  }
}

/** Draws a simple month-summary card on a canvas and shares it as a PNG. */
export async function shareSummaryImage(opts: {
  monthTitle: string;
  lines: { label: string; value: string; strong?: boolean }[];
  footer: string;
  rtl: boolean;
  fileName: string;
}): Promise<void> {
  try {
    const W = 720;
    const H = 900;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#059669');
    grad.addColorStop(1, '#0f766e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    const font = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Arabic", sans-serif';
    ctx.direction = opts.rtl ? 'rtl' : 'ltr';
    ctx.textAlign = opts.rtl ? 'right' : 'left';
    const x = opts.rtl ? W - 64 : 64;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `600 30px ${font}`;
    ctx.fillText('HisabFlow', x, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 52px ${font}`;
    ctx.fillText(opts.monthTitle, x, 176);
    let y = 290;
    for (const line of opts.lines) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = `500 28px ${font}`;
      ctx.fillText(line.label, x, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = `${line.strong ? 800 : 700} ${line.strong ? 56 : 44}px ${font}`;
      ctx.fillText(line.value, x, y + (line.strong ? 64 : 54));
      y += line.strong ? 140 : 120;
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `500 24px ${font}`;
    ctx.fillText(opts.footer, x, H - 64);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) throw new Error('no blob');
    await shareOrDownload(blob, opts.fileName, opts.monthTitle);
  } catch (err) {
    console.warn('[HisabFlow] summary image failed', err);
    toastError(translate('home.shareFailed'));
  }
}
