DEV4_IMPORT_FIX.zip   Developer 4   2026-11-29
ONE zip. Every file is at its final repo path: copy the folders over the repo. If a file is not listed here it is not delivered.
Do not use the import until rules v31 are published.

CODE (these change what the app does)
  pc-ranges-admin.js                    Imported ids now carry a per-facility tag (PCA.facilityTag, PCA.importKey); a file key may be at most 46 characters; no facility selected = nothing imported.
  investigations.html                   Import: honest message when the server refuses a check; confirm waits for the server and shows "not accepted by the server"; "this device" wording.
  laboratory.html                       Wording only: "Saved on this device" instead of "this phone".

TESTS AND TEST DATA
  tests/lab-harness.html                Stand-in mirrors the read rule (?rules=v30 or v31), can refuse or hold a commit. Test only.
  tests/ranges-3e-demo-check.js         The demonstration: 16 checks per screen size, now also old rules, other-facility id, refused write, held write.
  tests/pc-ranges-admin.test.js         Importer tests with the facility tag; two facilities never collide.
  tests/pc-dataset-3e.test.js           Data-file tests with the facility tag.
  tests/ranges-admin-browser-check.js   Updated for the tagged ids.
  tests/pc-import-offline-check.js      (also in the previous zip) reads the cache version from sw.js.
  tests/guidelines-browser-check.js     (also in the previous zip) fills in the publication date.
  tests/guidelines-harness.html         (also in the previous zip) sample guidelines have a publication date.

DOCUMENTS
  docs/DEV4_3E_IMPORT_FIX.md            What the bug was, the six fixes, results, what is not verified, notes for the Lead. READ FIRST.
  docs/DEV4_3E_REPORT.md                Updated: a note at the top that stored ids now carry the facility tag.
  docs/DEV4_ACCEPTANCE_EVIDENCE.md      (also in the previous zip) the evidence table, test counts updated.
  docs/dev4-3e-screenshots/             28 screenshots from the demonstration (phone and desktop), regenerated.

sw.js: I need version mc-v46 (investigations.html, laboratory.html and pc-ranges-admin.js are cached files). sw.js is not in this zip.
Database, rules and permissions: no change. The dataset file docs/DEV4_3E_range-proposals.json is unchanged (its key names are untouched).
Run after copying:  node --test "tests/*.test.js"      (expect 325 of 325)
Browser checks (python3 -m http.server 8765 from the repo root):  node tests/ranges-3e-demo-check.js ./shots
All of this ran on the in-memory stand-in, not the real rules, not real Firebase, not a real device.
