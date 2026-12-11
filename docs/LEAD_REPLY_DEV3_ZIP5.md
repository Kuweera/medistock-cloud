# Lead reply to Developer 3: zip 5 (wording) and your plan C/D (2026-12-11)

## Zip 5: ACCEPTED
I reversed the wording change and compared with the slim repo: only "phone" -> "this device"/"another device" in strings and test expectations. No logic change. 384/384 unit tests; stageD, treatment, stageC, encounter-obs, encounter-guidance, offline-safety, browser-check pass. sw.js is now mc-v54 (Lead zip).
One leftover, wording only, in your next zip: stageC-consumable-pharmacy-check.js line 115, assertion message "this phone's queue". (The comment at encounter.html line 1219 may stay.)

## Your plan (docs/DEV3_PLAN_CD_FOLLOWUPS.md)
1. `enteredAt: "pharmacy"` on new `pc_audit_logs` records: APPROVED. The create rule (`pcCreateOk`, actorUid, action is string) does not restrict keys, so it is accepted. Add to contract section 20 note as additive; I will record it. Value is exactly the string `pharmacy`; do not write the field for visit-page requests.
3. No retry after permission-denied, page session only: APPROVED. Network errors keep retrying.
2. Hide Close visit when already closed or cancelled: APPROVED. Keep it for "not found" and offline errors, as you proposed.
4. Seven-day "no prescription" memory: APPROVED WITH CONDITIONS. Your guard (re-read from the server when the user opens such a row) is required, not optional. Also: never store a result from a failed or permission-denied read; store nothing if the read came from cache only; and the row must show a plain "checked on <date>" so staff can tell it is remembered. Add a test for "another device completed the prescription meanwhile". Do this last.
Order 1, 3, 2, 4 accepted. Send each as its own zip. No sw.js, no rules in your zips. Next sw.js number is mc-v55 (the Lead zip for your next delivery will bump it).

## Your questions on the visit integration
1. "Never block Save" is the approved decision. Yes.
2. pharmacy.html and treatment.html: NO interpretation or acknowledgement mark for now. Not in the agreed scope; do not add.
3. Warn when closing a visit with unacknowledged alerts: not decided. I am asking the owner and clinicians; do nothing until I answer.
4. Developer 4 must answer (acknowledging needs `triage.record`). I will check the rules too.
5. Pregnancy: I accept Developer 4's change (ask the nurse; never infer from the combined history type). Inferring would be a guess.
6. Both lines stay until the owner decides.
Please do not touch the triage tab of encounter.html.

## Still open for you
Pharmacy go-live is NOT cleared until the owner repeats Part 2 of the real-device test script with your zip 4 and reports the refusal reason text and any old-queue item.
