/* Developer 3: treatment.html takes the grace and soon minutes from the facility's pc_reminder_settings (Developer 4's PCRemind) and falls back to PCRemind's defaults when the document is missing,
   out of range, or refused. Real treatment.html in the MAR harness (in-memory, NOT real Firebase). Run: python3 -m http.server 8765, then node tests/stageE-reminder-timings-check.js */
const { chromium } = require("playwright");
const assert = require("node:assert/strict"), fs = require("node:fs");
const src = fs.readFileSync(__dirname + "/../treatment.html", "utf8");

assert.doesNotMatch(src, /const GRACE = 30/, "the numbers are not copied into the page"); assert.match(src, /PCRM\.settingsOf\(/);
const URL = "http://localhost:8765/tests/treatment-harness-att.html?timing=1";
(async () => {
  const browser = await chromium.launch(), errors = [];
  // two pending doses: one planned 45 minutes ago, one planned 40 minutes ahead. Returns the state text shown for each
  async function states(extra) {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); page.on("pageerror", e => errors.push(String(e))); page.on("dialog", d => d.accept());
    await page.goto(URL + (extra || "")); const f = page.frameLocator("#f"); await f.locator("#list").waitFor(); await page.waitForTimeout(900);
    await f.locator('#tabs [data-f="today"]').click(); await page.waitForTimeout(300);
    const row = async key => (await f.locator('#list .pt:has-text("' + key + '")').first().innerText()).replace(/\s+/g, " ");
    const r = { past: await row("TIMING-45"), ahead: await row("TIMING-40") }; await page.context().close(); return r;
  }
  let s = await states("");                                                    // no settings document: the defaults (30 and 30)
  assert.match(s.past, /Late/, "45 min past with the default grace is late"); assert.doesNotMatch(s.ahead, /Due now/, "40 min ahead with the default soon is not due yet");
  s = await states("&settings=" + encodeURIComponent(JSON.stringify({ graceMin: 60, soonMin: 60, escalateAfterMin: 0, appointmentAdvanceMin: 0 })));   // the facility chose 60 and 60
  assert.match(s.past, /Due now/, "45 min past is still inside a 60 minute grace"); assert.match(s.ahead, /Due now/, "40 min ahead is inside a 60 minute soon window");
  s = await states("&settings=" + encodeURIComponent(JSON.stringify({ graceMin: 1, soonMin: 9999 })));        // out of range: PCRemind's defaults, as the alerts page does
  assert.match(s.past, /Late/); assert.doesNotMatch(s.ahead, /Due now/);
  s = await states("&settings=" + encodeURIComponent(JSON.stringify({ graceMin: 60, soonMin: 60 })) + "&denysettings=1");   // refused: defaults, nothing broken
  assert.match(s.past, /Late/); assert.doesNotMatch(s.ahead, /Due now/);
  assert.deepEqual(errors, [], "no page errors: " + errors.join(" | "));
  await browser.close(); console.log("stageE-reminder-timings-check: all checks passed (in-memory stand-in, not real Firebase)");
})().catch(e => { console.error(e); process.exit(1); });
