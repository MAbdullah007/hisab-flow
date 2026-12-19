// Phone/browser BACK button support, like a native app.
// Anything that "opens on top" (a sheet, a More sub-page, a non-Home tab) calls pushBack(close):
// one history entry is pushed (same URL, no query junk). Pressing back pops it and runs close().
// Closing in the UI (X, swipe, backdrop, Done) calls the returned release(): the entry is removed
// with history.back() and that popstate is ignored, so there is never a double-back or a stuck entry.
// Entries are anonymous (all the same URL), so releasing one from the middle of the stack is fine:
// only the count of our entries must match the count of history entries above the base.

interface Entry {
  /** fromBack = true when the back button already removed the history entry */
  close: (fromBack: boolean) => void;
  /** Escape key also closes it (sheets, confirm dialogs) when it is the top layer */
  escape: boolean;
  /** higher closes first; same level = newest first. Tabs use 0, everything else 1. */
  level: number;
}

/** The layer back/Escape should close: highest level, newest among equals. */
function topIndex(): number {
  let best = -1;
  for (let i = 0; i < stack.length; i++) if (best < 0 || stack[i].level >= stack[best].level) best = i;
  return best;
}

const stack: Entry[] = [];
/** history.back() calls we made ourselves; their popstate must not close anything */
let ignorePops = 0;
/** pushes requested while our own back() is still in flight (pushing then would race the traversal) */
let deferredPushes = 0;
let listening = false;

function rawPush() {
  try {
    window.history.pushState({ hfBack: true }, '');
  } catch {
    // some embedded browsers block history writes; back simply leaves the page then
  }
}

function onPopState() {
  if (ignorePops > 0) {
    ignorePops -= 1;
    if (ignorePops === 0) {
      while (deferredPushes > 0) {
        deferredPushes -= 1;
        rawPush();
      }
    }
    return;
  }
  // The user pressed back: the browser already removed one entry; close the top layer.
  const i = topIndex();
  const top = i >= 0 ? stack.splice(i, 1)[0] : undefined;
  if (top) {
    try {
      top.close(true);
    } catch (err) {
      console.warn('[HisabFlow] back handler failed', err);
    }
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const top = stack[topIndex()];
  if (!top?.escape) return;
  e.preventDefault();
  e.stopPropagation();
  // the layer's own release() removes the history entry once it really closes
  top.close(false);
}

function ensureListening() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('popstate', onPopState);
  window.addEventListener('keydown', onKeyDown);
}

/** Register a layer that the back button should close. Returns release() for closing it from the UI. */
export function pushBack(close: (fromBack: boolean) => void, opts: { escape?: boolean; level?: number } = {}): () => void {
  if (typeof window === 'undefined') return () => {};
  ensureListening();
  const entry: Entry = { close, escape: !!opts.escape, level: opts.level ?? 1 };
  stack.push(entry);
  if (ignorePops > 0) deferredPushes += 1;
  else rawPush();
  return () => {
    const i = stack.indexOf(entry);
    if (i < 0) return; // already popped by the back button
    stack.splice(i, 1);
    if (deferredPushes > 0) {
      deferredPushes -= 1; // its entry was never written
      return;
    }
    ignorePops += 1;
    try {
      window.history.back();
    } catch {
      ignorePops -= 1;
    }
  };
}

/** Number of open layers (for tests / debugging). */
export function backDepth(): number {
  return stack.length;
}
