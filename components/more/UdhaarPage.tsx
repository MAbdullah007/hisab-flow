'use client';

import { DateField } from '@/components/ui/DateField';
import React, { useMemo, useState } from 'react';
import { useBackHandler } from '@/lib/ui/use-back';
import { ArrowDownLeft, ArrowUpRight, BellRing, Check, HandCoins, Plus, Search } from 'lucide-react';
import type { AppData } from '@/lib/app-data';
import { db } from '@/lib/db';
import { localDate } from '@/lib/date';
import { useLang, useT } from '@/lib/i18n';
import type { DebtRecord } from '@/lib/types';
import { Sheet } from '@/components/ui/Sheet';
import { deleteDebtWithUndo } from '@/lib/ui/delete-actions';
import { toast, toastError, tryWrite } from '@/lib/ui/toast';
import { settleUdhaar } from './actions';
import { textSheet } from '@/lib/ui/confirm';
import {
  AmountInput,
  Btn,
  Card,
  EmptyState,
  Field,
  Money,
  PageHeader,
  Segmented,
  SectionTitle,
  dayLabel,
  inputCls,
  money,
  mutedCls,
  parseAmount,
  smallCls,
} from './ui';

export interface Person {
  key: string;
  name: string;
  records: DebtRecord[];
  lena: number; // they owe me (open lent)
  dena: number; // I owe them (open borrowed)
  net: number; // lena - dena
  lastDate: string;
}

const keyOf = (n: string) => n.trim().toLowerCase();

export function groupPeople(debts: DebtRecord[]): Person[] {
  const map = new Map<string, Person>();
  for (const d of debts) {
    const k = keyOf(d.personName);
    if (!k) continue;
    let p = map.get(k);
    if (!p) {
      p = { key: k, name: d.personName.trim(), records: [], lena: 0, dena: 0, net: 0, lastDate: d.date };
      map.set(k, p);
    }
    p.records.push(d);
    const open = d.settled ? 0 : Math.max(0, d.amount - d.paidAmount);
    if (d.type === 'lent') p.lena += open;
    else p.dena += open;
    if (d.date > p.lastDate) p.lastDate = d.date;
  }
  const out = [...map.values()];
  for (const p of out) p.net = p.lena - p.dena;
  return out.sort((a, b) => Math.abs(b.net) - Math.abs(a.net) || (a.lastDate < b.lastDate ? 1 : -1));
}

export function udhaarTotals(debts: DebtRecord[]) {
  let lena = 0;
  let dena = 0;
  for (const d of debts) {
    if (d.settled) continue;
    const open = Math.max(0, d.amount - d.paidAmount);
    if (d.type === 'lent') lena += open;
    else dena += open;
  }
  return { lena, dena };
}

export function UdhaarPage({ data, onBack }: { data: AppData; onBack: () => void }) {
  const t = useT();
  const addLabel = useLang() === 'en' ? 'Add udhaar' : t('more.newUdhaar');
  const s = data.settings;
  const people = useMemo(() => groupPeople(data.debts), [data.debts]);
  const totals = udhaarTotals(data.debts);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ person?: string; type?: 'lent' | 'borrowed' } | null>(null);
  const [q, setQ] = useState('');
  const [showSettled, setShowSettled] = useState(false);

  const person = openKey ? people.find((p) => p.key === openKey) : undefined;
  // Phone back button: person ledger -> Udhaar list.
  useBackHandler(!!person, () => setOpenKey(null));
  if (openKey && person) {
    return <PersonLedger data={data} person={person} onBack={() => setOpenKey(null)} onAdd={(type) => setAdding({ person: person.name, type })} adding={adding} setAdding={setAdding} />;
  }

  const filtered = people.filter((p) => (showSettled || p.lena > 0 || p.dena > 0) && (!q || p.key.includes(keyOf(q))));
  const settledCount = people.filter((p) => p.lena === 0 && p.dena === 0).length;

  return (
    <div>
      <PageHeader
        title={t('more.udhaarTitle')}
        subtitle={t('more.udhaarSub')}
        onBack={onBack}
        action={
          <Btn variant="ghost" onClick={() => setAdding({})}>
            <Plus className="h-5 w-5" strokeWidth={1.75} /> {addLabel}
          </Btn>
        }
      />
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <div className={`${smallCls} ${mutedCls}`}>{t('more.lenaHain')}</div>
          <Money settings={s} value={totals.lena} className="text-xl font-bold text-emerald-700 dark:text-emerald-400" />
        </Card>
        <Card className="p-4">
          <div className={`${smallCls} ${mutedCls}`}>{t('more.denaHain')}</div>
          <Money settings={s} value={totals.dena} className="text-xl font-bold" />
        </Card>
      </div>

      {people.length === 0 ? (
        <div className="pt-4">
          <EmptyState
            icon={<HandCoins className="h-7 w-7" strokeWidth={1.75} />}
            title={t('more.udhaarEmptyTitle')}
            body={t('more.udhaarEmptyBody')}
            action={<Btn onClick={() => setAdding({})}>+ {addLabel}</Btn>}
          />
        </div>
      ) : (
        <>
          {people.length > 6 && (
            <div className="relative pt-4">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 mt-2 h-5 w-5 -translate-y-1/2 text-slate-500" strokeWidth={1.75} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('more.searchPerson')} aria-label={t('more.searchPerson')} className={`${inputCls} ps-11`} />
            </div>
          )}
          <SectionTitle
            action={
              settledCount > 0 ? (
                <button type="button" className="min-h-11 px-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400" onClick={() => setShowSettled((v) => !v)}>
                  {showSettled ? t('more.hideSettled') : t('more.showSettled', { n: settledCount })}
                </button>
              ) : undefined
            }
          >
            {t('more.people')}
          </SectionTitle>
          <Card className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 && <p className={`px-4 py-5 text-center ${smallCls} ${mutedCls}`}>{t('more.allSettled')}</p>}
            {filtered.map((p) => (
              <button key={p.key} type="button" onClick={() => setOpenKey(p.key)} className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <Avatar name={p.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className={`block ${smallCls} ${mutedCls}`}>{p.records.length === 1 ? t('more.entryOne') : t('more.entriesCount', { n: p.records.length })}</span>
                </span>
                <NetLabel data={data} net={p.net} />
              </button>
            ))}
          </Card>
        </>
      )}
      <UdhaarSheet data={data} adding={adding} onClose={() => setAdding(null)} people={people} />
    </div>
  );
}

function Avatar({ name }: { name: string }) {
  const ch = name.trim().charAt(0).toUpperCase() || '?';
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return (
    <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-base font-bold text-white" style={{ background: `hsl(${h} 45% 42%)` }}>
      {ch}
    </span>
  );
}

function NetLabel({ data, net }: { data: AppData; net: number }) {
  const t = useT();
  if (Math.abs(net) < 0.005) return <span className={`${smallCls} ${mutedCls}`}>{t('more.barabar')}</span>;
  return (
    <span className="text-end">
      <span className={`block ${smallCls} ${mutedCls}`}>{net > 0 ? t('more.lena') : t('more.dena')}</span>
      <Money settings={data.settings} value={Math.abs(net)} className={`font-semibold ${net > 0 ? 'text-emerald-700 dark:text-emerald-400' : ''}`} />
    </span>
  );
}

type Bubble = { id: string; side: 'out' | 'in'; amount: number; date: string; label: string; note?: string; record: DebtRecord; balance: number };

function PersonLedger({
  data,
  person,
  onBack,
  onAdd,
  adding,
  setAdding,
}: {
  data: AppData;
  person: Person;
  onBack: () => void;
  onAdd: (type: 'lent' | 'borrowed') => void;
  adding: { person?: string; type?: 'lent' | 'borrowed' } | null;
  setAdding: (v: { person?: string; type?: 'lent' | 'borrowed' } | null) => void;
}) {
  const t = useT();
  const lang = useLang();
  const s = data.settings;
  const [settleOpen, setSettleOpen] = useState(false);
  const [editRec, setEditRec] = useState<DebtRecord | null>(null);

  // Build chat bubbles. "out" (start side) = money that left me (diye, ya wapas diye); "in" (end side) = money I got.
  const bubbles = useMemo(() => {
    const ev: Omit<Bubble, 'balance'>[] = [];
    for (const r of person.records) {
      const lent = r.type === 'lent';
      ev.push({ id: `r${r.id}`, side: lent ? 'out' : 'in', amount: r.amount, date: r.date, label: lent ? t('more.youGave') : t('more.youTook'), note: r.note, record: r });
      const pays = r.payments ?? [];
      const listed = pays.reduce((a, p) => a + p.amount, 0);
      const older = Math.max(0, r.paidAmount - listed);
      if (older > 0.004)
        ev.push({ id: `o${r.id}`, side: lent ? 'in' : 'out', amount: older, date: r.date, label: lent ? t('more.gotBack') : t('more.paidBack'), record: r });
      pays.forEach((p, i) =>
        ev.push({ id: `p${r.id}-${i}`, side: lent ? 'in' : 'out', amount: p.amount, date: p.date, label: lent ? t('more.gotBack') : t('more.paidBack'), record: r })
      );
    }
    ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    let bal = 0; // + = lena
    return ev.map((e) => {
      const isRecord = e.id.startsWith('r');
      const lent = e.record.type === 'lent';
      if (isRecord) bal += lent ? e.amount : -e.amount;
      else bal += lent ? -e.amount : e.amount;
      return { ...e, balance: bal };
    });
  }, [person.records, t]);

  const remind = async () => {
    const amount = money(s, Math.abs(person.net), { noHide: true });
    const text = t('more.remindMsg', { name: person.name, amount });
    // in-app sheet instead of the old browser prompt box
    const phone = await textSheet({
      title: t('more.remind'),
      message: text,
      confirmLabel: 'WhatsApp',
      text: {
        label: lang === 'en' ? 'WhatsApp number with country code (optional)' : lang === 'ur' ? 'ملکی کوڈ سمیت واٹس ایپ نمبر (اختیاری)' : 'WhatsApp number mulki code ke saath (optional)',
        inputMode: 'tel', placeholder: '92 300 1234567', maxLength: 20,
      },
    });
    if (phone === null) return;
    const number = phone.replace(/[^0-9]/g,'');
    if (phone.trim() && !/^[1-9][0-9]{6,14}$/.test(number)) return toastError(t('more.whatsappFail'));
    const url = `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
    try {
      // After the number prompt the tap may have expired and the popup is blocked: open in this tab instead.
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      if (!w) location.href = url;
    } catch {
      toastError(t('more.whatsappFail'));
    }
  };

  return (
    <div className="flex flex-col">
      <PageHeader title={person.name} subtitle={t('more.ledgerSub')} onBack={onBack} />
      <Card className="flex items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          {Math.abs(person.net) < 0.005 ? (
            <div className="font-semibold">{t('more.barabarLong')}</div>
          ) : (
            <>
              <div className={`${smallCls} ${mutedCls}`}>{person.net > 0 ? t('more.theyOweYou', { name: person.name }) : t('more.youOweThem', { name: person.name })}</div>
              <Money settings={s} value={Math.abs(person.net)} className={`text-2xl font-bold ${person.net > 0 ? 'text-emerald-700 dark:text-emerald-400' : ''}`} />
            </>
          )}
        </div>
        {person.net > 0 && (
          <Btn variant="secondary" onClick={remind} aria-label={t('more.remindAria', { name: person.name })}>
            <BellRing className="h-5 w-5" strokeWidth={1.75} /> {t('more.remind')}
          </Btn>
        )}
      </Card>

      {/* main actions right under the balance, where the eye already is */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Btn variant="secondary" className="flex-col gap-1 whitespace-nowrap px-2 py-2 text-sm" onClick={() => onAdd('lent')}>
          <ArrowUpRight className="h-5 w-5 text-rose-600" strokeWidth={1.75} aria-hidden="true" />{t('more.gaveMore')}
        </Btn>
        <Btn variant="secondary" className="flex-col gap-1 whitespace-nowrap px-2 py-2 text-sm" onClick={() => onAdd('borrowed')}>
          <ArrowDownLeft className="h-5 w-5 text-emerald-600" strokeWidth={1.75} aria-hidden="true" />{t('more.tookMore')}
        </Btn>
        <Btn className="flex-col gap-1 whitespace-nowrap px-2 py-2 text-sm" disabled={person.lena === 0 && person.dena === 0} onClick={() => setSettleOpen(true)}>
          <HandCoins className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />{t('more.settle')}
        </Btn>
      </div>

      {/* chat thread */}
      <div className="flex-1 space-y-2 py-4" role="list" aria-label={t('more.ledgerSub')}>
        {bubbles.map((b) => (
          <div key={b.id} role="listitem" className={`flex ${b.side === 'out' ? 'justify-start' : 'justify-end'}`}>
            <button
              type="button"
              onClick={() => setEditRec(b.record)}
              className={`max-w-[78%] rounded-3xl px-4 py-2.5 text-start ${
                b.side === 'out'
                  ? 'rounded-ss-md bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-800'
                  : 'rounded-se-md bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-900'
              }`}
            >
              <span className={`block ${smallCls} ${mutedCls}`}>{b.label}</span>
              <Money settings={s} value={b.amount} className="block text-lg font-semibold" />
              {b.note && <span className="block text-sm text-slate-700 dark:text-slate-300">{b.note}</span>}
              <span className={`mt-0.5 block ${smallCls} ${mutedCls}`}>
                {dayLabel(b.date, lang)} · {Math.abs(b.balance) < 0.005 ? t('more.barabar') : `${b.balance > 0 ? t('more.lena') : t('more.dena')} ${money(s, Math.abs(b.balance))}`}
              </span>
            </button>
          </div>
        ))}
      </div>


      <SettleSheet data={data} person={person} open={settleOpen} onClose={() => setSettleOpen(false)} />
      <RecordSheet data={data} rec={editRec} onClose={() => setEditRec(null)} />
      <UdhaarSheet data={data} adding={adding} onClose={() => setAdding(null)} people={[person]} />
    </div>
  );
}

function DebtHint() {
  const lang = useLang();
  return <p className="text-sm font-medium">{lang === 'en' ? 'Only your udhaar record changes. Account balances and expenses stay the same.' : lang === 'ur' ? 'صرف ادھار درج ہوگا۔ بیلنس اور خرچ نہیں بدلیں گے۔' : 'Sirf udhaar likha jayega. Balance aur kharcha nahi badlenge.'}</p>;
}

function SettleSheet({ data, person, open, onClose }: { data: AppData; person: Person; open: boolean; onClose: () => void }) {
  const t = useT();
  const [wasOpen, setWasOpen] = useState(false);
  const [dir, setDir] = useState<'lent' | 'borrowed'>('lent');
  const [amt, setAmt] = useState('');
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const d = person.lena >= person.dena ? 'lent' : 'borrowed';
      setDir(d);
      setAmt(String(d === 'lent' ? person.lena : person.dena));
    }
  }
  if (!open) return null;
  const max = dir === 'lent' ? person.lena : person.dena;
  const both = person.lena > 0 && person.dena > 0;

  const save = async (full: boolean) => {
    const n = full ? max : parseAmount(amt);
    if (!(n > 0)) {
      toastError(t('more.enterAmount'));
      return;
    }
    const pay = Math.min(n, max);
    const left = max - pay;
    const msg =
      left < 0.005
        ? t('more.settledFull', { name: person.name })
        : t('more.settledPart', { amount: money(data.settings, pay, { noHide: true }), left: money(data.settings, left, { noHide: true }) });
    const ok = await settleUdhaar(person.records, dir, pay, msg);
    if (ok) onClose();
    if (n > max + 0.004) toast(t('more.settleCapped', { amount: money(data.settings, max, { noHide: true }) }));
  };

  return (
    <Sheet
      open
      size="screen"
      onClose={onClose}
      title={t('more.settleTitle', { name: person.name })}
      footer={
        <div className="flex gap-2">
          <Btn variant="secondary" className="flex-1" onClick={() => save(true)}>
            {t('more.settleFull')}
          </Btn>
          <Btn className="flex-1" onClick={() => save(false)}>
            {t('more.settlePart')}
          </Btn>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        <DebtHint />
        {both && (
          <Segmented
            ariaLabel={t('more.settle')}
            value={dir}
            onChange={(v) => {
              setDir(v);
              setAmt(String(v === 'lent' ? person.lena : person.dena));
            }}
            options={[
              { value: 'lent', label: t('more.theyPaid') },
              { value: 'borrowed', label: t('more.iPaid') },
            ]}
          />
        )}
        <p className={`${smallCls} ${mutedCls}`}>
          {dir === 'lent' ? t('more.theyPaid') : t('more.iPaid')} · {t('more.openAmount')} <Money settings={data.settings} value={max} className="font-semibold" />
        </p>
        <Field label={t('more.howMuch')}>
          {/* no auto keyboard: the open amount is already filled in, and the keyboard would cover the sheet */}
          <AmountInput value={amt} onChange={setAmt} settings={data.settings} ariaLabel={t('more.howMuch')} />
        </Field>
      </div>
    </Sheet>
  );
}

function RecordSheet({ data, rec, onClose }: { data: AppData; rec: DebtRecord | null; onClose: () => void }) {
  const t = useT();
  const [prev, setPrev] = useState<DebtRecord | null>(null);
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  if (rec !== prev) {
    setPrev(rec);
    if (rec) {
      setAmt(String(rec.amount));
      setNote(rec.note || '');
      setDate(rec.date);
    }
  }
  if (!rec) return null;
  const save = async () => {
    const n = parseAmount(amt);
    if (!(n > 0) || rec.id == null) {
      toastError(t('more.enterAmount'));
      return;
    }
    const id = rec.id;
    const ok = await tryWrite(
      () => db.transaction('rw', db.debts, async () => {
        const live = await db.debts.get(id);
        if (!live || live.paidAmount !== rec.paidAmount || n < live.paidAmount) throw Error('Check amount');
        return db.debts.update(id, { amount: n, note: note.trim(), date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : rec.date, settled: rec.paidAmount >= n });
      }),
      t('common.saveFailed')
    );
    if (ok) onClose();
  };
  const remove = async () => {
    if (await deleteDebtWithUndo(rec)) onClose();
  };
  return (
    <Sheet
      open
      size="screen"
      onClose={onClose}
      title={rec.type === 'lent' ? t('more.youGave') : t('more.youTook')}
      footer={
        <div className="flex gap-2">
          <Btn variant="danger" onClick={remove}>{t('common.delete')}</Btn>
          <Btn className="flex-1" onClick={save}>{t('common.save')}</Btn>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        <Field label={t('more.amount')}>
          <AmountInput value={amt} onChange={setAmt} settings={data.settings} ariaLabel={t('more.amount')} />
        </Field>
        {rec.paidAmount > 0 && (
          <p className={`${smallCls} ${mutedCls}`}>
            {t('more.alreadyBack')} <Money settings={data.settings} value={rec.paidAmount} className="font-semibold" />
          </p>
        )}
        <Field label={t('more.note')}>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
        </Field>
        <Field label={t('more.date')}>
          <DateField className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

function UdhaarSheet({
  data,
  adding,
  onClose,
  people,
}: {
  data: AppData;
  adding: { person?: string; type?: 'lent' | 'borrowed' } | null;
  onClose: () => void;
  people: Person[];
}) {
  const t = useT();
  const [prev, setPrev] = useState<typeof adding>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<'lent' | 'borrowed'>('lent');
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(localDate());
  if (adding !== prev) {
    setPrev(adding);
    if (adding) {
      setName(adding.person ?? '');
      setType(adding.type ?? 'lent');
      setAmt('');
      setNote('');
      setDate(localDate());
    }
  }
  if (!adding) return null;
  const listId = 'hf-udhaar-people';
  const save = async () => {
    const n = parseAmount(amt);
    if (!name.trim()) {
      toastError(t('more.enterName'));
      return;
    }
    if (!(n > 0)) {
      toastError(t('more.enterAmount'));
      return;
    }
    // reuse the existing spelling of the person's name
    const existing = people.find((p) => p.key === keyOf(name));
    const ok = await tryWrite(
      () =>
        db.debts.add({
          personName: existing?.name ?? name.trim(),
          type,
          amount: n,
          paidAmount: 0,
          note: note.trim(),
          date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : localDate(),
          settled: false,
        }),
      t('common.saveFailed')
    );
    if (!ok) return;
    toast(t('common.saved'), { kind: 'success', duration: 1800 });
    onClose();
  };
  // amount first when the person is already known, so the keyboard opens right under the title
  const personField = (
        <Field label={t('more.personName')}>
          <input
            data-autofocus={adding.person ? undefined : ''}
            list={listId}
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('more.personPh')}
            maxLength={40}
            autoComplete="off"
          />
          <datalist id={listId}>
            {people.map((p) => (
              <option key={p.key} value={p.name} />
            ))}
          </datalist>
        </Field>
  );
  const amountField = (
        <Field label={t('more.amount')}>
          <AmountInput value={amt} onChange={setAmt} settings={data.settings} autoFocus={!!adding.person} ariaLabel={t('more.amount')} />
        </Field>
  );
  return (
    <Sheet open size="screen" onClose={onClose} title={t('more.newUdhaar')} footer={<Btn className="w-full" onClick={save}><Check className="h-5 w-5" strokeWidth={2} aria-hidden="true" /> {t('common.saveEntry')}</Btn>}>
      <div className="space-y-4 pt-1">
        <DebtHint />
        <Segmented
          ariaLabel={t('more.type')}
          value={type}
          onChange={setType}
          size="lg"
          options={[
            { value: 'lent', label: t('more.diya') },
            { value: 'borrowed', label: t('more.liya') },
          ]}
        />
        {adding.person ? <>{amountField}{personField}</> : <>{personField}{amountField}</>}
        <Field label={t('more.noteOptional')}>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder={t('more.udhaarNotePh')} />
        </Field>
        <Field label={t('more.date')}>
          <DateField className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
