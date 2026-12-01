DEV4_VISIT_INTEGRATION.zip   Developer 4   2026-12-01
ONE zip. Every file is at its final repo path: copy the folders over the repo. If a file is not listed here it is not delivered.
Built on the tree in for-dev4-latest.zip. NOT touched: treatment.html, encounters.html, pharmacy.html, pc-dispense.js, firestore.rules, sw.js.
Needs rules v33 (acknowledgement written in the same batch as the triage record).

sw.js (yours to change):  ADD the new file pc-triage-obs.js to the cache list and raise the version: mc-v51 for this zip (mc-v52 if Developer 3's fix lands first).
  Cached files that changed: encounter.html, pc-ranges.js, pc-obs.js. New cached file: pc-triage-obs.js.
  Until you do, ONE unit test fails on purpose: "service worker: every local script/page used by the new and Patient Care pages is cached" (encounter.html uses pc-triage-obs.js).

CODE
  encounter.html                  Triage tab: context questions (temperature site, emergency signs, breathing state, pregnancy for women, repeat of an earlier reading), live interpretation, stored interp/ctx/repeatOf, acknowledgement at save (same batch) or later from the card, "Needs acknowledgement" mark. Only the triage part changed; the facility's older warning line is unchanged. 3 original lines edited, the rest is additions.
  pc-triage-obs.js                NEW. Pure helpers (no clinical value, no database): context, interpretation of each measurement, the fields to store, acknowledgement documents, lines of a saved card read from the stored record.
  pc-ranges.js                    PCR.shortSource; resolve returns sourceShort; describe uses it (shorter reference line, source and version still named).
  pc-obs.js                       Snapshot carries rangeSource and alerts[].source. deviceStatus and statusOfRecord untouched.

TESTS AND TEST DATA
  tests/pc-triage-obs.test.js         NEW. 13 unit tests of the helpers.
  tests/encounter-obs-harness.html    NEW. In-memory stand-in for the real encounter.html; mirrors the v33 acknowledgement rule and the pc_triage limits. Test only. (Developer 2's encounter-harness.html is untouched.)
  tests/encounter-obs-check.js        NEW. The real visit screen, phone and desktop, 14 checks each.

DOCUMENTS
  docs/DEV4_VISIT_INTEGRATION.md      What was built, the exact stored fields, how the two lines look when they disagree, the two places where I changed your decision 5, results, what is NOT verified. READ FIRST.
  docs/FIELD_EXPLANATIONS.md          The current file from your zip with ONLY my 6 rows added (Where was the temperature taken? / Emergency signs present? / Breathing during the count / Pregnancy / This repeats an earlier reading / Note about the alert (optional)).
  docs/dev4-visit-screenshots/        14 screenshots (phone and desktop), including visit-obs-*-3-two-lines-disagree.png.

Database, rules and permissions: no change from me.
Run after copying:  node --test "tests/*.test.js"   (on my tree: 340 run, 339 pass; the one failure is the sw.js test above)
Browser check (python3 -m http.server 8765 from the repo root):  node tests/encounter-obs-check.js ./shots
All of this ran on the in-memory stand-in, not the real rules, not real Firebase, not a real device.
