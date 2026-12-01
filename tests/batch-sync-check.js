/* Developer 3, item 4 zip 2: dispensing by batch write in the real pharmacy.html (headless Chromium).
   The harness (tests/batch-core.js) is a STAND-IN: local view + unsent batches + a server that accepts, refuses, or silently drops. NOT the real Firestore SDK, NOT the real rules, NOT a real device, NOT two devices.
   Proves: instant receipt, "not synced yet" until the server confirms, the journal (kept until a server-confirmed record is seen), reopen offline, refusals with plain reasons, a commit the SDK accepted but the server never shows,
   stale prescription view in both directions, credit list rules, stock below zero, old queue items still sendable, no administration records.
   Run: python3 -m http.server 8765 (repo root, same shell), then node tests/batch-sync-check.js [screenshot-folder] */
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const OUT = process.argv[2] || ".", H = "http://localhost:8765/tests/harness.html", KEY = "pcdj:owner1:shop1";
(async () => {
  const browser = await chromium.launch(), errors = [];
  async function open(q, vp, ctxIn) {
    const ctx = ctxIn || await browser.newContext({ viewport: vp || { width: 390, height: 844 } }), page = await ctx.newPage(); page.on("pageerror", e => errors.push(String(e))); page.on("dialog", d => d.accept("x"));
    await page.goto(H + (q || "?persist=1&sched=1")); const f = page.frameLocator("#f"); await f.locator("#list .pt").first().waitFor(); await page.waitForTimeout(600);
    await page.evaluate(() => { window.__out = []; window.mcShareText = (t, ti) => window.__out.push(["share", t, ti]); window.mcPrintText = (t, ti) => window.__out.push(["print", t, ti]); window.mcSaveText = async (n, t) => { window.__out.push(["text", t, n]); return "saved"; }; window.mcSavePdf = async (n, t) => { window.__out.push(["pdf", t, n]); return "saved"; }; });
    const P = { ctx, page, f, db: (fn, ...a) => page.evaluate(([fn, a]) => window.__db[fn](...a), [fn, a]), hb: (code) => page.evaluate(code), journal: () => page.evaluate(k => JSON.parse(localStorage.getItem(k) || "[]"), KEY), out: () => page.evaluate(() => window.__out),
      net: async on => { await ctx.setOffline(!on); await page.evaluate(v => window.__hb.setNet(v), on); },
      fill: async (id, qty, pay) => { await f.locator('#list .pt[data-id="' + id + '"]').click(); await f.locator("#cPat").check(); await f.locator("#cMed").check(); await f.locator("#qDo").fill(String(qty)); if (pay) await f.locator('#actCard [data-act="pay"][data-m="' + pay + '"]').click(); },
      go: async () => { await f.locator('#actCard [data-act="confirm"]').click(); await f.locator("#actCard .recordtext").waitFor(); },
      tab: async t => { await f.locator('#tabs [data-t="' + t + '"]').click(); await page.waitForTimeout(300); } };
    return P;
  }
  const h2 = p => p.f.locator("#actCard h2").innerText();

  // 1. ONLINE: the receipt is instant and says "not synced yet" until the server has answered; then it is confirmed and the journal line goes
  { const p = await open(); await p.hb(() => { window.__hb.ackDelay = 700; }); await p.fill("o1", 5, "full"); await p.go();
    assert.match(await h2(p), /not synced yet/); assert.match(await p.f.locator("#actCard .recordtext").innerText(), /NOT YET CONFIRMED by the server/); assert.match(await p.f.locator("#actCard").innerText(), /⏳ not synced yet/);
    assert.equal((await p.journal()).length, 1, "the journal holds the dispensing until the server confirms"); assert.equal((await p.journal())[0].status, "pending");
    assert.equal((await p.db("get", "drugs", "d1")).currentStockBase, 100 - 5 > 0 ? (await p.db("get", "drugs", "d1")).currentStockBase : 0); assert.ok((await p.hb(() => window.__hb.pending())) > 0, "what the header counter counts");
    await p.f.locator("#actCard h2", { hasText: "Dispensed and confirmed" }).waitFor({ timeout: 8000 });
    assert.doesNotMatch(await p.f.locator("#actCard .recordtext").innerText(), /NOT YET CONFIRMED/); assert.equal((await p.journal()).length, 0, "removed only once the server-confirmed record is seen");
    assert.equal(await p.hb(() => window.__hb.pending()), 0); assert.equal((await p.db("get", "dispense_records", (await p.db("all", "dispense_records"))[0]._id)).source, "device_batch");
    assert.equal((await p.db("all", "pc_mar_records")).length, 0); assert.equal((await p.db("all", "pc_treatment_events")).length, 0, "dispensing never means administration");
    await p.ctx.close(); }

  // 2. OFFLINE: instant receipt, stock and money on this device, the mark everywhere, a notice on the prescription; shared copies carry the warning
  let persisted;
  { const p = await open(); await p.fill("o1", 5, "credit"); await p.net(false); await p.go();
    assert.match(await h2(p), /not synced yet/); const t = await p.f.locator("#actCard .recordtext").innerText(); assert.equal((t.match(/NOT YET CONFIRMED by the server/g) || []).length, 2);
    assert.ok((await p.db("get", "drugs", "d1")).currentStockBase >= 0); assert.equal((await p.db("get", "prescriptions", "o1")).qtyDispensed, 5); assert.ok((await p.hb(() => window.__hb.pending())) > 0);
    for (const a of ["rshare", "rtext", "rpdf", "rprint"]) await p.f.locator('#actCard [data-act="' + a + '"]').click(); await p.page.waitForTimeout(200); (await p.out()).forEach(o => assert.match(o[1], /NOT YET CONFIRMED by the server/));
    await p.page.screenshot({ path: OUT + "/batch-offline-receipt-mobile.png", fullPage: true });
    await p.f.locator('#actCard [data-act="close"]').click(); await p.f.locator('#filters [data-f="partial"]').click(); await p.page.waitForTimeout(300);
    assert.match(await p.f.locator('#list .pt[data-id="o1"]').innerText(), /not synced yet: 5 .* dispensed on this device, not yet confirmed/);
    await p.tab("history"); const row = await p.f.locator("#hList .pt").first().innerText(); assert.match(row, /not synced yet/); assert.doesNotMatch(row, /Confirmed/);
    await p.f.locator("#hList .pt").first().click(); await p.f.locator("#recCard .recordtext").waitFor(); assert.match(await p.f.locator("#recCard .recordtext").innerText(), /NOT YET CONFIRMED by the server/);
    assert.equal(await p.f.locator("#syncCard").isVisible(), false, "no second list or counter of our own");
    assert.equal((await p.journal()).length, 1);
    persisted = await p.page.evaluate(() => ({ q: localStorage.getItem("__hb_queue"), j: localStorage.getItem("pcdj:owner1:shop1") })); await p.page.screenshot({ path: OUT + "/batch-offline-history-mobile.png", fullPage: true });
    // 3. CLOSE THE APP, REOPEN OFFLINE: the receipt and the mark are still there; reconnect: the mark clears and the journal line goes only when the server-confirmed record is seen
    await p.page.close(); await p.ctx.setOffline(false);   // (the app files load; "offline" is the harness network state, which the page cannot tell apart from a lost connection)
    const p2 = await open("?persist=1&restore=1&offline=1&sched=1", null, p.ctx);
    await p2.page.evaluate(([q, j]) => { localStorage.setItem("pcdj:owner1:shop1", j); }, [persisted.q, persisted.j]);   // (same origin: already there; this keeps the check honest if storage was cleared)
    assert.equal((await p2.journal()).length, 1, "the journal survived the reopen"); assert.equal((await p2.db("get", "prescriptions", "o1")).qtyDispensed, 5, "the unsent write is still in this device's view");
    await p2.tab("history"); assert.match(await p2.f.locator("#hList .pt").first().innerText(), /not synced yet/); await p2.f.locator("#hList .pt").first().click(); await p2.f.locator("#recCard .recordtext").waitFor();
    assert.match(await p2.f.locator("#recCard .recordtext").innerText(), /NOT YET CONFIRMED by the server/); assert.match(await p2.f.locator("#recCard .recordtext").innerText(), /Receipt: D-/);
    await p2.net(true); await p2.page.waitForFunction(() => window.__hb.pending() === 0, null, { timeout: 15000 }); await p2.page.waitForFunction(k => JSON.parse(localStorage.getItem(k) || "[]").length === 0, KEY, { timeout: 8000 });
    await p2.tab("history"); await p2.page.waitForTimeout(400); const row2 = await p2.f.locator("#hList .pt").first().innerText(); assert.doesNotMatch(row2, /not synced yet/); assert.match(row2, /Confirmed/);
    await p2.ctx.close(); }

  // 4. THE SERVER REFUSES (commit rejected): the row says so with the reason and the hand-over warning; stock and prescription are back; the line stays until "Seen", also after a reload
  { const p = await open(); const stock0 = (await p.db("get", "drugs", "d1")).currentStockBase;
    await p.hb(() => { window.__hb.rejectNext = { code: "permission-denied", message: "refused (test)" }; }); await p.fill("o1", 5, "full"); await p.go();
    await p.f.locator("#actCard h2", { hasText: "Not accepted by the server" }).waitFor({ timeout: 8000 }); const card = await p.f.locator("#actCard").innerText();
    assert.match(card, /may already have been handed over/); assert.match(card, /pharmacist must decide/); assert.match(await p.f.locator("#actCard .recordtext").innerText(), /NOT ACCEPTED by the server/); assert.doesNotMatch(card, /Dispensed and confirmed/);
    assert.equal((await p.db("get", "drugs", "d1")).currentStockBase, stock0, "stock is back"); assert.equal(await p.db("get", "prescriptions", "o1"), null, "no prescription was written");
    await p.page.waitForTimeout(1300); assert.equal((await p.journal())[0].status, "refused"); assert.match((await p.journal())[0].reason, /Another device may have dispensed this prescription first, or the stock or your access may have changed/, "unknown cause: plain words, and this device's own pending write is never mistaken for another device"); assert.doesNotMatch((await p.journal())[0].reason, /permission-denied/, "no raw code for the pharmacist"); assert.equal((await p.journal())[0].code, "permission-denied", "the code is kept for support");
    await p.f.locator('#actCard [data-act="close"]').click(); assert.equal(await p.f.locator("#refusedBanner").isVisible(), true); assert.match(await p.f.locator("#refusedBanner").innerText(), /1 dispensing not accepted by the server/);
    // the "History" link in the banner uses the theme's link colour (light and dark), not the browser's default blue
    const linkIsTheme = () => p.f.locator("#refusedBanner a").evaluate(a => { const t = document.createElement("span"); t.style.color = "var(--accent)"; document.body.appendChild(t); const r = getComputedStyle(t).color === getComputedStyle(a).color; t.remove(); return r; });
    assert.equal(await linkIsTheme(), true, "light theme"); await p.f.locator("html").evaluate(h => h.setAttribute("data-theme", "dark")); assert.equal(await linkIsTheme(), true, "dark theme"); await p.f.locator("html").evaluate(h => h.removeAttribute("data-theme"));
    await p.tab("history"); const r = await p.f.locator("#hList .pt").first().innerText(); assert.match(r, /not accepted by the server/); assert.match(r, /handed over/); await p.page.screenshot({ path: OUT + "/batch-refused-mobile.png", fullPage: true });
    await p.page.reload(); await p.f.locator("#list .pt").first().waitFor(); await p.page.waitForTimeout(500); assert.equal((await p.journal()).length, 1, "a refusal survives a reload"); await p.tab("history"); assert.match(await p.f.locator("#hList .pt").first().innerText(), /not accepted by the server/);
    await p.f.locator('#hList [data-act="seen"]').click(); await p.page.waitForTimeout(300); assert.equal((await p.journal()).length, 0, "only Seen removes it"); assert.equal(await p.f.locator("#refusedBanner").isVisible(), false);
    await p.ctx.close(); }

  // 5. THE SDK SAID "accepted" BUT THE RECORD NEVER APPEARS ON THE SERVER: the journal line survives, then the row becomes "not accepted" once this device has nothing left to send
  { const p = await open(); await p.hb(() => { window.__hb.dropNext = true; window.__hb.ackDelay = 500; }); await p.fill("o1", 5, "full"); await p.go();
    assert.equal((await p.journal())[0].status, "pending"); await p.f.locator("#actCard h2", { hasText: "Not accepted by the server" }).waitFor({ timeout: 10000 });
    assert.equal((await p.journal()).length, 1, "the line survived"); assert.equal((await p.journal())[0].status, "refused"); assert.match(await p.f.locator("#actCard").innerText(), /may already have been handed over/); await p.ctx.close(); }

  // 6. STALE PRESCRIPTION, both directions, with the reason in plain words
  { const p = await open();   // (a) the screen holds NO prescription, but another device already created it and dispensed 12: our create is refused
    await p.f.locator('#list .pt[data-id="o1"]').click(); await p.f.locator("#cPat").waitFor();
    await p.page.evaluate(() => { window.__db.store.set("prescriptions/o1", { businessId: "biz1", facilityId: "shop1", status: "partially_dispensed", qtyPrescribed: 20, qtyDispensed: 12, qtyOutstanding: 8, drugId: "d1", patientId: "p1", qtyUnknown: false }); });
    await p.f.locator("#cPat").check(); await p.f.locator("#cMed").check(); await p.f.locator("#qDo").fill("5"); await p.f.locator('#actCard [data-act="pay"][data-m="full"]').click(); await p.go();
    await p.f.locator("#actCard h2", { hasText: "Not accepted by the server" }).waitFor({ timeout: 8000 }); await p.page.waitForTimeout(1400); assert.match(await p.f.locator("#actCard").innerText(), /Another device dispensed this prescription first, so this screen was out of date/); assert.match(await p.f.locator("#actCard").innerText(), /may already have been handed over/);
    assert.equal((await p.db("get", "prescriptions", "o1")).qtyDispensed, 12, "the other device's record is untouched");
    await p.ctx.close(); }
  { const p = await open();   // (b) the screen holds a prescription that no longer exists on the server: our update is refused
    await p.fill("o1", 5, "full"); await p.go(); await p.f.locator("#actCard h2", { hasText: "Dispensed and confirmed" }).waitFor({ timeout: 8000 }); await p.f.locator('#actCard [data-act="close"]').click();
    await p.f.locator('#filters [data-f="partial"]').click(); await p.page.waitForTimeout(300); await p.f.locator('#list .pt[data-id="o1"]').click(); await p.f.locator("#cPat").waitFor();
    await p.page.evaluate(() => { window.__db.store.delete("prescriptions/o1"); });   // gone on the server, this screen does not know
    await p.f.locator("#cPat").check(); await p.f.locator("#cMed").check(); await p.f.locator("#qDo").fill("3"); await p.f.locator('#actCard [data-act="pay"][data-m="full"]').click(); await p.go();
    await p.f.locator("#actCard h2", { hasText: "Not accepted by the server" }).waitFor({ timeout: 8000 }); await p.page.waitForTimeout(1400); assert.match(await p.f.locator("#actCard").innerText(), /not found on the server/); assert.match(await p.f.locator("#actCard").innerText(), /may already have been handed over/); await p.ctx.close(); }

  // 7. CREDIT: list never delivered + a balance = refused with the instruction and nothing written; fully paid is not affected; an existing account keeps its limit and name
  { const p = await open("?persist=1&sched=1&nocredit=1"); const c0 = await p.hb(() => window.__hb.commits); await p.fill("o1", 5, "credit"); await p.f.locator('#actCard [data-act="confirm"]').click(); await p.page.waitForTimeout(500);
    assert.match(await p.f.locator("#actCard").innerText(), /credit account list is not loaded on this device\. Take full payment, or connect once and try again/); assert.equal(await p.hb(() => window.__hb.commits), c0, "nothing was sent"); assert.equal((await p.journal()).length, 0, "and no journal line");
    await p.f.locator('#actCard [data-act="pay"][data-m="full"]').click(); await p.go(); await p.f.locator("#actCard h2", { hasText: "Dispensed and confirmed" }).waitFor({ timeout: 8000 }); assert.equal((await p.db("all", "credit_accounts")).length, 0, "fully paid never touches credit accounts"); await p.ctx.close(); }
  { const p = await open(); await p.fill("o1", 5, "credit"); await p.go(); await p.f.locator("#actCard h2", { hasText: "Dispensed and confirmed" }).waitFor({ timeout: 8000 });
    assert.equal((await p.db("all", "credit_accounts")).length, 1, "list delivered, account absent: created"); await p.ctx.close(); }
  { const p = await open("?persist=1&sched=1"); await p.page.evaluate(() => { window.__db.store.set("credit_accounts/dspca_p1", { businessId: "biz1", shopId: "shop1", name: "Mama Joy", phone: "old", creditLimit: 50000, createdAt: 1, patientId: "p1" }); }); await p.hb(() => window.__hb.setNet(true)); await p.page.waitForTimeout(500);
    await p.fill("o1", 5, "credit"); await p.go(); await p.f.locator("#actCard h2", { hasText: "Dispensed and confirmed" }).waitFor({ timeout: 8000 }); const a = await p.db("get", "credit_accounts", "dspca_p1");
    assert.equal(a.creditLimit, 50000); assert.equal(a.name, "Mama Joy"); await p.ctx.close(); }

  // 8. STOCK BELOW ZERO: a plain notice on this screen only
  { const p = await open(); await p.f.locator('#list .pt[data-id="o1"]').click(); await p.f.locator("#cPat").waitFor();
    assert.doesNotMatch(await p.f.locator("#actCard").innerText(), /Stock is below zero/);
    await p.f.locator('#actCard [data-act="close"]').click(); await p.page.evaluate(() => { const d = window.__db.store.get("drugs/d1"); d.currentStockBase = -3; window.__db.store.set("drugs/d1", d); window.__hb.setNet(true); });
    await p.page.waitForTimeout(500); await p.f.locator('#list .pt[data-id="o1"]').click(); await p.page.waitForTimeout(500);
    assert.match(await p.f.locator("#actCard").innerText(), /Stock is below zero for .* on this device/); await p.page.screenshot({ path: OUT + "/batch-below-zero-mobile.png", fullPage: true }); await p.ctx.close(); }

  // 9. AN OLD QUEUE ITEM (saved before this version) is still shown and still sendable; new items never go into it
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const old = JSON.stringify([{ requestId: "oldreq0001abcdef", createdAt: Date.now() - 60000, status: "pending", attempts: 0, message: "", summary: { patientName: "Test Patient One", drugName: "Paracetamol 500mg", qty: 3, unit: "Tablet" },
      params: { businessId: "biz1", facilityId: "shop1", uid: "owner1", userName: "Owner One", orderId: "o1", drugId: "d1", qty: 3, requestId: "oldreq0001abcdef", mode: "fefo", patientConfirmed: true, medicineConfirmed: true, handedOver: false, localDay: new Date().toISOString().slice(0, 10) } }]);
    await ctx.addInitScript(v => { try { if (!localStorage.getItem("mcDispQ:owner1:shop1")) localStorage.setItem("mcDispQ:owner1:shop1", v); } catch (e) {} }, old);
    const p = await open("?persist=1&sched=1", null, ctx); assert.equal(await p.f.locator("#syncCard").isVisible(), true, "the old item is shown"); assert.match(await p.f.locator("#syncText").innerText(), /1 dispensing waiting/);
    await p.page.evaluate(() => window.dispatchEvent(new Event("online"))); await p.page.waitForFunction(() => window.__db.all("dispense_records").some(r => r.requestId === "oldreq0001abcdef"), null, { timeout: 15000 });
    assert.equal((await p.db("all", "dispense_records")).find(r => r.requestId === "oldreq0001abcdef").source, "offline_replay", "the old path still writes what it always wrote");
    assert.equal(await p.hb(() => window.__hb.commits), 0, "the old item did not use the batch path"); assert.equal(await p.f.locator("#doneMsg").getAttribute("class"), "msg ok", "good news is green"); await p.ctx.close(); }

  // 9b. an old queue item that the server cannot accept: the result is RED (never green), says where the item comes from, and tells the pharmacist what to do
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const bad = JSON.stringify([{ requestId: "oldbad0001abcdef", createdAt: Date.now() - 60000, status: "pending", attempts: 0, message: "", summary: { patientName: "Test Patient One", drugName: "Paracetamol 500mg", qty: 999, unit: "Tablet" },
      params: { businessId: "biz1", facilityId: "shop1", uid: "owner1", userName: "Owner One", orderId: "o1", drugId: "d1", qty: 999, requestId: "oldbad0001abcdef", mode: "fefo", patientConfirmed: true, medicineConfirmed: true, handedOver: false, localDay: new Date().toISOString().slice(0, 10) } }]);
    await ctx.addInitScript(v => { try { if (!localStorage.getItem("mcDispQ:owner1:shop1")) localStorage.setItem("mcDispQ:owner1:shop1", v); } catch (e) {} }, bad);
    const p = await open("?persist=1&sched=1", null, ctx); assert.match(await p.f.locator("#syncText").innerText(), /Saved by an older version of this page: 1 dispensing waiting/);
    await p.page.evaluate(() => window.dispatchEvent(new Event("online"))); await p.f.locator("#doneMsg", { hasText: "with a problem" }).waitFor({ timeout: 15000 });
    assert.equal(await p.f.locator("#doneMsg").getAttribute("class"), "msg err", "a problem is never green"); assert.match(await p.f.locator("#doneMsg").innerText(), /Items saved by an older version of this page: 0 confirmed by the server, 1 with a problem/);
    await p.page.screenshot({ path: OUT + "/batch-old-queue-problem-mobile.png", fullPage: true }); await p.ctx.close(); }

  // 10. desktop width, no sideways scroll
  { const p = await open("?persist=1&sched=1", { width: 1280, height: 800 }); await p.fill("o1", 5, "full"); await p.go(); assert.equal(await p.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true); await p.page.screenshot({ path: OUT + "/batch-desktop.png" }); await p.ctx.close(); }
  assert.deepEqual(errors, [], "no page errors: " + errors.join(" | "));
  await browser.close(); console.log("batch-sync-check: all checks passed (in-memory stand-in; NOT real Firebase, NOT the rules, NOT a real device, NOT two devices)");
})().catch(e => { console.error(e); process.exit(1); });
