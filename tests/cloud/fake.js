/* A stand-in for Firebase, for tests on one computer: devices, the database with the real firestore.rules, and live updates.
   node tests/cloud/fake.js <app folder> [port]     The full test on Firebase's own emulators is in .github/workflows/travel-scan.yml */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), { load, Time } = require('./rules.js');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '../..')), PORT = +process.argv[3] || 8140, SDK = path.join(__dirname, 'sdk'), ask = load(fs.readFileSync(path.join(APP, 'firestore.rules'), 'utf8'));
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', woff: 'font/woff', md: 'text/plain; charset=utf-8' };
const HEAD = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(APP, 'firebase.json'), 'utf8')).hosting.headers[0].headers.map(h => [h.key, h.value])); // the same rules the browser gets from the real site
let docs, people, live = new Set(), log, slow, full;
function reset() { docs = {}; people = {}; log = []; slow = 0; full = false; } reset();
const id = () => crypto.randomBytes(9).toString('hex'), pack = o => Buffer.from(JSON.stringify(o)).toString('base64url'), open = t => { try { return JSON.parse(Buffer.from(t, 'base64url').toString()); } catch (e) { return null; } };
const store = v => v instanceof Time ? { __ts: v.ms } : Array.isArray(v) ? v.map(store) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, store(x)])) : v;
const lift = v => v && typeof v === 'object' && '__ts' in v ? new Time(v.__ts) : Array.isArray(v) ? v.map(lift) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, lift(x)])) : v;
const read = p => docs[p] ? lift(docs[p]) : null, who = t => { const u = t && open(t); return u && people[u.uid] ? { uid: u.uid, token: {} } : null; };
/* what a write leaves behind. {__op:'time'} is the server's clock, {__op:'gone'} takes a field away */
function land(v, now) { if (v && typeof v === 'object' && v.__op === 'time') return now; if (Array.isArray(v)) return v.map(x => land(x, now)); if (v && typeof v === 'object') { const o = {}; for (const k in v) if (!(v[k] && v[k].__op === 'gone')) o[k] = land(v[k], now); return o; } return v; }
function result(had, w, now) {
  if (w.op === 'del') return null; if (!w.fields) return land(w.data, now);
  const o = had ? JSON.parse(JSON.stringify(store(had))) : {}; const out = lift(o);
  for (const f of w.fields) { let a = out, v = w.data; for (let i = 0; i < f.length - 1; i++) { if (!a[f[i]] || typeof a[f[i]] !== 'object') a[f[i]] = {}; a = a[f[i]]; v = v[f[i]]; } const k = f[f.length - 1]; if (v[k] && v[k].__op === 'gone') delete a[k]; else a[k] = land(v[k], now); } return out;
}
function write(auth, L) { // all of them or none
  const now = new Time(Date.now()), end = {}, plan = L.map(w => { const had = w.path in end ? end[w.path] : read(w.path), next = result(had, w, now); end[w.path] = next; return { w, next, op: w.op === 'del' ? 'delete' : had ? 'update' : 'create' }; }); let looks = 0;
  const after = plan.map(x => { const r = ask({ op: x.op, path: x.w.path, auth, next: x.next || undefined, now }, read, p => p in end ? end[p] : read(p)); looks += r.reads; return { ...x, ok: r.yes && r.reads <= 10 }; });
  const no = after.find(x => !x.ok) || (L.length > 1 && looks > 20 && { w: { op: 'too much at once,', path: looks + ' lookups' } }); if (no) { log.push('denied ' + no.w.op + ' ' + no.w.path + ' ' + (auth ? auth.uid : 'nobody')); return false; } // Google allows a rule 10 lookups, and a batch 20
  for (const x of after) { if (x.next === null) delete docs[x.w.path]; else docs[x.w.path] = store(x.next); } tell(after.map(x => x.w.path)); return true;
}
function list(auth, q) { const [p, kind] = q.split('?'); if (!ask({ op: 'list', path: q, auth }, read).yes) { log.push('denied list ' + p + ' ' + (auth ? auth.uid : 'nobody')); return null; } const last = p.split('/').pop(), group = p.startsWith('*/'), out = {}; for (const k in docs) { const s = k.split('/'); if ((group ? s[s.length - 2] === last : s.slice(0, -1).join('/') === p) && (!kind || docs[k].kind === kind)) out[k] = docs[k]; } return out; }
/* the plain requests that carry keys: Google's own format on the way in and out */
const un = v => { const [k, x] = Object.entries(v)[0]; return k === 'mapValue' ? Object.fromEntries(Object.entries(x.fields || {}).map(([a, b]) => [a, un(b)])) : k === 'integerValue' ? +x : x; };
const en = v => v && typeof v === 'object' ? '__ts' in v ? { timestampValue: new Date(v.__ts).toISOString() } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, en(x)])) } } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v };
const rel = n => n.split('/documents/')[1], REST = {
  batchGet(a, q) { const out = q.documents.map(n => { const p = rel(n); if (!ask({ op: 'get', path: p, auth: a }, read).yes) { log.push('denied get ' + p.split('/')[0] + ' ' + (a ? a.uid : 'nobody')); return null; } return docs[p] ? { found: { name: n, fields: en(docs[p]).mapValue.fields } } : { missing: n }; }); return out.includes(null) ? null : out; },
  commit(a, q) { return write(a, q.writes.map(w => { if (w.delete) return { op: 'del', path: rel(w.delete) }; const data = un({ mapValue: { fields: w.update.fields } }); for (const t of w.updateTransforms || []) { const f = t.fieldPath.split('.'); let o = data; for (const k of f.slice(0, -1)) o = o[k]; o[f[f.length - 1]] = { __op: 'time' }; } return { op: 'set', path: rel(w.update.name), data, fields: w.updateMask && w.updateMask.fieldPaths.map(f => f.split('.')) }; })) ? {} : null; }
};
function tell(paths) { const m = 'data: ' + JSON.stringify(paths) + '\n\n'; for (const r of live) r.write(m); }
const fail = m => ({ error: m }), AUTH = { anon() { const uid = id(); people[uid] = 1; return { uid, token: pack({ uid, n: id() }) }; } }; // a new device
const ADMIN = {
  reset() { reset(); tell(['*']); return {}; }, put(q) { for (const k in q.docs) { if (q.docs[k] === null) delete docs[k]; else docs[k] = store(q.docs[k]); } tell(Object.keys(q.docs)); return {}; }, docs() { return docs; }, devices() { return Object.keys(people); }, log() { return log; }, slow(q) { slow = q.ms || 0; return {}; }, full(q) { full = !!q.on; return {}; }, forget() { people = {}; return {}; }
};
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://' + req.headers.host), send = (code, body, type) => { res.writeHead(code, { ...HEAD, 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' }); res.end(body); };
  if (u.pathname === '/__fake/events') { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write(': hi\n\n'); live.add(res); req.on('close', () => live.delete(res)); return; }
  if (u.pathname.startsWith('/__fake/')) {
    let t = ''; req.on('data', d => { t += d; }); req.on('end', () => {
      const q = JSON.parse(t || '{}'), k = u.pathname.slice(8); let r;
      if (k === 'auth') r = AUTH[q.do](q); else if (k === 'admin') r = ADMIN[q.do](q);
      else if (full) r = fail('resource-exhausted'); else { const a = who(q.token); if (q.op === 'write') r = write(a, q.writes) ? {} : fail('permission-denied'); else if (q.op === 'list') { const L = list(a, q.path); r = L ? { docs: L } : fail('permission-denied'); } else { const ok = ask({ op: 'get', path: q.path, auth: a }, read).yes; if (!ok) log.push('denied get ' + q.path + ' ' + (a ? a.uid : 'nobody')); r = ok ? { docs: docs[q.path] ? { [q.path]: docs[q.path] } : {} } : fail('permission-denied'); } }
      setTimeout(() => send(200, JSON.stringify(r)), k === 'db' ? slow : 0);
    }); return;
  }
  const verb = /\/documents:(batchGet|commit)$/.exec(u.pathname); if (verb) { let t = ''; req.on('data', d => { t += d; }); req.on('end', () => { const r = full ? null : REST[verb[1]](who((req.headers.authorization || '').slice(7)), JSON.parse(t)); setTimeout(() => send(r ? 200 : full ? 429 : 403, JSON.stringify(r || {})), slow); }); return; }
  let f = decodeURIComponent(u.pathname); if (f.endsWith('/')) f += 'index.html';
  if (f === '/js/where.js') { send(200, 'window.TRAVEL_SCAN_CLOUD = ' + JSON.stringify({ projectId: 'demo-travel', apiKey: 'fake', authDomain: 'demo-travel.firebaseapp.com', appId: '1:1:web:1', emulator: { auth: '', db: [u.hostname, PORT] } }) + ';\n', TYPE.js); return; }
  const m = /^\/vendor\/firebase-[\d.]+\/(firebase-[a-z]+\.js)$/.exec(f), file = m ? path.join(SDK, m[1]) : path.join(APP, f); if (!file.startsWith(APP) && !m) { send(404, 'no'); return; }
  fs.readFile(file, (e, b) => e ? send(404, 'not found', 'text/plain') : send(200, b, TYPE[file.split('.').pop()] || 'application/octet-stream'));
}).listen(PORT, () => console.log('fake Firebase on http://localhost:' + PORT));
