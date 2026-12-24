'use client';

// Account picker (sub page) and the Transfer "From -> To" cards with swap.

import React from 'react';
import { textSheet } from '@/lib/ui/confirm';
import { ArrowLeftRight, Check } from 'lucide-react';
import { DynamicIcon } from '@/lib/icons';
import { db } from '@/lib/db';
import { toastError } from '@/lib/ui/toast';
import { useLang, useT } from '@/lib/i18n';
import type { Account } from '@/lib/types';
import { ICON_STROKE, Num, SubHeader } from './ui';

export function AccountPicker({
  title,
  accounts,
  balances,
  selectedId,
  disabledId,
  money,
  hidden,
  onPick,
  onBack,
}: {
  title: string;
  accounts: Account[];
  balances: Map<number, number>;
  selectedId?: number;
  disabledId?: number;
  money: (n: number, hidden?: boolean) => string;
  hidden: boolean;
  onPick: (a: Account) => void;
  onBack: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const create = async () => {
    const label = lang === 'en' ? 'New wallet name (JazzCash, Easypaisa…)' : lang === 'ur' ? 'نئے والٹ کا نام' : 'Naye wallet ka naam (JazzCash, Easypaisa…)';
    const name = (await textSheet({ title: label, confirmLabel: t('common.save'), text: { label, placeholder: 'JazzCash', maxLength: 40 } }))?.trim();
    if (!name) return;
    try {
      const account: Account = {name:name.slice(0,40), type:'wallet', openingBalance:0, includeInNetWorth:true, icon:'Wallet', color:'#059669'};
      await db.transaction('rw', db.accounts, async () => {
        const existing = (await db.accounts.toArray()).find(a=>a.name.toLowerCase() === account.name.toLowerCase());
        if (existing) throw Error('Already exists');
        account.id = await db.accounts.add(account);
      });
      onPick(account);
    } catch { toastError(t('common.saveFailed')); }
  };
  return (
    <div>
      <SubHeader title={title} onBack={onBack} backLabel={t('add.back')} />
      <button type="button" className="mb-2 min-h-11 w-full rounded-xl border border-emerald-500 font-semibold" onClick={create}>+ {lang === 'en' ? 'New wallet' : lang === 'ur' ? 'نیا والٹ' : 'Naya wallet'} · JazzCash / Easypaisa</button>
      <ul className="space-y-2">
        {accounts.map((a) => {
          const bal = a.id != null ? balances.get(a.id) ?? a.openingBalance ?? 0 : 0;
          const on = a.id === selectedId;
          const off = a.id === disabledId;
          return (
            <li key={a.id}>
              <button
                type="button"
                disabled={off}
                onClick={() => onPick(a)}
                aria-pressed={on}
                className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-start transition-colors disabled:opacity-40 ${
                  on
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                    : 'border-slate-200 bg-white active:bg-slate-50 dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ backgroundColor: a.color }} aria-hidden="true">
                  <DynamicIcon name={a.icon} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{a.name}</span>
                  <Num className={`block text-[13px] ${bal < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'}`}>
                    {money(bal, hidden)}
                  </Num>
                </span>
                {on && <Check className="h-5 w-5 shrink-0 text-emerald-600" strokeWidth={2.25} aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const AccountCard = React.memo(function AccountCard({
  label,
  account,
  balance,
  money,
  hidden,
  onClick,
}: {
  label: string;
  account?: Account;
  balance: number;
  money: (n: number, hidden?: boolean) => string;
  hidden: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-0 flex-1 flex-col items-start gap-1.5 rounded-2xl border border-slate-200 bg-white p-3 text-start active:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900"
    >
      <span className="text-[12px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{label}</span>
      <span className="flex w-full min-w-0 items-center gap-2">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white"
          style={{ backgroundColor: account?.color ?? '#64748b' }}
          aria-hidden="true"
        >
          <DynamicIcon name={account?.icon ?? 'Wallet'} className="h-4 w-4" />
        </span>
        <span className="min-w-0 truncate text-[15px] font-semibold">{account?.name ?? '—'}</span>
      </span>
      <Num className={`text-[13px] ${balance < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'}`}>
        {money(balance, hidden)}
      </Num>
    </button>
  );
});

export function TransferCards({
  from,
  to,
  balances,
  money,
  hidden,
  onPickFrom,
  onPickTo,
  onSwap,
}: {
  from?: Account;
  to?: Account;
  balances: Map<number, number>;
  money: (n: number, hidden?: boolean) => string;
  hidden: boolean;
  onPickFrom: () => void;
  onPickTo: () => void;
  onSwap: () => void;
}) {
  const t = useT();
  const bal = (a?: Account) => (a?.id != null ? balances.get(a.id) ?? a.openingBalance ?? 0 : 0);
  return (
    <div className="relative flex items-stretch gap-2">
      <AccountCard label={t('add.from')} account={from} balance={bal(from)} money={money} hidden={hidden} onClick={onPickFrom} />
      <AccountCard label={t('add.to')} account={to} balance={bal(to)} money={money} hidden={hidden} onClick={onPickTo} />
      <button
        type="button"
        onClick={onSwap}
        aria-label={t('add.swap')}
        className="absolute start-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm active:scale-95 rtl:translate-x-1/2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
      >
        <ArrowLeftRight className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
      </button>
    </div>
  );
}
