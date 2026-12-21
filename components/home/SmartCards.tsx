'use client';

// Up to 2 smart cards, swipeable horizontally (scroll-snap), each dismissible for today,
// plus open udhaar as one slim row ("Ahmed se Rs 5,000 lene hain ›").

import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  ChevronRight,
  CloudUpload,
  HandCoins,
  PartyPopper,
  Share2,
  TrendingUp,
  UsersRound,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useShell } from '@/components/shell/shell-context';
import { Tip } from '@/components/ui/Tip';
import type { AppData } from '@/lib/app-data';
import { useLang, useT } from '@/lib/i18n';
import { dismissCard, markBillPaid, shareBackup, shareSummaryImage } from './card-actions';
import { Amount, monthLabel, useMoney } from './helpers';
import { computeSmartCards, type SmartCard } from './smart-cards';

export function SmartCards({ data }: { data: AppData }) {
  const t = useT();
  const lang = useLang();
  const shell = useShell();
  const m = useMoney(data.settings);
  const cards = useMemo(() => computeSmartCards(data), [data]);
  const [busy, setBusy] = useState<string | null>(null);

  if (!cards.length) return null;
  const udhaar = cards.find((c): c is Extract<SmartCard, { kind: 'udhaar' }> => c.kind === 'udhaar');
  const big = cards.filter((c) => c.kind !== 'udhaar');

  const act = async (id: string, fn: () => Promise<void> | void) => {
    if (busy) return;
    setBusy(id);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  const render = (c: SmartCard) => {
    let icon: LucideIcon = Zap;
    let tone: 'red' | 'amber' | 'emerald' | 'slate' = 'slate';
    let title = '';
    let body: React.ReactNode = null;
    let action: { label: string; icon?: LucideIcon; run: () => Promise<void> | void } | null = null;

    switch (c.kind) {
      case 'bill':
        icon = Zap;
        tone = c.overdue ? 'red' : 'amber';
        title = c.bill.name;
        body = (
          <>
            <Amount className="font-semibold">{m.money(c.bill.amount)}</Amount>
            {' · '}
            {c.overdue
              ? t('home.cardBillOverdue', { n: -c.daysLeft })
              : c.daysLeft === 0
                ? t('home.cardBillToday')
                : t('home.cardBillDue', { n: c.daysLeft })}
          </>
        );
        action = { label: t('home.markPaid'), run: () => markBillPaid(data, c.bill) };
        break;
      case 'udhaar':
        icon = HandCoins;
        tone = 'amber';
        title = t('home.cardUdhaarTitle');
        body = (
          <span className="flex flex-wrap gap-x-3">
            {c.lena > 0 && (
              <span>
                {t('home.lena')} <Amount className="font-semibold text-emerald-700 dark:text-emerald-400">{m.money(c.lena)}</Amount>
              </span>
            )}
            {c.dena > 0 && (
              <span>
                {t('home.dena')} <Amount className="font-semibold">{m.money(c.dena)}</Amount>
              </span>
            )}
          </span>
        );
        action = { label: t('home.openKhata'), run: () => shell.openMore('udhaar') };
        break;
      case 'committee':
        icon = UsersRound;
        tone = c.daysLeft != null && c.daysLeft < 0 ? 'red' : 'emerald';
        title = t('home.cardCommitteeTitle', { name: c.committee.name });
        body = (
          <>
            <Amount className="font-semibold">{m.money(c.committee.monthlyAmount)}</Amount>
            {' · '}
            {c.daysLeft == null
              ? t('home.cardCommitteeMonth')
              : c.daysLeft < 0
                ? t('home.cardBillOverdue', { n: -c.daysLeft })
                : c.daysLeft === 0
                  ? t('home.cardBillToday')
                  : t('home.cardBillDue', { n: c.daysLeft })}
          </>
        );
        action = { label: t('home.open'), run: () => shell.openMore('committee') };
        break;
      case 'salary':
        icon = PartyPopper;
        tone = 'emerald';
        title = t('home.cardSalaryTitle');
        body =
          c.billsLeft + c.committeeLeft > 0 ? (
            <>
              {t('home.cardSalaryFixed')} <Amount className="font-semibold">{m.money(c.billsLeft + c.committeeLeft)}</Amount>
              {c.income > 0 && (
                <>
                  {' · '}
                  {t('home.cardSalaryFree')}{' '}
                  <Amount className="font-semibold">{m.money(Math.max(0, c.income - c.billsLeft - c.committeeLeft))}</Amount>
                </>
              )}
            </>
          ) : (
            t('home.cardSalaryBody')
          );
        action = {
          label: data.budgets.some((b) => b.categoryId === null) ? t('home.seeBudget') : t('home.setBudget'),
          run: () => shell.openMore('budgets'),
        };
        break;
      case 'monthlyTip':
        icon = CalendarClock;
        title = lang==='en' ? 'Pay this every month?' : lang==='roman' ? 'Har mahine yahi payment?' : 'ہر ماہ یہی ادائیگی؟';
        body = lang==='en' ? 'A similar expense appeared last month. Set it up once to save typing.' : lang==='roman' ? 'Pichle mahine bhi aisa kharcha tha. Baar baar likhne se bachne ke liye isay set karein.' : 'پچھلے ماہ بھی ایسا خرچ تھا۔ بار بار لکھنے سے بچنے کے لیے اسے درج کریں۔';
        action = {label:t('more.regularTitle'),run:()=>shell.openMore('regular')};
        break;
      case 'limitTip':
        icon = TrendingUp;
        tone = 'amber';
        title = lang==='en' ? 'Over your monthly limit' : lang==='roman' ? 'Mahine ki limit paar ho gayi' : 'ماہانہ حد سے زیادہ خرچ';
        body = lang==='en' ? 'Check which categories used the most.' : lang==='roman' ? 'Dekhein sab se zyada kharcha kahan hua.' : 'دیکھیں سب سے زیادہ خرچ کہاں ہوا۔';
        action = {label:t('home.seeCharts'),run:()=>shell.goTab('stats')};
        break;
      case 'backup':
        icon = CloudUpload;
        tone = 'slate';
        title = t('home.cardBackupTitle');
        body = t('home.cardBackupBody', { n: c.newEntries });
        action = { label: t('home.backupNow'), icon: Share2, run: () => shareBackup(data) };
        break;
      case 'summary': {
        icon = CalendarClock;
        tone = 'emerald';
        const ml = monthLabel(c.month, lang);
        title = t('home.cardSummaryTitle', { month: ml });
        body = (
          <>
            {t('common.expense')} <Amount className="font-semibold">{m.plain(c.expense)}</Amount>
            {c.income > 0 && (
              <>
                {' · '}
                {t('common.income')} <Amount className="font-semibold">{m.plain(c.income)}</Amount>
              </>
            )}
          </>
        );
        action = {
          label: t('home.shareImage'),
          icon: Share2,
          run: () =>
            shareSummaryImage({
              monthTitle: ml,
              rtl: lang === 'ur',
              fileName: `hisabflow-${c.month}.png`,
              footer: t('home.summaryFooter'),
              lines: [
                { label: t('common.expense'), value: m.plain(c.expense), strong: true },
                ...(c.income > 0
                  ? [
                      { label: t('common.income'), value: m.plain(c.income) },
                      { label: t('home.saved'), value: m.plain(c.income - c.expense) },
                    ]
                  : []),
                ...(c.topCategory ? [{ label: t('home.topCategory'), value: c.topCategory }] : []),
              ],
            }),
        };
        break;
      }
      case 'insight':
        icon = TrendingUp;
        tone = 'amber';
        title = t('home.cardInsightTitle', { name: c.categoryName, pct: c.pct });
        body = (
          <>
            {t('home.cardInsightBody')} <Amount className="font-semibold">{m.money(c.amount)}</Amount>
          </>
        );
        action = { label: t('home.seeCharts'), run: () => shell.goTab('stats') };
        break;
    }

    const toneCls = {
      red: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400',
      amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
      emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
      slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    }[tone];
    const Icon = icon;
    const ActIcon = action?.icon;

    return (
      <article
        key={c.id}
        className={`snap-start shrink-0 ${big.length > 1 ? 'w-[86%] md:w-[calc(50%-6px)]' : 'w-full'}
          rounded-[22px] border bg-white dark:bg-slate-900 p-4 flex flex-col gap-3
          ${tone === 'red' ? 'border-rose-200 dark:border-rose-900/60' : 'border-slate-200 dark:border-slate-800'}`}
      >
        <div className="flex items-start gap-3">
          <span className={`shrink-0 w-10 h-10 rounded-2xl flex items-center justify-center ${toneCls}`}>
            <Icon className="w-5 h-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className={`text-[15px] font-semibold leading-snug ${tone === 'red' ? 'text-rose-700 dark:text-rose-400' : ''}`}>{title}</h3>
            <div className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-400 leading-snug">{body}</div>
          </div>
          <button
            type="button"
            onClick={() => void act(c.id, () => dismissCard(data, c.id))}
            aria-label={t('home.dismissToday')}
            className="shrink-0 -m-2 w-10 h-10 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
        {action && (
          <button
            type="button"
            disabled={busy === c.id}
            onClick={() => void act(c.id, action!.run)}
            className={`self-start h-10 px-4 rounded-2xl text-sm font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform duration-100 disabled:opacity-60
              ${tone === 'red' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'}`}
          >
            {ActIcon && <ActIcon className="w-4 h-4" strokeWidth={1.75} />}
            {action.label}
          </button>
        )}
      </article>
    );
  };

  // "Ahmed se Rs 5,000 lene hain ›": the amount stays an LTR island inside the sentence
  const sentence = (key: string, amount: number, vars: Record<string, string | number>) => {
    const [pre, post = ''] = t(key, { ...vars, amount: '\u0000' }).split('\u0000');
    return (
      <>
        {pre}
        <Amount className="font-semibold">{m.money(amount)}</Amount>
        {post}
      </>
    );
  };
  const udhaarRow = udhaar && (
    <div className="flex items-center gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <button
        type="button"
        onClick={() => shell.openMore('udhaar')}
        className="min-w-0 flex-1 h-12 ps-3.5 pe-1 rounded-2xl flex items-center gap-2.5 text-start text-[14px] text-slate-700 dark:text-slate-200 active:bg-slate-50 dark:active:bg-slate-800/60"
      >
        <HandCoins className="w-[18px] h-[18px] shrink-0 text-amber-600 dark:text-amber-400" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">
          {udhaar.lena > 0
            ? udhaar.lenaPeople === 1 && udhaar.lenaName
              ? sentence('home.udhaarLenaOne', udhaar.lena, { name: udhaar.lenaName })
              : sentence('home.udhaarLenaMany', udhaar.lena, { n: udhaar.lenaPeople })
            : udhaar.denaPeople === 1 && udhaar.denaName
              ? sentence('home.udhaarDenaOne', udhaar.dena, { name: udhaar.denaName })
              : sentence('home.udhaarDenaMany', udhaar.dena, { n: udhaar.denaPeople })}
          {udhaar.lena > 0 && udhaar.dena > 0 && (
            <span className="text-slate-500 dark:text-slate-400">
              {' · '}
              {t('home.dena')} <Amount>{m.money(udhaar.dena)}</Amount>
            </span>
          )}
        </span>
        <ChevronRight className="w-4 h-4 shrink-0 text-slate-400 rtl:-scale-x-100" strokeWidth={2} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => void act(udhaar.id, () => dismissCard(data, udhaar.id))}
        aria-label={t('home.dismissToday')}
        className="shrink-0 w-10 h-12 rounded-2xl flex items-center justify-center text-slate-400 hover:text-slate-600"
      >
        <X className="w-4 h-4" strokeWidth={1.75} />
      </button>
    </div>
  );

  return (
    <div className="relative flex flex-col gap-3">
      {big.length > 0 && (
        <div
          className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-4 scroll-px-4 overscroll-x-contain"
          aria-label={t('home.smartCards')}
          role="region"
        >
          {big.map(render)}
        </div>
      )}
      {udhaarRow}
      {big.length > 0 && (
        <Tip id="smart-cards" text={t('home.tipSmartCards')} side="bottom" align="center" enabled={shell.tipsEnabled} delay={1000} />
      )}
    </div>
  );
}
