# DEV4 3e: fix for the import that could not be confirmed (2026-11-29)

**The import is still not to be used until rules v31 are published** (Lead's instruction). This zip is the code side.

## What the owner saw, and why
On Test catalogue > Reference ranges and alert rules > Import every item read "This id is already used by another facility." and there was no confirm button. Cause (Lead): before the import is confirmed, `readImport()` asks the server for each id. Under the old read rule (v30) the server refuses a read of a MISSING id (permission-denied). My code read every refusal as "the id belongs to another facility". Under v31 a refusal on a probe means the id exists in another facility.
My in-memory stand-in did not refuse a get of a missing document, so every earlier test passed. That is my test gap, not a rules problem.

**Reproduced.** The stand-in now has a `?rules=v30` mode. With the OLD probe handling put back temporarily, the real file under v30 gave exactly the owner's screen: "Already there: 24", the "another facility" text 24 times, no confirm button. Under `?rules=v31` the same old code works. (The old code was then removed again; it is not in the zip.)

## The six items
1. **Facility-specific ids.** `PCA.planImport` now stores each imported key as `<facility tag>_<file key>`; the id is `rr_<tag>_<key>_v<n>` or `ar_<tag>_<key>_v<n>`. The tag is `PCA.facilityTag(facilityId)`: "f" + 11 base-36 digits of a hash of the facility id (12 characters), so it is stable (a repeat import in the same facility creates nothing), different for every facility (the same file imported by two facilities never shares an id), and valid as a key even when the facility id has capitals. The dataset's own key names are unchanged and stay in `proposal.key`. A file key may now be at most 46 characters (60 minus the tag and an underscore); longer ones are refused with a clear reason. With no facility selected the importer says so and imports nothing.
2. **Message when a probe is refused.** Now: "The server refused to check this id, so it was not imported. The id may belong to another facility, or the server rules may be out of date." If every item is refused the screen says the problem is not the file and to ask the person who manages MediStock to check that the latest server rules are published. It no longer claims anything it does not know. These items count as "Not imported", not "Already there".
3. **A refused write is shown.** The confirm now says "N drafts saved on this device. Waiting for the server to accept them…" (and, with no connection, that they will be sent when it returns and may still be refused). It then waits for the server's answer: accepted gives "N drafts accepted by the server. None is in use…"; refused gives "Not accepted by the server. None of the N drafts was saved: …", with the drafts removed from the device and no success text left on screen. If the card was closed while waiting, the answer still appears. If only some chunks (more than 200 items) are refused it says how many were accepted and to import again (existing drafts are skipped). The confirm button is hidden while sending, so it cannot be tapped twice.
4. **Stand-in mirrors the read rules** (`tests/lab-harness.html`): `?rules=v30` refuses a get of a missing id in `pc_reference_ranges` and `pc_alert_rules`; the default `v31` allows it; in both a document of another facility is refused. It can also refuse a commit (`__refuseWrites`) or answer it later (`__holdCommits`, `__releaseCommits(true|false)`), written on the device at once and removed again if refused. It mirrors only these differences, not the real rules.
5. **Tests and wording.** Dataset and importer tests assert deterministic ids with the facility prefix (and that two facilities never collide). "Saved on this phone" is now "Saved on this device" in `investigations.html` and `laboratory.html` (my pages).
6. **Cache version: I need `sw.js` mc-v46.** Changed cached files: `investigations.html`, `laboratory.html`, `pc-ranges-admin.js`.

## Results (in memory; not the real rules)
- `node --test "tests/*.test.js"`: **325 of 325**.
- `ranges-3e-demo-check` phone and desktop: **16 checks each, all pass**, no page errors, no sideways scrolling. New steps: old rules v30 (all 24 refused, honest message, no confirm button, nothing written); an id that exists in another facility refuses that item alone (23 still importable); the server refuses after the confirm (error shown, nothing saved, no success text, trying again works); the server has not answered yet (saved on this device, then refused: drafts removed; later accepted after the card was closed: shown).
- `ranges-admin-browser-check`, `lab-catalogue-check`, `lab-check`, `lab-reports-check`, `lab-ranges-check`, `remind-check`, `guidelines-browser-check`, `pc-import-offline-check`: pass.

## What is NOT verified
- The real rules (v31) and the real SDK: the emulator and CI are the Lead's. The stand-in mirrors the read rule as the Lead described it; it is not the rule itself.
- Real offline queueing: the stand-in's "held" commit imitates it.
- A real phone.

## Things the Lead should know
- **Ids changed.** Any emulator test that hard-codes `rr_<key>_v1` or `ar_<key>_v1` for the imported file must use `PCA.facilityTag(facilityId)` (or read the id from the plan). Tests that take ids from `PCA.planImport` need no change.
- **Audit.** `ranges.import` is written when the owner confirms (so it survives being offline) and now carries `requested` and `skipped` instead of `created` (the server may still refuse). A refusal writes `ranges.import.refused` (`requested`, `accepted`, `code`). If `pc_audit_logs` rules only accept listed action names, the refusal entry would be dropped silently (the audit call ignores its own failure); please check.
- Nobody has imported yet, so no old-style ids exist.
