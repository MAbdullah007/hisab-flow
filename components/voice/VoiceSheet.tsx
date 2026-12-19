'use client';

// Voice sheet: speak (or type) one sentence -> confirm card -> saved with Undo.
// Rendered by the app shell (UI-B). Mounts fresh on every open and releases the mic on close.

import React from 'react';
import type { AppData } from '@/lib/app-data';
import { useT } from '@/lib/i18n';
import { Sheet } from '@/components/ui/Sheet';
import { VoicePanel } from './VoicePanel';

export function VoiceSheet({
  open,
  onClose,
  data,
  autoStart = false,
  initialText,
  holdToTalk = false,
  stopSignal,
}: {
  open: boolean;
  onClose: () => void;
  data: AppData;
  /** Start the mic right away (FAB long-press, ?action=voice, mic chip). Default false. */
  autoStart?: boolean;
  /** FAB hold-to-talk: no auto-stop on short pauses; release is sent through stopSignal. */
  holdToTalk?: boolean;
  /** Change the value (e.g. increment on FAB pointerup/pointercancel) to stop listening and parse. */
  stopSignal?: number;
  /** Prefill the text box and parse it immediately (example chips on Home). Multi-line text opens bulk add. */
  initialText?: string;
}) {
  const t = useT();
  if (!open) return null;
  return (
    <Sheet open onClose={onClose} title={t('add.voiceTitle')}>
      <VoicePanel
        data={data}
        autoStart={autoStart}
        initialText={initialText}
        holdToTalk={holdToTalk}
        stopSignal={stopSignal}
        onDone={onClose}
      />
    </Sheet>
  );
}
