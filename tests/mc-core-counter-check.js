/* Developer 3: the header counter, exercised with the REAL mc-core.js (and the page's own PCD.buildDispenseBatch) against a stand-in Firebase SDK (tests/fake-firebase.mjs, served in place of the gstatic modules).
   Proves what MC.pendingDocs() counts for a dispensing: the unsent documents of the tables mc-core holds (drugs, batches, receipts, sales, credit_transactions, credit_accounts), 0 once the server has accepted.
   NOT the real SDK, NOT a real device; nav.js itself is not run (its source is checked to read MC.pendingDocs()). Run: python3 -m http.server 8765 (repo root, same shell), then node tests/mc-core-counter-check.js */
const { chromium } = require("playwright");
const assert = require("node:assert/strict"), fs = require("node:fs");
const root = __dirname + "/..";
(async () => {
  const fake = await import(require("url").pathToFileURL(__dirname + "/fake-firebase.mjs").href);
  const browser = await chromium.launch(), errors = [];
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); page.on("pageerror", e => errors.push(String(e)));
  const FB = "https://www.gstatic.com/firebasejs/12.19.0/";
  await page.route(FB + "firebase-app.js", r => r.fulfill({ contentType: "text/javascript", body: fake.appModule() }));
  await page.route(FB + "firebase-auth.js", r => r.fulfill({ contentType: "text/javascript", body: fake.authModule() }));
  await page.route(FB + "firebase-firestore.js", r => r.fulfill({ contentType: "text/javascript", body: fake.firestoreModule() }));
  await page.goto("http://localhost:8765/tests/mc-core-counter.html");
  assert.equal(await page.evaluate(() => window.__ready), true, "the real mc-core.js started: " + (await page.evaluate(() => window.__err)));
  await page.addScriptTag({ url: "/pc-dispense.js" }); await page.addScriptTag({ url: "/pc-dispense-ext.js" });
  await page.waitForFunction(() => window.MC && window.MC.entries && window.MC.entries.length >= 6, null, { timeout: 8000 });
  const stat = () => page.evaluate(() => ({ pending: window.MC.pendingDocs(), tables: window.MC.entries.filter(e => e.core).map(e => e.coll).sort() }));
  await page.evaluate(() => {   // seed what a pharmacy has: one medicine, one batch, one credit account, in this user's scope
    const b = { businessId: "biz1", shopId: "shop1" }, F = window.__fake;
    F.seed("drugs/d1", Object.assign({ name: "Ceftriaxone inj", baseUnit: "Vial", baseUnitsPerStock: 10, retailBase: 1000, currentStockBase: 20 }, b));
    F.seed("batches/bA", Object.assign({ drugId: "d1", batchNumber: "A1", expiryDate: "2030-01-01", quantity: 20 }, b));
    F.seed("credit_accounts/dspca_p1", Object.assign({ name: "Mama Joy", creditLimit: 50000, createdAt: 1, patientId: "p1" }, b));
  });
  await page.waitForTimeout(300);
  let s = await stat(); assert.equal(s.pending, 0, "nothing is waiting at the start"); ["batches", "credit_accounts", "credit_transactions", "drugs", "receipts", "sales"].forEach(t => assert.ok(s.tables.includes(t), "mc-core holds " + t));
  let syncCalls = 0; await page.evaluate(() => { window.__sync = 0; window.MC.onSync(() => { window.__sync++; }); });

  // the page's own call (PCD.buildDispenseBatch with the tools of MC.api): part paid, the credit account exists
  const dispense = (rid, qty) => page.evaluate(([rid, qty]) => {
    const api = window.MC.api(window), tools = { db: window.MC.db, doc: api.doc, serverTimestamp: api.serverTimestamp, increment: api.increment, writeBatch: api.writeBatch };
    const b = { businessId: "biz1" }, order = { businessId: "biz1", facilityId: "shop1", kind: "medicine", status: "active", patientId: "p1", patientName: "Test Patient", encounterId: "e1", medicineId: "d1", medicineName: "Ceftriaxone inj", quantityPrescribed: 10, prescribedAt: Date.now(), version: 1 };
    const d = window.PCD.buildDispenseBatch(tools, { businessId: "biz1", facilityId: "shop1", uid: "u1", userName: "Test", orderId: "o-" + rid, drugId: "d1", qty: qty, requestId: rid, mode: "fefo", asOf: new Date(), patientConfirmed: true, medicineConfirmed: true, localDay: new Date().toISOString().slice(0, 10),
      finance: { qty: qty, drugId: "d1", unitPrice: 1000, amountPaid: 1500, customerPhone: "0700 111", businessId: "biz1", facilityId: "shop1", uid: "u1", userName: "Test", patientId: "p1" },
      view: { order: order, rx: null, drug: window.__fake.get("drugs/d1") && Object.assign({ id: "d1" }, window.__fake.get("drugs/d1")), batches: [Object.assign({ id: "bA" }, window.__fake.get("batches/bA"))], credit: { listenerDelivered: true, account: Object.assign({ id: "dspca_p1" }, window.__fake.get("credit_accounts/dspca_p1")) } } });
    window.__lastOps = d.ops.map(o => o.op + " " + o.path); window.__done = false; d.commit().then(() => { window.__done = true; }); return window.__lastOps;
  }, [rid, qty]);

  // OFFLINE: the batch is written locally and waits. Every document of a table mc-core holds counts: drugs 1, batches 1, receipts 2, sales 2, credit_transactions 1, credit_accounts 1 = 8
  await page.evaluate(() => window.__fake.net(false)); const ops = await dispense("aaaa1111bbbb2222", 4); await page.waitForTimeout(300);
  s = await stat(); assert.equal(s.pending, 8, "MC.pendingDocs() counts drugs, batches, receipts, sales and credit (8 documents); the other documents of the dispensing are in tables this core has not loaded: " + ops.join(", "));
  assert.ok(ops.some(o => o === "set dispense_records/aaaa1111bbbb2222_0")); assert.ok(await page.evaluate(() => window.__sync) > 0, "MC.onSync listeners (what nav.js repaints on) were called");
  const nav = fs.readFileSync(root + "/nav.js", "utf8"); assert.match(nav, /MC\.pendingDocs\(\) > 0/); assert.match(nav, /Changes waiting to sync/); assert.match(nav, /Math\.max\(pending, MC && MC\.pendingDocs \? MC\.pendingDocs\(\) : 0\)/, "nav.js shows (n) from MC.pendingDocs()");
  // a second dispensing while still offline: the counter grows, the same documents are not counted twice (batches, drugs: modified again)
  await dispense("cccc3333dddd4444", 2); await page.waitForTimeout(300); s = await stat(); assert.ok(s.pending >= 8 + 5, "the second dispensing adds its new receipts, sales and credit rows: " + s.pending);
  const two = s.pending;
  // RECONNECT: the server accepts everything; the counter goes back to 0
  await page.evaluate(() => window.__fake.net(true)); await page.waitForFunction(() => window.MC.pendingDocs() === 0, null, { timeout: 8000 }); assert.equal((await stat()).pending, 0, "once the server accepted, nothing is waiting");
  assert.deepEqual(await page.evaluate(() => window.__fake.pendingPaths()), []);
  // ONLINE: a dispensing is pending only until the (here 20 ms) acknowledgement
  await dispense("eeee5555ffff6666", 1); await page.waitForTimeout(5); const during = (await stat()).pending; await page.waitForFunction(() => window.MC.pendingDocs() === 0 && window.__done, null, { timeout: 8000 });
  assert.ok(during > 0, "pending right after the write, " + during); assert.equal((await stat()).pending, 0);
  assert.deepEqual(errors, [], "no page errors: " + errors.join(" | "));
  await browser.close(); console.log("mc-core-counter-check: all checks passed (real mc-core.js + the page's PCD.buildDispenseBatch; stand-in Firebase SDK; offline pending " + 8 + ", two dispensings " + two + ", then 0)");
})().catch(e => { console.error(e); process.exit(1); });
