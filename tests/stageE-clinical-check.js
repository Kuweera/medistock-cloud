/* Developer 3, Stage E: read-only clinical details (signs and symptoms, diagnosis, treatment plan and its orders) of the visit, inside the pharmacy prescription form.
   Real pharmacy.html, headless Chromium, in-memory harness (NOT the rules engine, NOT real Firebase). Run: python3 -m http.server 8765 (repo root), then node tests/stageE-clinical-check.js [screenshot-folder] */
const { chromium } = require("playwright");
const assert = require("node:assert/strict"), fs = require("node:fs");
const OUT = process.argv[2] || ".", H = "http://localhost:8765/tests/harness-stage6.html";
const src = fs.readFileSync(__dirname + "/../pharmacy.html", "utf8");
assert.match(src, /Clinical details are not available to your role/, "the wording asked for");
assert.doesNotMatch(src.slice(src.indexOf("async function loadClinical"), src.indexOf("async function loadClinical") + 1500), /pc_clinical_notes/, "never internal notes");
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(as, vp) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 } }), page = await ctx.newPage(); page.on("pageerror", e => errors.push(String(e))); page.on("dialog", d => d.accept());
    await page.goto(H + "?as=" + as); const f = page.frameLocator("#f"); await page.waitForTimeout(900);
    await page.evaluate(() => {
      const B = "biz1", F = "shop1", b = { businessId: B, facilityId: F };
      window.__db.put("pc_complaints", "cE1", Object.assign({ encounterId: "e9", patientId: "p9", name: "TESTFever", severity: "moderate", status: "active" }, b));
      window.__db.put("pc_complaints", "cE2", Object.assign({ encounterId: "e9b", patientId: "p9", name: "TESTOtherVisitCough", status: "active" }, b));
      window.__db.put("pc_diagnoses", "dE1", Object.assign({ encounterId: "e9", patientId: "p9", name: "TEST Malaria", icd10: "B54", role: "primary", certainty: "confirmed", status: "active" }, b));
      window.__db.put("pc_diagnoses", "dE2", Object.assign({ encounterId: "e9b", patientId: "p9", name: "TEST OtherVisitDx", status: "active" }, b));
      window.__db.put("pc_clinical_notes", "nE1", Object.assign({ encounterId: "e9", patientId: "p9", status: "draft", text: "TESTSECRETNOTE" }, b));
      window.__db.put("pc_treatment_orders", "oE2", Object.assign({ kind: "medicine", status: "active", encounterId: "e9b", planId: "pl9b", patientId: "p9", medicineName: "TESTOtherVisitDrug" }, b));
    });
    return { ctx, page, f, reads: () => page.evaluate(() => (window.__qreads || []).slice()) };
  }
  const openRx = async p => { await p.f.locator('.pt[data-id="m9"]').first().click(); await p.f.locator("#cdBox").waitFor(); };

  // 1. a user WITH patient.view: nothing is read until the button is pressed; then only THIS visit is shown
  { const p = await open("pharm"); await openRx(p);
    assert.match(await p.f.locator("#cdBox").innerText(), /Show diagnosis, symptoms and treatment plan/);
    assert.equal((await p.reads()).filter(c => /pc_complaints|pc_diagnoses/.test(c)).length, 0, "no clinical read before the button");
    await p.f.locator('[data-act="cdopen"]').click(); await p.page.waitForTimeout(500);
    const t = await p.f.locator("#cdBox").innerText();
    assert.match(t, /TESTFever/); assert.match(t, /moderate/); assert.match(t, /TEST Malaria/); assert.match(t, /B54/); assert.match(t, /Malaria treatment/); assert.match(t, /Paracetamol 500mg/);
    assert.doesNotMatch(t, /TESTOtherVisitCough|TESTOtherVisitDx|TESTOtherVisitDrug|Wound care/, "another visit of the same patient is not mixed in");
    assert.doesNotMatch(t, /TESTSECRETNOTE/, "internal notes never shown");
    assert.equal((await p.reads()).filter(c => c === "pc_clinical_notes").length, 0, "internal notes never read");
    assert.equal(await p.f.locator("#cdBox input, #cdBox textarea, #cdBox select").count(), 0, "read only: no input boxes");
    assert.equal((await p.page.evaluate(() => window.__db.all("pc_audit_logs").length)), 0, "reading writes nothing");
    await p.page.screenshot({ path: OUT + "/stageE-clinical-mobile.png" });
    await p.f.locator('[data-act="cdhide"]').click(); assert.match(await p.f.locator("#cdBox").innerText(), /Show diagnosis/);
    await p.ctx.close(); }

  // 2. a user WITHOUT patient.view: only the note, no button, no error, no clinical read at all
  { const p = await open("pharmnoview"); await openRx(p);
    const t = await p.f.locator("#cdBox").innerText(); assert.match(t, /Clinical details are not available to your role/); assert.equal(await p.f.locator('[data-act="cdopen"]').count(), 0);
    assert.doesNotMatch(t, /TESTFever|TEST Malaria|error/i);
    assert.equal((await p.reads()).filter(c => /pc_complaints|pc_diagnoses|pc_treatment_plans/.test(c)).length, 0, "nothing read without patient.view");
    assert.equal(await p.f.locator('[data-act="confirm"], #cPat').count() > 0, true, "dispensing still works for this user");
    await p.page.screenshot({ path: OUT + "/stageE-noview-mobile.png" }); await p.ctx.close(); }

  // 3. the server refuses the read although the user has patient.view: the same quiet note, no error, and NOT retried
  { const p = await open("pharm"); await p.page.evaluate(() => { window.__denyReads = true; }); await openRx(p);
    await p.f.locator('[data-act="cdopen"]').click(); await p.page.waitForTimeout(500);
    const t = await p.f.locator("#cdBox").innerText(); assert.match(t, /Clinical details are not available to your role/); assert.doesNotMatch(t, /permission|insufficient|error/i);
    const n = (await p.reads()).filter(c => c === "pc_complaints").length; await p.f.locator("#cdBox").click(); await p.page.waitForTimeout(300);
    assert.equal((await p.reads()).filter(c => c === "pc_complaints").length, n, "a refusal is not retried"); await p.ctx.close(); }

  // 4. unreachable and nothing saved: says so; "Try again" works once the connection is back
  { const p = await open("pharm"); await p.page.evaluate(() => { window.__failQueries = true; }); await openRx(p);
    await p.f.locator('[data-act="cdopen"]').click(); await p.page.waitForTimeout(500);
    assert.match(await p.f.locator("#cdBox").innerText(), /could not be loaded \(no connection/);
    await p.page.evaluate(() => { window.__failQueries = false; }); await p.f.locator('[data-act="cdretry"]').click(); await p.page.waitForTimeout(500);
    assert.match(await p.f.locator("#cdBox").innerText(), /TEST Malaria/); await p.ctx.close(); }

  // 5. desktop width
  { const p = await open("pharm", { width: 1280, height: 800 }); await openRx(p); await p.f.locator('[data-act="cdopen"]').click(); await p.page.waitForTimeout(500);
    assert.match(await p.f.locator("#cdBox").innerText(), /TEST Malaria/);
    assert.equal(await p.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "no sideways scroll");
    await p.page.screenshot({ path: OUT + "/stageE-clinical-desktop.png" }); await p.ctx.close(); }
  assert.deepEqual(errors, [], "no page errors: " + errors.join(" | "));
  await browser.close(); console.log("stageE-clinical-check: all checks passed (in-memory stand-in, not rules, not real Firebase)");
})().catch(e => { console.error(e); process.exit(1); });
