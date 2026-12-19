// Real-device phrases: what iPhone Safari (en-US / en-IN / ur-PK) and Android actually hand us.
// iOS writes Roman Urdu speech as English words, adds "Rs."/"₹"/punctuation, repeats the sentence, or uses Urdu script.
// The user has the full built-in category set (keys + subs). Expectation c = "Parent › Sub" or "Parent".
// d = day offset from TODAY (2026-12-19, Saturday). Run as part of npm run test:voice.
import type { Category } from '../../lib/types';
import type { DraftEntry } from '../../lib/voice/types';
import { mergeBuiltIns, type CategoryTableLike } from '../../lib/default-categories.ts';
import { parseVoice } from '../../lib/voice/parse.ts';
import { addDays } from '../../lib/date.ts';
import { makeCtx, TODAY } from './fixture.ts';

const rows: Category[] = [];
const table: CategoryTableLike = {
  async toArray() { return rows.map((r) => ({ ...r })); },
  async update(id, ch) { const r = rows.find((x) => x.id === id); if (r) Object.assign(r, ch); return r ? 1 : 0; },
  async bulkAdd(items) { return items.map((it) => { const id = rows.length + 1; rows.push({ ...it, id }); return id; }); },
};
await mergeBuiltIns(table);
const ctx = makeCtx({ categories: rows, transactions: [] });
const label = (id?: number) => {
  const c = rows.find((x) => x.id === id);
  if (!c) return 'NONE';
  const p = c.parentId != null ? rows.find((x) => x.id === c.parentId) : undefined;
  return p ? `${p.name} › ${c.name}` : c.name;
};

interface X { a?: number | null; t?: string; c?: string; d?: number; ty?: 'income' | 'expense' }
const CASES: Array<[string, X[]]> = [];
const x = (s: string, ...e: X[]) => CASES.push([s, e]);

const CHAI = 'Tea & Snacks › Chai', SAMOSA = 'Tea & Snacks › Samosa & Pakora', DRINK = 'Tea & Snacks › Cold drinks & Juice',
  LAB = 'Health & Meds › Lab tests', MEDS = 'Health & Meds › Medicines', DOC = 'Health & Meds › Doctor', HOSP = 'Health & Meds › Hospital',
  HAKEEM = 'Health & Meds › Hakeem', MILK = 'Groceries › Milk & Dahi', KIR = 'Groceries › Kiryana', SABZI = 'Groceries › Sabzi',
  ATTA = 'Groceries › Atta & Chawal', OIL = 'Groceries › Ghee & Oil', MEAT = 'Groceries › Meat & Chicken', FRUIT = 'Groceries › Fruits',
  PETROL = 'Fuel › Petrol', ELEC = 'Bills & Utilities › Electricity', GAS = 'Bills & Utilities › Gas', NET = 'Bills & Utilities › Internet',
  RIDE = 'Transport › Ride apps', RICK = 'Transport › Rickshaw', FAST = 'Food & Dining › Fast food', LUNCH = 'Food & Dining › Lunch',
  LOAD = 'Mobile & Net › Load', FEES = 'Education › School fees', TUITION = 'Education › Tuition', RENT = 'Home & Rent › Rent',
  BARBER = 'Personal Care › Barber', CLOTHES = 'Shopping › Clothes', GROC = 'Groceries';

// ---- the owner's iPhone sentences
x('Add one tea I bought it yesterday for 150 rupees', { a: 150, t: 'Tea', c: CHAI, d: -1 });
x('Add one tea, I bought it yesterday for 150 rupees.', { a: 150, t: 'Tea', c: CHAI, d: -1 });
x('Add one chai I bought it 3 days ago for 150 rupees', { a: 150, t: 'Chai', c: CHAI, d: -3 });
x('tea for one fifty yesterday', { a: 150, t: 'Tea', c: CHAI, d: -1 });
x('I had tea yesterday worth 150 rupees', { a: 150, t: 'Tea', c: CHAI, d: -1 });
x('ایک چائے ایڈ کر دو جو کل لی تھی 150 روپے کی', { a: 150, t: 'Chai', c: CHAI, d: -1 });
x('ایک چائے ایڈ کر دو جو تین دن پہلے لی تھی 150 روپے کی', { a: 150, t: 'Chai', c: CHAI, d: -3 });
x('ek chai add kar do jo kal li thi 150 rupay ki', { a: 150, t: 'Chai', c: CHAI, d: -1 });
x('Ek chai add kardo jo 3 din pehle li thi 150 ki', { a: 150, t: 'Chai', c: CHAI, d: -3 });
x('Add tea for ₹150. Add tea for ₹150.', { a: 150, t: 'Tea', c: CHAI });
x('Add tea add tea for 150 rupees', { a: 150, t: 'Tea', c: CHAI });
x('add add tea add tea for 150', { a: 150, t: 'Tea', c: CHAI });
x('Chai 150 Rs. yesterday', { a: 150, t: 'Chai', c: CHAI, d: -1 });
x('Rs.150 chai kal', { a: 150, t: 'Chai', c: CHAI, d: -1 });
x('chai 150/-', { a: 150, t: 'Chai', c: CHAI });
x('Please add a cup of tea 80 rupees', { a: 80, c: CHAI });
x('I paid 120 for tea today', { a: 120, t: 'Tea', c: CHAI, d: 0 });
x('Spent one twenty on tea', { a: 120, t: 'Tea', c: CHAI });
x('Coffee 450 at Gloria Jeans', { a: 450, c: CHAI });
x('chai shai 200', { a: 200, c: CHAI });

// ---- medical: labs, tests, scans
x('lipid profile 2500', { a: 2500, t: 'Lipid profile', c: LAB });
x('creatinine 800', { a: 800, t: 'Creatinine', c: LAB });
x('HbA1c 1500', { a: 1500, t: 'HbA1c', c: LAB });
x('HbA1c test 1800 Chughtai lab', { a: 1800, c: LAB });
x('x-ray 1200', { a: 1200, t: 'X-ray', c: LAB });
x('X ray 1200 rupees', { a: 1200, t: 'X-ray', c: LAB });
x('CBC test 900', { a: 900, t: 'CBC test', c: LAB });
x('uric acid 600', { a: 600, t: 'Uric acid', c: LAB });
x('uric acid test 650 Dow lab', { a: 650, c: LAB });
x('Dow lab 3500', { a: 3500, t: 'Dow lab', c: LAB });
x('Chughtai lab me 4200 ke tests', { a: 4200, c: LAB });
x('Essa lab 2200', { a: 2200, c: LAB });
x('Excel lab 1800', { a: 1800, c: LAB });
x('IDC 5000 test', { a: 5000, c: LAB });
x('Islamabad diagnostic centre 3000', { a: 3000, c: LAB });
x('Aga Khan lab 6500', { a: 6500, c: LAB });
x('Citi lab 1200', { a: 1200, c: LAB });
x('Al Khidmat lab 900', { a: 900, c: LAB });
x('Shaukat Khanum lab test 4000', { a: 4000, c: LAB });
x('LFT 1200', { a: 1200, t: 'LFT', c: LAB });
x('RFT and LFT 2500', { a: 2500, c: LAB });
x('KFT 1300', { a: 1300, c: LAB });
x('cholesterol test 700', { a: 700, c: LAB });
x('fasting sugar test 200', { a: 200, c: LAB });
x('random sugar 150', { a: 150, c: LAB });
x('sugar test 300', { a: 300, c: LAB });
x('TSH 1100', { a: 1100, t: 'TSH', c: LAB });
x('thyroid test 2000', { a: 2000, c: LAB });
x('vitamin D test 3500', { a: 3500, c: LAB });
x('B12 test 2800', { a: 2800, c: LAB });
x('urine test 400', { a: 400, c: LAB });
x('urine DR 350', { a: 350, c: LAB });
x('stool test 500', { a: 500, c: LAB });
x('urine culture 1500', { a: 1500, c: LAB });
x('typhoid test 900', { a: 900, c: LAB });
x('Widal 600', { a: 600, c: LAB });
x('typhidot 1000', { a: 1000, c: LAB });
x('dengue NS1 2500', { a: 2500, c: LAB });
x('malaria MP test 400', { a: 400, c: LAB });
x('HBsAg 800', { a: 800, c: LAB });
x('HCV test 900', { a: 900, c: LAB });
x('PCR 6000', { a: 6000, c: LAB });
x('covid test 4500', { a: 4500, c: LAB });
x('ECG 1000', { a: 1000, t: 'ECG', c: LAB });
x('echo 5000', { a: 5000, c: LAB });
x('ultrasound 3000', { a: 3000, t: 'Ultrasound', c: LAB });
x('CT scan 12000', { a: 12000, c: LAB });
x('MRI 18000', { a: 18000, t: 'MRI', c: LAB });
x('blood test 1500', { a: 1500, c: LAB });
x('BP check 200', { a: 200, c: LAB });
x('kal lipid profile karwaya 2500 ka', { a: 2500, t: 'Lipid profile', c: LAB, d: -1 });
x('I got my CBC done for 900 rupees yesterday', { a: 900, c: LAB, d: -1 });

// ---- medical: medicines, doctors, hospital
x('Panadol 120', { a: 120, t: 'Panadol', c: MEDS });
x('Calpol syrup 180', { a: 180, c: MEDS });
x('Brufen 90', { a: 90, c: MEDS });
x('Disprin 40', { a: 40, c: MEDS });
x('Augmentin 650', { a: 650, c: MEDS });
x('Flagyl 120', { a: 120, c: MEDS });
x('Risek 400', { a: 400, c: MEDS });
x('Gravinate 60', { a: 60, c: MEDS });
x('ORS 50', { a: 50, t: 'ORS', c: MEDS });
x('cough syrup 250', { a: 250, c: MEDS });
x('Arinac 200', { a: 200, c: MEDS });
x('Softin 150', { a: 150, c: MEDS });
x('insulin 2200', { a: 2200, c: MEDS });
x('vitamins 1200', { a: 1200, c: MEDS });
x('Vitamin D3 tablets 500', { a: 500, c: MEDS });
x('dawai 900', { a: 900, c: MEDS });
x('medicine 650', { a: 650, c: MEDS });
x('pharmacy se 1800 ki dawai', { a: 1800, c: MEDS });
x('medical store 700', { a: 700, c: MEDS });
x('Dvago 1500', { a: 1500, c: MEDS });
x('Servaid 800', { a: 800, c: MEDS });
x('doctor fees 2000', { a: 2000, c: DOC });
x('doctor ki fees 1500 kal', { a: 1500, c: DOC, d: -1 });
x('checkup 1000', { a: 1000, c: DOC });
x('consultation 3000', { a: 3000, c: DOC });
x('dentist 5000', { a: 5000, c: DOC });
x('teeth cleaning 4000', { a: 4000, c: DOC });
x('eye doctor 2500', { a: 2500, c: DOC });
x('specialist 3500', { a: 3500, c: DOC });
x('physiotherapy 2000', { a: 2000, c: DOC });
x('hakeem 800', { a: 800, c: HAKEEM });
x('homeopathic 600', { a: 600, c: HAKEEM });
x('hospital bill 25000', { a: 25000, c: HOSP });
x('emergency 5000', { a: 5000, c: HOSP });
x('Shifa hospital 15000', { a: 15000, c: HOSP });

// ---- spoken numbers (English + Urdu)
x('petrol two fifty', { a: 250, t: 'Petrol', c: PETROL });
x('tea one twenty', { a: 120, c: CHAI });
x('fifteen hundred groceries', { a: 1500, c: GROC });
x('one point five lakh salary', { a: 150000, ty: 'income', c: 'Salary' });
x('salary one point five lakh received', { a: 150000, ty: 'income', c: 'Salary' });
x('dedh sau ka doodh', { a: 150, t: 'Doodh', c: MILK });
x('dhai hazar bijli ka bill', { a: 2500, c: ELEC });
x('sava sau ki chai', { a: 125, c: CHAI });
x('paune do sau samosa', { a: 175, c: SAMOSA });
x('saadhe teen hazar petrol', { a: 3500, c: PETROL });
x('one thousand five hundred groceries', { a: 1500, c: GROC });
x('one hundred and fifty tea', { a: 150, c: CHAI });
x('1.5k petrol', { a: 1500, c: PETROL });
x('15 hundred petrol', { a: 1500, c: PETROL });
x('kiraya 1,50,000', { a: 150000, c: RENT });
x('Rs. 2,500 bijli ka bill', { a: 2500, c: ELEC });
x('PKR 3000 gas bill', { a: 3000, c: GAS });
x('twelve fifty lunch', { a: 1250, c: LUNCH });
x('nine ninety nine pizza', { a: 999, c: FAST });
x('two kg sugar 300', { a: 300, c: GROC });
x('5 kg atta 900', { a: 900, c: ATTA });

// ---- relative dates
x('kal petrol 2000', { a: 2000, c: PETROL, d: -1 });
x('parson doodh 180', { a: 180, c: MILK, d: -2 });
x('3 din pehle sabzi 250', { a: 250, c: SABZI, d: -3 });
x('teen din pehle sabzi 250', { a: 250, c: SABZI, d: -3 });
x('last Monday petrol 3000', { a: 3000, c: PETROL, d: -5 });
x('pichle hafte shoes 4500', { a: 4500, d: -7 });
x('pichle mangal ko careem 400', { a: 400, c: RIDE, d: -4 });
x('yesterday Careem 350', { a: 350, c: RIDE, d: -1 });
x('day before yesterday Uber 600', { a: 600, c: RIDE, d: -2 });
x('2 days ago rickshaw 200', { a: 200, c: RICK, d: -2 });
x('two days back rickshaw 200', { a: 200, c: RICK, d: -2 });
x('a week ago haircut 500', { a: 500, c: BARBER, d: -7 });
x('last night KFC 1800', { a: 1800, c: FAST, d: -1 });
x('aaj subah nashta 300', { a: 300, d: 0 });

// ---- multiple entries in one sentence
x('tea 50 and samosa 80', { a: 50, c: CHAI }, { a: 80, c: SAMOSA });
x('Petrol 2000, milk 180 and bread 150', { a: 2000, c: PETROL }, { a: 180, c: MILK }, { a: 150 });
x('chai 50 aur samosa 80 aur pepsi 100', { a: 50, c: CHAI }, { a: 80, c: SAMOSA }, { a: 100, c: DRINK });
x('sabzi 250 phir doodh 180', { a: 250, c: SABZI }, { a: 180, c: MILK });
x('I spent 500 on petrol and 200 on tea', { a: 500, c: PETROL }, { a: 200, c: CHAI });
x('Add tea 150 rupees add samosa 80 rupees', { a: 150, c: CHAI }, { a: 80, c: SAMOSA });
x('CBC 900 and lipid profile 2500 yesterday', { a: 900, c: LAB, d: -1 }, { a: 2500, c: LAB, d: -1 });
x('Panadol 120 also doctor fees 1500', { a: 120, c: MEDS }, { a: 1500, c: DOC });
x('چائے 50، سموسے 80', { a: 50, c: CHAI }, { a: 80, c: SAMOSA });
x('doodh 180 , anday 300 , double roti 150', { a: 180, c: MILK }, { a: 300 }, { a: 150 });
x('Tea, 150. Samosa, 80.', { a: 150, c: CHAI }, { a: 80, c: SAMOSA });
x('kal chai 50 aur aaj petrol 3000', { a: 50, c: CHAI, d: -1 }, { a: 3000, c: PETROL, d: 0 });

// ---- everyday Pakistani brands / services
x('Olpers 2 litre 560', { a: 560, c: MILK });
x('Tapal danedar 900', { a: 900, c: KIR });
x('Dalda ghee 2800', { a: 2800, c: OIL });
x('Nestle milkpak 300', { a: 300, c: MILK });
x('K-Electric bill 8000', { a: 8000, c: ELEC });
x('LESCO 6500', { a: 6500, c: ELEC });
x('IESCO bill 4000', { a: 4000, c: ELEC });
x('SSGC 1200', { a: 1200, c: GAS });
x('SNGPL bill 1800', { a: 1800, c: GAS });
x('PTCL 2500', { a: 2500 });
x('Nayatel 3500', { a: 3500, c: NET });
x('StormFiber 4000', { a: 4000, c: NET });
x('Jazz load 500', { a: 500, c: LOAD });
x('Zong load 300', { a: 300, c: LOAD });
x('Telenor 200 load', { a: 200, c: LOAD });
x('Ufone balance 100', { a: 100 });
x('inDrive 450', { a: 450, c: RIDE });
x('Bykea 180', { a: 180, c: RIDE });
x('KFC 1800', { a: 1800, c: FAST });
x("McDonald's 1500", { a: 1500, c: FAST });
x('Savour 900', { a: 900, c: 'Food & Dining › Restaurant' });
x('Student Biryani 700', { a: 700, c: 'Food & Dining › Restaurant' });
x('Kababjees 3500', { a: 3500, c: 'Food & Dining › Restaurant' });
x('school fees 8000', { a: 8000, c: FEES });
x('tuition 5000', { a: 5000, c: TUITION });
x('Beaconhouse fees 25000', { a: 25000 });
x('university semester fees 90000', { a: 90000, c: FEES });
x('chicken 1 kg 750', { a: 750, c: MEAT });
x('kele 200', { a: 200, c: FRUIT });
x('kapray 4000', { a: 4000, c: CLOTHES });

// ---- every way a Pakistani might say it: full English, amount first/last, Roman Urdu glue words
x('I spent 750 on tea', { a: 750, t: 'Tea', c: CHAI });
x('add 50 for chai', { a: 50, t: 'Chai', c: CHAI });
x('chai fifty', { a: 50, t: 'Chai', c: CHAI });
x('tea 750 rupees', { a: 750, t: 'Tea', c: CHAI });
x('chai ke 50', { a: 50, t: 'Chai', c: CHAI });
x('50 ki chai', { a: 50, t: 'Chai', c: CHAI });
x('50 rupay ki chai pi', { a: 50, t: 'Chai', c: CHAI });
x('maine 50 ki chai pi aaj', { a: 50, t: 'Chai', c: CHAI, d: 0 });
x('Tea Key 50', { a: 50, t: 'Tea', c: CHAI });
x('tea k 50', { a: 50, t: 'Tea', c: CHAI });
x('Chai K fifty rupees', { a: 50, t: 'Chai', c: CHAI });
x('Petrol dalwaya 3000 ka', { a: 3000, t: 'Petrol', c: PETROL });
x('Petrol key 3000', { a: 3000, t: 'Petrol', c: PETROL });
x('Paid 3000 for petrol', { a: 3000, t: 'Petrol', c: PETROL });
x('Bought medicines for 1200', { a: 1200, c: MEDS });
x('I bought vegetables for 300 yesterday', { a: 300, d: -1 });
x('Electricity bill 8500 paid', { a: 8500, c: ELEC });
x('Mobile load 500 Jazz', { a: 500, c: LOAD });
x('Mera 500 ka load karwa do', { a: 500, c: LOAD });
x('doodh wale ko 1800 diye', { a: 1800 });
x('50 k petrol', { a: 50000, c: PETROL });
// the friend's real iPhone transcript: one chai (said twice) + "750 uske" = 750 for the same item, its own entry
x('chai 50, chai ke 50, 750 uske', { a: 50, t: 'Chai', c: CHAI }, { a: 750, t: 'Chai', c: CHAI });
x('chai 50, 750 uske', { a: 50, t: 'Chai', c: CHAI }, { a: 750, t: 'Chai', c: CHAI });
x('Chai 50 chai ke 50', { a: 50, t: 'Chai', c: CHAI });
x('uske 750', { a: 750 });
x('samosa 80 aur iske 20 extra', { a: 80, c: SAMOSA }, { a: 20 });

// ---- Urdu script, also mixed with Latin words
x('چائے 50', { a: 50, t: 'Chai', c: CHAI });
x('پیٹرول 3000', { a: 3000, t: 'Petrol', c: PETROL });
x('ڈاؤ لیب 2000', { a: 2000, t: 'Dow lab', c: LAB });
x('کل پیٹرول 3000 کا ڈلوایا', { a: 3000, c: PETROL, d: -1 });
x('دودھ 180 اور سبزی 250', { a: 180, c: MILK }, { a: 250, c: SABZI });
x('چائے کے 50', { a: 50, t: 'Chai', c: CHAI });
x('بجلی کا بل 6000', { a: 6000, c: ELEC });
x('ڈاکٹر کی فیس 2000', { a: 2000, c: DOC });
x('دوائی 900 کی', { a: 900, c: MEDS });
x('لیب ٹیسٹ 1500', { a: 1500, c: LAB });
x('چائے 50 rupees', { a: 50, t: 'Chai', c: CHAI });
x('CBC ٹیسٹ 900', { a: 900, c: LAB });
// English speech the recogniser wrote in Urdu script
x('ٹی 50', { a: 50, t: 'Tea', c: CHAI });
x('میڈیکل اسٹور 700', { a: 700, c: MEDS });
x('گروسری 5000 یسٹرڈے', { a: 5000, c: GROC, d: -1 });
x('ٹیکسی 600', { a: 600, c: RICK });

// ---- Devanagari (Android en-IN / hi-IN engines)
x('चाय 50', { a: 50, t: 'Chai', c: CHAI });
x('पेट्रोल 3000 कल', { a: 3000, t: 'Petrol', c: PETROL, d: -1 });
x('चाय के 50', { a: 50, t: 'Chai', c: CHAI });
x('मैंने चाय पी 50 रुपये की', { a: 50, t: 'Chai', c: CHAI });
x('दूध 180 और सब्ज़ी 250', { a: 180, c: MILK }, { a: 250, c: SABZI });
x('बिजली का बिल 6000', { a: 6000, c: ELEC });
x('डेढ़ सौ का दूध', { a: 150, c: MILK });
x('दवाई 900', { a: 900, c: MEDS });
x('लैब टेस्ट 1500', { a: 1500, c: LAB });
x('चाय ५०', { a: 50, c: CHAI });
x('तीन दिन पहले पेट्रोल 2000', { a: 2000, c: PETROL, d: -3 });

// ---- income in English
x('I received my salary 85000', { a: 85000, ty: 'income', c: 'Salary' });
x('Got 5000 from freelance client', { a: 5000, ty: 'income' });

let pass = 0;
const fails: string[] = [];
for (const [s, want] of CASES) {
  const errs: string[] = [];
  try {
    const i = parseVoice(s, ctx).intents[0];
    const got: DraftEntry[] = i?.kind === 'add' ? i.entries : [];
    if (i?.kind !== 'add') errs.push(`kind ${i?.kind}`);
    else if (got.length !== want.length) errs.push(`entries ${got.length} != ${want.length}: ${got.map((e) => `${e.title} ${e.amount}`).join(' | ')}`);
    want.forEach((w, n) => {
      const e = got[n];
      if (!e) return;
      const p = want.length > 1 ? `#${n + 1} ` : '';
      if (w.a !== undefined && e.amount !== w.a) errs.push(`${p}amount ${e.amount} != ${w.a}`);
      if (w.t && e.title.toLowerCase() !== w.t.toLowerCase()) errs.push(`${p}title "${e.title}" != "${w.t}"`);
      if (w.c && label(e.categoryId) !== w.c) errs.push(`${p}cat ${label(e.categoryId)} != ${w.c}`);
      if (w.d !== undefined && e.date !== addDays(TODAY, w.d)) errs.push(`${p}date ${e.date} != ${addDays(TODAY, w.d)}`);
      if (w.ty && e.type !== w.ty) errs.push(`${p}type ${e.type} != ${w.ty}`);
    });
  } catch (err) {
    errs.push(`THREW ${(err as Error).stack}`);
  }
  if (errs.length) fails.push(`FAIL  ${JSON.stringify(s)}\n      ${errs.join('\n      ')}`);
  else pass++;
}
for (const f of fails) console.log(f);
console.log(`real-device phrases: ${pass}/${CASES.length} passed`);
if (fails.length) process.exitCode = 1;
