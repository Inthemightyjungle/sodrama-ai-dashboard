/* Travel Scanner: the rules for trip feedback. Star ratings, averages, and what they change.
   Everything here is plain data in, plain data out, so it can move to a server later. */
(function (root) {
  'use strict';
  var WORDS = { x: ['Poor', 'Fair', 'OK', 'Good', 'Excellent'], r: ['Not relevant', 'A little', 'Somewhat', 'Relevant', 'Very relevant'] };
  var AGAIN = [['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']], QUOTE = [['ok', 'Yes'], ['less', 'Cost less'], ['more', 'Cost more']];
  var LINES = ['flight', 'air', 'train', 'hotel', 'loc', 'tk', 'per'], NOTE = 400;
  function day(x) { return typeof x === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x); }
  function key(x) { return typeof x === 'string' && /^[\w-]{1,60}$/.test(x); }
  function has(a, x) { return a.indexOf(x) >= 0; }
  function str(x, n) { return typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : ''; }
  function star(x) { return x === 1 || x === 2 || x === 3 || x === 4 || x === 5; }
  function one(list, v) { return list.some(function (a) { return a[0] === v; }) ? v : ''; }
  function mean(a) { return Math.round(a.reduce(function (s, x) { return s + x; }, 0) / a.length * 10) / 10; }

  /* anyone who may rate can write to the shared list, so check every field on the way in */
  function clean(f) {
    if (!f || typeof f !== 'object' || !key(f.id) || !star(f.x) || !star(f.r)) return null;
    var name = str(f.name, 80), dept = str(f.dept, 40); if (!name || !dept || !day(f.from)) return null;
    var q = one(QUOTE, f.q), qk = q && q !== 'ok' && Array.isArray(f.qk) ? f.qk.filter(function (k, i) { return has(LINES, k) && f.qk.indexOf(k) === i; }) : [];
    return { id: f.id, rq: key(f.rq) ? f.rq : '', name: name, ev: key(f.ev) ? f.ev : '', city: str(f.city, 40), country: str(f.country, 40), from: f.from, to: day(f.to) && f.to >= f.from ? f.to : f.from, mo: !!f.mo, cat: str(f.cat, 20),
      dept: dept, x: f.x, r: f.r, go: one(AGAIN, f.go), q: q, qk: qk, note: str(f.note, NOTE), at: isFinite(f.at) ? +f.at : 0 };
  }
  /* one document per person, one entry per trip: { uid: { items: { tripId: entry } } } */
  function flat(docs) {
    var out = [];
    Object.keys(docs || {}).forEach(function (u) {
      var it = (docs[u] && docs[u].items) || {};
      Object.keys(it).forEach(function (k) { if (!it[k] || typeof it[k] !== 'object') return; var o = {}; for (var p in it[k]) o[p] = it[k][p]; o.id = k; o = clean(o); if (o) { o.uid = u; out.push(o); } });
    });
    return out.sort(function (a, b) { return b.at - a.at; });
  }
  function stats(L) {
    if (!L || !L.length) return null;
    var x = L.map(function (f) { return f.x; }), r = L.map(function (f) { return f.r; }), said = L.filter(function (f) { return f.go; });
    return { n: L.length, x: mean(x), r: mean(r), all: mean(x.concat(r)), yes: said.filter(function (f) { return f.go === 'yes'; }).length, asked: said.length };
  }
  /* Only the relevance stars move the ranking, so a fun trip does not climb. One rating counts for 5 points in 100, three or more for 15. */
  function blend(ip, s) {
    if (!s) return ip;
    var w = 0.05 * Math.min(3, s.n), v = (s.r - 1) * 25, parts = {}; for (var k in ip.parts) parts[k] = ip.parts[k]; parts.rate = Math.round(v);
    return { total: Math.round(ip.total * (1 - w) + v * w), parts: parts };
  }
  /* did this cost line come out higher or lower than quoted? Nothing to say when people disagree evenly */
  function lineNote(L, k) {
    var n = function (q) { return L.filter(function (f) { return f.q === q && has(f.qk, k); }).length; }, m = n('more'), l = n('less');
    return m > l ? { d: 'more', n: m } : l > m ? { d: 'less', n: l } : null;
  }
  /* HR's past trips, plus any trip that only the feedback knows about so far */
  function trips(past, L) {
    var teams = function (id) { var o = []; L.forEach(function (f) { if (f.id === id && !o.some(function (d) { return d.id === f.dept; })) o.push({ id: f.dept }); }); return o; };
    var out = Object.keys(past || {}).map(function (k) { return past[k]; }).filter(function (t) { return t && typeof t.name === 'string' && day(t.from); }).map(function (t) {
      if (Array.isArray(t.d) && t.d.length) return t; var o = {}, d = teams(t.id); if (!d.length) return t; for (var p in t) o[p] = t[p]; o.d = d; return o;
    });
    L.forEach(function (f) { if ((past && past[f.id]) || out.some(function (t) { return t.id === f.id; })) return; out.push({ id: f.id, rq: f.rq, name: f.name, ev: f.ev, city: f.city, country: f.country, from: f.from, to: f.to, mo: f.mo, cat: f.cat, n: 0, d: teams(f.id), fb: true }); });
    return out.sort(function (a, b) { return a.from < b.from ? 1 : a.from > b.from ? -1 : 0; });
  }
  /* ---------- ratings where people choose: in the scan ---------- */
  function low(s) { return String(s || '').toLowerCase().trim(); }
  /* a name without its year, spaces and signs */
  function plain(s) { return low(s).replace(/20\d\d/g, '').replace(/[^a-z0-9\u3040-\u9fff\uac00-\ud7af]+/g, ''); }
  /* the same name is the same show, also when it travels. A name inside a longer name only counts in the same city */
  function alike(a, b) { var p = plain(a.name), q = plain(b.name), near = !low(a.city) || !low(b.city) || low(a.city) === low(b.city); return p.length > 3 && (p === q || near && Math.min(p.length, q.length) > 6 && (p.indexOf(q) >= 0 || q.indexOf(p) >= 0)); }
  /* does this past trip belong to this event? Its link decides when it has one, else its name.
     o.canon: the id an event goes by now. o.known: a city with many events, where the place alone says nothing */
  function went(t, e, o) {
    var id = t.ev ? (o && o.canon ? o.canon(t.ev) : t.ev) : '', here = low(t.city) && low(t.city) === low(e.city); if (id && id === e.id) return true;
    if (id && !e.sp) return !!here && plain(t.name).length > 3 && plain(t.name) === plain(e.name);
    return alike(t, e) || !!(e.sp && here && !(o && o.known && o.known(e.city)));
  }
  /* every show our teams have rated, once each and with all its ratings. e = its event this year, or null when it has none */
  function shows(T, L, E, match) {
    var out = [], used = {}, put = function (e, A) { var S = L.filter(function (f) { return A.some(function (t) { return t.id === f.id; }); }); A.forEach(function (t) { used[t.id] = 1; }); if (S.length) out.push({ e: e, trips: A, said: S, s: stats(S) }); }, by = {}, keys = [];
    E.forEach(function (e) { var A = T.filter(function (t) { return !used[t.id] && match(t, e); }); if (A.length) put(e, A); });
    T.forEach(function (t) { if (used[t.id]) return; var k = t.ev || plain(t.name) || t.id; if (!by[k]) { by[k] = []; keys.push(k); } by[k].push(t); });
    keys.forEach(function (k) { put(null, by[k].sort(function (a, b) { return a.from < b.from ? 1 : a.from > b.from ? -1 : 0; })); }); return out;
  }
  function order(A, fits) { return A.slice().sort(function (a, b) { return !!fits(b) - !!fits(a) || b.s.all - a.s.all || b.s.n - a.s.n || (a.trips[0].from < b.trips[0].from ? 1 : a.trips[0].from > b.trips[0].from ? -1 : 0); }); }
  /* the first n rows, plus the ones that must never hide behind "Show more". A single row is not worth a button */
  function few(A, n, keep) { var out = A.filter(function (x, i) { return i < n || keep(x); }); return A.length - out.length < 2 ? A.slice() : out; }
  /* who gave the stars: teams, never people */
  function teams(L, name) { var o = []; L.forEach(function (f) { var d = name(f.dept); if (d && !has(o, d)) o.push(d); }); return !o.length ? 'one of our teams' : o.length > 2 ? o.length + ' teams' : o.join(' and '); }
  /* the newest comment, cut at a word */
  function word(L, n) { var f = L.filter(function (x) { return x.note; })[0], s = f ? f.note : ''; n = n || 110; return s.length > n ? s.slice(0, n - 1).replace(/[\s,;:.]+\S*$/, '') + '\u2026' : s; }

  /* what still needs fixing before a rating can be saved */
  function problem(f) {
    var s = String(f.note || '');
    if (!f.dept) return 'Choose your team.';
    if (!star(f.x)) return 'Tap the stars for the overall experience.';
    if (!star(f.r)) return 'Tap the stars for how relevant it was.';
    if (/[^\s@]+@[^\s@]+/.test(s)) return 'Please take out the email address.';
    if (/(?:\d[\s-]?){8}/.test(s.replace(/\d{4}-\d\d-\d\d|20\d\d\s?[-\u2013]\s?20\d\d/g, ' '))) return 'Please take out the phone or booking number.';
    if (api.block && api.block.test(s)) return 'Please leave out client names.';
    return '';
  }

  /* block: words a company never wants in a comment, such as client names. Its own setup fills it in */
  var api = { block: null, WORDS: WORDS, AGAIN: AGAIN, QUOTE: QUOTE, LINES: LINES, NOTE: NOTE, clean: clean, flat: flat, stats: stats, blend: blend, lineNote: lineNote, trips: trips, plain: plain, went: went, shows: shows, order: order, few: few, teams: teams, word: word, problem: problem };
  root.TS = root.TS || {}; root.TS.fb = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
