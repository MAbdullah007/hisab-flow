'use client';
import { showTipsAgain } from '@/components/ui/Tip';
import { useLang } from '@/lib/i18n';

// More hub (UI-C): grid of tiles, each with a live number + one-line subtitle, and the sub-pages.
// Tools in use come first; Bills / Committee / Regular payments with nothing set up fold into "More tools".
// Language lives in Settings and behind the Home globe (not repeated here).
// Contract: export function MoreView(p: { data: AppData; initialPage?: MorePage }); export type MorePage.

import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  DatabaseBackup,
  HandCoins,
  Landmark,
  LifeBuoy,
  QrCode,
  Receipt,
  Settings,
  Target,
  Users,
  ScanText,
} from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { localMonth } from '@/lib/date';
import { useT } from '@/lib/i18n';
import { useBackHandler } from '@/lib/ui/use-back';
import { useShell } from '@/components/shell/shell-context';
import { ScanPage } from './ScanPage';
import { lockText } from './lock-text';
import { FinancePage } from './FinancePage';
import { AccountsPage, netWorth } from './AccountsPage';
import { BackupPage } from './BackupPage';
import { BillsPage, billStatus } from './BillsPage';
import { BudgetsPage } from './BudgetsPage';
import { CommitteePage, committeeInfo } from './CommitteePage';
import { RegularPage } from './RegularPage';
import { UdhaarPage, udhaarTotals } from './UdhaarPage';
import { agoLabel, isBackupStale } from './backup-actions';
import { money, mutedCls, smallCls } from './ui';
import dynamic from 'next/dynamic';
const HelpPage = dynamic(() => import('@/components/help/HelpPage').then(m=>m.HelpPage), {loading:()=> <div role="status" className="h-24 rounded-2xl bg-slate-100 dark:bg-slate-800"/>});
import { SettingsPage, type SettingsFocus } from '@/components/settings/SettingsPage';

export type MorePage = 'scan' | 'planning' | 'hub' | 'budgets' | 'accounts' | 'udhaar' | 'bills' | 'committee' | 'regular' | 'backup' | 'settings' | 'help';

interface Tile {
  id: Exclude<MorePage, 'hub'>;
  icon: React.ReactNode;
  title: string;
  value: string;
  sub: string;
  tone?: 'alert' | 'good';
  /** false = nothing set up yet (folded under "More tools") */
  used: boolean;
}

export function MoreView({ data, initialPage = 'hub' }: { data: AppData; initialPage?: MorePage }) {
  const t = useT();
  const language = useLang();
  const shell = useShell();
  const [page, setPage] = useState<MorePage>(initialPage);
  const [helpFocus, setHelpFocus] = useState<'share' | undefined>(undefined);
  const [toolsOpen, setToolsOpen] = useState(true);
  // A page opened from Help ("Try it now") goes back to Help, with its search kept.
  const [fromHelp, setFromHelp] = useState(false);
  const [helpResume, setHelpResume] = useState(false);
  const [settingsFocus, setSettingsFocus] = useState<SettingsFocus | undefined>(undefined);
  // follow the shell when it deep-links into a page (smart cards), without an effect
  const [lastInitial, setLastInitial] = useState(initialPage);
  if (initialPage !== lastInitial) {
    setLastInitial(initialPage);
    setPage(initialPage);
  }

  const go = (p: MorePage) => {
    setPage(p);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  };
  const openFromHelp = (p: MorePage, focus?: SettingsFocus) => {
    setFromHelp(true);
    setSettingsFocus(focus);
    go(p);
  };
  const back = () => {
    setHelpFocus(undefined);
    setSettingsFocus(undefined);
    if (fromHelp && page !== 'help') {
      setFromHelp(false);
      setHelpResume(true);
      go('help');
      return;
    }
    setFromHelp(false);
    setHelpResume(false);
    if (initialPage === 'budgets') shell.goTab('home');
    else go('hub');
  };
  // Phone back button: a sub-page goes back to the hub first (the shell then takes Home).
  useBackHandler(page !== 'hub', back);

  const tiles = useMemo<Tile[]>(() => {
    const s = data.settings;
    const month = localMonth();
    const m = (n: number) => money(s, n, { compact: true });

    const ud = udhaarTotals(data.debts);
    const activeBills = data.bills.filter((b) => b.active !== false);
    const st = activeBills.map((b) => billStatus(b, month));
    const overdue = st.filter((x) => x.kind === 'overdue').length;
    const due = st.filter((x) => x.kind !== 'paid').length;

    const comms = data.committees.filter((c) => c.active !== false);
    const commDue = comms.filter((c) => committeeInfo(c, month).dueThisMonth).length;
    const nextTurn = comms
      .map((c) => committeeInfo(c, month).payoutIn)
      .filter((n): n is number => n != null && n >= 0)
      .sort((a, b) => a - b)[0];

    const autoCount = data.recurring.filter((r) => r.autoAdd === true).length;
    const since = s.entriesSinceBackup ?? 0;
    const backupStale = data.transactions.length > 0 && isBackupStale(s);

    return [
      {
        id: 'scan', icon: <ScanText className="h-5 w-5" strokeWidth={1.75} />, title: t('more.scanTitle'),
        value: t('more.reviewDraft'), sub: lockText('scanTile'), used: true,
      },
      {
        id: 'planning', icon: <Target className="h-5 w-5" strokeWidth={1.75} />, title: t('more.planning'),
        value: t('more.goals'), sub: t('more.events') + ' · ' + t('more.subscriptions'), used: true,
      },
      {
        id: 'accounts',
        icon: <Landmark className="h-5 w-5" strokeWidth={1.75} />,
        title: t('more.accountsTitle'),
        value: m(netWorth(data)),
        sub: t('more.accountsTileSub', { n: data.accounts.length }),
        used: true,
      },
      {
        id: 'udhaar',
        icon: <HandCoins className="h-5 w-5" strokeWidth={1.75} />,
        title: t('more.udhaarTitle'),
        value: !data.debts.length ? t('more.udhaarEmptyTitle') : ud.lena || ud.dena ? `${t('more.lena')} ${m(ud.lena)}` : t('more.barabar'),
        sub: ud.dena ? `${t('more.dena')} ${m(ud.dena)}` : t('more.udhaarTileSub'),
        tone: ud.lena ? 'good' : undefined,
        used: data.debts.length > 0,
      },
      {
        id: 'bills',
        icon: <Receipt className="h-5 w-5" strokeWidth={1.75} />,
        title: t('more.billsTitle'),
        value: activeBills.length ? (due ? t('more.nDue', { n: due }) : t('more.allPaid')) : t('more.addIt'),
        sub: overdue ? t('more.nOverdue', { n: overdue }) : t('more.billsTileSub'),
        tone: overdue ? 'alert' : undefined,
        used: data.bills.length > 0,
      },
      {
        id: 'committee',
        icon: <Users className="h-5 w-5" strokeWidth={1.75} />,
        title: t('more.committeeTitle'),
        value: comms.length ? (commDue ? t('more.nDue', { n: commDue }) : t('more.nActive', { n: comms.length })) : t('more.addIt'),
        sub: nextTurn === 0 ? t('more.turnThisMonth') : nextTurn != null ? t('more.turnInN', { n: nextTurn }) : t('more.committeeTileSub'),
        tone: nextTurn === 0 ? 'good' : undefined,
        used: data.committees.length > 0,
      },
      {
        id: 'regular',
        icon: <CalendarClock className="h-5 w-5" strokeWidth={1.75} />,
        title: t('more.regularTitle'),
        value: data.recurring.length ? t('more.nRules', { n: data.recurring.length }) : t('more.addIt'),
        sub: autoCount ? t('more.nAuto', { n: autoCount }) : t('more.regularTileSub'),
        used: data.recurring.length > 0,
      },
      {
        id: 'backup',
        icon: <DatabaseBackup className="h-5 w-5" strokeWidth={1.75} />,
        title: t('more.backupTitle'),
        value: agoLabel(s.lastBackupAt),
        sub: since ? t('more.newSinceBackup', { n: since }) : t('more.backupTileSub'),
        tone: backupStale ? 'alert' : undefined,
        used: true,
      },
      {
        id: 'settings',
        icon: <Settings className="h-5 w-5" strokeWidth={1.75} />,
        title: t('more.settingsTitle'),
        value: s.pinHash ? t('more.pinIsOnShort') : t('more.pinIsOffShort'),
        sub: t('more.settingsTileSub'),
        used: true,
      },
      {
        id: 'help',
        icon: <LifeBuoy className="h-5 w-5" strokeWidth={1.75} />,
        title: t('more.helpTitle'),
        value: t('more.helpTileValue'),
        sub: t('more.helpTileSub'),
        used: true,
      },
    ];
  }, [data, t]);

  // In use first (keeping the usual order), then the always-there tiles; unused optional tools fold away.
  const OPTIONAL = new Set<Tile['id']>(['bills', 'committee', 'regular']);
  const CORE = new Set<Tile['id']>(['accounts', 'backup', 'settings', 'help']);
  const top = [
    ...tiles.filter((x) => x.used && !CORE.has(x.id)),
    ...tiles.filter((x) => CORE.has(x.id)),
    ...tiles.filter((x) => !x.used && !CORE.has(x.id) && !OPTIONAL.has(x.id)),
  ];
  const spare = tiles.filter((x) => !x.used && OPTIONAL.has(x.id));

  switch (page) {
    case 'scan': return <ScanPage onBack={back} categories={data.categories} />;
    case 'planning': return <FinancePage data={data} onBack={back} />;
    case 'budgets':
      return <BudgetsPage data={data} onBack={back} />;
    case 'accounts':
      return <AccountsPage data={data} onBack={back} />;
    case 'udhaar':
      return <UdhaarPage data={data} onBack={back} />;
    case 'bills':
      return <BillsPage data={data} onBack={back} />;
    case 'committee':
      return <CommitteePage data={data} onBack={back} />;
    case 'regular':
      return <RegularPage data={data} onBack={back} />;
    case 'backup':
      return <BackupPage data={data} onBack={back} />;
    case 'settings':
      return <SettingsPage data={data} onBack={back} focus={settingsFocus} />;
    case 'help':
      return <HelpPage onBack={back} focus={helpFocus} onOpen={openFromHelp} resume={helpResume} />;
  }

  return (
    <div>
      <div className="pb-3">
        <button type="button" onClick={() => go('help')} className="float-end inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400"><LifeBuoy size={17}/>{language==='en'?'Explore & help':language==='roman'?'Features aur madad':'فیچرز اور مدد'}</button>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">{t('more.hubTitle')}</h1>
        <p className={`${smallCls} ${mutedCls}`}>{t('more.hubSub')}</p>
      </div>
      <button type="button" className="mb-2 min-h-11 text-sm font-semibold text-emerald-700 dark:text-emerald-300" onClick={() => { showTipsAgain(); shell.goTab('home'); }}>
        {language === 'en' ? 'Show tips again' : language === 'roman' ? 'Tips dobara dikhayein' : 'مدد دوبارہ دکھائیں'}
      </button>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {top.filter(tile => tile.id !== 'help').map((tile) => (
          <button
            key={tile.id}
            type="button"
            onClick={() => go(tile.id)}
            className="flex min-h-[8.5rem] flex-col rounded-[22px] border border-slate-200 bg-white p-4 text-start transition-transform duration-100 active:scale-[0.98] hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-emerald-500 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
          >
            <span className="flex items-center justify-between">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">{tile.icon}</span>
              {tile.tone === 'alert' && <span className="h-2.5 w-2.5 rounded-full bg-red-600" aria-hidden="true" />}
            </span>
            <span className="mt-3 block text-sm font-medium text-slate-700 dark:text-slate-300">{tile.title}</span>
            <span
              dir="auto"
              className={`block [overflow-wrap:anywhere] text-[1.0625rem] font-semibold tabular-nums ${
                tile.tone === 'good' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'
              }`}
            >
              {tile.value}
            </span>
            <span className={`mt-0.5 line-clamp-2 block ${smallCls} ${tile.tone === 'alert' ? 'font-medium text-red-700 dark:text-red-400' : mutedCls}`}>{tile.sub}</span>
          </button>
        ))}
      </div>

      {spare.length > 0 && (
        <div className="mt-3 rounded-[22px] border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setToolsOpen((o) => !o)}
            aria-expanded={toolsOpen}
            className="flex min-h-14 w-full items-center gap-3 rounded-[22px] px-4 py-2.5 text-start"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{t('more.moreTools')}</span>
              <span className={`block ${smallCls} ${mutedCls}`}>{t('more.moreToolsSub', { n: spare.length })}</span>
            </span>
            <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${toolsOpen ? 'rotate-180' : ''}`} strokeWidth={1.75} aria-hidden="true" />
          </button>
          {toolsOpen && (
            <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
              {spare.map((tile) => (
                <li key={tile.id}>
                  <button type="button" onClick={() => go(tile.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-start">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{tile.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">{tile.title}</span>
                      <span className={`block [overflow-wrap:anywhere] ${smallCls} ${mutedCls}`}>{tile.sub}</span>
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400">{tile.value}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setHelpFocus('share');
          go('help');
        }}
        className="mt-3 flex min-h-16 w-full items-center gap-3 rounded-[22px] border border-slate-200 bg-white px-4 py-3 text-start dark:border-slate-800 dark:bg-slate-900"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <QrCode className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{t('more.shareTitle')}</span>
          <span className={`block ${smallCls} ${mutedCls}`}>{t('more.shareSub')}</span>
        </span>
        <ChevronRight className="h-5 w-5 text-slate-500 rtl:-scale-x-100" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <p className={`px-1 pb-4 pt-4 text-center ${smallCls} ${mutedCls}`}>{t('common.offlineReady')}</p>
    </div>
  );
}
