MediStock Cloud - Developer 3 (2026-11-29): item 3 (dispensing receipt) + the harness fix.
Apply on top of item 1 and item 1b/Stage E (both accepted). Rules stay at v30. No rules, schema, permission or stock-data change.
sw.js: bump mc-v43 -> mc-v44 (pc-dispense.js and pharmacy.html are cached pages).
Not touched: mc-core.js, sales.html, inventory.html, cash-position.html, pc-sched.js, sw.js, rules, treatment.html, encounter.html.

RECEIPT
  pc-dispense.js: PCD.receiptText(r), PCD.receiptNo(requestId) ("D-" + first 6 of requestId, the number the money rows carry), constants RECEIPT_KEEP, RECEIPT_UNCONFIRMED, RECEIPT_REFUSED, FREQ_MISSING.
  Layout (as the Sales receipt): business name, branch, address, phone / Receipt, Date, Dispensed by, Patient / lines: name, qty x price = line total, "Frequency: <PCS.describe(order)>" or "Frequency: not stated, ask the pharmacist", batches /
  prescription position / TOTAL, Paid, Balance, Payment method, Payment status / "Dispensing does not mean the medicine was given."
  Condition B: when state is pending the text carries "NOT YET CONFIRMED by the server" at the top AND the bottom; refused carries "NOT ACCEPTED by the server - do not rely on this receipt (reason)". The screen shows Sales' small mark "not synced yet" for a pending receipt.
  pharmacy.html: the result card and the History card use the same text. Buttons in this order: Share, Download text, Save PDF, Print (mc-share.js: mcShareText, mcSaveText, mcSavePdf, mcPrintText). Business name and phone are read once from businesses/<id>; a permission refusal is not retried.
  History reads dispense_bills/<requestId> for the money; if it cannot be read the receipt says "TOTAL: not priced on this receipt".
  The old "Dispensing record" text and the "Share / copy" button are replaced (not duplicated).
  NOT built here (item 4): a "not synced yet" mark in the History list, "not accepted by the server" rows. The fix1 queue is unchanged.
  One receipt per dispensing (the money row is per request). The text function supports several lines.

HARNESS FIX (as you found): tests/treatment-harness.html now answers a single-document listener (pc_reminder_settings) and has ?denysettings=1.

TEST CHANGES (all mine, all deliberate)
  browser-check.js: History heading now /Receipt: D-xxxxxx/ + the closing line; "Outstanding (credit): 400" is now "Balance: 400" (receipt wording).
  treatment-check.js, stage5-attendance-check.js, prn-correction-check.js: wait up to 4 s for the alert instead of asserting right after the click (race on slow machines).
  harness.html: a business (name, phone), shop address, and ?sched=1 (gives order o1 an every-8-hours schedule). Default data otherwise unchanged.

RESULTS on the final tree (in-memory stand-ins, headless Chromium; NOT real Firebase, NOT the rules engine, NOT a real device)
  node --test "tests/*.test.js": 327 of 327.
  The 29 original browser checks: 29 of 29. (In the same session, before the receipt work, the Stage D baseline tree also gave 29 of 29.)
  New: receipt-check, duplicate-warning-check, stageE-clinical-check, stageE-reminder-timings-check: 4 of 4.
