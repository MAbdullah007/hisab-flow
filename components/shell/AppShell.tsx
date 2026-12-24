'use client';

// App shell: PIN gate (only if the user set a PIN), no first-run screens: a new user lands on Home
// with the + ready. Instant first paint from the snapshot, bottom nav with centre FAB
// (tap = Add, hold = Voice), desktop top bar, lazy tabs with idle preload, ?action=add|voice,
// auto-add of regular payments/bills once per open, per-tab error boundaries, no-storage banner,
// phone back button: sheets close first, then More sub-pages, then non-Home tabs go back to Home.

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, startTransition } from 'react';
import dynamic from 'next/dynamic';
import { ChartPie, DatabaseZap, Wallet, House, LayoutGrid, Mic, Plus } from 'lucide-react';
import { PinLockScreen } from '@/components/PinLockScreen';
import { HomeView } from '@/components/home/HomeView';
import { haptic } from '@/components/home/helpers';
import { ConfirmHost } from '@/components/ui/ConfirmSheet';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Toaster } from '@/components/ui/Toaster';
import { resetTipScreen } from '@/components/ui/Tip';
import { applyDocumentLang, useLang, useT } from '@/lib/i18n';
import { RELOCK_AFTER_MS } from '@/lib/pin';
import { clearBootCopy, removeBootCopy, saveBootCopy, takeEarlyTap } from '@/lib/ui/boot';
import { savePrefs } from '@/lib/ui/snapshot';
import { registerServiceWorker } from '@/lib/ui/sw-register';
import { showUndo } from '@/lib/ui/toast';
import { useBackHandler } from '@/lib/ui/use-back';
import { useAppData } from '@/lib/use-app-data';
import { AddSheet, MoreView, StatsView, VoiceSheet, warmAdd, preloadExternals, runAutoAdd, undoLastAutoAdd } from './externals';
import { Fab } from './Fab';
import { LangSwitch } from './LangSwitch';
import type { MorePageId } from './more-page';
import { ShellContext, type AddOpts, type HistoryIntent, type ShellApi, type Tab, type VoiceOpts } from './shell-context';

function TabSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      {[96, 64, 220].map((h, i) => (
        <div
          key={i}
          className="rounded-[22px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 motion-safe:animate-pulse"
          style={{ height: h }}
        />
      ))}
    </div>
  );
}

const loadHistory = () => import('@/components/history/HistoryView');
const HistoryView = React.memo(dynamic(() => loadHistory().then((m) => m.HistoryView), { loading: TabSkeleton }));
const MemoHome = React.memo(HomeView);
const MemoStats = React.memo(StatsView);
const MemoMore = React.memo(MoreView);

// Activity disconnects effects. Avoid sending new ledger arrays to background
// panels until they become visible, retaining the last rendered filters and scroll state.
const PanelBody = React.memo(function PanelBody({ children }: {
  active: boolean; children: React.ReactNode;
}) {
  return <>{children}</>;
}, (prev, next) => !next.active && !prev.active);

function canOpenDraft(opts: AddOpts) {
  return !opts.editingTx && !opts.startInBulk && !opts.prefill;
}

function applyThemeColor(dark: boolean) {
  // same colour as the app background (and the manifest splash), so the status bar never flashes
  const color = dark ? '#020617' : '#f8fafc';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color));
}

const mdQuery = '(min-width: 768px)';
function subscribeMd(cb: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(mdQuery);
  mq.addEventListener?.('change', cb);
  return () => mq.removeEventListener?.('change', cb);
}
const getMd = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(mdQuery).matches : false);

type AddState = AddOpts & { open: boolean; key: number };
type VoiceState = VoiceOpts & { open: boolean; key: number };

export function AppShell() {
  const t = useT();
  const lang = useLang();
  const { data, showData, pinOn, dbUnavailable, preview, snapshot } = useAppData();
  const { settings } = data;

  const [tab, setTab] = useState<Tab>('home');
  const [visited, setVisited] = useState<Set<Tab>>(() => new Set(['home']));
  const [morePage, setMorePage] = useState<MorePageId>('hub');
  const [moreKey, setMoreKey] = useState(0);
  // Leaving More resets it to the hub, so its back-button entries never outlive the tab.
  const [prevTab, setPrevTab] = useState<Tab>('home');
  if (tab !== prevTab) {
    setPrevTab(tab);
    if (prevTab === 'more') {
      setMorePage('hub');
      setMoreKey((k) => k + 1);
    }
  }
  const [historyIntent, setHistoryIntent] = useState<HistoryIntent | null>(null);
  const [add, setAdd] = useState<AddState>({ open: false, key: 0 });
  const [voice, setVoice] = useState<VoiceState>({ open: false, key: 0 });
  const [pending, setPending] = useState<null | { kind: 'add'; opts: AddOpts } | { kind: 'voice'; opts: VoiceOpts }>(null);
  const [unlocked, setUnlocked] = useState(false);
  const hiddenAt = useRef<number | null>(null);
  const autoAddRan = useRef(false);
  const isMd = useSyncExternalStore(subscribeMd, getMd, () => false);

  // Service worker + language on start.
  useEffect(() => {
    registerServiceWorker();
  }, []);
  useEffect(() => {
    applyDocumentLang();
  }, [lang]);

  // Theme + font size (system theme follows the OS live).
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'black' || settings.theme === 'dark' || (settings.theme !== 'light' && !!mq?.matches);
      root.classList.toggle('dark', dark);
      root.classList.toggle('oled', settings.theme === 'black');
      root.style.colorScheme = dark ? 'dark' : 'light';
      applyThemeColor(dark);
    };
    apply();
    root.style.fontSize = settings.fontSize === 'sm' ? '14px' : settings.fontSize === 'lg' ? '18px' : '16px';
    savePrefs({ theme: settings.theme, fontSize: settings.fontSize || 'md' });
    if (settings.theme !== 'system' || !mq) return;
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [settings.theme, settings.fontSize]);

  // Re-lock after > 60 s in the background.
  useEffect(() => {
    if (!pinOn) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
      } else if (hiddenAt.current != null) {
        if (Date.now() - hiddenAt.current > RELOCK_AFTER_MS) {
          setUnlocked(false);
          setAdd((a) => ({ ...a, open: false }));
          setVoice((v) => ({ ...v, open: false }));
        }
        hiddenAt.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [pinOn]);

  // Home-screen shortcuts: ?action=add / ?action=voice
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const action = params.get('action');
      if (action !== 'add' && action !== 'voice') return;
      params.delete('action');
      const qs = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the launch URL
      setPending(action === 'voice' ? { kind: 'voice', opts: { autoStart: true } } : { kind: 'add', opts: {} });
    } catch {
      // ignore malformed URLs
    }
  }, []);

  const locked = pinOn && !unlocked;
  // Fetch the keypad while IndexedDB opens, even before the first pointer event.
  useEffect(() => { warmAdd(); }, []);
  const draftReady = !!data.entryReady && !locked && !dbUnavailable;
  // Brand-new user (no snapshot saved yet): the real empty Home shows at once, no skeleton while the DB opens.
  const fresh = !showData && snapshot === null && !locked;
  const booting = snapshot === undefined; // static HTML / hydration pass

  // The live Home is on screen (or the lock screen is): drop the HTML copy painted before JS (lib/ui/boot.ts).
  // Waits for live data, so the snapshot-only Home (no smart cards yet) never flashes in between.
  useLayoutEffect(() => {
    if (!booting && (data.ready || draftReady || fresh || locked)) removeBootCopy();
  }, [booting, data.ready, draftReady, fresh, locked]);

  // Safety net: never keep the copy longer than a few seconds (e.g. if the database is slow to open).
  useEffect(() => {
    const id = window.setTimeout(removeBootCopy, 4000);
    return () => window.clearTimeout(id);
  }, []);

  // A + tap made before the app JS was ready still opens Add.
  useEffect(() => {
    if (takeEarlyTap()) {
      warmAdd();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hand-over of an early tap
      setPending({ kind: 'add', opts: {} });
    }
  }, []);

  // Keep a copy of the Home screen for the next instant open: when the user leaves, and after changes.
  const homeShowing = tab === 'home' && data.ready && !locked && !pinOn && !dbUnavailable && !add.open && !voice.open;
  useEffect(() => {
    if (pinOn) {
      clearBootCopy();
      return;
    }
    const save = () => saveBootCopy(homeShowing, lang);
    const onVis = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', save);
    const id = homeShowing ? window.setTimeout(save, 1500) : undefined;
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', save);
      if (id) window.clearTimeout(id);
    };
  }, [homeShowing, pinOn, lang, data]);

  // Manual drafts can start as soon as accounts, categories and lock settings are live.
  useEffect(() => {
    if (!pending || locked) return;
    if (!data.ready && !(draftReady && pending.kind === 'add' && canOpenDraft(pending.opts))) return;
    /* eslint-disable react-hooks/set-state-in-effect -- runs once when a queued open meets loaded data */
    if (pending.kind === 'add') setAdd((a) => ({ ...pending.opts, open: true, key: a.key + 1 }));
    else setVoice((v) => ({ ...pending.opts, open: true, key: v.key + 1 }));
    setPending(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [pending, data.ready, draftReady, locked]);

  // Regular payments / bills auto-add: once per open, one undo toast.
  useEffect(() => {
    if (autoAddRan.current || !data.ready || dbUnavailable || locked) return;
    autoAddRan.current = true;
    void (async () => {
      try {
        const summaries = await runAutoAdd(data);
        if (!summaries.length) return;
        const msg = summaries.length === 1 ? summaries[0] : t('home.autoAddedN', { n: summaries.length });
        showUndo(msg, () => undoLastAutoAdd(), { label: t('common.undo'), duration: 7000 });
      } catch (err) {
        console.warn('[HisabFlow] auto-add failed', err);
      }
    })();
  }, [data, dbUnavailable, locked, t]);

  // Preload the other screens when the browser is idle after first paint.
  useEffect(() => {
    if (!data.ready) return;
    const run = () => {
      void loadHistory().catch(() => {});
      preloadExternals();
      // Build Charts in the background (React Activity "hidden" renders at idle priority, effects wait),
      // so the first tap on Charts shows a ready screen instead of a skeleton.
      setTimeout(() => startTransition(() => setVisited((v) => (v.has('stats') ? v : new Set(v).add('stats')))), 1200);
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const tm = setTimeout(run, 800);
    return () => clearTimeout(tm);
  }, [data.ready]);

  const goTab = useCallback((next: Tab) => {
    setTab((cur) => {
      if (cur !== next) resetTipScreen();
      return next;
    });
    setVisited((v) => (v.has(next) ? v : new Set(v).add(next)));
    try {
      window.scrollTo({ top: 0 });
    } catch {
      // ignore
    }
  }, []);

  // Back button on History/Stats/More returns to Home; on Home it leaves the app normally.
  useBackHandler(tab !== 'home' && !locked, () => goTab('home'), { level: 0 });

  // incremented when the FAB is released after a hold -> VoiceSheet stops listening and parses
  const [voiceStop, setVoiceStop] = useState(0);

  const openAdd = useCallback(
    (o: AddOpts = {}) => {
      if (locked || (!data.ready && !(draftReady && canOpenDraft(o)))) {
        warmAdd();
        setPending({ kind: 'add', opts: o });
        return;
      }
      setPending(null);
      setVoice((v) => ({ ...v, open: false }));
      setAdd((a) => ({ ...o, open: true, key: a.key + 1 }));
    },
    [data.ready, draftReady, locked]
  );

  const editTx = useCallback((tx: NonNullable<AddOpts['editingTx']>) => openAdd({editingTx:tx}),[openAdd]);
  const openVoice = useCallback(
    (o: VoiceOpts = {}) => {
      if (!data.ready) {
        setPending({ kind: 'voice', opts: o });
        return;
      }
      setPending(null);
      setAdd((a) => ({ ...a, open: false }));
      setVoice((v) => ({ ...o, open: true, key: v.key + 1 }));
    },
    [data.ready]
  );

  const openMore = useCallback(
    (page: MorePageId) => {
      setMorePage(page);
      setMoreKey((k) => k + 1);
      goTab('more');
    },
    [goTab]
  );

  const openHistory = useCallback(
    (intent?: Omit<HistoryIntent, 'nonce'>) => {
      setHistoryIntent({ ...(intent ?? {}), nonce: Date.now() });
      goTab('history');
    },
    [goTab]
  );

  const tipsBase = data.ready && !locked && !add.open && !voice.open;
  const api = useMemo<ShellApi>(
    () => ({ openAdd, openVoice, openMore, goTab, openHistory, historyIntent, tipsEnabled: tipsBase }),
    [openAdd, openVoice, openMore, goTab, openHistory, historyIntent, tipsBase]
  );
  // Avoid sending a fresh context to every visited screen on unrelated shell updates.
  const inactive = useMemo(() => ({ ...api, tipsEnabled: false }), [api]);

  const hosts = (
    <>
      <ConfirmHost />
      <Toaster />
    </>
  );

  if (dbUnavailable) return <main role="alert" className="mx-auto max-w-md p-6">
    <DatabaseZap className="mb-3 text-amber-600" />
    <h1 className="font-semibold">{t('home.noStorageTitle')}</h1>
    <p className="my-3">{t('home.noStorageBody')}</p>
    <button className="rounded-xl bg-emerald-700 px-4 py-3 text-white" onClick={() => location.reload()}>{lang === 'en' ? 'Try again' : lang === 'ur' ? 'دوبارہ کوشش کریں' : 'Dobara koshish karein'}</button>
  </main>;
  if (locked) {
    return (
      <>
        {data.ready ? (
          <PinLockScreen settings={settings} onUnlock={() => setUnlocked(true)} />
        ) : (
          <LockWait />
        )}
        {hosts}
      </>
    );
  }

  const nav: { id: Tab | 'budgets'; label: string; Icon: typeof House }[] = [
    { id: 'home', label: t('common.navHome'), Icon: House },
    { id: 'budgets', label: t('more.budgetsTitle'), Icon: Wallet },
    { id: 'stats', label: t('common.navStats'), Icon: ChartPie },
    { id: 'more', label: t('common.navMore'), Icon: LayoutGrid },
  ];

  const activeNav = tab === 'history' ? 'home' : tab === 'more' && morePage === 'budgets' ? 'budgets' : tab;
  const navBtn = (item: (typeof nav)[number]) => {
    const active = activeNav === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => item.id === 'budgets' ? openMore('budgets') : item.id === 'more' ? openMore('hub') : goTab(item.id)}
        aria-current={active ? 'page' : undefined}
        className={`h-full flex flex-col items-center justify-center gap-0.5 text-[12px] font-medium transition-colors
          ${active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}
      >
        <span className={`h-7 w-12 rounded-full flex items-center justify-center transition-colors ${active ? 'bg-emerald-50 dark:bg-emerald-950/60' : ''}`}>
          <item.Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2 : 1.75} />
        </span>
        <span className="leading-none">{item.label}</span>
      </button>
    );
  };

  const panel = (id: Tab, node: React.ReactNode) =>
    visited.has(id) || tab === id ? (
      <div key={id} hidden={tab !== id} data-hf-panel={id}>
        <React.Activity mode={tab === id ? 'visible' : 'hidden'}>
          <PanelBody active={tab === id}>
            <ShellContext.Provider value={tab === id ? api : inactive}>
              <ErrorBoundary resetKey={id + '-' + (tab === id)}>{id !== 'home' && !data.ready ? <TabSkeleton /> : node}</ErrorBoundary>
            </ShellContext.Provider>
          </PanelBody>
        </React.Activity>
      </div>
    ) : null;

  return (
    <ShellContext.Provider value={api}>
      <div
        className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100
          [--hf-top:env(safe-area-inset-top)] md:[--hf-top:calc(3.5rem_+_env(safe-area-inset-top))]"
      >
        {/* status-bar filler for iOS standalone (viewport-fit=cover) */}
        <div
          aria-hidden="true"
          className="md:hidden fixed top-0 inset-x-0 z-30 bg-slate-50 dark:bg-slate-950"
          style={{ height: 'env(safe-area-inset-top)' }}
        />

        {/* Desktop top bar */}
        <header
          className="hidden md:block sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 border-b border-slate-200 dark:border-slate-800"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center gap-4">
            <div className="flex items-center gap-2 font-bold tracking-tight">
              <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-[15px]" aria-hidden="true">
                H
              </span>
              HisabFlow
            </div>
            <nav className="flex items-center gap-1 flex-1" aria-label={t('home.mainNav')}>
              {nav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => item.id === 'budgets' ? openMore('budgets') : item.id === 'more' ? openMore('hub') : goTab(item.id)}
                  aria-current={activeNav === item.id ? 'page' : undefined}
                  className={`h-9 px-3.5 rounded-xl text-[14px] font-semibold inline-flex items-center gap-1.5 transition
                    ${activeNav === item.id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'}`}
                >
                  <item.Icon className="w-4 h-4" strokeWidth={1.75} />
                  {item.label}
                </button>
              ))}
            </nav>
            <LangSwitch />
            <button
              type="button"
              onClick={() => openVoice({ autoStart: true })}
              className="h-9 px-3 rounded-xl inline-flex items-center gap-1.5 text-[14px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              <Mic className="w-4 h-4" strokeWidth={1.75} />
              {t('home.voiceButton')}
            </button>
            <button
              type="button"
              onClick={() => openAdd()}
              className="h-9 px-3.5 rounded-xl inline-flex items-center gap-1.5 text-[14px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              {t('common.add')}
            </button>
          </div>
        </header>



        <main
          data-ledger-ready={data.ready}
          className="hf-main max-w-3xl mx-auto px-4 pt-3 md:pt-5"
          style={{
            paddingTop: isMd ? undefined : 'calc(env(safe-area-inset-top) + 8px)',
            paddingBottom: 'calc(96px + env(safe-area-inset-bottom))',
          }}
        >
          {tab !== 'home' && !isMd && <div className="flex items-center justify-end md:hidden">
            <span className="text-xs text-slate-500">{lang === 'ur' ? 'زبان' : lang === 'roman' ? 'Zabaan' : 'Language'}</span>
            <LangSwitch compact />
          </div>}
          {booting ? (
            // Static HTML: a brand-new user sees the real empty Home, a returning user a placeholder
            // (covered by the saved Home copy when there is one). CSS picks one before any JS runs.
            <>
              <div className="hf-boot-new">
                <HomeView data={data} preview={null} fresh />
              </div>
              <div className="hf-boot-ret">
                <TabSkeleton />
              </div>
            </>
          ) : !showData && !fresh ? (
            <TabSkeleton />
          ) : (
            <>
              {panel('home', <MemoHome data={data} preview={preview} fresh={fresh} />)}
              {panel('history', <HistoryView data={data} />)}
              {panel('stats', <MemoStats data={data} onEditTx={editTx} />)}
              {panel('more', <MemoMore key={moreKey} data={data} initialPage={morePage} />)}
            </>
          )}
        </main>

        {/* Mobile bottom navigation */}
        <nav
          aria-label={t('home.mainNav')}
          className="md:hidden in-data-[selecting=1]:invisible in-data-[typing=1]:invisible fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-950/95 border-t border-slate-200 dark:border-slate-800"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="max-w-md mx-auto h-16 grid grid-cols-5 items-center">
            {nav.slice(0, 2).map(navBtn)}
            <div className="flex justify-center">
              <Fab
                className="-mt-6"
                onTap={() => {
                  haptic(settings, 10);
                  openAdd();
                }}
                onHold={() => {
                  haptic(settings, [15, 40, 15]);
                  openVoice({ autoStart: true, holdToTalk: true });
                }}
                onRelease={() => setVoiceStop((n) => n + 1)}
                tipsEnabled={tipsBase && !isMd && tab === 'home' && data.transactions.length > 0}
              />
            </div>
            {nav.slice(2).map(navBtn)}
          </div>
        </nav>

        {add.open && (
          <ErrorBoundary>
            <AddSheet
              key={add.key}
              open
              onClose={() => setAdd((a) => ({ ...a, open: false }))}
              data={data}
              editingTx={add.editingTx ?? null}
              defaultDate={add.defaultDate}
              defaultType={add.defaultType}
              startInBulk={add.startInBulk}
              prefill={add.prefill}
            />
          </ErrorBoundary>
        )}
        {voice.open && (
          <ErrorBoundary>
            <VoiceSheet
              key={voice.key}
              open
              onClose={() => setVoice((v) => ({ ...v, open: false }))}
              data={data}
              autoStart={!!voice.autoStart}
              initialText={voice.initialText}
              holdToTalk={!!voice.holdToTalk}
              stopSignal={voiceStop}
            />
          </ErrorBoundary>
        )}
        {hosts}
      </div>
    </ShellContext.Provider>
  );
}

/** Shown while the cashbook opens behind the PIN screen. Offers a retry if opening stalls. */
function LockWait() {
  const t = useT();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(id);
  }, []);
  return (
    <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-slate-950 p-6 text-center text-slate-200">
      <div className="space-y-4">
        <p className="text-sm">{t('common.loading')}</p>
        {slow && <button type="button" className="rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white" onClick={() => location.reload()}>{t('common.retry')}</button>}
      </div>
    </div>
  );
}
