/* Travel Scanner: my travel list. One list for each team and year: put trips in order, add, remove, say who goes and why, send.
   The list is kept in each person's own space (store.js), so other teams cannot open it. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, S = TS.score, U = TS.ui, DB = TS.store, A = TS.app, L0 = TS.tl, st = TS.st, X = A.acts, doc = document;
  var esc = U.esc, icon = U.icon, money = U.money, plural = U.plural, has = A.has;

  /* everything the page needs to know about each trip, worked out once a draw */
  function rows(fy) {
    var dep = A.dept();
    return A.entries(fy).map(function (x) {
      var r = x.r[x.r.length - 1], e = A.evAt(fy, x.id) || (r && r.ev) || x.e; if (!A.okEv(e)) return null;
      if (r) { var live = x.r.filter(function (q) { return DB.status(q) !== 'no'; }), k = live.length ? live : [r], sum = function (f) { return k.reduce(function (s, q) { return s + (+q[f] || 0); }, 0); }; return { id: x.id, e: e, r: r, s: DB.status(r), pax: sum('pax'), total: sum('total'), who: A.roleText(r.roles), out: r.out || e.from, back: r.back || e.to, off: !live.length, over: e.to < A.TODAY, ch: (DB.draft(A.dkey(e)) || {}).ch }; }
      var d = A.draftOf(e), p = A.planOf(e, d), lack = A.lacks(d, dep, p).s;
      return { id: x.id, e: e, s: e.to < A.TODAY ? 'over' : lack ? 'need' : 'ready', lack: lack, pax: p.pax, total: p.total, who: A.roleText(A.rolesOf(d, dep)), out: p.dates.out || e.from, back: p.dates.back || e.to, home: p.home, over: e.to < A.TODAY, d: d, p: p };
    }).filter(Boolean);
  }
  /* trips opened and worked on, but not on the list */
  function started(fy) {
    var pre = st.dept + '~' + fy + '.'; return Object.keys(DB.S.drafts).filter(function (k) { var d = DB.draft(k); return d && !d.off && !d.req && k.indexOf(pre) === 0; }).map(function (k) { return A.evAt(fy, k.slice(pre.length)); }).filter(function (e) { return e && !A.onList(e); });
  }
  function save(part) { DB.saveList(st.dept, st.fy, part).catch(function () { U.toast('That did not save. Try again.'); A.paint(); }); }

  /* ---------- the page ---------- */
  function stage(x) {
    if (x.r) return A.reqTag(x.r) + (x.ch ? '<span class="pill">' + icon('pen') + 'Changes not sent</span>' : '');
    return x.s === 'over' ? '<span class="pill">' + icon('clock') + 'Dates have passed</span>' : x.s === 'need' ? '<span class="pill need">' + icon('pen') + x.lack + '</span>' : '<span class="pill on">' + icon('check') + 'Ready to send</span>';
  }
  function card(x, n, L, cl) {
    var e = x.e, nm = esc(e.name), img = A.imgOf(e), clash = (cl[x.id] || []).map(function (id) { return L.filter(function (y) { return y.id === id; })[0].e.name; });
    return '<li class="pane ev tc' + (x.off ? ' dim' : '') + '" data-k="li-' + esc(x.id) + '" data-li="' + esc(x.id) + '" data-from="' + e.from + '"><div class="mv"><button type="button" class="mvb" data-act="lup" data-id="' + esc(x.id) + '" aria-label="Move ' + nm + ' up"' + (n ? '' : ' disabled') + '>' + icon('up') + '</button>'
      + '<button type="button" class="no" data-grip data-id="' + esc(x.id) + '" aria-label="' + nm + ', place ' + (n + 1) + ' of ' + L.length + '. Drag it, or press the up and down arrow keys."><b>' + (n + 1) + '</b>' + icon('grip') + '</button><button type="button" class="mvb" data-act="ldown" data-id="' + esc(x.id) + '" aria-label="Move ' + nm + ' down"' + (n < L.length - 1 ? '' : ' disabled') + '>' + icon('down') + '</button></div>'
      + '<div class="ph"><img src="img/t/' + img + '.jpg" alt="" loading="lazy" draggable="false"' + A.pos(e) + '></div><div class="bd2"><h3><a class="hit" href="#trip-' + esc(x.id) + '" data-act="ltrip" data-id="' + esc(x.id) + '">' + nm + '</a></h3><p class="where">' + esc(e.city) + ', ' + C.fmtRange(e.from, e.to) + '</p>' + (x.who ? '<p class="ln">' + esc(x.who.charAt(0).toUpperCase() + x.who.slice(1)) + '</p>' : '') + A.rateLine(A.onEvent(e))
      + '<div class="marks">' + stage(x) + (x.r && TS.remind ? TS.remind.btn(x.r) : '') + (x.over || x.home ? '' : '<span class="pill">' + icon('plane') + 'Away ' + C.fmtRange(x.out, x.back) + '</span>') + (clash.length ? '<span class="pill clash">' + icon('alert') + 'Same days as ' + esc(U.listing(clash)) + '</span>' : '') + (x.r ? TS.news.movedPill(x.r) : TS.news.pill(e) + A.repPill(A.pastOf(e))) + '</div></div>'
      + '<div class="end"><b class="num">' + money(x.total) + '</b><span>' + plural(x.pax, 'person', 'people') + '</span><div class="acts">' + (x.r ? '<button type="button" class="btn sm" data-act="sheet" data-id="' + esc(x.r.id) + '">' + icon('table') + 'Trip sheet</button>' : x.over ? '' : '<button type="button" class="btn sm" data-act="why" data-id="' + esc(x.id) + '">' + icon('pen') + (x.s === 'need' ? 'Add a reason' : 'Edit reason') + '</button>')
      + '<button type="button" class="rnd" data-act="lrem" data-id="' + esc(x.id) + '" aria-label="Remove ' + nm + '" title="Remove">' + icon('x') + '</button></div></div></li>';
  }
  /* the year at a glance: each trip's number, in its month */
  function months(L) {
    return '<div class="mrib" role="group" aria-label="Trips by month">' + [3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2].map(function (m) {
      var here = L.map(function (x, n) { return { x: x, n: n + 1 }; }).filter(function (a) { return C.pd(a.x.e.from).getMonth() === m; });
      return '<div class="mcol' + (here.length ? '' : ' none') + '"><span>' + C.MON[m].charAt(0) + '<span class="mfull">' + C.MON[m].slice(1) + '</span></span><span class="ds">' + here.map(function (a) { return '<button type="button" class="nd k' + D.CATS[a.x.e.cat].n + '" data-act="tocard" data-id="' + esc(a.x.id) + '" aria-label="' + a.n + ', ' + esc(a.x.e.name) + ', ' + C.fmtRange(a.x.e.from, a.x.e.to) + '" data-tip="' + esc(a.x.e.name) + '|' + C.fmtRange(a.x.e.from, a.x.e.to) + '">' + a.n + '</button>'; }).join('') + '</span></div>';
    }).join('') + '</div>';
  }
  function matches() {
    var q = (st.lq || '').trim().toLowerCase().split(/\s+/).filter(Boolean); if (!q.length) return [];
    return A.evs(st.fy).map(function (e) { var n = e.name.toLowerCase(), t = (e.name + ' ' + e.city + ' ' + (C.geo(e).country || '') + ' ' + D.CATS[e.cat].label + ' ' + e.topics.map(function (k) { return D.TOPICS[k]; }).join(' ')).toLowerCase(); return { e: e, ok: q.every(function (w) { return t.indexOf(w) >= 0; }), s: n.indexOf(q[0]) === 0 ? 0 : n.indexOf(q[0]) > 0 ? 1 : 2 }; })
      .filter(function (x) { return x.ok; }).sort(function (a, b) { return a.s - b.s || (a.e.from < b.e.from ? -1 : 1); }).slice(0, 6).map(function (x) { return x.e; });
  }
  function finder() {
    var q = (st.lq || '').trim(), M = matches();
    return '<div class="lfw" data-k="lfw"><label class="lfb">' + icon('search') + '<span class="vh">Add an event by name, city or topic</span><input class="in" id="ladd" data-in="lq" data-enter="lenter" autocomplete="off" maxlength="60" placeholder="Add an event by name, city or topic" value="' + esc(st.lq || '') + '"></label>'
      + (q && !st.lshut ? '<div class="lfind pane" data-k="lfind">' + M.map(function (e) { var on = A.onList(e); return '<button type="button" class="lfi" data-k="lf-' + esc(e.id) + '" data-act="ladd" data-id="' + esc(e.id) + '"' + (on ? ' disabled' : '') + '><img src="img/t/' + A.imgOf(e) + '.jpg" alt=""><span><b>' + esc(e.name) + '</b><small>' + esc(e.city) + ', ' + C.fmtRange(e.from, e.to) + '</small>' + A.rateLine(A.onEvent(e), false, 'span') + '</span><em>' + icon(on ? 'check' : 'plus') + (on ? 'On ' + A.my() + ' list' : 'Add') + '</em></button>'; }).join('')
        + (M.length ? '' : '<div class="lfn"><span>No event by that name in ' + C.fyLabel(st.fy) + '.</span><button type="button" class="btn sm" data-act="special">' + icon('plus') + 'Special request</button></div>') + '</div>' : '') + '</div>';
  }
  function view() {
    var d = A.dept(), sky = '<div class="amb" data-k="amb" style="background-image:url(' + TS.blur['sky'] + ')"></div>';
    if (!DB.S.known) return sky + '<main id="main" class="wrap" data-k="list"><p class="scan" style="padding-top:60px"><span class="spin"></span>Opening your space</p></main>';
    if (!d) return sky + '<main id="main" class="wrap" data-k="list"><div class="head two"><div><h1 tabindex="-1">' + A.my(1) + ' travel list</h1></div><div></div></div><div class="glass finder">' + A.teamGrid() + '</div>' + A.foot() + '</main>';
    var L = rows(st.fy), on = L.filter(function (x) { return !x.off && !x.over; }), ready = L.filter(function (x) { return x.s === 'ready'; }), need = L.filter(function (x) { return x.s === 'need'; }), sent = L.filter(function (x) { return x.r && !x.off; }), tmp = sent.filter(function (x) { return A.waits(x.r); }), told = DB.S.solo ? sent.filter(function (x) { return DB.inFile(x.r); }) : sent.filter(function (x) { return !A.waits(x.r); }), cl = L0.clashes(L), more = started(st.fy);
    var sum = function (k) { return on.reduce(function (s, x) { return s + x[k]; }, 0); }, mine = DB.S.mode === 'db' && DB.S.canWrite;
    return sky + '<main id="main" class="wrap" data-k="list"><div class="head"><div><h1 tabindex="-1">' + (L.length ? plural(L.length, 'trip') : 'No trips yet') + ' for ' + esc(d.name) + '</h1><p>' + (DB.S.guest ? 'Kept on this device only. With an access key you share one list with ' + esc(d.name) + '.' : DB.S.cloud ? 'Everyone with ' + esc(d.name) + '\u2019s key shares this list. HR sees a trip when you send it.' : mine ? 'Only you can see this list. HR sees a trip when you send it.' : 'Kept on this device only. HR sees a trip when you send them the file.') + '</p></div>' + A.year('list') + '</div>'
      + (L.length ? '<section class="glass plan" data-k="plan" aria-label="Summary"><div class="pl1"><div><b class="big num">' + money(sum('total')) + '</b><span>' + plural(on.length, 'trip') + ', ' + plural(sum('pax'), 'person', 'people') + (told.length ? ', ' + told.length + (DB.S.solo ? ' in your file to HR' : ' sent to HR') : '') + (tmp.length ? ', ' + tmp.length + ' as Temp' : '') + '</span></div><div class="pla"><button type="button" class="btn" data-act="lcopy">' + icon('copy') + (A.ours() ? 'Copy as text' : 'Copy for my team') + '</button>'
        + (need.length && !ready.length ? '<button type="button" class="btn solid" data-act="why" data-id="' + esc(need[0].id) + '">' + icon('pen') + 'Add reasons</button>'
          : DB.S.solo && !ready.length && (sent.length || DB.unsent()) ? TS.send.head() : tmp.length && !ready.length ? '<button type="button" class="btn solid" data-act="creal">' + icon('key') + 'Confirm ' + plural(tmp.length, 'Temp trip') + '</button>' : '<button type="button" class="btn solid" data-act="lsend"' + (ready.length && DB.S.canWrite ? '' : ' disabled') + '>' + icon('send') + (ready.length ? 'Send ' + plural(ready.length, 'trip') + ' to HR' : sent.length ? 'All sent' : 'Nothing to send') + '</button>') + '</div></div>' + months(L) + '</section>' : '')
      + '<div class="ltools" data-k="ltools">' + finder() + (L.length > 1 ? '<div class="larr"><span id="larr-l">Arrange by</span><div class="seg" role="group" aria-labelledby="larr-l"><button type="button" data-act="larr" data-v="date">Date</button><button type="button" data-act="larr" data-v="imp">Importance</button><button type="button" data-act="larr" data-v="cost">Cost</button></div></div>' : '') + '</div>'
      + (L.length ? (L.length > 1 ? '<p class="lhint" data-k="lhint">' + icon('grip') + 'Drag a trip by its number to change the order.</p>' : '') + '<ol class="tl" data-k="tl">' + L.map(function (x, n) { return card(x, n, L, cl); }).join('') + '</ol>'
        : '<section class="pane empty" data-k="empty"><h2>Build your ' + C.fyLabel(st.fy) + ' list</h2><p>Tick the events you like in the results, then press Add to ' + A.my() + ' list.</p><button type="button" class="btn solid" data-act="lfindev">' + icon('search') + 'Find events</button></section>')
      + (more.length ? '<section class="sec" data-k="more"><h2>Started, not on ' + A.your() + ' list</h2><div class="list">' + more.map(function (e) { return '<article class="pane lfi st" data-k="ms-' + esc(e.id) + '"><img src="img/t/' + A.imgOf(e) + '.jpg" alt=""><span><b><a href="#trip-' + esc(e.id) + '">' + esc(e.name) + '</a></b><small>' + esc(e.city) + ', ' + C.fmtRange(e.from, e.to) + '</small></span><button type="button" class="btn sm" data-act="ladd" data-id="' + esc(e.id) + '">' + icon('plus') + 'Add</button><button type="button" class="rnd" data-act="ldrop" data-id="' + esc(e.id) + '" aria-label="Delete draft for ' + esc(e.name) + '">' + icon('trash') + '</button></article>'; }).join('') + '</div></section>' : '') + A.foot() + '</main>';
  }

  /* ---------- dialogs ---------- */
  function whyDlg(m) {
    var e = A.evAt(m.fy, m.id), dep = A.dept(); if (!e || !dep) return ''; var d = A.draftOf(e), p = A.planOf(e, d), k = A.lacks(d, dep, p), next = nextOne(m);
    return A.dlgHead('Who is going, and why?', esc(e.name) + ', ' + esc(e.city) + ', ' + C.fmtRange(e.from, e.to)) + '<div class="pane costs">' + A.roleList(dep, d) + '<div class="mult"><span class="num">' + money(p.perPax) + ' \u00d7 ' + plural(p.pax, 'person', 'people') + '</span><span class="big num">' + money(p.total) + '</span></div></div>'
      + '<div class="ask whyf">' + A.reasons(e, d) + '<div class="bot"><button type="button" class="btn" data-act="draft"' + (st.drafting ? ' disabled' : '') + '>' + (st.drafting ? '<span class="spin"></span>Writing' : icon('pen') + 'Draft it for me') + '</button></div></div>'
      + '<div class="dlg-f stick"><span class="whys" role="status">' + (k.t ? esc(k.t) : icon('check') + 'Ready to send') + '</span><button type="button" class="btn' + (next ? '' : ' solid') + '" data-act="close">Done</button>' + (next ? '<button type="button" class="btn solid" data-act="whynext">Next trip</button>' : '') + '</div>';
  }
  /* the next trip down the list that still needs something */
  function nextOne(m) { var L = rows(m.fy), i = L.map(function (x) { return x.id; }).indexOf(m.id), a = L.slice(i + 1).concat(L.slice(0, Math.max(0, i))); return a.filter(function (x) { return x.s === 'need'; })[0] || null; }
  /* what the Send window is about: the trips on the list that are ready, the one on the trip page, or trips that wait as Temp */
  function batch(m) {
    if (m.one) return [m.one]; if (!m.temp) return rows(st.fy).filter(function (x) { return x.s === 'ready'; });
    return DB.myRequests().filter(function (r) { return A.waits(r) && r.dept === st.dept; }).map(function (r) { return { e: r.ev, r: r, pax: r.pax, total: r.total }; });
  }
  function sendDlg(m) {
    var L = batch(m), n = L.length, cl = DB.S.cloud, real = !!(m.one && m.one.real), t = m.one || (m.temp && n === 1) ? esc(L[0] ? L[0].e.name : '') : plural(n, m.temp ? 'Temp trip' : 'trip'), go = m.temp ? 'Confirm' : real ? 'Send the change' : 'Send ' + (m.one ? 'to HR' : plural(n, 'trip'));
    return A.dlgHead(m.temp ? 'Confirm ' + t + '?' : real ? 'Send the change to HR?' : 'Send ' + t + ' to HR?', m.temp ? 'HR counts a trip once the access key is typed.' : 'HR will see the cost, who is going and why.') + '<ul class="sendl">' + L.map(function (x) { return '<li><img src="img/t/' + A.imgOf(x.e) + '.jpg" alt=""><span><b>' + esc(x.e.name) + '</b><small>' + C.fmtRange(x.e.from, x.e.to) + ', ' + plural(x.pax, 'person', 'people') + '</small></span><b class="num">' + money(x.total) + '</b></li>'; }).join('') + '</ul>' + (n > 1 || !cl ? '<p class="sendt"><span>Total</span><b class="num">' + money(L.reduce(function (s, x) { return s + x.total; }, 0)) + '</b></p>' : '')
      + (cl && n ? TS.cloud.ask(m, st.dept, real) : '') + (m.err ? '<p class="err" role="alert">' + icon('info') + '<span>' + esc(m.err) + '</span></p>' : '')
      + '<div class="dlg-f">' + (cl ? (m.temp || real ? '' : '<button type="button" class="btn" data-act="sendtemp"' + (m.busy || !n ? ' disabled' : '') + '>' + (m.busy === 'temp' ? '<span class="spin"></span>Sending' : 'Send as Temp') + '</button>') : '<button type="button" class="btn" data-act="close"' + (m.busy ? ' disabled' : '') + '>Not yet</button>')
      + '<button type="button" class="btn solid" data-act="sendall"' + (m.busy || !n ? ' disabled' : '') + '>' + (m.busy === 'real' ? '<span class="spin"></span>Sending' : icon(m.temp ? 'check' : 'send') + go) + '</button></div>';
  }

  /* ---------- order ---------- */
  function idsNow() { return rows(st.fy).map(function (x) { return x.id; }); }
  function snap(id) { var x = rows(st.fy).filter(function (y) { return y.id === id; })[0]; return x ? A.brief(x.e) : {}; }
  /* let the cards slide to their new places */
  function glide(fn) {
    var at = {}, q = function () { return Array.prototype.slice.call(doc.querySelectorAll('.tl > li')); }; q().forEach(function (li) { at[li.dataset.li] = li.getBoundingClientRect().top; });
    fn(); A.draw(); if (A.calm) return;
    q().forEach(function (li) { var dy = at[li.dataset.li] - li.getBoundingClientRect().top; if (dy && li.animate) li.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
  }
  function setOrder(ids) { var part = L0.place(DB.list(st.dept, st.fy), ids, snap, Date.now()); if (Object.keys(part).length) save(part); }
  function step(id, to) { var ids = idsNow(); glide(function () { setOrder(L0.move(ids, id, to)); }); say(id); }
  function say(id) { var x = rows(st.fy), i = x.map(function (y) { return y.id; }).indexOf(id), el = doc.getElementById('say'); if (el && i >= 0) el.textContent = x[i].e.name + ' is now ' + (i + 1) + ' of ' + x.length; }
  function hold(id) { var b = doc.querySelector('[data-li="' + id + '"] [data-grip]'); if (b) b.focus(); }
  /* before a change that is easy to regret, keep the way back */
  function keep() { var was = DB.clone(DB.list(st.dept, st.fy)); st.undo = { team: st.dept, fy: st.fy, was: was }; }

  X.lup = function (b) { var id = b.dataset.id; step(id, idsNow().indexOf(id) - 1); }; X.ldown = function (b) { var id = b.dataset.id; step(id, idsNow().indexOf(id) + 1); };
  X.larr = function (b) {
    var L = rows(st.fy), by = { date: function (a, b) { return a.e.from < b.e.from ? -1 : a.e.from > b.e.from ? 1 : 0; }, cost: function (a, b) { return a.total - b.total; }, imp: function (a, b) { return A.importance(b.e) - A.importance(a.e); } }[b.dataset.v];
    keep(); glide(function () { setOrder(L.slice().sort(by).map(function (x) { return x.id; })); }); U.toast({ date: 'Earliest first', cost: 'Lowest cost first', imp: 'Most important first' }[b.dataset.v], 'lundo', 'Undo');
  };
  X.lundo = function () {
    var u = st.undo; U.hush(); if (!u) return; st.undo = null; var now = DB.list(u.team, u.fy), part = {}, k;
    for (k in now) if (!u.was[k]) part[k] = null; for (k in u.was) if (JSON.stringify(u.was[k]) !== JSON.stringify(now[k])) part[k] = u.was[k];
    if (u.draft) DB.saveDraft(u.draft[0], u.draft[1]); glide(function () { if (Object.keys(part).length) DB.saveList(u.team, u.fy, part).catch(function () { U.toast('That did not save. Try again.'); }); });
  };

  /* ---------- add, remove, open ---------- */
  function clearFind() { st.lq = ''; var i = doc.getElementById('ladd'); if (i) i.value = ''; return i; }
  X.ladd = function (b) { var e = A.evAt(st.fy, b.dataset.id); if (!e) return; A.toList([e]); var i = clearFind(); if (i) i.focus({ preventScroll: true }); U.toast(e.name + ' is on ' + A.your() + ' list'); A.paint(); };
  X.lenter = function () { var M = matches(), e = M.filter(function (x) { return !A.onList(x); })[0]; if (e) X.ladd({ dataset: { id: e.id } }); else if (M[0]) { clearFind(); A.draw(); X.tocard({ dataset: { id: M[0].id } }); } };
  /* the matches step aside when attention moves elsewhere, and come back with the box */
  function find(t) { var inside = !!(t && t.closest && t.closest('.lfw')); if (!st.lq || inside === !st.lshut) return; st.lshut = !inside; A.paint(); }
  X.lfindev = function () { A.go(st.dept && st.route === 'list' ? '#results' : '#search'); };
  X.lrem = function (b) {
    var id = b.dataset.id, x = rows(st.fy).filter(function (y) { return y.id === id; })[0]; if (!x) return;
    if (x.r) { st.modal = { t: 'confirm', title: 'Withdraw ' + x.e.name + '?', text: DB.S.solo ? 'It comes off your list. If HR has it already, send them a new file so they know.' : 'It comes off ' + A.your() + ' list, and HR will no longer see the request.', act: 'lwith', yes: 'Withdraw', id: id }; A.paint(); return; }
    keep(); var key = A.dkey(x.e), d = DB.draft(key); if (d) { st.undo.draft = [key, DB.clone(d)]; d = DB.clone(d); d.off = true; DB.saveDraft(key, d); }
    glide(function () { var p = {}; p[id] = null; save(p); }); U.toast(x.e.name + ' removed', 'lundo', 'Undo');
  };
  X.lwith = async function (b) {
    var id = b.dataset.id, x = A.entries(st.fy).filter(function (y) { return y.id === id; })[0]; st.modal = null; if (!x) { A.paint(); return; }
    try { for (var i = 0; i < x.r.length; i++) await DB.removeRequest(x.r[i].id); if (DB.list(st.dept, st.fy)[id]) { var p = {}; p[id] = null; save(p); } U.toast('Request withdrawn'); } catch (e) { U.toast('That did not work. Try again.'); } A.paint();
  };
  X.ldrop = function (b) { var e = A.evAt(st.fy, b.dataset.id); if (e) DB.saveDraft(A.dkey(e), null); A.paint(); };
  X.ltrip = function (b, ev) {
    ev.preventDefault(); var id = b.dataset.id, x = rows(st.fy).filter(function (y) { return y.id === id; })[0]; if (!x) return;
    if (x.r && !x.over && !DB.draft(A.dkey(x.e))) { X.editreq({ dataset: { id: x.r.id } }); return; } // opens what was sent, ready to change
    var c = b.closest('.tc'); A.go('#trip-' + id, c && c.querySelector('img'));
  };
  X.tocard = function (b) { var li = doc.querySelector('[data-li="' + b.dataset.id + '"]'); if (!li) return; li.scrollIntoView({ behavior: A.calm ? 'auto' : 'smooth', block: 'center' }); hold(b.dataset.id); };
  X.lcopy = async function () {
    var d = A.dept(), t = L0.text(d.name + ' travel list, ' + C.fyLabel(st.fy), rows(st.fy).filter(function (x) { return !x.off; }).map(function (x) { return { name: x.e.name, city: x.e.city, when: C.fmtRange(x.e.from, x.e.to), who: x.who || plural(x.pax, 'person', 'people'), stat: x.r ? A.STAT[x.s][1] : '' }; }));
    var ok = false; try { await root.navigator.clipboard.writeText(t); ok = true; } catch (e) { // some browsers only allow the older way inside a frame
      var a = doc.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; doc.body.appendChild(a); a.select(); try { ok = doc.execCommand('copy'); } catch (x) { ok = false; } a.remove(); }
    U.toast(ok ? (A.ours() ? 'Copied, without prices' : 'Copied, without prices. Paste it to your team.') : 'This browser blocked copying.');
  };

  /* ---------- reasons, and sending together ---------- */
  X.why = function (b) { st.modal = { t: 'why', fy: st.fy, id: b.dataset.id }; A.paint(); };
  X.whynext = function () { var n = nextOne(st.modal); st.modal = n ? { t: 'why', fy: st.modal.fy, id: n.id } : null; A.draw(); var g = doc.querySelector('#dlg .dlg'); if (g) g.scrollTop = 0; };
  X.lsend = function () { st.modal = { t: 'sendall' }; if (DB.S.solo) X.sendall(); else A.paint(); }; // on its own, the file window shows the same list
  X.creal = function () { st.modal = { t: 'sendall', temp: true }; A.paint(); };
  X.sendall = function () { return send(false); }; X.sendtemp = function () { return send(true); };
  /* why one trip did not go */
  function whyNot(x, e) {
    var c = x && x.code; if (c === 'invalid_argument') return 'You do not have access to send yet. Ask the page owner for Contributor access.';
    if (DB.S.cloud && c === 'permission-denied') { TS.cloud.forgetTime(); return e.name + ' did not go: the key was typed too long ago. Type it again.'; }
    if (c === 'there') return A.dept().name + ' sent ' + e.name + ' to HR already. Yours is on the list, so you can compare them.'; if (c === 'many') return 'You have 20 Temp trips, and that is the most HR can hold for one device. Type your access key to send more.';
    return e.name + ' did not send. ' + (c === 'offline' ? 'There is no connection. Your list is safe, so send it later.' : 'Try again in a moment.');
  }
  async function send(temp) {
    var m = st.modal, dep = A.dept(), L = m ? batch(m) : [], n = 0, cl = DB.S.cloud, said, had; if (!L.length || m.busy) return; m.busy = temp ? 'temp' : 'real'; m.err = ''; A.paint();
    if (cl && !temp) try { had = await TS.cloud.unlock(dep.id); } catch (x) { m.busy = false; m.err = x.say; A.paint(); return; }
    if (m.temp && had && had.waiting) n = L.length; // typing its first key made this device's Temp trips real
    else for (var i = 0; i < L.length; i++) {
      try { if (m.temp) await DB.makeReal(L[i].r.id); else { await DB.saveRequest(A.request(L[i].e, DB.clone(L[i].d), dep, L[i].p), temp); DB.saveDraft(A.dkey(L[i].e, dep.id), null); } n++; }
      catch (x) { m.busy = false; m.err = (n ? n + ' sent, but ' : '') + whyNot(x, L[i].e); if (cl && TS.cloud.moved(m.err, '#list')) return; A.paint(); return; }
    }
    if (DB.S.solo) { TS.send.open(''); return; }
    said = m.temp ? (n === 1 ? L[0].e.name + ' is' : plural(n, 'trip') + ' are') + ' with HR now' : m.one ? (temp ? 'Sent as Temp' : m.one.d.req ? 'Request updated' : 'Sent to HR') : plural(n, 'trip') + (temp ? ' sent as Temp' : ' sent to HR');
    if (cl && TS.cloud.moved(said, m.one || m.temp ? '#requests' : '#list')) return; // this device has just got its first key, and goes on in the department's space
    if (st.modal === m) st.modal = null; if (m.one) A.go('#requests'); U.toast(said); A.paint();
  }
  A.ins.lq = function (t) { st.lq = t.value; st.lshut = false; };
  doc.addEventListener('pointerdown', function (e) { find(e.target); }); doc.addEventListener('focusin', function (e) { find(e.target); });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && st.lq && e.target.closest && e.target.closest('.lfw')) { var i = clearFind(); if (i) i.focus(); A.paint(); } });

  /* ---------- drag a trip by its number: mouse, pen or finger ---------- */
  var g = null;
  function near(y) { var h = root.innerHeight, e = 90; return y < e ? (y - e) / 5 : y > h - e ? (y - h + e) / 5 : 0; }
  function shift() {
    var dy = g.y - g.y0 + root.scrollY - g.s0, c = g.at[g.i].top + g.at[g.i].h / 2 + dy, to = 0; g.li.style.transform = 'translateY(' + dy + 'px) scale(1.015)';
    g.at.forEach(function (r, k) { if (k !== g.i && c > r.top + r.h / 2) to++; }); if (to === g.to) return; g.to = to;
    g.L.forEach(function (li, k) { if (k === g.i) return; var up = k > g.i && k <= to, dn = k < g.i && k >= to; li.style.transform = up ? 'translateY(' + -g.gap + 'px)' : dn ? 'translateY(' + g.gap + 'px)' : ''; });
  }
  function drift() { if (!g) return; var v = near(g.y); if (v) { root.scrollBy(0, v); shift(); } g.raf = root.requestAnimationFrame(drift); }
  function drop(cancel) {
    if (!g) return; var a = g; g = null; root.cancelAnimationFrame(a.raf); st.drag = false; doc.body.classList.remove('dragging'); a.L.forEach(function (li) { li.style.transform = ''; li.classList.remove('up'); });
    if (cancel || a.to === a.i) { A.draw(); return; } var ids = a.L.map(function (li) { return li.dataset.li; }), id = ids[a.i];
    setOrder(L0.move(ids, id, a.to)); A.draw(); say(id);
  }
  doc.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('[data-grip]'); if (!b || e.button || g) return; var li = b.closest('li'), L = Array.prototype.slice.call(li.parentNode.children), at = L.map(function (x) { var r = x.getBoundingClientRect(); return { top: r.top, h: r.height }; }), i = L.indexOf(li); if (L.length < 2) return;
    e.preventDefault(); b.focus({ preventScroll: true }); try { b.setPointerCapture(e.pointerId); } catch (x) { /* older browsers */ }
    g = { li: li, L: L, at: at, i: i, to: i, y0: e.clientY, y: e.clientY, s0: root.scrollY, gap: at[i].h + (L.length > 1 ? Math.max(0, at[1].top - at[0].top - at[0].h) : 0), raf: 0 }; st.drag = true; li.classList.add('up'); doc.body.classList.add('dragging'); drift();
  });
  doc.addEventListener('pointermove', function (e) { if (g) { g.y = e.clientY; shift(); } });
  doc.addEventListener('pointerup', function () { drop(false); }); doc.addEventListener('pointercancel', function () { drop(true); });
  doc.addEventListener('keydown', function (e) {
    if (g && e.key === 'Escape') { drop(true); return; }
    var b = e.target.closest && e.target.closest('[data-grip]'); if (!b) return; var id = b.dataset.id, ids = idsNow(), i = ids.indexOf(id), to = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: ids.length - 1 }[e.key]; if (to == null) return;
    e.preventDefault(); if (to < 0 || to >= ids.length) return; step(id, to); hold(id);
  });

  TS.list = { view: view, whyDlg: whyDlg, sendDlg: sendDlg, rows: rows };
})(window);
