'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { activeBook, requestedBook, recoverBooks, switchBook } from '@/lib/books';
import { useLang } from '@/lib/i18n';
import { AppShell } from '@/components/shell/AppShell';

export default function HisabFlowApp() {
  const lang = useLang();
  const missing = useSyncExternalStore(() => () => {}, () => requestedBook != null && !activeBook, () => false);
  useEffect(() => {
    void recoverBooks().then(found => { if (found) location.reload(); }).catch(() => {});
  }, []);
  if (missing) return <main className="max-w-md mx-auto p-6">
    <h1 className="text-xl font-semibold">{lang === 'en' ? 'Cashbook not found on this device' : lang === 'ur' ? 'اس فون پر یہ کھاتہ نہیں ملا' : 'Is phone par yeh cashbook nahi mili'}</h1>
    <button className="mt-4 rounded-xl bg-emerald-700 p-3 text-white" onClick={() => switchBook('')}>{lang === 'en' ? 'Open main cashbook' : lang === 'ur' ? 'مرکزی کھاتہ کھولیں' : 'Main cashbook kholein'}</button>
  </main>;
  return <AppShell />;
}
