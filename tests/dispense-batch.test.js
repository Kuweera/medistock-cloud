/* Developer 3, item 4 (zip 1): the batch write (PCD.buildDispenseBatch). Pure node, a recording writeBatch, no browser, no Firebase.
   Proves: the exact commit shape, increment(-take), the same documents as the transaction path, update-or-create of the prescription both ways, credit account update vs set,
   every refusal BEFORE anything is written, idempotent ids, no administration records, the device-side stock check. */
const test = require("node:test"), assert = require("node:assert/strict");
const PCD = require("../pc-dispense.js"), PCX = require("../pc-dispense-ext.js");
const { makeDb } = require("./mock-firestore.js");
const B = "biz1", F = "shop1", UID = "op1", AS_OF = new Date(2026, 10, 15, 10, 0, 0), day = n => PCD.localDay(new Date(2026, 10, 15 + n));

// ---- a recording SDK: set / update / commit, increment and serverTimestamp as markers
function sdk() {
  const ops = []; let commits = 0;
  const tools = { db: {}, doc: (d, c, id) => ({ path: c + "/" + id, coll: c, id }), serverTimestamp: () => ({ __ts: 1 }), increment: n => ({ __inc: n }),
    writeBatch: () => { const w = { set(r, d, o) { ops.push({ op: "set", path: r.path, data: d, merge: !!o }); return w; }, update(r, d) { ops.push({ op: "update", path: r.path, data: d }); return w; }, commit() { commits++; return Promise.resolve(); } }; return w; } };
  return { tools, ops, commits: () => commits };
}
const drug = (o) => Object.assign({ id: "d1", businessId: B, shopId: F, name: "Ceftriaxone inj", baseUnit: "Vial", stockUnit: "Box", baseUnitsPerStock: 10, wholesale: 5000, retailBase: 1000, currentStockBase: 20 }, o || {});
const bat = (o) => Object.assign({ id: "bA", businessId: B, shopId: F, drugId: "d1", batchNumber: "A1", expiryDate: day(60), quantity: 20, purchasePricePerStockUnit: 5000 }, o || {});
const order = (o) => Object.assign({ businessId: B, facilityId: F, kind: "medicine", status: "active", patientId: "p1", patientName: "Test Patient", encounterId: "e1", medicineId: "d1", medicineName: "Ceftriaxone inj", route: "IM", quantityPrescribed: 10, prescribedAt: AS_OF.getTime(), version: 1 }, o || {});
const view = (o) => Object.assign({ order: order(), rx: null, drug: drug(), batches: [bat()] }, o || {});
const P = (o) => Object.assign({ businessId: B, facilityId: F, uid: UID, userName: "Op", orderId: "o1", drugId: "d1", qty: 4, requestId: "req0001abcdef0001", mode: "fefo", asOf: AS_OF, patientConfirmed: true, medicineConfirmed: true, localDay: day(0) }, o || {});
const fin = (o) => Object.assign({ qty: 4, drugId: "d1", unitPrice: 1000, amountPaid: 0, businessId: B, facilityId: F, uid: UID, userName: "Op", patientId: "p1" }, o || {});
const ACCT = { businessId: B, shopId: F, name: "Mama Joy", phone: "old", creditLimit: 50000, createdAt: 1 };
const known = { listenerDelivered: true, account: ACCT }, absent = { listenerDelivered: true, account: null }, never = { listenerDelivered: false, account: null };
// the page's call: params = the P() fields + view + finance
const run = (s, v, p, f) => PCD.buildDispenseBatch(s.tools, Object.assign({}, p || P(), { view: v || view(), finance: f || null }));
const paths = ops => ops.map(o => o.op + " " + o.path);
const dbget = (m, path) => { const i = path.indexOf("/"); return m.db.get(path.slice(0, i), path.slice(i + 1)); };
const rejects = (fn, code) => assert.throws(fn, e => { assert.equal(e.code, code, "expected " + code + ", got " + e.code + " / " + e.message); return true; });

test("commit shape: one batch, increments, every document the transaction wrote (priced, part paid, credit account absent from a delivered list)", () => {
  const s = sdk(), d = run(s, view({ credit: absent }), P({ qty: 4 }), fin({ amountPaid: 1500 }));
  assert.equal(s.commits(), 0, "nothing is committed until commit() is called"); assert.equal(d.duplicate, false);
  const got = paths(s.ops).sort();
  assert.deepEqual(got, ["set credit_accounts/dspca_p1", "set credit_transactions/dspct_req0001abcdef0001", "set dispense_bills/req0001abcdef0001", "set dispense_records/req0001abcdef0001_0", "set pc_audit_logs/dispense_req0001abcdef0001",
    "set prescriptions/o1", "set receipts/dsprc_req0001abcdef0001_c", "set receipts/dsprc_req0001abcdef0001_p", "set sales/dspsl_req0001abcdef0001_c", "set sales/dspsl_req0001abcdef0001_p", "set stock_transactions/dsp_req0001abcdef0001_0",
    "update batches/bA", "update drugs/d1"].sort());
  const at = path => s.ops.find(o => o.path === path).data;
  assert.deepEqual(at("batches/bA"), { quantity: { __inc: -4 } }); assert.deepEqual(at("drugs/d1"), { currentStockBase: { __inc: -4 } });
  const rec = at("dispense_records/req0001abcdef0001_0"); assert.equal(rec.qtyDispensed, 4); assert.equal(rec.requestId, "req0001abcdef0001"); assert.equal(rec.batchId, "bA"); assert.equal(rec.dispensedBy, UID); assert.equal(rec.facilityId, F); assert.equal(rec.businessId, B); assert.deepEqual(rec.dispensedAt, { __ts: 1 });
  assert.equal(rec.source, "device_batch"); assert.equal(at("pc_audit_logs/dispense_req0001abcdef0001").source, "device_batch");
  const st = at("stock_transactions/dsp_req0001abcdef0001_0"); assert.equal(st.type, "DISPENSE"); assert.equal(st.baseUnitsChange, -4); assert.equal(st.dispenseRequestId, "req0001abcdef0001"); assert.equal(st.shopId, F);
  const rx = at("prescriptions/o1"); assert.equal(rx.qtyDispensed, 4); assert.equal(rx.lastRequestId, "req0001abcdef0001"); assert.equal(rx.status, "partially_dispensed");
  assert.equal(at("receipts/dsprc_req0001abcdef0001_p").displayNumber, "D-REQ0001A-P"); assert.equal(at("receipts/dsprc_req0001abcdef0001_c").displayNumber, "D-REQ0001A-C"); assert.equal(at("receipts/dsprc_req0001abcdef0001_c").paymentStatus, "CREDIT");
  d.commit(); assert.equal(s.commits(), 1);
});
test("PCD.batchOps is pure: fake sentinels in, {op, path, data} out, no Firebase object anywhere", () => {
  let n = 0; const sentinels = { serverTimestamp: () => "TS#" + (++n), increment: k => "INC(" + k + ")" };
  const params = Object.assign(P(), { view: view({ credit: absent }), finance: fin({ amountPaid: 1500 }), sentinels });
  const ops = PCD.batchOps(params);
  assert.ok(Array.isArray(ops) && ops.length === 13); ops.forEach(o => { assert.ok(o.op === "set" || o.op === "update"); assert.equal(typeof o.path, "string"); assert.equal(typeof o.data, "object"); });
  assert.deepEqual(ops.find(o => o.path === "batches/bA").data, { quantity: "INC(-4)" }); assert.deepEqual(ops.find(o => o.path === "drugs/d1").data, { currentStockBase: "INC(-4)" });
  assert.match(ops.find(o => o.path === "dispense_records/req0001abcdef0001_0").data.dispensedAt, /^TS#\d+$/); assert.ok(n > 5, "the server timestamp comes from the caller, fresh each time");
  assert.deepEqual(PCD.batchOps(params).map(o => o.op + " " + o.path), ops.map(o => o.op + " " + o.path), "callable twice, no hidden state");
  rejects(() => PCD.batchOps(Object.assign({}, params, { sentinels: {} })), "no_sentinels");
  assert.deepEqual(PCD.batchOps(Object.assign({}, params, { view: view({ firstRecordExists: true }) })), [], "a record the view already holds adds nothing");
});
test("the batch path writes the same documents as the transaction path (same fields, same values; quantities equal after applying the increments)", async () => {
  const m = makeDb(); m.db.put("drugs", "d1", drug()); m.db.put("batches", "bA", bat()); m.db.put("pc_treatment_orders", "o1", order());
  const pT = P({ candidateBatchIds: ["bA"] }); pT.hook = PCX.financeHook(m.tools, fin({ amountPaid: 1500 })); await PCD.runDispense(m.tools, pT);
  const s = sdk(); run(s, view({ credit: absent }), P(), fin({ amountPaid: 1500 }));
  const norm = o => JSON.parse(JSON.stringify(o, (k, v) => v && v.__serverTs ? "TS" : v && v.__ts ? "TS" : v)); let compared = 0;
  s.ops.forEach(o => {
    if (o.path === "batches/bA" || o.path === "drugs/d1") return;
    const t = dbget(m, o.path); assert.ok(t, "transaction path wrote " + o.path); const a = norm(o.data), b = norm(t);
    Object.keys(a).forEach(k => { if (k === "clientCreatedAt" || k === "clientDispensedAt") return; if (k === "source" && /^(dispense_records|pc_audit_logs)\//.test(o.path)) { assert.equal(a[k], "device_batch"); assert.equal(b[k], "online"); return; } if (k === "displayNumber") return; if (a[k] === "TS") { assert.ok(b[k] != null, o.path + "." + k + " is a server timestamp on both paths"); return; } assert.deepEqual(a[k], b[k], o.path + "." + k); });
    assert.deepEqual(Object.keys(b).filter(k => !(k in a)), [], o.path + ": the transaction path wrote no extra field"); compared++;
  });
  assert.ok(compared >= 10); assert.equal(dbget(m, "batches/bA").quantity, 16); assert.equal(dbget(m, "drugs/d1").currentStockBase, 16);
});
test("source: device_batch on the batch path; the transaction path keeps online and offline_replay", async () => {
  const m = makeDb(); m.db.put("drugs", "d1", drug()); m.db.put("batches", "bA", bat()); m.db.put("pc_treatment_orders", "o1", order());
  await PCD.runDispense(m.tools, P({ candidateBatchIds: ["bA"] })); assert.equal(dbget(m, "dispense_records/req0001abcdef0001_0").source, "online");
  const m2 = makeDb(); m2.db.put("drugs", "d1", drug()); m2.db.put("batches", "bA", bat()); m2.db.put("pc_treatment_orders", "o1", order());
  await PCD.runDispense(m2.tools, P({ candidateBatchIds: ["bA"], source: "offline_replay" })); assert.equal(dbget(m2, "dispense_records/req0001abcdef0001_0").source, "offline_replay");
});
test("the prescription: update when the page holds it, create when it does not (both shapes)", () => {
  let s = sdk(); run(s, view({ rx: { businessId: B, facilityId: F, status: "pending", qtyPrescribed: 10, qtyDispensed: 0, drugId: "d1", qtyUnknown: false } }));
  const up = s.ops.find(o => o.path === "prescriptions/o1"); assert.equal(up.op, "update"); assert.equal(up.data.qtyDispensed, 4); assert.equal(up.data.qtyOutstanding, 6); assert.equal(up.data.lastRequestId, "req0001abcdef0001"); assert.equal(up.data.patientId, undefined, "an update carries no create-only fields");
  s = sdk(); run(s, view({ rx: null }));
  const cr = s.ops.find(o => o.path === "prescriptions/o1"); assert.equal(cr.op, "set"); assert.equal(cr.data.patientId, "p1"); assert.equal(cr.data.qtyPrescribed, 10); assert.equal(cr.data.qtyDispensed, 4); assert.equal(cr.data.encounterId, "e1"); assert.equal(cr.data.qtyReturned, 0);
});
test("a second dispensing on a prescription already partly dispensed adds to it (absolute new total, never more than prescribed)", () => {
  const rx = { businessId: B, facilityId: F, status: "partially_dispensed", qtyPrescribed: 10, qtyDispensed: 4, drugId: "d1", qtyUnknown: false }, s = sdk();
  run(s, view({ rx }), P({ qty: 6, requestId: "req0002abcdef0002" })); const u = s.ops.find(o => o.path === "prescriptions/o1").data; assert.equal(u.qtyDispensed, 10); assert.equal(u.status, "completed");
  rejects(() => run(sdk(), view({ rx }), P({ qty: 7 })), "over_outstanding");
});
test("credit, account KNOWN to the page: update with the phone only; name and credit limit untouched; never set with merge", () => {
  const s = sdk(); run(s, view({ credit: known }), P(), fin({ amountPaid: 0, customerPhone: "0700 9" }));
  const acct = s.ops.filter(o => o.path === "credit_accounts/dspca_p1"); assert.equal(acct.length, 1); assert.equal(acct[0].op, "update"); assert.deepEqual(Object.keys(acct[0].data), ["phone"]);
  assert.ok(!s.ops.some(o => o.op === "set" && o.merge), "never set with merge");
  const store = { "credit_accounts/dspca_p1": JSON.parse(JSON.stringify(ACCT)) }; acct.forEach(o => Object.assign(store[o.path], o.data));
  assert.deepEqual(store["credit_accounts/dspca_p1"], Object.assign({}, ACCT, { phone: "0700 9" }), "an existing account keeps its limit and name");
});
test("credit, list delivered on this device (from cache or server) and the account is ABSENT: the full document is created", () => {
  const s = sdk(); run(s, view({ credit: absent }), P(), fin({ amountPaid: 0 }));
  const mk = s.ops.find(o => o.path === "credit_accounts/dspca_p1"); assert.equal(mk.op, "set"); ["businessId", "shopId", "name", "creditLimit", "createdAt", "source", "patientId"].forEach(k => assert.ok(k in mk.data, k)); assert.equal(mk.data.creditLimit, 0);
});
test("credit, list NEVER delivered on this device and a balance remains: refused, nothing built, the pharmacist is told what to do", () => {
  const s = sdk(); assert.throws(() => run(s, view({ credit: never }), P(), fin({ amountPaid: 1500 })), e => { assert.equal(e.code, "credit_not_loaded"); assert.match(e.message, /credit account list is not loaded on this device/); assert.match(e.message, /Take full payment, or connect once and try again/); return true; });
  assert.equal(s.ops.length, 0); assert.equal(s.commits(), 0);
  assert.throws(() => PCD.batchOps(Object.assign(P(), { view: view({}), finance: fin({ amountPaid: 0 }), sentinels: { serverTimestamp: () => 1, increment: n => n } })), e => e.code === "credit_not_loaded", "no credit view at all counts as never delivered");
});
test("credit, FULLY PAID is never affected by the credit list (not loaded, no credit documents at all); no finance = no money rows", () => {
  let s = sdk(); run(s, view({ credit: never }), P(), fin({ amountPaid: 4000 })); assert.ok(!s.ops.some(o => o.path.startsWith("credit_")), "fully paid: no credit documents"); assert.ok(s.ops.some(o => o.path.startsWith("receipts/dsprc_req0001abcdef0001_p")));
  s = sdk(); run(s, view(), P(), null); assert.ok(!s.ops.some(o => /^(receipts|sales|credit_|dispense_bills)/.test(o.path)));
});
test("credit, an account of another shop is refused", () => {
  const s = sdk(); rejects(() => run(s, view({ credit: { listenerDelivered: true, account: Object.assign({}, ACCT, { shopId: "other" }) } }), P(), fin({ amountPaid: 0 })), "credit_account_other"); assert.equal(s.ops.length, 0);
});
test("refusals happen BEFORE anything is written: expired, other drug's batch, other shop's batch, not enough stock, more than outstanding, inactive order, wrong facility, unconfirmed, no id", () => {
  const go = (v, p, code) => { const s = sdk(); rejects(() => run(s, v, p || P()), code); assert.equal(s.ops.length, 0, code + ": nothing written"); assert.equal(s.commits(), 0); };
  go(view({ batches: [bat({ expiryDate: day(-1) })] }), P(), "stock_short");
  go(view({ batches: [bat({ expiryDate: day(-1) })] }), P({ mode: "manual", picks: [{ batchId: "bA", qty: 4 }] }), "batch_expired");
  go(view({ batches: [bat({ drugId: "d2" })] }), P(), "unbatched_blocked");
  go(view({ batches: [bat({ shopId: "other" })] }), P(), "unbatched_blocked");
  go(view({ batches: [bat({ quantity: 3 })] }), P({ qty: 4 }), "stock_short");
  go(view({ drug: drug({ currentStockBase: 2 }) }), P({ qty: 4 }), "stock_inconsistent");
  go(view(), P({ qty: 11 }), "over_outstanding");
  go(view({ order: order({ status: "stopped" }) }), P(), "order_inactive");
  go(view({ order: order({ facilityId: "other" }) }), P(), "wrong_facility");
  go(view({ drug: drug({ shopId: "other" }) }), P(), "drug_missing");
  go(view({ order: order({ medicineId: "d9" }) }), P(), "drug_mismatch");
  go(view(), P({ medicineConfirmed: false }), "not_confirmed"); go(view(), P({ requestId: "" }), "no_request_id"); go(view(), P({ qty: 0 }), "bad_quantity"); go(view({ order: null }), P(), "order_missing");
});
test("device-side stock check: own unsynced dispensings are subtracted; below zero is reported, never silently hidden", () => {
  rejects(() => run(sdk(), view({ batches: [bat({ quantity: 10 })], drug: drug({ currentStockBase: 10 }), pendingTaken: { bA: 8 } }), P({ qty: 4 })), "stock_short");
  const s = sdk(); run(s, view({ batches: [bat({ quantity: 10 })], drug: drug({ currentStockBase: 10 }), pendingTaken: { bA: 5 } }), P({ qty: 4 })); assert.equal(s.ops.length > 0, true);
  assert.deepEqual(PCD.belowZero(drug({ currentStockBase: -3 }), [bat({ quantity: -3 }), bat({ id: "bB", quantity: 5 })]).map(x => x.kind + ":" + x.qty), ["medicine:-3", "batch:-3"]); assert.deepEqual(PCD.belowZero(drug(), [bat()]), []);
});
test("idempotent: the same request gives the same document ids; a view that already holds the record writes nothing", () => {
  const a = sdk(), b = sdk(); run(a, view()); run(b, view()); assert.deepEqual(paths(a.ops), paths(b.ops));
  const c = sdk(), d = run(c, view({ firstRecordExists: true })); assert.equal(d.duplicate, true); assert.equal(c.ops.length, 0);
});
test("several batches (FEFO): one dispense_records and one stock_transactions per batch, one increment per batch, one drug increment of the total", () => {
  const s = sdk(); run(s, view({ batches: [bat({ id: "bA", quantity: 3, expiryDate: day(30) }), bat({ id: "bB", batchNumber: "B1", quantity: 10, expiryDate: day(90) })] }), P({ qty: 5 }));
  assert.deepEqual(paths(s.ops).filter(x => /dispense_records|stock_transactions/.test(x)).sort(), ["set dispense_records/req0001abcdef0001_0", "set dispense_records/req0001abcdef0001_1", "set stock_transactions/dsp_req0001abcdef0001_0", "set stock_transactions/dsp_req0001abcdef0001_1"]);
  assert.deepEqual(s.ops.find(o => o.path === "batches/bA").data, { quantity: { __inc: -3 } }); assert.deepEqual(s.ops.find(o => o.path === "batches/bB").data, { quantity: { __inc: -2 } }); assert.deepEqual(s.ops.find(o => o.path === "drugs/d1").data, { currentStockBase: { __inc: -5 } });
});
test("dispensing never writes an administration record: only the collections the transaction wrote", () => {
  const s = sdk(); run(s, view({ credit: known }), P(), fin({ amountPaid: 1500 }));
  const allowed = new Set(["batches", "drugs", "stock_transactions", "dispense_records", "prescriptions", "pc_audit_logs", "receipts", "sales", "credit_transactions", "credit_accounts", "dispense_bills", "dispense_handovers"]);
  s.ops.forEach(o => assert.ok(allowed.has(o.path.split("/")[0]), "unexpected collection: " + o.path)); assert.ok(!s.ops.some(o => /pc_treatment_events|pc_mar_records|pc_treatment_orders/.test(o.path)));
});
test("the transaction path is unchanged: absolute quantities from fresh reads, not increments", async () => {
  const m = makeDb(); m.db.put("drugs", "d1", drug()); m.db.put("batches", "bA", bat()); m.db.put("pc_treatment_orders", "o1", order());
  await PCD.runDispense(m.tools, P({ candidateBatchIds: ["bA"] })); assert.equal(dbget(m, "batches/bA").quantity, 16); assert.equal(dbget(m, "drugs/d1").currentStockBase, 16);
});
test("receipt number: NEW receipts carry 8 characters; an older receipt keeps its own number; the money rows and PCD.receiptNo agree", () => {
  assert.equal(PCD.receiptNo("abcdef0123456789"), "D-ABCDEF01"); assert.equal(PCD.receiptNo("abcdef0123456789", "D-ABCDEF-P"), "D-ABCDEF", "an older 6-character number is kept (the -P / -C part is not part of the number)"); assert.equal(PCD.receiptNo("abcdef0123456789", "D-ABCDEF01-C"), "D-ABCDEF01");
  const s = sdk(); run(s, view({ credit: absent }), P({ requestId: "abcdef0123456789" }), fin({ amountPaid: 1500 }));
  assert.equal(s.ops.find(o => o.path === "receipts/dsprc_abcdef0123456789_p").data.displayNumber, PCD.receiptNo("abcdef0123456789") + "-P");
  assert.match(PCD.receiptText({ requestId: "abcdef0123456789", lines: [] }), /Receipt: D-ABCDEF01\n/); assert.match(PCD.receiptText({ requestId: "abcdef0123456789", receiptNumber: "D-ABCDEF-P", lines: [] }), /Receipt: D-ABCDEF\n/);
});
