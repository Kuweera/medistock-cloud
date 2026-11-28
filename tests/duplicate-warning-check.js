/* Developer 3, item 1: the real encounter.html order form (Chromium, in-memory stand-in; NOT real Firebase) with the owner's exact stock texts.
   Run: python3 -m http.server 8765, then node tests/duplicate-warning-check.js */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const URL = "http://localhost:8765/tests/encounter-harness.html";
(async () => {
  const browser = await chromium.launch(), errors = [];
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); page.on("pageerror", e => errors.push(String(e))); page.on("dialog", d => d.accept());
  await page.goto(URL); const f = page.frameLocator("#f"); await f.locator("#mainArea:not(.hidden)").waitFor(); await page.waitForTimeout(500);
  await page.evaluate(() => {
    const base = { businessId: "biz1", shopId: "shop1", active: true, dosageForm: "Tablet" };
    window.__db.add("drugs", "dp", Object.assign({ name: "Panadol 500mg", generic: "Paracetamol Tablets" }, base));
    window.__db.add("drugs", "dc", Object.assign({ name: "Cefixime 400mg", generic: "Cefixime Tablets 400mg BP" }, base));
    window.__db.add("drugs", "da", Object.assign({ name: "Amoxicillin 500mg", generic: "Amoxicillin Tablets" }, base));
  });
  await page.waitForTimeout(400);
  const orders = () => page.evaluate(() => window.__db.all("pc_treatment_orders")), safety = async () => (await f.locator("#obSafety").innerText()).trim();
  const openMed = async () => { await f.locator('[data-t="treat"]').click(); await f.locator("[data-addmed]").first().click(); await f.locator("#obCard:not(.hidden)").waitFor(); };
  const fill = async (n) => { await f.locator("#obType").selectOption("once"); await f.locator("#obMed").fill(n); await f.locator("#obDose").fill("1"); await f.locator("#obUnit").fill("tablet"); await f.locator("#obRoute").fill("by mouth"); await page.waitForTimeout(300); };
  const save = async () => { await f.locator("#obSaveBtn").click(); await page.waitForTimeout(500); };
  await openMed(); await fill("Panadol 500mg"); assert.doesNotMatch(await safety(), /Same medicine/, "first order: nothing to match"); await save();
  const n0 = (await orders()).filter(o => o.medicineName === "Panadol 500mg").length; assert.equal(n0, 1, "Panadol saved");
  // Cefixime after Panadol: NO warning, saved without a written reason
  await openMed(); await fill("Cefixime 400mg"); assert.doesNotMatch(await safety(), /Same medicine/, "Panadol then Cefixime: no false warning");
  assert.ok(await f.locator("#obOverrideBox").evaluate(e => e.classList.contains("hidden")), "no reason box asked for"); await save();
  assert.equal((await orders()).filter(o => o.medicineName === "Cefixime 400mg").length, 1, "Cefixime saved without an override reason");
  // Amoxicillin after Cefixime and Panadol: no warning
  await openMed(); await fill("Amoxicillin 500mg"); assert.doesNotMatch(await safety(), /Same medicine/, "Amoxicillin: no warning"); await f.locator("#obCancelBtn, [data-obcancel]").first().click().catch(() => {});
  // Panadol twice: warning (same stock item)
  await openMed(); await fill("Panadol 500mg"); let s = await safety(); assert.match(s, /Same medicine already ordered/); assert.match(s, /same medicine in your stock list/);
  // typed free text "Paracetamol 500mg Tablets": warning that names the ingredient
  await f.locator("#obMed").fill("Paracetamol 500mg Tablets"); await page.waitForTimeout(300); s = await safety(); assert.match(s, /Same medicine already ordered/); assert.match(s, /matched on: paracetamol/);
  await page.screenshot({ path: (process.argv[2] || ".") + "/duplicate-warning-mobile.png" });
  assert.deepEqual(errors, [], "no page errors: " + errors.join(" | "));
  await browser.close(); console.log("duplicate-warning-check: all checks passed (in-memory stand-in, not real Firebase)");
})().catch(e => { console.error(e); process.exit(1); });
