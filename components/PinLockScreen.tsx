'use client';

import { activeBook } from '@/lib/books';
import { useLang, useT } from '@/lib/i18n';
import React, { useEffect, useState } from 'react';
import { Lock, Delete } from 'lucide-react';
import { db } from '@/lib/db';
import { lockoutMsFor, pinLengthOf, verifyPin } from '@/lib/pin';
import type { AppSettings } from '@/lib/types';
import { confirmSheet } from '@/lib/ui/confirm';
import { clearLocalState } from '@/lib/ui/snapshot';
import { toastError } from '@/lib/ui/toast';

export function PinLockScreen({
  settings,
  onUnlock,
}: {
  settings: AppSettings;
  onUnlock: () => void;
}) {
  const lang = useLang();
  const t = useT();
  const pick = (en:string, roman:string, ur:string) => lang === 'en' ? en : lang === 'ur' ? ur : roman;
  const forgot = pick('Forgot PIN?', 'PIN bhool gaye?', 'پن بھول گئے؟');
  const book = activeBook?.name || t('home.bookMain');
  const length = pinLengthOf(settings);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const lockUntil = settings.pinLockUntil ?? 0;
  const lockedFor = Math.max(0, lockUntil - now);

  useEffect(() => {
    if (lockUntil <= Date.now()) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= lockUntil) clearInterval(t);
    }, 500);
    return () => clearInterval(t);
  }, [lockUntil]);

  const submit = async (candidate: string) => {
    setChecking(true);
    try {
      const res = await verifyPin(candidate, settings);
      if (res.ok) {
        if (settings.id != null) {
          await db.settings
            .update(settings.id, { pinFails: 0, pinLockUntil: 0, ...(res.upgrade ?? {}) })
            .catch(() => {});
        }
        onUnlock();
        return;
      }
      const fails = (settings.pinFails ?? 0) + 1;
      const wait = lockoutMsFor(fails);
      if (settings.id != null) {
        await db.settings
          .update(settings.id, { pinFails: fails, pinLockUntil: wait ? Date.now() + wait : 0 })
          .catch(() => {});
      }
      setNow(Date.now());
      setError(true);
      setTimeout(() => {
        setPin('');
        setError(false);
      }, 500);
    } finally {
      setChecking(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (checking || lockedFor > 0 || pin.length >= length) return;
    const next = pin + digit;
    setPin(next);
    setError(false);
    if (next.length === length) void submit(next);
  };

  const handleForgot = async () => {
    const ok = await confirmSheet({
      title: forgot,
      cancelLabel: t('common.cancel'),
      message:
        pick(
          'Your PIN cannot be recovered. This deletes all data in “' + book + '” without making a backup. Other cashbooks stay safe. To use an existing backup, go to More → Backup & reports → Restore.',
          'PIN wapas nahi mil sakta. Backup banaye baghair sirf “' + book + '” ka sara data mit jayega. Doosri books mehfooz rahengi. Purana backup ho to More → Backup & reports → Restore se wapas la sakte hain.',
          'پن واپس نہیں مل سکتا۔ بیک اپ بنائے بغیر صرف ”' + book + '“ کا سارا ڈیٹا مٹ جائے گا۔ باقی کھاتے محفوظ رہیں گے۔ پرانے بیک اپ کے لیے مزید ← بیک اپ اور رپورٹس ← بحال کریں۔'
        ),
      confirmLabel: pick('Erase this cashbook', 'Yeh khata mitayein', 'یہ کھاتہ مٹائیں'),
      tone: 'danger',
      typeToConfirm: 'RESET',
    });
    if (!ok) return;
    try {
      db.close();
      await db.delete();
      clearLocalState();
      window.location.reload();
    } catch {
      toastError(pick('Reset failed. Reopen the app and try again.', 'Reset nahi hua, app band karke dobara try karein', 'ایپ دوبارہ کھول کر کوشش کریں۔'));
    }
  };

  const fails = settings.pinFails ?? 0;
  const seconds = Math.ceil(lockedFor / 1000);
  const subtitle = lockedFor > 0
    ? pick('Try again in ' + seconds + ' seconds', seconds + ' second baad koshish karein', seconds + ' سیکنڈ بعد کوشش کریں')
    : (error || fails ? pick('Wrong PIN. ', 'Ghalat PIN. ', 'غلط پن۔ ') : '') +
      pick('Enter your ' + length + '-digit PIN', 'Apna ' + length + '-digit PIN likhein', 'اپنا ' + length + ' ہندسوں والا پن درج کریں');

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 text-white px-6">
      <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-4">
        <Lock className="w-7 h-7" />
      </div>
      <h1 className="text-xl font-semibold mb-1">HisabFlow</h1>
      <p className="text-sm text-slate-400 mb-8 text-center" role="status" aria-live="polite">
        {subtitle}
      </p>

      <div className={`flex gap-4 mb-10 ${error ? 'animate-pulse' : ''}`} aria-hidden>
        {Array.from({ length }, (_, i) => (
          <div
            key={i}
            className={`w-4 h-4 rounded-full transition-colors duration-100 ${
              i < pin.length
                ? error
                  ? 'bg-rose-500 scale-110'
                  : 'bg-emerald-400 scale-110'
                : 'bg-slate-700'
            }`}
          />
        ))}
      </div>

      <div dir="ltr" className="grid grid-cols-3 gap-4 max-w-[260px] w-full">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            disabled={lockedFor > 0}
            onClick={() => handleDigit(d)}
            className="h-16 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 text-2xl font-medium transition-transform duration-100 disabled:opacity-40"
          >
            {d}
          </button>
        ))}
        <div />
        <button
          type="button"
          disabled={lockedFor > 0}
          onClick={() => handleDigit('0')}
          className="h-16 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 text-2xl font-medium transition-transform duration-100 disabled:opacity-40"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => setPin((p) => p.slice(0, -1))}
          className="h-16 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 flex items-center justify-center text-slate-300 transition"
          aria-label={pick('Backspace','Aakhri digit mitayein','آخری ہندسہ مٹائیں')}
        >
          <Delete className="w-6 h-6" />
        </button>
      </div>

      <button
        type="button"
        onClick={handleForgot}
        className="mt-8 text-sm text-slate-400 underline underline-offset-4 hover:text-white"
      >
        {forgot}
      </button>
    </div>
  );
}
