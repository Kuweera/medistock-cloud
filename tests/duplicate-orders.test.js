/* Developer 3, item 1: the "Same medicine already ordered" warning compares active ingredients, not dosage-form words.
   Uses the exact generic texts from the owner's stock list. Pure function test (no browser, no database). */
const test = require("node:test"), assert = require("node:assert/strict");
const PCD = require("../pc-dispense.js");
const PANADOL = { id: "d-panadol", name: "Panadol 500mg", generic: "Paracetamol Tablets" };
const CEFIX = { id: "d-cefix", name: "Cefixime 400mg", generic: "Cefixime Tablets 400mg BP" };
const AMOX = { id: "d-amox", name: "Amoxicillin 500mg", generic: "Amoxicillin Tablets" };
const draft = d => ({ medicineId: d.id, names: [d.name, d.generic] });
const order = (d, planId, extra) => Object.assign({ id: "o-" + d.id + "-" + planId, kind: "medicine", status: "active", planId, medicineId: d.id, medicineName: d.name, generic: d.generic }, extra || {});

test("Panadol 500mg then Cefixime 400mg: no warning, same plan and second plan", () => {
  assert.deepEqual(PCD.duplicateOrders(draft(CEFIX), [order(PANADOL, "plan1")]), []);
  assert.deepEqual(PCD.duplicateOrders(draft(CEFIX), [order(PANADOL, "plan2")]), []);
  assert.deepEqual(PCD.duplicateOrders(draft(PANADOL), [order(CEFIX, "plan1")]), []);
});
test("Panadol twice: warning (same stock item)", () => {
  const r = PCD.duplicateOrders(draft(PANADOL), [order(PANADOL, "plan1")]);
  assert.equal(r.length, 1); assert.equal(r[0].sameItem, true); assert.match(PCD.duplicateText(r[0]), /same medicine/);
  assert.equal(PCD.duplicateOrders(draft(PANADOL), [order(PANADOL, "plan2")]).length, 1, "also across plans");
});
test("Panadol then typed 'Paracetamol 500mg Tablets': warning that says it matched on paracetamol", () => {
  const typed = { medicineId: null, names: ["Paracetamol 500mg Tablets"] };
  const r = PCD.duplicateOrders(typed, [order(PANADOL, "plan1")]);
  assert.equal(r.length, 1); assert.deepEqual(r[0].matched, ["paracetamol"]); assert.equal(PCD.duplicateText(r[0]), "matched on: paracetamol");
});
test("Cefixime then Amoxicillin Tablets: no warning", () => {
  assert.deepEqual(PCD.duplicateOrders({ medicineId: null, names: ["Amoxicillin Tablets"] }, [order(CEFIX, "plan1")]), []);
  assert.deepEqual(PCD.duplicateOrders(draft(AMOX), [order(CEFIX, "plan1")]), []);
});
test("the old bug: two different tablets sharing only the word Tablets", () => {
  assert.deepEqual(PCD.ingredientWords(["Cefixime 400mg", "Cefixime Tablets 400mg BP"]), ["cefixime"]);
  assert.deepEqual(PCD.ingredientWords(["Panadol 500mg", "Paracetamol Tablets"]), ["panadol", "paracetamol"]);
});
test("combination product sharing one ingredient still warns", () => {
  const r = PCD.duplicateOrders({ medicineId: null, names: ["Amoxicillin and Clavulanate Tablets"] }, [order(AMOX, "plan1")]);
  assert.equal(r.length, 1); assert.deepEqual(r[0].matched, ["amoxicillin"]);
});
test("no usable ingredient word never warns; salt words and strengths are ignored", () => {
  assert.deepEqual(PCD.duplicateOrders({ medicineId: null, names: ["Tablets 500mg BP"] }, [order(PANADOL, "p"), order({ id: "x", name: "Tablets", generic: "" }, "p")]), []);
  assert.deepEqual(PCD.duplicateOrders({ medicineId: null, names: ["Ceftriaxone Sodium injection"] }, [order({ id: "y", name: "Ampicillin Sodium", generic: "Ampicillin Sodium for injection USP" }, "p")]), []);
});
test("only active medicine orders count; the order being changed is excluded by the caller", () => {
  assert.deepEqual(PCD.duplicateOrders(draft(PANADOL), [order(PANADOL, "p", { status: "stopped" }), order(PANADOL, "p", { kind: "procedure" })]), []);
  assert.deepEqual(PCD.duplicateOrders(null, null), []);
});
test("the ignore table is one object with named rows", () => { assert.ok(PCD.INGREDIENT_IGNORE.forms.includes("tablet") && PCD.INGREDIENT_IGNORE.pharmacopoeia.includes("usp")); });
test("'acid' alone does not match: Folic acid vs Ascorbic acid", () => {
  assert.deepEqual(PCD.ingredientWords(["Folic acid 5mg Tablets"]), ["folic"]);
  assert.deepEqual(PCD.duplicateOrders({ medicineId: "f", names: ["Folic Acid 5mg", "Folic Acid Tablets BP"] }, [order({ id: "a", name: "Ascorbic Acid 100mg", generic: "Ascorbic Acid Tablets" }, "p")]), []);
  assert.equal(PCD.duplicateOrders({ medicineId: null, names: ["Folic acid"] }, [order({ id: "f2", name: "Folic Acid 5mg", generic: "Folic Acid Tablets" }, "p")]).length, 1, "folic still matches folic");
});
test("'vitamin' and 'vit' do not match: Vitamin C vs Vitamin B12", () => {
  assert.deepEqual(PCD.duplicateOrders({ medicineId: "c", names: ["Vitamin C 500mg", "Vit C"] }, [order({ id: "b", name: "Vitamin B12 1000mcg", generic: "Vit B12 Tablets" }, "p")]), []);
  assert.deepEqual(PCD.ingredientWords(["Vitamin C", "Vit B12"]), []);
});
