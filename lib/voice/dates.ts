// Spoken date expressions (Roman Urdu + English) -> YYYY-MM-DD, local time only.
import { addDays, localDate, parseLocalDate } from '../date.ts';
import { findNumbers } from './numbers.ts';
import { wordSet } from './normalize.ts';

export interface DateHit {
  start: number;
  end: number; // exclusive
  date: string;
  label: string;
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0, itwaar: 0, itwar: 0, itvar: 0, aitwar: 0, aitwaar: 0, etwar: 0, ravivar: 0,
  monday: 1, somwar: 1, somvar: 1, somwaar: 1, peer: 1, pir: 1,
  tuesday: 2, mangal: 2, mangalwar: 2, mangalvar: 2, mangalwaar: 2,
  wednesday: 3, budh: 3, budhwar: 3, budhvar: 3, budhwaar: 3, buddh: 3,
  thursday: 4, jumeraat: 4, jumerat: 4, jumairat: 4, jumayrat: 4, jumaraat: 4, guruvar: 4,
  friday: 5, jumma: 5, juma: 5, jumah: 5, jummah: 5, jumaa: 5, shukarvar: 5,
  saturday: 6, sanichar: 6, shanivar: 6,
};

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, janwari: 1, janvari: 1, janwary: 1,
  february: 2, feb: 2, farvari: 2, farwari: 2, febuary: 2,
  march: 3, mar: 3, maarch: 3,
  april: 4, apr: 4, aprail: 4, aprel: 4,
  may: 5, mayi: 5,
  june: 6, jun: 6, joon: 6,
  july: 7, jul: 7, julai: 7, julaai: 7,
  august: 8, aug: 8, agast: 8, agust: 8,
  september: 9, sep: 9, sept: 9, sitambar: 9, setambar: 9,
  october: 10, oct: 10, aktubar: 10, octobar: 10, aktoobar: 10,
  november: 11, nov: 11, navambar: 11, novembar: 11,
  december: 12, dec: 12, disambar: 12, desambar: 12, decembar: 12,
};

const PAST_REF = wordSet('pichle last guzishta previous pichhle gaye gya gaya pichhla');
const NEXT_REF = wordSet('agle agla next aglay agli coming aane');
const WEEK = wordSet('hafta week haftah weeks');
const MONTH = wordSet('mahina month mahine');
const YEAR = wordSet('saal year sal baras');
const AGO = wordSet('pehle pahle ago pehlay pehley qabal qabl before phele pehele back');
const DAY_UNIT = wordSet('din days day dinon roz');
const TARIKH = wordSet('tarikh tareekh tarik tareek tarekh date taarikh');
const ORDINAL = wordSet('th st nd rd');

/** Words that mark a future sentence (so "kal" = tomorrow). */
const FUTURE_MARKERS = [
  /\b(dena|dene|deni|karna|karne|karni|lena|lene|leni|bharna|bharni|bharne|jama karna) (hai|hain|he|h|hoga|hogi)\b/,
  /\b(aayega|ayega|aaegi|aayegi|ayegi|aaenge|milega|milegi|milenge|jayega|jaega|jayegi|karunga|karungi|dunga|dungi|lunga|lungi|bharunga)\b/,
  /\b(tomorrow|upcoming|due|remind|reminder|yaad)\b/,
];

export function isFutureSentence(text: string): boolean {
  return FUTURE_MARKERS.some((r) => r.test(text));
}

function monthShift(today: string, delta: number, day?: number): string {
  const d = parseLocalDate(today);
  const target = new Date(d.getFullYear(), d.getMonth() + delta, 1);
  const dim = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day ?? d.getDate(), dim));
  return localDate(target);
}

function weekdayDate(today: string, wd: number, future: boolean, strict: boolean): string {
  const t = parseLocalDate(today).getDay();
  if (future) {
    let diff = (wd - t + 7) % 7;
    if (diff === 0) diff = 7;
    return addDays(today, diff);
  }
  let diff = (t - wd + 7) % 7;
  if (diff === 0 && strict) diff = 7;
  return addDays(today, -diff);
}

function dayOfMonth(today: string, day: number, month: number | null, future: boolean, year?: number): string | null {
  if (!(day >= 1 && day <= 31)) return null;
  const t = parseLocalDate(today);
  let y = year ?? t.getFullYear();
  let m = month != null ? month - 1 : t.getMonth();
  const make = () => {
    const dim = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(day, dim));
  };
  let d = make();
  if (year == null) {
    if (!future && d.getTime() > t.getTime()) {
      if (month != null) y -= 1;
      else m -= 1;
      d = make();
    } else if (future && d.getTime() < t.getTime()) {
      if (month != null) y += 1;
      else m += 1;
      d = make();
    }
  }
  return localDate(d);
}

function numberAt(tokens: string[], i: number): { value: number; end: number } | null {
  const spans = findNumbers(tokens.slice(i, i + 4));
  const s = spans[0];
  if (!s || s.start !== 0) return null;
  return { value: s.value, end: i + s.end };
}

/** All date expressions in canon tokens. */
export function findDates(tokens: string[], today: string, future: boolean): DateHit[] {
  const hits: DateHit[] = [];
  const n = tokens.length;
  for (let i = 0; i < n; i++) {
    const t = tokens[i];
    const nx = tokens[i + 1] ?? '';
    const push = (end: number, date: string, label: string) => {
      hits.push({ start: i, end, date, label });
      i = end - 1;
    };
    if (t === 'aaj' || t === 'today' || t === 'abhi' || (t === 'is' && (nx === 'waqt' || nx === 'din'))) {
      push(t === 'is' ? i + 2 : i + 1, today, 'aaj');
      continue;
    }
    if (t === 'yesterday') { push(i + 1, addDays(today, -1), 'kal'); continue; }
    if ((t === 'last' || t === 'pichli' || t === 'kal') && (nx === 'night' || nx === 'raat')) { push(i + 2, addDays(today, -1), 'kal raat'); continue; }
    // "a week ago", "ek din pehle", "one day back"
    if ((t === 'a' || t === 'one' || t === 'ek' || t === 'aik') && AGO.has(tokens[i + 2] ?? '') && (DAY_UNIT.has(nx) || WEEK.has(nx) || MONTH.has(nx))) {
      const days = DAY_UNIT.has(nx) ? 1 : WEEK.has(nx) ? 7 : 0;
      push(i + 3, days ? addDays(today, -days) : monthShift(today, -1), days === 1 ? 'kal' : days ? '1 hafta pehle' : '1 mahina pehle');
      continue;
    }
    if (t === 'tomorrow') { push(i + 1, addDays(today, 1), 'kal (aane wala)'); continue; }
    if (t === 'kal') {
      if (nx === 'se') continue; // "kal se" (since) is not an entry date
      push(i + 1, addDays(today, future ? 1 : -1), future ? 'kal (aane wala)' : 'kal');
      continue;
    }
    if (t === 'parson' || t === 'parsun') { push(i + 1, addDays(today, future ? 2 : -2), 'parson'); continue; }
    if (t === 'day' && nx === 'before' && tokens[i + 2] === 'yesterday') { push(i + 3, addDays(today, -2), 'parson'); continue; }
    if (PAST_REF.has(t) || NEXT_REF.has(t)) {
      const dir = PAST_REF.has(t) ? -1 : 1;
      if (WEEK.has(nx)) { push(i + 2, addDays(today, 7 * dir), dir < 0 ? 'pichle hafte' : 'agle hafte'); continue; }
      if (MONTH.has(nx)) { push(i + 2, monthShift(today, dir), dir < 0 ? 'pichle mahine' : 'agle mahine'); continue; }
      if (YEAR.has(nx)) { push(i + 2, monthShift(today, 12 * dir), dir < 0 ? 'pichle saal' : 'agle saal'); continue; }
      if (nx in WEEKDAYS) { push(i + 2, weekdayDate(today, WEEKDAYS[nx], dir > 0, true), nx); continue; }
    }
    if (t in WEEKDAYS) {
      push(i + 1, weekdayDate(today, WEEKDAYS[t], future, false), t);
      continue;
    }
    if ((t === 'hafta') && (nx === 'ko' || (DAY_UNIT.has(nx)) || ((nx === 'ke' || nx === 'wale') && DAY_UNIT.has(tokens[i + 2] ?? '')))) {
      const end = nx === 'ko' ? i + 1 : DAY_UNIT.has(nx) ? i + 2 : i + 3;
      push(end, weekdayDate(today, 6, future, false), 'hafta (saturday)');
      continue;
    }
    // month name + day: "dec 12", "december 12th"
    if (t in MONTHS && ((t !== 'may' && t !== 'mar') || /^\d/.test(nx))) {
      const num = numberAt(tokens, i + 1);
      if (num && num.value >= 1 && num.value <= 31 && Number.isInteger(num.value)) {
        let end = num.end;
        if (ORDINAL.has(tokens[end] ?? '')) end++;
        let year: number | undefined;
        if (/^20\d\d$/.test(tokens[end] ?? '')) { year = Number(tokens[end]); end++; }
        const d = dayOfMonth(today, num.value, MONTHS[t], future, year);
        if (d) { push(end, d, `${num.value} ${t}`); continue; }
      }
    }
    // number-led: "15 tarikh", "12 december", "3 din pehle"
    const num = numberAt(tokens, i);
    if (num && Number.isInteger(num.value)) {
      let k = num.end;
      if (ORDINAL.has(tokens[k] ?? '')) k++;
      const a = tokens[k] ?? '';
      if (DAY_UNIT.has(a) && AGO.has(tokens[k + 1] ?? '')) {
        push(k + 2, addDays(today, -num.value), `${num.value} din pehle`);
        continue;
      }
      if (WEEK.has(a) && AGO.has(tokens[k + 1] ?? '')) {
        push(k + 2, addDays(today, -7 * num.value), `${num.value} hafte pehle`);
        continue;
      }
      if (TARIKH.has(a)) {
        let end = k + 1;
        let month: number | null = null;
        if (tokens[end] in MONTHS) { month = MONTHS[tokens[end]]; end++; }
        const d = dayOfMonth(today, num.value, month, future);
        if (d) { push(end, d, `${num.value} tarikh`); continue; }
      }
      if (a in MONTHS && num.value <= 31) {
        let end = k + 1;
        let year: number | undefined;
        if (/^20\d\d$/.test(tokens[end] ?? '')) { year = Number(tokens[end]); end++; }
        const d = dayOfMonth(today, num.value, MONTHS[a], future, year);
        if (d) { push(end, d, `${num.value} ${a}`); continue; }
      }
    }
  }
  return hits;
}

/** Pick the date the user meant: the one next to the word "date"/"tarikh" wins, else the first. */
export function pickDate(tokens: string[], hits: DateHit[]): DateHit | null {
  if (!hits.length) return null;
  for (const h of hits) {
    const a = tokens[h.end] ?? '';
    const b = tokens[h.end + 1] ?? '';
    if (TARIKH.has(a) || ((a === 'wali' || a === 'ki' || a === 'ka') && TARIKH.has(b))) return h;
  }
  return hits[0];
}

export function dateLabel(date: string, today: string): string {
  if (date === today) return 'aaj';
  if (date === addDays(today, -1)) return 'kal';
  if (date === addDays(today, -2)) return 'parson';
  if (date === addDays(today, 1)) return 'kal (aane wala)';
  const d = parseLocalDate(date);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  return `${d.getDate()} ${mon}`;
}
