/* TEST ONLY. A tiny stand-in for the Firebase web SDK, served in place of https://www.gstatic.com/firebasejs/12.19.0/*.js so the REAL mc-core.js can run in a browser test.
   It models: documents, query listeners with metadata (hasPendingWrites, fromCache), docChanges, write batches that stay "pending" until acknowledged (or never, while offline), increment / serverTimestamp.
   It is NOT the real SDK: no persistence, no security rules, no multi-tab. Controls on window.__fake: net(on), ack(), pendingPaths(), seed(path, data), commits. */
export function appModule() { return `export function initializeApp(c){ return { __app: 1, c }; } export function getApp(){ return { __app: 1 }; }`; }
export function authModule() {
  return `const user = { uid: "u1", email: "t@example.com" };
  export function getAuth(){ return { currentUser: user, authStateReady: async () => {}, signOut: async () => {}, onAuthStateChanged: (cb) => { setTimeout(() => cb(user), 0); return () => {}; } }; }
  export function onAuthStateChanged(a, cb){ setTimeout(() => cb(user), 0); return () => {}; } export async function signOut(){}`;
}
export function firestoreModule() {
  return `
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const store = new Map(), pending = new Map(), listeners = [], queue = []; let net = true, clock = Date.now();
  const F = globalThis.__fake = { commits: 0, net(on) { net = !!on; if (net) flush(); notify(); }, ack() { flush(); }, pendingPaths() { return Array.from(pending.keys()).sort(); }, seed(path, data) { store.set(path, clone(data)); notify(); }, get(path) { return clone(store.get(path)); }, queueLength() { return queue.length; } };
  class Timestamp { constructor(s, n){ this.seconds = s; this.nanoseconds = n; } toMillis(){ return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); } toDate(){ return new Date(this.toMillis()); } static now(){ return Timestamp.fromMillis(Date.now()); } static fromMillis(ms){ return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6); } }
  export { Timestamp };
  export const CACHE_SIZE_UNLIMITED = -1; export function persistentLocalCache(o){ return { o }; } export function persistentMultipleTabManager(){ return {}; }
  export function initializeFirestore(app, o){ return { __db: 1 }; } export function getFirestore(){ return { __db: 1 }; } export async function enableIndexedDbPersistence(){}
  export function collection(db, c){ return { type: "collection", path: c, id: c }; }
  export function doc(db, c, id){ return { type: "document", path: c + "/" + id, id, parent: { id: c } }; }
  export function where(f, op, v){ return { f, op, v }; } export function limit(n){ return { limit: n }; } export function orderBy(f){ return { orderBy: f }; }
  export function query(base){ const cs = Array.prototype.slice.call(arguments, 1); return { type: "query", coll: base.path, wheres: cs.filter(c => c && c.f) }; }
  export function serverTimestamp(){ return { __sv: 1 }; } export function increment(n){ return { __inc: n }; }
  function resolve(d, cur){ const o = {}; Object.keys(d).forEach(k => { const x = d[k]; if (x && x.__sv) o[k] = Timestamp.fromMillis(++clock); else if (x && typeof x.__inc === "number") o[k] = (cur && Number(cur[k]) || 0) + x.__inc; else o[k] = clone(x); }); return o; }
  function match(q, v){ return q.wheres.every(w => w.op === "in" ? w.v.indexOf(v[w.f]) >= 0 : v[w.f] === w.v); }
  function view(q){ const out = []; store.forEach((v, p) => { const i = p.indexOf("/"); if (p.slice(0, i) === q.coll && match(q, v)) out.push({ id: p.slice(i + 1), v, p: pending.has(p) }); }); return out; }
  function docSnap(id, v, p){ return { id, exists: () => true, data: () => clone(v), get: f => v[f], metadata: { hasPendingWrites: p, fromCache: !net }, ref: { path: id } }; }
  function notify(){ listeners.forEach(l => setTimeout(() => deliver(l), 0)); }
  function deliver(l){
    const now = view(l.q), prev = l.prev, changes = [];
    const nowMap = new Map(now.map(x => [x.id, x]));
    now.forEach(x => { const o = prev.get(x.id); if (!o) changes.push({ type: "added", doc: docSnap(x.id, x.v, x.p) }); else if (o.p !== x.p || JSON.stringify(o.v) !== JSON.stringify(x.v)) changes.push({ type: "modified", doc: docSnap(x.id, x.v, x.p) }); });
    prev.forEach((o, id) => { if (!nowMap.has(id)) changes.push({ type: "removed", doc: docSnap(id, o.v, o.p) }); });
    if (l.sent && !changes.length) return; l.sent = true; l.prev = new Map(now.map(x => [x.id, { v: clone(x.v), p: x.p }]));
    const docs = now.map(x => docSnap(x.id, x.v, x.p));
    l.next({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache: !net, hasPendingWrites: now.some(x => x.p) }, docChanges: () => changes, forEach: f => docs.forEach(f) });
  }
  export function onSnapshot(target){
    const a = Array.prototype.slice.call(arguments, 1), fns = a.filter(x => typeof x === "function"), next = fns[0], err = fns[1];
    if (target.type === "document") { const l = { q: { coll: target.path.split("/")[0], wheres: [], docId: target.path.split("/")[1] }, next: (s) => { const x = s.docs.filter(d => d.id === target.path.split("/")[1])[0]; next(x ? docSnap(x.id, x.data(), x.metadata.hasPendingWrites) : { id: target.id, exists: () => false, data: () => undefined, metadata: { hasPendingWrites: false, fromCache: !net } }); }, prev: new Map(), sent: false }; listeners.push(l); setTimeout(() => deliver(l), 0); return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); }; }
    const l = { q: target, next, prev: new Map(), sent: false }; listeners.push(l); setTimeout(() => deliver(l), 0); return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); };
  }
  export async function getDocs(q){ const d = view(q).map(x => docSnap(x.id, x.v, x.p)); return { docs: d, size: d.length, empty: !d.length, metadata: { fromCache: !net }, forEach: f => d.forEach(f) }; }
  export async function getDocsFromCache(q){ return getDocs(q); }
  export async function getDoc(r){ const v = store.get(r.path); return v ? docSnap(r.id, v, pending.has(r.path)) : { id: r.id, exists: () => false, data: () => undefined, metadata: { hasPendingWrites: false, fromCache: !net } }; }
  export async function getDocFromCache(r){ const s = await getDoc(r); if (!s.exists()) throw new Error("not in cache"); return s; }
  function applyBatch(b){ b.undo = {}; b.ops.forEach(o => { if (!(o.path in b.undo)) b.undo[o.path] = store.has(o.path) ? clone(store.get(o.path)) : null; const cur = store.get(o.path); if (o.op === "update") { if (!cur) return; store.set(o.path, Object.assign(cur, resolve(o.data, cur))); } else store.set(o.path, resolve(o.data, null)); pending.set(o.path, (pending.get(o.path) || 0) + 1); }); }
  function unpend(b){ b.ops.forEach(o => { const n = (pending.get(o.path) || 0) - 1; if (n > 0) pending.set(o.path, n); else pending.delete(o.path); }); }
  function flush(){ if (!net) return; while (queue.length) { const b = queue.shift(); unpend(b); b.resolve(); } notify(); }
  export function writeBatch(){ const ops = []; const w = { set(r, d){ ops.push({ op: "set", path: r.path, data: clone(d) }); return w; }, update(r, d){ ops.push({ op: "update", path: r.path, data: clone(d) }); return w; }, delete(r){ ops.push({ op: "delete", path: r.path }); return w; },
    commit(){ F.commits++; return new Promise(res => { const b = { ops, resolve: res }; applyBatch(b); queue.push(b); notify(); if (net) setTimeout(flush, 20); }); } }; return w; }
  export async function setDoc(r, d){ const b = writeBatch(); b.set(r, d); return b.commit(); } export async function updateDoc(r, d){ const b = writeBatch(); b.update(r, d); return b.commit(); } export async function addDoc(c, d){ const r = doc(null, c.path, "auto" + (++clock)); await setDoc(r, d); return r; }
  export function waitForPendingWrites(){ return new Promise(res => { const t = setInterval(() => { if (!queue.length) { clearInterval(t); res(); } }, 20); }); }
  export async function runTransaction(db, fn){ const tx = { get: r => getDoc(r), set(r, d){ setDoc(r, d); return tx; }, update(r, d){ updateDoc(r, d); return tx; } }; return fn(tx); }
  store.set("users/u1", { role: "staff", businessId: "biz1", shopId: "shop1", active: true, name: "Test User" });
  `;
}
