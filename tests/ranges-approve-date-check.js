/* Developer 4: the approve form must let the REVIEWER choose the effective date. Bug found on the owner's phone (2026-11-29): an imported draft has no effective date (that is the clinician's decision),
   the approve form had no date field, so "An effective date is needed to approve." and nothing could be approved.
   Runs with the REAL data file docs/DEV4_3E_range-proposals.json, phone 390x844 and desktop 1280x800, in Chromium against the IN-MEMORY stand-in (tests/lab-harness.html).
   The stand-in mirrors the approve write rule: ?rules=v32 (default, the Lead's current rules) and ?rules=v31 (the OLD approve rule). It is NOT the real rules, NOT real Firebase, NOT a real device.
   Run: python3 -m http.server 8765 (repo root), then node tests/ranges-approve-date-check.js [outdir] */
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const PCO = require("../pc-obs.js"), PCA = require("../pc-ranges-admin.js");
const OUT = process.argv[2] || ".", FILE = fs.readFileSync(path.join(__dirname, "..", "docs", "DEV4_3E_range-proposals.json"));
const TAG = PCA.facilityTag("shop1"), RID = k => "rr_" + TAG + "_" + k, AID = k => "ar_" + TAG + "_" + k, TODAY = PCA.todayIso();
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return PCA.todayIso(d.getTime()); };
const errors = [], log = [], ok = m => { log.push(m); console.log("  ok: " + m); }, wait = (p, ms = 350) => p.waitForTimeout(ms);
const strip = d => { const o = Object.assign({}, d); delete o._id; o.id = d._id; return o; };
const dobFor = months => { const d = new Date(); d.setMonth(d.getMonth() - months); return d.toISOString().slice(0, 10); };

async function device(browser, vp, uid, seed, tag, rules) {
  const context = await browser.newContext({ viewport: vp }), page = await context.newPage(); page.on("pageerror", e => errors.push(tag + " " + uid + ": " + String(e))); page.on("dialog", d => d.accept());
  if (seed) await page.addInitScript(s => { window.__seed = s; }, seed);
  await page.goto("http://localhost:8765/tests/lab-harness.html?page=catalogue&uid=" + uid + (rules ? "&rules=" + rules : ""));
  const f = page.frameLocator("#f"); await f.locator("#tabRanges").waitFor(); await f.locator("#tabRanges").click(); await wait(page, 500);
  const d = { page, f, tag, db: (fn, ...a) => page.evaluate(([fn, a]) => window.__db[fn](...a), [fn, a]), shot: n => page.screenshot({ path: path.join(OUT, "approve-date-" + tag + "-" + n + ".png") }),
    kind: async k => { await f.locator(k === "rule" ? "#kRule" : "#kRange").click(); await wait(page, 250); },
    noSideways: async () => assert.equal(await f.locator("html").evaluate(e => e.scrollWidth <= e.clientWidth + 1), true, tag + ": sideways scrolling"),
    open: async id => { await f.locator('[data-ract=approve][data-rid="' + id + '"]').click(); await wait(page, 200); },
    all: async () => ({ ranges: await d.db("all", "pc_reference_ranges"), rules: await d.db("all", "pc_alert_rules") }) };
  return d;
}
const fill = async (d, o) => { if (o.cred !== undefined) await d.f.locator("#rCred").fill(o.cred); if (o.eff !== undefined) await d.f.locator("#rAEff").fill(o.eff); if (o.rev !== undefined) await d.f.locator("#rARev").fill(o.rev); };
const go = async d => { await d.f.locator("#rAGo").click(); await wait(d.page, 500); };

(async () => {
  const browser = await chromium.launch();
  for (const [tag, vp] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]]) {
    console.log("== " + tag + " " + vp.width + "x" + vp.height + " (today on this machine: " + TODAY + ")");
    // an imported draft has no effective date
    const A = await device(browser, vp, "imp1", null, tag); await A.f.locator("#rFile").setInputFiles({ name: "p.json", mimeType: "application/json", buffer: FILE }); await wait(A.page, 900); await A.f.locator("#rImpGo").click(); await wait(A.page, 600);
    let st = await A.all(); assert.equal(st.ranges.length + st.rules.length, 24); assert.equal(st.ranges.concat(st.rules).some(x => x.effectiveDate), false, "imported drafts carry no effective date"); ok("24 imported drafts, none has an effective date");
    const seed = await A.db("dump"), B = await device(browser, vp, "rev1", seed, tag), id = RID("ucg2023_resp_rate_1_to_5y_v1");   // the owner's example: breathing rate, 12 to under 72 months
    // 1. the form
    await B.open(id); assert.equal(await B.f.locator("#rADates").isVisible(), true); assert.equal(await B.f.locator("#rAEff").inputValue(), "", "empty by default, never today"); assert.equal(await B.f.locator("#rARev").inputValue(), "");
    assert.match(await B.f.locator("label[for=rAEff]").innerText(), /Effective from/); assert.match(await B.f.locator("label[for=rARev]").innerText(), /Review by \(optional\)/); assert.match(await B.f.locator("#rAFuture").innerText(), /Choose a day in the future if it should not start yet/);
    assert.equal(/effective date is needed/i.test(await B.f.locator("#rAWarn").innerText()), false, "no date error is shown before the reviewer has had a chance to choose"); await B.shot("1-form"); ok("approve form has 'Effective from' (empty) and 'Review by (optional)' and a calm note; no premature error");
    // 2. no date: the error is beside the date field
    await fill(B, { cred: "TEST reviewer role (stand-in)" }); await go(B);
    assert.match(await B.f.locator("#rAEffErr").innerText(), /Choose the day this starts to be used/); assert.equal(await B.f.locator("#rAEff").evaluate(e => e.classList.contains("inerr")), true); assert.equal(await B.f.locator("#rAEffErr").isVisible(), true);
    st = await B.all(); assert.equal(st.ranges.find(x => x._id === id).approvalStatus, "draft"); await B.shot("2-error-beside-field");
    const inView = await B.f.locator("#rAEffErr").evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; }); assert.equal(inView, true, "the error is on screen");
    // 3. bad dates
    await fill(B, { eff: "2026-02-30" }); await go(B); assert.match(await B.f.locator("#rAEffErr").innerText(), /not a valid date/);
    await fill(B, { eff: "0026-11-29" }); await go(B); assert.match(await B.f.locator("#rAEffErr").innerText(), /Check the year/);
    await fill(B, { eff: "2026-12-01", rev: "2026-11-01" }); await go(B); assert.match(await B.f.locator("#rARevErr").innerText(), /cannot be before the effective date/); assert.equal(await B.f.locator("#rAEffErr").innerText(), "");
    await fill(B, { eff: "2026-12-01", rev: "garbage" }); await go(B); assert.match(await B.f.locator("#rARevErr").innerText(), /not a valid date/);
    st = await B.all(); assert.equal(st.ranges.find(x => x._id === id).approvalStatus, "draft"); ok("no date, impossible date, absurd year, review before effective, review not a date: each refused with the message beside its own field; still a draft");
    // typing clears the error of that field
    await B.f.locator("#rAEff").fill("2026-1"); assert.equal(await B.f.locator("#rAEffErr").innerText(), "");
    // 4. the happy path of the owner's case: reviewer + date -> approved, dates written in the same patch
    await fill(B, { eff: TODAY, rev: addDays(TODAY, 365) }); await go(B);
    st = await B.all(); const ap = st.ranges.find(x => x._id === id); assert.equal(ap.approvalStatus, "approved"); assert.equal(ap.effectiveDate, TODAY); assert.equal(ap.reviewDate, addDays(TODAY, 365)); assert.equal(ap.approvedBy, "rev1"); assert.equal(ap.selfApproved, false); assert.match(ap.reviewerCredential, /TEST reviewer/); assert.equal(ap.createdBy, "imp1"); assert.equal(ap.proposal.refMin, 25);
    assert.match(await B.f.locator("#rDone").innerText(), /Approved and accepted by the server\. It is in use from /); assert.equal(await B.f.locator("#rActCard").isVisible(), false); await B.shot("3-approved");
    assert.ok((await B.db("all", "pc_audit_logs")).some(a => a.action === "range.approve" && a.effectiveDate === TODAY), "audit written after the server accepted");
    const read = v => PCO.interpret({ key: "respRate", raw: String(v), unit: "/min", patient: { sex: "male", dob: dobFor(24), dobPrecision: "exact" }, date: TODAY, ranges: st.ranges.map(strip), alerts: [] });
    assert.equal(read(27).state, "normal"); assert.equal(read(40).state, "outside_reference"); ok("imported draft, reviewer and date entered, approved: status approved, both dates written, original proposal intact, in use today (27/min normal, 40/min outside)");
    // 5. a FUTURE date: approved, but not used until then; the form says so
    const id2 = RID("ucg2023_resp_rate_under_1y_v1"), tomorrow = addDays(TODAY, 1); await B.open(id2); await fill(B, { cred: "TEST reviewer role (stand-in)", eff: tomorrow });
    const note = await B.f.locator("#rAFuture").innerText(); assert.match(note, new RegExp("NOT used until " + tomorrow)); assert.match(note, /not in effect yet/); assert.match(note, /never "normal"/); await B.shot("4-future-date-note");
    await go(B); st = await B.all(); assert.equal(st.ranges.find(x => x._id === id2).approvalStatus, "approved"); assert.match(await B.f.locator("#rDone").innerText(), new RegExp("It is not used until " + tomorrow));
    const infant = v => PCO.interpret({ key: "respRate", raw: String(v), unit: "/min", patient: { sex: "male", dob: dobFor(6), dobPrecision: "exact" }, date: TODAY, ranges: st.ranges.map(strip), alerts: [] });
    const fut = infant(35); assert.equal(fut.state, "not_configured"); assert.match(fut.statusLine, /not in effect yet/); assert.notEqual(fut.state, "normal");
    const later = PCO.interpret({ key: "respRate", raw: "35", unit: "/min", patient: { sex: "male", dob: dobFor(6), dobPrecision: "exact" }, date: tomorrow, ranges: st.ranges.map(strip), alerts: [] }); assert.equal(later.state, "normal");
    ok("future date: the form says 'NOT used until <date>'; approved, but today's reading shows 'not in effect yet' (never normal), and from that day it is used");
    // 6. rules too (alert rule), and an editor's date is shown, not replaced by today
    await B.kind("rule"); const rid = AID("fast_breathing_imci_gte_50_2_to_12m_v1"); await B.open(rid); assert.equal(await B.f.locator("#rAEff").inputValue(), ""); await fill(B, { cred: "TEST reviewer role (stand-in)", eff: TODAY }); await go(B);
    st = await B.all(); assert.equal(st.rules.find(x => x._id === rid).approvalStatus, "approved"); assert.equal(st.rules.find(x => x._id === rid).effectiveDate, TODAY); ok("an alert rule is approved the same way");
    await B.kind("range"); const id3 = RID("ucg2023_pulse_under_1y_v1"); await B.f.locator('[data-ract=edit][data-rid="' + id3 + '"]').click(); await B.f.locator("#rEff").fill("2027-03-01"); await B.f.locator("#rSaveBtn").click(); await wait(B.page, 450);
    await B.open(id3); assert.equal(await B.f.locator("#rAEff").inputValue(), "2027-03-01", "a date an editor chose is shown"); await B.f.locator("#rACancel").click(); ok("a date already chosen by an editor is shown on the approve form");
    await B.noSideways();
    // 7. the stand-in's approve rule (v32): any other field changed, or a bad date, is refused
    const base = id4 => ({ approvalStatus: "approved", approvedBy: "rev1", approvedByName: "R", approvedAt: { __ts: 1 }, selfApproved: false, reviewerCredential: "TEST doc", updatedAt: { __ts: 1 }, updatedBy: "rev1" });
    const id5 = RID("ucg2023_systolic_bp_under_1y_v1"), att = (p) => B.db("attempt", "pc_reference_ranges/" + id5, p);
    let r = await att(Object.assign(base(), { effectiveDate: TODAY, refMax: 999 })); assert.equal(r.ok, false); assert.match(r.why, /may not change: refMax/);
    r = await att(Object.assign(base(), { effectiveDate: TODAY, source: "changed" })); assert.equal(r.ok, false);
    r = await att(Object.assign(base(), { effectiveDate: TODAY, approvedBy: "someone_else" })); assert.equal(r.ok, false);
    r = await att(Object.assign(base(), { effectiveDate: TODAY, reviewerCredential: "x" })); assert.equal(r.ok, false);
    r = await att(base()); assert.equal(r.ok, false); assert.match(r.why, /effectiveDate/);   // no date at all
    r = await att(Object.assign(base(), { effectiveDate: "2026-1-1" })); assert.equal(r.ok, false);   // not 10 characters
    r = await att(Object.assign(base(), { effectiveDate: "2026-12-01", reviewDate: "2026-11-01" })); assert.equal(r.ok, false); assert.match(r.why, /reviewDate/);
    assert.equal((await B.all()).ranges.find(x => x._id === id5).approvalStatus, "draft", "none of the refused writes changed anything");
    r = await att(Object.assign(base(), { effectiveDate: TODAY })); assert.equal(r.ok, true); ok("stand-in rule (v32): an approve write that changes any other field, names someone else, has a short credential, no date, a short date, or review before effective is refused; the valid one is accepted");
    // a non-approver cannot approve at all
    const imp = await device(browser, vp, "imp1", await B.db("dump"), tag); assert.equal((await imp.db("attempt", "pc_reference_ranges/" + RID("ucg2023_pulse_under_1y_v1"), Object.assign(base(), { effectiveDate: TODAY, approvedBy: "imp1" }))).ok, false); ok("a user without ranges.approve is refused");
    // 8. NEW app on the OLD approve rule (v31): the server refuses the two dates; the page says so, nothing stays 'approved'
    const O = await device(browser, vp, "rev1", seed, tag, "v31"); await O.open(id); await fill(O, { cred: "TEST reviewer role (stand-in)", eff: TODAY }); await go(O);
    const d1 = await O.f.locator("#rDone").innerText(); assert.match(d1, /Not accepted by the server\. It is still a draft and is not in use/); assert.equal(await O.f.locator("#rDone").evaluate(e => e.classList.contains("err")), true); assert.equal(/Approved and accepted/.test(d1), false);
    assert.equal((await O.all()).ranges.find(x => x._id === id).approvalStatus, "draft"); assert.match(await O.page.evaluate(() => window.__lastRuleError), /may not change: effectiveDate/); await O.shot("5-old-rules-v31-refused");
    assert.equal((await O.db("all", "pc_audit_logs")).some(a => a.action === "range.approve"), false, "no approval audit for a refused approval"); ok("old approve rule (v31): the server refuses the dates, the screen says 'Not accepted by the server. It is still a draft', no success text, no audit entry");
  }
  await browser.close(); console.log(errors.length ? "page errors:\n" + errors.join("\n") : "page errors: none"); assert.equal(errors.length, 0);
  console.log("approve-date check: " + log.length + " checks passed on the IN-MEMORY stand-in (phone and desktop)");
})().catch(e => { console.error(e); process.exit(1); });
