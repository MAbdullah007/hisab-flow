import { localDate } from './date';
import type { Account, Budget, Category, TitleSuggestion, Transaction, TransactionType } from './types';

export function formatReadableDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function getTitleSuggestions(
  query: string,
  transactions: Transaction[],
  filterType?: TransactionType,
  limit = 8
): TitleSuggestion[] {
  const map = new Map<string, TitleSuggestion & { lastCreatedAt: number }>();

  for (const tx of transactions) {
    if (filterType && tx.type !== filterType) continue;
    const cleanTitle = tx.title.trim();
    if (!cleanTitle) continue;
    const key = cleanTitle.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        title: cleanTitle,
        count: 1,
        lastAmount: tx.amount,
        categoryId: tx.categoryId,
        accountId: tx.accountId,
        type: tx.type,
        lastCreatedAt: tx.createdAt,
      });
    } else {
      existing.count += 1;
      if (tx.createdAt >= existing.lastCreatedAt) {
        existing.title = cleanTitle;
        existing.lastAmount = tx.amount;
        existing.categoryId = tx.categoryId;
        existing.accountId = tx.accountId;
        existing.lastCreatedAt = tx.createdAt;
      }
    }
  }

  const q = query.trim().toLowerCase();
  const all = Array.from(map.values());

  const filtered = q
    ? all.filter((item) => item.title.toLowerCase().includes(q))
    : all;

  filtered.sort((a, b) => {
    if (q) {
      const aStarts = a.title.toLowerCase().startsWith(q) ? 1 : 0;
      const bStarts = b.title.toLowerCase().startsWith(q) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
    }
    if (b.count !== a.count) return b.count - a.count;
    return b.lastCreatedAt - a.lastCreatedAt;
  });

  return filtered
    .slice(0, limit)
    .map(({ title, count, lastAmount, categoryId, accountId, type }) => ({ title, count, lastAmount, categoryId, accountId, type }));
}

/**
 * @deprecated Home voice command (old RecordsView). Now a thin wrapper over the v7 voice engine
 * (lib/voice, loaded lazily): parses, applies add/delete/edit/udhaar in one transaction and returns
 * the Roman Urdu summary (or the answer for questions). New code: components/voice/VoiceSheet.
 */
export async function executeHomeVoiceCommand(
  transcript: string,
  transactions: Transaction[],
  categories: Category[],
  accounts: Account[],
  _budgets: Budget[],
  currency = 'Rs'
): Promise<string> {
  void _budgets;
  const voice = await import('./voice');
  const { db } = await import('./db');
  const debts = await db.debts.toArray().catch(() => []);
  const plan = voice.parseVoice(transcript, { categories, accounts, transactions, debts, today: localDate(), currency });
  const answers = plan.intents.flatMap((i) => (i.kind === 'question' ? [i.answer] : i.kind === 'unknown' ? [i.message] : []));
  if (plan.intents.every((i) => i.kind === 'question' || i.kind === 'unknown')) return answers.join(' ');
  const res = await voice.applyVoicePlan(plan);
  return [res.summary, ...answers].filter(Boolean).join(' ');
}

export interface AIInsight {
  id: string;
  kind: 'spike' | 'forecast' | 'budget';
  title: string;
  detail: string;
}

/**
 * Generates 100% free, offline AI spending insights from local IndexedDB data.
 */
export function computeAIInsights(
  transactions: Transaction[],
  categories: Category[],
  budgets: Budget[],
  currency = 'Rs'
): AIInsight[] {
  const insights: AIInsight[] = [];
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const dayOfMonth = Math.max(1, now.getDate());
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const remainingDays = Math.max(1, daysInMonth - dayOfMonth + 1);

  const thisMonth = `${y}-${String(m + 1).padStart(2, '0')}`;
  const prevDt = new Date(y, m - 1, 1);
  const lastMonth = `${prevDt.getFullYear()}-${String(prevDt.getMonth() + 1).padStart(2, '0')}`;

  const thisExp = transactions.filter(
    (t) => t.type === 'expense' && t.date.startsWith(thisMonth)
  );
  const lastExp = transactions.filter(
    (t) => t.type === 'expense' && t.date.startsWith(lastMonth)
  );

  const totalThisMonth = thisExp.reduce((s, t) => s + t.amount, 0);

  // 1. Spending Spike Alert (highest % increase vs last month)
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const thisByCat = new Map<number, number>();
  const lastByCat = new Map<number, number>();
  for (const t of thisExp) {
    if (t.categoryId != null) {
      thisByCat.set(t.categoryId, (thisByCat.get(t.categoryId) ?? 0) + t.amount);
    }
  }
  for (const t of lastExp) {
    if (t.categoryId != null) {
      lastByCat.set(t.categoryId, (lastByCat.get(t.categoryId) ?? 0) + t.amount);
    }
  }

  let topSpike: { name: string; pct: number; cur: number; prev: number } | null = null;
  for (const [catId, cur] of thisByCat.entries()) {
    const prev = lastByCat.get(catId) ?? 0;
    if (prev > 0 && cur > prev) {
      const pct = Math.round(((cur - prev) / prev) * 100);
      if (pct >= 15 && (!topSpike || pct > topSpike.pct)) {
        topSpike = { name: catMap.get(catId) || 'Category', pct, cur, prev };
      }
    }
  }
  if (topSpike) {
    insights.push({
      id: 'spike',
      kind: 'spike',
      title: `Spending Spike: ${topSpike.name} (+${topSpike.pct}%)`,
      detail: `${currency} ${topSpike.cur.toLocaleString()} spent this month vs ${currency} ${topSpike.prev.toLocaleString()} last month.`,
    });
  }

  // 2. Month-End Forecast
  if (totalThisMonth > 0) {
    const dailyAvg = totalThisMonth / dayOfMonth;
    const projected = Math.round(dailyAvg * daysInMonth);
    insights.push({
      id: 'forecast',
      kind: 'forecast',
      title: `Month-End Forecast: ~${currency} ${projected.toLocaleString()}`,
      detail: `Based on your current pace of ${currency} ${Math.round(dailyAvg).toLocaleString()}/day.`,
    });
  }

  // 3. Daily Safe Spend
  const overallBudget = budgets.find((b) => b.categoryId === null)?.amount ?? 0;
  if (overallBudget > 0) {
    const remaining = overallBudget - totalThisMonth;
    if (remaining > 0) {
      const safeDaily = Math.floor(remaining / remainingDays);
      insights.push({
        id: 'budget',
        kind: 'budget',
        title: `Safe Daily Spend: ${currency} ${safeDaily.toLocaleString()}/day`,
        detail: `${currency} ${remaining.toLocaleString()} left across ${remainingDays} remaining days.`,
      });
    } else {
      insights.push({
        id: 'budget',
        kind: 'spike',
        title: `Monthly Budget Exceeded by ${currency} ${Math.abs(remaining).toLocaleString()}`,
        detail: `Your ${currency} ${overallBudget.toLocaleString()} monthly limit has been crossed.`,
      });
    }
  }

  return insights;
}

export function compressReceiptImage(file: File, maxWidth = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
