'use client';

import { CategoryPickerSheet, AccountPickerSheet } from '@/components/history/Pickers';
import { categoryLabel } from '@/lib/categories';
import { useLang } from '@/lib/i18n';
import { DynamicIcon } from '@/lib/icons';
import type { Category, Account } from '@/lib/types';
import { PickerTrigger } from './ChoiceField';

type Props = {
  categories: Category[];
  value: string;
  onChange: (value:string)=>void;
  label:string;
  className?:string;
  placeholder?:string;
  extras?: {label:string;value:string}[];
};

export function CategoryField({categories,value,onChange,label,className,placeholder,extras}:Props) {
  const lang = useLang();
  const selected = categories.find(c=>String(c.id)===value);
  const current = selected ? <>
    <span className="grid size-7 shrink-0 place-items-center rounded-lg" style={{backgroundColor:selected.color+'22',color:selected.color}}>
      <DynamicIcon name={selected.icon} className="size-4"/>
    </span>
    <span className="min-w-0">{categoryLabel(selected,categories,lang)}</span>
  </> : extras?.find(o=>o.value===value)?.label ?? placeholder ?? label;
  return <PickerTrigger label={label} current={current} className={className}>
    {close=><CategoryPickerSheet open title={label} onClose={close} categories={categories.filter(c=>!c.hidden)}
      types={Array.from(new Set(categories.map(c=>c.type)))} selectedId={selected?.id}
      onPick={c=>{if(c?.id!=null) onChange(String(c.id));close();}}
      extraActions={extras?.map(o=><button key={o.value} type="button" className="mb-2 block w-full min-h-11 rounded-xl border text-sm font-semibold [overflow-wrap:anywhere] dark:border-slate-700"
        onClick={()=>{onChange(o.value);close();}}>{o.label}</button>)}/>}
  </PickerTrigger>;
}

export function AccountField({accounts,value,onChange,label,className}: Omit<Props,'categories'|'extras'|'placeholder'> & {accounts:Account[]}) {
  const account = accounts.find(a=>String(a.id)===value);
  return <PickerTrigger label={label} current={account?.name ?? label} className={className}>
    {close=><AccountPickerSheet open title={label} onClose={close} accounts={accounts} selectedId={account?.id}
      onPick={a=>{if(a?.id!=null) onChange(String(a.id));close();}}/>}
  </PickerTrigger>;
}
