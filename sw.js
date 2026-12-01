/* MediStock Cloud — keeps the app's pages and the Firebase code on the phone so it opens with no internet.
   Pages refresh themselves in the background whenever the phone is online. */
var VERSION = "mc-v53";
var PAGES = ["app.html", "mc-core.js", "mc-notify.js", "mc-share.js", "desktop.css", "index.html", "dashboard.html", "charts.html", "reports.html", "history.html", "sales.html", "inventory.html", "purchases.html", "batches.html",
  "expiring.html", "stocktake.html", "whattobuy.html", "expenses.html", "credit.html", "cash-position.html", "suppliers.html", "users.html", "patients.html", "patient.html", "pc-fields.js", "pc-lab.js", "directory.html", "audit.html", "encounters.html", "encounter.html", "laboratory.html", "investigations.html", "lab-reports.html", "treatment.html", "dosing-rules.html", "pc-sched.js", "pc-remind.js", "treatment-alerts.html", "pharmacy.html", "pc-dispense.js", "pc-dispense-ext.js", "guidelines.html", "pc-guidelines.js", "pc-abbrev.js", "pc-guidance-ui.js", "pc-ux.js", "pc-import.js", "pc-import-ui.js", "pc-import-worker.js", "pc-import-pdf.js", "pc-import-tools.js", "pc-ranges.js", "pc-obs.js", "pc-triage-obs.js", "pc-ranges-admin.js",
  "shops.html", "settings.html", "backup.html", "guide.html", "about.html", "migrate.html", "login.html", "login.css", "login.js", "nav.js", "manifest.json",
  "mc-icon-192.png", "mc-icon-512.png", "mc-icon-maskable-512.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-192.png", "icons/icon-maskable-512.png", "icons/favicon-32.png", "icons/apple-touch-icon-180.png"];
var SDK = ["https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js", "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js",
  "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    var jobs = PAGES.map(function (p) { return c.add(new Request(p, { cache: "reload" })).catch(function () {}); })
      .concat(SDK.map(function (u) { return c.add(new Request(u, { mode: "cors" })).catch(function () {}); }));
    return Promise.all(jobs);
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION && k.indexOf("mc-vendor") !== 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);

  // Firebase JavaScript files never change for a given version: saved copy first.
  if (url.hostname === "www.gstatic.com" && url.pathname.indexOf("/firebasejs/") === 0) {
    e.respondWith(caches.open(VERSION).then(function (c) {
      return c.match(req.url).then(function (hit) {
        return hit || fetch(req).then(function (r) { if (r && r.ok) c.put(req.url, r.clone()); return r; });
      });
    }));
    return;
  }

  // v26 (Lead): big import libraries (vendor/: pdf.js, mammoth, SheetJS, OCR) are NOT in the install list. They are kept in their own cache, which a new app version does NOT
  // delete. A page may save them on purpose ("download for offline use": caches.open("mc-vendor-v1").then(c => c.add(url))); once saved they are served from there, offline or not.
  if (url.origin === self.location.origin && /\/vendor\//.test(url.pathname)) {
    var vkey = url.origin + url.pathname;
    e.respondWith(caches.open("mc-vendor-v1").then(function (c) {
      return c.match(vkey).then(function (hit) {
        return hit || fetch(req).catch(function () { return new Response("This import tool is not saved on this phone yet. Connect to the internet and use the download-for-offline button.", { status: 503 }); });
      });
    }));
    return;
  }

  // The app shell files always try the internet first (2 seconds), so an update is picked up on the very next opening.
  var shell = /\/(app\.html|mc-core\.js|mc-notify\.js|mc-share\.js|desktop\.css|login\.html|login\.css|login\.js)$/.test(url.pathname) && url.origin === self.location.origin;
  if (shell) {
    var skey = url.origin + url.pathname;
    e.respondWith(caches.open(VERSION).then(function (c) {
      return c.match(skey).then(function (hit) {
        var net = fetch(req).then(function (r) { if (r && r.ok) c.put(skey, r.clone()); return r; }).catch(function () { return null; });
        if (!hit) return net.then(function (r) { return r || new Response("Offline", { status: 503 }); });
        e.waitUntil(net);
        return new Promise(function (resolve) {
          var done = false, t = setTimeout(function () { if (!done) { done = true; resolve(hit); } }, 2000);
          net.then(function (r) { if (done) return; done = true; clearTimeout(t); resolve(r && r.ok ? r : hit); });
        });
      });
    }));
    return;
  }

  // The app's own pages: show the saved copy straight away, refresh it quietly in the background.
  if (url.origin === self.location.origin) {
    var key = url.origin + url.pathname;
    e.respondWith(caches.open(VERSION).then(function (c) {
      return c.match(key).then(function (hit) {
        var net = fetch(req).then(function (r) { if (r && r.ok) c.put(key, r.clone()); return r; }).catch(function () { return null; });
        if (hit) { e.waitUntil(net); return hit; }
        return net.then(function (r) {
          return r || new Response("You're offline and this page hasn't been saved on this phone yet. Connect to the internet once, open it, and it will work offline from then on.", { status: 503, headers: { "Content-Type": "text/plain" } });
        });
      });
    }));
  }
  // Everything else (Firestore / sign-in traffic) is left to the Firebase code, which has its own offline queue.
});
