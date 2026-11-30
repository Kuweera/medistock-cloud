MediStock Cloud - Developer 3 (2026-11-29/30): ITEM 4, ZIP 2 of 2 - the page uses the batch write; journal; "not synced yet"; "not accepted by the server".
Apply on top of zip 1 (accepted; CI rules tests passed). Rules stay at v30. No rules, schema or permission change.
sw.js: NOT in this zip. The Lead delivers sw.js as mc-v49 (with the menu label change); the owner uploads it together with this zip. My NEXT zip needs mc-v50.
Files at their final paths: pc-dispense.js, pharmacy.html, tests/..., docs/DEV3_REAL_DEVICE_TEST_SCRIPT.md (the owner's real-device script, short). Not touched: mc-core.js, nav.js, sales.html, inventory.html, cash-position.html, pc-sched.js, pc-dispense-ext.js, encounter.html, treatment.html, rules.

WHAT CHANGES FOR THE PHARMACIST
  - Confirm dispensing: ONE write batch (PCD.buildDispenseBatch -> PCD.batchOps, from zip 1) built from this screen's own data. The receipt appears at once, online or offline. No more "saved as PENDING SYNC, stock not reduced" for new dispensing.
  - Until the server has answered: the receipt screen says "Dispensed on this device - not synced yet" with Sales' small mark "⏳ not synced yet"; every shared, saved or printed copy carries "NOT YET CONFIRMED by the server" (top and bottom).
    When the server confirms, the screen turns to "Dispensed and confirmed" and the copies lose the warning.
  - History: a record whose write is still unsent shows "⏳ not synced yet" instead of "Confirmed" (same look as Sales). No new list, page or counter. The header counter is mc-core / nav.js: batches, drugs, receipts, sales, credit_* are core collections,
    so a batch write is counted by MC.pendingDocs() without any code of mine. NOW TESTED with the REAL mc-core.js (tests/mc-core-counter-check.js, see below). The counter counts DOCUMENTS, not dispensings: a part-paid dispensing is 8 (drugs 1, batches 1, receipts 2, sales 2, credit_transactions 1, credit_accounts 1); tables mc-core has not loaded (dispense_records, prescriptions...) are not counted until a screen asks for them.
  - Not accepted by the server: the receipt screen and a row in History say "not accepted by the server" with the reason in plain words and: "The medicine may already have been handed over: the pharmacist must decide what to do.
    Nothing was recorded by the server, so stock and money are unchanged there." A banner at the top of the screen points to History. The row stays until the pharmacist presses Seen (also after a reload).
    Reasons known to this device: you no longer have permission; the prescription was stopped; the prescription was already dispensed on another device (stale screen); not enough stock when the server checked;
    a record it needed was not found (stale screen); otherwise "the cause is not known on this device: <code>". It never guesses. This device's own unsent write is never counted as "another device": the first message uses only what is certain,
    and ~1 second later, once the screen's data has settled, it is explained again from the data (it can only turn "not known" into a known reason).
  - A pending dispensing of a prescription shows on its list card and on the open card ("not synced yet: N dispensed on this device..."), and the confirm dialog repeats it, so a second dispensing is not started blindly. The quantities already include it
    (the SDK view applies unsent writes); params.view.pendingTaken only subtracts journal lines written AFTER the screen read its stock (normally empty).
  - Stock below zero: a plain notice on the open prescription card of THIS pharmacy screen only (PCD.belowZero). Nothing else changed.
  - Credit: the page passes its credit-account list state (zip 1 rules): account known = phone update; list delivered, account absent = create in full; list never delivered + a balance = refused with the instruction; fully paid never touches credit accounts.
  - "this device" instead of "phone" in pharmacy.html and pc-dispense*.js (the customer's telephone number fields are unchanged). encounter.html and treatment.html still say "phone": item 5, later.

THE JOURNAL (a watch list, not a queue)
  PCD.makeJournal: localStorage "pcdj:<userId>:<facilityId>" - one line per batch-written dispensing of THIS user in THIS facility; shown only to the same user and facility; it survives logout (logout removes only mcProfile) and a reload.
  The data itself is carried by the SDK's own persistent write queue; the journal only remembers that a dispensing was started and keeps the receipt, so a refusal is never lost.
  A line is removed ONLY (1) when a server-confirmed dispense_records/<requestId>_0 is seen (document listener with includeMetadataChanges: exists and no pending writes), or (2) when the pharmacist presses Seen on a refused line.
  A line becomes "not accepted" when the commit() promise rejects, OR when the server shows no record, nothing is pending on this device (MC.waitForPendingWrites) and the listener is not from cache. If other writes are still being sent it asks again every 5 s (12 times), then
  keeps the line pending and asks again at the next page load / "online" event. If the journal cannot be written (storage full or blocked) NOTHING is dispensed and the pharmacist is told.
  The OLD queue (PCD.Queue, "mcDispQ:...") is kept only for items saved before this version: still shown in the old waiting box, still reserving stock, still sendable (runDispense, source offline_replay / online). New items never go into it. queueIt() is no longer called.

KNOWN LIMITS (please read)
  - TWO DEVICES DISPENSING THE LAST STOCK OFFLINE CAN BOTH SUCCEED (no rules guard, option a): stock goes below zero, and this screen then says so.
  - If the user clears this browser's site data, the journal is gone: the SDK still sends the write, but a refusal at sync would then be silent. (The same is true if the SDK's own storage is cleared.)
  - The journal belongs to one device and one user: another device or user does not see a pending or refused line of this one.
  - A server refusal is only detected as "not accepted" when it reaches this device; a device that stays offline forever keeps the line pending (and the receipt marked unconfirmed).
  - An unknown credit account is created in full only when the list HAS been delivered; two devices creating the same dspca_<patientId> account offline can overwrite each other's name (accepted by the Lead).
  - The prescription's first dispensing is a create when this screen holds no prescription document; if another device created it meanwhile the rules refuse it (stale screen) and the reason says so.

TESTS (a STAND-IN: tests/batch-core.js = local view + unsent batches + a server that accepts, refuses, or silently drops, with a small mirror of the rules that matter. NOT the real Firestore SDK, NOT the real rules, NOT a real device, NOT two devices.)
  node --test "tests/*.test.js": 352 of 352 (zip 1 had 345; +7 in tests/dispense-journal.test.js).
  tests/batch-sync-check.js (new, 10 scenarios): 1 online: instant receipt, "not synced yet", then confirmed and the journal line removed only then, no mar/event records; 2 offline: receipt, stock and prescription on this device, counter proxy (pending docs),
    History mark, list notice, every shared/saved/printed copy carries the warning; 3 close the app and reopen offline: journal, receipt and mark still there, reconnect: mark clears, journal line removed only once the server-confirmed record is seen;
    4 the commit is rejected: "not accepted by the server" with the reason, stock back, line survives a reload until Seen; 5 the SDK accepts but the record never appears: line survives, then the row changes when this device has nothing left to send;
    6 stale prescription, create where it exists AND update where it was removed, each with its plain reason; 7 credit: list never delivered (refused, nothing sent), delivered and absent (created), an existing account keeps its limit and name;
    8 stock below zero notice; 9 an OLD queue item is shown and sent (source offline_replay, no batch used); 10 desktop width.
  tests/mc-core-counter-check.js (new): the REAL mc-core.js and the page's own PCD.buildDispenseBatch (through MC.api's real writeBatch wrapper) run against a stand-in Firebase SDK (tests/fake-firebase.mjs, served in place of the gstatic modules): offline, one dispensing makes MC.pendingDocs() = 8,
    a second offline dispensing 13, reconnect + server acknowledgement 0, online it is pending only until the acknowledgement; MC.onSync listeners fire. nav.js is NOT run (its source is checked to show (n) from MC.pendingDocs()).
  Browser: the 29 original checks 29 of 29, plus receipt-check, duplicate-warning-check, stageE-clinical-check, stageE-reminder-timings-check, batch-sync-check, mc-core-counter-check: 35 of 35.
  Existing tests changed because behaviour was DELIBERATELY retired or reworded: browser-check (the offline section now proves the batch method), offline-safety-check (part A: no reservation needed; part B, old queue items, unchanged),
    receipt-check, stageC/stageD (this device). harness.html, harness-stage3.html, harness-stage6.html load tests/batch-core.js; harness-stage6 keeps its own writeBatch and rule port for Stage C/D (only batches that write dispense_records use the new layer).

NOT VERIFIED
  nav.js itself (only its reading of MC.pendingDocs() is checked); the real Firebase SDK under mc-core (the counter test uses a stand-in); a real device (see docs/DEV3_REAL_DEVICE_TEST_SCRIPT.md: needed BEFORE the pharmacy goes live, as the Lead said);
  The real rules with this page (the Lead's CI test covers PCD.batchOps, not the page); the real SDK: the metadata of document and query listeners (hasPendingWrites, fromCache) as mc-core hands them out for dispense_records (a non-core collection, served by mc-core's
  shared cache: History's mark depends on it, the journal does not); that getDocs/onSnapshot views include this device's unsent writes (the SDK's latency compensation, assumed); nav.js's header counter; MC.waitForPendingWrites against a real queue;
  a real device; two devices; the service worker; screen readers.
