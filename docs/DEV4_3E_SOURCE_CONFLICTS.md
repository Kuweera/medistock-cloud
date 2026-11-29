# DEV4 3e: source conflicts and decisions (one page, updated 2026-11-29)

Dataset: `DEV4_3E_range-proposals.json`: 24 drafts (13 vital ranges, 11 alert rules) plus a 14-item "not configured" list. Built only from the Clinical Reference Range Evidence Proposal, section 3. Every source reference reads "as given in the evidence proposal; not verified by Developer 4". The Master Planner's seed JSON is not used.

| # | Topic | Source A | Source B | What the dataset does | Status |
|---|---|---|---|---|---|
| 1 | Fever thresholds | Proposal 3.1: by **site** (axillary 37.5 / 38.5, rectal or core 38.0, rectal 39.0) | Lead's 2026-11-25 look at the IMCI page: "37.5 or above" for a sick child aged 2 months to 5 years, "38 or above" for a young infant. No site seen | Four site-based rows, all `review_required`. No young-infant row (it is in the not-configured list) | **Decided (Lead):** not alternatives; keep the four site rows |
| 2 | Fever age scope | Proposal: none stated | Lead's note above | 2 up to 60 months, stated in `boundaryNote` as a software interpretation | **Decided** |
| 3 | Fever site vocabulary | Proposal: "Rectal/core", "Rectal" | Engine matches `method` as one exact text | Only `axillary` and `rectal`. The visit screen shows `rectal` as "Rectal or core". Other sites: "no rule for this site", never normal | **Decided (Lead)** |
| 4 | Fast-breathing cut-off | WHO IMCI "or more" (60 / 50 / 40) | UCG "more than" (>60, >50, >40), as recorded by the Lead on 2026-11-25; not verified against the PDF | WHO ">=" screening rules, ages 0-2, 2-12, 12-60 months. UCG wording is a source note only, not a second rule set. `review_required` | Open for the clinician |
| 5 | Child MUAC at exactly 11.5 cm | WHO: exactly 11.5 is moderate | UCG p. 869 "115 mm and below" means exactly 11.5 cm is **severe**, as recorded by the Lead on 2026-11-25; not verified against the PDF | Severe below 11.5; moderate 11.5 up to, not including, 12.5. Both UCG and WHO wording are in the notes | Confirmed by the Lead for WHO; UCG difference noted |
| 6 | SpO2 in pregnancy | WHO: 92 to 95%, a range | none | Text-only range, pregnancy only, no number, no flag, `review_required` | Open: a clinician must choose the number |
| 7 | SpO2 stable vs emergency signs | WHO: below 90 (stable); below 94 (emergency signs) | none | Both `alert`. Below 90 has no flag condition. Below 94 needs the flag `emergency_signs`. When the flag is stated true, the engine uses the more specific below-94 rule for that measurement | **Decided (Lead):** stays an alert; a reviewer may replace it with an emergency rule (then it needs acknowledgement) |
| 8 | UCG normals: year labels vs months | UCG p. 7 (under 1, 1-5, 6-12, over 12 years) | Engine: months, lower-inclusive, upper-exclusive | 0-12, 12-72, 72-156, 156-open. Stated as a software interpretation in every row | Accepted by the Lead |
| 9 | UCG normals vs Fleming, RCH, Penn | UCG p. 7 numbers | The three others | Only UCG numbers are imported; the others are evidence notes | Accepted |
| 10 | Diastolic BP in children | UCG gives systolic only | Proposal section 4 | Not configured | Open (needs a source) |

## Review flags (Lead's change)
Review required (16): all 8 pulse and systolic BP rows, 4 fever, 3 fast-breathing, 1 pregnancy SpO2. Plain drafts labelled "clinician approval required" (8): 4 respiratory-rate normals, 2 MUAC, 2 SpO2. No rule is critical and none needs acknowledgement.

## Found while checking (fixed in this delivery)
- **Rule groups.** The engine treats rules in one `group` as alternatives and warns when equally specific ones disagree. The first draft put the two MUAC bands and the fever tiers in one group, which would have shown a rule-conflict warning on every reading. Fixed: no group for those rows (fast breathing and SpO2 keep theirs). Tests added.
- **Phone layout.** Long rule keys made the import preview 30 px too wide on a phone. Fixed (text now wraps).
- **MUAC** could not be stored. `muacCm` (cm) added to `PCR.VITALS` (approved).

## Still not possible until Developer 3 acts
The visit screen does not call `PCO.interpret`, records no temperature site, `emergency_signs` or calm/crying, so approved rules will not show at triage and the fever and 94% rules read "more information needed". See `DEV4_3E_DEV3_INTEGRATION_NOTE.md`.

## Not configured (list, no records)
Young-infant fever; adult pulse and breathing rate; neonatal/paediatric BP including diastolic; adult BP; BMI; growth; glucose; adult MUAC and child MUAC from 60 months; other pregnancy observations; laboratory intervals; fever and breathing for older children and adults; child diastolic BP.
