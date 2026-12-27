/* Travel Scanner: "Add to calendar". Once HR has approved a trip, its days and reminders can go into Outlook, Google Calendar or Apple Calendar.
   Which reminders there are, and what the file says, is decided in cal.js. What someone has added is remembered on this device only. */
(function (root) {
  'use strict';
  var TS = root.TS, C = TS.cost, U = TS.ui, DB = TS.store, A = TS.app, K = TS.cal, st = TS.st, X = A.acts;
  var esc = U.esc, icon = U.icon, plural = U.plural, WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var WHERE = [['outlook', 'Outlook'], ['google', 'Google'], ['apple', 'Apple']], IMPORT = 'https://calendar.google.com/calendar/r/settings/export';
  var KIND = [['trip', 'Days away'], ['book', 'Booking'], ['tk', 'Ticket'], ['pass', 'Passport and visa'], ['fly', 'The day before'], ['rate', 'Rate the trip'], ['share', 'Share it']];
  var touch = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);

  /* ---------- what was added from this device ---------- */
  function memo() { var o = DB.S.prefs.cal; return o && typeof o === 'object' ? o : {}; }
  function key(r, hr) { return (hr ? 'hr-' : '') + r.id; }
  /* what: k = added with these dates, no = not now */
  function mark(L, hr, what) { var o = {}, was = memo(), k; for (k in was) o[k] = was[k]; L.forEach(function (r) { o[key(r, hr)] = {}; o[key(r, hr)][what] = K.sign(r); }); DB.savePrefs({ cal: o }); }
  function where() { var w = DB.S.prefs.calw; return WHERE.some(function (x) { return x[0] === w; }) ? w : 'outlook'; }

  /* approved, not over, and still on the days that were approved */
  function can(r) { return !!(r && r.ev && A.okEv(r.ev) && r.back && r.back >= A.TODAY && DB.status(r) === 'ok' && !A.waits(r) && !TS.news.movedPill(r)); }
  /* this person's approved trips that wait for a yes or a no. Those sent for another team count too: HR's answer must not pass unseen because of the team on screen */
  function fresh() { var o = memo(); return DB.myRequests().filter(function (r) { var k = o[r.id]; return can(r) && !(k && (k.k || k.no) === K.sign(r)); }); }
  /* the team, but only where it is not the one on screen */
  function other(r) { var d = r.dept !== st.dept && A.dept(r.dept); return d ? d.name : ''; }
  function appUrl() { return TS.home || (DB.S.hosted ? '' : root.location.origin + root.location.pathname + '#requests'); }
  function items(r, hr) {
    var s = {}, p = null, d = A.dept(r.dept), e = A.evAt(r.fy, r.ev.id) || r.ev; try { s = JSON.parse(r.sel || '{}') || {}; } catch (x) { s = {}; }
    try { p = C.plan(r.ev, { d: r.d, picks: s.picks, own: s.own, book: r.book, pax: r.pax, arr: s.arr, post: s.post, room: s.room }, A.cfg(), A.TODAY); } catch (x) { p = null; } // only for the day you are back: an overnight flight lands a day later
    return K.plan(r, { today: A.TODAY, home: p && p.sc.back === r.back ? p.sc.homeOn : '', ends: K.priceEnds(e, (s.picks || {}).tk || '', r.book, A.TODAY), app: appUrl(), open: (e.st || 'ok') !== 'ok', team: hr ? (d ? d.name : r.dept) : '' });
  }

  /* ---------- the button, and the note on top of My requests ---------- */
  function btn(r, hr) {
    if (!can(r)) return ''; var k = memo()[key(r, hr)], had = k && k.k, same = had && had === K.sign(r);
    return '<button type="button" class="btn sm calb' + (same || hr ? '' : ' solid') + '" data-k="calb" data-act="cal" data-id="' + esc(r.id) + '"' + (hr ? ' data-hr="1"' : '') + (same ? ' aria-label="Reminders saved. Open them again"' : '') + '>' + icon(same ? 'check' : 'calendar') + (same ? 'Reminders saved' : had ? 'Update my calendar' : 'Add to calendar') + '</button>';
  }
  function ask() {
    var L = fresh(), n = L.length, r = L[0]; if (!n) return '';
    return '<section class="pane askb calask" data-k="calask"><img src="img/t/' + A.imgOf(r.ev) + '.jpg" alt=""' + A.pos(r.ev) + '><div><h2>HR approved ' + (n === 1 ? esc(r.ev.name) : plural(n, 'trip')) + '</h2><p>' + (n === 1 && other(r) ? 'For ' + esc(other(r)) + '. ' : '') + 'Put the days and the reminders in your calendar.</p></div><div class="calq"><button type="button" class="btn solid" data-act="cal" data-id="' + esc(L.map(function (x) { return x.id; }).join(' ')) + '">' + icon('calendar') + 'Add to calendar</button><button type="button" class="rnd" data-act="calno" aria-label="Not now" title="Not now">' + icon('x') + '</button></div></section>';
  }

  /* ---------- the window ---------- */
  function find(id) { return DB.myRequests().concat(DB.requests()).filter(function (r) { return r.id === id; })[0]; }
  function trips(m) { return m.ids.map(find).filter(can).map(function (r) { return { r: r, id: r.id, all: items(r, m.hr) }; }).filter(function (g) { return g.all.length; }); }
  function chosen(m) { return trips(m).filter(function (g) { return !m.skip[g.id]; }).map(function (g) { return { r: g.r, id: g.id, items: g.all.filter(function (x) { return !m.off[x.k]; }) }; }).filter(function (g) { return g.items.length; }); }
  function count(G) { return G.reduce(function (s, g) { return s + g.items.length; }, 0); }
  function tick(on) { return '<span class="cr-c' + (on ? ' on' : '') + '" aria-hidden="true">' + icon('check') + '</span>'; }
  /* a sheet of the calendar: one day, or the days away */
  function sheet(x) {
    var a = C.pd(x.at || x.from), b = C.pd(x.to || x.at), one = (x.from || x.at) === (x.to || x.at), mo = C.MON[a.getMonth()], mb = C.MON[b.getMonth()];
    return '<span class="cd' + (x.to ? ' away' : '') + '"><small>' + mo + (mb !== mo ? ' to ' + mb : '') + ' ' + b.getFullYear() + '</small><b class="num">' + a.getDate() + (one ? '' : '\u2013' + b.getDate()) + '</b><small>' + WD[a.getDay()] + (one ? '' : ' to ' + WD[b.getDay()]) + '</small></span>';
  }
  function line(m, g, x, w) {
    var on = !m.off[x.k], got = m.got[g.id + x.k], nm = WHERE.filter(function (a) { return a[0] === w; })[0][1], u = K.link(w, x), lab = ' aria-label="Add only this one to ' + nm + ': ' + esc(x.w) + '" data-tip="Add only this one|Opens it in ' + nm + ', ready to save"';
    return '<li class="cr' + (on ? '' : ' off') + '" data-k="cr-' + x.k + '"><button type="button" class="cr-t" role="checkbox" aria-checked="' + on + '" data-act="caltog" data-v="' + x.k + '">' + tick(on) + sheet(x) + '<span class="cr-w"><b>' + esc(x.w) + '</b><small>' + esc(x.s) + '</small></span></button>'
      + (u ? '<a class="rnd' + (got ? ' got' : '') + '" href="' + esc(u) + '" target="_blank" rel="noopener" data-act="calone" data-id="' + esc(g.id) + '" data-v="' + x.k + '"' + lab + '>' + icon(got ? 'check' : 'plus') + '</a>' : '') + '</li>';
  }
  function steps(m, w) {
    var f = '<b>' + esc(m.file) + '</b>', S = { outlook: ['Open ' + f + ' from your downloads.', 'Outlook asks which calendar. Pick yours and press <b>Import</b>.'], google: ['Open Google\u2019s import page, on a computer. <a class="btn sm" href="' + IMPORT + '" target="_blank" rel="noopener">' + icon('out') + 'Import page</a>', 'Choose ' + f + ' and press <b>Import</b>.'], apple: ['Open ' + f + ' on your Mac.', 'Pick your calendar and press <b>OK</b>.'] }[w];
    return '<section class="cals" data-k="cals" role="status"><h3>' + icon('check') + 'Saved. Two steps to go</h3><ol>' + S.map(function (s) { return '<li><span>' + s + '</span></li>'; }).join('') + '</ol><p>' + { outlook: 'Nothing happens? In Outlook, open Calendar, then Add calendar, then Upload from file.', google: 'On a phone, use the plus buttons instead.', apple: 'On an iPhone, email the file to yourself and open it in Mail.' }[w] + '</p></section>';
  }
  function dlg(m) {
    var L = trips(m), n = L.length, g = L[0], w = where(), mix = !m.hr && L.some(function (y) { return other(y.r); }), G, c; if (!n) return A.dlgHead('Nothing to add', 'This trip is over, or HR has not approved it yet.') + '<div class="dlg-f"><button type="button" class="btn solid" data-act="close">Close</button></div>'; G = chosen(m); c = count(G);
    var pick = '<div class="calw" data-k="calw"><span id="calw-l">My calendar is in</span><div class="seg" role="group" aria-labelledby="calw-l">' + WHERE.map(function (x) { return '<button type="button" aria-pressed="' + (w === x[0]) + '" data-act="calwhere" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    var body = n === 1 ? '<ol class="crs" data-k="crs">' + g.all.map(function (x) { return line(m, g, x, w); }).join('') + '</ol>'
      : '<ul class="crs many" data-k="crs">' + L.map(function (y) { var on = !m.skip[y.id], q = y.all.filter(function (x) { return x.k !== 'trip' && !m.off[x.k]; }).length; return '<li class="cr' + (on ? '' : ' off') + '" data-k="ct-' + esc(y.id) + '"><button type="button" class="cr-t" role="checkbox" aria-checked="' + on + '" data-act="calskip" data-id="' + esc(y.id) + '">' + tick(on) + sheet(y.all.filter(function (x) { return x.k === 'trip'; })[0]) + '<span class="cr-w"><b>' + esc(y.r.ev.name) + '</b><small>' + esc(y.r.ev.city) + (mix ? ', for ' + esc((A.dept(y.r.dept) || {}).name || y.r.dept) : '') + ', ' + plural(q, 'reminder') + '</small></span></button></li>'; }).join('') + '</ul>'
        + '<div class="calk" role="group" aria-label="What to add"><p class="fld">What to add for each trip</p><div class="chips">' + KIND.filter(function (k) { return L.some(function (y) { return y.all.some(function (x) { return x.k === k[0]; }); }); }).map(function (k) { return '<button type="button" class="chip" aria-pressed="' + !m.off[k[0]] + '" data-act="caltog" data-v="' + k[0] + '">' + (m.off[k[0]] ? '' : icon('check')) + k[1] + '</button>'; }).join('') + '</div></div>';
    return A.dlgHead(n === 1 ? 'Add to your calendar' : 'Add ' + n + ' trips to your calendar', n === 1 ? esc(g.r.ev.name) + (mix ? ' for ' + esc(other(g.r)) : '') + ', approved by HR' : 'All approved by HR') + pick + (touch && w !== 'apple' ? '<p class="note calt" data-k="calt">' + icon(n === 1 ? 'plus' : 'phone') + '<span>' + (n === 1 ? 'On a phone, press the plus to add them one by one.' : 'On a phone, close this and press Add to calendar next to each trip.') + '</span></p>' : '') + body
      + (m.err ? '<p class="err" role="alert">' + icon('info') + '<span>' + esc(m.err) + '</span></p>' : '') + (m.file && !m.err ? steps(m, w) : '')
      + '<p class="calp">' + icon('lock') + 'No prices and no names go into your calendar.</p>'
      + '<div class="dlg-f stick"><button type="button" class="btn' + (m.file ? ' solid' : '') + '" data-act="close">' + (m.file ? 'Done' : 'Not now') + '</button><button type="button" class="btn' + (m.file ? '' : ' solid') + '" data-act="calsave"' + (c && !m.busy ? '' : ' disabled') + '>' + (m.busy ? '<span class="spin"></span>Saving' : icon('download') + (m.file ? 'Save again' : 'Save ' + (c === 1 ? 'it' : 'all ' + c) + ' in one file')) + '</button></div>';
  }

  /* ---------- what the buttons do ---------- */
  function redo(m) { m.err = ''; if (m.file) m.file = ''; A.paint(); } // another choice makes another file
  X.cal = function (b) { st.modal = { t: 'cal', ids: b.dataset.id.split(' '), hr: !!b.dataset.hr, off: {}, skip: {}, got: {}, file: '', err: '' }; A.paint(); };
  X.calno = function () { mark(fresh(), false, 'no'); A.paint(); };
  X.caltog = function (b) { var m = st.modal, k = b.dataset.v; m.off[k] = !m.off[k]; redo(m); };
  X.calskip = function (b) { var m = st.modal, k = b.dataset.id; m.skip[k] = !m.skip[k]; redo(m); };
  X.calwhere = function (b) { DB.savePrefs({ calw: b.dataset.v }); st.modal.err = ''; A.paint(); };
  X.calone = function (b) { var m = st.modal; m.got[b.dataset.id + b.dataset.v] = 1; mark([find(b.dataset.id)].filter(Boolean), m.hr, 'k'); setTimeout(A.paint, 0); }; // the link itself opens the calendar
  X.calsave = async function () {
    var m = st.modal, G = chosen(m), f = K.file(G), nm = G.length === 1 ? G[0].r.ev.name : 'Travel ' + C.fyLabel(G[0] ? G[0].r.fy : st.fy).replace('/', '-'), name = (TS.send.safeName(nm) || 'Trip') + '.ics', dl; if (!f) return; m.busy = true; m.err = ''; A.paint();
    try {
      if (DB.S.hosted) { dl = await DB.use('downloads'); if (!dl) throw { code: 'unavailable' }; await dl.save({ filename: name, data: f }); } else TS.send.save(f, name, 'text/calendar;charset=utf-8');
      m.file = name; mark(G.map(function (g) { return g.r; }), m.hr, 'k');
    } catch (e) { if (!e || e.code !== 'declined') m.err = where() === 'apple' ? 'The file could not be saved here. Open Travel Scanner in a browser on your computer.' : 'The file could not be saved here. Press the plus to add them one by one.'; }
    m.busy = false; A.paint(); setTimeout(function () { var s = root.document.querySelector('.cals'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest', behavior: A.calm ? 'auto' : 'smooth' }); }, 60);
  };
  TS.remind = { btn: btn, ask: ask, dlg: dlg, fresh: fresh, can: can, items: items };
})(window);
