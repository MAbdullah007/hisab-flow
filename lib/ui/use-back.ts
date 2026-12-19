'use client';

import { useEffect, useRef } from 'react';
import { pushBack } from './back-stack';

/**
 * While `active` is true, the phone/browser back button calls onBack() instead of leaving the page.
 * When `active` turns false by other means (X, swipe, tab tap), the history entry is removed again.
 * If onBack() does not actually close the layer (e.g. it asks first), the entry is put back.
 * `escape: true` makes the Escape key close it too while it is the top layer.
 */
export function useBackHandler(active: boolean, onBack: () => void, opts: { escape?: boolean; level?: number } = {}): void {
  const ref = useRef(onBack);
  const escape = !!opts.escape;
  const level = opts.level ?? 1;
  useEffect(() => {
    ref.current = onBack;
  }, [onBack]);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    let release = () => {};
    const register = () => {
      release = pushBack((fromBack) => {
        ref.current();
        // still open a moment later = the close was refused: guard the back button again
        if (fromBack)
          window.setTimeout(() => {
            if (alive) register();
          }, 80);
      }, { escape, level });
    };
    register();
    return () => {
      alive = false;
      release();
    };
  }, [active, escape, level]);
}
