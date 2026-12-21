// PIN hashing + lockout policy.
// New hashes: "pbkdf2$<iterations>$<base64 hash>" with a random per-device salt in settings.pinSalt.
// Old hashes (v1-v6): 64-char hex SHA-256 of "mt-pin:<pin>" — verified once, then upgraded.

import type { AppSettings } from './types';

export const PIN_ITERATIONS = 150_000;
export const PIN_MAX_FREE_TRIES = 5;
/** Re-lock when the app was in the background longer than this. */
export const RELOCK_AFTER_MS = 60_000;

export function isValidPin(pin: string): boolean {
  return /^(\d{4}|\d{6})$/.test(pin);
}

function toB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function legacySha256(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`mt-pin:${pin}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function pbkdf2(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256
  );
  return toB64(bits);
}

/** Constant-time-ish string compare. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface PinHashRecord {
  pinHash: string;
  pinSalt: string;
  pinLength: 4 | 6;
}

/** Hash a new PIN with a fresh random salt. */
export async function createPinHash(pin: string): Promise<PinHashRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(pin, salt, PIN_ITERATIONS);
  return {
    pinHash: `pbkdf2$${PIN_ITERATIONS}$${hash}`,
    pinSalt: toB64(salt),
    pinLength: pin.length === 6 ? 6 : 4,
  };
}

export interface VerifyResult {
  ok: boolean;
  /** Present when an old SHA-256 hash matched: save this to settings to upgrade. */
  upgrade?: PinHashRecord;
}

export async function verifyPin(
  pin: string,
  settings: Pick<AppSettings, 'pinHash' | 'pinSalt'>
): Promise<VerifyResult> {
  const stored = settings.pinHash;
  if (!stored) return { ok: true };
  if (stored.startsWith('pbkdf2$')) {
    const [, iterStr, hash] = stored.split('$');
    if (!settings.pinSalt || !hash) return { ok: false };
    const iterations = Number(iterStr);
    if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > 1000000) return {ok:false};
    try {
      const candidate = await pbkdf2(pin, fromB64(settings.pinSalt), iterations);
      return { ok: safeEqual(candidate, hash) };
    } catch { return {ok:false}; }
  }
  // legacy
  const legacy = await legacySha256(pin);
  if (!safeEqual(legacy, stored)) return { ok: false };
  return { ok: true, upgrade: await createPinHash(pin) };
}

/** Expected PIN length for the lock screen. */
export function pinLengthOf(settings: Pick<AppSettings, 'pinHash' | 'pinLength'>): 4 | 6 {
  if (!settings.pinHash?.startsWith('pbkdf2$')) return 4;
  return settings.pinLength === 6 ? 6 : 4;
}

/** Lock duration after `fails` wrong tries: 0 for the first 4, then 30 s, 60 s, 2 min ... max 30 min. */
export function lockoutMsFor(fails: number): number {
  if (fails < PIN_MAX_FREE_TRIES) return 0;
  return Math.min(30_000 * 2 ** (fails - PIN_MAX_FREE_TRIES), 30 * 60_000);
}
