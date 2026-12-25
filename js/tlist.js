/* Travel Scanner: the rules for a travel list. Order, adding many at once, trips on the same days, and the text to share.
   Everything here is plain data in, plain data out, so it can move to a server later.
   A list is { eventId: { o: its place, at: when it was added, e: name, city and dates } }. */
(function (root) {
  'use strict';
  function good(id, v) { return /^[\w-]{1,90}$/.test(id) && v && typeof v === 'object' && !Array.isArray(v); }
  function sorted(items) {
    var end = 1e9;
    return Object.keys(items || {}).filter(function (k) { return good(k, items[k]); }).map(function (k) { var v = items[k]; return { id: k, o: isFinite(v.o) ? +v.o : end, at: +v.at || 0, e: v.e && typeof v.e === 'object' ? v.e : null }; })
      .sort(function (a, b) { return a.o - b.o || a.at - b.at; });
  }
  /* what to save when several events are added together */
  function add(items, list, now) {
    var part = {}, n = 0, had = 0, o = sorted(items).reduce(function (m, x) { return x.o < 1e9 ? Math.max(m, x.o) : m; }, 0);
    list.forEach(function (x) { if (part[x.id]) return; if (items && items[x.id]) { had++; return; } part[x.id] = { o: ++o, at: now, e: x.e }; n++; });
    return { part: part, n: n, had: had };
  }
  function move(ids, id, to) { var a = ids.slice(), i = a.indexOf(id); if (i < 0) return a; a.splice(i, 1); a.splice(Math.max(0, Math.min(a.length, to)), 0, id); return a; }
  /* what to save for a new order: only the trips whose place changed */
  function place(items, ids, snap, now) {
    var part = {}; ids.forEach(function (id, n) { var v = items && items[id]; if (v && v.o === n + 1) return; part[id] = { o: n + 1, at: (v && v.at) || now, e: (v && v.e) || snap(id) }; }); return part;
  }
  /* trips whose days away overlap */
  function clashes(rows) {
    var out = {}; rows.forEach(function (a) { rows.forEach(function (b) { if (a === b || a.off || b.off || a.out > b.back || b.out > a.back) return; (out[a.id] = out[a.id] || []).push(b.id); }); }); return out;
  }
  function text(title, rows) { return [title].concat(rows.map(function (r, n) { return (n + 1) + '. ' + r.name + ', ' + r.city + ', ' + r.when + '. ' + r.who + (r.stat ? '. ' + r.stat : ''); })).join('\n'); }

  var api = { sorted: sorted, add: add, move: move, place: place, clashes: clashes, text: text };
  root.TS = root.TS || {}; root.TS.tl = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
