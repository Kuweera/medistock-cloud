/* Developer 3, item 4 zip 2: the journal (a watch list, not a queue) and the plain-words refusal reasons. Pure node. */
const test = require("node:test"), assert = require("node:assert/strict");
const PCD = require("../pc-dispense.js");
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
const line = (o) => Object.assign({ status: "pending", requestId: "r1", orderId: "o1", drugId: "d1", drugName: "Amox", qty: 4, at: 1000, allocations: [{ batchId: "bA", qty: 4 }], rec: { x: 1 } }, o || {});

test("keyed by user AND facility: another user or another facility never sees the line", () => {
  const s = mem(), a = PCD.makeJournal(s, "u1", "f1"), b = PCD.makeJournal(s, "u2", "f1"), c = PCD.makeJournal(s, "u1", "f2");
  assert.equal(a.key, "pcdj:u1:f1"); assert.ok(a.add(line())); assert.equal(a.list().length, 1); assert.equal(b.list().length, 0); assert.equal(c.list().length, 0);
});
test("a line is pending by default, survives a new journal object (a reopened app), and is replaced, not duplicated, by the same request id", () => {
  const s = mem(); PCD.makeJournal(s, "u1", "f1").add(line());
  const again = PCD.makeJournal(s, "u1", "f1"); assert.equal(again.list()[0].status, "pending"); assert.equal(again.list()[0].rec.x, 1);
  again.add(line({ qty: 5 })); assert.equal(again.list().length, 1); assert.equal(again.list()[0].qty, 5);
});
test("update changes a line; remove deletes ONLY the named line; removing an unknown id deletes nothing", () => {
  const j = PCD.makeJournal(mem(), "u1", "f1"); j.add(line()); j.add(line({ requestId: "r2" }));
  assert.ok(j.update("r1", { status: "refused", reason: "why" })); assert.equal(j.get("r1").status, "refused"); assert.equal(j.get("r2").status, "pending");
  assert.equal(j.remove("zzz"), false); assert.equal(j.list().length, 2); assert.ok(j.remove("r1")); assert.deepEqual(j.list().map(l => l.requestId), ["r2"]); assert.equal(j.update("nope", {}), false);
});
test("a full or blocked storage is reported (add returns false) and a damaged value is treated as empty, never thrown", () => {
  const full = { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); } }; assert.equal(PCD.makeJournal(full, "u1", "f1").add(line()), false);
  const bad = { getItem: () => "{not json", setItem: () => {} }; assert.deepEqual(PCD.makeJournal(bad, "u1", "f1").list(), []); assert.equal(PCD.makeJournal(mem(), "u1", "f1").add({}), false);
});
test("pendingTakenFromJournal: only pending lines of that medicine written after the page read its stock", () => {
  const ls = [line({ at: 2000 }), line({ requestId: "r2", at: 500 }), line({ requestId: "r3", at: 3000, status: "refused" }), line({ requestId: "r4", at: 3000, drugId: "d2" }), line({ requestId: "r5", at: 3000, allocations: [{ batchId: "bA", qty: 1 }, { batchId: null, qty: 2 }] })];
  assert.deepEqual(PCD.pendingTakenFromJournal(ls, "d1", 1000), { bA: 5, "": 2 }); assert.deepEqual(PCD.pendingTakenFromJournal(ls, "d1", 5000), {}); assert.deepEqual(PCD.pendingTakenFromJournal(null, "d1", 0), {});
});
test("pendingForOrder: how many pending dispensings of this prescription are on this device", () => {
  assert.deepEqual(PCD.pendingForOrder([line(), line({ requestId: "r2", qty: 3 }), line({ requestId: "r3", status: "refused" }), line({ requestId: "r4", orderId: "o2" })], "o1"), { count: 2, qty: 7 }); assert.deepEqual(PCD.pendingForOrder([], "o1"), { count: 0, qty: 0 });
});
test("explainRefusal: plain words for stale prescription, stock, permission, stopped order; always the hand-over warning", () => {
  const T = PCD.REFUSAL_TAIL; assert.match(T, /may already have been handed over/); assert.match(T, /pharmacist must decide/);
  let r = PCD.explainRefusal({ code: "permission-denied" }, { rxBefore: 4, rxNow: 10 }); assert.equal(r.known, true); assert.match(r.reason, /already dispensed .* on another device/); assert.ok(r.text.endsWith(T));
  r = PCD.explainRefusal({ code: "permission-denied" }, { stockNow: 1, qty: 4 }); assert.match(r.reason, /not enough stock/);
  r = PCD.explainRefusal({ code: "permission-denied" }, { canDispense: false }); assert.match(r.reason, /no longer have permission/);
  r = PCD.explainRefusal({ code: "permission-denied" }, { orderStatusNow: "stopped" }); assert.match(r.reason, /stopped or changed/);
  r = PCD.explainRefusal({ code: "not-found" }, {}); assert.match(r.reason, /not found on the server/); assert.equal(r.known, true);
  r = PCD.explainRefusal({ code: "permission-denied" }, {}); assert.equal(r.known, false); assert.match(r.reason, /cause is not known on this device: permission-denied/); assert.ok(r.text.endsWith(T));
  r = PCD.explainRefusal(null, {}); assert.equal(r.known, false); assert.ok(r.text.endsWith(T));
  r = PCD.explainRefusal({ code: "permission-denied" }, { rxBefore: 4, rxNow: 4, stockNow: 9, qty: 4, canDispense: true, orderStatusNow: "active" }); assert.equal(r.known, false, "nothing explains it: it says so, it does not guess");
});
