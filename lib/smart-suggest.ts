import type { TitleSuggestion, Transaction, TransactionType } from './types';

/**
 * Builds ranked smart autocomplete suggestions from past transactions.
 * Matches prefix first, then substring, ranked by frequency and recency.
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
 * Parses natural voice phrases like "250 chaye", "biryani 450", or "1,500 petrol".
 */
export function parseVoiceInput(transcript: string): {
  amount?: number;
  title: string;
} {
  const clean = transcript.trim();
  if (!clean) return { title: '' };

  // Match numbers (including commas/decimals) anywhere in the transcript
  const numberMatch = clean.match(/(\d[\d,]*(\.\d+)?)/);
  if (!numberMatch) {
    return { title: clean };
  }

  const rawNum = numberMatch[1].replace(/,/g, '');
  const amount = parseFloat(rawNum);
  const title = clean
    .replace(numberMatch[0], '')
    .replace(/\b(rs|rupees|pkr|inr|usd)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    amount: Number.isFinite(amount) && amount > 0 ? amount : undefined,
    title: title || clean,
  };
}

/**
 * Simple SHA-256 hash for local 4-digit PIN lock (never stored in plaintext).
 */
export async function hashPin(pin: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`mt-pin:${pin}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Compresses an image file/dataUrl client-side so receipts stay lightweight in IndexedDB.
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
