'use client';

// Small bottom-sheet pickers used by bulk actions and History filters.

import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { Sheet } from '@/components/ui/Sheet';
import { addDays, localDate } from '@/lib/date';
import { useT } from '@/lib/i18n';
import { DynamicIcon } from '@/lib/icons';
import type { Account, Category } from '@/lib/types';

export function CategoryPickerSheet({
  open,
  onClose,
  categories,
  types,
  selectedId,
  title,
  onPick,
  allowAny,
}: {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  types: ('expense' | 'income')[];
  selectedId?: number | null;
  title: string;
  onPick: (cat: Category | null) => void;
  /** show an "Any category" option (filters) */
  allowAny?: boolean;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const groups = types.map((type) => ({
    type,
    items: categories
      .filter((c) => c.type === type && (!query || c.name.toLowerCase().includes(query)))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
  return (
    <Sheet open={open} onClose={onClose} title={title} size="full">
      {categories.length > 12 && (
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('home.searchCategory')}
          aria-label={t('home.searchCategory')}
          className="w-full h-11 mb-3 rounded-2xl bg-slate-100 dark:bg-slate-800 px-4 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        />
      )}
      {allowAny && (
        <button
          type="button"
          onClick={() => onPick(null)}
          className="w-full mb-3 h-11 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-semibold"
        >
          {t('home.anyCategory')}
        </button>
      )}
      {groups.map((g) =>
        g.items.length ? (
          <div key={g.type} className="mb-4">
            {types.length > 1 && (
              <div className="mb-2 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
                {t(g.type === 'expense' ? 'common.expense' : 'common.income')}
              </div>
            )}
            <div className="grid grid-cols-3 min-[380px]:grid-cols-4 gap-2">
              {g.items.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onPick(c)}
                  aria-pressed={selectedId === c.id}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl p-2 min-h-[76px] text-center active:scale-95 transition
                    ${selectedId === c.id ? 'bg-emerald-50 dark:bg-emerald-950/40 ring-2 ring-emerald-500' : 'bg-slate-50 dark:bg-slate-800/60'}`}
                >
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{ background: `${c.color}22`, color: c.color }}
                  >
                    <DynamicIcon name={c.icon} className="w-5 h-5" />
                  </span>
                  <span className="text-[12px] leading-tight font-medium line-clamp-2">{c.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null
      )}
    </Sheet>
  );
}

export function AccountPickerSheet({
  open,
  onClose,
  accounts,
  selectedId,
  title,
  onPick,
  allowAny,
}: {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  selectedId?: number | null;
  title: string;
  onPick: (acc: Account | null) => void;
  allowAny?: boolean;
}) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-1.5">
        {allowAny && (
          <button
            type="button"
            onClick={() => onPick(null)}
            className="h-12 px-4 rounded-2xl text-start text-[15px] font-medium bg-slate-50 dark:bg-slate-800/60"
          >
            {t('home.anyAccount')}
          </button>
        )}
        {accounts.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onPick(a)}
            aria-pressed={selectedId === a.id}
            className={`h-14 px-3 rounded-2xl flex items-center gap-3 text-start active:scale-[0.99] transition
              ${selectedId === a.id ? 'bg-emerald-50 dark:bg-emerald-950/40 ring-2 ring-emerald-500' : 'bg-slate-50 dark:bg-slate-800/60'}`}
          >
            <span className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${a.color}22`, color: a.color }}>
              <DynamicIcon name={a.icon} className="w-5 h-5" />
            </span>
            <span className="flex-1 text-[15px] font-medium">{a.name}</span>
            {selectedId === a.id && <Check className="w-5 h-5 text-emerald-600" strokeWidth={1.75} />}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function DatePickerSheet({
  open,
  onClose,
  title,
  initial,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  initial?: string;
  onPick: (date: string) => void;
}) {
  const t = useT();
  const today = localDate();
  const [value, setValue] = useState(initial || today);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <button
          type="button"
          disabled={!/^\d{4}-\d{2}-\d{2}$/.test(value)}
          onClick={() => onPick(value)}
          className="w-full h-12 rounded-2xl bg-emerald-600 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
        >
          <Check className="w-5 h-5" strokeWidth={2} /> {t('common.save')}
        </button>
      }
    >
      <div className="flex gap-2 mb-3">
        {[
          { d: today, label: t('common.today') },
          { d: addDays(today, -1), label: t('common.yesterday') },
        ].map((o) => (
          <button
            key={o.d}
            type="button"
            onClick={() => onPick(o.d)}
            className="flex-1 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold active:scale-95 transition"
          >
            {o.label}
          </button>
        ))}
      </div>
      <label className="block text-[13px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">{t('home.pickDate')}</label>
      <input
        type="date"
        value={value}
        max="2100-12-31"
        onChange={(e) => setValue(e.target.value)}
        className="w-full h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 px-4 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      />
    </Sheet>
  );
}
