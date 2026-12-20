'use client';

import { useEffect, useState } from 'react';
import type { AppData } from '@/lib/app-data';
import { localDate, localTime } from '@/lib/date';
import { useT } from '@/lib/i18n';
import { useShell } from '@/components/shell/shell-context';

export function DailyCheck({data}: {data: AppData}) {
  const t = useT();
  const shell = useShell();
  const s = data.settings;
  const [time,setTime] = useState(localTime);
  useEffect(() => {
    if (!s.dailyCheck) return;
    const timer = setInterval(() => setTime(localTime()), 30000);
    return () => clearInterval(timer);
  },[s.dailyCheck]);
  const day = localDate();
  const name = s.profileName || t('more.defaultProfile');
  const due = s.dailyCheck && time >= s.dailyCheck && !s.noSpend?.includes(day)
    && !data.transactions.some(tx => tx.date === day && tx.type === 'expense');
  if (!due && !s.greeting) return null;
  return <button className="flex min-h-11 items-center gap-2 rounded-2xl bg-emerald-50 px-3 py-2 text-start text-sm font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
    onClick={() => due ? shell.openAdd({defaultType:'expense'}) : shell.openMore('settings')}>
    {s.avatar && <span className="size-8 rounded-full bg-cover" style={{backgroundImage: "url("+s.avatar+")"}} />}
    {t(due ? 'home.askDay' : 'home.greetName',{name})}
  </button>;
}
