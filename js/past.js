/* Travel Scanner: past trips and what people thought of them. Which department went where, when, and its star ratings.
   Departments and headcount only, never names or costs. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, U = TS.ui, DB = TS.store, A = TS.app, F = TS.fb, st = TS.st, doc = document;
  var esc = U.esc, icon = U.icon, plural = U.plural, has = A.has;

  function when(t) { return t.mo ? A.wentWhen(t) : C.fmtRange(t.from, t.to && t.to >= t.from ? t.to : t.from); }
  function ids(t) { return (Array.isArray(t.d) ? t.d : []).map(function (x) { return x && x.id; }).filter(function (x) { return A.dept(x); }); }
  /* approved requests whose event is over and that are not on the list yet */
  function finished() {
    if (!DB.S.admin) return []; var L = A.pastList().filter(function (t) { return !t.fb; });
    return DB.requests().filter(function (r) { return r && r.ev && A.okEv(r.ev) && !r.sample && DB.status(r) === 'ok' && r.ev.to < A.TODAY && !L.some(function (t) { return t.rq === r.id; }); });
  }
  /* ---------- star ratings ---------- */
  function mine(id) { return DB.feedback().filter(function (f) { return f.id === id && f.uid === DB.S.uid; })[0] || null; }
  function on(id) { return DB.feedback().filter(function (f) { return f.id === id; }); }
  function team(id) { var d = A.dept(id); return '<span class="pill on">' + icon((d && d.icon) || 'people') + esc(d ? d.name : 'One of our teams') + '</span>'; }
  /* the record HR would keep for an approved request once the event is over */
  function fromReq(r) { return { id: 'q' + r.id, rq: r.id, name: r.ev.name, ev: /^sp-/.test(r.ev.id) ? '' : r.ev.id, city: r.ev.city, country: r.ev.country || '', from: r.ev.from, to: r.ev.to, n: r.pax, d: [{ id: r.dept }], cat: r.ev.cat }; }
  function myTrips() { return DB.myRequests().filter(function (r) { return r.ev && A.okEv(r.ev) && r.ev.to < A.TODAY && DB.status(r) === 'ok'; }).map(function (r) { var t = fromReq(r); t.pic = A.imgOf(r.ev); return t; }); }
  function may() { return DB.S.canWrite && !DB.S.guest; } // with a shared database, rating takes a department's key
  function due() { return may() ? myTrips().filter(function (t) { return !mine(t.id); }) : []; }
  function tripOf(id) { return A.pastList().concat(myTrips()).filter(function (t) { return t.id === id; })[0] || null; }
  function rateBtn(t, solid) {
    if (!may() || (t.to || t.from) >= A.TODAY) return ''; var m = mine(t.id);
    return '<button type="button" class="btn ' + (solid ? 'solid' : 'sm') + '" data-act="rate" data-id="' + esc(t.id) + '">' + icon(m ? 'pen' : 'star') + (m ? 'Edit my rating' : 'Rate this trip') + '</button>';
  }
  function bars(s) { return '<div class="fbars">' + [['Overall experience', s.x], ['Relevant to our work', s.r]].map(function (b) { return '<div><span>' + b[0] + '</span><b class="num">' + A.rating(b[1]) + '</b><div class="meter"><i style="width:' + b[1] * 20 + '%"></i></div></div>'; }).join('') + '</div>'; }
  function sumUp(s) { return '<div class="fsum"><div class="fs1"><b class="num">' + A.rating(s.all) + '</b><span>' + U.stars(s.all) + plural(s.n, 'rating') + '</span></div>' + bars(s) + '</div>' + (s.asked ? '<p class="fyes">' + icon(s.yes * 2 >= s.asked ? 'check' : 'info') + (s.asked === 1 ? (s.yes ? 'Would send a team again' : 'Not sure about sending a team again') : s.yes + ' of ' + s.asked + ' would send a team again') + '</p>' : ''); }
  /* one person's view, shown by team */
  function said(f, still, n) {
    var me = f.uid === DB.S.uid, m = [], parts = C.LINES.filter(function (l) { return has(f.qk, l.key); }).map(function (l) { return l.label; });
    if (f.go) m.push([f.go === 'yes' ? 'check' : f.go === 'no' ? 'x' : 'info', { yes: 'Would send a team again', maybe: 'Might send a team again', no: 'Would not send a team again' }[f.go]]);
    if (f.q) m.push(['tag', { less: 'Cost less than quoted', ok: 'Quote was right', more: 'Cost more than quoted' }[f.q] + (parts.length ? ': ' + U.listing(parts) : '')]);
    return '<li class="fbi" data-k="fb-' + esc(f.id) + '-' + f.at + '-' + n + '"><div class="fbi-h">' + team(f.dept) + '<span class="fbi-d">' + (me ? 'You, ' : '') + A.wentWhen(f) + '</span>'
      + (still ? '' : (me ? '<button type="button" class="rnd" data-act="rate" data-id="' + esc(f.id) + '" aria-label="Edit my rating">' + icon('pen') + '</button>' : '') + (me || DB.S.admin ? '<button type="button" class="rnd" data-act="fbask" data-id="' + esc(f.id) + '"' + (me ? '' : ' data-u="' + esc(f.uid) + '"') + ' aria-label="' + (me ? 'Remove my rating' : 'Remove this rating') + '">' + icon('trash') + '</button>' : '')) + '</div>'
      + '<div class="fbi-s"><span>Experience ' + U.stars(f.x) + '</span><span>Relevance ' + U.stars(f.r) + '</span></div>' + (f.note ? '<p>' + esc(f.note) + '</p>' : '')
      + (m.length ? '<div class="marks">' + m.map(function (x) { return '<span class="pill">' + icon(x[0]) + esc(x[1]) + '</span>'; }).join('') + '</div>' : '') + '</li>';
  }
  /* the trip page: what our teams said about this event */
  function block(e, at) {
    var L = at.said.filter(function (f) { return f.note; }).slice(0, 2); if (!L.length) L = at.said.slice(0, 1);
    return '<section class="blk" data-k="said"><h2>What our teams said</h2><div class="pane saidp">' + sumUp(at.s) + '<ul class="fbl">' + L.map(function (f, n) { return said(f, true, n); }).join('') + '</ul>' + (at.said.length > L.length ? '<button type="button" class="btn sm" data-act="said" data-ev="' + esc(e.id) + '">See all ' + at.said.length + '</button>' : '') + '</div></section>';
  }
  function saidDlg(m) {
    var L = DB.feedback().filter(function (f) { return has(m.ids, f.id); }), s = F.stats(L), t = tripOf(m.ids[0]);
    return A.dlgHead('What our teams said', esc(m.name)) + (s ? sumUp(s) + '<ul class="fbl">' + L.map(function (f, n) { return said(f, false, n); }).join('') + '</ul>' : '<p class="note">' + icon('info') + '<span>No ratings yet.</span></p>') + '<div class="dlg-f">' + (t && m.ids.length === 1 && !mine(t.id) ? rateBtn(t) : '') + '<button type="button" class="btn solid" data-act="close">Done</button></div>';
  }
  function rateForm(m) {
    var f = m.f, t = m.trip, rec = ids(t), other = m.other || !rec.length;
    var stars = function (k, title) {
      return '<fieldset class="stars" data-k="st-' + k + '"><legend>' + title + '</legend><div class="str">' + [1, 2, 3, 4, 5].map(function (n) { return '<label' + (n <= f[k] ? ' class="on"' : '') + '><input type="radio" name="fb-' + k + '" value="' + n + '" data-in="fbstar" data-key="' + k + '"' + (f[k] === n ? ' checked' : '') + '>' + icon('star') + '<span class="vh">' + plural(n, 'star') + ', ' + F.WORDS[k][n - 1] + '</span></label>'; }).join('') + '</div><p class="stw">' + (f[k] ? F.WORDS[k][f[k] - 1] : 'Tap a star') + '</p></fieldset>';
    };
    var pick = function (k, title, list) { return '<div role="group" aria-label="' + title + '" data-k="fq-' + k + '"><p class="fld">' + title + '</p><div class="chips">' + list.map(function (o) { return '<button type="button" class="chip" aria-pressed="' + (f[k] === o[0]) + '" data-act="fbset" data-key="' + k + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>'; };
    return A.dlgHead('How was it?', esc(t.name) + (t.city ? ', ' + esc(t.city) : '') + ', ' + A.wentWhen(t))
      + '<div class="fbf"><div class="full" role="group" aria-label="Your team"><p class="fld">Your team</p>' + (rec.length ? '<div class="chips">' + rec.map(function (x) { return '<button type="button" class="chip" aria-pressed="' + (!other && f.dept === x) + '" data-act="fbteam" data-v="' + esc(x) + '">' + icon(A.dept(x).icon || 'people') + esc(A.dept(x).name) + '</button>'; }).join('') + '<button type="button" class="chip" aria-pressed="' + other + '" data-act="fbother">Another team</button></div>' : '')
      + (other ? '<select class="in" id="fb-team" data-in="fb" data-key="dept" aria-label="Your team"><option value="">Choose</option>' + A.cfg().depts.filter(function (d) { return !has(rec, d.id); }).map(function (d) { return '<option value="' + esc(d.id) + '"' + (d.id === f.dept ? ' selected' : '') + '>' + esc(d.name) + '</option>'; }).join('') + '</select>' : '') + '</div>'
      + stars('x', 'Overall experience') + stars('r', 'Relevant to our work') + pick('go', 'Send a team again?', F.AGAIN) + pick('q', 'Was the quote right?', F.QUOTE)
      + (f.q && f.q !== 'ok' ? '<div class="full" role="group" aria-label="Which part" data-k="fq-part"><p class="fld">Which part cost ' + f.q + '?</p><div class="chips">' + C.LINES.filter(function (l) { return has(F.LINES, l.key); }).map(function (l) { return '<button type="button" class="chip" aria-pressed="' + has(f.qk, l.key) + '" data-act="fbpart" data-v="' + l.key + '">' + icon(l.icon) + l.label + '</button>'; }).join('') + '</div></div>' : '')
      + '<label class="fld full" data-k="fq-note">What should the next team know?<textarea class="in" id="fb-note" data-in="fb" data-key="note" maxlength="' + F.NOTE + '" placeholder="What was worth it, and what to skip.">' + esc(f.note) + '</textarea></label></div>'
      + '<p class="note">' + icon('people') + '<span>' + (DB.S.solo ? 'It goes to HR with your next file, under your team\u2019s name, not yours.' : 'Others see your team, not your name. HR could still work out who wrote it.') + ' Leave out names and clients.</span></p>'
      + '<div class="dlg-f stick">' + (m.err ? '<p class="err" role="alert">' + icon('info') + esc(m.err) + '</p>' : '') + (m.edit ? '<button type="button" class="btn plain" data-act="fbask" data-id="' + esc(t.id) + '">' + icon('trash') + 'Remove</button>' : '') + '<button type="button" class="btn" data-act="close">Cancel</button><button type="button" class="btn solid" data-act="fbsave"' + (m.busy ? ' disabled' : '') + '>' + (m.busy ? '<span class="spin"></span>Saving' : 'Save my rating') + '</button></div>';
  }
  /* My requests: ask once the trip is over, and let people change their mind */
  function ask() { return due().slice(0, 3).map(function (t) { return '<section class="pane askb" data-k="ask-' + esc(t.id) + '"><img src="img/t/' + t.pic + '.jpg" alt=""><div><h2>How was ' + esc(t.name) + '?</h2><p>Two quick star ratings help the next team choose.</p></div>' + rateBtn(t, true) + '</section>'; }).join(''); }
  function again(r) { return mine('q' + r.id) ? rateBtn(fromReq(r)) : ''; }

  function card(t, all, adm) {
    var e = t.ev && A.evGet(t.ev), d = ids(t), pic = A.imgOf(e || { city: t.city, cat: t.cat, img: '' }), n = all.filter(function (x) { return A.plainName(x.name) === A.plainName(t.name); }).length, L = on(t.id), s = F.stats(L), top = L.filter(function (f) { return f.note; })[0], over = (t.to || t.from) < A.TODAY;
    return '<article class="pane ev pt" data-k="pt-' + esc(t.id) + '"><div class="ph"><img src="img/t/' + pic + '.jpg" alt="" loading="lazy"></div><div class="bd2"><h3>' + (e ? '<a class="hit" href="#trip-' + esc(e.id) + '" data-act="open" data-id="' + esc(e.id) + '">' + esc(t.name) + '</a>' : esc(t.name)) + '</h3><p class="where">' + esc(t.city && t.city !== t.country ? t.city + ', ' : '') + (t.city === t.country || !t.city ? esc(t.country || '') + ', ' : '') + when(t) + '</p><div class="marks">'
      + (d.length ? d.map(team).join('') : '<span class="pill">' + icon('info') + 'Department not recorded</span>') + (+t.n ? '<span class="pill">' + icon('people') + plural(+t.n, 'person', 'people') + '</span>' : '') + (n > 1 ? '<span class="pill rep">' + icon('refresh') + 'Went ' + n + ' times</span>' : '') + (e ? '<span class="pill">' + icon('calendar') + 'Next one: ' + C.fmtRange(e.from, e.to) + '</span>' : '') + (t.chk ? '<span class="pill">' + icon('alert') + 'To confirm</span>' : '') + '</div>'
      + (s ? bars(s) : '') + (top ? '<blockquote class="qt">' + esc(top.note.length > 170 ? top.note.slice(0, 168).replace(/\s+\S*$/, '') + '\u2026' : top.note) + '</blockquote>' : '')
      + '<div class="fba">' + rateBtn(t) + (!e && over ? '<button type="button" class="btn sm" data-act="replan" data-id="' + esc(t.id) + '">' + icon('refresh') + 'Plan it again</button>' : '') + (s ? '<button type="button" class="btn sm" data-act="said" data-id="' + esc(t.id) + '">' + icon('chat') + 'What they said</button>' : '')
      + (adm && !t.fb ? '<span class="fbh"><button type="button" class="rnd" data-act="pastedit" data-id="' + esc(t.id) + '" aria-label="Edit ' + esc(t.name) + '">' + icon('pen') + '</button><button type="button" class="rnd" data-act="pastask" data-id="' + esc(t.id) + '" aria-label="Remove ' + esc(t.name) + '">' + icon('trash') + '</button></span>' : '') + '</div></div>'
      + '<div class="end">' + (s ? '<b class="num">' + A.rating(s.all) + '</b>' + U.stars(s.all) + '<span>' + plural(s.n, 'rating') + '</span>' : over ? '<span>No ratings yet</span>' : '') + '</div></article>';
  }
  function view() {
    var all = A.pastList(), f = st.pastDept || '', L = f ? all.filter(function (t) { return has(ids(t), f); }) : all, used = A.cfg().depts.filter(function (d) { return all.some(function (t) { return has(ids(t), d.id); }); }), adm = DB.S.admin, done = finished();
    var years = []; L.forEach(function (t) { var y = C.fyOf(t.from); if (!has(years, y)) years.push(y); });
    return '<div class="amb" data-k="amb" style="background-image:url(' + TS.blur['sky'] + ')"></div><main id="main" class="wrap" data-k="past"><div class="head two"><div><h1 tabindex="-1">' + (L.length ? plural(L.length, 'past trip') : 'No past trips yet') + '</h1><p>See who has been, and what they thought, before you ask to go.</p></div>' + (adm ? '<div class="act3">' + (done.length ? '<button type="button" class="btn" data-act="pastroll">' + icon('refresh') + 'Add ' + plural(done.length, 'finished trip') + '</button>' : '') + '<button type="button" class="btn solid" data-act="pastnew">' + icon('plus') + 'Add a past trip</button></div>' : '<div></div>') + '</div>'
      + (used.length > 1 ? '<div class="chips" role="group" aria-label="Department"><button type="button" class="chip" aria-pressed="' + !f + '" data-act="pastdept" data-v="">Everyone</button>' + used.map(function (d) { return '<button type="button" class="chip" aria-pressed="' + (f === d.id) + '" data-act="pastdept" data-v="' + esc(d.id) + '">' + esc(d.name) + '</button>'; }).join('') + '</div>' : '')
      + (L.length ? years.map(function (y) { return '<section class="sec" data-k="py-' + y + '"><h2>' + C.fyLabel(y) + '</h2><div class="list">' + L.filter(function (t) { return C.fyOf(t.from) === y; }).map(function (t) { return card(t, all, adm); }).join('') + '</div></section>'; }).join('')
        : '<section class="pane empty"><h2>Nothing on record</h2><p>' + (adm ? 'Add the trips your teams have already made, so the app can warn about repeats.' : 'HR adds trips here after they happen.') + '</p></section>')
      + (!DB.S.canWrite ? '<p class="note">' + icon('info') + '<span>You can read the ratings. To add yours, ask the owner of this page for Contributor access.</span></p>' : !adm ? '<p class="note">' + icon('info') + '<span>Went on a trip that is not here? Ask HR to add it, then rate it.</span></p>' : '') + A.foot() + '</main>';
  }
  function form(m) {
    var f = m.f, names = A.evs(st.fy).map(function (e) { return e.name; });
    return A.dlgHead(f.id ? 'Edit past trip' : 'Add a past trip', 'Department and headcount only. No names.')
      + '<div class="form"><label class="fld full">Event or trip name<input class="in" id="pa-name" data-focus data-in="past" data-key="name" maxlength="80" list="pa-names" value="' + esc(f.name) + '"></label><datalist id="pa-names">' + names.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>'
      + '<label class="fld">City<input class="in" id="pa-city" data-in="past" data-key="city" maxlength="40" value="' + esc(f.city) + '"></label><label class="fld">How many people<input class="in" id="pa-n" type="number" min="0" max="99" inputmode="numeric" data-in="past" data-key="n" value="' + esc(f.n || '') + '"></label>'
      + '<label class="fld">First day<input class="in" type="date" id="pa-from" data-in="past" data-key="from" max="' + A.TODAY + '" value="' + esc(f.from) + '"></label><label class="fld">Last day<input class="in" type="date" id="pa-to" data-in="past" data-key="to" max="' + A.TODAY + '" value="' + esc(f.to) + '"></label>'
      + '<div class="full" role="group" aria-label="Departments"><p class="fld" style="margin-bottom:10px">Who went</p><div class="chips">' + A.cfg().depts.map(function (d) { return '<button type="button" class="chip" aria-pressed="' + has(f.who, d.id) + '" data-act="pastwho" data-v="' + esc(d.id) + '">' + (has(f.who, d.id) ? icon('check') : '') + esc(d.name) + '</button>'; }).join('') + '</div></div></div>'
      + (m.err ? '<p class="err" role="alert" style="margin-top:14px">' + icon('info') + esc(m.err) + '</p>' : '') + '<div class="dlg-f"><button type="button" class="btn" data-act="close">Cancel</button><button type="button" class="btn solid" data-act="pastsave">Save</button></div>';
  }
  function linkOf(name) { var n = A.plainName(name), e = A.evs(A.FY0 + 1).concat(A.evs(A.FY0)).filter(function (x) { return A.plainName(x.name) === n; })[0]; return e || null; }
  var X = A.acts;
  X.pastdept = function (t) { st.pastDept = t.dataset.v; A.paint(); };
  X.pastnew = function () { st.modal = { t: 'past', f: { id: '', name: '', city: '', from: '', to: '', n: '', who: [] } }; A.paint(); };
  X.pastedit = function (t) { var p = DB.S.past[t.dataset.id]; if (!p) return; st.modal = { t: 'past', f: { id: p.id, name: p.name, city: p.city || '', from: p.from, to: p.to || p.from, n: p.n || '', who: ids(p) } }; A.paint(); };
  X.pastwho = function (t) { st.modal.f.who = A.flip(st.modal.f.who, t.dataset.v); A.paint(); };
  X.pastask = function (t) { st.modal = { t: 'confirm', title: 'Remove this past trip?', text: 'The app will stop warning teams about it' + (on(t.dataset.id).length ? ', and its ' + plural(on(t.dataset.id).length, 'rating') + ' will go too.' : '.'), act: 'pastdel', yes: 'Remove', id: t.dataset.id }; A.paint(); };
  X.pastdel = async function (t) { st.modal = null; var id = t.dataset.id, L = on(id); try { for (var i = 0; i < L.length; i++) await DB.removeFeedback(L[i].uid, id); await DB.removePast(id); U.toast('Removed'); } catch (e) { U.toast('That did not work. Try again.'); } A.paint(); };
  X.pastsave = async function () {
    var m = st.modal, f = m.f, old = f.id && DB.S.past[f.id]; m.err = !f.name.trim() ? 'Type the event or trip name.' : !f.from ? 'Pick the first day.' : f.from > A.TODAY ? 'That day has not happened yet.' : (f.to && f.to < f.from) ? 'The last day is before the first day.' : null; if (m.err) { A.paint(); return; }
    var e = linkOf(f.name), c = D.CITY[f.city.trim()], id = f.id || 'p' + Date.now().toString(36), n = Math.max(0, Math.min(99, Math.round(+f.n || 0)));
    var t = { id: id, name: f.name.trim().slice(0, 80), ev: e ? e.id : '', city: f.city.trim().slice(0, 40), country: c ? c.country : (old && old.country) || '', from: f.from, to: f.to || f.from, n: n, d: f.who.map(function (x) { return { id: x }; }), cat: e ? e.cat : (old && old.cat) || '', at: Date.now() }; if (old && old.rq) t.rq = old.rq;
    try { await DB.savePast(t); st.modal = null; U.toast('Saved'); } catch (x) { m.err = 'That did not save. Try again.'; } A.paint();
  };
  X.pastroll = async function () {
    var L = finished(), n = 0; for (var i = 0; i < L.length; i++) { var r = L[i]; try { var p = fromReq(r); p.at = Date.now(); await DB.savePast(p); n++; } catch (e) { break; } }
    U.toast(n ? plural(n, 'trip') + ' added' : 'That did not save. Try again.'); A.paint();
  };
  A.ins.past = function (t) { st.modal.f[t.dataset.key] = t.value; if (t.dataset.key === 'name') { var e = linkOf(t.value); if (e && !st.modal.f.city) st.modal.f.city = e.city; } };
  /* ---------- rating a trip ---------- */
  X.rate = function (b) {
    var t = tripOf(b.dataset.id); if (!t) return; var m = mine(t.id), rec = ids(t), own = has(rec, st.dept) || !rec.length ? st.dept || '' : rec.length === 1 ? rec[0] : '';
    st.modal = { t: 'rate', trip: t, edit: !!m, other: m ? !has(rec, m.dept) : false, f: m ? { dept: m.dept, x: m.x, r: m.r, go: m.go, q: m.q, qk: m.qk.slice(), note: m.note } : { dept: own, x: 0, r: 0, go: '', q: '', qk: [], note: '' } }; A.paint();
  };
  X.said = function (b) { var e = b.dataset.ev && A.evGet(b.dataset.ev), t = !e && tripOf(b.dataset.id); st.modal = e ? { t: 'said', ids: A.pastOf(e).map(function (x) { return x.id; }), name: e.name } : { t: 'said', ids: [t.id], name: t.name + ', ' + A.wentWhen(t) }; A.paint(); };
  X.fbteam = function (b) { var m = st.modal; m.other = false; m.f.dept = b.dataset.v; m.err = ''; A.paint(); };
  X.fbother = function () { var m = st.modal; if (!m.other) { m.other = true; m.f.dept = ''; } A.paint(); setTimeout(function () { var s = doc.getElementById('fb-team'); if (s) s.focus(); }, 60); };
  X.fbset = function (b) { var f = st.modal.f, k = b.dataset.key; f[k] = f[k] === b.dataset.v ? '' : b.dataset.v; if (k === 'q' && (!f.q || f.q === 'ok')) f.qk = []; A.paint(); };
  X.fbpart = function (b) { var f = st.modal.f; f.qk = A.flip(f.qk, b.dataset.v); A.paint(); };
  X.fbsave = async function () {
    var m = st.modal, f = m.f, t = m.trip, box = doc.getElementById('fb-note'); if (box) f.note = box.value; m.err = F.problem(f); if (m.err) { A.paint(); return; }
    m.busy = true; A.paint();
    try {
      await DB.saveFeedback({ id: t.id, rq: t.rq || '', name: t.name, ev: t.ev || '', city: t.city || '', country: t.country || '', from: t.from, to: t.to || t.from, mo: !!t.mo, cat: t.cat || '', dept: f.dept, x: f.x, r: f.r, go: f.go, q: f.q, qk: f.qk, note: f.note, at: Date.now() });
      if (st.modal === m) st.modal = null; if (DB.S.solo) U.toast('Rating saved', 'fopen', 'Send to HR'); else U.toast(m.edit ? 'Your rating is updated' : 'Thanks. Your rating is saved');
    } catch (x) { m.busy = false; m.err = x && x.code === 'invalid_argument' ? 'You cannot rate trips yet. Ask the owner of this page for Contributor access.' : 'That did not save. Try again.'; }
    A.paint();
  };
  X.fbask = function (b) { var u = b.dataset.u || '', was = st.modal; st.modal = { t: 'confirm', title: u ? 'Remove this rating?' : 'Remove your rating?', text: DB.S.solo ? 'The stars and the comment will be gone from this device.' : 'The stars and the comment will be gone for everyone.', act: 'fbdel', yes: 'Remove', id: b.dataset.id, u: u, back: was && was.t === 'said' ? was : null }; A.paint(); };
  X.fbdel = async function (b) {
    var m = st.modal || {}, id = b.dataset.id; st.modal = null;
    try { await DB.removeFeedback(m.u || DB.S.uid, id); U.toast('Rating removed'); if (m.back && !st.modal && DB.feedback().some(function (f) { return has(m.back.ids, f.id); })) st.modal = m.back; } catch (e) { U.toast('That did not work. Try again.'); } A.paint();
  };
  A.ins.fbstar = function (t) { var m = st.modal; m.f[t.dataset.key] = +t.value; m.err = ''; };
  A.ins.fb = function (t) { var m = st.modal; m.f[t.dataset.key] = t.value; m.err = ''; };
  TS.past = { view: view, form: form, finished: finished, rateForm: rateForm, saidDlg: saidDlg, block: block, rateBtn: rateBtn, due: due, ask: ask, again: again };
})(window);
