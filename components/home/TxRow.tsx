'use client';

// One entry row: tap = edit, long-press = select, swipe left = reveal Edit + Delete (row stays open),
// swipe right = duplicate to today.
// Gestures use pointer events with touch-action: pan-y so vertical scrolling stays native.

import React, { memo, useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Paperclip, Pencil, Trash2 } from 'lucide-react';
import { DynamicIcon } from '@/lib/icons';
import type { Account, Category, Transaction } from '@/lib/types';
import { Amount } from './helpers';
import { displayName } from '@/lib/categories';

const LONG_PRESS_MS = 450;
const SWIPE_TRIGGER = 88;
const ACTIONS_W = 152; // width of the revealed Edit + Delete buttons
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
}: TxRowProps) {
  const [dx, setDx] = useState(0);
  const [animating, setAnimating] = useState(false);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const mode = useRef<'none' | 'h' | 'v'>('none');
  const timer = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const [open, setOpen] = useState(false);
  const base = open ? -ACTIONS_W : 0;

  const close = () => {
    setAnimating(true);
    setDx(0);
    setOpen(false);
  };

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
      setDx(Math.max(-ACTIONS_W - 24, Math.min(140, base + mx)));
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
    if (d <= -OPEN_AT) {
      // stay open, showing Edit + Delete
      setDx(-ACTIONS_W);
      if (!open) {
        setOpen(true);
        window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: tx.id }));
      }
      return;
    }
    setDx(0);
    setOpen(false);
    if (!open && d >= SWIPE_TRIGGER) onSwipeDuplicate(tx);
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
    : [category ? displayName(category) : '', account?.name].filter(Boolean).join(' · ');
  const color = isTransfer ? '#64748b' : category?.color || '#64748b';

  return (
    <div className="relative overflow-hidden" data-tx-row={tx.id}>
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
      {/* right swipe: duplicate */}
      {dx > 0 && (
        <div className="absolute inset-0 flex items-center justify-between px-5 text-white text-sm font-semibold" aria-hidden="true">
          <span
            className={`flex items-center gap-2 h-full ${dx > 0 ? 'opacity-100' : 'opacity-0'}`}
            style={{ position: 'absolute', left: 0, top: 0, bottom: 0, right: 0, background: '#059669', paddingLeft: 20 }}
          >
            <Copy className="w-5 h-5" strokeWidth={1.75} /> {labels.duplicate}
          </span>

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
        className={`relative flex items-center gap-3 px-4 min-h-[60px] py-2.5 select-none cursor-pointer
          [touch-action:pan-y] [-webkit-touch-callout:none]
          focus-visible:outline-2 focus-visible:outline-emerald-500 focus-visible:-outline-offset-2
          ${selected ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'bg-white dark:bg-slate-900 active:bg-slate-50 dark:active:bg-slate-800/60'}`}
        style={{
          transform: dx ? `translateX(${dx}px)` : undefined,
          transition: animating ? 'transform 160ms ease-out' : undefined,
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
    </div>
  );
}

export const TxRow = memo(TxRowImpl);
