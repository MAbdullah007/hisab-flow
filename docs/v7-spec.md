# HisabFlow v7 — Product & Design Spec (source of truth for Wave 2 UI agents)

Users: Pakistani individuals and families, mostly on mid-range Android phones, one-handed, often with weak
internet. They think in Roman Urdu + English. They want: write a kharcha in 2 taps or one sentence, know
"aaj kitna gaya / kitna bacha", never lose data, no ads, no login.

Principles
1. Instant: first paint from the localStorage snapshot (core agent), no artificial splash, no layout jump.
2. Two taps to log: amount → category = saved. Voice = one sentence → confirm card → saved.
3. Show only what applies now (progressive disclosure). Empty or irrelevant cards never render.
4. No "Are you sure?" for reversible actions: do it, show a 5 s Undo toast (components/ui from core agent).
   Confirm only for destructive, non-undoable actions (restore, reset, delete account with entries).
5. Roman Urdu microcopy, short and friendly ("Aaj Rs 850 tak kharch kar sakte hain"). English labels for
   standard UI words (Save, Cancel, Settings) are fine. Never Devanagari.
6. Works fully offline. Nothing in v7 needs a server.

## Design system
- Font: system stack (core agent). Numbers: `font-variant-numeric: tabular-nums`.
- Money format: lib/format.ts (lead). Pakistani grouping 1,50,000 by default; compact "1.5 lakh", "2.3 crore"
  for big hero numbers on small screens; setting to switch to international 150,000.
- Colour: brand emerald (#10b981 / #059669), neutral slate surfaces. Expense amounts are NEUTRAL (slate-900),
  income green, red ONLY for over-budget, overdue, negative balance. Category colours only in icons/charts.
- Light theme default background #f8fafc, cards white, radius 20-24 px, 1 px slate-200 border, no heavy shadows.
  Dark theme: slate-950 background, slate-900 cards.
- Text: min 13 px for secondary text, contrast >= 4.5:1 (current grey labels are too faint). Hero amount 32-40 px.
- Touch targets >= 44 px. Primary actions in the bottom 40 % of the screen.
- Motion: 150-200 ms, transform/opacity only. Respect prefers-reduced-motion. Haptics via navigator.vibrate
  (10 ms on key press, [15,40,15] on save) guarded by feature check + a setting.
- Icons: lucide-react via lib/icons.tsx DynamicIcon. Every icon-only button has aria-label.
- Bottom sheets (not centred modals) for Add, edit, pickers. Sheet must stay above the keyboard
  (use visualViewport) and never leave a dark band.

## Navigation (bottom nav, 5 slots)
Home · History · [centre FAB] · Stats · More
- FAB tap = Add sheet. FAB long-press (>= 350 ms) = start voice immediately (hold-to-talk, release to stop),
  plus a visible small mic badge on the FAB so people discover it. Separate mic chip on Home hero too.
- Desktop (md+): same tabs in the top bar, Add + Voice buttons on the right, content max-w-3xl.
- URL params: ?action=add opens Add, ?action=voice starts voice (manifest shortcuts, core agent).

## HOME (top → bottom)
1. Thin header: month switcher (‹ Dec 2026 ›, tap = month/year sheet), search icon, eye (hide amounts).
   No logo bar, no row of 5 tiny icons.
2. Hero card: "Aaj Rs 1,250" big; below "Is mahine Rs 38,400 kharch · Rs 1,50,000 aamdani".
   Safe-to-spend line only when a monthly budget exists: (budget − spent) / days left → "Aaj Rs 850 tak".
   Mic chip: "🎤 Bol kar likhein".
3. Smart cards — at most 2, horizontally swipeable, ordered by urgency, each dismissible for today:
   - Bill due (due in <= 5 days, red when overdue) → "Mark paid" logs the expense.
   - Open udhaar (only if any open) → "Lena Rs 7,000 · Dena Rs 2,000", tap → Udhaar khata.
   - Committee due (only if a committee exists and payment due this month).
   - Salary-day plan (on the day an income >= 50 % of last month income is logged, or the 1st).
   - Backup due (>= 50 new entries or 14 days since last backup) → share JSON via Web Share / download.
   - Month summary (last day of month and the 1st) → shareable image card.
4. Quick-repeat chips (top 6 by frequency × recency in last 60 days; only when >= 5 entries exist):
   "Chai 50", "Rickshaw 200". Tap = saves instantly with today's date + Undo toast. Long-press = open Add prefilled.
5. Recent list: Today, Yesterday groups with sticky day headers and day subtotal, then "Sab dekho →" (History).
   Row: category icon, title, category · account (small), amount right-aligned. Swipe left delete (undo),
   swipe right duplicate to today. Tap = edit sheet.
6. Budget mini-rings row (only if budgets exist), top 3 by % used.
Empty state (no entries): big friendly card "Pehla kharcha likhein — bolo 'chai 50' ya + dabayein", with
3 example chips that fill the voice box.

## ADD SHEET (bottom sheet, one hand)
Order top → bottom:
1. Segmented: Kharcha | Aamdani | Transfer | Udhaar. Default Kharcha (or last used type within 10 min).
2. Big amount display with live calculator expression ("200+150 = 350"), lakh formatting.
3. Pills: 📅 Aaj (tap cycles Aaj → Kal → pick date), 💳 Cash (account picker), 📝 Note, 📷 Receipt.
   Defaults remembered from the last entry.
4. Quick-repeat chips (same as Home, filtered by type).
5. Category grid 4 × 2: top 8 categories by usage for this type, then "Aur…" (all, searchable) and "+ Nayi".
   Tapping a category when amount > 0 SAVES immediately (2 taps total). If amount is 0, it selects and the
   keypad ✓ saves.
6. Always-visible custom keypad (NO system keyboard for the amount): 7 8 9 ⌫ / 4 5 6 + / 1 2 3 − / 000 0 . ✓,
   plus a mic key. The note field uses the system keyboard only when the user taps the Note pill.
Transfer: From and To shown as two account cards with balances, tap to swap. Udhaar: person name with
suggestions from existing people, Diya/Liya toggle.
Price memory: if the same title was logged before with a different amount, show "Pichli dafa Rs 2,700 (+11 %)".
Edit mode: same sheet, plus Delete (undo toast) and Duplicate.

## VOICE (lib/voice from the voice agent)
- Hold FAB or tap mic → listening sheet: live transcript, waveform/pulse, "Bolte rahein…", auto-stop on silence.
- If speech is unsupported/blocked (Brave, iOS in some modes, permission denied): same sheet turns into a
  text box "Yahan likh dein: chai 50, petrol 3000" — identical parsing. Never a dead end.
- Result → Confirm card listing each parsed intent. For add: one row per entry with chips
  [Rs 50] [Tea & Snacks] [Aaj] [Cash] — each chip tappable to change; low-confidence chips highlighted amber.
  New category: "Nayi category 'Biryani' banayein?" with toggle (default on).
  Delete/edit: show the target entry before/after. Questions: show the answer text, no save.
- Save → applyVoicePlan → toast "2 entries add ho gayi" with Undo. Auto-save countdown 3 s only when ALL
  chips are high confidence and the intent is add; any tap cancels the countdown.
- Example chips on first use: "chai 50", "kal petrol 3000", "Ahmed ko 5000 udhaar diye", "is mahine kitna kharcha hua?".

## HISTORY
Search bar (title, note, category, amount; supports "petrol >2000"), filter chips (type, category, account,
date range), month list with sticky day headers + subtotals, calendar toggle: month calendar heatmap
(cell shade by spend, red dot over daily budget), tap day → that day's list.

## STATS
Kharcha | Aamdani toggle; Week | Month | Year | Custom; donut (top 7 + "Others") + ranked list with bars;
trend bars by day/month; month-vs-last-month delta; financial year option (July–June).

## MORE (hub, grid of tiles, each tile shows a live number)
- Budgets: overall + per category rings, "+ Limit", rollover toggle.
- Accounts: net worth card, accounts with balances, add/edit, adjust balance.
- Udhaar khata: people list (Lena/Dena totals), person screen styled like a chat ledger (diya left, wapas right,
  running balance), "Yaad dilao" → wa.me link with a Roman Urdu message, settle partially/fully.
- Bills (new): bill list with company (LESCO, K-Electric, SNGPL, SSGC, PTCL, internet, water, school fee,
  custom), usual amount, due day; status this month (paid/due/overdue); Mark paid logs the expense.
- Committee / BC (new): name, monthly amount, members count, start month, my payout month, paid ticks per month.
- Regular payments (existing recurring): user picks the day; auto-create on/after that day once per month
  (on app open), with a toast "Bijli bill Rs 4,500 add ho gaya — Undo".
- Export / Backup / Restore (existing, keep), Settings, Guide.

## SETTINGS
Profile name, currency, number format (Pakistani/International), theme, text size, haptics on/off,
PIN (core agent flow), backup reminders on/off, voice language (English-India default / Urdu),
"Reset app". Short "About / Privacy: data sirf aap ke phone mein hai".

## Data additions (Dexie version 3 — UI-C agent owns lib/db.ts additions after core agent finishes)
- bills: ++id, name, company, amount, dueDay, categoryId, accountId, active, lastPaidMonth
- committees: ++id, name, monthlyAmount, members, startMonth (YYYY-MM), myPayoutMonth, paidMonths: string[]
- settings: numberFormat 'pk'|'intl', haptics boolean, lastBackupAt number, voiceLang, dismissedCards {id: date}
- recurring: autoAdd boolean (default true for new rules)

## Out of scope for v7 (v7.1 later)
Share-target from JazzCash/Easypaisa SMS, ration list, zakat calculator/Ramadan mode, event budgets, eidi,
petrol log, family split, Urdu-script UI, financial-year reports beyond the Stats option.

---------------------------------------------------------------------------------------------------
## ADDED REQUIREMENTS (owner, round 2) — all Wave 2 agents must follow

### A. Three languages: English · Roman Urdu · اردو
- Framework: lib/i18n/index.ts (`useT()`, `t('area.key', {vars})`, `setLang`, `LANGS`). Default 'roman'.
- EVERY user-visible string goes through t(). No hard-coded UI text in components.
- Each agent owns one strings file: UI-A → lib/i18n/strings/add.ts, UI-B → home.ts, UI-C → more.ts.
  Shared words (Save, Cancel, nav labels…) are in common.ts (lead owns; read-only for agents).
  Fill all three languages for every key. Urdu script must be proper Urdu (not Hindi), short and natural.
- اردو is RTL: <html dir="rtl"> is set by setLang. Use logical CSS (ps-/pe-/ms-/me-/start-/end-, text-start)
  instead of left/right so layouts mirror correctly. Numbers and amounts stay LTR digits (wrap with dir="ltr"
  or `unicode-bidi: isolate`). Icons with direction (arrows, chevrons) flip in RTL.
- Language switch: in Settings, AND in first-run onboarding (3 big buttons), AND a quick switch in More.

### B. Copywriting (write like a friendly Pakistani copywriter, not a developer)
- Main save button: ✓ "Likh do" (roman) / ✓ "Add" (en) / ✓ "لکھ دو" (ur) — common.saveEntry. Always with the ✓ icon.
  Write the way people in Karachi/Lahore actually talk (casual "likh do / daal do"), never formal
  ("Hisaab mein likhein", "Mehfooz karein"). After save, toast "Likh diya ✓" with "Wapas" (undo).
  Bulk: "Sab likh do (5)". Never "Save Entry", "Submit", "Record", "Transaction".
- TONE: casual, friendly, the way people in Karachi/Lahore talk to a friend. Use "-o" verb forms
  (likh do, hatao, badlo, dekho, dhoondo, rehne do), not formal "-ein/-iye" (likhein, hatayein, kijiye).
  Short: 1-3 words on buttons. Mix English where people naturally do ("Add", "Backup", "PIN", "Budget").
- Use people words: Kharcha/Aamdani/Udhaar (not Expense/Income/Debt) in roman+ur; in en use Spent/Earned/Udhaar.
- Empty states invite action ("Pehla kharcha likhein — bas bolein 'chai 50'"); errors tell what to do
  ("Mic ki ijazat dein: browser settings → Microphone"); never blame the user; no jargon (JSON, IndexedDB, PWA)
  except inside Backup/Export where file types are needed.
- Numbers in copy use lib/format.ts.

### C. Guides & tips (fast, in-context, skippable — not a long manual)
- First run (UI-C): 3-screen onboarding max (language → "bol kar ya 2 tap mein likhein" demo → optional PIN),
  each skippable, "Shuru karein" ends it. Total < 20 seconds.
- Contextual tips (UI-B provides a tiny reusable `<Tip id="..." />` component in components/ui/Tip.tsx and the
  `useTip(id)` hook storing "seen" in localStorage): a one-line bubble with an arrow pointing at the feature,
  shown ONCE the first time the user reaches that feature (e.g. long-press FAB for voice, swipe on a row,
  quick-repeat chips, bulk select, smart cards). Max one tip per screen visit. Dismiss on tap anywhere.
- Each More-hub tile and each Settings item has a one-line subtitle explaining what it does.
- Help screen (replaces the long GuideModal): searchable list of short "How do I…?" cards with a mini
  illustration or animated demo (CSS only), grouped: Likhna, Voice, Udhaar, Bills/Committee, Backup, PIN,
  Doston ko share. "Doston ko share" uses Web Share API with copy-link fallback and a QR code (generated
  locally, tiny inline lib or canvas code — no network).
- PIN setup guide: explains in one line that data is only on this phone and a forgotten PIN means reset,
  suggests taking a backup first.

### D. Bulk add & bulk remove (complete efficiency)
- Bulk ADD (UI-A): in the Add sheet a "Kai cheezein ek saath" mode: a multi-line text box
  ("chai 50\nsamosa 80\nkal petrol 3000") or one long sentence/voice; parsed by lib/voice parseVoice (one
  DraftEntry per line/segment) → editable table (amount, title, category, date, account per row, remove row,
  set category for all selected) → one tap "Sab hisaab mein likhein (5)". Saved in ONE Dexie transaction via
  applyVoicePlan; single Undo restores everything. Also paste-detection: pasting multiple lines into the note
  or voice box offers bulk mode.
- Bulk REMOVE/EDIT (UI-B): in History and Home lists, long-press a row → selection mode (checkboxes, header
  shows "3 selected", Select all in this day / this filter). Actions: Delete, Change category, Change account,
  Change date, Duplicate. One Dexie transaction (bulkDelete/bulkPut), one Undo toast restoring everything.
  Must stay smooth with 5,000+ rows (no per-row awaits, no re-render storms; virtualise long lists or render
  in chunks).

### E. Modern UI, nothing outdated
- lucide-react icons only (current names; no emoji as icons except in copy), consistent 1.75 stroke, 20-24 px.
- Bottom sheets with drag handle and swipe-down to close; no browser alert()/confirm()/prompt() anywhere.
- Skeletons only where the snapshot has no data; otherwise render real numbers instantly.
- Subtle motion; no spinners for local DB actions (they are instant).
- Native-like details: safe-area insets (env(safe-area-inset-*)), overscroll-behavior: contain on sheets,
  :active press states, focus-visible rings, 44 px targets, inputmode="decimal" where the system keyboard is used.

### F. Never break, on any browser or OS
- Support: Chrome/Edge/Samsung Internet/Firefox/Opera/Brave on Android 8+, Safari on iOS 15+, desktop Chrome/
  Safari/Firefox/Edge. Feature-detect everything (SpeechRecognition, navigator.vibrate, Web Share, clipboard,
  storage.persist, visualViewport, structuredClone, Intl) and fall back gracefully; never assume an API exists.
- No unhandled promise rejections: every async handler try/catch → toast. Add a React error boundary per tab
  that shows "Kuch ghalat ho gaya — dobara kholein" + a reload button, and keeps other tabs working.
- If IndexedDB is unavailable (some private modes), show a clear banner and run in memory instead of crashing.
- Don't hold the mic after use (always stop tracks/recognition on close, tab hide, and unmount).
- Nothing the app does can affect other apps: no background tasks beyond the service worker, no notifications
  permission prompts without a user tap.
- Test at 320 px wide, 375, 414, tablet, desktop; with font size Large; in dark mode; in اردو RTL.

### G. Charts (UI-C) — read the `dataviz` skill (Skill tool) before writing chart code if available
- Keep charts SVG, hand-written, no chart library (bundle size). Donut: top 6 + "Others", centre shows total,
  tap a slice/legend row to filter the list below. Trend: bar chart of daily spend for the month with the
  daily-budget line; month view = 12 bars for the year. Compare: this month vs last month per category
  (diverging bars). Accessible: each chart has a text summary sentence and a table toggle.
- Only show a chart when it has >= 3 data points; otherwise show a friendly empty state.

---------------------------------------------------------------------------------------------------
## WAVE 2 FILE OWNERSHIP + COMPONENT CONTRACTS (lead-defined, binding)

Shared, already built (read, reuse, do not rewrite; small additive fixes OK if you say so in your report):
- components/ui/Sheet.tsx (bottom sheet), components/ui/ConfirmSheet.tsx, components/ui/Toaster.tsx
- lib/ui/toast.ts (toast, showUndo, toastError, safeWrite, tryWrite), lib/ui/confirm.ts (confirmSheet, chooseSheet)
- lib/ui/delete-actions.ts, lib/ui/snapshot.ts, lib/ui/sw-register.ts, lib/pin.ts
- lib/date.ts, lib/format.ts, lib/i18n (useT, setLang), lib/app-data.ts (AppData), lib/db.ts (v3: bills, committees)
- lib/voice/** (voice agent: parseVoice(transcript, ctx) -> VoicePlan, applyVoicePlan(plan) -> {summary, undo},
  speech wrapper in lib/voice/speech.ts; contract in lib/voice/types.ts). If lib/voice is still being finished
  when you start, code against lib/voice/types.ts and the names above; do NOT edit lib/voice.

UI-A — Add & Voice & Bulk add. Owns: components/add/**, components/voice/**, lib/i18n/strings/add.ts,
  lib/ui/haptics.ts, lib/smart-suggest.ts (remove dead voice code there, keep getTitleSuggestions,
  computeAIInsights, compressReceiptImage, formatReadableDate; fix its UTC dates). Deletes
  components/AddTransactionModal.tsx when its replacement is wired.
  Exports:
    components/add/AddSheet.tsx   export function AddSheet(p: { open: boolean; onClose: () => void; data: AppData;
                                    editingTx?: Transaction | null; defaultDate?: string;
                                    defaultType?: TransactionType | 'udhaar'; startInBulk?: boolean })
    components/voice/VoiceSheet.tsx export function VoiceSheet(p: { open: boolean; onClose: () => void; data: AppData;
                                    autoStart?: boolean; initialText?: string })
    components/add/quick-repeat.ts export function getQuickRepeats(transactions: Transaction[], type?: TransactionType,
                                    limit = 6): { title; amount; categoryId?; accountId; type }[]
                                  export async function saveQuickRepeat(item, today: string): Promise<void> (+undo toast)

UI-B — App shell, Home, History, bulk select, tips, error boundaries. Owns: app/page.tsx, components/home/**,
  components/history/**, components/shell/**, components/ui/Tip.tsx, components/ui/ErrorBoundary.tsx,
  lib/use-app-data.ts, lib/i18n/strings/home.ts. Deletes components/RecordsView.tsx when replaced.
  Builds AppData in lib/use-app-data.ts (useLiveQuery + snapshot for first paint: data.ready=false until live).
  Renders: <AddSheet/>, <VoiceSheet/> (UI-A), <StatsView/>, <MoreView/>, <Onboarding/> (UI-C) with the props below.
  Handles ?action=add / ?action=voice, FAB tap/long-press, PIN lock screen gate (keep core agent behaviour),
  language dir, recurring/bills auto-add on open (call UI-C's runAutoAdd(data) once per open).

UI-C — Stats, More hub (Budgets, Accounts, Udhaar khata, Bills, Committee, Regular payments, Backup/Export),
  Settings, Help, Onboarding. Owns: components/stats/**, components/more/**, components/settings/**,
  components/help/**, components/onboarding/**, lib/i18n/strings/more.ts, lib/auto-add.ts.
  Deletes components/ChartsView.tsx, ReportsView.tsx, SettingsView.tsx, GuideModal.tsx when replaced.
  Exports:
    components/stats/StatsView.tsx       export function StatsView(p: { data: AppData; onEditTx: (tx: Transaction) => void })
    components/more/MoreView.tsx         export function MoreView(p: { data: AppData; initialPage?: MorePage })
                                         export type MorePage = 'hub'|'budgets'|'accounts'|'udhaar'|'bills'|'committee'
                                           |'regular'|'backup'|'settings'|'help'
    components/onboarding/Onboarding.tsx export function Onboarding(p: { open: boolean; onDone: () => void })
    lib/auto-add.ts                      export async function runAutoAdd(data: AppData): Promise<string[]> (summaries;
                                           shell shows one undo toast)
  Home smart cards (UI-B) link into More pages via a callback: page.tsx keeps `morePage` state and switches tab.

Everyone: every string via t(); casual tone (see Copywriting); no alert/confirm/prompt; lucide icons; logical
CSS for RTL; feature detection; try/catch + toast on every DB write; `npx tsc --noEmit` and
`npx eslint <your files>` clean; do NOT git commit/checkout/stash/reset (lead commits).
