'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Delete,
  Mic,
  MicOff,
  Sparkles,
  Trash2,
  X,
  ArrowRight,
  Image as ImageIcon,
} from 'lucide-react';
import { db } from '@/lib/db';
import { DynamicIcon } from '@/lib/icons';
import {
  compressReceiptImage,
  getTitleSuggestions,
  parseVoiceInput,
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

function evaluateExpression(expr: string): number {
  const cleaned = expr.replace(/[^0-9+\-*/.]/g, '');
  if (!cleaned) return 0;
  try {
    // Tokenize safe arithmetic expression without eval
    const tokens = cleaned.match(/(\d+(\.\d+)?|[+\-*/])/g);
    if (!tokens || tokens.length === 0) return 0;

    // First pass: * and /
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

    // Second pass: + and -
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
  const [amountExpr, setAmountExpr] = useState('0');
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
  const [showCalc, setShowCalc] = useState(true);
  const [listening, setListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState('');
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingTx) {
      setType(editingTx.type);
      setAmountExpr(String(editingTx.amount));
      setTitle(editingTx.title);
      setDescription(editingTx.description || '');
      setCategoryId(editingTx.categoryId);
      setAccountId(editingTx.accountId);
      setToAccountId(editingTx.toAccountId ?? accounts[1]?.id ?? accounts[0]?.id ?? 1);
      setDate(editingTx.date);
      setTime(editingTx.time || '12:00');
      setReceiptImage(editingTx.receiptImage);
    } else {
      setType('expense');
      setAmountExpr('0');
      setTitle('');
      setDescription('');
      const firstExpense = categories.find((c) => c.type === 'expense');
      setCategoryId(firstExpense?.id);
      setAccountId(accounts[0]?.id ?? 1);
      setToAccountId(accounts[1]?.id ?? accounts[0]?.id ?? 1);
      setDate(defaultDate || new Date().toISOString().slice(0, 10));
      setTime(new Date().toTimeString().slice(0, 5));
      setReceiptImage(undefined);
    }
    setVoiceHint('');
  }, [open, editingTx, defaultDate, categories, accounts]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')),
    [categories, type]
  );

  useEffect(() => {
    if (type !== 'transfer' && !editingTx) {
      const valid = filteredCategories.some((c) => c.id === categoryId);
      if (!valid && filteredCategories[0]?.id) {
        setCategoryId(filteredCategories[0].id);
      }
    }
  }, [type, filteredCategories, categoryId, editingTx]);

  const suggestions = useMemo(
    () => getTitleSuggestions(title, transactions, type, 7),
    [title, transactions, type]
  );

  const computedAmount = useMemo(() => evaluateExpression(amountExpr), [amountExpr]);

  if (!open) return null;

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
      setAmountExpr((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === 'C') {
      setAmountExpr('0');
      return;
    }
    if (key === '=') {
      setAmountExpr(String(evaluateExpression(amountExpr)));
      return;
    }
    const isOp = ['+', '-', '*', '/'].includes(key);
    setAmountExpr((prev) => {
      if (prev === '0' && !isOp && key !== '.') return key;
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
      setVoiceHint('Voice input is not supported in this browser. Try Chrome.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    setListening(true);
    setVoiceHint('Listening... bolien e.g. "250 chaye"');

    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      const parsed = parseVoiceInput(transcript);
      if (parsed.title) setTitle(parsed.title);
      if (parsed.amount) setAmountExpr(String(parsed.amount));
      setVoiceHint(`Heard: "${transcript}"`);
      setListening(false);
    };
    rec.onerror = () => {
      setVoiceHint('Could not hear clearly. Please try again.');
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    rec.start();
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptImage(file);
      setReceiptImage(compressed);
    } catch {
      setVoiceHint('Failed to attach image.');
    }
  };

  const handleSave = async () => {
    const finalAmount = evaluateExpression(amountExpr);
    if (finalAmount <= 0) {
      setVoiceHint('Please enter an amount greater than 0.');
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

          <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
            {(['expense', 'income', 'transfer'] as TransactionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg capitalize transition ${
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
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {/* Amount Display */}
          <div
            onClick={() => setShowCalc(true)}
            className="flex items-baseline justify-between bg-slate-50 dark:bg-slate-900/70 rounded-2xl px-4 py-3 border border-slate-200/70 dark:border-slate-800 cursor-pointer"
          >
            <span className="text-sm font-medium text-slate-500">{currency}</span>
            <div className="text-right">
              <div className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {amountExpr}
              </div>
              {/[+\-*/]/.test(amountExpr) && (
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  = {currency} {computedAmount.toLocaleString()}
                </div>
              )}
            </div>
          </div>

          {/* Title + Voice Input + Smart Suggestions */}
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={title}
                onFocus={() => setShowCalc(false)}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title (e.g. Chaye, Biryani, Petrol...)"
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`px-3.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition ${
                  listening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                }`}
                title="Voice input"
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span className="hidden sm:inline">Speak</span>
              </button>
            </div>

            {voiceHint && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 px-1">
                {voiceHint}
              </p>
            )}

            {/* Smart Autocomplete Chips */}
            {suggestions.length > 0 && type !== 'transfer' && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                {suggestions.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => applySuggestion(s)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-medium text-slate-700 dark:text-slate-200 transition"
                  >
                    <span>{s.title}</span>
                    <span className="text-[10px] text-slate-400">×{s.count}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Unlimited Description */}
            <textarea
              rows={2}
              value={description}
              onFocus={() => setShowCalc(false)}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description / Notes (optional, no character limit)..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
            />
          </div>

          {/* Category Grid OR Transfer Accounts */}
          {type === 'transfer' ? (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-slate-50 dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  From Account
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(Number(e.target.value))}
                  className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-sm font-medium"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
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
                  className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-sm font-medium"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Category
                </span>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(Number(e.target.value))}
                  className="text-xs font-medium bg-slate-100 dark:bg-slate-800 rounded-lg px-2.5 py-1 text-slate-700 dark:text-slate-200"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      Account: {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {filteredCategories.map((cat) => {
                  const selected = cat.id === categoryId;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setCategoryId(cat.id);
                        setShowCalc(true);
                      }}
                      className={`flex flex-col items-center justify-start p-2 rounded-2xl border transition ${
                        selected
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                          : 'border-transparent bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center mb-1.5 text-white shadow-sm"
                        style={{ backgroundColor: cat.color }}
                      >
                        <DynamicIcon name={cat.icon} className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] leading-tight text-center font-medium text-slate-700 dark:text-slate-200 break-words line-clamp-2">
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Date, Time & Receipt Photo */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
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

        {/* Bottom Calculator Keypad OR Save Bar */}
        {showCalc ? (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-2.5">
            <div className="grid grid-cols-4 gap-1.5">
              {['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', '*', '.', '0', 'BACK', '/'].map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleCalcPress(key)}
                    className={`h-11 rounded-xl text-base font-semibold transition active:scale-95 flex items-center justify-center ${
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
            <div className="grid grid-cols-4 gap-1.5 mt-1.5">
              <button
                type="button"
                onClick={() => handleCalcPress('C')}
                className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                CLEAR
              </button>
              <button
                type="button"
                onClick={() => handleCalcPress('=')}
                className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 text-base font-bold text-slate-700 dark:text-slate-200"
              >
                =
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="col-span-2 h-11 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm flex items-center justify-center gap-1.5 shadow-sm active:scale-98 transition disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                {editingTx ? 'Update Entry' : 'Save Entry'}
              </button>
            </div>
          </div>
        ) : (
          <div className="border-t border-slate-200 dark:border-slate-800 p-3 flex gap-2 bg-white dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setShowCalc(true)}
              className="px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
            >
              <ImageIcon className="w-4 h-4 hidden" />
              Keypad
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Check className="w-4 h-4" />
              {editingTx ? 'Update Entry' : 'Save Entry'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
