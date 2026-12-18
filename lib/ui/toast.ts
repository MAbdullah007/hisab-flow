// Tiny toast store (no deps). Render <Toaster /> once (app/page.tsx does it),
// then call toast()/showUndo()/toastError() from anywhere, including non-React code.

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

export interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
  /** ms before auto-dismiss; 0 = sticky until dismissed */
  duration: number;
  action?: ToastAction;
}

export interface ToastOptions {
  kind?: ToastKind;
  duration?: number;
  action?: ToastAction;
}

export const SAVE_FAILED_MSG = 'Save nahi hua, dobara try karein';

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function emit() {
  for (const l of listeners) l(items);
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToasts(): ToastItem[] {
  return items;
}

export function dismissToast(id: number): void {
  const t = timers.get(id);
  if (t) clearTimeout(t);
  timers.delete(id);
  const before = items.length;
  items = items.filter((i) => i.id !== id);
  if (items.length !== before) emit();
}

/** Show a toast. Returns its id (for dismissToast). */
export function toast(message: string, opts: ToastOptions = {}): number {
  const id = nextId++;
  const duration = opts.duration ?? (opts.action ? 5000 : 3000);
  const item: ToastItem = { id, message, kind: opts.kind ?? 'info', duration, action: opts.action };
  // keep at most 3 on screen
  items = [...items, item].slice(-3);
  emit();
  if (duration > 0) {
    timers.set(
      id,
      setTimeout(() => dismissToast(id), duration)
    );
  }
  return id;
}

export function toastError(message: string = SAVE_FAILED_MSG): number {
  return toast(message, { kind: 'error', duration: 4000 });
}

/**
 * Toast with an UNDO button (default 5 s). `undo` runs if the user taps it.
 * DB errors inside undo are caught and shown as an error toast.
 */
export function showUndo(
  message: string,
  undo: () => void | Promise<void>,
  opts: { duration?: number; label?: string } = {}
): number {
  return toast(message, {
    kind: 'info',
    duration: opts.duration ?? 5000,
    action: {
      label: opts.label ?? 'UNDO',
      onClick: async () => {
        try {
          await undo();
          toast('Wapas aa gaya', { kind: 'success', duration: 1800 });
        } catch {
          toastError();
        }
      },
    },
  });
}

/**
 * Run a DB write; on failure show "Save nahi hua, dobara try karein" and return undefined.
 * Usage: await safeWrite(() => db.accounts.update(id, patch));
 */
export async function safeWrite<T>(
  fn: () => Promise<T>,
  errorMessage: string = SAVE_FAILED_MSG
): Promise<T | undefined> {
  try {
    return await fn();
  } catch (err) {
    console.warn('[HisabFlow] write failed', err);
    toastError(errorMessage);
    return undefined;
  }
}

/** Like safeWrite but resolves to true on success, false on failure (error toast shown). */
export async function tryWrite(
  fn: () => Promise<unknown>,
  errorMessage: string = SAVE_FAILED_MSG
): Promise<boolean> {
  try {
    await fn();
    return true;
  } catch (err) {
    console.warn('[HisabFlow] write failed', err);
    toastError(errorMessage);
    return false;
  }
}
