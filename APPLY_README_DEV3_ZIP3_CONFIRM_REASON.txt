MediStock Cloud - Developer 3 (2026-11-30): ZIP 3 - "Confirm dispensing" never grey without a visible reason (the owner's real-device finding) + script v2.
Apply on top of zip 2 (accepted). Rules stay at v30. No rules, schema or permission change. sw.js: NOT in this zip (the Lead delivers it); my next number is mc-v51.
Files at their final paths: pharmacy.html, tests/harness.html, tests/confirm-reason-check.js (new), docs/DEV3_REAL_DEVICE_TEST_SCRIPT.md (replaces the earlier one). Not touched: pc-dispense.js and every protected file.

THE DEFECT
  The owner, offline, TESTMED (20 tablets, NO batch record), prescription of 6, quantity 3: the button "Confirm dispensing of 3 Tablet(s)" stayed grey and gave no reason. He concluded the pharmacy does not support medicines without a batch record. It does:
  the box "I have checked the pack and it is not expired. Dispense without a batch record." exists for exactly that. The button needed several things, and NOTHING said which:
    step 1 "This is the right patient"; step 2 "The medicine, form and strength ... match"; step 4 the no-batch box; the quantity; step 5 a price AND a payment choice ("Paid in full" / "Part paid" / "Not paid - credit": none is chosen when the screen opens,
    so even a pharmacist who ticked everything else still has a grey button).
THE FIX (pharmacy.html)
  confirmBlockers(): one function naming everything that can keep the button grey, in the order of the steps. Shown in one box right above the button: "Cannot confirm yet." + the items, for example
    Tick "This is the right patient" in step 1. / Tick the box in step 2: the medicine, form and strength match the prescription. / Tick the box in step 4: I have checked the pack and it is not expired (dispense without a batch record). /
    Enter the quantity to dispense now in step 4. / The quantity is more than the outstanding N. / Not enough stock on this device: only X can be dispensed now. / There is no stock of this medicine on this device. / Enter the price in step 5 (0 if there is no charge). /
    Choose how it is paid in step 5. / Enter the amount paid now in step 5: more than 0 and less than the total. / the substitution reason and who agreed / the manual-batch error / "Stock is still being checked" / "Nothing is outstanding" / "Enter the total quantity to supply" (unknown prescribed quantity).
  Nothing is shown when the button is enabled. If a grey state ever has no named cause, a generic line ("Something above is not complete. Check each step.") is shown instead of silence; the test below proves the generic line did not occur in any state it covers.
  Also: commit() throwing synchronously is now a refusal (shown), never a button stuck on "Saving...".
  The real-device script v2 says: TESTMED has no batch record; which boxes to tick in Part 1 step 2 and Part 2 steps 2 and 3 (step 1, step 2, the no-batch box in step 4, the quantity, "Paid in full"); where the strength warning appears (step 2, above the medicine box);
  that a yellow "Cannot confirm yet" line names what is missing (and that a grey button WITHOUT it is a defect to report); and that the receipt shows "Receipt: D-" + 8 characters after Confirm.

TESTS (in-memory stand-in; NOT real Firebase, NOT a real device)
  tests/confirm-reason-check.js (new): the owner's case: unbatched TESTMED, offline, quantity 3 of 6, paid in full. Step 1 unticked: the reason line is shown and the button is disabled (and nothing unrelated is named). Tick everything: button enabled, no line,
    the receipt appears at once with "not synced yet", "Receipt: D-xxxxxxxx" and "NOT YET CONFIRMED by the server"; stock 20 -> 17 on this device. Each requirement unticked in turn names itself; several missing are named in step order.
    The same unbatched medicine with stock 2 and quantity 3: "Not enough stock on this device: only 2 Tablet(s) can be dispensed now" (and nothing else); quantity 2 is allowed; stock 0: "There is no stock". Everywhere: button grey <=> a reason line is shown (asserted in every state).
    Sweep: a medicine with batches (fresh screen, quantity above outstanding, manual batches that do not add up), and a medicine not linked to stock (no confirm button at all; step 2 says what to do).
  tests/harness.html: ?unbatched=1 adds TESTMED (no batch, 20 in stock) and two prescriptions of 6.
  node --test "tests/*.test.js": 352 of 352. Browser: the 29 original checks 29 of 29, plus receipt-check, duplicate-warning-check, stageE-clinical-check, stageE-reminder-timings-check, batch-sync-check, mc-core-counter-check, confirm-reason-check: 36 of 36.

CAN ANYTHING ELSE IN THE CONFIRM PATH FAIL WITHOUT A VISIBLE REASON? (answer to the Lead)
  After this zip every GREY state has a named reason. Still silent, found by reading doConfirm and what it calls:
  1. The two native confirm() dialogs ("Dispense N ... ?" and the credit-limit warning). If a phone browser has blocked page dialogs ("prevent this page from creating more dialogs") confirm() returns false at once and Confirm appears to do NOTHING.
     Not changed here (an in-page confirmation panel would be a design change; I propose it as a follow-up). Suggest the owner is told: if tapping Confirm does nothing and no dialog appears, allow dialogs for the site.
  2. A prescription with nothing left to dispense, or a user without the Dispense permission, gets no form at all (a message replaces it: "Fully dispensed" / "you do not have permission ..."): visible, but there is no button to be grey.
  3. A medicine not linked to stock: no confirm button until the stock item is chosen; step 2 says "Choose the exact item from your stock".
  4. The journal being unwritable shows a message (storage full or blocked). doConfirm now always ends in a result, a refusal, or a message.
NOT VERIFIED: a real device (the owner's script v2 is the test); how phone browsers handle blocked dialogs; screen readers.
