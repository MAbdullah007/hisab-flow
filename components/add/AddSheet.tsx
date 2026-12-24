'use client';
import { useShell } from '@/components/shell/shell-context';
import { lockText } from '@/components/more/lock-text';

// Add / edit sheet, one thing per step (the amount is pinned on top and never scrolls away):
//   1 Amount   : type switch · big amount · Today/Cash chips · "Category: Select ›" · quick repeats,
//                footer = Speak bar + keypad (main key "Next ›", or "Add ✓" once a category is chosen)
//   2 Category : grid (parents, sub chips, All, New); keypad hidden. Tap = details, long-press = add at once.
//   3 Details  : category row, Today/Cash/Receipt, NOTE (visible by default, saved as description),
//                big "Add ✓". No custom keypad here, so the phone keyboard is the only keyboard on screen.
// Transfer / Udhaar go 1 -> 3. Edit opens on 3. Back (phone, swipe down, backdrop) goes 3 -> 2 -> 1 -> close.
// Sub pages (all categories, new category, account picker, bulk add, voice) open inside the same sheet.

import { DateField } from '@/components/ui/DateField';
import { confirmSheet } from '@/lib/ui/confirm';
import { bookSuffix } from '@/lib/books';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ScanText, Calendar, Camera, Check, ChevronRight, Copy, LayoutGrid, ListPlus, Mic, Trash2, Wallet, X, History } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db, getReceipt } from '@/lib/db';
import { localDate, localTime } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import { compressReceiptImage } from '@/lib/smart-suggest';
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
import { DynamicIcon } from '@/lib/icons';
import { Keypad } from './Keypad';
import {
  dateWord,
  evaluateExpression,

  formatExpression,
  hasOperator,
  kindOf,
  pressKey,
  latestPrice, comparePrice,
  rankCategories,
  readPrefs,
  shortDate,
  writePrefs,
  type AddMode,
} from './add-utils';
import { getQuickRepeats, saveQuickRepeat, type QuickRepeat } from './quick-repeat';
import { ImageViewer } from '@/components/ui/ImageViewer';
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
  prefill?: { debtDir?: 'lent' | 'borrowed'; note?: string; title: string; amount: number; categoryId?: number; accountId?: number; type?: TransactionType };
}

type View = 'main' | 'allCats' | 'newCat' | 'account' | 'fromAccount' | 'toAccount' | 'bulk' | 'voice';
type Step = 1 | 2 | 3;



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

type StartMode = 'amount' | 'category' | 'note' | 'voice';
type EntryDraft = { expr: string; note: string; categoryId?: number; accountId?: number; mode: 'expense' | 'income'; date: string; at: number };
const draftKey = 'hisabflow:manual-draft' + bookSuffix;
const prefKey = 'hisabflow:entry-options' + bookSuffix;
function entryOptions(): { first: StartMode; pins: number[] } {
  try {
    const parsed = JSON.parse(localStorage.getItem(prefKey) || '{}');
    return { first: parsed.first || 'amount', pins: Array.isArray(parsed.pins) ? parsed.pins : [] };
  } catch { return { first: 'amount', pins: [] }; }
}
function lastDraft(): EntryDraft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
    return d && Date.now() - d.at < 86400000 ? d : null;
  } catch { return null; }
}
function forgetDraft() {
  try { sessionStorage.removeItem(draftKey); } catch { /* storage unavailable */ }
}

function AddSheetBody({ onClose, data, editingTx, defaultDate, defaultType, startInBulk, prefill }: AddSheetProps) {
  const shell = useShell();
  const t = useT();
  const lang = useLang();
  const money = useMemo(() => moneyFmt(data), [data]);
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
        note: editingTx.description ?? '',
        categoryId: editingTx.categoryId,
        accountId: editingTx.accountId,
        toAccountId: editingTx.toAccountId ?? accounts.find((a) => a.id !== editingTx.accountId)?.id,
        date: editingTx.date,
        receipt: editingTx.receiptImage,
        receiptChanged: !!editingTx.receiptImage, // legacy inline image: move it to db.receipts on save
      };
    }
    const prefs = readPrefs();

    const accountId = hasAcc(prefill?.accountId) ? prefill!.accountId : hasAcc(prefs?.accountId) ? prefs!.accountId : firstAcc;
    const toAccountId = hasAcc(prefs?.toAccountId) && prefs!.toAccountId !== accountId ? prefs!.toAccountId : accounts.find((a) => a.id !== accountId)?.id;
    return {
      mode: (prefill?.type ?? defaultType ?? 'expense') as AddMode,
      expr: prefill && prefill.amount > 0 ? String(prefill.amount) : '',
      title: prefill?.title ?? '',
      note: prefill?.note ?? '',
      categoryId: prefill?.categoryId as number | undefined,
      accountId,
      toAccountId,
      date: defaultDate || today,
      receipt: undefined as string | undefined,
      receiptChanged: false,
    };
  });

  const [mode, setMode] = useState<AddMode>(init.mode);
  const canSave = data.ready || (!!data.entryReady && !editingTx && (mode === 'income' || mode === 'expense'));
  const [expr, setExpr] = useState(init.expr);
  const [amountError, setAmountError] = useState(prefill?.amount === 0);
  const [title, setTitle] = useState(init.title);
  const [typingNote, setTypingNote] = useState(false);
  const [note, setNote] = useState(init.note);
  // The "Name" field only appears when the entry already has its own name (edit / pre-filled),
  // otherwise the name is the category's and the note holds the details.
  const [showTitle, setShowTitle] = useState(() => {
    if (!init.title) return false;
    const c = data.categories.find((x) => x.id === init.categoryId);
    return !c || init.title.trim().toLowerCase() !== displayName(c, lang).trim().toLowerCase();
  });
  const [options, setOptions] = useState(entryOptions);
  const updateOptions = (next: typeof options) => {
    setOptions(next);
    try { localStorage.setItem(prefKey, JSON.stringify(next)); } catch { /* session only */ }
  };
  const simple = !isEdit && !prefill && !startInBulk && !defaultType && !defaultDate;
  const [pending, setPending] = useState(() => simple ? lastDraft() : null);
  const first = simple && !pending && (init.mode === 'expense' || init.mode === 'income') ? options.first : 'amount';
  // step history: back pops one step (edit starts on 3; a pre-filled entry starts on 3 above 1)
  const [steps, setSteps] = useState<Step[]>(() =>
    isEdit ? [3] : prefill && prefill.amount > 0 && (prefill.categoryId != null || init.mode === 'udhaar') ? [1, 3] : first === 'category' ? [1, 2] : [1]
  );
  const step = steps[steps.length - 1];
  const goStep = useCallback((s: Step) => setSteps((st) => (st.includes(s) ? st.slice(0, st.indexOf(s) + 1) : [...st, s])), []);
  const [categoryId, setCategoryId] = useState<number | undefined>(init.categoryId);
  const [accountId, setAccountId] = useState<number | undefined>(init.accountId);
  const [toAccountId, setToAccountId] = useState<number | undefined>(init.toAccountId);
  const [date, setDate] = useState(init.date);
  const [datePickOpen, setDatePickOpen] = useState(false);
  const [receipt, setReceiptState] = useState<string | undefined>(init.receipt);
  const [viewPhoto, setViewPhoto] = useState(false);
  const [receiptChanged, setReceiptChanged] = useState(init.receiptChanged);
  const [person, setPerson] = useState(init.mode === 'udhaar' ? prefill?.title ?? '' : '');
  const [debtDir, setDebtDir] = useState<'lent' | 'borrowed'>(prefill?.debtDir ?? 'lent');
  const [view, setView] = useState<View>(startInBulk && !isEdit ? 'bulk' : first === 'voice' ? 'voice' : 'main');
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
  const [newCatName, setNewCatName] = useState('');
  const [newCatParent, setNewCatParent] = useState<number | undefined>(undefined);
  const [created, setCreated] = useState<Category[]>([]);
  const [previewRow, setPreviewRow] = useState<Transaction | null>(null);
  const [busy, setBusy] = useState(false);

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

  // Udhaar details: put the cursor in the name field (the phone keyboard is the only keyboard on step 3).
  useEffect(() => {
    if (step !== 3 || mode !== 'udhaar' || person) return;
    const id = window.setTimeout(() => personRef.current?.focus({ preventScroll: true }), 120);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when step 3 opens
  }, [step, mode]);

  // ---------------------------------------------------------------- derived
  const kind = kindOf(mode);
  const categories = useMemo(() => {
    if (!created.length) return data.categories;
    const ids = new Set(data.categories.map((c) => c.id));
    return [...data.categories, ...created.filter((c) => !ids.has(c.id))];
  }, [data.categories, created]);
  const showGrid = step === 2 && view === 'main';
  const ranked = useMemo(() => showGrid ? rankCategories(categories, data.transactions, kind, today) : [], [showGrid, categories, data.transactions, kind, today]);
  const selectedCat = useMemo(() => categories.find((c) => c.id === categoryId && c.type === kind), [categories, categoryId, kind]);
  // the grid shows parents only; a selected sub highlights its parent and shows the sub chips
  const selectedRoot = rootOf(selectedCat, categories);
  const subs = useMemo(() => childrenOf(selectedRoot?.id, categories), [selectedRoot?.id, categories]);
  const top = useMemo(() => {
    if (!options.pins.length) return ranked;
    const pins = new Set(options.pins);
    return [...ranked].sort((a,b) => Number(pins.has(b.id!)) - Number(pins.has(a.id!)));
  }, [ranked, options.pins]);
  const needsPrices = !expr && !hidden;
  const prices = useMemo(() => {
    if (!needsPrices || !selectedCat || isEdit) return [];
    const recent = new Map<number, number>();
    for (const tx of data.transactions) {
      if (tx.categoryId === selectedCat.id && tx.type === mode && tx.amount > 0)
        recent.set(tx.amount, Math.max(tx.createdAt, recent.get(tx.amount) ?? 0));
    }
    return [...recent].sort((a,b) => b[1] - a[1]).slice(0,4).map(([price]) => price);
  }, [needsPrices, selectedCat, isEdit, mode, data.transactions]);
  // Drafts are kept in this tab only, never persisted across browser sessions.
  useEffect(() => {
    if (isEdit || prefill || busy || pending || (mode !== 'expense' && mode !== 'income')) return;
    const save = () => {
      if (!note && !expr) return;
      try {
        sessionStorage.setItem(draftKey, JSON.stringify({ mode, date, expr, note, categoryId, accountId, at: Date.now() }));
      } catch { /* storage unavailable */ }
    };
    const hide = () => { if (document.hidden) save(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', save);
    };
  }, [isEdit, prefill, busy, pending, mode, date, expr, note, categoryId, accountId]);

  const amount = evaluateExpression(expr);
  const accountsById = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);
  const account = accountId == null ? data.accounts[0] : accountsById.get(accountId);
  const toAccount = accountsById.get(toAccountId);

  // Let the keypad paint before ranking suggestions on a cold ledger.
  const [suggest, setSuggest] = useState(data.transactions.length < 1000);
  useEffect(() => {
    if (suggest) return;
    let next = 0;
    const frame = requestAnimationFrame(() => { next = requestAnimationFrame(() => setSuggest(true)); });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(next); };
  }, [suggest]);
  const showRepeats = suggest && data.ready && !note && !selectedCat;
  const quick = useMemo(
    () => (!showRepeats || isEdit || mode === 'transfer' || mode === 'udhaar' ? [] : getQuickRepeats(data.transactions, mode, 6)),
    [showRepeats, isEdit, mode, data.transactions]
  );
  const lookupTitle = React.useDeferredValue(title);
  const lastPrice = useMemo(
    () => mode === 'udhaar' || mode === 'transfer' ? undefined : latestPrice(lookupTitle, mode, data.transactions, editingTx?.id),
    [lookupTitle, mode, data.transactions, editingTx?.id]
  );
  const memory = lookupTitle === title ? comparePrice(amount, lastPrice) : null;
  const people = useMemo(() => {
    if (mode !== 'udhaar') return [];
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
  }, [data.debts, person, mode]);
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

  const submit = async (catOverride?: Category, another = false) => {
    if (busy || !canSave) return;
    const amt = evaluateExpression(expr);
    if (amt > 9999999999 || !Number.isFinite(amt) || /\/0+(?:\.0*)?(?:[+*/-]|$)/.test(expr)) {
      goStep(1); toastError(t('add.invalidCalc')); return;
    }
    if (!(amt > 0)) {
      haptic('error');
      goStep(1);
      setAmountError(true);
      toast(t('add.needAmount'));
      return;
    }
    const accId = account?.id;


    // ---- udhaar
    if (mode === 'udhaar') {
      const name = person.trim();
      if (!name) {
        haptic('error');
        toast(t('add.needPerson'));
        if (step !== 3) goStep(3);
        window.setTimeout(() => personRef.current?.focus(), 60);
        return;
      }
      setBusy(true);
      try {
        const row: Omit<DebtRecord, 'id'> = { personName: name, type: debtDir, amount: amt, paidAmount: 0, note: note.trim(), date, settled: false };
        const id = (await db.debts.add(row as DebtRecord)) as number;
        showUndo(
          t(debtDir === 'lent' ? 'add.udhaarGaveToast' : 'add.udhaarTookToast', { person: name, amount: money(amt) }),
          async () => {
            await db.transaction('rw', db.debts, async () => {
              const current = await db.debts.get(id);
              if (!current || current.paidAmount || current.personName !== name || current.amount !== amt) throw Error('Debt changed');
              await db.debts.delete(id);
            });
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

    if (accId == null) { toastError(t('add.noAccount')); return; }
    // ---- transfer checks
    if (mode === 'transfer' && (toAccount?.id == null || toAccount.id === accId)) {
      haptic('error');
      toast(t('add.sameAccount'));
      return;
    }

    const cat =
      mode === 'transfer' ? undefined : catOverride ?? selectedCat;
    if (mode !== 'transfer' && !cat) { goStep(2); toast(t('add.pickCategoryTitle')); return; }
    const finalTitle = (showTitle && title.trim()) || (cat ? displayName(cat, lang) : '') || t('common.transfer');
    const row: Omit<Transaction, 'id'> = {
      type: mode as TransactionType,
      amount: amt,
      title: finalTitle,
      description: note.trim(),
      categoryId: cat?.id,
      accountId: accId,
      toAccountId: mode === 'transfer' ? toAccount?.id : undefined,
      date,
      time: editingTx?.time || localTime(),
      createdAt: editingTx?.createdAt ?? Date.now(),
      hasReceipt: Boolean(receipt),
    };


    setPreviewRow(row);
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
        await db.transaction('rw', [db.transactions,db.receipts,db.categories,db.accounts], async () => {
          if (!await db.accounts.get(accId) || (row.toAccountId != null && !await db.accounts.get(row.toAccountId)))
            throw Error('Account no longer available');
          if (row.type !== 'transfer' && (row.categoryId == null || (await db.categories.get(row.categoryId))?.type !== row.type))
            throw Error('Category no longer available');
          // Bulk imports can put thousands of rows in the duplicate window.
          // Use the narrower index, keeping the exact same duplicate criteria.
          const now = Date.now();
          const windowRows = db.transactions.where('createdAt').between(now-120000, now+120000);
          const count = await windowRows.count();
          const matchingTitle = db.transactions.where('title').equals(finalTitle);
          const recent = count > 256 && await matchingTitle.count() < count
            ? (await matchingTitle.toArray()).filter(tx => tx.createdAt >= now-120000 && tx.createdAt < now+120000)
            : await windowRows.toArray();
          if (recent.some(tx => tx.date === date && tx.accountId === accId && tx.toAccountId === row.toAccountId &&
            tx.type === mode && tx.categoryId === row.categoryId && tx.amount === amt &&
            tx.title === finalTitle && tx.description === row.description) && !window.confirm(t('add.duplicateWarn'))) return;
          newId = (await db.transactions.add(row as Transaction)) as number;
          if (receipt) await db.receipts.put({ id: newId, data: receipt });
        });
        if (!newId) { setBusy(false); setPreviewRow(null); return; }
        if (!data.ready) window.dispatchEvent(new Event('hf-draft-saved'));
        showUndo(
          t('add.savedToast', { title: finalTitle, amount: money(amt) }),
          async () => {
            await db.transaction('rw', db.transactions, db.receipts, async () => {
              await db.receipts.delete(newId);
              await db.transactions.delete(newId);
            });
            if (!data.ready) window.dispatchEvent(new Event('hf-draft-saved'));
          },
          { label: t('common.undo') }
        );
      }
      if (!isEdit && !pending && !prefill) forgetDraft();
      if (another && !isEdit) {
        writePrefs({ type: mode, accountId: accId });
        haptic('save');
        setExpr(''); setTitle(''); setNote(''); setCategoryId(undefined);
        setReceiptState(undefined); setReceiptChanged(false); setShowTitle(false);
        setPreviewRow(null);
        setSteps(options.first === 'category' ? [1, 2] : [1]);
        setBusy(false);
        return;
      }
      finish({ accountId: accId, toAccountId: mode === 'transfer' ? toAccount?.id : undefined });
    } catch (err) {
      setPreviewRow(null);
      console.warn('[HisabFlow] save tx failed', err);
      haptic('error');
      toastError(t('common.saveFailed'));
      setBusy(false);
    }
  };

  /** Step 1 main key: "Next ›" (category / details) or "Add ✓" once a category is chosen. */
  const primary = () => {
    if (!(amount > 0)) {
      haptic('error');
      setAmountError(true);
      toast(t('add.needAmount'));
      return;
    }
    haptic('tap');
    if (mode === 'transfer' || mode === 'udhaar') goStep(3);
    else if (selectedCat) void submit();
    else goStep(2);
  };
  const primaryRef = useRef(primary);
  React.useLayoutEffect(() => {
    primaryRef.current = primary;
  });

  // keyboard on desktop / hardware keyboards
  const submitRef = useRef(submit);
  const runPrimary = useCallback(() => primaryRef.current(), []);
  const pickFrom = useCallback(() => setView('fromAccount'), []);
  const pickTo = useCallback(() => setView('toAccount'), []);
  React.useLayoutEffect(() => {
    submitRef.current = submit;
  });
  useEffect(() => {
    if (busy || view !== 'main' || step !== 1) return;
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
        primaryRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, step, onKey, busy]);

  const positive = amount > 0;
  const pickCategory = useCallback((c: Category) => {
    haptic('select');
    setCategoryId(c.id);
    setView('main');
    setAmountError(!positive);
    goStep(positive ? 3 : 1);
  }, [positive, goStep]);

  /** Long-press on a category: add at once (power users), when there is an amount. */
  const longPickCategory = useCallback((c: Category) => {
    if (isEdit || !positive || !data.ready) return pickCategory(c);
    haptic('select');
    setCategoryId(c.id);
    void submitRef.current(c);
  }, [isEdit, positive, data.ready, pickCategory]);

  const pickSub = (c: Category) => {
    haptic('select');
    setCategoryId(c.id);
    goStep(3);
  };

  const onDateTap = () => {
    haptic('select');
    const input = dateRef.current;
    if (input?.showPicker) {
      try { input.showPicker(); return; } catch { /* inline fallback */ }
    }
    setDatePickOpen(true);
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
    if (!editingTx || busy || !data.ready) return;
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
    if (!editingTx) return;
    if (busy) return; // already deleting (a long press also fires a click)
    // not a silent no-op while the app is still loading: say so
    if (!data.ready) { toast(t('common.loading')); return; }
    setBusy(true);
    try {
      if (await deleteTransactionWithUndo(editingTx)) onClose();
      else setBusy(false);
    } catch {
      setBusy(false);
    }
  };

  const onQuickTap = async (q: QuickRepeat) => {
    if (busy || !data.ready) return;
    setBusy(true);
    try { if (await saveQuickRepeat(q, date || today)) onClose(); }
    finally { setBusy(false); }
  };
  const onQuickLong = (q: QuickRepeat) => {
    haptic('select');
    setExpr(String(q.amount));
    setTitle(q.title);
    setShowTitle(true);
    setCategoryId(q.categoryId);
    if (q.accountId != null && accountsById.has(q.accountId)) setAccountId(q.accountId);
    goStep(3);
  };

  const changeMode = (m: AddMode) => {
    haptic('select');
    setMode(m);
    if (m === 'transfer' && (toAccountId == null || toAccountId === account?.id)) {
      setToAccountId(data.accounts.find((a) => a.id !== account?.id)?.id);
    }
  };

  // ---------------------------------------------------------------- sub pages
  const bulkGuard = useRef<(() => Promise<boolean>) | null>(null);
  const backToMain = async () => {
    if (busy || (view === 'bulk' && bulkGuard.current && !await bulkGuard.current())) return;
    setView('main');
  };
  const requestClose = async () => {
    if (busy) return;
    const changed = expr !== init.expr || title !== init.title || note !== init.note ||
      categoryId !== init.categoryId || accountId !== init.accountId || date !== init.date ||
      mode !== init.mode || person.trim() || receiptChanged !== init.receiptChanged || toAccountId !== init.toAccountId;
    if (changed && !await confirmSheet({title:t('add.discardDraft'),tone:'danger'})) return;
    if (!pending && !isEdit && !prefill) forgetDraft();
    onClose();
  };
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
    sub = <BulkAdd guard={bulkGuard} data={data} initialText={bulkText} onDone={onClose} onCancel={backToMain} />;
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
      <Sheet size="screen" open onClose={backToMain} ariaLabel={sheetLabel}>
        {data.ready ? sub : <progress aria-label={sheetLabel} className="my-4 w-full" />}
      </Sheet>
    );
  }

  // ---------------------------------------------------------------- main page
  // Expense / Income up front; Transfer and Udhaar sit behind the third "More ▾" segment.
  const extraModes: { id: AddMode; label: string }[] = [{ id: 'transfer', label: t('common.transfer') }];
  if (!isEdit) extraModes.push({ id: 'udhaar', label: t('common.udhaar') });
  const extraOn = mode === 'transfer' || mode === 'udhaar';
  const hasCategory = mode === 'expense' || mode === 'income';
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
  const big = step === 1;
  const bigSize = !big
    ? 'text-[26px]'
    : bigText.length > 12
      ? 'text-[28px]'
      : bigText.length > 9
        ? 'text-[34px]'
        : 'text-[40px]';
  const currency = data.settings?.currency || 'Rs';
  const amountTone = amountError
    ? 'text-red-600 dark:text-red-400'
    : !expr
      ? 'text-slate-600 dark:text-slate-300'
      : mode === 'income'
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-slate-900 dark:text-white';
  const saveLabel = isEdit ? t('add.update') : t('common.saveEntry');
  const reviewLabel = !isEdit && lang === 'en' ? mode === 'expense' ? 'Save expense' : mode === 'income' ? 'Save income' : mode === 'udhaar' ? 'Save udhaar' : 'Save transfer' : saveLabel;
  const keypadNext = hasCategory ? !selectedCat : true;

  const closeBtn = (
    <button
      type="button"
      disabled={busy} onClick={() => void requestClose()}
      aria-label={t('common.close')}
      className="-me-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 active:bg-slate-100 dark:text-slate-400 dark:active:bg-slate-800"
    >
      <X className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
    </button>
  );

  const amountText = (
    <>
      {showOp && big && (
        <p dir="ltr" className="truncate text-start text-[14px] font-medium tabular-nums text-slate-600 dark:text-slate-400 rtl:text-end">
          {formatExpression(expr, fmt)} =
        </p>
      )}
      <p dir="ltr" className={`flex items-baseline gap-2 truncate font-bold leading-tight tabular-nums tracking-tight rtl:justify-end ${amountTone}`}>
        <span className={`${big ? 'text-[18px]' : 'text-[15px]'} font-semibold text-slate-500 dark:text-slate-400`}>{currency}</span>
        <span className={bigSize}>{bigText}</span>
      </p>
    </>
  );

  // ---- pinned top (never scrolls away)
  const pinned =
    step === 1 ? (
      <div>
        <div className="flex items-center gap-1.5">
          <div ref={typeBoxRef} className="relative min-w-0 flex-1">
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
          {closeBtn}
        </div>
        <div className="mt-2 min-w-0" aria-live="polite" data-testid="add-amount">
          {amountText}
          {amountError && <p role="alert" className="text-sm text-rose-600">{t('add.needAmount')}</p>}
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
      </div>
    ) : (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => goStep(1)}
          aria-label={`${t('add.changeAmount')}: ${currency} ${bigText}`}
          className="min-w-0 flex-1 rounded-xl text-start active:opacity-70"
          data-testid="add-amount"
        >
          <span className="block text-[12px] font-semibold text-slate-500 dark:text-slate-400">
            {mode === 'income' ? t('common.income') : mode === 'transfer' ? t('common.transfer') : mode === 'udhaar' ? t('common.udhaar') : t('common.expense')}
          </span>
          {amountText}
        </button>
        {isEdit && step === 3 && (
          <>
            <button
              type="button"
              onClick={() => void duplicate()}
              onContextMenu={(e) => e.preventDefault()}
              aria-label={t('add.duplicate')}
              className="grid h-11 w-11 shrink-0 select-none place-items-center [-webkit-touch-callout:none] [touch-action:manipulation] rounded-full text-slate-600 active:bg-slate-100 dark:text-slate-300 dark:active:bg-slate-800"
            >
              <Copy className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              // a long press on a phone opens the context menu and swallows the click; treat it as a tap
              onContextMenu={(e) => { e.preventDefault(); void remove(); }}
              aria-label={t('common.delete')}
              aria-busy={busy}
              className="grid h-11 w-11 shrink-0 select-none place-items-center rounded-full text-red-600 [-webkit-touch-callout:none] [touch-action:manipulation] aria-busy:opacity-50 active:bg-red-50 dark:text-red-400 dark:active:bg-red-950/40"
            >
              <Trash2 className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
            </button>
          </>
        )}
        {closeBtn}
      </div>
    );

  // ---- shared bits
  const favorite = selectedRoot && options.pins.includes(selectedRoot.id!);
  const categoryRow = (
    <div className="flex gap-1">
    <button
      type="button"
      onClick={() => goStep(2)}
      data-testid="category-row"
      className="flex h-14 w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 text-start active:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:active:bg-slate-800"
    >
      {selectedCat ? (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${selectedCat.color}22`, color: selectedCat.color }} aria-hidden="true">
          <DynamicIcon name={selectedCat.icon} className="h-[18px] w-[18px]" />
        </span>
      ) : (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" aria-hidden="true">
          <LayoutGrid className="h-[18px] w-[18px]" strokeWidth={ICON_STROKE} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-semibold text-slate-500 dark:text-slate-400">{t('add.category')}</span>
        <span className={`block truncate text-[15px] font-semibold ${selectedCat ? 'text-slate-900 dark:text-white' : 'text-emerald-700 dark:text-emerald-400'}`}>
          {selectedCat ? displayName(selectedCat, lang) : t('add.selectCat')}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 rtl:-scale-x-100" strokeWidth={ICON_STROKE} aria-hidden="true" />
    </button>
    {selectedRoot && <button type="button" aria-label={t('add.pinCategory')} aria-pressed={!!favorite}
      className="w-11 shrink-0 text-xl text-amber-600" onClick={() => {
        const id = selectedRoot.id!;
        updateOptions({ ...options, pins: favorite ? options.pins.filter(x => x !== id) : [...options.pins,id] });
      }}>{favorite ? '★' : '☆'}</button>}
    </div>
  );
  const datePill = (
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
  );
  const accountPill = hasCategory && (
    <Pill
      icon={<Wallet className="h-4 w-4" strokeWidth={ICON_STROKE} />}
      label={account?.name ?? t('common.cash')}
      onClick={() => setView('account')}
      ariaLabel={`${t('add.accountLabel')}: ${account?.name ?? ''}`}
    />
  );
  const datePicker = datePickOpen && (
    <label className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-slate-700 dark:text-slate-300">
      {t('add.pickDate')}
      <DateField
        value={date}
        onChange={(e) => e.target.value && setDate(e.target.value)}
        className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[15px] dark:border-slate-700 dark:bg-slate-900"
      />
    </label>
  );
  const fieldCls =
    'w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[16px] font-medium placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:placeholder:text-slate-400';

  // ---- body + footer per step
  let body: React.ReactNode;
  let footer: React.ReactNode = null;

  if (step === 1) {
    body = (
      <div className="space-y-3 pt-1">
        <div className="flex gap-2">
          {datePill}
          {accountPill}
        </div>
        {pending && <div className="rounded-xl p-2 bg-amber-50 dark:bg-amber-950 text-sm">
          {t('add.restoreDraft')} · {shortDate(pending.date, lang)}
          <div className="flex gap-4">
            <button type="button" disabled={!!expr || !!note} className="min-h-11 font-semibold disabled:opacity-40" onClick={() => {
              setMode(pending.mode); setDate(pending.date); setNote(pending.note); setExpr(pending.expr);
              setCategoryId(categories.find(c => c.id === pending.categoryId && !c.hidden)?.id);
              if (pending.accountId && accountsById.has(pending.accountId)) setAccountId(pending.accountId);
              setPending(null); forgetDraft();
            }}>{t('add.resumeDraft')}</button>
            <button type="button" onClick={() => { if (confirm(t('add.discardDraft'))) { setPending(null); forgetDraft(); } }}>{t('common.delete')}</button>
          </div>
        </div>}
        {datePicker}
        {hasCategory && categoryRow}
        {!!prices.length && !expr && !hidden && <div className="flex gap-2 overflow-x-auto">
          {prices.map(price => <button className="rounded-xl px-3 min-h-11 whitespace-nowrap text-sm bg-emerald-50 dark:bg-emerald-950" key={price}
            onClick={() => { setExpr(String(price)); setAmountError(false); }}>{money(price)}</button>)}
        </div>}
        {hasCategory && <input autoFocus={first === 'note' && !selectedCat} aria-label={t('add.note')} maxLength={500} placeholder={t('add.note')} value={note}
          onChange={e => setNote(e.target.value)} onFocus={() => setTypingNote(true)}
          onBlur={() => setTypingNote(false)} enterKeyHint="done"
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.currentTarget.blur(); primary(); } }}
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-base" />}
        {data.ready && !note && !selectedCat && quick.length > 0 && (
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5" aria-label={t('add.quickTitle')} role="group">
            {quick.map((q) => (
              <QuickChip key={`${q.title}|${q.amount}`} item={q} label={money(q.amount)} onTap={(x) => void onQuickTap(x)} onLong={onQuickLong} />
            ))}
          </div>
        )}
      </div>
    );
    footer = typingNote ? (
      <button type="button" className="min-h-12 w-full rounded-xl bg-emerald-700 font-semibold text-white"
        onPointerDown={e => e.preventDefault()} onClick={() => {
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          if (amount > 0) primary();
        }}>{amount > 0 ? keypadNext ? t('add.next') : saveLabel : t('add.first_amount')}</button>
    ) : (
      <>
        <div className="flex items-center gap-1 mb-1.5">
        {(['*','/','%'] as const).map(key => (
          <button type="button" key={key} className="size-11 shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold text-lg" onClick={() => {
            if (key !== '%') return onKey(key);
            // A discount/surcharge applies to the running subtotal.
            const tail = expr.match(/^(.*)([+-])(\d+(?:\.\d+)?)$/);
            const n = tail ? evaluateExpression(tail[1]) * (1 + (tail[2] === '-' ? -1 : 1) * Number(tail[3]) / 100) : amount / 100;
            if (n >= 0 && n <= 9999999999) setExpr(String(Math.round(n * 100) / 100));
          }}>{key === '*' ? '×' : key === '/' ? '÷' : '%'}</button>
        ))}
        {/* switch to voice right above the keypad, where the thumb already is */}
        {!isEdit && (
          <button
            type="button"
            onClick={() => {
              haptic('tap');
              setView('voice');
            }}
            aria-label={t('add.speak')}
            className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-50 px-2 text-[13px] font-semibold text-emerald-700 active:scale-[0.98] active:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            <Mic className="size-[18px] shrink-0" strokeWidth={ICON_STROKE} aria-hidden="true" />
            <span className="truncate">{lockText('speakShort')}</span>
          </button>
        )}
        {!isEdit && (
          <button
            type="button"
            onClick={() => {
              haptic('tap');
              onClose();
              shell.openMore('scan');
            }}
            aria-label={lockText('scanFromPhoto')}
            className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-50 px-2 text-[13px] font-semibold text-sky-800 active:scale-[0.98] active:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:bg-sky-950/50 dark:text-sky-300"
          >
            <ScanText className="size-[18px] shrink-0" strokeWidth={ICON_STROKE} aria-hidden="true" />
            <span className="truncate">{lockText('scanShort')}</span>
          </button>
        )}
        </div>
        <Keypad
          onKey={onKey}
          onSubmit={runPrimary}
          submitLabel={keypadNext ? t('add.next') : saveLabel}
          next={keypadNext}
          busy={busy || (!canSave && !keypadNext)}
        />
      </>
    );
  } else if (step === 2) {
    body = (
      <div className="pt-1">
        <p className="mb-2 text-[13px] font-semibold text-slate-600 dark:text-slate-400">
          {t('add.pickCategoryTitle')}
          {!isEdit && amount > 0 && <span className="block text-[12px] font-medium text-slate-500 dark:text-slate-500">{t('add.longPressSaves')}</span>}
        </p>
        <CategoryGrid
          top={top}
          total={ranked.length}
          selectedId={selectedRoot?.id}
          onPick={pickCategory}
          onLong={longPickCategory}
          onMore={() => setView('allCats')}
          categories={categories}
          kind={kind}
          onNewNamed={(name) => {
            setNewCatName(name);
            setNewCatParent(undefined);
            setView('newCat');
          }}
          onNew={() => {
            setNewCatName('');
            setNewCatParent(undefined);
            setView('newCat');
          }}
        />
      </div>
    );
  } else {
    body = (
      <div className="space-y-3 pt-1">
        {hasCategory && categoryRow}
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
        {mode === 'transfer' && (
          <TransferCards
            from={account}
            to={toAccount}
            balances={data.balances}
            money={money}
            hidden={hidden}
            onPickFrom={pickFrom}
            onPickTo={pickTo}
            onSwap={() => {
              haptic('select');
              const a = account?.id;
              setAccountId(toAccount?.id);
              setToAccountId(a);
            }}
          />
        )}
        {mode === 'udhaar' && (
          <>
            <p className="text-sm font-medium">{lang === 'en' ? 'Udhaar only. Your account balances and expenses stay the same.' : lang === 'ur' ? 'صرف ادھار درج ہوگا۔ بیلنس اور خرچ نہیں بدلیں گے۔' : 'Sirf udhaar likha jayega. Balance aur kharcha nahi badlenge.'}</p>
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
                maxLength={60}
                autoComplete="off"
                enterKeyHint="done"
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                placeholder={t('add.personPh')}
                className={`h-12 ${fieldCls}`}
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
                {personBalance > 0 ? t('add.personOwesYou', { person: person.trim() }) : t('add.youOwePerson', { person: person.trim() })}{' '}
                <Num className="font-semibold text-slate-900 dark:text-white">{money(Math.abs(personBalance))}</Num>
              </p>
            )}
          </>
        )}

        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
          {datePill}
          {accountPill}
          {mode !== 'udhaar' && (
            <Pill
              icon={<Camera className="h-4 w-4" strokeWidth={ICON_STROKE} />}
              label={receipt ? t('add.receiptAdded') : t('add.receipt')}
              active={Boolean(receipt)}
              onClick={() => fileRef.current?.click()}
            />
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onReceiptFile(e)} aria-hidden="true" tabIndex={-1} />
        </div>
        {datePicker}
        {receipt && (
          <div className="inline-flex items-center gap-2">
            <button type="button" onClick={() => setViewPhoto(true)} aria-label={t('add.receiptPreview')} className="relative shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
              {/* eslint-disable-next-line @next/next/no-img-element -- local data: URL, next/image cannot optimise it */}
              <img src={receipt} alt="" className="h-16 w-16 rounded-xl border border-slate-200 object-cover dark:border-slate-700" />
              <span className="absolute right-1 bottom-1 grid size-6 place-items-center rounded-full bg-black/60 text-white"><ZoomIn size={14} aria-hidden="true" /></span>
            </button>
            {viewPhoto && <ImageViewer src={receipt} alt={t('add.receiptPreview')} closeLabel={t('common.close')} onClose={() => setViewPhoto(false)} />}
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

        {showTitle && mode !== 'udhaar' && (
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('add.titleLabel')}</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              enterKeyHint="done"
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              className={`h-12 ${fieldCls}`}
            />
          </label>
        )}

        {/* the note: always visible here (saved as the entry's description) */}
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('add.note')}</span>
          <textarea
            enterKeyHint="done"
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={Math.min(6, Math.max(3, Math.ceil(note.length / 30)))}
            maxLength={500}
            data-testid="add-note"
            placeholder={mode === 'income' ? t('add.detailsPhIncome') : mode === 'udhaar' ? t('add.notePhUdhaar') : t('add.detailsPh')}
            className={`min-h-[3.25rem] resize-y py-3 leading-snug ${fieldCls}`}
          />
        </label>

        {!isEdit && (
          <button
            type="button"
            onClick={() => {
              setBulkText('');
              setView('bulk');
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl px-1 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400"
          >
            <ListPlus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t('add.bulkEntry')}
          </button>
        )}
      </div>
    );
    footer = (
      <div className="flex gap-2">
      {!isEdit && hasCategory && <button type="button" disabled={busy || !canSave} onClick={() => void submit(undefined, true)}
        aria-label={t('add.saveAnother')} className="flex-1 min-w-0 rounded-2xl text-sm font-semibold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">{lang === 'en' ? 'Save + next' : t('add.saveAnother')}</button>}
      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy || !canSave}
        data-testid="add-save"
        className="flex min-h-[52px] flex-[1.3] min-w-0 text-sm items-center justify-center gap-1 rounded-2xl bg-emerald-600 text-[16px] font-bold text-white shadow-sm shadow-emerald-600/25 active:scale-[0.98] active:bg-emerald-700 disabled:opacity-60"
      >
        <Check className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
        {reviewLabel}
      </button>
      </div>
    );
  }

  // Render the pending entry immediately. Keep the draft mounted until commit so failures can roll back.
  if (previewRow) return (
    <Sheet open ariaLabel={sheetLabel} noSwipe onClose={() => {}}>
      <div role="status" aria-busy="true" className="flex items-center gap-3 py-4">
        <span className="size-5 rounded-full border-2 border-emerald-600 border-t-transparent motion-safe:animate-spin" />
        <span className="min-w-0 flex-1 truncate font-semibold">{previewRow.title}</span>
        <span dir="ltr" className="font-semibold tabular-nums">{hidden ? '••••' : money(previewRow.amount)}</span>
      </div>
    </Sheet>
  );
  return (
    <Sheet
      open size="screen"
      // back button / swipe down / backdrop: one step back (3 -> 2 -> 1), then close
      onClose={() => { if (!busy) { if (steps.length > 1) setSteps(st => st.slice(0,-1)); else void requestClose(); } }}
      ariaLabel={sheetLabel}
      pinned={pinned}
      footer={canSave ? footer : <><progress aria-label={sheetLabel} className="block h-1 w-full mb-1" />{footer}</>}
    >
      <div key={step} aria-busy={busy} inert={busy}>{body}</div>
      {busy && <div role="status" aria-label={saveLabel} className="absolute inset-0 z-40 grid place-items-center bg-black/10">
        <span className="size-7 rounded-full border-4 border-emerald-600 border-t-transparent motion-safe:animate-spin" />
      </div>}
    </Sheet>
  );
}
