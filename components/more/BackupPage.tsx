'use client';

import { DateField } from '@/components/ui/DateField';
import React, { useRef, useState } from 'react';
import { DatabaseBackup, FileDown, LockKeyhole, FileSpreadsheet, FileText, FileUp, History, Share2, ShieldCheck } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { addDays, displayDate, localDate } from '@/lib/date';
import type { DateRange } from '@/lib/excel';
import { useT } from '@/lib/i18n';
import { agoLabel, canShareFiles, isBackupStale, runExcel, runImport, runRestore, takeBackup } from './backup-actions';
import { StorageStatus } from './StorageStatus';
import { backupText } from './backup-text';
import { lockText } from './lock-text';
import { backupBook } from '@/lib/excel';
import { Btn, Card, PageHeader, SectionTitle, Toggle, mutedCls, smallCls, updateSettings } from './ui';

type PeriodPreset = 'today' | 'week' | 'month' | 'year' | 'all' | '3d' | '4d' | '1m' | '1y' | 'custom';

export function BackupPage({ data, onBack }: { data: AppData; onBack: () => void }) {
  const t = useT();
  const s = data.settings;
  const [busy, setBusy] = useState(false);
  const [preset, setPreset] = useState<PeriodPreset>('all');
  const [today] = useState(() => localDate());
  const [customFrom, setCustomFrom] = useState(() => addDays(localDate(), -29));
  const [customTo, setCustomTo] = useState(() => localDate());
  const importRef = useRef<HTMLInputElement>(null);
  const restoreRef = useRef<HTMLInputElement>(null);
  const shareable = canShareFiles();
  const since = s.entriesSinceBackup ?? 0;
  const stale = isBackupStale(s);

  // [Antigravity] Shared date range for Custom Export (PDF / Excel / CSV) and Custom Import
  const activeRange: DateRange | undefined = (() => {
    if (preset === 'all') return undefined;
    if (preset === 'today') return {from:today,to:today};
    if (preset === 'week') return {from:addDays(today,-6),to:today};
    if (preset === 'month') return {from:today.slice(0,7)+'-01',to:today};
    if (preset === 'year') return {from:today.slice(0,4)+'-01-01',to:today};
    if (preset === '3d') return { from: addDays(today, -2), to: today };
    if (preset === '4d') return { from: addDays(today, -3), to: today };
    if (preset === '1m') return { from: addDays(today, -29), to: today };
    if (preset === '1y') return { from: addDays(today, -364), to: today };
    const from = customFrom <= customTo ? customFrom : customTo;
    const to = customFrom <= customTo ? customTo : customFrom;
    return { from, to };
  })();

  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    document.documentElement.setAttribute('data-backup-busy','1');
    setBusy(true);
    try {
      await fn();
    } finally {
      document.documentElement.removeAttribute('data-backup-busy');
      setBusy(false);
    }
  };

  const onFile = (fn: (f: File) => Promise<void>) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void run(() => fn(f));
  };

  return (
    <div>
      <PageHeader title={t('more.backupTitle')} subtitle={backupBook.name} onBack={onBack} />
      <StorageStatus />

      <Card className="p-4">
        <div className="flex items-center gap-3">
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${stale ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'}`}>
            <ShieldCheck className="h-6 w-6" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{agoLabel(s.lastBackupAt)}</div>
            <div className={`${smallCls} ${mutedCls}`}>{since > 0 ? t('more.newSinceBackup', { n: since }) : t('more.backupWhy')}</div>
          </div>
        </div>
        <Btn className="mt-4 w-full" disabled={busy} onClick={() => run(() => takeBackup(s))}>
          {shareable ? <Share2 className="h-5 w-5" strokeWidth={1.75} /> : <DatabaseBackup className="h-5 w-5" strokeWidth={1.75} />}
          {shareable ? t('more.backupShare') : t('more.backupDownload')}
        </Btn>
        {shareable && (
          <Btn variant="ghost" className="mt-1 w-full" disabled={busy} onClick={() => run(() => takeBackup(s, 'download'))}>
            <FileDown className="h-5 w-5" strokeWidth={1.75} /> {t('more.backupDownload')}
          </Btn>
        )}
        <p className={`mt-2 ${smallCls} ${mutedCls}`}>{backupText('private')}</p>
        <Btn variant="ghost" className="mt-1 w-full" disabled={busy} onClick={() => run(() => takeBackup(s, 'auto', true))}>
          <LockKeyhole className="h-5 w-5" strokeWidth={1.75} /> {lockText('lockedBackup')}
        </Btn>
        <p className={`${smallCls} ${mutedCls} text-center`}>{lockText('lockedSub')}</p>
      </Card>

      <SectionTitle>{t('more.reports')}</SectionTitle>
      <p className={smallCls}>{backupText('report')}</p>
      <Card className="mb-3 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-300">{t('more.exportPeriod')}</span>
          {activeRange && (
            <span className={`${smallCls} ${mutedCls} tabular-nums`}>{displayDate(activeRange.from ?? '')} → {displayDate(activeRange.to ?? '')}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', t('more.pAll')],
              ['today', t('common.today')],
              ['week', t('more.lastSeven')],
              ['month', t('more.currentMonth')],
              ['year', t('more.currentYear')],
              ['3d', t('more.p3d')],
              ['4d', t('more.p4d')],
              ['1m', t('more.p1m')],
              ['1y', t('more.p1y')],
              ['custom', t('more.pCustom')],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={`h-8 rounded-full px-3 text-[12px] font-semibold transition-colors duration-100 ${
                preset === id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-700 active:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <label className="block">
              <span className={`mb-1 block ${smallCls} ${mutedCls}`}>{t('more.pFrom')}</span>
              <DateField
                value={customFrom}
                onChange={(e) => e.target.value && setCustomFrom(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-[14px] dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block">
              <span className={`mb-1 block ${smallCls} ${mutedCls}`}>{t('more.pTo')}</span>
              <DateField
                value={customTo}
                onChange={(e) => e.target.value && setCustomTo(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-[14px] dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>
        )}
      </Card>
      <Card className="divide-y divide-slate-100 dark:divide-slate-800">
        <ActionRow icon={<FileText className="h-5 w-5" strokeWidth={1.75} />} title={t('more.pdfReport')} sub={t('more.pdfReportSub')} disabled={busy} onClick={() => run(() => runExcel(s, 'pdf', activeRange))} />
        <ActionRow icon={<FileSpreadsheet className="h-5 w-5" strokeWidth={1.75} />} title={t('more.excelReport')} sub={t('more.excelReportSub2')} disabled={busy} onClick={() => run(() => runExcel(s, 'xlsx', activeRange))} />
        <ActionRow icon={<FileDown className="h-5 w-5" strokeWidth={1.75} />} title={t('more.csvExport')} sub={t('more.csvExportSub')} disabled={busy} onClick={() => run(() => runExcel(s, 'csv', activeRange))} />
        <ActionRow icon={<FileUp className="h-5 w-5" strokeWidth={1.75} />} title={t('more.importSheet')} sub={activeRange ? t('more.importOnly', { from: displayDate(activeRange.from ?? ''), to: displayDate(activeRange.to ?? '') }) : t('more.importSheetSub')} disabled={busy} onClick={() => importRef.current?.click()} />
      </Card>

      <SectionTitle>{t('more.restoreSection')}</SectionTitle>
      <Card>
        <ActionRow icon={<History className="h-5 w-5" strokeWidth={1.75} />} title={t('more.restore')} sub={t('more.restoreSub')} disabled={busy} onClick={() => restoreRef.current?.click()} />
      </Card>

      <Card className="mt-3 px-4">
        <Toggle checked={s.backupReminders !== false} onChange={(v) => void updateSettings(s, { backupReminders: v })} label={t('more.backupReminders')} description={t('more.backupRemindersSub')} />
      </Card>

      <input ref={importRef} type="file" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="hidden" onChange={onFile((f) => runImport(f, activeRange))} />
      <input ref={restoreRef} type="file" accept=".json,application/json" className="hidden" onChange={onFile(runRestore)} />
    </div>
  );
}

export function ActionRow({
  icon,
  title,
  sub,
  onClick,
  disabled,
  trailing,
  danger,
}: {
  icon: React.ReactNode;
  title: string;
  sub?: string;
  onClick: () => void;
  disabled?: boolean;
  trailing?: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-start hover:bg-slate-50 disabled:opacity-60 dark:hover:bg-slate-800/50">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${danger ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-medium ${danger ? 'text-red-700 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'}`}>{title}</span>
        {sub && <span className={`block ${smallCls} ${mutedCls}`}>{sub}</span>}
      </span>
      {trailing}
    </button>
  );
}
