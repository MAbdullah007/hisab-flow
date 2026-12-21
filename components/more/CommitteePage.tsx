'use client';

import React, { useState } from 'react';
import { Check, Plus, Star, Users } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { confirmSheet } from '@/lib/ui/confirm';
import { displayDate, localDate, localMonth } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import type { Committee } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { showUndo, toastError, tryWrite } from '@/lib/ui/toast';
import { committeeMoney } from './actions';
import { AmountInput, Btn, Card, EmptyState, Field, Money, PageHeader, Select, addMonths, clampDay, inputCls, money, monthDiff, monthLabel, mutedCls, parseAmount, smallCls } from './ui';

export interface CommitteeInfo {
  months: string[];
  endMonth: string;
  currentIndex: number; // -1 before start, >= months.length after end
  pot: number;
  paidThisMonth: boolean;
  dueThisMonth: boolean;
  payoutIn: number | null; // months until my payout (0 = this month)
  finished: boolean;
}

export function committeeInfo(c: Committee, month = localMonth()): CommitteeInfo {
  const n = Math.max(1, Math.min(60, Math.round(c.members) || 1));
  const months = Array.from({ length: n }, (_, i) => addMonths(c.startMonth, i));
  const endMonth = months[months.length - 1];
  const currentIndex = monthDiff(c.startMonth, month);
  const inRange = currentIndex >= 0 && currentIndex < n;
  const paidThisMonth = c.paidMonths.includes(month);
  return {
    months,
    endMonth,
    currentIndex,
    pot: c.monthlyAmount * n,
    paidThisMonth,
    dueThisMonth: inRange && !paidThisMonth && c.active !== false,
    payoutIn: c.myPayoutMonth ? monthDiff(month, c.myPayoutMonth) : null,
    finished: currentIndex >= n,
  };
}

export function CommitteePage({ data, onBack }: { data: AppData; onBack: () => void }) {
  const t = useT();
  const lang = useLang();
  const s = data.settings;
  const [edit, setEdit] = useState<Committee | 'new' | null>(null);
  const month = localMonth();

  const recordPayment = async (c: Committee) => {
    const account = data.accounts.find(a=>a.id===c.accountId) ?? data.accounts[0];
    if (!account) {toastError(t('more.noAccount')); return;}
    const amount = money(s,c.monthlyAmount,{noHide:true});
    const title = lang==='en' ? 'Record this expense?' : lang==='ur' ? 'یہ خرچہ لکھیں؟' : 'Ye kharcha likhein?';
    if (await confirmSheet({title,message:[c.name,amount,account.name,displayDate(localDate())].join(' · '),confirmLabel:t('common.save'),cancelLabel:t('common.cancel')})) {
      await committeeMoney(data,c,'pay',month,amount);
    }
  };

  const toggleMonth = async (c: Committee, m: string) => {
    if (c.id == null) return;
    const id = c.id;
    const has = c.paidMonths.includes(m);
    const next = has ? c.paidMonths.filter((x) => x !== m) : [...c.paidMonths, m].sort();
    await tryWrite(() => db.committees.update(id, { paidMonths: next }), t('common.saveFailed'));
  };

  return (
    <div>
      <PageHeader
        title={t('more.committeeTitle')}
        subtitle={t('more.committeeSub')}
        onBack={onBack}
        action={
          <Btn variant="ghost" onClick={() => setEdit('new')}>
            <Plus className="h-5 w-5" strokeWidth={1.75} /> {t('more.newCommittee')}
          </Btn>
        }
      />
      {data.committees.length === 0 ? (
        <EmptyState
          icon={<Users className="h-7 w-7" strokeWidth={1.75} />}
          title={t('more.committeeEmptyTitle')}
          body={t('more.committeeEmptyBody')}
          action={<Btn onClick={() => setEdit('new')}>{t('more.newCommittee')}</Btn>}
        />
      ) : (
        <div className="space-y-3">
          {data.committees.map((c) => {
            const info = committeeInfo(c, month);
            const dueDay = c.dueDay ? clampDay(month, c.dueDay) : null;
            let baari: string;
            if (!c.myPayoutMonth) baari = t('more.baariNotSet');
            else if (c.received) baari = t('more.baariReceived');
            else if (info.payoutIn === 0) baari = t('more.baariNow', { amount: money(s, info.pot) });
            else if ((info.payoutIn ?? 0) > 0) baari = t('more.baariIn', { month: monthLabel(c.myPayoutMonth, lang), n: info.payoutIn ?? 0 });
            else baari = t('more.baariPassed', { month: monthLabel(c.myPayoutMonth, lang) });
            const paidCount = c.paidMonths.filter((m) => info.months.includes(m)).length;
            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-start gap-3">
                  <button type="button" className="min-w-0 flex-1 text-start" onClick={() => setEdit(c)} aria-label={t('more.editName', { name: c.name })}>
                    <div className="truncate text-base font-semibold">{c.name}</div>
                    <div className={`${smallCls} ${mutedCls}`}>
                      <Money settings={s} value={c.monthlyAmount} /> × {c.members} = <Money settings={s} value={info.pot} />
                    </div>
                  </button>
                  <span className={`shrink-0 rounded-full bg-slate-100 px-2.5 py-1 ${smallCls} font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300`} dir="ltr">
                    {paidCount}/{c.members}
                  </span>
                </div>
                <p className={`mt-2 text-sm font-medium ${info.payoutIn === 0 && !c.received ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-200'}`}>
                  <Star className="me-1 inline h-4 w-4 align-[-2px] text-amber-500" strokeWidth={1.75} aria-hidden="true" />
                  {baari}
                </p>

                <p className={`mt-3 text-sm ${mutedCls}`}>{lang==='en' ? 'Tap a month to tick or untick it. This does not change your balance.' : lang==='ur' ? 'مہینے پر دبانے سے صرف نشان بدلتا ہے، بیلنس نہیں۔' : 'Mahine par tap se sirf nishan badalta hai, balance nahi.'}</p>
                <div className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-12" role="group" aria-label={t('more.monthTicks')}>
                  {info.months.map((m, i) => {
                    const paid = c.paidMonths.includes(m);
                    const isNow = i === info.currentIndex;
                    const isMine = m === c.myPayoutMonth;
                    return (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={paid}
                        aria-label={`${monthLabel(m, lang)}: ${paid ? t('more.paid') : t('more.notPaid')}${isMine ? ` · ${t('more.yourTurn')}` : ''}`}
                        onClick={() => toggleMonth(c, m)}
                        className={`relative flex h-11 flex-col items-center justify-center rounded-xl border text-[0.75rem] font-semibold leading-tight ${
                          paid
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : isNow
                              ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
                              : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                        }`}
                      >
                        {paid ? <Check className="h-4 w-4" strokeWidth={2.25} /> : <span>{monthLabel(m, lang, true).split(' ')[0]}</span>}
                        {isMine && <Star className="absolute -top-1.5 end-0.5 h-3.5 w-3.5 fill-amber-400 text-amber-500" strokeWidth={1.5} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>

                {(info.dueThisMonth || (info.payoutIn === 0 && !c.received)) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {info.dueThisMonth && (
                      <Btn
                        className="flex-1"
                        onClick={() => recordPayment(c)}
                      >
                        {lang==='en'?'Record expense':lang==='ur'?'خرچہ لکھیں':'Kharcha likhein'} · {money(s,c.monthlyAmount)}
                        {dueDay ? ` · ${t('more.dayN', { n: dueDay })}` : ''}
                      </Btn>
                    )}
                    {info.payoutIn === 0 && !c.received && (
                      <Btn variant="secondary" className="flex-1" onClick={() => committeeMoney(data, c, 'receive', month, money(s, info.pot, { noHide: true }))}>
                        {t('more.markReceived')}
                      </Btn>
                    )}
                  </div>
                )}
                {info.finished && <p className={`mt-2 ${smallCls} ${mutedCls}`}>{t('more.committeeFinished')}</p>}
              </Card>
            );
          })}
          <p className={`px-1 ${smallCls} ${mutedCls}`}>{t('more.tickHint')}</p>
        </div>
      )}
      <CommitteeSheet data={data} edit={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function MonthSelect({ value, onChange, from, count, label }: { value: string; onChange: (v: string) => void; from: string; count: number; label: string }) {
  const lang = useLang();
  const opts = Array.from({ length: count }, (_, i) => addMonths(from, i));
  return (
    <Select value={value} onChange={onChange} ariaLabel={label}>
      {opts.map((m) => (
        <option key={m} value={m}>
          {monthLabel(m, lang)}
        </option>
      ))}
    </Select>
  );
}

function CommitteeSheet({ data, edit, onClose }: { data: AppData; edit: Committee | 'new' | null; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const [prev, setPrev] = useState<Committee | 'new' | null>(null);
  const [name, setName] = useState('');
  const [amt, setAmt] = useState('');
  const [members, setMembers] = useState('10');
  const [start, setStart] = useState(localMonth());
  const [payout, setPayout] = useState('');
  const [dueDay, setDueDay] = useState('5');
  const [accId, setAccId] = useState('');
  if (edit !== prev) {
    setPrev(edit);
    if (edit === 'new') {
      setName(t('more.committeeDefaultName'));
      setAmt('');
      setMembers('10');
      setStart(localMonth());
      setPayout('');
      setDueDay('5');
      setAccId(String(data.accounts[0]?.id ?? ''));
    } else if (edit) {
      setName(edit.name);
      setAmt(String(edit.monthlyAmount || ''));
      setMembers(String(edit.members));
      setStart(edit.startMonth);
      setPayout(edit.myPayoutMonth ?? '');
      setDueDay(String(edit.dueDay ?? 5));
      setAccId(String(edit.accountId ?? data.accounts[0]?.id ?? ''));
    }
  }
  if (!edit) return null;
  const isNew = edit === 'new';
  const n = Math.max(2, Math.min(60, Number(members) || 0));
  const startFrom = addMonths(localMonth(), -24);

  const save = async () => {
    const a = parseAmount(amt);
    if (!name.trim()) {
      toastError(t('more.enterName'));
      return;
    }
    if (!(a > 0)) {
      toastError(t('more.enterAmount'));
      return;
    }
    const end = addMonths(start, n - 1);
    const row = {
      name: name.trim(),
      monthlyAmount: a,
      members: n,
      startMonth: start,
      myPayoutMonth: payout && payout >= start && payout <= end ? payout : undefined,
      dueDay: Math.max(1, Math.min(31, Number(dueDay) || 1)),
      accountId: accId ? Number(accId) : undefined,
    };
    const ok = await tryWrite(async () => {
      if (isNew) await db.committees.add({ ...row, paidMonths: [], active: true, received: false });
      else if (edit.id != null) await db.committees.update(edit.id, row);
    }, t('common.saveFailed'));
    if (ok) onClose();
  };
  const remove = async () => {
    if (isNew || edit.id == null) return;
    const id = edit.id;
    const copy = { ...edit };
    const ok = await tryWrite(() => db.committees.delete(id), t('common.saveFailed'));
    if (!ok) return;
    onClose();
    showUndo(t('more.removedName', { name: edit.name }), () => db.committees.put(copy).then(() => undefined), { label: t('common.undo') });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      size="full"
      title={isNew ? t('more.newCommittee') : t('more.editCommittee')}
      footer={
        <div className="flex gap-2">
          {!isNew && <Btn variant="danger" onClick={remove}>{t('common.delete')}</Btn>}
          <Btn className="flex-1" onClick={save}>{t('common.save')}</Btn>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        <Field label={t('more.name')}>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('more.monthlyAmount')}>
            <AmountInput value={amt} onChange={setAmt} settings={data.settings} ariaLabel={t('more.monthlyAmount')} />
          </Field>
          <Field label={t('more.members')}>
            <input inputMode="numeric" dir="ltr" className={`${inputCls} tabular-nums`} value={members} onChange={(e) => setMembers(e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </Field>
        </div>
        {parseAmount(amt) > 0 && (
          <p className={`${smallCls} ${mutedCls}`}>
            {t('more.potLine')} <Money settings={data.settings} value={parseAmount(amt) * n} className="font-semibold text-slate-900 dark:text-white" />
          </p>
        )}
        <Field label={t('more.startMonth')}>
          <MonthSelect value={start} onChange={setStart} from={startFrom} count={37} label={t('more.startMonth')} />
        </Field>
        <Field label={t('more.myPayoutMonth')} hint={t('more.myPayoutHint')}>
          <Select value={payout} onChange={setPayout} ariaLabel={t('more.myPayoutMonth')}>
            <option value="">{t('more.notKnownYet')}</option>
            {Array.from({ length: n }, (_, i) => addMonths(start, i)).map((m, i) => (
              <option key={m} value={m}>
                {t('more.turnN', { n: i + 1 })} · {monthLabel(m, lang)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('more.dueDay')}>
            <Select value={dueDay} onChange={setDueDay} ariaLabel={t('more.dueDay')}>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {t('more.dayN', { n: i + 1 })}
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
      </div>
    </Sheet>
  );
}
