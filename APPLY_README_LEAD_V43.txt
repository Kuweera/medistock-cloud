LEAD DELIVERY (2026-11-29): sw.js mc-v43 for Developer 3 item 1b + Stage E + treatment timings
Upload sw.js together with Developer 3's zip medistock-dev3-item1b-stageE.zip. Rules unchanged (v30).
Checked: node --test "tests/*.test.js" = 320 pass, 0 fail (Stage D repo + item 1 + this zip). Browser checks stageE-clinical, stageE-reminder-timings, duplicate-warning, stage5-attendance pass.
Known, harness-only: tests/treatment-check.js and tests/prn-correction-check.js fail with this zip because tests/treatment-harness.html lacks single-document snapshots (the page now listens to pc_reminder_settings). They pass on the Stage D baseline, and pass with that harness fixed. Developer 3 fixes the harness in his next zip. CI does not run browser checks.
Refresh the app twice so mc-v43 replaces mc-v42.
