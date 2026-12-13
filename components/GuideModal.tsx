'use client';

import React from 'react';
import {
  BookOpen,
  Calendar,
  Camera,
  FileSpreadsheet,
  Mic,
  Plus,
  Smartphone,
  Sparkles,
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
      <div className="flex flex-col w-full h-full md:h-auto md:max-h-[90vh] md:max-w-lg md:rounded-3xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              HisabFlow — Quick Setup &amp; User Guide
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
          {/* 1. Install on Phone */}
          <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Smartphone className="w-4 h-4 text-emerald-500" />
              <span>1. Install Like a Native Mobile App</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              • <strong>Android (Chrome):</strong> Tap the <code>⋮</code> menu at top-right → tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              • <strong>iPhone (Safari):</strong> Tap the <strong>Share</strong> button at the bottom → tap <strong>Add to Home Screen</strong>.
            </p>
          </div>

          {/* 2. Fast Entry + Visual Mockup */}
          <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Plus className="w-4 h-4 text-emerald-500" />
              <span>2. Adding Expenses, Income &amp; Transfers</span>
            </div>
            <div className="bg-white dark:bg-slate-950 rounded-xl p-3 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                  Rs 250
                </span>
                <span className="text-slate-400">← Type amount first</span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 inline-flex items-center gap-1">
                  <Mic className="w-3 h-3" /> Speak
                </span>
                <span className="text-slate-400">← Or dictate with voice</span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-emerald-500" /> 12 December 2026
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 inline-flex items-center gap-1">
                  <Camera className="w-3 h-3 text-emerald-500" /> Receipt
                </span>
              </div>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Tap <strong>+ New Category</strong> inside the grid to pick from ready-made categories or create your own custom icon and color.
            </p>
          </div>

          {/* 3. Smart Voice Commands */}
          <div className="bg-emerald-50/70 dark:bg-emerald-950/30 rounded-2xl p-4 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-950 dark:text-emerald-100">
              <Mic className="w-4 h-4 text-emerald-600" />
              <span>3. Voice Commands (Single, Multi-Item &amp; AI Q&amp;A)</span>
            </div>
            <p className="text-emerald-900 dark:text-emerald-200">
              Tap the <strong>Mic</strong> button on the Home screen and speak naturally in English or Roman Urdu:
            </p>
            <ul className="space-y-1.5 text-emerald-900 dark:text-emerald-200 list-disc pl-4">
              <li>
                <strong>Single Entry:</strong> &ldquo;Add 500 rupees on food&rdquo; or &ldquo;Tea 250 yesterday in Office Expense category&rdquo; (auto-creates missing categories!)
              </li>
              <li>
                <strong>Multi-Item Entry:</strong> &ldquo;Tea 250, chips 100, and biryani 450 in food&rdquo; → adds all 3 items at once!
              </li>
              <li>
                <strong>Ask Questions:</strong> &ldquo;How much did I spend on tea this year?&rdquo; or &ldquo;Is mahine total kharcha?&rdquo;
              </li>
              <li>
                <strong>Delete / Move:</strong> &ldquo;Delete tea&rdquo; or &ldquo;Move tea to Food category&rdquo;
              </li>
            </ul>
          </div>

          {/* 4. AI Insights & Accounts */}
          <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>4. AI Insights, Accounts &amp; Udhaar</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              • <strong>AI Insights:</strong> Expand the <em>AI Insights</em> card on Home to see spending spikes vs. last month, month-end forecast, and your safe daily spend limit.
            </p>
            <p className="text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
              <span>
                <strong>Accounts:</strong> Tap <strong>Cash</strong> or <strong>Bank Account</strong> on Home to update its Opening Balance or filter your transactions.
              </span>
            </p>
            <p className="text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                <strong>Udhaar (Lent/Borrowed):</strong> Tracked separately under <em>Reports → Udhaar</em> so loans never distort your real monthly expenses.
              </span>
            </p>
          </div>

          {/* 5. Excel & Privacy */}
          <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
              <span>5. 4-Sheet Excel Export, Import &amp; Privacy</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              • Go to <strong>Settings → Excel Report (.xlsx)</strong> to download a 4-sheet workbook (<em>Monthly Summary, Category Summary, Transactions, Accounts</em>) with built-in Excel filter dropdowns.
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              • <strong>100% Private:</strong> All data stays locally on your own device—zero servers, zero ads, and safe to share with friends.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
