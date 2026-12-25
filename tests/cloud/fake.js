/* A stand-in for Firebase, for tests on one computer: sign-in, the database with the real firestore.rules, and live updates.
   node tests/cloud/fake.js <app folder> [port]     The full test on Firebase's own emulators is in .github/workflows/travel-scan.yml */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), { load, Time } = require('./rules.js');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '../..')), PORT = +process.argv[3] || 8140, SDK = path.join(__dirname, 'sdk'), ask = load(fs.readFileSync(path.join(APP, 'firestore.rules'), 'utf8'));
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', woff: 'font/woff', md: 'text/plain; charset=utf-8' };
const HEAD = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(APP, 'firebase.json'), 'utf8')).hosting.headers[0].headers.map(h => [h.key, h.value])); // the same rules the browser gets from the real site
let docs, people, mails, live = new Set(), log, slow;
function reset() { docs = {}; people = {}; mails = []; log = []; slow = 0; } reset();
const id = () => crypto.randomBytes(9).toString('hex'), pack = o => Buffer.from(JSON.stringify(o)).toString('base64url'), open = t => { try { return JSON.parse(Buffer.from(t, 'base64url').toString()); } catch (e) { return null; } };
const store = v => v instanceof Time ? { __ts: v.ms } : Array.isArray(v) ? v.map(store) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, store(x)])) : v;
const lift = v => v && typeof v === 'object' && '__ts' in v ? new Time(v.__ts) : Array.isArray(v) ? v.map(lift) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, lift(x)])) : v;
const read = p => docs[p] ? lift(docs[p]) : null, who = t => { const u = t && open(t); return u && people[u.uid] ? { uid: u.uid, token: { email: u.email, email_verified: u.email_verified } } : null; };
/* what a write leaves behind. {__op:'time'} is the server's clock, {__op:'gone'} takes a field away */
function land(v, now) { if (v && typeof v === 'object' && v.__op === 'time') return now; if (Array.isArray(v)) return v.map(x => land(x, now)); if (v && typeof v === 'object') { const o = {}; for (const k in v) if (!(v[k] && v[k].__op === 'gone')) o[k] = land(v[k], now); return o; } return v; }
function result(had, w, now) {
  if (w.op === 'del') return null; if (!w.fields) return land(w.data, now);
  const o = had ? JSON.parse(JSON.stringify(store(had))) : {}; const out = lift(o);
  for (const f of w.fields) { let a = out, v = w.data; for (let i = 0; i < f.length - 1; i++) { if (!a[f[i]] || typeof a[f[i]] !== 'object') a[f[i]] = {}; a = a[f[i]]; v = v[f[i]]; } const k = f[f.length - 1]; if (v[k] && v[k].__op === 'gone') delete a[k]; else a[k] = land(v[k], now); } return out;
}
function write(auth, L) { // all of them or none
  const now = new Time(Date.now()), after = L.map(w => { const had = read(w.path), next = result(had, w, now), op = w.op === 'del' ? 'delete' : had ? 'update' : 'create'; if (w.op === 'del' && !had) return { w, next: null, ok: ask({ op, path: w.path, auth, now }, read).yes }; return { w, next, ok: ask({ op, path: w.path, auth, next: next || undefined, now }, read).yes }; });
  const no = after.find(x => !x.ok); if (no) { log.push('denied ' + no.w.op + ' ' + no.w.path + ' ' + (auth ? auth.token.email : 'nobody')); return false; }
  for (const x of after) { if (x.next === null) delete docs[x.w.path]; else docs[x.w.path] = store(x.next); } tell(after.map(x => x.w.path)); return true;
}
function list(auth, p) { if (!ask({ op: 'list', path: p, auth }, read).yes) { log.push('denied list ' + p + ' ' + (auth ? auth.token.email : 'nobody')); return null; } const last = p.split('/').pop(), group = p.startsWith('*/'), out = {}; for (const k in docs) { const s = k.split('/'); if (group ? s[s.length - 2] === last : s.slice(0, -1).join('/') === p) out[k] = docs[k]; } return out; }
function tell(paths) { const m = 'data: ' + JSON.stringify(paths) + '\n\n'; for (const r of live) r.write(m); }
const fail = m => ({ error: m }), session = p => ({ uid: p.uid, email: p.email, emailVerified: p.verified, token: pack({ uid: p.uid, email: p.email, email_verified: p.verified, n: id() }) });
const AUTH = {
  signUp(q) { const e = String(q.email).toLowerCase(); if (Object.values(people).some(p => p.email === e)) return fail('auth/email-already-in-use'); if (String(q.password).length < 6) return fail('auth/weak-password'); const p = { uid: q.uid || id(), email: e, password: q.password, verified: false }; people[p.uid] = p; return session(p); },
  signIn(q) { const p = Object.values(people).find(x => x.email === String(q.email).toLowerCase() && x.password === q.password); return p ? session(p) : fail('auth/invalid-credential'); },
  look(q) { const u = open(q.token), p = u && people[u.uid]; return p ? session(p) : fail('auth/user-token-expired'); },
  verifyMail(q) { const u = open(q.token), p = u && people[u.uid]; if (!p) return fail('auth/user-token-expired'); mails.push({ to: p.email, kind: 'verify', link: '/__fake/open?code=' + p.uid }); return {}; },
  resetMail(q) { mails.push({ to: String(q.email).toLowerCase(), kind: 'reset' }); return {}; }
};
const ADMIN = {
  reset() { reset(); tell(['*']); return {}; }, put(q) { for (const k in q.docs) { if (q.docs[k] === null) delete docs[k]; else docs[k] = store(q.docs[k]); } tell(Object.keys(q.docs)); return {}; }, docs() { return docs; }, mails() { return mails; }, log() { return log; },
  verify(q) { const p = Object.values(people).find(x => x.email === q.email); if (!p) return fail('no such person'); p.verified = true; return {}; }, account(q) { const r = AUTH.signUp(q); if (!r.error && q.verified) people[r.uid].verified = true; return r; }, slow(q) { slow = q.ms || 0; return {}; }
};
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), send = (code, body, type) => { res.writeHead(code, { ...HEAD, 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' }); res.end(body); };
  if (u.pathname === '/__fake/events') { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write(': hi\n\n'); live.add(res); req.on('close', () => live.delete(res)); return; }
  if (u.pathname === '/__fake/open') { const p = people[u.searchParams.get('code')]; if (p) p.verified = true; send(200, 'Your email has been verified', 'text/plain'); return; }
  if (u.pathname.startsWith('/__fake/')) {
    let t = ''; req.on('data', d => { t += d; }); req.on('end', () => {
      const q = JSON.parse(t || '{}'), k = u.pathname.slice(8); let r;
      if (k === 'auth') r = AUTH[q.do](q); else if (k === 'admin') r = ADMIN[q.do](q);
      else { const a = who(q.token); if (q.op === 'write') r = write(a, q.writes) ? {} : fail('permission-denied'); else if (q.op === 'list') { const L = list(a, q.path); r = L ? { docs: L } : fail('permission-denied'); } else { const ok = ask({ op: 'get', path: q.path, auth: a }, read).yes; if (!ok) log.push('denied get ' + q.path + ' ' + (a ? a.token.email : 'nobody')); r = ok ? { docs: docs[q.path] ? { [q.path]: docs[q.path] } : {} } : fail('permission-denied'); } }
      setTimeout(() => send(200, JSON.stringify(r)), k === 'db' ? slow : 0);
    }); return;
  }
  let f = decodeURIComponent(u.pathname); if (f.endsWith('/')) f += 'index.html';
  if (f === '/js/where.js') { send(200, 'window.TRAVEL_SCAN_CLOUD = ' + JSON.stringify({ projectId: 'demo-travel', apiKey: 'fake', authDomain: 'demo-travel.firebaseapp.com', appId: '1:1:web:1' }) + ';\n', TYPE.js); return; }
  const m = /^\/vendor\/firebase-[\d.]+\/(firebase-[a-z]+\.js)$/.exec(f), file = m ? path.join(SDK, m[1]) : path.join(APP, f); if (!file.startsWith(APP) && !m) { send(404, 'no'); return; }
  fs.readFile(file, (e, b) => e ? send(404, 'not found', 'text/plain') : send(200, b, TYPE[file.split('.').pop()] || 'application/octet-stream'));
}).listen(PORT, () => console.log('fake Firebase on http://localhost:' + PORT));
