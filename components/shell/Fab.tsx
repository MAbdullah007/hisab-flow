'use client';

// Centre FAB: tap = Add sheet, hold >= 350 ms = voice (mic badge shows the hidden power).

import React, { useRef } from 'react';
import { Mic, Plus } from 'lucide-react';
import { warmAdd } from './externals';
import { Tip } from '@/components/ui/Tip';
import { useT } from '@/lib/i18n';

const HOLD_MS = 350;

export function Fab({
  onTap,
  onHold,
  onRelease,
  tipsEnabled,
  className = '',
}: {
  onTap: () => void;
  onHold: () => void;
  /** finger lifted after a hold (hold-to-talk: stop listening) */
  onRelease?: () => void;
  tipsEnabled: boolean;
  className?: string;
}) {
  const t = useT();
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const clear = () => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        data-hf-fab=""
        aria-label={t('home.fabLabel')}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          warmAdd();
          fired.current = false;
          clear();
          // keep receiving pointerup even when the voice sheet opens on top of the FAB
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* older browsers */
          }
          timer.current = window.setTimeout(() => {
            timer.current = null;
            fired.current = true;
            onHold();
          }, HOLD_MS);
        }}
        onPointerUp={() => {
          clear();
          if (fired.current) onRelease?.();
        }}
        onPointerCancel={() => {
          clear();
          if (fired.current) onRelease?.();
        }}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (fired.current) {
            fired.current = false;
            return;
          }
          onTap();
        }}
        className="relative w-14 h-14 rounded-[20px] bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20
          flex items-center justify-center select-none [-webkit-touch-callout:none] [touch-action:manipulation]
          active:scale-95 transition-transform duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
      >
        <Plus className="w-7 h-7" strokeWidth={2} />
        <span
          aria-hidden="true"
          className="absolute -top-1 -end-1 w-6 h-6 rounded-full bg-white text-emerald-700 border-2 border-emerald-600 flex items-center justify-center dark:bg-slate-900 dark:text-emerald-400"
        >
          <Mic className="w-3 h-3" strokeWidth={2.25} />
        </span>
      </button>
      <Tip id="fab-voice" text={t('home.tipFabVoice')} side="top" align="center" enabled={tipsEnabled} delay={600} />
    </div>
  );
}
