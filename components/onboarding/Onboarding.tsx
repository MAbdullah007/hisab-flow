'use client';

// First run (UI-C): max 3 skippable screens, < 20 s.
// 1) language (3 big buttons)  2) "bol kar ya 2 tap mein likho" demo  3) optional PIN.
// "Shuru karo" / "Skip" set settings.onboardingDone = true, then onDone().

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Lock, Mic } from 'lucide-react';
import { db } from '@/lib/db';
import { useT } from '@/lib/i18n';
import { createPinHash, isValidPin } from '@/lib/pin';
import { toast, toastError } from '@/lib/ui/toast';
import { Btn, inputCls, mutedCls, smallCls } from '@/components/more/ui';
import { LanguagePicker } from '@/components/settings/SettingsPage';

const DEMO_CSS = `
@keyframes hf-ob-in{0%,15%{opacity:0;transform:translateY(8px)}30%,85%{opacity:1;transform:none}100%{opacity:0}}
@keyframes hf-ob-wave{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}
@keyframes hf-ob-tap{0%,40%{transform:scale(1)}50%{transform:scale(.9)}60%,100%{transform:scale(1)}}
@media (prefers-reduced-motion: reduce){.hf-ob *{animation:none!important;opacity:1!important}}
`;

async function finish(patch: Record<string, unknown> = {}) {
  try {
    const s = await db.settings.toCollection().first();
    if (s?.id != null) await db.settings.update(s.id, { onboardingDone: true, ...patch });
    else await db.settings.add({ currency: 'Rs', hideBalances: false, theme: 'system', fontSize: 'md', pinHash: null, onboardingDone: true, ...patch });
  } catch (err) {
    console.warn('[HisabFlow] onboarding save failed', err);
  }
}

export function Onboarding({ open, onDone }: { open: boolean; onDone: () => void }) {
  const t = useT();
  const [step, setStep] = useState(0);
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const el = panelRef.current?.querySelector<HTMLElement>('[data-autofocus], button');
    el?.focus({ preventScroll: true });
  }, [open, step]);

  if (!open) return null;

  const done = async (patch?: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    await finish(patch);
    setBusy(false);
    onDone();
  };

  const savePin = async () => {
    if (!isValidPin(pin)) {
      toastError(t('more.pinRule'));
      return;
    }
    if (pin !== pin2) {
      toastError(t('more.pinMismatch'));
      return;
    }
    try {
      const rec = await createPinHash(pin);
      await done({ ...rec, pinFails: 0, pinLockUntil: 0 });
      toast(t('more.pinOn'), { kind: 'success' });
    } catch {
      toastError(t('more.pinFailed'));
    }
  };

  const dots = (
    <div className="flex justify-center gap-1.5" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-6 bg-emerald-600' : 'w-1.5 bg-slate-300 dark:bg-slate-700'}`} />
      ))}
    </div>
  );

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('more.obAria')}
      className="hf-ob fixed inset-0 z-[70] flex flex-col bg-[var(--background)] text-slate-900 dark:text-slate-100"
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      <style>{DEMO_CSS}</style>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5">
        <div className="flex h-12 items-center justify-between">
          {dots}
          <button type="button" onClick={() => void done()} className="min-h-11 rounded-full px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            {t('more.obSkip')}
          </button>
        </div>

        {step === 0 && (
          <div className="flex flex-1 flex-col justify-center gap-6">
            <div>
              <div className="mb-4 grid h-16 w-16 place-items-center rounded-3xl bg-emerald-600 text-2xl font-bold text-white" aria-hidden="true">
                H
              </div>
              <h1 className="text-3xl font-bold tracking-tight">{t('more.obWelcome')}</h1>
              <p className={`mt-2 text-base ${mutedCls}`}>{t('more.obPickLang')}</p>
            </div>
            <LanguagePicker big onPick={() => window.setTimeout(() => setStep(1), 180)} />
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-1 flex-col justify-center gap-6">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">{t('more.obDemoTitle')}</h1>
              <p className={`mt-2 text-base ${mutedCls}`}>{t('more.obDemoBody')}</p>
            </div>
            {/* demo 1: voice */}
            <div className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
                  <Mic className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <span className="flex h-6 items-center gap-1" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span key={i} className="h-6 w-1 origin-center rounded-full bg-emerald-500 animate-[hf-ob-wave_0.9s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.12}s` }} />
                  ))}
                </span>
                <span className="text-lg font-semibold" dir="ltr">“chai 50”</span>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2.5 animate-[hf-ob-in_3.2s_ease-out_infinite] dark:bg-slate-800">
                <span className="text-sm font-medium">{t('more.obDemoRow')}</span>
                <span className="font-semibold tabular-nums" dir="ltr">Rs 50</span>
              </div>
            </div>
            {/* demo 2: two taps */}
            <div className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className={`${smallCls} ${mutedCls}`}>{t('more.obTwoTaps')}</p>
              <div className="mt-2 flex items-center gap-2" dir="ltr">
                <span className="rounded-xl bg-slate-100 px-3 py-2 font-semibold tabular-nums animate-[hf-ob-tap_2.4s_ease-in-out_infinite] dark:bg-slate-800">200</span>
                <ChevronRight className="h-4 w-4 text-slate-500" />
                <span className="rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900 animate-[hf-ob-tap_2.4s_ease-in-out_1.2s_infinite] dark:bg-amber-900/40 dark:text-amber-100">{t('more.obDemoCat')}</span>
                <ChevronRight className="h-4 w-4 text-slate-500" />
                <Check className="h-6 w-6 text-emerald-600" strokeWidth={2.25} />
              </div>
            </div>
            <Btn className="min-h-12 w-full text-base" onClick={() => setStep(2)}>
              {t('more.obNext')}
            </Btn>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-1 flex-col justify-center gap-5">
            <div>
              <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Lock className="h-7 w-7" strokeWidth={1.75} />
              </div>
              <h1 className="text-3xl font-bold tracking-tight">{t('more.obPinTitle')}</h1>
              <p className={`mt-2 text-base ${mutedCls}`}>{t('more.obPinBody')}</p>
              <p className={`mt-2 ${smallCls} ${mutedCls}`}>{t('more.pinGuide')}</p>
            </div>
            {pinOpen ? (
              <div className="space-y-3">
                <input
                  data-autofocus
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  maxLength={6}
                  dir="ltr"
                  aria-label={t('more.pinNew')}
                  placeholder={t('more.pinNew')}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className={`${inputCls} text-center text-2xl tracking-[0.5em]`}
                />
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  maxLength={6}
                  dir="ltr"
                  aria-label={t('more.pinConfirm')}
                  placeholder={t('more.pinConfirm')}
                  value={pin2}
                  onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className={`${inputCls} text-center text-2xl tracking-[0.5em]`}
                />
                <p className={`${smallCls} ${mutedCls}`}>{t('more.pinRule')}</p>
                <Btn className="min-h-12 w-full text-base" disabled={busy} onClick={savePin}>
                  {t('more.obStartWithPin')}
                </Btn>
              </div>
            ) : (
              <div className="space-y-2">
                <Btn className="min-h-12 w-full text-base" onClick={() => setPinOpen(true)}>
                  <Lock className="h-5 w-5" strokeWidth={1.75} /> {t('more.pinSet')}
                </Btn>
                <Btn variant="secondary" className="min-h-12 w-full text-base" disabled={busy} onClick={() => void done()}>
                  {t('more.obStart')}
                </Btn>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
