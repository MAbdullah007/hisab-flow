'use client';

import { useState } from 'react';
import { useShell } from '@/components/shell/shell-context';
import type { MorePageId } from '@/components/shell/more-page';
import { useLang, useT } from '@/lib/i18n';

// The step survives leaving Help (Charts, Budgets, Backup...), so the tour picks up where it was.
const STEP_KEY = 'hisabflow:tour-step';
function savedStep() {
  try {
    const v = sessionStorage.getItem(STEP_KEY);
    const n = v == null ? -1 : Number(v);
    return Number.isInteger(n) ? n : -1;
  } catch { return -1; }
}

const copy = {
  en: {
    start: 'Take a quick tour', replay: 'Replay tour', skip: 'Skip', back: 'Back', next: 'Next', done: 'Done',
    steps: [
      ['Add an expense', 'Tap +, enter the amount and choose a category. Check the date before saving.'],
      ['Try voice entry', 'Hold + and say “chai 50”. Check the amount and category. Try the example without using your mic.'],
      ['See where money went', 'Open Charts and pick a month. Tap a category to see each expense.'],
      ['Set a monthly limit', 'Choose a budget for all expenses to see how much you can spend each day.'],
      ['Keep a backup', 'Your entries live on this device. Download a backup and keep it somewhere private outside this phone.'],
    ],
  },
  roman: {
    start: 'App chalana seekhein', replay: 'Dobara dekhein', skip: 'Chhorein', back: 'Peechhe', next: 'Aagay', done: 'Ho gaya',
    steps: [
      ['Kharcha likhein', '+ dabayein, raqam likhein aur category chunein. Save karne se pehle tareekh dekh lein.'],
      ['Bol kar likhein', '+ daba kar “chai 50” bolein. Raqam aur category check karein. Neeche misaal bina mic ke dekh sakte hain.'],
      ['Paisa kahan gaya?', 'Charts mein mahina chunein. Category dabayein aur uske saare kharche dekhein.'],
      ['Mahine ki limit lagayein', 'Sab kharchon ki ek limit lagayein. Pata chalega ke roz kitna kharch kar sakte hain.'],
      ['Hisaab mehfooz rakhein', 'Hisaab isi phone par hai. Backup download karke phone se alag kisi mehfooz jagah rakhein.'],
    ],
  },
  ur: {
    start: 'ایپ چلانا سیکھیں', replay: 'دوبارہ دیکھیں', skip: 'چھوڑیں', back: 'پیچھے', next: 'آگے', done: 'مکمل',
    steps: [
      ['خرچ لکھیں', 'پلس دبائیں، رقم لکھیں اور کیٹیگری چنیں۔ محفوظ کرنے سے پہلے تاریخ دیکھ لیں۔'],
      ['بول کر لکھیں', 'پلس دبا کر “چائے پچاس” بولیں۔ رقم اور کیٹیگری دیکھیں۔ نیچے مثال بغیر مائیک کے دیکھ سکتے ہیں۔'],
      ['پیسہ کہاں گیا؟', 'چارٹس میں مہینہ چنیں۔ ہر خرچ دیکھنے کے لیے کیٹیگری دبائیں۔'],
      ['ماہانہ حد رکھیں', 'تمام خرچوں کی ایک حد رکھیں۔ معلوم ہوگا کہ روز کتنا خرچ کر سکتے ہیں۔'],
      ['حساب محفوظ رکھیں', 'حساب اسی فون پر ہے۔ بیک اپ ڈاؤن لوڈ کرکے فون سے الگ کسی محفوظ جگہ رکھیں۔'],
    ],
  },
};

export function QuickTour({ onOpen }: { onOpen?: (page: MorePageId) => void }) {
  const shell = useShell();
  const t = useT();
  const text = copy[useLang()];
  const total = text.steps.length;
  const [step, setStepState] = useState(() => Math.max(-1, Math.min(total, savedStep())));
  const setStep = (n: number) => {
    setStepState(n);
    try { sessionStorage.setItem(STEP_KEY, String(n)); } catch { /* private mode */ }
  };
  const more = (page: MorePageId) => () => (onOpen ? onOpen(page) : shell.openMore(page));
  const button = 'min-h-11 rounded-xl px-3 text-sm font-semibold';
  if (step < 0 || step === total) return (
    <button type="button" className={button + ' w-full bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'}
      onClick={() => setStep(0)}>{step < 0 ? text.start : text.replay}</button>
  );
  const actions = [
    () => shell.openAdd({ defaultType: 'expense' }),
    () => shell.openVoice({ initialText: 'chai 50' }),
    () => shell.goTab('stats'),
    more('budgets'),
    more('backup'),
  ];
  const labels = [t('common.add'), '“chai 50”', t('common.navStats'), t('more.budgetsTitle'), t('more.backupTitle')];
  return (
    <section className="rounded-2xl border border-emerald-200 p-3 dark:border-emerald-800">
      <div aria-live="polite" aria-atomic="true">
        <p dir="ltr" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{step + 1} / {total}</p>
        <h3 className="mt-1 font-bold">{text.steps[step][0]}</h3>
        <p className="mt-1 text-sm leading-6">{text.steps[step][1]}</p>
      </div>
      <button type="button" onClick={actions[step]} className={button + ' my-2 w-full bg-slate-100 dark:bg-slate-800'}>{labels[step]}</button>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <button type="button" className={button} onClick={() => setStep(total)}>{text.skip}</button>
        {step > 0 && <button type="button" className={button} onClick={() => setStep(step-1)}>{text.back}</button>}
        <button type="button" className={button + ' bg-emerald-700 text-white'} onClick={() => setStep(step+1)}>
          {step + 1 === total ? text.done : text.next}
        </button>
      </div>
    </section>
  );
}
