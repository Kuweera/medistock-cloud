/* Developer 3, item 3: the dispensing receipt in the real pharmacy.html (headless Chromium, in-memory harness: NOT real Firebase, NOT the rules engine, NOT a real device).
   Run: python3 -m http.server 8765 (repo root, same shell), then node tests/receipt-check.js [screenshot-folder] */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const OUT = process.argv[2] || ".", H = "http://localhost:8765/tests/harness.html";
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(q, vp) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 } }), page = await ctx.newPage(); page.on("pageerror", e => errors.push(String(e))); page.on("dialog", d => d.accept());
    await page.goto(H + (q || "")); const f = page.frameLocator("#f"); await f.locator("#list .pt").first().waitFor(); await page.waitForTimeout(600);
    await page.evaluate(() => { window.__out = []; window.mcShareText = (t, ti) => window.__out.push(["share", t, ti]); window.mcPrintText = (t, ti) => window.__out.push(["print", t, ti]);
      window.mcSaveText = async (n, t, m) => { window.__out.push(["text", t, n, m]); return "saved"; }; window.mcSavePdf = async (n, t, ti) => { window.__out.push(["pdf", t, n, ti]); return "saved"; }; });
    return { ctx, page, f, out: () => page.evaluate(() => window.__out) };
  }
  const dispense = async (p, pay) => { await p.f.locator('#list .pt[data-id="o1"]').click(); await p.f.locator("#cPat").check(); await p.f.locator("#cMed").check(); await p.f.locator("#qDo").fill("5");
    await p.f.locator('#actCard [data-act="pay"][data-m="' + pay + '"]').click(); await p.f.locator('#actCard [data-act="confirm"]').click(); await p.f.locator("#actCard .recordtext").waitFor(); await p.f.locator("#actCard h2", { hasText: "Dispensed and confirmed" }).waitFor(); };   // the receipt is instant and says 'not synced yet' until the server has answered

  // 1. confirmed, paid in full, the order states a frequency
  { const p = await open("?sched=1"); await dispense(p, "full");
    const t = await p.f.locator("#actCard .recordtext").innerText();
    const order = ["TEST Health Ltd", "Test Clinic Pharmacy", "TEST Street 5, Falkenstein", "0700 111 222", "Receipt: D-", "Date:", "Dispensed by:", "Paracetamol 500mg", "Frequency: Every 8 hours, 15 doses", "TOTAL: 150", "Paid: 150", "Balance: 0", "Payment method:", "Dispensing does not mean the medicine was given."];
    order.forEach((s, i) => { assert.ok(t.indexOf(s) >= 0, "missing: " + s + "\n" + t); if (i) assert.ok(t.indexOf(s) > t.indexOf(order[i - 1]), "out of order: " + s); });
    assert.match(t, /Receipt: D-[0-9A-F]{8}\n/, "new receipts carry 8 characters"); assert.match(t, /5 \w+\(s\) x 30 = 150/); assert.doesNotMatch(t, /NOT YET CONFIRMED/); assert.equal(await p.f.locator("#actCard", { hasText: "not synced yet" }).count(), 0, "no sync mark on a confirmed receipt");
    const btns = await p.f.locator('#actCard [data-act^="r"]').allInnerTexts(); assert.deepEqual(btns, ["Share", "Download text", "Save PDF", "Print"], "the four buttons, in this order");
    for (const a of ["rshare", "rtext", "rpdf", "rprint"]) await p.f.locator('#actCard [data-act="' + a + '"]').click(); await p.page.waitForTimeout(300);
    const out = await p.out(); assert.deepEqual(out.map(o => o[0]), ["share", "text", "pdf", "print"]); out.forEach(o => assert.equal(o[1], t, "each helper gets exactly the receipt shown"));
    assert.match(out[1][2], /^Receipt-D-[0-9A-F]{8}\.txt$/); assert.equal(out[1][3], "text/plain"); assert.match(out[2][2], /^Receipt-D-[0-9A-F]{8}$/);
    assert.equal(await p.f.locator('#actCard [data-act="rtext"]').innerText(), "Download text"); assert.doesNotMatch(await p.f.locator("#actCard").innerText(), /Save to Phone/i);
    // the dispensing wrote no administration record
    assert.equal((await p.page.evaluate(() => window.__db.all("pc_mar_records").length)), 0); assert.equal((await p.page.evaluate(() => window.__db.all("pc_treatment_events").length)), 0);
    await p.page.screenshot({ path: OUT + "/receipt-mobile.png", fullPage: true });
    // 2. the same receipt from History, with its money read from the bill
    await p.f.locator('#actCard [data-act="close"]').click(); await p.f.locator('#tabs [data-t="history"]').click(); await p.page.waitForTimeout(400);
    await p.f.locator("#hList .pt").first().click(); await p.f.locator("#recCard .recordtext").waitFor(); await p.page.waitForTimeout(900);
    const h = await p.f.locator("#recCard .recordtext").innerText(); assert.match(h, /TEST Health Ltd/); assert.match(h, /Receipt: D-/); assert.match(h, /TOTAL: 150/); assert.match(h, /Frequency: Every 8 hours, 15 doses/); assert.doesNotMatch(h, /NOT YET CONFIRMED/);
    assert.deepEqual(await p.f.locator('#recCard [data-act^="r"]').allInnerTexts(), ["Share", "Download text", "Save PDF", "Print"]);
    await p.f.locator('#recCard [data-act="rshare"]').click(); await p.page.waitForTimeout(200); assert.equal((await p.out()).pop()[1], h);
    // an OLDER receipt keeps its own 6-character number in History (the receipt document says which number it carries)
    await p.page.evaluate(() => { const k = Array.from(window.__db.store.keys()).find(x => x.startsWith("receipts/dsprc_") && x.endsWith("_p")); const v = window.__db.store.get(k); v.displayNumber = "D-ABC123"; window.__db.store.set(k, v); });
    await p.f.locator('#recCard [data-act="hclose"]').click(); await p.f.locator("#hList .pt").first().click(); await p.f.locator("#recCard .recordtext").waitFor(); await p.page.waitForTimeout(900);
    assert.match(await p.f.locator("#recCard .recordtext").innerText(), /Receipt: D-ABC123\n/); assert.match(await p.f.locator("#recCard h2").innerText(), /Receipt D-ABC123$/);
    await p.ctx.close(); }

  // 3. no frequency on the order
  { const p = await open(""); await dispense(p, "credit"); const t = await p.f.locator("#actCard .recordtext").innerText();
    assert.match(t, /Frequency: not stated, ask the pharmacist/); assert.match(t, /Balance: 150/); assert.match(t, /Payment method: none \(nothing paid\)/); await p.ctx.close(); }

  // 4. saved offline: every shared, saved or printed copy says NOT YET CONFIRMED by the server; the screen shows the small mark
  { const p = await open("?sched=1"); await p.f.locator('#list .pt[data-id="o1"]').click(); await p.f.locator("#cPat").check(); await p.f.locator("#cMed").check(); await p.f.locator("#qDo").fill("5"); await p.f.locator('#actCard [data-act="pay"][data-m="full"]').click();
    await p.ctx.setOffline(true); await p.page.evaluate(() => window.__hb.setNet(false)); await p.page.waitForTimeout(300); await p.f.locator('#actCard [data-act="confirm"]').click(); await p.f.locator("#actCard .recordtext").waitFor();
    const t = await p.f.locator("#actCard .recordtext").innerText(); assert.equal((t.match(/NOT YET CONFIRMED by the server/g) || []).length, 2); assert.match(await p.f.locator("#actCard").innerText(), /⏳ not synced yet/);
    for (const a of ["rshare", "rtext", "rpdf", "rprint"]) await p.f.locator('#actCard [data-act="' + a + '"]').click(); await p.page.waitForTimeout(300);
    const out = await p.out(); assert.equal(out.length, 4); out.forEach(o => assert.match(o[1], /NOT YET CONFIRMED by the server/, "the " + o[0] + " copy carries the warning"));
    await p.page.screenshot({ path: OUT + "/receipt-offline-mobile.png", fullPage: true }); await p.ctx.close(); }

  // 5. desktop width: no sideways scroll
  { const p = await open("?sched=1", { width: 1280, height: 800 }); await dispense(p, "full"); assert.equal(await p.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
    await p.page.screenshot({ path: OUT + "/receipt-desktop.png" }); await p.ctx.close(); }
  assert.deepEqual(errors, [], "no page errors: " + errors.join(" | "));
  await browser.close(); console.log("receipt-check: all checks passed (in-memory stand-in, not rules, not real Firebase, not a real device)");
})().catch(e => { console.error(e); process.exit(1); });
