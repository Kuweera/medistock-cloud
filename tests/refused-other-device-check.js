/* Developer 3 (zip 4): the owner's real-device case, with TWO stand-ins (two browser contexts, each its own in-memory store).
   Device A (offline) dispenses 6 of a prescription of 6; device B (online) fully dispenses the same prescription first. When A reconnects the server refuses A's write. The reason A shows must say that ANOTHER DEVICE dispensed first,
   even when A's own lists have not caught up with the server (variant 2), and must never show a raw code such as permission-denied.
   The server-side truth that B committed is handed to A with window.__hb.setServer (what the rules and getDocFromServer see). Stand-ins: NOT real Firebase, NOT the real rules, NOT a real device.
   Run: python3 -m http.server 8765 (repo root, same shell), then node tests/refused-other-device-check.js [screenshot-folder] */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const OUT = process.argv[2] || ".", H = "http://localhost:8765/tests/harness.html?persist=1&unbatched=1", KEY = "pcdj:owner1:shop1";
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function device(vp) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 } }), page = await ctx.newPage(); page.on("pageerror", e => errors.push(String(e))); page.on("dialog", d => d.accept());
    await page.goto(H); const f = page.frameLocator("#f"); await f.locator("#list .pt").first().waitFor(); await page.waitForTimeout(600);
    return { ctx, page, f, net: async on => { await ctx.setOffline(!on); await page.evaluate(v => window.__hb.setNet(v), on); }, journal: () => page.evaluate(k => JSON.parse(localStorage.getItem(k) || "[]"), KEY),
      dispense6: async () => { await f.locator('#list .pt[data-id="oU2"]').click(); await f.locator("#cPat").check(); await f.locator("#cMed").check(); await f.locator("#cUnb").check(); await f.locator("#qDo").fill("6"); await f.locator("#fPrice").fill("30"); await f.locator('#actCard [data-act="pay"][data-m="full"]').click(); await f.locator('#actCard [data-act="confirm"]').click(); await f.locator("#actCard .recordtext").waitFor(); } };
  }
  for (const lag of [false, true]) {
    const A = await device(), B = await device();
    await A.page.evaluate(v => { window.__hb.viewLags = v; }, lag);
    await A.net(false); await A.dispense6();                                   // A: offline, 6 of 6, receipt "not synced yet"
    assert.match(await A.f.locator("#actCard h2").innerText(), /not synced yet/);
    await B.dispense6(); await B.f.locator("#actCard h2", { hasText: "Dispensed and confirmed" }).waitFor({ timeout: 8000 });   // B: online, 6 of 6, confirmed: the prescription is fully dispensed on the server
    // what B committed is now what the server holds, as far as A is concerned
    const server = await B.page.evaluate(() => ({ rx: window.__db.get("prescriptions", "oU2"), drug: window.__db.get("drugs", "dU") }));
    assert.equal(server.rx.qtyDispensed, 6); assert.equal(server.rx.status, "completed");
    await A.page.evaluate(sv => { window.__hb.setServer("prescriptions/oU2", sv.rx); window.__hb.setServer("drugs/dU", sv.drug); }, server);
    await A.f.locator('#actCard [data-act="close"]').click();
    await A.net(true);                                                         // A reconnects: the server refuses A's write
    await A.f.locator("#refusedBanner").waitFor({ state: "visible", timeout: 10000 }); await A.page.waitForTimeout(1500);
    const j = (await A.journal())[0]; assert.equal(j.status, "refused");
    assert.match(j.reason, /Another device dispensed this prescription first/, "variant lag=" + lag + ": " + j.reason); assert.match(j.reason, /The server already shows 6 dispensed/); assert.equal(j.known, true);
    assert.doesNotMatch(j.reason, /permission-denied|not-found|firestore/i, "no raw code"); assert.match(j.reason, /may already have been handed over/); assert.equal(j.code, "permission-denied");
    assert.equal((await B.page.evaluate(() => window.__db.get("drugs", "dU"))).currentStockBase, 14, "B's stock: 20 - 6, once");
    await A.f.locator('#tabs [data-t="history"]').click(); await A.page.waitForTimeout(300); const row = await A.f.locator("#hList .pt").first().innerText();
    assert.match(row, /not accepted by the server/); assert.match(row, /Another device dispensed this prescription first/); assert.doesNotMatch(row, /permission-denied/);
    if (lag) await A.page.screenshot({ path: OUT + "/refused-other-device-mobile.png", fullPage: true });
    // after a reload the reason is still the plain one
    await A.page.reload(); await A.f.locator("#list .pt").first().waitFor(); await A.page.waitForTimeout(800); await A.f.locator('#tabs [data-t="history"]').click(); await A.page.waitForTimeout(300);
    assert.match(await A.f.locator("#hList .pt").first().innerText(), /Another device dispensed this prescription first/);
    await A.ctx.close(); await B.ctx.close();
  }
  // a refusal whose cause cannot be found (the server shows nothing new): plain words, no raw code
  { const A = await device(); await A.page.evaluate(() => { window.__hb.rejectNext = { code: "permission-denied", message: "refused (test)" }; }); await A.dispense6(); await A.f.locator("#actCard h2", { hasText: "Not accepted by the server" }).waitFor({ timeout: 8000 }); await A.page.waitForTimeout(1500);
    const t = await A.f.locator("#actCard").innerText(); assert.match(t, /The server refused it\. Another device may have dispensed this prescription first, or the stock or your access may have changed\. Check the History on the other device and the stock\./); assert.doesNotMatch(t, /permission-denied/); assert.match(t, /may already have been handed over/); await A.ctx.close(); }
  assert.deepEqual(errors, [], "no page errors: " + errors.join(" | "));
  await browser.close(); console.log("refused-other-device-check: all checks passed (two in-memory stand-ins; NOT real Firebase, NOT the real rules, NOT a real device)");
})().catch(e => { console.error(e); process.exit(1); });
