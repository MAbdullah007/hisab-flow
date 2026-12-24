import { getLang } from '@/lib/i18n';
// New labels for locked backups, totals check and photo reading. en / roman / ur.
const copy = {
 lockedBackup: ['Backup with password','Password wala backup','پاس ورڈ والا بیک اپ'],
 lockedSub: ['Only someone with the password can open the file.','File sirf password se khulegi.','فائل صرف پاس ورڈ سے کھلے گی۔'],
 newPassword: ['New password (at least 6 letters)','Naya password (kam az kam 6 harf)','نیا پاس ورڈ (کم از کم ۶ حروف)'],
 repeatPassword: ['Type the password again','Password dobara likho','پاس ورڈ دوبارہ لکھیں'],
 noRecovery: ['If you forget this password, nobody can open the file. Not even HisabFlow.','Password bhool gaye to ye file koi nahi khol sakega. HisabFlow bhi nahi.','پاس ورڈ بھول گئے تو یہ فائل کوئی نہیں کھول سکے گا۔'],
 enterPassword: ['This backup is locked','Ye backup locked hai','یہ بیک اپ لاک ہے'],
 passwordLabel: ['Backup password','Backup ka password','بیک اپ کا پاس ورڈ'],
 wrongPassword: ['Wrong password, or the file is damaged.','Password ghalat hai ya file kharab hai.','پاس ورڈ غلط ہے یا فائل خراب ہے۔'],
 open: ['Open','Kholo','کھولیں'],
 checkTotals: ['Check and fix totals','Totals check aur theek karo','ٹوٹل چیک اور درست کریں'],
 checkTotalsSub: ['Recounts Home and chart totals from your entries. Entries do not change.','Entries se Home aur charts ke totals dobara ginta hai. Entries nahi badalti.','اندراجات سے ہوم اور چارٹ کے ٹوٹل دوبارہ گنتا ہے۔ اندراجات نہیں بدلتے۔'],
 totalsOk: ['Totals checked. Everything matches.','Totals check ho gaye. Sab theek hai.','ٹوٹل چیک ہو گئے۔ سب درست ہے۔'],
 totalsFixed: ['Totals were out of date and are now fixed.','Totals purane the, ab theek ho gaye.','ٹوٹل پرانے تھے، اب درست ہو گئے۔'],
 totalsFailed: ['Could not check totals. Your entries are safe.','Totals check nahi ho sake. Entries mehfooz hain.','ٹوٹل چیک نہیں ہو سکے۔ اندراجات محفوظ ہیں۔'],
 readPhoto: ['Reading the photo on this phone…','Photo isi phone par parhi ja rahi hai…','تصویر اسی فون پر پڑھی جا رہی ہے…'],
 firstPhoto: ['First time only: downloads the reader (about 7 MB) from this app. After that it works offline.','Sirf pehli baar: reader (taqreeban 7 MB) isi app se download hoga. Phir offline chalega.','صرف پہلی بار: ریڈر (تقریباً ۷ ایم بی) اسی ایپ سے ڈاؤن لوڈ ہوگا۔ پھر آف لائن چلے گا۔'],
 binEmpty: ['The recycle bin is empty.','Recycle bin khaali hai.','ری سائیکل بن خالی ہے۔'],
 scanTile: ['Photo of a receipt or bill → entry','Raseed ya bill ki photo se entry','رسید یا بل کی تصویر سے اندراج'],
 scanCategory: ['Category found','Category mili','کیٹیگری ملی'],
 scanFromPhoto: ['Scan receipt','Raseed scan','رسید اسکین'],
 dayEmpty: ['No entries on this day.','Is din koi entry nahi.','اس دن کوئی اندراج نہیں۔'],
 photoFailed: ['Could not read text from this photo. Try a clearer photo, or type the amount.','Is photo se text nahi parha gaya. Saaf photo lo ya raqam likh do.','اس تصویر سے متن نہیں پڑھا گیا۔ صاف تصویر لیں یا رقم لکھیں۔'],
};
export const lockText = (key:keyof typeof copy) => copy[key][{en:0,roman:1,ur:2}[getLang()]];
