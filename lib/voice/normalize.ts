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
  // command words / verbs iOS writes in Urdu script (ur-PK)
  'ایڈ': 'add', 'اڈ': 'add', 'ایڈڈ': 'add', 'کر': 'kar', 'کرو': 'karo', 'کریں': 'karein', 'کردو': 'kardo', 'دیں': 'dein',
  'ڈال': 'daal', 'ڈالو': 'daalo', 'ڈالیں': 'daalo', 'لکھ': 'likh', 'لکھو': 'likho', 'لکھیں': 'likho', 'سیو': 'save',
  'جو': 'jo', 'لی': 'li', 'لیا': 'liya', 'تھی': 'thi', 'تھا': 'tha', 'تھے': 'the', 'ہے': 'hai', 'ہیں': 'hain',
  'میں نے': 'maine', 'مینے': 'maine', 'پر': 'par', 'پے': 'pe', 'والی': 'wali', 'والا': 'wala', 'والے': 'wale',
  'دن': 'din', 'پہلے': 'pehle', 'ہفتے': 'hafte', 'ہفتہ': 'hafta', 'پچھلے': 'pichle', 'گزشتہ': 'pichle', 'مہینے': 'mahine',
  'صبح': 'subah', 'رات': 'raat', 'شام': 'shaam', 'دوپہر': 'dopahar',
  // everyday items
  'لیب': 'lab', 'ٹیسٹ': 'test', 'ڈاکٹر': 'doctor', 'میڈیسن': 'medicine', 'دوائیاں': 'dawai', 'ہسپتال': 'hospital',
  'اسپتال': 'hospital', 'کلینک': 'clinic', 'فارمیسی': 'pharmacy', 'ایکسرے': 'xray', 'الٹراساؤنڈ': 'ultrasound',
  'شوگر': 'sugar', 'خون': 'khoon', 'سموسہ': 'samosa', 'سموسے': 'samose', 'پکوڑے': 'pakore', 'برگر': 'burger',
  'پیزا': 'pizza', 'بریانی': 'biryani', 'ناشتہ': 'nashta', 'لنچ': 'lunch', 'ڈنر': 'dinner', 'رکشا': 'rickshaw',
  'لوڈ': 'load', 'موبائل': 'mobile', 'انٹرنیٹ': 'internet', 'کتابیں': 'kitabein', 'کتاب': 'kitab', 'کپڑے': 'kapray',
  'جوتے': 'joote', 'مرغی': 'murgi', 'چکن': 'chicken', 'روٹی': 'roti', 'ڈبل': 'double', 'بسکٹ': 'biscuit',
  'جوس': 'juice', 'نمک': 'namak', 'تیل': 'tel', 'صابن': 'sabun', 'شیمپو': 'shampoo', 'سیلری': 'salary',
  'کمیٹی': 'committee', 'قسط': 'qist', 'گفٹ': 'gift', 'تحفہ': 'tohfa', 'کافی': 'coffee', 'سگریٹ': 'cigarette',
  'کریم': 'careem', 'اوبر': 'uber', 'بائیک': 'bike', 'گاڑی': 'gaari', 'سروس': 'service', 'ٹیوشن': 'tuition',
  'سکول': 'school', 'یونیفارم': 'uniform', 'پنکچر': 'puncture', 'پارکنگ': 'parking', 'فروٹ': 'fruit', 'آلو': 'aloo',
  'پیاز': 'pyaz', 'ٹماٹر': 'tamatar', 'کیلے': 'kele', 'سیب': 'seb', 'آم': 'aam', 'مکھن': 'makhan',
  'ڈاؤ': 'dow', 'ڈاو': 'dow', 'چغتائی': 'chughtai', 'ایکسل': 'excel', 'شوکت': 'shaukat', 'خانم': 'khanum',
  // English words that iOS (ur-PK) writes in Urdu script
  'ٹی': 'tea', 'گروسری': 'grocery', 'شاپنگ': 'shopping', 'فیول': 'fuel', 'ٹیکسی': 'taxi', 'رینٹ': 'rent',
  'الیکٹرسٹی': 'electricity', 'انکم': 'income', 'ایکسپنس': 'expense', 'ٹوڈے': 'today', 'یسٹرڈے': 'yesterday',
  'فار': 'for', 'روپیز': 'rupees', 'ہنڈرڈ': 'hundred', 'تھاؤزنڈ': 'thousand', 'میڈیکل': 'medical', 'سٹور': 'store',
  'اسٹور': 'store', 'پیناڈول': 'panadol', 'بریڈ': 'bread', 'ملک': 'milk', 'رائس': 'rice', 'اس کے': 'uske', 'اسکے': 'uske',
  // category / entry commands
  'کیٹیگری': 'category', 'کیٹگری': 'category', 'کیٹیگریز': 'categories', 'کیٹگریز': 'categories', 'کیٹاگری': 'category',
  'بناؤ': 'banao', 'بنا': 'bana', 'بنادو': 'banado', 'بنائیں': 'banao', 'نئی': 'nayi', 'نیا': 'naya', 'ہٹا': 'hata',
  'ہٹادو': 'hatado', 'ہٹائیں': 'hatao', 'ریموو': 'remove', 'نام': 'naam', 'بدل': 'badal', 'بدلو': 'badlo', 'رکھ': 'rakh',
  'رکھو': 'rakho', 'رکھ دو': 'rakhdo', 'شفٹ': 'shift', 'انٹری': 'entry', 'انٹریز': 'entries', 'اینٹری': 'entry',
  'سب': 'sab', 'ساری': 'saari', 'سارے': 'saare', 'تمام': 'tamam', 'اندر': 'andar', 'اس': 'is', 'فوڈ': 'food',
  'ٹرانسپورٹ': 'transport', 'جم': 'gym', 'پمپ': 'pump', 'کڑاہی': 'karahi', 'کڑھائی': 'karahi', 'پلاؤ': 'pulao',
  'قورمہ': 'qorma', 'نہاری': 'nihari', 'حلیم': 'haleem', 'کباب': 'kabab', 'تکہ': 'tikka',
  // price / amount talk
  'قیمت': 'kimat', 'کیمت': 'kimat', 'قیمتیں': 'kimat', 'ریٹ': 'rate', 'پرائس': 'price', 'ٹوٹل': 'total', 'کل رقم': 'total',
  'رقم': 'raqam', 'اتنی': 'itni', 'اتنا': 'itna', 'اتنے': 'itne', 'تقریباً': 'takreeban', 'تقریبا': 'takreeban',
  'لگے': 'lage', 'لگا': 'laga', 'لگی': 'lagi', 'ہوا': 'hua', 'ہوئی': 'hui', 'ہوئے': 'hue', 'آیا': 'aaya', 'صرف': 'sirf',
  'ڈلوایا': 'dalwaya', 'ڈلوائے': 'dalwaye', 'ڈلوائی': 'dalwai', 'ڈالا': 'dala', 'ڈالے': 'dale', 'بھروایا': 'bharwaya',
  'سنو': 'suno', 'بس': 'bas', 'یار': 'yaar', 'بھائی': 'bhai', 'اچھا': 'acha', 'ہاں': 'haan', 'مطلب': 'matlab', 'خرچہ': 'kharcha',
  'نائی': 'naai', 'حجام': 'barber', 'کٹنگ': 'cutting', 'ریچارج': 'recharge', 'پیکج': 'package', 'فیسیں': 'fees',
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
const DEVA_RE = /[\u0900-\u097F]/;

// Devanagari (Hindi): some Android en-IN / hi-IN engines write Roman-Urdu speech this way.
const DEVA_WORDS: Record<string, string> = {
  'चाय': 'chai', 'पेट्रोल': 'petrol', 'कल': 'kal', 'आज': 'aaj', 'परसों': 'parson', 'के': 'ke', 'की': 'ki', 'का': 'ka',
  'को': 'ko', 'से': 'se', 'में': 'mein', 'मैंने': 'maine', 'ने': 'ne', 'और': 'aur', 'रुपये': 'rupay', 'रुपए': 'rupay', 'रूपये': 'rupay',
  'रुपया': 'rupay', 'हज़ार': 'hazar', 'हजार': 'hazar', 'सौ': 'sau', 'लाख': 'lakh', 'डेढ़': 'dedh', 'ढाई': 'dhai', 'सवा': 'sawa',
  'साढ़े': 'saadhe', 'पौने': 'paune', 'एक': 'ek', 'दो': 'do', 'तीन': 'teen', 'चार': 'char', 'पांच': 'panch', 'पाँच': 'panch',
  'दस': 'das', 'बीस': 'bees', 'पचास': 'pachas', 'दिन': 'din', 'पहले': 'pehle', 'पिछले': 'pichle', 'हफ्ते': 'hafte',
  'हफ़्ते': 'hafte', 'महीने': 'mahine', 'दूध': 'doodh', 'सब्ज़ी': 'sabzi', 'सब्जी': 'sabzi', 'आटा': 'aata', 'चीनी': 'cheeni',
  'खाना': 'khana', 'किराया': 'kiraya', 'बिजली': 'bijli', 'बिल': 'bill', 'दवाई': 'dawai', 'दवा': 'dawa', 'समोसा': 'samosa',
  'समोसे': 'samose', 'ऐड': 'add', 'एड': 'add', 'कर': 'kar', 'करो': 'karo', 'दें': 'dein', 'लिया': 'liya', 'ली': 'li',
  'लिए': 'liye', 'दिए': 'diye', 'दिये': 'diye', 'थी': 'thi', 'था': 'tha', 'थे': 'the', 'जो': 'jo', 'उधार': 'udhaar',
  'वापस': 'wapas', 'तनख्वाह': 'tankhwah', 'सैलरी': 'salary', 'लैब': 'lab', 'टेस्ट': 'test', 'डॉक्टर': 'doctor',
  'डाक्टर': 'doctor', 'फीस': 'fees', 'स्कूल': 'school', 'रिक्शा': 'rickshaw', 'गोश्त': 'gosht', 'मुर्गी': 'murgi',
  'चिकन': 'chicken', 'अंडे': 'anday', 'ख़र्च': 'kharch', 'खर्च': 'kharch', 'खर्चा': 'kharcha', 'मिली': 'mili', 'मिले': 'mile',
  'लोड': 'load', 'बैंक': 'bank', 'कैश': 'cash', 'टी': 'tea', 'फॉर': 'for', 'उसके': 'uske', 'इसके': 'iske', 'डाओ': 'dow',
  'बिरयानी': 'biryani', 'पिज़्ज़ा': 'pizza', 'पिज्जा': 'pizza', 'बर्गर': 'burger', 'रोटी': 'roti', 'नान': 'naan', 'दाल': 'daal',
  'चावल': 'chawal', 'कपड़े': 'kapray', 'जूते': 'joote', 'किताबें': 'kitabein', 'राशन': 'ration', 'गैस': 'gas', 'पानी': 'pani',
  'नाश्ता': 'nashta', 'दवाइयां': 'dawai', 'ट्यूशन': 'tuition', 'बस': 'bus', 'ऑटो': 'auto', 'टैक्सी': 'taxi', 'फल': 'phal',
  'कैटेगरी': 'category', 'कैटिगरी': 'category', 'केटेगरी': 'category', 'बनाओ': 'banao', 'बना': 'bana', 'नई': 'nayi',
  'हटा': 'hata', 'हटाओ': 'hatao', 'नाम': 'naam', 'बदल': 'badal', 'रख': 'rakh', 'शिफ्ट': 'shift', 'एंट्री': 'entry',
  'एंट्रीज': 'entries', 'सब': 'sab', 'सारी': 'saari', 'फूड': 'food', 'इस': 'is', 'डाल': 'daal', 'डालो': 'daalo',
  'कीमत': 'kimat', 'क़ीमत': 'kimat', 'रेट': 'rate', 'प्राइस': 'price', 'टोटल': 'total', 'इतनी': 'itni', 'इतना': 'itna',
  'इतने': 'itne', 'लगभग': 'lagbhag', 'तकरीबन': 'takreeban', 'लगे': 'lage', 'लगा': 'laga', 'हुआ': 'hua', 'आया': 'aaya', 'आई': 'aayi', 'आयी': 'aayi', 'आए': 'aaye', 'आये': 'aaye', 'मिला': 'mila', 'मुझे': 'mujhe', 'पैसे': 'paise',
  'डलवाया': 'dalwaya', 'डलवाए': 'dalwaye', 'डलवाई': 'dalwai', 'डाला': 'dala', 'भरवाया': 'bharwaya', 'सुनो': 'suno',
  'सिर्फ': 'sirf', 'यार': 'yaar', 'भाई': 'bhai', 'मतलब': 'matlab', 'वाली': 'wali', 'वाला': 'wala', 'वाले': 'wale', 'पर': 'par', 'पे': 'pe', 'कड़ाही': 'karahi', 'कराही': 'karahi', 'पुलाव': 'pulao', 'कबाब': 'kabab', 'टिक्का': 'tikka', 'निहारी': 'nihari',
};
const DEVA_CONS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't',
  'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph',
  'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'w', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
};
const DEVA_NUKTA: Record<string, string> = { k: 'q', g: 'gh', j: 'z', ph: 'f', d: 'r', dh: 'rh' };
const DEVA_VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऋ': 'ri',
};
const DEVA_MATRA: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ृ': 'ri',
};

function transliterateDeva(word: string): string {
  if (DEVA_WORDS[word]) return DEVA_WORDS[word];
  const chars = [...word];
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (DEVA_VOWELS[ch]) { out += DEVA_VOWELS[ch]; continue; }
    if (ch === '\u0902' || ch === '\u0901') { out += 'n'; continue; } // anusvara / chandrabindu
    let c = DEVA_CONS[ch];
    if (!c) { if (!DEVA_RE.test(ch)) out += ch; continue; }
    let j = i + 1;
    if (chars[j] === '\u093C') { c = DEVA_NUKTA[c] ?? c; j++; }
    const nx = chars[j];
    if (nx && DEVA_MATRA[nx]) { out += c + DEVA_MATRA[nx]; i = j; continue; }
    if (nx === '\u094D') { out += c; i = j; continue; } // virama: no vowel
    out += c + (nx && DEVA_CONS[nx] ? 'a' : ''); // inherent "a", dropped at the end of a word
    i = j - 1;
  }
  return out;
}

function transliterateUrdu(word: string): string {
  if (URDU_WORDS[word]) return URDU_WORDS[word];
  let out = '';
  for (const ch of word) out += URDU_CHARS[ch] ?? (URDU_RE.test(ch) ? '' : ch);
  return out;
}

/** Tokens that must not be split at the digit/letter boundary. */
const KEEP_ALNUM = new Set(['4g', '3g', '5g', '2g', 'k2', 'h2o']);
const MONEY_PREFIX = /^(rs|re|pkr|rp|rupay|rupees?|ka|ki|ke|ko|pe|se|me|k)\d/;
const SPLIT_SUFFIX = /\d(k|ka|ki|ke|ko|rs|rupay|rupees?|pkr|kg|kgs|kilo|g|gm|gms|ltr|l|ml|lakh|hazar|sau|din|th|st|nd|rd|wala|wali|wale|pe|se|mein|tak)$/;

/** Alphanumeric names that are ONE word, never "name + amount": HbA1c, B12, D3, T4, NS1, PS5, covid19. */
function isAlnumName(t: string): boolean {
  if (MONEY_PREFIX.test(t)) return false;
  if (/^[a-z]+\d+[a-z]+$/.test(t)) return !SPLIT_SUFFIX.test(t.replace(/^[a-z]+/, ''));
  return /^[a-z]{1,3}\d{1,2}$/.test(t) || /^covid\d{2}$/.test(t);
}

/**
 * Speech engines (iOS Safari especially) can hand back the same sentence twice, or every growing
 * prefix of it ("add tea" "add tea for 150"). Collapse those repeats in a token list.
 */
export function dedupeRepeats(tokens: string[]): string[] {
  let out = tokens;
  for (let guard = 0; guard < 8; guard++) {
    const n = out.length;
    let changed = false;
    // cumulative prefix: P + (P ...) -> (P ...)
    for (let k = Math.floor(n / 2); k >= 1; k--) {
      if (k === 1 && (n < 3 || /\d/.test(out[0]))) break; // "add add tea ..." yes, "50 50" no
      let same = true;
      for (let j = 0; j < k && same; j++) same = out[j] === out[k + j];
      if (same) { out = out.slice(k); changed = true; break; }
    }
    if (!changed) {
      // repeated tail: (... P) + P where P is long enough to be a sentence
      for (let k = Math.floor(n / 2); k >= 3; k--) {
        let same = true;
        for (let j = 0; j < k && same; j++) same = out[n - 2 * k + j] === out[n - k + j];
        if (same) { out = out.slice(0, n - k); changed = true; break; }
      }
    }
    if (!changed) break;
  }
  return out;
}

/** Join recogniser result segments, dropping ones that a later segment repeats or extends. */
export function joinSegments(committed: string, parts: string[]): string {
  const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const kept: string[] = [];
  const clean = parts.map((p) => p.trim()).filter(Boolean);
  for (let i = 0; i < clean.length; i++) {
    const a = norm(clean[i]);
    const next = clean[i + 1] ? norm(clean[i + 1]) : '';
    if (a && next && (next === a || next.startsWith(a + ' '))) continue; // a later segment repeats / extends it
    kept.push(clean[i]);
  }
  let tail = kept.join(' ');
  const c = norm(committed);
  const tn = norm(tail);
  if (c && tn && (tn === c || tn.startsWith(c + ' '))) return tail.replace(/\s+/g, ' ').trim(); // restart repeated the old text
  if (c && tn && c.endsWith(' ' + tn)) tail = '';
  return `${committed} ${tail}`.replace(/\s+/g, ' ').trim();
}

/**
 * Normalise a transcript into tokens. Keeps "," as its own token (item separator),
 * keeps decimals ("1.5"), removes thousands separators ("1,50,000" -> "150000").
 */
export function tokenize(input: string): string[] {
  let s = (input || '').normalize('NFKC');
  s = s.replace(/[۰-۹٠-٩]/g, (d) => URDU_DIGITS[d] ?? d);
  s = s.replace(/[\u064B-\u065F\u0670]/g, ''); // Urdu diacritics
  s = s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  if (DEVA_RE.test(s)) {
    s = s
      .split(/(\s+)/)
      .map((w) => (DEVA_RE.test(w) ? transliterateDeva(w.replace(/[।॥]/g, '')) : w))
      .join('');
  }
  if (URDU_RE.test(s)) {
    s = s
      .split(/(\s+)/)
      .map((w) => (URDU_RE.test(w) ? transliterateUrdu(w.replace(/[،۔؟]/g, '')) + (/[،]/.test(w) ? ' ,' : '') : w))
      .join('');
  }
  s = s.toLowerCase();
  s = s.replace(/\b(yesterday|today|tomorrow|night)['’]s\b/g, '$1');
  s = s.replace(/\bx[\s-]*rays?\b/g, 'xray').replace(/\bk[\s-]+electric\b/g, 'kelectric');
  s = s.replace(/\bhb\s*a\s*1\s*c\b/g, 'hba1c').replace(/\b(vitamin|vit)\s+(b|d)\s*(12|3)\b/g, '$1 $2$3');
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
    if (KEEP_ALNUM.has(t) || !/\d/.test(t) || /^\d+(\.\d+)?$/.test(t) || isAlnumName(t)) {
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

/**
 * Systematic Roman Urdu spelling variants of a word: ee/i, oo/u, aa/a, k/q, final a/ah, ai/ay/ae, w/v.
 * Used to widen filler lists ("kimat" -> keemat, qimat, qeemat, kimath ...). Callers filter out real item words.
 */
export function spellingVariants(word: string): string[] {
  const out = new Set<string>([word]);
  const rules: Array<[RegExp, string]> = [
    [/ee/g, 'i'], [/i/g, 'ee'], [/oo/g, 'u'], [/u/g, 'oo'], [/aa/g, 'a'], [/k(?!h)/g, 'q'], [/q/g, 'k'],
    [/a$/, 'ah'], [/ah$/, 'a'], [/ai/g, 'ay'], [/ay/g, 'ai'], [/ae/g, 'ai'], [/ai/g, 'ae'], [/w/g, 'v'], [/v/g, 'w'],
    [/e$/, 'ay'], [/ay$/, 'e'], [/i$/, 'ee'], [/t$/, 'th'],
  ];
  for (let pass = 0; pass < 2; pass++) {
    for (const v of [...out]) for (const [re, to] of rules) out.add(v.replace(re, to));
  }
  return [...out].filter((v) => v.length >= 2);
}
