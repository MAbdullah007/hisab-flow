// Registers the service worker and applies new versions on their own, without risking unsaved input:
// - A new version found while the app was just opened / resumed and the user has not touched anything yet
//   (no sheet open, no text field focused, nothing selected): switch to it and reload once, right away.
// - Otherwise it is applied the next time the app goes to the background (same idle checks), or on the
//   next cold start. The "New version ready - Refresh" toast stays as a fallback in the meantime.
// - Reload-loop guard: at most one automatic reload per minute (sessionStorage), and only after a switch
//   we asked for ourselves (never on the very first install's clients.claim()).

import { translate } from '@/lib/i18n';
import { toast } from './toast';

const SW_URL = '/hisab-flow/sw.js';
const RELOAD_KEY = 'hf:sw-auto-reload';
const LOOP_GUARD_MS = 60_000;

let started = false;
let weAskedSwitch = false;
let prompted = false;
let touched = false; // user interacted since the app was opened / last resumed
let waiting: ServiceWorker | null = null;

/** Nothing could be lost by a reload right now. */
function idle(): boolean {
  if (document.querySelector('[role="dialog"]')) return false; // a sheet (Add, edit, picker...) is open
  const el = document.activeElement as HTMLElement | null;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return false;
  if (document.documentElement.dataset.selecting || document.documentElement.dataset.backupBusy) return false;
  return true;
}

function recentlyAutoReloaded(): boolean {
  try {
    const at = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    return Date.now() - at < LOOP_GUARD_MS;
  } catch {
    return false;
  }
}

function applyNow(worker: ServiceWorker): boolean {
  if (recentlyAutoReloaded() || !idle()) return false;
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // ignore
  }
  weAskedSwitch = true;
  worker.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

function promptUpdate(worker: ServiceWorker) {
  if (prompted) return;
  prompted = true;
  toast(translate('common.updateReady'), {
    duration: 0,
    action: {
      label: translate('common.refresh'),
      onClick: () => {
        if (!idle()) return;
        weAskedSwitch = true;
        worker.postMessage({ type: 'SKIP_WAITING' });
      },
    },
  });
}

function onWaiting(worker: ServiceWorker) {
  waiting = worker;
  // just opened / resumed and untouched: take the new version at once
  if (!touched && document.visibilityState === 'visible' && applyNow(worker)) return;
  promptUpdate(worker);
}

export function registerServiceWorker(): void {
  if (started || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (location.hostname === 'localhost' && process.env.NODE_ENV === 'development') return;
  started = true;

  const markTouched = () => {
    touched = true;
  };
  window.addEventListener('pointerdown', markTouched, { capture: true, passive: true });
  window.addEventListener('keydown', markTouched, { capture: true });

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !weAskedSwitch || !idle()) return;
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker
    .register(SW_URL, { scope: '/hisab-flow/' })
    .then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) onWaiting(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          // "installed" with an existing controller = an update (not the first install)
          if (nw.state === 'installed' && navigator.serviceWorker.controller) onWaiting(nw);
        });
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          // going to the background: a good moment to switch (the reload happens out of sight)
          const w = reg.waiting ?? waiting;
          if (w && navigator.serviceWorker.controller) applyNow(w);
        } else {
          // resumed: counts as "just opened" again, and look for a new version
          touched = false;
          const w = reg.waiting;
          if (w && navigator.serviceWorker.controller) onWaiting(w);
          reg.update().catch(() => {});
        }
      });
    })
    .catch(() => {});
}
