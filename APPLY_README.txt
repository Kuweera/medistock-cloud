DEV4_APPROVE_DATE_FIX.zip   Developer 4   2026-11-30
ONE zip. Every file is at its final repo path: copy the folders over the repo. If a file is not listed here it is not delivered.
Needs rules v32 (the Lead's change). Do not publish this without v32: the new approve is refused by v31 and the screen says so.
sw.js is NOT in this zip. Cached files that changed: investigations.html, pc-ranges-admin.js, pc-ranges.js, pc-obs.js  ->  version mc-v50.

CODE
  investigations.html            Approve form: "Effective from * (needed to approve)" (empty by default) and "Review by (optional)", errors beside the field, a calm note about a future day, waits for the server's answer.
  pc-ranges-admin.js             approve() takes both dates from the form, validates them, writes them in the same patch; PCA.todayIso; PCA.approvalDates.
  pc-ranges.js                   PCR.resolve reports notYetEffective (an approved item whose effective day has not come).
  pc-obs.js                      PCO.interpret says "not in effect yet" instead of "a proposal awaits approval" for such an item. deviceStatus and statusOfRecord are untouched.

TESTS AND TEST DATA
  tests/ranges-approve-date-check.js   NEW. The check for exactly this bug: imported drafts with no date, approve with the reviewer's date; 10 checks per screen size.
  tests/lab-harness.html               The stand-in now mirrors the approve write rule (?rules=v32 default, ?rules=v31 old). Test only.
  tests/ranges-3e-demo-check.js        The demonstration now sets the date on the approve form.
  tests/ranges-admin-browser-check.js  Updated: the error for a missing date is beside the date field.
  tests/pc-ranges-admin.test.js        New date tests for approve(); the allowed approve keys include the two dates.
  tests/pc-obs.test.js                 New: the future-date messages (range and rule, with other drafts present).

DOCUMENTS
  docs/DEV4_APPROVE_DATE_FIX.md                 What the bug was, what changed, results, what is NOT verified. READ FIRST.
  docs/dev4-approve-date-screenshots/           10 screenshots (phone and desktop): the form, the error beside the field, approved, the future-date note, the old-rules refusal.

docs/FIELD_EXPLANATIONS.md: no change needed (the approve form reuses the already explained labels).
Database, rules and permissions: no change from me.
Run after copying:  node --test "tests/*.test.js"      (expect 327 of 327 on my tree)
Browser checks (python3 -m http.server 8765 from the repo root):  node tests/ranges-approve-date-check.js ./shots
All of this ran on the in-memory stand-in, not the real rules, not real Firebase, not a real device.
