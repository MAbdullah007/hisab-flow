// Imperative confirm sheet (no deps). Render <ConfirmHost /> once (app/page.tsx does it).
//   if (await confirmSheet({ title: 'Delete?', tone: 'danger' })) { ... }
//   const target = await chooseSheet({ title, choices: { label, options, defaultValue } });

export interface ConfirmChoiceOption {
  value: string;
  label: string;
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  /** Optional select shown in the sheet (e.g. "move entries to"). */
  choices?: {
    label: string;
    options: ConfirmChoiceOption[];
    defaultValue?: string;
  };
  /** User must type this exact text (e.g. "RESET") before confirm is enabled. */
  typeToConfirm?: string;
  /** Hide the confirm button (info-only sheet). */
  hideConfirm?: boolean;
  /** Ask for a password; the result value is the password. `repeatLabel` asks twice and requires a match. */
  password?: { label: string; repeatLabel?: string; minLength: number; hint?: string };
  /** Ask for one line of text (in-app, instead of window.prompt); the result value is the text. */
  text?: { label: string; inputMode?: 'text' | 'tel' | 'numeric'; placeholder?: string; hint?: string; maxLength?: number };
}

export interface ConfirmResult {
  ok: boolean;
  value?: string;
}

export interface ConfirmRequest {
  id: number;
  options: ConfirmOptions;
  resolve: (r: ConfirmResult) => void;
}

type Listener = (req: ConfirmRequest | null) => void;

let current: ConfirmRequest | null = null;
const queue: ConfirmRequest[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l(current);
}

export function subscribeConfirm(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getConfirmRequest(): ConfirmRequest | null {
  return current;
}

export function openConfirm(options: ConfirmOptions): Promise<ConfirmResult> {
  return new Promise((resolve) => {
    const req: ConfirmRequest = {
      id: nextId++,
      options,
      resolve: (r) => {
        resolve(r);
        current = queue.shift() ?? null;
        emit();
      },
    };
    if (current) queue.push(req);
    else {
      current = req;
      emit();
    }
  });
}

/** Resolves true when the user confirms. */
export async function confirmSheet(options: ConfirmOptions): Promise<boolean> {
  const r = await openConfirm(options);
  return r.ok;
}

/** Resolves the typed password, or null when cancelled. */
export async function passwordSheet(options: ConfirmOptions & { password: NonNullable<ConfirmOptions['password']> }): Promise<string | null> {
  const r = await openConfirm(options);
  return r.ok && r.value ? r.value : null;
}

/** In-app replacement for window.prompt: resolves the typed text ('' allowed), or null when cancelled. */
export async function textSheet(options: ConfirmOptions & { text: NonNullable<ConfirmOptions['text']> }): Promise<string | null> {
  const r = await openConfirm(options);
  return r.ok ? r.value ?? '' : null;
}

/** Resolves the chosen option value, or null when cancelled. */
export async function chooseSheet(
  options: ConfirmOptions & { choices: NonNullable<ConfirmOptions['choices']> }
): Promise<string | null> {
  const r = await openConfirm(options);
  return r.ok ? r.value ?? options.choices.defaultValue ?? options.choices.options[0]?.value ?? null : null;
}
