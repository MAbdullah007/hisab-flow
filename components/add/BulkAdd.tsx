'use client';

// "Kai cheezein ek saath": paste/type many lines (or one long sentence) -> editable table -> one save, one Undo.
// Parsing uses the lazy voice engine (parseVoice per line). Saving: ONE applyVoicePlan call = one Dexie transaction.
// Built for 200+ rows: memoised rows, functional updates, content-visibility for off-screen rows.

import { DateField } from '@/components/ui/DateField';
import { confirmSheet } from '@/lib/ui/confirm';
import { useBackHandler } from '@/lib/ui/use-back';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ListPlus, Trash2, X } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { localDate } from '@/lib/date';
import { categoryLabel, childrenOf, displayName, rootsOf } from '@/lib/categories';
import { useLang, useT } from '@/lib/i18n';
import { haptic } from '@/lib/ui/haptics';
import { showUndo, toast, toastError } from '@/lib/ui/toast';
import type { Category, TransactionType } from '@/lib/types';
import type { DraftEntry, VoiceContext, VoicePlan } from '@/lib/voice';
import { loadVoice, type VoiceModule } from '../voice/engine';
import { cleanLine, fallbackCategory, kindOf, type CatKind } from './add-utils';
import { ICON_STROKE, Num, SubHeader, moneyFmt } from './ui';

interface Row {
  key: number;
  type: TransactionType;
  amountText: string;
  title: string;
  /** "c:<id>" existing, "n:<name>" new category, "" none */
  cat: string;
  newCategory?: DraftEntry['newCategory'];
  date: string;
  accountId?: number;
  toAccountId?: number;
  selected: boolean;
  low: boolean; // amount missing or low confidence
}

let rowSeq = 1;

function toAmount(s: string): number | null {
  const n = parseFloat(s.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

export function parseBulkText(voice: VoiceModule, text: string, ctx: VoiceContext): { rows: Row[]; skipped: string[] } {
  const raw = text.split(/\r?\n/).map(cleanLine).filter(Boolean);
  const rows: Row[] = [];
  const skipped: string[] = raw.slice(1000);
  for (const line of raw.slice(0, 1000)) {
    let plan: VoicePlan;
    try {
      plan = voice.parseVoice(line, ctx);
    } catch {
      plan = { transcript: line, intents: [{ kind: 'unknown', message: '' }] };
    }
    let any = false;
    for (const intent of plan.intents) {
      if (intent.kind === 'add') {
        for (const e of intent.entries) {
          any = true;
          rows.push({
            key: rowSeq++,
            type: e.type,
            amountText: e.amount != null ? String(e.amount) : '',
            title: e.title || line,
            cat: e.newCategory ? `n:${e.newCategory.name}` : e.categoryId != null ? `c:${e.categoryId}` : '',
            newCategory: e.newCategory,
            date: e.date || ctx.today,
            accountId: e.accountId,
            toAccountId: e.toAccountId,
            selected: false,
            low: e.amount == null || e.confidence < 0.6,
          });
        }
      } else if (intent.kind === 'unknown') {
        any = true;
        rows.push({ key: rowSeq++, type: 'expense', amountText: '', title: line, cat: '', date: ctx.today, selected: false, low: true });
      }
    }
    if (!any) skipped.push(line);
  }
  return { rows, skipped };
}

const BulkRow = memo(function BulkRow({
  row,
  catOptions,
  accounts,
  onChange,
  onRemove,
  labels,
}: {
  row: Row;
  catOptions: Record<CatKind, Category[]>;
  accounts: AppData['accounts'];
  onChange: (key: number, patch: Partial<Row>) => void;
  onRemove: (key: number) => void;
  labels: { title: string; amount: string; category: string; date: string; account: string; remove: string; select: string; noCat: string; newCat: string; transfer: string };
}) {
  const amount = toAmount(row.amountText);
  const kind = kindOf(row.type);
  const field =
    'h-10 min-w-0 rounded-xl border bg-white px-2.5 text-[14px] focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:bg-slate-900';
  return (
    <li
      className={`rounded-2xl border p-2.5 [content-visibility:auto] [contain-intrinsic-size:auto_150px] ${
        row.selected ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/30' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
      }`}
    >
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={row.selected}
          onChange={(e) => onChange(row.key, { selected: e.target.checked })}
          aria-label={labels.select}
          className="h-5 w-5 shrink-0 accent-emerald-600"
        />
        <input
          value={row.title}
          onChange={(e) => onChange(row.key, { title: e.target.value })}
          aria-label={labels.title}
          className={`${field} flex-1 border-slate-200 font-medium dark:border-slate-700`}
        />
        <input
          value={row.amountText}
          onChange={(e) => onChange(row.key, { amountText: e.target.value.replace(/[^0-9.]/g, ''), low: false })}
          inputMode="decimal"
          dir="ltr"
          placeholder="0"
          aria-label={labels.amount}
          className={`${field} w-24 shrink-0 text-end font-semibold tabular-nums ${
            amount == null ? 'border-amber-400 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-950/30' : 'border-slate-200 dark:border-slate-700'
          }`}
        />
        <button
          type="button"
          onClick={() => onRemove(row.key)}
          aria-label={labels.remove}
          className="grid h-10 w-9 shrink-0 place-items-center rounded-xl text-slate-500 active:bg-slate-100 dark:text-slate-400 dark:active:bg-slate-800"
        >
          <X className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 ps-7 min-[440px]:grid-cols-[1.3fr_1fr_1fr]">
        {row.type === 'transfer' ? (
          <span className="col-span-2 flex h-10 items-center truncate min-[440px]:col-span-1 rounded-xl bg-slate-100 px-2.5 text-[13px] font-medium dark:bg-slate-800">{labels.transfer}</span>
        ) : (
          <select
            value={row.cat}
            onChange={(e) => onChange(row.key, { cat: e.target.value, low: false })}
            aria-label={labels.category}
            className={`${field} col-span-2 min-[440px]:col-span-1 ${row.cat ? 'border-slate-200 dark:border-slate-700' : 'border-amber-400 dark:border-amber-500/60'} text-[13px]`}
          >
            <option value="">{labels.noCat}</option>
            {row.newCategory && <option value={`n:${row.newCategory.name}`}>{`+ ${row.newCategory.name} (${labels.newCat})`}</option>}
            {catOptions[kind].map((c) => (
              <option key={c.id} value={`c:${c.id}`}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <DateField
          value={row.date}
          onChange={(e) => e.target.value && onChange(row.key, { date: e.target.value })}
          aria-label={labels.date}
          className={`${field} border-slate-200 text-[13px] dark:border-slate-700`}
        />
        <select
          value={row.accountId ?? ''}
          onChange={(e) => onChange(row.key, { accountId: e.target.value ? Number(e.target.value) : undefined })}
          aria-label={labels.account}
          className={`${field} border-slate-200 text-[13px] dark:border-slate-700`}
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
    </li>
  );
});

export function BulkAdd({
  data,
  initialText = '',
  onDone,
  guard,
  onCancel,
}: {
  data: AppData;
  initialText?: string;
  onDone: () => void;
  guard?: React.RefObject<(() => Promise<boolean>) | null>;
  onCancel: () => void;
}) {
  const t = useT();
  const money = moneyFmt(data);
  const [text, setText] = useState(initialText);
  const [step, setStep] = useState<'input' | 'table'>('input');
  const [rows, setRows] = useState<Row[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(Boolean(initialText.trim()));
  const [saving, setSaving] = useState(false);
  const mayLeave = useCallback(async () => !saving && (!(rows.length || text.trim()) ||
    await confirmSheet({title:t('add.discardDraft'), tone:'danger'})), [saving, rows.length, text, t]);
  React.useImperativeHandle(guard, () => mayLeave, [mayLeave]);
  const leave = async () => { if (await mayLeave()) onCancel(); };
  useBackHandler(!guard, () => void leave(), {level:2,escape:true});
  const textRef = useRef<HTMLTextAreaElement>(null);

  const defaultAccount = useMemo(
    () => (data.accounts.find((a) => a.type === 'cash') ?? data.accounts[0])?.id,
    [data.accounts]
  );

  const ctxRef = useRef<VoiceContext | null>(null);
  useEffect(() => {
    ctxRef.current = {
      categories: data.categories,
      accounts: data.accounts,
      transactions: data.transactions,
      debts: data.debts,
      today: localDate(),
      currency: data.settings?.currency || 'Rs',
    };
  }, [data]);

  const runParse = useCallback(
    async (src: string) => {
      if (!src.trim()) {
        toast(t('add.bulkEmpty'));
        return;
      }
      setBusy(true);
      try {
        const voice = await loadVoice();
        const ctx: VoiceContext = ctxRef.current ?? {
          categories: data.categories,
          accounts: data.accounts,
          transactions: data.transactions,
          debts: data.debts,
          today: localDate(),
          currency: data.settings?.currency || 'Rs',
        };
        const res = parseBulkText(voice, src, ctx);
        const filled = res.rows.map((r) => (r.accountId == null ? { ...r, accountId: defaultAccount } : r));
        setRows(filled);
        setSkipped(res.skipped);
        setStep(filled.length ? 'table' : 'input');
        if (!filled.length) toast(t('add.bulkNothing'));
      } catch (err) {
        console.warn('[HisabFlow] bulk parse failed', err);
        toastError(t('add.engineFailed'));
      } finally {
        setBusy(false);
      }
    },
    [data, defaultAccount, t]
  );

  // Pasted/spoken text handed in: parse once on mount.
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current || !initialText.trim()) return;
    startedRef.current = true;
    void runParse(initialText);
  }, [initialText, runParse]);

  const lang = useLang();
  // parents in default order, each followed by its subs ("Food › Lunch"); hidden ones left out
  const catOptions = useMemo(() => {
    const flat = (kind: CatKind): Category[] =>
      rootsOf(data.categories, kind).flatMap((r) => [
        { ...r, name: displayName(r, lang) },
        ...childrenOf(r.id, data.categories).map((c) => ({ ...c, name: categoryLabel(c, data.categories, lang) })),
      ]);
    return { expense: flat('expense'), income: flat('income') };
  }, [data.categories, lang]);

  const onChange = useCallback((key: number, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }, []);
  const onRemove = useCallback((key: number) => {
    setRows((rs) => rs.filter((r) => r.key !== key));
  }, []);

  const labels = useMemo(
    () => ({
      title: t('add.bulkColTitle'),
      amount: t('add.bulkColAmount'),
      category: t('add.bulkColCategory'),
      date: t('add.bulkColDate'),
      account: t('add.bulkColAccount'),
      remove: t('add.bulkRemoveRow'),
      select: t('add.bulkSelectRow'),
      noCat: t('add.bulkNoCategory'),
      newCat: t('add.newTag'),
      transfer: t('common.transfer'),
    }),
    [t]
  );

  const selectedCount = rows.filter((r) => r.selected).length;
  const valid = rows.filter((r) => toAmount(r.amountText) != null && (r.type !== 'transfer' || (r.toAccountId != null && r.toAccountId !== r.accountId)));
  const total = valid.reduce((s, r) => s + (r.type === 'expense' ? toAmount(r.amountText) ?? 0 : 0), 0);
  const allSelected = rows.length > 0 && selectedCount === rows.length;

  const setCategoryForSelected = (value: string) => {
    if (!value) return;
    const id = Number(value);
    const cat = data.categories.find((c) => c.id === id);
    if (!cat) return;
    setRows((rs) =>
      rs.map((r) => (r.selected && r.type !== 'transfer' && kindOf(r.type) === cat.type ? { ...r, cat: `c:${id}`, low: false } : r))
    );
    haptic('select');
  };

  const save = async () => {
    if (saving) return;
    if (!valid.length) {
      toast(t('add.bulkNoValid'));
      haptic('error');
      return;
    }
    const lost = rows.length - valid.length + skipped.length;
    if (lost && !await confirmSheet({title:t('add.skipBulk',{n: valid.length, lost}), tone:'danger'})) return;
    setSaving(true);
    try {
      const voice = await loadVoice();
      const today = localDate();
      const entries: DraftEntry[] = valid.map((r) => {
        const kind = kindOf(r.type);
        let categoryId: number | undefined;
        let newCategory: DraftEntry['newCategory'];
        if (r.type !== 'transfer') {
          if (r.cat.startsWith('c:')) categoryId = Number(r.cat.slice(2));
          else if (r.cat.startsWith('n:') && r.newCategory) newCategory = r.newCategory;
          else categoryId = fallbackCategory(data.categories, kind)?.id;
        }
        return {
          type: r.type,
          amount: toAmount(r.amountText),
          title: r.title.trim() || displayName(data.categories.find((c) => c.id === categoryId), lang) || newCategory?.name || 'Entry',
          categoryId,
          newCategory,
          accountId: r.accountId ?? defaultAccount,
          toAccountId: r.toAccountId,
          date: r.date || today,
          confidence: 1,
        };
      });
      const res = await voice.applyVoicePlan({ transcript: '', intents: [{ kind: 'add', entries }] });
      haptic('save');
      showUndo(t('add.bulkSaved', { n: entries.length, amount: money(total) }), res.undo, { label: t('common.undo') });
      onDone();
    } catch (err) {
      console.warn('[HisabFlow] bulk save failed', err);
      haptic('error');
      toastError(t('common.saveFailed'));
      setSaving(false);
    }
  };

  if (step === 'input') {
    return (
      <div className="flex flex-col">
        <SubHeader title={t('add.bulkTitle')} onBack={guard ? onCancel : leave} backLabel={t('add.back')} />
        <p className="mb-2 text-[13px] text-slate-600 dark:text-slate-400">{t('add.bulkHelp')}</p>
        <label>
          <span className="sr-only">{t('add.bulkTitle')}</span>
          <textarea
            ref={textRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            placeholder={t('add.bulkPlaceholder')}
            className="w-full resize-y rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-[15px] leading-relaxed placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-slate-700 dark:bg-slate-800 dark:placeholder:text-slate-400"
          />
        </label>
        <div className="sticky bottom-0 -mx-5 mt-3 bg-white px-5 pb-1 pt-2 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => void runParse(text)}
            disabled={busy || !text.trim()}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-[15px] font-semibold text-white active:bg-emerald-700 disabled:opacity-50"
          >
            <ListPlus className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
            {busy ? t('add.reading') : t('add.bulkCheck')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <SubHeader
        title={t('add.bulkReview', { n: rows.length })}
        onBack={async () => { if (await mayLeave()) setStep('input'); }}
        backLabel={t('add.back')}
      />

      {/* toolbar */}
      <div className="sticky top-0 z-10 -mx-5 mb-2 flex flex-wrap items-center gap-2 border-b border-slate-100 bg-white px-5 py-2 dark:border-slate-800 dark:bg-slate-900">
        <label className="inline-flex h-10 items-center gap-2 text-[13px] font-semibold">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={(e) => setRows((rs) => rs.map((r) => ({ ...r, selected: e.target.checked })))}
            className="h-5 w-5 accent-emerald-600"
          />
          {selectedCount ? t('add.bulkSelected', { n: selectedCount }) : t('add.bulkSelectAll')}
        </label>
        {selectedCount > 0 ? (
          <>
            <select
              value=""
              onChange={(e) => setCategoryForSelected(e.target.value)}
              aria-label={t('add.bulkSetCategory')}
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2 text-[13px] font-medium dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">{t('add.bulkSetCategory')}</option>
              <optgroup label={t('common.expense')}>
                {catOptions.expense.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t('common.income')}>
                {catOptions.income.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              type="button"
              onClick={() => setRows((rs) => rs.filter((r) => !r.selected))}
              aria-label={t('add.bulkRemoveSelected')}
              className="grid h-10 w-10 place-items-center rounded-xl text-red-600 active:bg-red-50 dark:text-red-400 dark:active:bg-red-950/40"
            >
              <Trash2 className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
            </button>
          </>
        ) : (
          <span className="ms-auto text-[13px] text-slate-600 dark:text-slate-400">
            {t('add.bulkTotal')} <Num className="font-semibold text-slate-900 dark:text-white">{money(total)}</Num>
          </span>
        )}
      </div>

      {rows.length - valid.length > 0 && (
        <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {t('add.bulkMissing', { n: rows.length - valid.length })}
        </p>
      )}

      <ul className="space-y-2">
        {rows.map((r) => (
          <BulkRow key={r.key} row={r} catOptions={catOptions} accounts={data.accounts} onChange={onChange} onRemove={onRemove} labels={labels} />
        ))}
      </ul>

      {skipped.length > 0 && (
        <details className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[13px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          <summary className="cursor-pointer font-semibold">{t('add.bulkSkipped', { n: skipped.length })}</summary>
          <ul className="mt-1 list-disc ps-5">
            {skipped.slice(0, 50).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="sticky bottom-0 -mx-5 mt-3 flex gap-2 bg-white px-5 pb-1 pt-2 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || !valid.length}
          className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-[15px] font-semibold text-white shadow-sm shadow-emerald-600/25 active:bg-emerald-700 disabled:opacity-50"
        >
          <Check className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
          {t('add.bulkSaveAll', { n: valid.length })}
        </button>
      </div>
    </div>
  );
}
