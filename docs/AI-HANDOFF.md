# HisabFlow — Handoff for any AI helper (Claude, Antigravity, ChatGPT)

Read this whole file before you change anything.
Owner: Abdullah. Last updated: 2026-12-24.

## 24-Dec-2026 · Claude: safety, photo entry, CI

- **CI gate** (.github/workflows/deploy.yml): tsc, eslint, test:voice, test:finance, build, then Playwright (`e2e/`, Pixel 7 Chromium + iPhone 14 WebKit) on the built `out/`. Any failure stops the deploy. CodeQL (codeql.yml) and Dependabot (dependabot.yml) added. Run locally: `npm run build && npx playwright test`.
- **Photo → entry** (lib/ocr.ts, ScanPage): browser TextDetector if present, else bundled Tesseract (Apache-2.0) served from `/hisab-flow/ocr/` (same origin, copied from node_modules by scripts/copy-ocr.mjs on predev/prebuild, git-ignored, NOT precached; runtime-cached after first use, ~7 MB). No CDN, image never leaves the phone. One found amount is auto-picked, a shop name guess fills the note. English text only for now.
- **Password-locked backup** (lib/backup-lock.ts): WebCrypto AES-GCM 256 + PBKDF2-SHA256 310k. Restore detects locked files and asks for the password. Safety backups before restore/reset stay plain. Forgotten password = no recovery (UI says so). Tests: scripts/test-backup-lock.ts (part of test:finance).
- **Settings → Check and fix totals**: runs `rebuild()` on the summaries store and writes a fresh revision; entries are never written.
- `passwordSheet()` in lib/ui/confirm.ts for password prompts (no window.prompt).
- Voice: ~45 everyday words added (kaleji, naashpati, elaichi, kheer, chapati, AC service, gas refill, NADRA fee…), tests in scripts/voice/cases.ts (475 main).
- Audit fixes: PIN screen loading text + retry, Udhaar WhatsApp popup fallback, Bills busy reset, print tab closed on error, PIN lockout timer stops, Planning uses confirmSheet/toast, deprecated lucide names, glyph icons → lucide with RTL flip, Settings inputs styled, empty recycle bin text, help wording.
- Add step 2: the category search box filters right in the grid (CategoryResults), one tap to pick. The All categories screen still exists.
- Add step 1 has a Scan receipt button next to Speak. lib/receipt-guess.ts guesses category (voice lexicon) and date (day-first, within the last year) from the text; tests in scripts/test-receipt-guess.ts.
- Calendar: tapping a day lists that day's entries below (tap = edit). Desktop: two columns, screen sheets are 90dvh high.
- Playwright runs with workers: 1 (OCR test is CPU heavy).
- New labels live in components/more/lock-text.ts (en/roman/ur), same pattern as backup-text.ts.
- Not done on purpose: database encryption (PIN loss = data loss, slower open), on-device-only voice (would turn voice off on most phones), domain move (origin change loses browser data). Open: iOS share after async work falls back to download.

## Explore and help after 947fdaa

More → Explore & help opens the lazy Help page. Search supports everyday questions in English, Roman Urdu and Urdu. The optional five-step tour can be skipped or replayed. Home tips use existing cards and bounded recent data. Recurring suggestions never create a rule automatically.
Use shared CategoryField, AccountField and ChoiceField for new forms. Entry preferences require confirmation for alternative starts. Reset keeps pinned items.
Checked production export in mobile Chrome emulation offline including search, tour, preference reset with pins, budget category and regular payment choices. Initial JS 968216 bytes across 12 scripts vs 966481 baseline. TypeScript, lint, build, finance and voice passed.

## QA release after ef429ca · 21-Dec-2026

### Independent audit
- HF-01 to HF-03 partly addressed. lib/ledger-reader.ts starts at 512 rows, then reads 4096 per page. lib/ui/snapshot.ts keeps 30 without a full sort. components/add/quick-repeat.ts bounds ranking and AddSheet.tsx delays suggestions on large ledgers. HistoryView.tsx reuses chronological order. The app still reads all history in the background, filters in memory and grows the list as you scroll. Do not claim constant startup, full virtualization or guaranteed sub-50 ms INP.
- HF-04 and HF-05. lib/excel.ts reads the indexed report period and earlier daily summaries, pages backup rows into Blob parts, checks size and excludes PIN fields. Export still materializes the selected period. No streaming download or cancellation. Reject ambiguous numeric dates and invalid times, show a preview before importing. scripts/verify-reports.ts covers duplicates, dates, time, reports and backups.
- HF-06 and HF-07. Udhaar is explicitly a separate record. It never moves account cash. lib/repay.ts checks current rows inside the write transaction and undoes only the matching payment ID, including voice. scripts/test-repayments.ts covers stale updates and undo. No automatic loan-to-account posting.
- HF-08 remains open. Extreme cumulative totals can exceed safe paise precision in JavaScript Number. No observed loss on the user's ledger. Avoid silently changing historical values. An exact storage migration must cover opening balances, summaries, exports and backup compatibility together.
- HF-09 to HF-11. EmptyState, MoreView, AddSheet, ScanPage and HeroCard simplify prompts, labels, monthly net, receipt input and review. Subscriptions are planning records. There is no combined upcoming payments screen.
- HF-12. public/sw.js retries atomic precaching once and never navigates legacy tabs. scripts/postbuild-sw.mjs hashes the worker too. A localhost test with one failed asset, two tabs and an offline reload preserved the second tab's draft.

### Muse checks
- P0 and 22. lib/voice/parse.ts resolves explicit English loan phrases. Existing phone and reference cleanup retained. scripts/voice/run-tests.ts exercises both directions, phone and chai. A mobile browser test saved the Ahmed example into debts with zero expense rows.
- 1 to 4. StatsView shows elapsed days and uses the previous period through the equivalent day. One category shows its share directly. MoreView has one fewer budget shortcut and clearer labels. LangSwitch and EmptyState expose all languages.
- 5 to 9. AddSheet.tsx:145 already defaults to Expense for new manual entries. AccountViews, CategoryViews, HistoryView and BudgetsPage improve new account, search, wrapping, filter return and Cancel. Existing subcategories remain available. No automatic merging of user categories.
- 10. VoicePanel.tsx:259,336,997 and 1131 already require opt-in, with a five-second cancel window. lib/auto-add.ts:31 requires explicit recurring opt-in.
- 11 to 16. CommitteePage distinguishes ticks from paid entries, BillsPage records a payment, UdhaarPage explains separation, AccountsPage offers balance correction, SettingsPage confirms relabeling, ScanPage suggests income on credited/received. SMS date defaults to today and requires review.
- 17 to 21. HomeView and HeroCard identify old months, MoreView resets tips, PinLockScreen localizes reset and restore. Reset remains scoped to one book. See components/more/backup-text.ts and lib/i18n/strings/more.ts.
- 23 to 25. BudgetsPage.tsx:49–60 already rolls child costs into parents. scripts/verify-budgets.ts checks this. lib/excel.ts:443,557 counts duplicates by multiplicity and :625 excludes PIN fields. BackupPage.tsx:90 displays the privacy warning.

Tests use synthetic data only. Run npm run test:finance and npm run test:voice plus npx tsx scripts/test-repayments.ts, npx tsx scripts/verify-budgets.ts and npx tsx scripts/verify-reports.ts. Mobile viewport tests in desktop Chrome are not installed Android device tests.

### Fast saves and Add
- lib/summaries.ts atomically writes ledger:revision in the v6 summaries store. It has zero money fields. Keep all ledger writes on the Dexie middleware path. Never include this internal record in reports.
- lib/ledger-reader.ts patches a copy of the last ID-ordered array only for the very next revision with at most 64 known keys. A gap, rebuild, clear or larger write falls back to paged reads. Initial full history and derived views still cost work proportional to ledger size.
- scripts/verify-consistency.ts compares the reader with a full scan after each fixture. Check a live save without reloading as well.
- The shell warms the Add module. Preserve the date and amount prompts, hold-to-speak, and the duplicate check when changing the entry path.

---

## 21-Dec-2026 • v6 performance and data safety

Baseline tag pre-perf-v6 points to 4f4224b. This is a source reference. A v5 build cannot safely roll back a v6 browser database. Preserve browser storage and ship a forward-compatible fix if needed.

- lib/summaries.ts intercepts Dexie transaction writes through DBCore. Keep account movements exclusive of the account opening balance. Include daily and monthly income and expense, excluding transfers. Rebuild from original transactions through db.rebuildSummaries(). Raw IndexedDB writes bypass this boundary. Never seed a user database.
- npm run test:finance checks independent full-table totals using fake-indexeddb. It is a Pages build gate. Also run npm run test:finance -- --50k to exercise migration. Run tsc, ESLint, test:voice and build as usual.
- lib/use-app-data.ts loads small tables, a 30-row current month preview and matching summary rows before reading the full ledger in chunks. This is progressive loading. Reports and History still need the full collection. The preview is not a complete cashbook. Manual Add can verify recent duplicates using createdAt before history is ready.
- Backup v4 identifies its cashbook and excludes PIN fields. A user must confirm saving a safety file before reset or restore. A download click cannot prove the file was saved. Keep a copy outside browser storage. PIN protects the screen only. Current JSON limit 256 MiB and sheet import limits 12 MiB / 50k rows.
- Exercise scripts/load-test.cjs only on isolated localhost. HF_STRESS=1 runs 4x throttling after fixture generation. HF_LIGHT_RECEIPTS=1 uses one photo per 200 transactions instead of 20. Home timing measures first matching row. fullLedgerMs is sampled after trying Add and closing it, an upper bound. Do not compare either directly with field INP.
- Follow-up work includes full on-demand ledger queries, bounded long-list rendering, receipt Blob migration, streaming large backups and remaining audit items. Re-test on Android before making refresh-rate claims.

## 1. What the app is

- HisabFlow is a personal money tracker for Pakistan, built as a PWA: it installs from the browser and works offline.
- Live app: https://mabdullah007.github.io/hisab-flow/
- Repo: https://github.com/MAbdullah007/hisab-flow
- Main goal: add expenses and income very fast, by tapping or by **voice**, in Roman Urdu, English, Urdu or Hindi.
- Users are everyday Pakistanis (Karachi tone), so use casual words like "Likh do", not formal ones like "Hisaab mein likhein".
- All data stays on the phone (IndexedDB). There is no server and no login.

## 2. Tech stack

| Part | What |
|---|---|
| Framework | Next.js 16.5 (static export, `basePath: /hisab-flow`), React 19 |
| Styling | Tailwind 4, lucide-react icons |
| Database | Dexie 4 (IndexedDB), DB name `MoneyTrackerPWADB`, schema **version 5** |
| Offline | `public/sw.js`, with the precache list written at build time by `scripts/postbuild-sw.mjs` |
| Excel | SheetJS (`xlsx`), loaded only when exporting or importing |
| Deploy | GitHub Actions → GitHub Pages, on every push to `main` |

## 3. Folder map

```
components/
  add/        Add sheet (3-step: Amount → Category → Details), Keypad, CategoryViews
  home/       HeroCard (Income/Expense/Balance), TxRow (swipe rows), smart cards
  history/    HistoryView, DayList, BulkBar, Pickers (grouped category filter)
  stats/      Charts + category drill-down
  more/       Budgets, Accounts, Udhaar, Bills, Committee, Backup & Excel page
  settings/   SettingsPage, CategoriesSheet
  voice/      VoicePanel (listen → confirm cards), engine
  shell/      App shell, bottom nav, LangSwitch
  ui/         Sheet (bottom sheet), shared bits
lib/
  db.ts                Dexie schema + migrations (v4 adds sub-categories)
  categories.ts        displayName, categoryLabel ("Food › Lunch"), rootOf, childrenOf, rootsOf
  default-categories.ts 121 built-in categories with sub-categories
  excel.ts             Export (Excel/CSV/PDF with period + running balance), Import
  i18n/                3 app languages: en (default), roman, ur (RTL). Strings in lib/i18n/strings/*.ts
  ui/                  back-stack (phone back button), boot snapshot, swipe, sw-register (auto update)
  voice/               The voice parser (see section 6)
scripts/voice/         Voice test suites (1,010+ sentences) + fuzz test
docs/                  v7-spec.md, progress.md, this file
```

## 4. Features (current, live)

**Opening**
- The app opens straight to Home in English, with no language or PIN screen. A PIN is optional.
- The 🌐 globe at the top switches the app language between English, Roman Urdu and Urdu (right-to-left).
- Open is near-instant: CSS is inlined and a boot snapshot of Home is painted first.
- Updates apply on their own the next time the app is opened, with no "Update" tap.

**Home**
- Income / Expense / Balance boxes. When the numbers are big they switch to full-width rows.
- Swipe a row **left** to show Edit and Delete. Swipe **right** to show "Again today". Both ask before acting.
- Hold a row to select many entries.

**Add (the + button), in 3 steps**
1. **Amount:** big amount, Today and Cash chips, a "Category: Select" row, then "Speak instead" and the keypad. The main key reads **Next ›**.
2. **Category:** grid of parent categories with sub-category chips. The keypad is hidden. Hold a category to save at once.
3. **Details:** the **Note** box is visible by default and is saved as the entry's description. A big Add button sits at the bottom.
   - Only one keyboard is ever on screen: when the Note is focused, our keypad hides.
   - Edit mode opens on step 3. The phone's back button goes 3 → 2 → 1 → close.
- The Expense / Income / More tabs: More holds Transfer and Udhaar (money lent or borrowed).

**Categories**
- 121 built-in categories with sub-categories (e.g. Food → Breakfast, Lunch, Restaurant), translated into 3 languages.
- Users can add, hide or remove categories with ⊕/⊖ in Settings → Categories.

**History**
- The search bar sits at the bottom (thumb-friendly). Filter by category: picking a parent includes its sub-categories.
- Bulk select can move entries to another category, account or date, or delete them.

**Charts**
- Spending by category, with drill-down from a parent category into its sub-categories.

**More**
- Budgets, Accounts, Udhaar khata, Bills, Committee, Regular payments.

**Backup & Excel**
- JSON backup and restore.
- Excel, CSV and PDF/Print export, each with a period picker (All, 3 days, 4 days, 1 month, 1 year, Custom) and Cash In / Cash Out / running Balance columns.
- When a period is chosen, the balance starts from the opening balance of the entries before it.
- Import from Excel or CSV, optionally limited to a period, with duplicate entries skipped.

## 5. Who did what

### Claude (Claude Code)
- **v7 rebuild:** new shell, Home, History with bulk actions, Add sheet, Stats, More hub, Settings, Help, offline service worker, safer deletes with undo, stronger PIN.
- **Voice engine (`lib/voice/**`):**
  - Roman Urdu, English, Urdu-script and Hindi (Devanagari) parsing.
  - Any word order, Pakistani numbers (hazar, lakh, "dedh sau"), and dates (kal, parson, "3 din pehle").
  - Quantity: "do chai 50 50 ki" → 2× Chai, Rs 100.
  - Places dictionary (Do Darya, Kolachi, petrol pumps, labs such as Dow Lab and Chughtai, tests such as lipid profile and creatinine), with extra words going to the note.
  - Price words ("kimat", "rate") never end up in titles. Uses open MIT stopword lists.
  - Commands: create, remove, rename or hide a category, and move entries between categories.
  - iPhone: the mic starts inside the tap, with a keyboard-mic fallback. Android: keeps listening through pauses.
- Sub-categories (DB v4 migration that keeps old user data).
- 3 languages; English is the default.
- Phone back button handling; swipe actions that ask first.
- Thumb-friendly layout and instant open.
- 3-step Add sheet; auto-apply updates.
- Review of Antigravity's work:
  - The PDF now opens inside the tap, so iPhone doesn't block it.
  - The period balance now includes the opening balance.
  - Sub-categories export as "Food › Lunch" and import back to the right category.
  - Hindi titles fixed.
  - New labels translated.

### Antigravity
- PDF/Print "cash book" report, period export (Excel/CSV/PDF), period import.
- Voice language toggle (EN / اردو / हिन्दी) right on the voice screen; a parser rule for "750 uske".
- History category filter grouped by parent, with +/− collapse and a clear-search ✕ button.
- An Add sheet patch (sticky amount, hide keypad on text focus). This was later **replaced** by Claude's 3-step Add sheet, which solves the same problems.

### ChatGPT
- Home keeps exact monthly amounts side by side. Tap totals to expand. Month summaries share a revision-scoped cache. History pages long days and defers search. Report export formatting updated for CSV, XLSX and PDF/print.
- Home search opens full History and Cashbook. Budgets replaces History in the bottom bar. More includes Planning and Receipt & SMS. Settings includes personal display, local cashbooks and recovery.
- DB v5 adds a 30-day trash store. Each extra book uses its own IndexedDB name, snapshot, voice keywords and draft. Back up each individually. No server sync or analytics.
- Home month opens Calendar. Entry order is under Settings. History search has a Filters sheet. Cashbook shows balance after each entry. Receipt & SMS and Planning have guided layouts. See docs/performance-audit.md.
- Category favourites, recent prices, calculator, entry order, session drafts, voice keywords, duplicates, save-and-continue, tag reports and no-spend days.

- Full-screen manual entry with optional early note, date picker, category-first recovery, and optional subcategories in Details. Voice drafts missing an amount open the keypad.
- Home calendar with daily totals, History links and dated entry. Compact summary and faster recent-row selection. Category order via drag or position controls.
- Offline synthetic load harness in scripts/load-test.cjs. No database version change.

## 6. Voice parser — how it works

`lib/voice/`, in order:
1. `normalize.ts`: lowercase; convert Urdu and Devanagari script to Roman; unify spelling variants.
2. `numbers.ts`: parse amounts and quantities.
3. `dates.ts`: parse dates.
4. `lexicon.ts` / `match.ts`: map words to a category (plus `learn.ts`, which remembers the user's past choices).
5. `stoplists.ts`: filler words that must never become titles.
6. `parse.ts`: split the sentence into entries and pick each entry's type (expense, income, debt, settle, delete, edit, question, category command).
7. `execute.ts`: save to the DB.
8. `speech.ts`: the browser SpeechRecognition wrapper (iOS and Android quirks).

**Rule:** after ANY change in `lib/voice/`, run `npm run test:voice`. Every case must pass (currently 461 main + 549 other cases + a 40,000-sentence fuzz). Add a test case for every bug you fix (`scripts/voice/cases.ts` or the matching `*-cases.ts`).

## 7. Must-follow rules for every AI helper

1. **Pull first:** `git pull origin main` before you start. Several AIs push to the same `main`.
2. **One AI at a time** on the same files. If two AIs edit the same file at the same time, their changes will conflict.
3. **Before every push, run all of these:**
   ```
   npx tsc --noEmit
   npx eslint .
   npm run test:voice
   npm run build
   ```
4. **No hard-coded English in the UI.** Every label goes in `lib/i18n/strings/*.ts` in all 3 languages (en, roman, ur). Use `t('area.key')`.
5. **Never break old user data.** DB changes need a new Dexie version with a migration in `lib/db.ts`. Never delete or rename stored fields.
6. **Mobile first:** test at 360×640 and 390×844. The thumb zone is the bottom of the screen. Only one keyboard on screen at a time. Nothing important may hide behind the keyboard.
7. **iPhone Safari rules:**
   - The mic, `window.open` and similar calls must happen directly inside the tap, before any `await`.
   - There is no install prompt: users add the app with Share → Add to Home Screen.
8. **Ask before deleting.** Every destructive action asks first or offers Undo.
9. **Tone:** casual Karachi Roman Urdu ("Likh do", "Hata do"), never formal.
10. **Commits:** prefix your commits with your name, e.g. `[ChatGPT] ...`, so it is clear who changed what.
11. **Deploy:** pushing to `main` deploys automatically. Check the GitHub Actions run is green.

## 8. Run locally

```
npm install
npm run dev          # http://localhost:3000/hisab-flow
npm run build        # static export to out/
npm run serve:out    # serve the built app at http://localhost:4173/hisab-flow/
```

## 9. Known weak spots / ideas for next work

- "biryani ka rate 350 tha do plate li" gives Rs 350. Should it be 700 (2 × 350)? The sentence is ambiguous.
- "do chai 50 ki" is read as a total of Rs 50.
- "Biryani hata do" without the word "category" is treated as deleting an entry. The app asks first.
- A brand name that isn't in the dictionary goes to Other Expense.
- Not yet tested on a real device:
  - iPhone voice.
  - The keyboard together with the 3-step Add sheet.
  - The PDF on iPhone.
- The "Added … Undo" toast can sit over the Note box for a few seconds.
- In dark mode the splash screen is light.
