LEAD DELIVERY (2026-11-29): sw.js mc-v45 for Developer 3 item 3 (dispensing receipt) + harness fix
Upload sw.js together with medistock-dev3-item3-receipt.zip. It replaces mc-v44 (this version number is higher because Developer 4's import zip already took v44). Rules unchanged (v30).
Checked in the sandbox with all accepted zips applied (Stage D, item 1, item 1b + Stage E, Developer 4 3e import, item 3): node --test = 342 pass, 0 fail; browser checks receipt, browser, treatment, prn-correction, stage5-attendance, stageE-clinical, duplicate-warning, ranges-3e-demo pass (in-memory stand-ins, not real Firebase).
Refresh the app twice so mc-v45 replaces mc-v44.
