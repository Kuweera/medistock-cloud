# DEV4 note for Developer 3 (through the Lead): showing interpretations on the visit screen

`encounter.html` is Developer 3's. Nothing below was edited by Developer 4. Today the screen calls only `PCO.deviceStatus` and `PCO.statusOfRecord` (glucose device status); it does not load ranges or rules, does not call `PCO.interpret`, and records no temperature site, `emergency_signs` flag or calm/crying state. Without these the seed rules show "more information needed" and never fire.

## 1. Load (read only)
Scripts: `pc-ranges.js` (`PCR`), `pc-obs.js` (`PCO`). Collections for the facility (`businessId`, `facilityId`; needs `patient.view`): `pc_reference_ranges`, `pc_alert_rules`. Load **all statuses**: the engine ignores everything except `approved`, and uses the others only to say "a proposal exists, not approved". If the load fails or has not finished, tell the user "reference ranges not loaded"; do not show "normal".

## 2. Call, once per measurement, on every change of value or context
```js
const r = PCO.interpret({
  key: "temperatureC",           // temperatureC | bpSys | bpDia | pulse | respRate | spo2 | muacCm
  raw: inputText,                // the box text; blank is handled (no interpretation)
  unit: "°C",                    // the unit the screen records (cm for muacCm)
  limits: { min: BOUNDS.temperatureC[0], max: BOUNDS.temperatureC[1] },  // your data-entry limits: NOT clinical values
  patient,                       // the pc_patients document (sex, dob, dobPrecision, dobApprox); unreadable patient = age/sex unknown
  date: "YYYY-MM-DD",            // visit day
  ctx: { method, pregnancy, lactation, setting, flags },   // see 3
  ranges: rangeDocs, alerts: ruleDocs                      // arrays of the documents, with their ids
});
```
Never send a number for a glucose device status: keep `PCO.deviceStatus` (unchanged).

## 3. Inputs the screen must capture (all optional; omit what was not stated)
| Needed by | Input | Pass as |
|---|---|---|
| Fever rules | Where temperature was taken | `ctx.method`: `"axillary"` or `"rectal"` (label **"Rectal or core"**). Other sites (oral, tympanic, forehead) have no rule: the engine returns no alert and never "normal". If no site is chosen the result is "more information needed: measurement method" |
| SpO2 rule | Emergency signs present? yes / no | `ctx.flags = { emergency_signs: true }` or `false`. Leave the key out when not asked |
| Pregnancy rules | Pregnancy, lactation | `ctx.pregnancy` = `"pregnant"`/`"not_pregnant"`; `ctx.lactation` = `"lactating"`/`"not_lactating"`. Omit if unknown |
| Fast-breathing note (proposal 3.4) | Child calm or crying; repeat count | Not read by the engine yet. Store as the nurse states it in `ctx` (a key you and the Lead agree) and the first reading in `repeatOf`. Do not interpret it |
Age comes from `patient`; without it, age-limited rules answer `context_required` (age unknown).

## 4. What comes back and what to show
`r.state`: one of `PCO.STATES`: `normal`, `screening_positive`, `moderate_alert`, `critical_alert`, `outside_reference`, `invalid`, `not_configured`, `context_required`, `conflict`, `pending_review`, `device_range`; `PCO.TONE[state]` gives the colour class. Show `r.statusLine` (plain text, escape it) with `r.tone`; show `r.referenceLine` and `r.details`. **Never show `normal` for anything but `normal`.** `r.needs` lists what to ask the nurse for. `r.saveable === false` (invalid entry) blocks Save. `r.requiresAck` and `r.ackItems` are critical alerts that must be acknowledged before saving: `PCO.canSave(list, acks)` gives `{ ok, reasons }`; `PCO.pendingAcks`, `PCO.makeAck(item, user, Date.now(), note)` build the acknowledgement. No seed rule requires acknowledgement; a clinician may add one.

## 5. What to store at entry (the interpretation is a record, never recomputed)
On the `pc_triage` document, additively (rules v26): `interp` = map keyed by measurement key holding `r.snapshot` (at most 20 keys), `ctx` = the context you used (at most 30 keys), `repeatOf` = id of the first reading (string, at most 100). The snapshot already holds the rule or range id and version, so an old record keeps its original interpretation even after a range is superseded. **When showing an old record, show its stored `interp`; do not call `interpret` again.** Acknowledgements go to `pc_obs_acks` with id `ack_<triageId>_<measure>` and the fields the v26 rules require (triageId, patientId, measure, level, ruleId, ruleVersion int, ackBy = uid, note at most 300); confirm the exact document with the Lead before building.

## 6. Do not
Do not put any clinical number in the page; do not edit `BOUNDS` (owner approval, Lead); do not change `deviceStatus` or `statusOfRecord`; do not hide an alert because another rule disagrees; do not write `null` into optional fields.
