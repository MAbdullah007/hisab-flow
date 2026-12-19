'use client';

import React, { useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { dismissToast, getToasts, subscribeToasts, type ToastItem } from '@/lib/ui/toast';

const EMPTY: ToastItem[] = [];

/** Mount once near the app root. Shows toasts from toast()/showUndo()/toastError(). */
export function Toaster() {
  const t = useT();
  const items = useSyncExternalStore(subscribeToasts, getToasts, () => EMPTY);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-20 md:bottom-6 z-[80] flex flex-col items-center gap-2 px-3 pointer-events-none"
    >
      {items.map((it) => (
        <div
          key={it.id}
          className={`pointer-events-auto w-full max-w-sm flex items-center gap-3 rounded-2xl px-4 py-3 text-sm shadow-lg ${
            it.kind === 'error'
              ? 'bg-rose-600 text-white'
              : it.kind === 'success'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
          }`}
        >
          <span className="flex-1 min-w-0">{it.message}</span>
          {it.action && (
            <button
              type="button"
              onClick={() => {
                dismissToast(it.id);
                void it.action?.onClick();
              }}
              className="shrink-0 px-2 py-1 -my-1 rounded-lg font-bold text-emerald-300 dark:text-emerald-700 hover:bg-white/10"
            >
              {it.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => dismissToast(it.id)}
            className="shrink-0 p-1 -m-1 opacity-70 hover:opacity-100"
            aria-label={t('common.dismiss')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
