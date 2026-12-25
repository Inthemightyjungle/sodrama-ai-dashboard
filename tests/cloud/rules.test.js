// the database rules, checked with the small reader in rules.js. Run: node tests/cloud/rules.test.js
'use strict';
const fs = require('fs'), path = require('path'), { load, Time } = require('./rules.js'), { SEED, CASES, NOW } = require('./cases.js');
const ask = load(fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8')), now = new Time(1e12), clone = x => JSON.parse(JSON.stringify(x));
const fill = v => v === NOW ? now : Array.isArray(v) ? v.map(fill) : v && typeof v === 'object' && !(v instanceof Time) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v;
/* what a "put" leaves behind: the given fields change, null takes one away */
const merge = (a, b, deep) => { const o = { ...a }; for (const k in b) { if (b[k] === null) delete o[k]; else if (deep && k === 'items' && o[k]) o[k] = merge(o[k], b[k]); else o[k] = b[k]; } return o; };
let ok = 0, bad = 0, most = 0;
for (const [name, w, op, p, d, want] of CASES) {
  const auth = w ? { uid: w.uid, token: { email: w.email, email_verified: w.verified } } : null, had = SEED[p], read = q => SEED[q] ? clone(SEED[q]) : null, next = d === undefined ? undefined : fill(op === 'put' ? merge(had || {}, d, true) : d);
  const kind = op === 'get' ? 'get' : op === 'list' ? 'list' : op === 'del' ? 'delete' : had ? 'update' : 'create', r = ask({ op: kind, path: p, auth, next, now }, read); most = Math.max(most, r.reads);
  if (r.yes === want) ok++; else { bad++; console.log('FAIL', name, '| expected', want ? 'yes' : 'no'); }
}
if (most > 2) { bad++; console.log('FAIL a rule looks up', most, 'documents'); } else ok++;
console.log('rules: ' + ok + ' of ' + (ok + bad) + ' checks pass'); process.exit(bad ? 1 : 0);
