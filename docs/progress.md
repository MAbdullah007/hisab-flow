# HisabFlow v7 — progress (lead keeps this current; read it to resume after an interruption)

Branch: v7-redesign (local clone: C:/Users/Dell/AppData/Local/Temp/claude/s/088271859313/scratchpad/hisab-flow)
Goal: finish the UI wave, integrate, verify, then push to main (GitHub Pages deploy = live). Owner approved going live.

## Done (committed)
- Contracts: lib/date.ts, lib/voice/types.ts, lib/format.ts, lib/i18n (3 languages), docs/v7-spec.md
- Core (7f231ed): speed (first-open JS 1.25 MB -> 790 KB), SW precache + update toast, undo/confirm, PIN, DB v2
- Shared (985c525): components/ui/Sheet.tsx, DB v3 bills/committees, lib/app-data.ts
- Voice engine (b62871e): 456/456 tests, blind test fixed

## In progress (uncommitted, agents resumed after the 6:20 AM limit reset)
- UI-A Add/Voice/Bulk: components/add, components/voice, lib/ui/haptics.ts, lib/smart-suggest.ts, strings/add.ts
- UI-B Shell/Home/History: app/page.tsx, components/{home,history,shell}, components/ui/{Tip,ErrorBoundary}.tsx,
  lib/use-app-data.ts, strings/home.ts
- UI-C Stats/More/Settings/Help/Onboarding: components/{stats,more,settings,help,onboarding}, lib/auto-add.ts, strings/more.ts

## Remaining after agents finish
1. tsc, eslint, npm run test:voice, npm run build, npm run size (first-open JS must stay ~800 KB or less)
2. Remove old components (AddTransactionModal, RecordsView, ChartsView, ReportsView, SettingsView, GuideModal) if unused
3. Browser check via npm run serve:out at 375x812: add in 2 taps, voice text fallback, bulk add, bulk delete + undo,
   language switch en/roman/ur (RTL), dark mode, Large font, offline reload, no console errors
4. Commit, merge v7-redesign into main, push origin main, watch the Pages workflow, open the live URL to confirm

## v7.1 (2026-12-19) — resume notes
Done + committed on v7-redesign: English default (eceb309), instant Home / globe lang / back-stack / translated toasts (9b5ea35), sub-categories 121 built-ins + v4 migration (9c69f50).
Uncommitted lead wiring: translated category labels in VoicePanel/BudgetRings/TxRow/smart-cards/HistoryView/BudgetsPage/delete-actions, history parent filter includes subs, voice ctx.lang.
Remaining steps: push v7-redesign:main, watch deploy, verify live, report, delete hourly cron. (All checks passed and committed.)
