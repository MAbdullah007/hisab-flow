'use client';

// Lazy loader for the voice engine (lib/voice is ~27 KB gzip and must stay out of the first-load bundle).
// Components import only TYPES from '@/lib/voice' statically and get the code through loadVoice()/useVoiceEngine().

import { useEffect, useState } from 'react';

export type VoiceModule = typeof import('@/lib/voice');

let pending: Promise<VoiceModule> | null = null;
let loaded: VoiceModule | null = null;

/** Load (once) and cache the voice engine. Safe to call often, e.g. to prefetch when a sheet opens. */
export function loadVoice(): Promise<VoiceModule> {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = import('@/lib/voice')
      .then((m) => {
        loaded = m;
        return m;
      })
      .catch((err) => {
        pending = null; // allow a retry (e.g. chunk failed on a flaky network before the SW cached it)
        throw err;
      });
  }
  return pending;
}

/** The engine if it is already loaded (sync), so a tap can start the mic inside the same user gesture. */
export function loadedVoice(): VoiceModule | null {
  return loaded;
}

/** iPhone / iPad (incl. iPadOS that reports as Mac): the mic may only start directly inside a tap. */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Fire-and-forget prefetch. Never throws. */
export function prefetchVoice(): void {
  loadVoice().catch(() => {});
}

/** The voice engine once loaded (null while loading). `failed` = chunk could not be loaded. */
export function useVoiceEngine(): { voice: VoiceModule | null; failed: boolean; retry: () => void } {
  const [voice, setVoice] = useState<VoiceModule | null>(loaded);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (loaded) return;
    let alive = true;
    loadVoice()
      .then((m) => {
        if (alive) {
          setVoice(m);
          setFailed(false);
        }
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);
  return { voice: voice ?? loaded, failed, retry: () => setAttempt((a) => a + 1) };
}
