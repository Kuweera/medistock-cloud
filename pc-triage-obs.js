/* MediStock Cloud — visit-screen observation helpers (Developer 4).
   Pure functions: no database, no page. They turn what the nurse typed on the triage form into
     - the interpretation of each measurement (by calling PCO.interpret: the ONE place that decides),
     - the three additive fields of a pc_triage document:  interp (map), ctx (map), repeatOf (string),
     - the acknowledgement documents (pc_obs_acks) written in the SAME batch as the triage document,
     - the lines drawn on a saved triage card, read from the STORED interpretation (never recomputed).
   THIS FILE CONTAINS NO CLINICAL VALUES AND NO CLINICAL MESSAGES. Ranges and rules come from pc_reference_ranges and pc_alert_rules (approved by a person).

   Rules kept here:
   - Nothing is inferred. Temperature site, emergency signs, pregnancy and the calm/crying state go into ctx only when the nurse chose them. "Not stated" is omitted.
   - A measurement can always be saved. Nothing here blocks a save; an alert that needs acknowledgement is simply marked until someone acknowledges it.
   - No interpretation is stored when the ranges could not be read on this device (unknown is not "not configured").
   - Stored interp is a record: it is written once and shown as stored. This file has no function that re-interprets a saved record. */
(function (root) {
  "use strict";
  var PCR = root.PCR || (typeof require !== "undefined" ? require("./pc-ranges.js") : null);
  var PCO = root.PCO || (typeof require !== "undefined" ? require("./pc-obs.js") : null);

  /* the measurements on the triage form that have a range or rule (glucose is a device status and is never interpreted here) */
  var MEASURES = ["temperatureC", "bpSys", "bpDia", "pulse", "respRate", "spo2", "muacCm"];
  var METHODS = [["axillary", "Armpit (axillary)"], ["rectal", "Rectal or core"], ["oral", "Mouth (oral)"], ["ear", "Ear"], ["forehead", "Forehead"], ["other", "Other site"]];
  var BREATHING = [["calm", "Calm"], ["crying", "Crying"]];
  var PREGNANCY = [["pregnant", "Pregnant"], ["not_pregnant", "Not pregnant"]];
  var MAX_INTERP_KEYS = 20, MAX_CTX_KEYS = 30, MAX_ID = 100, MAX_NOTE = 300;

  function str(v) { return v === undefined || v === null ? "" : String(v); }
  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function oneOf(list, v) { return list.some(function (x) { return x[0] === v; }); }

  /* the patient as the interpretation engine reads it: the demographics already on the visit record (so a patient shared from another facility works) */
  function patientOf(enc) {
    enc = enc || {};
    return { sex: enc.patientSex, dob: enc.patientDob, dobPrecision: enc.patientDobPrecision, dobApprox: enc.patientDobApprox };
  }

  /* ctx of the visit: ONLY what was stated. f = { method, emergency: "yes"|"no"|"", pregnancy, breathing } as chosen on the form. Returns {} when nothing was chosen. */
  function ctxOf(f) {
    f = f || {}; var c = {};
    if (oneOf(METHODS, f.method)) c.method = f.method;
    if (f.emergency === "yes") c.flags = { emergency_signs: true }; else if (f.emergency === "no") c.flags = { emergency_signs: false };
    if (oneOf(PREGNANCY, f.pregnancy)) c.pregnancy = f.pregnancy;
    if (oneOf(BREATHING, f.breathing)) c.breathingState = f.breathing;
    return c;
  }

  /* The context the ENGINE uses = what the nurse stated + what the recorded sex settles. For a male patient pregnancy and breastfeeding are not unknown, so rules that depend on them are not held back by "not stated".
     This is used for the calculation only: the ctx that is STORED (ctxOf) holds only what the nurse chose. A snapshot records the pregnancy/lactation value that was used. Nothing is inferred for a female patient or a child: unknown stays unknown. */
  function engineCtx(stated, enc) {
    var c = JSON.parse(JSON.stringify(stated || {})); if (enc && enc.patientSex === "male") { if (!c.pregnancy) c.pregnancy = "not_pregnant"; if (!c.lactation) c.lactation = "not_lactating"; } return c;
  }

  /* remove null, undefined, empty strings, empty arrays and empty maps (recursively); 0 and false stay. Firestore holds no undefined, and the rules say: omit when empty, never null. */
  function clean(v) {
    if (Array.isArray(v)) { var a = v.map(clean).filter(function (x) { return x !== undefined; }); return a.length ? a : undefined; }
    if (v && typeof v === "object") { var o = {}, n = 0; Object.keys(v).forEach(function (k) { var c = clean(v[k]); if (c !== undefined) { o[k] = c; n++; } }); return n ? o : undefined; }
    if (v === null || v === undefined || v === "") return undefined;
    return v;
  }

  /* o = { values: {key: number}, patient, ctx, ranges, alerts, date }  ->
     { results: {key: PCO result}, interp: {key: cleaned snapshot}, ackItems: [{ measure, ruleId, ruleVersion, level, message }], needsAck: bool } */
  function interpretAll(o) {
    var out = { results: {}, interp: {}, ackItems: [], needsAck: false }; o = o || {};
    MEASURES.forEach(function (k) {
      var v = o.values && o.values[k]; if (!isNum(v)) return;
      var r = PCO.interpret({ key: k, label: PCR.VITALS[k].label, raw: String(v), unit: PCR.VITALS[k].unit, patient: o.patient, date: o.date, ctx: o.ctx || {}, ranges: o.ranges || [], alerts: o.alerts || [] });
      out.results[k] = r; var s = clean(r.snapshot); if (s) out.interp[k] = s;
      if (r.requiresAck) {
        out.needsAck = true; var top = null;
        (r.alerts || []).forEach(function (a) { if (a.requiresAck && (!top || (a.level === "critical" && top.level !== "critical"))) top = a; });
        if (top) out.ackItems.push({ measure: k, ruleId: top.ruleId, ruleVersion: top.version, level: top.level === "critical" ? "critical" : "moderate", message: top.message });
      }
    });
    return out;
  }

  /* the three additive pc_triage fields, only those that have content. repeatOf: the id of the first reading this one repeats. */
  function triageFields(o) {
    o = o || {}; var f = {};
    if (o.interp && Object.keys(o.interp).length) f.interp = o.interp;
    if (o.ctx && Object.keys(o.ctx).length) f.ctx = o.ctx;
    var r = str(o.repeatOf); if (r) f.repeatOf = r;
    return f;
  }
  /* what the rules of pc_triage accept: interp <= 20 keys, ctx <= 30 keys, repeatOf 1 to 100 characters */
  function fieldsProblem(f) {
    if (!f) return null;
    if ("interp" in f && (!f.interp || typeof f.interp !== "object" || Object.keys(f.interp).length > MAX_INTERP_KEYS)) return "interp must be a map of at most " + MAX_INTERP_KEYS + " keys";
    if ("ctx" in f && (!f.ctx || typeof f.ctx !== "object" || Object.keys(f.ctx).length > MAX_CTX_KEYS)) return "ctx must be a map of at most " + MAX_CTX_KEYS + " keys";
    if ("repeatOf" in f && (typeof f.repeatOf !== "string" || !f.repeatOf.length || f.repeatOf.length > MAX_ID)) return "repeatOf must be 1 to " + MAX_ID + " characters";
    return null;
  }

  /* the acknowledgement documents (pc_obs_acks), id ack_{triageId}_{measure}. Written in the SAME batch as the triage document (rules v33: existsAfter).
     user = { id, name }. The identity and the time come from the signed-in user, never from the form. */
  function ackDocs(triageId, ackItems, user, note) {
    if (!str(triageId)) throw new Error("The triage record is not known.");
    if (!user || !str(user.id)) throw new Error("The acknowledging user is not known.");
    return (ackItems || []).map(function (it) {
      var d = { id: "ack_" + triageId + "_" + it.measure, data: { triageId: triageId, measure: it.measure, level: it.level === "critical" ? "critical" : "moderate", ruleId: str(it.ruleId), ruleVersion: it.ruleVersion, ackBy: str(user.id), ackByName: str(user.name), ackAt: typeof user.now === "number" ? user.now : Date.now() } };
      var n = str(note).trim().slice(0, MAX_NOTE); if (n) d.data.note = n; return d;
    });
  }

  /* ack items of a SAVED triage record, read from its stored interp (never recomputed): { measure, ruleId, ruleVersion, level, message } */
  function storedAckItems(t) {
    var out = []; var ip = (t && t.interp) || {};
    Object.keys(ip).forEach(function (k) {
      var s = ip[k]; if (!s || !s.requiresAck) return; var top = null;
      (s.alerts || []).forEach(function (a) { if (a.requiresAck && (!top || (a.level === "critical" && top.level !== "critical"))) top = a; });
      if (top) out.push({ measure: k, ruleId: top.ruleId, ruleVersion: top.version, level: top.level === "critical" ? "critical" : "moderate", message: top.message });
    });
    return out;
  }
  /* the stored ack items that have no acknowledgement yet. acks = pc_obs_acks documents of the visit (each has its id). */
  function unacknowledged(t, acks) {
    var have = {}; (acks || []).forEach(function (a) { if (a && a.id) have[a.id] = true; });
    return storedAckItems(t).filter(function (it) { return !have["ack_" + t.id + "_" + it.measure]; });
  }

  /* lines for a saved triage card, from the STORED interp only. Each: { key, label, tone, state, text, reference, source, alerts: [{ message, source, threshold, level }], requiresAck } */
  function lines(interp) {
    var out = []; interp = interp || {};
    MEASURES.forEach(function (k) {
      var s = interp[k]; if (!s) return;
      var src = []; if (s.rangeSource) src.push(s.rangeSource + (s.rangeVersion != null ? " (version " + s.rangeVersion + ")" : ""));
      out.push({ key: k, label: (PCR.VITALS[k] || {}).label || k, tone: s.tone || "grey", state: s.state || "", text: str(s.text), reference: str(s.referenceLine), source: src.join(""),
        alerts: (s.alerts || []).map(function (a) { return { message: str(a.message), source: str(a.source) + (a.version != null ? " (version " + a.version + ")" : ""), threshold: str(a.threshold), level: str(a.level) }; }), requiresAck: !!s.requiresAck });
    });
    return out;
  }

  /* Whether the ranges were really read on this device. s = { ranges, alerts } each "loading" | "ready" | "unconfirmed" | "error".
     Only "ready" for both allows an interpretation to be shown or stored: "could not read" must never be stored as "no range configured". */
  function loadState(s) {
    s = s || {}; var a = s.ranges, b = s.alerts;
    if (a === "ready" && b === "ready") return { ok: true, message: "" };
    if (a === "error" || b === "error") return { ok: false, message: "The reference ranges could not be read, so no interpretation is shown or saved. The measurements can still be saved." };
    if (a === "unconfirmed" || b === "unconfirmed") return { ok: false, message: "The reference ranges are not available on this device yet (no connection and nothing saved here), so no interpretation is shown or saved. The measurements can still be saved." };
    return { ok: false, message: "Loading the reference ranges…" };
  }

  var api = { MEASURES: MEASURES, METHODS: METHODS, BREATHING: BREATHING, PREGNANCY: PREGNANCY, patientOf: patientOf, ctxOf: ctxOf, engineCtx: engineCtx, clean: clean, interpretAll: interpretAll, triageFields: triageFields, fieldsProblem: fieldsProblem,
    ackDocs: ackDocs, storedAckItems: storedAckItems, unacknowledged: unacknowledged, lines: lines, loadState: loadState };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PCTO = api;
})(typeof self !== "undefined" ? self : (typeof window !== "undefined" ? window : this));
