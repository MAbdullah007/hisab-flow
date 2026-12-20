# HisabFlow ki speed aur mobile layout

| File | Wajah | Tabdeeli |
|---|---|---|
| components/shell/Fab.tsx, components/shell/externals.tsx | Pehle tap par Add ki file ka intezar | Home tayyar hone par aur button dabate hi Add load karna shuru hota hai. Hold se voice khulti hai. Charts aur More zarurat par load hote hain. |
| components/shell/AppShell.tsx, lib/i18n/index.ts | Sheet kholte waqt peechay wali screen dobara render ho sakti thi | Stable callbacks, translator aur memoized screens. Add ko React transition mein rakha hai. |
| components/ui/Sheet.tsx, app/globals.css | 200 ms slide aur drag ke har event par React ki update | Full screen foran khulti hai. Drag mein transform badalta hai. Scroll par blur kam kiya aur buttons par touch-action manipulation lagaya. |
| components/home/month-data.ts, HeroCard.tsx, BudgetRings.tsx, smart-cards.ts | Har card alag se entries ginta tha | Ek hi list aur mahine ke totals dobara istemal hote hain. List badle to purane totals istemal nahi hote. |
| components/history/HistoryView.tsx, DayList.tsx, components/home/TxRow.tsx | Search ke har harf par sorting aur ek din ki tamam rows ka render | Search ka kaam typing ke baad, pehle filter phir sort. Pehli 32 rows ke baad 48 ke groups. Delete ki tasdeeq par row chhupti hai aur failure par wapas aati hai. |
| components/history/useSelection.ts, BulkBar.tsx | Home par selection ke baghair bhi bulk tools ka code | Selection ki state alag aur tools zarurat par load. |
| components/add/AddSheet.tsx, CategoryViews.tsx, AccountViews.tsx, ui.tsx | Har digit par tiles aur keypad ka dohraya hua kaam | Memoized controls, stable handlers aur deferred category search. Amount ka state sheet mein hai. Save par foran feedback milta hai. Balance successful write ke baad badalta hai. |
| components/add/quick-repeat.ts, add-utils.ts | Suggestions ke liye baar baar sab entries parhna | Repeats aur recent prices ke liye cache. |
| components/home/CashCalendar.tsx, MonthSwitcher.tsx | Calendar ka alag shortcut aur do numbers ka matlab wazeh nahi tha | Mahine ko tap karein. Hara income aur laal kharcha hai. Din tap karne par poori raqam milti hai. |
| lib/excel.ts, components/more/backup-actions.ts | Ek hi waqt ki entries alag order mein aa sakti thin | Date, time, banne ka waqt aur ID se musalsal order. CSV, Excel aur PDF mein ek hi running balance. |

## Test ki hudood

Chrome mein mobile screen ki naqal ki gayi. Asli phone ki speed, 120 Hz aur users ka INP is test se sabit nahi hota. IndexedDB ki poori list ab bhi memory mein aati hai. Bohat bari cashbook ka pehla load aur bari reports banana ab bhi waqt le sakta hai.

## Local production build

1,000 entries ek din mein. Chrome 360 aur 390 px par 2.2 second ke scripted scroll mein 60 fps, p95 frame interval 16.9 ms, 33.4 ms se lamba koi frame nahi. Add click se amount wali pehli animation frame tak 30.2 aur 40.1 ms lage. Doosre clicks 64 ms tak gaye. Yeh do samples hain. Initial JS ka raw size 947,228 se 953,479 bytes hua.

Offline test mein alag browser profile aur dummy receipt images istemal huin. Yeh script click se control milne tak waqt naapti hai, INP nahi.

| Entries | Photos | Home ms | Add ms | History ms | Charts ms |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 50 | 143 | 106 | 395 | 77 |
| 10,000 | 500 | 390 | 63 | 369 | 67 |
| 50,000 | 2,500 | 1,916 | 81 | 375 | 66 |

Agli priority lib/use-app-data.ts mein pehle sirf Home ke liye zaroori entries parhna hai. Reports, search aur voice ke totals ko poori list ki zaroorat hai, is liye unhein alag test karna hoga.
