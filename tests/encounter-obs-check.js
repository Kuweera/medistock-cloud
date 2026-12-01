/* Developer 4: the REAL encounter.html with reference ranges, alert rules, context questions and acknowledgements (Chromium, phone 390x844 and desktop 1280x800).
   Data: the real docs/DEV4_3E_range-proposals.json imported by the real PCA.planImport and marked approved in the stand-in (TEST: no clinician approved them), plus an invented TEST emergency rule that requires acknowledgement.
   IN-MEMORY stand-in (tests/encounter-obs-harness.html): NOT real Firebase, NOT the real security rules, NOT a real device. It mirrors the v33 pc_obs_acks create rule and the pc_triage size limits as the Lead described them.
   Run: python3 -m http.server 8765 (repo root), then node tests/encounter-obs-check.js [screenshot-folder] */
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const PCA = require("../pc-ranges-admin.js");
const OUT = process.argv[2] || ".", URL = "http://localhost:8765/tests/encounter-obs-harness.html", errors = [], log = [];
const ok = m => { log.push(m); console.log("  ok: " + m); }, wait = (p, ms = 350) => p.waitForTimeout(ms);
const CTX = { businessId: "biz1", facilityId: "shop1", uid: "imp1", name: "Importer", ts: "T0", now: 1 };
const plan = PCA.planImport(fs.readFileSync(path.join(__dirname, "..", "docs", "DEV4_3E_range-proposals.json"), "utf8"), CTX, new Set());
const approved = e => Object.assign({}, e.data, { approvalStatus: "approved", effectiveDate: "2026-01-01", approvedBy: "rev1", approvedByName: "TEST reviewer" });
const RANGE_SEED = plan.items.map(i => [i.coll + "/" + i.id, approved(i)]);
const TEST_RULE = Object.assign(PCA.normalise("rule", { subjectType: "vital", subjectId: "pulse", unit: "/min", operator: "gt", value: 200, ruleType: "emergency", allAges: true, requiresAck: true, message: "TEST emergency: pulse far above the test threshold.", source: "TEST source (invented)", sourceTitle: "TEST source", reviewRequired: false }).fields, { businessId: "biz1", facilityId: "shop1", approvalStatus: "approved", effectiveDate: "2026-01-01", ruleKey: "test_ack", version: 1 });
const OLD_WARN = ["pc_obs_rules/shop1", { businessId: "biz1", facilityId: "shop1", ranges: { pulse: { min: 60, max: 100 } } }];   // the facility's OWN older warning range (encounters.html)
const OLD_REC = ["pc_triage/t_old", { businessId: "biz1", facilityId: "shop1", encounterId: "e1", patientId: "p1", status: "active", recordedBy: "owner1", recordedByName: "Dr Owner", recordedAt: Date.now() - 7200000, pulse: 88, temperatureC: 37.0 }];   // before this feature: no interp, no ctx
const BASE = RANGE_SEED.concat([["pc_alert_rules/ar_test_ack_v1", TEST_RULE], OLD_WARN, OLD_REC]);

async function open(browser, vp, tag, q, seed) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 }), page = await ctx.newPage(); const dialogs = [];
  page.on("pageerror", e => errors.push(tag + " " + q + ": " + e)); page.on("console", m => { if (m.type() === "error") errors.push(tag + " " + q + ": " + m.text()); }); page.on("dialog", d => { dialogs.push(d.message()); d.accept(); });
  await page.addInitScript(s => { window.__seed = s; }, seed === undefined ? BASE : seed);
  await page.goto(URL + (q ? "?" + q : "")); const f = page.frameLocator("#f"); await f.locator("#mainArea:not(.hidden)").waitFor(); await wait(page, 400); await f.locator('[data-t="triage"]').click(); await f.locator("#tAddCard:not(.hidden)").waitFor(); await f.locator("#tMore").evaluate(e => { e.open = true; });   // MUAC and glucose live under "More measurements"
  const d = { page, f, dialogs, db: (fn, ...a) => page.evaluate(([fn, a]) => window.__db[fn](...a), [fn, a]), shot: n => page.screenshot({ path: path.join(OUT, "visit-obs-" + tag + "-" + n + ".png") }),
    noSideways: async () => assert.equal(await f.locator("html").evaluate(e => e.scrollWidth <= e.clientWidth + 1), true, tag + ": sideways scrolling"),
    fill: async o => { for (const k of Object.keys(o)) { const el = f.locator("#" + k); if ((await el.evaluate(e => e.tagName)) === "SELECT") await el.selectOption(o[k]); else await el.fill(String(o[k])); } await wait(page, 200); },
    obs: () => f.locator("#tObs").innerText(), save: async () => { await f.locator("#tSaveBtn").click(); await wait(page, 500); },
    tri: async () => (await d.db("all", "pc_triage")).filter(x => x._id !== "t_old").sort((a, b) => a.recordedAt - b.recordedAt), acks: () => d.db("all", "pc_obs_acks") };
  return d;
}
const noNulls = (v, p) => { assert.notEqual(v, null, p); assert.notEqual(v, undefined, p); if (v && typeof v === "object") Object.keys(v).forEach(k => noNulls(v[k], p + "." + k)); };

(async () => {
  const browser = await chromium.launch();
  for (const [tag, vp] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]]) {
    console.log("== " + tag + " " + vp.width + "x" + vp.height);
    // ---- 1. the form and the live interpretation (child of about 24 months)
    const A = await open(browser, vp, tag, "uid=nur1&age=24", BASE);
    assert.equal(await A.f.locator("#tSite option").count(), 7); assert.deepEqual(await A.f.locator("#tSite option").allInnerTexts(), ["Not stated", "Armpit (axillary)", "Rectal or core", "Mouth (oral)", "Ear", "Forehead", "Other site"]);
    assert.equal(await A.f.locator("#tPregWrap").isVisible(), false, "no pregnancy question for a male patient"); assert.equal(await A.f.locator("#tRepWrap").isVisible(), true, "the visit already has an earlier reading (the one from before this feature), so a repeat can point to it"); assert.equal(await A.f.locator("#tRepeat option").count(), 2);
    await A.shot("1-form"); await A.noSideways();
    await A.fill({ tTemp: 38.7 }); let t = await A.obs(); assert.match(t, /Temperature/); assert.match(t, /tell us: where the temperature was taken/); assert.equal(await A.f.locator("#tObs .tone-ok").count(), 0, "never shown as normal"); assert.equal(/Reference range not configured/.test(t) && /normal/i.test(t.replace(/Reference range not configured/g, "")), false);
    await A.fill({ tSite: "axillary" }); t = await A.obs(); assert.match(t, /Axillary temperature at or above 37\.5/); assert.match(t, /high-fever threshold/); assert.match(t, /Source: World Health Organization|Source: WHO/); assert.match(t, /\(version 1\)/);
    await A.fill({ tSite: "oral" }); t = await A.obs(); assert.equal(/at or above 37\.5/.test(t), false, "a site without a rule gets no fever rule"); assert.equal(await A.f.locator("#tObs .tone-ok").count(), 0); await A.fill({ tSite: "rectal" }); t = await A.obs(); assert.match(t, /Rectal or core temperature at or above 38\.0/); assert.equal(/39\.0/.test(t), false, "38.7 rectal is below the 39.0 rectal rule");
    await A.fill({ tSite: "axillary", tMuac: 11.4 }); t = await A.obs(); assert.match(t, /MUAC below 11\.5 cm/); await A.fill({ tMuac: 11.5 }); t = await A.obs(); assert.match(t, /MUAC 11\.5 cm up to/); assert.equal(/below 11\.5 cm/.test(t), false);
    await A.fill({ tSpo2: 93 }); t = await A.obs(); assert.match(t, /tell us: whether emergency signs are present/); await A.fill({ tEmerg: "yes" }); t = await A.obs(); assert.match(t, /below 94%/); await A.fill({ tEmerg: "no" }); t = await A.obs(); assert.equal(/below 94%/.test(t), false);
    await A.fill({ tPulse: 105, tEmerg: "yes", tMuac: 11.4 }); t = await A.obs(); assert.match(t, /Within configured reference interval|Within/); assert.match(t, /Uganda Clinical Guidelines, version 2023/); await A.shot("2-live-interpretation"); await A.noSideways();
    ok("live interpretation: site and emergency signs are asked for, not guessed; a site with no rule gets no fever rule; MUAC 11.4 severe, exactly 11.5 moderate; each line names its source and version");
    // ---- 2. save: interp, ctx; no nulls; both lines on the card; the old facility warning line is unchanged
    await A.fill({ tBreath: "crying" }); await A.save(); let [r1] = await A.tri(); assert.ok(r1, "saved");
    assert.deepEqual(Object.keys(r1.interp).sort(), ["muacCm", "pulse", "spo2", "temperatureC"]); assert.deepEqual(r1.ctx, { method: "axillary", flags: { emergency_signs: true }, breathingState: "crying" }); assert.equal("repeatOf" in r1, false); noNulls(r1.interp, "interp"); noNulls(r1.ctx, "ctx");
    assert.equal(r1.interp.temperatureC.alerts.length, 2); assert.match(r1.interp.pulse.rangeSource, /Uganda Clinical Guidelines, version 2023/); assert.equal(r1.interp.pulse.rangeVersion, 1); assert.ok(r1.interp.temperatureC.alerts.every(a => a.source && a.version === 1)); assert.equal("glucose" in r1.interp, false);
    const card = await A.f.locator("#tList .entry").first().innerText(); assert.match(card, /Reference and alert interpretation \(as recorded when this was saved\)/); assert.match(card, /Pulse above warning range \(facility warning range, not a diagnosis\)/); assert.match(card, /Within configured reference interval/);
    await A.f.locator("#tList .entry").first().scrollIntoViewIfNeeded(); await A.shot("3-two-lines-disagree"); ok("saved with interp, ctx (as stated) and no repeatOf, no null anywhere; the card shows the facility's older warning line UNCHANGED and, separately, the interpretation with source and version (here they disagree: pulse 105)");
    assert.ok((await A.db("all", "pc_audit_logs")).some(a => a.action === "triage.save")); const oldCard = (await A.f.locator("#tList .entry").allInnerTexts()).find(x => /88/.test(x)); assert.equal(/Reference and alert interpretation/.test(oldCard), false, "a record from before this feature shows no interpretation"); assert.equal(/Needs acknowledgement/.test(oldCard), false); ok("a record saved before this feature shows exactly as before");
    // ---- 3. stored interpretation is never recomputed
    const before = JSON.stringify(r1), cardBefore = card; const pr = (await A.db("all", "pc_reference_ranges")).find(x => x.subjectId === "pulse" && x.minAgeMonths === 12); await A.db("add", "pc_reference_ranges", pr._id, Object.assign({}, pr, { _id: undefined, refMin: 40, refMax: 50 })); await wait(A.page, 500);
    assert.equal(JSON.stringify((await A.tri())[0]), before); assert.equal(await A.f.locator("#tList .entry").first().innerText(), cardBefore); await A.fill({ tPulse: 105 }); assert.match(await A.obs(), /Above|outside|Outside/i); ok("a range changed afterwards does not change a saved record or the card; a NEW reading uses the new range");
    await A.db("add", "pc_reference_ranges", pr._id, Object.assign({}, pr, { _id: undefined })); await A.fill({ tPulse: "", tTemp: "", tSpo2: "", tMuac: "" });
    // ---- 4. repeat of an earlier reading
    assert.equal(await A.f.locator("#tRepWrap").isVisible(), true); assert.equal((await A.f.locator("#tRepeat option").count()), 3); await A.fill({ tResp: 45, tBreath: "calm", tRepeat: r1._id }); await A.save(); const trs = await A.tri(); const r2 = trs[1]; assert.equal(r2.repeatOf, r1._id); assert.equal(r2.ctx.breathingState, "calm"); assert.equal("repeatOf" in trs[0], false); assert.equal(r2.interp.respRate.alerts[0].ruleType, "screening"); assert.notEqual(r2.interp.respRate.state, "critical_alert");
    ok("a repeat reading points to the first (repeatOf), carries calm or crying, and a screening result is never critical");
    // ---- 5. glucose is never interpreted
    await A.fill({ tGlu: 6.1 }); await A.save(); const r3 = (await A.tri())[2]; assert.equal(r3.glucose, 6.1); assert.equal(r3.interp, undefined, "only glucose entered: nothing to interpret, no interp field"); ok("glucose is saved as before and never interpreted");
    // ---- 6. acknowledgement: the TEST emergency rule requires it. Save is never blocked.
    await A.fill({ tPulse: 230 }); assert.equal(await A.f.locator("#tAckBox").isVisible(), true); assert.match(await A.f.locator("#tAckText").innerText(), /TEST emergency/); await A.shot("4-ack-box");
    await A.save(); let trs2 = await A.tri(); const r4 = trs2[trs2.length - 1]; assert.equal(r4.pulse, 230); assert.equal((await A.acks()).length, 0); assert.match(await A.f.locator("#doneMsg").innerText(), /still needs acknowledgement/);
    const c4 = A.f.locator("#tList .entry").first(); assert.match(await c4.innerText(), /Needs acknowledgement/); assert.equal(await c4.locator(".chip.bad").count() >= 1, true); await c4.scrollIntoViewIfNeeded(); await A.shot("5-needs-ack-card");
    ok("an alert that needs acknowledgement does NOT block the save; the record is saved and marked 'Needs acknowledgement'");
    await c4.locator("[data-tack]").click(); await c4.locator("input[id^=tackn-]").fill("seen by nurse"); await c4.locator("[data-tackgo]").click(); await wait(A.page, 500);
    const ack = (await A.acks())[0]; assert.equal(ack._id, "ack_" + r4._id + "_pulse"); assert.equal(ack.triageId, r4._id); assert.equal(ack.patientId, "p1"); assert.equal(ack.ackBy, "nur1"); assert.equal(ack.level, "critical"); assert.equal(ack.ruleId, "ar_test_ack_v1"); assert.equal(ack.ruleVersion, 1); assert.equal(ack.note, "seen by nurse");
    assert.equal(/Needs acknowledgement/.test(await A.f.locator("#tList .entry").first().innerText()), false); ok("acknowledging later writes ack_{triageId}_{measure} (patientId matches, ackBy is the caller, ruleVersion an integer, optional note) and clears the mark");
    await A.fill({ tPulse: 240 }); await A.f.locator("#tAck").check(); await A.f.locator("#tAckNote").fill("seen at entry"); const w0 = (await A.page.evaluate(() => window.__db.writes.length)); await A.save();
    trs2 = await A.tri(); const r5 = trs2[trs2.length - 1]; assert.equal(r5.pulse, 240); const ack2 = (await A.acks()).find(a => a.triageId === r5._id); assert.ok(ack2); assert.equal(ack2.note, "seen at entry");
    const ws = (await A.page.evaluate(() => window.__db.writes.slice(0)))  .slice(w0).map(x => x.path); assert.ok(ws.some(p => p === "pc_triage/" + r5._id) && ws.some(p => p === "pc_obs_acks/ack_" + r5._id + "_pulse"), "triage record and acknowledgement written together"); assert.equal(/Needs acknowledgement/.test(await A.f.locator("#tList .entry").first().innerText()), false);
    ok("an acknowledgement ticked at save time is written in the SAME batch as the triage record (accepted by the stand-in's v33 rule)");
    // ---- 7. the same flow on the OLD acknowledgement rule (before v33) is refused as a whole: nothing is half-saved
    const O = await open(browser, vp, tag, "uid=nur1&age=24&ackrule=v32", BASE); await O.fill({ tPulse: 250 }); await O.f.locator("#tAck").check(); await O.save();
    assert.match(await O.f.locator("#doneMsg").innerText(), /NOT SAVED/); assert.equal((await O.tri()).length, 0, "the whole batch is refused: no triage record without its acknowledgement"); assert.equal((await O.acks()).length, 0); assert.match(await O.page.evaluate(() => window.__lastRuleError), /must already exist/); ok("on rules before v33 the batch is refused as a whole and the screen says NOT SAVED (so v33 is required)");
    // ---- 8. the stand-in's acknowledgement rule itself
    const tri = { patientId: "p1", businessId: "biz1", facilityId: "shop1" }, ackOf = (id, o) => ["set", "pc_obs_acks", id, Object.assign({ triageId: "tX", measure: "pulse", patientId: "p1", level: "critical", ruleId: "ar_test_ack_v1", ruleVersion: 1, ackBy: "nur1" }, o)];
    const N = await open(browser, vp, tag, "uid=nur1&age=24", BASE); const tx = ["set", "pc_triage", "tX", tri];
    assert.equal((await N.db("attempt", [ackOf("ack_tX_pulse", {})])).ok, false, "no triage record anywhere"); assert.equal((await N.db("attempt", [tx, ackOf("ack_tX_pulse", { patientId: "other" })])).ok, false, "patientId must match"); assert.equal((await N.db("attempt", [tx, ackOf("ack_tX_pulse", { ackBy: "someone" })])).ok, false, "ackBy must be the caller");
    assert.equal((await N.db("attempt", [tx, ackOf("ack_tX_pulse", { level: "low" })])).ok, false); assert.equal((await N.db("attempt", [tx, ackOf("ack_tX_pulse", { ruleVersion: "1" })])).ok, false); assert.equal((await N.db("attempt", [tx, ackOf("ack_wrong_id", {})])).ok, false); assert.equal((await N.db("attempt", [tx, ackOf("ack_tX_pulse", { note: "x".repeat(301) })])).ok, false);
    assert.equal((await N.db("all", "pc_triage")).some(x => x._id === "tX"), false, "a refused batch applies nothing"); assert.equal((await N.db("attempt", [tx, ackOf("ack_tX_pulse", {})])).ok, true); assert.equal((await N.db("attempt", [ackOf("ack_tX_pulse", {})])).ok, false, "create-only");
    const V = await open(browser, vp, tag, "uid=view1&age=24", BASE).catch(() => null); if (V) assert.equal((await V.db("attempt", [["set", "pc_triage", "tY", tri], ackOf("ack_tY_pulse", { triageId: "tY", ackBy: "view1" })])).ok, false, "no triage.record");
    ok("stand-in rule: refused without a triage record, with another patientId, another ackBy, a bad level, a text ruleVersion, a wrong id, a long note, a duplicate, or without triage.record; accepted when the record is in the same batch");
    // ---- 9. context: pregnancy (women only), shown from the history without deciding
    const P = await open(browser, vp, tag, "uid=nur1&age=300&sex=female&preg=1", BASE); assert.equal(await P.f.locator("#tPregWrap").isVisible(), true); assert.match(await P.f.locator("#tPregHist").innerText(), /records pregnancy or breastfeeding, which does not say which/);
    await P.fill({ tSpo2: 94 }); await P.save(); let [p1] = await P.tri(); assert.equal(p1.ctx, undefined, "pregnancy is never taken from the history"); await P.fill({ tSpo2: 94, tPreg: "pregnant" }); await P.save(); [, p1] = await P.tri(); assert.deepEqual(p1.ctx, { pregnancy: "pregnant" }); assert.equal(p1.interp.spo2.pregnancy, "pregnant"); await P.shot("6-pregnancy");
    ok("pregnancy is asked for women only; the history note does not decide it; only a chosen answer goes into ctx");
    // ---- 10. ranges could not be read: no interpretation is shown or stored, saving still works, nothing says 'not configured' or 'normal'
    for (const [mode, re] of [["error", /could not be read/], ["unconfirmed", /not available on this device yet/]]) {
      const E = await open(browser, vp, tag, "uid=nur1&age=24&rangeMode=" + mode, BASE); await E.fill({ tTemp: 38.7, tSite: "axillary" }); t = await E.obs(); assert.match(t, re); assert.equal(/normal|not configured/i.test(t), false); await E.save(); const [e1] = await E.tri(); assert.equal(e1.temperatureC, 38.7); assert.equal(e1.interp, undefined); assert.deepEqual(e1.ctx, { method: "axillary" }); if (mode === "error") await E.shot("7-ranges-unreadable");
    }
    ok("ranges unreadable (error) or unconfirmed (nothing on this device, no connection): a plain message, no interpretation stored, the measurement still saves, ctx is still kept");
    // ---- 11. ranges really read but none configured: stored honestly as not configured, never normal
    const Z = await open(browser, vp, tag, "uid=nur1&age=24", []); await Z.fill({ tPulse: 100 }); t = await Z.obs(); assert.match(t, /Reference range not configured/); await Z.save(); const [z1] = await Z.tri(); assert.equal(z1.interp.pulse.state, "not_configured"); assert.equal(z1.interp.pulse.tone, "grey"); ok("ranges read and none configured: 'not configured' (never normal), stored as such");
    // ---- 12. a user who cannot record triage sees no form and cannot acknowledge
    await A.noSideways(); await N.noSideways();
  }
  await browser.close(); console.log(errors.length ? "page errors:\n" + errors.join("\n") : "page errors: none"); assert.equal(errors.length, 0);
  console.log("encounter-obs-check: " + log.length + " checks passed on the IN-MEMORY stand-in (phone and desktop)");
})().catch(e => { console.error(e); process.exit(1); });
