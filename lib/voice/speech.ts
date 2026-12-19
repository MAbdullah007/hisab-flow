// Small wrapper around the Web Speech API. No React. Browser only.
// Default lang 'en-IN' (handles Pakistani Roman Urdu + English better than en-US); 'ur-PK' returns Urdu script,
// which tokenize() transliterates.
import { joinSegments } from './normalize.ts';

export type SpeechErrorCode =
  | 'not-supported' // no SpeechRecognition in this browser (Firefox, some WebViews)
  | 'permission-denied' // mic permission refused
  | 'blocked' // browser blocks the speech service (Brave, insecure page, policy)
  | 'network' // speech service unreachable (offline)
  | 'no-speech' // nothing heard
  | 'audio-capture' // no microphone
  | 'aborted'
  | 'unknown';

export interface ListenOptions {
  lang?: string; // 'en-IN' (default) | 'ur-PK' | any BCP-47
  silenceMs?: number; // auto-stop after this much silence once something was heard (default 2500)
  noSpeechMs?: number; // give up if nothing heard (default 7000)
  maxMs?: number; // hard cap (default 30000)
  onStart?: () => void;
  onInterim?: (text: string) => void; // live text while speaking
  onFinal?: (text: string, alternatives: string[]) => void; // once, when listening ends with text
  onError?: (code: SpeechErrorCode, message: string) => void;
  onEnd?: () => void; // always last
}

export interface ListenHandle {
  stop: () => void; // stop and deliver what was heard
  abort: () => void; // stop and drop
}

interface RecAlt { transcript: string }
interface RecResult { isFinal: boolean; length: number; [i: number]: RecAlt }
interface RecEvent { resultIndex: number; results: { length: number; [i: number]: RecResult } }
interface Rec {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart?: (() => void) | null;
}
type RecCtor = new () => Rec;

function getCtor(): RecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** iPhone / iPad / iPod, including iPadOS that reports itself as a Mac. */
function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true;
  return navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
}

export function isSpeechSupported(): boolean {
  return getCtor() != null;
}

function isBrave(): boolean {
  return typeof navigator !== 'undefined' && !!(navigator as unknown as { brave?: unknown }).brave;
}

/** Roman Urdu message for an error code (for toasts). */
export function speechErrorMessage(code: SpeechErrorCode): string {
  switch (code) {
    case 'not-supported': return 'Is browser mein voice nahi chalti. Chrome ya Edge use karein, ya likh kar entry karein.';
    case 'permission-denied': return 'Mic ki ijazat nahi mili. Browser settings mein mic allow karein.';
    case 'blocked': return 'Browser ne voice service band ki hui hai (Brave mein yeh hota hai). Chrome use karein ya likh kar entry karein.';
    case 'network': return 'Voice ke liye internet chahiye. Internet check karein, ya likh kar entry karein.';
    case 'no-speech': return 'Kuch sunai nahi diya. Dobara bolein.';
    case 'audio-capture': return 'Mic nahi mila. Mic connect karein.';
    case 'aborted': return 'Voice band kar di gayi.';
    default: return 'Voice mein masla aaya. Dobara koshish karein.';
  }
}

function mapError(err: string): SpeechErrorCode {
  switch (err) {
    case 'not-allowed':
      return typeof window !== 'undefined' && !window.isSecureContext ? 'blocked' : 'permission-denied';
    case 'service-not-allowed':
      return 'blocked';
    case 'network':
      return isBrave() ? 'blocked' : 'network';
    case 'no-speech':
      return 'no-speech';
    case 'audio-capture':
      return 'audio-capture';
    case 'aborted':
      return 'aborted';
    default:
      return 'unknown';
  }
}

/** Start listening. Returns a handle; callbacks deliver interim text, final text, and clean error codes. */
export function startListening(opts: ListenOptions = {}): ListenHandle {
  const Ctor = getCtor();
  const silenceMs = opts.silenceMs ?? 2500;
  const noSpeechMs = opts.noSpeechMs ?? 7000;
  const maxMs = opts.maxMs ?? 30000;
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    clearTimers();
    opts.onEnd?.();
  };
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let noSpeechTimer: ReturnType<typeof setTimeout> | undefined;
  let maxTimer: ReturnType<typeof setTimeout> | undefined;
  const clearTimers = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    if (noSpeechTimer) clearTimeout(noSpeechTimer);
    if (maxTimer) clearTimeout(maxTimer);
  };

  if (!Ctor) {
    queueMicrotask(() => {
      opts.onError?.('not-supported', speechErrorMessage('not-supported'));
      finish();
    });
    return { stop: () => {}, abort: () => {} };
  }
  const rec = new Ctor();
  const android = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
  const ios = isIOS();
  rec.lang = opts.lang || 'en-IN';
  rec.interimResults = true;
  // Android Chrome and iOS Safari repeat / re-send results in continuous mode
  rec.continuous = !android && !ios;
  rec.maxAlternatives = 3;

  let text = '';
  // Browsers (Android Chrome above all) end recognition at the first short pause. While the user is
  // still inside the silence window we restart and keep what was said, so a long multi-entry
  // sentence is heard in full.
  let committed = '';
  let stopping = false;
  let lastHeardAt = 0;
  let restarts = 0;
  const startedAt = Date.now();
  let alternatives: string[] = [];
  let heard = false;
  let dropped = false;
  let errored = false;
  let restartFailed = false;

  const armSilence = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => safeStop(), silenceMs);
  };
  const safeStop = () => {
    stopping = true;
    try { rec.stop(); } catch { /* already stopped */ }
  };

  rec.onstart = () => {
    if (restarts > 0) return; // a silent restart: timers are already running
    opts.onStart?.();
    noSpeechTimer = setTimeout(() => {
      if (!heard) {
        errored = true;
        opts.onError?.('no-speech', speechErrorMessage('no-speech'));
        try { rec.abort(); } catch { /* ignore */ }
      }
    }, noSpeechMs);
    maxTimer = setTimeout(() => safeStop(), maxMs);
  };
  rec.onresult = (e) => {
    heard = true;
    if (noSpeechTimer) clearTimeout(noSpeechTimer);
    // rebuild from all results: robust against duplicated / revised segments
    const parts: string[] = [];
    for (let i = 0; i < e.results.length; i++) parts.push(e.results[i][0]?.transcript ?? '');
    lastHeardAt = Date.now();
    // iOS Safari may return every growing prefix as its own result, or repeat the text after a restart
    text = joinSegments(committed, parts);
    const last = e.results[e.results.length - 1];
    if (last && last.length > 1) {
      const head = joinSegments(committed, parts.slice(0, -1));
      alternatives = [];
      for (let k = 1; k < last.length; k++) alternatives.push(`${head} ${last[k].transcript}`.replace(/\s+/g, ' ').trim());
    }
    opts.onInterim?.(text);
    armSilence();
  };
  rec.onerror = (e) => {
    const code = mapError(e.error);
    if (code === 'no-speech' && restarts > 0) return; // pause after a restart: onend decides
    // a restart failed (e.g. iOS "not-allowed" outside a tap): keep what was already heard, onend delivers it
    if (restarts > 0 && text) { restartFailed = true; return; }
    if (code === 'aborted' && (dropped || errored)) return;
    if (code === 'no-speech' && text) return; // we still have text; deliver it
    errored = true;
    opts.onError?.(code, speechErrorMessage(code));
  };
  rec.onend = () => {
    const keepGoing =
      !ios && // iOS only allows start() inside a user gesture: deliver instead of restarting
      !restartFailed &&
      !stopping && !dropped && !errored && heard &&
      Date.now() - lastHeardAt < silenceMs &&
      Date.now() - startedAt < maxMs &&
      restarts < 20;
    if (keepGoing) {
      committed = text;
      restarts++;
      try {
        rec.start();
        return;
      } catch {
        /* could not restart: deliver what we have */
      }
    }
    if (!dropped && !errored && text) opts.onFinal?.(text, alternatives);
    else if (!dropped && !errored && !text) opts.onError?.('no-speech', speechErrorMessage('no-speech'));
    finish();
  };

  try {
    rec.start();
  } catch (err) {
    queueMicrotask(() => {
      opts.onError?.('unknown', (err as Error)?.message || speechErrorMessage('unknown'));
      finish();
    });
  }

  return {
    stop: () => safeStop(),
    abort: () => {
      dropped = true;
      try { rec.abort(); } catch { /* ignore */ }
      finish();
    },
  };
}
