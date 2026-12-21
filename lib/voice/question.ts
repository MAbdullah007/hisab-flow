// Answer spoken questions about the user's money in the app language (ctx.lang: en / roman / ur,
// default roman). Pure, local data only.
import { addDays, parseLocalDate } from '../date.ts';
import { formatNumber } from '../format.ts';
import type { Category, Transaction } from '../types';
import type { VoiceContext } from './types';
import { categoryByName, lexWord, resolveCategoryName } from './match.ts';
import { sameWord, wordSet } from './normalize.ts';
import { titleTokens } from './learn.ts';

export type VoiceLang = 'en' | 'roman' | 'ur';

/** "Rs 1,50,000" (Pakistani grouping, lib/format.ts). */
export function money(n: number, currency: string): string {
  return `${n < 0 ? '-' : ''}${currency} ${formatNumber(Math.abs(Math.round(n)))}`;
}

type ScopeKey = 'today' | 'yesterday' | 'lastWeek' | 'week' | 'lastMonth' | 'lastYear' | 'year' | 'all' | 'month';

const SCOPE_LABEL: Record<VoiceLang, Record<ScopeKey, string>> = {
  roman: {
    today: 'Aaj', yesterday: 'Kal', lastWeek: 'Pichle hafte', week: 'Is hafte (7 din)', lastMonth: 'Pichle mahine',
    lastYear: 'Pichle saal ({y})', year: 'Is saal ({y})', all: 'Ab tak', month: 'Is mahine',
  },
  en: {
    today: 'Today', yesterday: 'Yesterday', lastWeek: 'Last week', week: 'This week (7 days)', lastMonth: 'Last month',
    lastYear: 'Last year ({y})', year: 'This year ({y})', all: 'So far', month: 'This month',
  },
  ur: {
    today: 'آج', yesterday: 'کل', lastWeek: 'پچھلے ہفتے', week: 'اس ہفتے (7 دن)', lastMonth: 'پچھلے مہینے',
    lastYear: 'پچھلے سال ({y})', year: 'اس سال ({y})', all: 'اب تک', month: 'اس مہینے',
  },
};

// {s} scope label, {a}/{b}/{c} amounts, {n} count, {w} word/name, {who} person
const MSG: Record<VoiceLang, Record<string, string>> = {
  roman: {
    noDebtWho: '{who} ke saath koi khula udhaar nahi hai.',
    noDebt: 'Koi khula udhaar nahi hai.',
    debtWho: '{who} se lene hain {a}, aur dene hain {b}.',
    debt: 'Logon se lene hain {a}, aur aap ne dene hain {b}.',
    noEntry: 'Abhi koi entry nahi hai.',
    last: 'Aakhri entry: {w} {a} ({c}, {d}).',
    noSpend: '{s} abhi koi kharcha nahi hua.',
    top: '{s} sabse zyada kharcha {w} pe hua: {a}.',
    income: '{s} ki income {a} hai.',
    onWord: '{s} "{w}" pe {a} kharch hue ({n} entries).',
    onCat: '{s} {w} pe {a} kharch hue ({n} entries).',
    balance: 'Total balance {a} hai. {w}.',
    total: '{s} ka total kharcha {a} hai aur income {b}. Bachat {c}.',
    other: 'Other',
  },
  en: {
    noDebtWho: 'No open udhaar with {who}.',
    noDebt: 'No open udhaar right now.',
    debtWho: '{who} owes you {a}, and you owe {b}.',
    debt: 'People owe you {a}, and you owe {b}.',
    noEntry: 'No entries yet.',
    last: 'Last entry: {w} {a} ({c}, {d}).',
    noSpend: '{s}: nothing spent yet.',
    top: '{s} you spent the most on {w}: {a}.',
    income: '{s} you earned {a}.',
    onWord: '{s} you spent {a} on "{w}" ({n} entries).',
    onCat: '{s} you spent {a} on {w} ({n} entries).',
    balance: 'Total balance is {a}. {w}.',
    total: '{s} you spent {a} and earned {b}. Saved {c}.',
    other: 'Other',
  },
  ur: {
    noDebtWho: '{who} کے ساتھ کوئی کھلا ادھار نہیں ہے۔',
    noDebt: 'کوئی کھلا ادھار نہیں ہے۔',
    debtWho: '{who} سے لینے ہیں {a}، اور دینے ہیں {b}۔',
    debt: 'لوگوں سے لینے ہیں {a}، اور آپ نے دینے ہیں {b}۔',
    noEntry: 'ابھی کوئی اندراج نہیں ہے۔',
    last: 'آخری اندراج: {w} {a} ({c}، {d})۔',
    noSpend: '{s} ابھی کوئی خرچہ نہیں ہوا۔',
    top: '{s} سب سے زیادہ خرچہ {w} پہ ہوا: {a}۔',
    income: '{s} کی آمدنی {a} ہے۔',
    onWord: '{s} "{w}" پہ {a} خرچ ہوئے ({n} اندراج)۔',
    onCat: '{s} {w} پہ {a} خرچ ہوئے ({n} اندراج)۔',
    balance: 'کل بیلنس {a} ہے۔ {w}۔',
    total: '{s} کا کل خرچہ {a} ہے اور آمدنی {b}۔ بچت {c}۔',
    other: 'دیگر',
  },
};

/** Help text for the 'unknown' intent. */
export const HELP: Record<VoiceLang, { empty: string; help: string }> = {
  roman: {
    empty: 'Kuch sunai nahi diya. Dobara bolo, jaise "chai 50".',
    help: 'Samajh nahi aaya. Aise bolo: "chai 50", "kal petrol 3000 ka", "sabzi 250 aur doodh 180", "Ahmed ko 5000 udhaar diye", "pichli entry hatao", "is mahine kitna kharcha hua?"',
  },
  en: {
    empty: "Didn't catch that. Try again, like \"tea 50\".",
    help: 'Sorry, I didn\'t get that. Try: "tea 50", "petrol 3000 yesterday", "vegetables 250 and milk 180", "gave Ahmed 5000 udhaar", "delete last entry", "how much did I spend this month?"',
  },
  ur: {
    empty: 'کچھ سنائی نہیں دیا۔ دوبارہ بولیں، جیسے "چائے 50"۔',
    help: 'سمجھ نہیں آیا۔ ایسے بولیں: "چائے 50"، "کل پیٹرول 3000"، "سبزی 250 اور دودھ 180"، "احمد کو 5000 ادھار دیے"، "پچھلی انٹری ہٹاؤ"، "اس مہینے کتنا خرچہ ہوا؟"',
  },
};

export function langOf(ctx: Pick<VoiceContext, 'lang'>): VoiceLang {
  return ctx.lang === 'en' || ctx.lang === 'ur' ? ctx.lang : 'roman';
}

function fill(tpl: string, v: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
}

const Q_WORDS = wordSet('kitna kitne kitni kitnay kahan kab batao bataen bataein bataiye btao dikhao summary report how what kya kyaa kidhar konsi kaunsi kis which hisaab_batao');

export function looksLikeQuestion(toks: string[], hasAmount: boolean): boolean {
  if (toks.some((t) => Q_WORDS.has(t) && t !== 'kya' && t !== 'kyaa' && t !== 'what' && t !== 'kis')) return true;
  if (toks.includes('?')) return true;
  if (hasAmount) return false;
  return toks.some((t) => t === 'kya' || t === 'kyaa' || t === 'what' || t === 'balance' || t === 'bacha' || t === 'bache' || t === 'bachay' || t === 'total' || t === 'kis');
}

interface Scope { from: string; to: string; label: string }

function scopeOf(toks: string[], today: string, lang: VoiceLang): Scope {
  const r = scopeRange(toks, today);
  return { from: r.from, to: r.to, label: fill(SCOPE_LABEL[lang][r.key], { y: r.y ?? '' }) };
}

function scopeRange(toks: string[], today: string): { from: string; to: string; key: ScopeKey; y?: string } {
  const s = toks.join(' ');
  const monthStart = today.slice(0, 8) + '01';
  if (/\b(aaj|today)\b/.test(s)) return { from: today, to: today, key: 'today' };
  if (/\b(kal|yesterday)\b/.test(s)) { const y = addDays(today, -1); return { from: y, to: y, key: 'yesterday' }; }
  if (/\b(pichle|last|previous) (hafta|week)\b/.test(s)) return { from: addDays(today, -13), to: addDays(today, -7), key: 'lastWeek' };
  if (/\b(is|this) (hafta|week)\b|\bhafta\b|\bweek\b/.test(s)) return { from: addDays(today, -6), to: today, key: 'week' };
  if (/\b(pichle|last|previous) (mahina|month)\b/.test(s)) {
    const d = parseLocalDate(monthStart);
    d.setMonth(d.getMonth() - 1);
    const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    return { from, to: addDays(monthStart, -1), key: 'lastMonth' };
  }
  if (/\b(pichle|last) (saal|year)\b/.test(s)) {
    const y = Number(today.slice(0, 4)) - 1;
    return { from: `${y}-01-01`, to: `${y}-12-31`, key: 'lastYear', y: String(y) };
  }
  if (/\b(is|this) (saal|year)\b/.test(s)) return { from: today.slice(0, 4) + '-01-01', to: today, key: 'year', y: today.slice(0, 4) };
  if (/\b(sab|all|kul|overall|ab tak|till now)\b/.test(s) && !/\bmahina\b/.test(s)) return { from: '0000-00-00', to: '9999-99-99', key: 'all' };
  return { from: monthStart, to: today, key: 'month' };
}

const SKIP = wordSet('kitna kitne kitni kharcha hua hui hue kiya kiye pe par per ka ki ke mein is this mahina month hafta week aaj kal pichle last total how much spent on kya hai hain tha thi the batao saal year mera meri mere maine mene ne se ko abhi tak kahan sabse zyada ziada most did i my kar diya aur paise rs paisay bacha bache bachay bachi balance lage laga lagi gaya gaye gya gayi abhi hain spend kharch kitnay dikhao bataen bataiye btao summary report wallet account total');

export function answerQuestion(toks: string[], ctx: VoiceContext): string {
  const cur = ctx.currency || 'Rs';
  const lang = langOf(ctx);
  const M = MSG[lang];
  const s = ' ' + toks.join(' ') + ' ';
  const scope = scopeOf(toks, ctx.today, lang);
  const inScope = ctx.transactions.filter((t) => t.date >= scope.from && t.date <= scope.to);
  const exp = inScope.filter((t) => t.type === 'expense');
  const inc = inScope.filter((t) => t.type === 'income');
  const sum = (a: Transaction[]) => a.reduce((x, t) => x + t.amount, 0);
  const catName = (id?: number) => ctx.categories.find((c) => c.id === id)?.name ?? M.other;

  // udhaar
  if (/ (udhaar|qarz|loan|debt|lene|dene|leny|deny) /.test(s)) {
    const open = ctx.debts.filter((d) => !d.settled);
    const person = toks.find((t, i) => (toks[i + 1] === 'ne' || toks[i + 1] === 'ko' || toks[i + 1] === 'se' || toks[i + 1] === 'ka') && t.length >= 3 && !SKIP.has(t));
    const scoped = person ? open.filter((d) => d.personName.split(/\s+/).some((w) => sameWord(w.toLowerCase(), person))) : open;
    const lent = scoped.filter((d) => d.type === 'lent').reduce((x, d) => x + d.amount - d.paidAmount, 0);
    const borrowed = scoped.filter((d) => d.type === 'borrowed').reduce((x, d) => x + d.amount - d.paidAmount, 0);
    const who = person ? `${person[0].toUpperCase()}${person.slice(1)}` : '';
    if (!scoped.length) return who ? fill(M.noDebtWho, { who }) : M.noDebt;
    return fill(who ? M.debtWho : M.debt, { who, a: money(lent, cur), b: money(borrowed, cur) });
  }

  // last entry
  if (/ (pichle|last|aakhri|akhri) (entry|transaction) /.test(s)) {
    const last = ctx.transactions.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    if (!last) return M.noEntry;
    return fill(M.last, { w: last.title, a: money(last.amount, cur), c: catName(last.categoryId), d: last.date });
  }

  // top category
  if (/ (sabse|most|zyada|ziada|top|max) /.test(s)) {
    const by = new Map<number, number>();
    for (const t of exp) if (t.categoryId != null) by.set(t.categoryId, (by.get(t.categoryId) ?? 0) + t.amount);
    const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!top) return fill(M.noSpend, { s: scope.label });
    return fill(M.top, { s: scope.label, w: catName(top[0]), a: money(top[1], cur) });
  }

  // income
  if (/ (income|kamai|kamaya|kamaye|aamdani|amdani|salary|tankhwah|aaye|aayi|mili|mile|earned) /.test(s)) {
    return fill(M.income, { s: scope.label, a: money(sum(inc), cur) });
  }

  // category / item filter
  const content = toks.filter((t) => t.length >= 3 && !SKIP.has(t) && !/^\d/.test(t));
  let cat: Category | undefined = categoryByName(content, 'expense', ctx.categories);
  let word: string | undefined;
  if (!cat) {
    for (const w of content) {
      const titleHit = exp.some((t) => titleTokens(t).some((x) => sameWord(x, w)));
      if (titleHit) { word = w; break; }
      const e = lexWord(w);
      if (e && e.kind === 'expense') { cat = resolveCategoryName(e.cat, 'expense', ctx.categories); if (cat) break; }
    }
  }
  if (word) {
    const rows = exp.filter((t) => titleTokens(t).some((x) => sameWord(x, word!)));
    return fill(M.onWord, { s: scope.label, w: word, a: money(sum(rows), cur), n: rows.length });
  }
  if (cat) {
    const ids = new Set(ctx.categories.filter(c => c.parentId === cat!.id || c.id === cat!.id).map(c => c.id));
    const rows = exp.filter(t => t.categoryId != null && ids.has(t.categoryId));
    return fill(M.onCat, { s: scope.label, w: cat.name, a: money(sum(rows), cur), n: rows.length });
  }

  // balance
  if (/ (balance|bacha|bache|bachay|bachi|paise kitne|kitne paise|kitna paisa|wallet mein) /.test(s)) {
    const bal = new Map<number, number>();
    for (const a of ctx.accounts) if (a.id != null) bal.set(a.id, a.openingBalance || 0);
    for (const t of ctx.transactions) {
      if (t.type === 'expense') bal.set(t.accountId, (bal.get(t.accountId) ?? 0) - t.amount);
      else if (t.type === 'income') bal.set(t.accountId, (bal.get(t.accountId) ?? 0) + t.amount);
      else {
        bal.set(t.accountId, (bal.get(t.accountId) ?? 0) - t.amount);
        if (t.toAccountId != null) bal.set(t.toAccountId, (bal.get(t.toAccountId) ?? 0) + t.amount);
      }
    }
    const parts = ctx.accounts.filter((a) => a.id != null).map((a) => `${a.name} ${money(bal.get(a.id!) ?? 0, cur)}`);
    const total = ctx.accounts.filter((a) => a.includeInNetWorth !== false && a.id != null).reduce((x, a) => x + (bal.get(a.id!) ?? 0), 0);
    return fill(M.balance, { a: money(total, cur), w: parts.join(lang === 'ur' ? '، ' : ', ') });
  }

  const e = sum(exp);
  const i = sum(inc);
  return fill(M.total, { s: scope.label, a: money(e, cur), b: money(i, cur), c: money(i - e, cur) });
}
