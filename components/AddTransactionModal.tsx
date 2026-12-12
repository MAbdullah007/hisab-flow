'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Camera,
  Check,
  Delete,
  Mic,
  MicOff,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { computeAccountBalances, db, formatCompactNumber } from '@/lib/db';
import { CATEGORY_ICON_NAMES, COLOR_PALETTE, DynamicIcon } from '@/lib/icons';
import {
  compressReceiptImage,
  getTitleSuggestions,
  parseSmartVoiceEntry,
} from '@/lib/smart-suggest';
import type {
  Account,
  Category,
  TitleSuggestion,
  Transaction,
  TransactionType,
} from '@/lib/types';

interface Props {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[];
  currency: string;
  editingTx?: Transaction | null;
  defaultDate?: string;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

const PRESET_EXTRA_CATEGORIES: Array<Omit<Category, 'id'>> = [
  { name: 'Entertainment', type: 'expense', icon: 'Music', color: '#8b5cf6' },
  { name: 'Repairs & Maint.', type: 'expense', icon: 'Wrench', color: '#f97316' },
  { name: 'Travel & Trips', type: 'expense', icon: 'Plane', color: '#06b6d4' },
  { name: 'Clothing', type: 'expense', icon: 'ShoppingBag', color: '#ec4899' },
  { name: 'Haircut & Salon', type: 'expense', icon: 'Scissors', color: '#f43f5e' },
  { name: 'Electronics', type: 'expense', icon: 'Laptop', color: '#3b82f6' },
  { name: 'Office Expense', type: 'expense', icon: 'Briefcase', color: '#64748b' },
  { name: 'Charity / Zakat', type: 'expense', icon: 'HandCoins', color: '#10b981' },
  { name: 'Friends & Outing', type: 'expense', icon: 'Users', color: '#f59e0b' },
  { name: 'Vegetables & Fruit', type: 'expense', icon: 'ShoppingCart', color: '#84cc16' },
  { name: 'Vehicle / Bike', type: 'expense', icon: 'Car', color: '#6366f1' },
  { name: 'Internet / WiFi', type: 'expense', icon: 'Smartphone', color: '#0ea5e9' },
  { name: 'Investments', type: 'income', icon: 'TrendingUp', color: '#10b981' },
  { name: 'Rental Income', type: 'income', icon: 'Home', color: '#3b82f6' },
  { name: 'Gift Received', type: 'income', icon: 'Gift', color: '#ec4899' },
  { name: 'Refund / Cashback', type: 'income', icon: 'Coins', color: '#f59e0b' },
];

function evaluateExpression(expr: string): number {
  const cleaned = expr.replace(/[^0-9+\-*/.]/g, '');
  if (!cleaned) return 0;
  try {
    const tokens = cleaned.match(/(\d+(\.\d+)?|[+\-*/])/g);
    if (!tokens || tokens.length === 0) return 0;

    const stack: (number | string)[] = [];
    let i = 0;
    while (i < tokens.length) {
      const tok = tokens[i];
      if (tok === '*' || tok === '/') {
        const prev = Number(stack.pop() ?? 0);
        const next = Number(tokens[i + 1] ?? 0);
        stack.push(tok === '*' ? prev * next : next === 0 ? 0 : prev / next);
        i += 2;
      } else if (tok === '+' || tok === '-') {
        stack.push(tok);
        i += 1;
      } else {
        stack.push(parseFloat(tok));
        i += 1;
      }
    }

    let result = Number(stack[0] ?? 0);
    for (let j = 1; j < stack.length; j += 2) {
      const op = stack[j];
      const val = Number(stack[j + 1] ?? 0);
      if (op === '+') result += val;
      else if (op === '-') result -= val;
    }
    return Number.isFinite(result) ? Math.round(result * 100) / 100 : 0;
  } catch {
    return 0;
  }
}

export function AddTransactionModal({
  open,
  onClose,
  categories,
  accounts,
  transactions,
  currency,
  editingTx,
  defaultDate,
}: Props) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toTimeString().slice(0, 5);

  const [type, setType] = useState<TransactionType>('expense');
  const [amountExpr, setAmountExpr] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<number | undefined>(undefined);
  const [accountId, setAccountId] = useState<number>(accounts[0]?.id ?? 1);
  const [toAccountId, setToAccountId] = useState<number>(
    accounts[1]?.id ?? accounts[0]?.id ?? 1
  );
  const [date, setDate] = useState(defaultDate || todayStr);
  const [time, setTime] = useState(nowTime);
  const [receiptImage, setReceiptImage] = useState<string | undefined>(undefined);
  const [showCalc, setShowCalc] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick "+ New Category" sheet
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('Tag');
  const [newCatColor, setNewCatColor] = useState(COLOR_PALETTE[0]);

  const amountInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const accountBalances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  useEffect(() => {
    if (!open) return;
    setShowCalc(false);
    setQuickCatOpen(false);
    if (editingTx) {
      setType(editingTx.type);
      setAmountExpr(String(editingTx.amount));
      setTitle(editingTx.title);
      setDescription(editingTx.description || '');
      setShowNotes(Boolean(editingTx.description));
      setCategoryId(editingTx.categoryId);
      setAccountId(editingTx.accountId);
      setToAccountId(editingTx.toAccountId ?? accounts[1]?.id ?? accounts[0]?.id ?? 1);
      setDate(editingTx.date);
      setTime(editingTx.time || '12:00');
      setReceiptImage(editingTx.receiptImage);
    } else {
      setType('expense');
      setAmountExpr('');
      setTitle('');
      setDescription('');
      setShowNotes(false);
      const firstExpense = categories.find((c) => c.type === 'expense');
      setCategoryId(firstExpense?.id);
      setAccountId(accounts[0]?.id ?? 1);
      setToAccountId(accounts[1]?.id ?? accounts[0]?.id ?? 1);
      setDate(defaultDate || new Date().toISOString().slice(0, 10));
      setTime(new Date().toTimeString().slice(0, 5));
      setReceiptImage(undefined);
    }
    setVoiceHint('');
    setTimeout(() => amountInputRef.current?.focus(), 60);
  }, [open, editingTx, defaultDate, categories, accounts]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')),
    [categories, type]
  );

  const availablePresets = useMemo(() => {
    const targetType = type === 'income' ? 'income' : 'expense';
    const existingNames = new Set(categories.map((c) => c.name.toLowerCase()));
    return PRESET_EXTRA_CATEGORIES.filter(
      (p) => p.type === targetType && !existingNames.has(p.name.toLowerCase())
    );
  }, [categories, type]);

  useEffect(() => {
    if (type !== 'transfer' && !editingTx) {
      const valid = filteredCategories.some((c) => c.id === categoryId);
      if (!valid && filteredCategories[0]?.id) {
        setCategoryId(filteredCategories[0].id);
      }
    }
  }, [type, filteredCategories, categoryId, editingTx]);

  // Only show suggestions matching current tab (Expense or Income), NEVER on Transfer
  const suggestions = useMemo(
    () =>
      type === 'transfer'
        ? []
        : getTitleSuggestions(title, transactions, type, 7),
    [title, transactions, type]
  );

  const computedAmount = useMemo(() => evaluateExpression(amountExpr), [amountExpr]);

  if (!open) return null;

  const descriptionPlaceholder =
    type === 'expense'
      ? 'Description (e.g. Lunch at café, Chaye, Uber...)'
      : type === 'income'
      ? 'Description (e.g. Salary, Freelance, Client...)'
      : 'Note (e.g. ATM Withdrawal, Bank Transfer...)';

  const applySuggestion = (s: TitleSuggestion) => {
    setTitle(s.title);
    if (s.categoryId) setCategoryId(s.categoryId);
    if (s.accountId) setAccountId(s.accountId);
    if (computedAmount === 0 && s.lastAmount > 0) {
      setAmountExpr(String(s.lastAmount));
    }
  };

  const handleCalcPress = (key: string) => {
    if (key === 'BACK') {
      setAmountExpr((prev) => (prev.length <= 1 ? '' : prev.slice(0, -1)));
      return;
    }
    if (key === 'C') {
      setAmountExpr('');
      return;
    }
    if (key === '=') {
      const val = evaluateExpression(amountExpr);
      setAmountExpr(val > 0 ? String(val) : '');
      return;
    }
    const isOp = ['+', '-', '*', '/'].includes(key);
    setAmountExpr((prev) => {
      if (!prev && !isOp && key !== '.') return key;
      const lastChar = prev.slice(-1);
      if (isOp && ['+', '-', '*', '/'].includes(lastChar)) {
        return prev.slice(0, -1) + key;
      }
      return prev + key;
    });
  };

  const handleVoiceToggle = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceHint('Voice input Chrome/Android browser mein chalta hai.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setListening(true);
    setVoiceHint('Bolien: e.g. "Chaye 250 kal Office Expense ki category mein"');

    rec.onresult = async (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      const parsed = parseSmartVoiceEntry(transcript, categories, accounts);

      if (parsed.typeHint) setType(parsed.typeHint);
      if (parsed.title) setTitle(parsed.title);
      if (parsed.amount) setAmountExpr(String(parsed.amount));
      if (parsed.matchedAccountId) setAccountId(parsed.matchedAccountId);
      if (parsed.parsedDate) setDate(parsed.parsedDate);

      let catInfo = '';
      if (parsed.matchedCategoryId) {
        setCategoryId(parsed.matchedCategoryId);
        const cname = categories.find((c) => c.id === parsed.matchedCategoryId)?.name;
        if (cname) catInfo = ` · ${cname}`;
      } else if (parsed.newCategoryName) {
        const targetType = parsed.typeHint || (type === 'income' ? 'income' : 'expense');
        const newId = await db.categories.add({
          name: parsed.newCategoryName,
          type: targetType,
          icon: 'Tag',
          color: COLOR_PALETTE[categories.length % COLOR_PALETTE.length],
        });
        setCategoryId(newId);
        catInfo = ` · New "${parsed.newCategoryName}" created`;
      }

      const dateInfo = parsed.parsedDate ? ` · ${parsed.parsedDate}` : '';
      setVoiceHint(
        `${parsed.title}${parsed.amount ? ` · ${currency} ${parsed.amount}` : ''}${catInfo}${dateInfo}`
      );
      setListening(false);
    };
    rec.onerror = () => {
      setVoiceHint('Awaaz clear nahi aayi, dobara try karein.');
      setListening(false);
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptImage(file);
      setReceiptImage(compressed);
    } catch {
      setVoiceHint('Image attach nahi ho saki.');
    }
  };

  const handleAddPresetCategory = async (preset: Omit<Category, 'id'>) => {
    const id = await db.categories.add(preset);
    setCategoryId(id);
    setQuickCatOpen(false);
  };

  const handleQuickCreateCategory = async () => {
    if (!newCatName.trim()) return;
    const id = await db.categories.add({
      name: newCatName.trim(),
      type: type === 'income' ? 'income' : 'expense',
      icon: newCatIcon,
      color: newCatColor,
    });
    setCategoryId(id);
    setNewCatName('');
    setQuickCatOpen(false);
  };

  const handleSave = async () => {
    const finalAmount = evaluateExpression(amountExpr);
    if (finalAmount <= 0) {
      setVoiceHint('Please 0 se zyada amount likhein.');
      return;
    }
    setSaving(true);
    try {
      const catName =
        categories.find((c) => c.id === categoryId)?.name ||
        (type === 'transfer' ? 'Transfer' : 'Expense');

      const payload: Omit<Transaction, 'id'> = {
        type,
        amount: finalAmount,
        title: title.trim() || catName,
        description: description.trim(),
        categoryId: type === 'transfer' ? undefined : categoryId,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        date,
        time,
        receiptImage,
        createdAt: editingTx?.createdAt ?? Date.now(),
      };

      if (editingTx?.id != null) {
        await db.transactions.update(editingTx.id, payload);
      } else {
        await db.transactions.add(payload);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (editingTx?.id != null) {
      await db.transactions.delete(editingTx.id);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-950 md:items-center md:justify-center md:bg-black/60 md:p-4">
      <div className="flex flex-col w-full h-full md:h-auto md:max-h-[92vh] md:max-w-lg md:rounded-3xl bg-white dark:bg-slate-950 shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-2xl">
            {(['expense', 'income', 'transfer'] as TransactionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl capitalize transition ${
                  type === t
                    ? t === 'expense'
                      ? 'bg-rose-500 text-white shadow-sm'
                      : t === 'income'
                      ? 'bg-emerald-500 text-white shadow-sm'
                      : 'bg-blue-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {editingTx ? (
            <button
              type="button"
              onClick={handleDelete}
              className="p-2 -mr-2 rounded-full text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              aria-label="Delete"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          ) : (
            <div className="w-9" />
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
          {/* 1. Amount FIRST at the top */}
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 rounded-2xl px-4 py-2.5 border border-slate-200/80 dark:border-slate-800">
            <span className="text-sm font-bold text-slate-400">{currency}</span>
            <input
              ref={amountInputRef}
              type="text"
              inputMode="decimal"
              value={amountExpr}
              onChange={(e) => setAmountExpr(e.target.value.replace(/[^0-9+\-*/.]/g, ''))}
              placeholder="0"
              className="flex-1 bg-transparent text-2xl font-bold text-slate-900 dark:text-white focus:outline-none placeholder:text-slate-300 dark:placeholder:text-slate-700"
            />
            {/[+\-*/]/.test(amountExpr) && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                = {computedAmount.toLocaleString()}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowCalc((v) => !v)}
              className={`p-2 rounded-xl transition ${
                showCalc
                  ? 'bg-emerald-500 text-white'
                  : 'bg-white dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
              }`}
              title="Toggle Calculator"
            >
              <Calculator className="w-4 h-4" />
            </button>
          </div>

          {/* 2. Description BELOW Amount + Speak button */}
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={descriptionPlaceholder}
                className="flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white dark:focus:bg-slate-950"
              />
              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`px-3.5 rounded-2xl flex items-center gap-1.5 text-xs font-semibold transition shrink-0 ${
                  listening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                }`}
                title="Bol kar entry karein"
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>Speak</span>
              </button>
            </div>

            {voiceHint && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 px-1 font-medium">
                {voiceHint}
              </p>
            )}

            {/* Smart Autocomplete Chips (strictly per Expense or Income) */}
            {suggestions.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                {suggestions.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => applySuggestion(s)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-medium text-slate-700 dark:text-slate-200 transition"
                  >
                    <span>{s.title}</span>
                    <span className="text-[10px] text-slate-400">×{s.count}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Expandable Extra Notes (keeps UI uncluttered) */}
            {showNotes ? (
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Extra details / notes (optional, no character limit)..."
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowNotes(true)}
                className="text-[11px] font-medium text-slate-400 hover:text-emerald-600 px-1"
              >
                + Add detailed notes
              </button>
            )}
          </div>

          {/* 3. Account Selector Pills / Transfer */}
          {type === 'transfer' ? (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-slate-50 dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  From Account
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(Number(e.target.value))}
                  className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-medium"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({currency} {formatCompactNumber(accountBalances.get(a.id!) ?? 0)})
                    </option>
                  ))}
                </select>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 mt-4" />
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  To Account
                </label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(Number(e.target.value))}
                  className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-medium"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({currency} {formatCompactNumber(accountBalances.get(a.id!) ?? 0)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div>
                <span className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Pay From / Account
                </span>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {accounts.map((acc) => {
                    const selected = acc.id === accountId;
                    const bal = acc.id != null ? accountBalances.get(acc.id) ?? 0 : 0;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => acc.id != null && setAccountId(acc.id)}
                        className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-2xl border text-left transition ${
                          selected
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div
                          className="w-7 h-7 rounded-xl flex items-center justify-center text-white"
                          style={{ backgroundColor: acc.color }}
                        >
                          <DynamicIcon name={acc.icon} className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white leading-none">
                            {acc.name}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {currency} {formatCompactNumber(bal)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Category Grid */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Category
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickCatOpen((v) => !v)}
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> New Category
                  </button>
                </div>

                {/* Preset + Custom Category Creator (with 4-4-4 Icon Grid) */}
                {quickCatOpen && (
                  <div className="mb-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                    {availablePresets.length > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 mb-2">
                          Quick Add Ready-Made Categories (1-tap)
                        </p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {availablePresets.slice(0, 8).map((p) => (
                            <button
                              key={p.name}
                              type="button"
                              onClick={() => handleAddPresetCategory(p)}
                              className="flex flex-col items-center p-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 hover:border-emerald-500 transition"
                            >
                              <div
                                className="w-7 h-7 rounded-xl flex items-center justify-center mb-1"
                                style={{ backgroundColor: `${p.color}20`, color: p.color }}
                              >
                                <DynamicIcon name={p.icon} className="w-3.5 h-3.5" />
                              </div>
                              <span className="text-[10px] font-medium text-center leading-tight line-clamp-2">
                                {p.name}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Or Create Custom Category
                      </p>
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="Category name..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_PALETTE.slice(0, 8).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setNewCatColor(c)}
                            className={`w-6 h-6 rounded-full ${
                              newCatColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      {/* 4-column Icon Grid (4-4-4) */}
                      <div className="grid grid-cols-4 gap-2 max-h-36 overflow-y-auto p-0.5">
                        {CATEGORY_ICON_NAMES.map((ic) => (
                          <button
                            key={ic}
                            type="button"
                            onClick={() => setNewCatIcon(ic)}
                            className={`p-2.5 rounded-xl border flex items-center justify-center ${
                              newCatIcon === ic
                                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
                            }`}
                          >
                            <DynamicIcon name={ic} className="w-4 h-4" />
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setQuickCatOpen(false)}
                          className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleQuickCreateCategory}
                          className="flex-1 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold"
                        >
                          Create & Select
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-2">
                  {filteredCategories.map((cat) => {
                    const selected = cat.id === categoryId;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        className={`flex flex-col items-center justify-start p-2 rounded-2xl border transition ${
                          selected
                            ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 shadow-xs'
                            : 'border-transparent bg-slate-50 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div
                          className="w-9 h-9 rounded-2xl flex items-center justify-center mb-1.5"
                          style={{
                            backgroundColor: selected ? cat.color : `${cat.color}20`,
                            color: selected ? '#ffffff' : cat.color,
                          }}
                        >
                          <DynamicIcon name={cat.icon} className="w-4 h-4" />
                        </div>
                        <span className="text-[11px] leading-tight text-center font-medium text-slate-700 dark:text-slate-200 break-words line-clamp-2">
                          {cat.name}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setQuickCatOpen(true)}
                    className="flex flex-col items-center justify-center p-2 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 hover:text-emerald-500 hover:border-emerald-500 transition"
                  >
                    <div className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center mb-1.5">
                      <Plus className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-medium">Add New</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 5. Date, Time & Receipt Photo */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-medium"
            />
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs font-medium"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleReceiptChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100"
            >
              <Camera className="w-4 h-4 text-emerald-500" />
              {receiptImage ? 'Change Receipt' : 'Receipt'}
            </button>
          </div>

          {receiptImage && (
            <div className="relative inline-block">
              <img
                src={receiptImage}
                alt="Receipt preview"
                className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 object-cover"
              />
              <button
                type="button"
                onClick={() => setReceiptImage(undefined)}
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-rose-500 text-white flex items-center justify-center shadow"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Optional Calculator Keypad */}
        {showCalc && (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-2.5">
            <div className="grid grid-cols-4 gap-1.5">
              {['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', '*', '.', '0', 'BACK', '/'].map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleCalcPress(key)}
                    className={`h-10 rounded-xl text-sm font-semibold transition active:scale-95 flex items-center justify-center ${
                      ['+', '-', '*', '/'].includes(key)
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                        : 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                    }`}
                  >
                    {key === 'BACK' ? <Delete className="w-4 h-4" /> : key}
                  </button>
                )
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5 mt-1.5">
              <button
                type="button"
                onClick={() => handleCalcPress('C')}
                className="h-9 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
              >
                CLEAR
              </button>
              <button
                type="button"
                onClick={() => handleCalcPress('=')}
                className="h-9 rounded-xl bg-slate-200 dark:bg-slate-800 text-sm font-bold"
              >
                =
              </button>
            </div>
          </div>
        )}

        {/* Clean Save Footer */}
        <div className="border-t border-slate-100 dark:border-slate-800 p-3 bg-white dark:bg-slate-950">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 active:scale-[0.99] transition disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            {editingTx ? 'Update Entry' : 'Save Entry'}
          </button>
        </div>
      </div>
    </div>
  );
}
