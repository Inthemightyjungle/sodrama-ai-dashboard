/* Travel Scanner: the Excel files. build() writes HR's workbook, trips() writes the file staff send, read() opens either one again.
   Both fill a styled template with live rows and formulas, so the files keep working after download.
   A hidden sheet carries the same requests as plain data (box.js), so the HR desk never has to guess from the visible cells. */
(function (root) {
  'use strict';
  var TS = root.TS = root.TS || {}, MARK = 'Travel Scanner data. Please leave this column alone.';
  function x(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function col(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; } return s; }
  function serial(d) { var a = String(d).split('-'); return Date.UTC(+a[0], +a[1] - 1, +a[2]) / 864e5 + 25569; }

  /* a sheet is rows of cells: [column, xml]. t = text, n = number, f = formula with its current value */
  function Sheet(ids) {
    var rows = {}, ht = {}, maxC = 1;
    function put(r, c, xml) { (rows[r] = rows[r] || []).push([c, xml]); if (c > maxC) maxC = c; }
    return {
      t: function (r, c, v, s) { put(r, c, '<c r="' + col(c) + r + '" s="' + ids[s] + '" t="inlineStr"><is><t xml:space="preserve">' + x(v) + '</t></is></c>'); },
      n: function (r, c, v, s) { put(r, c, '<c r="' + col(c) + r + '" s="' + ids[s] + '"><v>' + (+v || 0) + '</v></c>'); },
      f: function (r, c, fx, v, s) { put(r, c, '<c r="' + col(c) + r + '" s="' + ids[s] + '"' + (typeof v === 'string' ? ' t="str"' : '') + '><f>' + x(fx) + '</f><v>' + x(v) + '</v></c>'); },
      e: function (r, c, s) { put(r, c, '<c r="' + col(c) + r + '" s="' + ids[s] + '"/>'); },
      h: function (r, v) { ht[r] = v; },
      xml: function () {
        return '<sheetData>' + Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }).map(function (r) { return '<row r="' + r + '"' + (ht[r] ? ' ht="' + ht[r] + '" customHeight="1"' : '') + '>' + rows[r].sort(function (a, b) { return a[0] - b[0]; }).map(function (c) { return c[1]; }).join('') + '</row>'; }).join('') + '</sheetData>';
      },
      dim: function () { return 'A1:' + col(maxC) + Math.max.apply(null, Object.keys(rows).map(Number)); }
    };
  }

  /* the zip library loads after the page, so give it a moment if someone is quick */
  function zipReady() { return new Promise(function (ok, no) { var n = 0; (function wait() { if (root.JSZip) ok(); else if (TS.noZip || ++n > 60) no({ code: 'lib' }); else setTimeout(wait, 200); })(); }); }

  function dataTo(Z, c, data) { Z.t(1, c, MARK, 'h2'); TS.box.cells(data).forEach(function (v, k) { Z.t(k + 2, c, v, 'plain'); }); }

  /* "Repeat event: Studio went in Nov 2026. Checked with them" */
  function repeatNote(r) { var A = TS.app, p = A && A.pastOf ? A.pastOf(r.ev) : [], s = p.length && A.onEvent ? A.onEvent(r.ev).s : null; return p.length ? 'Repeat event: ' + A.wentWho(p[0]) + ' went in ' + A.wentWhen(p[0]) + '. ' + (r.chk ? 'Checked with them' : 'Not checked with them yet') + (s ? '. Rated ' + s.all.toFixed(1) + ' of 5 by ' + s.n + (s.n === 1 ? ' person' : ' people') : '') : ''; }
  async function build(rows, cfg, meta) {
    await zipReady();
    var D = TS.data, C = TS.cost, S = TS.score, ids = TS.tpl.s, H = 5, F = 6, N = Math.max(1000, rows.length + 200);
    var STAT = { 'new': 'With HR', ok: 'Approved', hold: 'On hold', no: 'Declined' };
    var dn = function (id) { var d = cfg.depts.filter(function (z) { return z.id === id; })[0]; return d ? d.name : id; };
    var lab = function (L, a) { return L.filter(function (g) { return (a || []).indexOf(g.id) >= 0; }).map(function (g) { return g.label; }).join(', '); };
    var sum = function (L, k) { return L.reduce(function (t, r) { return t + (typeof k === 'function' ? k(r) : +r[k] || 0); }, 0); };
    var uniq = function (a) { return a.filter(function (z, i) { return a.indexOf(z) === i; }); };
    var rng = function (c) { return 'Requests!$' + c + '$' + F + ':$' + c + '$' + N; };
    var clip = function (s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) : s; };
    var Q = rows.slice().sort(function (a, b) { return b.sc.total - a.sc.total; }), live = Q.filter(function (r) { return r.st !== 'no'; });
    var sheets = [], sub = (meta.fy || '') + ', exported ' + C.fmtDate(meta.today) + '.';

    /* ----- Requests: one line for each request ----- */
    var R = Sheet(ids), cols = ['Status', 'Event', 'Destination', 'Country', 'Financial year', 'First day', 'Last day', 'Month', 'Department', 'People', 'Who', 'Flight', 'Airport transfers', 'Train', 'Hotel', 'Hotel to event', 'Event ticket', 'Allowance', 'Insurance', 'Price buffer', 'One person, S$', 'Total, S$', 'Score', 'Relevance', 'ROI', 'Long-term legacy', 'Strategic planning', 'Goals alignment', 'Quotes likely to hold', 'Book by', 'Will bring back', 'What stays after', 'Company goals', 'Justification', 'Special request', 'Event website', 'Sent on', 'Note', 'In Summary view'];
    var AMT = ['flight', 'air', 'train', 'hotel', 'loc', 'tk', 'per', 'ins', 'buffer'], numeric = { 9: 1 }; for (var i = 11; i <= 28; i++) numeric[i] = 1;
    R.t(1, 1, 'All requests', 'title'); R.t(2, 1, sub + ' Yellow Status cells are yours to change. Costs are in S$ for one person, except Total.', 'sub'); R.h(1, 28); R.h(H, 34); R.h(4, 20);
    cols.forEach(function (h, n) { R.t(H, n + 1, h, numeric[n] ? 'headr' : 'head'); });
    Q.forEach(function (r, k) {
      var n = F + k, w = cfg.weights;
      R.h(n, 54);
      R.t(n, 1, STAT[r.st] || STAT['new'], 'status'); R.t(n, 2, r.ev.name, 'bold'); R.t(n, 3, r.ev.city, 'text'); R.t(n, 4, r.ev.country, 'text'); R.t(n, 5, C.fyLabel(r.fy), 'text');
      R.n(n, 6, serial(r.ev.from), 'date'); R.n(n, 7, serial(r.ev.to), 'date'); R.t(n, 8, C.MON[r.mo], 'text'); R.t(n, 9, dn(r.dept), 'bold'); R.n(n, 10, r.pax, 'intb'); R.t(n, 11, TS.app ? TS.app.roleText(r.roles) : '', 'wrap');
      AMT.forEach(function (a, j) { R.n(n, 12 + j, r.amt[a] || 0, 'money'); });
      R.f(n, 21, 'SUM(L' + n + ':T' + n + ')', sum(AMT, function (a) { return +r.amt[a] || 0; }), 'moneyb'); R.f(n, 22, 'U' + n + '*J' + n, sum(AMT, function (a) { return +r.amt[a] || 0; }) * r.pax, 'moneyb');
      R.f(n, 23, 'IFERROR(ROUND((X' + n + '*Scoring!$B$6+Y' + n + '*Scoring!$B$7+Z' + n + '*Scoring!$B$8+AA' + n + '*Scoring!$B$9+AB' + n + '*Scoring!$B$10)/Scoring!$B$11,0),0)', r.sc.total, 'intb');
      S.PARTS.forEach(function (p, j) { R.n(n, 24 + j, r.sc.parts[p.key], 'int'); });
      R.n(n, 29, (r.conf || 0) / 100, 'pct'); R.n(n, 30, serial(r.book), 'date'); R.t(n, 31, lab(D.GAINS, r.gains), 'wrap'); R.t(n, 32, lab(D.STAYS, r.stays), 'wrap'); R.t(n, 33, lab(cfg.goals, r.goals), 'wrap'); R.t(n, 34, clip(r.why, 1500), 'wrap');
      R.t(n, 35, r.ev.sp ? 'Yes' : 'No', 'text'); R.t(n, 36, clip(r.ev.url, 300), 'text'); if (/^\d{4}-\d\d-\d\d$/.test(r.on)) R.n(n, 37, serial(r.on), 'date'); else R.t(n, 37, '', 'text'); R.t(n, 38, [r.sample ? 'Sample' : '', repeatNote(r)].filter(Boolean).join('. '), 'wrap');
      R.f(n, 39, 'IF(AND(OR(Summary!$B$4="All departments",I' + n + '=Summary!$B$4),OR(Summary!$B$5="Everywhere",C' + n + '=Summary!$B$5),OR(Summary!$B$6="All events",B' + n + '=Summary!$B$6),OR(Summary!$B$7="Any status",A' + n + '=Summary!$B$7,AND(Summary!$B$7="All except declined",A' + n + '<>"Declined"))),1,0)', r.st === 'no' ? 0 : 1, 'int');
    });
    R.t(4, 1, 'Total of the rows you can see', 'tot'); for (i = 2; i <= 39; i++) if (i !== 10 && i !== 22) R.e(4, i, 'tot');
    R.f(4, 10, 'SUBTOTAL(109,J' + F + ':J' + N + ')', sum(Q, 'pax'), 'totn'); R.f(4, 22, 'SUBTOTAL(109,V' + F + ':V' + N + ')', sum(Q, 'total'), 'totn');

    /* ----- By event: the event first, then how many from each department ----- */
    var E = Sheet(ids), key = function (r) { return r.ev.name + '|' + r.fy; }, used = cfg.depts.filter(function (d) { return Q.some(function (r) { return r.dept === d.id; }); }).map(function (d) { return d.name; });
    Q.forEach(function (r) { if (used.indexOf(dn(r.dept)) < 0) used.push(dn(r.dept)); });
    var G = uniq(Q.map(key)).map(function (k) { var a = Q.filter(function (r) { return key(r) === k; }), v = a.filter(function (r) { return r.st !== 'no'; }); return { a: a, v: v, e: a[0].ev, fy: a[0].fy, p: sum(v, 'pax'), c: sum(v, 'total'), s: Math.round(sum(a, function (r) { return r.sc.total; }) / a.length) }; }).sort(function (a, b) { return b.p - a.p || b.s - a.s; });
    E.t(1, 1, 'Who wants to go where', 'title'); E.t(2, 1, sub + ' People from each department, by event. Declined requests are left out.', 'sub'); E.h(1, 28); E.h(H, 34); E.h(4, 20);
    ['Event', 'Destination', 'First day', 'Last day', 'Financial year', 'People', 'Budget, S$', 'Average score'].forEach(function (h, n) { E.t(H, n + 1, h, n > 4 ? 'headr' : 'head'); }); used.forEach(function (d, n) { E.t(H, 9 + n, d, 'headc'); });
    var lastC = col(8 + used.length), not = rng('A') + ',"<>Declined"';
    G.forEach(function (g, k) {
      var n = F + k, m = rng('B') + ',$A' + n + ',' + rng('E') + ',$E' + n; E.h(n, 20);
      E.t(n, 1, g.e.name, 'bold'); E.t(n, 2, g.e.city, 'text'); E.n(n, 3, serial(g.e.from), 'date'); E.n(n, 4, serial(g.e.to), 'date'); E.t(n, 5, C.fyLabel(g.fy), 'text');
      E.f(n, 6, 'SUM(I' + n + ':' + lastC + n + ')', g.p, 'intb'); E.f(n, 7, 'SUMIFS(' + rng('V') + ',' + m + ',' + not + ')', g.c, 'moneyb'); E.f(n, 8, 'IFERROR(ROUND(AVERAGEIFS(' + rng('W') + ',' + m + '),0),0)', g.s, 'int');
      used.forEach(function (d, j) { var c = col(9 + j); E.f(n, 9 + j, 'SUMIFS(' + rng('J') + ',' + m + ',' + rng('I') + ',' + c + '$' + H + ',' + not + ')', sum(g.v.filter(function (r) { return dn(r.dept) === d; }), 'pax'), 'grid'); });
    });
    E.t(4, 1, 'Total of the rows you can see', 'tot'); for (i = 2; i <= 5; i++) E.e(4, i, 'tot'); E.e(4, 8, 'tot');
    E.f(4, 6, 'SUBTOTAL(109,F' + F + ':F' + N + ')', sum(live, 'pax'), 'totn'); E.f(4, 7, 'SUBTOTAL(109,G' + F + ':G' + N + ')', sum(live, 'total'), 'totn');
    used.forEach(function (d, j) { var c = col(9 + j); E.f(4, 9 + j, 'SUBTOTAL(109,' + c + F + ':' + c + N + ')', sum(live.filter(function (r) { return dn(r.dept) === d; }), 'pax'), 'totg'); });

    /* ----- By department ----- */
    var P = Sheet(ids), byD = used.map(function (d) { var a = Q.filter(function (r) { return dn(r.dept) === d; }), f = function (s) { return a.filter(function (r) { return r.st === s; }); }, v = a.filter(function (r) { return r.st !== 'no'; }); return { d: d, a: a, v: v, c: sum(v, 'total'), ok: sum(f('ok'), 'total'), hold: sum(f('hold'), 'total'), no: sum(f('no'), 'total'), s: Math.round(sum(a, function (r) { return r.sc.total; }) / a.length) }; }).sort(function (a, b) { return b.c - a.c; });
    P.t(1, 1, 'What each department needs', 'title'); P.t(2, 1, sub + ' Budget leaves out declined requests.', 'sub'); P.h(1, 28); P.h(H, 34); P.h(4, 20);
    ['Department', 'Requests', 'People', 'Budget, S$', 'Approved, S$', 'On hold, S$', 'Declined, S$', 'Average score', 'Events'].forEach(function (h, n) { P.t(H, n + 1, h, n && n < 8 ? 'headr' : 'head'); });
    byD.forEach(function (g, k) {
      var n = F + k, m = rng('I') + ',$A' + n, stf = function (s) { return 'SUMIFS(' + rng('V') + ',' + m + ',' + rng('A') + ',"' + s + '")'; }; P.h(n, 30);
      P.t(n, 1, g.d, 'bold'); P.f(n, 2, 'COUNTIFS(' + m + ',' + not + ')', g.v.length, 'int'); P.f(n, 3, 'SUMIFS(' + rng('J') + ',' + m + ',' + not + ')', sum(g.v, 'pax'), 'intb'); P.f(n, 4, 'SUMIFS(' + rng('V') + ',' + m + ',' + not + ')', g.c, 'moneyb');
      P.f(n, 5, stf('Approved'), g.ok, 'money'); P.f(n, 6, stf('On hold'), g.hold, 'money'); P.f(n, 7, stf('Declined'), g.no, 'money'); P.f(n, 8, 'IFERROR(ROUND(AVERAGEIFS(' + rng('W') + ',' + m + '),0),0)', g.s, 'int'); P.t(n, 9, uniq(g.a.map(function (r) { return r.ev.name; })).join(', '), 'wrap');
    });
    P.t(4, 1, 'Total', 'tot'); P.e(4, 8, 'tot'); P.e(4, 9, 'tot');
    [['B', sum(byD, function (g) { return g.v.length; })], ['C', sum(live, 'pax')], ['D', sum(live, 'total')], ['E', sum(byD, 'ok')], ['F', sum(byD, 'hold')], ['G', sum(byD, 'no')]].forEach(function (c, n) { P.f(4, 2 + n, 'SUBTOTAL(109,' + c[0] + F + ':' + c[0] + N + ')', c[1], 'totn'); });

    /* ----- Summary: pick a filter, the numbers and charts follow ----- */
    var Y = Sheet(ids), T0 = 50, V = rng('AM'), months = [3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2];
    var dests = uniq(Q.map(function (r) { return r.ev.city; })).map(function (d) { return { d: d, c: sum(live.filter(function (r) { return r.ev.city === d; }), 'total') }; }).sort(function (a, b) { return b.c - a.c; });
    Y.t(1, 1, TS.setup ? TS.setup.named('travel requests') : 'Travel requests', 'title'); Y.t(2, 1, sub + ' Change a yellow cell and every number and chart on this page follows.', 'sub'); Y.h(1, 30);
    [['Department', 'All departments'], ['Destination', 'Everywhere'], ['Event', 'All events'], ['Status', 'All except declined']].forEach(function (f, n) { Y.t(4 + n, 1, f[0], 'label'); Y.t(4 + n, 2, f[1], 'input'); Y.h(4 + n, 24); });
    Y.t(4, 4, 'Budget', 'label'); Y.f(4, 5, 'SUMIFS(' + rng('V') + ',' + V + ',1)', sum(live, 'total'), 'kpi'); Y.t(5, 4, 'People', 'label'); Y.f(5, 5, 'SUMIFS(' + rng('J') + ',' + V + ',1)', sum(live, 'pax'), 'kpin');
    Y.t(6, 4, 'Requests', 'label'); Y.f(6, 5, 'COUNTIFS(' + V + ',1)', live.length, 'kpin'); Y.t(7, 4, 'Average score', 'label'); Y.f(7, 5, 'IFERROR(ROUND(AVERAGEIFS(' + rng('W') + ',' + V + ',1),0),0)', live.length ? Math.round(sum(live, function (r) { return r.sc.total; }) / live.length) : 0, 'kpin');
    [['Approved', 'ok', 'kpi'], ['With HR', 'new', 'kpi'], ['On hold', 'hold', 'kpi']].forEach(function (s, n) { Y.t(4 + n, 7, s[0], 'label'); Y.f(4 + n, 8, 'SUMIFS(' + rng('V') + ',' + V + ',1,' + rng('A') + ',"' + s[0] + '")', sum(live.filter(function (r) { return r.st === s[1]; }), 'total'), s[2]); });
    Y.t(47, 1, 'Numbers behind the charts', 'h2');
    [[1, 'Month'], [4, 'Department'], [7, 'Type of cost'], [10, 'Destination']].forEach(function (h) { Y.t(T0 - 1, h[0], h[1], 'head'); Y.t(T0 - 1, h[0] + 1, 'Budget, S$', 'headr'); });
    months.forEach(function (m, k) { var n = T0 + k; Y.t(n, 1, C.MON[m], 'text'); Y.f(n, 2, 'SUMIFS(' + rng('V') + ',' + V + ',1,' + rng('H') + ',$A' + n + ')', sum(live.filter(function (r) { return r.mo === m; }), 'total'), 'money'); });
    byD.forEach(function (g, k) { var n = T0 + k; Y.t(n, 4, g.d, 'text'); Y.f(n, 5, 'SUMIFS(' + rng('V') + ',' + V + ',1,' + rng('I') + ',$D' + n + ')', g.c, 'money'); });
    AMT.map(function (a, j) { return { h: cols[11 + j], c: col(12 + j), v: sum(live, function (r) { return (+r.amt[a] || 0) * r.pax; }) }; }).sort(function (a, b) { return b.v - a.v; }).forEach(function (t, k) { var n = T0 + k; Y.t(n, 7, t.h, 'text'); Y.f(n, 8, 'SUMPRODUCT(' + rng(t.c) + ',' + rng('J') + ',' + V + ')', t.v, 'money'); });
    dests.forEach(function (g, k) { var n = T0 + k; Y.t(n, 10, g.d, 'text'); Y.f(n, 11, 'SUMIFS(' + rng('V') + ',' + V + ',1,' + rng('C') + ',$J' + n + ')', g.c, 'money'); });

    /* ----- Trip feedback: one line for each rating, by department only ----- */
    var K = Sheet(ids), fb = (meta.fb || []).slice(), n5 = fb.length, F1 = TS.fb, say = function (L, v) { var o = L.filter(function (a) { return a[0] === v; })[0]; return o ? o[1] : ''; }, av = function (k) { return n5 ? sum(fb, k) / n5 : 0; };
    K.t(1, 1, 'What teams thought of their trips', 'title'); K.t(2, 1, 'Exported ' + C.fmtDate(meta.today) + '. Stars run from 1 to 5. Shown by department, not by name.', 'sub'); K.h(1, 28); K.h(H, 34); K.h(4, 20);
    ['Trip', 'City', 'Financial year', 'First day', 'Last day', 'Department', 'Overall experience', 'Relevant to our work', 'Average', 'Send a team again?', 'Was the quote right?', 'Parts that were off', 'What the next team should know', 'Rated on'].forEach(function (h, n) { K.t(H, n + 1, h, n > 5 && n < 9 ? 'headc' : 'head'); });
    fb.forEach(function (f, k) {
      var n = F + k; K.h(n, f.note.length > 130 ? 54 : f.note.length > 60 ? 32 : 20);
      K.t(n, 1, f.name, 'bold'); K.t(n, 2, f.city, 'text'); K.t(n, 3, C.fyLabel(C.fyOf(f.from)), 'text'); K.n(n, 4, serial(f.from), 'date'); K.n(n, 5, serial(f.to), 'date'); K.t(n, 6, dn(f.dept), 'bold'); K.n(n, 7, f.x, 'grid'); K.n(n, 8, f.r, 'grid'); K.f(n, 9, 'AVERAGE(G' + n + ':H' + n + ')', (f.x + f.r) / 2, 'starb');
      K.t(n, 10, say(F1.AGAIN, f.go), 'text'); K.t(n, 11, say(F1.QUOTE, f.q), 'text'); K.t(n, 12, C.LINES.filter(function (l) { return f.qk.indexOf(l.key) >= 0; }).map(function (l) { return l.label; }).join(', '), 'wrap'); K.t(n, 13, f.note, 'wrap'); if (f.at) K.n(n, 14, Math.floor(f.at / 864e5 + 25569 + 1 / 3), 'date'); else K.t(n, 14, '', 'text');
    });
    if (!n5) K.t(F, 1, 'No ratings yet. Staff can rate a trip on the Past trips page.', 'plain');
    K.t(4, 1, 'Average of the rows you can see', 'tot'); for (i = 2; i <= 14; i++) if (i < 7 || i > 9) K.e(4, i, 'tot');
    [['G', 'x'], ['H', 'r'], ['I', function (f) { return (f.x + f.r) / 2; }]].forEach(function (c, n) { K.f(4, 7 + n, 'IFERROR(SUBTOTAL(101,' + c[0] + F + ':' + c[0] + N + '),0)', av(c[1]), 'tots'); });

    /* ----- Scoring ----- */
    var W = Sheet(ids), tw = S.PARTS.reduce(function (t, p) { return t + (+cfg.weights[p.key] || 0); }, 0) || 1, r0 = 13;
    W.t(1, 1, 'How requests are scored', 'title'); W.t(2, 1, 'Change a yellow weight and every score in this file updates.', 'sub'); W.h(1, 28); ['Part', 'Weight', 'Share', 'What it measures'].forEach(function (h, n) { W.t(5, n + 1, h, n === 1 || n === 2 ? 'headr' : 'head'); });
    S.PARTS.forEach(function (p, k) { var n = 6 + k; W.h(n, 24); W.t(n, 1, p.label, 'bold'); W.n(n, 2, cfg.weights[p.key], 'inputn'); W.f(n, 3, 'IFERROR(B' + n + '/$B$11,0)', (+cfg.weights[p.key] || 0) / tw, 'pct'); W.t(n, 4, p.what, 'wrap'); });
    W.t(11, 1, 'Total', 'tot'); W.f(11, 2, 'SUM(B6:B10)', tw, 'totn'); W.e(11, 3, 'tot'); W.e(11, 4, 'tot');
    var rt = cfg.rates, notes = ['Each part runs from 0 to 100. The score is their weighted average.',
      'Relevance: 0 with no shared topic, about 48 for one, 72 for two, 88 for three and 96 for four or more.',
      'ROI: 70% from what the team says it will bring back, 30% from value for money (S$1,500 a person or less scores 100, S$10,000 or more scores 0).',
      'Long-term legacy: points for each thing that stays. ' + D.STAYS.map(function (s) { return s.label + ' ' + s.pts; }).join(', ') + '.',
      'Strategic planning: 15 with no priority topic, 65 for one, 100 for two or more. This year: ' + cfg.priority.map(function (t) { return D.TOPICS[t]; }).join(', ') + '.',
      'Goals alignment: 0 with no goal, 40 if the goal does not fit the event, 75 for one that fits, 100 for two or more.',
      'Price buffer: flights ' + rt.driftFlight + '% a month, hotels ' + rt.driftHotel + '%, other costs ' + rt.driftOther + '%, plus ' + rt.late + '% on flights booked under two months out. These are planning assumptions.',
      'Exchange rates, S$ for one unit: ' + ['USD', 'EUR', 'GBP', 'CNY', 'JPY', 'HKD', 'THB', 'TWD', 'KRW', 'MYR'].map(function (k) { return k + ' ' + cfg.fx[k]; }).join(', ') + '.',
      'Event prices and dates were looked up on ' + C.fmtDate(D.CHECKED) + '. Confirm before booking.'];
    W.t(r0, 1, 'How the numbers are made', 'h2'); notes.forEach(function (t, k) { W.t(r0 + 1 + k, 1, t, 'plain'); });

    /* ----- Lists for the dropdowns ----- */
    var Z = Sheet(ids), L = [['Departments', 'All departments'].concat(used), ['Destinations', 'Everywhere'].concat(uniq(Q.map(function (r) { return r.ev.city; })).sort()), ['Events', 'All events'].concat(uniq(Q.map(function (r) { return r.ev.name; })).sort()), ['Filter by status', 'All except declined', 'Any status', 'With HR', 'Approved', 'On hold', 'Declined'], ['Status', 'With HR', 'Approved', 'On hold', 'Declined']];
    L.forEach(function (a, c) { a.forEach(function (v, k) { Z.t(k + 1, c + 1, v, k ? 'plain' : 'h2'); }); });
    if (meta.data) dataTo(Z, 8, meta.data);

    /* ----- put it all back in the template ----- */
    var zip = await root.JSZip.loadAsync(TS.tpl.b64, { base64: true }), all = [Y, E, P, R, K, W, Z];
    for (i = 0; i < all.length; i++) {
      var path = 'xl/worksheets/sheet' + (i + 1) + '.xml', s = await zip.file(path).async('string');
      s = s.replace(/<sheetData>[\s\S]*<\/sheetData>|<sheetData\s*\/>/, function () { return all[i].xml(); }).replace(/<dimension ref="[^"]*"\s*\/>/, '<dimension ref="' + all[i].dim() + '"/>');
      if (i === 0) s = s.replace('$A$9001', '$A$' + L[0].length).replace('$B$9002', '$B$' + L[1].length).replace('$C$9003', '$C$' + L[2].length);
      sheets.push(s); if (i < 1 || i > 4) zip.file(path, s, { createFolders: false });
    }
    var endE = 'A5:' + lastC + (F + Math.max(1, G.length) - 1), endP = 'A5:I' + (F + Math.max(1, byD.length) - 1), endR = 'A5:AM' + (F + Math.max(1, Q.length) - 1), endK = 'A5:N' + (F + Math.max(1, n5) - 1);
    [[1, endE], [2, endP], [3, endR], [4, endK]].forEach(function (a) { zip.file('xl/worksheets/sheet' + (a[0] + 1) + '.xml', sheets[a[0]].replace(/<autoFilter ref="[^"]*"/, '<autoFilter ref="' + a[1] + '"'), { createFolders: false }); });
    var abs = function (r) { return r.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2'); }, wbx = await zip.file('xl/workbook.xml').async('string');
    wbx = wbx.replace(/'By event'!\$A\$5:\$H\$6/, function () { return "'By event'!" + abs(endE); }).replace(/'By department'!\$A\$5:\$I\$6/, function () { return "'By department'!" + abs(endP); }).replace(/'?Requests'?!\$A\$5:\$AM\$6/, function () { return "'Requests'!" + abs(endR); }).replace(/'Trip feedback'!\$A\$5:\$N\$6/, function () { return "'Trip feedback'!" + abs(endK); });
    zip.file('xl/workbook.xml', wbx, { createFolders: false });
    var c2 = await zip.file('xl/charts/chart2.xml').async('string'), c4 = await zip.file('xl/charts/chart4.xml').async('string');
    zip.file('xl/charts/chart2.xml', c2.replace(/\$9001/g, '$$' + (T0 + Math.max(1, byD.length) - 1)), { createFolders: false }); zip.file('xl/charts/chart4.xml', c4.replace(/\$9002/g, '$$' + (T0 + Math.max(1, dests.length) - 1)), { createFolders: false });
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  /* ---------- the file staff send to HR: their trips, their ratings, and the hidden data ---------- */
  async function trips(rows, cfg, meta) {
    await zipReady();
    var D = TS.data, C = TS.cost, F1 = TS.fb, ids = TS.tpl.one.s, T = Sheet(ids), K = Sheet(ids), Z = Sheet(ids), H = 5, F = 6, i;
    var AMT = ['flight', 'air', 'train', 'hotel', 'loc', 'tk', 'per', 'ins', 'buffer'], Q = rows.slice().sort(function (a, b) { return a.ev.from < b.ev.from ? -1 : a.ev.from > b.ev.from ? 1 : 0; }), last = F + Math.max(1, Q.length) - 1;
    var lab = function (L, a) { return L.filter(function (g) { return (a || []).indexOf(g.id) >= 0; }).map(function (g) { return g.label; }).join(', '); }, say = function (L, v) { var o = L.filter(function (a) { return a[0] === v; })[0]; return o ? o[1] : ''; };
    var pax = Q.reduce(function (s, r) { return s + r.pax; }, 0), tot = Q.reduce(function (s, r) { return s + r.total; }, 0), many = function (n, one, more) { return n + ' ' + (n === 1 ? one : more); };
    T.t(1, 1, (meta.dept ? meta.dept + ' travel request' : 'Travel request') + (Q.length > 1 ? 's' : ''), 'title'); T.h(1, 28); T.h(4, 20); T.h(H, 34);
    T.t(2, 1, (Q.length ? many(Q.length, 'trip', 'trips') + ', ' + many(pax, 'person', 'people') + ', S$' + tot.toLocaleString('en-SG') + '. ' : 'No trips in this file. ') + 'Made on ' + C.fmtDate(meta.today) + '. Costs are in S$ for one person, except Total.', 'sub');
    T.t(3, 1, 'For HR: add this file to the HR desk in Travel Scanner. Please do not change it here, because the desk reads the original numbers.', 'sub');
    ['Event', 'City', 'First day', 'Last day', 'People', 'Who is going', 'Flight', 'Airport transfers', 'Train', 'Hotel', 'Hotel to event', 'Event ticket', 'Allowance', 'Insurance', 'Price buffer', 'One person, S$', 'Total, S$', 'Book by', 'We will bring back', 'What we keep after', 'Supports', 'Justification', 'Event website'].forEach(function (h, n) { T.t(H, n + 1, h, n === 4 ? 'headc' : n > 5 && n < 17 ? 'headr' : 'head'); });
    Q.forEach(function (r, k) {
      var n = F + k; T.h(n, 54); T.t(n, 1, r.ev.name + (r.ev.sp ? ' (special request)' : ''), 'bold'); T.t(n, 2, r.ev.city, 'text'); T.n(n, 3, serial(r.ev.from), 'date'); T.n(n, 4, serial(r.ev.to), 'date'); T.n(n, 5, r.pax, 'grid'); T.t(n, 6, TS.app ? TS.app.roleText(r.roles) : '', 'wrap');
      AMT.forEach(function (a, j) { T.n(n, 7 + j, r.amt[a] || 0, 'money'); }); T.f(n, 16, 'SUM(G' + n + ':O' + n + ')', r.per, 'moneyb'); T.f(n, 17, 'P' + n + '*E' + n, r.total, 'moneyb'); T.n(n, 18, serial(r.book), 'date');
      T.t(n, 19, lab(D.GAINS, r.gains), 'wrap'); T.t(n, 20, lab(D.STAYS, r.stays), 'wrap'); T.t(n, 21, lab(cfg.goals, r.goals), 'wrap'); T.t(n, 22, r.why, 'wrap'); T.t(n, 23, r.ev.url, 'text');
    });
    T.t(4, 1, 'Total', 'tot'); for (i = 2; i <= 23; i++) if (i !== 5 && i !== 17) T.e(4, i, 'tot'); T.f(4, 5, 'SUM(E' + F + ':E' + last + ')', pax, 'totg'); T.f(4, 17, 'SUM(Q' + F + ':Q' + last + ')', tot, 'totn');

    K.t(1, 1, 'What we thought of our past trips', 'title'); K.h(1, 28); K.t(2, 1, 'Stars run from 1 to 5.', 'sub'); K.h(H, 34);
    ['Trip', 'City', 'First day', 'Department', 'Overall experience', 'Relevant to our work', 'Send a team again?', 'Was the quote right?', 'Parts that were off', 'What the next team should know'].forEach(function (h, n) { K.t(H, n + 1, h, n === 4 || n === 5 ? 'headc' : 'head'); });
    (meta.fb || []).forEach(function (f, k) {
      var n = F + k, d = cfg.depts.filter(function (z) { return z.id === f.dept; })[0]; K.h(n, f.note.length > 60 ? 54 : 20); K.t(n, 1, f.name, 'bold'); K.t(n, 2, f.city, 'text'); K.n(n, 3, serial(f.from), 'date'); K.t(n, 4, d ? d.name : f.dept, 'text'); K.n(n, 5, f.x, 'grid'); K.n(n, 6, f.r, 'grid');
      K.t(n, 7, say(F1.AGAIN, f.go), 'text'); K.t(n, 8, say(F1.QUOTE, f.q), 'text'); K.t(n, 9, C.LINES.filter(function (l) { return f.qk.indexOf(l.key) >= 0; }).map(function (l) { return l.label; }).join(', '), 'wrap'); K.t(n, 10, f.note, 'wrap');
    });
    dataTo(Z, 1, meta.data);

    var zip = await root.JSZip.loadAsync(TS.tpl.one.b64, { base64: true }), all = [T, K, Z];
    for (i = 0; i < 3; i++) { var path = 'xl/worksheets/sheet' + (i + 1) + '.xml', s = await zip.file(path).async('string'); zip.file(path, s.replace(/<sheetData>[\s\S]*<\/sheetData>|<sheetData\s*\/>/, function () { return all[i].xml(); }).replace(/<dimension ref="[^"]*"\s*\/>/, '<dimension ref="' + all[i].dim() + '"/>'), { createFolders: false }); }
    if (!(meta.fb || []).length) { var wbx = await zip.file('xl/workbook.xml').async('string'); zip.file('xl/workbook.xml', wbx.replace(/(name="Trip ratings"[^>]*state=")visible/, '$1hidden'), { createFolders: false }); }
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  /* ---------- opening a file again ----------
     Finds the marked column wherever Excel, Google Sheets or Numbers has put it, and reads the cells below it. */
  function plain(s) { return s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, function (m, e) { return { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()] || (e[1] === 'x' || e[1] === 'X' ? String.fromCodePoint(parseInt(e.slice(2), 16)) : String.fromCodePoint(+e.slice(1))); }); }
  function texts(s) { var o = '', m, rx = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g; s = s.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''); while ((m = rx.exec(s))) o += plain(m[1]); return o; }
  function attr(s, n) { var m = new RegExp('\\s' + n + '\\s*=\\s*["\']([^"\']*)["\']').exec(s); return m ? m[1] : ''; }
  async function read(data) {
    await zipReady(); if ((data.byteLength || data.length || 0) > 30e6) throw { code: 'big' };
    var zip; try { zip = await root.JSZip.loadAsync(data); } catch (e) { throw { code: 'file' }; }
    var get = async function (n) { var f = zip.file(n); if (!f) return ''; if (f._data && f._data.uncompressedSize > 80e6) throw { code: 'big' }; try { return await f.async('string'); } catch (e) { throw { code: 'broken' }; } };
    var sst = await get('xl/sharedStrings.xml'), words = null, names = Object.keys(zip.files).filter(function (n) { return /^xl\/worksheets\/[^\/]+\.xml$/.test(n); }), i, m;
    if (sst.indexOf(MARK) >= 0) { words = []; var rs = /<(?:\w+:)?si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g; while ((m = rs.exec(sst))) words.push(texts(m[1] || '')); }
    for (i = 0; i < names.length; i++) {
      var s = await get(names[i]); if (!words && s.indexOf(MARK) < 0) continue;
      var cols = {}, rc = /<(?:\w+:)?c(\s[^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g, at = null;
      while ((m = rc.exec(s))) {
        var ref = /^([A-Z]+)(\d+)$/.exec(attr(m[1], 'r')), t = attr(m[1], 't'), v = ''; if (!ref || !m[2]) continue;
        if (t === 's') { var ix = /<(?:\w+:)?v>\s*(\d+)\s*</.exec(m[2]); v = ix && words ? words[+ix[1]] || '' : ''; } else if (t === 'inlineStr') v = texts(m[2]); else continue;
        if (v === MARK) at = [ref[1], +ref[2]]; (cols[ref[1]] = cols[ref[1]] || {})[ref[2]] = v;
      }
      if (!at) continue;
      var got = [], n = at[1] + 1; while (cols[at[0]][n]) got.push(cols[at[0]][n++]);
      return TS.box.read(TS.box.uncells(got));
    }
    throw { code: 'file' };
  }
  TS.xlsx = { build: build, trips: trips, read: read };
})(typeof window !== 'undefined' ? window : globalThis);
