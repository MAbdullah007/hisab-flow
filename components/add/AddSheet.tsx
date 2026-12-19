'use client';

// Add / edit sheet. One hand, two taps: amount on the keypad -> tap a category = saved.
// Order: type switch · big amount (live calculator) · pills (date, account, note, receipt) · quick repeats ·
// category grid (top 8 by use) · always-visible keypad. Sub pages (all categories, new category, account
// picker, bulk add, voice) open inside the same sheet so there are never stacked dialogs.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Camera, Copy, ListPlus, Mic, StickyNote, Trash2, Wallet, X, History } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db, getReceipt } from '@/lib/db';
import { addDays, localDate, localTime } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import { compressReceiptImage, getTitleSuggestions } from '@/lib/smart-suggest';
import { deleteTransactionWithUndo } from '@/lib/ui/delete-actions';
import { configureHaptics, haptic } from '@/lib/ui/haptics';
import { showUndo, toast, toastError } from '@/lib/ui/toast';
import type { Account, Category, DebtRecord, Transaction, TransactionType } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { VoicePanel } from '@/components/voice/VoicePanel';
import { prefetchVoice } from '@/components/voice/engine';
import { AccountPicker, TransferCards } from './AccountViews';
import { BulkAdd } from './BulkAdd';
import { CategoryGrid, CategoryPicker, NewCategoryForm, SubChips } from './CategoryViews';
import { childrenOf, displayName, rootOf } from '@/lib/categories';
import { Keypad } from './Keypad';
import {
  dateWord,
  evaluateExpression,
  fallbackCategory,
  formatExpression,
  hasOperator,
  isMultiLine,
  kindOf,
  normalizeName,
  pressKey,
  priceMemory,
  rankCategories,
  readPrefs,
  shortDate,
  writePrefs,
  type AddMode,
} from './add-utils';
import { getQuickRepeats, saveQuickRepeat, type QuickRepeat } from './quick-repeat';
import { ICON_STROKE, Num, Pill, Segmented, SubHeader, moneyFmt, useLongPress } from './ui';

export interface AddSheetProps {
  open: boolean;
  onClose: () => void;
  data: AppData;
  editingTx?: Transaction | null;
  defaultDate?: string;
  defaultType?: TransactionType | 'udhaar';
  startInBulk?: boolean;
  /** Open pre-filled (e.g. long-press on a quick-repeat chip). Ignored in edit mode. */
  prefill?: { title: string; amount: number; categoryId?: number; accountId?: number; type?: TransactionType };
}

type View = 'main' | 'allCats' | 'newCat' | 'account' | 'fromAccount' | 'toAccount' | 'bulk' | 'voice';

const TYPE_MEMORY_MS = 10 * 60 * 1000;

export function AddSheet(props: AddSheetProps) {
  if (!props.open) return null;
  return <AddSheetBody key={props.editingTx?.id ?? 'new'} {...props} />;
}

function QuickChip({ item, label, onTap, onLong }: { item: QuickRepeat; label: string; onTap: (q: QuickRepeat) => void; onLong: (q: QuickRepeat) => void }) {
  const lp = useLongPress(
    () => onTap(item),
    () => onLong(item)
  );
  return (
    <button
      type="button"
      {...lp}
      className="inline-flex h-10 shrink-0 select-none items-center gap-1.5 rounded-full bg-slate-100 px-3.5 text-[13px] font-semibold text-slate-800 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-slate-800 dark:text-slate-100 dark:active:bg-slate-700"
    >
      <span className="max-w-[8rem] truncate">{item.title}</span>
      <Num className="text-slate-600 dark:text-slate-400">{label}</Num>
    </button>
  );
}

function AddSheetBody({ onClose, data, editingTx, defaultDate, defaultType, startInBulk, prefill }: AddSheetProps) {
  const t = useT();
  const lang = useLang();
  const money = moneyFmt(data);
  const hidden = !!data.settings?.hideBalances;
  const fmt = data.settings?.numberFormat ?? 'pk';
  const isEdit = editingTx?.id != null;
  const [today] = useState(() => localDate());

  // ---------------------------------------------------------------- initial state (once per open)
  const [init] = useState(() => {
    const accounts = data.accounts;
    const firstAcc = (accounts.find((a) => a.type === 'cash') ?? accounts[0])?.id;
    const hasAcc = (id?: number) => id != null && accounts.some((a) => a.id === id);
    if (editingTx) {
      return {
        mode: editingTx.type as AddMode,
        expr: String(editingTx.amount),
        title: editingTx.title,
        categoryId: editingTx.categoryId,
        accountId: editingTx.accountId,
        toAccountId: editingTx.toAccountId ?? accounts.find((a) => a.id !== editingTx.accountId)?.id,
        date: editingTx.date,
        receipt: editingTx.receiptImage,
        receiptChanged: !!editingTx.receiptImage, // legacy inline image: move it to db.receipts on save
      };
    }
    const prefs = readPrefs();
    const recent = prefs && Date.now() - prefs.at < TYPE_MEMORY_MS ? prefs.type : undefined;
    const accountId = hasAcc(prefill?.accountId) ? prefill!.accountId : hasAcc(prefs?.accountId) ? prefs!.accountId : firstAcc;
    const toAccountId = hasAcc(prefs?.toAccountId) && prefs!.toAccountId !== accountId ? prefs!.toAccountId : accounts.find((a) => a.id !== accountId)?.id;
    return {
      mode: (prefill?.type ?? defaultType ?? recent ?? 'expense') as AddMode,
      expr: prefill && prefill.amount > 0 ? String(prefill.amount) : '',
      title: prefill?.title ?? '',
      categoryId: prefill?.categoryId as number | undefined,
      accountId,
      toAccountId,
      date: defaultDate || today,
      receipt: undefined as string | undefined,
      receiptChanged: false,
    };
  });

  const [mode, setMode] = useState<AddMode>(init.mode);
  const [expr, setExpr] = useState(init.expr);
  const [amountError, setAmountError] = useState(false);
  const [title, setTitle] = useState(init.title);
  const [noteOpen, setNoteOpen] = useState(true);
  const [textFocused, setTextFocused] = useState(false);
  const [categoryId, setCategoryId] = useState<number | undefined>(init.categoryId);
  const [accountId, setAccountId] = useState<number | undefined>(init.accountId);
  const [toAccountId, setToAccountId] = useState<number | undefined>(init.toAccountId);
  const [date, setDate] = useState(init.date);
  const [datePickOpen, setDatePickOpen] = useState(false);
  const [receipt, setReceiptState] = useState<string | undefined>(init.receipt);
  const [receiptChanged, setReceiptChanged] = useState(init.receiptChanged);
  const [person, setPerson] = useState('');
  const [debtDir, setDebtDir] = useState<'lent' | 'borrowed'>('lent');
  const [view, setView] = useState<View>(startInBulk && !isEdit ? 'bulk' : 'main');
  const [typeMenu, setTypeMenu] = useState(false);
  const typeBoxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!typeMenu) return;
    const onDown = (e: PointerEvent) => {
      if (!typeBoxRef.current?.contains(e.target as Node)) setTypeMenu(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [typeMenu]);
  const [bulkText, setBulkText] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatParent, setNewCatParent] = useState<number | undefined>(undefined);
  const [created, setCreated] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);

  const noteRef = useRef<HTMLInputElement>(null);
  const personRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    configureHaptics(data.settings?.haptics);
  }, [data.settings?.haptics]);

  // Warm up the voice engine in the background (keeps it out of the first-load bundle).
  useEffect(() => {
    const id = window.setTimeout(prefetchVoice, 600);
    return () => window.clearTimeout(id);
  }, []);

  // Edit: load the stored receipt (lives in db.receipts since DB v2).
  useEffect(() => {
    if (!editingTx?.hasReceipt || editingTx.id == null || editingTx.receiptImage) return;
    let alive = true;
    getReceipt(editingTx.id)
      .then((r) => {
        if (alive && r) setReceiptState(r);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [editingTx]);

  // Focus note input only when the user explicitly taps the Note pill (not on initial open).

  // ---------------------------------------------------------------- derived
  const kind = kindOf(mode);
  const categories = useMemo(() => {
    if (!created.length) return data.categories;
    const ids = new Set(data.categories.map((c) => c.id));
    return [...data.categories, ...created.filter((c) => !ids.has(c.id))];
  }, [data.categories, created]);
  const ranked = useMemo(() => rankCategories(categories, data.transactions, kind, today), [categories, data.transactions, kind, today]);
  const selectedCat = categories.find((c) => c.id === categoryId && c.type === kind);
  // the grid shows parents only; a selected sub highlights its parent and shows the sub chips
  const selectedRoot = rootOf(selectedCat, categories);
  const subs = useMemo(() => childrenOf(selectedRoot?.id, categories), [selectedRoot?.id, categories]);
  const top = useMemo(() => {
    const list = ranked.slice(0, 8);
    if (selectedRoot && !list.some((c) => c.id === selectedRoot.id)) list[list.length - 1] = selectedRoot;
    return list;
  }, [ranked, selectedRoot]);

  const amount = evaluateExpression(expr);
  const accountsById = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);
  const account = accountsById.get(accountId) ?? data.accounts[0];
  const toAccount = accountsById.get(toAccountId);

  const quick = useMemo(
    () => (isEdit || mode === 'transfer' || mode === 'udhaar' ? [] : getQuickRepeats(data.transactions, mode, 6)),
    [isEdit, mode, data.transactions]
  );
  const suggestions = useMemo(() => {
    if (!noteOpen || !title.trim() || mode === 'transfer' || mode === 'udhaar') return [];
    const key = normalizeName(title);
    return getTitleSuggestions(title, data.transactions, mode, 6).filter((s) => normalizeName(s.title) !== key);
  }, [noteOpen, title, mode, data.transactions]);
  const memory = useMemo(
    () => (mode === 'udhaar' || mode === 'transfer' ? null : priceMemory(title, amount, mode, data.transactions, editingTx?.id)),
    [title, amount, mode, data.transactions, editingTx?.id]
  );
  const people = useMemo(() => {
    const seen = new Map<string, { name: string; date: string }>();
    for (const d of data.debts as DebtRecord[]) {
      const k = d.personName.trim().toLowerCase();
      if (!k) continue;
      const prev = seen.get(k);
      if (!prev || d.date > prev.date) seen.set(k, { name: d.personName.trim(), date: d.date });
    }
    const all = Array.from(seen.values()).sort((a, b) => (a.date < b.date ? 1 : -1)).map((p) => p.name);
    const q = person.trim().toLowerCase();
    return (q ? all.filter((n) => n.toLowerCase().includes(q) && n.toLowerCase() !== q) : all).slice(0, 8);
  }, [data.debts, person]);
  const personBalance = useMemo(() => {
    const q = person.trim().toLowerCase();
    if (!q) return 0;
    let bal = 0;
    for (const d of data.debts) {
      if (d.settled || d.personName.trim().toLowerCase() !== q) continue;
      const rem = d.amount - d.paidAmount;
      bal += d.type === 'lent' ? rem : -rem;
    }
    return bal;
  }, [data.debts, person]);

  const dw = dateWord(date, today);
  const dateLabel = dw === 'today' ? t('common.today') : dw === 'yesterday' ? t('common.yesterday') : shortDate(date, lang);

  // ---------------------------------------------------------------- actions
  const onKey = useCallback((k: string) => {
    haptic('tap');
    setAmountError(false);
    setExpr((e) => pressKey(e, k));
  }, []);

  const finish = (prefs: { accountId?: number; toAccountId?: number }) => {
    writePrefs({ type: mode, ...prefs });
    haptic('save');
    onClose();
  };

  const submit = async (catOverride?: Category) => {
    if (busy) return;
    const amt = evaluateExpression(expr);
    if (!(amt > 0)) {
      haptic('error');
      setAmountError(true);
      toast(t('add.needAmount'));
      return;
    }
    const accId = account?.id;
    if (accId == null) {
      toastError(t('add.noAccount'));
      return;
    }

    // ---- udhaar
    if (mode === 'udhaar') {
      const name = person.trim();
      if (!name) {
        haptic('error');
        toast(t('add.needPerson'));
        personRef.current?.focus();
        return;
      }
      setBusy(true);
      try {
        const row: Omit<DebtRecord, 'id'> = { personName: name, type: debtDir, amount: amt, paidAmount: 0, note: title.trim(), date, settled: false };
        const id = (await db.debts.add(row as DebtRecord)) as number;
        showUndo(
          t(debtDir === 'lent' ? 'add.udhaarGaveToast' : 'add.udhaarTookToast', { person: name, amount: money(amt) }),
          async () => {
            await db.debts.delete(id);
          },
          { label: t('common.undo') }
        );
        finish({ accountId: accId });
      } catch (err) {
        console.warn('[HisabFlow] save udhaar failed', err);
        toastError(t('common.saveFailed'));
        setBusy(false);
      }
      return;
    }

    // ---- transfer checks
    if (mode === 'transfer' && (toAccount?.id == null || toAccount.id === accId)) {
      haptic('error');
      toast(t('add.sameAccount'));
      return;
    }

    const cat =
      mode === 'transfer' ? undefined : catOverride ?? selectedCat ?? fallbackCategory(categories, kind);
    const finalTitle = title.trim() || (cat ? displayName(cat, lang) : '') || t('common.transfer');
    const row: Omit<Transaction, 'id'> = {
      type: mode as TransactionType,
      amount: amt,
      title: finalTitle,
      description: editingTx?.description ?? '',
      categoryId: cat?.id,
      accountId: accId,
      toAccountId: mode === 'transfer' ? toAccount?.id : undefined,
      date,
      time: editingTx?.time || localTime(),
      createdAt: editingTx?.createdAt ?? Date.now(),
      hasReceipt: Boolean(receipt),
    };

    setBusy(true);
    try {
      if (isEdit && editingTx?.id != null) {
        const id = editingTx.id;
        const prev = { ...editingTx };
        let prevReceipt: string | undefined;
        await db.transaction('rw', db.transactions, db.receipts, async () => {
          if (receiptChanged) {
            prevReceipt = (await db.receipts.get(id))?.data;
            if (receipt) await db.receipts.put({ id, data: receipt });
            else await db.receipts.delete(id);
          }
          await db.transactions.put({ ...row, id } as Transaction);
        });
        showUndo(
          t('add.updatedToast', { title: finalTitle }),
          async () => {
            await db.transaction('rw', db.transactions, db.receipts, async () => {
              await db.transactions.put(prev);
              if (receiptChanged) {
                if (prevReceipt) await db.receipts.put({ id, data: prevReceipt });
                else await db.receipts.delete(id);
              }
            });
          },
          { label: t('common.undo') }
        );
      } else {
        let newId = 0;
        await db.transaction('rw', db.transactions, db.receipts, async () => {
          newId = (await db.transactions.add(row as Transaction)) as number;
          if (receipt) await db.receipts.put({ id: newId, data: receipt });
        });
        showUndo(
          t('add.savedToast', { title: finalTitle, amount: money(amt) }),
          async () => {
            await db.transaction('rw', db.transactions, db.receipts, async () => {
              await db.receipts.delete(newId);
              await db.transactions.delete(newId);
            });
          },
          { label: t('common.undo') }
        );
      }
      finish({ accountId: accId, toAccountId: mode === 'transfer' ? toAccount?.id : undefined });
    } catch (err) {
      console.warn('[HisabFlow] save tx failed', err);
      haptic('error');
      toastError(t('common.saveFailed'));
      setBusy(false);
    }
  };

  // keyboard on desktop / hardware keyboards
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  });
  useEffect(() => {
    if (view !== 'main') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const map: Record<string, string> = { Backspace: 'back', Delete: 'clear', '.': '.', ',': '.', '+': '+', '-': '-', '*': '*', x: '*', '/': '/' };
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        onKey(e.key);
      } else if (map[e.key]) {
        e.preventDefault();
        onKey(map[e.key]);
      } else if (e.key === 'Enter' && !(el && el.tagName === 'BUTTON')) {
        e.preventDefault();
        void submitRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, onKey]);

  const pickCategory = (c: Category) => {
    haptic('select');
    setCategoryId(c.id);
    if (view !== 'main') setView('main');
    if (!isEdit && amount > 0) void submit(c);
  };

  /** Sub chip: amount > 0 saves under the sub; tapping the selected sub again goes back to the parent. */
  const pickSub = (c: Category) => {
    haptic('select');
    if (c.id === categoryId && !(amount > 0 && !isEdit)) {
      setCategoryId(selectedRoot?.id);
      return;
    }
    setCategoryId(c.id);
    if (!isEdit && amount > 0) void submit(c);
  };

  const onDateTap = () => {
    haptic('select');
    if (dw === 'today') {
      setDate(addDays(today, -1));
      return;
    }
    if (dw === 'yesterday') {
      const el = dateRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
      try {
        if (el?.showPicker) {
          el.showPicker();
          return;
        }
      } catch {
        /* not allowed here: show the visible field */
      }
      setDatePickOpen(true);
      return;
    }
    setDate(today);
    setDatePickOpen(false);
  };

  const onReceiptFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = await compressReceiptImage(file);
      setReceiptState(data);
      setReceiptChanged(true);
    } catch (err) {
      console.warn('[HisabFlow] receipt failed', err);
      toastError(t('add.receiptFailed'));
    }
  };

  const duplicate = async () => {
    if (!editingTx || busy) return;
    setBusy(true);
    try {
      const { id: _old, receiptImage: _img, ...rest } = editingTx;
      void _old;
      void _img;
      const id = (await db.transactions.add({ ...rest, date: today, time: localTime(), createdAt: Date.now(), hasReceipt: false } as Transaction)) as number;
      showUndo(
        t('add.duplicatedToast', { title: editingTx.title }),
        async () => {
          await db.transactions.delete(id);
        },
        { label: t('common.undo') }
      );
      haptic('save');
      onClose();
    } catch (err) {
      console.warn('[HisabFlow] duplicate failed', err);
      toastError(t('common.saveFailed'));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!editingTx || busy) return;
    setBusy(true);
    try {
      if (await deleteTransactionWithUndo(editingTx)) onClose();
      else setBusy(false);
    } catch {
      setBusy(false);
    }
  };

  const onQuickTap = async (q: QuickRepeat) => {
    if (busy) return;
    setBusy(true);
    await saveQuickRepeat(q, date || today);
    onClose();
  };
  const onQuickLong = (q: QuickRepeat) => {
    haptic('select');
    setExpr(String(q.amount));
    setTitle(q.title);
    setNoteOpen(true);
    setCategoryId(q.categoryId);
    if (q.accountId != null && accountsById.has(q.accountId)) setAccountId(q.accountId);
  };

  const changeMode = (m: AddMode) => {
    haptic('select');
    setMode(m);
    if (m === 'transfer' && (toAccountId == null || toAccountId === account?.id)) {
      setToAccountId(data.accounts.find((a) => a.id !== account?.id)?.id);
    }
    if (m === 'udhaar') window.setTimeout(() => personRef.current?.focus({ preventScroll: true }), 50);
  };

  // ---------------------------------------------------------------- sub pages
  const backToMain = () => setView('main');
  let sub: React.ReactNode = null;
  if (view === 'allCats') {
    sub = (
      <CategoryPicker
        categories={categories}
        kind={kind}
        selectedId={categoryId}
        onPick={pickCategory}
        onBack={backToMain}
        onNew={(name) => {
          setNewCatName(name);
          setNewCatParent(undefined);
          setView('newCat');
        }}
      />
    );
  } else if (view === 'newCat') {
    sub = (
      <NewCategoryForm
        kind={kind}
        categories={categories}
        initialName={newCatName}
        initialParentId={newCatParent}
        onBack={backToMain}
        onCreated={(c) => {
          setCreated((list) => [...list, c]);
          pickCategory(c);
        }}
      />
    );
  } else if (view === 'account' || view === 'fromAccount' || view === 'toAccount') {
    const isTo = view === 'toAccount';
    sub = (
      <AccountPicker
        title={isTo ? t('add.pickToAccount') : view === 'fromAccount' ? t('add.pickFromAccount') : t('add.pickAccount')}
        accounts={data.accounts}
        balances={data.balances}
        selectedId={isTo ? toAccount?.id : account?.id}
        disabledId={view === 'fromAccount' ? toAccount?.id : isTo ? account?.id : undefined}
        money={money}
        hidden={hidden}
        onBack={backToMain}
        onPick={(a: Account) => {
          haptic('select');
          if (isTo) setToAccountId(a.id);
          else setAccountId(a.id);
          setView('main');
        }}
      />
    );
  } else if (view === 'bulk') {
    sub = <BulkAdd data={data} initialText={bulkText} onDone={onClose} onCancel={backToMain} />;
  } else if (view === 'voice') {
    sub = (
      <VoicePanel
        data={data}
        autoStart
        onDone={onClose}
        header={<SubHeader title={t('add.voiceTitle')} onBack={backToMain} backLabel={t('add.back')} />}
      />
    );
  }

  const sheetLabel = isEdit ? t('add.editTitle') : t('add.sheetTitle');

  if (sub) {
    return (
      <Sheet open onClose={onClose} ariaLabel={sheetLabel}>
        {sub}
      </Sheet>
    );
  }

  // ---------------------------------------------------------------- main page
  // Expense / Income up front; Transfer and Udhaar sit behind the third "More ▾" segment.
  const extraModes: { id: AddMode; label: string }[] = [{ id: 'transfer', label: t('common.transfer') }];
  if (!isEdit) extraModes.push({ id: 'udhaar', label: t('common.udhaar') });
  const extraOn = mode === 'transfer' || mode === 'udhaar';
  const modeOptions: { id: AddMode | 'more'; label: string; tone: 'neutral' | 'green' | 'blue' | 'amber' }[] = [
    { id: 'expense', label: t('common.expense'), tone: 'neutral' },
    { id: 'income', label: t('common.income'), tone: 'green' },
    {
      id: 'more',
      label: `${extraOn ? extraModes.find((x) => x.id === mode)?.label ?? '' : t('add.moreTypesShort')} ▾`,
      tone: mode === 'udhaar' ? 'amber' : 'blue',
    },
  ];

  const showOp = hasOperator(expr);
  const bigText = expr ? (showOp ? formatExpression(String(amount), fmt) : formatExpression(expr, fmt)) : '0';
  const bigSize = bigText.length > 12 ? 'text-[28px]' : bigText.length > 9 ? 'text-[34px]' : 'text-[40px]';
  const currency = data.settings?.currency || 'Rs';
  const amountTone = amountError
    ? 'text-red-600 dark:text-red-400'
    : !expr
      ? 'text-slate-300 dark:text-slate-600'
      : mode === 'income'
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-slate-900 dark:text-white';

  return (
    <Sheet
      open
      onClose={onClose}
      ariaLabel={sheetLabel}
      footer={
        textFocused ? undefined : (
          <>
            {/* switch to voice right above the keypad, where the thumb already is */}
            {!isEdit && (
              <button
                type="button"
                onClick={() => {
                  haptic('tap');
                  setView('voice');
                }}
                className="mb-1.5 flex h-10 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-50 text-[14px] font-semibold text-emerald-700 active:scale-[0.98] active:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                <Mic className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
                {t('add.speak')}
              </button>
            )}
            <Keypad onKey={onKey} onSubmit={() => void submit()} submitLabel={isEdit ? t('add.update') : t('common.saveEntry')} busy={busy} />
          </>
        )
      }
    >
      {/* edit actions (edit mode only) */}
      {isEdit && (
        <div className="-mt-1 flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => void duplicate()}
            aria-label={t('add.duplicate')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-600 active:bg-slate-100 dark:text-slate-300 dark:active:bg-slate-800"
          >
            <Copy className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => void remove()}
            aria-label={t('common.delete')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-red-600 active:bg-red-50 dark:text-red-400 dark:active:bg-red-950/40"
          >
            <Trash2 className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="-me-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 active:bg-slate-100 dark:text-slate-400 dark:active:bg-slate-800"
        >
          <X className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
        </button>
        </div>
      )}

      {/* amount (sticky so scrolling categories/udhaar never hides it) */}
      <div className="sticky top-0 z-10 -mx-5 flex items-center gap-2 bg-white px-5 pb-2 pt-0.5 dark:bg-slate-900">
        <div className="min-w-0 flex-1" aria-live="polite">
          {showOp && (
            <p dir="ltr" className="truncate text-start text-[14px] font-medium tabular-nums text-slate-600 dark:text-slate-400 rtl:text-end">
              {formatExpression(expr, fmt)} =
            </p>
          )}
          <p dir="ltr" className={`flex items-baseline gap-2 truncate font-bold tabular-nums tracking-tight rtl:justify-end ${amountTone}`}>
            <span className="text-[18px] font-semibold text-slate-500 dark:text-slate-400">{currency}</span>
            <span className={bigSize}>{bigText}</span>
          </p>
        </div>
        {!isEdit && (
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="-me-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 active:bg-slate-100 dark:text-slate-400 dark:active:bg-slate-800"
        >
          <X className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
        </button>
        )}
      </div>

      {/* type: Expense | Income | More ▾ (Transfer, Udhaar), right under the amount */}
      <div ref={typeBoxRef} className="relative mt-2">
        <Segmented
          value={extraOn ? 'more' : mode}
          options={modeOptions}
          onChange={(v) => {
            if (v === 'more') setTypeMenu((o) => !o);
            else {
              setTypeMenu(false);
              changeMode(v);
            }
          }}
          ariaLabel={t('add.typeLabel')}
        />
        {typeMenu && (
          <div
            role="menu"
            aria-label={t('add.moreTypes')}
            className="absolute end-0 top-full z-20 mt-1 w-44 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            {extraModes.map((x) => (
              <button
                key={x.id}
                type="button"
                role="menuitemradio"
                aria-checked={mode === x.id}
                onClick={() => {
                  setTypeMenu(false);
                  changeMode(x.id);
                }}
                className={`flex h-11 w-full items-center rounded-xl px-3 text-start text-[15px] ${
                  mode === x.id ? 'bg-slate-100 font-semibold dark:bg-slate-800' : 'active:bg-slate-100 dark:active:bg-slate-800'
                }`}
              >
                {x.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {memory && (
        <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-slate-600 dark:text-slate-400">
          <History className="h-3.5 w-3.5 shrink-0" strokeWidth={ICON_STROKE} aria-hidden="true" />
          <span>
            {t('add.priceMemory')} <Num className="font-semibold">{money(memory.lastAmount)}</Num>{' '}
            <Num className={memory.pct > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>
              ({memory.pct > 0 ? '+' : ''}
              {memory.pct}%)
            </Num>
          </span>
        </p>
      )}

      {/* pills */}
      <div className="mt-2.5 flex flex-wrap gap-1.5 pb-1">
        <span className="relative shrink-0">
          <Pill
            icon={<Calendar className="h-4 w-4" strokeWidth={ICON_STROKE} />}
            label={dateLabel}
            active={dw !== 'today'}
            onClick={onDateTap}
            ariaLabel={`${t('add.dateLabel')}: ${dateLabel}`}
          />
          <input
            ref={dateRef}
            type="date"
            value={date}
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
          />
        </span>
        {mode !== 'transfer' && mode !== 'udhaar' && (
          <Pill
            icon={<Wallet className="h-4 w-4" strokeWidth={ICON_STROKE} />}
            label={account?.name ?? t('common.cash')}
            onClick={() => setView('account')}
            ariaLabel={`${t('add.accountLabel')}: ${account?.name ?? ''}`}
          />
        )}
        <Pill
          icon={<StickyNote className="h-4 w-4" strokeWidth={ICON_STROKE} />}
          label={title.trim() || t('add.note')}
          active={Boolean(title.trim())}
          onClick={() => {
            if (!noteOpen) setNoteOpen(true);
            requestAnimationFrame(() => noteRef.current?.focus({ preventScroll: true }));
          }}
        />
        {mode !== 'udhaar' && (
          <Pill
            icon={<Camera className="h-4 w-4" strokeWidth={ICON_STROKE} />}
            label={receipt ? t('add.receiptAdded') : t('add.receipt')}
            active={Boolean(receipt)}
            onClick={() => fileRef.current?.click()}
          />
        )}
        {!isEdit && (
          <Pill
            icon={<ListPlus className="h-4 w-4" strokeWidth={ICON_STROKE} />}
            label={t('add.bulkEntry')}
            onClick={() => {
              setBulkText('');
              setView('bulk');
            }}
          />
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onReceiptFile(e)} aria-hidden="true" tabIndex={-1} />
      </div>

      {datePickOpen && (
        <label className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-slate-700 dark:text-slate-300">
          {t('add.pickDate')}
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[15px] dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
      )}

      {receipt && (
        <div className="mt-2 inline-flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- local data: URL, next/image cannot optimise it */}
          <img src={receipt} alt={t('add.receiptPreview')} className="h-16 w-16 rounded-xl border border-slate-200 object-cover dark:border-slate-700" />
          <button
            type="button"
            onClick={() => {
              setReceiptState(undefined);
              setReceiptChanged(true);
            }}
            className="h-9 rounded-full px-3 text-[13px] font-semibold text-red-600 active:bg-red-50 dark:text-red-400 dark:active:bg-red-950/40"
          >
            {t('add.removeReceipt')}
          </button>
        </div>
      )}

      {noteOpen && (
        <div className="mt-3">
          <label className="block">
            <span className="sr-only">{t('add.note')}</span>
            <input
              ref={noteRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onFocus={() => setTextFocused(true)}
              onBlur={() => setTextFocused(false)}
              onPaste={(e) => {
                const txt = e.clipboardData?.getData('text') ?? '';
                if (isMultiLine(txt) && !isEdit) setPasteText(txt);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                }
              }}
              maxLength={120}
              enterKeyHint="done"
              placeholder={mode === 'income' ? t('add.notePhIncome') : mode === 'udhaar' ? t('add.notePhUdhaar') : t('add.notePh')}
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[16px] font-medium placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:placeholder:text-slate-400"
            />
          </label>
          {suggestions.length > 0 && (
            <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
              {suggestions.map((s) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => {
                    haptic('select');
                    setTitle(s.title);
                    if (s.categoryId != null) setCategoryId(s.categoryId);
                    if (accountsById.has(s.accountId)) setAccountId(s.accountId);
                    if (!(amount > 0) && s.lastAmount > 0) setExpr(String(s.lastAmount));
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-3 text-[13px] font-medium text-slate-800 active:bg-slate-200 dark:bg-slate-800 dark:text-slate-100"
                >
                  <span className="max-w-[9rem] truncate">{s.title}</span>
                  <Num className="text-slate-500 dark:text-slate-400">{money(s.lastAmount)}</Num>
                </button>
              ))}
            </div>
          )}
          {pasteText && (
            <button
              type="button"
              onClick={() => {
                setBulkText(pasteText);
                setPasteText('');
                setView('bulk');
              }}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-50 text-[14px] font-semibold text-emerald-800 active:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              <ListPlus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
              {t('add.bulkOffer', { n: pasteText.split(/\r?\n/).filter((l) => l.trim()).length })}
            </button>
          )}
        </div>
      )}

      {/* type specific */}
      {mode === 'transfer' ? (
        <div className="mt-4">
          <TransferCards
            from={account}
            to={toAccount}
            balances={data.balances}
            money={money}
            hidden={hidden}
            onPickFrom={() => setView('fromAccount')}
            onPickTo={() => setView('toAccount')}
            onSwap={() => {
              haptic('select');
              const a = account?.id;
              setAccountId(toAccount?.id);
              setToAccountId(a);
            }}
          />
        </div>
      ) : mode === 'udhaar' ? (
        <div className="mt-4 space-y-3">
          <Segmented
            value={debtDir}
            onChange={(v) => {
              haptic('select');
              setDebtDir(v);
            }}
            ariaLabel={t('common.udhaar')}
            options={[
              { id: 'lent', label: t('add.gave'), tone: 'amber' },
              { id: 'borrowed', label: t('add.took'), tone: 'blue' },
            ]}
          />
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold text-slate-600 dark:text-slate-400">
              {debtDir === 'lent' ? t('add.personGaveLabel') : t('add.personTookLabel')}
            </span>
            <input
              ref={personRef}
              value={person}
              onChange={(e) => setPerson(e.target.value)}
              onFocus={() => setTextFocused(true)}
              onBlur={() => setTextFocused(false)}
              maxLength={60}
              autoComplete="off"
              enterKeyHint="done"
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              placeholder={t('add.personPh')}
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[16px] font-medium placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:placeholder:text-slate-400"
            />
          </label>
          {people.length > 0 && (
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
              {people.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    haptic('select');
                    setPerson(n);
                  }}
                  className="h-9 shrink-0 rounded-full bg-slate-100 px-3.5 text-[13px] font-semibold text-slate-800 active:bg-slate-200 dark:bg-slate-800 dark:text-slate-100"
                >
                  {n}
                </button>
              ))}
            </div>
          )}
          {person.trim() && personBalance !== 0 && (
            <p className="text-[13px] text-slate-600 dark:text-slate-400">
              {personBalance > 0
                ? t('add.personOwesYou', { person: person.trim() })
                : t('add.youOwePerson', { person: person.trim() })}{' '}
              <Num className="font-semibold text-slate-900 dark:text-white">{money(Math.abs(personBalance))}</Num>
            </p>
          )}
        </div>
      ) : (
        <>
          {quick.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('add.quickTitle')}</p>
              <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
                {quick.map((q) => (
                  <QuickChip key={`${q.title}|${q.amount}`} item={q} label={money(q.amount)} onTap={(x) => void onQuickTap(x)} onLong={onQuickLong} />
                ))}
              </div>
            </div>
          )}
          <div className="mt-4">
            <p className="mb-2 text-[13px] font-semibold text-slate-600 dark:text-slate-400">
              {amount > 0 && !isEdit ? t('add.tapToSave') : t('add.category')}
            </p>
            <CategoryGrid
              top={top}
              total={ranked.length}
              selectedId={selectedCat?.id}
              onPick={pickCategory}
              onMore={() => setView('allCats')}
              onNew={() => {
                setNewCatName('');
                setNewCatParent(undefined);
                setView('newCat');
              }}
            >
            {selectedRoot && subs.length > 0 && (
              <SubChips
                parent={selectedRoot}
                subs={subs}
                selectedId={selectedCat?.id}
                onPick={pickSub}
                onNew={() => {
                  setNewCatName('');
                  setNewCatParent(selectedRoot.id);
                  setView('newCat');
                }}
              />
            )}
            </CategoryGrid>
          </div>
        </>
      )}

    </Sheet>
  );
}
