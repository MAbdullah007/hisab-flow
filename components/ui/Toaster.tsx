'use client';

import React, { useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { dismissToast, getToasts, subscribeToasts, type ToastItem } from '@/lib/ui/toast';

const EMPTY: ToastItem[] = [];

/** Mount once near the app root. Shows toasts from toast()/showUndo()/toastError(). */
export function Toaster() {
  const items = useSyncExternalStore(subscribeToasts, getToasts, () => EMPTY);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-20 md:bottom-6 z-[80] flex flex-col items-center gap-2 px-3 pointer-events-none"
    >
      {items.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto w-full max-w-sm flex items-center gap-3 rounded-2xl px-4 py-3 text-sm shadow-lg ${
            t.kind === 'error'
              ? 'bg-rose-600 text-white'
              : t.kind === 'success'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
          }`}
        >
          <span className="flex-1 min-w-0">{t.message}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                dismissToast(t.id);
                void t.action?.onClick();
              }}
              className="shrink-0 px-2 py-1 -my-1 rounded-lg font-bold text-emerald-300 dark:text-emerald-700 hover:bg-white/10"
            >
              {t.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="shrink-0 p-1 -m-1 opacity-70 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
