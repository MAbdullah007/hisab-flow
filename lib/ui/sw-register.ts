// Registers the service worker and shows "New version ready - Refresh" (translated) when an update is waiting.

import { translate } from '@/lib/i18n';
import { toast } from './toast';

const SW_URL = '/hisab-flow/sw.js';
let started = false;
let userAskedRefresh = false;
let prompted = false;

function promptUpdate(worker: ServiceWorker) {
  if (prompted) return;
  prompted = true;
  toast(translate('common.updateReady'), {
    duration: 0,
    action: {
      label: translate('common.refresh'),
      onClick: () => {
        userAskedRefresh = true;
        worker.postMessage({ type: 'SKIP_WAITING' });
      },
    },
  });
}

export function registerServiceWorker(): void {
  if (started || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (location.hostname === 'localhost' && process.env.NODE_ENV === 'development') return;
  started = true;

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Only reload when the user tapped "Refresh" (not on the very first install's clients.claim()).
    if (reloading || !userAskedRefresh) return;
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker
    .register(SW_URL, { scope: '/hisab-flow/' })
    .then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) promptUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          // "installed" with an existing controller = an update (not the first install)
          if (nw.state === 'installed' && navigator.serviceWorker.controller) promptUpdate(nw);
        });
      });
      // check for updates when the app comes back to the foreground
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch(() => {});
}
