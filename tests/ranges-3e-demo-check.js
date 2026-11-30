/* Developer 4, 3e: the planned demonstration (approve, reject, edit and approve, supersede, overlap warning, custom rule, self-approval, offline and a second device),
   run in Chromium on a phone (390x844) and a desktop (1280x800) size with the REAL data file docs/DEV4_3E_range-proposals.json.
   IMPORTANT: this runs against an IN-MEMORY Firestore stand-in (tests/lab-harness.html). It is NOT real Firebase, NOT the real security rules, NOT a real device and NOT the real offline queue.
   TEST edits made during the demonstration (limits typed by the "reviewer") are invented to exercise the screen; they are not clinical values and are never saved to the data file.
   Run: python3 -m http.server 8765 (repo root), then node tests/ranges-3e-demo-check.js [outdir] */
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const PCO = require("../pc-obs.js"), PCA = require("../pc-ranges-admin.js");
const TAG = PCA.facilityTag("shop1"), RID = k => "rr_" + TAG + "_" + k, AID = k => "ar_" + TAG + "_" + k;   // imported ids carry a per-facility tag (so two facilities can import the same file)
const OUT = process.argv[2] || ".", FILE = fs.readFileSync(path.join(__dirname, "..", "docs", "DEV4_3E_range-proposals.json")), TODAY = "2026-11-29";
const errors = [], log = [];
const ok = m => { log.push(m); console.log("  ok: " + m); };
const dobFor = months => { const d = new Date(Date.UTC(2026, 10, 29)); d.setUTCMonth(d.getUTCMonth() - months); return d.toISOString().slice(0, 10); };
const strip = d => { const o = Object.assign({}, d); delete o._id; o.id = d._id; return o; };
const interp = (key, raw, unit, months, ranges, alerts, ctx) => PCO.interpret({ key, raw: String(raw), unit, patient: { sex: "male", dob: dobFor(months), dobPrecision: "exact" }, date: TODAY, ranges: ranges.map(strip), alerts: alerts.map(strip), ctx: ctx || {} });
const wait = (p, ms = 350) => p.waitForTimeout(ms);

async function device(browser, vp, name, uid, seed, tag, rules) {
  const context = await browser.newContext({ viewport: vp }), page = await context.newPage();
  page.on("pageerror", e => errors.push(tag + " " + name + ": " + String(e))); page.on("dialog", d => d.accept());
  if (seed) await page.addInitScript(s => { window.__seed = s; }, seed);
  await page.goto("http://localhost:8765/tests/lab-harness.html?page=catalogue&uid=" + uid + (rules ? "&rules=" + rules : ""));
  const f = page.frameLocator("#f"); await f.locator("#tabRanges").waitFor(); await f.locator("#tabRanges").click(); await wait(page, 500);
  const d = { page, f, uid, name, tag, db: (fn, ...a) => page.evaluate(([fn, a]) => window.__db[fn](...a), [fn, a]),
    shot: n => page.screenshot({ path: path.join(OUT, "3e-" + tag + "-" + n + ".png") }),
    noSideways: async () => assert.equal(await f.locator("html").evaluate(e => e.scrollWidth <= e.clientWidth + 1), true, tag + " " + name + ": sideways scrolling"),
    kind: async k => { await f.locator(k === "rule" ? "#kRule" : "#kRange").click(); await wait(page, 250); },
    importFile: async () => { await f.locator("#rFile").setInputFiles({ name: "DEV4_3E_range-proposals.json", mimeType: "application/json", buffer: FILE }); await wait(page, 900); },
    all: async () => ({ ranges: await d.db("all", "pc_reference_ranges"), rules: await d.db("all", "pc_alert_rules") }) };
  return d;
}
async function approve(d, id, o) {
  /* The reviewer chooses the effective day ON THE APPROVE FORM (an imported draft has none). Editing first is only for the "edit then approve" step, and it does not set the date. */
  o = o || {}; if (o.edit) { await d.f.locator('[data-ract=edit][data-rid="' + id + '"]').click(); await o.edit(d.f); await d.f.locator("#rSaveBtn").click(); await wait(d.page, 450); }
  await d.f.locator('[data-ract=approve][data-rid="' + id + '"]').click(); if (o.warn) await o.warn(d.f);
  await d.f.locator("#rAEff").fill(o.eff || TODAY); await d.f.locator("#rCred").fill("TEST reviewer role (stand-in)"); await d.f.locator("#rAGo").click(); await wait(d.page, 450);
}

(async () => {
  const browser = await chromium.launch();
  for (const [tag, vp] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]]) {
    console.log("== " + tag + " " + vp.width + "x" + vp.height);
    // ---- 0. A imports the file: preview, not-configured list, 24 drafts, none approved
    const A = await device(browser, vp, "Importer A", "imp1", null, tag);
    await A.f.locator("#rImportBtn").waitFor(); assert.equal(await A.f.locator("#rImportBtn").isVisible(), true);
    await A.importFile(); let t = await A.f.locator("#rImpBody").innerText();
    assert.match(t, /24 in the file\. Drafts to create: 24\. Already there: 0\. Not imported: 0/); assert.match(t, /Not configured \(14\)/); assert.match(t, /No record is created and nothing is shown as normal/); assert.match(await A.f.locator("#rImpGo").innerText(), /Create 24 drafts/);
    await A.shot("0-import-preview"); await A.noSideways();
    await A.f.locator("#rImpGo").click(); await wait(A.page, 600);
    let st = await A.all(); assert.equal(st.ranges.length, 13); assert.equal(st.rules.length, 11);
    [].concat(st.ranges, st.rules).forEach(x => { assert.equal(x.approvalStatus, "draft"); assert.equal(x.origin, "evidence_proposal"); assert.equal(x.approvedBy, undefined); assert.equal(x.createdBy, "imp1"); assert.ok(x.proposal && x.proposal.source && x.proposal.sourceMap.length >= 1); });
    assert.ok((await A.db("all", "pc_audit_logs")).some(a => a.action === "ranges.import")); ok("import: 13 ranges + 11 alert rules, all drafts, origin evidence_proposal, importer recorded, audit written");
    // ---- 1. importing the same file again creates nothing
    await A.importFile(); t = await A.f.locator("#rImpBody").innerText(); assert.match(t, /Drafts to create: 0\. Already there: 24/); assert.equal(await A.f.locator("#rImpGo").isVisible(), false);
    st = await A.all(); assert.equal(st.ranges.length + st.rules.length, 24); ok("re-import: 0 created, 24 skipped");
    await A.f.locator("#rImpCancel").click();
    // ---- 2. drafts do nothing: no range, no alert, never "normal"; an observation saved now is "no interpretation" and is kept
    let o = interp("muacCm", 11.4, "cm", 24, st.ranges, st.rules); assert.equal(o.alerts.length, 0); assert.notEqual(o.state, "normal"); assert.equal(o.state, "pending_review");
    o = interp("pulse", 130, "/min", 6, st.ranges, st.rules); assert.equal(o.state, "pending_review"); assert.notEqual(o.state, "normal");
    const early = interp("pulse", 130, "/min", 6, st.ranges, st.rules).snapshot, trg = { businessId: "biz1", facilityId: "shop1", patientId: "p1", pulse: 130, status: "active", interp: { pulse: early } };
    await A.db("add", "pc_triage", "tEarly", trg); ok("drafts only: no range, no alert, state pending_review (never normal); early observation stored with state " + early.state);
    // ---- 3. B reviews
    const B = await device(browser, vp, "Reviewer B", "rev1", await A.db("dump"), tag);
    await B.f.locator("#rList").waitFor(); assert.match(await B.f.locator("#rList").innerText(), /Clinician decision needed/); assert.match(await B.f.locator("#rList").innerText(), /Evidence status: UCG VALUES - DRAFT - PRIORITY REVIEW/);
    assert.equal(await B.f.locator("#rImportBtn").isVisible(), true);   // B also holds ranges.manage
    await B.shot("1-review-list-ranges"); await B.noSideways();
    // 3a. approve: MUAC severe and moderate (alert rules)
    await B.kind("rule"); await B.shot("2-review-list-rules");
    await approve(B, AID("muac_child_sam_lt_11_5_v1")); await approve(B, AID("muac_child_mam_11_5_to_12_5_v1"));
    st = await B.all(); const sam = st.rules.find(x => x._id === AID("muac_child_sam_lt_11_5_v1"));
    assert.equal(sam.approvalStatus, "approved"); assert.equal(sam.approvedBy, "rev1"); assert.equal(sam.selfApproved, false); assert.match(sam.reviewerCredential, /TEST reviewer/); assert.equal(sam.createdBy, "imp1"); assert.equal(sam.proposal.reviewRequired, false);
    assert.match(await B.f.locator("#rList").innerText(), /Approved by a second person/); await B.f.locator("#rList").scrollIntoViewIfNeeded(); await B.shot("3-approved-muac");
    const m = v => interp("muacCm", v, "cm", 24, st.ranges, st.rules).alerts.map(a => a.ruleKey.replace(TAG + "_", ""));
    assert.deepEqual(m(11.4), ["muac_child_sam_lt_11_5"]); assert.deepEqual(m(11.5), ["muac_child_mam_11_5_to_12_5"]); assert.deepEqual(m(12.5), []);
    assert.notEqual(interp("muacCm", 12.5, "cm", 24, st.ranges, st.rules).state, "normal"); assert.equal(interp("muacCm", 11.4, "cm", 3, st.ranges, st.rules).alerts.length, 0);
    ok("approve: second person, credential kept; 11.4 cm severe, exactly 11.5 cm moderate only, 12.5 cm nothing (and not 'normal'); under 6 months not covered");
    // ---- 4. reject: the 39.0 rectal row stays, with the reason, never active, never re-created
    await B.f.locator('[data-ract=reject][data-rid="' + AID("fever_rectal_high_gte_39_0_v1") + '"]').click(); await B.f.locator("#rAGo").click(); await wait(B.page); assert.match(await B.f.locator("#rAMsg").innerText(), /reason/i);
    await B.f.locator("#rReasonTxt").fill("TEST: reviewer does not accept this row yet"); await B.f.locator("#rAGo").click(); await wait(B.page, 450);
    st = await B.all(); const rj = st.rules.find(x => x._id === AID("fever_rectal_high_gte_39_0_v1")); assert.equal(rj.approvalStatus, "rejected"); assert.equal(rj.rejectedBy, "rev1"); assert.match(rj.rejectedReason, /does not accept/); assert.equal(rj.proposal.value, 39);
    assert.match(await B.f.locator("#rList").innerText(), /Rejected: TEST/); await B.shot("4-rejected");
    o = interp("temperatureC", 40, "°C", 24, st.ranges, st.rules, { method: "rectal" }); assert.equal(o.alerts.length, 0); assert.notEqual(o.state, "normal"); ok("reject: kept with reason and reviewer, gives no alert, not normal");
    // ---- 5. edit and approve a UCG pulse row (TEST limit); the original proposal stays
    await B.kind("range"); const pid = RID("ucg2023_pulse_under_1y_v1"); assert.match(await B.f.locator('[data-rid="' + pid + '"]').first().evaluate(e => e.closest(".op").innerText), /120 to 160/);
    await approve(B, pid, { edit: async f => { await f.locator("#rRefMax").fill("150"); await f.locator("#rReason").fill("TEST: edit demonstration, not a clinical value").catch(() => {}); } });
    st = await B.all(); const ed = st.ranges.find(x => x._id === pid); assert.equal(ed.approvalStatus, "approved"); assert.equal(ed.refMax, 150); assert.equal(ed.proposal.refMax, 160); assert.equal(ed.proposal.refMin, 120); assert.equal(ed.origin, "evidence_proposal"); assert.equal(ed.effectiveDate, TODAY);
    o = interp("pulse", 155, "/min", 6, st.ranges, st.rules); assert.equal(o.state, "outside_reference"); assert.equal(o.alerts.length, 0, "a reference interval never raises an alert");
    ok("edit and approve: approved limits are the edited ones; the original proposal (120 to 160) is untouched; origin unchanged; no alert from a reference interval");
    // ---- 6. supersede: observation saved under version 1 keeps version 1
    const v1obs = interp("pulse", 140, "/min", 6, st.ranges, st.rules); assert.equal(v1obs.snapshot.rangeVersion, 1); await B.db("add", "pc_triage", "tV1", { businessId: "biz1", facilityId: "shop1", patientId: "p1", pulse: 140, status: "active", interp: { pulse: v1obs.snapshot } });
    const before = { early: await B.db("get", "pc_triage", "tEarly"), v1: await B.db("get", "pc_triage", "tV1") }, w0 = (await B.db("all", "pc_triage")).length;
    await B.f.locator('[data-ract=version][data-rid="' + pid + '"]').click(); assert.match(await B.f.locator("#rFTitle").innerText(), /v2/); await B.f.locator("#rRefMax").fill("155"); await B.f.locator("#rEff").fill(TODAY); await B.f.locator("#rReason").fill("TEST: supersede demonstration"); await B.f.locator("#rSaveBtn").click(); await wait(B.page, 450);
    await B.f.locator("#rStatus").selectOption("draft"); await B.f.locator('[data-ract=approve][data-rid="' + RID("ucg2023_pulse_under_1y_v2") + '"]').click(); assert.match(await B.f.locator("#rAWarn").innerText(), /replaces the version now in use/);
    await B.f.locator("#rCred").fill("TEST reviewer role (stand-in)"); await B.f.locator("#rAGo").click(); await wait(B.page, 450); await B.f.locator("#rStatus").selectOption(""); await wait(B.page, 250);
    st = await B.all(); const s1 = st.ranges.find(x => x._id === pid), s2 = st.ranges.find(x => x._id === RID("ucg2023_pulse_under_1y_v2"));
    assert.equal(s1.approvalStatus, "superseded"); assert.equal(s1.supersededBy, RID("ucg2023_pulse_under_1y_v2")); assert.equal(s2.approvalStatus, "approved"); assert.equal(s2.refMax, 155); assert.equal(s2.rangeKey, s1.rangeKey); assert.equal(s1.proposal.refMax, 160, "the superseded version keeps the original proposal");
    assert.equal(interp("pulse", 152, "/min", 6, st.ranges, st.rules).state, "normal"); assert.equal(interp("pulse", 152, "/min", 6, st.ranges, st.rules).snapshot.rangeVersion, 2);
    assert.deepEqual(await B.db("get", "pc_triage", "tEarly"), before.early); assert.deepEqual(await B.db("get", "pc_triage", "tV1"), before.v1); assert.equal((await B.db("all", "pc_triage")).length, w0);
    assert.equal((await B.db("get", "pc_triage", "tEarly")).interp.pulse.state, "pending_review"); assert.equal((await B.db("get", "pc_triage", "tV1")).interp.pulse.rangeVersion, 1);
    const wrote = (await B.page.evaluate(() => window.__db.writes.map(x => x.path))); assert.equal(wrote.some(p => p.startsWith("pc_triage/")), false, "no write touched an observation");
    await B.shot("5-superseded"); ok("supersede: v1 superseded in the same step; new readings use v2; an observation saved BEFORE any approval keeps 'no interpretation' (pending_review) and one saved under v1 keeps v1; no observation was rewritten");
    // ---- 7. pregnancy text-only row
    await B.f.locator("#rQ").fill("oxygen"); await wait(B.page, 250); await approve(B, RID("spo2_pregnancy_who_range_text_only_v1")); await B.f.locator("#rQ").fill("");
    st = await B.all(); const pg = { sex: "female", dob: "1995-01-01", dobPrecision: "exact" };
    const pr = pregn => PCO.interpret({ key: "spo2", raw: "93", unit: "%", patient: pg, date: TODAY, ranges: st.ranges.map(strip), alerts: [], ctx: { pregnancy: pregn } });
    assert.equal(pr("pregnant").state, "not_configured"); assert.match(pr("pregnant").statusLine, /text only/); assert.equal(pr("pregnant").alerts.length, 0); assert.notEqual(pr("not_pregnant").state, "normal"); ok("pregnancy SpO2: text only, no number, no flag, not applied to a non-pregnant patient");
    // ---- 8. custom rule with the reviewer's own source; overlap warning; self-approval is labelled, not blocked
    await B.kind("range"); await B.f.locator("#rNewBtn").click(); await B.f.locator("#rSubject").selectOption("pulse"); await B.f.locator("#rMinAge").fill("0"); await B.f.locator("#rMaxAge").fill("12"); await B.f.locator("#rRefMin").fill("1"); await B.f.locator("#rRefMax").fill("2");
    await B.f.locator("#rSource").fill("TEST: the reviewer's own source"); await B.f.locator("#rEff").fill(TODAY); await B.f.locator("#rSaveBtn").click(); await wait(B.page, 500);
    st = await B.all(); const cu = st.ranges.find(x => x.origin === "custom" && x.approvalStatus === "draft"); assert.ok(cu, "the new custom range is a draft"); assert.equal(cu.source, "TEST: the reviewer's own source");
    await B.f.locator('[data-ract=approve][data-rid="' + cu._id + '"]').click(); const w = await B.f.locator("#rAWarn").innerText(); assert.match(w, /may overlap/); assert.match(w, /self-approved/); await B.f.locator("#rAWarn").scrollIntoViewIfNeeded(); await B.shot("6-overlap-warning");
    await B.f.locator("#rCred").fill("TEST reviewer role (stand-in)"); await B.f.locator("#rAGo").click(); await wait(B.page, 450);
    st = await B.all(); assert.equal(st.ranges.find(x => x._id === cu._id).selfApproved, true); assert.match(await B.f.locator("#rList").innerText(), /same person who created it/);
    o = interp("pulse", 1.5, "/min", 6, st.ranges, st.rules); assert.equal(o.state, "conflict"); assert.notEqual(o.state, "normal"); ok("custom range with own source: overlap warning shown, self-approval labelled not blocked; two equally specific ranges give a visible conflict, no flag");
    // ---- 9. left unconfigured: no record, never normal
    o = interp("bpDia", 60, "mmHg", 6, st.ranges, st.rules); assert.equal(o.state, "not_configured"); assert.equal(o.alerts.length, 0); assert.equal(st.ranges.concat(st.rules).some(x => /bmi|glucose|diastolic/i.test(x.subjectId + x.rangeKey + x.ruleKey)), false); ok("unconfigured: diastolic BP has no record and reads 'not configured', never normal");
    // ---- audit
    const au = (await B.db("all", "pc_audit_logs")).map(x => x.action); ["range.approve", "range.edit", "range.supersede", "rule.approve", "rule.reject", "range.create"].forEach(a => assert.ok(au.includes(a), "audit " + a));
    await B.noSideways(); await B.shot("7-final-list");
    // ---- 10. offline: the screen refuses to import what it cannot check
    const C = await device(browser, vp, "Importer A offline", "imp1", null, tag); await C.page.evaluate(() => { window.__offline = true; }); await C.importFile();
    t = await C.f.locator("#rImpBody").innerText(); assert.match(t, /Drafts to create: 0/); assert.match(t, /Could not check whether it exists/); assert.equal(await C.f.locator("#rImpGo").isVisible(), false); st = await C.all(); assert.equal(st.ranges.length + st.rules.length, 0); await C.shot("8-offline-import-refused"); ok("offline: nothing is imported when existing records cannot be checked (nothing written)");
    // ---- 11. the same file imported on two devices that have not synced: same ids, no duplicates
    const D1 = await device(browser, vp, "Device 1", "imp1", null, tag), D2 = await device(browser, vp, "Device 2", "imp1", null, tag); await D1.importFile(); await D2.importFile(); await D1.f.locator("#rImpGo").click(); await D2.f.locator("#rImpGo").click(); await wait(D1.page, 600);
    const m1 = new Map(await D1.db("dump")), m2 = new Map(await D2.db("dump")), pick = m => [...m.keys()].filter(k => /^(pc_reference_ranges|pc_alert_rules)\//.test(k)).sort();
    assert.equal(pick(m1).length, 24); assert.deepEqual(pick(m1), pick(m2)); const merged = new Map([...m1, ...m2]); assert.equal(pick(merged).length, 24, "merged by document path: no duplicates"); assert.equal(pick(merged).some(k => /_v1_|_2$/.test(k)), false); await D2.shot("9-second-device"); ok("two devices: identical 24 ids, merging by path gives 24 documents, no duplicates (what the real rules do with the second write is for the Lead's emulator)");

    // ---- 12. THE BUG FOUND ON THE OWNER'S PHONE. Old read rules (v30): a get of a MISSING id is refused. The stand-in now mirrors that in ?rules=v30.
    const V = await device(browser, vp, "Importer A, old rules v30", "imp1", null, tag, "v30"); await V.importFile(); t = await V.f.locator("#rImpBody").innerText();
    assert.match(t, /24 in the file\. Drafts to create: 0\. Already there: 0\. Not imported: 24/); assert.match(t, /refused to check this id/); assert.match(t, /refused to check every item, so nothing can be imported/); assert.match(t, /Ask the person who manages MediStock/);
    assert.equal(/already used by another facility/i.test(t), false, "it must not claim what it does not know"); assert.equal(await V.f.locator("#rImpGo").isVisible(), false); st = await V.all(); assert.equal(st.ranges.length + st.rules.length, 0);
    await V.shot("10-old-rules-v30"); await V.noSideways(); ok("old rules (v30): every check is refused; the screen says so plainly, does NOT claim another facility owns the id, shows no confirm button, writes nothing");
    // ---- 13. v31: an id that really exists in ANOTHER facility is refused for that item only, the rest can be imported
    const o1 = PCA.planImport(FILE.toString(), { businessId: "biz1", facilityId: "shop1", uid: "u", name: "n", ts: "T", now: 1 }, new Set()).items[0];
    const X = await device(browser, vp, "Importer A, id taken elsewhere", "imp1", [[o1.coll + "/" + o1.id, { businessId: "biz1", facilityId: "shopX", approvalStatus: "draft", note: "TEST: another facility's document" }]], tag); await X.importFile(); t = await X.f.locator("#rImpBody").innerText();
    assert.match(t, /24 in the file\. Drafts to create: 23\. Already there: 0\. Not imported: 1/); assert.match(t, /refused to check this id/); assert.match(await X.f.locator("#rImpGo").innerText(), /Create 23 drafts/); await X.shot("11-id-elsewhere"); ok("v31: one id that exists in another facility is refused alone; the other 23 can be imported");
    // ---- 14. THE SERVER REFUSES AFTER THE CONFIRM: no success message may stay on screen
    const R = await device(browser, vp, "Importer A, server refuses", "imp1", null, tag); await R.importFile(); await R.page.evaluate(() => { window.__refuseWrites = true; }); await R.f.locator("#rImpGo").click(); await wait(R.page, 600);
    t = await R.f.locator("#rImpMsg").innerText(); assert.match(t, /Not accepted by the server\. None of the 24 drafts was saved/); assert.match(t, /Nothing was imported/); assert.equal(await R.f.locator("#rImpMsg").evaluate(e => e.classList.contains("err")), true);
    assert.equal((await R.f.locator("#rDone").innerText()).trim(), "", "no 'saved' message left on screen"); assert.equal(/saved on this (device|phone)\. None is in use/.test(await R.f.locator("body").innerText()), false); assert.equal(await R.f.locator("#rImpGo").isVisible(), false);
    st = await R.all(); assert.equal(st.ranges.length + st.rules.length, 0); assert.ok((await R.db("all", "pc_audit_logs")).some(a => a.action === "ranges.import.refused")); await R.shot("12-server-refused");
    await R.page.evaluate(() => { window.__refuseWrites = false; }); await R.importFile(); await R.f.locator("#rImpGo").click(); await wait(R.page, 600); st = await R.all(); assert.equal(st.ranges.length + st.rules.length, 24); assert.match(await R.f.locator("#rDone").innerText(), /24 drafts accepted by the server\. None is in use/); assert.equal(await R.f.locator("#rImpCard").isVisible(), false);
    ok("server refuses after the confirm: 'Not accepted by the server', nothing saved, no success text left; trying again after the cause is fixed works");
    // ---- 15. NOT ANSWERED YET (slow or no connection): "saved on this device, waiting"; later accepted or refused
    const H = await device(browser, vp, "Importer A, waiting for server", "imp1", null, tag); await H.importFile(); await H.page.evaluate(() => { window.__holdCommits = true; }); await H.f.locator("#rImpGo").click(); await wait(H.page, 500);
    t = await H.f.locator("#rImpMsg").innerText(); assert.match(t, /24 drafts saved on this device\. Waiting for the server to accept them/); assert.equal((await H.f.locator("#rDone").innerText()).trim(), ""); st = await H.all(); assert.equal(st.ranges.length + st.rules.length, 24, "written on the device at once"); await H.shot("13-waiting-for-server");
    await H.page.evaluate(() => window.__releaseCommits(false)); await wait(H.page, 500); t = await H.f.locator("#rImpMsg").innerText(); assert.match(t, /Not accepted by the server/); st = await H.all(); assert.equal(st.ranges.length + st.rules.length, 0, "a refused write disappears from the device");
    assert.equal((await H.f.locator("#rDone").innerText()).trim(), "");
    await H.importFile(); await H.f.locator("#rImpGo").click(); await wait(H.page, 400); await H.f.locator("#rImpCancel").click(); await H.page.evaluate(() => window.__releaseCommits(true)); await wait(H.page, 500);   // the card was closed while waiting: the answer still reaches the page
    assert.match(await H.f.locator("#rDone").innerText(), /24 drafts accepted by the server/); await H.page.evaluate(() => { window.__holdCommits = false; });
    ok("waiting for the server: 'saved on this device, waiting'; a later refusal removes the drafts and says so; a later acceptance is shown even after the card was closed");
  }
  await browser.close();
  console.log(errors.length ? "page errors:\n" + errors.join("\n") : "page errors: none"); assert.equal(errors.length, 0); console.log("3e demonstration: " + log.length + " checks passed on the IN-MEMORY stand-in (phone and desktop)");
})().catch(e => { console.error(e); process.exit(1); });
