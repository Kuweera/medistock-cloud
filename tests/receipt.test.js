/* Developer 3, item 3: the dispensing receipt text (pure function PCD.receiptText). Layout follows the Sales receipt. */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs");
const PCD = require("../pc-dispense.js");
const base = () => ({ businessName: "Acme Health Ltd", branch: "Falkenstein Branch", address: "Main Street 1", phone: "0700 111 222", requestId: "abcdef0123456", when: "29 Nov 2026, 10:00", by: "Nina", patientName: "John Doe", regNo: "R-1", state: "confirmed",
  lines: [{ name: "Paracetamol 500mg · Tablet", qty: 10, unit: "tablet", unitPrice: 100, lineTotal: 1000, frequency: "Every 8 hours, 15 doses", batches: [{ batchNumber: "B1", expiryDate: "2027-01", qty: 10 }] }],
  bill: { total: 1000, paid: 600, balance: 400, method: "Cash", statusText: "Part paid (rest on credit)" } });
test("header, lines, totals, payment method and the closing line, in the Sales order", () => {
  const t = PCD.receiptText(base()), at = s => t.indexOf(s);
  const order = ["Acme Health Ltd", "Falkenstein Branch", "Main Street 1", "0700 111 222", "Receipt: D-ABCDEF01", "Date: 29 Nov 2026, 10:00", "Dispensed by: Nina", "Patient: John Doe (R-1)", "Paracetamol 500mg", "10 tablet(s) x 100 = 1,000", "Frequency: Every 8 hours, 15 doses", "TOTAL: 1,000", "Paid: 600 (Cash)", "Balance: 400", "Payment method: Cash", "Dispensing does not mean the medicine was given."];
  order.forEach((s, i) => { assert.ok(at(s) >= 0, "missing: " + s); if (i) assert.ok(at(s) > at(order[i - 1]), s + " is out of order"); });
  assert.doesNotMatch(t, /NOT YET CONFIRMED|NOT ACCEPTED/, "a confirmed receipt carries no warning");
});
test("one line per medicine, each with its own frequency; a missing frequency says to ask the pharmacist", () => {
  const r = base(); r.lines.push({ name: "Amoxicillin 250mg · Capsule", qty: 6, unit: "capsule", unitPrice: 50, lineTotal: 300 }, { name: "Cetirizine", qty: 1, unit: "strip", frequency: "" });
  const t = PCD.receiptText(r); assert.equal((t.match(/Frequency:/g) || []).length, 3);
  assert.equal((t.match(/Frequency: not stated, ask the pharmacist/g) || []).length, 2); assert.match(t, /Frequency: Every 8 hours, 15 doses/); assert.equal(PCD.FREQ_MISSING, "Frequency: not stated, ask the pharmacist");
});
test("condition B: not yet confirmed says so at the top AND at the bottom; refused says not accepted", () => {
  const p = PCD.receiptText(Object.assign(base(), { state: "pending" })), lines = p.split("\n");
  assert.equal((p.match(/NOT YET CONFIRMED by the server/g) || []).length, 2); assert.equal(lines[lines.length - 1], "NOT YET CONFIRMED by the server"); assert.ok(p.indexOf("NOT YET CONFIRMED") < p.indexOf("Paracetamol"));
  const r = PCD.receiptText(Object.assign(base(), { state: "refused", refusedReason: "stock no longer available" })); assert.equal((r.match(/NOT ACCEPTED by the server/g) || []).length, 2); assert.match(r, /stock no longer available/); assert.doesNotMatch(r, /NOT YET CONFIRMED/);
});
test("no price known: says so and never invents money; nothing paid says so; empty header lines are dropped", () => {
  const r = base(); r.bill = null; r.businessName = ""; r.phone = ""; const t = PCD.receiptText(r);
  assert.match(t, /TOTAL: not available on this device \(the price could not be read\)/); assert.doesNotMatch(t, /not priced|free|no charge/i, "never reads as free"); assert.doesNotMatch(t, /Paid:|Balance:/); assert.ok(t.startsWith("Falkenstein Branch\nMain Street 1\n\nReceipt:"));
  const c = base(); c.bill = { total: 500, paid: 0, balance: 500, method: "", statusText: "Not paid (on credit)" }; assert.match(PCD.receiptText(c), /Paid: 0\nBalance: 500\nPayment method: none \(nothing paid\)/);
});
test("the receipt number is the one the money rows carry (8 characters for new receipts)", () => {
  assert.equal(PCD.receiptNo("abcdef0123"), "D-ABCDEF01"); const ext = fs.readFileSync(__dirname + "/../pc-dispense-ext.js", "utf8");
  assert.ok(ext.includes('"D-" + String(rid).slice(0, 8).toUpperCase()')); assert.equal(PCD.receiptNo(null), "D-"); assert.equal(PCD.receiptNo("abcdef0123", "D-ABCDEF-C"), "D-ABCDEF", "an older receipt keeps its own number");
});
test("a receipt never says the medicine was administered", () => { assert.doesNotMatch(PCD.receiptText(base()), /administered|was given to the patient|taken/i); assert.match(PCD.RECEIPT_KEEP, /does not mean the medicine was given/); });
test("the receipt code does not call the device a phone", () => { const src = fs.readFileSync(__dirname + "/../pc-dispense.js", "utf8"), i = src.indexOf("receipt text (same layout"); assert.doesNotMatch(src.slice(i, i + 4200), /on this phone|to phone|save to phone|\bthe phone\b/i); });
