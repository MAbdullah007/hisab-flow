// Haptic feedback via navigator.vibrate (Android Chrome/Samsung/Edge/Firefox).
// iOS Safari has no vibrate API: every call is a silent no-op there. Never throws.
// Respects settings.haptics !== false: call configureHaptics(settings.haptics !== false) when settings load
// (AddSheet / VoiceSheet do it), or pass `enabled` explicitly.

export type HapticKind = 'tap' | 'save' | 'error' | 'select';

const PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 10,
  select: 8,
  save: [15, 40, 15],
  error: [30, 60, 30],
};

let enabledFlag = true;

/** Global switch, mirrors AppSettings.haptics (undefined = on). */
export function configureHaptics(enabled: boolean | undefined): void {
  enabledFlag = enabled !== false;
}

export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** Fire a short vibration. Safe to call anywhere (SSR, iOS, desktop). */
export function haptic(kind: HapticKind = 'tap', enabled: boolean = enabledFlag): void {
  if (!enabled || !hapticsSupported()) return;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    /* some browsers throw when called without a user gesture - ignore */
  }
}
