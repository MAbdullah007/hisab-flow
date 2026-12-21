'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Target } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { localMonth } from '@/lib/date';
import { DynamicIcon } from '@/lib/icons';
import { useLang, useT } from '@/lib/i18n';
import type { Budget } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { showUndo, toastError, tryWrite } from '@/lib/ui/toast';
import {
  AmountInput,
  Btn,
  Card,
  EmptyState,
  Field,
  Money,
  PageHeader,
  Ring,
  SectionTitle,
  Select,
  Toggle,
  addMonths,
  daysInMonth,
  mutedCls,
  parseAmount,
  smallCls,
} from './ui';
import { categoryLabel } from '@/lib/categories';

export interface BudgetLine {
  budget: Budget;
  limit: number; // with rollover
  carry: number;
  spent: number;
  pct: number;
}

/** Budget usage for a month (shared with the hub tile). */
export function computeBudgets(data: AppData, month = localMonth()): BudgetLine[] {
  const prev = addMonths(month, -1);
  const parents = new Map(data.categories.map(c => [c.id,c.parentId]));
  const spentBy = new Map<string, number>(); // `${month}|${catId|all}`
  for (const tx of data.transactions) {
    if (tx.type !== 'expense') continue;
    const m = tx.date.slice(0, 7);
    if (m !== month && m !== prev) continue;
    const k1 = `${m}|all`;
    spentBy.set(k1, (spentBy.get(k1) ?? 0) + tx.amount);
    if (tx.categoryId != null) {
      const k2 = `${m}|${tx.categoryId}`;
      spentBy.set(k2, (spentBy.get(k2) ?? 0) + tx.amount);
      const parent = parents.get(tx.categoryId);
      if (parent != null && parent !== tx.categoryId) {
        const key = m + '|' + parent;
        spentBy.set(key,(spentBy.get(key) ?? 0) + tx.amount);
      }
    }
  }
  return data.budgets
    .filter((b) => b.amount > 0)
    .map((b) => {
      const key = b.categoryId == null ? 'all' : String(b.categoryId);
      const spent = spentBy.get(`${month}|${key}`) ?? 0;
      const carry = b.rollover ? b.amount - (spentBy.get(`${prev}|${key}`) ?? 0) : 0;
      const limit = Math.max(0, b.amount + carry);
      return { budget: b, limit, carry, spent, pct: limit > 0 ? spent / limit : spent > 0 ? 2 : 0 };
    });
}

type Editing = { categoryId: number | null; budget?: Budget } | null;

export function BudgetsPage({ data, onBack }: { data: AppData; onBack: () => void }) {
  const t = useT();
  const s = data.settings;
  const lines = useMemo(() => computeBudgets(data), [data]);
  const overall = lines.find((l) => l.budget.categoryId == null);
  const perCat = lines.filter((l) => l.budget.categoryId != null).sort((a, b) => b.pct - a.pct);
  const [editing, setEditing] = useState<Editing>(null);

  const month = localMonth();
  const today = new Date().getDate();
  const daysLeft = daysInMonth(month) - today + 1;
  const catById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  return (
    <div>
      <PageHeader
        title={t('more.budgetsTitle')}
        subtitle={t('more.budgetsSub')}
        onBack={onBack}
        action={
          <Btn variant="ghost" onClick={() => setEditing({categoryId:null,budget:overall?.budget})}>
            {t('more.monthlyLimit')}
          </Btn>
        }
      />

      {/* Overall */}
      {overall ? (
        <Card className="p-4">
          <button type="button" className="flex w-full items-center gap-4 text-start" onClick={() => setEditing({ categoryId: null, budget: overall.budget })}>
            <Ring pct={overall.pct} size={84} stroke={9} label={t('more.pctUsed', { pct: Math.round(overall.pct * 100) })}>
              <span className="text-base font-bold tabular-nums" dir="ltr">{Math.round(overall.pct * 100)}%</span>
            </Ring>
            <span className="min-w-0 flex-1">
              <span className={`block ${smallCls} ${mutedCls}`}>{t('more.overallBudget')}</span>
              <span className="block text-lg font-semibold">
                <Money settings={s} value={overall.spent} /> <span className={`${smallCls} ${mutedCls}`}>/ <Money settings={s} value={overall.limit} /></span>
              </span>
              {overall.spent <= overall.limit ? (
                <span className={`block ${smallCls} text-emerald-700 dark:text-emerald-400`}>
                  <Money settings={s} value={overall.limit - overall.spent} /> {t('more.leftWord')} ·{' '}
                  {t('more.daysLeft', { n: daysLeft })} · <Money settings={s} value={(overall.limit - overall.spent) / Math.max(1, daysLeft)} /> {t('more.perDay')}
                </span>
              ) : (
                <span className={`block ${smallCls} font-medium text-red-700 dark:text-red-400`}>
                  <Money settings={s} value={overall.spent - overall.limit} /> {t('more.overBy')}
                </span>
              )}
              {overall.budget.rollover && overall.carry !== 0 && (
                <span className={`block ${smallCls} ${mutedCls}`}>
                  {t('more.carryLine')} <Money settings={s} value={overall.carry} signed />
                </span>
              )}
            </span>
          </button>
        </Card>
      ) : (
        <Card className="flex items-center gap-3 p-4">
          <Target className="h-8 w-8 shrink-0 text-emerald-600" strokeWidth={1.75} />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{t('more.noOverallTitle')}</div>
            <div className={`${smallCls} ${mutedCls}`}>{t('more.noOverallBody')}</div>
          </div>
          <Btn onClick={() => setEditing({ categoryId: null })}>{t('more.setIt')}</Btn>
        </Card>
      )}

      <SectionTitle>{t('more.categoryLimits')}</SectionTitle>
      {perCat.length === 0 ? (
        <EmptyState
          icon={<Target className="h-7 w-7" strokeWidth={1.75} />}
          title={t('more.noCatBudgetsTitle')}
          body={t('more.noCatBudgetsBody')}
          action={
            <Btn onClick={() => setEditing({ categoryId: -1 })}>
              <Plus className="h-5 w-5" strokeWidth={1.75} /> {t('more.addLimit')}
            </Btn>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {perCat.map((l) => {
            const cat = catById.get(l.budget.categoryId as number);
            return (
              <Card key={l.budget.id} className="p-0">
                <button
                  type="button"
                  onClick={() => setEditing({ categoryId: l.budget.categoryId, budget: l.budget })}
                  className="flex w-full flex-col items-center gap-2 p-4 text-center"
                >
                  <Ring pct={l.pct} size={64} label={t('more.pctUsed', { pct: Math.round(l.pct * 100) })}>
                    <DynamicIcon name={cat?.icon ?? 'Tag'} className="h-5 w-5" style={{ color: cat?.color }} />
                  </Ring>
                  <span className="w-full truncate text-sm font-semibold">{cat ? categoryLabel(cat, data.categories) : t('more.unknown')}</span>
                  <span className={`${smallCls} ${l.pct > 1 ? 'font-medium text-red-700 dark:text-red-400' : mutedCls}`}>
                    <Money settings={s} value={l.spent} compact /> / <Money settings={s} value={l.limit} compact />
                  </span>
                </button>
              </Card>
            );
          })}
        </div>
      )}

      <BudgetSheet data={data} editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function BudgetSheet({ data, editing, onClose }: { data: AppData; editing: Editing; onClose: () => void }) {
  const t = useT();
  const open = editing != null;
  const [prevKey, setPrevKey] = useState<string>('');
  const [amount, setAmount] = useState('');
  const lang = useLang();
  const [rollover, setRollover] = useState(false);
  const [catId, setCatId] = useState<string>('');

  const taken = new Set(data.budgets.filter((b) => b.categoryId != null).map((b) => b.categoryId));
  const freeCats = data.categories.filter((c) => c.type === 'expense' && c.id != null && !taken.has(c.id));

  // reset the form when a different budget is opened (state adjusted during render, no effect)
  const key = editing ? `${editing.categoryId}|${editing.budget?.id ?? 'new'}` : '';
  if (key !== prevKey) {
    setPrevKey(key);
    if (editing) {
      setAmount(editing.budget ? String(editing.budget.amount) : '');
      setRollover(!!editing.budget?.rollover);
      setCatId(editing.categoryId === -1 ? String(freeCats[0]?.id ?? '') : String(editing.categoryId ?? ''));
    }
  }
  if (!editing) return null;

  const isNewCat = editing.categoryId === -1;
  const cat = data.categories.find((c) => c.id === (isNewCat ? Number(catId) : editing.categoryId));
  const title = editing.categoryId === null ? t('more.overallBudget') : isNewCat ? t('more.addLimit') : cat ? categoryLabel(cat, data.categories) : '';

  const save = async () => {
    const val = parseAmount(amount);
    if (!(val > 0)) {
      toastError(t('more.enterAmount'));
      return;
    }
    const categoryId = editing.categoryId === null ? null : isNewCat ? Number(catId) : editing.categoryId;
    if (isNewCat && !(categoryId! > 0)) {
      toastError(t('more.pickCategory'));
      return;
    }
    const existing = data.budgets.find((b) => b.categoryId === categoryId);
    const ok = await tryWrite(async () => {
      if (existing?.id != null) await db.budgets.update(existing.id, { amount: val, rollover });
      else await db.budgets.add({ categoryId, amount: val, rollover });
    }, t('common.saveFailed'));
    if (ok) onClose();
  };

  const remove = async () => {
    const b = editing.budget;
    if (b?.id == null) return;
    const id = b.id;
    const ok = await tryWrite(() => db.budgets.delete(id), t('common.saveFailed'));
    if (!ok) return;
    onClose();
    showUndo(t('more.limitRemoved'), () => db.budgets.put({ ...b, id }).then(() => undefined), { label: t('common.undo') });
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={onClose}>{t('common.cancel')}</Btn>
          {editing.budget && (
            <Btn variant="danger" onClick={remove}>
              {t('more.removeLimit')}
            </Btn>
          )}
          <Btn className="flex-1" onClick={save}>
            {t('common.save')}
          </Btn>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        {isNewCat && (
          <Field label={t('more.category')}>
            {freeCats.length ? (
              <Select value={catId} onChange={setCatId} ariaLabel={t('more.category')}>
                {freeCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            ) : (
              <p className={`${smallCls} ${mutedCls}`}>{t('more.allCatsHaveLimits')}</p>
            )}
          </Field>
        )}
        <Field label={t('more.monthlyLimit')}>
          <AmountInput value={amount} onChange={setAmount} settings={data.settings} autoFocus ariaLabel={t('more.monthlyLimit')} />
        </Field>
        <Toggle checked={rollover} onChange={setRollover} label={t('more.rollover')+' · '+(lang==='ur' ? (rollover?'چالو':'بند') : (rollover?'On':'Off'))} description={t('more.rolloverSub')} />
      </div>
    </Sheet>
  );
}
