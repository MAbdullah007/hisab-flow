import type {
  Account,
  Budget,
  Category,
  TitleSuggestion,
  Transaction,
  TransactionType,
} from './types';

/**
 * Builds ranked smart autocomplete suggestions from past transactions.
 */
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

/**
 * Smart Roman Urdu + English voice entry parser.
 * Example: "yaar chaye add kar do office expense ki category ke andar 250 rupay laga lo"
 * -> { amount: 250, title: "Chaye", categoryName: "Office Expense" }
 */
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
  parsedDate?: string;
  typeHint?: 'expense' | 'income';
} {
  let working = transcript.trim();
  if (!working) return { title: '' };

  let typeHint: 'expense' | 'income' | undefined;
  if (/\b(income|salary|mila|mile|aaye|kamaya|received|bonus)\b/i.test(working)) {
    typeHint = 'income';
  }

  // 0. Extract Date if spoken ("aaj", "kal", "yesterday", "10 december", "5 dec", "5 tarikh")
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

  // 1. Extract amount
  let amount: number | undefined;
  const numMatch = working.match(/(\d[\d,]*(\.\d+)?)/);
  if (numMatch) {
    const parsed = parseFloat(numMatch[1].replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) amount = parsed;
    working = working.replace(numMatch[0], ' ');
  }

  // 2. Match Account if spoken
  let matchedAccountId: number | undefined;
  for (const acc of accounts) {
    const accLower = acc.name.toLowerCase();
    const accWords = accLower.split(/\s+/);
    if (
      working.toLowerCase().includes(accLower) ||
      accWords.some((w) => w.length > 2 && working.toLowerCase().includes(w))
    ) {
      matchedAccountId = acc.id;
      working = working.replace(new RegExp(acc.name, 'gi'), ' ');
      break;
    }
  }

  // 3. Extract explicit "... ki/ke/ka category" phrase if spoken
  let matchedCategoryId: number | undefined;
  let newCategoryName: string | undefined;

  const catPhraseMatch = working.match(
    /(?:in|into|under|ki|ke|ka)?\s*([a-zA-Z0-9\s&/-]{2,30}?)\s+(?:ki|ke|ka)?\s*category(?:\s+(?:ke\s+andar|mein|me|main))?/i
  );

  if (catPhraseMatch) {
    const rawCat = catPhraseMatch[1]
      .replace(/\b(add|kar|do|karo|daal|likh|yaar|bhai|please|in|into|under|ki|ke|ka|mein|me)\b/gi, ' ')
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

  // Fallback: check if any existing category name appears directly in the sentence
  if (!matchedCategoryId && !newCategoryName) {
    const lowerWork = working.toLowerCase();
    for (const cat of categories) {
      if (lowerWork.includes(cat.name.toLowerCase())) {
        matchedCategoryId = cat.id;
        working = working.replace(new RegExp(cat.name, 'gi'), ' ');
        break;
      }
    }
  }

  // 4. Strip Roman Urdu & English filler words so only the clean item title remains
  const fillerRegex =
    /\b(yaar|bhai|boss|please|plz|kindly|add|kar|karo|kardo|kar\s+do|daal|daalo|daaldo|likh|likho|likhdo|laga|lagao|lagalo|laga\s+lo|entry|record|expense|kharcha|date|ki|ke|ka|ko|se|par|pe|mein|me|main|andar|ke\s+andar|category|rupay|rupees|rs|pkr|inr|usd|paise|paisa|wala|wali|wale|ek|ye|yeh|wo|woh|hai|hain|tha|thi|the|hua|hui|hue|aur|bhi|sirf|bas)\b/gi;

  let cleanTitle = working
    .replace(fillerRegex, ' ')
    .replace(/\b(ki|ke|ka|mein|me|par|pe|add|do|kar)\b/gi, ' ')
    .replace(/[^\w\s&/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanTitle) {
    cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);
  }

  return {
    amount,
    title: cleanTitle || transcript.trim(),
    matchedCategoryId,
    newCategoryName,
    matchedAccountId,
    parsedDate,
    typeHint,
  };
}

/**
 * Answers Roman Urdu / English voice questions about spending, categories, and budgets.
 */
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

  // Check if user is asking about total monthly expense / income / balance
  if (
    /\b(total|poora|kul|balance|income|kamai)\b/i.test(q) &&
    !categories.some((c) => q.includes(c.name.toLowerCase()))
  ) {
    const exp = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const inc = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const bal = inc - exp;
    return `Is mahine aapka total kharcha ${currency} ${exp.toLocaleString()} hai aur income ${currency} ${inc.toLocaleString()} hai. Net balance ${currency} ${bal.toLocaleString()} bacha hai.`;
  }

  // Check if user is asking about a specific category
  const matchedCat = categories.find((c) =>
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
    return `Is mahine ${matchedCat.name} par total ${currency} ${spent.toLocaleString()} kharcha hua hai (koi budget limit set nahi hai).`;
  }

  // Otherwise extract keyword (e.g. "chaye", "biryani", "petrol")
  const stopWords =
    /\b(yaar|bhai|batao|bata|kitna|kitne|kitni|kharcha|bill|hua|hai|hain|par|pe|mein|me|is|mahine|month|aaj|total|how|much|spent|on|the|ka|ki|ke|aaya|aya|gaya)\b/gi;
  const keyword = q.replace(stopWords, ' ').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();

  if (keyword.length >= 2) {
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

    // Check all-time if none this month
    const allMatches = transactions.filter((t) =>
      t.title.toLowerCase().includes(keyword)
    );
    if (allMatches.length > 0) {
      const allSum = allMatches.reduce((s, t) => s + t.amount, 0);
      return `Is mahine "${keyword}" par koi kharcha nahi hai, lekin total history mein ${allMatches.length} baar ${currency} ${allSum.toLocaleString()} kharch hue hain.`;
    }
  }

  const exp = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  return `Is mahine ab tak total ${currency} ${exp.toLocaleString()} kharcha hua hai. Aap kisi cheez ka naam bol kar bhi pooch sakte hain, jaise "chaye par kitna kharcha hua?".`;
}

/**
 * Simple SHA-256 hash for local 4-digit PIN lock.
 */
export async function hashPin(pin: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`mt-pin:${pin}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Compresses an image client-side so receipts stay lightweight in IndexedDB.
 */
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
