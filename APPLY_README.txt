DEV4_FINAL_EVIDENCE.zip   Developer 4   2026-11-29
Every file below is at its final path in the repo. Copy the folders over the repo. Nothing else is delivered.

NEW
  docs/DEV4_ACCEPTANCE_EVIDENCE.md      The evidence table for acceptance tests 1 to 16: what was verified, by which test, and what was not.

CHANGED (tests and test data only; no page, no engine, no rules, no sw.js)
  tests/pc-import-offline-check.js      Reads the cache version from sw.js instead of the fixed text "mc-v31" (the check failed on every newer sw.js).
  tests/guidelines-browser-check.js     Fills in the publication date, which the page requires to approve an entry.
  tests/guidelines-harness.html         Test data: the sample guidelines now have a publication date.

Cache: none of these files is in sw.js's cache list, so I do not need a new mc-v45 for this zip. The Lead decides.
Database, rules and permissions: no change.
Run after copying:  node --test "tests/*.test.js"
  Browser checks (need python3 -m http.server 8765 from the repo root): node tests/guidelines-browser-check.js ./shots   and   node tests/pc-import-offline-check.js
These ran on the in-memory stand-in, not real Firebase, not the real rules, not a real device.
