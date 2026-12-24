'use client';

import { useModalFocus } from './Sheet';
import { Check } from 'lucide-react';
import React, { useId, useRef, useState, useSyncExternalStore } from 'react';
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
  password,
  text,
}: ConfirmSheetProps) {
  const t = useT();
  const titleId = useId();
  const descId = useId();
  const [value, setValue] = useState(choices?.defaultValue ?? choices?.options[0]?.value ?? '');
  const [typed, setTyped] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [txt, setTxt] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(open, panel);
  // Back button / Escape = cancel.
  useBackHandler(open, () => onResult({ ok: false }), { escape: true });

  if (!open) return null;

  const [typePre = '', typePost = ''] = t('common.typeToConfirm', { word: '|' }).split('|');
  const pwOk = !password || (pw.length >= password.minLength && (!password.repeatLabel || pw === pw2));
  const canConfirm = pwOk && (!typeToConfirm || typed.trim().toUpperCase() === typeToConfirm.toUpperCase());
  const field = 'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-base';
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
        role="alertdialog" ref={panel} tabIndex={-1}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? descId : undefined}
        className="max-h-[92dvh] overflow-y-auto w-full md:max-w-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4"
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
          <div role="group" aria-label={choices.label} className="max-h-[40dvh] space-y-1 overflow-y-auto overscroll-contain">
            <p className="text-sm font-semibold">{choices.label}</p>
            {choices.options.map(o=><button key={o.value} type="button"
              aria-pressed={value===o.value} onClick={()=>setValue(o.value)}
              className="flex w-full items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-3 text-start text-sm font-medium aria-pressed:bg-emerald-700 aria-pressed:text-white dark:bg-slate-800 dark:aria-pressed:bg-emerald-700">
              <span className="[overflow-wrap:anywhere]">{o.label}</span>{value===o.value && <Check aria-hidden className="h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2.25} />}
            </button>)}
          </div>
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

        {password && (
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (canConfirm) onResult({ ok: true, value: pw }); }}>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-500">{password.label}</span>
              <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={password.repeatLabel ? 'new-password' : 'current-password'} minLength={password.minLength} dir="ltr" className={field} />
            </label>
            {password.repeatLabel && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-500">{password.repeatLabel}</span>
                <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" dir="ltr" className={field} />
              </label>
            )}
            {password.hint && <p className="text-xs text-slate-500">{password.hint}</p>}
            <button type="submit" hidden aria-hidden tabIndex={-1} />
          </form>
        )}

        {text && (
          <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); onResult({ ok: true, value: txt.trim() }); }}>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-500">{text.label}</span>
              <input data-autofocus type={text.inputMode === 'tel' ? 'tel' : 'text'} inputMode={text.inputMode ?? 'text'} value={txt}
                onChange={(e) => setTxt(e.target.value)} placeholder={text.placeholder} maxLength={text.maxLength ?? 80} dir="auto" className={field} />
            </label>
            {text.hint && <p className="text-xs text-slate-500">{text.hint}</p>}
            <button type="submit" hidden aria-hidden tabIndex={-1} />
          </form>
        )}

        <div className={`grid gap-2 ${hideConfirm ? 'grid-cols-1' : 'grid-cols-2'}`}>
          <button
            data-autofocus={text ? undefined : ''}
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
              onClick={() => onResult({ ok: true, value: password ? pw : text ? txt.trim() : choices ? value : undefined })}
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
