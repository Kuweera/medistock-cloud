/* Developer 4, 3e: the seed proposals data file (docs/DEV4_3E_range-proposals.json). TEST of the FILE: it is data, never code.
   Every number in it comes from the Clinical Reference Range Evidence Proposal; these tests only check shape, safety and boundaries. */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const PCR = require("../pc-ranges.js"), PCO = require("../pc-obs.js"), PCA = require("../pc-ranges-admin.js");
const FILE = path.join(__dirname, "..", "docs", "DEV4_3E_range-proposals.json"), TXT = fs.readFileSync(FILE, "utf8"), J = JSON.parse(TXT);
const CTX = { businessId: "b", facilityId: "f", uid: "u", name: "n", ts: "TS", now: 1 };
const plan = PCA.planImport(TXT, CTX, new Set());
const P = key => J.proposals.find(p => p.key === key);
const rule = key => PCA.normalise("rule", P(key)).fields;
const approvedRange = p => Object.assign(PCA.normalise("range", p).fields, { approvalStatus: "approved", effectiveDate: "2026-01-01", rangeKey: p.key, version: 1 });
const age = (months, ranges, sid, unit) => { const d = new Date(Date.UTC(2026, 10, 29)); d.setUTCMonth(d.getUTCMonth() - months); return PCR.resolve({ subjectType: "vital", subjectId: sid, unit, patient: { sex: "male", dob: d.toISOString().slice(0, 10), dobPrecision: "exact" }, ranges, date: "2026-11-29" }); };

test("the file imports as 24 drafts, all valid, none approved, origin evidence_proposal", () => {
  assert.equal(plan.ok, true); assert.deepEqual(plan.counts, { create: 24, skip_exists: 0, invalid: 0 });
  plan.items.forEach(i => { assert.equal(i.data.approvalStatus, "draft"); assert.equal(i.data.origin, "evidence_proposal"); assert.equal(i.data.approvedBy, undefined); assert.equal(i.data.requiresAck === true, false, i.id + " must not require acknowledgement"); assert.notEqual(i.data.ruleType, "emergency"); });
  assert.equal(new Set(plan.items.map(i => i.id)).size, 24);
  const TAG = PCA.facilityTag(CTX.facilityId); assert.ok(plan.items.every(i => i.id === (i.kind === "range" ? "rr_" : "ar_") + TAG + "_" + i.data.proposal.key + "_v1"), "ids are facility tag + the file's own key");
  const other = PCA.planImport(TXT, Object.assign({}, CTX, { facilityId: "another_facility" }), new Set()); assert.equal(other.counts.create, 24); assert.equal(other.items.some(o => plan.items.some(i => i.id === o.id)), false, "a second facility importing the same file can never collide with the first");
  assert.equal(Math.max(...plan.items.map(i => (i.data.rangeKey || i.data.ruleKey).length)) <= 60, true);
});
test("a second import creates nothing (an id that exists in ANY status is skipped)", () => {
  const have = new Set(plan.items.map(i => i.coll + "/" + i.id)); assert.deepEqual(PCA.planImport(TXT, CTX, have).counts, { create: 0, skip_exists: 24, invalid: 0 });
});
test("review flags: pulse, systolic BP, fever, fast breathing and the pregnancy row need a decision; breathing normals, MUAC and SpO2 stay plain drafts", () => {
  const flagged = J.proposals.filter(p => p.reviewRequired).map(p => p.key), plain = J.proposals.filter(p => !p.reviewRequired).map(p => p.key);
  assert.equal(flagged.length, 16); assert.equal(plain.length, 8);
  J.proposals.filter(p => p.kind === "range" && (p.subjectId === "pulse" || p.subjectId === "bpSys")).forEach(p => assert.equal(p.reviewRequired, true, p.key));
  J.proposals.filter(p => p.subjectId === "temperatureC" || p.group === "fast_breathing" || p.key.includes("pregnancy")).forEach(p => assert.equal(p.reviewRequired, true, p.key));
  plain.forEach(k => assert.ok(/^(ucg2023_resp_rate|muac_|spo2_oxygen)/.test(k), k));
  plan.items.forEach(i => assert.equal(i.data.proposal.reviewRequired, P(i.data.proposal.key).reviewRequired === true));
});
test("fever: four site rows, methods are only axillary and rectal, ages 2 up to 60 months, no neonate row", () => {
  const f = J.proposals.filter(p => p.subjectId === "temperatureC"); assert.equal(f.length, 4);
  assert.deepEqual(f.map(p => p.method).sort(), ["axillary", "axillary", "rectal", "rectal"]);
  f.forEach(p => { assert.equal(p.minAgeMonths, 2); assert.equal(p.maxAgeMonths, 60); assert.match(p.boundaryNote, /software interpretation/); });
  assert.ok(!J.proposals.some(p => p.subjectId === "temperatureC" && p.minAgeMonths < 2));
  // a rectal 38.5 reading matches the 38.0 rule (site matches), and an axillary reading never matches a rectal rule
  const ctxOf = method => PCR.contextOf({ unit: "°C", patient: { sex: "male", dob: "2025-01-01", dobPrecision: "exact" }, method, date: "2026-11-29" });
  assert.equal(PCR.contextOf({ unit: "°C", method: "rectal" }).ctx.method, "rectal"); assert.ok(ctxOf("axillary").ctx.method !== "rectal");
});
test("MUAC: exactly 11.5 cm is moderate, not severe; 12.5 is neither; ages 6 up to 60 months; UCG wording kept as a source note", () => {
  const sam = rule("muac_child_sam_lt_11_5"), mam = rule("muac_child_mam_11_5_to_12_5");
  assert.equal(PCO.triggered(sam, 11.4), true); assert.equal(PCO.triggered(sam, 11.5), false);
  assert.equal(PCO.triggered(mam, 11.5), true); assert.equal(PCO.triggered(mam, 12.4), true); assert.equal(PCO.triggered(mam, 12.5), false);
  [sam, mam].forEach(r => { assert.equal(r.minAgeMonths, 6); assert.equal(r.maxAgeMonths, 60); assert.equal(r.unit, "cm"); });
  [P("muac_child_sam_lt_11_5"), P("muac_child_mam_11_5_to_12_5")].forEach(p => { assert.match(p.notes, /115 mm and below/); assert.match(p.notes, /not verified against the PDF/); assert.match(p.notes, /2026-11-25/); });
});
test("fast breathing: WHO >= screening rules, exact cut-off is positive, one age group each, UCG wording only as a note", () => {
  const g = J.proposals.filter(p => p.group === "fast_breathing"); assert.equal(g.length, 3);
  g.forEach(p => { assert.equal(p.ruleType, "screening"); assert.equal(p.operator, "gte"); assert.match(p.notes, /more than/); assert.match(p.notes, /not verified against the PDF/); });
  assert.deepEqual(g.map(p => [p.minAgeMonths, p.maxAgeMonths, p.value]), [[0, 2, 60], [2, 12, 50], [12, 60, 40]]);
  const r = rule("fast_breathing_imci_gte_50_2_to_12m"); assert.equal(PCO.triggered(r, 50), true); assert.equal(PCO.triggered(r, 49), false);
  assert.equal(PCA.ruleText(r).length > 0, true);
});
test("SpO2: below 90 (exactly 90 does not fire), below 94 only with emergency signs, pregnancy is text only with no number", () => {
  const a = rule("spo2_oxygen_indicated_lt_90"), b = rule("spo2_oxygen_indicated_lt_94_emergency_signs");
  assert.equal(PCO.triggered(a, 90), false); assert.equal(PCO.triggered(a, 89), true); assert.deepEqual(b.requireFlags, ["emergency_signs"]); assert.equal(b.ruleType, "alert"); assert.match(P("spo2_oxygen_indicated_lt_94_emergency_signs").boundaryNote, /emergency rule/);
  const pr = P("spo2_pregnancy_who_range_text_only"); assert.equal(pr.refMin, undefined); assert.equal(pr.refMax, undefined); assert.equal(pr.pregnancy, "pregnant"); assert.equal(pr.lactation, undefined);
  const mk = s => PCR.resolve({ subjectType: "vital", subjectId: "spo2", unit: "%", patient: { sex: "female", dob: "1995-01-01", dobPrecision: "exact" }, pregnancy: s, ranges: [approvedRange(pr)], date: "2026-11-29" });
  const yes = mk("pregnant"); assert.equal(yes.state, "range"); assert.equal(yes.min, null); assert.equal(yes.max, null); assert.equal(yes.flagAllowed, false); assert.equal(mk("not_pregnant").state, "unavailable");
});
test("UCG normals: 12 ranges, exact values as in the evidence table, month groups lower-inclusive and upper-exclusive", () => {
  const want = { pulse: [[120, 160], [100, 120], [80, 100], [60, 100]], bpSys: [[70, 90], [80, 90], [90, 110], [100, 120]], respRate: [[30, 40], [25, 30], [20, 25], [15, 20]] };
  const mins = [0, 12, 72, 156], maxs = [12, 72, 156, undefined];
  Object.keys(want).forEach(sid => { const rs = J.proposals.filter(p => p.kind === "range" && p.subjectId === sid && p.key.startsWith("ucg2023_")); assert.equal(rs.length, 4);
    rs.forEach((p, i) => { assert.deepEqual([p.refMin, p.refMax], want[sid][i]); assert.equal(p.minAgeMonths, mins[i]); assert.equal(p.maxAgeMonths, maxs[i]); assert.match(p.boundaryNote, /SOFTWARE INTERPRETATION/); assert.match(p.source, /printed p\. 7/); assert.ok(p.supplementarySources.length === 3); }); });
  const rs = J.proposals.filter(p => p.subjectId === "pulse" && p.kind === "range").map(approvedRange);
  const at = m => { const r = age(m, rs, "pulse", "/min"); return r.min + "-" + r.max; };
  assert.equal(at(11), "120-160"); assert.equal(at(12), "100-120"); assert.equal(at(71), "100-120"); assert.equal(at(72), "80-100"); assert.equal(at(155), "80-100"); assert.equal(at(156), "60-100");
});
const approvedRule = p => Object.assign(PCA.normalise("rule", p).fields, { approvalStatus: "approved", effectiveDate: "2026-01-01", ruleKey: p.key, version: 1 });
const interp = (key, raw, unit, months, extra) => { const d = new Date(Date.UTC(2026, 10, 29)); d.setUTCMonth(d.getUTCMonth() - months); return PCO.interpret(Object.assign({ key, raw: String(raw), unit, patient: { sex: "male", dob: d.toISOString().slice(0, 10), dobPrecision: "exact" }, date: "2026-11-29" }, extra)); };
test("nothing is used before approval: drafts give no range and no alert (with a positive control after approval)", () => {
  const dr = plan.items.filter(i => i.kind === "range").map(i => Object.assign({}, i.data)), dl = plan.items.filter(i => i.kind === "rule").map(i => Object.assign({}, i.data));
  assert.equal(age(24, dr, "pulse", "/min").state, "unavailable");
  [["respRate", 70, "/min", 3], ["muacCm", 11.4, "cm", 24], ["spo2", 85, "%", 300]].forEach(([k, v, u, m]) => { const o = interp(k, v, u, m, { ranges: dr, alerts: dl }); assert.equal(o.alerts.length, 0, k); assert.notEqual(o.state, "normal"); });
  const al = J.proposals.filter(p => p.kind === "alert_rule").map(approvedRule);
  assert.ok(interp("respRate", 70, "/min", 3, { ranges: [], alerts: al }).alerts.length >= 1, "positive control: an approved rule fires");
});
test("approved MUAC bands never raise a rule conflict; 11.5 shows moderate only", () => {
  const al = J.proposals.filter(p => p.subjectId === "muacCm").map(approvedRule), at = v => interp("muacCm", v, "cm", 24, { ranges: [], alerts: al });
  assert.deepEqual(at(11.4).alerts.map(a => a.ruleKey), ["muac_child_sam_lt_11_5"]); assert.deepEqual(at(11.5).alerts.map(a => a.ruleKey), ["muac_child_mam_11_5_to_12_5"]); assert.equal(at(12.5).alerts.length, 0);
  [11.4, 11.5, 12.4].forEach(v => assert.equal(at(v).details.some(d => /disagree/.test(d)), false));
  assert.equal(interp("muacCm", 11.4, "cm", 3, { ranges: [], alerts: al }).alerts.length, 0, "under 6 months: not covered");
  assert.equal(interp("muacCm", 11.4, "cm", 60, { ranges: [], alerts: al }).alerts.length, 0, "60 months: not covered");
});
test("approved fever rules: matched by site only; both tiers fire together without a conflict; an unrecorded site is context required", () => {
  const al = J.proposals.filter(p => p.subjectId === "temperatureC").map(approvedRule), at = (v, method) => interp("temperatureC", v, "°C", 24, { ranges: [], alerts: al, ctx: method ? { method } : {} });
  assert.deepEqual(at(38.7, "axillary").alerts.map(a => a.ruleKey).sort(), ["fever_axillary_high_gte_38_5", "fever_axillary_screen_gte_37_5"]); assert.equal(at(38.7, "axillary").details.some(d => /disagree/.test(d)), false);
  assert.deepEqual(at(38.5, "rectal").alerts.map(a => a.ruleKey), ["fever_rectal_core_gte_38_0"]);   // a rectal 38.5 is above 38.0 but below 39.0
  assert.equal(at(38.5, "oral").alerts.length, 0); assert.notEqual(at(38.5, "oral").state, "normal");
  const none = at(39.5, ""); assert.equal(none.state, "context_required"); assert.ok(none.needs.length >= 1, "the site is asked for, not guessed"); assert.notEqual(none.state, "critical_alert"); assert.notEqual(none.state, "normal");
});
test("approved SpO2 rules: 90 does not fire; emergency signs use the 94 rule; not stated means the 94 rule is only a possibility", () => {
  const al = J.proposals.filter(p => p.subjectId === "spo2" && p.kind === "alert_rule").map(approvedRule), at = (v, fl) => interp("spo2", v, "%", 300, { ranges: [], alerts: al, ctx: fl ? { flags: fl } : {} });
  assert.equal(at(90, { emergency_signs: false }).alerts.length, 0); assert.equal(at(89, { emergency_signs: false }).alerts.length, 1);
  assert.deepEqual(at(93, { emergency_signs: true }).alerts.map(a => a.ruleKey), ["spo2_oxygen_indicated_lt_94_emergency_signs"]); assert.equal(at(93, { emergency_signs: false }).alerts.length, 0);
  assert.equal(at(93, null).state, "context_required"); assert.ok(at(93, null).needs.length >= 1); assert.match(at(93, null).statusLine, /If it applies/);
});
test("approved fast-breathing rules: one age group each, exact cut-offs positive, a screen is never critical", () => {
  const al = J.proposals.filter(p => p.group === "fast_breathing").map(approvedRule), at = (v, m) => interp("respRate", v, "/min", m, { ranges: [], alerts: al });
  assert.equal(at(50, 5).alerts.length, 1); assert.equal(at(49, 5).alerts.length, 0); assert.equal(at(60, 1).alerts.length, 1); assert.equal(at(59, 1).alerts.length, 0); assert.equal(at(40, 12).alerts.length, 1); assert.equal(at(50, 2).alerts.length, 1); assert.equal(at(50, 12).alerts.length, 1);
  [at(60, 1), at(50, 5), at(40, 12)].forEach(o => { assert.equal(o.requiresAck, false); assert.notEqual(o.state, "critical_alert"); assert.equal(o.alerts[0].level, "screening"); });
  assert.equal(at(100, 60).alerts.length, 0, "5 years and older: not covered");
});
test("not-configured list is data for display only: it creates no record and carries no numbers", () => {
  assert.ok(plan.notConfigured.length >= 10); plan.notConfigured.forEach(x => { assert.ok(x.name); assert.equal(/\d+(\.\d+)?\s*(cm|mm|%|mmHg|\/min|bpm|breaths)/i.test(x.name + " " + x.reason), false, x.name); });
  const j2 = JSON.parse(TXT); j2.notConfigured = "nope"; assert.deepEqual(PCA.planImport(JSON.stringify(j2), CTX, new Set()).notConfigured, []);
  assert.equal(plan.items.length, 24);
});
test("no clinical value from the file is hard-coded in app code, sw.js or a page", () => {
  const root = path.join(__dirname, ".."), code = ["pc-ranges.js", "pc-ranges-admin.js", "pc-obs.js", "sw.js", "investigations.html"].map(f => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
  assert.equal(/DEV4_3E|ucg2023_|fast_breathing_imci|muac_child_/.test(code), false);
  assert.equal(/\b115\s*mm\b|11\.5\b/.test(code.replace(/\/\*[\s\S]*?\*\//g, "")), false);
});
