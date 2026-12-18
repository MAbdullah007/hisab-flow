'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Calendar,
  Camera,
  Check,
  Delete,
  Mic,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeAccountBalances,
  db,
  deleteReceipt,
  formatCompactNumber,
  getReceipt,
  setReceipt,
} from '@/lib/db';
import { localDate, localTime } from '@/lib/date';
import { deleteTransactionWithUndo } from '@/lib/ui/delete-actions';
import { safeWrite, toastError } from '@/lib/ui/toast';
import { COLOR_PALETTE, DynamicIcon, ICON_GROUPS } from '@/lib/icons';
import {
  compressReceiptImage,
  formatReadableDate,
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
  /** Start voice input right after opening (home-screen "Voice entry" shortcut). */
  autoStartVoice?: boolean;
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
  autoStartVoice = false,
}: Props) {
  const todayStr = localDate();
  const nowTime = localTime();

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

  // WhatsApp-style Voice Recording State
  const [listening, setListening] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [voiceHint, setVoiceHint] = useState('');
  const [saving, setSaving] = useState(false);

  // Dedicated "+ New Category" Modal
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('Tag');
  const [newCatColor, setNewCatColor] = useState(COLOR_PALETTE[0]);

  const amountInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const autoVoiceDone = useRef(false);

  const accountBalances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  useEffect(() => {
    if (!listening) {
      setRecSeconds(0);
      return;
    }
    const timer = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [listening]);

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
      if (editingTx.hasReceipt && editingTx.id != null) {
        const txId = editingTx.id;
        getReceipt(txId)
          .then((data) => {
            if (data) setReceiptImage(data);
          })
          .catch(() => {});
      }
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
      setDate(defaultDate || localDate());
      setTime(localTime());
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

  const suggestions = useMemo(
    () =>
      type === 'transfer'
        ? []
        : getTitleSuggestions(title, transactions, type, 7),
    [title, transactions, type]
  );

  const computedAmount = useMemo(() => evaluateExpression(amountExpr), [amountExpr]);

  // Home-screen "Voice entry" shortcut: start listening once after opening.
  useEffect(() => {
    if (!open || !autoStartVoice || autoVoiceDone.current) return;
    const t = setTimeout(() => {
      autoVoiceDone.current = true;
      // Same path as tapping "Speak" (button carries data-voice-start).
      document.querySelector<HTMLButtonElement>('[data-voice-start]')?.click();
    }, 350);
    return () => clearTimeout(t);
  }, [open, autoStartVoice]);

  if (!open) return null;

  const descriptionPlaceholder =
    type === 'expense'
      ? 'Description (e.g. Lunch, Chaye, Uber...)'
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
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setListening(true);
    setVoiceHint('Listening...');
    let handledFinal = false;

    rec.onresult = async (event) => {
      const res = event.results[event.results.length - 1];
      const transcript = res?.[0]?.transcript || '';
      if (!transcript) return;
      // Show live interim text as user speaks
      setVoiceHint(`"${transcript}"`);
      if (!(res as unknown as { isFinal?: boolean }).isFinal && event.results.length > 0) {
        // Wait for final result if browser supports isFinal
        const isFinalFlag = (res as unknown as { isFinal?: boolean }).isFinal;
        if (isFinalFlag === false) return;
      }
      handledFinal = true;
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
        const targetType =
          parsed.typeHint === 'income' ? 'income' : 'expense';
        const newId = await safeWrite(() =>
          db.categories.add({
            name: parsed.newCategoryName as string,
            type: targetType,
            icon: 'Tag',
            color: COLOR_PALETTE[categories.length % COLOR_PALETTE.length],
          })
        );
        if (newId != null) setCategoryId(newId);
        catInfo = ` · New "${parsed.newCategoryName}" created`;
      }

      const dateInfo = parsed.parsedDate
        ? ` · ${formatReadableDate(parsed.parsedDate)}`
        : '';
      setVoiceHint(
        `${parsed.title}${parsed.amount ? ` · ${currency} ${parsed.amount}` : ''}${catInfo}${dateInfo}`
      );
      setListening(false);
    };
    (rec as unknown as { onerror: (e?: { error?: string }) => void }).onerror = (err) => {
      const code = err?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setVoiceHint('Mic permission denied. Browser settings mein Microphone Allow karein.');
      } else if (code === 'no-speech') {
        setVoiceHint('Koi awaaz nahi sunai di — mic ke qareeb bol kar dobara try karein.');
      } else if (code === 'network') {
        setVoiceHint('Brave browser built-in Mic ko block karta hai — Chrome use karein ya phone keyboard ke mic se type karein.');
      } else {
        setVoiceHint('Voice error — Chrome browser use karein ya neeche type karein.');
      }
      setListening(false);
    };
    rec.onend = () => {
      if (!handledFinal) setListening(false);
    };
    try {
      rec.start();
    } catch {
      setVoiceHint('Mic start nahi ho saka. Page refresh karke try karein.');
      setListening(false);
    }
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
    const id = await safeWrite(() => db.categories.add(preset));
    if (id == null) return;
    setCategoryId(id);
    setQuickCatOpen(false);
  };

  const handleQuickCreateCategory = async () => {
    if (!newCatName.trim()) return;
    const id = await safeWrite(() =>
      db.categories.add({
        name: newCatName.trim(),
        type: type === 'income' ? 'income' : 'expense',
        icon: newCatIcon,
        color: newCatColor,
      })
    );
    if (id == null) return;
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
        hasReceipt: !!receiptImage,
        createdAt: editingTx?.createdAt ?? Date.now(),
      };

      let txId: number;
      if (editingTx?.id != null) {
        txId = editingTx.id;
        // drop any legacy inline image; receipts live in db.receipts now
        await db.transactions.update(txId, { ...payload, receiptImage: undefined });
      } else {
        txId = await db.transactions.add(payload);
      }
      if (receiptImage) await setReceipt(txId, receiptImage);
      else if (editingTx?.hasReceipt || editingTx?.receiptImage) await deleteReceipt(txId);
      onClose();
    } catch (err) {
      console.warn('[HisabFlow] save tx failed', err);
      toastError();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (editingTx?.id != null) {
      if (await deleteTransactionWithUndo(editingTx)) onClose();
    }
  };

  const formatTimer = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-950 md:items-center md:justify-center md:bg-black/60 md:p-4 overflow-x-hidden">
      <div className="flex flex-col w-full h-full md:h-auto md:max-h-[92vh] md:max-w-lg md:rounded-3xl bg-white dark:bg-slate-950 shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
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

        {/* Scrollable Content (strictly bounded horizontally) */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-3.5 space-y-3.5 w-full min-w-0">
          {/* 1. Amount FIRST at the top */}
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 rounded-2xl px-3.5 py-2.5 border border-slate-200/80 dark:border-slate-800 w-full min-w-0">
            <span className="text-sm font-bold text-slate-400 shrink-0">{currency}</span>
            <input
              ref={amountInputRef}
              type="text"
              inputMode="decimal"
              value={amountExpr}
              onChange={(e) => setAmountExpr(e.target.value.replace(/[^0-9+\-*/.]/g, ''))}
              placeholder="0"
              className="flex-1 min-w-0 bg-transparent text-2xl font-bold text-slate-900 dark:text-white focus:outline-none placeholder:text-slate-300 dark:placeholder:text-slate-700"
            />
            {/[+\-*/]/.test(amountExpr) && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                = {computedAmount.toLocaleString()}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowCalc((v) => !v)}
              className={`p-2 rounded-xl transition shrink-0 ${
                showCalc
                  ? 'bg-emerald-500 text-white'
                  : 'bg-white dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
              }`}
              title="Toggle Calculator"
            >
              <Calculator className="w-4 h-4" />
            </button>
          </div>

          {/* 2. Description BELOW Amount + WhatsApp-Style Speak Bar */}
          <div className="space-y-2 w-full min-w-0">
            {listening ? (
              <div className="flex items-center justify-between bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl px-3.5 py-2.5 w-full">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
                  <span className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                    {formatTimer(recSeconds)}
                  </span>
                  <span className="text-xs text-rose-700 dark:text-rose-200 truncate">
                    Bolien: item, amount, category, date...
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleVoiceToggle}
                  className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" /> Stop
                </button>
              </div>
            ) : (
              <div className="flex gap-2 w-full min-w-0">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={descriptionPlaceholder}
                  className="flex-1 min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white dark:focus:bg-slate-950"
                />
                <button
                  type="button"
                  data-voice-start
                  onClick={handleVoiceToggle}
                  className="px-3.5 rounded-2xl flex items-center gap-1.5 text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 shrink-0"
                  title="Bol kar entry karein"
                >
                  <Mic className="w-4 h-4" />
                  <span>Speak</span>
                </button>
              </div>
            )}

            {voiceHint && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 px-1 font-medium break-words">
                {voiceHint}
              </p>
            )}

            {/* Smart Autocomplete Chips (strictly bounded, Expense/Income only) */}
            {suggestions.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar w-full max-w-full">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                {suggestions.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => applySuggestion(s)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-medium text-slate-700 dark:text-slate-200 transition max-w-[200px]"
                  >
                    <span className="truncate">{s.title}</span>
                    <span className="text-[10px] text-slate-400 shrink-0">×{s.count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3. Date ("12 December 2026") + Receipt on ONE clean top row */}
          <div className="flex items-center justify-between gap-2 w-full min-w-0">
            <label className="relative flex-1 min-w-0 flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <Calendar className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="truncate">{formatReadableDate(date)}</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="absolute inset-0 opacity-0 cursor-pointer w-full"
              />
            </label>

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
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl border text-xs font-semibold transition ${
                receiptImage
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Camera className="w-4 h-4 text-emerald-500" />
              <span>{receiptImage ? 'Receipt ✓' : 'Receipt'}</span>
            </button>
          </div>

          {receiptImage && (
            <div className="relative inline-block">
              <img
                src={receiptImage}
                alt="Receipt preview"
                className="h-20 rounded-xl border border-slate-200 dark:border-slate-800 object-cover"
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

          {/* 4. Account Selector Pills / Transfer */}
          {type === 'transfer' ? (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-slate-50 dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 w-full min-w-0">
              <div className="min-w-0">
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
              <ArrowRight className="w-4 h-4 text-slate-400 mt-4 shrink-0" />
              <div className="min-w-0">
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
            <div className="space-y-3.5 w-full min-w-0">
              <div>
                <span className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Pay From / Account
                </span>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar w-full max-w-full">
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
                          className="w-7 h-7 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: acc.color }}
                        >
                          <DynamicIcon name={acc.icon} className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white leading-none">
                            {acc.name}
                          </div>
                          <div
                            className={`text-[10px] mt-0.5 ${
                              bal < 0 ? 'text-rose-500 font-semibold' : 'text-slate-400'
                            }`}
                          >
                            {currency} {formatCompactNumber(bal)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5. Category Grid */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Category
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickCatOpen(true)}
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> New Category
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {filteredCategories.map((cat) => {
                    const selected = cat.id === categoryId;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        className={`flex flex-col items-center justify-start p-2 rounded-2xl border transition min-w-0 ${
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
                        <span className="text-[11px] leading-tight text-center font-medium text-slate-700 dark:text-slate-200 break-words line-clamp-2 w-full">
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

          {/* Optional Extra Notes */}
          {showNotes ? (
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Extra notes (optional, no character limit)..."
              className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowNotes(true)}
              className="text-[11px] font-medium text-slate-400 hover:text-emerald-600 px-1"
            >
              + Add extra notes
            </button>
          )}
        </div>

        {/* Optional Calculator Keypad */}
        {showCalc && (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-2.5 shrink-0">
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
        <div className="border-t border-slate-100 dark:border-slate-800 p-3 bg-white dark:bg-slate-950 shrink-0">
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

      {/* Dedicated Clean "+ New Category" Modal (NO duplicate old categories below) */}
      {quickCatOpen && (
        <div className="fixed inset-0 z-60 flex flex-col bg-white dark:bg-slate-950 md:items-center md:justify-center md:bg-black/60 md:p-4">
          <div className="flex flex-col w-full h-full md:h-auto md:max-h-[88vh] md:max-w-md md:rounded-3xl bg-white dark:bg-slate-950 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setQuickCatOpen(false)}
                className="text-sm font-semibold text-slate-500"
              >
                Cancel
              </button>
              <h3 className="text-base font-bold">Add Category</h3>
              <button
                type="button"
                onClick={handleQuickCreateCategory}
                disabled={!newCatName.trim()}
                className="text-sm font-bold text-emerald-600 disabled:opacity-40"
              >
                Save
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Option 1: Ready-made Extra Categories */}
              {availablePresets.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Quick Add Ready-Made
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {availablePresets.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => handleAddPresetCategory(p)}
                        className="flex flex-col items-center p-2 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 hover:border-emerald-500 transition"
                      >
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center mb-1.5"
                          style={{ backgroundColor: `${p.color}20`, color: p.color }}
                        >
                          <DynamicIcon name={p.icon} className="w-4 h-4" />
                        </div>
                        <span className="text-[11px] font-medium text-center leading-tight line-clamp-2">
                          {p.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Option 2: Create Custom Category (like screenshot 5) */}
              <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Or Create Custom Category
                </p>
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: newCatColor }}
                  >
                    <DynamicIcon name={newCatIcon} className="w-5 h-5" />
                  </div>
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Please enter the category name"
                    className="flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {COLOR_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewCatColor(c)}
                      className={`w-7 h-7 rounded-full flex items-center justify-center ${
                        newCatColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    >
                      {newCatColor === c && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  ))}
                </div>

                {/* Classified 5-column circular icon groups (Food, Transport, Home, Health, Money) */}
                <div className="space-y-4 pt-1">
                  {ICON_GROUPS.map((group) => (
                    <div key={group.label} className="space-y-2">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {group.label}
                      </p>
                      <div className="grid grid-cols-5 gap-2.5">
                        {group.icons.map((ic) => (
                          <button
                            key={ic}
                            type="button"
                            onClick={() => setNewCatIcon(ic)}
                            className={`w-11 h-11 mx-auto rounded-full flex items-center justify-center transition ${
                              newCatIcon === ic
                                ? 'text-white shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                            }`}
                            style={
                              newCatIcon === ic ? { backgroundColor: newCatColor } : undefined
                            }
                          >
                            <DynamicIcon name={ic} className="w-5 h-5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
