MediStock Cloud - Developer 3, ITEM 1 (2026-11-29): false "Same medicine already ordered" warning.
Apply on top of Stage D (encounter.html and pc-dispense.js are cumulative). No rules, schema, permission or stock-data change. pc-sched.js, mc-core.js, sales/inventory/cash-position NOT touched.

CHANGE
  pc-dispense.js: new PCD.duplicateOrders(draft, activeOrders), PCD.duplicateText(d), PCD.ingredientWords(names), and ONE table PCD.INGREDIENT_IGNORE (rows: forms, units, pharmacopoeia, filler, saltWords). Add a word to a row to ignore it.
    draft = { medicineId, names: [typed name, generic name] }. Same medicineId = always a duplicate. Otherwise names are cut to active-ingredient words (no dosage forms, no strengths or numbers, no BP/USP/IP, no filler, nothing shorter than 4 letters) and any shared word is a duplicate. No ingredient word = never a warning.
    Returns [{ order, matched:[words], sameItem }]. Text: "matched on: paracetamol" or "same medicine in your stock list".
  encounter.html: ONE line (the Same medicine check) now calls PCD.duplicateOrders and shows what matched. It still needs a written reason to continue, as before. pc-dispense.js was already loaded by this page.
  pc-sched.js: unchanged. PCS.duplicateOrders is now unused by any page (grep: only encounter.html called it). PROPOSAL for the Lead: delete it from pc-sched.js, or leave it; I did not touch the shared file.

I ADDED BEYOND THE LEAD'S LIST (same false-positive class, one row, easy to remove): salt words (hydrochloride, hcl, sodium, sulfate, sulphate, maleate, acetate, phosphate, besylate, besilate, citrate, tartrate, succinate, mesylate, dihydrate, trihydrate, anhydrous), and form words oral, solution, powder, sachet, gel, lotion, spray, inhaler, vial, ampoule, infusion, eye, ear, nasal, coated, enteric, film, release etc.
KNOWN LIMIT: "vitamin" is NOT ignored, so Vitamin C then Vitamin B12 still warns (matched on: vitamin). Say if you want it added to the table.

sw.js: bump VERSION mc-v41 -> mc-v42 (encounter.html and pc-dispense.js are cached pages).

TESTS (in-memory, NOT real Firebase)
  node --test tests/duplicate-orders.test.js        9 of 9
  node tests/duplicate-warning-check.js             real encounter.html at 390px; needs: python3 -m http.server 8765 in the SAME shell
