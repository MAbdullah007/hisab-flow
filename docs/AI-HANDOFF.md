# HisabFlow — Handoff for any AI helper (Claude, Antigravity, ChatGPT)

Read this whole file before you change anything.
Owner: Abdullah. Last updated: 2026-12-24.

## 24-Dec-2026 · Claude: safety, photo entry, CI

- 25-Dec: voice entries no longer save the whole sentence as the note (lib/voice/execute.ts).
- 25-Dec: receipts: lib/receipt-parse.ts picks the labelled final Total (not Subtotal, not balance), drops the total misread without its dot, knows ~50 Pakistani shops/apps (Pandamart, Foodpanda, Careem, K-Electric...) for note + category. One receipt = one entry; an optional checkbox puts the item list in the note. Tests: scripts/test-receipt-parse.ts.
- 25-Dec: calendar: tap a day opens a day page (icons, totals, back arrow); desktop shows grid + day side by side. size="screen" sheets are now true full screen on phones (no rounded top, no handle).
