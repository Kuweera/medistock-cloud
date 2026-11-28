# DEV4 3e: planned demonstration (c)

Nothing is activated by importing. Two different people take part: **A** (importer, `ranges.manage`) and **B** (clinical reviewer named by the owner, `ranges.approve`). Run in Chromium on phone (390x844) and desktop (1280x800) against the in-memory Firestore stand-in used by `ranges-admin-browser-check`, with screenshots. The Firestore rules and emulator are the Lead's: not covered.

Review order for B (Lead's priorities): pulse, blood pressure, pregnancy, then fever sites and fast breathing.

| Step | What A or B does | Expected result | Evidence |
|---|---|---|---|
| 0 | A imports the file | 24 drafts (or 22 until `muacCm` is added). All `draft`, origin "Imported research proposal". `notConfigured` list visible. | Screen, document count |
| 1 | A imports the same file again | 0 created, 24 skipped (ids exist in any status) | Screen, counts |
| 2 | Engine run with all drafts, no approval | No range used, no alert fired. "Not configured / unavailable" shown, not "normal" | Unit test, screen |
| 3 | **Approve:** B approves child MUAC severe and moderate (effective date, reviewer credential) | Status "approved". At 11.4 cm severe fires; at exactly 11.5 moderate fires and severe does not; at 12.5 neither. | Engine test, screen |
| 4 | **Self-approval:** A approves one rule personally | Approved, labelled "self-approved. A second person should check." Not blocked. | Screen |
| 5 | **Reject:** B rejects the rectal 39.0 draft with a reason | Status "rejected", reason kept, never used. Re-import skips it; not recreated. | Screen, engine test |
| 6 | **Edit and approve:** B edits the "under 1 year" pulse draft (changes a limit, adds a reason) and approves | Approved values are the edited ones. `proposal` still holds the original numbers. Origin unchanged. | Document, screen |
| 7 | **Supersede:** B makes version 2 of that pulse range and approves it | Version 1 becomes "superseded" in the same commit. An observation saved earlier still shows version 1 and its original interpretation. | Document, snapshot test |
| 8 | **Pregnancy text-only:** B approves the SpO2 pregnancy range | Shown as text, no number, no flag. A non-pregnant patient gets "unavailable". | Engine test |
| 9 | **Overlap warning:** B approves a second pulse range for the same ages | Visible overlap warning; two equally specific ranges give "conflict" and no flag | Screen |
| 10 | **Custom rule:** B creates a new rule with their own source; B leaves one category unconfigured | Custom rule works like an imported one, origin "Entered by this facility". Unconfigured item stays listed. | Screen |
| 11 | **Boundaries:** ages 12 and 72 months; 50 breaths/min at 5 months | One group each; 50 is positive | Engine test (done: see report) |
| 12 | **Offline** (screen only): import and review with network off, then on | Writes queue and sync; no duplicate documents (deterministic ids) | Browser check |

Not shown, and why: security rules (Lead's emulator); the visit screen (Developer 3 has not mounted `PCO.interpret`); temperature site and `emergency_signs` capture (not recorded by the visit screen).
