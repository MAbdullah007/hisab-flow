'use client';

// One entry row: tap = edit, long-press = select, swipe left = reveal Edit + Delete (row stays open),
// swipe right = reveal "Again today". Nothing happens until a button is tapped (and that asks first).
// Gestures use pointer events with touch-action: pan-y so vertical scrolling stays native.

import React, { memo, useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Paperclip, Pencil, Trash2 } from 'lucide-react';
import { chooseSheet } from '@/lib/ui/confirm';
import { translate } from '@/lib/i18n';
import { DynamicIcon } from '@/lib/icons';
import type { Account, Category, Transaction } from '@/lib/types';
import { Amount } from './helpers';
import { displayName } from '@/lib/categories';

const LONG_PRESS_MS = 450;
const ACTIONS_W = 152; // width of the revealed Edit + Delete buttons
const COPY_W = 96; // width of the revealed "Again today" button
const OPEN_AT = 56; // drag this far left and the row stays open
const OPEN_EVENT = 'hf:row-open'; // only one row open at a time

export interface TxRowProps {
  tx: Transaction;
  category?: Category;
  account?: Account;
  toAccount?: Account;
  amountText: string;
  selecting: boolean;
  selected: boolean;
  onTap: (tx: Transaction) => void;
  onLongPress: (tx: Transaction) => void;
  onToggle: (tx: Transaction) => void;
  onSwipeDelete: (tx: Transaction) => void;
  onSwipeDuplicate: (tx: Transaction) => void;
  labels: { delete: string; duplicate: string; transfer: string; rowHint: string; edit?: string };
  /** one-time hint: slide a little to show the Edit/Delete buttons behind the row, then back */
  nudge?: boolean;
}

function TxRowImpl({
  tx,
  category,
  account,
  toAccount,
  amountText,
  selecting,
  selected,
  onTap,
  onLongPress,
  onToggle,
  onSwipeDelete,
  onSwipeDuplicate,
  labels,
  nudge = false,
}: TxRowProps) {
  const [dx, setDx] = useState(0);
  const [animating, setAnimating] = useState(false);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const mode = useRef<'none' | 'h' | 'v'>('none');
  const timer = useRef<number | null>(null);
  const suppressClick = useRef(false);
  // which side is open: -1 = Edit/Delete showing, 1 = Again-today showing
  const [side, setSide] = useState<-1 | 0 | 1>(0);
  const open = side !== 0;
  const base = side === -1 ? -ACTIONS_W : side === 1 ? COPY_W : 0;

  const close = () => {
    setAnimating(true);
    setDx(0);
    setSide(0);
  };

  // one-time swipe nudge (see DayList): peek at the actions, then slide back
  useEffect(() => {
    if (!nudge) return;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const a = window.setTimeout(() => {
      setAnimating(true);
      setDx(-72);
    }, 0);
    const b = window.setTimeout(() => setDx(0), 900);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [nudge]);

  // close this row when another row opens, or on any tap outside it
  useEffect(() => {
    if (!open) return;
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail !== tx.id) close();
    };
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element)?.closest?.(`[data-tx-row="${tx.id}"]`)) close();
    };
    window.addEventListener(OPEN_EVENT, onOther);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener(OPEN_EVENT, onOther);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [open, tx.id]);

  const clearTimer = () => {
    if (timer.current != null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    mode.current = 'none';
    suppressClick.current = false;
    clearTimer();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (mode.current !== 'none') return;
      suppressClick.current = true;
      start.current = null;
      onLongPress(tx);
    }, LONG_PRESS_MS);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (mode.current === 'none') {
      if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) {
        mode.current = 'v';
        clearTimer();
        start.current = null;
        return;
      }
      if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.2) {
        clearTimer();
        if (selecting) {
          start.current = null;
          return;
        }
        mode.current = 'h';
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    }
    if (mode.current === 'h') {
      setAnimating(false);
      setDx(Math.max(-ACTIONS_W - 24, Math.min(COPY_W + 24, base + mx)));
    }
  };

  const finish = () => {
    clearTimer();
    const wasH = mode.current === 'h';
    start.current = null;
    mode.current = 'none';
    if (!wasH) return;
    suppressClick.current = true;
    const d = dx;
    setAnimating(true);
    const next: -1 | 0 | 1 = d <= -OPEN_AT ? -1 : d >= OPEN_AT ? 1 : 0;
    setDx(next === -1 ? -ACTIONS_W : next === 1 ? COPY_W : 0);
    setSide(next);
    if (next !== 0 && !open) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: tx.id }));
  };

  const onClick = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (open) {
      close();
      return;
    }
    if (selecting) onToggle(tx);
    else onTap(tx);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (selecting) onToggle(tx);
      else onTap(tx);
    } else if (e.key === 'Delete' && !selecting) {
      onSwipeDelete(tx);
    }
  };

  const isTransfer = tx.type === 'transfer';
  const sub = isTransfer
    ? `${account?.name ?? ''} → ${toAccount?.name ?? ''}`
    : [tx.description?.trim().split('\n')[0] || (category ? displayName(category) : ''), account?.name].filter(Boolean).join(' · ');
  const color = isTransfer ? '#64748b' : category?.color || '#64748b';

  return (
    <div className="relative overflow-hidden [content-visibility:auto] [contain-intrinsic-size:auto_62px]" data-tx-row={tx.id}>
      {/* left swipe: Edit + Delete buttons sit behind the row's right edge */}
      {dx < 0 && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: ACTIONS_W }}>
          <button
            type="button"
            onClick={() => {
              close();
              onTap(tx);
            }}
            className="flex-1 flex flex-col items-center justify-center gap-0.5 bg-slate-600 text-white text-[12px] font-semibold active:bg-slate-700"
          >
            <Pencil className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            {labels.edit ?? 'Edit'}
          </button>
          <button
            type="button"
            onClick={() => {
              close();
              onSwipeDelete(tx);
            }}
            className="flex-1 flex flex-col items-center justify-center gap-0.5 bg-rose-600 text-white text-[12px] font-semibold active:bg-rose-700"
          >
            <Trash2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            {labels.delete}
          </button>
        </div>
      )}
      {/* right swipe: "Again today" button behind the row's left edge */}
      {dx > 0 && (
        <div className="absolute inset-y-0 left-0 flex" style={{ width: COPY_W }}>
          <button
            type="button"
            onClick={() => {
              close();
              onSwipeDuplicate(tx);
            }}
            className="flex-1 flex flex-col items-center justify-center gap-0.5 bg-emerald-600 text-white text-[12px] font-semibold active:bg-emerald-700"
          >
            <Copy className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            {labels.duplicate}
          </button>
        </div>
      )}
      <div
        role="button"
        tabIndex={0}
        aria-pressed={selecting ? selected : undefined}
        aria-label={`${tx.title}, ${amountText}${sub ? ', ' + sub : ''}. ${selecting ? '' : labels.rowHint}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative flex items-center gap-2 ps-3 pe-12 min-h-[60px] py-2.5 select-none cursor-pointer
          [touch-action:pan-y] [-webkit-touch-callout:none]
          focus-visible:outline-2 focus-visible:outline-emerald-500 focus-visible:-outline-offset-2
          ${selected ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-white dark:bg-slate-900 active:bg-slate-50 dark:active:bg-slate-800/60'}`}
        style={{
          transform: dx ? `translateX(${dx}px)` : undefined,
          transition: animating ? (nudge ? 'transform 320ms ease-in-out' : 'transform 160ms ease-out') : undefined,
        }}
      >
        <div className="relative shrink-0">
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center"
            style={{ background: `${color}1f`, color }}
          >
            {isTransfer ? (
              <ArrowLeftRight className="w-5 h-5" strokeWidth={1.75} />
            ) : (
              <DynamicIcon name={category?.icon || 'Tag'} className="w-5 h-5" />
            )}
          </div>
          {selecting && (
            <span
              aria-hidden="true"
              className={`absolute -bottom-1 -end-1 w-5 h-5 rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center
                ${selected ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}
            >
              {selected && <Check className="w-3 h-3" strokeWidth={3} />}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-[15px] font-medium text-slate-900 dark:text-slate-100">
              {tx.title || (category ? displayName(category) : '') || labels.transfer}
            </span>
            {tx.hasReceipt && <Paperclip className="w-3.5 h-3.5 shrink-0 text-slate-400" strokeWidth={1.75} aria-hidden="true" />}
          </div>
          {sub && <div className="truncate text-[13px] text-slate-500 dark:text-slate-400">{sub}</div>}
        </div>
        <Amount
          className={`text-[15px] font-semibold ${
            tx.type === 'income'
              ? 'text-emerald-600 dark:text-emerald-400'
              : tx.type === 'transfer'
                ? 'text-slate-500 dark:text-slate-400'
                : 'text-slate-900 dark:text-slate-100'
          }`}
        >
          {tx.type === 'income' ? '+' : ''}
          {amountText}
        </Amount>
      </div>
      {!selecting && !dx && <button type="button"
        className="absolute end-0 top-1/2 size-11 -translate-y-1/2 rounded-full text-lg"
        aria-label={translate('common.navMore') + ' · ' + (tx.title || amountText)}
        onClick={async () => {
          const result = await chooseSheet({
            title: tx.title || amountText,
            choices: {label: translate('common.navMore'), options:[
              {value:'edit', label:translate('common.edit')},
              {value:'again', label:labels.duplicate},
              {value:'select', label:translate('add.selectCat')},
              {value:'delete', label:labels.delete},
            ]},
          });
          if (result === 'edit') onTap(tx);
          if (result === 'again') onSwipeDuplicate(tx);
          if (result === 'select') onLongPress(tx);
          if (result === 'delete') onSwipeDelete(tx);
        }}>⋯</button>}
    </div>
  );
}

export const TxRow = memo(TxRowImpl);
