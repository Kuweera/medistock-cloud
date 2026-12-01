/* Developer 3 (zip 3): "Confirm dispensing" must never be grey without a visible reason. The owner's real-device case: a medicine with NO batch record (TESTMED, 20 in stock), a prescription of 6, quantity 3,
   paid in full, offline. Real pharmacy.html, headless Chromium, in-memory stand-in (NOT real Firebase, NOT a real device).
   Run: python3 -m http.server 8765 (repo root, same shell), then node tests/confirm-reason-check.js [screenshot-folder] */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const OUT = process.argv[2] || ".", H = "http://localhost:8765/tests/harness.html?persist=1&unbatched=1";
(async () => {
  const browser = await chromium.launch(), errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage(); page.on("pageerror", e => errors.push(String(e))); page.on("dialog", d => d.accept());
  await page.goto(H); const f = page.frameLocator("#f"); await f.locator("#list .pt").first().waitFor(); await page.waitForTimeout(600);
  const net = async on => { await ctx.setOffline(!on); await page.evaluate(v => window.__hb.setNet(v), on); };
  const btn = f.locator('#actCard [data-act="confirm"]'), why = f.locator("#actCard #whyNot");
  // grey <=> a reason is shown. Also reads the reason text.
  const state = async () => { const dis = await btn.isDisabled(), n = await why.count(); assert.equal(dis, n === 1, "the button is grey exactly when a reason is shown (grey=" + dis + ", reason lines=" + n + ")"); return { dis, text: n ? (await why.innerText()).replace(/\s+/g, " ") : "" }; };
  await net(false);   // airplane mode
  await f.locator('#list .pt[data-id="oU1"]').click(); await f.locator("#cPat").waitFor();

  // the owner's screen: the no-batch box and the medicine box ticked, quantity 3, but step 1 NOT ticked (and no payment chosen yet)
  assert.match(await f.locator("#actCard").innerText(), /This medicine has no batch record/, "the unbatched box is offered");
  assert.match(await f.locator("#actCard").innerText(), /The strength 500mg is not in the stock item name/, "the strength warning appears in step 2");
  await f.locator("#cUnb").check(); await f.locator("#cMed").check(); await f.locator("#qDo").fill("3"); await f.locator("#fPrice").fill("30");
  let s = await state(); assert.equal(s.dis, true); assert.match(s.text, /Tick "This is the right patient" in step 1\./); assert.match(s.text, /Choose how it is paid in step 5/);
  assert.doesNotMatch(s.text, /Tick the box in step 2|Tick the box in step 4|Enter the quantity/, "only what is really missing is named");
  await page.screenshot({ path: OUT + "/confirm-reason-mobile.png", fullPage: true });
  // each missing thing, in the order of the steps
  await f.locator("#cPat").check(); s = await state(); assert.doesNotMatch(s.text, /step 1/); assert.match(s.text, /step 5/);
  await f.locator('#actCard [data-act="pay"][data-m="full"]').click(); s = await state(); assert.equal(s.dis, false, "ready: nothing is shown"); assert.equal(s.text, "");
  // untick them one by one: each one names itself
  await f.locator("#cMed").uncheck(); s = await state(); assert.match(s.text, /Tick the box in step 2: the medicine, form and strength match the prescription/); await f.locator("#cMed").check();
  await f.locator("#cUnb").uncheck(); s = await state(); assert.match(s.text, /Tick the box in step 4: I have checked the pack and it is not expired \(dispense without a batch record\)/); await f.locator("#cUnb").check();
  await f.locator("#qDo").fill(""); s = await state(); assert.match(s.text, /Enter the quantity to dispense now in step 4/); await f.locator("#qDo").fill("3");
  await f.locator("#qDo").fill("7"); s = await state(); assert.match(s.text, /more than the outstanding 6/); await f.locator("#qDo").fill("3");
  await f.locator("#fPrice").fill(""); s = await state(); assert.match(s.text, /Enter the price in step 5/); await f.locator("#fPrice").fill("30");
  await f.locator('#actCard [data-act="pay"][data-m="part"]').click(); s = await state(); assert.match(s.text, /Enter the amount paid now in step 5/); await f.locator('#actCard [data-act="pay"][data-m="full"]').click();
  // several missing at once: in the order of the steps
  await f.locator("#cPat").uncheck(); await f.locator("#cUnb").uncheck(); await f.locator("#qDo").fill(""); s = await state();
  assert.ok(s.text.indexOf("step 1") < s.text.indexOf("step 4: I have checked") && s.text.indexOf("step 4: I have checked") < s.text.indexOf("Enter the quantity"), "in the order of the steps: " + s.text);
  await f.locator("#cPat").check(); await f.locator("#cUnb").check(); await f.locator("#qDo").fill("3"); s = await state(); assert.equal(s.dis, false);

  // ready: the button is enabled; confirming gives the receipt AT ONCE with the not-synced mark and the D- number
  assert.match(await btn.innerText(), /Confirm dispensing of 3 Tablet\(s\)/); await btn.click(); await f.locator("#actCard .recordtext").waitFor();
  const card = await f.locator("#actCard").innerText(); assert.match(card, /not synced yet/); assert.match(card, /Receipt: D-[0-9A-F]{8}/); assert.match(await f.locator("#actCard .recordtext").innerText(), /NOT YET CONFIRMED by the server/);
  assert.equal((await page.evaluate(() => window.__db.get("drugs", "dU"))).currentStockBase, 17, "20 - 3 on this device"); assert.equal((await page.evaluate(() => window.__hb.pending())) > 0, true);
  await page.screenshot({ path: OUT + "/confirm-unbatched-receipt-mobile.png", fullPage: true });
  await f.locator('#actCard [data-act="close"]').click();

  // the same unbatched medicine when the stock is LOWER than the quantity: stock 2, quantity 3
  await page.evaluate(() => { const d = window.__db.store.get("drugs/dU"); d.currentStockBase = 2; window.__db.store.set("drugs/dU", d); window.__hb.setNet(false); }); await page.waitForTimeout(400);
  await f.locator('#list .pt[data-id="oU2"]').click(); await f.locator("#cPat").waitFor();
  await f.locator("#cPat").check(); await f.locator("#cMed").check(); await f.locator("#cUnb").check(); await f.locator("#qDo").fill("3"); await f.locator("#fPrice").fill("30"); await f.locator('#actCard [data-act="pay"][data-m="full"]').click();
  s = await state(); assert.equal(s.dis, true); assert.match(s.text, /Not enough stock on this device: only 2 Tablet\(s\) can be dispensed now/); assert.doesNotMatch(s.text, /step 1|step 2|step 4/);
  await f.locator("#qDo").fill("2"); s = await state(); assert.equal(s.dis, false, "the stock that is there can be dispensed");
  await f.locator("#qDo").fill("3"); await page.evaluate(() => { const d = window.__db.store.get("drugs/dU"); d.currentStockBase = 0; window.__db.store.set("drugs/dU", d); window.__hb.setNet(false); }); await page.waitForTimeout(400);
  await f.locator('#actCard [data-act="close"]').click(); await f.locator('#list .pt[data-id="oU2"]').click(); await f.locator("#cPat").waitFor(); await f.locator("#cPat").check(); await f.locator("#cMed").check(); await f.locator("#qDo").fill("3"); await f.locator("#fPrice").fill("30"); await f.locator('#actCard [data-act="pay"][data-m="full"]').click();
  s = await state(); assert.equal(s.dis, true); assert.match(s.text, /no stock of this medicine on this device|There is no stock/);
  await page.screenshot({ path: OUT + "/confirm-low-stock-mobile.png", fullPage: true });
  // SWEEP: other states of the confirm path (a medicine WITH batches, a medicine not linked to stock, manual batches): grey <=> a reason, and the generic fallback line never appears
  const noGeneric = t => assert.doesNotMatch(t, /Something above is not complete/, "a named reason, not the generic line: " + t);
  await f.locator('#actCard [data-act="close"]').click(); await f.locator('#filters [data-f="waiting"]').click(); await page.waitForTimeout(200);
  await f.locator('#list .pt[data-id="o1"]').click(); await f.locator("#cPat").waitFor(); s = await state(); noGeneric(s.text); assert.equal(s.dis, true); assert.match(s.text, /step 1/); assert.match(s.text, /step 2/); assert.match(s.text, /Choose how it is paid in step 5/, "a fresh screen: the quantity and the list price are pre-filled, so only the three things the pharmacist must do are named");
  await f.locator("#cPat").check(); await f.locator("#cMed").check(); await f.locator("#qDo").fill("40"); await f.locator("#fPrice").fill("30"); await f.locator('#actCard [data-act="pay"][data-m="full"]').click(); s = await state(); noGeneric(s.text); assert.match(s.text, /more than the outstanding 20/);
  await f.locator("#qDo").fill("5"); s = await state(); assert.equal(s.dis, false, "a batched medicine: ready, nothing shown");
  await f.locator('#actCard [data-act="manual"]').click(); s = await state(); noGeneric(s.text); assert.equal(s.dis, false, "manual mode starts from the automatic choice: ready");
  await f.locator("input[data-pick]").first().fill("1"); s = await state(); noGeneric(s.text); assert.equal(s.dis, true, "manual batches that do not add up to the quantity: grey with a reason"); assert.ok(s.text.length > 20, s.text);
  await f.locator('#actCard [data-act="auto"]').click(); s = await state(); assert.equal(s.dis, false);
  await f.locator('#actCard [data-act="close"]').click(); await f.locator('#list .pt[data-id="o2"]').click(); await f.locator("#cPat").waitFor(); assert.equal(await btn.count(), 0, "a medicine not linked to stock: there is no confirm button at all until the stock item is chosen"); assert.match(await f.locator("#actCard").innerText(), /not linked to your stock list\. Choose the exact item from your stock/, "and step 2 says what to do");
  assert.deepEqual(errors, [], "no page errors: " + errors.join(" | "));
  await browser.close(); console.log("confirm-reason-check: all checks passed (in-memory stand-in; NOT real Firebase, NOT a real device)");
})().catch(e => { console.error(e); process.exit(1); });
