// Plain words for the PDF / print report, in the app language (en / roman / ur).
// Excel headings stay in simple English so files can be imported back.
import { getLang } from './i18n';

const copy = {
  title: ['Money report', 'Hisaab report', 'حساب رپورٹ'],
  dates: ['Dates', 'Tareekhen', 'تاریخیں'],
  to: ['to', 'se', 'تا'],
  entries: ['entries', 'entries', 'اندراج'],
  start: ['Money at start', 'Shuru mein paas tha', 'شروع میں پاس تھا'],
  moneyIn: ['Money in', 'Paisa aaya', 'پیسہ آیا'],
  moneyOut: ['Money out', 'Paisa gaya', 'پیسہ گیا'],
  left: ['Money left', 'Ab paas hai', 'اب پاس ہے'],
  date: ['Date', 'Tareekh', 'تاریخ'],
  item: ['What', 'Kis cheez ka', 'کس چیز کا'],
  category: ['Category', 'Category', 'کیٹیگری'],
  wallet: ['Wallet / Bank', 'Wallet / Bank', 'والیٹ / بینک'],
  leftAfter: ['Left after', 'Is ke baad bacha', 'اس کے بعد بچا'],
  print: ['Print / Save PDF', 'Print / PDF save karo', 'پرنٹ / PDF محفوظ کریں'],
  none: ['No entries for these dates.', 'In tareekhon mein koi entry nahi.', 'ان تاریخوں میں کوئی اندراج نہیں۔'],
  transfer: ['Transfer', 'Transfer', 'منتقلی'],
  other: ['Other', 'Other', 'دیگر'],
} satisfies Record<string, [string, string, string]>;

export type ReportKey = keyof typeof copy;
export function reportText(key: ReportKey): string {
  const lang = getLang();
  return copy[key][lang === 'ur' ? 2 : lang === 'roman' ? 1 : 0];
}
export const reportRtl = () => getLang() === 'ur';
