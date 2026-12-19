'use client';

import React, { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import {
  getConfirmRequest,
  subscribeConfirm,
  type ConfirmOptions,
  type ConfirmResult,
} from '@/lib/ui/confirm';
import { useBackHandler } from '@/lib/ui/use-back';
import { useT } from '@/lib/i18n';

export interface ConfirmSheetProps extends ConfirmOptions {
  open: boolean;
  onResult: (r: ConfirmResult) => void;
}

/**
 * Bottom sheet (mobile) / centered card (desktop) for confirmations.
 * Controlled: pass open + onResult. For the imperative API use confirmSheet() from lib/ui/confirm.
 */
export function ConfirmSheet({
  open,
  onResult,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'default',
  choices,
  typeToConfirm,
  hideConfirm,
}: ConfirmSheetProps) {
  const t = useT();
  const titleId = useId();
  const descId = useId();
  const [value, setValue] = useState(choices?.defaultValue ?? choices?.options[0]?.value ?? '');
  const [typed, setTyped] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => {
      prev?.focus?.();
    };
  }, [open]);
  // Back button / Escape = cancel.
  useBackHandler(open, () => onResult({ ok: false }), { escape: true });

  if (!open) return null;

  const [typePre = '', typePost = ''] = t('common.typeToConfirm', { word: '|' }).split('|');
  const canConfirm = !typeToConfirm || typed.trim().toUpperCase() === typeToConfirm.toUpperCase();
  const confirmCls =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : 'bg-emerald-600 hover:bg-emerald-700 text-white';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/50 p-0 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onResult({ ok: false });
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? descId : undefined}
        className="w-full md:max-w-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4"
      >
        <div className="mx-auto w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700 md:hidden" aria-hidden />
        <div className="space-y-1.5">
          <h2 id={titleId} className="text-base font-bold">
            {title}
          </h2>
          {message && (
            <p id={descId} className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
              {message}
            </p>
          )}
        </div>

        {choices && choices.options.length > 0 && (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">{choices.label}</span>
            <select
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm"
            >
              {choices.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {typeToConfirm && (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">
              {typePre}
              <b dir="ltr">{typeToConfirm}</b>
              {typePost}
            </span>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm tracking-widest"
            />
          </label>
        )}

        <div className={`grid gap-2 ${hideConfirm ? 'grid-cols-1' : 'grid-cols-2'}`}>
          <button
            ref={cancelRef}
            type="button"
            onClick={() => onResult({ ok: false })}
            className="py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold"
          >
            {cancelLabel ?? t('common.cancel')}
          </button>
          {!hideConfirm && (
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => onResult({ ok: true, value: choices ? value : undefined })}
              className={`py-3 rounded-2xl text-sm font-semibold disabled:opacity-40 ${confirmCls}`}
            >
              {confirmLabel ?? t('common.confirm')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Mount once near the app root; serves confirmSheet()/chooseSheet() calls. */
export function ConfirmHost() {
  const req = useSyncExternalStore(subscribeConfirm, getConfirmRequest, () => null);
  if (!req) return null;
  return <ConfirmSheet key={req.id} open {...req.options} onResult={req.resolve} />;
}
