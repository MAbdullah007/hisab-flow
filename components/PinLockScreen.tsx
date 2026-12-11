'use client';

import React, { useState } from 'react';
import { Lock, Delete } from 'lucide-react';
import { hashPin } from '@/lib/smart-suggest';

export function PinLockScreen({
  expectedHash,
  onUnlock,
}: {
  expectedHash: string;
  onUnlock: () => void;
}) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const handleDigit = async (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(false);

    if (next.length === 4) {
      const h = await hashPin(next);
      if (h === expectedHash) {
        onUnlock();
      } else {
        setError(true);
        setTimeout(() => {
          setPin('');
          setError(false);
        }, 500);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 text-white px-6">
      <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-4">
        <Lock className="w-7 h-7" />
      </div>
      <h1 className="text-xl font-semibold mb-1">Money Tracker Locked</h1>
      <p className="text-sm text-slate-400 mb-8">Enter your 4-digit PIN to continue</p>

      <div className={`flex gap-4 mb-10 ${error ? 'animate-pulse' : ''}`}>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`w-4 h-4 rounded-full transition-all ${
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
            onClick={() => handleDigit(d)}
            className="h-16 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 text-2xl font-medium transition"
          >
            {d}
          </button>
        ))}
        <div />
        <button
          type="button"
          onClick={() => handleDigit('0')}
          className="h-16 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 text-2xl font-medium transition"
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
    </div>
  );
}
