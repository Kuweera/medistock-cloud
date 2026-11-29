LEAD DELIVERY (2026-11-29): sw.js mc-v48 for Developer 4's import fix + contract section 24
Files (same paths): sw.js, docs/DATA_CONTRACT_V19.md. Upload together with DEV4_IMPORT_FIX.zip.
ORDER: 1) rules v31 must be published (CI was green) 2) upload DEV4_IMPORT_FIX.zip and this zip 3) refresh the app twice (mc-v48) 4) only then import the range file once, from one device, online.
Checked in the sandbox with every accepted zip applied: node --test = 361 pass, 0 fail. ranges-3e-demo-check 32 checks pass (in-memory stand-in), ranges-admin-browser-check no page errors. The real dataset planned for two facilities shares 0 ids; a re-import in the same facility creates 0 and skips 24.
NOT checked: the real rules with the tagged ids (my emulator test builds its ids from PCA.planImport, so it follows the change; it runs in CI), a real phone.
