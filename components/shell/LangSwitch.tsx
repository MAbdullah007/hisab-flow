'use client';

// Small globe button + popover: English · Roman Urdu · اردو. Applies at once (incl. RTL).
// Used in the Home header (mobile) and the desktop top bar. Settings keeps its own picker too.

import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { LANGS, setLang, useLang, useT } from '@/lib/i18n';
import { useBackHandler } from '@/lib/ui/use-back';

export function LangSwitch({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useBackHandler(open, () => setOpen(false), { escape: true });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    const first = boxRef.current?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"]');
    first?.focus({ preventScroll: true });
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const short = lang === 'en' ? 'English' : lang === 'roman' ? 'Roman Urdu' : 'اردو';

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t('common.changeLanguage')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={`${compact ? 'h-9 min-w-9 px-1.5 gap-0.5 rounded-xl' : 'h-11 min-w-11 px-2 gap-1 rounded-2xl'} inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900`}
      >
        <Globe className={compact ? 'w-4 h-4' : 'w-5 h-5'} strokeWidth={1.75} />
        <span className={`${compact ? 'text-[11px]' : 'text-[12px]'} font-semibold leading-none`}>{short}</span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t('common.language')}
          className="absolute end-0 top-full mt-1 z-40 w-48 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-1.5"
        >
          {LANGS.map((l) => {
            const on = l.id === lang;
            return (
              <button
                key={l.id}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                lang={l.id === 'ur' ? 'ur' : 'en'}
                dir={l.dir}
                onClick={() => {
                  setLang(l.id);
                  setOpen(false);
                }}
                className={`w-full h-11 px-3 rounded-xl flex items-center justify-between gap-2 text-[15px] text-start
                  ${on ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              >
                {l.label}
                {on && <Check className="w-4 h-4 shrink-0" strokeWidth={2} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
