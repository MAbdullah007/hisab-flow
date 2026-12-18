// Text normalisation for Roman Urdu / English / Urdu-script speech transcripts.
// Pure functions, no dependencies.

const URDU_DIGITS: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

// Common money words in Urdu script -> Roman. Applied word by word before char fallback.
const URDU_WORDS: Record<string, string> = {
  'روپے': 'rupay', 'روپیہ': 'rupay', 'روپئے': 'rupay', 'روپ': 'rupay',
  'ہزار': 'hazar', 'سو': 'sau', 'لاکھ': 'lakh', 'کروڑ': 'crore', 'ڈیڑھ': 'dedh', 'ڈھائی': 'dhai',
  'سوا': 'sawa', 'ساڑھے': 'saadhe', 'پونے': 'paune', 'آدھا': 'adha',
  'ایک': 'ek', 'دو': 'do', 'تین': 'teen', 'چار': 'char', 'پانچ': 'panch', 'چھ': 'chhe', 'سات': 'saat',
  'آٹھ': 'aath', 'نو': 'nau', 'دس': 'das', 'بیس': 'bees', 'پچاس': 'pachas', 'سو روپے': 'sau rupay',
  'آج': 'aaj', 'کل': 'kal', 'پرسوں': 'parson', 'چائے': 'chai', 'پیٹرول': 'petrol', 'پٹرول': 'petrol',
  'سبزی': 'sabzi', 'دودھ': 'doodh', 'آٹا': 'aata', 'کرایہ': 'kiraya', 'بجلی': 'bijli', 'دوائی': 'dawai',
  'دوا': 'dawa', 'کھانا': 'khana', 'بل': 'bill', 'تنخواہ': 'tankhwah', 'ادھار': 'udhaar', 'قرض': 'qarz',
  'دیے': 'diye', 'دئیے': 'diye', 'دیئے': 'diye', 'لیے': 'liye', 'لئے': 'liye', 'خرچ': 'kharch',
  'کیے': 'kiye', 'کئے': 'kiye', 'کیا': 'kiya', 'کا': 'ka', 'کی': 'ki', 'کے': 'ke', 'کو': 'ko',
  'سے': 'se', 'میں': 'mein', 'اور': 'aur', 'نے': 'ne', 'واپس': 'wapas', 'مل': 'mil', 'ملی': 'mili',
  'ملے': 'mile', 'آئی': 'aayi', 'آئے': 'aaye', 'بینک': 'bank', 'کیش': 'cash', 'نقد': 'naqd',
  'گیس': 'gas', 'پانی': 'pani', 'گوشت': 'gosht', 'چینی': 'cheeni', 'گھی': 'ghee', 'دال': 'daal',
  'چاول': 'chawal', 'انڈے': 'anday', 'دہی': 'dahi', 'پھل': 'phal', 'زکوٰۃ': 'zakat', 'زکوۃ': 'zakat',
  'صدقہ': 'sadqa', 'عیدی': 'eidi', 'فیس': 'fees', 'اسکول': 'school', 'گھر': 'ghar', 'رکشہ': 'rickshaw',
  'ہٹاؤ': 'hatao', 'ڈیلیٹ': 'delete', 'کتنا': 'kitna', 'کتنے': 'kitne', 'کتنی': 'kitni',
};

// Character fallback for Urdu script (rough, keeps words recognisable).
const URDU_CHARS: Record<string, string> = {
  'ا': 'a', 'آ': 'aa', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ٹ': 't', 'ث': 's', 'ج': 'j', 'چ': 'ch', 'ح': 'h',
  'خ': 'kh', 'د': 'd', 'ڈ': 'd', 'ذ': 'z', 'ر': 'r', 'ڑ': 'r', 'ز': 'z', 'ژ': 'zh', 'س': 's', 'ش': 'sh',
  'ص': 's', 'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ک': 'k', 'ك': 'k',
  'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ں': 'n', 'و': 'o', 'ہ': 'h', 'ھ': 'h', 'ء': '', 'ی': 'i',
  'ي': 'i', 'ے': 'e', 'ئ': 'i', 'ۃ': 'h', 'ة': 'h', 'ؤ': 'o', 'أ': 'a', 'إ': 'i',
};

const URDU_RE = /[\u0600-\u06FF]/;

function transliterateUrdu(word: string): string {
  if (URDU_WORDS[word]) return URDU_WORDS[word];
  let out = '';
  for (const ch of word) out += URDU_CHARS[ch] ?? (URDU_RE.test(ch) ? '' : ch);
  return out;
}

/** Tokens that must not be split at the digit/letter boundary. */
const KEEP_ALNUM = new Set(['4g', '3g', '5g', '2g', 'k2', 'h2o']);

/**
 * Normalise a transcript into tokens. Keeps "," as its own token (item separator),
 * keeps decimals ("1.5"), removes thousands separators ("1,50,000" -> "150000").
 */
export function tokenize(input: string): string[] {
  let s = (input || '').normalize('NFKC');
  s = s.replace(/[۰-۹٠-٩]/g, (d) => URDU_DIGITS[d] ?? d);
  s = s.replace(/[\u064B-\u065F\u0670]/g, ''); // Urdu diacritics
  if (URDU_RE.test(s)) {
    s = s
      .split(/(\s+)/)
      .map((w) => (URDU_RE.test(w) ? transliterateUrdu(w.replace(/[،۔؟]/g, '')) + (/[،]/.test(w) ? ' ,' : '') : w))
      .join('');
  }
  s = s.toLowerCase();
  s = s.replace(/[₨₹]/g, ' rs ').replace(/\/-/g, ' rs ').replace(/\$/g, ' dollar ').replace(/€/g, ' euro ').replace(/£/g, ' pound ');
  s = s.replace(/\brs\./g, 'rs ').replace(/\bp\.?k\.?r\b/g, 'pkr');
  // thousands separators: 1,50,000 / 150,000 / 2,500
  s = s.replace(/\d{1,3}(?:,\d{2,3})+(?:\.\d+)?/g, (m) => (/^\d{1,3}(,\d{3})+(\.\d+)?$|^\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/.test(m) ? m.replace(/,/g, '') : m));
  s = s.replace(/[&]/g, ' and ');
  s = s.replace(/[،]/g, ',');
  // keep decimals, drop other dots
  s = s.replace(/(\d)\.(\d)/g, '$1\u0001$2');
  s = s.replace(/[.!?؟۔;:"“”‘’()\[\]{}<>|/\\*_+=~`^#@]/g, ' ');
  s = s.replace(/'/g, '');
  s = s.replace(/-/g, ' ');
  s = s.replace(/\u0001/g, '.');
  s = s.replace(/,/g, ' , ');
  const raw = s.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const t of raw) {
    if (KEEP_ALNUM.has(t) || !/\d/.test(t) || /^\d+(\.\d+)?$/.test(t)) {
      out.push(t);
      continue;
    }
    // split digit/letter boundaries: "3000ka" -> 3000 ka, "rs500" -> rs 500, "50k" -> 50 k
    const parts = t.match(/\d+(?:\.\d+)?|[^\d]+/g) || [t];
    for (const p of parts) if (p) out.push(p);
  }
  return out;
}

/** Lowercased, punctuation-free single string (for whole-phrase checks). */
export function normalizeText(input: string): string {
  return tokenize(input).join(' ');
}

/** Canonical spellings for very common variants (applied before lexicon lookups). */
// value:variants|value:variants ...
const CANON_SRC =
  'chai:chaye chae chaey chaai chay chaa chaaye chaie|kharcha:kharch karcha kharchaa kharchay kharche karch|' +
  'rs:rupay rupaye rupee rupees rupaiye rupiya rupiye rupe rupy rupya ruppe ruppay ruppees rupaya roopay roopaye rupaey pkr rps|' +
  'aata:atta ata aataa|doodh:dudh dhoodh dood doodhh dhudh|' +
  'sabzi:sabji subzi sabzee sabziyan sabziyaan subji sabzian|' +
  'udhaar:udhar udaar udhhar udhaarr udhari udhaari udar adhar udhr|qarz:qarza karz karza qarzah qarzz karja karj|' +
  'hazar:hazaar hajar hajaar hzar hazzar hazr hazarr hazara hazare hazzaar|' +
  'lakh:lac lacs lakhs laakh lak lakk lakha lach|crore:karor karod crores caror krore karoor cr|' +
  'kiraya:kiraaya kiraye kirayah kraya kirya|dawai:dawaai dawaee dawa davai dvai dawaiyan dawaiyaan dwai dawaii|' +
  'bijli:bijlee bjli bijly bijle bigli|tankhwah:tankhwa tankha tankhah tankhuwa tankhwaah tankhaa tanqa tankhuah|' +
  'aaj:aj aaja aajj|kal:kl kall|parson:parso parsoon parsun parsu parsoo|' +
  'pichle:pichhle pichlay pichley pichla pichhla pichli pichhli pechle pichele pichlee|' +
  'hafta:hafte hafty haftay hafteh|mahina:mahine mahiney mahinay maheene mahinah mahene|' +
  'mein:main me mai mien mn men|diye:diey diay dye diae diyay diyey|diya:dia diyaa|liye:liey liay liyay|' +
  'liya:lia liyaa|kiye:kiey kie kiay kiyey|kiya:kia kiyaa|wapas:waapas wapis vapas wapus vapis waapis wapes|' +
  'aur:or aor our';
const CANON: Record<string, string> = {};
for (const g of CANON_SRC.split('|')) {
  const [v, ks] = g.split(':');
  for (const k of ks.split(' ')) CANON[k] = v;
}

/** Set from a space-separated word list (keeps the bundle small). */
export function wordSet(s: string): Set<string> {
  return new Set(s.split(' '));
}

export function canon(word: string): string {
  return CANON[word] ?? word;
}

/** Phonetic key: merges common Roman Urdu spelling variants. */
export function phoneticKey(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return '';
  w = w
    .replace(/ph/g, 'f')
    .replace(/q/g, 'k')
    .replace(/ck/g, 'k')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/x/g, 'ks')
    .replace(/c(?!h)/g, 'k')
    .replace(/([bcdgjkpt])h/g, '$1') // aspirates: kh->k, dh->d, bh->b
    .replace(/(.)\1+/g, '$1'); // doubles
  const first = w[0];
  const rest = w
    .slice(1)
    .replace(/[aeiouy]+/g, (m: string, off: number, str: string) => (off + m.length === str.length ? '' : /^[ae]/.test(m) ? 'a' : /^[iy]/.test(m) ? 'i' : 'u'))
    .replace(/h$/, '');
  return (/[aeiouy]/.test(first) ? 'a' : first) + rest;
}

/** Levenshtein distance with early exit when above max. */
export function editDistance(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  let prev = new Array(lb + 1);
  let cur = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[lb];
}

/** Allowed edit distance for fuzzy matching (none below length 4). */
export function fuzzyBudget(len: number): number {
  if (len < 4) return 0;
  if (len < 7) return 1;
  return 2;
}

/** True when two words are the same word allowing spelling variants. */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const ca = canon(a);
  const cb = canon(b);
  if (ca === cb) return true;
  if (Math.min(a.length, b.length) >= 3 && phoneticKey(ca) === phoneticKey(cb)) return true;
  const budget = Math.min(fuzzyBudget(a.length), fuzzyBudget(b.length));
  return budget > 0 && editDistance(ca, cb, budget) <= budget;
}

export function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
