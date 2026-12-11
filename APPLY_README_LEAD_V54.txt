MediStock Cloud - Lead zip v54 (2026-12-11)
Contains: sw.js (mc-v54) and docs/LEAD_REPLY_DEV3_ZIP5.md. No rules, schema or permission change.

HOW TO APPLY (owner)
1. Upload Developer 3's zip 5 (medistock-dev3-zip5-wording.zip) to GitHub first. It changes encounter.html, treatment.html, 3 test files, 2 docs.
2. Then upload THIS zip. It replaces sw.js only (cache name mc-v53 -> mc-v54) and adds one doc.
3. Wait for CI. Tell me if it is red.
4. On the phone, open the app once online so the new version is picked up, then close and reopen it.

WHY sw.js: encounter.html and treatment.html are cached pages. Without the new cache name phones keep the old wording.

TESTED (Lead, in-memory stand-ins, headless Chromium): node --test tests/*.test.js = 384/384; browser checks stageD-close-visit, treatment, stageC-consumable-pharmacy, encounter-obs, encounter-guidance, offline-safety, browser-check all pass.
NOT VERIFIED: real phone, real Firebase, emulator rules, layout by eye. Pharmacy go-live is still NOT cleared (owner must repeat Part 2 of docs/DEV3_REAL_DEVICE_TEST_SCRIPT.md v3).
Next free sw.js number: mc-v55.
