'use client';

// Full-screen photo viewer: pinch or double-tap to zoom, drag to move, X or Esc to close.
import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function ImageViewer({ src, alt, closeLabel, onClose }: { src: string; alt: string; closeLabel: string; onClose: () => void }) {
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ d: number; s: number } | null>(null);
  const lastTap = useRef(0);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

  const zoomTo = (s: number) => setView(v => (s <= 1 ? { s: 1, x: 0, y: 0 } : { ...v, s: clamp(s, 1, 5) }));

  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      start.current = { d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s };
    } else if (pts.current.size === 1) {
      const now = Date.now();
      if (now - lastTap.current < 300) zoomTo(view.s > 1 ? 1 : 2.5);
      lastTap.current = now;
    }
  };
  const move = (e: React.PointerEvent) => {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pts.current.set(e.pointerId, cur);
    if (pts.current.size === 2 && start.current) {
      const [a, b] = [...pts.current.values()];
      const st = start.current;
      zoomTo(st.s * (Math.hypot(a.x - b.x, a.y - b.y) / st.d));
    } else if (pts.current.size === 1) {
      setView(v => (v.s > 1 ? { ...v, x: v.x + cur.x - prev.x, y: v.y + cur.y - prev.y } : v));
    }
  };
  const up = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) start.current = null;
  };

  const btn = 'grid size-11 place-items-center rounded-full bg-white/15 text-white active:bg-white/25';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-[80] flex flex-col bg-black/95">
      <div className="flex shrink-0 justify-end gap-2 p-3" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <button type="button" aria-label="Zoom out" className={btn} onClick={() => zoomTo(view.s / 1.5)}><ZoomOut size={20} /></button>
        <button type="button" aria-label="Zoom in" className={btn} onClick={() => zoomTo(view.s * 1.5)}><ZoomIn size={20} /></button>
        <button ref={closeRef} type="button" aria-label={closeLabel} className={btn} onClick={onClose}><X size={22} /></button>
      </div>
      <div className="relative min-h-0 flex-1 touch-none overflow-hidden" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local data: URL */}
        <img src={src} alt={alt} draggable={false}
          className="absolute inset-0 m-auto max-h-full max-w-full select-none object-contain"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }} />
      </div>
    </div>,
    document.body,
  );
}
