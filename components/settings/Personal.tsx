'use client';

import { restoreDeleted } from '@/components/history/tx-actions';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { displayDate } from '@/lib/date';
import { Calculator, Check, ChevronRight, LayoutGrid, Mic, Pencil, Plus, X } from 'lucide-react';
import { lockText } from '@/components/more/lock-text';
import { bookSuffix, books, activeBook, createBook, switchBook } from '@/lib/books';
import { db } from '@/lib/db';
import { useLang, useT } from '@/lib/i18n';
import type { AppData } from '@/lib/app-data';
import type { AppSettings } from '@/lib/types';
import { confirmSheet } from '@/lib/ui/confirm';
import { toastError } from '@/lib/ui/toast';
import { Card, Toggle, inputCls, updateSettings } from '@/components/more/ui';
import { Sheet } from '@/components/ui/Sheet';

const startModes = [
  ['amount', Calculator], ['category', LayoutGrid], ['note', Pencil], ['voice', Mic],
] as const;
const prefKey = 'hisabflow:entry-options' + bookSuffix;

function useHints() {
  const lang = useLang();
  const text = (en:string, roman:string, ur:string) => lang === 'ur' ? ur : lang === 'roman' ? roman : en;
  return {
    amount: text('Default · Type the amount first.', 'Aam tareeqa · Pehle raqam likhein.', 'عام طریقہ · پہلے رقم لکھیں۔'),
    category: text('Pick a category before the amount.', 'Raqam se pehle category chunein.', 'رقم سے پہلے کیٹیگری چنیں۔'),
    note: text('Type a note like “chai” first.', 'Pehle “chai” jaisa note likhein.', 'پہلے ”چائے“ جیسا نوٹ لکھیں۔'),
    voice: text('Speak instead of typing.', 'Likhne ke bajaye bolein.', 'لکھنے کی بجائے بولیں۔'),
    change: text('Change where + starts?', '+ ka pehla screen badlein?', '+ کی پہلی اسکرین بدلیں؟'),
    reset: text('Always open the amount keypad', 'Hamesha raqam ka keypad kholein', 'ہمیشہ رقم کا کی پیڈ کھولیں'),
    greeting: text('See your name on Home.', 'Home par apna naam dekhein.', 'ہوم پر اپنا نام دیکھیں۔'),
    compactHome: text('Fit more entries on screen.', 'Ek saath zyada entries dekhein.', 'ایک ساتھ زیادہ اندراج دیکھیں۔'),
    hideSmart: text('Keep Home focused on entries.', 'Home par hisaab ke liye jagah banayein.', 'ہوم پر حساب کے لیے جگہ بنائیں۔'),
    hideQuick: text('Remove repeat shortcuts from Home.', 'Home se dobara likhne ke shortcut hatayein.', 'ہوم سے دوبارہ لکھنے کے شارٹ کٹ ہٹائیں۔'),
    hideRings: text('Your limits stay in Budgets.', 'Limits Budget mein rahengi.', 'حدیں بجٹ میں رہیں گی۔'),
    daily: text('Only if you haven’t logged an expense today.', 'Sirf jab aaj ka koi kharcha na likha ho.', 'صرف جب آج کا کوئی خرچ نہ لکھا ہو۔'),
  };
}

function StartPreference({hints}:{hints:ReturnType<typeof useHints>}) {
  const t = useT();
  const [first, setFirst] = useState(() => {
    try {
      const current = JSON.parse(localStorage.getItem(prefKey) || '{}').first;
      return startModes.find(([id]) => id === current)?.[0] ?? 'amount';
    } catch { return 'amount'; }
  });
  async function choose(id:typeof first) {
    if (id === first) return;
    if (id !== 'amount' && !await confirmSheet({
      title:hints.change,
      message:t('add.first_' + id) + ' — ' + hints[id],
      confirmLabel:t('common.save'),
      cancelLabel:t('common.cancel'),
    })) return;
    try {
      const prefs = JSON.parse(localStorage.getItem(prefKey) || '{}');
      localStorage.setItem(prefKey, JSON.stringify({ ...prefs, first:id }));
      setFirst(id);
    } catch { toastError(t('common.saveFailed')); }
  }
  return <fieldset id="hf-set-customize" className="scroll-mt-4 py-3">
    <legend className="pt-3 font-medium">{t('add.firstField')}</legend>
    <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2">
      {startModes.map(([id,Icon]) => <label key={id}
        className="flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-2 py-2 text-sm has-checked:border-emerald-600 has-checked:bg-emerald-50 dark:border-slate-700 dark:has-checked:bg-emerald-950">
        <Icon size={17} className="shrink-0" aria-hidden="true"/>
        <span className="min-w-0 flex-1 font-medium">{t('add.first_' + id)}
          <span className="block text-xs font-normal leading-5 text-slate-600 dark:text-slate-300">{hints[id]}</span>
        </span>
        <input type="radio" name="entryStart" value={id} checked={first === id} className="size-4 shrink-0 accent-emerald-600"
          onChange={() => void choose(id)} />
      </label>)}
    </div>
    {first !== 'amount' && <button type="button" className="mt-1 min-h-11 text-sm font-semibold text-emerald-700 dark:text-emerald-300" onClick={()=>void choose('amount')}>{hints.reset}</button>}
  </fieldset>;
}

export function Personal({data}:{data:AppData}) {
  const s = data.settings;
  const hints = useHints();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [limit,setLimit] = useState(50);
  const [busy,setBusy] = useState(false);
  const count = useLiveQuery(() => open ? db.trash.count() : 0,[open]);
  const rows = useLiveQuery(() => open ? db.trash.orderBy('deletedAt').reverse().limit(limit).toArray() : [],[open,limit]);
  const patch = (p:Partial<AppSettings>) => void updateSettings(s,p);
  async function photo(file:File) {
    try {
      const bitmap = await createImageBitmap(file);
      const side = Math.min(bitmap.width,bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 144;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error();
      ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,144,144);
      bitmap.close();
      patch({avatar:canvas.toDataURL('image/jpeg',0.8)});
    } catch { toastError(t('common.saveFailed')); }
  }
  async function recover(id?:number) {
    if (busy) return;
    setBusy(true);
    try {
      const ids = id == null ? await db.trash.toCollection().primaryKeys() : [id];
      if (id == null && !await confirmSheet({title:t('home.recoverTx') + ' · ' + t('home.nEntries',{n:ids.length}) + '?'})) return;
      if (await restoreDeleted(ids)) toastError(t('home.missingLink'));
    } catch { toastError(t('common.saveFailed')); }
    finally { setBusy(false); }
  }
  return <Card className="my-3 divide-y divide-slate-100 px-4 dark:divide-slate-800">
    <details id="hf-set-books" className="scroll-mt-4 py-3">
      <summary className="cursor-pointer font-medium">{t('home.books')} · {activeBook?.name || t('home.bookMain')}</summary>
      <p className="py-2 text-sm">{t('home.bookHelp')}</p>
      {[{id:'',name:t('home.bookMain')},...books()].map(b=><button key={b.id} disabled={b.id===(activeBook?.id ?? '')}
        className="block min-h-11 w-full truncate text-start disabled:text-emerald-600" onClick={()=>switchBook(b.id)}>{b.name} {b.id===(activeBook?.id ?? '')?<Check aria-hidden className="inline h-4 w-4" strokeWidth={2} />:<ChevronRight aria-hidden className="inline h-4 w-4 rtl:-scale-x-100" strokeWidth={1.75} />}</button>)}
      <form className="flex gap-2" onSubmit={e=>{e.preventDefault();try{createBook(String(new FormData(e.currentTarget).get('name') || ''));}catch{toastError(t('common.saveFailed'));}}}>
        <input name="name" required maxLength={40} placeholder={t('home.newBook')} className={inputCls+' min-w-0 flex-1'} />
        <button className="size-11 rounded-xl bg-emerald-700 text-white" aria-label={t('home.newBook')}><Plus className="mx-auto h-5 w-5" strokeWidth={2} /></button>
      </form>
    </details>
    <div className="flex items-center gap-3">
      <label className="flex min-h-12 flex-1 items-center text-sm font-medium text-emerald-600">
        {t('home.avatar')} <Plus aria-hidden className="ms-1 h-4 w-4" strokeWidth={2} />
        <input type="file" accept="image/*" className="sr-only" onChange={e => { const f=e.target.files?.[0]; if(f) void photo(f); e.target.value=''; }} />
      </label>
      {s.avatar && <button className="size-11" aria-label={t('common.delete')} onClick={async()=>{if(await confirmSheet({title:t('common.delete')+'?',tone:'danger'}))patch({avatar:''});}}><X className="mx-auto h-5 w-5" strokeWidth={1.75} /></button>}
    </div>
    <StartPreference hints={hints} />
    {(['greeting','compactHome','hideSmart','hideQuick','hideRings'] as const).map(k =>
      <Toggle key={k} description={hints[k]} label={t('home.'+k)} checked={!!s[k]} onChange={v=>patch({[k]:v})} />)}
    <div id="hf-set-daily" className="scroll-mt-4">
    <Toggle description={hints.daily} label={t('home.dailyCheck')} checked={!!s.dailyCheck} onChange={v=>patch({dailyCheck:v?'20:00':''})}/>
    {s.dailyCheck && <input aria-label={t('home.dailyCheck')} type="time" value={s.dailyCheck} onChange={e=>patch({dailyCheck:e.target.value})} className={inputCls}/>}
    </div>
    <button id="hf-set-trash" className="min-h-12 w-full scroll-mt-4 text-start font-medium" onClick={()=>setOpen(true)}>{t('home.binTitle')} <ChevronRight aria-hidden className="inline h-4 w-4 rtl:-scale-x-100" strokeWidth={1.75} /></button>
    {open && <Sheet open size="screen" title={t('home.binTitle')} onClose={()=>setOpen(false)}>
      <p className="py-3 text-sm">{t('home.binInfo')}</p>
      {rows && rows.length === 0 && <p role="status" className="py-6 text-center text-sm text-slate-500">{lockText('binEmpty')}</p>}
      {!!count && <button disabled={busy} className="min-h-12 text-emerald-700 dark:text-emerald-400" onClick={()=>void recover()}>{t('home.recoverTx')} · {t('home.nEntries',{n:count})}</button>}
      {rows?.map(r=><div className="flex items-center gap-2 py-2" key={r.id}><div className="min-w-0 flex-1 truncate">{r.tx.title}<br/>{displayDate(r.tx.date)}</div>
        <button className="min-h-11 text-emerald-600" disabled={busy} onClick={()=>void recover(r.id)}>{t('home.recoverTx')}</button></div>)}
      {(count ?? 0) > limit && <button className="min-h-12 w-full" onClick={()=>setLimit(l=>l+50)}>{t('home.loadMore')}</button>}
      {!!rows?.length && <button disabled={busy} className="min-h-12 text-rose-600" onClick={async()=>{if(await confirmSheet({title:t('home.emptyTrash'),tone:'danger'}))await db.trash.clear().catch(()=>toastError(t('common.deleteFailed')));}}>{t('home.emptyTrash')}</button>}
    </Sheet>}
  </Card>;
}
