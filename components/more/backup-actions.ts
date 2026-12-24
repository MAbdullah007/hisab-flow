// Backup / export / restore / reset flows (UI-C). Reuses lib/excel.ts (core agent) and keeps its
// confirm + safety-backup-before-restore behaviour. Every flow catches errors and toasts.

import { displayDate, localDate } from '@/lib/date';
import { backupText } from './backup-text';
import { backupBook } from '@/lib/excel';
import { db } from '@/lib/db';
import {
  buildFullJsonBackup,
  downloadBlob,
  exportFullJsonBackup,
  exportPrintReport,
  exportToCSV,
  exportToExcel,
  importFromSpreadsheet,
  readBackupFile,
  restoreFullJsonBackup,
  type DateRange,
} from '@/lib/excel';
import { translate } from '@/lib/i18n';
import type { AppSettings } from '@/lib/types';
import { confirmSheet, passwordSheet } from '@/lib/ui/confirm';
import { lockText } from './lock-text';
import { clearLocalState } from '@/lib/ui/snapshot';
import { toast, toastError } from '@/lib/ui/toast';

const tr = (k: string, v?: Record<string, string | number>) => translate(k, v);

function confirmedFile() {
  return confirmSheet({title:backupBook.name,message:backupText('check')+' '+backupText('private'),confirmLabel:backupText('saved'),cancelLabel:tr('common.cancel')});
}

async function markBackedUp(settings: AppSettings) {
  try {
    const id = settings.id ?? (await db.settings.toCollection().first())?.id;
    if (id != null) await db.settings.update(id, { lastBackupAt: Date.now(), entriesSinceBackup: 0 });
  } catch (err) {
    console.warn('[HisabFlow] could not store backup time', err);
  }
}

export function canShareFiles(): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false;
    const probe = new File(['{}'], 'x.json', { type: 'application/json' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/** JSON backup: Web Share (WhatsApp / Drive / Gmail) when possible, else download. Returns true on success.
 *  `locked` asks for a password and saves an encrypted file instead (never falls back to a plain file). */
export async function takeBackup(settings: AppSettings, mode: 'auto' | 'download' = 'auto', locked = false): Promise<boolean> {
  try {
    let password: string | null = null;
    if (locked) {
      const { MIN_PASSWORD } = await import('@/lib/backup-lock');
      password = await passwordSheet({
        title: lockText('lockedBackup'), message: lockText('noRecovery'), confirmLabel: tr('common.save'),
        password: { label: lockText('newPassword'), repeatLabel: lockText('repeatPassword'), minLength: MIN_PASSWORD },
      });
      if (!password) return false;
    }
    const built = await buildFullJsonBackup();
    let { blob, filename } = built;
    if (password) {
      const { lockBackup } = await import('@/lib/backup-lock');
      blob = await lockBackup(blob, password);
      filename = filename.replace(/^hisabflow-backup/, 'hisabflow-backup-locked');
    }
    if (mode === 'auto' && canShareFiles()) {
      const file = new File([blob], filename, { type: 'application/json' });
      try {
        await navigator.share({ files: [file], title: 'HisabFlow backup' });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return false; // user closed the share sheet
        downloadBlob(blob, filename);
      }
    } else {
      downloadBlob(blob, filename);
    }
    if (!await confirmedFile()) return false;
    await markBackedUp(settings);
    toast(tr('more.backupDone'), { kind: 'success' });
    return true;
  } catch (err) {
    console.warn('[HisabFlow] backup failed', err);
    toastError(err instanceof Error && err.message==='BACKUP_LIMIT' ? backupText('tooBig') : tr('more.backupFailed'));
    return false;
  }
}

export async function runExcel(settings: AppSettings, kind: 'xlsx' | 'csv' | 'pdf', range?: DateRange): Promise<void> {
  try {
    if (kind === 'xlsx') await exportToExcel(settings.currency || 'Rs', range);
    else if (kind === 'csv') await exportToCSV(range, settings.currency || 'Rs');
    else await exportPrintReport(settings.currency || 'Rs', range);
    toast(tr('more.exportDone'), { kind: 'success' });
  } catch (err) {
    console.warn('[HisabFlow] export failed', err);
    toastError(tr('more.exportFailed'));
  }
}

export async function runImport(file: File, range?: DateRange): Promise<void> {
  try {
    const p = await importFromSpreadsheet(file,range,true);
    const dates = p.dates ?? [];
    const message = [
      backupText('rows')+'  '+p.imported+' / '+p.skipped,
      dates.length ? [displayDate(dates[0]), ...(dates.length>1 ? [displayDate(dates[dates.length-1])] : [])].join(' – ') : '',
      backupText('totals')+'  '+(p.income ?? 0).toFixed(2)+' / '+(p.expense ?? 0).toFixed(2),
      p.invalid?.length ? backupText('invalid')+' '+p.invalid.slice(0,6).join(', ')+' (12-Dec-2026, 14:30)' : '',
    ].filter(Boolean).join('\n');
    if (!await confirmSheet({title:backupText('preview'),message,confirmLabel:p.imported ? tr('more.importSheet') : 'OK',cancelLabel:tr('common.cancel')}) || !p.imported) return;
    const res = await importFromSpreadsheet(file, range);
    if (!res.imported) {toastError(tr('more.importFailed')+' · '+tr('more.importDone',{n:0,skipped:res.skipped}));return;}
    toast(tr('more.importDone', { n: res.imported, skipped: res.skipped }), { kind: 'success', duration: 4500 });
  } catch (err) {
    console.warn('[HisabFlow] import failed', err);
    toastError(err instanceof Error && err.message==='LIMIT' ? backupText('limit') : tr('more.importFailed'));
  }
}

export async function runRestore(file: File): Promise<void> {
  let backup;
  try {
    const { isLockedBackup, unlockBackup } = await import('@/lib/backup-lock');
    if (await isLockedBackup(file)) {
      for (;;) {
        const password = await passwordSheet({
          title: lockText('enterPassword'), confirmLabel: lockText('open'),
          password: { label: lockText('passwordLabel'), minLength: 1 },
        });
        if (!password) return;
        try {
          file = await unlockBackup(file, password);
          break;
        } catch (err) {
          if (err instanceof Error && err.message === 'BACKUP_LIMIT') throw err;
          toastError(lockText('wrongPassword'));
        }
      }
    }
    backup = await readBackupFile(file);
  } catch (err) {
    toastError(err instanceof Error && err.message==='BACKUP_LIMIT' ? backupText('tooBig') : tr('more.restoreBadFile'));
    return;
  }
  const mismatch = !!backup.bookId && backup.bookId !== backupBook.id;
  if (mismatch && !await confirmSheet({
    title:backupText('mismatch'),
    message:(backup.bookName || backup.bookId) + ' → ' + backupBook.name + '\n' + backupText('typeName') + ' · ' + backupBook.name,
    typeToConfirm:backupBook.name,
    confirmLabel:tr('more.restore'), cancelLabel:tr('common.cancel'), tone:'danger',
  })) return;
  const d = backup.data;
  let when = '';
  try {
    when = backup.exportedAt ? displayDate(localDate(new Date(backup.exportedAt))) + ' ' + new Date(backup.exportedAt).toLocaleTimeString() : '';
  } catch {
    when = backup.exportedAt;
  }
  const ok = await confirmSheet({
    title: tr('more.restoreConfirmTitle')+' · '+backupBook.name,
    message: (backup.bookId?'':backupText('old')+' ') + backupText('policy')+' '+tr('more.restoreConfirmBody', {
      entries: d.transactions.length,
      accounts: d.accounts.length,
      cats: d.categories.length,
      when: when || '—',
    }).replace(/\b1 entries\b/g,'1 entry').replace(/\b1 accounts\b/g,'1 account').replace(/\b1 categories\b/g,'1 category'),
    confirmLabel: tr('more.restore'),
    cancelLabel: tr('common.cancel'),
    tone: 'danger',
  });
  if (!ok) return;
  try {
    await exportFullJsonBackup('hisabflow-safety-before-restore');
    if (!await confirmedFile()) return;
  } catch (err) {
    toastError(err instanceof Error && err.message==='BACKUP_LIMIT' ? backupText('tooBig') : tr('more.safetyFailed'));
    return;
  }
  try {
    const res = await restoreFullJsonBackup(backup, mismatch ? backupBook.id : undefined);
    toast(tr('more.restoreDone', { n: res.imported }), { kind: 'success', duration: 5000 });
  } catch (err) {
    console.warn('[HisabFlow] restore failed', err);
    toastError(tr('more.restoreFailed'));
  }
}

/** Recount daily/monthly/account totals from the entries. Entries themselves are never written. */
export async function checkTotals(): Promise<void> {
  try {
    const { rebuild, revision, revisionKey } = await import('@/lib/summaries');
    const snap = async () => JSON.stringify((await db.summaries.toArray()).filter(r => r.key !== revisionKey)
      .map(r => [r.key, r.balance, r.income, r.expense]).filter(r => r[1] || r[2] || r[3]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
    let same = false;
    await db.transaction('rw', db.transactions, db.summaries, async (tx) => {
      const before = await snap();
      await rebuild(tx);
      same = before === await snap();
      await db.summaries.put(revision());
    });
    toast(lockText(same ? 'totalsOk' : 'totalsFixed'), { kind: 'success' });
  } catch (err) {
    console.warn('[HisabFlow] totals check failed', err);
    toastError(lockText('totalsFailed'));
  }
}

/** Reset app: type-to-confirm, safety backup, wipe every table + local state, reload. */
export async function resetApp(): Promise<void> {
  const word = tr('more.resetWord');
  const ok = await confirmSheet({
    title: backupText('reset')+' · '+backupBook.name,
    message: tr('more.resetConfirmBody', { word }),
    confirmLabel: tr('more.resetApp'),
    cancelLabel: tr('common.cancel'),
    tone: 'danger',
    typeToConfirm: word,
  });
  if (!ok) return;
  try {
    await exportFullJsonBackup('hisabflow-before-reset');
    if (!await confirmedFile()) return;
  } catch (err) {
    toastError(err instanceof Error && err.message==='BACKUP_LIMIT' ? backupText('tooBig') : tr('more.safetyFailed'));
    return;
  }
  try {
    await db.transaction('rw', db.tables, async () => {
      await Promise.all(db.tables.map((tb) => tb.clear()));
    });
    clearLocalState();
    toast(tr('more.resetDone'), { kind: 'success' });
    window.setTimeout(() => window.location.reload(), 600);
  } catch (err) {
    console.warn('[HisabFlow] reset failed', err);
    toastError(tr('more.resetFailed'));
  }
}

/** "3 din pehle" style label. */
export function agoLabel(ts: number | undefined): string {
  if (!ts) return tr('more.neverBackedUp');
  const days = Math.floor((Date.now() - ts) / 86_400_000);
  if (days <= 0) return tr('more.backupToday');
  if (days === 1) return tr('more.backupYesterday');
  return tr('more.backupDaysAgo', { n: days });
}

/** Backup due: never taken, older than 14 days, or 50+ new entries. */
export function isBackupStale(settings: AppSettings): boolean {
  const since = settings.entriesSinceBackup ?? 0;
  return !settings.lastBackupAt || Date.now() - settings.lastBackupAt > 14 * 86_400_000 || since >= 50;
}
