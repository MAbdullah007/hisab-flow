'use client';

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
  const length = pinLengthOf(settings);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const lockUntil = settings.pinLockUntil ?? 0;
  const lockedFor = Math.max(0, lockUntil - now);

  useEffect(() => {
    if (lockUntil <= Date.now()) return;
    const t = setInterval(() => setNow(Date.now()), 500);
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
      title: 'PIN bhool gaye?',
      message:
        'HisabFlow ka sara data sirf isi phone par save hai, kisi server par nahi. Isliye PIN wapas nahi mil sakta.\n\nAgar aapke paas backup (.json) hai to app reset karke Settings > Restore se data wapas la sakte hain.\n\n"Reset app" se is phone ka SARA data hamesha ke liye delete ho jayega.',
      confirmLabel: 'Reset app',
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
      toastError('Reset nahi hua, app band karke dobara try karein');
    }
  };

  const fails = settings.pinFails ?? 0;
  const subtitle =
    lockedFor > 0
      ? `Bohat ghalat koshishein. ${Math.ceil(lockedFor / 1000)} second baad try karein`
      : error
        ? 'Ghalat PIN'
        : fails > 0
          ? `Ghalat PIN (${fails}) — ${length}-digit PIN dobara likhein`
          : `Apna ${length}-digit PIN likhein`;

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

      <div className="grid grid-cols-3 gap-4 max-w-[260px] w-full">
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
          aria-label="Backspace"
        >
          <Delete className="w-6 h-6" />
        </button>
      </div>

      <button
        type="button"
        onClick={handleForgot}
        className="mt-8 text-sm text-slate-400 underline underline-offset-4 hover:text-white"
      >
        PIN bhool gaye?
      </button>
    </div>
  );
}
