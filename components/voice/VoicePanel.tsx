'use client';

// Voice flow content (used by VoiceSheet and inside the Add sheet's mic key):
//   listening (live transcript, auto-stop on silence) -> confirm card (tappable chips) -> applyVoicePlan -> Undo toast.
// The text box ALWAYS works (unsupported / blocked / denied / no speech / offline), with identical parsing.
// The mic is released on close, tab hide and unmount.

import { useShell } from '@/components/shell/shell-context';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowRightLeft, Calendar, Check, CircleHelp, FolderPlus, ListPlus, Mic, MicOff, Pencil, Sparkles, Square, Trash2, X } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { localDate } from '@/lib/date';
import { DynamicIcon } from '@/lib/icons';
import { getLang, useLang, useT } from '@/lib/i18n';
import { configureHaptics, haptic } from '@/lib/ui/haptics';
import { showUndo, toastError } from '@/lib/ui/toast';
import { cmdText, voiceResultText } from './result-text';
import { deleteCategorySafely } from '@/lib/ui/delete-actions';
import type { Category, Transaction } from '@/lib/types';
import type { DraftEntry, ListenHandle, SpeechErrorCode, VoiceContext, VoiceIntent, VoicePlan } from '@/lib/voice';
import { BulkAdd } from '../add/BulkAdd';
import { CategoryPicker, NewCategoryForm } from '../add/CategoryViews';
import { fallbackCategory, isMultiLine, kindOf, shortDate, dateWord } from '../add/add-utils';
import { ICON_STROKE, Num, Segmented, Toggle, moneyFmt } from '../add/ui';
import { isIOS, loadVoice, loadedVoice, prefetchVoice, type VoiceModule } from './engine';
import { categoryLabel, displayName } from '@/lib/categories';

type Phase = 'idle' | 'listening' | 'review' | 'bulk' | 'pickCategory' | 'newCategory';

type VoiceRule = { word: string; id: number };
import { bookSuffix } from '@/lib/books';
const voiceRulesKey = 'hisabflow:voice-rules' + bookSuffix;
const words = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
function voiceRules(): VoiceRule[] {
  try {
    const list = JSON.parse(localStorage.getItem(voiceRulesKey) || '[]');
    return Array.isArray(list) ? list.filter(r => typeof r?.word === 'string' && Number.isInteger(r.id)) : [];
  } catch { return []; }
}
const USED_KEY = 'hf:voice:used';
const LOW = 0.6;
const HIGH = 0.8;

function speechAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

function readUsed(): boolean {
  try {
    return window.localStorage.getItem(USED_KEY) === '1';
  } catch {
    return false;
  }
}

const ERR_KEY: Record<SpeechErrorCode, string> = {
  'not-supported': 'add.voiceErrNotSupported',
  'permission-denied': 'add.voiceErrDenied',
  blocked: 'add.voiceErrBlocked',
  network: 'add.voiceErrNetwork',
  'no-speech': 'add.voiceErrNoSpeech',
  'audio-capture': 'add.voiceErrNoMic',
  aborted: 'add.voiceErrAborted',
  unknown: 'add.voiceErrUnknown',
};

function autoSaveable(intents: VoiceIntent[]): boolean {
  return (
    intents.length > 0 &&
    intents.every(
      (it) =>
        it.kind === 'add' &&
        it.entries.length > 0 &&
        it.entries.every(
          (e) => e.amount != null && e.amount > 0 && !e.foreignAmount && e.confidence >= HIGH && (e.type === 'transfer' || e.categoryId != null || e.newCategory)
        )
    )
  );
}

function isActionable(it: VoiceIntent): boolean {
  switch (it.kind) {
    case 'add':
      return it.entries.some((e) => e.amount != null && e.amount > 0);
    case 'debt':
      return it.amount != null && it.amount > 0 && !!it.person.trim();
    case 'debt-settle':
      return !!it.person.trim();
    case 'delete':
    case 'edit':
      return it.targetTxId != null;
    case 'cat-create':
      return it.existingId == null && !!it.name.trim();
    case 'cat-delete':
      return it.categoryId != null;
    case 'cat-rename':
      return it.categoryId != null && !!it.to.trim();
    case 'move':
      return it.txIds.length > 0 && (it.toCategoryId != null || !!it.newCategory);
    default:
      return false;
  }
}

/** The user's own category: deleted through deleteCategorySafely (it asks where entries go), never by the engine. */
function isOwnCategoryDelete(it: VoiceIntent): it is Extract<VoiceIntent, { kind: 'cat-delete' }> {
  return it.kind === 'cat-delete' && !it.builtIn && it.categoryId != null;
}

// ------------------------------------------------------------------ chips

const chipBase =
  'relative inline-flex h-10 min-w-0 max-w-full items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors focus-within:ring-2 focus-within:ring-emerald-500 active:scale-[0.98]';
const chipTone = (low: boolean) =>
  low
    ? 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-500/60 dark:bg-amber-950/40 dark:text-amber-200'
    : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

function AmountChip({
  value,
  money,
  low,
  emptyLabel,
  ariaLabel,
  onChange,
}: {
  value: number | null;
  money: (n: number) => string;
  low?: boolean;
  emptyLabel: string;
  ariaLabel: string;
  onChange: (n: number | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  if (editing) {
    const commit = () => {
      const n = parseFloat(draft.replace(/[^0-9.]/g, ''));
      onChange(Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null);
      setEditing(false);
    };
    return (
      <input
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        inputMode="decimal"
        enterKeyHint="done"
        dir="ltr"
        aria-label={ariaLabel}
        className="h-10 w-28 rounded-full border border-emerald-500 bg-white px-3 text-end text-[14px] font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:bg-slate-900"
      />
    );
  }
  const missing = value == null;
  return (
    <button
      type="button"
      onClick={() => {
        setDraft(value != null ? String(value) : '');
        setEditing(true);
      }}
      aria-label={ariaLabel}
      className={`${chipBase} ${chipTone(missing || !!low)}`}
    >
      {missing ? emptyLabel : <Num>{money(value)}</Num>}
    </button>
  );
}

function DateChip({ value, label, ariaLabel, onChange }: { value: string; label: string; ariaLabel: string; onChange: (d: string) => void }) {
  return (
    <label className={`${chipBase} ${chipTone(false)} cursor-pointer`}>
      <Calendar className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={ICON_STROKE} aria-hidden="true" />
      <span className="truncate">{label}</span>
      <input
        type="date"
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        aria-label={ariaLabel}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

function TxLine({ tx, category, money, lang, strike }: { tx: Transaction; category?: Category; money: (n: number) => string; lang: ReturnType<typeof useLang>; strike?: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60 ${strike ? 'opacity-70' : ''}`}>
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
        style={{ backgroundColor: `${category?.color ?? '#64748b'}22`, color: category?.color ?? '#64748b' }}
        aria-hidden="true"
      >
        <DynamicIcon name={category?.icon ?? 'Tag'} className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[15px] font-semibold ${strike ? 'line-through' : ''}`}>{tx.title}</span>
        <span className="block truncate text-[13px] text-slate-600 dark:text-slate-400">
          {category ? displayName(category, lang) : ''}
          {category ? ' · ' : ''}
          {shortDate(tx.date, lang)}
        </span>
      </span>
      <Num className={`shrink-0 text-[15px] font-semibold ${strike ? 'line-through' : ''} ${tx.type === 'income' ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
        {money(tx.amount)}
      </Num>
    </div>
  );
}

// ------------------------------------------------------------------ panel

export interface VoicePanelProps {
  data: AppData;
  autoStart?: boolean;
  initialText?: string;
  /** Called after a successful save or when the user is finished. */
  onDone: () => void;
  /** Optional header (e.g. back button when embedded in the Add sheet). */
  header?: React.ReactNode;
  /** Hold-to-talk (FAB long-press): don't auto-stop on short pauses; the caller stops via stopSignal. */
  holdToTalk?: boolean;
  /** Change this number (e.g. increment on pointerup) to stop listening and parse what was heard. */
  stopSignal?: number;
}

export function VoicePanel({ data, autoStart = false, initialText = '', onDone, header, holdToTalk = false, stopSignal }: VoicePanelProps) {
  const t = useT();
  const lang = useLang();
  const money = moneyFmt(data);
  const [today] = useState(() => localDate());
  const [supported] = useState(speechAvailable);
  const [used] = useState(readUsed);
  const [phase, setPhase] = useState<Phase>(() =>
    initialText.trim() && isMultiLine(initialText) ? 'bulk' : autoStart && !initialText.trim() && speechAvailable() && !isIOS() ? 'listening' : 'idle'
  );
  const [rules, setRules] = useState(voiceRules);
  const [ruleWord, setRuleWord] = useState('');
  const [ruleCat, setRuleCat] = useState('');
  const saveRules = (next: VoiceRule[]) => {
    try {
      localStorage.setItem(voiceRulesKey, JSON.stringify(next));
      setRules(next); setRuleWord('');
    } catch { toastError(t('common.saveFailed')); }
  };
  const [live, setLive] = useState('');
  const [text, setText] = useState(initialText);
  const [notice, setNotice] = useState<string | null>(null);
  const [plan, setPlan] = useState<VoicePlan | null>(null);
  const [intents, setIntents] = useState<VoiceIntent[]>([]);
  const [stash, setStash] = useState<Record<string, NonNullable<DraftEntry['newCategory']>>>({});
  const [pick, setPick] = useState<{ i: number; j: number; name?: string } | null>(null);
  const [allowAuto,setAllowAuto] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [pasted, setPasted] = useState(false);
  const [speechLang, setSpeechLang] = useState<'en-IN' | 'ur-PK' | 'hi-IN'>(() => data.settings?.voiceLang || 'en-IN');

  const handleRef = useRef<ListenHandle | null>(null);
  const stopPendingRef = useRef(false); // stop arrived before the engine had started
  const holdRef = useRef(holdToTalk);
  const lastStopRef = useRef(stopSignal);
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  const { openAdd } = useShell();
  const aliveRef = useRef(true);
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
    configureHaptics(data.settings?.haptics);
  }, [data]);

  const ctx = useCallback((): VoiceContext => {
    const d = dataRef.current;
    return {
      categories: d.categories,
      accounts: d.accounts,
      transactions: d.transactions,
      debts: d.debts,
      today: localDate(),
      lang: getLang(),
      currency: d.settings?.currency || 'Rs',
    };
  }, []);

  const parseWith = useCallback(
    (v: VoiceModule, src: string, spoken = false) => {
      const s = src.trim();
      if (!s) return;
      if (isMultiLine(s)) {
        setText(s);
        setPhase('bulk');
        return;
      }
      let p: VoicePlan;
      try {
        p = v.parseVoice(s, ctx());
      } catch (err) {
        console.warn('[HisabFlow] parse failed', err);
        p = { transcript: s, intents: [{ kind: 'unknown', message: '' }] };
      }
      const only = p.intents.length === 1 ? p.intents[0] : null;
      // Apply after parsing. Commands, debts, transfers and multi-entry plans never get rewritten.
      const phrase = ' ' + words(s) + ' ';
      const rule = voiceRules().filter(r => phrase.includes(' ' + r.word + ' ')).sort((a,b) => b.word.length - a.word.length)[0];
      const chosen = rule && dataRef.current.categories.find(c => !c.hidden && c.id === rule.id);
      if (only?.kind === 'unknown' && /^[\p{L}\p{M} ]{1,80}$/u.test(s)) {
        openAdd({ defaultDate: localDate(), prefill: { title: '', note: s, amount: 0, categoryId: chosen?.id, type: chosen?.type ?? 'expense' } });
        return;
      }
      const entry = only?.kind === 'add' && only.entries.length === 1 ? only.entries[0] : null;
      if (entry && chosen && entry.type !== 'transfer' && !entry.newCategory) {
        entry.categoryId = chosen.id;
        entry.type = chosen.type;
      }
      if (entry && !entry.amount && !entry.foreignAmount && !entry.newCategory && entry.type !== 'transfer') {
        openAdd({ defaultDate: entry.date || localDate(), prefill: {
          amount: 0, type: entry.type, categoryId: entry.categoryId, accountId: entry.accountId,
          title: entry.title, note: entry.note || s,
        } });
        return;
      }
      setPlan(p);
      setIntents(p.intents);
      setStash({});
      setNotice(null);
      setPhase('review');
      setCountdown(allowAuto && spoken && !chosen && document.hasFocus() && autoSaveable(p.intents) ? 5 : null);
    },
    [ctx, openAdd, allowAuto]
  );

  const parseText = useCallback(
    async (src: string) => {
      try {
        const v = await loadVoice();
        if (aliveRef.current) parseWith(v, src);
      } catch {
        setNotice(t('add.engineFailed'));
      }
    },
    [parseWith, t]
  );

  const beginListening = useCallback(async () => {
    // Use the already-loaded engine synchronously when we can: iOS Safari (and some Android browsers)
    // only allow the mic to start inside the tap itself, and an await would lose that tap.
    let v: VoiceModule | null = loadedVoice();
    if (!v) {
      try {
        v = await loadVoice();
      } catch {
        if (!aliveRef.current) return;
        setNotice(t('add.engineFailed'));
        setPhase('idle');
        return;
      }
    }
    const engine = v;
    if (!aliveRef.current) return;
    handleRef.current?.abort();
    let gotFinal = false;
    stopPendingRef.current = false;
    handleRef.current = engine.startListening({
      lang: speechLang,
      ...(holdRef.current ? { silenceMs: 6000, noSpeechMs: 10000 } : {}),
      onInterim: (s) => setLive(s),
      onFinal: (s) => {
        gotFinal = true;
        setText(s);
        parseWith(engine, s, true);
      },
      onError: (code) => {
        if (code === 'aborted') return;
        haptic('error');
        // iPhone: Safari's own mic often refuses (esp. from the Home Screen app). The keyboard mic always
        // works, so point there and open the text box.
        const ios = isIOS() && (code === 'permission-denied' || code === 'blocked' || code === 'unknown' || code === 'not-supported');
        setNotice(t(ios ? 'add.voiceIosKeyboard' : ERR_KEY[code] ?? 'add.voiceErrUnknown'));
        setPhase('idle');
        if (ios) window.setTimeout(() => document.querySelector<HTMLTextAreaElement | HTMLInputElement>('[data-voice-input]')?.focus(), 50);
      },
      onEnd: () => {
        handleRef.current = null;
        if (!gotFinal) setPhase((p) => (p === 'listening' ? 'idle' : p));
      },
    });
    if (stopPendingRef.current) {
      stopPendingRef.current = false;
      // released before recognition started: give it a moment to hear, then stop
      window.setTimeout(() => handleRef.current?.stop(), 700);
    }
  }, [parseWith, speechLang, t]);

  // Hold-to-talk release: the caller bumps stopSignal -> finish listening and parse.
  useEffect(() => {
    if (stopSignal === lastStopRef.current) return;
    lastStopRef.current = stopSignal;
    if (handleRef.current) handleRef.current.stop();
    else if (phaseRef.current === 'listening') stopPendingRef.current = true;
  }, [stopSignal]);

  // Mount: auto start the mic, or parse text handed in. Unmount: release the mic.
  useEffect(() => {
    aliveRef.current = true;
    prefetchVoice();
    const kick = window.setTimeout(() => {
      if (initialText.trim() && !isMultiLine(initialText)) void parseText(initialText);
      // iOS: never auto-start (not inside a tap, Safari blocks it); the user taps the big mic instead
      else if (autoStart && !initialText.trim() && speechAvailable() && !isIOS()) void beginListening();
    }, 0);
    return () => {
      window.clearTimeout(kick);
      aliveRef.current = false;
      handleRef.current?.abort();
      handleRef.current = null;
    };
    // run once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tab hidden / app switched: drop the mic immediately.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden' && handleRef.current) {
        handleRef.current.abort();
        handleRef.current = null;
        setPhase((p) => (p === 'listening' ? 'idle' : p));
      }
      if (document.visibilityState === 'hidden') setCountdown(null);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const startMic = () => {
    if (!supported) {
      setNotice(t('add.voiceErrNotSupported'));
      return;
    }
    haptic('tap');
    setNotice(null);
    setLive('');
    setCountdown(null);
    setPhase('listening');
    void beginListening();
  };
  const stopMic = () => handleRef.current?.stop();
  const cancelMic = () => {
    handleRef.current?.abort();
    handleRef.current = null;
    setPhase('idle');
  };

  // ---------------------------------------------------------------- editing
  const updEntry = (i: number, j: number, patch: Partial<DraftEntry>) => {
    setCountdown(null);
    setIntents((list) =>
      list.map((it, ii) => (ii !== i || it.kind !== 'add' ? it : { ...it, entries: it.entries.map((e, jj) => (jj === j ? { ...e, ...patch } : e)) }))
    );
  };
  const removeEntry = (i: number, j: number) => {
    setCountdown(null);
    setIntents((list) =>
      list
        .map((it, ii) => (ii !== i || it.kind !== 'add' ? it : { ...it, entries: it.entries.filter((_, jj) => jj !== j) }))
        .filter((it) => it.kind !== 'add' || it.entries.length > 0)
    );
  };
  const updIntent = (i: number, patch: Partial<VoiceIntent>) => {
    setCountdown(null);
    setIntents((list) => list.map((it, ii) => (ii === i ? ({ ...it, ...patch } as VoiceIntent) : it)));
  };
  const toggleNewCat = (i: number, j: number, e: DraftEntry, on: boolean) => {
    const key = `${i}.${j}`;
    if (!on && e.newCategory) {
      setStash((s) => ({ ...s, [key]: e.newCategory! }));
      updEntry(i, j, { newCategory: undefined, categoryId: fallbackCategory(data.categories, kindOf(e.type))?.id });
    } else if (on && stash[key]) {
      updEntry(i, j, { newCategory: stash[key], categoryId: undefined });
    }
  };
  const cycleAccount = (current: number | undefined, skip?: number) => {
    const list = data.accounts.filter((a) => a.id != null && a.id !== skip);
    if (!list.length) return current;
    const idx = list.findIndex((a) => a.id === current);
    return list[(idx + 1) % list.length].id;
  };

  // ---------------------------------------------------------------- countdown
  const saveRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    if (countdown == null) return;
    const id = window.setTimeout(() => {
      if (document.hidden || !document.hasFocus()) { setCountdown(null); return; }
      if (countdown <= 1) {
        setCountdown(null);
        void saveRef.current();
      } else setCountdown(countdown - 1);
    }, 1000);
    return () => window.clearTimeout(id);
  }, [countdown]);

  const save = async () => {
    if (saving || !plan) return;
    setCountdown(null);
    for (const it of intents) {
      if (it.kind === 'debt-settle') {
        const debt = data.debts.find(d => d.id === it.debtId && !d.settled && d.type === it.direction);
        if (!debt) { toastError(t('add.noDebtMatch')); return; }
        const remaining = Math.round((debt.amount - debt.paidAmount) * 100) / 100;
        if (it.amount != null && (it.amount <= 0 || it.amount > remaining)) {
          toastError(t('add.maxPayment', {amount: money(remaining)})); return;
        }
      }
      if (it.kind === 'add' && it.entries.some(e => e.amount == null || e.amount <= 0)) {
        toastError(t('add.needAmount')); return;
      }
    }
    const all = intents.filter(isActionable);
    if (all.length && all.length !== intents.length) { toastError(t('add.partialVoice')); return; }
    const ownDeletes = all.filter(isOwnCategoryDelete);
    const todo = all.filter((it) => !isOwnCategoryDelete(it));
    if (!all.length) {
      onDone();
      return;
    }
    setSaving(true);
    try {
      // own categories: the safe delete flow asks where to move entries and shows its own Undo
      for (const d of ownDeletes) {
        const cat = data.categories.find((c) => c.id === d.categoryId);
        if (cat) await deleteCategorySafely(cat, data.categories);
      }
      if (!todo.length) {
        onDone();
        return;
      }
      const v = await loadVoice();
      const res = await v.applyVoicePlan({ transcript: plan.transcript, intents: todo });
      const msg = voiceResultText(todo, data, lang);
      haptic('save');
      try {
        window.localStorage.setItem(USED_KEY, '1');
      } catch {
        /* ignore */
      }
      showUndo(msg, res.undo, { label: t('common.undo') });
      onDone();
    } catch (err) {
      console.warn('[HisabFlow] voice save failed', err);
      haptic('error');
      toastError(t('common.saveFailed'));
      setSaving(false);
    }
  };
  useEffect(() => {
    saveRef.current = save;
  });

  const cancelCountdown = () => {
    if (countdown != null) setCountdown(null);
  };

  // ---------------------------------------------------------------- derived
  const catById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const accById = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);
  const txById = useMemo(() => new Map(data.transactions.map((x) => [x.id, x])), [data.transactions]);
  const dateLabel = (d: string) => {
    const w = dateWord(d, today);
    return w === 'today' ? t('common.today') : w === 'yesterday' ? t('common.yesterday') : shortDate(d, lang);
  };
  const actionable = intents.filter(isActionable);
  const primaryLabel = (() => {
    if (!actionable.length) return t('add.voiceOk');
    if (actionable.every((i) => i.kind === 'delete')) return t('add.voiceDoDelete');
    if (actionable.every((i) => i.kind === 'edit')) return t('add.voiceDoEdit');
    if (actionable.every((i) => i.kind === 'cat-create')) return cmdText('doCreate', lang);
    if (actionable.every((i) => i.kind === 'cat-delete')) return cmdText('doDelete', lang);
    if (actionable.every((i) => i.kind === 'cat-rename')) return cmdText('doRename', lang);
    if (actionable.every((i) => i.kind === 'move')) return cmdText('doMove', lang);
    return t('common.saveEntry');
  })();

  const examples = [t('add.ex1'), t('add.ex2'), t('add.ex3'), t('add.ex4')];

  // ---------------------------------------------------------------- sub pages
  if (phase === 'bulk') {
    return <BulkAdd data={data} initialText={text} onDone={onDone} onCancel={() => setPhase('idle')} />;
  }
  if ((phase === 'pickCategory' || phase === 'newCategory') && pick) {
    const it = intents[pick.i];
    const e = it?.kind === 'add' ? it.entries[pick.j] : undefined;
    const kind = kindOf(e?.type ?? 'expense');
    const choose = (c: Category) => {
      updEntry(pick.i, pick.j, { categoryId: c.id, newCategory: undefined, confidence: 1, why: undefined });
      setStash((s) => {
        const n = { ...s };
        delete n[`${pick.i}.${pick.j}`];
        return n;
      });
      setPick(null);
      setPhase('review');
    };
    if (phase === 'newCategory') {
      return (
        <NewCategoryForm
          kind={kind}
          categories={data.categories}
          initialName={pick.name}
          onCreated={choose}
          onBack={() => setPhase('pickCategory')}
        />
      );
    }
    return (
      <CategoryPicker
        categories={data.categories}
        kind={kind}
        selectedId={e?.categoryId}
        onPick={choose}
        onBack={() => {
          setPick(null);
          setPhase('review');
        }}
        onNew={(name) => {
          setPick({ ...pick, name });
          setPhase('newCategory');
        }}
      />
    );
  }

  // ---------------------------------------------------------------- listening
  if (phase === 'listening') {
    return (
      <div className="flex flex-col items-center pb-2 text-center">
        {header}
        <div className="relative my-6 grid h-28 w-28 place-items-center">
          <span className="absolute inset-0 rounded-full bg-emerald-500/25 motion-safe:animate-ping" aria-hidden="true" />
          <span className="absolute inset-3 rounded-full bg-emerald-500/20" aria-hidden="true" />
          <span className="relative grid h-20 w-20 place-items-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30">
            <Mic className="h-9 w-9" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </span>
        </div>
        <p className="text-lg font-semibold">{t('add.listening')}</p>
        <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-400">{t('add.listeningHint')}</p>
        <p
          aria-live="polite"
          className="mt-4 min-h-[3.5rem] w-full rounded-2xl bg-slate-50 px-4 py-3 text-[17px] font-medium text-slate-900 dark:bg-slate-800 dark:text-white"
        >
          {live || <span className="text-slate-500 dark:text-slate-400">{t('add.listeningEmpty')}</span>}
        </p>
        <div className="mt-5 flex w-full gap-2">
          <button
            type="button"
            onClick={cancelMic}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-100 text-[15px] font-semibold text-slate-700 active:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
          >
            <X className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={stopMic}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-[15px] font-semibold text-white active:bg-emerald-700"
          >
            <Square className="h-4 w-4 fill-current" strokeWidth={ICON_STROKE} aria-hidden="true" />
            {t('add.stopListening')}
          </button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- review
  if (phase === 'review' && plan) {
    return (
      <div className="flex flex-col" onPointerDownCapture={cancelCountdown} onKeyDownCapture={cancelCountdown}>
        {header}
        <p className="mb-3 rounded-2xl bg-slate-50 px-3.5 py-2.5 text-[14px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          <span className="sr-only">{t('add.youSaid')}: </span>“{plan.transcript}”
        </p>

        <div className="space-y-3">
          {intents.map((it, i) => {
            if (it.kind === 'add') {
              return (
                <div key={i} className="space-y-2.5">
                  {it.entries.map((e, j) => {
                    const cat = e.categoryId != null ? catById.get(e.categoryId) : undefined;
                    const lowCat = e.confidence < LOW || (!cat && !e.newCategory && e.type !== 'transfer');
                    const stashed = stash[`${i}.${j}`];
                    return (
                      <div key={j} className="rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
                        <div className="flex items-center gap-2">
                          <input
                            value={e.title}
                            onChange={(ev) => updEntry(i, j, { title: ev.target.value })}
                            aria-label={t('add.titleLabel')}
                            className="h-10 min-w-0 flex-1 rounded-xl bg-transparent px-1 text-[16px] font-semibold focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:focus:bg-slate-800"
                          />
                          <button
                            type="button"
                            onClick={() => removeEntry(i, j)}
                            aria-label={t('add.removeEntry')}
                            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-500 active:bg-slate-100 dark:text-slate-400 dark:active:bg-slate-800"
                          >
                            <X className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
                          </button>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          <AmountChip
                            value={e.amount}
                            money={money}
                            emptyLabel={e.foreignAmount ? t('add.askPkr', { v: `${e.foreignAmount.value} ${e.foreignAmount.currency}` }) : t('add.askAmount')}
                            ariaLabel={t('add.bulkColAmount')}
                            onChange={(n) => updEntry(i, j, { amount: n, foreignAmount: n != null ? undefined : e.foreignAmount })}
                          />
                          {e.type !== 'transfer' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCountdown(null);
                                setPick({ i, j });
                                setPhase('pickCategory');
                              }}
                              aria-label={t('add.changeCategory')}
                              className={`${chipBase} ${chipTone(lowCat)}`}
                            >
                              {e.newCategory ? (
                                <>
                                  <Sparkles className="h-4 w-4 shrink-0" strokeWidth={ICON_STROKE} aria-hidden="true" />
                                  <span className="truncate">{e.newCategory.name}</span>
                                </>
                              ) : cat ? (
                                <>
                                  <DynamicIcon name={cat.icon} className="h-4 w-4 shrink-0" style={{ color: cat.color }} />
                                  <span className="truncate">{categoryLabel(cat, data.categories, lang)}</span>
                                </>
                              ) : (
                                <span>{t('add.pickCategory')}</span>
                              )}
                            </button>
                          )}
                          <DateChip
                            value={e.date}
                            label={dateLabel(e.date)}
                            ariaLabel={t('add.changeDate')}
                            onChange={(d) => updEntry(i, j, { date: d })}
                          />
                          <button
                            type="button"
                            onClick={() => updEntry(i, j, { accountId: cycleAccount(e.accountId, e.type === 'transfer' ? e.toAccountId : undefined) })}
                            aria-label={t('add.changeAccount')}
                            className={`${chipBase} ${chipTone(false)}`}
                          >
                            <span className="truncate">{accById.get(e.accountId)?.name ?? data.accounts[0]?.name ?? t('common.cash')}</span>
                          </button>
                          {e.type === 'transfer' && (
                            <>
                              <ArrowDown className="h-4 w-4 self-center text-slate-400 -rotate-90 rtl:rotate-90" aria-hidden="true" />
                              <button
                                type="button"
                                onClick={() => updEntry(i, j, { toAccountId: cycleAccount(e.toAccountId, e.accountId) })}
                                aria-label={t('add.changeToAccount')}
                                className={`${chipBase} ${chipTone(e.toAccountId == null)}`}
                              >
                                <span className="truncate">{accById.get(e.toAccountId)?.name ?? t('add.to')}</span>
                              </button>
                            </>
                          )}
                        </div>
                        {e.quantity != null && e.unitPrice != null && e.amount === Math.round(e.quantity * e.unitPrice * 100) / 100 && (
                          <p className="mt-1.5 text-[13px] font-medium text-slate-600 dark:text-slate-400" dir="ltr">
                            {e.quantity}× {money(e.unitPrice)} = {money(e.amount)}
                          </p>
                        )}
                        <input
                          value={e.note ?? ''}
                          onChange={(ev) => updEntry(i, j, { note: ev.target.value })}
                          aria-label={cmdText('note', lang)}
                          placeholder={cmdText('notePh', lang)}
                          className="mt-2 h-9 w-full rounded-xl border border-slate-200 bg-transparent px-3 text-[14px] text-slate-700 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:text-slate-200"
                        />
                        {(e.newCategory || stashed) && (
                          <div className="mt-2.5 flex items-center gap-3 rounded-xl bg-emerald-50 px-3 py-2 dark:bg-emerald-950/40">
                            <span className="min-w-0 flex-1 text-[13px] font-medium text-emerald-900 dark:text-emerald-200">
                              {t('add.newCatAsk', { name: (e.newCategory ?? stashed)!.name })}
                            </span>
                            <Toggle checked={!!e.newCategory} onChange={(on) => toggleNewCat(i, j, e, on)} label={t('add.newCatToggle')} />
                          </div>
                        )}
                        {/* reason text is developer-ish; only show it when the engine is unsure, as a hint */}
                        {e.why && e.confidence < 0.6 && lang === 'roman' && (
                          <p className="mt-1.5 text-[12px] text-amber-700 dark:text-amber-400">{e.why}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            }
            if (it.kind === 'debt') {
              const open = data.debts.filter((d) => !d.settled && d.personName.toLowerCase() === it.person.trim().toLowerCase());
              return (
                <div key={i} className="space-y-2.5 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
                  <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('common.udhaar')}</p>
                  <input
                    value={it.person}
                    onChange={(ev) => updIntent(i, { person: ev.target.value })}
                    aria-label={t('add.personLabel')}
                    placeholder={t('add.personPh')}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-semibold focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                  <Segmented
                    size="sm"
                    value={it.debtType}
                    ariaLabel={t('common.udhaar')}
                    onChange={(v) => updIntent(i, { debtType: v })}
                    options={[
                      { id: 'lent', label: t('add.gave'), tone: 'amber' },
                      { id: 'borrowed', label: t('add.took'), tone: 'blue' },
                    ]}
                  />
                  <div className="flex flex-wrap gap-2">
                    <AmountChip value={it.amount} money={money} emptyLabel={t('add.askAmount')} ariaLabel={t('add.bulkColAmount')} onChange={(n) => updIntent(i, { amount: n })} />
                    <DateChip value={it.date} label={dateLabel(it.date)} ariaLabel={t('add.changeDate')} onChange={(d) => updIntent(i, { date: d })} />
                  </div>
                  {open.length > 0 && (
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">{t('add.udhaarOpenNote', { n: open.length })}</p>
                  )}
                </div>
              );
            }
            if (it.kind === 'debt-settle') {
              const debt = data.debts.find(d => d.id === it.debtId && !d.settled);
              return (
                <div key={i} className="space-y-2.5 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
                  <p className="font-semibold">{debt ? t('add.maxPayment', {amount: money(debt.amount - debt.paidAmount)}) : t('add.noDebtMatch')}</p>
                  <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('add.settleTitle', { person: it.person })}</p>
                  <AmountChip value={it.amount} money={money} emptyLabel={t('add.settleFull')} ariaLabel={t('add.bulkColAmount')} onChange={(n) => updIntent(i, { amount: n })} />
                </div>
              );
            }
            if (it.kind === 'delete') {
              const tx = it.targetTxId != null ? txById.get(it.targetTxId) : undefined;
              return (
                <div key={i} className="space-y-2 rounded-2xl border border-red-200 p-3 dark:border-red-900/60">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-red-700 dark:text-red-400">
                    <Trash2 className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                    {tx ? t('add.deleteThis') : t('add.notFound')}
                  </p>
                  {tx ? (
                    <TxLine tx={tx} category={catById.get(tx.categoryId)} money={money} lang={lang} strike />
                  ) : (
                    <p className="text-[14px] text-slate-700 dark:text-slate-300">{it.description}</p>
                  )}
                </div>
              );
            }
            if (it.kind === 'edit') {
              const tx = it.targetTxId != null ? txById.get(it.targetTxId) : undefined;
              const after: Transaction | undefined = tx ? { ...tx, ...it.patch } : undefined;
              const afterCat: Category | undefined = it.newCategory
                ? { name: it.newCategory.name, icon: it.newCategory.icon, color: '#10b981', type: it.newCategory.type }
                : after
                  ? catById.get(after.categoryId)
                  : undefined;
              return (
                <div key={i} className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
                  <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{tx ? t('add.editThis') : t('add.notFound')}</p>
                  {tx && after ? (
                    <>
                      <TxLine tx={tx} category={catById.get(tx.categoryId)} money={money} lang={lang} strike />
                      <ArrowDown className="mx-auto h-4 w-4 text-slate-400" aria-hidden="true" />
                      <TxLine tx={after} category={afterCat} money={money} lang={lang} />
                    </>
                  ) : (
                    <p className="text-[14px] text-slate-700 dark:text-slate-300">{it.description}</p>
                  )}
                </div>
              );
            }
            if (it.kind === 'cat-create') {
              const parent = it.parentId != null ? catById.get(it.parentId) : undefined;
              return (
                <div key={i} className="space-y-1.5 rounded-2xl border border-emerald-200 p-3 dark:border-emerald-900/60">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <FolderPlus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                    {cmdText('createTitle', lang)}
                  </p>
                  <p className="flex items-center gap-2 text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                    <DynamicIcon name={it.icon} className="h-5 w-5 shrink-0" />
                    <span className="truncate">{it.name}</span>
                    {parent && <span className="text-[13px] font-normal text-slate-500">{cmdText('createUnder', lang, { parent: displayName(parent, lang) })}</span>}
                  </p>
                  {it.existingId != null && <p className="text-[13px] text-amber-700 dark:text-amber-300">{cmdText('exists', lang, { name: it.name })}</p>}
                </div>
              );
            }
            if (it.kind === 'cat-delete') {
              const cat = it.categoryId != null ? catById.get(it.categoryId) : undefined;
              return (
                <div key={i} className="space-y-1.5 rounded-2xl border border-red-200 p-3 dark:border-red-900/60">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-red-700 dark:text-red-400">
                    <Trash2 className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                    {cat ? cmdText('deleteTitle', lang) : cmdText('notFound', lang, { name: it.name })}
                  </p>
                  {cat && (
                    <>
                      <p className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">{categoryLabel(cat, data.categories, lang)}</p>
                      <p className="text-[13px] text-slate-600 dark:text-slate-400">
                        {it.builtIn ? cmdText('deleteBuiltIn', lang, { n: it.txCount }) : it.txCount ? cmdText('deleteOwn', lang, { n: it.txCount }) : cmdText('deleteEmpty', lang)}
                      </p>
                    </>
                  )}
                </div>
              );
            }
            if (it.kind === 'cat-rename') {
              const cat = it.categoryId != null ? catById.get(it.categoryId) : undefined;
              return (
                <div key={i} className="space-y-1.5 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 dark:text-slate-400">
                    <Pencil className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                    {cat ? cmdText('renameTitle', lang) : cmdText('notFound', lang, { name: it.from })}
                  </p>
                  {cat && (
                    <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                      <span className="text-slate-500 line-through">{displayName(cat, lang)}</span>
                      <ArrowRightLeft className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      <span>{it.to}</span>
                    </p>
                  )}
                </div>
              );
            }
            if (it.kind === 'move') {
              const to = it.toCategoryId != null ? catById.get(it.toCategoryId) : undefined;
              const toLabel = to ? categoryLabel(to, data.categories, lang) : it.newCategory?.name ?? it.toName;
              const rows = it.txIds.map((id) => txById.get(id)).filter((x): x is Transaction => !!x);
              return (
                <div key={i} className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 dark:text-slate-400">
                    <ArrowRightLeft className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                    {rows.length ? cmdText('moveTitle', lang, { n: rows.length, to: toLabel }) : cmdText('moveNone', lang)}
                  </p>
                  {rows.slice(0, 3).map((tx) => (
                    <TxLine key={tx.id} tx={tx} category={catById.get(tx.categoryId)} money={money} lang={lang} />
                  ))}
                  {rows.length > 3 && <p className="text-[13px] text-slate-500">{cmdText('more', lang, { n: rows.length - 3 })}</p>}
                </div>
              );
            }
            if (it.kind === 'question') {
              return (
                <div key={i} className="flex gap-3 rounded-2xl bg-sky-50 p-3.5 dark:bg-sky-950/40">
                  <CircleHelp className="mt-0.5 h-5 w-5 shrink-0 text-sky-700 dark:text-sky-300" strokeWidth={ICON_STROKE} aria-hidden="true" />
                  <p className="text-[15px] leading-relaxed text-sky-950 dark:text-sky-100" aria-live="polite">
                    {it.answer}
                  </p>
                </div>
              );
            }
            return (
              <div key={i} className="rounded-2xl bg-amber-50 p-3.5 text-[14px] text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                <p>{lang === 'roman' && it.message ? it.message : t('add.voiceUnknown')}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {examples.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => {
                        setText(ex);
                        void parseText(ex);
                      }}
                      className="h-9 rounded-full bg-white px-3 text-[13px] font-medium text-slate-800 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {countdown != null && (
          <p className="mt-3 text-center text-[13px] text-slate-600 dark:text-slate-400" aria-live="polite">
            {t('add.autoSaveIn', { n: countdown })}
            <button className="ms-2 px-3 min-h-11 font-bold" onClick={cancelCountdown}>{t('common.cancel')}</button>
          </p>
        )}

        <div className="sticky bottom-0 -mx-5 mt-3 flex gap-2 bg-white px-5 pb-1 pt-2 dark:bg-slate-900">
          {supported && (
            <button
              type="button"
              onClick={startMic}
              aria-label={t('add.speakAgain')}
              className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-slate-100 text-slate-700 active:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
            >
              <Mic className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPhase('idle');
              setCountdown(null);
            }}
            className="h-12 shrink-0 rounded-2xl bg-slate-100 px-4 text-[14px] font-semibold text-slate-700 active:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
          >
            {t('add.typeInstead')}
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="relative inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden rounded-2xl bg-emerald-600 text-[15px] font-semibold text-white shadow-sm shadow-emerald-600/25 active:bg-emerald-700 disabled:opacity-60"
          >
            {countdown != null && (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 start-0 bg-emerald-800/40 transition-[width] duration-1000 ease-linear"
                style={{ width: `${((5 - countdown + 1) / 5) * 100}%` }}
              />
            )}
            <Check className="relative h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
            <span className="relative truncate">
              {primaryLabel}
              {countdown != null ? ` (${countdown})` : ''}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- idle (mic + text box, never a dead end)
  const submitText = () => {
    if (!text.trim()) return;
    void parseText(text);
  };
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).length;

  return (
    <div className="flex flex-col">
      {header}
      {supported ? (
        <div className="flex flex-col items-center py-3">
          <button
            type="button"
            onClick={startMic}
            aria-label={t('add.tapToSpeak')}
            className="grid h-20 w-20 place-items-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/40"
          >
            <Mic className="h-9 w-9" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </button>
          <p className="mt-2.5 text-[14px] font-semibold">{t('add.tapToSpeak')}</p>
          <div className="mt-2 inline-flex rounded-full bg-slate-100 p-0.5 text-[12px] font-semibold dark:bg-slate-800" role="group" aria-label={t('more.voiceLang')}>
            {(
              [
                ['en-IN', 'EN / Roman'],
                ['ur-PK', 'اردو'],
                ['hi-IN', 'हिन्दी'],
              ] as const
            ).map(([code, lbl]) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  haptic('select');
                  setSpeechLang(code);
                  void db.settings.update(1, { voiceLang: code }).catch(() => {});
                }}
                className={`rounded-full px-3 py-1 transition ${
                  speechLang === code ? 'bg-white text-emerald-700 shadow-sm dark:bg-slate-900 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mb-3 flex items-start gap-2.5 rounded-2xl bg-slate-50 p-3 text-[13px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          <MicOff className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={ICON_STROKE} aria-hidden="true" />
          <span>{t('add.voiceErrNotSupported')}</span>
        </div>
      )}

      {notice && (
        <p role="status" className="mb-3 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
          {notice}
        </p>
      )}

      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('add.orType')}</span>
        <textarea data-voice-input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pastedText = e.clipboardData?.getData('text') ?? '';
            if (isMultiLine(pastedText)) setPasted(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !isMultiLine(text)) {
              e.preventDefault();
              submitText();
            }
          }}
          rows={2}
          enterKeyHint="go"
          placeholder={t('add.voiceTypeHint')}
          className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-[16px] placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:placeholder:text-slate-400"
        />
      </label>

      {supported && <label className="flex min-h-12 items-center gap-2 text-sm">
        <input type="checkbox" checked={allowAuto} onChange={e => setAllowAuto(e.target.checked)} />
        {t('add.autoMic')}
      </label>}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer py-3 font-semibold">{t('add.voiceRules')}</summary>
        <p>{t('add.ruleHint')}</p>
        <input maxLength={50} value={ruleWord} onChange={e => setRuleWord(e.target.value)} placeholder={t('add.ruleWord')}
          aria-label={t('add.ruleWord')} className="mt-2 w-full rounded-xl border p-3 text-base" />
        <select value={ruleCat} onChange={e => setRuleCat(e.target.value)} aria-label={t('add.category')}
          className="my-2 w-full rounded-xl border p-3 dark:bg-slate-900">
          <option value="">{t('add.selectCat')}</option>
          {data.categories.filter(c => !c.hidden).map(c => <option key={c.id} value={c.id}>
            {t('common.' + c.type)} · {categoryLabel(c, data.categories, lang)}
          </option>)}
        </select>
        <button disabled={!ruleCat || !/\p{L}/u.test(ruleWord)} className="w-full rounded-xl bg-emerald-600 p-3 text-white disabled:opacity-40"
          onClick={() => {
            const word = words(ruleWord);
            const rest = rules.filter(r => r.word !== word);
            if (rest.length !== rules.length && !confirm(t('add.replaceRule'))) return;
            saveRules([{word, id: Number(ruleCat)}, ...rest]);
          }}>{t('add.saveRule')}</button>
        {rules.map(r => {
          const c = data.categories.find(c => c.id === r.id);
          return <div key={r.word} className="flex items-center justify-between gap-2">
            <span className="break-all">{r.word} → {c ? displayName(c, lang) : '—'}</span>
            <button aria-label={t('common.delete') + ' ' + r.word} className="p-3" onClick={() => {
              if (confirm(t('add.removeRule'))) saveRules(rules.filter(v => v.word !== r.word));
            }}><Trash2 size={18} /></button>
          </div>;
        })}
      </details>
      {(pasted || lines >= 2) && (
        <button
          type="button"
          onClick={() => setPhase('bulk')}
          className="mt-2 inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-emerald-50 text-[14px] font-semibold text-emerald-800 active:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <ListPlus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          {t('add.bulkOffer', { n: lines })}
        </button>
      )}

      {!used && !text.trim() && (
        <div className="mt-3">
          <p className="mb-2 text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('add.examplesTitle')}</p>
          <div className="flex flex-wrap gap-2">
            {examples.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  setText(ex);
                  void parseText(ex);
                }}
                className="h-10 rounded-full border border-slate-200 bg-white px-3.5 text-[13px] font-medium text-slate-800 active:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="sticky bottom-0 -mx-5 mt-3 bg-white px-5 pb-1 pt-2 dark:bg-slate-900">
        <button
          type="button"
          onClick={submitText}
          disabled={!text.trim()}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-[15px] font-semibold text-white active:bg-emerald-700 disabled:opacity-50"
        >
          <Sparkles className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
          {t('add.understand')}
        </button>
      </div>
    </div>
  );
}
