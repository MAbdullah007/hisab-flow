'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Check, Copy, MessageCircle, Share2 } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { toast } from '@/lib/ui/toast';
import { Btn, inputCls, mutedCls, smallCls } from '@/components/more/ui';
import { encodeQR, qrPath } from './qr';

const noop = () => () => {};

export function appUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/hisab-flow/`;
}

export function ShareCard() {
  const t = useT();
  const url = useSyncExternalStore(noop, appUrl, () => '');
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const canShare = useSyncExternalStore(noop, () => typeof navigator !== 'undefined' && typeof navigator.share === 'function', () => false);
  const qr = useMemo(() => {
    if (!url) return null;
    const m = encodeQR(url);
    return m ? qrPath(m) : null;
  }, [url]);
  const text = t('more.shareText');

  const share = async () => {
    try {
      await navigator.share({ title: 'HisabFlow', text, url });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) void copy();
    }
  };
  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast(t('more.linkCopied'), { kind: 'success' });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowLink(true); // let the person long-press and copy
    }
  };
  const whatsapp = () => {
    const link = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
    const w = window.open(link, '_blank', 'noopener,noreferrer');
    if (!w) window.location.href = link;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col items-center gap-2">
        {qr ? (
          <svg
            viewBox={`0 0 ${qr.size} ${qr.size}`}
            className="h-44 w-44 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-200 dark:ring-slate-700"
            shapeRendering="crispEdges"
            role="img"
            aria-label={t('more.qrAria')}
          >
            <rect width={qr.size} height={qr.size} fill="#ffffff" />
            <path d={qr.d} fill="#0f172a" />
          </svg>
        ) : (
          <div className="h-44 w-44 rounded-2xl bg-slate-100 dark:bg-slate-800" />
        )}
        <p className={`text-center ${smallCls} ${mutedCls}`}>{t('more.qrHint')}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {canShare ? (
          <Btn onClick={share}>
            <Share2 className="h-5 w-5" strokeWidth={1.75} /> {t('more.shareBtn')}
          </Btn>
        ) : (
          <Btn onClick={whatsapp}>
            <MessageCircle className="h-5 w-5" strokeWidth={1.75} /> WhatsApp
          </Btn>
        )}
        <Btn variant="secondary" onClick={copy}>
          {copied ? <Check className="h-5 w-5" strokeWidth={2} /> : <Copy className="h-5 w-5" strokeWidth={1.75} />} {t('more.copyLink')}
        </Btn>
      </div>
      {canShare && (
        <Btn variant="ghost" className="w-full" onClick={whatsapp}>
          <MessageCircle className="h-5 w-5" strokeWidth={1.75} /> {t('more.sendWhatsapp')}
        </Btn>
      )}
      {showLink && (
        <input readOnly dir="ltr" value={url} onFocus={(e) => e.currentTarget.select()} aria-label={t('more.copyLink')} className={inputCls} />
      )}
      <p className={`${smallCls} ${mutedCls}`}>{t('more.sharePrivacy')}</p>
    </div>
  );
}
