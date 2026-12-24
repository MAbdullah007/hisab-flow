'use client';

// Per-tab error boundary: one broken screen shows a friendly card + reload, other tabs keep working.

import React from 'react';
import { RotateCcw, TriangleExclamationPoint } from 'lucide-react';
import { useT } from '@/lib/i18n';

function Fallback({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <div
      role="alert"
      className="mx-auto max-w-sm mt-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center"
    >
      <div className="mx-auto mb-3 w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
        <TriangleExclamationPoint className="w-6 h-6" strokeWidth={1.75} />
      </div>
      <h2 className="text-base font-semibold">{t('home.errorTitle')}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('home.errorBody')}</p>
      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={onRetry}
          className="h-11 rounded-2xl bg-emerald-600 text-white font-semibold active:scale-[0.98] transition"
        >
          {t('common.retry')}
        </button>
        <button
          type="button"
          onClick={() => {
            try {
              window.location.reload();
            } catch {
              // ignore
            }
          }}
          className="h-11 rounded-2xl inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800"
        >
          <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
          {t('home.reloadApp')}
        </button>
      </div>
    </div>
  );
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode; resetKey?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[HisabFlow] screen crashed', error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (this.state.error) return <Fallback onRetry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}
