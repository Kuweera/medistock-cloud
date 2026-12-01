/* TEST ONLY. Adds writeBatch / increment / document listeners / pending-write metadata to the in-memory harnesses, so pharmacy.html can be exercised in a real browser.
   It is a STAND-IN: it models "local view + unsent batches + a server that accepts or refuses", NOT the real Firestore SDK and NOT the real rules (a tiny mirror of the rules that matter here is in checkRules).
   Install at the end of a harness script:  PCBatchCore.install({ api: api, store: store, ver: ver, notifyAll: notifyAll });
   Controls for tests (window.__hb): setNet(on), ackDelay (ms), rejectNext = { code, message }, dropNext = true (the SDK says "accepted" but the record never appears on the server),
   queue (unsent batches), pending() (number of documents with unsent writes: what MC.pendingDocs() would count), commits (number of commit() calls), lastOps (ops of the last batch). */
(function () {
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  var CREATE_ONLY = /^(dispense_records|stock_transactions|receipts|sales|credit_transactions|dispense_bills|pc_audit_logs)\//;
  window.PCBatchCore = {
    install: function (h) {
      var api = h.api, store = h.store, ver = h.ver, notifyAll = h.notifyAll, net = true, queue = [], pending = new Map(), docListeners = [], clk = Date.now() + 5000, flushing = false;
      if (/[?&]offline=1/.test(location.search)) net = false;   // the page was reopened without a connection
      var hb = window.__hb = { ackDelay: 30, rejectNext: null, dropNext: false, queue: queue, commits: 0, lastOps: null, flushes: 0,
        serverDocs: new Map(), viewLags: false, setServer: function (path, data) { hb.serverDocs.set(path, clone(data)); },   // what ANOTHER device already committed on the server (the rules and getDocFromServer see it)
        pending: function () { return pending.size; }, persist: /[?&]persist=1/.test(location.search),
        setNet: function (on) { net = !!on; changed(); if (net) schedule(); }, isNet: function () { return net; } };
      function docSnap(r) { var has = store.has(r.path), v = has ? clone(store.get(r.path)) : null; return { id: r.id, exists: function () { return has; }, data: function () { return clone(v); }, metadata: { hasPendingWrites: pending.has(r.path), fromCache: !net } }; }
      function changed() { notifyAll(); docListeners.forEach(function (l) { setTimeout(function () { l.next(docSnap(l.q)); }, 0); }); }
      function value(d, cur) {   // resolve the sentinels the way the server does, against the CURRENT value
        var out = {}; Object.keys(d).forEach(function (k) { var x = d[k]; if (x && x.__ts) out[k] = ++clk; else if (x && typeof x.__inc === "number") out[k] = (typeof cur === "object" && cur ? Number(cur[k]) || 0 : 0) + x.__inc; else out[k] = clone(x); }); return out;
      }
      function applyLocal(b) {
        b.undo = {};
        b.ops.forEach(function (o) {
          if (!(o.path in b.undo)) b.undo[o.path] = store.has(o.path) ? clone(store.get(o.path)) : null;
          var cur = store.get(o.path);
          if (o.op === "update") { if (!cur) return; store.set(o.path, Object.assign(cur, value(o.data, cur))); } else store.set(o.path, value(o.data, null));
          ver.set(o.path, (ver.get(o.path) || 0) + 1); pending.set(o.path, (pending.get(o.path) || 0) + 1);
        });
      }
      function revert(b) { Object.keys(b.undo).forEach(function (p) { if (!hb.viewLags && hb.serverDocs.has(p)) store.set(p, clone(hb.serverDocs.get(p))); else if (b.undo[p] === null) store.delete(p); else store.set(p, b.undo[p]); ver.set(p, (ver.get(p) || 0) + 1); }); }   // viewLags: this screen has NOT caught up with the server yet after a refusal
      function unpend(b) { b.ops.forEach(function (o) { var n = (pending.get(o.path) || 0) - 1; if (n > 0) pending.set(o.path, n); else pending.delete(o.path); }); }
      // a small mirror of the rules that decide here: create-only documents, the prescription's own rule, an update needs the document to exist
      function checkRules(b) {
        for (var i = 0; i < b.ops.length; i++) {
          var o = b.ops[i], prev = hb.serverDocs.has(o.path) ? hb.serverDocs.get(o.path) : b.undo[o.path];
          if (o.op === "update" && prev === null) return { code: "not-found", message: "No document to update: " + o.path };
          if (o.op === "set" && prev && CREATE_ONLY.test(o.path)) return { code: "permission-denied", message: "Create-only document already exists: " + o.path };
          if (/^prescriptions\//.test(o.path)) {
            if (o.op === "set" && prev) return { code: "permission-denied", message: "Prescription already exists (create refused)" };
            if (o.op === "update" && prev) { var nv = store.get(o.path) || {}; if (!(Number(o.data.qtyDispensed) > Number(prev.qtyDispensed || 0)) || (prev.qtyPrescribed != null && Number(o.data.qtyDispensed) > Number(prev.qtyPrescribed))) return { code: "permission-denied", message: "Prescription update refused (behind or over the prescribed quantity)" }; }
          }
        }
        return null;
      }
      function save() { if (!hb.persist) return; try { localStorage.setItem("__hb_queue", JSON.stringify(queue.map(function (b) { return b.ops; }))); } catch (e) {} }
      function schedule() { if (net && !flushing) setTimeout(flush, hb.ackDelay); }
      function flush() {
        if (!net || flushing || !queue.length) return; flushing = true; hb.flushes++;
        var b = queue[0], err = hb.rejectNext ? hb.rejectNext : checkRules(b);
        if (hb.rejectNext) hb.rejectNext = null;
        queue.shift(); save();
        // evaluate the rules against the state BEFORE this batch (b.undo), as the server would
        if (err) { revert(b); unpend(b); var e = new Error(err.message || "refused"); e.code = err.code || "permission-denied"; flushing = false; if (b.reject) b.reject(e); changed(); schedule(); return; }
        if (hb.dropNext) { hb.dropNext = false; revert(b); unpend(b); flushing = false; if (b.resolve) b.resolve(); changed(); schedule(); return; }
        unpend(b); flushing = false; if (b.resolve) b.resolve(); changed(); schedule();
      }
      api.increment = function (n) { return { __inc: n }; };
      // a DISPENSING batch (it writes dispense_records) goes through this layer; any other batch goes to the harness's own writeBatch when it has one (harness-stage6 keeps its rule port for Stage C/D)
      var origWB = api.writeBatch;
      api.writeBatch = function () {
        var ops = [], refs = [], w = { set: function (r, d) { ops.push({ op: "set", path: r.path, data: clone(d) }); refs.push([r, d, "set"]); return w; }, update: function (r, d) { ops.push({ op: "update", path: r.path, data: clone(d) }); refs.push([r, d, "update"]); return w; },
          commit: function () {
            if (origWB && !ops.some(function (o) { return /^dispense_records\//.test(o.path); })) { var ob = origWB.apply(api, arguments); refs.forEach(function (x) { ob[x[2]](x[0], x[1]); }); return ob.commit(); }
            hb.commits++; hb.lastOps = clone(ops); return new Promise(function (res, rej) { var b = { ops: ops.slice(), resolve: res, reject: rej }; applyLocal(b); queue.push(b); save(); changed(); schedule(); }); } };
        return w;
      };
      var origOn = api.onSnapshot;
      api.onSnapshot = function (target) {
        var args = Array.prototype.slice.call(arguments), fi = -1; for (var i = 1; i < args.length; i++) if (typeof args[i] === "function") { fi = i; break; }
        if (/[?&]nocredit=1/.test(location.search) && target && target.coll === "credit_accounts") return function () {};   // the credit-account list never delivers on this device
        if (target && target.type === "document") { var l = { q: target, next: args[fi] }; docListeners.push(l); setTimeout(function () { l.next(docSnap(target)); }, 0); return function () { docListeners = docListeners.filter(function (x) { return x !== l; }); }; }
        if (fi > 0) { var next = args[fi]; args[fi] = function (snap) { snap.docs.forEach(function (d) { d.metadata = { hasPendingWrites: pending.has(target.coll + "/" + d.id) }; }); snap.metadata = { fromCache: !net, hasPendingWrites: snap.docs.some(function (d) { return d.metadata.hasPendingWrites; }) }; next(snap); }; }
        return origOn.apply(api, args);
      };
      // getDoc / getDocs include the unsent writes, as the real SDK's local view does; getDoc also reports pending
      // a direct read of what the server holds: another device's committed documents, else the value before this device's unsent writes
      api.getDocFromServer = function (r) {
        if (!net) { var e = new Error("unavailable"); e.code = "unavailable"; return Promise.reject(e); }
        var v; if (hb.serverDocs.has(r.path)) v = hb.serverDocs.get(r.path); else if (pending.has(r.path)) { var b0 = queue.filter(function (b) { return r.path in b.undo; })[0]; v = b0 ? b0.undo[r.path] : store.get(r.path); } else v = store.get(r.path);
        var has = v !== undefined && v !== null; return Promise.resolve({ id: r.id, exists: function () { return has; }, data: function () { return has ? clone(v) : undefined; }, metadata: { hasPendingWrites: false, fromCache: false } });
      };
      var origGet = api.getDoc; api.getDoc = function (r) { return origGet.apply(api, arguments).then(function (s) { s.metadata = { hasPendingWrites: pending.has(r.path), fromCache: !net }; return s; }); };
      var mc = window.MC; if (mc) { mc.waitForPendingWrites = function () { return Promise.resolve(queue.length === 0 && !flushing); }; mc.pendingDocs = function () { return pending.size; }; }
      // reopen: unsent batches saved by an earlier page load are applied again (the SDK keeps its own write queue the same way)
      if (hb.persist && /[?&]restore=1/.test(location.search)) { try { (JSON.parse(localStorage.getItem("__hb_queue") || "[]")).forEach(function (ops) { var b = { ops: ops }; applyLocal(b); queue.push(b); }); } catch (e) {} schedule(); }
      if (!/[?&]restore=1/.test(location.search) && hb.persist) { try { localStorage.removeItem("__hb_queue"); } catch (e) {} }
    }
  };
})();
