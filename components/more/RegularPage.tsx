'use client';

import React, { useState } from 'react';
import { CalendarClock, Check, Plus } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { localMonth } from '@/lib/date';
import { DynamicIcon } from '@/lib/icons';
import { useT } from '@/lib/i18n';
import type { RecurringRule } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { logRuleNow } from '@/lib/auto-add';
import { deleteRecurringWithUndo } from '@/lib/ui/delete-actions';
import { showUndo, toastError, tryWrite } from '@/lib/ui/toast';
import { AmountInput, Btn, Card, EmptyState, Field, Money, PageHeader, Segmented, Select, Toggle, inputCls, money, mutedCls, parseAmount, smallCls } from './ui';

export function RegularPage({ data, onBack }: { data: AppData; onBack: () => void }) {
  const t = useT();
  const s = data.settings;
  const [edit, setEdit] = useState<RecurringRule | 'new' | null>(null);
  const month = localMonth();
  const catById = new Map(data.categories.map((c) => [c.id, c]));
  const rules = [...data.recurring].sort((a, b) => a.dayOfMonth - b.dayOfMonth);

  const setAuto = async (r: RecurringRule, v: boolean) => {
    if (r.id == null) return;
    const id = r.id;
    await tryWrite(() => db.recurring.update(id, { autoAdd: v }), t('common.saveFailed'));
  };

  const logNow = async (r: RecurringRule) => {
    if (r.id == null) return;
    const before = r.lastAppliedMonth;
    const ruleId = r.id;
    try {
      const txId = await logRuleNow(ruleId);
      showUndo(
        t('more.loggedNow', { title: r.title, amount: money(s, r.amount, { noHide: true }) }),
        async () => {
          await db.transaction('rw', db.transactions, db.recurring, async () => {
            if (txId != null) await db.transactions.delete(txId);
            await db.recurring.update(ruleId, { lastAppliedMonth: before });
          });
        },
        { label: t('common.undo') }
      );
    } catch {
      toastError(t('common.saveFailed'));
    }
  };

  return (
    <div>
      <PageHeader
        title={t('more.regularTitle')}
        subtitle={t('more.regularSub')}
        onBack={onBack}
        action={
          <Btn variant="ghost" onClick={() => setEdit('new')}>
            <Plus className="h-5 w-5" strokeWidth={1.75} /> {t('more.newRegular')}
          </Btn>
        }
      />
      {rules.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-7 w-7" strokeWidth={1.75} />}
          title={t('more.regularEmptyTitle')}
          body={t('more.regularEmptyBody')}
          action={<Btn onClick={() => setEdit('new')}>{t('more.newRegular')}</Btn>}
        />
      ) : (
        <div className="space-y-2.5">
          {rules.map((r) => {
            const cat = catById.get(r.categoryId);
            const done = r.lastAppliedMonth === month;
            return (
              <Card key={r.id} className="p-3.5">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => setEdit(r)} className="flex min-w-0 flex-1 items-center gap-3 text-start" aria-label={t('more.editName', { name: r.title })}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: `${cat?.color ?? '#64748b'}22`, color: cat?.color ?? '#64748b' }}>
                      <DynamicIcon name={cat?.icon ?? 'Tag'} className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.title}</span>
                      <span className={`block ${smallCls} ${mutedCls}`}>
                        {t('more.everyMonthOn', { n: r.dayOfMonth })} · <Money settings={s} value={r.amount} className={r.type === 'income' ? 'text-emerald-700 dark:text-emerald-400' : ''} />
                      </span>
                    </span>
                  </button>
                  {done ? (
                    <span className={`inline-flex items-center gap-1 ${smallCls} font-medium text-emerald-700 dark:text-emerald-400`}>
                      <Check className="h-4 w-4" strokeWidth={2} /> {t('more.addedThisMonth')}
                    </span>
                  ) : (
                    <Btn variant="secondary" onClick={() => logNow(r)}>
                      {t('more.logNow')}
                    </Btn>
                  )}
                </div>
                <div className="mt-1 border-t border-slate-100 pt-1 dark:border-slate-800">
                  <Toggle checked={r.autoAdd === true} onChange={(v) => setAuto(r, v)} label={t('more.autoAdd')} description={t('more.autoAddSub', { n: r.dayOfMonth })} />
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <RuleSheet data={data} edit={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function RuleSheet({ data, edit, onClose }: { data: AppData; edit: RecurringRule | 'new' | null; onClose: () => void }) {
  const t = useT();
  const [prev, setPrev] = useState<RecurringRule | 'new' | null>(null);
  const [title, setTitle] = useState('');
  const [amt, setAmt] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [catId, setCatId] = useState('');
  const [accId, setAccId] = useState('');
  const [day, setDay] = useState('1');
  const [auto, setAuto] = useState(true);

  const catsOf = (ty: 'expense' | 'income') => data.categories.filter((c) => c.type === ty);
  if (edit !== prev) {
    setPrev(edit);
    if (edit === 'new') {
      setTitle('');
      setAmt('');
      setType('expense');
      setCatId(String(catsOf('expense')[0]?.id ?? ''));
      setAccId(String(data.accounts[0]?.id ?? ''));
      setDay(String(new Date().getDate()));
      setAuto(true);
    } else if (edit) {
      setTitle(edit.title);
      setAmt(String(edit.amount));
      setType(edit.type);
      setCatId(String(edit.categoryId));
      setAccId(String(edit.accountId));
      setDay(String(edit.dayOfMonth));
      setAuto(edit.autoAdd === true);
    }
  }
  if (!edit) return null;
  const isNew = edit === 'new';

  const save = async () => {
    const n = parseAmount(amt);
    if (!title.trim()) {
      toastError(t('more.enterName'));
      return;
    }
    if (!(n > 0)) {
      toastError(t('more.enterAmount'));
      return;
    }
    const dayOfMonth = Math.max(1, Math.min(31, Number(day) || 1));
    const row = { title: title.trim(), amount: n, type, categoryId: Number(catId), accountId: Number(accId), dayOfMonth, autoAdd: auto };
    const ok = await tryWrite(async () => {
      if (isNew) {
        // If the day already passed this month, assume it is handled; start from next month.
        const today = new Date().getDate();
        await db.recurring.add({ ...row, lastAppliedMonth: dayOfMonth < today ? localMonth() : undefined });
      } else if (edit.id != null) await db.recurring.update(edit.id, row);
    }, t('common.saveFailed'));
    if (ok) onClose();
  };
  const remove = async () => {
    if (isNew) return;
    if (await deleteRecurringWithUndo(edit)) onClose();
  };
  const dayNum = Number(day) || 1;
  const startsNext = isNew && dayNum < new Date().getDate();

  return (
    <Sheet
      open
      onClose={onClose}
      size="full"
      title={isNew ? t('more.newRegular') : t('more.editRegular')}
      footer={
        <div className="flex gap-2">
          {!isNew && <Btn variant="danger" onClick={remove}>{t('common.delete')}</Btn>}
          <Btn className="flex-1" onClick={save}>{t('common.save')}</Btn>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        <Segmented
          ariaLabel={t('more.type')}
          value={type}
          onChange={(v) => {
            setType(v);
            setCatId(String(catsOf(v)[0]?.id ?? ''));
          }}
          options={[
            { value: 'expense', label: t('common.expense') },
            { value: 'income', label: t('common.income') },
          ]}
        />
        <Field label={t('more.name')}>
          <input data-autofocus className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} placeholder={t('more.regularNamePh')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('more.amount')}>
            <AmountInput value={amt} onChange={setAmt} settings={data.settings} ariaLabel={t('more.amount')} />
          </Field>
          <Field label={t('more.whichDay')}>
            <Select value={day} onChange={setDay} ariaLabel={t('more.whichDay')}>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {t('more.dayN', { n: i + 1 })}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('more.category')}>
            <Select value={catId} onChange={setCatId} ariaLabel={t('more.category')}>
              {catsOf(type).map((c) => (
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
        <Toggle checked={auto} onChange={setAuto} label={t('more.autoAdd')} description={t('more.autoAddSub', { n: dayNum })} />
        {startsNext && auto && <p className={`${smallCls} ${mutedCls}`}>{t('more.startsNextMonth')}</p>}
        {dayNum > 28 && <p className={`${smallCls} ${mutedCls}`}>{t('more.shortMonthHint')}</p>}
      </div>
    </Sheet>
  );
}
