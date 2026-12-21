// parseVoice(): Roman Urdu / English / Urdu-script transcript -> VoicePlan. PURE: never writes.
import type { Category, DebtRecord, Transaction, TransactionType } from '../types';
import type { DraftEntry, VoiceContext, VoiceIntent, VoicePlan } from './types';
import { dateLabel, findDates, isFutureSentence, pickDate, type DateHit } from './dates.ts';
import { getLearned, titleKey, titleTokens, type Learned } from './learn.ts';
import { defaultIcon, exactLookup, keysForTerm, mergePlaces, placeOf, properCase } from './lexicon.ts';
import { categoryByName, categoryWords, findAccounts, lexWord, nameMatch, resolveCategoryName, type AccountHit, type Kind } from './match.ts';
import { canon, capitalize, dedupeRepeats, phoneticKey, sameWord, spellingVariants, tokenize, wordSet } from './normalize.ts';
import { STOP_SRC } from './stoplists.ts';
import { countWord, CURRENCY_WORDS, findNumbers, UNIT_WORDS, type NumberSpan } from './numbers.ts';
import { parseCommand } from './commands.ts';
import { answerQuestion, HELP, langOf, looksLikeQuestion, money } from './question.ts';

// ---------------------------------------------------------------- word sets

const FOREIGN: Record<string, string> = {
  dollar: 'USD', dollars: 'USD', usd: 'USD', dolar: 'USD', daalar: 'USD', dalar: 'USD', dollor: 'USD',
  riyal: 'SAR', riyals: 'SAR', rial: 'SAR', sar: 'SAR', dirham: 'AED', dirhams: 'AED', aed: 'AED', durham: 'AED',
  pound: 'GBP', pounds: 'GBP', gbp: 'GBP', euro: 'EUR', euros: 'EUR', eur: 'EUR', yuan: 'CNY', taka: 'BDT',
  canadian_dollar: 'CAD', cad: 'CAD', aud: 'AUD', ringgit: 'MYR', lira: 'TRY', kd: 'KWD', dinar: 'KWD',
};

const BRANDS = wordSet('careem uber indrive yango bykea foodpanda cheetay talabat daraz kfc mcdonalds dominos subway pso shell netflix ptcl lesco iesco mepco sngpl ssgc wapda kelectric jazz zong telenor ufone nayatel stormfiber imtiaz chughtai khaadi bata');
const SEPARATORS = wordSet(', aur and phir fir plus then also sath_hi uske_baad');

const STRONG_INCOME = wordSet('salary salry tankhwah bonus profit munafa kamaya kamaye kamai income received receive recieved credited freelance fiverr upwork payoneer refund cashback pension amdani aamdani wazifa scholarship stipend increment arrears earned earning commission dividend');
const WEAK_INCOME = wordSet('mili mila mile milay aayi aaye aaya aya ayi aye aai aae ai got milgaye milgayi aagaye aagayi wasool wasul wusool');
const EXPENSE_CUES = wordSet('kharcha diye diya pay paid bhara bhari bhare kharida khareeda khareedi kharidi liya liye spent spend bought buy order dalwaya dalwaye karwaya karwaye bheje bheja lagaye lage laga lagay gaye gaya chuke nikle kate kata katay');

const FILLER = wordSet('kharcha kharch kiye kiya kar kara kari kare karo kardo krdo karde kardiya kardiye karna karni karne diye diya de dein den dena dedo dediye dediya liya liye li le lena lo lene mila mili mile milay aaye aayi aaya aya ayi aye aai aae dalwaya dalwaye dalwai dalwa dalwaaya daala dala dale daale daali daalo dalo karwaya karwaye karwai karwa karaya bhara bhari bhare bharwaya kharida khareeda khareedi kharidi khareede kharide liyaa pay paid payment spent spend bought buy purchased purchase got add added likho likh likhdo note save entry hai hain he h tha thi the thay hua hui hue huye hoa ho gaye gaya gayi gai gya lagaye lage laga lagay lagi bheje bheja bhejay chuke chuka rs rupay paise paisay paisa pese ka ke ki ko ne se sy mein pe par per pr wala wali wale walay for on of a an to in at from by via is maine mene meine humne hamne mera meri mere apna apni apne i my we raat subah shaam sham dopahar dopehar morning evening night tonight abhi date tarikh tareekh category aaj kal bhi toh to please plz zara ji jee haan han acha ok okay bas sirf only wo woh yeh ye is us uska uski transaction record order nikale nikala nikalwaye nikalwaya kharche expense income kat kate kata katay cut hogaye hogaya hogayi gye wasool wasul received receive credited earned dalwana dalwani karwana bharna kitne kitna transfer kiyay hy do di diyay dedi dijiye naya nayi nahi nhi nahin pata kaise kaisa hello hi mujhe theek shukriya pi piya pee khaya khayi mangwaya mangwaye mangwayi manga mangaya liyay karaye karayi dalwayi yaar yar yara boss jani jaani oye oy accha achha hmm hmmm wese waise vaise matlab aa aagaya aagayi aagaye aagai gyi gae' +
  // iPhone English transcripts + more Roman Urdu glue words (never item names)
  ' one ek aik ik me had have has having it its worth cost costs costing priced this that these those ago days din pehle' +
  ' jo jis jiska jiski aid ayd adding buying took bought just some with was were am are be been did does get gets gave give' +
  ' given around about approx approximately rupee rupees bucks paisay daalo daaldo dalo likhna likho likhain' +
  ' karein krdein kardein kardena kardain kijiye kijye pls plz kindly lekin magar another dobara again' +
  ' uske iske iska iski unka unki unke inka inki inke its' +
  ' hum humlog log wahan wahaan wahan_pe yahan yahaan udhar idhar went go going gye gaye lage lagay lagey there we our hisaab hisab hesab each fi');
// price / amount talk: "chai ki kimat itni thi 50", "petrol ka rate 280", "sabzi ka total 450" -> never in a title.
// Spelling variants (ee/i, k/q, aa/a, final h, ai/ay, w/v) come from spellingVariants().
const PRICE_BASE = 'kimat keemat qeemat qimat kimaat price prices pricing rate rates total totl amount amt raqam rakam ' +
  'itna itni itne itnay utna utni utne utnay jitna jitni jitne takreeban taqreeban takriban lagbhag approx approximately ' +
  'about around almost kareeb qareeb kam_o_besh sirf bas only just matlab yaani acha achha accha haan han yaar yar ' +
  'lagay lage laga lagi lagey hua hue hui huwa huye tha thi the thay worth charges charged charge ' +
  // talk openers: "acha suno", "dekho yaar", "umm", "so basically"
  'suno sunain sunen sunna dekho dekhen listen umm um uh uhh hmm so basically actually';
const PRICE = new Set<string>();
for (const w of PRICE_BASE.split(' ')) for (const v of spellingVariants(w)) PRICE.add(v);
for (const w of ['bas', 'han', 'the', 'just', 'only', 'about', 'around']) PRICE.add(w);
// variants that are real words elsewhere stay out ("rait", "thee" are harmless; "kam" is "less"/"work" and stays out)
for (const w of ['kam', 'bus', 'tota', 'hoo']) PRICE.delete(w);
for (const w of PRICE) FILLER.add(w);
// open stopword lists (see stoplists.ts header), minus anything the lexicon or places know
let STOP: Set<string> | null = null;
const STOP_PROTECT = wordSet('computer fire ghar home help interest mill page pages team system research index line card gift game ' +
  'class school doctor dawai petrol chai doodh bill cab bus rent naam name love dil phone mobile book books cake show tickets ticket');
function isStop(w: string): boolean {
  if (!STOP) STOP = new Set(STOP_SRC.split(' '));
  if (FILLER.has(w) && !CONNECTORS.has(w)) return true;
  if (!STOP.has(w) || STOP_PROTECT.has(w) || ALNUM.test(w)) return false;
  return !(exactLookup(w) || placeOf(w) || properCase(w));
}
// "750 uske" / "iske 200": an amount for the item just named
const BACK_REF = wordSet('uske iske uska iska uski iski its it that us_ka');
// vocative fillers that are only dropped when they open the title ("bhai aaj chai 50"), never inside a name ("Zain bhai")
const LEAD_FILLER = wordSet('bhai bhaii bro dost janab sir');
// short tokens allowed to stay in a title
const SHORT_OK = wordSet('ac tv uc bp dr gb mb 4g 3g 5g pc ok');
const ALNUM = /^(?=.*\d)(?=.*[a-z])[a-z0-9]+$/;
// command words that are fillers only when they open a segment ("ad chai 50", never "facebook ad 5000")
const LEAD_COMMAND = wordSet('ad ads add');
// unit words that are also items ("12 anday") keep their category meaning
const COUNT_BLOCK = wordSet('kar daal dal de likh add save karo kardo bana banao hata rakh shift bhej move');
const ITEM_UNITS = wordSet('anday ande samose samosay roti rotiyan naan ticket tickets tablets');
const CONNECTORS = wordSet('ka ki ke');
const VERB_AFTER_DAAL = wordSet('do diya diye dein den dena di dedo diyo dijiye dalo');
const KAR_DO = wordSet('do diya diye dein den dena di dijiye lo liya liye');

const DEBT_WORDS = wordSet('udhaar qarz loan borrow borrowed lent lend karza');
const SETTLE_WORDS = wordSet('wapas lautaye lautaya lauta lotaye lotaya lota lautay returned return chuka chukaya chukaye chukta ada repaid payback settle settled clear wapsi lotadiye lautadiye');
const GIVE = wordSet('diye diya de dedo dediye dediya diyay bheje bheja gave given lent lend');
const TAKE = wordSet('liye liya le li lia took borrowed borrow liyay pakray mangwaye mange');

const DELETE_WORDS = wordSet('hatao hata hatado hatana hatain hataein hatadein delete remove mitao mita mitado mitadein cancel nikalo khatam erase deleted dlt urao udao uda ura');
const EDIT_VERBS = wordSet('kar karo kardo krdo karde kardein badlo badal badaldo change update set theek thik sahi correct edit replace banao bana karein krdein daal dalo daalo');
const REF_WORDS = wordSet('pichle last aakhri akhri latest recent previous wali wala wale entry transaction record abhi pehli galat ghalat wrong yeh ye wo woh abhi_wali');
const FIELD_WORDS: Record<string, 'categoryId' | 'date' | 'amount' | 'title' | 'accountId'> = {
  category: 'categoryId', categry: 'categoryId', catagory: 'categoryId', kategory: 'categoryId', categori: 'categoryId', cat: 'categoryId', qism: 'categoryId',
  date: 'date', tarikh: 'date', tareekh: 'date', din: 'date', din_: 'date',
  amount: 'amount', raqam: 'amount', rakam: 'amount', price: 'amount', qeemat: 'amount', keemat: 'amount', paise: 'amount', amout: 'amount',
  naam: 'title', name: 'title', title: 'title', nam: 'title',
  account: 'accountId', akaunt: 'accountId', khata: 'accountId', wallet: 'accountId',
};
const TRANSFER_VERBS = wordSet('transfer transferred bheje bheja send sent daale dale daala dala dalwaye dalwaya jama deposit deposited move shift nikale nikala nikalwaye nikalwaya withdraw withdrawal withdrew nikle');
const DEPOSIT = wordSet('daale dale daala dala dalwaye dalwaya jama deposit deposited');
const WITHDRAW = wordSet('nikale nikala nikalwaye nikalwaya withdraw withdrawal withdrew nikle');
const NAME_STOP = new Set([...FILLER, 'udhaar', 'qarz', 'loan', 'wapas', 'mujhe', 'mujh', 'humein', 'mujhse', 'maine', 'bhai_',
  'dost', 'yaar', 'friend', 'ek', 'hazar', 'sau', 'lakh', 'aur', 'and', 'diye', 'liye']);

// ---------------------------------------------------------------- helpers

interface Tok {
  raw: string[];
  t: string[]; // canon tokens (bigrams like "uske baad" merged)
  text: string;
}

function prep(transcript: string): Tok {
  const all = tokenize(transcript);
  // iOS repeats the whole sentence (or every growing prefix of it): collapse, ignoring commas
  const bare = all.filter((x) => x !== ',');
  const once = dedupeRepeats(bare);
  // well-known places become one token ("do darya" -> do_darya) before numbers and fillers see them
  const raw0 = mergePlaces(once.length < bare.length ? once : all).tokens;
  const t: string[] = [];
  const raw: string[] = [];
  for (let i = 0; i < raw0.length; i++) {
    const a = canon(raw0[i]);
    const b = raw0[i + 1] ? canon(raw0[i + 1]) : '';
    const c = raw0[i + 2] ? canon(raw0[i + 2]) : '';
    if ((a === 'uske' || a === 'iske') && b === 'baad') { t.push('uske_baad'); raw.push('uske baad'); i++; continue; }
    if (a === 'us' && b === 'ke' && c === 'baad') { t.push('uske_baad'); raw.push('us ke baad'); i += 2; continue; }
    if (a === 'sath' && b === 'hi') { t.push('sath_hi'); raw.push('sath hi'); i++; continue; }
    // iOS writes the spoken "ke" as "key"/"k"/"kay": "tea key 50" = "tea ke 50" (never "50 k" = 50 thousand)
    if ((a === 'k' || a === 'key' || a === 'kay' || a === 'kee') && /^\d/.test(b) && i > 0 && !/^\d/.test(raw0[i - 1])) {
      t.push('ke');
      raw.push(raw0[i]);
      continue;
    }
    t.push(a);
    raw.push(raw0[i]);
  }
  return { raw, t, text: t.join(' ') };
}

function strongItem(w: string): boolean {
  const e = exactLookup(w);
  return !!e && e.w >= 2;
}

function titleCase(words: string[]): string {
  const out = words.map((w) => properCase(w) ?? (ALNUM.test(w) && !/^\d/.test(w) ? w.toUpperCase() : w));
  if (!out.length) return '';
  out[0] = properCase(words[0]) ? out[0] : capitalize(out[0]);
  return out.join(' ');
}

function inSpans(i: number, spans: Array<{ start: number; end: number }>): boolean {
  for (const s of spans) if (i >= s.start && i < s.end) return true;
  return false;
}

// ---------------------------------------------------------------- analysis of the whole transcript

interface Analysis {
  tk: Tok;
  future: boolean;
  nums: NumberSpan[]; // excluding date numbers
  dates: DateHit[];
  accounts: AccountHit[];
  learned: Learned;
  ctx: VoiceContext;
}

function analyse(transcript: string, ctx: VoiceContext): Analysis {
  const tk = prep(transcript);
  const future = isFutureSentence(tk.text);
  const dates = findDates(tk.t, ctx.today, future);
  const nums0 = findNumbers(tk.t).filter((n) => !dates.some((d) => n.start < d.end && n.end > d.start));
  const t = tk.t;
  const nums: NumberSpan[] = [];
  for (let i = 0; i < nums0.length; i++) {
    const n = nums0[i];
    const m = nums0[i + 1];
    // "50 50 ki" / "pachas pachas": the same price twice = price per item
    if (m && m.start === n.end && m.value === n.value && !n.multiplied) {
      nums.push({ ...n, end: m.end, each: true });
      i++;
    } else nums.push(n);
  }
  // spoken counts before an item: "do chai", "teen samose", "two teas", "2 cold drinks 200" (never the amount)
  const itemWord = (w: string) => !!w && (strongItem(w) || (w.length > 3 && w.endsWith('s') && strongItem(w.slice(0, -1))) || ITEM_UNITS.has(w) || !!placeOf(w));
  const itemAt = (k: number) => itemWord(t[k]) || (k + 1 < t.length && (strongItem(`${t[k]}_${t[k + 1]}`) || strongItem(`${t[k]}_${t[k + 1].replace(/s$/, '')}`)));
  for (let k = 0; k + 1 < t.length; k++) {
    if (k > 0 && COUNT_BLOCK.has(t[k - 1])) continue; // "kar do", "likh do"
    if (!itemAt(k + 1)) continue;
    const existing = nums.find((n) => n.start === k);
    if (existing) {
      // a single small number before an item, with another amount in the sentence, is a count
      const v = existing.value;
      if (existing.end === k + 1 && !existing.multiplied && Number.isInteger(v) && v >= 2 && v <= 20 && nums.some((o) => o !== existing && o.value > v)) existing.count = true;
      continue;
    }
    const v = countWord(t[k]);
    if (v == null || inSpans(k, nums) || dates.some((d) => k >= d.start && k < d.end)) continue;
    nums.push({ start: k, end: k + 1, value: v, words: true, multiplied: false, count: true });
  }
  nums.sort((x, y) => x.start - y.start);
  const accounts = findAccounts(tk.t, ctx.accounts, strongItem).filter((a) => !inSpans(a.start, nums));
  const learned = getLearned(ctx.transactions, ctx.categories);
  return { tk, future, nums, dates, accounts, learned, ctx };
}

type NumRole = 'amount' | 'qty' | 'foreign';

function numRole(a: Analysis, n: NumberSpan, others: NumberSpan[]): NumRole {
  const t = a.tk.t;
  const next = t[n.end] ?? '';
  const prev = t[n.start - 1] ?? '';
  if (n.count) return 'qty';
  if (FOREIGN[next] || FOREIGN[prev]) return 'foreign';
  if (CURRENCY_WORDS.has(next) || CURRENCY_WORDS.has(prev)) return 'amount';
  if (UNIT_WORDS.has(next)) return 'qty';
  if (next === 'din' || next === 'baje' || next === 'bje') return 'qty';
  // "3 burger 1500": small plain count directly before an item, another amount exists
  if (n.value <= 20 && Number.isInteger(n.value) && !n.multiplied && next && !CONNECTORS.has(next) && lexWord(next)) {
    const pool = others.length > 1 ? others : a.nums;
    const rest = pool.filter((o) => o !== n);
    if (rest.some((o) => o.value > n.value && !lexWord(t[o.end] ?? ''))) return 'qty';
  }
  return 'amount';
}

// ---------------------------------------------------------------- category detection

interface CatResult {
  categoryId?: number;
  newCategory?: DraftEntry['newCategory'];
  strength: number; // 0 none, 1 weak, 2 lexicon, 3 explicit/learned
  why: string;
  used: Set<number>; // token indexes that named the category (strip from title)
}

function explicitCategory(a: Analysis, s: number, e: number, kind: Kind): CatResult | null {
  const t = a.tk.t;
  const used = new Set<number>();
  for (let i = s; i < e; i++) {
    if (FIELD_WORDS[t[i]] !== 'categoryId' || t[i] === 'cat' || t[i] === 'din') continue;
    // words before "category" (up to 3), else after
    const before: number[] = [];
    for (let k = i - 1; k >= s && before.length < 3; k--) {
      const w = t[k];
      if (FILLER.has(w) || CONNECTORS.has(w) || inSpans(k, a.nums) || inSpans(k, a.dates) || inSpans(k, a.accounts) || w === 'naya' || w === 'nayi' || w === 'new') break;
      before.unshift(k);
    }
    const after: number[] = [];
    let k2 = i + 1;
    while (k2 < e && (t[k2] === 'mein' || t[k2] === 'ka' || t[k2] === 'ki' || t[k2] === 'naam' || t[k2] === 'name')) k2++;
    for (let k = k2; k < e && after.length < 3; k++) {
      const w = t[k];
      if (FILLER.has(w) || CONNECTORS.has(w) || EDIT_VERBS.has(w) || inSpans(k, a.nums) || inSpans(k, a.dates) || inSpans(k, a.accounts)) break;
      after.push(k);
    }
    const preferAfter = t[i - 1] === 'naya' || t[i - 1] === 'nayi' || t[i - 1] === 'new' || !before.length;
    const idxs = preferAfter && after.length ? after : before.length ? before : after;
    if (!idxs.length) continue;
    used.add(i);
    for (const k of idxs) used.add(k);
    if (t[i + 1] === 'mein') used.add(i + 1);
    const words = idxs.map((k) => t[k]);
    const cat = categoryByName(words, kind, a.ctx.categories, { subs: true });
    if (cat) return { categoryId: cat.id, strength: 3, why: `"${words.join(' ')}" category`, used };
    const name = titleCase(idxs.map((k) => a.tk.raw[k].toLowerCase()));
    const lex = words.map((w) => lexWord(w)).find((x) => x && x.kind === kind);
    return {
      newCategory: { name, type: kind, icon: lex ? defaultIcon(lex.cat) : kind === 'income' ? 'Coins' : 'Tag' },
      strength: 3,
      why: `nayi category "${name}"`,
      used,
    };
  }
  // "X mein (daal do)" where X names an existing category
  for (let i = s + 1; i < e; i++) {
    if (t[i] !== 'mein' || inSpans(i - 1, a.accounts)) continue;
    for (const len of [2, 1]) {
      const from = i - len;
      if (from < s) continue;
      const idxs = Array.from({ length: len }, (_, j) => from + j);
      if (idxs.some((k) => inSpans(k, a.nums) || inSpans(k, a.dates) || FILLER.has(t[k]))) continue;
      const cat = categoryByName(idxs.map((k) => t[k]), kind, a.ctx.categories, { subs: true });
      if (cat) {
        const used2 = new Set<number>([...idxs, i]);
        return { categoryId: cat.id, strength: 3, why: `"${idxs.map((k) => t[k]).join(' ')} mein"`, used: used2 };
      }
    }
  }
  return null;
}

// ---- sub-categories (DB v4): item words point at a built-in key; the user's own sub names count too
const KEY_INDEX = new WeakMap<Category[], Map<string, Category>>();
function keyIndex(cats: Category[]): Map<string, Category> {
  let m = KEY_INDEX.get(cats);
  if (!m) {
    m = new Map();
    for (const c of cats) if (c.key && !c.hidden && !m.has(c.key)) m.set(c.key, c);
    KEY_INDEX.set(cats, m);
  }
  return m;
}

/** "petrol" -> { root: Fuel, sub: Petrol } when the user has those built-ins (by key). */
function keyedCategory(term: string, kind: Kind, cats: Category[]): { rootId: number; subId?: number; label: string } | undefined {
  const keys = keysForTerm(term);
  if (!keys) return undefined;
  const idx = keyIndex(cats);
  if (!idx.size) return undefined;
  for (const key of keys) {
    const c = idx.get(key);
    if (c?.id != null && c.type === kind) {
      const parent = c.parentId != null ? cats.find((p) => p.id === c.parentId) : undefined;
      if (parent?.id != null) return { rootId: parent.id, subId: c.id, label: `${parent.name} › ${c.name}` };
      return { rootId: c.id, label: c.name };
    }
    const dot = key.indexOf('.');
    const p = dot > 0 ? idx.get(key.slice(0, dot)) : undefined;
    if (p?.id != null && p.type === kind && p.parentId == null) return { rootId: p.id, label: p.name };
  }
  return undefined;
}

/** A sub of `rootId` whose name is one of the spoken words (custom subs like "Biryani" under Food). */
function subByName(rootId: number, words: string[], kind: Kind, cats: Category[]): number | undefined {
  const kids = cats.filter((c) => c.parentId === rootId && c.type === kind && !c.hidden && c.id != null);
  if (!kids.length || !words.length) return undefined;
  for (let i = words.length - 1; i >= 0; i--) {
    const w = canon(words[i]);
    if (w.length < 3) continue;
    for (const k of kids) {
      const cw = categoryWords(k.name);
      if (cw.length === 1 && nameMatch(w, cw[0])) return k.id;
    }
  }
  const ws = words.map(canon);
  for (const k of kids) {
    const cw = categoryWords(k.name).filter((x) => x.length > 2);
    if (cw.length > 1 && cw.every((x) => ws.some((w) => nameMatch(w, x)))) return k.id;
  }
  return undefined;
}

function detectCategory(a: Analysis, s: number, e: number, kind: Kind, content: number[]): CatResult {
  const ex = explicitCategory(a, s, e, kind);
  if (ex) return ex;
  const t = a.tk.t;
  const cats = a.ctx.categories;
  const valid = (id?: number) => id != null && cats.some((c) => c.id === id && c.type === kind);

  // learned: full title first, then words (most recent wins)
  const words = content.map((k) => t[k]);
  const fullKey = titleKey(words.join(' '));
  const lt = a.learned.titles.get(fullKey);
  if (lt && valid(lt.categoryId)) return { categoryId: lt.categoryId, strength: 3, why: `"${fullKey}" pehle jaisa (learned)`, used: new Set() };

  const score = new Map<string, number>(); // key: "id:<n>" or "name:<default>"
  const whyOf = new Map<string, string>();
  const used = new Set<number>();
  const nameUse = new Map<number, number>(); // token -> category it names
  let order = 0;
  const add = (key: string, w: number, why: string) => {
    // tiny bonus for later words: in "tv ki kist" the head noun ("kist") comes last
    score.set(key, (score.get(key) ?? 0) + w + 0.001 * ++order);
    if (!whyOf.has(key)) whyOf.set(key, why);
  };
  let learnedBest: { id: number; last: number; w: string } | null = null;
  const learnedIds = new Set<number>(); // learned history wins: never refine these into a sub
  const subHint = new Map<number, number>(); // root id -> sub id named by an item word ("petrol" -> Fuel › Petrol)
  const placeLocked = new Set<number>(); // a named place's sub ("Kolachi" -> Restaurant) beats "dinner"/"lunch"
  const keyed = (term: string) => {
    const h = keyedCategory(term, kind, cats);
    if (h?.subId != null && !placeLocked.has(h.rootId)) {
      subHint.set(h.rootId, h.subId);
      if (placeOf(term)) placeLocked.add(h.rootId);
    }
    return h;
  };
  // a known brand/service ("careem bike") outranks a generic custom-category word next to it
  const hasBrand = content.some((k) => BRANDS.has(t[k]));
  for (const k of content) {
    const w = t[k];
    if (hasBrand && !BRANDS.has(w)) {
      const lw0 = a.learned.words.get(w);
      if (lw0 && valid(lw0.categoryId) && (!learnedBest || lw0.last > learnedBest.last)) learnedBest = { id: lw0.categoryId!, last: lw0.last, w };
      continue;
    }
    const lw = a.learned.words.get(w);
    if (lw && valid(lw.categoryId) && (!learnedBest || lw.last > learnedBest.last)) learnedBest = { id: lw.categoryId!, last: lw.last, w };
    const cc = a.learned.customCats.get(w);
    if (cc != null && valid(cc)) {
      add(`id:${cc}`, 3.5, `"${w}" aapki category`);
      learnedIds.add(cc);
    }
  }
  if (learnedBest) {
    add(`id:${learnedBest.id}`, 2.5, `"${learnedBest.w}" pehle jaisa (learned)`);
    learnedIds.add(learnedBest.id);
  }

  // lexicon: trigrams, bigrams, unigrams
  const covered = new Set<number>();
  for (const n of [3, 2]) {
    for (let i = 0; i + n <= content.length; i++) {
      const idxs = content.slice(i, i + n);
      if (idxs.some((k) => covered.has(k))) continue;
      if (idxs[n - 1] - idxs[0] > n) continue; // allow one skipped connector
      const phrase = idxs.map((k) => t[k]).join('_');
      const e1 = exactLookup(phrase);
      const kh = keyed(phrase);
      if (kh) {
        add(`id:${kh.rootId}`, (e1 && e1.kind === kind ? e1.w : 2) + 1, `${phrase.replace(/_/g, ' ')} -> ${kh.label}`);
        idxs.forEach((k) => covered.add(k));
      } else if (e1 && e1.kind === kind) {
        add(`name:${e1.cat}`, e1.w + 1, `${phrase.replace(/_/g, ' ')} -> ${e1.cat}`);
        idxs.forEach((k) => { covered.add(k); keyed(t[k]); }); // "sngpl bill": the word still names the sub
      }
    }
  }
  for (const k of content) {
    if (covered.has(k)) continue;
    const w = t[k];
    // a word that names a category ("transport", "food", "snacks")
    const byName = w.length >= 3 && !(hasBrand && !BRANDS.has(w)) ? categoryByName([w], kind, cats) : undefined;
    // strip from the title only real words of the category's own name ("transport", "education")
    const isNameWord = !!byName && categoryWords(byName.name).some((x) => sameWord(x, w));
    const e1 = lexWord(w);
    if (byName && (!e1 || isNameWord)) {
      add(`id:${byName.id}`, e1 && e1.w < 2 ? 1 : 3, `"${w}" category`);
      if (isNameWord) nameUse.set(k, byName.id!);
      keyed(w); // "gym" names Fitness & Gym and also hints its sub "Gym fees"
      continue;
    }
    const kh = keyed(w);
    if (kh) add(`id:${kh.rootId}`, e1 && e1.kind === kind ? e1.w : 2, `${w} -> ${kh.label}`);
    else if (e1 && e1.kind === kind) add(`name:${e1.cat}`, e1.w, `${w} -> ${e1.cat}`);
  }

  // resolve "name:" keys to ids and merge
  const final = new Map<number, number>();
  const finalWhy = new Map<number, string>();
  for (const [key, w] of score) {
    let id: number | undefined;
    if (key.startsWith('id:')) id = Number(key.slice(3));
    else id = resolveCategoryName(key.slice(5), kind, cats)?.id;
    if (id == null) continue;
    final.set(id, (final.get(id) ?? 0) + w);
    if (!finalWhy.has(id)) finalWhy.set(id, whyOf.get(key) ?? '');
  }
  let best: number | undefined;
  let bestW = 0;
  for (const [id, w] of final) if (w > bestW) { best = id; bestW = w; }
  if (best != null) {
    // strip category-name words only when they name the winning category ("rickshaw 300 transport")
    for (const [k, id] of nameUse) if (id === best) used.add(k);
    if (!learnedIds.has(best)) {
      const sub = subHint.get(best) ?? subByName(best, words, kind, cats);
      if (sub != null) best = sub;
    }
    return { categoryId: best, strength: bestW >= 3 ? 3 : bestW >= 2 ? 2 : 1, why: finalWhy.get(best) ?? '', used };
  }
  const other = resolveCategoryName(kind === 'income' ? 'Other Income' : 'Other Expense', kind, cats);
  return { categoryId: other?.id, strength: 0, why: 'category samajh nahi aayi', used };
}

// ---------------------------------------------------------------- add (entries)

const SELF = wordSet('maine mene meine humne hamne main hum');

function isIncome(a: Analysis, s: number, e: number): boolean {
  const t = a.tk.t.slice(s, e);
  // "masi ki tankhwah", "driver ko salary di": paying someone else's salary
  const salIdx = t.findIndex((w) => w === 'salary' || w === 'tankhwah');
  if (salIdx > 1 && (t[salIdx - 1] === 'ki' || t[salIdx - 1] === 'ko') && lexWord(t[salIdx - 2])?.kind === 'expense') return false;
  if (salIdx >= 0 && t.slice(salIdx + 1).some((w) => w === 'di' || w === 'diye' || w === 'diya' || w === 'paid' || w === 'pay')) return false;
  // "client ne 25000 diye": someone gave me money
  const neIdx = t.indexOf('ne');
  if (neIdx > 0 && !SELF.has(t[neIdx - 1]) && t.slice(neIdx).some((w) => GIVE.has(w) || w === 'bheje' || w === 'bheja')) return true;
  if (t.some((w) => STRONG_INCOME.has(w))) return !t.some((w) => w === 'diye' || w === 'diya' || w === 'pay' || w === 'paid') || t.includes('salary') || t.includes('tankhwah');
  if (t.some((w) => WEAK_INCOME.has(w))) {
    // English "got" ("got my CBC done", "got petrol") is not income when a real expense item is named
    if (t.includes('got') && !t.some((w) => WEAK_INCOME.has(w) && w !== 'got') && t.some((w) => exactLookup(w)?.kind === 'expense' && exactLookup(w)!.w >= 2)) return false;
    // "doodh 200 ka aaya", "bijli ka bill aaya 8000": a bought item "came for" a price, not money received
    const strongExp = t.some((w) => w === 'bill' || (exactLookup(w)?.kind === 'expense' && exactLookup(w)!.w >= 2));
    const incItem = t.some((w) => exactLookup(w)?.kind === 'income' && exactLookup(w)!.w >= 2);
    const came = t.some((w) => /^(aaya|aayi|aaye|aya|ayi|aye|aai|aae|aagaya|aagayi|aagaye)$/.test(w));
    if (came && strongExp && !incItem && (t.includes('bill') || t.some((w) => CONNECTORS.has(w)))) return false;
    return !t.some((w) => EXPENSE_CUES.has(w));
  }
  // only income-type items ("dukaan ki sale 15000") and no spending verb
  if (!t.some((w) => EXPENSE_CUES.has(w))) {
    let inc = 0;
    let exp = 0;
    for (const w of t) {
      const x = exactLookup(w);
      if (x && x.w >= 2) {
        if (x.kind === 'income') inc++;
        else exp++;
      }
    }
    if (inc > 0 && exp === 0) return true;
  }
  return false;
}

function defaultAccount(a: Analysis): number | undefined {
  const accs = a.ctx.accounts.filter((x) => x.id != null);
  if (a.learned.defaultAccountId != null && accs.some((x) => x.id === a.learned.defaultAccountId)) return a.learned.defaultAccountId;
  return (accs.find((x) => x.type === 'cash') ?? accs[0])?.id;
}

function buildEntry(a: Analysis, s: number, e: number, shared: { date: DateHit | null; acc: AccountHit | null; segCount: number }): DraftEntry {
  const t = a.tk.t;
  const why: string[] = [];
  const segNums = a.nums.filter((n) => n.start >= s && n.end <= e);
  const roles = new Map<NumberSpan, NumRole>();
  for (const n of segNums) roles.set(n, numRole(a, n, segNums));
  const amounts = segNums.filter((n) => roles.get(n) === 'amount');
  let amountSpan: NumberSpan | undefined;
  if (amounts.length) {
    const cur = amounts.filter((n) => CURRENCY_WORDS.has(t[n.end] ?? '') || CURRENCY_WORDS.has(t[n.start - 1] ?? '') || CONNECTORS.has(t[n.end] ?? '') || /^wal[aie]$/.test(t[n.end] ?? ''));
    amountSpan = (cur.length ? cur : amounts)[(cur.length ? cur : amounts).length - 1];
  }
  const foreign = segNums.find((n) => roles.get(n) === 'foreign');
  let foreignAmount: DraftEntry['foreignAmount'];
  if (!amountSpan && foreign) {
    const cw = FOREIGN[t[foreign.end] ?? ''] ? t[foreign.end] : t[foreign.start - 1];
    foreignAmount = { value: foreign.value, currency: FOREIGN[cw] };
    why.push(`${foreign.value} ${FOREIGN[cw]} (rate chahiye)`);
  }

  // date
  const segDates = a.dates.filter((d) => d.start >= s && d.end <= e);
  const dHit = segDates.length ? pickDate(t, segDates) : shared.date;
  const date = dHit?.date ?? a.ctx.today;
  if (dHit) why.push(`date: ${dHit.label}`);

  // accounts
  const segAccs = a.accounts.filter((x) => x.start >= s && x.end <= e);
  const accHit = segAccs[0] ?? shared.acc;

  const type: TransactionType = isIncome(a, s, e) ? 'income' : 'expense';
  const kind: Kind = type === 'income' ? 'income' : 'expense';

  // "ad"/"add" opening the segment (after fillers/dates) is the command, not an item
  const leadCmd = (k: number) => {
    for (let j = k - 1; j >= s; j--) if (!(FILLER.has(t[j]) || inSpans(j, a.dates) || LEAD_COMMAND.has(t[j]) || SEPARATORS.has(t[j]))) return false;
    return true;
  };
  // content tokens (item words) for category + title
  const skip = (k: number) =>
    inSpans(k, a.dates) || inSpans(k, a.accounts) || SEPARATORS.has(t[k]) || FOREIGN[t[k]] != null || CURRENCY_WORDS.has(t[k]);
  // who-with goes to the note, never the title: "family ke saath", "office walon ke saath", "with friends"
  const noteIdx = new Set<number>();
  const companionStop = (j: number) => inSpans(j, a.nums) || inSpans(j, a.dates) || inSpans(j, a.accounts) || SEPARATORS.has(t[j]);
  for (let k = s; k < e; k++) {
    if ((t[k] === 'saath' || t[k] === 'sath') && (t[k - 1] === 'ke' || t[k - 1] === 'ki') && k - 2 >= s && !inSpans(k, a.nums)) {
      let j = k - 2;
      let got = 0;
      while (j >= s && got < 3 && !companionStop(j) && (!FILLER.has(t[j]) || /^wal(e|on|ay|i)$/.test(t[j])) && !CONNECTORS.has(t[j])) { j--; got++; }
      if (got) for (let x = j + 1; x <= k; x++) noteIdx.add(x);
    } else if (t[k] === 'with' && k + 1 < e) {
      let j = k + 1;
      while (j < e && /^(my|our|the|his|her|apne|apni|mere|meri)$/.test(t[j])) j++;
      let got = 0;
      while (j < e && got < 3 && !companionStop(j) && !FILLER.has(t[j]) && !CONNECTORS.has(t[j])) { j++; got++; }
      if (got) for (let x = k; x < j; x++) noteIdx.add(x);
    }
  }
  const content: number[] = [];
  for (let k = s; k < e; k++) {
    const w = t[k];
    if (noteIdx.has(k) || skip(k) || inSpans(k, a.nums) || FILLER.has(w) || CONNECTORS.has(w)) continue;
    if (LEAD_COMMAND.has(w) && leadCmd(k)) continue;
    if (w.length === 1 && !/\d/.test(w)) continue; // stray letters from the recogniser
    if ((w === 'daal' || w === 'dal') && (VERB_AFTER_DAAL.has(t[k + 1] ?? '') || t[k - 1] === 'mein')) continue;
    if (w === 'do' && (KAR_DO.has(w) || EDIT_VERBS.has(t[k - 1] ?? '') || t[k - 1] === 'daal' || t[k - 1] === 'dal')) continue;
    if (UNIT_WORDS.has(w) && !ITEM_UNITS.has(w) && k > s && inSpans(k - 1, a.nums)) continue;
    content.push(k);
  }
  const cat = detectCategory(a, s, e, kind, content);
  if (cat.why) why.push(cat.why);

  // a well-known place names the entry ("Kolachi"); the other item words become the note ("dinner")
  const placeK = content.find((k) => placeOf(t[k]));
  if (placeK != null) for (const k of content) if (k !== placeK && !cat.used.has(k)) noteIdx.add(k);
  // quantity: a plain count ("do chai", "2 chai") is shown as "2× Chai"; a price per item multiplies
  const countSpan = segNums.find((n) => roles.get(n) === 'qty' && Number.isInteger(n.value) && n.value >= 1 && n.value <= 50 && (!UNIT_WORDS.has(t[n.end] ?? '') || ITEM_UNITS.has(t[n.end] ?? '')));
  const qty = countSpan && countSpan.value >= 2 ? countSpan.value : undefined;
  let unitPrice: number | undefined;
  if (qty && amountSpan) {
    const nx = t[amountSpan.end] ?? '';
    const nx2 = t[amountSpan.end + 1] ?? '';
    const pv = t[amountSpan.start - 1] ?? '';
    const each =
      amountSpan.each ||
      /^wal[aie]$/.test(nx) ||
      (CURRENCY_WORDS.has(nx) && /^wal[aie]$/.test(nx2)) ||
      (CONNECTORS.has(nx) && /^(hisaab|hisab|hesab)$/.test(nx2)) ||
      nx === 'each' || nx === 'per' || nx === 'fi' || pv === 'each' || pv === 'per' || pv === 'fi' || (pv === 'ek' && t[amountSpan.start - 2] === 'har');
    if (each) unitPrice = amountSpan.value;
  }

  // title
  const keepCatWords = content.every((k) => cat.used.has(k));
  const removed = (k: number) => {
    const w = t[k];
    if (noteIdx.has(k)) return true;
    if (placeK != null && k !== placeK && !inSpans(k, a.nums)) return true;
    if (cat.used.has(k) && !(keepCatWords && content.includes(k))) return true;
    if (skip(k) || SEPARATORS.has(w)) return true;
    if (inSpans(k, a.nums)) {
      const n = a.nums.find((x) => k >= x.start && k < x.end)!;
      return roles.get(n) !== 'qty';
    }
    if (UNIT_WORDS.has(w) && inSpans(k - 1, a.nums)) {
      const n = a.nums.find((x) => k - 1 >= x.start && k - 1 < x.end)!;
      return roles.get(n) !== 'qty';
    }
    if (FILLER.has(w) && !CONNECTORS.has(w)) return true;
    if (LEAD_COMMAND.has(w) && leadCmd(k)) return true;
    if ((w === 'daal' || w === 'dal') && (VERB_AFTER_DAAL.has(t[k + 1] ?? '') || t[k - 1] === 'mein')) return true;
    if (w === 'do' && (t[k - 1] === 'daal' || t[k - 1] === 'dal' || EDIT_VERBS.has(t[k - 1] ?? '') || t[k - 1] === 'kar')) return true;
    return false;
  };
  const kept: Array<{ k: number; w: string; qty: boolean }> = [];
  for (let k = s; k < e; k++) {
    if (removed(k)) continue;
    const w = t[k];
    if (CONNECTORS.has(w)) {
      const prevKept = kept.length && kept[kept.length - 1].k === k - 1 && !kept[kept.length - 1].qty;
      const nextKept = k + 1 < e && !removed(k + 1) && !CONNECTORS.has(t[k + 1]) && !inSpans(k + 1, a.nums);
      if (prevKept && nextKept) kept.push({ k, w, qty: false });
      continue;
    }
    if (inSpans(k, a.nums)) {
      const n = a.nums.find((x) => k >= x.start && k < x.end)!;
      // a plain count goes in front as "2×"; a bare count of one ("1 tea", "one tea") adds nothing
      if (k === n.start && n !== countSpan && !(n.value === 1 && !UNIT_WORDS.has(t[n.end] ?? ''))) kept.push({ k, w: String(n.value), qty: true });
      continue;
    }
    kept.push({ k, w, qty: UNIT_WORDS.has(w) && inSpans(k - 1, a.nums) });
  }
  // move leading quantity ("2 kilo aata") to the end -> "aata 2 kilo"
  let words = kept;
  const qtyLead: typeof kept = [];
  while (words.length && words[0].qty) qtyLead.push(words.shift()!);
  if (qtyLead.length && words.length && !words.some((x) => x.qty)) words = [...words, ...qtyLead];
  else words = [...qtyLead, ...words];
  words = words.filter((x) => x.qty || x.w.length > 2 || SHORT_OK.has(x.w) || properCase(x.w) != null || CONNECTORS.has(x.w) || ALNUM.test(x.w));
  while (words.length && (LEAD_FILLER.has(words[0].w) || CONNECTORS.has(words[0].w))) words.shift();
  while (words.length && CONNECTORS.has(words[words.length - 1].w)) words.pop();
  words = titleSanity(words, cat.categoryId != null ? a.ctx.categories.find((c) => c.id === cat.categoryId)?.name : undefined);
  let title = titleCase(words.map((x) => x.w));
  const catObj = cat.categoryId != null ? a.ctx.categories.find((c) => c.id === cat.categoryId) : undefined;
  if (!title) title = cat.newCategory?.name ?? catObj?.name ?? (type === 'income' ? 'Income' : 'Expense');
  if (qty) title = `${qty}× ${title}`;
  // note: who / why words, in spoken order ("family ke saath", "dinner birthday")
  const note = [...noteIdx]
    .sort((x, y) => x - y)
    .filter((k) => !(placeK != null && FILLER.has(t[k]) && !CONNECTORS.has(t[k]) && !/^(saath|sath|with)$/.test(t[k])))
    .map((k) => a.tk.raw[k].toLowerCase())
    .join(' ')
    .trim();

  // account
  let accountId: number | undefined = accHit?.accountId;
  if (accountId != null) why.push(`account: ${a.ctx.accounts.find((x) => x.id === accountId)?.name}`);
  else {
    const lw = content.map((k) => a.learned.words.get(t[k])).find((x) => x && x.type === type && (x.count >= 2 || type === 'income'));
    accountId = lw && a.ctx.accounts.some((x) => x.id === lw.accountId) ? lw.accountId : defaultAccount(a);
  }

  const amount = amountSpan ? (unitPrice != null && qty ? Math.round(unitPrice * qty * 100) / 100 : amountSpan.value) : null;
  if (unitPrice != null && qty) why.push(`${qty} × ${unitPrice}`);
  let conf = 0.35;
  if (amount != null) conf += 0.3;
  else if (foreignAmount) conf += 0.1;
  conf += cat.strength >= 3 ? 0.3 : cat.strength === 2 ? 0.25 : cat.strength === 1 ? 0.1 : 0;
  if (shared.segCount > 1) conf -= 0.05;
  if (!content.length && !cat.newCategory) conf -= 0.1;
  const entry: DraftEntry = {
    type,
    amount,
    title,
    date,
    confidence: Math.max(0.05, Math.min(1, Math.round(conf * 100) / 100)),
    why: why.join('; '),
  };
  if (cat.newCategory) entry.newCategory = cat.newCategory;
  else if (cat.categoryId != null) entry.categoryId = cat.categoryId;
  if (accountId != null) entry.accountId = accountId;
  if (foreignAmount) entry.foreignAmount = foreignAmount;
  if (note) entry.note = note;
  if (qty) entry.quantity = qty;
  if (qty && unitPrice != null) entry.unitPrice = unitPrice;
  return entry;
}

/**
 * Last pass over title words: drop price talk and open-list stopwords the lexicon does not know, keep item words.
 * "bill" is kept only for a utility bill ("Bijli bill"), moved to the end; "chai ka bill" -> "Chai".
 * Never leaves only fillers: if nothing real is left the caller falls back to the category name.
 */
function titleSanity<T extends { w: string; qty: boolean }>(words: T[], catName: string | undefined): T[] {
  const real = (x: T) => x.qty || !(isStop(x.w) || CONNECTORS.has(x.w));
  let out = words.filter((x) => x.qty || CONNECTORS.has(x.w) || !isStop(x.w));
  const bi = out.findIndex((x) => x.w === 'bill' || x.w === 'bil');
  if (bi >= 0 && out.some((x, i) => i !== bi && real(x))) {
    const bill = out[bi];
    out = out.filter((_, i) => i !== bi);
    if (catName && /bill|utilit/i.test(catName)) {
      out = out.filter((x) => !CONNECTORS.has(x.w));
      out.push(bill);
    }
  }
  // tidy connectors left dangling or doubled by the drops
  out = out.filter((x, i) => !CONNECTORS.has(x.w) || (i > 0 && i < out.length - 1 && !CONNECTORS.has(out[i - 1].w) && !CONNECTORS.has(out[i + 1].w) && !out[i + 1].qty));
  while (out.length && CONNECTORS.has(out[0].w)) out.shift();
  while (out.length && CONNECTORS.has(out[out.length - 1].w)) out.pop();
  if (!out.some(real)) return [];
  return out;
}

function hasContentBetween(a: Analysis, s: number, e: number): boolean {
  for (let k = s; k < e; k++) {
    const w = a.tk.t[k];
    if (inSpans(k, a.nums) || inSpans(k, a.dates) || inSpans(k, a.accounts) || FILLER.has(w) || CONNECTORS.has(w) || SEPARATORS.has(w) || CURRENCY_WORDS.has(w) || UNIT_WORDS.has(w)) continue;
    return true;
  }
  return false;
}

function segmentAmounts(a: Analysis, s: number, e: number): NumberSpan[] {
  const segNums = a.nums.filter((n) => n.start >= s && n.end <= e);
  return segNums.filter((n) => numRole(a, n, segNums) !== 'qty');
}

function parseAdd(a: Analysis): VoiceIntent {
  const t = a.tk.t;
  const n = t.length;
  // 1. split on separators
  let segs: Array<[number, number]> = [];
  let st = 0;
  // a comma right next to an amount ("Tea, 150. Samosa, 80.") is iOS punctuation, not an item break
  const softComma = (i: number) => t[i] === ',' && i > 0 && !inSpans(i - 1, a.nums) && !SEPARATORS.has(t[i - 1]) && inSpans(i + 1, a.nums);
  for (let i = 0; i < n; i++) {
    if (SEPARATORS.has(t[i]) && !inSpans(i, a.nums) && !softComma(i)) {
      segs.push([st, i]);
      st = i + 1;
    }
  }
  segs.push([st, n]);
  segs = segs.filter(([x, y]) => y > x);
  const withAmt = segs.map(([x, y]) => segmentAmounts(a, x, y).length > 0);
  if (withAmt.filter(Boolean).length >= 2) {
    // merge amount-less segments into the next (or previous) one
    const merged: Array<[number, number]> = [];
    let pendingStart: number | null = null;
    segs.forEach(([x, y], i) => {
      if (!withAmt[i]) {
        if (pendingStart == null) pendingStart = x;
        return;
      }
      merged.push([pendingStart ?? x, y]);
      pendingStart = null;
    });
    if (pendingStart != null && merged.length) merged[merged.length - 1][1] = n;
    segs = merged;
  } else {
    segs = [[0, n]];
  }
  // 2. split segments with several amounts and no separator: "chai 50 samosa 80"
  const final: Array<[number, number]> = [];
  for (const [x, y] of segs) {
    const am = segmentAmounts(a, x, y).filter((sp) => !FOREIGN[t[sp.end] ?? '']);
    if (am.length < 2) { final.push([x, y]); continue; }
    const itemsFirst = hasContentBetween(a, x, am[0].start);
    const cuts: number[] = [];
    for (let i = 0; i < am.length - 1; i++) {
      let cut = itemsFirst ? am[i].end : am[i + 1].start;
      // keep "ka/ki/ke/rs" after an amount with it
      if (itemsFirst) while (cut < y && (CONNECTORS.has(t[cut]) || CURRENCY_WORDS.has(t[cut]) || /^wal[aie]$/.test(t[cut]))) cut++;
      cuts.push(cut);
    }
    const parts: Array<[number, number]> = [];
    let p = x;
    for (const c of cuts) { parts.push([p, c]); p = c; }
    parts.push([p, y]);
    const ok = parts.every(
      ([px, py], idx) => (hasContentBetween(a, px, py) || (idx > 0 && t.slice(px, py).some((w) => BACK_REF.has(w)))) && segmentAmounts(a, px, py).length === 1
    );
    if (ok) final.push(...parts);
    else final.push([x, y]);
  }
  // shared date/account
  const shared = {
    date: pickDate(t, a.dates),
    acc: a.accounts[0] ?? null,
    segCount: final.length,
  };
  // when every segment has its own date, pickDate per segment handles it; otherwise share
  const entries: DraftEntry[] = [];
  for (const [x, y] of final) {
    const e = buildEntry(a, x, y, shared);
    const prev = entries[entries.length - 1];
    // "chai 50, 750 uske": no item of its own, points back -> same item, its own (checkable) entry
    if (prev && !hasContentBetween(a, x, y) && t.slice(x, y).some((w) => BACK_REF.has(w))) {
      e.title = prev.title;
      if (prev.newCategory) e.newCategory = prev.newCategory;
      else if (prev.categoryId != null) e.categoryId = prev.categoryId;
      e.type = prev.type;
      e.confidence = Math.min(e.confidence, 0.5);
      e.why = `${e.why ? e.why + '; ' : ''}"uske" = ${prev.title}`.replace('category samajh nahi aayi; ', '');
    }
    // "chai 50, chai ke 50": the same entry said twice (iOS repeats, people rephrase) -> keep one
    if (prev && prev.title === e.title && prev.amount === e.amount && prev.categoryId === e.categoryId && prev.date === e.date && prev.type === e.type) continue;
    entries.push(e);
  }
  return { kind: 'add', entries };
}

// ---------------------------------------------------------------- debt

function personBefore(a: Analysis, markerIdx: number): string {
  const t = a.tk.t;
  const out: string[] = [];
  for (let k = markerIdx - 1; k >= 0 && out.length < 3; k--) {
    const w = t[k];
    if (inSpans(k, a.nums) || inSpans(k, a.dates) || inSpans(k, a.accounts) || NAME_STOP.has(w) || SEPARATORS.has(w)) break;
    out.unshift(a.tk.raw[k]);
  }
  return out.map((w) => capitalize(w.toLowerCase())).join(' ');
}

function findPerson(a: Analysis, markers: string[]): { name: string; marker: string; idx: number } | null {
  const t = a.tk.t;
  for (let i = 1; i < t.length; i++) {
    if (!markers.includes(t[i])) continue;
    const name = personBefore(a, i);
    if (name) return { name, marker: t[i], idx: i };
  }
  return null;
}

function matchDebt(debts: DebtRecord[], person: string, prefer?: 'lent' | 'borrowed'): DebtRecord | undefined {
  const pw = person.toLowerCase().split(/\s+/).filter(Boolean);
  const open = debts.filter((d) => !d.settled && d.id != null);
  const hits = open.filter((d) => {
    const dw = d.personName.trim().toLowerCase().split(/\s+/);
    return (!prefer || d.type === prefer) && pw.length > 0 && pw.length === dw.length &&
      pw.every((w,i) => dw[i] === w);
  });
  return hits.length === 1 ? hits[0] : undefined;
}

function amountOf(a: Analysis): number | null {
  const amts = a.nums.filter((n) => numRole(a, n, a.nums) === 'amount');
  return amts.length ? amts[amts.length - 1].value : null;
}

function parseDebt(a: Analysis): VoiceIntent | null {
  const t = a.tk.t;
  const set = new Set(t);
  const hasDebtWord = t.some((w) => DEBT_WORDS.has(w));
  const hasSettle = t.some((w) => SETTLE_WORDS.has(w));
  const date = pickDate(t, a.dates)?.date ?? a.ctx.today;
  const amount = amountOf(a);

  if (hasSettle) {
    const p = findPerson(a, ['ne', 'ko', 'se', 'ka', 'ki', 'ke']);
    if (p) {
      const prefer: 'lent' | 'borrowed' = p.marker === 'ne' || p.marker === 'se' ? 'lent' : 'borrowed';
      const debt = matchDebt(a.ctx.debts, p.name, prefer);
      if (debt || hasDebtWord || p.marker === 'ne' || p.marker === 'ko' || p.marker === 'se') {
        return { kind: 'debt-settle', person: debt?.personName ?? p.name, amount, debtId: debt?.id, direction: prefer, date };
      }
    }
  }
  const futureGive = /\b(dena|dene|deni) (hai|hain|he|h)\b/.test(a.tk.text);
  const futureTake = /\b(lena|lene|leni) (hai|hain|he|h)\b/.test(a.tk.text);
  if (!hasDebtWord && !futureGive && !futureTake) return null;
  let p = findPerson(a, ['ko', 'se', 'ne', 'ka', 'ke', 'ki']);
  // English places the name after the verb or preposition, without ko/se.
  if (!p && hasDebtWord && !hasSettle) {
    const verb = t.findIndex(w => ['gave','give','lent','lend','borrow','borrowed','took','diya','liye','liya','diye'].includes(w));
    if (verb >= 0) {
      const start = t.findIndex((w,i) => (i > verb || ['diya','diye','liya','liye'].includes(t[verb])) && !GIVE.has(w) && !TAKE.has(w) && !NAME_STOP.has(w) && !DEBT_WORDS.has(w) &&
        !['to','from','of','a','an','as'].includes(w) && !inSpans(i,a.nums) && !inSpans(i,a.dates) && !inSpans(i,a.accounts));
      if (start >= 0) {
        const words: string[] = [];
        for (let i=start; i<t.length && words.length<3; i++) {
          if (NAME_STOP.has(t[i]) || DEBT_WORDS.has(t[i]) || SEPARATORS.has(t[i]) ||
              inSpans(i,a.nums) || inSpans(i,a.dates) || inSpans(i,a.accounts)) break;
          words.push(capitalize(a.tk.raw[i].toLowerCase()));
        }
        if (words.length) p = {name:words.join(' '), marker: TAKE.has(t[verb]) ? 'se' : 'ko', idx:start+words.length-1};
      }
    }
  }
  if (!p) return null;
  if (!hasDebtWord && lexWord(p.name.toLowerCase()) && strongItem(p.name.toLowerCase())) return null;
  let debtType: 'lent' | 'borrowed' | null = null;
  const give = t.some((w) => GIVE.has(w));
  const take = t.some((w) => TAKE.has(w));
  if (set.has('lent') || set.has('lend')) debtType = 'lent';
  else if (set.has('borrowed') || set.has('borrow')) debtType = 'borrowed';
  else if (p.marker === 'ko') debtType = futureGive ? 'borrowed' : give ? 'lent' : take ? 'borrowed' : 'lent';
  else if (p.marker === 'se') debtType = futureTake ? 'lent' : take ? 'borrowed' : give ? 'lent' : 'borrowed';
  else if (p.marker === 'ne') debtType = set.has('mujhe') || set.has('humein') || give ? 'borrowed' : take ? 'lent' : 'borrowed';
  else debtType = futureGive ? 'borrowed' : futureTake ? 'lent' : give ? 'lent' : 'borrowed';
  // note: leftover item words ("bike ke liye")
  const note: string[] = [];
  for (let k = 0; k < t.length; k++) {
    if (k > p.idx - 4 && k <= p.idx) continue;
    const w = t[k];
    if (inSpans(k, a.nums) || inSpans(k, a.dates) || NAME_STOP.has(w) || FILLER.has(w) || DEBT_WORDS.has(w) || GIVE.has(w) || TAKE.has(w) || SEPARATORS.has(w)) continue;
    note.push(a.tk.raw[k].toLowerCase());
  }
  const personName = p.name;
  return { kind: 'debt', person: personName, debtType, amount, date, note: capitalize(note.join(' ')) };
}

// ---------------------------------------------------------------- transfer

function parseTransfer(a: Analysis): VoiceIntent | null {
  const t = a.tk.t;
  const accs = a.accounts;
  const hasVerb = t.some((w) => TRANSFER_VERBS.has(w));
  if (!accs.length) return null;
  const uniq = [...new Set(accs.map((x) => x.accountId))];
  let from = accs.find((x) => x.role === 'from')?.accountId;
  let to = accs.find((x) => x.role === 'to' && x.accountId !== from)?.accountId;
  const isWithdraw = t.some((w) => WITHDRAW.has(w)) || t.includes('atm');
  // items present -> it's a purchase paid from an account, not a transfer
  const itemWords = t.filter((w, k) => !inSpans(k, a.accounts) && strongItem(w));
  if (itemWords.length && !t.includes('transfer')) return null;
  if (uniq.length >= 2) {
    if (from == null) from = uniq.find((id) => id !== to) ?? uniq[0];
    if (to == null) to = uniq.find((id) => id !== from);
  } else {
    if (!hasVerb) return null;
    // one account: only deposits/withdrawals, or "apne X account mein bheje". A person ("ammi ko") makes it an expense.
    const deposit = t.some((w) => DEPOSIT.has(w));
    const own = t.some((w) => w === 'apne' || w === 'apni' || w === 'apna');
    if (!deposit && !isWithdraw && !own) return null;
    const personTarget = t.some((w, k) => (w === 'ko' || w === 'ne') && k > 0 && !inSpans(k - 1, a.accounts) && !inSpans(k - 1, a.nums) && !inSpans(k - 1, a.dates) && !FILLER.has(t[k - 1]));
    if (personTarget) return null;
    const only = uniq[0];
    const acc = a.ctx.accounts.find((x) => x.id === only);
    const cash = a.ctx.accounts.find((x) => x.type === 'cash' && x.id !== only);
    const bank = a.ctx.accounts.find((x) => (x.type === 'bank' || x.type === 'savings') && x.id !== only);
    if (isWithdraw) {
      from = only;
      to = cash?.id;
    } else if (accs[0].role === 'from') {
      from = only;
      to = (acc?.type === 'cash' ? bank : cash)?.id;
    } else {
      to = only;
      from = (acc?.type === 'cash' ? bank : cash)?.id ?? bank?.id;
    }
  }
  if (from == null || to == null || from === to) return null;
  const amount = amountOf(a);
  const date = pickDate(t, a.dates)?.date ?? a.ctx.today;
  const fromName = a.ctx.accounts.find((x) => x.id === from)?.name ?? '';
  const toName = a.ctx.accounts.find((x) => x.id === to)?.name ?? '';
  const entry: DraftEntry = {
    type: 'transfer',
    amount,
    title: `${fromName} se ${toName}`,
    accountId: from,
    toAccountId: to,
    date,
    confidence: amount != null ? 0.9 : 0.5,
    why: `transfer: ${fromName} -> ${toName}`,
  };
  return { kind: 'add', entries: [entry] };
}

// ---------------------------------------------------------------- edit / delete

interface TargetSearch { tx: Transaction | null; description: string }

function findTarget(a: Analysis, s: number, e: number): TargetSearch {
  const t = a.tk.t;
  const ctx = a.ctx;
  const txs = a.learned.recent;
  let date: string | undefined;
  const d = a.dates.find((x) => x.start >= s && x.end <= e);
  if (d) date = d.date;
  let amount: number | undefined;
  const n = a.nums.find((x) => x.start >= s && x.end <= e);
  if (n) amount = n.value;
  const words: string[] = [];
  for (let k = s; k < e; k++) {
    const w = t[k];
    if (inSpans(k, a.nums) || inSpans(k, a.dates) || REF_WORDS.has(w) || FILLER.has(w) || CONNECTORS.has(w) || DELETE_WORDS.has(w) || EDIT_VERBS.has(w) || FIELD_WORDS[w] || w === 'do' || w.length < 3) continue;
    words.push(w);
  }
  // newest first; stop at the first match
  const wantKeys = words.map((w) => (w.length >= 3 ? phoneticKey(w) : ''));
  const titleMatch = (x: Transaction) => {
    const tw = titleTokens(x);
    return words.every((w, n) => tw.includes(w) || (wantKeys[n] !== '' && tw.some((y) => y.length >= 3 && y[0] === w[0] && phoneticKey(y) === wantKeys[n])));
  };
  const base = (x: Transaction) => (!date || x.date === date) && (amount == null || x.amount === amount);
  let found: Transaction | undefined = txs.find((x) => base(x) && (!words.length || titleMatch(x)));
  if (!found && words.length) {
    // a category NAMED by the words ("food wali entry")
    const cat = categoryByName(words, null, ctx.categories);
    if (cat?.id != null) {
      const subIds = new Set(ctx.categories.filter((c) => c.parentId === cat.id).map((c) => c.id));
      found = txs.find((x) => base(x) && (x.categoryId === cat.id || subIds.has(x.categoryId)));
    }
  }
  const pool = found ? [found] : [];
  const tx = pool[0] ?? null;
  const parts = [words.join(' '), date ? dateLabel(date, ctx.today) : '', amount != null ? String(amount) : ''].filter(Boolean);
  const description = tx
    ? `${tx.title} ${money(tx.amount, ctx.currency || 'Rs')} (${dateLabel(tx.date, ctx.today)})`
    : `"${parts.join(' ') || 'pichli'}" wali entry nahi mili`;
  return { tx, description };
}

function parseDelete(a: Analysis): VoiceIntent {
  const r = findTarget(a, 0, a.tk.t.length);
  return { kind: 'delete', targetTxId: r.tx?.id ?? null, description: r.tx ? `Delete: ${r.description}` : r.description };
}

function parseEdit(a: Analysis): VoiceIntent | null {
  const t = a.tk.t;
  const ctx = a.ctx;
  let fieldIdx = -1;
  for (let i = 0; i < t.length; i++) if (FIELD_WORDS[t[i]] && t[i] !== 'paise' && t[i] !== 'din' && t[i] !== 'wallet') { fieldIdx = i; break; }
  const entryIdx = t.findIndex((w) => w === 'entry' || w === 'transaction' || w === 'record');
  let refEnd: number;
  let chStart: number;
  if (fieldIdx >= 0) {
    refEnd = fieldIdx;
    chStart = fieldIdx + 1;
  } else if (entryIdx >= 0) {
    refEnd = entryIdx + 1;
    chStart = entryIdx + 1;
  } else return null;
  // ref part: trim trailing connectors
  let re = refEnd;
  while (re > 0 && (CONNECTORS.has(t[re - 1]) || t[re - 1] === 'ko')) re--;
  const target = findTarget(a, 0, re);
  const field = fieldIdx >= 0 ? FIELD_WORDS[t[fieldIdx]] : undefined;
  const patch: Extract<VoiceIntent, { kind: 'edit' }>['patch'] = {};
  let newCategory: DraftEntry['newCategory'];
  const tx = target.tx;
  const kind: Kind = tx?.type === 'income' ? 'income' : 'expense';
  const chEnd = t.length;
  const chDates = a.dates.filter((d) => d.start >= chStart);
  const chNums = a.nums.filter((n) => n.start >= chStart);
  const chAccs = a.accounts.filter((x) => x.start >= chStart);
  const valueIdx: number[] = [];
  for (let k = chStart; k < chEnd; k++) {
    const w = t[k];
    if (EDIT_VERBS.has(w) || KAR_DO.has(w) || w === 'mein' || CONNECTORS.has(w) || w === 'se' || w === 'ko' || w === 'hona' || w === 'chahiye' || w === 'honi' || w === 'hai' || w === 'naya' || w === 'nayi') continue;
    valueIdx.push(k);
  }
  const valueWords = valueIdx.filter((k) => !inSpans(k, a.nums) && !inSpans(k, a.dates) && !inSpans(k, a.accounts)).map((k) => t[k]);
  const setCategory = (words: string[], rawIdx: number[]) => {
    const cat = categoryByName(words, kind, ctx.categories, { subs: true });
    if (cat) { patch.categoryId = cat.id; return; }
    const lex = words.map((w) => lexWord(w)).find((x) => x && x.kind === kind);
    if (lex && field !== 'categoryId') {
      const c = resolveCategoryName(lex.cat, kind, ctx.categories);
      if (c) { patch.categoryId = c.id; return; }
    }
    const name = titleCase(rawIdx.map((k) => a.tk.raw[k].toLowerCase()));
    if (name) newCategory = { name, type: kind, icon: lex ? defaultIcon(lex.cat) : 'Tag' };
  };
  if (field === 'amount' || (!field && chNums.length)) {
    if (chNums.length) patch.amount = chNums[chNums.length - 1].value;
  }
  if (field === 'date' || (!field && chDates.length)) {
    if (chDates.length) patch.date = chDates[0].date;
  }
  if (field === 'accountId' || (!field && chAccs.length)) {
    if (chAccs.length) patch.accountId = chAccs[0].accountId;
  }
  if (field === 'title' && valueWords.length) {
    patch.title = titleCase(valueIdx.map((k) => t[k]));
  }
  if (field === 'categoryId' && valueWords.length) {
    setCategory(valueWords, valueIdx.filter((k) => !inSpans(k, a.nums)));
  } else if (!field && valueWords.length && patch.amount == null && patch.date == null && patch.accountId == null) {
    setCategory(valueWords, valueIdx);
  }
  if (!Object.keys(patch).length && !newCategory) return null;
  const parts: string[] = [];
  const cur = ctx.currency || 'Rs';
  if (patch.amount != null) parts.push(`amount ${money(patch.amount, cur)}`);
  if (patch.date) parts.push(`date ${dateLabel(patch.date, ctx.today)}`);
  if (patch.categoryId != null) parts.push(`category ${ctx.categories.find((c) => c.id === patch.categoryId)?.name}`);
  if (newCategory) parts.push(`nayi category ${newCategory.name}`);
  if (patch.accountId != null) parts.push(`account ${ctx.accounts.find((x) => x.id === patch.accountId)?.name}`);
  if (patch.title) parts.push(`naam ${patch.title}`);
  const description = tx ? `${target.description}: ${parts.join(', ')}` : target.description;
  const intent: VoiceIntent = { kind: 'edit', targetTxId: tx?.id ?? null, patch, description };
  if (newCategory) intent.newCategory = newCategory;
  return intent;
}

// ---------------------------------------------------------------- main


export function parseVoice(transcript: string, ctx: VoiceContext): VoicePlan {
  const plan: VoicePlan = { transcript, intents: [] };
  if (!transcript || !transcript.trim()) {
    plan.intents.push({ kind: 'unknown', message: HELP[langOf(ctx)].empty });
    return plan;
  }
  // Phone and bank reference numbers must never become payment amounts.
  const cleaned = transcript
    .replace(/\b(?:number|mobile|phone|reference|ref|txn|iban|account)\s*[:#-]?\s*\+?\p{Nd}(?:[ -]?\p{Nd}){5,}/giu, ' ')
    .replace(/(?:\+?92|0)3[0-9]{2}[ -]?[0-9]{7}(?![0-9])/g, ' ')
    .replace(/\p{Nd}{8,}/gu, ' ');
  // An omitted amount means full settlement, so a rejected number must not imply that.
  if (cleaned !== transcript && !/\p{Nd}/u.test(cleaned)) {
    plan.intents.push({ kind: 'unknown', message: HELP[langOf(ctx)].help });
    return plan;
  }
  const a = analyse(cleaned, ctx);
  const t = a.tk.t;
  const has = (s: Set<string>) => t.some((w) => s.has(w));

  // category commands + moving entries (no amount said)
  if (!looksLikeQuestion(t, a.nums.some((n) => !n.count))) {
    const cmd = parseCommand({
      t,
      raw: a.tk.raw,
      hasAmount: a.nums.some((n) => !n.count),
      dateAt: (i) => a.dates.find((d) => i >= d.start && i < d.end)?.date ?? null,
      accountAt: (i) => inSpans(i, a.accounts),
      isFiller: (w) => FILLER.has(w),
      ctx,
    });
    if (cmd) {
      plan.intents.push(cmd);
      return plan;
    }
  }
  // delete
  if (has(DELETE_WORDS)) {
    plan.intents.push(parseDelete(a));
    return plan;
  }
  const amountNums = a.nums.filter((n) => numRole(a, n, a.nums) !== 'qty');
  // question
  if (looksLikeQuestion(t, amountNums.length > 0) && !has(DEBT_WORDS)) {
    plan.intents.push({ kind: 'question', answer: answerQuestion(t, ctx) });
    return plan;
  }
  if (looksLikeQuestion(t, amountNums.length > 0) && has(DEBT_WORDS) && !amountNums.length) {
    plan.intents.push({ kind: 'question', answer: answerQuestion(t, ctx) });
    return plan;
  }
  // edit
  const hasField = t.some((w) => FIELD_WORDS[w] && w !== 'paise' && w !== 'din' && w !== 'wallet');
  const hasEntryRef = t.some((w) => w === 'entry' || w === 'transaction' || w === 'record');
  const hasEditVerb = has(EDIT_VERBS);
  if (hasEditVerb && (hasEntryRef || (hasField && (t.includes('pichle') || t.includes('last') || t.includes('wali') || t.includes('wala') || amountNums.length === 0)))) {
    const ed = parseEdit(a);
    if (ed) {
      plan.intents.push(ed);
      return plan;
    }
  }
  // debt / settle
  const debt = parseDebt(a);
  if (debt) {
    plan.intents.push(debt);
    return plan;
  }
  // transfer
  const tr = parseTransfer(a);
  if (tr) {
    plan.intents.push(tr);
    return plan;
  }
  // add
  const add = parseAdd(a);
  if (add.kind === 'add') {
    const useful = add.entries.filter((e) => e.amount != null || e.foreignAmount || (e.categoryId != null && e.confidence >= 0.5) || e.newCategory);
    if (!useful.length) {
      plan.intents.push({ kind: 'unknown', message: HELP[langOf(ctx)].help });
      return plan;
    }
    plan.intents.push({ kind: 'add', entries: useful });
  }
  return plan;
}

/** Short Roman Urdu line for a plan (for toasts / screen readers). */
export function describePlan(plan: VoicePlan, ctx: Pick<VoiceContext, 'categories' | 'accounts' | 'currency'>): string {
  const cur = ctx.currency || 'Rs';
  const catName = (e: DraftEntry) => e.newCategory?.name ?? ctx.categories.find((c: Category) => c.id === e.categoryId)?.name ?? '';
  return plan.intents
    .map((i) => {
      switch (i.kind) {
        case 'add':
          return i.entries.map((e) => `${e.title} ${e.amount != null ? money(e.amount, cur) : e.foreignAmount ? `${e.foreignAmount.value} ${e.foreignAmount.currency}` : '(amount?)'}${catName(e) ? ` - ${catName(e)}` : ''}`).join(', ');
        case 'debt':
          return `${i.person} ${i.debtType === 'lent' ? 'ko diye' : 'se liye'} ${i.amount != null ? money(i.amount, cur) : ''} (udhaar)`;
        case 'debt-settle':
          return `${i.person} udhaar wapsi ${i.amount != null ? money(i.amount, cur) : '(poora)'}`;
        case 'delete':
        case 'edit':
          return i.description;
        case 'cat-create':
        case 'cat-delete':
        case 'cat-rename':
        case 'move':
          return i.description;
        case 'question':
          return i.answer;
        case 'unknown':
          return i.message;
      }
    })
    .join(' | ');
}
