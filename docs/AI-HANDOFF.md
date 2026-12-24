# HisabFlow — Handoff for any AI helper (Claude, Antigravity, ChatGPT)

Read this whole file before you change anything.
Owner: Abdullah. Last updated: 2026-12-24.

## 24-Dec-2026 · Claude: safety, photo entry, CI

- 26-Dec: Excel export now uses ExcelJS (lazy, only on export): sheets Summary / All entries / By month / By category / Wallets & banks + hidden Lists. Green header, frozen top row, coloured Type and Category, dropdowns for Type / Category / Wallet. Import reads "All entries" (new) or "Transactions" (old files); new headings Money in / Money out / Item / Note / To wallet added to pickField. e2e: export then import = 0 new / 1 skipped. SheetJS stays for import and CSV.
- 26-Dec: PDF report headings are plain words in the app language (lib/report-text.ts), real date range, RTL for Urdu.
