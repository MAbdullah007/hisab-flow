'use client';

import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { Sheet } from './Sheet';

type Option = { value: string; label: string };
type TriggerProps = {
  label: string;
  current: ReactNode;
  className?: string;
  children: (close: () => void) => ReactNode;
};

// Portal keeps pickers out of scrolling, transformed or content-visibility rows.
export function PickerTrigger({label,current,className,children}:TriggerProps) {
  const [open,setOpen] = useState(false);
  return <>
    <button type="button" aria-haspopup="dialog" aria-expanded={open}
      onClick={()=>setOpen(true)}
      className={'inline-flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-start text-sm font-medium dark:bg-slate-900 ' +
        (className ?? 'w-full border-slate-200 dark:border-slate-700')}>
      <span className="sr-only">{label} </span>
      <span className="flex min-w-0 flex-1 items-center gap-2 [overflow-wrap:anywhere]">{current}</span>
      <ChevronDown aria-hidden size={16} className="shrink-0 text-slate-500" />
    </button>
    {open && createPortal(<div className="relative z-[85]" onClick={e=>e.stopPropagation()}>
      {children(()=>setOpen(false))}
    </div>,document.body)}
  </>;
}

type Props = {label:string; value:string; options: readonly Option[]; onChange:(value:string)=>void; className?:string; calendar?:boolean};

export function ChoiceField(props:Props) {
  const {label, value, options, className} = props;
  const selected = options.find(o=>o.value===value);
  return <PickerTrigger label={label} current={selected?.label ?? label} className={className}>
    {close=><Choices {...props} close={close}/>}
  </PickerTrigger>;
}

function Choices({label,value,options,onChange,calendar,close}:Props & {close:()=>void}) {
  const t = useT();
  const [query,setQuery] = useState('');
  const rows = query.trim() ? options.filter(o=>o.label.toLowerCase().includes(query.trim().toLowerCase())) : options;
  return <Sheet open onClose={close} title={label}>
    {options.length>10 && !calendar && <div className="relative mb-3">
      <Search className="absolute start-3 top-3 text-slate-500" size={18}/>
      <input type="search" aria-label={t('common.search')} placeholder={t('common.search')} value={query} onChange={e=>setQuery(e.target.value)}
        className="min-h-11 w-full rounded-xl bg-slate-100 ps-10 pe-3 text-base focus:ring-2 focus:ring-inset focus:ring-emerald-500 dark:bg-slate-800"/>
    </div>}
    <div className={calendar?'grid grid-cols-5 gap-1.5':'space-y-1'}>
      {!rows.length && <p role="status" className="py-4 text-center text-sm">{t('more.helpNoResult')}</p>}
      {rows.map(o=><button key={o.value} type="button" aria-pressed={o.value===value} aria-label={o.label}
        className={'flex w-full min-h-11 items-center rounded-xl py-2 text-start text-sm font-medium aria-pressed:bg-emerald-700 aria-pressed:text-white ' +
          (calendar?'justify-center bg-slate-100 tabular-nums dark:bg-slate-800 dark:aria-pressed:bg-emerald-700':'justify-between gap-2 px-3 [overflow-wrap:anywhere]')}
        onClick={()=>{close();onChange(o.value);}}>
        {calendar?o.value:o.label}
        {!calendar && o.value===value && <Check size={18} className="shrink-0"/>}
      </button>)}
    </div>
  </Sheet>;
}
