'use client';

import { DateField } from '@/components/ui/DateField';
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

  async function scan(file:File) {
    if (!Detector) return;
    setBusy(true);
    setFailed(false);
    setText('');
    setAmount('');
    let image:ImageBitmap | undefined;
    try {
      if(file.size>12*1024*1024 || !file.type.startsWith('image/')) throw Error();
      image = await createImageBitmap(file);
      const lines = await new Detector().detect(image);
      const result = lines.map(l=>l.rawValue).join('\n').trim();
      if(!result) throw Error();
      setText(result.slice(0,12000));
    } catch {
      setFailed(true);
    } finally {
      image?.close();
      setBusy(false);
    }
  }

  const button = 'rounded-xl px-3 min-h-11 text-sm font-semibold bg-slate-100 dark:bg-slate-800';
  return <div className="space-y-4 pb-5">
    <PageHeader title={t('more.scanTitle')} subtitle={t('more.scanHint')} onBack={onBack}/>
    {Detector && <label className="block text-sm">{t('more.pickReceipt')}
      <input type="file" accept="image/*" disabled={busy} className="block my-2 w-full" onChange={e=>{
        const file=e.target.files?.[0]; e.target.value=''; if(file) void scan(file);
      }}/>
    </label>}
    {busy && <progress className="w-full"/>}
    {(!Detector || failed) && <p role="status" className={'text-sm '+mutedCls}>{t('more.pasteInstead')}</p>}
    <label className="block text-sm">{t('more.bankText')}
      <textarea value={text} disabled={busy} maxLength={12000} spellCheck={false} autoComplete="off"
        onChange={e=>{setText(e.target.value);setAmount('');}}
        className={inputCls+' min-h-28 py-2'}/>
    </label>
    <div className="flex flex-wrap gap-2">
      {suggestions.map(n=><button className={button+' aria-pressed:bg-emerald-700 aria-pressed:text-white'} dir="ltr"
        key={n} aria-pressed={Number(amount)===n} onClick={()=>setAmount(String(n))}>{n.toLocaleString('en-PK')}</button>)}
    </div>
    <form className="space-y-3" onSubmit={e=>{
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      shell.openAdd({defaultDate:String(fields.get('date')), prefill:{
        title:'', note:String(fields.get('note')||'').trim(), type:income?'income':'expense', amount:Number(amount)
      }});
      setText(''); setAmount(''); setIncome(false); e.currentTarget.reset();
    }}>
      <div className="flex gap-2">{[false,true].map(value=><button key={String(value)} type="button" aria-pressed={income===value}
        className={button+' flex-1 aria-pressed:bg-emerald-700 aria-pressed:text-white'}
        onClick={()=>setIncome(value)}>{t(value?'common.income':'common.expense')}</button>)}</div>
      <label className="block">{t('more.amount')}<input value={amount} onChange={e=>setAmount(e.target.value)}
        type="number" step=".01" min=".01" max="999999999999.99" required inputMode="decimal" className={inputCls}/></label>
      <label className="block">{t('more.date')}<DateField name="date"  required defaultValue={localDate()} className={inputCls}/></label>
      <label className="block">{t('more.noteOptional')}<input name="note" maxLength={500} className={inputCls}/></label>
      <button disabled={busy||!(Number(amount)>0)} className="min-h-12 w-full rounded-xl bg-emerald-700 text-white disabled:opacity-50">{t('more.reviewDraft')}</button>
    </form>
  </div>;
}