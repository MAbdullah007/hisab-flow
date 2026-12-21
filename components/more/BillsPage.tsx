'use client';

import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Droplets, Flame, Phone, Plus, Receipt, Wifi, Zap, type LucideIcon } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { localDate, displayDate, localMonth } from '@/lib/date';
import { useT } from '@/lib/i18n';
import type { Bill } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { showUndo, toastError, tryWrite } from '@/lib/ui/toast';
import { payBill } from './actions';
import { AmountInput, Btn, Card, EmptyState, Field, Money, PageHeader, Select, Toggle, clampDay, inputCls, money, mutedCls, parseAmount, smallCls } from './ui';

export const BILL_PRESETS: { id: string; icon: LucideIcon; kind: 'power' | 'gas' | 'phone' | 'net' | 'water' | 'school' | 'custom' }[] = [
  { id: 'LESCO', icon: Zap, kind: 'power' },
  { id: 'K-Electric', icon: Zap, kind: 'power' },
  { id: 'IESCO', icon: Zap, kind: 'power' },
  { id: 'MEPCO', icon: Zap, kind: 'power' },
  { id: 'SNGPL', icon: Flame, kind: 'gas' },
  { id: 'SSGC', icon: Flame, kind: 'gas' },
  { id: 'PTCL', icon: Phone, kind: 'phone' },
  { id: 'Internet', icon: Wifi, kind: 'net' },
  { id: 'Pani', icon: Droplets, kind: 'water' },
  { id: 'School fee', icon: BookOpen, kind: 'school' },
  { id: 'Custom', icon: Receipt, kind: 'custom' },
];

export function billIcon(company?: string): LucideIcon {
  return BILL_PRESETS.find((p) => p.id === company)?.icon ?? Receipt;
}

export type BillStatus = { kind: 'paid' | 'due' | 'overdue'; days: number; dueDay: number };

export function billStatus(b: Bill, month = localMonth(), today = new Date().getDate()): BillStatus {
  const dueDay = clampDay(month, b.dueDay);
  if (b.lastPaidMonth === month) return { kind: 'paid', days: 0, dueDay };
  if (today > dueDay) return { kind: 'overdue', days: today - dueDay, dueDay };
  return { kind: 'due', days: dueDay - today, dueDay };
}

export function BillsPage({ data, onBack }: { data: AppData; onBack: () => void }) {
  const t = useT();
  const s = data.settings;
  const [edit, setEdit] = useState<Bill | 'new' | null>(null);
  const [paying, setPaying] = useState<Bill | null>(null);

  const list = useMemo(() => {
    const order = { overdue: 0, due: 1, paid: 2 } as const;
    return data.bills
      .filter((b) => b.active !== false)
      .map((b) => ({ b, st: billStatus(b) }))
      .sort((x, y) => order[x.st.kind] - order[y.st.kind] || x.st.days - y.st.days);
  }, [data.bills]);
  const inactive = data.bills.filter((b) => b.active === false);
  const total = list.reduce((a, x) => a + x.b.amount, 0);
  const paidCount = list.filter((x) => x.st.kind === 'paid').length;

  return (
    <div>
      <PageHeader
        title={t('more.billsTitle')}
        subtitle={t('more.billsSub')}
        onBack={onBack}
        action={
          <Btn variant="ghost" onClick={() => setEdit('new')}>
            <Plus className="h-5 w-5" strokeWidth={1.75} /> {t('more.newBill')}
          </Btn>
        }
      />
      {list.length === 0 ? (
        <EmptyState
          icon={<Zap className="h-7 w-7" strokeWidth={1.75} />}
          title={t('more.billsEmptyTitle')}
          body={t('more.billsEmptyBody')}
          action={<Btn onClick={() => setEdit('new')}>{t('more.newBill')}</Btn>}
        />
      ) : (
        <>
          <p className={`px-1 pb-3 ${smallCls} ${mutedCls}`}>
            {t('more.billsSummary', { paid: paidCount, total: list.length })} · <Money settings={s} value={total} />
          </p>
          <div className="space-y-2.5">
            {list.map(({ b, st }) => {
              const Icon = billIcon(b.company);
              return (
                <Card key={b.id} className="flex items-center gap-3 p-3.5">
                  <button type="button" onClick={() => setEdit(b)} className="flex min-w-0 flex-1 items-center gap-3 text-start" aria-label={t('more.editName', { name: b.name })}>
                    <span
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
                        st.kind === 'overdue'
                          ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{b.name}</span>
                      <span
                        className={`block ${smallCls} ${
                          st.kind === 'overdue' ? 'font-medium text-red-700 dark:text-red-400' : st.kind === 'paid' ? 'text-emerald-700 dark:text-emerald-400' : mutedCls
                        }`}
                      >
                        {st.kind === 'paid'
                          ? t('more.billPaid')
                          : st.kind === 'overdue'
                            ? t('more.billOverdue', { n: st.days })
                            : st.days === 0
                              ? t('more.billDueToday')
                              : t('more.billDueIn', { n: st.days })}{' '}
                        · <Money settings={s} value={b.amount} />
                      </span>
                    </span>
                  </button>
                  {st.kind === 'paid' ? (
                    <span className="grid h-11 w-11 place-items-center text-emerald-600" aria-label={t('more.billPaid')}>
                      <Check className="h-6 w-6" strokeWidth={2} />
                    </span>
                  ) : (
                    <Btn variant="secondary" onClick={() => setPaying(b)}>
                      {t('more.markPaid')}
                    </Btn>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}
      {inactive.length > 0 && (
        <p className={`px-1 pt-4 ${smallCls} ${mutedCls}`}>
          {t('more.pausedBills', { n: inactive.length })}{' '}
          {inactive.map((b) => (
            <button key={b.id} type="button" className="me-2 font-semibold text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400" onClick={() => setEdit(b)}>
              {b.name}
            </button>
          ))}
        </p>
      )}
      <BillSheet data={data} edit={edit} onClose={() => setEdit(null)} />
      <PayBillSheet data={data} bill={paying} onClose={() => setPaying(null)} />
    </div>
  );
}

/** Asks the actual amount (bills change monthly), then logs the expense. Exported for Home smart cards. */
export function PayBillSheet({ data, bill, onClose }: { data: AppData; bill: Bill | null; onClose: () => void }) {
  const t = useT();
  const [prev, setPrev] = useState<Bill | null>(null);
  const [amt, setAmt] = useState('');
  const [busy, setBusy] = useState(false);
  if (bill !== prev) {
    setPrev(bill);
    if (bill) setAmt(String(bill.amount || ''));
  }
  if (!bill) return null;
  const save = async () => {
    const n = parseAmount(amt);
    if (!(n > 0)) {
      toastError(t('more.enterAmount'));
      return;
    }
    if (busy) return;
    setBusy(true);
    const ok = await payBill(data, bill, n, money(data.settings, n, { noHide: true }));
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={bill.name}
      footer={
        <Btn className="w-full" onClick={save} disabled={busy}>
          ✓ {t('more.paidLikhDo')}
        </Btn>
      }
    >
      <div className="space-y-3 pt-1">
        <p className="text-sm font-medium">{(data.accounts.find(a=>a.id===bill.accountId) ?? data.accounts[0])?.name ?? t('more.noAccount')} · {displayDate(localDate())}</p>
        <Field label={t('more.billThisTime')} hint={t('more.billLogHint')}>
          <AmountInput value={amt} onChange={setAmt} settings={data.settings} autoFocus ariaLabel={t('more.billThisTime')} />
        </Field>
      </div>
    </Sheet>
  );
}

function BillSheet({ data, edit, onClose }: { data: AppData; edit: Bill | 'new' | null; onClose: () => void }) {
  const t = useT();
  const [prev, setPrev] = useState<Bill | 'new' | null>(null);
  const [company, setCompany] = useState('LESCO');
  const [name, setName] = useState('');
  const [amt, setAmt] = useState('');
  const [dueDay, setDueDay] = useState('10');
  const [ref, setRef] = useState('');
  const [catId, setCatId] = useState('');
  const [accId, setAccId] = useState('');
  const [active, setActive] = useState(true);

  const expenseCats = data.categories.filter((c) => c.type === 'expense');
  const defaultCat = expenseCats.find((c) => /bill|utilit/i.test(c.name)) ?? expenseCats[0];

  if (edit !== prev) {
    setPrev(edit);
    if (edit === 'new') {
      setCompany('LESCO');
      setName(t('more.billDefaultName', { company: 'LESCO' }));
      setAmt('');
      setDueDay('10');
      setRef('');
      setCatId(String(defaultCat?.id ?? ''));
      setAccId(String(data.accounts[0]?.id ?? ''));
      setActive(true);
    } else if (edit) {
      setCompany(edit.company ?? 'Custom');
      setName(edit.name);
      setAmt(String(edit.amount || ''));
      setDueDay(String(edit.dueDay));
      setRef(edit.referenceNo ?? '');
      setCatId(String(edit.categoryId ?? defaultCat?.id ?? ''));
      setAccId(String(edit.accountId ?? data.accounts[0]?.id ?? ''));
      setActive(edit.active !== false);
    }
  }
  if (!edit) return null;
  const isNew = edit === 'new';

  const pickPreset = (id: string) => {
    const oldDefault = t('more.billDefaultName', { company });
    setCompany(id);
    if (!name.trim() || name === oldDefault || BILL_PRESETS.some((p) => name === t('more.billDefaultName', { company: p.id }))) {
      setName(id === 'Custom' ? '' : t('more.billDefaultName', { company: id }));
    }
  };

  const save = async () => {
    const n = parseAmount(amt);
    if (!name.trim()) {
      toastError(t('more.enterName'));
      return;
    }
    const row: Bill = {
      name: name.trim(),
      company,
      amount: n > 0 ? n : 0,
      dueDay: Math.max(1, Math.min(31, Number(dueDay) || 1)),
      categoryId: catId ? Number(catId) : undefined,
      accountId: accId ? Number(accId) : undefined,
      active,
      referenceNo: ref.trim() || undefined,
    };
    const ok = await tryWrite(async () => {
      if (isNew) await db.bills.add(row);
      else if (edit.id != null) await db.bills.update(edit.id, { ...row });
    }, t('common.saveFailed'));
    if (ok) onClose();
  };

  const remove = async () => {
    if (isNew || edit.id == null) return;
    const id = edit.id;
    const copy = { ...edit };
    const ok = await tryWrite(() => db.bills.delete(id), t('common.saveFailed'));
    if (!ok) return;
    onClose();
    showUndo(t('more.removedName', { name: edit.name }), () => db.bills.put(copy).then(() => undefined), { label: t('common.undo') });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? t('more.newBill') : t('more.editBill')}
      size="full"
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
        <div>
          <span className="mb-1.5 block text-sm font-medium">{t('more.company')}</span>
          <div className="flex flex-wrap gap-2">
            {BILL_PRESETS.map((p) => {
              const Icon = p.icon;
              const on = company === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pickPreset(p.id)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm font-medium ${
                    on ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} /> {t(`more.preset_${p.kind === 'custom' || p.kind === 'water' || p.kind === 'school' || p.kind === 'net' ? p.kind : 'brand'}`, { name: p.id })}
                </button>
              );
            })}
          </div>
        </div>
        <Field label={t('more.name')}>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t('more.billNamePh')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('more.usualAmount')}>
            <AmountInput value={amt} onChange={setAmt} settings={data.settings} ariaLabel={t('more.usualAmount')} />
          </Field>
          <Field label={t('more.dueDay')}>
            <Select value={dueDay} onChange={setDueDay} ariaLabel={t('more.dueDay')}>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {t('more.dayN', { n: i + 1 })}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t('more.refNo')} hint={t('more.refNoHint')}>
          <input className={inputCls} dir="ltr" value={ref} onChange={(e) => setRef(e.target.value)} inputMode="numeric" maxLength={30} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('more.category')}>
            <Select value={catId} onChange={setCatId} ariaLabel={t('more.category')}>
              {expenseCats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('more.account')}>
            <Select value={accId} onChange={setAccId} ariaLabel={t('more.account')}>
              {data.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {!isNew && <Toggle checked={active} onChange={setActive} label={t('more.billActive')} description={t('more.billActiveSub')} />}
      </div>
    </Sheet>
  );
}
