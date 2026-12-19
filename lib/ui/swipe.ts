'use client';

// Horizontal swipe on a card (change month / period) that leaves vertical scrolling native.
// Usage: const swipe = useSwipeX({ onPrev, onNext }); <div {...swipe.handlers} className="[touch-action:pan-y]">
// "Next" = finger moves towards the reading start (left in LTR, right in RTL), like turning a page.
// A real swipe swallows the click that follows it, so taps inside the card still work normally.

import { useRef } from 'react';
import type React from 'react';

const MIN_DX = 48;

export function useSwipeX({ onPrev, onNext, disabled = false }: { onPrev: () => void; onNext: () => void; disabled?: boolean }) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    swiped.current = false;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swiped.current = true;
    const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const towardsStart = rtl ? dx > 0 : dx < 0;
    if (towardsStart) onNext();
    else onPrev();
  };
  const onPointerCancel = () => {
    start.current = null;
  };
  const onClickCapture = (e: React.MouseEvent) => {
    if (swiped.current) {
      swiped.current = false;
      e.stopPropagation();
      e.preventDefault();
    }
  };

  return { handlers: { onPointerDown, onPointerUp, onPointerCancel, onClickCapture } };
}
