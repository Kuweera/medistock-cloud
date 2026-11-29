LEAD DELIVERY (2026-11-29): sw.js mc-v47 for Developer 3 item 4 zip 1, rules emulator tests v32, contract section 23
Files (same paths): sw.js, firestore.rules (rules v31: the import probe fix, unchanged since lead-v46), tests-emulator/rules.test.js, docs/DATA_CONTRACT_V19.md
This zip REPLACES lead-v46's copies of rules.test.js and the contract (it contains everything in lead-v46 plus the new items), so upload it AFTER lead-v46 or instead of it.
Upload together with medistock-dev3-item4-zip1-batch-write.zip. Then publish the rules (v31) once CI is green. Refresh the app twice afterwards (mc-v47).
Checked in the sandbox with everything applied: node --test = 360 pass, 0 fail. batchOps dry-run on the emulator seed data: first dispensing on credit gives 11 documents, fully paid has no credit rows, a second dispensing updates the prescription, an over-quantity throws before anything is built.
NOT checked: all the new emulator tests (rules v31 import probe, 6 batch dispensing tests) have never run (GitHub CI only).
