'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Repeat,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { computeAccountBalances, db, formatMoney } from '@/lib/db';
import { localDate, localMonth, localTime } from '@/lib/date';
import {
  deleteAccountSafely,
  deleteDebtWithUndo,
  deleteRecurringWithUndo,
} from '@/lib/ui/delete-actions';
import { tryWrite } from '@/lib/ui/toast';
import { ACCOUNT_ICON_NAMES, COLOR_PALETTE, DynamicIcon } from '@/lib/icons';
import type {
  Account,
  AccountType,
  Budget,
  Category,
  DebtRecord,
  RecurringRule,
  Transaction,
} from '@/lib/types';

interface Props {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  debts: DebtRecord[];
  recurring: RecurringRule[];
  currency: string;
  hideBalances: boolean;
}

type SubTab = 'budgets' | 'accounts' | 'udhaar' | 'recurring';

export function ReportsView({
  transactions,
  categories,
  accounts,
  budgets,
  debts,
  recurring,
  currency,
  hideBalances,
}: Props) {
  const [subTab, setSubTab] = useState<SubTab>('budgets');

  // Budget editing state
  const [editingBudgetCat, setEditingBudgetCat] = useState<number | null | undefined>(
    undefined
  ); // undefined = closed, null = overall
  const [budgetAmountInput, setBudgetAmountInput] = useState('');

  // Account modal state
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('cash');
  const [accOpening, setAccOpening] = useState('0');
  const [accIcon, setAccIcon] = useState('Wallet');
  const [accColor, setAccColor] = useState(COLOR_PALETTE[0]);

  // Debt modal state
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [debtPerson, setDebtPerson] = useState('');
  const [debtType, setDebtType] = useState<'lent' | 'borrowed'>('lent');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtNote, setDebtNote] = useState('');

  // Recurring modal state
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recType, setRecType] = useState<'expense' | 'income'>('expense');
  const [recCatId, setRecCatId] = useState<number>(categories[0]?.id ?? 1);
  const [recAccId, setRecAccId] = useState<number>(accounts[0]?.id ?? 1);

  const monthPrefix = localMonth();

  const monthSpentByCat = useMemo(() => {
    const map = new Map<number, number>();
    let total = 0;
    for (const tx of transactions) {
      if (tx.type !== 'expense' || !tx.date.startsWith(monthPrefix)) continue;
      total += tx.amount;
      if (tx.categoryId != null) {
        map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + tx.amount);
      }
    }
    return { map, total };
  }, [transactions, monthPrefix]);

  const accountBalances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  const netWorthStats = useMemo(() => {
    let assets = 0;
    let liabilities = 0;
    for (const acc of accounts) {
      if (!acc.includeInNetWorth || acc.id == null) continue;
      const bal = accountBalances.get(acc.id) ?? 0;
      if (bal >= 0) assets += bal;
      else liabilities += Math.abs(bal);
    }
    return { assets, liabilities, netWorth: assets - liabilities };
  }, [accounts, accountBalances]);

  const expenseCats = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const overallBudget = budgets.find((b) => b.categoryId === null)?.amount ?? 0;

  const saveBudget = async () => {
    if (editingBudgetCat === undefined) return;
    const val = parseFloat(budgetAmountInput) || 0;
    const existing = budgets.find((b) => b.categoryId === editingBudgetCat);
    const catId = editingBudgetCat;
    const ok = await tryWrite(async () => {
      if (val <= 0) {
        if (existing?.id != null) await db.budgets.delete(existing.id);
      } else if (existing?.id != null) {
        await db.budgets.update(existing.id, { amount: val });
      } else {
        await db.budgets.add({ categoryId: catId, amount: val });
      }
    });
    if (!ok) return;
    setEditingBudgetCat(undefined);
  };

  const saveAccount = async () => {
    if (!accName.trim()) return;
    const ok = await tryWrite(() =>
      db.accounts.add({
        name: accName.trim(),
        type: accType,
        openingBalance: parseFloat(accOpening) || 0,
        includeInNetWorth: true,
        icon: accIcon,
        color: accColor,
      })
    );
    if (!ok) return;
    setAccName('');
    setAccOpening('0');
    setAccModalOpen(false);
  };

  const saveDebt = async () => {
    const amt = parseFloat(debtAmount);
    if (!debtPerson.trim() || !amt || amt <= 0) return;
    const ok = await tryWrite(() =>
      db.debts.add({
        personName: debtPerson.trim(),
        type: debtType,
        amount: amt,
        paidAmount: 0,
        note: debtNote.trim(),
        date: localDate(),
        settled: false,
      })
    );
    if (!ok) return;
    setDebtPerson('');
    setDebtAmount('');
    setDebtNote('');
    setDebtModalOpen(false);
  };

  const saveRecurring = async () => {
    const amt = parseFloat(recAmount);
    if (!recTitle.trim() || !amt || amt <= 0) return;
    const ok = await tryWrite(() =>
      db.recurring.add({
        title: recTitle.trim(),
        amount: amt,
        type: recType,
        categoryId: recCatId,
        accountId: recAccId,
        dayOfMonth: new Date().getDate(),
      })
    );
    if (!ok) return;
    setRecTitle('');
    setRecAmount('');
    setRecModalOpen(false);
  };

  const logRecurringNow = async (rule: RecurringRule) => {
    const now = new Date();
    await tryWrite(() =>
      db.transaction('rw', db.transactions, db.recurring, async () => {
        await db.transactions.add({
          type: rule.type,
          amount: rule.amount,
          title: rule.title,
          description: 'Logged from Regular Payments',
          categoryId: rule.categoryId,
          accountId: rule.accountId,
          date: localDate(now),
          time: localTime(now),
          createdAt: now.getTime(),
        });
        if (rule.id != null) {
          await db.recurring.update(rule.id, { lastAppliedMonth: localMonth(now) });
        }
      })
    );
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {[
          { id: 'budgets', label: 'Budgets' },
          { id: 'accounts', label: 'Accounts' },
          { id: 'udhaar', label: 'Udhaar / Debts' },
          { id: 'recurring', label: 'Regular Bills' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as SubTab)}
            className={`shrink-0 px-3.5 py-2 rounded-2xl text-xs font-semibold transition ${
              subTab === t.id
                ? 'bg-slate-900 dark:bg-emerald-500 text-white'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* BUDGETS TAB */}
      {subTab === 'budgets' && (
        <div className="space-y-3">
          {/* Overall Monthly Budget */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Monthly Overall Budget
                </h3>
                <p className="text-xs text-slate-400">
                  Spent {formatMoney(monthSpentByCat.total, currency, hideBalances)}
                  {overallBudget > 0 &&
                    ` of ${formatMoney(overallBudget, currency, hideBalances)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingBudgetCat(null);
                  setBudgetAmountInput(overallBudget ? String(overallBudget) : '');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                {overallBudget > 0 ? 'Edit' : 'Set Budget'}
              </button>
            </div>
            {overallBudget > 0 && (
              <div className="space-y-1">
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      monthSpentByCat.total > overallBudget
                        ? 'bg-rose-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        (monthSpentByCat.total / overallBudget) * 100
                      )}%`,
                    }}
                  />
                </div>
                <div className="flex justify-between text-[11px] font-medium">
                  <span
                    className={
                      overallBudget - monthSpentByCat.total < 0
                        ? 'text-rose-500'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }
                  >
                    {overallBudget - monthSpentByCat.total < 0
                      ? `Exceeded by ${formatMoney(
                          Math.abs(overallBudget - monthSpentByCat.total),
                          currency,
                          hideBalances
                        )}`
                      : `Remaining: ${formatMoney(
                          overallBudget - monthSpentByCat.total,
                          currency,
                          hideBalances
                        )}`}
                  </span>
                  <span className="text-slate-400">
                    {Math.round((monthSpentByCat.total / overallBudget) * 100)}%
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Category Budgets */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {expenseCats.map((cat) => {
              const b = budgets.find((x) => x.categoryId === cat.id)?.amount ?? 0;
              const spent = (cat.id != null ? monthSpentByCat.map.get(cat.id) : 0) ?? 0;
              const pct = b > 0 ? Math.min(100, (spent / b) * 100) : 0;

              return (
                <div key={cat.id} className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: cat.color }}
                      >
                        <DynamicIcon name={cat.icon} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {cat.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Spent {formatMoney(spent, currency, hideBalances)}
                          {b > 0 && ` / ${formatMoney(b, currency, hideBalances)}`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBudgetCat(cat.id ?? null);
                        setBudgetAmountInput(b ? String(b) : '');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium shrink-0"
                    >
                      {b > 0 ? 'Edit' : '+ Limit'}
                    </button>
                  </div>
                  {b > 0 && (
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          spent > b ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ACCOUNTS TAB */}
      {subTab === 'accounts' && (
        <div className="space-y-3">
          <div className="bg-slate-900 text-white rounded-3xl p-4 border border-slate-800 space-y-3">
            <div>
              <div className="text-xs text-slate-400">Net Worth</div>
              <div className="text-2xl font-bold mt-0.5">
                {formatMoney(netWorthStats.netWorth, currency, hideBalances)}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800 text-xs">
              <div>
                <span className="text-slate-400">Assets</span>
                <div className="text-sm font-semibold text-emerald-400">
                  {formatMoney(netWorthStats.assets, currency, hideBalances)}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Liabilities</span>
                <div className="text-sm font-semibold text-rose-400">
                  {formatMoney(netWorthStats.liabilities, currency, hideBalances)}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Your Accounts
            </h3>
            <button
              type="button"
              onClick={() => setAccModalOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Account
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {accounts.map((acc) => {
              const bal = acc.id != null ? accountBalances.get(acc.id) ?? 0 : 0;
              return (
                <div
                  key={acc.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-2xl flex items-center justify-center text-white"
                      style={{ backgroundColor: acc.color }}
                    >
                      <DynamicIcon name={acc.icon} className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {acc.name}
                      </div>
                      <div className="text-[11px] uppercase text-slate-400">
                        {acc.type}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-bold ${
                        bal < 0 ? 'text-rose-500' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatMoney(bal, currency, hideBalances)}
                    </span>
                    {accounts.length > 1 && acc.id != null && (
                      <button
                        type="button"
                        onClick={() => void deleteAccountSafely(acc, accounts)}
                        className="p-1.5 text-slate-400 hover:text-rose-500"
                        aria-label="Delete account"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* UDHAAR / DEBTS TAB */}
      {subTab === 'udhaar' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-500" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Udhaar (Lent & Borrowed)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setDebtModalOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Record
            </button>
          </div>

          {debts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200/70 dark:border-slate-800">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No Udhaar records yet
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Track money you lent to friends or borrowed from someone.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {debts.map((d) => (
                <div
                  key={d.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          d.settled
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {d.personName}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          d.type === 'lent'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        }`}
                      >
                        {d.type === 'lent' ? 'To Receive' : 'To Pay'}
                      </span>
                    </div>
                    {d.note && (
                      <p className="text-xs text-slate-400 mt-0.5">{d.note}</p>
                    )}
                    <p className="text-[11px] text-slate-400">{d.date}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {formatMoney(d.amount, currency, hideBalances)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        d.id != null &&
                        void tryWrite(() => db.debts.update(d.id!, { settled: !d.settled }))
                      }
                      className={`p-1.5 rounded-lg ${
                        d.settled ? 'text-emerald-500' : 'text-slate-400 hover:text-emerald-500'
                      }`}
                      title={d.settled ? 'Mark unsettled' : 'Mark settled'}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteDebtWithUndo(d)}
                      aria-label="Delete"
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REGULAR BILLS / RECURRING TAB */}
      {subTab === 'recurring' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Repeat className="w-4 h-4 text-emerald-500" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Regular Monthly Bills / Salary
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setRecModalOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Template
            </button>
          </div>

          {recurring.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200/70 dark:border-slate-800">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No regular bills saved
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Save Rent, Internet, Gym, or Salary here and log them in 1 tap every month.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/70 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {recurring.map((r) => {
                const loggedThisMonth = r.lastAppliedMonth === monthPrefix;
                return (
                  <div
                    key={r.id}
                    className="px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {r.title}
                      </div>
                      <div className="text-xs text-slate-400">
                        {formatMoney(r.amount, currency, hideBalances)} · {r.type}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => logRecurringNow(r)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                          loggedThisMonth
                            ? 'bg-slate-100 dark:bg-slate-800 text-emerald-600'
                            : 'bg-emerald-500 text-white'
                        }`}
                      >
                        {loggedThisMonth ? 'Logged ✓' : 'Log Now'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteRecurringWithUndo(r)}
                        aria-label="Delete"
                        className="p-1.5 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Budget Modal */}
      {editingBudgetCat !== undefined && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 w-full max-w-sm space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingBudgetCat === null
                  ? 'Monthly Overall Budget'
                  : `Budget: ${categories.find((c) => c.id === editingBudgetCat)?.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingBudgetCat(undefined)}
                className="p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="number"
              autoFocus
              value={budgetAmountInput}
              onChange={(e) => setBudgetAmountInput(e.target.value)}
              placeholder="Enter amount (0 to remove)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={saveBudget}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-white font-semibold text-sm"
            >
              Save Budget
            </button>
          </div>
        </div>
      )}

      {/* Add Account Modal */}
      {accModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 w-full max-w-sm space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-500" /> New Account
              </h3>
              <button type="button" onClick={() => setAccModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="Account Name (e.g. Easypaisa, Meezan Bank)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value as AccountType)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="cash">Cash</option>
                <option value="bank">Bank</option>
                <option value="wallet">Mobile Wallet</option>
                <option value="card">Card</option>
                <option value="savings">Savings</option>
              </select>
              <input
                type="number"
                value={accOpening}
                onChange={(e) => setAccOpening(e.target.value)}
                placeholder="Opening Balance"
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-2">
              {ACCOUNT_ICON_NAMES.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setAccIcon(ic)}
                  className={`p-2 rounded-xl border ${
                    accIcon === ic ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <DynamicIcon name={ic} className="w-4 h-4" />
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.slice(0, 8).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAccColor(c)}
                  className={`w-6 h-6 rounded-full ${
                    accColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={saveAccount}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-white font-semibold text-sm"
            >
              Add Account
            </button>
          </div>
        </div>
      )}

      {/* Add Debt Modal */}
      {debtModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 w-full max-w-sm space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">New Udhaar Record</h3>
              <button type="button" onClick={() => setDebtModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['lent', 'borrowed'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDebtType(t)}
                  className={`py-2 rounded-xl text-xs font-semibold ${
                    debtType === t
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  {t === 'lent' ? 'I Lent (Lene hain)' : 'I Borrowed (Dene hain)'}
                </button>
              ))}
            </div>
            <input
              type="number"
              value={debtAmount}
              onChange={(e) => setDebtAmount(e.target.value)}
              placeholder="Amount"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              value={debtPerson}
              onChange={(e) => setDebtPerson(e.target.value)}
              placeholder="Person Name"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              value={debtNote}
              onChange={(e) => setDebtNote(e.target.value)}
              placeholder="Note (optional)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={saveDebt}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-white font-semibold text-sm"
            >
              Save Udhaar
            </button>
          </div>
        </div>
      )}

      {/* Add Recurring Modal */}
      {recModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 w-full max-w-sm space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">New Regular Bill / Salary</h3>
              <button type="button" onClick={() => setRecModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setRecType(t)}
                  className={`py-2 rounded-xl text-xs font-semibold capitalize ${
                    recType === t
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              placeholder="Title (e.g. House Rent, Internet, Salary)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <input
              type="number"
              value={recAmount}
              onChange={(e) => setRecAmount(e.target.value)}
              placeholder="Amount"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <select
              value={recCatId}
              onChange={(e) => setRecCatId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
            >
              {categories
                .filter((c) => c.type === recType)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
            <select
              value={recAccId}
              onChange={(e) => setRecAccId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={saveRecurring}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-white font-semibold text-sm"
            >
              Save Template
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
