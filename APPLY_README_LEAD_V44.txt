LEAD DELIVERY (2026-11-29): sw.js mc-v44, emulator test v32, contract section 21, for Developer 4's 3e import zip
Upload together with DEV4_3E_IMPORT.zip. Files in this zip (same paths): sw.js, tests-emulator/rules.test.js, docs/DATA_CONTRACT_V19.md. Rules unchanged (v30).
Checked in the sandbox with Developer 3's Stage E build and Developer 4's zip applied: node --test = 335 pass, 0 fail; ranges-3e-demo-check, ranges-admin-browser-check, lab-catalogue-check pass (in-memory stand-in, not real Firebase).
NOT checked: the new v32 emulator test has never run (GitHub CI only).
Order of upload: Developer 3 item 1b + Stage E zip, lead-v43 is replaced by this lead-v44 (sw.js v44 already includes the v43 files). Refresh the app twice afterwards.
