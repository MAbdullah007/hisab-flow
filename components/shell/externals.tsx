'use client';

// One place where the shell pulls in screens owned by other agents.
// Heavy screens are lazy (loaded on first use, preloaded in idle time after first paint).

import dynamic from 'next/dynamic';

const loadAdd = () => import('@/components/add/AddSheet');
export const warmAdd = () => { void loadAdd().catch(() => {}); };
const loadVoice = () => import('@/components/voice/VoiceSheet');
const loadStats = () => import('@/components/stats/StatsView');
const loadMore = () => import('@/components/more/MoreView');

function Skeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      {[96, 180, 140].map((h, i) => (
        <div
          key={i}
          className="rounded-[22px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 motion-safe:animate-pulse"
          style={{ height: h }}
        />
      ))}
    </div>
  );
}

export const AddSheet = dynamic(() => loadAdd().then((m) => m.AddSheet));
export const VoiceSheet = dynamic(() => loadVoice().then((m) => m.VoiceSheet));
export const StatsView = dynamic(() => loadStats().then((m) => m.StatsView), { loading: Skeleton });
export const MoreView = dynamic(() => loadMore().then((m) => m.MoreView), { loading: Skeleton });

export function preloadExternals(): void {
  void loadAdd().catch(() => {});
  void loadVoice().catch(() => {});
  // Charts and More stay split until requested. The service worker caches them for offline use.
}

export { getQuickRepeats, saveQuickRepeat } from '@/components/add/quick-repeat';
export type { QuickRepeat as QuickRepeatItem } from '@/components/add/quick-repeat';
export { runAutoAdd, undoLastAutoAdd } from '@/lib/auto-add';
