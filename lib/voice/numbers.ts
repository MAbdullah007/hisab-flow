
import { wordSet } from './normalize.ts';// Urdu / Hindi / English spoken numbers -> values. Works on canon tokens from normalize.ts.

const U: Array<[number, string]> = [
  [1, 'ek aik ik one'],
  [2, 'do two'],
  [3, 'teen tin three'],
  [4, 'char chaar four'],
  [5, 'panch paanch paach panj five'],
  [6, 'chhe chhay chhah chheh chhey six'],
  [7, 'saat sat seven'],
  [8, 'aath ath aat eight'],
  [9, 'nau nao nine'],
  [10, 'das dus ten'],
  [11, 'gyarah gyara giyara gyaarah eleven'],
  [12, 'barah baarah twelve'],
  [13, 'terah thirteen'],
  [14, 'chaudah chauda choda chodah fourteen'],
  [15, 'pandrah pandra pundra fifteen'],
  [16, 'solah sixteen'],
  [17, 'satrah satra seventeen'],
  [18, 'atharah athara attharah eighteen'],
  [19, 'unnis unees unnees unis nineteen'],
  [20, 'bees bis twenty'],
  [21, 'ikkis ikees ikkees'],
  [22, 'bais baees baais'],
  [23, 'teis taees teyees'],
  [24, 'chaubis chobees chaubees chobis'],
  [25, 'pachis pachees pachchees pacchis'],
  [26, 'chhabbis chabbis chhabees chabees'],
  [27, 'sattais sataees sattaees'],
  [28, 'atthais athaees athais'],
  [29, 'untis unatees untees'],
  [30, 'tees tis thirty'],
  [31, 'ikattis iktees ikatees'],
  [32, 'battis battees batees'],
  [33, 'taintis tetees tentees'],
  [34, 'chauntis chautees chontees'],
  [35, 'paintis paintees pentees'],
  [36, 'chhattis chattees chattis'],
  [37, 'saintis saintees sentees'],
  [38, 'artis artees adtees'],
  [39, 'untalis unchalees untalees'],
  [40, 'chalis chalees chaalis forty'],
  [41, 'iktalis iktalees'],
  [42, 'bayalis bayalees biyalees'],
  [43, 'taintalis tentalees'],
  [44, 'chawalis chavalees chawalees'],
  [45, 'paintalis pentalees paintalees'],
  [46, 'chhiyalis chiyalees chhiyalees'],
  [47, 'saintalis sentalees saintalees'],
  [48, 'artalis artalees adtalees'],
  [49, 'unchas unanchas'],
  [50, 'pachas pachaas fifty'],
  [51, 'ikyavan ikawan ikyawan'],
  [52, 'bavan bawan'],
  [53, 'tirpan trepan tirepan'],
  [54, 'chauvan chawan chauwan'],
  [55, 'pachpan'],
  [56, 'chhappan chappan'],
  [57, 'sattavan satawan sattawan'],
  [58, 'atthavan athawan atthawan'],
  [59, 'unsath unsaath'],
  [60, 'saath sath sixty'],
  [61, 'iksath iksaath'],
  [62, 'basath basaath bashath'],
  [63, 'tirsath tirsaath'],
  [64, 'chausath chonsath chaunsath'],
  [65, 'painsath painsaath'],
  [66, 'chhiyasath chiasath chhiyasaath'],
  [67, 'sarsath sarsaath'],
  [68, 'arsath arsaath adsath'],
  [69, 'unhattar'],
  [70, 'sattar seventy'],
  [71, 'ikhattar'],
  [72, 'bahattar'],
  [73, 'tihattar'],
  [74, 'chauhattar'],
  [75, 'pachhattar pachattar pichattar'],
  [76, 'chhihattar'],
  [77, 'sathattar satattar'],
  [78, 'athattar'],
  [79, 'unasi unnasi'],
  [80, 'assi assee eighty'],
  [81, 'ikyasi'],
  [82, 'bayasi'],
  [83, 'tirasi'],
  [84, 'chaurasi'],
  [85, 'pachasi'],
  [86, 'chhiyasi'],
  [87, 'sattasi'],
  [88, 'atthasi athasi'],
  [89, 'navasi nawasi'],
  [90, 'nabbe nawway nabbay ninety'],
  [91, 'ikyanve'],
  [92, 'banve'],
  [93, 'tiranve'],
  [94, 'chauranve'],
  [95, 'pachanve'],
  [96, 'chhiyanve'],
  [97, 'sattanve'],
  [98, 'atthanve'],
  [99, 'ninyanve nanavay ninanve'],
];

const WORD_VALUE = new Map<string, number>();
for (const [v, words] of U) for (const w of words.split(' ')) if (/^[a-z]+$/.test(w)) WORD_VALUE.set(w, v);
WORD_VALUE.set('dedh', 1.5);
WORD_VALUE.set('dhed', 1.5);
WORD_VALUE.set('deedh', 1.5);
WORD_VALUE.set('derh', 1.5);
WORD_VALUE.set('dhai', 2.5);
WORD_VALUE.set('dhaai', 2.5);
WORD_VALUE.set('adhai', 2.5);
WORD_VALUE.set('arhai', 2.5);
WORD_VALUE.set('dhaee', 2.5);

const ENGLISH_TENS = wordSet('twenty thirty forty fifty sixty seventy eighty ninety');
const ENGLISH_TEENS = wordSet('ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen');
const ENGLISH_WORDS = new Set([
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', ...ENGLISH_TENS,
]);

/** Words that are numbers only with supporting context (multiplier / currency / unit after them). */
const AMBIGUOUS = wordSet('do saath sath nau nao sat ath aat bis tin tis one ek ik bara unis');

export const MULTIPLIERS: Record<string, number> = {
  sau: 100, so: 100, soo: 100, sao: 100, hundred: 100,
  hazar: 1000, thousand: 1000, k: 1000, thousands: 1000,
  lakh: 100000, crore: 10000000, million: 1000000, arab: 1000000000,
};
const START_MULTIPLIERS = wordSet('sau hazar lakh crore hundred thousand');

const FRACTION_PREFIX: Record<string, number> = {
  sawa: 0.25, sava: 0.25, swa: 0.25,
  saadhe: 0.5, sadhe: 0.5, sarhe: 0.5, saade: 0.5, sade: 0.5, saarhe: 0.5, saadey: 0.5, sadhay: 0.5,
  paune: -0.25, pone: -0.25, paunay: -0.25, pauney: -0.25,
};

export const UNIT_WORDS = wordSet('kilo kg kgs kilos gram grams gm gms gr dozen darjan darjen dozan litre liter litres liters ltr packet packets paket pack packs pao paao pav piece pieces pc pcs bottle bottles botal cup cups plate plates pleta glass glasses adad meter metre gaz bag bags bori tin dabba dabbe dabay box boxes kartan carton roti rotiyan naan unit units ml mann maund tola tolay jora jore set sets samose samosay ande anday ticket tickets seer gaddi gutthi pair pairs tablets strip strips sheet sheets feet foot inch kanal marla ghante ghanta hours hour mahine saal month months year years log bande banday persons people admi');

export const CURRENCY_WORDS = wordSet('rs rupay pkr paise paisay paisa pese paisey');
const CONTEXT_AFTER = wordSet('din days day tarikh tareekh tarik tareekh tarikh date baje bje');

export interface NumberSpan {
  start: number;
  end: number; // exclusive
  value: number;
  words: boolean; // contains a word number
  multiplied: boolean;
  count?: boolean; // a spoken count before an item ("do chai"), never the amount
  each?: boolean; // "50 50 ki": the price said twice = price per item
}

/** Value of a spoken small count word ("do" 2, "teen" 3, "two" 2), 1..20, else undefined. */
export function countWord(w: string): number | undefined {
  const v = WORD_VALUE.get(w);
  return v != null && Number.isInteger(v) && v >= 1 && v <= 20 ? v : undefined;
}

function isDigits(t: string): boolean {
  return /^\d+(\.\d+)?$/.test(t);
}

function baseValue(tokens: string[], j: number, prevIsPrefix: boolean): number | null {
  const t = tokens[j];
  if (isDigits(t)) return parseFloat(t);
  if (t === 'adha' || t === 'aadha' || t === 'aadhi' || t === 'adhi' || t === 'half') {
    return UNIT_WORDS.has(tokens[j + 1] ?? '') ? 0.5 : null;
  }
  const v = WORD_VALUE.get(t);
  if (v == null) return null;
  if (AMBIGUOUS.has(t) && !prevIsPrefix) {
    const next = tokens[j + 1] ?? '';
    // "one fifty" (150), "one point five lakh": an English tens/teens word or "point" right after
    const engPair = t === 'one' && (ENGLISH_TENS.has(next) || ENGLISH_TEENS.has(next) || next === 'point');
    const ok = engPair || next in MULTIPLIERS && next !== 'k' && next !== 'so' || CURRENCY_WORDS.has(next) || UNIT_WORDS.has(next) || CONTEXT_AFTER.has(next);
    if (!ok) return null;
    // "daal do sau" is still a number; "kar do 500" is not (handled: next must be multiplier/currency/unit)
  }
  return v;
}

function parseAt(tokens: string[], i: number): NumberSpan | null {
  let total = 0;
  let cur = 0;
  let j = i;
  let last: '' | 'base' | 'small' | 'big' = '';
  let lastWasEnglishTens = false;
  let frac = 0;
  let fracPos = -1;
  let words = false;
  let multiplied = false;
  let lastBaseDigit = false;
  let engSmall = false; // last base was a lone English 1-19 word ("one" in "one fifty")
  let pointDone = false;
  let end = i;
  const n = tokens.length;
  while (j < n) {
    const t = tokens[j];
    if (t in FRACTION_PREFIX && fracPos < 0 && (last === '' || last === 'big')) {
      const nx = tokens[j + 1] ?? '';
      if (WORD_VALUE.has(nx) || isDigits(nx) || START_MULTIPLIERS.has(nx)) {
        frac = FRACTION_PREFIX[t];
        fracPos = j;
        j++;
        continue;
      }
      break;
    }
    const base = baseValue(tokens, j, fracPos === j - 1 && fracPos >= 0);
    if (base != null) {
      const isWord = !isDigits(t);
      if (last === 'base') {
        // spoken English prices: "one fifty" = 150, "two twenty five" = 225, "twelve fifty" = 1250
        if (engSmall && !pointDone && isWord && (ENGLISH_TENS.has(t) || ENGLISH_TEENS.has(t)) && !UNIT_WORDS.has(tokens[j + 1] ?? '')) {
          cur = cur * 100 + base;
          engSmall = false;
          lastWasEnglishTens = ENGLISH_TENS.has(t);
          j++;
          end = j;
          continue;
        }
        if (pointDone || !(lastWasEnglishTens && isWord && base < 10 && ENGLISH_WORDS.has(t))) break;
        cur += base;
        lastWasEnglishTens = false;
        j++;
        end = j;
        continue;
      }
      if (last !== '' && UNIT_WORDS.has(tokens[j + 1] ?? '')) break; // "5 hazar 2 kilo" -> stop
      let b = base;
      if (fracPos >= 0) {
        b = base + frac;
        frac = 0;
        fracPos = -2; // consumed
      }
      if (last === 'big' || last === '') cur = b;
      else cur += b;
      engSmall = isWord && ENGLISH_WORDS.has(t) && base < 20 && cur === b;
      last = 'base';
      lastWasEnglishTens = ENGLISH_TENS.has(t);
      lastBaseDigit = !isWord;
      words = words || isWord;
      j++;
      end = j;
      continue;
    }
    // "one point five lakh", "2 point 5 hazar"
    if (t === 'point' && last === 'base' && !pointDone) {
      const nx = tokens[j + 1] ?? '';
      const d = /^\d$/.test(nx) ? Number(nx) : WORD_VALUE.get(nx);
      if (d != null && d < 10 && Number.isInteger(d)) {
        cur += d / 10;
        pointDone = true;
        engSmall = false;
        j += 2;
        end = j;
        continue;
      }
      break;
    }
    const mult = MULTIPLIERS[t];
    if (mult) {
      if (t === 'k' && !(last === 'base' && lastBaseDigit)) break;
      if ((t === 'so' || t === 'soo' || t === 'sao') && last !== 'base') break;
      if (last === '' && fracPos < 0 && !START_MULTIPLIERS.has(t)) break;
      if (last === 'small' && mult === 100) break;
      if (fracPos >= 0) {
        cur = 1 + frac;
        frac = 0;
        fracPos = -2;
      }
      words = words || t !== 'k';
      multiplied = true;
      engSmall = false;
      pointDone = false;
      if (mult === 100) {
        cur = (cur || 1) * 100;
        last = 'small';
      } else {
        total += (cur || 1) * mult;
        cur = 0;
        last = 'big';
      }
      j++;
      end = j;
      continue;
    }
    if ((t === 'and' || t === 'aur') && (last === 'small' || last === 'big')) {
      const nx = tokens[j + 1] ?? '';
      if ((t === 'and' && ENGLISH_WORDS.has(nx)) || (t === 'aur' && WORD_VALUE.has(nx) && (tokens[j + 2] ?? '') in MULTIPLIERS)) {
        j++;
        continue;
      }
    }
    break;
  }
  if (end === i) return null;
  const value = Math.round((total + cur) * 100) / 100;
  if (!(value > 0)) return null;
  return { start: i, end, value, words, multiplied };
}

/** Find all number spans in canon tokens. */
export function findNumbers(tokens: string[]): NumberSpan[] {
  const out: NumberSpan[] = [];
  let i = 0;
  while (i < tokens.length) {
    const span = parseAt(tokens, i);
    if (span) {
      out.push(span);
      i = span.end;
    } else i++;
  }
  return out;
}

/** Parse a whole phrase as a number ("do sau pachas" -> 250). */
export function parseNumberPhrase(text: string[]): number | null {
  const spans = findNumbers(text);
  return spans.length ? spans[0].value : null;
}

export function isNumberWord(t: string): boolean {
  return WORD_VALUE.has(t) || t in MULTIPLIERS || t in FRACTION_PREFIX || isDigits(t);
}
