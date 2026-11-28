MediStock Cloud - Developer 3 (2026-11-29): item 1 additions + item 2 (Stage E) + treatment timings.
Apply on top of item 1 (already accepted). Rules stay at v30. No rules, schema or permission change. sw.js: bump mc-v42 -> mc-v43 (pc-dispense.js, pharmacy.html, treatment.html are cached; treatment.html now also loads pc-remind.js, already in the sw.js list).
Not touched: mc-core.js, sales.html, inventory.html, cash-position.html, pc-sched.js, sw.js, rules.

1. INGREDIENT_IGNORE (pc-dispense.js): new row "generic": acid, vitamin, vit. Nothing else added. Tests: tests/duplicate-orders.test.js (Folic acid vs Ascorbic acid: no warning, Folic acid vs Folic acid still warns; Vitamin C vs Vitamin B12 / Vit B12: no warning). 11 of 11.

2. STAGE E (pharmacy.html): "Clinical details (read only)" inside the prescription form, above the dispensing steps, for open, finished and stopped prescriptions.
   - Without patient.view: only "Clinical details are not available to your role." No button, no read, no error.
   - With patient.view: a button "Show diagnosis, symptoms and treatment plan". Nothing is read until it is pressed. Then: signs and symptoms (pc_complaints, active), diagnosis (pc_diagnoses, active), and the treatment plan(s) with the visit's orders (medicine, procedure and consumable; dose, route, schedule, take-home / given at the facility / ward chart, status).
   - ONLY the visit the prescription came from. Orders and complaints and diagnoses are read by encounterId. A plan belongs to the PATIENT and can continue over later visits (it has no encounterId), so the patient's plans are read and only those holding orders of THIS visit are shown, and only this visit's orders are listed.
   - Never internal clinical notes (pc_clinical_notes is not read; the plan's own clinicalNotes text is not shown either: say if you want it).
   - Server refusal (permission-denied): same quiet note, remembered for the session, not retried. Unreachable and nothing cached: "could not be loaded (no connection...)" with "Try again".
   - Reads only (getDocs, limit 300, equalities only: no new index). Writes nothing.
   - NOT built: the group header link the 2026-11-28 handover mentioned; the Lead's item 2 asked for the form only.
   Test: tests/stageE-clinical-check.js (390px and 1280px; with and without patient.view; refused; unreachable then retry; another visit of the same patient not mixed in; internal note never read).

3. treatment.html reads pc_reminder_settings/<facility> (one onSnapshot) and uses PCRemind (PCRM.settingsOf) for grace and soon. The page no longer contains the numbers 30 and 30: before the document arrives, and when it is missing, out of range or refused, PCRM.settingsOf(null) gives Developer 4's defaults.
   Test: tests/stageE-reminder-timings-check.js (45 min past and 40 min ahead: defaults give Late and not due; 60/60 gives Due now for both; out of range and refused give the defaults). Fails on the old page.
   pc_reminder_settings is readable with treatment.administer, treatment.prescribe or settings.manage (v30). A user with none of these gets the refusal path (defaults).

HARNESS (my files): tests/harness-stage6.html: user ?as=pharmnoview (no patient.view); getDocs now records the collection in window.__qreads. tests/treatment-harness-att.html: a single-document snapshot (pc_reminder_settings), and switches ?timing=1, ?settings=<json>, ?denysettings=1 (default data unchanged).

WORDING: the new strings say "this device", not "phone". The older "phone" strings are item 5, not yet done.
