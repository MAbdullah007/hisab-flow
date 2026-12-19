'use client';

// One place where the shell pulls in screens owned by other agents.
// Heavy screens are lazy (loaded on first use, preloaded in idle time after first paint).

import dynamic from 'next/dynamic';

const loadAdd = () => import('@/components/add/AddSheet');
const loadVoice = () => import('@/components/voice/VoiceSheet');
const loadStats = () => import('@/components/stats/StatsView');
const loadMore = () => import('@/components/more/MoreView');
const loadOnboarding = () => import('@/components/onboarding/Onboarding');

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
export const Onboarding = dynamic(() => loadOnboarding().then((m) => m.Onboarding));

export function preloadExternals(): void {
  void loadAdd().catch(() => {});
  void loadVoice().catch(() => {});
  void loadStats().catch(() => {});
  void loadMore().catch(() => {});
}

export { getQuickRepeats, saveQuickRepeat } from '@/components/add/quick-repeat';
export type { QuickRepeat as QuickRepeatItem } from '@/components/add/quick-repeat';
export { runAutoAdd, undoLastAutoAdd } from '@/lib/auto-add';
