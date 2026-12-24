'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { translate, useLang, useT, type Lang } from '@/lib/i18n';
import { Card, PageHeader, SectionTitle, inputCls, mutedCls, smallCls } from '@/components/more/ui';
import { ShareCard } from './ShareCard';

import { QuickTour } from './QuickTour';
import { useShell, type ShellApi } from '@/components/shell/shell-context';
import type { MorePageId } from '@/components/shell/more-page';
import type { SettingsFocus } from '@/components/settings/SettingsPage';

export type OpenPage = (page: MorePageId, focus?: SettingsFocus) => void;

// Search, filter and open card survive a trip to a "Try it now" page and back.
const STATE_KEY = 'hisabflow:help-state';
type HelpState = { q: string; open: string | null; section: 'all' | 'new' | 'problems' };
function savedState(): HelpState | null {
  try { return JSON.parse(sessionStorage.getItem(STATE_KEY) || 'null'); } catch { return null; }
}

const terms: Record<string,string> = {
  customize:'plus + keypad keyboard amount category first opens start change pehle pehla khule khulta nahi button tap when tapping screen raqam categories ترتیب کی پیڈ پہلے رقم پلس',
  calendar:'missed past forgot yesterday old date add expense purana purani kharcha kharchay kal tareekh reh gaya hisab hisaab pehle bhool بھول گزشتہ پرانا خرچہ تاریخ',
  find:'lost search history payment receipt dhoondo dhoondna nahi mil milti payment kahan تلاش ادائیگی',
  quick:'daily chai repeat same roz dobara روز چائے',
  regular:'auto automatic automatically monthly recurring rent salary har mahine kiraya khud خود کرایہ مہینے',
  budget:'limit left bacha rozana kitna kharch بچا حد روزانہ',
  charts:'spending summary kahan gaya paisa paise پیسے کہاں',
  backup:'phone change changing switch new device mobile badal badalna naya data فون بدلنا نیا',
  restore:'recover transfer phone old data wapas lao پرانا واپس',
  trash:'deleted remove undo wapas ghalti galti hata diya غلطی بحال',
  udhaarAdd:'udhar loan lent borrowed gave took diye liye قرض ادھار',
  udhaarRemind:'udhar loan remind reminder repaid returned paise paisay wapas nahi diye yaad واپس پیسے نہیں',
  scan:'receipt photo bank sms screenshot scan رسید تصویر',
  reports:'pdf csv excel share spreadsheet رپورٹ',
  books:'family work separate business ghar shop alag گھر دکان',
  voiceNoMic:'mic microphone voice not working nahi chal raha آواز مائیک',
  daily:'reminder remind notification alarm daily forget yaad dihani roz bhool یاد دہانی روز',
  hideBalances:'hide privacy secret eye amount balance chhupao chupao chhupana raqam آنکھ چھپاؤ رقم',
  categories:'category categories hide add icon colour color sub rename naam badlo nayi کیٹیگری آئیکن رنگ',
  tags:'tag person people place places name friend banda jagah log @ # لوگ جگہ بندہ',
  lockedBackup:'password lock secure protect encrypt backup locked tala mehfooz پاس ورڈ لاک تالا',
  receipt:'receipt photo picture camera bill image scan raseed tasveer رسید تصویر کیمرہ',
  checkTotals:'total totals wrong incorrect mismatch fix ghalat galat theek ٹوٹل غلط درست',
};

const destinations: Record<string,MorePageId> = {
  scan:'scan', account:'accounts', budget:'budgets', goals:'planning', event:'planning',
  customize:'settings', books:'settings', trash:'settings', pin:'settings', udhaarAdd:'udhaar',
  udhaarRemind:'udhaar', bills:'bills', regular:'regular', committee:'committee',
  backup:'backup', restore:'backup', excel:'backup', reports:'backup',
  daily:'settings', categories:'settings', checkTotals:'settings', lockedBackup:'backup', receipt:'scan',
};
// Settings is long: these cards scroll to (and open) their row there.
const settingsFocus: Record<string,SettingsFocus> = {
  books:'books', trash:'trash', pin:'pin', customize:'customize', daily:'daily', categories:'categories', checkTotals:'checkTotals',
};

function actionFor(id:string, shell:ShellApi, open?:OpenPage) {
  const page = destinations[id];
  if (page) return () => open ? open(page, settingsFocus[id]) : shell.openMore(page);
  switch(id) {
    case 'quick': case 'calendar': case 'hideBalances': return () => shell.goTab('home');
    case 'charts': case 'tags': return () => shell.goTab('stats');
    case 'find': case 'cash': case 'edit': return () => shell.openHistory({focusSearch:id==='find'});
    case 'voice': case 'voiceNoMic': return () => shell.openVoice({autoStart:false});
    case 'bulk': return () => shell.openAdd({startInBulk:true});
    case 'add2tap': case 'fast': return () => shell.openAdd();
  }
}

function words(text:string) {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}+]+/gu) ?? [];
}
const noise = new Set(words('how do i can my want to a the is for mujhe ko ne main kay ke ka ki hai hain h par pe krna karna karun dabane dabao ho hone wala kab se ہے میں کو پر کا کی'));
function matches(text:string, query:string, exact:boolean) {
  const tokens = words(query).filter(w=>!noise.has(w));
  if (!tokens.length) return text.includes(query);
  const haystack = words(text);
  const hits = tokens.filter(w=>haystack.some(h=>h===w || (w.length>=3 && h.startsWith(w))));
  // A person's name or an amount may be present in a natural-language question.
  return hits.length >= Math.max(1,tokens.length-(!exact && tokens.length>=3?1:0));
}

type Illo = 'tap' | 'chips' | 'bulk' | 'swipe' | 'mic' | 'type' | 'chat' | 'bell' | 'calendar' | 'ticks' | 'repeat' | 'file' | 'restore' | 'sheet' | 'lock' | 'reset' | 'share';

const GROUPS: { id: string; cards: { id: string; illo: Illo }[] }[] = [
  { id: 'likhna', cards: [{ id: 'add2tap', illo: 'tap' }, { id: 'fast', illo: 'tap' }, { id: 'scan', illo: 'file' }, { id: 'receipt', illo: 'file' }, { id: 'quick', illo: 'chips' }, { id: 'bulk', illo: 'bulk' }, { id: 'edit', illo: 'swipe' }] },
  { id: 'find', cards: [{ id: 'calendar', illo: 'calendar' }, { id: 'find', illo: 'type' }, { id: 'cash', illo: 'sheet' }, { id: 'charts', illo: 'chips' }, { id: 'tags', illo: 'chat' }] },
  { id: 'plan', cards: [{ id: 'account', illo: 'repeat' }, { id: 'budget', illo: 'chips' }, { id: 'goals', illo: 'ticks' }, { id: 'event', illo: 'calendar' }] },
  { id: 'setup', cards: [{ id: 'customize', illo: 'tap' }, { id: 'categories', illo: 'chips' }, { id: 'daily', illo: 'bell' }, { id: 'books', illo: 'sheet' }, { id: 'trash', illo: 'restore' }, { id: 'checkTotals', illo: 'ticks' }] },
  { id: 'voice', cards: [{ id: 'voice', illo: 'mic' }, { id: 'voiceNoMic', illo: 'type' }] },
  { id: 'udhaar', cards: [{ id: 'udhaarAdd', illo: 'chat' }, { id: 'udhaarRemind', illo: 'bell' }] },
  { id: 'bills', cards: [{ id: 'bills', illo: 'calendar' }, { id: 'committee', illo: 'ticks' }, { id: 'regular', illo: 'repeat' }] },
  { id: 'backup', cards: [{ id: 'backup', illo: 'file' }, { id: 'restore', illo: 'restore' }, { id: 'excel', illo: 'sheet' }, { id: 'reports', illo: 'file' }, { id: 'lockedBackup', illo: 'lock' }] },
  { id: 'pin', cards: [{ id: 'pin', illo: 'lock' }, { id: 'pinForgot', illo: 'reset' }, { id: 'hideBalances', illo: 'lock' }] },
  { id: 'share', cards: [{ id: 'share', illo: 'share' }] },
];

const LANGS_ALL: Lang[] = ['en', 'roman', 'ur'];

/** Keyframes for the tiny CSS illustrations (only run when the user allows motion). */
const KEYFRAMES = `
@keyframes hf-tap{0%,100%{transform:scale(1);opacity:.9}50%{transform:scale(.8);opacity:.5}}
@keyframes hf-pulse{0%{transform:scale(.6);opacity:.7}100%{transform:scale(1.6);opacity:0}}
@keyframes hf-slide{0%,20%{transform:translateX(0)}60%,100%{transform:translateX(-14px)}}
@keyframes hf-drop{0%{transform:translateY(-6px);opacity:0}40%,100%{transform:translateY(0);opacity:1}}
@keyframes hf-blink{0%,49%{opacity:1}50%,100%{opacity:0}}
@media (prefers-reduced-motion: reduce){.hf-illo *{animation:none!important}}
`;

function Illustration({ kind }: { kind: Illo }) {
  const box = 'hf-illo relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-emerald-50 dark:bg-emerald-950/50';
  const dot = 'bg-emerald-600 dark:bg-emerald-400';
  switch (kind) {
    case 'tap':
      return (
        <span className={box} aria-hidden="true">
          <span className="grid grid-cols-2 gap-1">
            <span className={`h-3 w-3 rounded ${dot} animate-[hf-tap_1.6s_ease-in-out_infinite]`} />
            <span className="h-3 w-3 rounded bg-emerald-200 dark:bg-emerald-800" />
            <span className="h-3 w-3 rounded bg-emerald-200 dark:bg-emerald-800" />
            <span className={`h-3 w-3 rounded ${dot} animate-[hf-tap_1.6s_ease-in-out_.8s_infinite]`} />
          </span>
        </span>
      );
    case 'chips':
    case 'repeat':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex flex-col gap-1">
            <span className={`h-2.5 w-9 rounded-full ${dot}`} />
            <span className="h-2.5 w-7 rounded-full bg-emerald-300 dark:bg-emerald-700 animate-[hf-drop_1.8s_ease-out_infinite]" />
          </span>
        </span>
      );
    case 'bulk':
    case 'sheet':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex flex-col gap-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-8 rounded-full bg-emerald-500 animate-[hf-drop_2s_ease-out_infinite]" style={{ animationDelay: `${i * 0.25}s` }} />
            ))}
          </span>
        </span>
      );
    case 'swipe':
      return (
        <span className={box} aria-hidden="true">
          <span className="absolute inset-y-4 end-2 w-4 rounded bg-red-400/70" />
          <span className="relative h-6 w-10 rounded-lg bg-white shadow-sm dark:bg-slate-800 animate-[hf-slide_2s_ease-in-out_infinite_alternate]" />
        </span>
      );
    case 'mic':
    case 'bell':
      return (
        <span className={box} aria-hidden="true">
          <span className="absolute h-8 w-8 rounded-full bg-emerald-400/60 animate-[hf-pulse_1.6s_ease-out_infinite]" />
          <span className={`relative h-6 w-6 rounded-full ${dot}`} />
        </span>
      );
    case 'type':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex h-6 w-10 items-center gap-0.5 rounded-md bg-white px-1 dark:bg-slate-800">
            <span className="h-1.5 w-5 rounded bg-slate-400" />
            <span className="h-3.5 w-0.5 bg-emerald-600 animate-[hf-blink_1s_steps(1)_infinite]" />
          </span>
        </span>
      );
    case 'chat':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex w-10 flex-col gap-1">
            <span className="h-3 w-7 self-start rounded-lg rounded-ss-sm bg-white dark:bg-slate-700" />
            <span className={`h-3 w-6 self-end rounded-lg rounded-se-sm ${dot} animate-[hf-drop_2s_ease-out_infinite]`} />
          </span>
        </span>
      );
    case 'calendar':
    case 'ticks':
      return (
        <span className={box} aria-hidden="true">
          <span className="grid grid-cols-3 gap-0.5">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className={`h-2.5 w-2.5 rounded-sm ${i < 4 ? dot : i === 4 ? 'bg-amber-400 animate-[hf-tap_1.4s_ease-in-out_infinite]' : 'bg-emerald-200 dark:bg-emerald-800'}`} />
            ))}
          </span>
        </span>
      );
    case 'file':
    case 'restore':
      return (
        <span className={box} aria-hidden="true">
          <span className={`relative h-8 w-6 rounded-md ${dot} ${kind === 'file' ? 'animate-[hf-drop_1.8s_ease-out_infinite]' : ''}`}>
            <span className="absolute inset-x-1 top-2 h-0.5 rounded bg-white/80" />
            <span className="absolute inset-x-1 top-3.5 h-0.5 rounded bg-white/80" />
          </span>
        </span>
      );
    case 'lock':
    case 'reset':
      return (
        <span className={box} aria-hidden="true">
          <span className="flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-2.5 w-2.5 rounded-full ${dot} animate-[hf-tap_1.6s_ease-in-out_infinite]`} style={{ animationDelay: `${i * 0.2}s` }} />
            ))}
          </span>
        </span>
      );
    default:
      return (
        <span className={box} aria-hidden="true">
          <span className="grid grid-cols-3 gap-0.5">
            {[1, 0, 1, 0, 1, 0, 1, 1, 0].map((v, i) => (
              <span key={i} className={`h-2.5 w-2.5 ${v ? 'bg-slate-900 dark:bg-white' : 'bg-transparent'}`} />
            ))}
          </span>
        </span>
      );
  }
}

export function HelpPage({ onBack, focus, onOpen, resume }: { onBack: () => void; focus?: 'share'; onOpen?: OpenPage; resume?: boolean }) {
  const t = useT();
  const lang = useLang();
  const [initial] = useState(() => (resume && !focus ? savedState() : null));
  const [q, setQ] = useState(initial?.q ?? '');
  const [open, setOpen] = useState<string | null>(focus === 'share' ? 'share' : initial?.open ?? null);
  const shareRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus !== 'share') return;
    const id = window.setTimeout(() => shareRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
    return () => window.clearTimeout(id);
  }, [focus]);

  // Coming back from "Try it now": show the same card again.
  useEffect(() => {
    if (!initial?.open) return;
    const id = window.setTimeout(() => document.getElementById('hf-help-' + initial.open)?.scrollIntoView({ block: 'start' }), 60);
    return () => window.clearTimeout(id);
  }, [initial]);

  const shell = useShell();
  const local = (en:string, roman:string, ur:string) => lang==='en'?en:lang==='ur'?ur:roman;
  const [section, setSection] = useState<HelpState['section']>(initial?.section ?? 'all');
  const remember = (cardId: string | null) => {
    try { sessionStorage.setItem(STATE_KEY, JSON.stringify({ q, open: cardId, section } satisfies HelpState)); } catch { /* private mode */ }
  };
  const index = useMemo(()=>new Map(GROUPS.flatMap(g=>g.cards.map(({id})=>[
    id, [terms[id], ...LANGS_ALL.flatMap(l=>[translate('more.hq_'+id,undefined,l),translate('more.ha_'+id,undefined,l)])].join(' ').toLowerCase()
  ] as const))),[]);
  const groups = useMemo(() => {
    const needle=q.trim().toLowerCase();
    if (!needle && section==='all') return GROUPS;
    const ids = section==='new' ? ['scan','customize','regular','reports','udhaarAdd'] : ['calendar','voiceNoMic','restore','pinForgot','trash','customize','udhaarRemind'];
    const filter = (exact:boolean) => GROUPS.map(g=>({...g,cards:g.cards.filter(c=>needle?matches(index.get(c.id) ?? '',needle,exact):ids.includes(c.id))})).filter(g=>g.cards.length);
    const strict = filter(true);
    return strict.length || !needle ? strict : filter(false);
  },[q,section,index]);
  const only = groups.length===1 && groups[0].cards.length===1 ? groups[0].cards[0].id : null;


  return (
    <div>
      <style>{KEYFRAMES}</style>
      <PageHeader title={t('more.helpTitle')} subtitle={t('more.helpSub')} onBack={onBack} />
      <div className="relative">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" strokeWidth={1.75} aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => {setQ(e.target.value);setOpen(null);}}
          placeholder={t('more.helpSearch')}
          aria-label={t('more.helpSearch')}
          className={`${inputCls} ps-11`}
          enterKeyHint="search"
        />
      </div>
      {!q.trim() && !focus && <>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['all','problems','new'] as const).map(key=><button type="button" key={key}
            aria-pressed={section===key} onClick={()=>{setSection(key);setOpen(null);}}
            className="min-h-11 rounded-full bg-slate-100 px-3 text-sm font-medium aria-pressed:bg-emerald-700 aria-pressed:text-white dark:bg-slate-800 dark:aria-pressed:bg-emerald-700">
            {key==='all'?local('All features','Sab features','تمام سہولتیں'):key==='new'?local('What’s new','Naya kya hai?','نیا کیا ہے؟'):local('Common problems','Aam maslay','عام مسائل')}
          </button>)}
        </div>
        {section==='all' && <QuickTour onOpen={onOpen ? (p) => { remember(null); onOpen(p); } : undefined} />}
      </>}
      {groups.length === 0 && <p className={`py-8 text-center ${smallCls} ${mutedCls}`}>{t('more.helpNoResult')}</p>}
      {groups.map((g) => (
        <section key={g.id}>
          <SectionTitle>{t(`more.hg_${g.id}`)}</SectionTitle>
          <div className="space-y-2">
            {g.cards.map((c) => {
              const go = actionFor(c.id,shell,onOpen);
              const action = go && (() => { remember(c.id); go(); });
              const isOpen = open===c.id || (open===null && only===c.id);
              const steps = t(`more.ha_${c.id}`).split('\n');
              return (
                <Card key={c.id} id={`hf-help-${c.id}`} className="overflow-hidden scroll-mt-4" ref={c.id === 'share' ? shareRef : undefined}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? '' : c.id)}
                    className="flex min-h-16 w-full items-center gap-3 p-3 text-start"
                  >
                    {isOpen && <Illustration kind={c.illo} />}
                    <span className="min-w-0 flex-1 font-semibold text-slate-900 dark:text-slate-100">{t(`more.hq_${c.id}`)}</span>
                    <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4">
                      <ol className="list-decimal space-y-1 ps-5 text-[0.9375rem] text-slate-700 marker:text-emerald-600 dark:text-slate-300">
                        {steps.map((st, i) => (
                          <li key={i}>{st}</li>
                        ))}
                      </ol>
                      {c.id==='customize' && <p className="mt-3 text-sm">{local('To open the keypad first, select Amount keypad under “What opens when you tap +?”','Pehle keypad chahiye? “+ dabane par kya khule?” mein “Raqam ka keypad” chunein.','پہلے کی پیڈ کھولنے کے لیے “+ دبانے پر کیا کھلے؟” میں “رقم کا کی پیڈ” چنیں۔')}</p>}
                      {action && <button type="button" onClick={action} className="mt-3 min-h-11 w-full rounded-xl bg-emerald-700 px-3 font-semibold text-white">
                        {c.id==='calendar'?t('common.navHome'):local('Try it now','Abhi dekhein','ابھی دیکھیں')}
                      </button>}
                      {c.id === 'share' && (
                        <div className="mt-4">
                          <ShareCard />
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      ))}
      <p className={`px-1 pb-6 pt-5 text-center ${smallCls} ${mutedCls}`} lang={lang === 'ur' ? 'ur' : 'en'}>
        {t('more.helpFooter')}
      </p>
    </div>
  );
}
