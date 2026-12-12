'use client';

import React from 'react';
import {
  BookOpen,
  FileSpreadsheet,
  Mic,
  Smartphone,
  Users,
  Wallet,
  X,
} from 'lucide-react';

export function GuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-950 md:items-center md:justify-center md:bg-black/60 md:p-4">
      <div className="flex flex-col w-full h-full md:h-auto md:max-h-[90vh] md:max-w-lg md:rounded-3xl bg-white dark:bg-slate-950 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              HisabFlow — Setup & User Guide
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs leading-relaxed">
          {/* Step 1: Mobile Install */}
          <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Smartphone className="w-4 h-4 text-emerald-500" />
              <span>1. Mobile par App ki Tarah Install Karein</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              • <strong>Android (Chrome):</strong> Upar <code>⋮</code> (3 dots) dabayein → <strong>&ldquo;Install app&rdquo;</strong> ya <strong>&ldquo;Add to Home screen&rdquo;</strong> par click karein.
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              • <strong>iPhone (Safari):</strong> Neeche <strong>Share</strong> icon dabayein → <strong>&ldquo;Add to Home Screen&rdquo;</strong>.
            </p>
          </div>

          {/* Step 2: Voice Commands */}
          <div className="bg-emerald-50/70 dark:bg-emerald-950/30 rounded-2xl p-4 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-950 dark:text-emerald-100">
              <Mic className="w-4 h-4 text-emerald-600" />
              <span>2. Smart Voice Commands (Home &amp; Add Screen)</span>
            </div>
            <p className="text-emerald-900 dark:text-emerald-200">
              Home screen par <strong>Mic</strong> button daba kar aap seedha bol sakte hain:
            </p>
            <ul className="space-y-1.5 text-emerald-900 dark:text-emerald-200 list-disc pl-4">
              <li>
                <strong>Add Expense:</strong> &ldquo;Add 500 rupees on food&rdquo; ya &ldquo;Chaye add karo 250 Office Expense ki category mein kal ki date par&rdquo; (missing category khud ban jayegi!)
              </li>
              <li>
                <strong>Add Income / Transfer:</strong> &ldquo;Salary 50000 income add karo&rdquo; ya &ldquo;Cash se Bank Account mein 5000 transfer karo&rdquo;
              </li>
              <li>
                <strong>Ask AI (Hisaab Poochein):</strong> &ldquo;Is saal chaye par kitna kharcha hua?&rdquo; ya &ldquo;Is mahine total kharcha?&rdquo;
              </li>
              <li>
                <strong>Delete / Move:</strong> &ldquo;Delete chaye&rdquo; ya &ldquo;Move chaye to Food category&rdquo;
              </li>
            </ul>
          </div>

          {/* Step 3: Accounts & Udhaar */}
          <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Wallet className="w-4 h-4 text-blue-500" />
              <span>3. Cash vs Bank Account &amp; Udhaar Logic</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              • Home screen par <strong>Cash</strong> ya <strong>Bank Account</strong> par tap karke aap uska <strong>Opening Balance</strong> set kar sakte hain (agar Opening Balance 0 ho aur kharcha add karein to balance negative dikhta hai).
            </p>
            <p className="text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                <strong>Udhaar (Reports → Udhaar):</strong> Udhaar ko aapke monthly Expense/Income mein mix nahi kiya jata taa ke asli kharcha aur kamai accurate rahe.
              </span>
            </p>
          </div>

          {/* Step 4: Excel & Privacy */}
          <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
              <span>4. 4-Sheet Excel Report &amp; 100% Privacy</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              • <strong>Settings → Excel Report (.xlsx)</strong> mein aapko 4 clean sheets milti hain: <em>Monthly Summary</em>, <em>Category Summary</em>, <em>Transactions</em>, aur <em>Accounts</em>.
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              • Aapka data sirf aapke phone mein save hota hai—kisi server ya doosre dost ke saath kabhi mix nahi hota!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
