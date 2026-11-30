/* Developer 3: OFFLINE SAFETY. Dispensing saved offline ("Pending sync") has not reduced the server stock, so the stock and the prescription quantity it uses must already
   be taken off what can be dispensed on this device: same prescription, ANOTHER prescription for the same medicine, and ANOTHER USER of the same device.
   (A = the NEW batch-write method: stock is reduced on this device at once, no reservation. B = items saved by the OLD queue, which are still shown and still reserve stock.)
   Real pharmacy.html in Chromium, in-memory stand-in (NOT real Firebase). Run: python3 -m http.server 8765 (repo root); node tests/offline-safety-check.js [folder] */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const OUT = process.argv[2] || ".", URL = "http://localhost:8765/tests/harness-stage6.html";
const other = JSON.stringify([{ requestId: "req_other_user", status: "pending", attempts: 0, message: "", params: { orderId: "offA", drugId: "d8", qty: 20, businessId: "biz1", facilityId: "shop1" } }]);
(async () => {
  const browser = await chromium.launch(), errors = [];
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    // ---------- A. same user, NEW method: 20 of prescription A is dispensed offline with a batch write. Stock and the prescription are already reduced on this device, so nothing needs reserving:
    //            prescription B (same medicine, only 30 in stock) sees the 10 that really is left, and A cannot be dispensed again.
    let ctx = await browser.newContext({ viewport: vp }), page = await ctx.newPage(); page.on("pageerror", e => errors.push(String(e))); page.on("dialog", d => d.accept("x"));
    await page.goto(URL); let f = page.frameLocator("#f"); await f.locator("#list .rxgroup").first().waitFor(); await page.waitForTimeout(400);
    const db = (fn, ...a) => page.evaluate(([fn, a]) => window.__db[fn](...a), [fn, a]); const open = async k => { await f.locator('#list .pt[data-id="' + k + '"]').click(); await f.locator("#cPat").waitFor(); };
    const net = async on => { await ctx.setOffline(!on); await page.evaluate(v => window.__hb.setNet(v), on); };
    await open("offA"); await f.locator("#cPat").check(); await f.locator("#cMed").check(); await f.locator("#qDo").fill("20"); await f.locator('#actCard [data-act="pay"][data-m="credit"]').click();
    await net(false); await page.waitForTimeout(300); await f.locator('#actCard [data-act="confirm"]').click(); await f.locator("#actCard .recordtext").waitFor();
    assert.equal((await db("get", "drugs", "d8")).currentStockBase, 10, "stock is already reduced on this device"); assert.equal((await db("get", "prescriptions", "offA")).qtyDispensed, 20);
    assert.equal(await f.locator("#syncCard").isVisible(), false, "the old queue box is not used for new dispensing");
    await f.locator('#actCard [data-act="close"]').click();
    await f.locator('#filters [data-f="done"]').click(); await page.waitForTimeout(300);   // the prescription is now fully dispensed (on this device): it moves to that list
    let rowA = await f.locator('#list .pt[data-id="offA"]').innerText(); assert.match(rowA, /not synced yet/); assert.match(rowA, /20 Tablet dispensed on this device, not yet confirmed by the server/); assert.match(rowA, /0\s+OUTSTANDING/i, "the list no longer offers the quantity already dispensed");
    await f.locator('#filters [data-f="waiting"]').click(); await page.waitForTimeout(300);
    await open("offB"); let panel = await f.locator("#actCard").innerText(); assert.match(panel, /Available to dispense: 10 Tablet/); assert.doesNotMatch(panel, /already reserved/, "no reservation is needed for the new method");
    await f.locator("#cPat").check(); await f.locator("#cMed").check(); await f.locator("#qDo").fill("20"); await f.locator('#actCard [data-act="pay"][data-m="credit"]').click().catch(() => {});
    assert.equal(await f.locator('#actCard [data-act="confirm"]').isDisabled(), true, "cannot dispense 20 when only 10 is really left"); assert.match(await f.locator("#actCard").innerText(), /Only 10 Tablet\(s\) can be dispensed now/);
    await f.locator("#qDo").fill("10"); await f.locator('#actCard [data-act="pay"][data-m="credit"]').click().catch(() => {}); assert.equal(await f.locator('#actCard [data-act="confirm"]').isDisabled(), false, "the 10 that really is left can be dispensed");
    // same prescription again: a notice says the first one is not confirmed yet; nothing is left to dispense
    await f.locator('#actCard [data-act="close"]').click(); await f.locator('#filters [data-f="done"]').click(); await page.waitForTimeout(300); await f.locator('#list .pt[data-id="offA"]').click(); await f.locator("#actCard h3, #actCard .pt-meta").first().waitFor(); panel = await f.locator("#actCard").innerText(); assert.match(panel, /not synced yet/); assert.match(panel, /Check History before dispensing this prescription again/); assert.match(panel, /already complete|nothing left|0 Tablet/i);
    await net(true); await page.waitForFunction(() => window.__hb.pending() === 0, null, { timeout: 15000 }); assert.equal((await db("get", "drugs", "d8")).currentStockBase, 10, "after reconnecting the server holds the same stock"); assert.equal((await db("get", "prescriptions", "offA")).qtyDispensed, 20);
    await ctx.close();
    // ---------- B. ANOTHER USER of the same device saved 20 of prescription A offline: this user must see it too
    ctx = await browser.newContext({ viewport: vp }); page = await ctx.newPage(); page.on("pageerror", e => errors.push(String(e))); page.on("dialog", d => d.accept("x"));
    await page.addInitScript(v => { try { if (!localStorage.getItem("mcDispQ:otherUser:shop1")) localStorage.setItem("mcDispQ:otherUser:shop1", v); } catch (e) {} }, other);
    await page.goto(URL); f = page.frameLocator("#f"); await f.locator("#list .rxgroup").first().waitFor(); await page.waitForTimeout(400);
    rowA = await f.locator('#list .pt[data-id="offA"]').innerText(); assert.match(rowA, /20 Tablet saved on this device, waiting to sync/, "another user's saved dispensing is visible");
    await f.locator('#list .pt[data-id="offB"]').click(); await f.locator("#cPat").waitFor(); panel = await f.locator("#actCard").innerText(); assert.match(panel, /Available to dispense: 10 Tablet/, "stock already spoken for by the other user is not offered again");
    await f.locator("#cPat").check(); await f.locator("#cMed").check(); await f.locator("#qDo").fill("20"); await f.locator('#actCard [data-act="pay"][data-m="credit"]').click().catch(() => {}); assert.equal(await f.locator('#actCard [data-act="confirm"]').isDisabled(), true);
    assert.equal(await f.locator("#list").evaluate(e => e.scrollWidth > e.clientWidth + 1), false, vp.width + ": no sideways scroll");
    await page.screenshot({ path: OUT + "/offline-safety-" + (vp.width < 600 ? "mobile" : "desktop") + ".png" }); await ctx.close();
  }
  assert.deepEqual(errors, [], "no page errors"); await browser.close(); console.log("OFFLINE SAFETY CHECK PASSED (stand-in, not real Firebase; one device only: two devices offline cannot see each other)");
})().catch(e => { console.error(e); process.exit(1); });
