'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { translate, useLang, useT, type Lang } from '@/lib/i18n';
import { Card, PageHeader, SectionTitle, inputCls, mutedCls, smallCls } from '@/components/more/ui';
import { ShareCard } from './ShareCard';

type Illo = 'tap' | 'chips' | 'bulk' | 'swipe' | 'mic' | 'type' | 'chat' | 'bell' | 'calendar' | 'ticks' | 'repeat' | 'file' | 'restore' | 'sheet' | 'lock' | 'reset' | 'share';

const GROUPS: { id: string; cards: { id: string; illo: Illo }[] }[] = [
  { id: 'likhna', cards: [{ id: 'add2tap', illo: 'tap' }, { id: 'fast', illo: 'tap' }, { id: 'scan', illo: 'file' }, { id: 'quick', illo: 'chips' }, { id: 'bulk', illo: 'bulk' }, { id: 'edit', illo: 'swipe' }] },
  { id: 'find', cards: [{ id: 'calendar', illo: 'calendar' }, { id: 'find', illo: 'type' }, { id: 'cash', illo: 'sheet' }, { id: 'charts', illo: 'chips' }] },
  { id: 'plan', cards: [{ id: 'account', illo: 'repeat' }, { id: 'budget', illo: 'chips' }, { id: 'goals', illo: 'ticks' }, { id: 'event', illo: 'calendar' }] },
  { id: 'setup', cards: [{ id: 'customize', illo: 'tap' }, { id: 'books', illo: 'sheet' }, { id: 'trash', illo: 'restore' }] },
  { id: 'voice', cards: [{ id: 'voice', illo: 'mic' }, { id: 'voiceNoMic', illo: 'type' }] },
  { id: 'udhaar', cards: [{ id: 'udhaarAdd', illo: 'chat' }, { id: 'udhaarRemind', illo: 'bell' }] },
  { id: 'bills', cards: [{ id: 'bills', illo: 'calendar' }, { id: 'committee', illo: 'ticks' }, { id: 'regular', illo: 'repeat' }] },
  { id: 'backup', cards: [{ id: 'backup', illo: 'file' }, { id: 'restore', illo: 'restore' }, { id: 'excel', illo: 'sheet' }, { id: 'reports', illo: 'file' }] },
  { id: 'pin', cards: [{ id: 'pin', illo: 'lock' }, { id: 'pinForgot', illo: 'reset' }] },
  { id: 'share', cards: [{ id: 'share', illo: 'share' }] },
];

const LANGS_ALL: Lang[] = ['en', 'roman', 'ur'];

/** Keyframes for the tiny CSS illustrations (only run when the user allows motion). */
const KEYFRAMES = `
@keyframes hf-tap{0%,100%{transform:scale(1);opacity:.9}50%{transform:scale(.8);opacity:.5}}
@keyframes hf-pulse{0%{transform:scale(.6);opacity:.7}100%{transform:scale(1.6);opacity:0}}
@keyframes hf-slide{0%,20%{transform:translateX(0)}60%,100%{transform:translateX(-14px)}}
@keyframes hf-drop{0%{transform:translateY(-6px);opacity:0}40%,100%{transform:translateY(0);opacity:1}}
@keyframes hf-blink{0%,49%{opacity:1}50%,100%{opacity:0}}
@media (prefers-reduced-motion: reduce){.hf-illo *{animation:none!important}}
`;

function Illustration({ kind }: { kind: Illo }) {
  const box = 'hf-illo relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-emerald-50 dark:bg-emerald-950/50';
  const dot = 'bg-emerald-600 dark:bg-emerald-400';
  switch (kind) {
    case 'tap':
      return (
        <span className={box} aria-hidden="true">
          <span className="grid grid-cols-2 gap-1">
            <span className={`h-3 w-3 rounded ${dot} animate-[hf-tap_1.6s_ease-in-out_infinite]`} />
            <span className="h-3 w-3 rounded bg-emerald-200 dark:bg-emerald-800" />
            <span className="h-3 w-3 rounded bg-emerald-200 dark:bg-emerald-800" />
            <span className={`h-3 w-3 rounded ${dot} animate-[hf-tap_1.6s_ease-in-out_.8s_infinite]`} />
          </span>
        </span>
      );
    case 'chips':
    case 'repeat':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex flex-col gap-1">
            <span className={`h-2.5 w-9 rounded-full ${dot}`} />
            <span className="h-2.5 w-7 rounded-full bg-emerald-300 dark:bg-emerald-700 animate-[hf-drop_1.8s_ease-out_infinite]" />
          </span>
        </span>
      );
    case 'bulk':
    case 'sheet':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex flex-col gap-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-8 rounded-full bg-emerald-500 animate-[hf-drop_2s_ease-out_infinite]" style={{ animationDelay: `${i * 0.25}s` }} />
            ))}
          </span>
        </span>
      );
    case 'swipe':
      return (
        <span className={box} aria-hidden="true">
          <span className="absolute inset-y-4 end-2 w-4 rounded bg-red-400/70" />
          <span className="relative h-6 w-10 rounded-lg bg-white shadow-sm dark:bg-slate-800 animate-[hf-slide_2s_ease-in-out_infinite_alternate]" />
        </span>
      );
    case 'mic':
    case 'bell':
      return (
        <span className={box} aria-hidden="true">
          <span className="absolute h-8 w-8 rounded-full bg-emerald-400/60 animate-[hf-pulse_1.6s_ease-out_infinite]" />
          <span className={`relative h-6 w-6 rounded-full ${dot}`} />
        </span>
      );
    case 'type':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex h-6 w-10 items-center gap-0.5 rounded-md bg-white px-1 dark:bg-slate-800">
            <span className="h-1.5 w-5 rounded bg-slate-400" />
            <span className="h-3.5 w-0.5 bg-emerald-600 animate-[hf-blink_1s_steps(1)_infinite]" />
          </span>
        </span>
      );
    case 'chat':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex w-10 flex-col gap-1">
            <span className="h-3 w-7 self-start rounded-lg rounded-ss-sm bg-white dark:bg-slate-700" />
            <span className={`h-3 w-6 self-end rounded-lg rounded-se-sm ${dot} animate-[hf-drop_2s_ease-out_infinite]`} />
          </span>
        </span>
      );
    case 'calendar':
    case 'ticks':
      return (
        <span className={box} aria-hidden="true">
          <span className="grid grid-cols-3 gap-0.5">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className={`h-2.5 w-2.5 rounded-sm ${i < 4 ? dot : i === 4 ? 'bg-amber-400 animate-[hf-tap_1.4s_ease-in-out_infinite]' : 'bg-emerald-200 dark:bg-emerald-800'}`} />
            ))}
          </span>
        </span>
      );
    case 'file':
    case 'restore':
      return (
        <span className={box} aria-hidden="true">
          <span className={`relative h-8 w-6 rounded-md ${dot} ${kind === 'file' ? 'animate-[hf-drop_1.8s_ease-out_infinite]' : ''}`}>
            <span className="absolute inset-x-1 top-2 h-0.5 rounded bg-white/80" />
            <span className="absolute inset-x-1 top-3.5 h-0.5 rounded bg-white/80" />
          </span>
        </span>
      );
    case 'lock':
    case 'reset':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-2.5 w-2.5 rounded-full ${dot} animate-[hf-tap_1.6s_ease-in-out_infinite]`} style={{ animationDelay: `${i * 0.2}s` }} />
            ))}
          </span>
        </span>
      );
    default:
      return (
        <span className={box} aria-hidden="true">
          <span className="grid grid-cols-3 gap-0.5">
            {[1, 0, 1, 0, 1, 0, 1, 1, 0].map((v, i) => (
              <span key={i} className={`h-2.5 w-2.5 ${v ? 'bg-slate-900 dark:bg-white' : 'bg-transparent'}`} />
            ))}
          </span>
        </span>
      );
  }
}

export function HelpPage({ onBack, focus }: { onBack: () => void; focus?: 'share' }) {
  const t = useT();
  const lang = useLang();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(focus === 'share' ? 'share' : null);
  const shareRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus !== 'share') return;
    const id = window.setTimeout(() => shareRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
    return () => window.clearTimeout(id);
  }, [focus]);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return GROUPS;
    return GROUPS.map((g) => ({
      ...g,
      cards: g.cards.filter((c) =>
        LANGS_ALL.some((l) => `${translate(`more.hq_${c.id}`, undefined, l)} ${translate(`more.ha_${c.id}`, undefined, l)}`.toLowerCase().includes(needle))
      ),
    })).filter((g) => g.cards.length);
  }, [q]);

  return (
    <div>
      <style>{KEYFRAMES}</style>
      <PageHeader title={t('more.helpTitle')} subtitle={t('more.helpSub')} onBack={onBack} />
      <div className="relative">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" strokeWidth={1.75} aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('more.helpSearch')}
          aria-label={t('more.helpSearch')}
          className={`${inputCls} ps-11`}
          enterKeyHint="search"
        />
      </div>
      {groups.length === 0 && <p className={`py-8 text-center ${smallCls} ${mutedCls}`}>{t('more.helpNoResult')}</p>}
      {groups.map((g) => (
        <section key={g.id}>
          <SectionTitle>{t(`more.hg_${g.id}`)}</SectionTitle>
          <div className="space-y-2">
            {g.cards.map((c) => {
              const isOpen = open === c.id || (!!q.trim() && groups.reduce((n, x) => n + x.cards.length, 0) <= 2);
              const steps = t(`more.ha_${c.id}`).split('\n');
              return (
                <Card key={c.id} className="overflow-hidden scroll-mt-4" ref={c.id === 'share' ? shareRef : undefined}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : c.id)}
                    className="flex min-h-16 w-full items-center gap-3 p-3 text-start"
                  >
                    {isOpen && <Illustration kind={c.illo} />}
                    <span className="min-w-0 flex-1 font-semibold text-slate-900 dark:text-slate-100">{t(`more.hq_${c.id}`)}</span>
                    <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4">
                      <ol className="list-decimal space-y-1 ps-5 text-[0.9375rem] text-slate-700 marker:text-emerald-600 dark:text-slate-300">
                        {steps.map((st, i) => (
                          <li key={i}>{st}</li>
                        ))}
                      </ol>
                      {c.id === 'share' && (
                        <div className="mt-4">
                          <ShareCard />
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      ))}
      <p className={`px-1 pb-6 pt-5 text-center ${smallCls} ${mutedCls}`} lang={lang === 'ur' ? 'ur' : 'en'}>
        {t('more.helpFooter')}
      </p>
    </div>
  );
}
