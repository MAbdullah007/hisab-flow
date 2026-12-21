'use client';

// First-run home: one friendly card + 3 example chips that fill the voice box.

import React from 'react';
import { Mic, Plus, Sparkles } from 'lucide-react';
import { useShell } from '@/components/shell/shell-context';
import { useT } from '@/lib/i18n';

export function EmptyState() {
  const t = useT();
  const shell = useShell();
  const examples = [t('home.example1'), t('home.example2'), t('home.example3')];
  return (
    <section className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center">
      <div className="mx-auto mb-3 w-14 h-14 rounded-3xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
        <Sparkles className="w-7 h-7" strokeWidth={1.75} />
      </div>
      <h2 className="text-lg font-semibold">{t('home.emptyTitle')}</h2>
      <p className="mt-1 text-[14px] text-slate-600 dark:text-slate-400">{t('home.emptyBody')}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {examples.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => shell.openVoice({ initialText: ex })}
            className="h-10 px-3.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[14px] font-medium active:scale-95 transition"
          >
            “{ex}”
          </button>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => shell.openVoice({ autoStart: true })}
          className="h-12 rounded-2xl bg-emerald-600 text-white font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
        >
          <Mic className="w-5 h-5" strokeWidth={1.75} />
          {t('home.speakChip')}
        </button>
        <button
          type="button"
          onClick={() => shell.openAdd()}
          className="h-12 rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
        >
          <Plus className="w-5 h-5" strokeWidth={1.75} />
          {t('common.add')}
        </button>
      </div>
      <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{t('home.localOnly')}</p>
    </section>
  );
}
