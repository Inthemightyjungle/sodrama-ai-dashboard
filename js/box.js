/* Travel Scanner: what travels inside the Excel file, and how the HR desk puts many files together.
   Everything here is plain data in, plain data out, so it can move to a server later.

   A file is { app, v, org, at, from: { person: { at, req: { id: request }, fb: { id: rating } } }, dec: { id: { s, at } } }.
   "person" is a random id made on their device. It says which files belong together, never who they are.
   A staff file holds everything that person has sent, so the newest one replaces the older ones.
   A file HR downloads holds only the rows on show (part: true), so it adds and updates but never takes anything away. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, F = TS.fb, APP = 'travel-scan', CELL = 30000;
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function obj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function key(x) { return typeof x === 'string' && /^[\w-]{1,90}$/.test(x) && x !== '__proto__'; }
  function str(x, n) { return typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : ''; }
  function text(x, n) { return typeof x === 'string' ? x.replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim().slice(0, n) : ''; }
  function day(x) { return typeof x === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x); }
  function num(x, lo, hi) { return typeof x === 'number' && isFinite(x) ? Math.max(lo, Math.min(hi, Math.round(x))) : lo; }
  function url(x) { x = typeof x === 'string' ? x.trim() : ''; return x.length < 600 && /^https:\/\/[^\s"'<>]+$/i.test(x) ? x : ''; }
  function list(a, n) { return (Array.isArray(a) ? a : []).slice(0, n); }
  function known(a, L) { return list(a, 20).filter(function (v, i) { return a.indexOf(v) === i && L.some(function (g) { return g.id === v; }); }); }

  /* one request, field by field. Returns null when it cannot be a real one */
  function clean(r, id) {
    if (!obj(r) || !obj(r.ev) || !obj(r.amt) || !key(id) || !key(r.dept) || !(r.ts > 0) || !(r.fy >= 2020 && r.fy <= 2100)) return null;
    var e = r.ev, name = str(e.name, 80), city = str(e.city, 40);
    if (!key(e.id) || !name || !city || !day(e.from) || !day(e.to) || e.to < e.from || !has(D.CATS, e.cat)) return null;
    var roles = list(r.roles, 20).filter(obj).map(function (x) { return { r: str(x.r, 40), n: num(x.n, 0, 99) }; }).filter(function (x) { return x.r && x.n; });
    var pax = roles.length ? roles.reduce(function (s, x) { return s + x.n; }, 0) : num(r.pax, 0, 999); if (pax < 1) return null;
    var amt = {}, per = 0; C.LINES.map(function (l) { return l.key; }).concat('buffer').forEach(function (k) { amt[k] = num(r.amt[k], 0, 1e6); per += amt[k]; });
    return { id: id, ts: num(r.ts, 1, 9e15), on: day(r.on) ? r.on : '', dept: r.dept, fy: num(r.fy, 2020, 2100),
      ev: { id: e.id, name: name, city: city, country: str(e.country, 40), region: str(e.region, 20), venue: str(e.venue, 80), from: e.from, to: e.to, a: day(e.a) ? e.a : e.from, d: num(e.d, 1, 14), cat: e.cat,
        topics: list(e.topics, 12).filter(function (t) { return has(D.TOPICS, t); }), st: ['ok', 'exp', 'chk'].indexOf(e.st) >= 0 ? e.st : 'ok', url: url(e.url), img: typeof e.img === 'string' && /^[\w-]{1,40}$/.test(e.img) ? e.img : '', sp: !!e.sp, line: str(e.line, 200) },
      roles: roles, pax: pax, d: num(r.d, 1, 30), nights: num(r.nights, 0, 90), days: num(r.days, 0, 120), out: day(r.out) ? r.out : e.from, back: day(r.back) ? r.back : e.to, cur: /^[A-Z]{3}$/.test(r.cur) ? r.cur : 'SGD',
      amt: amt, per: per, total: per * pax, conf: num(r.conf, 0, 100), book: day(r.book) ? r.book : e.from,
      picks: list(r.picks, 12).filter(function (p) { return obj(p) && C.LINES.some(function (l) { return l.key === p.k; }); }).map(function (p) { return { k: p.k, t: str(p.t, 160), b: has(C.BASIS, p.b) ? p.b : 'est', u: url(p.u) }; }),
      gains: known(r.gains, D.GAINS), stays: known(r.stays, D.STAYS), goals: list(r.goals, 12).filter(key), why: text(r.why, 1500), sel: typeof r.sel === 'string' && r.sel.length < 8000 ? r.sel : '', chk: !!r.chk };
  }
  function person(p) {
    var o = { at: num(p.at, 0, 9e15), req: {}, fb: {} }; if (!obj(p)) return o;
    Object.keys(obj(p.req) ? p.req : {}).slice(0, 3000).forEach(function (id) { var r = clean(p.req[id], id); if (r) o.req[id] = r; });
    Object.keys(obj(p.fb) ? p.fb : {}).slice(0, 3000).forEach(function (id) { var f = obj(p.fb[id]) ? clone(p.fb[id]) : null; if (!f) return; f.id = id; f = F.clean(f); if (f) o.fb[id] = f; });
    return o;
  }
  /* nothing in a file is trusted: every field is checked on the way in */
  function read(x) {
    if (!obj(x) || x.app !== APP || typeof x.v !== 'number') throw { code: 'file' };
    if (x.v > 1) throw { code: 'newer' };
    var o = { app: APP, v: 1, org: str(x.org, 40), at: num(x.at, 0, 9e15), from: {}, dec: {} }; if (x.part) o.part = true;
    Object.keys(obj(x.from) ? x.from : {}).slice(0, 2000).forEach(function (id) { if (key(id) && obj(x.from[id])) o.from[id] = person(x.from[id]); });
    Object.keys(obj(x.dec) ? x.dec : {}).forEach(function (id) { var d = x.dec[id]; if (key(id) && obj(d) && ['ok', 'hold', 'no', 'new'].indexOf(d.s) >= 0 && d.at > 0) o.dec[id] = { s: d.s, at: num(d.at, 1, 9e15) }; });
    return o;
  }

  /* ---------- the HR desk: { from: { person: { at, req, fb } }, dec } ---------- */
  function merge(desk, got, me) {
    var d = clone(desk), n = { added: 0, updated: 0, same: 0, gone: 0, rated: 0, old: 0 };
    Object.keys(got.from).forEach(function (id) {
      var p = got.from[id], cur = has(d.from, id) ? d.from[id] : null, had = (cur && cur.req) || {}, k;
      if (id === me) { n.same += Object.keys(p.req).length; return; } // this device's own trips are on the desk already
      if (!got.part && cur && cur.at > p.at) { n.old++; return; }
      var next = got.part ? (cur || { at: 0, req: {}, fb: {} }) : { at: 0, req: {}, fb: {} }, fb = (cur && cur.fb) || {};
      for (k in p.req) {
        if (!has(had, k)) n.added++; else if (had[k].ts === p.req[k].ts || (got.part && had[k].ts > p.req[k].ts)) { n.same++; if (got.part) continue; } else n.updated++;
        next.req[k] = clone(p.req[k]);
      }
      if (!got.part) for (k in had) if (!has(p.req, k)) n.gone++;
      for (k in p.fb) { if (!has(fb, k) || fb[k].at !== p.fb[k].at) { if (got.part && has(fb, k) && fb[k].at > p.fb[k].at) continue; n.rated++; } next.fb[k] = clone(p.fb[k]); }
      next.at = Math.max((cur && cur.at) || 0, p.at); d.from[id] = next;
    });
    for (var r in got.dec) if (!has(d.dec, r) || d.dec[r].at < got.dec[r].at) d.dec[r] = clone(got.dec[r]);
    return { desk: d, n: n };
  }
  function drop(desk, id) { var d = clone(desk); for (var p in d.from) delete d.from[p].req[id]; return d; }

  /* ---------- making a file ---------- */
  /* what one person sends to HR: all their trips and ratings so far */
  function make(o) { var f = { app: APP, v: 1, org: o.org || '', at: o.at, from: {}, dec: {} }; f.from[o.by] = person({ at: o.at, req: o.req, fb: o.fb }); return f; }
  /* what HR downloads: only the requests on show, with the decisions on them */
  function part(desk, o) {
    var f = { app: APP, v: 1, org: o.org || '', at: o.at, from: {}, dec: {}, part: true };
    for (var p in desk.from) {
      var a = desk.from[p], q = { at: a.at, req: {}, fb: o.fb ? clone(a.fb) : {} }, n = Object.keys(q.fb).length;
      for (var id in a.req) if (o.ids.indexOf(id) >= 0) { q.req[id] = clone(a.req[id]); n++; if (has(desk.dec, id)) f.dec[id] = clone(desk.dec[id]); }
      if (n) f.from[p] = q;
    }
    return f;
  }

  /* ---------- into cells and back ----------
     Plain letters only, no "_x" (Excel reads that as a code) and no space at either end, so saving the file in Excel,
     Google Sheets or Numbers does not change a character. */
  function cells(o) {
    var s = JSON.stringify(o).replace(/[\u007f-\uffff]/g, function (c) { return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4); }).replace(/_(?=x)/gi, '\\u005f'), out = [];
    for (var i = 0; i < s.length; i += CELL - 20) out.push(s.slice(i, i + CELL - 20).replace(/^ | $/g, '\\u0020'));
    return out;
  }
  function uncells(a) { var o = null; try { o = JSON.parse(a.join('')); } catch (e) { throw { code: 'broken' }; } if (!obj(o)) throw { code: 'broken' }; return o; }

  TS.box = { clean: clean, read: read, merge: merge, drop: drop, make: make, part: part, cells: cells, uncells: uncells };
  if (typeof module !== 'undefined' && module.exports) module.exports = TS.box;
})(typeof window !== 'undefined' ? window : globalThis);
