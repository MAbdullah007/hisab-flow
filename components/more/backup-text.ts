import { getLang } from '@/lib/i18n';
const copy = {
 preview: ['Check before importing','Import se pehle check karein','درآمد سے پہلے دیکھیں'],
 invalid: ['Check dates and times in rows','In rows ki date aur waqt check karein','ان قطاروں میں تاریخ اور وقت دیکھیں'],
 totals: ['Income / Expenses','Aamdani / Kharcha','آمدنی / اخراجات'],
 rows: ['To import / Skipped','Import hongi / Chhor di','شامل / نظر انداز'],
 private: ['Anyone with this file can read your full financial history. Keep it private.','File milne par koi bhi poora hisaab parh sakta hai. Sambhal ke rakho.','فائل میں پورا حساب پڑھا جا سکتا ہے۔ محفوظ رکھیں۔'],
 check: ['Check the saved file before continuing. Cancel if it was blocked or lost.','Pehle file save hona check karo. File na mile to cancel karo.','آگے بڑھنے سے پہلے فائل محفوظ ہونے کی تصدیق کریں۔'],
 saved: ['I saved the file','File save ho gayi','فائل محفوظ ہے'],
 tooBig: ['Backup exceeds the 256 MB restore limit. No backup was saved.','Backup 256 MB se bara hai. File save nahi hui.','بیک اپ ۲۵۶ ایم بی سے بڑا ہے۔ فائل محفوظ نہیں ہوئی۔'],
 typeName: ['To replace this cashbook, type its name','Khata badalne ke liye iska naam likho','کھاتا بدلنے کے لیے اس کا نام لکھیں'],
 mismatch: ['This backup belongs to a different cashbook.','Ye doosre khatay ka backup hai.','یہ کسی اور کھاتے کا بیک اپ ہے۔'],
 limit: ['Spreadsheet limit is 12 MB, 50,000 rows and 100 columns.','Sheet ki limit 12 MB, 50,000 rows aur 100 columns hai.','حد ۱۲ ایم بی، ۵۰ ہزار قطاریں اور ۱۰۰ کالم ہے۔'],
 old: ['Old backup without cashbook identity. Check the destination carefully.','Purani file par khatay ka naam nahi. Khata check karo.','پرانی فائل پر کھاتے کا نام نہیں۔ کھاتا چیک کریں۔'],
 policy: ['Replaces this cashbook, including trash, bills and committees. Missing lists become empty. Device preferences and PIN stay here.','Is khatay ka hisaab, trash, bills aur committee badal jayenge. File mein jo list nahi woh khaali ho gi. PIN aur phone settings rahengi.','اس کھاتے کے ریکارڈ، حذف شدہ اندراجات، بل اور کمیٹیاں بدل جائیں گی۔ غائب فہرستیں خالی ہوں گی۔ پن اور ڈیوائس کی ترتیبات برقرار رہیں گی۔'],
 reset: ['Clear only this cashbook','Sirf ye khata saaf karo','صرف یہ کھاتا صاف کریں'],
 report: ['Reports cannot restore a cashbook. Dates also filter spreadsheet imports.','Reports se khata restore nahi hota. Dates import par bhi lagti hain.','رپورٹ سے کھاتا بحال نہیں ہوتا۔ تاریخیں درآمد پر بھی لاگو ہیں۔'],
};
export const backupText = (key:keyof typeof copy) => copy[key][{en:0,roman:1,ur:2}[getLang()]];
