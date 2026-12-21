'use client';

// PIN set / change / remove. Same rules as the core agent's flow: 4 or 6 digits, PBKDF2 hash
// (lib/pin.ts), current PIN checked with the lock-screen lockout before change/remove.

import { clearFinancialPreview } from '@/lib/ui/snapshot';
import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { createPinHash, isValidPin, lockoutMsFor, verifyPin } from '@/lib/pin';
import { useT } from '@/lib/i18n';
import type { AppSettings } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { toast, toastError } from '@/lib/ui/toast';
import { Btn, Field, inputCls, mutedCls, smallCls, updateSettings } from '@/components/more/ui';
import { takeBackup } from '@/components/more/backup-actions';

export type PinMode = 'set' | 'change' | 'remove';

export function PinGuide({ settings, showBackup = true }: { settings: AppSettings; showBackup?: boolean }) {
  const t = useT();
  return (
    <div className="flex gap-2.5 rounded-2xl bg-amber-50 p-3 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
      <Info className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <div className={smallCls}>
        <p>{t('more.pinGuide')}</p>
        {showBackup && (
          <button type="button" onClick={() => void takeBackup(settings)} className="mt-1 min-h-9 font-semibold underline underline-offset-2">
            {t('more.pinBackupFirst')}
          </button>
        )}
      </div>
    </div>
  );
}

function PinInput({ value, onChange, label, autoFocus }: { value: string; onChange: (v: string) => void; label: string; autoFocus?: boolean }) {
  return (
    <Field label={label}>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]*"
        maxLength={6}
        dir="ltr"
        data-autofocus={autoFocus ? '' : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className={`${inputCls} text-center text-2xl tracking-[0.5em] tabular-nums`}
      />
    </Field>
  );
}

export function PinSheet({ settings, mode, onClose }: { settings: AppSettings; mode: PinMode | null; onClose: () => void }) {
  const t = useT();
  const [prev, setPrev] = useState<PinMode | null>(null);
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [busy, setBusy] = useState(false);
  if (mode !== prev) {
    setPrev(mode);
    setCurrent('');
    setPin('');
    setPin2('');
  }
  if (!mode) return null;

  const checkCurrent = async (): Promise<boolean> => {
    if (!settings.pinHash) return true;
    if ((settings.pinLockUntil ?? 0) > Date.now()) {
      toastError(t('more.pinLocked'));
      return false;
    }
    const res = await verifyPin(current, settings);
    if (res.ok) {
      if (settings.pinFails) await updateSettings(settings, { pinFails: 0, pinLockUntil: 0 });
      return true;
    }
    const fails = (settings.pinFails ?? 0) + 1;
    const wait = lockoutMsFor(fails);
    await updateSettings(settings, { pinFails: fails, pinLockUntil: wait ? Date.now() + wait : 0 });
    toastError(t('more.pinWrong'));
    return false;
  };

  const save = async () => {
    if (busy) return;
    if (mode !== 'remove') {
      if (!isValidPin(pin)) {
        toastError(t('more.pinRule'));
        return;
      }
      if (pin !== pin2) {
        toastError(t('more.pinMismatch'));
        return;
      }
    }
    setBusy(true);
    try {
      if (settings.pinHash && !(await checkCurrent())) return;
      if (mode === 'remove') {
        if (!(await updateSettings(settings, { pinHash: null, pinSalt: undefined, pinFails: 0, pinLockUntil: 0 }))) return;
        toast(t('more.pinRemoved'), { kind: 'success' });
      } else {
        const rec = await createPinHash(pin);
        clearFinancialPreview();
        if (!(await updateSettings(settings, { ...rec, pinFails: 0, pinLockUntil: 0 }))) return;
        toast(mode === 'change' ? t('more.pinChanged') : t('more.pinOn'), { kind: 'success' });
      }
      onClose();
    } catch (err) {
      console.warn('[HisabFlow] pin failed', err);
      toastError(t('more.pinFailed'));
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'set' ? t('more.pinSetTitle') : mode === 'change' ? t('more.pinChangeTitle') : t('more.pinRemoveTitle');
  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      footer={
        <Btn className="w-full" variant={mode === 'remove' ? 'danger' : 'primary'} disabled={busy} onClick={save}>
          {mode === 'remove' ? t('more.pinRemoveBtn') : t('more.pinSaveBtn')}
        </Btn>
      }
    >
      <div className="space-y-4 pt-1">
        {mode === 'set' && <PinGuide settings={settings} />}
        {mode !== 'set' && <PinInput value={current} onChange={setCurrent} label={t('more.pinCurrent')} autoFocus />}
        {mode !== 'remove' && (
          <>
            <PinInput value={pin} onChange={setPin} label={t('more.pinNew')} autoFocus={mode === 'set'} />
            <PinInput value={pin2} onChange={setPin2} label={t('more.pinConfirm')} />
            <p className={`${smallCls} ${mutedCls}`}>{t('more.pinRule')}</p>
          </>
        )}
      </div>
    </Sheet>
  );
}
