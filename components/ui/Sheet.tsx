'use client';

// Shared bottom sheet used by every screen (Add, Voice, edit, pickers, More pages).
// - Mobile: slides up from the bottom, drag handle, swipe down to close, stays above the keyboard.
// - Desktop (md+): centred dialog, same API.
// - Back button / Escape close it (top sheet first), focus moves into the sheet and returns on close, body scroll is locked.
// - Respects safe-area insets and prefers-reduced-motion. No dependencies.

import { X } from 'lucide-react';
import React, { useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/lib/i18n';
import { useBackHandler } from '@/lib/ui/use-back';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  /** Visible title. Also used as the accessible name. Omit for custom headers (pass ariaLabel). */
  title?: React.ReactNode;
  ariaLabel?: string;
  /** Right side of the header (e.g. an action button). */
  headerAction?: React.ReactNode;
  /** Sticky footer (primary action). Kept above the keyboard. */
  footer?: React.ReactNode;
  /** Non-scrolling block between the header and the scrolling body (e.g. the amount in Add: never scrolls away). */
  pinned?: React.ReactNode;
  children: React.ReactNode;
  /** 'auto' = fit content up to 92vh, 'full' = 92vh always. */
  size?: 'auto' | 'full' | 'screen';
  /** Disable swipe-to-close (e.g. while dragging a slider inside). */
  noSwipe?: boolean;
  className?: string;
}

const panels: HTMLElement[] = [];
const blocked = new Set<HTMLElement>();
let overflow = '';

function isolateTop() {
  for (const el of blocked) el.inert = false;
  blocked.clear();
  let node = panels.at(-1)?.parentElement;
  while (node && node !== document.body) {
    for (const sibling of Array.from(node.parentElement?.children ?? [])) {
      if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
        sibling.inert = true;
        blocked.add(sibling);
      }
    }
    node = node.parentElement;
  }
}

export function useModalFocus(open: boolean, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const previous = document.activeElement;
    if (!panels.length) overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    panels.push(panel);
    isolateTop();
    const initial = panel.querySelector<HTMLElement>('[data-autofocus]') ?? panel;
    if (!panel.contains(document.activeElement)) initial.focus({preventScroll:true});
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || panels.at(-1) !== panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]'))
        .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length);
      const active = document.activeElement;
      if (!items.length || active === panel || !panel.contains(active) ||
        (e.shiftKey ? active === items[0] : active === items.at(-1))) {
        e.preventDefault();
        ((e.shiftKey ? items.at(-1) : items[0]) ?? panel).focus();
      }
    };
    document.addEventListener('keydown', trap);
    return () => {
      document.removeEventListener('keydown', trap);
      const wasTop = panels.at(-1) === panel;
      panels.splice(panels.indexOf(panel), 1);
      isolateTop();
      if (!panels.length) document.documentElement.style.overflow = overflow;
      if (!wasTop) return;
      const top = panels.at(-1);
      if (previous instanceof HTMLElement && previous.isConnected && (!top || top.contains(previous))) previous.focus({preventScroll:true});
      else top?.focus({preventScroll:true});
    };
  }, [open, ref]);
}

export function Sheet({
  open,
  onClose,
  title,
  ariaLabel,
  headerAction,
  footer,
  pinned,
  children,
  size = 'auto',
  noSwipe = false,
  className = '',
}: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const t = useT();
  const dragStart = useRef<number | null>(null);
  const dragY = useRef(0);
  const [kbInset, setKbInset] = useState(0);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Phone back button / browser back / Escape close the top sheet only (lib/ui/back-stack.ts).
  useBackHandler(open, () => onCloseRef.current(), { escape: true });

  useModalFocus(open, panelRef);

  // Keep the sheet above the on-screen keyboard (visualViewport is missing on some old browsers)
  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKbInset(inset > 40 ? inset : 0);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      setKbInset(0);
    };
  }, [open]);

  // When the keyboard finishes opening (the inset grows), bring the focused field back into view.
  useEffect(() => {
    if (!open || !kbInset) return;
    const el = document.activeElement as HTMLElement | null;
    if (el && panelRef.current?.contains(el) && /^(INPUT|TEXTAREA)$/.test(el.tagName)) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [open, kbInset]);

  // A text field that gets focus scrolls into view once the keyboard has opened (never hidden behind it).
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    let timer = 0;
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || !(el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|file|date)$/.test((el as HTMLInputElement).type)))) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 320);
    };
    panel.addEventListener('focusin', onFocus);
    return () => {
      window.clearTimeout(timer);
      panel.removeEventListener('focusin', onFocus);
    };
  }, [open]);

  if (!open) return null;

  const onPointerDown = (e: React.PointerEvent) => {
    if (noSwipe || (e.target as Element).closest('button, input, select, a')) return;
    dragStart.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragStart.current == null) return;
    dragY.current = Math.max(0, e.clientY - dragStart.current);
    const panel = panelRef.current;
    if (panel) {
      panel.style.transition = 'none';
      panel.style.transform = 'translate3d(0,' + dragY.current + 'px,0)';
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (dragStart.current == null) return;
    dragStart.current = null;
    const close = dragY.current > 90 && e.type !== 'pointercancel';
    dragY.current = 0;
    if (panelRef.current) {
      panelRef.current.style.transition = '';
      panelRef.current.style.transform = '';
    }
    if (close) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" role="presentation">
      <div
        className="absolute inset-0 bg-slate-950/45 motion-safe:animate-[hf-fade_150ms_ease-out]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : ariaLabel}
        className={`relative w-full md:max-w-lg flex flex-col bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100
          ${size === 'screen' ? 'rounded-none' : 'rounded-t-[28px]'} md:rounded-[28px] shadow-lg transition-transform duration-150 overscroll-contain
          ${size === 'screen' ? 'md:h-[90dvh]! md:max-h-[90dvh]! md:pt-0!' : 'motion-safe:animate-[hf-sheet-up_140ms_cubic-bezier(0.2,0.8,0.2,1)]'} ${className}`}
        style={{
          maxHeight: `calc(${size === 'screen' ? 100 : 92}dvh - ${kbInset}px)`,
          height: size !== 'auto' ? `calc(${size === 'screen' ? 100 : 92}dvh - ${kbInset}px)` : undefined,
          paddingTop: size === 'screen' ? 'env(safe-area-inset-top)' : undefined,
          marginBottom: kbInset,
          paddingBottom: footer ? undefined : 'env(safe-area-inset-bottom)',
        }}
      >
        {/* Drag handle + header (drag area) */}
        <div
          className="shrink-0 pt-2.5 touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {/* full-screen pages have no handle and square corners: no strip of the page behind at the top */}
          {size !== 'screen' && <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700 md:hidden" aria-hidden="true" />}
          {(title || headerAction) && (
            <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-2">
              {title ? (
                <h2 id={titleId} className="text-lg font-semibold tracking-tight">
                  {title}
                </h2>
              ) : (
                <span />
              )}
              <div className="flex shrink-0 items-center gap-1">
                {headerAction}
                <button aria-label={t('common.close')} type="button" className="size-11 rounded-full text-xl" onClick={onClose}><X className="mx-auto h-5 w-5" strokeWidth={1.75} /></button>
              </div>
            </div>
          )}
        </div>

        {pinned && <div className="shrink-0 px-5 pb-2">{pinned}</div>}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>

        {footer && (
          <div
            className="shrink-0 border-t border-slate-100 dark:border-slate-800 px-5 pt-3"
            style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
