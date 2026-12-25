/* test stand-in: see ../fake.js. Like the real one, a change shows on this device at once and is taken back if the server says no.
   And like the real one it remembers every document it has read or written, or is listening to, and shows those before it hears that a list is not allowed */
import { call } from './firebase-app.js';
class Stamp { constructor(ms) { this.ms = ms; } toMillis() { return this.ms; } toDate() { return new Date(this.ms); } }
export class FieldPath { constructor(...a) { this.a = a; } }
export const deleteField = () => ({ __op: 'gone' }), serverTimestamp = () => ({ __op: 'time' }), memoryLocalCache = () => ({});
const lift = v => v && typeof v === 'object' ? '__ts' in v ? new Stamp(v.__ts) : v.__op === 'time' ? null : Array.isArray(v) ? v.map(lift) : Object.fromEntries(Object.entries(v).filter(([, x]) => !(x && x.__op === 'gone')).map(([k, x]) => [k, lift(x)])) : v;
const check = v => { if (v === undefined) return; if (Array.isArray(v)) { v.forEach(x => { if (Array.isArray(x)) throw new Error('Nested arrays are not supported'); check(x); }); } else if (v && typeof v === 'object') for (const k in v) { if (/^__.*__$/.test(k)) throw new Error('reserved field ' + k); check(v[k]); } else if (typeof v === 'function' || (typeof v === 'number' && !isFinite(v) && isNaN(v) === false)) throw new Error('unsupported value'); };
let D;
export function initializeFirestore(app) {
  D = { app, L: new Set(), wait: [], on: true, mem: {} }; const ev = new EventSource('/__fake/events'); ev.onmessage = e => { const P = JSON.parse(e.data); for (const l of D.L) if (P.includes('*') || P.some(p => covers(l.ref, p))) pull(l); }; ev.onopen = () => { for (const l of D.L) pull(l); }; D.ev = ev;
  addEventListener('online', () => { drain(); for (const l of D.L) pull(l); }); return D;
}
export function connectFirestoreEmulator() {}
export async function terminate(d) { d.on = false; const left = [...d.L]; d.L.clear(); d.ev.close(); left.forEach(l => { if (l.err) l.err({ code: 'aborted', message: 'Firestore shutting down' }); }); }
export const doc = (d, ...p) => { const path = p.join('/'); if (path.split('/').length % 2) throw new Error('Invalid document reference ' + path); return { kind: 'doc', path, id: path.split('/').pop() }; };
export const collection = (d, ...p) => { const path = p.join('/'); if (path.split('/').length % 2 === 0) throw new Error('Invalid collection reference ' + path); return { kind: 'list', path }; };
export const collectionGroup = (d, name) => ({ kind: 'list', path: '*/' + name }), where = (f, op, v) => v, query = (q, v) => ({ ...q, path: q.path + '?' + v });
const covers = (r, p) => { const s = p.split('/'), q = r.path.split('?')[0]; return r.kind === 'doc' ? q === p : q.startsWith('*/') ? s[s.length - 2] === q.slice(2) : s.slice(0, -1).join('/') === q; };
function lay(docs, w) {
  const had = docs[w.path]; if (w.op === 'del') { delete docs[w.path]; return; } if (!w.fields) { docs[w.path] = w.data; return; }
  const o = had ? JSON.parse(JSON.stringify(had)) : {}; for (const f of w.fields) { let a = o, v = w.data; for (let i = 0; i < f.length - 1; i++) { a = a[f[i]] = a[f[i]] || {}; v = v[f[i]]; } const k = f[f.length - 1]; if (v[k] && v[k].__op === 'gone') delete a[k]; else a[k] = v[k]; } docs[w.path] = o;
}
function show(l) {
  if (!l.got || !D.L.has(l)) return; const docs = { ...l.docs }; let own = false; for (const j of D.wait) for (const w of j.writes) if (covers(l.ref, w.path)) { lay(docs, w); own = true; }
  const kind = l.ref.path.split('?')[1]; if (kind) for (const p in docs) if (docs[p].kind !== kind) delete docs[p];
  const key = JSON.stringify(docs) + l.cache + (l.meta && own); if (key === l.last) return; l.last = key; const meta = { fromCache: l.cache, hasPendingWrites: own }, one = p => ({ id: p.split('/').pop(), ref: { path: p }, exists: () => p in docs, data: () => p in docs ? lift(docs[p]) : undefined, metadata: meta });
  if (l.ref.kind === 'doc') l.next(one(l.ref.path)); else { const all = Object.keys(docs).sort().map(one); l.next({ docs: all, size: all.length, empty: !all.length, forEach: f => all.forEach(f), metadata: meta }); }
}
async function pull(l) {
  const n = l.n = (l.n || 0) + 1;
  try { const r = await call('db', { op: l.ref.kind === 'doc' ? 'get' : 'list', path: l.ref.path, token: D.app.user && D.app.user.token }); if (n !== l.n) return; l.docs = r.docs; l.got = true; l.cache = false; show(l); }
  catch (e) { if (n !== l.n || !D.L.has(l)) return; if (/denied|exhausted/.test(e.code)) { D.L.delete(l); if (l.err) l.err(e); } else if (!l.got) setTimeout(() => { if (!l.got && D.L.has(l) && n === l.n) { l.docs = {}; l.got = true; l.cache = true; show(l); l.got = false; } }, 900); }
}
const remember = (p, d) => { if (d) D.mem[p] = d; else delete D.mem[p]; };
function recall(l) { const all = { ...D.mem }, kind = l.ref.path.split('?')[1]; for (const x of D.L) if (x !== l && x.got) Object.assign(all, x.docs); const m = Object.keys(all).filter(p => covers(l.ref, p) && (!kind || all[p].kind === kind)); if (l.ref.kind === 'list' && m.length) { const L = m.map(p => ({ id: p.split('/').pop(), data: () => lift(all[p]) })); l.next({ docs: L, size: L.length, forEach: f => L.forEach(f), metadata: { fromCache: true } }); } }
export function onSnapshot(ref, ...a) { const o = typeof a[0] === 'function' ? {} : a.shift(), l = { ref, meta: !!o.includeMetadataChanges, next: a[0], err: a[1], docs: {}, got: false, cache: false }; D.L.add(l); Promise.resolve().then(() => recall(l)).then(() => pull(l)); return () => D.L.delete(l); }
let busy = false;
async function drain() {
  if (busy) return; busy = true;
  while (D.wait.length && D.on) {
    const j = D.wait[0]; let e = null; try { await call('db', { op: 'write', writes: j.writes, token: D.app.user && D.app.user.token }); } catch (x) { e = x; }
    if (e && !/denied|exhausted/.test(e.code)) { busy = false; setTimeout(drain, 700); return; }
    const L = [...D.L].filter(l => j.writes.some(w => covers(l.ref, w.path))); await Promise.all(L.map(async l => { if (e) return; const n = l.n = (l.n || 0) + 1; try { const r = await call('db', { op: l.ref.kind === 'doc' ? 'get' : 'list', path: l.ref.path, token: D.app.user && D.app.user.token }); if (n === l.n) { l.docs = r.docs; l.got = true; } } catch (x) { /* the stream tells */ } }));
    D.wait.shift(); if (!e) j.writes.forEach(w => remember(w.path, w.op === 'del' ? null : w.data)); L.forEach(show); if (e) j.no(e); else j.ok();
  }
  busy = false;
}
function send(writes) { writes.forEach(w => check(w.data)); const clean = JSON.parse(JSON.stringify(writes)); return new Promise((ok, no) => { D.wait.push({ writes: clean, ok, no }); for (const l of D.L) if (clean.some(w => covers(l.ref, w.path))) show(l); drain(); }); }
const setOp = (r, data, o) => ({ op: 'set', path: r.path, data, fields: o && o.mergeFields ? o.mergeFields.map(f => f instanceof FieldPath ? f.a : String(f).split('.')) : undefined });
export const setDoc = (r, data, o) => send([setOp(r, data, o)]), deleteDoc = r => send([{ op: 'del', path: r.path }]);
export function writeBatch() { const L = []; return { set(r, d, o) { L.push(setOp(r, d, o)); return this; }, delete(r) { L.push({ op: 'del', path: r.path }); return this; }, commit: () => send(L) }; }
export async function getDocFromServer(r) { if (!navigator.onLine) { const e = new Error('Failed to get document from server'); e.code = 'unavailable'; throw e; } const x = await call('db', { op: 'get', path: r.path, token: D.app.user && D.app.user.token }); remember(r.path, x.docs[r.path]); return { exists: () => r.path in x.docs, data: () => lift(x.docs[r.path]), metadata: { fromCache: false } }; }
