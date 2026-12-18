// Answer spoken questions about the user's money, in Roman Urdu. Pure, local data only.
import { addDays, parseLocalDate } from '../date.ts';
import type { Category, Transaction } from '../types';
import type { VoiceContext } from './types';
import { categoryByName, lexWord, resolveCategoryName } from './match.ts';
import { sameWord, wordSet } from './normalize.ts';
import { titleTokens } from './learn.ts';

export function money(n: number, currency: string): string {
  return `${currency} ${Math.round(n).toLocaleString('en-US')}`;
}

const Q_WORDS = wordSet('kitna kitne kitni kitnay kahan kab batao bataen bataein bataiye btao dikhao summary report how what kya kyaa kidhar konsi kaunsi kis which hisaab_batao');

export function looksLikeQuestion(toks: string[], hasAmount: boolean): boolean {
  if (toks.some((t) => Q_WORDS.has(t) && t !== 'kya' && t !== 'kyaa' && t !== 'what' && t !== 'kis')) return true;
  if (toks.includes('?')) return true;
  if (hasAmount) return false;
  return toks.some((t) => t === 'kya' || t === 'kyaa' || t === 'what' || t === 'balance' || t === 'bacha' || t === 'bache' || t === 'bachay' || t === 'total' || t === 'kis');
}

interface Scope { from: string; to: string; label: string }

function scopeOf(toks: string[], today: string): Scope {
  const s = toks.join(' ');
  const monthStart = today.slice(0, 8) + '01';
  if (/\b(aaj|today)\b/.test(s)) return { from: today, to: today, label: 'Aaj' };
  if (/\b(kal|yesterday)\b/.test(s)) { const y = addDays(today, -1); return { from: y, to: y, label: 'Kal' }; }
  if (/\b(pichle|last|previous) (hafta|week)\b/.test(s)) return { from: addDays(today, -13), to: addDays(today, -7), label: 'Pichle hafte' };
  if (/\b(is|this) (hafta|week)\b|\bhafta\b|\bweek\b/.test(s)) return { from: addDays(today, -6), to: today, label: 'Is hafte (7 din)' };
  if (/\b(pichle|last|previous) (mahina|month)\b/.test(s)) {
    const d = parseLocalDate(monthStart);
    d.setMonth(d.getMonth() - 1);
    const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    return { from, to: addDays(monthStart, -1), label: 'Pichle mahine' };
  }
  if (/\b(pichle|last) (saal|year)\b/.test(s)) {
    const y = Number(today.slice(0, 4)) - 1;
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: `Pichle saal (${y})` };
  }
  if (/\b(is|this) (saal|year)\b/.test(s)) return { from: today.slice(0, 4) + '-01-01', to: today, label: `Is saal (${today.slice(0, 4)})` };
  if (/\b(sab|all|kul|overall|ab tak|till now)\b/.test(s) && !/\bmahina\b/.test(s)) return { from: '0000-00-00', to: '9999-99-99', label: 'Ab tak' };
  return { from: monthStart, to: today, label: 'Is mahine' };
}

const SKIP = wordSet('kitna kitne kitni kharcha hua hui hue kiya kiye pe par per ka ki ke mein is this mahina month hafta week aaj kal pichle last total how much spent on kya hai hain tha thi the batao saal year mera meri mere maine mene ne se ko abhi tak kahan sabse zyada ziada most did i my kar diya aur paise rs paisay bacha bache bachay bachi balance lage laga lagi gaya gaye gya gayi abhi hain spend kharch kitnay dikhao bataen bataiye btao summary report wallet account total');

export function answerQuestion(toks: string[], ctx: VoiceContext): string {
  const cur = ctx.currency || 'Rs';
  const s = ' ' + toks.join(' ') + ' ';
  const scope = scopeOf(toks, ctx.today);
  const inScope = ctx.transactions.filter((t) => t.date >= scope.from && t.date <= scope.to);
  const exp = inScope.filter((t) => t.type === 'expense');
  const inc = inScope.filter((t) => t.type === 'income');
  const sum = (a: Transaction[]) => a.reduce((x, t) => x + t.amount, 0);
  const catName = (id?: number) => ctx.categories.find((c) => c.id === id)?.name ?? 'Other';

  // udhaar
  if (/ (udhaar|qarz|loan|debt|lene|dene|leny|deny) /.test(s)) {
    const open = ctx.debts.filter((d) => !d.settled);
    const person = toks.find((t, i) => (toks[i + 1] === 'ne' || toks[i + 1] === 'ko' || toks[i + 1] === 'se' || toks[i + 1] === 'ka') && t.length >= 3 && !SKIP.has(t));
    const scoped = person ? open.filter((d) => d.personName.split(/\s+/).some((w) => sameWord(w.toLowerCase(), person))) : open;
    const lent = scoped.filter((d) => d.type === 'lent').reduce((x, d) => x + d.amount - d.paidAmount, 0);
    const borrowed = scoped.filter((d) => d.type === 'borrowed').reduce((x, d) => x + d.amount - d.paidAmount, 0);
    const who = person ? `${person[0].toUpperCase()}${person.slice(1)} ` : '';
    if (!scoped.length) return person ? `${who}ke saath koi khula udhaar nahi hai.` : 'Koi khula udhaar nahi hai.';
    return `${who ? who + 'se ' : 'Logon se '}lene hain ${money(lent, cur)}, aur ${who ? '' : 'aap ne '}dene hain ${money(borrowed, cur)}.`;
  }

  // last entry
  if (/ (pichle|last|aakhri|akhri) (entry|transaction) /.test(s)) {
    const last = ctx.transactions.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    if (!last) return 'Abhi koi entry nahi hai.';
    return `Aakhri entry: ${last.title} ${money(last.amount, cur)} (${catName(last.categoryId)}, ${last.date}).`;
  }

  // top category
  if (/ (sabse|most|zyada|ziada|top|max) /.test(s)) {
    const by = new Map<number, number>();
    for (const t of exp) if (t.categoryId != null) by.set(t.categoryId, (by.get(t.categoryId) ?? 0) + t.amount);
    const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!top) return `${scope.label} abhi koi kharcha nahi hua.`;
    return `${scope.label} sabse zyada kharcha ${catName(top[0])} pe hua: ${money(top[1], cur)}.`;
  }

  // income
  if (/ (income|kamai|kamaya|kamaye|aamdani|amdani|salary|tankhwah|aaye|aayi|mili|mile|earned) /.test(s)) {
    return `${scope.label} ki income ${money(sum(inc), cur)} hai.`;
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
    return `${scope.label} "${word}" pe ${money(sum(rows), cur)} kharch hue (${rows.length} entries).`;
  }
  if (cat) {
    const rows = exp.filter((t) => t.categoryId === cat!.id);
    return `${scope.label} ${cat.name} pe ${money(sum(rows), cur)} kharch hue (${rows.length} entries).`;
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
    return `Total balance ${money(total, cur)} hai. ${parts.join(', ')}.`;
  }

  const e = sum(exp);
  const i = sum(inc);
  return `${scope.label} ka total kharcha ${money(e, cur)} hai aur income ${money(i, cur)}. Bachat ${money(i - e, cur)}.`;
}
