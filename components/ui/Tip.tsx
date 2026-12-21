'use client';

// One-time contextual tip bubble.
//   <div className="relative"> <button .../> <Tip id="fab-voice" text={t('home.tipFabVoice')} side="top" /> </div>
// - Shown once per id ever ("seen" stored in localStorage; in memory if storage is blocked).
// - At most ONE tip per screen visit (call resetTipScreen() when the screen/tab changes).
// - Dismissed by a tap anywhere. Purely decorative for screen readers (role="status", polite).

import React, { useEffect, useSyncExternalStore } from 'react';

const STORE_KEY = 'hisabflow:tips:v1';
const memorySeen = new Set<string>();
let loaded = false;

function loadSeen() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(arr)) for (const id of arr) if (typeof id === 'string') memorySeen.add(id);
  } catch {
    // storage blocked: memory only
  }
}

export function isTipSeen(id: string): boolean {
  loadSeen();
  return memorySeen.has(id);
}

export function markTipSeen(id: string): void {
  loadSeen();
  memorySeen.add(id);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify([...memorySeen]));
  } catch {
    // ignore
  }
}

let activeId: string | null = null;
let screenUsed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getActive = () => activeId;

function claim(id: string): void {
  if (activeId || screenUsed || isTipSeen(id)) return;
  activeId = id;
  screenUsed = true;
  emit();
}

/** New screen visit: allow one more tip. */
export function resetTipScreen(): void {
  screenUsed = false;
  if (activeId) {
    activeId = null;
    emit();
  }
}

export function showTipsAgain() {
  loadSeen();
  memorySeen.clear();
  try { localStorage.removeItem(STORE_KEY); } catch { /* session only */ }
  resetTipScreen();
}

export function dismissTip(id: string): void {
  markTipSeen(id);
  if (activeId === id) {
    activeId = null;
    emit();
  }
}

/**
 * Returns whether the tip `id` is the one showing now. It asks to show after `delay` ms
 * when `enabled` (e.g. only once the feature is actually on screen).
 */
export function useTip(id: string, enabled = true, delay = 700): { show: boolean; dismiss: () => void } {
  const active = useSyncExternalStore(subscribe, getActive, () => null);
  useEffect(() => {
    if (!enabled || isTipSeen(id)) return;
    const timer = window.setTimeout(() => claim(id), delay);
    return () => window.clearTimeout(timer);
  }, [id, enabled, delay]);

  const show = active === id;

  // Tap anywhere dismisses (and counts as seen).
  useEffect(() => {
    if (!show) return;
    const onDown = () => dismissTip(id);
    const t = window.setTimeout(() => {
      document.addEventListener('pointerdown', onDown, { capture: true, once: true });
      document.addEventListener('keydown', onDown, { capture: true, once: true });
    }, 50);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('pointerdown', onDown, { capture: true });
      document.removeEventListener('keydown', onDown, { capture: true });
    };
  }, [show, id]);

  // If the anchor goes away while showing, release the slot without marking seen.
  useEffect(() => {
    return () => {
      if (activeId === id) {
        activeId = null;
        emit();
      }
    };
  }, [id]);

  return { show, dismiss: () => dismissTip(id) };
}

export interface TipProps {
  id: string;
  text: string;
  /** where the bubble sits relative to its (position: relative) parent */
  side?: 'top' | 'bottom';
  /** horizontal alignment of bubble + arrow */
  align?: 'start' | 'center' | 'end';
  enabled?: boolean;
  delay?: number;
  className?: string;
}

export function Tip({ id, text, side = 'bottom', align = 'center', enabled = true, delay, className = '' }: TipProps) {
  const { show } = useTip(id, enabled, delay);
  if (!show) return null;
  const pos = side === 'top' ? 'bottom-full mb-2.5' : 'top-full mt-2.5';
  const h =
    align === 'start' ? 'start-0' : align === 'end' ? 'end-0' : 'left-1/2 -translate-x-1/2';
  const arrowH = align === 'start' ? 'start-5' : align === 'end' ? 'end-5' : 'left-1/2 -translate-x-1/2';
  const arrowV = side === 'top' ? '-bottom-1.5' : '-top-1.5';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`absolute z-[60] ${pos} ${h} w-max max-w-[min(260px,80vw)] pointer-events-none
        motion-safe:animate-[hf-fade_180ms_ease-out] ${className}`}
    >
      <div className="relative rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-3.5 py-2.5 text-[13px] leading-snug font-medium shadow-lg text-start whitespace-normal">
        {text}
        <span
          aria-hidden="true"
          className={`absolute ${arrowV} ${arrowH} w-3 h-3 rotate-45 bg-slate-900 dark:bg-white`}
        />
      </div>
    </div>
  );
}
