// The database rules, checked on Firebase's own emulator. Runs on GitHub (see .github/workflows/travel-scan.yml), or here with:
//   npx firebase-tools emulators:exec --only firestore --project demo-travel "node tests/cloud/emulator.mjs"
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'; import * as F from 'firebase/firestore';
const here = path.dirname(fileURLToPath(import.meta.url)), { SEED, CASES, NOW } = createRequire(import.meta.url)('./cases.js'); F.setLogLevel('silent');
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { host, port: +port, rules: fs.readFileSync(path.join(here, '../../firestore.rules'), 'utf8') } });
const plain = v => v === NOW ? F.serverTimestamp() : v && typeof v === 'object' && 'ago' in v ? F.Timestamp.fromMillis(Date.now() - v.ago * 6e4) : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v;
const seed = async () => { await env.clearFirestore(); await env.withSecurityRulesDisabled(async c => { const b = F.writeBatch(c.firestore()); for (const p in SEED) b.set(F.doc(c.firestore(), p), plain(SEED[p])); await b.commit(); }); };
/* change only the given fields; null takes one away. Inside "items" each entry is its own field, and "team.at" is one field inside another */
function put(db, p, d) {
  const data = {}, only = [], one = (path, v) => { let o = data; for (const k of path.slice(0, -1)) o = o[k] = o[k] || {}; o[path[path.length - 1]] = v === null ? F.deleteField() : plain(v); only.push(new F.FieldPath(...path)); };
  for (const k in d) if (k === 'items' && d[k]) for (const i in d.items) one(['items', i], d.items[i]); else one(k.split('.'), d[k]);
  return F.setDoc(F.doc(db, p), data, { mergeFields: only });
}
const DO = { get: (db, p) => F.getDocFromServer(F.doc(db, p)), list: (db, p) => { const [at, kind] = p.split('?'), c = at.startsWith('*/') ? F.collectionGroup(db, at.slice(2)) : F.collection(db, at); return F.getDocsFromServer(kind ? F.query(c, F.where('kind', '==', kind)) : c); }, set: (db, p, d) => F.setDoc(F.doc(db, p), plain(d)), put, del: (db, p) => F.deleteDoc(F.doc(db, p)),
  batch: (db, p, L) => { const b = F.writeBatch(db); for (const [op, at, d] of L) if (op === 'del') b.delete(F.doc(db, at)); else if (op === 'put') b.set(F.doc(db, at), plain(d), { mergeFields: Object.keys(d) }); else b.set(F.doc(db, at), plain(d)); return b.commit(); } };
const db = {}; let ok = 0, bad = 0, dirty = true;
for (const [name, w, op, p, d, want] of CASES) {
  if (dirty) { await seed(); dirty = false; } const id = w ? w.uid : ''; db[id] = db[id] || (w ? env.authenticatedContext(w.uid) : env.unauthenticatedContext()).firestore();
  let r = 'yes'; try { await DO[op](db[id], p, d); if (!/get|list/.test(op)) dirty = true; } catch (e) { r = e.code === 'permission-denied' ? 'no' : e.code + ' ' + e.message; }
  if (r === (want ? 'yes' : 'no')) ok++; else { bad++; console.log('FAIL', name, '| expected', want ? 'yes' : 'no', '| got', r); }
}
await env.cleanup(); console.log(`rules on the emulator: ${ok} of ${ok + bad} checks pass`); process.exit(bad ? 1 : 0);
