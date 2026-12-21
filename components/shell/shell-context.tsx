'use client';

// Lets any screen open the Add / Voice sheets, switch tab, or jump into a More page,
// without prop-drilling through every component.

import { createContext, useContext } from 'react';
import type { Transaction, TransactionType } from '@/lib/types';
import type { MorePageId } from './more-page';

export type Tab = 'home' | 'history' | 'stats' | 'more';

export interface AddOpts {
  editingTx?: Transaction | null;
  defaultDate?: string;
  defaultType?: TransactionType | 'udhaar';
  startInBulk?: boolean;
  /** quick-repeat long-press: open pre-filled, not saved until the user confirms */
  prefill?: { debtDir?: 'lent' | 'borrowed'; note?: string; title: string; amount: number; categoryId?: number; accountId?: number; type?: TransactionType };
}

export interface VoiceOpts {
  autoStart?: boolean;
  initialText?: string;
  /** FAB hold-to-talk: keep listening until the FAB is released */
  holdToTalk?: boolean;
}

export interface HistoryIntent {
  focusSearch?: boolean;
  day?: string;
  /** changes every request so the same intent can be sent twice */
  nonce: number;
}

export interface ShellApi {
  openAdd: (o?: AddOpts) => void;
  openVoice: (o?: VoiceOpts) => void;
  openMore: (page: MorePageId) => void;
  goTab: (tab: Tab) => void;
  openHistory: (intent?: Omit<HistoryIntent, 'nonce'>) => void;
  historyIntent: HistoryIntent | null;
  /** false while the lock screen or a sheet is up */
  tipsEnabled: boolean;
}

const noop = () => {};

export const ShellContext = createContext<ShellApi>({
  openAdd: noop,
  openVoice: noop,
  openMore: noop,
  goTab: noop,
  openHistory: noop,
  historyIntent: null,
  tipsEnabled: false,
});

export function useShell(): ShellApi {
  return useContext(ShellContext);
}
