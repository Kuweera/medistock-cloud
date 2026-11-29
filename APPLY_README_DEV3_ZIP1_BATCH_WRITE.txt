MediStock Cloud - Developer 3 (2026-11-29): ITEM 4, ZIP 1 of 2 - the batch write (pure builder) + price wording + 8-character receipt numbers.
Apply on top of every accepted zip. Rules stay at v30. No rules, schema or permission change.
sw.js: bump to mc-v47 (as the Lead said; pc-dispense.js, pc-dispense-ext.js and pharmacy.html are cached pages). Use the version the Lead gives, not any number in an older note.
Not touched: mc-core.js, sales.html, inventory.html, cash-position.html, pc-sched.js, sw.js, encounter.html, treatment.html, rules.

WHAT THIS ZIP DOES
  The batch write exists and is tested, but NO PAGE CALLS IT YET. Dispensing behaves exactly as before (transaction, old queue). Zip 2 wires the page together with the journal, the sync marks and the "not accepted by the server" row.
  1. pc-dispense.js: PCD.batchOps(params) - PURE, in the style of PCD.closeVisitWrites. It returns [{ op: "set" | "update", path, data }]. Firestore sentinels come in through params.sentinels
     ({ serverTimestamp: fn, increment: fn }), so a rules test can pass the real SDK values and run exactly this code. No Firebase object, no read, nothing is sent.
     PCD.buildDispenseBatch(tools, params) is the page's call: it runs batchOps and puts the result into ONE writeBatch; commit() sends it.
     The rule checks, the plan and every document are the SAME code the transaction uses: runDispense was split into the shared core PCD.applyDispense (transaction: absolute quantities from fresh reads, unchanged
     behaviour; batch: increment(-take) like Sales). A test writes one dispensing through both paths and compares every document and field.
  2. source = "device_batch" on the batch path (dispense_records and the audit entry). The transaction path and old queue items keep "online" / "offline_replay".
  3. Credit (the Lead's stricter rule): a balance on credit needs the page's credit-account list.
       account is in the list            -> update { phone } only (name, credit limit, created date untouched); never set with merge
       list delivered on this device (cache or server) and the account is not in it -> set the full document
       list NEVER delivered on this device -> REFUSED before anything is built: "The credit account list is not loaded on this device. Take full payment, or connect once and try again."
       account of another shop -> refused. A fully paid dispensing never touches credit_accounts, whatever the list state.
     Input: params.view.credit = { listenerDelivered: bool, account: doc or null }.
  4. Receipt number: NEW receipts carry "D-" + the first 8 characters of the requestId (was 6; 6 repeat at about 4,800 dispensings, 8 at about 77,000). pc-dispense-ext.js (money rows, displayNumber, -P / -C) and
     PCD.receiptNo agree. OLD receipts keep the number they were written with: History reads the receipt document's displayNumber and shows that. Documents stay keyed by the full requestId.
     Limit: if an old receipt's document cannot be read (offline with nothing cached, or no permission), History shows the 8-character form for it, which is not the number printed on the old paper receipt.
  5. Wording: a receipt whose price could not be read says "TOTAL: not available on this device (the price could not be read)" (not "not priced"), with no figure.
  6. pc-dispense-ext.js: financeHook also exposes accountId (the credit account this dispensing would use). Additive.
  7. PCD.belowZero(drug, batches) lists stock below zero in the page's view (zip 2 shows it on the pharmacy screen only).
  8. Device-side stock check: batchOps takes the page's batches and subtracts params.view.pendingTaken ({ <batchId>: n, "": n }, this device's own unsynced dispensings the view does not yet show) before planning,
     then refuses (stock_short, stock_inconsistent, batch_expired, unbatched_blocked...) before anything is built. TWO DEVICES DISPENSING THE LAST STOCK OFFLINE CAN BOTH SUCCEED: there is no rules guard (option a) and
     increment(-take) is applied on the server without a check. The stock then goes below zero.

HOW THE LEAD CAN RUN IT AGAINST THE REAL RULES
  const ops = PCD.batchOps({ businessId, facilityId, uid, userName, orderId, drugId, qty, requestId, mode: "fefo", asOf, patientConfirmed: true, medicineConfirmed: true, localDay,
    sentinels: { serverTimestamp, increment },                       // the real SDK functions
    finance: { qty, drugId, unitPrice, amountPaid, businessId, facilityId, uid, userName, patientId, customerPhone },   // or null
    view: { order, rx /* or null */, drug, batches, credit: { listenerDelivered: true, account: null } } });
  ops.forEach(o => o.op === "set" ? batch.set(doc(db, ...o.path.split("/")), o.data) : batch.update(doc(db, ...o.path.split("/")), o.data));
  (batchOps needs PCX = pc-dispense-ext.js when finance is given; in node it is required lazily.)

COMMIT SHAPE: see the list sent to the Lead earlier (unchanged): batches, drugs (increment only), stock_transactions dsp_<rid>_<n>, dispense_records <rid>_<n>, prescriptions/<orderId> (update or create),
  pc_audit_logs dispense_<rid>, dispense_bills <rid>, receipts dsprc_<rid>_p/_c, sales dspsl_<rid>_p/_c, credit_transactions dspct_<rid>, credit_accounts dspca_<patientId> (update phone / create).

TESTS (in-memory stand-ins and a recording SDK; NOT real Firebase, NOT the rules engine, NOT a real device, NOT two devices)
  node --test "tests/*.test.js": 345 of 345 (327 + 12 batch tests rewritten and extended to 18 + receipt tests).
  tests/dispense-batch.test.js (18): commit shape; pure batchOps with fake sentinels; same documents as the transaction path; source values; prescription update and create; second dispensing on a partly dispensed
    prescription; credit known / absent from a delivered list / never delivered (refused) / fully paid unaffected / other shop; an existing account keeps its limit and name; every refusal before anything is written;
    pending quantities subtracted; below-zero report; idempotent ids; several batches; no administration records; transaction path unchanged; 8-character numbers.
  Browser: the 29 original checks 29 of 29, plus receipt-check, duplicate-warning-check, stageE-clinical-check, stageE-reminder-timings-check: 33 of 33 (receipt-check now also proves an old 6-character number is kept in History).
NOT VERIFIED: the real rules for the new commit (the Lead writes that test), a real device, two devices, offline sync of a batch (zip 2), the service worker.
