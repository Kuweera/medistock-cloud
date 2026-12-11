# Developer 3: plan for the C and D follow-ups (no code yet)
The handover names the four items but not their detail. This is my reading of the code; please correct it.

## 1. Consumables (Stage C)
Found: contract section 20 says the audit record must also say "entered at pharmacy". It does not: `PCD.consumableRequest` writes no such field, and I found no such text in the pages.
Plan: the pharmacy passes a source to `consumableRequest`; its audit record gets `enteredAt: "pharmacy"`. Visit-page requests stay unchanged. Old records are not rewritten.
Files: pc-dispense.js, pharmacy.html, a unit test, stageC-consumable-pharmacy-check.js. Data: one additive field on new `pc_audit_logs` records (`pcCreateOk` does not restrict keys; emulator not run).
Lead: approve the field name and value.

## 2. Close visit (Stage D)
Found: when the check says the visit is already closed, cancelled or not found, the button stays.
Plan: hide it for the page session in the first two cases. Keep it for "not found" and offline errors.
Files: pharmacy.html, stageD-close-visit-check.js. No data change.

## 3. No retry after a permission refusal
Found: `checkMissingRx` swallows every error and tries again after 30 s, including permission-denied.
Plan: remember refused order ids for the page session only, so a reload picks up a newly granted permission. Network errors still retry. The row stays as it is today.
Files: pharmacy.html, stageA-stale-check.js, harness-stage6.html. No data change.

## 4. Remember "no prescription" for about 7 days
Today: `rxNone` lasts one page session, so each old order costs one server read per session.
Plan: device storage key `pcnorx:<user>:<facility>` holding order id and time; only server answers are stored; entries expire after 7 days; a live list clears them; capped; storage errors ignored.
Files: pharmacy.html, stageA-stale-check.js, a unit test if the logic goes in pc-dispense.js. No Firestore change.
Risk: if another device creates AND completes that prescription between visits to this page, the row could show Waiting for up to 7 days (the Stage A fault again).
Proposed guard: when the user opens such a row, read it from the server again. Lead: accept this?

Order: 1, 3, 2, 4. Dependencies: Lead (items 1 and 4); none on Developer 4.
