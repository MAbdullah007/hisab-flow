// Read a receipt / order screenshot: the final total, the shop name and the item lines. Runs on the phone.
// One receipt = one entry: the total is the amount, the shop is the note, items can be added to the note.

export interface ReceiptItem { name: string; amount: number }
export interface ReceiptInfo {
  /** the amount actually paid ("Grand total", "Total", "Net payable"), when a labelled one is found */
  total?: number;
  /** known shop / app ("Pandamart", "Foodpanda", "Careem") */
  merchant?: string;
  /** default category name for that shop */
  category?: string;
  items: ReceiptItem[];
}

// [text to look for, name to show, default category]. More specific names first (Pandamart before Foodpanda).
const SHOPS: Array<[RegExp, string, string]> = [
  [/\bpanda\s?mart\b/, 'Pandamart', 'Groceries'],
  [/\bfood\s?panda\b/, 'Foodpanda', 'Food & Dining'],
  [/\bcareem\s?(food|now)\b/, 'Careem Food', 'Food & Dining'],
  [/\bcareem\b/, 'Careem', 'Transport'],
  [/\buber\s?eats\b/, 'Uber Eats', 'Food & Dining'],
  [/\buber\b/, 'Uber', 'Transport'],
  [/\bin\s?drive\b/, 'inDrive', 'Transport'],
  [/\bbykea\b/, 'Bykea', 'Transport'],
  [/\byango\b/, 'Yango', 'Transport'],
  [/\bdaraz\b/, 'Daraz', 'Shopping'],
  [/\bimtiaz\b/, 'Imtiaz', 'Groceries'],
  [/\bchase\s?up\b/, 'Chase Up', 'Groceries'],
  [/\bcarrefour\b/, 'Carrefour', 'Groceries'],
  [/\bmetro\s?(cash|online|pakistan)\b/, 'Metro', 'Groceries'],
  [/\bnaheed\b/, 'Naheed', 'Groceries'],
  [/\bal[\s-]?fatah\b/, 'Al-Fatah', 'Groceries'],
  [/\bspar\b/, 'Spar', 'Groceries'],
  [/\bgreen\s?valley\b/, 'Green Valley', 'Groceries'],
  [/\bkfc\b/, 'KFC', 'Food & Dining'],
  [/\bmc\s?donald'?s?\b/, "McDonald's", 'Food & Dining'],
  [/\bpizza\s?hut\b/, 'Pizza Hut', 'Food & Dining'],
  [/\bdomino'?s\b/, "Domino's", 'Food & Dining'],
  [/\bhardee'?s\b/, "Hardee's", 'Food & Dining'],
  [/\bcheezious\b/, 'Cheezious', 'Food & Dining'],
  [/\bburger\s?lab\b/, 'Burger Lab', 'Food & Dining'],
  [/\bsubway\b/, 'Subway', 'Food & Dining'],
  [/\bsavour\b/, 'Savour Foods', 'Food & Dining'],
  [/\bstarbucks\b/, 'Starbucks', 'Tea & Snacks'],
  [/\bgloria\s?jean'?s\b/, "Gloria Jean's", 'Tea & Snacks'],
  [/\btea\s?trove\b/, 'Tea Trove', 'Tea & Snacks'],
  [/\bk[\s-]?electric\b/, 'K-Electric', 'Bills & Utilities'],
  [/\b(lesco|iesco|mepco|fesco|gepco|pesco|hesco|sepco|qesco)\b/, 'Electricity bill', 'Bills & Utilities'],
  [/\bsui\s?(gas|northern|southern)\b|\b(ssgc|sngpl)\b/, 'Gas bill', 'Bills & Utilities'],
  [/\bptcl\b/, 'PTCL', 'Mobile & Net'],
  [/\b(nayatel|stormfiber|storm\s?fiber)\b/, 'Internet', 'Mobile & Net'],
  [/\bjazz\b(?!\s?cash)/, 'Jazz', 'Mobile & Net'],
  [/\bzong\b/, 'Zong', 'Mobile & Net'],
  [/\btelenor\b/, 'Telenor', 'Mobile & Net'],
  [/\bufone\b/, 'Ufone', 'Mobile & Net'],
  [/\b(pso|shell|attock|total\s?parco|hascol|go\s?petrol)\b.*\b(petrol|diesel|fuel|litre|liter|ltr)\b|\b(petrol|diesel|fuel)\b.*\b(pso|shell|attock|parco)\b/, 'Petrol pump', 'Fuel'],
  [/\b(khaadi|gul\s?ahmed|sapphire|outfitters|j\.\s?junaid|alkaram|bonanza|limelight|nishat)\b/, 'Clothes', 'Shopping'],
  [/\b(servis|bata|ndure|borjan|stylo)\b/, 'Shoes', 'Shopping'],
  [/\b(dvago|d\s?watson|servaid|fazal\s?din|clinix)\b/, 'Pharmacy', 'Health & Meds'],
];

// "4,352.29" / "1,207.80" / "435229" / "1,25,000" -> number; anything else -> NaN
function money(raw: string): number {
  const s = raw.replace(/[,،]$/, '');
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(s)) return NaN;
  return Number(s.replaceAll(',', ''));
}

const NUM = /(\d[\d,]*(?:\.\d{1,2})?)(?![\d.,]*\d)/g;
const lastAmount = (line: string): number | undefined => {
  let out: number | undefined;
  for (const m of line.matchAll(NUM)) {
    const n = money(m[1]);
    if (n > 0 && n < 1e10) out = n;
  }
  return out;
};

// strongest label wins; "subtotal" and "total items" never count
const TOTALS: Array<[RegExp, number]> = [
  [/\b(grand\s*total|net\s*(total|payable|amount)|amount\s*(payable|due|to\s*pay)|total\s*(payable|due|paid|amount|bill)|you\s*paid|to\s*pay|bill\s*amount)\b/, 3],
  [/\btotal\b(?!\s*(items?|qty|quantity|savings?|discount))/, 2],
  [/\b(amount\s*paid|paid|payable)\b/, 1],
];

export function readReceipt(text: string): ReceiptInfo {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 300);
  const low = text.toLowerCase();

  let total: number | undefined, rank = 0;
  for (const line of lines) {
    const l = line.toLowerCase();
    if (/\bsub\s*-?\s*total\b|\bbalance\b|\bavl\b|\bavailable\b|\bsaved\b|\bsavings\b/.test(l)) continue;
    const r = TOTALS.find(([re]) => re.test(l))?.[1] ?? 0;
    if (!r || r < rank) continue;
    const n = lastAmount(line);
    // a later line with the same label rank replaces an earlier one (the final total is usually at the bottom)
    if (n != null) { total = n; rank = r; }
  }

  let merchant: string | undefined, category: string | undefined;
  for (const [re, name, cat] of SHOPS) if (re.test(low)) { merchant = name; category = cat; break; }

  const items: ReceiptItem[] = [];
  for (const line of lines) {
    // "1x Susu Baby Wipes 80 Pieces Rs. 132.00", "2 x Coca Cola 1.5l 360", "Chicken Karahi 1 1,800"
    const m = line.match(/^(\d{1,3})\s*[x×]\s*(.+?)\s+(?:rs\.?|pkr|₨)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*$/i);
    if (!m) continue;
    const amount = money(m[3]);
    if (!(amount > 0)) continue;
    const name = m[2].replace(/\s*(?:rs\.?|pkr|₨)\s*[\d.,]*\.*\s*$/i, '').replace(/\.{2,}|…/g, '').replace(/\s+/g, ' ').trim();
    if (name.length >= 2) items.push({ name: `${m[1]}x ${name}`, amount });
    if (items.length >= 40) break;
  }
  return { total, merchant, category, items };
}

/** Item list for the note, one item per line ("• 1x Milk — 883.5"), kept under the note's length limit. */
export function itemsNote(items: ReceiptItem[], max = 450): string {
  let out = '';
  for (const it of items) {
    const line = `• ${it.name} — ${it.amount.toLocaleString('en-PK')}`;
    const next = out ? `${out}\n${line}` : line;
    if (next.length > max) return out ? `${out}\n• … +${items.length - out.split('\n').length}` : '';
    out = next;
  }
  return out;
}

/** True when `n` is just the total with its comma / dot lost by the reader (4,352.29 read as 435229). */
export function isMisreadTotal(n: number, total: number | undefined): boolean {
  if (total == null || n === total) return false;
  const digits = (x: number) => x.toFixed(2).replace('.', '').replace(/0+$/, '');
  return n > total && digits(n) === digits(total);
}
