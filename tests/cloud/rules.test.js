// the database rules, checked with the small reader in rules.js.
//   node tests/cloud/rules.test.js            every case in cases.js
//   node tests/cloud/rules.test.js --break    and then: does a case fail when a condition is taken out of the rules?
'use strict';
const fs = require('fs'), path = require('path'), { load, Time } = require('./rules.js'), { SEED, CASES, NOW } = require('./cases.js');
const SRC = fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8'), now = new Time(1.8e12);
const fill = v => v === NOW ? now : v && typeof v === 'object' && 'ago' in v ? new Time(now.ms - v.ago * 6e4) : Array.isArray(v) ? v.map(fill) : v && typeof v === 'object' && !(v instanceof Time) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v;
/* what a "put" leaves behind: only the given fields change, "team.at" is one field inside another, null takes one away */
const merge = (a, b) => { const o = { ...a }; for (const k in b) { const dot = k.indexOf('.'); if (dot > 0) { const h = k.slice(0, dot); o[h] = { ...o[h], [k.slice(dot + 1)]: b[k] }; } else if (b[k] === null) delete o[k]; else if (k === 'items' && o[k]) o[k] = merge(o[k], b[k]); else o[k] = b[k]; } return o; };
const DB = fill(SEED), had = p => DB[p] || null, left = ([op, p, d]) => op === 'del' ? null : fill(op === 'put' ? merge(SEED[p] || {}, d) : d);
const JOBS = CASES.map(([name, w, op, p, d, want]) => { const L = op === 'batch' ? d : [[op, p, d]], end = {}; if (!/get|list/.test(op)) L.forEach(x => { end[x[1]] = left(x); }); return { name, want, auth: w ? { uid: w.uid, token: {} } : null, end, L: L.map(([o, at]) => ({ at, kind: o === 'del' ? 'delete' : /get|list/.test(o) ? o : SEED[at] ? 'update' : 'create' })) }; });
let most = 0, batch = 0; // Google allows a rule to look up 10 other documents, and 20 for everything that is sent together
const may = (ask, j) => { let sum = 0; const all = j.L.every(x => { const r = ask({ op: x.kind, path: x.at, auth: j.auth, next: x.kind === 'create' || x.kind === 'update' ? j.end[x.at] : undefined, now }, had, q => q in j.end ? j.end[q] : had(q)); most = Math.max(most, r.reads); sum += r.reads; return r.yes; }); batch = Math.max(batch, sum); return all; };
const ask = load(SRC); let ok = 0, bad = 0;
for (const j of JOBS) if (may(ask, j) === j.want) ok++; else { bad++; console.log('FAIL', j.name, '| expected', j.want ? 'yes' : 'no'); }
if (most > 6 || batch > 14) { bad++; console.log('FAIL the rules look up', most, 'documents for one change and', batch, 'for changes sent together, close to what Google allows'); } else ok++;
console.log('rules: ' + ok + ' of ' + (ok + bad) + ' checks pass');
if (process.argv.includes('--break')) {
  const text = e => e.k === 'lit' ? JSON.stringify(e.v) : e.k === 'var' ? e.n : e.k === 'bin' ? text(e.a) + ' ' + e.o + ' ' + text(e.b) : e.k === 'not' ? '!' + text(e.a) : e.k === 'get' ? text(e.o) + '.' + e.n : e.k === 'meth' ? text(e.o) + '.' + e.n + '(' + e.A.map(text).join(', ') + ')' : e.k === 'call' ? e.n + '(' + e.A.map(text).join(', ') + ')' : e.k === 'at' ? text(e.o) + '[' + text(e.x) + ']' : e.k === 'list' ? '[' + e.L.map(text).join(', ') + ']' : 'path';
  /* every condition joined with "and" or "or", and every permission, in the order they are written */
  const spots = top => { const out = [], look = (e, set, at) => { if (!e || typeof e !== 'object') return; if (e.k === 'bin' && /&&|\|\|/.test(e.o)) { out.push({ at, what: 'without ' + text(e.b), go: () => set(e.a) }, { at, what: 'without ' + text(e.a), go: () => set(e.b) }); look(e.a, v => { e.a = v; }, at); look(e.b, v => { e.b = v; }, at); } else if (e.k === 'not') look(e.a, v => { e.a = v; }, at); }; (function walk(b, at) { for (const n of Object.keys(b.fns)) look(b.fns[n].body, v => { b.fns[n].body = v; }, at + ' ' + n + '()'); for (const a of b.allow) { out.push({ at, what: 'nobody may ' + a.ops, go: () => { a.e = { k: 'lit', v: false }; } }, { at, what: 'everybody may ' + a.ops, go: () => { a.e = { k: 'lit', v: true }; } }); look(a.e, v => { a.e = v; }, at + ' ' + a.ops); } for (const s of b.subs) walk(s, at + '/' + s.path.map(p => p.n || p).join('/')); })(top, ''); return out; };
  let n = 0, seen = 0; load(SRC, t => { n = spots(t).length; });
  for (let i = 0; i < n; i++) { let s; const broken = load(SRC, t => { s = spots(t)[i]; s.go(); }); if (JOBS.some(j => may(broken, j) !== j.want)) seen++; else console.log('NOT NOTICED', s.at.replace('/databases/database/documents', ''), '|', s.what); }
  console.log(seen + ' of ' + n + ' breaks noticed'); if (seen < n) bad++;
}
process.exit(bad ? 1 : 0);
