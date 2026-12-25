/* A small reader for firestore.rules, so the rules can be checked in a second, without Google.
   It knows only the parts of the language this app uses, and stops at anything else.
   The full check runs the same cases on Firebase's own emulator (.github/workflows/travel-scan.yml). */
'use strict';
const crypto = require('crypto');
const ERR = { err: true }; // a rule that trips over a missing field says no, but "no || yes" is still yes
class Time { constructor(ms) { this.ms = ms; } }
class Span { constructor(ms) { this.ms = ms; } } // duration.value(12, 'h')
class Bytes { constructor(hex) { this.hex = hex; } } // hashing.sha256(...)
const LIB = { duration: { lib: 1 }, hashing: { lib: 2 } };
const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v) && ![Set, Time, Span, Bytes].some(c => v instanceof c) && !v.lib && v !== ERR;

/* ---------- reading ---------- */
function tokens(src) {
  const out = [], re = /\s+|\/\/[^\n]*|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(\|\||&&|==|!=|<=|>=|=\*\*|[{}()\[\].,;:<>=!+\-/$?%*])/gy; let m, at = 0;
  while (at < src.length) { re.lastIndex = at; m = re.exec(src); if (!m) throw new Error('firestore.rules: cannot read "' + src.slice(at, at + 30) + '"'); at = re.lastIndex; if (m[1]) out.push({ t: 'str', v: m[1].slice(1, -1).replace(/\\(.)/g, '$1') }); else if (m[2]) out.push({ t: 'num', v: +m[2] }); else if (m[3]) out.push({ t: 'id', v: m[3] }); else if (m[4]) out.push({ t: 'op', v: m[4] }); }
  return out;
}
function parse(src) {
  const T = tokens(src); let i = 0;
  const is = v => T[i] && T[i].t !== 'str' && T[i].v === v, take = v => { if (!is(v)) throw new Error('firestore.rules: expected ' + v + ' near ' + T.slice(Math.max(0, i - 4), i + 4).map(x => x.v).join(' ')); return T[i++]; }, may = v => is(v) && !!T[i++], name = () => { if (!T[i] || T[i].t !== 'id') throw new Error('firestore.rules: expected a name near ' + T.slice(i, i + 4).map(x => x.v).join(' ')); return T[i++].v; };
  function pattern() { const p = []; while (may('/')) { if (may('{')) { const n = name(), all = may('=**'); take('}'); p.push({ n, all }); } else p.push(name()); } return p; }
  function block(scope) {
    const b = { fns: Object.create(scope ? scope.fns : null), subs: [], allow: [] }; take('{');
    while (!may('}')) {
      if (may('function')) { const n = name(), args = [], lets = []; take('('); while (!may(')')) { args.push(name()); may(','); } take('{'); while (may('let')) { const k = name(); take('='); lets.push([k, expr()]); take(';'); } take('return'); const body = expr(); take(';'); take('}'); b.fns[n] = { args, lets, body, fns: b.fns }; }
      else if (may('match')) { const p = pattern(), sub = block(b); sub.path = p; b.subs.push(sub); }
      else if (may('allow')) { const ops = [name()]; while (may(',')) ops.push(name()); let e = { k: 'lit', v: true }; if (may(':')) { take('if'); e = expr(); } take(';'); b.allow.push({ ops, e }); }
      else throw new Error('firestore.rules: cannot read near ' + T.slice(i, i + 5).map(x => x.v).join(' '));
    }
    return b;
  }
  const bin = (next, ops) => () => { let a = next(); for (;;) { const o = ops.find(x => is(x)); if (!o) return a; i++; a = { k: 'bin', o, a, b: next() }; } };
  const expr = () => or(), prim = () => {
    const t = T[i]; if (!t) throw new Error('firestore.rules: ended early');
    if (t.t === 'str' || t.t === 'num') { i++; return { k: 'lit', v: t.v }; }
    if (may('(')) { const e = expr(); take(')'); return e; }
    if (may('[')) { const L = []; while (!may(']')) { L.push(expr()); may(','); } return { k: 'list', L }; }
    if (is('/')) { const P = []; while (may('/')) { if (may('$')) { take('('); P.push(expr()); take(')'); } else if (may('(')) { P.push({ k: 'lit', v: '(' + name() + ')' }); take(')'); } else P.push({ k: 'lit', v: name() }); } return { k: 'path', P }; }
    const n = name(); return n === 'true' || n === 'false' ? { k: 'lit', v: n === 'true' } : n === 'null' ? { k: 'lit', v: null } : { k: 'var', n };
  }, post = () => {
    let e = prim(); for (;;) {
      if (may('.')) { const n = name(); if (may('(')) { const A = []; while (!may(')')) { A.push(expr()); may(','); } e = { k: 'meth', o: e, n, A }; } else e = { k: 'get', o: e, n }; }
      else if (e.k === 'var' && may('(')) { const A = []; while (!may(')')) { A.push(expr()); may(','); } e = { k: 'call', n: e.n, A }; }
      else if (may('[')) { const x = expr(); take(']'); e = { k: 'at', o: e, x }; } else return e;
    }
  }, un = () => may('!') ? { k: 'not', a: un() } : may('-') ? { k: 'neg', a: un() } : post();
  const add = bin(un, ['+', '-']), rel = bin(add, ['<=', '>=', '<', '>', 'in', 'is']), eq = bin(rel, ['==', '!=']), and = bin(eq, ['&&']), or = bin(and, ['||']);
  name(); take('='); i++; take(';'); take('service'); name(); take('.'); name(); return block(null);
}

/* ---------- working it out ---------- */
function same(a, b) {
  if (a instanceof Time || b instanceof Time) return a instanceof Time && b instanceof Time && a.ms === b.ms;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isMap(a)) return isMap(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => k in b && same(a[k], b[k]));
  return a === b;
}
const TYPE = { string: v => typeof v === 'string', number: v => typeof v === 'number', int: v => Number.isInteger(v), bool: v => typeof v === 'boolean', list: v => Array.isArray(v), map: isMap, timestamp: v => v instanceof Time };
const items = v => v instanceof Set ? [...v] : Array.isArray(v) ? v : null;
const METH = {
  lower: (s) => typeof s === 'string' ? s.toLowerCase() : ERR, size: (s) => typeof s === 'string' ? s.length : items(s) ? items(s).length : isMap(s) ? Object.keys(s).length : ERR,
  matches: (s, r) => typeof s === 'string' ? new RegExp('^(?:' + r + ')$').test(s) : ERR, keys: m => isMap(m) ? new Set(Object.keys(m)) : ERR, get: (m, k, d) => isMap(m) ? (k in m ? m[k] : d) : ERR,
  hasOnly: (a, b) => items(a) ? items(a).every(x => b.some(y => same(x, y))) : ERR, hasAll: (a, b) => items(a) ? b.every(y => items(a).some(x => same(x, y))) : ERR, hasAny: (a, b) => items(a) ? b.some(y => items(a).some(x => same(x, y))) : ERR,
  diff: (a, b) => { if (!isMap(a) || !isMap(b)) return ERR; const add = Object.keys(a).filter(k => !(k in b)), rem = Object.keys(b).filter(k => !(k in a)), chg = Object.keys(a).filter(k => k in b && !same(a[k], b[k])); return { __diff: true, addedKeys: new Set(add), removedKeys: new Set(rem), changedKeys: new Set(chg), affectedKeys: new Set([...add, ...rem, ...chg]) }; }
};
Object.assign(METH, {
  value: (l, n, u) => l === LIB.duration && typeof n === 'number' && { s: 1, m: 1, h: 1, d: 1 }[u] ? new Span(n * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[u]) : ERR,
  sha256: (l, s) => l === LIB.hashing && typeof s === 'string' ? new Bytes(crypto.createHash('sha256').update(s).digest('hex')) : ERR, toHexString: b => b instanceof Bytes ? b.hex : ERR
});
['addedKeys', 'removedKeys', 'changedKeys', 'affectedKeys'].forEach(n => { METH[n] = d => d && d.__diff ? d[n] : ERR; });

function run(e, c) {
  const go = x => run(x, c);
  switch (e.k) {
    case 'lit': return e.v;
    case 'var': return e.n in c.v ? c.v[e.n] : LIB[e.n] || ERR;
    case 'list': { const L = e.L.map(go); return L.includes(ERR) ? ERR : L; }
    case 'path': { const P = e.P.map(go); return P.some(x => typeof x !== 'string') ? ERR : '/' + P.join('/'); }
    case 'not': { const a = go(e.a); return typeof a === 'boolean' ? !a : ERR; }
    case 'neg': { const a = go(e.a); return typeof a === 'number' ? -a : ERR; }
    case 'get': { const o = go(e.o); return isMap(o) && e.n in o ? o[e.n] : ERR; }
    case 'at': { const o = go(e.o), x = go(e.x); return Array.isArray(o) ? (x in o ? o[x] : ERR) : isMap(o) && x in o ? o[x] : ERR; }
    case 'meth': { const o = go(e.o), A = e.A.map(go); if (o === ERR || A.includes(ERR)) return ERR; if (!METH[e.n]) throw new Error('firestore.rules: this checker does not know .' + e.n + '()'); return METH[e.n](o, ...A); }
    case 'call': {
      const A = e.A.map(go);
      if (/^(exists|get)(After)?$/.test(e.n)) { if (A[0] === ERR) return ERR; const p = A[0].replace(/^\/databases\/[^/]+\/documents\//, ''), late = /After$/.test(e.n), d = (late ? c.after : c.read)(p); c.reads.add((late ? 'after ' : '') + p); return /^exists/.test(e.n) ? !!d : d ? { data: d } : ERR; }
      if (e.n === 'string') return typeof A[0] === 'string' ? A[0] : typeof A[0] === 'number' || typeof A[0] === 'boolean' ? String(A[0]) : ERR;
      const f = c.fns[e.n]; if (!f) throw new Error('firestore.rules: no function ' + e.n); const v = Object.create(c.base); f.args.forEach((n, i) => { v[n] = A[i]; }); const c2 = { ...c, v, fns: f.fns }; for (const [k, x] of f.lets) v[k] = run(x, c2); return run(f.body, c2);
    }
    case 'bin': {
      if (e.o === '&&' || e.o === '||') { const stop = e.o === '||', a = go(e.a); if (a === stop) return stop; const b = go(e.b); if (b === stop) return stop; return typeof a !== 'boolean' || typeof b !== 'boolean' ? ERR : !stop; }
      if (e.o === 'is') { if (!TYPE[e.b.n]) throw new Error('firestore.rules: this checker does not know the type ' + e.b.n); const a = go(e.a); return a === ERR ? ERR : TYPE[e.b.n](a); }
      const a = go(e.a), b = go(e.b); if (a === ERR || b === ERR) return ERR;
      if (e.o === '==') return same(a, b); if (e.o === '!=') return !same(a, b);
      if (e.o === 'in') return items(b) ? items(b).some(x => same(x, a)) : isMap(b) ? a in b : ERR;
      if (a instanceof Time && b instanceof Span && /[+-]/.test(e.o)) return new Time(e.o === '-' ? a.ms - b.ms : a.ms + b.ms);
      if (a instanceof Time && b instanceof Time && /[<>]/.test(e.o)) return e.o === '<' ? a.ms < b.ms : e.o === '<=' ? a.ms <= b.ms : e.o === '>' ? a.ms > b.ms : a.ms >= b.ms;
      if (typeof a !== typeof b || !/number|string/.test(typeof a)) return ERR;
      return e.o === '<' ? a < b : e.o === '<=' ? a <= b : e.o === '>' ? a > b : e.o === '>=' ? a >= b : e.o === '+' ? a + b : e.o === '-' ? a - b : ERR;
    }
  }
  throw new Error('firestore.rules: ' + e.k);
}
function fit(pat, seg) { // every way a pattern can fit the start of a path
  const v = {}; let i = 0; for (const p of pat) { if (typeof p === 'string') { if (seg[i++] !== p) return null; } else if (p.all) { const after = pat.length - pat.indexOf(p) - 1, end = seg.length - after; if (end < i) return null; v[p.n] = '/' + seg.slice(i, end).join('/'); i = end; } else { if (i >= seg.length) return null; v[p.n] = seg[i++]; } } return { v, rest: seg.slice(i) };
}
const KIND = { get: ['get', 'read'], list: ['list', 'read'], create: ['create', 'write'], update: ['update', 'write'], delete: ['delete', 'write'] };

/* ask({ op, path, auth, next, now }): may this device do it? read(path) gives a stored document or null, after(path) what is there once the whole batch is through.
   For op "list", path is a collection, "*" + "/name" means every collection of that name, and "name?x" asks only for documents with kind x */
function load(src, tweak) { // tweak(tree) can break a rule on purpose, to see whether the tests notice
  const top = parse(src); if (tweak) tweak(top);
  return function ask(q, read, after) {
    after = after || (p => p === q.path && q.op !== 'get' ? (q.op === 'delete' ? null : q.next) : read(p));
    const cut = q.op === 'list' ? q.path.split('?') : [q.path], seg = ['databases', '(default)', 'documents'].concat(cut[0].split('/')), now = q.now || new Time(Date.now()), old = q.op === 'list' ? null : read(q.path), reads = new Set(); if (q.op === 'list') seg.push('\u0000any');
    const base = { request: { auth: q.auth || null, time: now, resource: q.next === undefined ? null : { data: q.next } }, resource: q.op === 'list' ? { data: cut[1] ? { kind: cut[1] } : {} } : old ? { data: old } : null }; let yes = false;
    (function walk(b, rest, vars) {
      if (!rest.length) for (const a of b.allow) if (a.ops.some(o => KIND[q.op].includes(o))) { const v = Object.assign(Object.create(null), base, vars); if (run(a.e, { v, base: v, fns: b.fns, read, after, reads }) === true) yes = true; }
      for (const s of b.subs) { const f = fit(s.path, rest); if (f && (f.rest.length === 0 || s.subs.length)) walk(s, f.rest, { ...vars, ...f.v }); }
    })(top, seg, {});
    return { yes, reads: reads.size };
  };
}
module.exports = { load, Time, parse };
