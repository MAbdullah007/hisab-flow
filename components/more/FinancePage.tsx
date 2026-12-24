'use client';

import { Target, CalendarDays, Repeat2, Plus } from 'lucide-react';
import { DateField } from '@/components/ui/DateField';
import { useMemo, useState } from 'react';
import type { AppData } from '@/lib/app-data';
import { displayDate, localDate, localMonth } from '@/lib/date';
import { useT } from '@/lib/i18n';
import { confirmSheet } from '@/lib/ui/confirm';
import { toastError } from '@/lib/ui/toast';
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
  const planIcons = {goals: Target, events: CalendarDays, subscriptions: Repeat2};
  const Icon = planIcons[kind];
  const addLabel = t('more.create_'+kind);
  const newPlan = () => setDraft({id:crypto.randomUUID(), name:'',kind,amount:0,saved:0,start:today,end:today,yearly:false});
  const addButton = <button className={primary+' flex items-center justify-center gap-2 px-2'}
    onClick={newPlan}><Plus size={18}/>{addLabel}</button>;
  return <div className="space-y-4 pb-6">
    <PageHeader title={t('more.planning')} subtitle={t('more.planHint')} onBack={onBack} />
    {!draft && <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 dark:bg-slate-800 p-1">
      {modes.map(k=>{
        const ModeIcon = planIcons[k];
        return <button key={k} disabled={busy} aria-pressed={kind===k}
          className="min-w-0 flex flex-col items-center justify-center gap-1.5 rounded-xl px-0.5 py-3 text-[12px] min-[390px]:text-[13px] font-semibold leading-tight aria-pressed:bg-emerald-700 aria-pressed:text-white"
          onClick={()=>setKind(k)}><ModeIcon size={19}/><span className="max-w-full [overflow-wrap:anywhere]">{t('more.tab_'+k)}</span></button>;
      })}
    </div>}
    {!draft && !grouped.length && <Card className="px-4 py-5 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Icon size={25}/></span>
      <h2 className="mt-3 text-lg font-bold">{t('more.'+kind)}</h2>
      <p className={'mx-auto mb-4 mt-1 max-w-sm text-sm leading-6 '+mutedCls}>{t('more.guide_'+kind)}</p>
      {addButton}
    </Card>}
    {kind === 'events' && (draft || grouped.length>0) && <p className={smallCls+' '+mutedCls}>{t('more.tagHint')}</p>}
    {kind === 'subscriptions' && !draft && grouped.length>0 && <Card className="grid grid-cols-2 gap-2 p-3 text-sm">
      <div>{t('more.monthCost')}<b className="block break-words" dir="ltr">{m(annual/12)}</b></div>
      <div>{t('more.yearCost')}<b className="block break-words" dir="ltr">{m(annual)}</b></div>
    </Card>}
    {draft && <h2 className="font-semibold">{plans.some(p=>p.id===draft.id)?t('common.edit')+' · '+t('more.'+kind):addLabel}</h2>}
    {draft ? <form className="space-y-3" onSubmit={e=>{
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const next = {...draft, name:String(form.get('name')).trim(),amount:Number(form.get('amount')),
        saved:Number(form.get('saved')),start:String(form.get('start')||today),end:String(form.get('end')||today),
        yearly:form.has('yearly')};
      if (!next.name || (kind === 'events' && (next.start > next.end ||
        plans.some(p=>p.id!==next.id && p.kind==='events' && p.name.toLowerCase()===next.name.toLowerCase())))) {
        toastError(t('more.invalidPlan'));return;
      }
      void write([next,...plans.filter(p=>p.id!==next.id)]);
    }}>
      <label className="block">{t('more.name')}<input className={inputCls} name="name" required maxLength={60} pattern={kind==='events'?'[^#\\s]+':undefined} defaultValue={draft.name}/></label>
      <label className="block">{t(kind==='goals'?'more.goalAmount':kind==='events'?'more.eventCap':'more.amount')}
        <input className={inputCls} type="number" step=".01" min=".01" required name="amount" defaultValue={draft.amount||''}/></label>
      {kind==='goals' && <label className="block">{t('more.setAside')}<input name="saved" type="number" min="0" step=".01" className={inputCls} defaultValue={draft.saved}/></label>}
      {kind==='events' && <div className="grid gap-2 min-[400px]:grid-cols-2">
        <label>{t('more.startDay')}<DateField  name="start" required className={inputCls} defaultValue={draft.start}/></label>
        <label>{t('more.endDay')}<DateField  name="end" required className={inputCls} defaultValue={draft.end}/></label>
      </div>}
      {kind==='subscriptions' && <label className="flex gap-2"><input type="checkbox" name="yearly" defaultChecked={draft.yearly}/>{t('more.billedYearly')}</label>}
      <button disabled={busy} className={primary}>{t('common.save')}</button>
      <button type="button" className={btn} onClick={()=>setDraft(null)}>{t('common.cancel')}</button>
    </form> : <>
      {grouped.length>0 && addButton}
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
            <button disabled={busy} className={btn+' text-rose-600'} onClick={async()=>{
              if(await confirmSheet({title:t('common.delete')+' '+p.name+'?',tone:'danger',confirmLabel:t('common.delete')})) void write(plans.filter(x=>x.id!==p.id));
            }}>{t('common.delete')}</button>
          </div>
        </Card>;
      })}
    </>}
    {!draft && <details className="rounded-2xl border border-slate-200 dark:border-slate-700 px-4 text-sm">
      <summary className="cursor-pointer py-4 font-semibold">{t('more.netFlow')} · <bdi>{m(totals.income-totals.now)}</bdi></summary>
      <p className={mutedCls}>{displayDate(current)}</p>
      {[[t('common.income'),totals.income],[t('common.expense'),totals.now],[t('more.lastOut'),totals.prev]].map(([label,value]) =>
        <div key={label} className="flex flex-wrap justify-between gap-1 py-2"><span>{label}</span><b dir="ltr">{m(Number(value))}</b></div>)}
    </details>}
      </div>;
}