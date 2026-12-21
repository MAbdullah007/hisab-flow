'use client';

import { DateField } from '@/components/ui/DateField';
import { ArrowRight, ImagePlus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useShell } from '@/components/shell/shell-context';
import { useT } from '@/lib/i18n';
import { localDate } from '@/lib/date';
import { PageHeader, inputCls, mutedCls } from './ui';

type Reader = new () => { detect(source: ImageBitmap): Promise<{rawValue:string}[]> };

// Ignore unlabelled digit strings, which often identify accounts or reference numbers.
export function suggestedAmounts(text:string): number[] {
  const values = new Set<number>();
  const pattern = /(?:\b(?:grand\s+total|total|amount(?:\s+paid)?|paid|debited|credited|pkr|rs\.?|rupees)\b|₨)\s*(?:[.:=-]\s*)?(?:rs\.?|pkr|₨)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?![\d.,]\d|\d)/gi;
  for (const match of text.matchAll(pattern)) {
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(match[1].replace(/,$/, ''))) continue;
    const n = Number(match[1].replaceAll(',',''));
    if(n>0 && n<1e12) values.add(n);
    if(values.size>=12) break;
  }
  return [...values];
}

export function ScanPage({onBack}:{onBack:()=>void}) {
  const t = useT();
  const shell = useShell();
  const Detector = typeof window === 'undefined' ? undefined : (window as Window & { TextDetector?: Reader }).TextDetector;
  const [text,setText] = useState('');
  const [amount,setAmount] = useState('');
  const [busy,setBusy] = useState(false);
  const [failed,setFailed] = useState(false);
  const [income,setIncome] = useState(false);
  const suggestions = suggestedAmounts(text);

  function readText(value:string) {
    setText(value);
    setIncome(/\b(credited|received)\b/i.test(value) && !/\b(debited|paid|sent|reversed|failed|not)\b/i.test(value));
  }
  async function scan(file:File) {
    if (!Detector) return;
    setBusy(true);
    setFailed(false);
    setText('');
    setIncome(false);
    setAmount('');
    let image:ImageBitmap | undefined;
    try {
      if(file.size>12*1024*1024 || !file.type.startsWith('image/')) throw Error();
      image = await createImageBitmap(file);
      const lines = await new Detector().detect(image);
      const result = lines.map(l=>l.rawValue).join('\n').trim();
      if(!result) throw Error();
      readText(result.slice(0,12000));
    } catch {
      setFailed(true);
    } finally {
      image?.close();
      setBusy(false);
    }
  }

  const button = 'rounded-xl px-3 min-h-11 text-sm font-semibold bg-slate-100 dark:bg-slate-800';
  const step = (n: number, title: string) => (
    <h2 className="flex items-center gap-2 font-semibold">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{n}</span>
      {title}
    </h2>
  );
  const section = 'space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900';
  return <div className="space-y-3 pb-5">
    <PageHeader title={t('more.scanTitle')} onBack={onBack}/>
    <p className="text-sm leading-5">{t('more.scanPurpose')}</p>
    <section className={section}>
      {step(1, t('more.bankText'))}
      <p className={'flex gap-2 text-sm '+mutedCls}>
        <ShieldCheck size={17} className="mt-0.5 shrink-0 text-emerald-600"/>
        {t('more.scanPrivacy')}
      </p>
      {Detector && <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-emerald-500 px-3 text-sm font-medium focus-within:ring-2">
        <ImagePlus size={18}/>{t('more.pickReceipt')}
        <input type="file" accept="image/*" disabled={busy} className="sr-only" onChange={e=>{
          const file=e.target.files?.[0]; e.target.value=''; if(file) void scan(file);
        }}/>
      </label>}
      {busy && <progress className="w-full"/>}
      <textarea value={text} disabled={busy} maxLength={12000} spellCheck={false} autoComplete="off"
        aria-label={t('more.bankText')} placeholder={t('more.scanExample')}
        onChange={e=>{readText(e.target.value);setAmount('');}}
        className={inputCls+' min-h-24 py-2'}/>
      {(!Detector || failed) && !text && <p role="status" className={'text-xs leading-5 '+mutedCls}>{t('more.pasteInstead')}</p>}
    </section>
    <form className="space-y-3" onSubmit={e=>{
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      shell.openAdd({defaultDate:String(fields.get('date')), prefill:{
        title:'', note:String(fields.get('note')||'').trim(), type:income?'income':'expense', amount:Number(amount)
      }});
      setText(''); setAmount(''); setIncome(false); e.currentTarget.reset();
    }}>
      <section className={section}>
        {step(2,t('more.scanAmount'))}
        <p role="status" className={'text-sm '+mutedCls}>
          {t(suggestions.length ? 'more.scanChoose' : text.trim() ? 'more.scanMissing' : 'more.scanManual')}
        </p>
        {suggestions.length > 0 && <div className="flex flex-wrap gap-2">
          {suggestions.map(n=><button type="button" className={button+' aria-pressed:bg-emerald-700 aria-pressed:text-white'} dir="ltr"
            key={n} aria-pressed={Number(amount)===n} onClick={()=>setAmount(String(n))}>{n.toLocaleString('en-PK')}</button>)}
        </div>}
        <label className="block text-sm font-medium">{t('more.amount')}
          <input value={amount} onChange={e=>setAmount(e.target.value)}
            type="number" step=".01" min=".01" max="999999999999.99" required inputMode="decimal" placeholder="0.00" dir="ltr" className={inputCls}/>
        </label>
      </section>
      <section className={section}>
      {step(3,t('more.scanDetails'))}
      <div className="flex gap-2">{[false,true].map(value=><button key={String(value)} type="button" aria-pressed={income===value}
        className={button+' flex-1 aria-pressed:bg-emerald-700 aria-pressed:text-white'}
        onClick={()=>setIncome(value)}>{t(value?'common.income':'common.expense')}</button>)}</div>
      <label className="block">{t('more.date')}<DateField name="date"  required defaultValue={localDate()} className={inputCls}/></label>
      <label className="block">{t('more.noteOptional')}<input name="note" maxLength={500} className={inputCls}/></label>
      <p className={'text-sm '+mutedCls}>{t('more.scanReview')}</p>
      <button disabled={busy||!(Number(amount)>0)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 font-semibold text-white disabled:opacity-50">{t('more.reviewDraft')}<ArrowRight size={18} className="rtl:rotate-180"/></button>
      </section>
    </form>
  </div>;
}