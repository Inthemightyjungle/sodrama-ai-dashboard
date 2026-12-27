/* Travel Scanner: the HR desk and Setup. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, S = TS.score, U = TS.ui, DB = TS.store, A = TS.app, st = TS.st, doc = document;
  var esc = U.esc, icon = U.icon, money = U.money, plural = U.plural, has = A.has;
  var MONTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2], STAGE = [['ok', 'Approved', 1], ['new', 'With HR', 2], ['hold', 'On hold', 3]];

  function cfg() { return A.cfg(); }
  function weights() { return st.w || cfg().weights; }
  function scoring() { var c = {}; for (var k in cfg()) c[k] = cfg()[k]; c.weights = weights(); return c; }
  function dn(id) { var d = A.dept(id); return d ? d.name : id; }

  function okReq(r) { return r && r.ev && A.okEv(r.ev) && isFinite(r.total) && isFinite(r.pax) && r.amt; }
  function rowsAll() {
    var c = scoring();
    return DB.requests().filter(okReq).map(function (r) { r.sc = S.score({ dept: r.dept, topics: r.ev.topics, perPax: r.per, gains: r.gains, stays: r.stays, goals: r.goals }, c); r.st = DB.status(r); r.mo = C.pd(r.ev.from).getMonth(); r.roles = Array.isArray(r.roles) ? r.roles : []; return r; });
  }
  function rows() {
    var f = st.hr.f;
    return rowsAll().filter(function (r) { return (!f.fy || String(r.fy) === f.fy) && (!f.dest || r.ev.city === f.dest) && (!f.ev || r.ev.name === f.ev) && (!f.dept || r.dept === f.dept) && (f.month === '' || r.mo === +f.month) && (!f.status || r.st === f.status); });
  }
  function sum(L, k) { return L.reduce(function (s, r) { return s + (typeof k === 'function' ? k(r) : +r[k] || 0); }, 0); }
  function live(L) { return L.filter(function (r) { return r.st !== 'no'; }); }
  function by(L, key) { var o = {}, k = []; L.forEach(function (r) { var x = key(r); if (!o[x]) { o[x] = []; k.push(x); } o[x].push(r); }); return k.map(function (x) { return { k: x, l: o[x] }; }); }
  function avg(L) { return L.length ? Math.round(sum(L, function (r) { return r.sc.total; }) / L.length) : 0; }
  function deptPax(L) { return by(L, function (r) { return r.dept; }).map(function (g) { return { d: g.k, n: sum(g.l, 'pax') }; }).sort(function (a, b) { return b.n - a.n; }); }

  /* ---------- filters ---------- */
  function sel(key, label, opts) { return '<label class="fld">' + label + '<select class="in" id="f-' + key + '" data-in="hrf" data-key="' + key + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(st.hr.f[key]) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function filters() {
    var L = rowsAll(), y = uniq(L.map(function (r) { return r.fy; }).concat([A.FY0 + 1])).sort();
    return '<div class="glass fbar" role="group" aria-label="Filters">'
      + sel('fy', 'Financial year', [['', 'All years']].concat(y.map(function (v) { return [v, C.fyLabel(v)]; })))
      + sel('dest', 'Destination', [['', 'Everywhere']].concat(uniq(L.map(function (r) { return r.ev.city; })).sort().map(function (v) { return [v, v]; })))
      + sel('ev', 'Event', [['', 'All events']].concat(uniq(L.map(function (r) { return r.ev.name; })).sort().map(function (v) { return [v, v]; })))
      + sel('dept', 'Department', [['', 'All departments']].concat(cfg().depts.map(function (d) { return [d.id, d.name]; })))
      + sel('month', 'Month', [['', 'Whole year']].concat(MONTHS.map(function (m) { return [m, C.MON[m]]; })))
      + sel('status', 'Status', [['', 'Any status'], ['new', 'With HR'], ['ok', 'Approved'], ['hold', 'On hold'], ['no', 'Declined']]) + '</div>';
  }

  /* ---------- by event: the event comes first ---------- */
  /* the event is on the past-trips list */
  function repFlag(e, r) { var p = A.pastOf(e); return p.length ? '<span class="pill rep">' + icon('alert') + 'Repeat: ' + esc(A.wentWho(p[0])) + ' went, ' + A.wentWhen(p[0]) + (r ? (r.chk ? ', checked with them' : ', not checked yet') : '') + '</span>' : ''; }
  function scoreTag(n) { return '<span class="scr' + (n >= 75 ? ' hi' : '') + '" title="Score out of 100">' + n + '</span>'; }
  function reqCard(r) {
    var g = function (L, ids) { return L.filter(function (x) { return has(ids, x.id); }).map(function (x) { return x.label; }); }, back = g(D.GAINS, r.gains), keep = g(D.STAYS, r.stays), goal = g(cfg().goals, r.goals);
    return '<div class="rq" data-k="rq-' + esc(r.id) + '"><div class="rq-t"><div><h4>' + esc(dn(r.dept)) + ', ' + plural(r.pax, 'person', 'people') + '</h4><p>' + esc(A.roleText(r.roles)) + '</p></div><div style="display:flex;gap:16px;align-items:center"><span style="text-align:right"><b class="num" style="font-size:19px">' + money(r.total) + '</b><br><span style="color:var(--ink2);font-size:14px" class="num">' + money(r.per) + ' each</span></span>' + scoreTag(r.sc.total) + '</div></div>'
      + '<blockquote>' + esc(r.why) + '</blockquote>'
      + '<div class="marks" style="display:flex;flex-wrap:wrap;gap:8px">' + (r.ev.sp ? '<span class="flag">' + icon('alert') + 'Special request</span>' : '') + (r.sample ? '<span class="flag">Sample</span>' : '') + repFlag(r.ev, r) + TS.news.movedPill(r) + back.map(function (x) { return '<span class="pill">' + icon('gift') + esc(x) + '</span>'; }).join('') + keep.map(function (x) { return '<span class="pill">' + icon('layers') + esc(x) + '</span>'; }).join('') + goal.map(function (x) { return '<span class="pill">' + icon('compass') + esc(x) + '</span>'; }).join('') + '</div>'
      + '<div class="parts">' + S.PARTS.map(function (p) { return '<div>' + p.label + ' <b class="num">' + r.sc.parts[p.key] + '</b><div class="meter"><i style="width:' + r.sc.parts[p.key] + '%"></i></div></div>'; }).join('') + '</div>'
      + '<div class="rq-t" style="align-items:center"><div class="act3" role="group" aria-label="Decision">' + [['ok', 'check', 'Approve'], ['hold', 'pause', 'Hold'], ['no', 'x', 'Decline']].map(function (a) { return '<button type="button" class="btn sm" data-act="decide" data-id="' + esc(r.id) + '" data-v="' + a[0] + '" aria-pressed="' + (r.st === a[0]) + '">' + icon(a[1]) + a[2] + '</button>'; }).join('') + '</div><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">' + A.statTag(r.st) + (TS.remind ? TS.remind.btn(r, true) : '') + '<button type="button" class="btn sm" data-act="sheet" data-id="' + esc(r.id) + '">' + icon('table') + 'Trip sheet</button>' + (DB.S.solo ? TS.send.offBtn(r) : '') + '</div></div></div>';
  }
  function tabEvents(L) {
    var G = by(L, function (r) { return r.fy + '|' + A.canon(r.ev.id); }).map(function (g) { var v = live(g.l); return { k: g.k, l: g.l, e: g.l[0].ev, pax: sum(v, 'pax'), cost: sum(v, 'total'), sc: avg(g.l) }; }).sort(function (a, b) { return b.pax - a.pax || b.sc - a.sc; });
    return '<div class="list">' + G.map(function (g) {
      var open = !!st.hr.open[g.k];
      return '<article class="pane hev" data-k="he-' + esc(g.k) + '"><button type="button" class="hev-h" data-act="hopen" data-v="' + esc(g.k) + '" aria-expanded="' + open + '"><img src="img/t/' + A.imgOf(g.e) + '.jpg" alt=""' + A.pos(g.e) + '><span><h3>' + esc(g.e.name) + '</h3><span class="where" style="display:block">' + esc(g.e.city) + ', ' + C.fmtRange(g.e.from, g.e.to) + '</span><span class="dch">' + deptPax(g.pax ? live(g.l) : g.l).map(function (d) { return '<span class="pill">' + esc(dn(d.d)) + ' <b class="num">' + d.n + '</b></span>'; }).join('') + repFlag(g.e) + (A.isNew(A.evGet(g.e.id) || g.e) ? '<span class="pill new">' + icon('spark') + 'New event</span>' : '') + (live(g.l).map(TS.news.movedPill).filter(Boolean)[0] || '') + '</span>' + A.rateLine(A.onEvent(g.e), false, 'span') + '</span>'
        + '<span class="v px"><b>' + (g.pax || sum(g.l, 'pax')) + '</b><span>' + (!g.pax ? 'declined' : g.pax === 1 ? 'person' : 'people') + '</span></span><span class="v bg"><b>' + money(g.cost) + '</b><span>budget</span></span><span class="v sc"><b>' + g.sc + '</b><span>score</span></span>' + icon('down', 'chev') + '</button>'
        + (open ? g.l.slice().sort(function (a, b) { return b.sc.total - a.sc.total; }).map(reqCard).join('') : '') + '</article>';
    }).join('') + '</div>';
  }
  function tabDepts(L) {
    var G = by(L, function (r) { return r.dept; }).map(function (g) { var v = live(g.l); return { d: g.k, n: g.l.length, pax: sum(v, 'pax'), ev: uniq(g.l.map(function (r) { return r.ev.name; })), cost: sum(v, 'total'), ok: sum(g.l.filter(function (r) { return r.st === 'ok'; }), 'total'), sc: avg(g.l) }; }).sort(function (a, b) { return b.cost - a.cost; });
    return '<div class="pane tblw" style="padding:8px 12px 12px"><table><thead><tr><th>Department</th><th>Events</th><th class="r">People</th><th class="r">Budget</th><th class="r">Approved</th><th class="r">Score</th></tr></thead><tbody>' + G.map(function (g) { return '<tr><td><b>' + esc(dn(g.d)) + '</b></td><td>' + esc(g.ev.join(', ')) + '</td><td class="r">' + g.pax + '</td><td class="r">' + money(g.cost) + '</td><td class="r">' + money(g.ok) + '</td><td class="r">' + g.sc + '</td></tr>'; }).join('')
      + '<tr class="tt"><td>Total</td><td></td><td class="r">' + sum(G, 'pax') + '</td><td class="r">' + money(sum(G, 'cost')) + '</td><td class="r">' + money(sum(G, 'ok')) + '</td><td></td></tr></tbody></table></div>';
  }
  var SORTS = { ev: function (r) { return r.ev.name; }, dest: function (r) { return r.ev.city; }, date: function (r) { return r.ev.from; }, dept: function (r) { return dn(r.dept); }, pax: function (r) { return -r.pax; }, total: function (r) { return -r.total; }, sc: function (r) { return -r.sc.total; }, st: function (r) { return r.st; } };
  function tabRequests(L) {
    var k = st.hr.sort || 'sc', f = SORTS[k], T = L.slice().sort(function (a, b) { var x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0; });
    var th = function (key, t, r) { return '<th' + (r ? ' class="r"' : '') + (k === key ? ' aria-sort="' + (/pax|total|sc/.test(key) ? 'descending' : 'ascending') + '"' : '') + '><button type="button" data-act="hsort" data-v="' + key + '" style="min-height:32px;' + (k === key ? 'color:var(--ink);text-decoration:underline;text-underline-offset:4px' : '') + '">' + t + '</button></th>'; };
    return '<div class="pane tblw" style="padding:8px 12px 12px"><table><thead><tr>' + th('ev', 'Event') + th('dest', 'Destination') + th('date', 'Dates') + th('dept', 'Department') + th('pax', 'People', 1) + '<th class="r">Each</th>' + th('total', 'Total', 1) + th('sc', 'Score', 1) + th('st', 'Status') + '</tr></thead><tbody>'
      + T.map(function (r) { return '<tr data-k="tr-' + esc(r.id) + '"><td><button type="button" class="lnk" data-act="sheet" data-id="' + esc(r.id) + '" style="text-align:left">' + esc(r.ev.name) + '</button></td><td>' + esc(r.ev.city) + '</td><td style="white-space:nowrap">' + C.fmtRange(r.ev.from, r.ev.to) + '</td><td>' + esc(dn(r.dept)) + '</td><td class="r">' + r.pax + '</td><td class="r">' + money(r.per) + '</td><td class="r">' + money(r.total) + '</td><td class="r"><b>' + r.sc.total + '</b></td><td>' + A.statTag(r.st) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }

  /* ---------- budget charts ---------- */
  function split(L) { return STAGE.map(function (s) { return sum(L.filter(function (r) { return r.st === s[0]; }), 'total'); }); }
  function tipFor(name, parts, tot) { return money(tot) + '|' + name + STAGE.map(function (s, i) { return parts[i] ? '|' + s[1] + ' ' + money(parts[i]) : ''; }).join(''); }
  function legend(L) { var p = split(L); return '<div class="legend">' + STAGE.map(function (s, i) { return p[i] ? '<span><i style="--s:var(--s' + s[2] + ')"></i>' + s[1] + '</span>' : ''; }).join('') + '</div>'; }
  function bars(G, stacked) {
    var mx = Math.max.apply(null, G.map(function (g) { return g.v; }).concat([1]));
    return '<ul class="hb">' + G.map(function (g) { var parts = stacked ? split(g.l) : [0, g.v, 0]; return '<li tabindex="0" data-tip="' + esc(stacked ? tipFor(g.n, parts, g.v) : money(g.v) + '|' + g.n + (g.x ? '|' + g.x : '')) + '" aria-label="' + esc(g.n + ' ' + money(g.v)) + '"><span class="nm">' + esc(g.n) + '</span><span class="trk"><span class="brs" style="width:' + (g.v / mx * 74) + '%">' + STAGE.map(function (s, i) { return parts[i] ? '<i style="flex:' + parts[i] + ';--s:var(--s' + (stacked ? s[2] : 2) + ')"></i>' : ''; }).join('') + '</span><span class="val">' + U.short(g.v) + '</span></span></li>'; }).join('') + '</ul>';
  }
  function viz(id, title, sub, chart, head, table, wide) {
    var t = !!st.hr.tables[id];
    return '<section class="pane viz' + (wide ? ' wide' : '') + '" data-k="vz-' + id + '"><div class="vt"><div><h3>' + title + '</h3><p style="color:var(--ink2);font-size:14px">' + sub + '</p></div><button type="button" class="btn sm plain" data-act="vtable" data-v="' + id + '" aria-pressed="' + t + '">' + icon(t ? 'chart' : 'table') + (t ? 'Chart' : 'Table') + '</button></div>' + (t ? '<div class="tblw"><table><thead><tr>' + head.map(function (h, i) { return '<th' + (i ? ' class="r"' : '') + '>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + table.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (i ? ' class="r"' : '') + '>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : chart) + '</section>';
  }
  function nice(x) { var p = Math.pow(10, Math.floor(Math.log10(x || 1))), n = x / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 8 ? 8 : 10) * p; }
  function tabBudget(L) {
    var V = live(L), tot = sum(V, 'total');
    var depts = by(V, function (r) { return r.dept; }).map(function (g) { return { n: dn(g.k), l: g.l, v: sum(g.l, 'total') }; }).sort(function (a, b) { return b.v - a.v; });
    var dest = by(V, function (r) { return r.ev.city; }).map(function (g) { return { n: g.k, l: g.l, v: sum(g.l, 'total'), x: plural(sum(g.l, 'pax'), 'person', 'people') }; }).sort(function (a, b) { return b.v - a.v; });
    var type = [['Flights', ['flight']], ['Hotels', ['hotel']], ['Event tickets', ['tk']], ['Allowance', ['per']], ['Local transport', ['air', 'loc', 'train']], ['Insurance', ['ins']], ['Price buffer', ['buffer']]].map(function (t) { return { n: t[0], v: sum(V, function (r) { return t[1].reduce(function (s, k) { return s + (+r.amt[k] || 0); }, 0) * r.pax; }) }; }).filter(function (t) { return t.v; }).sort(function (a, b) { return b.v - a.v; });
    type.forEach(function (t) { t.x = Math.round(t.v / tot * 100) + '% of the budget'; });
    var mon = MONTHS.map(function (m) { var l = V.filter(function (r) { return r.mo === m; }); return { m: m, l: l, v: sum(l, 'total'), p: split(l) }; }), top = nice(Math.max.apply(null, mon.map(function (m) { return m.v; })));
    var cols = legend(V) + '<div class="cols"><div class="ax" aria-hidden="true"><span>' + U.short(top) + '</span><span>' + U.short(top / 2) + '</span><span>0</span></div><div class="pl">' + mon.map(function (m) { return '<div class="c"' + (m.v ? ' tabindex="0" data-tip="' + esc(tipFor(C.MON[m.m], m.p, m.v)) + '" aria-label="' + C.MON[m.m] + ' ' + money(m.v) + '"' : '') + '><div class="st" style="height:' + (m.v / top * 100) + '%">' + [2, 1, 0].map(function (i) { return m.p[i] ? '<i style="flex:' + m.p[i] + ';--s:var(--s' + STAGE[i][2] + ')"></i>' : ''; }).join('') + '</div></div>'; }).join('') + '</div><div class="mx" aria-hidden="true">' + MONTHS.map(function (m) { return '<span>' + C.MON[m].charAt(0) + '<span class="mfull">' + C.MON[m].slice(1) + '</span></span>'; }).join('') + '</div></div>';
    var pct = function (g) { return [g.n, money(g.v), Math.round(g.v / tot * 100) + '%']; };
    var peak = mon.slice().sort(function (a, b) { return b.v - a.v; })[0];
    return '<div class="charts">' + viz('mon', ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][peak.m] + ' is the heaviest month', 'Budget by the month of travel', cols, ['Month', 'Approved', 'With HR', 'On hold', 'Total'], mon.filter(function (m) { return m.v; }).map(function (m) { return [C.MON[m.m]].concat(m.p.map(money), money(m.v)); }), true)
      + viz('dep', 'Budget by department', 'Declined requests are left out', legend(V) + bars(depts, true), ['Department', 'Budget', 'Share'], depts.map(pct))
      + viz('type', type[0].n + ' take ' + Math.round(type[0].v / tot * 100) + '% of the budget', 'Budget by type of cost', bars(type), ['Cost', 'Budget', 'Share'], type.map(pct))
      + viz('dest', 'Budget by destination', 'All costs for each city', bars(dest), ['City', 'Budget', 'Share'], dest.map(pct), true) + '</div>';
  }

  /* ---------- scoring ---------- */
  function tabScore(L) {
    var w = weights(), t = S.PARTS.reduce(function (s, p) { return s + (+w[p.key] || 0); }, 0) || 1, T = L.slice().sort(function (a, b) { return b.sc.total - a.sc.total; });
    return '<div class="charts"><section class="pane wts" data-k="wts"><h3 style="margin-bottom:8px">How much each part counts</h3>' + S.PARTS.map(function (p) {
      return '<div class="wt"><span><b id="w-' + p.key + '">' + p.label + '</b><small>' + esc(p.what) + '</small></span><input class="bead" type="range" min="0" max="50" step="5" value="' + w[p.key] + '" data-in="weight" data-key="' + p.key + '" aria-labelledby="w-' + p.key + '" style="--p:' + (w[p.key] / 50 * 100) + '%"><output>' + Math.round(w[p.key] / t * 100) + '%</output></div>';
    }).join('') + '<div class="dlg-f" style="margin-top:14px">' + (st.w ? '<button type="button" class="btn" data-act="wreset">Undo</button><button type="button" class="btn solid" data-act="wsave">Save weights</button>' : '<span style="color:var(--ink2);font-size:14px">Move a slider to see the order change.</span>') + '</div></section>'
      + '<section class="pane" style="padding:20px 22px" data-k="rank"><h3 style="margin-bottom:12px">Order by score</h3><ol class="roles">' + T.map(function (r, i) { return '<li style="padding-inline:0" data-k="rk-' + esc(r.id) + '"><span><b>' + (i + 1) + '. ' + esc(r.ev.name) + '</b><br><span style="color:var(--ink2);font-size:14px;font-weight:450">' + esc(dn(r.dept)) + ', ' + plural(r.pax, 'person', 'people') + ', ' + money(r.total) + '</span></span>' + scoreTag(r.sc.total) + '</li>'; }).join('') + '</ol></section></div>';
  }

  /* ---------- Temp: sent without typing the access key. Not in any total until HR takes a trip in ---------- */
  function tempBox() {
    var L = DB.S.temp, all = st.hr.temps, cut = all ? L : L.slice(0, 5); if (!L.length) return '';
    return '<section class="pane tmpb" data-k="tmpb"><div class="tmph"><h2>' + icon('key') + plural(L.length, 'Temp trip') + '</h2><p>Sent without typing the access key, so not in the budget. Accept the ones you trust. After 14 days a Temp trip is removed.</p></div><ul>' + cut.map(function (t) {
      var r = t.r, a = ' data-id="' + esc(r.id) + '" data-from="' + esc(t.from) + '"', nm = esc(r.ev.name), d = A.dept(r.dept);
      return '<li class="tmpr" data-k="tm-' + esc(t.from + r.id) + '"><img src="img/t/' + A.imgOf(r.ev) + '.jpg" alt=""' + A.pos(r.ev) + '><div class="tmpw"><h3>' + nm + '</h3><p>' + esc(d ? d.name : r.dept) + ', ' + plural(r.pax, 'person', 'people') + ', ' + C.fmtRange(r.ev.from, r.ev.to) + '</p><div class="marks"><span class="pill">' + (t.from ? icon('alert') + 'Nobody typed a key' : icon('check') + 'On a device with ' + esc(d ? d.name : r.dept) + '\u2019s key') + '</span><span class="pill">' + icon('clock') + (t.left > 1 ? t.left + ' days left' : 'Last day') + '</span>' + (t.dup ? '<span class="pill rep">' + icon('alert') + esc(d ? d.name : r.dept) + ' sent this trip already</span>' : '') + '</div></div>'
        + '<b class="num">' + money(r.total) + '</b><div class="acts"><button type="button" class="btn sm" data-act="sheet"' + a + '>' + icon('table') + 'Trip sheet</button><button type="button" class="btn sm solid" data-act="taccept"' + a + '>' + (t.dup ? 'Compare' : 'Accept') + '</button><button type="button" class="rnd" data-act="trefuse"' + a + ' aria-label="Remove ' + nm + '" title="Remove">' + icon('x') + '</button></div></li>';
    }).join('') + '</ul>' + (cut.length < L.length ? '<button type="button" class="btn sm" data-act="tmore">' + icon('down') + 'Show ' + (L.length - cut.length) + ' more</button>' : '') + '</section>';
  }
  function tempOf(b) { return DB.S.temp.filter(function (t) { return t.r.id === b.dataset.id && t.from === b.dataset.from; })[0]; }

  /* ---------- the desk ---------- */
  function vHr() {
    var open = '<div class="amb" data-k="amb" style="background-image:url(' + TS.blur['singapore-dusk'] + ')"></div><main id="main" class="wrap" data-k="hr">';
    if (!DB.S.ready && !DB.requests().length) return open + '<div class="head"><h1 tabindex="-1">HR desk</h1></div><p class="scan"><span class="spin"></span>Loading requests</p></main>';
    if (!DB.S.admin && DB.S.cloud) return open + TS.cloud.closed('The HR desk opens with the HR key', 'What you sent is under ' + A.my(1) + ' requests.') + '</main>';
    if (!DB.S.admin) return open + '<section class="pane empty" style="margin-top:60px"><h1 tabindex="-1">The HR desk is for HR</h1><p>Your own requests are under My requests.</p><a class="btn solid" href="#requests">' + A.my(1) + ' requests</a></section></main>';
    var L = rows(), V = live(L), pax = sum(V, 'pax'), tot = sum(V, 'total'), ev = uniq(V.map(function (r) { return r.ev.id; })).length, smp = DB.samples().length, tab = st.hr.tab;
    if (DB.S.solo && !rowsAll().length) return open + '<div class="head"><div><h1 tabindex="-1">HR desk</h1></div></div>' + TS.send.notes() + TS.send.zone() + A.foot() + '</main>';
    var T = [['events', 'Events'], ['depts', 'Departments'], ['reqs', 'All requests'], ['budget', 'Budget'], ['score', 'Scoring']];
    return open + '<div class="head two"><div><h1 tabindex="-1">' + (V.length ? plural(pax, 'person wants', 'people want') + ' to go to ' + plural(ev, 'event') : 'No requests in this view') + '</h1></div><div class="act3">' + (DB.S.solo && rowsAll().length ? TS.send.addBtn(true) : '') + '<button type="button" class="btn" data-act="xlsx"' + (L.length && !st.hr.saving ? '' : ' disabled') + '>' + (st.hr.saving ? '<span class="spin"></span>Preparing' : icon('download') + 'Download Excel') + '</button>' + (!DB.S.hosted ? '' : '<button type="button" class="btn solid" data-act="gsheet"' + (L.length && !st.hr.busy ? '' : ' disabled') + '>' + (st.hr.busy ? '<span class="spin"></span>Creating' : icon('table') + 'Google Sheet') + '</button>') + '</div></div>' + (DB.S.solo ? TS.send.notes() : '')
      + (st.hr.link ? '<p class="note" role="status" style="margin:0 0 14px">' + icon('check') + '<span>Your sheet is ready. <a class="lnk" href="' + esc(st.hr.link) + '" target="_blank" rel="noopener">Open it in Google Sheets' + icon('out') + '</a></span></p>' : '')
      + (smp ? '<p class="note" style="margin:0 0 14px;align-items:center">' + icon('info') + '<span style="flex:1">These include sample requests, so you can see how the desk works.</span><button type="button" class="btn sm" data-act="askclear">Clear samples</button></p>' : '')
      + '<div class="pane kpis"><div><span>Budget needed</span><b class="num">' + money(tot) + '</b></div><div><span>Approved so far</span><b class="num">' + money(sum(L.filter(function (r) { return r.st === 'ok'; }), 'total')) + '</b></div><div><span>Requests to review</span><b class="num">' + L.filter(function (r) { return r.st === 'new'; }).length + '</b></div><div><span>Average score</span><b class="num">' + (avg(V) || 'None') + '</b></div></div>'
      + tempBox() + filters() + '<div class="tabs"><div class="seg" role="tablist" aria-label="Views" style="overflow-x:auto;max-width:100%">' + T.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (tab === t[0]) + '" data-act="htab" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' + (Object.keys(st.hr.f).some(function (k) { return k !== 'fy' && st.hr.f[k] !== ''; }) ? '<button type="button" class="btn sm" data-act="hclear">' + icon('x') + 'Clear filters</button>' : '') + '</div>'
      + (L.length && (tab !== 'budget' || V.length) ? { events: tabEvents, depts: tabDepts, reqs: tabRequests, budget: tabBudget, score: tabScore }[tab](L) : '<section class="pane empty"><h2>Nothing here yet</h2><p>' + (rowsAll().length ? 'Try clearing a filter.' : 'Requests appear here as soon as a department submits one.') + '</p></section>') + A.foot() + '</main>';
  }

  /* two versions of one trip next to each other, or "are you sure" before one is removed */
  function tempDlg(m) {
    var t = tempOf({ dataset: m }), o = m.old, a = ' data-id="' + esc(m.id) + '" data-from="' + esc(m.from) + '"', nm = t && dn(t.r.dept); if (!t) return '';
    if (m.no) return A.dlgHead('Remove ' + esc(t.r.ev.name) + '?', 'It leaves the desk. ' + (t.from ? 'Whoever sent it sees that HR did not take it.' : esc(nm) + ' no longer sees it under Our requests.')) + '<div class="dlg-f"><button type="button" class="btn" data-act="close">Keep it</button><button type="button" class="btn solid" data-act="tgone"' + a + '>Remove</button></div>';
    var col = function (h, r) { return '<div><h3>' + h + '</h3><b class="num">' + money(r.total) + '</b><p>' + plural(r.pax, 'person', 'people') + ': ' + esc(A.roleText(r.roles)) + '</p><blockquote>' + esc(r.why) + '</blockquote></div>'; };
    return A.dlgHead(esc(t.r.ev.name) + ', twice', esc(nm) + ' sent this trip already. The Temp one came from a device without its key.') + '<div class="twice">' + (o ? col('From ' + esc(nm), o) : '') + col('Temp', t.r) + '</div><div class="dlg-f"><button type="button" class="btn" data-act="tswap"' + a + '>Use the Temp one</button><button type="button" class="btn solid" data-act="tgone"' + a + '>Keep the first</button></div>';
  }

  /* ---------- setup ---------- */
  var RATE = [['changi', 'Home to Changi, both ways', 'S$'], ['insNear', 'Insurance, Asia', 'S$ a trip'], ['insLong', 'Insurance, long flights', 'S$ a trip'], ['ticket', 'Stand-in ticket price', 'S$'], ['lead', 'Book this early', 'months before'], ['late', 'Extra for late flights', '%'], ['afterEarly', 'Extra after early bird', '%'], ['driftFlight', 'Flights rise', '% a month'], ['driftHotel', 'Hotels rise', '% a month'], ['driftOther', 'Other costs rise', '% a month'], ['hour', 'Value of a work hour', 'S$'], ['margin', 'Margin on a job', '%']];
  function setup() { if (!st.setup || (!st.dirty && st.setupOf !== cfg())) { st.setup = DB.clone(cfg()); st.setupOf = cfg(); } return st.setup; } // fresh unless someone is mid-edit
  function field(label, path, v, type, extra) { return '<label class="fld">' + esc(label) + '<input class="in" id="se-' + esc(path.replace(/[^\w-]/g, '_')) + '" data-in="set" data-path="' + esc(path) + '" type="' + (type || 'number') + '"' + (type ? '' : ' step="any" min="0" inputmode="decimal"') + ' value="' + esc(v) + '"' + (extra || '') + '></label>'; }
  function vSetup() {
    var open = '<div class="amb" data-k="amb" style="background-image:url(' + TS.blur['singapore-dusk'] + ')"></div><main id="main" class="wrap" data-k="setup">';
    if (!DB.S.admin && DB.S.cloud) return open + TS.cloud.closed('Setup opens with the HR key', 'It holds the departments, goals and rates, and the access keys.') + '</main>';
    if (!DB.S.admin) return open + '<section class="pane empty" style="margin-top:60px"><h1 tabindex="-1">Setup is for HR</h1><a class="btn solid" href="#search">Back to search</a></section></main>';
    var c = setup();
    return open + '<div class="head"><div><h1 tabindex="-1">Setup</h1><p>' + (DB.S.cloud ? 'The access keys, and the departments, goals and rates behind the app.' : 'Teams, rates and goals behind the app. Roles only: no names, contacts or staff numbers.') + '</p></div></div><div class="setup">' + (DB.S.cloud ? TS.cloud.keys() : DB.S.solo && TS.solo ? TS.solo.share() : '')
      + '<section class="blk"><h2>Departments</h2>' + c.depts.map(function (d, i) {
        var o = !!st.sOpen['d' + i]; return '<div class="pane dset" data-k="ds-' + i + '"><button type="button" class="dset-h" data-act="sopen" data-v="d' + i + '" aria-expanded="' + o + '">' + icon(d.icon || 'people') + '<span><b>' + esc(d.name || 'New department') + '</b><small>' + esc(d.duty) + '</small></span>' + icon('down', 'chev') + '</button>'
          + (o ? '<div class="dset-b"><div class="form">' + field('Short name', 'depts.' + i + '.name', d.name, 'text', ' maxlength="24"') + field('Full name', 'depts.' + i + '.full', d.full, 'text', ' maxlength="70"') + '<div class="full">' + field('What they do', 'depts.' + i + '.duty', d.duty, 'text', ' maxlength="120"') + '</div></div><label class="fld">Kinds of people, one per line<textarea class="in" id="se-roles-' + i + '" data-in="set" data-path="depts.' + i + '.roles" style="min-height:130px">' + esc(d.roles.join('\n')) + '</textarea></label><div role="group" aria-label="Topics"><p class="fld" style="margin-bottom:10px">Topics they care about</p><div class="chips">' + Object.keys(D.TOPICS).map(function (t) { return '<button type="button" class="chip" aria-pressed="' + has(d.topics, t) + '" data-act="stopic" data-i="' + i + '" data-v="' + t + '">' + esc(D.TOPICS[t]) + '</button>'; }).join('') + '</div></div><div><button type="button" class="btn sm" data-act="sdel" data-i="' + i + '">' + icon('trash') + 'Remove department</button></div></div>' : '') + '</div>';
      }).join('') + '<p style="margin-top:12px"><button type="button" class="btn" data-act="sadd">' + icon('plus') + 'Add a department</button></p></section>'
      + '<section class="blk"><h2>This year\u2019s priority topics</h2><p class="sub">Used for the strategic planning score.</p><div class="chips">' + Object.keys(D.TOPICS).map(function (t) { return '<button type="button" class="chip" aria-pressed="' + has(c.priority, t) + '" data-act="sprio" data-v="' + t + '">' + esc(D.TOPICS[t]) + '</button>'; }).join('') + '</div></section>'
      + '<section class="blk"><h2>Company goals</h2><p class="sub">Used for the goals alignment score. These are drafts, so please check them.</p><div class="pane rates">' + c.goals.map(function (g, i) { return field('Goal ' + (i + 1), 'goals.' + i + '.label', g.label, 'text', ' maxlength="50"'); }).join('') + '</div></section>'
      + '<section class="blk"><h2>Rates</h2><p class="sub">Allowances marked draft below are estimates. Please confirm them.</p><div class="pane rates">' + RATE.map(function (r) { return field(r[1] + ', ' + r[2], 'rates.' + r[0], c.rates[r[0]]); }).join('') + '</div></section>'
      + '<section class="blk"><h2>Allowance a day, S$</h2><div class="pane rates">' + Object.keys(D.COUNTRY).filter(function (k) { return !D.COUNTRY[k].home; }).map(function (k) { return field((k === 'Other' ? 'Anywhere else' : k) + (D.COUNTRY[k].draft && c.per[k] == null ? ', draft' : ''), 'per.' + k, c.per[k] != null ? c.per[k] : D.COUNTRY[k].per); }).join('') + '</div></section>'
      + '<section class="blk"><h2>Exchange rates, S$ for one unit</h2><div class="pane rates">' + Object.keys(c.fx).filter(function (k) { return k !== 'SGD'; }).map(function (k) { return field(k, 'fx.' + k, c.fx[k]); }).join('') + '</div></section>' + (DB.S.cloud ? TS.cloud.setupFile() : '') + '</div>'
      + '<div class="glass savebar" data-k="save"><span>' + (st.setup && st.dirty ? 'You have unsaved changes' : DB.S.solo ? 'Saved on this device' : 'Everything is saved') + '</span><span class="act3"><button type="button" class="btn" data-act="askreset">Reset to defaults</button><button type="button" class="btn solid" data-act="ssave"' + (st.dirty ? '' : ' disabled') + '>Save</button></span></div>' + A.foot() + '</main>';
  }

  /* ---------- actions ---------- */
  function fileName() { var f = st.hr.f; return TS.setup.named((!DB.S.hosted && f.dept ? dn(f.dept) + ' ' : '') + 'travel requests') + ' ' + (f.fy ? C.fyLabel(+f.fy).replace('/', '-') : 'all years') + '.xlsx'; } // a download for one department says so
  var NOLIB = 'The spreadsheet builder did not load. Your network may block it. Reload and try again.';
  /* the file carries its rows as data too, so it can be added to another HR desk, or sent back to a team with the answers */
  async function workbook() { var L = rows(); return TS.xlsx.build(L, scoring(), { today: A.TODAY, fy: st.hr.f.fy ? C.fyLabel(+st.hr.f.fy) : 'All years', fb: DB.feedback(), data: DB.S.solo ? DB.deskPart(L.map(function (r) { return r.id; })) : null }); }
  function b64(u8) { var s = '', i; for (i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); }
  function sheetUrl(x) {
    var t = ''; try { t = JSON.stringify(x) || ''; } catch (e) { return ''; }
    var m = /https:\/\/docs\.google\.com\/spreadsheets\/[^"'\\\s]+/.exec(t); if (m) return U.safeUrl(m[0]);
    m = /\\?"id\\?"\s*:\s*\\?"([\w-]{20,})\\?"/.exec(t); return m ? 'https://docs.google.com/spreadsheets/d/' + m[1] + '/edit' : '';
  }
  var acts = {
    htab: function (t) { st.hr.tab = t.dataset.v; A.paint(); }, hopen: function (t) { st.hr.open[t.dataset.v] = !st.hr.open[t.dataset.v]; A.paint(); }, hsort: function (t) { st.hr.sort = t.dataset.v; A.paint(); },
    hclear: function () { var y = st.hr.f.fy; st.hr.f = { fy: y, dest: '', ev: '', dept: '', month: '', status: '' }; A.paint(); }, vtable: function (t) { st.hr.tables[t.dataset.v] = !st.hr.tables[t.dataset.v]; A.paint(); },
    decide: async function (t) { var r = rowsAll().filter(function (x) { return x.id === t.dataset.id; })[0], v = t.dataset.v; if (!r) return; try { await DB.decide(r.id, r.st === v ? 'new' : v); U.toast(r.st === v ? 'Back to waiting' : { ok: DB.S.solo ? 'Approved' : 'Approved. ' + dn(r.dept) + ' can add it to their calendar now', hold: 'Put on hold', no: 'Declined' }[v]); } catch (e) { U.toast('That did not save. Try again.'); } A.paint(); },
    tmore: function () { st.hr.temps = true; A.paint(); },
    /* a trip the department sent itself is never replaced without asking */
    taccept: async function (b) {
      var t = tempOf(b), d; if (!t) return; if (t.dup) { d = rowsAll().filter(function (r) { return r.id === t.r.id; })[0]; st.modal = { t: 'temp', id: t.r.id, from: t.from, old: d }; A.paint(); return; }
      try { await DB.accept(t); U.toast(t.r.ev.name + ' is a real request now, ready to approve'); } catch (e) { U.toast('That did not save. Try again.'); } A.paint();
    },
    tswap: async function (b) { var t = tempOf(b); st.modal = null; A.paint(); if (!t) return; try { await DB.accept(t, true); U.toast('The new one counts now'); } catch (e) { U.toast('That did not save. Try again.'); } A.paint(); },
    trefuse: function (b) { var t = tempOf(b); if (!t) return; st.modal = { t: 'temp', id: t.r.id, from: t.from, no: true }; A.paint(); },
    tgone: async function (b) { var t = tempOf(b); st.modal = null; A.paint(); if (!t) return; try { await DB.refuse(t); U.toast('Removed'); } catch (e) { U.toast('That did not work. Try again.'); } A.paint(); },
    wreset: function () { st.w = null; A.paint(); }, wsave: async function () { var c = DB.clone(cfg()); c.weights = st.w; try { await DB.saveConfig(c); st.w = null; U.toast('Weights saved'); } catch (e) { U.toast('That did not save. Try again.'); } A.paint(); },
    askclear: function () { st.modal = { t: 'confirm', title: 'Clear the sample requests?', text: 'Real requests stay. This cannot be undone.', act: 'clear', yes: 'Clear samples' }; A.paint(); },
    clear: async function () { st.modal = null; A.paint(); try { await DB.clearSamples(); U.toast('Samples cleared'); } catch (e) { U.toast('That did not work. Try again.'); } A.paint(); },
    xlsx: async function () {
      st.hr.saving = true; A.paint();
      try { var u8 = await workbook(), dl = await DB.use('downloads'); if (!DB.S.hosted) { TS.send.save(u8, TS.send.safeName(fileName())); U.toast('Saved to your downloads'); } else if (dl) { await dl.save({ filename: fileName(), data: new Blob([u8]) }); U.toast('Saved'); } else U.toast('Downloads work when this page is open in Claude'); }
      catch (e) { if (!e || e.code !== 'declined') { if (root.console) console.error(e); U.toast(e && e.code === 'lib' ? NOLIB : 'The file could not be saved. Try again.'); } }
      st.hr.saving = false; A.paint();
    },
    gsheet: async function () {
      st.hr.busy = true; st.hr.link = ''; A.paint();
      try {
        var mcp = await DB.use('mcp'); if (!mcp) throw { code: 'none' };
        var u8 = await workbook(), r = await mcp.callTool('Google Drive', 'create_file', { title: fileName().replace('.xlsx', ''), base64Content: b64(u8), contentMimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        st.hr.link = sheetUrl(r); U.toast(st.hr.link ? 'Google Sheet created' : 'Created. Look in your Google Drive');
      } catch (e) { U.toast(e && e.code === 'lib' ? NOLIB : e && /server_not_connected|none|not_connected/.test(e.code || '') ? 'Connect Google Drive to Claude first, or use Download Excel' : 'Google Drive did not accept it. Use Download Excel instead'); }
      st.hr.busy = false; A.paint();
    },
    sopen: function (t) { st.sOpen[t.dataset.v] = !st.sOpen[t.dataset.v]; A.paint(); }, stopic: function (t) { var d = setup().depts[+t.dataset.i]; d.topics = A.flip(d.topics, t.dataset.v); st.dirty = true; A.paint(); }, sprio: function (t) { setup().priority = A.flip(setup().priority, t.dataset.v); st.dirty = true; A.paint(); },
    sadd: function () { var c = setup(); c.depts.push({ id: 'd' + Date.now().toString(36), name: 'New department', full: 'New department', icon: 'people', duty: '', roles: ['Manager', 'Executive'], topics: [] }); st.sOpen['d' + (c.depts.length - 1)] = true; st.dirty = true; A.paint(); },
    sdel: function (t) { setup().depts.splice(+t.dataset.i, 1); st.sOpen = {}; st.dirty = true; A.paint(); },
    ssave: async function () { try { await DB.saveConfig(setup()); st.setup = null; st.dirty = false; U.toast('Saved'); } catch (e) { U.toast('That did not save. Try again.'); } A.paint(); },
    askreset: function () { st.modal = { t: 'confirm', title: 'Reset every setting?', text: DB.S.cloud ? 'Departments, rates, goals and weights go back to the setup file. Keys and requests stay.' : 'Departments, rates, goals and weights go back to the starting values.', act: 'reset', yes: 'Reset' }; A.paint(); },
    reset: async function () { st.modal = null; try { await DB.resetConfig(); st.setup = null; st.dirty = false; st.w = null; U.toast('Reset'); } catch (e) { U.toast('That did not work. Try again.'); } A.paint(); }
  };
  for (var k in acts) A.acts[k] = acts[k];
  A.ins.hrf = function (t) { st.hr.f[t.dataset.key] = t.value; };
  A.ins.weight = function (t) { st.w = DB.clone(weights()); st.w[t.dataset.key] = +t.value; };
  A.ins.set = function (t) {
    var p = t.dataset.path.split('.'), o = setup(), i; for (i = 0; i < p.length - 1; i++) o = o[p[i]]; var last = p[p.length - 1];
    if (last === 'roles') o.roles = t.value.split('\n').map(function (x) { return x.trim().slice(0, 40); }).filter(Boolean).slice(0, 12);
    else if (t.type === 'number') { var v = parseFloat(t.value); if (!isFinite(v) || v < 0) return; o[last] = v; } else o[last] = t.value;
    st.dirty = true;
  };
  TS.hr = { view: function (r) { return r === 'hr' ? vHr() : vSetup(); }, tempDlg: tempDlg, rows: rows, rowsAll: rowsAll };
})(window);
