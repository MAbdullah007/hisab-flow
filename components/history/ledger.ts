import type { Transaction, Account } from '@/lib/types';
import { addDays, localDate } from '@/lib/date';

export const labels = {
  en: { book:'Cashbook', sort:'Sort by', after:'Balance after', receipt:'With receipt', note:'With note', desc:'Newest', asc:'Oldest', high:'Highest', low:'Lowest', hint:'Balance includes earlier entries, even when you filter the list.', in:'In', out:'Out', example:'Chai last month · 100 to 500' },
  roman: { book:'Khata', sort:'Tarteeb', after:'Baqi raqam', receipt:'Raseed wali', note:'Note wali', desc:'Nayi pehle', asc:'Purani pehle', high:'Bari raqam', low:'Choti raqam', hint:'Har entry ke baad balance mein chhupi entries aur shuru ki raqam bhi hain.', in:'Aaya', out:'Gaya', example:'Chai pichle mahine · 100 se 500' },
  ur: { book:'کھاتہ', sort:'ترتیب', after:'باقی رقم', receipt:'رسید والی', note:'نوٹ والی', desc:'نئی پہلے', asc:'پرانی پہلے', high:'زیادہ رقم', low:'کم رقم', hint:'ہر اندراج کے بعد بیلنس میں چھپے اندراجات اور ابتدائی رقم بھی شامل ہیں۔', in:'آمد', out:'خرچ', example:'چائے پچھلے مہینے · 100 سے 500' }
};

export type Order = 'desc' | 'asc' | 'high' | 'low';

// sorted is newest first. Compute account balances before applying display filters.
export function ledger(sorted: Transaction[], accounts: Account[], accountId: number | null) {
  const rows = new Map<Transaction, { delta: number; balance: number }>();
  let balance = accounts.reduce((s,a) => s + (accountId == null || a.id === accountId ? a.openingBalance || 0 : 0), 0);
  for (let i = sorted.length - 1; i >= 0; i--) {
    const tx = sorted[i];
    const own = accountId == null || tx.accountId === accountId;
    const incoming = tx.type === 'transfer' && tx.toAccountId != null && (accountId == null || tx.toAccountId === accountId);
    if (!own && !incoming) continue;
    const delta = (own ? (tx.type === 'income' ? tx.amount : -tx.amount) : 0) + (incoming ? tx.amount : 0);
    balance += delta;
    rows.set(tx, { delta, balance });
  }
  return rows;
}

export function naturalQuery(raw: string, today = localDate()) {
  let date = '';
  const text = raw.trim().toLowerCase()
    .replace(/(?:^|\s)(last month|pichle mahine|پچھلے مہینے|this month|is mahine|اس مہینے|yesterday|kal|کل|today|aaj|آج)(?=\s|$)/u, (_, word) => {
      if (['last month','pichle mahine','پچھلے مہینے'].includes(word)) date = addDays(today.slice(0,7) + '-01', -1).slice(0,7);
      else if (['this month','is mahine','اس مہینے'].includes(word)) date = today.slice(0,7);
      else if (['yesterday','kal','کل'].includes(word)) date = addDays(today,-1);
      else date = today;
      return ' ';
    })
    .replace(/(\d[\d,]*k?)\s+(?:to|se|سے)\s+(\d[\d,]*k?)/gu, '$1-$2')
    .replace(/(\d[\d,]*k?)\s+(?:se zyada|سے زیادہ)/gu, '>$1')
    .replace(/(\d[\d,]*k?)\s+(?:se kam|سے کم)/gu, '<$1')
    .replace(/(?:over|above|more than)\s+(\d)/g, '>$1')
    .replace(/(?:under|below|less than)\s+(\d)/g, '<$1');
  return { text, date };
}
