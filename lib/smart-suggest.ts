import { COLOR_PALETTE } from './icons';
import { db } from './db';
import type {
  Account,
  Budget,
  Category,
  TitleSuggestion,
  Transaction,
  TransactionType,
} from './types';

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

  return filtered.slice(0, limit).map(({ lastCreatedAt: _unused, ...rest }) => rest);
}

export function parseSmartVoiceEntry(
  transcript: string,
  categories: Category[],
  accounts: Account[]
): {
  amount?: number;
  title: string;
  matchedCategoryId?: number;
  newCategoryName?: string;
  matchedAccountId?: number;
  toAccountId?: number;
  parsedDate?: string;
  typeHint?: TransactionType;
} {
  let working = transcript.trim();
  if (!working) return { title: '' };

  let typeHint: TransactionType | undefined;
  if (/\b(transfer|bhej|bhejo|shift)\b/i.test(working)) {
    typeHint = 'transfer';
  } else if (/\b(income|salary|mila|mile|aaye|kamaya|received|bonus)\b/i.test(working)) {
    typeHint = 'income';
  }

  // Extract Date ("aaj", "kal", "yesterday", "12 december", "5 tarikh")
  let parsedDate: string | undefined;
  const now = new Date();
  if (/\b(yesterday|kal)\b/i.test(working)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    parsedDate = d.toISOString().slice(0, 10);
    working = working.replace(/\b(yesterday|kal|ki\s+date|date)\b/gi, ' ');
  } else if (/\b(parson)\b/i.test(working)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 2);
    parsedDate = d.toISOString().slice(0, 10);
    working = working.replace(/\b(parson|ki\s+date|date)\b/gi, ' ');
  } else if (/\b(today|aaj)\b/i.test(working)) {
    parsedDate = now.toISOString().slice(0, 10);
    working = working.replace(/\b(today|aaj|ki\s+date|date)\b/gi, ' ');
  } else {
    const monthNames: Record<string, number> = {
      jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
      apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
      aug: 7, august: 7, sep: 8, september: 8, oct: 9, october: 9,
      nov: 10, november: 10, dec: 11, december: 11,
    };
    const dmMatch = working.match(
      /\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i
    );
    const mdMatch = working.match(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})\b/i
    );
    const tarikhMatch = working.match(/\b(\d{1,2})\s*(?:tarikh|tareekh)\b/i);

    if (dmMatch) {
      const day = Math.min(31, Math.max(1, parseInt(dmMatch[1], 10)));
      const mon = monthNames[dmMatch[2].toLowerCase()];
      parsedDate = `${now.getFullYear()}-${String(mon + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      working = working.replace(dmMatch[0], ' ');
    } else if (mdMatch) {
      const mon = monthNames[mdMatch[1].toLowerCase()];
      const day = Math.min(31, Math.max(1, parseInt(mdMatch[2], 10)));
      parsedDate = `${now.getFullYear()}-${String(mon + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      working = working.replace(mdMatch[0], ' ');
    } else if (tarikhMatch) {
      const day = Math.min(31, Math.max(1, parseInt(tarikhMatch[1], 10)));
      parsedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      working = working.replace(tarikhMatch[0], ' ');
    }
  }

  // Extract amount
  let amount: number | undefined;
  const numMatch = working.match(/(\d[\d,]*(\.\d+)?)/);
  if (numMatch) {
    const parsed = parseFloat(numMatch[1].replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) amount = parsed;
    working = working.replace(numMatch[0], ' ');
  }

  // Match Accounts
  let matchedAccountId: number | undefined;
  let toAccountId: number | undefined;
  const foundAccounts: number[] = [];
  for (const acc of accounts) {
    const accLower = acc.name.toLowerCase();
    const accWords = accLower.split(/\s+/);
    if (
      working.toLowerCase().includes(accLower) ||
      accWords.some((w) => w.length > 2 && working.toLowerCase().includes(w))
    ) {
      if (acc.id != null) foundAccounts.push(acc.id);
      working = working.replace(new RegExp(acc.name, 'gi'), ' ');
    }
  }
  if (foundAccounts.length >= 1) matchedAccountId = foundAccounts[0];
  if (foundAccounts.length >= 2) toAccountId = foundAccounts[1];

  // Extract explicit "... category" phrase
  let matchedCategoryId: number | undefined;
  let newCategoryName: string | undefined;

  const catPhraseMatch = working.match(
    /(?:in|into|under|to|ki|ke|ka)?\s*([a-zA-Z0-9\s&/-]{2,30}?)\s+(?:ki|ke|ka)?\s*category(?:\s+(?:ke\s+andar|mein|me|main))?/i
  );

  if (catPhraseMatch) {
    const rawCat = catPhraseMatch[1]
      .replace(/\b(add|kar|do|karo|daal|likh|move|yaar|bhai|please|in|into|under|to|ki|ke|ka|mein|me)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (rawCat.length >= 2) {
      const existing = categories.find(
        (c) =>
          c.name.toLowerCase() === rawCat.toLowerCase() ||
          c.name.toLowerCase().includes(rawCat.toLowerCase()) ||
          rawCat.toLowerCase().includes(c.name.toLowerCase())
      );
      if (existing?.id != null) {
        matchedCategoryId = existing.id;
      } else {
        newCategoryName = rawCat
          .split(' ')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
      }
      working = working.replace(catPhraseMatch[0], ' ');
    }
  }

  // Fallback: match existing category name (full or first word like "food" -> "Food & Dining")
  if (!matchedCategoryId && !newCategoryName) {
    const lowerWork = working.toLowerCase();
    for (const cat of categories) {
      const catWords = cat.name.toLowerCase().split(/\s+|&|\//).filter((w) => w.length >= 3);
      if (lowerWork.includes(cat.name.toLowerCase())) {
        matchedCategoryId = cat.id;
        working = working.replace(new RegExp(cat.name, 'gi'), ' ');
        break;
      }
      const matchedWord = catWords.find((w) => new RegExp(`\\b${w}\\b`, 'i').test(lowerWork));
      if (matchedWord) {
        matchedCategoryId = cat.id;
        working = working.replace(new RegExp(`\\b${matchedWord}\\b`, 'gi'), ' ');
        break;
      }
    }
  }

// Comprehensive Pakistani Roman Urdu & English stopwords (covering informal spelling variations)
const ROMAN_URDU_STOPWORDS = new Set([
  'aaj', 'ab', 'abhi', 'acha', 'achha', 'add', 'agar', 'aik', 'ak', 'alag', 'andar', 'and',
  'ap', 'aap', 'apna', 'apne', 'apni', 'apny', 'aur', 'aya', 'aaya', 'aaye', 'aye',
  'baad', 'bad', 'bana', 'banado', 'banao', 'bas', 'bata', 'batao', 'be', 'bhej', 'bhejo',
  'bhi', 'bhai', 'boss', 'category', 'chahiye', 'chahta', 'daal', 'daaldo', 'daalo', 'dal',
  'dalo', 'date', 'de', 'dena', 'do', 'din', 'ek', 'entry', 'expense', 'for', 'from',
  'gaya', 'gayi', 'gyi', 'hai', 'hain', 'han', 'hata', 'hatao', 'hi', 'ho', 'hoga', 'hogi',
  'hoon', 'hun', 'hua', 'hue', 'hui', 'hum', 'in', 'income', 'inr', 'into', 'is', 'iska',
  'iske', 'iski', 'isky', 'itna', 'itne', 'itni', 'jab', 'jana', 'jaye', 'jo', 'ka', 'kab',
  'kahan', 'kal', 'kar', 'kardo', 'karna', 'karo', 'ke', 'keemat', 'kharcha', 'ki', 'kimat',
  'kindly', 'kis', 'kisi', 'kitna', 'kitne', 'kitni', 'ko', 'koi', 'kr', 'krdo', 'kro',
  'kuch', 'kya', 'kyun', 'laga', 'lagalo', 'lagao', 'le', 'lekin', 'lena', 'likh', 'likhdo',
  'likho', 'liye', 'lye', 'main', 'maine', 'me', 'mein', 'mera', 'mere', 'meri', 'mila',
  'mile', 'mjhe', 'mjhy', 'move', 'mujhe', 'na', 'nahi', 'nai', 'ne', 'on', 'or', 'paise',
  'paisa', 'par', 'parson', 'pe', 'pehle', 'phir', 'pkr', 'please', 'plz', 'price', 'qimat',
  'qeemat', 'rakam', 'rakh', 'rakhdo', 'rakho', 'raqam', 'record', 'remove', 'rs', 'rupay',
  'rupaye', 'rupee', 'rupees', 'rupiya', 'saal', 'sab', 'se', 'shift', 'sirf', 'sy', 'tak',
  'tareek', 'tareekh', 'tarikh', 'tha', 'the', 'thi', 'thy', 'to', 'toh', 'transfer', 'tum',
  'under', 'usd', 'uska', 'uske', 'uski', 'usky', 'wala', 'wale', 'wali', 'waly', 'with',
  'wo', 'woh', 'ya', 'yaar', 'ye', 'yeh', 'yesterday', 'today', 'tomorrow',
]);

function stripRomanUrduFillers(text: string): string {
  const words = text
    .replace(/[^\w\s&/-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !ROMAN_URDU_STOPWORDS.has(w.toLowerCase()));
  return words.join(' ').trim();
}

  let cleanTitle = stripRomanUrduFillers(working);

  if (cleanTitle) {
    cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);
  }

  return {
    amount,
    title: cleanTitle || transcript.trim(),
    matchedCategoryId,
    newCategoryName,
    matchedAccountId,
    toAccountId,
    parsedDate,
    typeHint,
  };
}

/**
 * Executes a full Roman Urdu/English voice command from the Home screen:
 * - Add expense / income / transfer (auto-creating missing categories!)
 * - Delete / remove matching recent entry
 * - Move matching entry to another category
 * - Or answer spending/budget questions
 */
export async function executeHomeVoiceCommand(
  transcript: string,
  transactions: Transaction[],
  categories: Category[],
  accounts: Account[],
  budgets: Budget[],
  currency = 'Rs'
): Promise<string> {
  const q = transcript.trim();
  const lower = q.toLowerCase();

  // 1. Delete / Remove command
  if (/\b(delete|remove|hata|hatao|mita)\b/i.test(lower)) {
    const parsed = parseSmartVoiceEntry(q, categories, accounts);
    const targetTitle = parsed.title.toLowerCase();
    const match = transactions
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .find((t) => targetTitle && t.title.toLowerCase().includes(targetTitle));
    if (match?.id != null) {
      await db.transactions.delete(match.id);
      return `Deleted: "${match.title}" (${currency} ${match.amount.toLocaleString()}) hata diya gaya hai.`;
    }
    return `Mujhe "${parsed.title}" naam ki koi recent entry nahi mili delete karne ke liye.`;
  }

  // 2. Move category command
  if (/\b(move|shift|badal|change)\b/i.test(lower)) {
    const parsed = parseSmartVoiceEntry(q, categories, accounts);
    let targetCatId = parsed.matchedCategoryId;
    let targetCatName = categories.find((c) => c.id === targetCatId)?.name || '';
    if (!targetCatId && parsed.newCategoryName) {
      targetCatId = await db.categories.add({
        name: parsed.newCategoryName,
        type: 'expense',
        icon: 'Tag',
        color: COLOR_PALETTE[categories.length % COLOR_PALETTE.length],
      });
      targetCatName = parsed.newCategoryName;
    }
    const targetTitle = parsed.title.toLowerCase();
    const match = transactions
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .find((t) => targetTitle && t.title.toLowerCase().includes(targetTitle));
    if (match?.id != null && targetCatId != null) {
      await db.transactions.update(match.id, { categoryId: targetCatId });
      return `Moved: "${match.title}" ko "${targetCatName}" category mein shift kar diya hai.`;
    }
  }

  // 3. Multi-item OR Single-item Add Expense / Income / Transfer command
  const isQuestion = /\b(kitna|kitne|kitni|batao|bata|how\s+much|what|total)\b/i.test(lower);
  const hasAddVerb = /\b(add|daal|daalo|likh|likho|laga|lagao|lagalo|kardo|kar\s+do|bhej|transfer)\b/i.test(lower);

  // Split by comma, "phir", "uske baad", "then", or "aur"/"and" if multiple segments contain numbers
  const rawSegments = q
    .split(/,|\b(?:phir|uske\s+baad|then|aur|and)\b/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const segmentsWithAmounts = rawSegments.filter((s) => /\d+/.test(s));
  const useMulti = !isQuestion && segmentsWithAmounts.length >= 2;

  if (!isQuestion && (useMulti || hasAddVerb || /\d+/.test(q))) {
    const chunks = useMulti ? segmentsWithAmounts : [q];
    const addedSummaries: string[] = [];
    const liveCategories = [...categories];

    for (const chunk of chunks) {
      const parsed = parseSmartVoiceEntry(chunk, liveCategories, accounts);
      if (!parsed.amount || parsed.amount <= 0) continue;

      const txType: TransactionType = parsed.typeHint || 'expense';
      let catId = parsed.matchedCategoryId;
      let catName = liveCategories.find((c) => c.id === catId)?.name || '';

      if (txType !== 'transfer') {
        if (!catId && parsed.newCategoryName) {
          const newCat = {
            name: parsed.newCategoryName,
            type: txType,
            icon: 'Tag',
            color: COLOR_PALETTE[liveCategories.length % COLOR_PALETTE.length],
          };
          catId = await db.categories.add(newCat);
          liveCategories.push({ ...newCat, id: catId });
          catName = parsed.newCategoryName;
        } else if (!catId) {
          const fallbackCat = liveCategories.find((c) => c.type === txType);
          catId = fallbackCat?.id;
          catName = fallbackCat?.name || 'Other';
        }
      }

      const accId = parsed.matchedAccountId ?? accounts[0]?.id ?? 1;
      const toAccId =
        txType === 'transfer'
          ? parsed.toAccountId ?? accounts[1]?.id ?? accounts[0]?.id ?? 1
          : undefined;
      const txDate = parsed.parsedDate || new Date().toISOString().slice(0, 10);

      await db.transactions.add({
        type: txType,
        amount: parsed.amount,
        title: parsed.title || catName || 'Voice Entry',
        description: '',
        categoryId: txType === 'transfer' ? undefined : catId,
        accountId: accId,
        toAccountId: toAccId,
        date: txDate,
        time: new Date().toTimeString().slice(0, 5),
        createdAt: Date.now(),
      });

      addedSummaries.push(
        `${parsed.title} (${currency} ${parsed.amount.toLocaleString()}${catName ? ` · ${catName}` : ''})`
      );
    }

    if (addedSummaries.length === 0) {
      return `Amount samajh nahi aaya. Bolien e.g. "Chaye add karo 250 rupay".`;
    }
    if (addedSummaries.length === 1) {
      return `Added: ${addedSummaries[0]}`;
    }
    return `Added ${addedSummaries.length} entries: ${addedSummaries.join(', ')}`;
  }

  // 4. Otherwise answer as an AI spending/budget question
  return answerVoiceQuestion(q, transactions, categories, budgets, currency);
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

export function answerVoiceQuestion(
  question: string,
  transactions: Transaction[],
  categories: Category[],
  budgets: Budget[],
  currency = 'Rs'
): string {
  const q = question.toLowerCase().trim();
  const now = new Date();
  const thisMonth = now.toISOString().slice(0, 7);
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

  const monthTx = transactions.filter((t) => t.date.startsWith(thisMonth));
  const lastMonthTx = transactions.filter((t) => t.date.startsWith(lastMonth));

  const isThisYear = /\b(is\s+saal|this\s+year|saal|year)\b/i.test(q);
  const isLastYear = /\b(pichle\s+saal|last\s+year)\b/i.test(q);
  const targetYear = isLastYear ? String(now.getFullYear() - 1) : String(now.getFullYear());
  const yearTx = transactions.filter((t) => t.date.startsWith(targetYear));

  if (
    /\b(total|poora|kul|balance|income|kamai)\b/i.test(q) &&
    !categories.some((c) => q.includes(c.name.toLowerCase()))
  ) {
    const scopeTx = isThisYear || isLastYear ? yearTx : monthTx;
    const scopeLabel = isLastYear
      ? `Pichle saal (${targetYear})`
      : isThisYear
      ? `Is saal (${targetYear})`
      : 'Is mahine';
    const exp = scopeTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const inc = scopeTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const bal = inc - exp;
    return `${scopeLabel} aapka total kharcha ${currency} ${exp.toLocaleString()} hai aur income ${currency} ${inc.toLocaleString()} hai. Net balance ${currency} ${bal.toLocaleString()} hai.`;
  }

  const matchedCat = categories.find(
    (c) =>
      q.includes(c.name.toLowerCase()) ||
      c.name
        .toLowerCase()
        .split(/\s+|&|\//)
        .some((w) => w.length > 2 && q.includes(w))
  );

  if (matchedCat && /\b(budget|limit|category)\b/i.test(q)) {
    const spent = monthTx
      .filter((t) => t.type === 'expense' && t.categoryId === matchedCat.id)
      .reduce((s, t) => s + t.amount, 0);
    const b = budgets.find((x) => x.categoryId === matchedCat.id)?.amount ?? 0;
    if (b > 0) {
      const rem = b - spent;
      return rem >= 0
        ? `${matchedCat.name} par is mahine ${currency} ${spent.toLocaleString()} kharch hue hain. ${currency} ${b.toLocaleString()} ke budget mein se ${currency} ${rem.toLocaleString()} bache hain.`
        : `${matchedCat.name} par ${currency} ${spent.toLocaleString()} kharch ho chuke hain — budget ${currency} ${Math.abs(rem).toLocaleString()} exceed ho gaya hai.`;
    }
    return `Is mahine ${matchedCat.name} par total ${currency} ${spent.toLocaleString()} kharcha hua hai.`;
  }

  const stopWords =
    /\b(yaar|bhai|batao|bata|kitna|kitne|kitni|kharcha|bill|hua|hai|hain|par|pe|mein|me|is|saal|year|pichle|last|this|mahine|month|aaj|total|how|much|spent|on|the|ka|ki|ke|aaya|aya|gaya|mera|meri)\b/gi;
  const keyword = q.replace(stopWords, ' ').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();

  if (keyword.length >= 2) {
    if (isThisYear || isLastYear) {
      const yrMatches = yearTx.filter(
        (t) =>
          t.title.toLowerCase().includes(keyword) ||
          t.description.toLowerCase().includes(keyword)
      );
      const yrSum = yrMatches.reduce((s, t) => s + t.amount, 0);
      const label = isLastYear ? `Pichle saal (${targetYear})` : `Is saal (${targetYear})`;
      if (yrMatches.length > 0) {
        return `${label} "${keyword}" par total ${currency} ${yrSum.toLocaleString()} kharcha hua hai (${yrMatches.length} baar).`;
      }
      return `${label} "${keyword}" par koi kharcha record nahi mila.`;
    }

    const thisMatches = monthTx.filter(
      (t) =>
        t.title.toLowerCase().includes(keyword) ||
        t.description.toLowerCase().includes(keyword)
    );
    const lastMatches = lastMonthTx.filter(
      (t) =>
        t.title.toLowerCase().includes(keyword) ||
        t.description.toLowerCase().includes(keyword)
    );
    const thisSum = thisMatches.reduce((s, t) => s + t.amount, 0);
    const lastSum = lastMatches.reduce((s, t) => s + t.amount, 0);

    if (thisMatches.length > 0) {
      let msg = `Is mahine "${keyword}" par total ${currency} ${thisSum.toLocaleString()} kharcha hua hai (${thisMatches.length} baar).`;
      if (lastSum > 0) {
        const diffPct = Math.round(((thisSum - lastSum) / lastSum) * 100);
        msg +=
          diffPct > 0
            ? ` Pichle mahine ${currency} ${lastSum.toLocaleString()} tha — is baar ${diffPct}% zyada hai.`
            : ` Pichle mahine ${currency} ${lastSum.toLocaleString()} tha — is baar ${Math.abs(diffPct)}% kam hai.`;
      }
      return msg;
    }

    const allMatches = transactions.filter((t) =>
      t.title.toLowerCase().includes(keyword)
    );
    if (allMatches.length > 0) {
      const allSum = allMatches.reduce((s, t) => s + t.amount, 0);
      return `Is mahine "${keyword}" par koi kharcha nahi hai, lekin total history mein ${allMatches.length} baar ${currency} ${allSum.toLocaleString()} kharch hue hain.`;
    }
  }

  const exp = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  return `Is mahine ab tak total ${currency} ${exp.toLocaleString()} kharcha hua hai. Aap bol kar entry add, delete, ya move bhi kar sakte hain!`;
}

export async function hashPin(pin: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`mt-pin:${pin}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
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
