'use client';

// First-run home: one friendly card + 3 example chips that fill the voice box.

import React from 'react';
import { Plus } from 'lucide-react';
import { useShell } from '@/components/shell/shell-context';
import { LANGS, setLang, useLang, useT } from '@/lib/i18n';

export function EmptyState() {
  const t = useT();
  const lang = useLang();
  const shell = useShell();
  const examples = [t('home.example1'), t('home.example2'), t('home.example3')];
  return (
    <section className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center">
      <div className="mb-4 flex flex-wrap items-center justify-center gap-1">
        {LANGS.map(l => <button key={l.id} type="button" aria-pressed={lang===l.id} onClick={()=>setLang(l.id)} className="min-h-11 rounded-xl px-2 text-sm font-semibold aria-pressed:bg-emerald-50 aria-pressed:text-emerald-800 dark:aria-pressed:bg-emerald-950 dark:aria-pressed:text-emerald-200">{l.id==='roman'?'Roman Urdu':l.id==='en'?'English':'اردو'}</button>)}
      </div>
      <h2 className="text-lg font-semibold">{t('home.emptyTitle')}</h2>
      <p className="mt-1 text-[14px] text-slate-600 dark:text-slate-400">{t('home.emptyBody')}</p>
      <button type="button" onClick={()=>shell.openAdd()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-3 font-semibold text-white">
        <Plus size={20}/>{lang==='en'?'Add expense':lang==='roman'?'Kharcha likhein':'خرچ لکھیں'}
      </button>
      <details className="mt-2">
        <summary className="cursor-pointer py-3 text-sm font-semibold">{lang==='en'?'Try an example':lang==='roman'?'Misaal dekhein':'مثال دیکھیں'}</summary>
        {examples.map(ex=><button key={ex} type="button" className="my-1 min-h-11 w-full rounded-xl bg-slate-100 px-2 text-sm dark:bg-slate-800" onClick={()=>shell.openVoice({initialText:ex})}>{ex}</button>)}
      </details>
      <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{t('home.localOnly')}</p>
    </section>
  );
}
