> **UPDATE 2026-11-29: the import was changed after the owner found it blocked on a real phone. Read `docs/DEV4_3E_IMPORT_FIX.md` first.** Imported ids now carry a per-facility tag (`rr_<tag>_<key>_v1`), so any id written as `rr_<key>_v1` below is the file's own key, not the stored id.

# DEV4 3e report: seed proposals dataset and its import (2026-11-29)

**Nothing is activated.** The file only becomes 24 drafts when a `ranges.manage` person imports it. Nothing is in use until a different person with `ranges.approve` approves each one. No clinical value is in app code, `sw.js` or a page; the file lives in `docs/`.

## Delivered (changed and new files only)
| File | What |
|---|---|
| `docs/DEV4_3E_range-proposals.json` | NEW. The corrected dataset (24 drafts, 14 not-configured items) |
| `pc-ranges.js` | CHANGED. `muacCm` (cm) added to `PCR.VITALS` (Lead approved). No number added |
| `pc-ranges-admin.js` | CHANGED. `planImport` returns the optional `notConfigured` list (display only, bounded, plain text; never creates a record) |
| `investigations.html` | CHANGED. Import preview shows the not-configured list; cards show "Evidence status"; long keys wrap on a phone |
| `tests/pc-dataset-3e.test.js` | NEW. 15 tests on the data file |
| `tests/pc-ranges.test.js` | CHANGED. The vitals list now includes `muacCm` |
| `tests/lab-harness.html` | CHANGED. Test-only: a user switch (`?uid=`), seed data, an offline flag, a dump; two test users (importer A with `ranges.manage`; reviewer B with `ranges.manage` + `ranges.approve`) |
| `tests/ranges-3e-demo-check.js` | NEW. The demonstration, phone and desktop |
| `docs/DEV4_3E_SOURCE_CONFLICTS.md` | UPDATED |
| `docs/DEV4_3E_DEV3_INTEGRATION_NOTE.md` | NEW. For Developer 3, through the Lead |
| `docs/DEV4_STAGE4_DEVICE_CHECKLIST.md` | NEW. Real Android checklist with the expected result per step |
| `docs/dev4-3e-screenshots/` | NEW. 20 screenshots (10 phone, 10 desktop) |

Database or security changes: **none**. Rules stay v30.

## The three changes you asked for
1. Fever methods: only `axillary` and `rectal` (the 38.0 row changed from `rectal_or_core`).
2. Review flags: 16 `review_required` (8 pulse and systolic BP rows added to fever, fast breathing and pregnancy); respiratory-rate normals, MUAC and SpO2 stay plain drafts labelled "clinician approval required".
3. UCG wording (MUAC p. 869 "115 mm and below"; fast breathing "more than") in the source notes as "as recorded by the Lead on 2026-11-25; not verified against the PDF". I do not hold the UCG text.
Also: no young-infant row (in the not-configured list); the SpO2 below-94 sentence stays in `boundaryNote`.

## Tests (actual results)
- `node --test "tests/*.test.js"`: **324 run, 324 pass** (was 309; 15 new data-file tests, 1 updated).
- The data-file tests check: 24 valid drafts, none approved, origin `evidence_proposal`, deterministic ids, a second import creates nothing; review flags; fever sites; MUAC at 11.4, 11.5, 12.4, 12.5 and the age edges 5 and 60 months; fast-breathing cut-offs; SpO2 at 89 and 90 and the flag cases; pregnancy text-only row; UCG values exactly as in the evidence table and the age edges 12, 72 and 156 months; drafts give no alert (with a positive control after approval); no rule conflict warning for approved MUAC and fever rules; the not-configured list creates nothing; no clinical value from the file appears in app code.
- Chromium, phone 390x844 and desktop 1280x800: `node tests/ranges-3e-demo-check.js /tmp`. **12 checks at each size, all pass, no page errors, no sideways scrolling.** Steps: import (13 ranges + 11 rules, all drafts, audit written); re-import creates 0 (24 skipped); drafts give no range or alert and an observation saved then keeps "no interpretation"; approve by a second person (11.4 cm severe, exactly 11.5 cm moderate only, 12.5 cm nothing); reject (reason and reviewer kept, never active); edit then approve (original proposal untouched); supersede (v1 superseded in the same step, observations saved earlier are unchanged and no write touched `pc_triage`); pregnancy text-only row; custom rule with own source, overlap warning, self-approval labelled and not blocked, conflict shown; unconfigured measure reads "not configured", never normal; **offline** (the screen refuses to import what it cannot check; nothing written); **two devices** that have not synced (same 24 ids, merging by path gives 24 documents, no duplicates).
- Also re-run after my changes: `ranges-admin-browser-check` and `lab-catalogue-check` (results in the reply).

## Plainly: what this does NOT prove
- It ran on the **in-memory stand-in**, not real Firebase, not the real security rules, not a real device, and not the real offline queue (the stand-in writes at once).
- On two unsynced devices, the second device's write to an existing id becomes an update of that document. Whether the real rules accept or refuse that for a different user **I have not checked and the stand-in cannot show**. Please have the emulator test it. (Either way the ids are identical, so no duplicate document can exist.)
- The values the "reviewer" typed in the edit and supersede steps (150 and 155) are TEST values to exercise the screen. They are not clinical and are not in the file.
- The visit screen is not integrated (see the note for Developer 3). The 24 drafts' real-world effect at triage cannot be shown until it is.
- I have not read the UCG, WHO or other source pages; every reference is as given in the evidence proposal.

## Remaining work
1. The owner names the reviewer (different from the importer); import through the screen; review order: pulse, blood pressure, pregnancy, then fever sites and fast breathing.
2. Developer 3: mount `PCO.interpret` on the visit screen with site, `emergency_signs` and calm/crying inputs; read `pc_reminder_settings`.
3. Emulator check of the second-device case; real-device Android test (checklist).
4. The final integrated report (directive section 8) and the evidence table for acceptance tests 1 to 16.
