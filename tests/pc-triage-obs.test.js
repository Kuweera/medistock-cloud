/* Developer 4: the visit-screen helpers (pc-triage-obs.js). Pure logic only: the page is checked in tests/encounter-obs-check.js (in-memory stand-in). */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const PCTO = require("../pc-triage-obs.js"), PCO = require("../pc-obs.js"), PCR = require("../pc-ranges.js"), PCA = require("../pc-ranges-admin.js");
const J = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "docs", "DEV4_3E_range-proposals.json"), "utf8"));
const approvedR = p => Object.assign(PCA.normalise("range", p).fields, { approvalStatus: "approved", effectiveDate: "2026-01-01", rangeKey: p.key, version: 1, id: "rr_" + p.key + "_v1" });
const approvedA = p => Object.assign(PCA.normalise("rule", p).fields, { approvalStatus: "approved", effectiveDate: "2026-01-01", ruleKey: p.key, version: 1, id: "ar_" + p.key + "_v1" });
const RANGES = J.proposals.filter(p => p.kind === "range").map(approvedR), ALERTS = J.proposals.filter(p => p.kind === "alert_rule").map(approvedA);
const child24 = { patientSex: "male", patientDob: "2024-11-15", patientDobPrecision: "exact" };   // about 24 months on 2026-11-29
const run = (values, ctx, enc) => PCTO.interpretAll({ values, patient: PCTO.patientOf(enc || child24), ctx, ranges: RANGES, alerts: ALERTS, date: "2026-11-29" });
const TEST_ACK_RULE = { subjectType: "vital", subjectId: "pulse", unit: "/min", operator: "gt", value: 200, ruleType: "emergency", allAges: true, requiresAck: true, message: "TEST emergency message", approvalStatus: "approved", effectiveDate: "2026-01-01", ruleKey: "test_ack", version: 3, id: "ar_test_ack_v3", sourceTitle: "TEST source" };

test("patientOf uses the demographics on the visit record (works for a patient shared from another facility)", () => {
  assert.deepEqual(PCTO.patientOf(child24), { sex: "male", dob: "2024-11-15", dobPrecision: "exact", dobApprox: undefined });
  assert.deepEqual(PCTO.patientOf(null), { sex: undefined, dob: undefined, dobPrecision: undefined, dobApprox: undefined });
});
test("ctxOf: only what the nurse chose; 'not stated' is omitted, never guessed; emergency signs no/yes", () => {
  assert.deepEqual(PCTO.ctxOf({}), {}); assert.deepEqual(PCTO.ctxOf({ method: "", emergency: "", pregnancy: "", breathing: "" }), {});
  assert.deepEqual(PCTO.ctxOf({ method: "axillary", emergency: "yes", pregnancy: "pregnant", breathing: "crying" }), { method: "axillary", flags: { emergency_signs: true }, pregnancy: "pregnant", breathingState: "crying" });
  assert.deepEqual(PCTO.ctxOf({ emergency: "no" }), { flags: { emergency_signs: false } });
  assert.deepEqual(PCTO.ctxOf({ method: "teeth", pregnancy: "maybe", breathing: "asleep", emergency: "perhaps" }), {}, "values outside the lists are dropped");
  ["axillary", "rectal", "oral", "ear", "forehead", "other"].forEach(m => assert.equal(PCTO.ctxOf({ method: m }).method, m));
});
test("clean: no null, no undefined, no empty string, array or map anywhere; 0 and false stay", () => {
  const c = PCTO.clean({ a: null, b: undefined, c: "", d: [], e: {}, f: 0, g: false, h: [{ x: null }, { y: 1 }], i: { j: null, k: "z" } });
  assert.deepEqual(c, { f: 0, g: false, h: [{ y: 1 }], i: { k: "z" } });
  const r = run({ temperatureC: 38.7, spo2: 93, respRate: 70 }, { method: "axillary" });
  (function walk(v) { assert.notEqual(v, null); assert.notEqual(v, undefined); if (v && typeof v === "object") Object.keys(v).forEach(k => walk(v[k])); })(r.interp);
});
test("interpretAll: one entry per entered measurement, glucose and weight are never interpreted, keys within the rules' limit", () => {
  const r = run({ temperatureC: 38.7, pulse: 100, bpSys: 90, bpDia: 60, respRate: 30, spo2: 97, muacCm: 12.9, weightKg: 12, heightCm: 80, glucose: 5 }, { method: "axillary" });
  assert.deepEqual(Object.keys(r.interp).sort(), ["bpDia", "bpSys", "muacCm", "pulse", "respRate", "spo2", "temperatureC"]); assert.ok(Object.keys(r.interp).length <= 20);
  assert.deepEqual(Object.keys(run({ weightKg: 12, heightCm: 80, glucose: 5 }).interp), []); assert.deepEqual(Object.keys(run({}).interp), []);
});
test("the interpretation follows the rules: MUAC, fever by site, emergency signs, fast breathing; unknown context is asked for, never guessed", () => {
  assert.equal(run({ muacCm: 11.4 }).results.muacCm.alerts[0].ruleKey, "muac_child_sam_lt_11_5"); assert.equal(run({ muacCm: 11.5 }).results.muacCm.alerts[0].ruleKey, "muac_child_mam_11_5_to_12_5");
  const noSite = run({ temperatureC: 39.5 }); assert.equal(noSite.results.temperatureC.state, "context_required"); assert.notEqual(noSite.results.temperatureC.state, "normal");
  assert.equal(run({ temperatureC: 38.7 }, { method: "axillary" }).results.temperatureC.alerts.length, 2); assert.equal(run({ temperatureC: 38.7 }, { method: "oral" }).results.temperatureC.alerts.length, 0);
  assert.equal(run({ spo2: 93 }, { flags: { emergency_signs: true } }).results.spo2.alerts.length, 1); assert.equal(run({ spo2: 93 }).results.spo2.state, "context_required");
  const infant = { patientSex: "female", patientDob: "2026-06-29", patientDobPrecision: "exact" }; assert.equal(run({ respRate: 55 }, {}, infant).results.respRate.alerts[0].ruleType, "screening");
});
test("a saved snapshot names its source and version (so the record says where the number came from)", () => {
  const s = run({ muacCm: 11.4, pulse: 105 }).interp; assert.match(s.muacCm.alerts[0].source, /eLENA|WHO/); assert.equal(s.muacCm.alerts[0].version, 1);
  assert.match(s.pulse.rangeSource, /Uganda Clinical Guidelines, version 2023/); assert.equal(s.pulse.rangeVersion, 1); assert.ok(s.pulse.rangeSource.length <= 160); assert.ok(s.muacCm.alerts[0].source.length <= 160);
});
test("triageFields: only what has content; limits of the rules are checked", () => {
  assert.deepEqual(PCTO.triageFields({}), {}); assert.deepEqual(PCTO.triageFields({ interp: {}, ctx: {}, repeatOf: "" }), {});
  const f = PCTO.triageFields({ interp: { pulse: { state: "normal" } }, ctx: { method: "rectal" }, repeatOf: "tri1" }); assert.deepEqual(Object.keys(f), ["interp", "ctx", "repeatOf"]); assert.equal(PCTO.fieldsProblem(f), null);
  assert.match(PCTO.fieldsProblem({ repeatOf: "x".repeat(101) }), /repeatOf/); assert.match(PCTO.fieldsProblem({ interp: Object.fromEntries(Array.from({ length: 21 }, (_, i) => ["k" + i, { a: 1 }])) }), /interp/);
});
test("acknowledgement: nothing needs one in the seed; a rule that requires it produces ack items, and the ack documents match the v33 rule", () => {
  assert.equal(run({ temperatureC: 40, muacCm: 10, spo2: 80, respRate: 90 }, { method: "axillary", flags: { emergency_signs: true } }).needsAck, false, "no seed rule requires acknowledgement");
  const r = PCTO.interpretAll({ values: { pulse: 230 }, patient: PCTO.patientOf(child24), ctx: {}, ranges: [], alerts: [TEST_ACK_RULE], date: "2026-11-29" });
  assert.equal(r.needsAck, true); assert.equal(r.results.pulse.state, "critical_alert"); assert.deepEqual(r.ackItems, [{ measure: "pulse", ruleId: "ar_test_ack_v3", ruleVersion: 3, level: "critical", message: "TEST emergency message" }]);
  const d = PCTO.ackDocs("tri9", r.ackItems, { id: "uidA", name: "Nurse A", now: 1700 }, "  seen  "); assert.equal(d.length, 1); assert.equal(d[0].id, "ack_tri9_pulse");
  assert.deepEqual(d[0].data, { triageId: "tri9", measure: "pulse", level: "critical", ruleId: "ar_test_ack_v3", ruleVersion: 3, ackBy: "uidA", ackByName: "Nurse A", ackAt: 1700, note: "seen" }); assert.ok(Number.isInteger(d[0].data.ruleVersion));
  assert.equal("note" in PCTO.ackDocs("t", r.ackItems, { id: "u" }, "   ")[0].data, false, "no empty note"); assert.equal(PCTO.ackDocs("t", r.ackItems, { id: "u" }, "x".repeat(400))[0].data.note.length, 300);
  assert.throws(() => PCTO.ackDocs("", r.ackItems, { id: "u" })); assert.throws(() => PCTO.ackDocs("t", r.ackItems, {}));
});
test("a saved record needs acknowledgement until its ack document exists; read from the STORED interp, never recomputed", () => {
  const r = PCTO.interpretAll({ values: { pulse: 230 }, patient: PCTO.patientOf(child24), ctx: {}, ranges: [], alerts: [TEST_ACK_RULE], date: "2026-11-29" }), t = { id: "triA", interp: r.interp };
  assert.deepEqual(PCTO.unacknowledged(t, []).map(x => x.measure), ["pulse"]); assert.deepEqual(PCTO.unacknowledged(t, [{ id: "ack_triA_pulse" }]), []); assert.deepEqual(PCTO.unacknowledged(t, [{ id: "ack_OTHER_pulse" }]).map(x => x.measure), ["pulse"]);
  assert.deepEqual(PCTO.unacknowledged({ id: "old" }, []), [], "a record without interp (before this feature) needs nothing"); assert.deepEqual(PCTO.unacknowledged(null, []), []);
  // changing the rules later does not change what the record says
  const before = JSON.stringify(PCTO.lines(t.interp)); assert.equal(JSON.stringify(PCTO.lines(JSON.parse(JSON.stringify(t.interp)))), before);
});
test("lines: shown from the stored interp with source and version; empty record gives nothing", () => {
  const L = PCTO.lines(run({ pulse: 105, muacCm: 11.4 }).interp); assert.deepEqual(L.map(x => x.key), ["pulse", "muacCm"]);
  assert.match(L[0].source, /Uganda Clinical Guidelines, version 2023.*\(version 1\)/); assert.equal(L[0].label, "Pulse"); assert.equal(L[1].alerts[0].level, "moderate"); assert.match(L[1].alerts[0].source, /\(version 1\)/);
  assert.deepEqual(PCTO.lines(null), []); assert.deepEqual(PCTO.lines({}), []);
});
test("loadState: an interpretation is shown or stored only when the ranges were really read", () => {
  assert.equal(PCTO.loadState({ ranges: "ready", alerts: "ready" }).ok, true);
  ["loading", "unconfirmed", "error", undefined].forEach(x => { assert.equal(PCTO.loadState({ ranges: x, alerts: "ready" }).ok, false); assert.equal(PCTO.loadState({ ranges: "ready", alerts: x }).ok, false); });
  assert.match(PCTO.loadState({ ranges: "error", alerts: "ready" }).message, /could not be read/); assert.match(PCTO.loadState({ ranges: "unconfirmed", alerts: "ready" }).message, /not available on this device/); assert.match(PCTO.loadState({}).message, /Loading/);
});
test("no clinical value or message is written in the helper file", () => {
  const code = fs.readFileSync(path.join(__dirname, "..", "pc-triage-obs.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""); assert.equal(/\b(37\.5|38\.5|11\.5|12\.5|94|90)\b/.test(code), false);
});

test("engineCtx: for a MALE patient pregnancy and breastfeeding are settled by the recorded sex (used to calculate, never stored); for a female patient or a child nothing is inferred", () => {
  assert.deepEqual(PCTO.engineCtx({}, { patientSex: "male" }), { pregnancy: "not_pregnant", lactation: "not_lactating" }); assert.deepEqual(PCTO.engineCtx({ method: "axillary" }, { patientSex: "male" }), { method: "axillary", pregnancy: "not_pregnant", lactation: "not_lactating" });
  assert.deepEqual(PCTO.engineCtx({}, { patientSex: "female" }), {}); assert.deepEqual(PCTO.engineCtx({ pregnancy: "pregnant" }, { patientSex: "female" }), { pregnancy: "pregnant" }); assert.deepEqual(PCTO.engineCtx({}, {}), {}); assert.deepEqual(PCTO.engineCtx(null, null), {});
  const st = { method: "oral" }; PCTO.engineCtx(st, { patientSex: "male" }); assert.deepEqual(st, { method: "oral" }, "the stated ctx is not changed");
  const male = PCTO.interpretAll({ values: { spo2: 93 }, patient: PCTO.patientOf({ patientSex: "male", patientDob: "1990-01-01", patientDobPrecision: "exact" }), ctx: PCTO.engineCtx({ flags: { emergency_signs: false } }, { patientSex: "male" }), ranges: RANGES, alerts: ALERTS, date: "2026-11-29" });
  assert.equal(/not stated/i.test(male.results.spo2.statusLine + male.results.spo2.referenceLine), false, "a man's SpO2 is not asked about pregnancy: it says no range covers him, which is the truth"); assert.equal(male.results.spo2.needs.length, 0); assert.equal(male.results.spo2.snapshot.pregnancy, "not_pregnant");
  const fem = PCTO.interpretAll({ values: { spo2: 93 }, patient: PCTO.patientOf({ patientSex: "female", patientDob: "1990-01-01", patientDobPrecision: "exact" }), ctx: PCTO.engineCtx({ flags: { emergency_signs: false } }, { patientSex: "female" }), ranges: RANGES, alerts: ALERTS, date: "2026-11-29" });
  assert.match(fem.results.spo2.statusLine + fem.results.spo2.referenceLine, /pregnan/i, "for a woman it is still asked"); assert.ok(fem.results.spo2.needs.length >= 1);
});
