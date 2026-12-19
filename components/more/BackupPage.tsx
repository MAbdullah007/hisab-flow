'use client';

import React, { useRef, useState } from 'react';
import { DatabaseBackup, FileDown, FileSpreadsheet, FileUp, History, Share2, ShieldCheck } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { useT } from '@/lib/i18n';
import { agoLabel, canShareFiles, isBackupStale, runExcel, runImport, runRestore, takeBackup } from './backup-actions';
import { Btn, Card, PageHeader, SectionTitle, Toggle, mutedCls, smallCls, updateSettings } from './ui';

export function BackupPage({ data, onBack }: { data: AppData; onBack: () => void }) {
  const t = useT();
  const s = data.settings;
  const [busy, setBusy] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const restoreRef = useRef<HTMLInputElement>(null);
  const shareable = canShareFiles();
  const since = s.entriesSinceBackup ?? 0;
  const stale = isBackupStale(s);

  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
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
      <PageHeader title={t('more.backupTitle')} subtitle={t('more.backupSub')} onBack={onBack} />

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
        <p className={`mt-2 ${smallCls} ${mutedCls}`}>{t('more.backupTip')}</p>
      </Card>

      <SectionTitle>{t('more.reports')}</SectionTitle>
      <Card className="divide-y divide-slate-100 dark:divide-slate-800">
        <ActionRow icon={<FileSpreadsheet className="h-5 w-5" strokeWidth={1.75} />} title={t('more.excelReport')} sub={t('more.excelReportSub')} disabled={busy} onClick={() => run(() => runExcel(s, 'xlsx'))} />
        <ActionRow icon={<FileDown className="h-5 w-5" strokeWidth={1.75} />} title={t('more.csvExport')} sub={t('more.csvExportSub')} disabled={busy} onClick={() => run(() => runExcel(s, 'csv'))} />
        <ActionRow icon={<FileUp className="h-5 w-5" strokeWidth={1.75} />} title={t('more.importSheet')} sub={t('more.importSheetSub')} disabled={busy} onClick={() => importRef.current?.click()} />
      </Card>

      <SectionTitle>{t('more.restoreSection')}</SectionTitle>
      <Card>
        <ActionRow icon={<History className="h-5 w-5" strokeWidth={1.75} />} title={t('more.restore')} sub={t('more.restoreSub')} disabled={busy} onClick={() => restoreRef.current?.click()} />
      </Card>

      <Card className="mt-3 px-4">
        <Toggle checked={s.backupReminders !== false} onChange={(v) => void updateSettings(s, { backupReminders: v })} label={t('more.backupReminders')} description={t('more.backupRemindersSub')} />
      </Card>

      <input ref={importRef} type="file" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="hidden" onChange={onFile(runImport)} />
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
