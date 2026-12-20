'use client';

import { DateField } from '@/components/ui/DateField';
import { useMemo, useState } from 'react';
import type { AppData } from '@/lib/app-data';
import { displayDate, localDate, localMonth } from '@/lib/date';
import { useT } from '@/lib/i18n';
import { Card, PageHeader, money, inputCls, mutedCls, smallCls, updateSettings } from './ui';

const modes = ['goals', 'events', 'subscriptions'] as const;
type Kind = typeof modes[number];
type Plan = { id: string; kind: Kind; name: string; amount: number; saved: number; start: string; end: string; yearly: boolean };
type Settings = AppData['settings'] & { financePlans?: Plan[] };

export function FinancePage({data,onBack}: {data: AppData; onBack: () => void}) {
  const t = useT();
  const s: Settings = data.settings;
  const plans = s.financePlans ?? [];
  const [kind, setKind] = useState<Kind>('goals');
  const [draft,setDraft] = useState<Plan | null>(null);
  const [busy,setBusy] = useState(false);
  const today = localDate();
  const current = localMonth();
  const m = (n:number) => money(s,n);
  const totals = useMemo(() => {
    const previous = localMonth(new Date(+current.slice(0,4), +current.slice(5)-2, 1));
    let now = 0, prev = 0, income = 0;
    for (const tx of data.transactions) {
      if (tx.date.startsWith(current)) {
        if (tx.type === 'expense') now += tx.amount;
        if (tx.type === 'income') income += tx.amount;
      } else if (tx.date.startsWith(previous) && tx.type === 'expense') prev += tx.amount;
    }
    return {now,prev,income};
  },[data.transactions,current]);
  const grouped = plans.filter(p => p.kind === kind);
  const annual = grouped.reduce((sum,p)=>sum+p.amount*(p.yearly?1:12),0);
  const eventTotals = useMemo(() => {
    const result = new Map<string, number>();
    if(kind !== 'events') return result;
    for (const p of s.financePlans ?? []) {
      if (p.kind !== 'events') continue;
      const tag = '#' + p.name.toLowerCase();
      let sum = 0;
      for (const tx of data.transactions) {
        if(tx.type === 'expense' && tx.date >= p.start && tx.date <= p.end &&
          tx.description?.toLowerCase().split(/\s+/).includes(tag)) sum += tx.amount;
      }
      result.set(p.id,sum);
    }
    return result;
  },[data.transactions,s.financePlans,kind]);

  async function write(next: Plan[]) {
    if (busy) return;
    setBusy(true);
    try {
      const patch: Partial<Settings> = { financePlans: next };
      if (await updateSettings(s,patch)) setDraft(null);
    } finally {setBusy(false);}
  }
  const btn = 'min-h-11 rounded-xl px-3 text-sm font-semibold bg-slate-100 dark:bg-slate-800';
  const primary = 'w-full min-h-12 bg-emerald-700 text-white font-semibold rounded-xl';
  return <div className="space-y-3 pb-6">
    <PageHeader title={t('more.planning')} subtitle={t('more.planHint')} onBack={onBack} />
    <Card className="space-y-2 p-4 text-sm">
      <div className="font-semibold">{displayDate(current)}</div>
      {[[t('common.income'),totals.income],[t('common.expense'),totals.now],[t('more.lastOut'),totals.prev],
        [t('more.netFlow'),totals.income-totals.now]].map(([label,value]) =>
        <div key={label} className="flex justify-between gap-2"><span>{label}</span><b dir="ltr">{m(Number(value))}</b></div>)}
    </Card>
    <div className="flex flex-wrap gap-1">
      {modes.map(k=><button key={k} disabled={busy} aria-pressed={kind===k}
        className={btn + ' flex-1 aria-pressed:bg-emerald-700 aria-pressed:text-white'}
        onClick={()=>{setKind(k);setDraft(null);}}>{t('more.'+k)}</button>)}
    </div>
    {kind === 'events' && <p className={smallCls+' '+mutedCls}>{t('more.tagHint')}</p>}
    {kind === 'subscriptions' && <div className="text-sm">{t('more.monthCost')} {m(annual/12)} · {t('more.yearCost')} {m(annual)}</div>}
    {draft ? <form className="space-y-3" onSubmit={e=>{
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const next = {...draft, name:String(form.get('name')).trim(),amount:Number(form.get('amount')),
        saved:Number(form.get('saved')),start:String(form.get('start')||today),end:String(form.get('end')||today),
        yearly:form.has('yearly')};
      if (!next.name || (kind === 'events' && (next.start > next.end ||
        plans.some(p=>p.id!==next.id && p.kind==='events' && p.name.toLowerCase()===next.name.toLowerCase())))) {
        window.alert(t('more.invalidPlan'));return;
      }
      void write([next,...plans.filter(p=>p.id!==next.id)]);
    }}>
      <label className="block">{t('more.name')}<input className={inputCls} name="name" required maxLength={60} pattern={kind==='events'?'[^#\\s]+':undefined} defaultValue={draft.name}/></label>
      <label className="block">{t(kind==='goals'?'more.goalAmount':kind==='events'?'more.eventCap':'more.amount')}
        <input className={inputCls} type="number" step=".01" min=".01" required name="amount" defaultValue={draft.amount||''}/></label>
      {kind==='goals' && <label className="block">{t('more.setAside')}<input name="saved" type="number" min="0" step=".01" className={inputCls} defaultValue={draft.saved}/></label>}
      {kind==='events' && <div className="grid grid-cols-2 gap-2">
        <label>{t('more.startDay')}<DateField  name="start" required className={inputCls} defaultValue={draft.start}/></label>
        <label>{t('more.endDay')}<DateField  name="end" required className={inputCls} defaultValue={draft.end}/></label>
      </div>}
      {kind==='subscriptions' && <label className="flex gap-2"><input type="checkbox" name="yearly" defaultChecked={draft.yearly}/>{t('more.billedYearly')}</label>}
      <button disabled={busy} className={primary}>{t('common.save')}</button>
      <button type="button" className={btn} onClick={()=>setDraft(null)}>{t('common.cancel')}</button>
    </form> : <>
      <button className={primary} onClick={()=>setDraft({id:crypto.randomUUID(),name:'',kind,amount:0,saved:0,start:today,end:today,yearly:false})}>+ {t('common.add')}</button>
      {grouped.map(p=>{
        const n = kind==='events' ? eventTotals.get(p.id)??0 : p.saved;
        return <Card key={p.id} className="space-y-2 p-4">
          <b className="break-all">{kind==='events'?'#':''}{p.name}</b>
          {kind==='events' && <div dir="ltr" className={smallCls}>{displayDate(p.start)} — {displayDate(p.end)}</div>}
          {kind==='subscriptions' ? <div>{m(p.amount)} · {t(p.yearly?'more.yearCost':'more.monthCost')}</div> :
            <><div dir="ltr">{m(n)} / {m(p.amount)}</div>
            {!s.hideBalances && <progress className="w-full accent-emerald-600" max={p.amount} value={n}/>}</>}
          <div className="flex justify-between">
            <button disabled={busy} className={btn} onClick={()=>setDraft(p)}>{t('common.edit')}</button>
            <button disabled={busy} className={btn+' text-rose-600'} onClick={()=>{
              if(window.confirm(t('common.delete')+' '+p.name+'?')) void write(plans.filter(x=>x.id!==p.id));
            }}>{t('common.delete')}</button>
          </div>
        </Card>;
      })}
    </>}
  </div>;
}