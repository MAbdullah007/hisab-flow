'use client';

import React, { useState } from 'react';
import { Pencil, Plus, Scale } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { ACCOUNT_ICON_NAMES, COLOR_PALETTE, DynamicIcon } from '@/lib/icons';
import { useLang, useT } from '@/lib/i18n';
import type { Account, AccountType } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { deleteAccountSafely } from '@/lib/ui/delete-actions';
import { showUndo, toastError, tryWrite } from '@/lib/ui/toast';
import { Btn, Card, Field, Money, PageHeader, SectionTitle, Toggle, inputCls, money, mutedCls, parseAmount, smallCls } from './ui';

const TYPES: AccountType[] = ['cash', 'bank', 'wallet', 'card', 'savings'];
const TYPE_ICON: Record<AccountType, string> = {
  cash: 'Wallet',
  bank: 'Landmark',
  wallet: 'Smartphone',
  card: 'CreditCard',
  savings: 'PiggyBank',
};

export function netWorth(data: AppData): number {
  let sum = 0;
  for (const a of data.accounts) if (a.id != null && a.includeInNetWorth !== false) sum += data.balances.get(a.id) ?? 0;
  return sum;
}

export function AccountsPage({ data, onBack }: { data: AppData; onBack: () => void }) {
  const t = useT();
  const s = data.settings;
  const [edit, setEdit] = useState<Account | 'new' | null>(null);
  const [adjust, setAdjust] = useState<Account | null>(null);
  const total = netWorth(data);

  return (
    <div>
      <PageHeader
        title={t('more.accountsTitle')}
        subtitle={t('more.accountsSub')}
        onBack={onBack}
        action={
          <Btn variant="ghost" onClick={() => setEdit('new')}>
            <Plus className="h-5 w-5" strokeWidth={1.75} /> {t('more.newAccount')}
          </Btn>
        }
      />
      <Card className="bg-gradient-to-br from-emerald-600 to-emerald-700 p-5 text-white dark:from-emerald-700 dark:to-emerald-900 border-transparent">
        <div className="text-sm font-medium text-emerald-50">{t('more.netWorth')}</div>
        <div className={`mt-1 text-3xl font-bold ${total < 0 ? 'text-red-100' : ''}`}>
          <Money settings={s} value={total} />
        </div>
        <div className="mt-1 text-[0.8125rem] text-emerald-50">{t('more.netWorthSub', { n: data.accounts.length })}</div>
      </Card>

      <SectionTitle>{t('more.yourAccounts')}</SectionTitle>
      <Card className="divide-y divide-slate-100 dark:divide-slate-800">
        {data.accounts.map((a) => {
          const bal = a.id != null ? data.balances.get(a.id) ?? 0 : 0;
          return (
            <div key={a.id} className="flex items-center gap-3 px-4 py-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: `${a.color}22`, color: a.color }}>
                <DynamicIcon name={a.icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{a.name}</span>
                <span className={`block ${smallCls} ${mutedCls}`}>
                  {t(`more.accType_${a.type}`)}
                  {a.includeInNetWorth === false ? ` · ${t('more.notInNetWorth')}` : ''}
                </span>
              </span>
              <Money settings={s} value={bal} className={`font-semibold ${bal < 0 ? 'text-red-700 dark:text-red-400' : ''}`} />
              <button
                type="button"
                onClick={() => setAdjust(a)}
                aria-label={t('more.adjustBalanceFor', { name: a.name })}
                className="grid h-11 w-11 place-items-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Scale className="h-5 w-5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => setEdit(a)}
                aria-label={t('more.editName', { name: a.name })}
                className="-me-2 grid h-11 w-11 place-items-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Pencil className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
          );
        })}
      </Card>
      <p className={`px-1 pt-3 ${smallCls} ${mutedCls}`}>{t('more.adjustHint')}</p>

      <AccountSheet data={data} edit={edit} onAdjust={setAdjust} onClose={() => setEdit(null)} />
      <AdjustSheet data={data} account={adjust} onClose={() => setAdjust(null)} />
    </div>
  );
}

function AccountSheet({ data, edit, onClose, onAdjust }: { onAdjust:(a:Account)=>void; data: AppData; edit: Account | 'new' | null; onClose: () => void }) {
  const t = useT();
  const [prev, setPrev] = useState<Account | 'new' | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('cash');
  const lang = useLang();
  const [opening, setOpening] = useState('');
  const [icon, setIcon] = useState('Wallet');
  const [color, setColor] = useState(COLOR_PALETTE[0]);
  const [inNet, setInNet] = useState(true);

  if (edit !== prev) {
    setPrev(edit);
    if (edit === 'new') {
      setName('');
      setType('cash');
      setOpening('');
      setIcon('Wallet');
      setColor(COLOR_PALETTE[2]);
      setInNet(true);
    } else if (edit) {
      setName(edit.name);
      setType(edit.type);
      setOpening(String(edit.openingBalance || ''));
      setIcon(edit.icon);
      setColor(edit.color);
      setInNet(edit.includeInNetWorth !== false);
    }
  }
  if (!edit) return null;
  const isNew = edit === 'new';

  const save = async () => {
    if (!name.trim()) {
      toastError(t('more.enterName'));
      return;
    }
    const ob = opening.trim() ? parseAmount(opening.replace('-', '')) * (opening.trim().startsWith('-') ? -1 : 1) : 0;
    const row = { name: name.trim(), type, openingBalance: Number.isFinite(ob) ? ob : 0, icon, color, includeInNetWorth: inNet };
    const ok = await tryWrite(async () => {
      if (isNew) await db.accounts.add(row);
      else if (edit.id != null) await db.accounts.update(edit.id, {name:row.name,type,icon,color,includeInNetWorth:inNet});
    }, t('common.saveFailed'));
    if (ok) onClose();
  };

  const remove = async () => {
    if (isNew) return;
    const done = await deleteAccountSafely(edit, data.accounts);
    if (done) onClose();
  };

  return (
    <Sheet
      open
      size="screen"
      onClose={onClose}
      title={isNew ? t('more.newAccount') : t('more.editAccount')}
      footer={
        <div className="flex gap-2">
          {!isNew && (
            <Btn variant="danger" onClick={remove}>
              {t('common.delete')}
            </Btn>
          )}
          <Btn className="flex-1" onClick={save}>
            {t('common.save')}
          </Btn>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        <Field label={t('more.name')}>
          <input data-autofocus className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('more.accountNamePh')} maxLength={40} />
        </Field>
        <div>
          <span className="mb-1.5 block text-sm font-medium">{t('more.type')}</span>
          <div className="flex flex-wrap gap-2">
            {TYPES.map((ty) => (
              <button
                key={ty}
                type="button"
                aria-pressed={type === ty}
                onClick={() => {
                  setType(ty);
                  setIcon(TYPE_ICON[ty]);
                }}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium ${
                  type === ty
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <DynamicIcon name={TYPE_ICON[ty]} className="h-4 w-4" /> {t(`more.accType_${ty}`)}
              </button>
            ))}
          </div>
        </div>
        {isNew ? <Field label={t('more.openingBalance')} hint={t('more.openingBalanceHint')}>
          <input inputMode="decimal" dir="ltr" className={`${inputCls} tabular-nums`} value={opening} onChange={(e) => setOpening(e.target.value.replace(/[^\d.,-]/g, ''))} placeholder="0" />
        </Field> : <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className={mutedCls}>{lang==='en'?'Balance now':lang==='ur'?'موجودہ بیلنس':'Abhi ka balance'}</p>
            <Money settings={data.settings} value={data.balances.get(edit.id!) ?? 0} />
          </div>
          <Btn variant="secondary" onClick={()=>{onClose();onAdjust(edit);}}>{lang==='en'?'Fix balance':lang==='ur'?'بیلنس درست کریں':'Balance theek karein'}</Btn>
        </div>}
        <div>
          <span className="mb-1.5 block text-sm font-medium">{t('more.icon')}</span>
          <div className="flex flex-wrap gap-2">
            {ACCOUNT_ICON_NAMES.map((ic) => (
              <button
                key={ic}
                type="button"
                aria-label={ic}
                aria-pressed={icon === ic}
                onClick={() => setIcon(ic)}
                className={`grid h-11 w-11 place-items-center rounded-2xl border ${icon === ic ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60' : 'border-slate-200 dark:border-slate-700'}`}
              >
                <DynamicIcon name={ic} className="h-5 w-5" style={{ color }} />
              </button>
            ))}
          </div>
        </div>
        <ColorRow value={color} onChange={setColor} />
        <Toggle checked={inNet} onChange={setInNet} label={t('more.includeNetWorth')} description={t('more.includeNetWorthSub')} />
      </div>
    </Sheet>
  );
}

export function ColorRow({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const t = useT();
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">{t('more.color')}</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('more.color')}>
        {COLOR_PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value === c}
            aria-label={c}
            onClick={() => onChange(c)}
            className={`h-10 w-10 rounded-full ring-offset-2 ring-offset-white dark:ring-offset-slate-900 ${value === c ? 'ring-2 ring-slate-900 dark:ring-white' : ''}`}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}

function AdjustSheet({ data, account, onClose }: { data: AppData; account: Account | null; onClose: () => void }) {
  const t = useT();
  const [prev, setPrev] = useState<Account | null>(null);
  const [val, setVal] = useState('');
  const current = account?.id != null ? data.balances.get(account.id) ?? 0 : 0;
  if (account !== prev) {
    setPrev(account);
    setVal(account ? String(Math.round(current * 100) / 100) : '');
  }
  if (!account) return null;

  const save = async () => {
    const neg = val.trim().startsWith('-');
    const n = parseAmount(val.replace('-', ''));
    if (!Number.isFinite(n)) {
      toastError(t('more.enterAmount'));
      return;
    }
    const target = neg ? -n : n;
    const delta = target - current;
    if (account.id == null) return;
    const id = account.id;
    const before = account.openingBalance || 0;
    const ok = await tryWrite(() => db.accounts.update(id, { openingBalance: before + delta }), t('common.saveFailed'));
    if (!ok) return;
    onClose();
    showUndo(
      t('more.balanceSet', { name: account.name, amount: money(data.settings, target, { noHide: true }) }),
      () => db.accounts.update(id, { openingBalance: before }).then(() => undefined),
      { label: t('common.undo') }
    );
  };

  return (
    <Sheet open onClose={onClose} title={t('more.adjustTitle', { name: account.name })} footer={<Btn className="w-full" onClick={save}>{t('common.save')}</Btn>}>
      <div className="space-y-3 pt-1">
        <p className={`${smallCls} ${mutedCls}`}>
          {t('more.appShows')} <Money settings={data.settings} value={current} className="font-semibold text-slate-900 dark:text-white" />
        </p>
        <Field label={t('more.actualBalance')} hint={t('more.adjustSub')}>
          <input
            data-autofocus
            inputMode="decimal"
            dir="ltr"
            className={`${inputCls} text-lg font-semibold tabular-nums`}
            value={val}
            onChange={(e) => setVal(e.target.value.replace(/[^\d.,-]/g, ''))}
          />
        </Field>
      </div>
    </Sheet>
  );
}
