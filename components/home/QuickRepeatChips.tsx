'use client';

// "Chai 50", "Rickshaw 200": tap = add again today (undo toast), long-press = open the Add sheet pre-filled to tweak.

import React, { useMemo, useRef } from 'react';
import { Repeat2 } from 'lucide-react';
import { getQuickRepeats, saveQuickRepeat, type QuickRepeatItem } from '@/components/shell/externals';
import { useShell } from '@/components/shell/shell-context';
import { Tip } from '@/components/ui/Tip';
import type { AppData } from '@/lib/app-data';
import { localDate } from '@/lib/date';
import { formatNumber } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { toastError } from '@/lib/ui/toast';
import { haptic } from './helpers';

function Chip({
  item,
  label,
  onTap,
  onLong,
}: {
  item: QuickRepeatItem;
  label: string;
  onTap: (i: QuickRepeatItem) => void;
  onLong: (i: QuickRepeatItem) => void;
}) {
  const timer = useRef<number | null>(null);
  const lastTap = useRef(-Infinity);
  const fired = useRef(false);
  const clear = () => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <button
      type="button"
      onPointerDown={() => {
        fired.current = false;
        clear();
        timer.current = window.setTimeout(() => {
          fired.current = true;
          onLong(item);
        }, 450);
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (fired.current) {
          fired.current = false;
          return;
        }
        if (performance.now() - lastTap.current < 600) return;
        lastTap.current = performance.now();
        onTap(item);
      }}
      className="shrink-0 h-10 px-3.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900
        text-[14px] font-medium inline-flex items-center gap-1.5 select-none [-webkit-touch-callout:none]
        active:scale-95 active:bg-emerald-50 dark:active:bg-emerald-950/40 transition"
    >
      <span className="max-w-[9rem] truncate">{item.title}</span>
      <span dir="ltr" className="tabular-nums text-slate-500 dark:text-slate-400">
        {label}
      </span>
    </button>
  );
}

export function QuickRepeatChips({ data }: { data: AppData }) {
  const t = useT();
  const shell = useShell();
  const fmt = data.settings.numberFormat === 'intl' ? 'intl' : 'pk';
  const items = useMemo(
    () => (data.ready && data.transactions.length >= 5 ? getQuickRepeats(data.transactions, undefined, 6) : []),
    [data.ready, data.transactions]
  );
  if (!items.length) return null;

  const onTap = async (item: QuickRepeatItem) => {
    try {
      await saveQuickRepeat(item, localDate());
    } catch {
      toastError(t('common.saveFailed'));
    }
  };
  const onLong = (item: QuickRepeatItem) => {
    haptic(data.settings, 15);
    shell.openAdd({ prefill: item });
  };

  return (
    <section aria-label={t('home.quickRepeat')} className="relative">
      <div className="flex items-center gap-1.5 mb-2 text-[13px] font-semibold text-slate-500 dark:text-slate-400">
        <Repeat2 className="w-4 h-4" strokeWidth={1.75} />
        {t('home.quickRepeat')}
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-0.5">
        {items.map((it) => (
          <Chip
            key={`${it.type}-${it.title}-${it.amount}`}
            item={it}
            label={(it.type === 'income' ? '+' : '−') + formatNumber(it.amount, fmt)}
            onTap={(i) => void onTap(i)}
            onLong={onLong}
          />
        ))}
      </div>
      <Tip id="quick-repeat" text={t('home.tipQuickRepeat')} side="bottom" align="start" enabled={shell.tipsEnabled} delay={1200} />
    </section>
  );
}
