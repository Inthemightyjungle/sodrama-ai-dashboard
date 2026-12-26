/* Travel Scanner: storage.
   In Claude, everything is saved in this page's own database:
     config/app       departments, rates, goals, weights (HR writes, everyone reads)
     events, quotes, scans   what searches found, what changed since, and when each was last looked at (shared)
     requests/<id>    one document per person. Only that person and HR can read it
     decisions/<id>   HR's answer to each request
     past/<id>        trips already taken: event, dates, departments and headcount. No names (HR writes)
     feedback/<id>    star ratings for past trips, one document per person. Everyone reads them, shown by team only.
                      Only that person and HR can change or remove them
   Each person also has a space of their own. Nobody else can open it, the page owner included:
     data/users/<id>/me                   the team they are in
     data/users/<id>/list-<team>-<year>   their travel list for that team and year
     data/users/<id>/focus-<team>         what they want the scan to look for
     data/users/<id>/drafts               trips they are still working on, filed by team
   With Firebase (S.cloud, see cloud.js and firestore.rules) access keys open things, and a department works in one space:
     teams/<team>/lists/<year>, drafts/<trip>, notes/focus   shared by everyone with the department's key. The HR key does not open them
     teams/<team>/trips/<id>, answers/<id>                   what it sent to HR, and what HR said. temp: sent without typing the key again
     guests/<device>                                         what a device without a department's key sent (S.guest). HR sees it as Temp
     app/config, past/<id>, feedback/<device>                as in Claude
   A device without a department's key keeps its own list, drafts and focus in this browser until a key is typed.
   Opened anywhere else, the app runs on its own (S.solo) and keeps everything in this browser:
     mine     what this person has sent        sent   which of those are in a file already
     own      this person's trip ratings       desk   requests HR has added from files, by person (box.js)
     cfg, past   HR's changes to the setup, until a newer setup is published (setup.js)
   Trips then travel to HR as an Excel file (send.js).

   Who someone is, and what they may do, is decided in one place for each: S.uid (who), S.admin (HR), S.canWrite and
   S.me.team (their team). Another way in only has to fill those four, and give cloud() a line to its database (TS.net). */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, H = TS.share, K = TS.keys;
  function LS() { return TS.lsKey || 'travel-scan.' + (D.ORG.id || 'sample'); } // the sample and a real company never share a drawer
  var S = { ready: false, mode: 'local', uid: 'me', admin: false, canWrite: true, late: false, cfg: clone(D.CONFIG), hasCfg: false,
    found: {}, quotes: {}, scans: {}, mine: {}, all: {}, decisions: {}, drafts: {}, prefs: {}, past: {}, fb: {}, known: false, hosted: false, solo: false, cloud: false, guest: false, temp: [], offline: false, unsaved: false, full: false, gotFound: false, gotScans: false, me: {}, focus: {}, lists: {}, pid: '', sent: {}, gone: {}, own: {}, desk: {}, off: {}, cfgAt: 0, pastAt: 0, demo: 0, rev: '' };
  var db = null, subs = [], queue = {}, flying = {}, draftT, seen = 0, met, known = new Promise(function (ok) { met = ok; });

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function on(fn) { subs.push(fn); }
  var pend = false;
  function changed() { if (pend) return; pend = true; Promise.resolve().then(function () { pend = false; subs.forEach(function (f) { f(); }); }); }
  function readLS() { try { return JSON.parse(root.localStorage.getItem(LS()) || '{}') || {}; } catch (e) { return {}; } }
  /* This browser keeps a copy of one person's own work, marked with their id. Someone else who signs in on the same computer starts clean. */
  function writeLS() {
    var o = { prefs: S.prefs, me: S.me, drafts: S.drafts, lists: S.lists, focus: S.focus };
    if (S.cloud && !S.guest) o = { prefs: S.prefs, lists: left.lists, drafts: left.drafts, focus: left.focus }; // a shared list never stays on the device. The rest was planned here for another department, before the key was typed
    try {
      if (S.hosted) { if (!S.known || (!S.uid && readLS().who)) return; o.who = S.uid || ''; }
      else if (S.guest) o.rev = S.rev = Math.random().toString(36).slice(2);
      else if (!S.cloud) {
        ['pid', 'mine', 'sent', 'gone', 'own', 'desk', 'off', 'decisions', 'found', 'scans', 'cfgAt', 'pastAt'].forEach(function (k) { o[k] = S[k]; });
        o.cfg = S.hasCfg ? S.cfg : null; o.past = S.pastAt ? S.past : null; o.demo = S.demo; o.rev = S.rev = Math.random().toString(36).slice(2);
      }
      root.localStorage.setItem(LS(), JSON.stringify(o)); S.full = false;
    } catch (e) { S.full = true; /* storage is full or switched off: the page still works for this visit */ }
  }
  /* open one person's own work. Whatever they did in the first second, before we knew who they were, is kept */
  function openMine(m) {
    var p = m.prefs || {}, k; for (k in S.prefs) p[k] = S.prefs[k]; S.prefs = p;
    if (!S.me.t) S.me = m.me && m.me.team ? m.me : p.dept ? { team: String(p.dept), t: 1 } : {};
    mergeDrafts(m.drafts || {}, p.dept); srv = m.lists || {}; S.lists = {}; for (k in srv) show(k); for (k in ops) show(k);
    var f = m.focus || {}; for (k in S.focus) f[k] = S.focus[k]; S.focus = f; S.known = true; met(); writeLS();
  }
  /* newest copy wins. Drafts from before each team had its own space are filed under the team they were made for */
  function mergeDrafts(items, team) {
    var old = Date.now() - 400 * 864e5;
    for (var k in items) { var d = items[k]; if (!d || typeof d !== 'object' || (d.t || 0) < old && d.t) continue; var n = k.indexOf('~') > 0 ? k : (d.dept || team || 'none') + '~' + k; if (!S.drafts[n] || (d.t || 0) > (S.drafts[n].t || 0)) S.drafts[n] = d; }
  }
  /* saved settings laid over the defaults, so a new release can add fields */
  function mergeCfg(c) {
    var o = clone(D.CONFIG); if (!c) return o;
    ['weights', 'fx', 'rates'].forEach(function (k) { for (var p in c[k] || {}) if (isFinite(c[k][p])) o[k][p] = +c[k][p]; });
    if (c.per) o.per = clone(c.per);
    if (Array.isArray(c.depts) && c.depts.length) o.depts = clone(c.depts);
    if (Array.isArray(c.goals) && c.goals.length) o.goals = clone(c.goals);
    if (Array.isArray(c.priority)) o.priority = c.priority.slice();
    if (typeof c.to === 'string') o.to = c.to.trim().slice(0, 300);
    return o;
  }

  function useSoon(name) { return root.claude && root.claude.use ? root.claude.use(name).catch(function () { return null; }) : Promise.resolve(null); }

  async function start() {
    if (TS.net) { cloud(TS.net); return; }
    var l = readLS(); S.hosted = !!(root.claude && root.claude.use);
    if (!S.hosted) { solo(l); return; }
    changed();
    var mineOf = function (id) { return l.who == null || l.who === id ? l : {}; }; // a copy from before people had their own space goes to the first person who opens it
    var slow = setTimeout(function () { S.late = true; S.ready = true; if (!S.known) openMine(mineOf('')); changed(); }, 10000);
    var got = await Promise.all([useSoon('db'), useSoon('user')]); db = got[0]; var user = got[1];
    var id = null, can = null;
    try { id = user && await user.id(); } catch (e) { id = null; }
    S.uid = id; if (!db) { clearTimeout(slow); S.canWrite = false; S.ready = S.gotScans = true; openMine(mineOf(id || '')); changed(); return; }
    S.mode = 'db';
    try { S.admin = !!(user && await user.canEdit()); } catch (e) { S.admin = false; }
    try { can = user && user.can ? await user.can('data.write') : null; } catch (e) { can = null; }
    S.canWrite = !!id && (S.admin || can !== false); openMine(mineOf(id || '')); changed();
    var waiting = 2;
    function settle(snap) { if (snap && snap.metadata && snap.metadata.fromCache) return; if (--waiting <= 0) { clearTimeout(slow); S.late = false; S.ready = true; } }
    function fail() { clearTimeout(slow); S.ready = true; changed(); }

    db.doc('config/app').onSnapshot(function (s) { seen++; S.hasCfg = s.exists; S.cfg = mergeCfg(s.exists ? s.data() : null); settle(s); changed(); }, fail);
    [['events', 'found'], ['quotes', 'quotes'], ['scans', 'scans'], ['decisions', 'decisions'], ['past', 'past'], ['feedback', 'fb']].forEach(function (p) {
      db.collection(p[0]).onSnapshot(function (q) { var o = {}; q.docs.forEach(function (d) { o[d.id] = d.data(); }); S[p[1]] = o; if (p[1] === 'found') S.gotFound = true; if (p[1] === 'scans') S.gotScans = true; changed(); }, fail);
    });
    if (S.admin) {
      db.collection('requests').onSnapshot(function (q) {
        var o = {}; q.docs.forEach(function (d) { o[d.id] = d.data(); }); S.all = o; S.mine = (o[id] && o[id].items) || {}; settle(q); changed();
      }, fail);
    } else if (id) {
      db.doc('requests/' + id).onSnapshot(function (s) { S.mine = s.exists ? (s.data().items || {}) : {}; settle(s); changed(); }, fail);
    } else fail();
    if (id && S.canWrite) db.collection('data/users/' + id).onSnapshot(function (q) {
      if (q.metadata && q.metadata.fromCache && !q.docs.length) return; // nothing known yet is not the same as nothing saved
      var lists = {}, k, hasMe = false;
      q.docs.forEach(function (x) {
        var v = x.data() || {}, n = x.id;
        if (n === 'me') { hasMe = true; if (typeof v.team === 'string' && (+v.t || 0) > (S.me.t || 0)) S.me = { team: v.team, t: +v.t }; }
        else if (n === 'drafts') { try { mergeDrafts(JSON.parse(v.json || '{}'), S.me.team); } catch (e) { /* an unreadable copy is left alone */ } }
        else if (/^focus-/.test(n)) { if (!flying[mineAt(n)]) S.focus[n.slice(6)] = v; }
        else if (/^list-/.test(n)) lists[n.slice(5)] = v.items || {};
      });
      for (k in srv) if (!lists[k]) lists[k] = {}; srv = lists; for (k in srv) show(k); writeLS(); changed(); if (!hasMe && S.me.team && S.me.t === 1) saveMe(S.me.team);
    }, function () { /* this browser's own copy is still there */ });
  }

  /* ---------- with a shared database ----------
     With a department's key, the department works in one space. Without one, plans stay in this browser and what is sent
     waits in HR's Temp box. With the HR key, everything that was sent arrives here. */
  var net = null, base = {}, typed = {}, fly = {}, gone = {}, timer = {}, later = null, left = { lists: {}, drafts: {}, focus: {} }, HOLD = 700;
  function cloud(n) {
    net = n; var T = net.me.team, home = 'teams/' + T + '/', all = net.me.hr, had = readLS(), raw = {}, box = null, swept = false, tidied = {}, wait = { cfg: 1, sent: 1 }, lost = function (e) { net.lost(e); };
    S.cloud = true; S.guest = !T; S.mode = 'db'; S.uid = net.me.uid; S.admin = all; S.canWrite = true; S.gotFound = true; S.found = {}; (D.FOUND || []).forEach(function (e) { S.found[e.id] = clone(e); });
    if (T) { S.me = { team: T, t: 1 }; S.prefs = had.prefs || {}; left = { lists: had.lists || {}, drafts: had.drafts || {}, focus: had.focus || {} }; wait.lists = wait.drafts = wait.focus = wait.answers = 1; }
    else { openMine(had); root.addEventListener('storage', function (e) { if (e.key === LS()) followMine(); }); }
    if (all) wait.desk = wait.box = wait.answers = 1;
    var slow = setTimeout(function () { S.late = true; changed(); }, 12000);
    function came(x) {
      delete wait[x]; if (T && !S.known && !wait.lists && !wait.drafts && !wait.focus) { S.known = true; met(); carry(T); }
      if (all && !swept && !wait.desk && !wait.box) sweep(); if (!Object.keys(wait).length) { clearTimeout(slow); S.late = false; S.ready = true; } changed();
    }
    net.doc('app/config', function (d) { var c = null; try { c = d && JSON.parse(d.j); } catch (e) { /* the setup itself still counts */ } later = c; S.hasCfg = !!c; S.cfg = mergeCfg(c); came('cfg'); }, lost);
    if (T || all) { net.list('past', function (o) { S.past = o; changed(); }, lost); net.list('feedback', function (o) { S.fb = o; changed(); }, lost); }
    /* what this department sent, or this device when it has no key. Everything from the database is checked, field by field */
    function mine(o) {
      var m = {}, k, r; for (k in o) { r = o[k] && (!T || o[k].dept === T) && TS.box.clean(o[k], k); if (!r) continue; if (o[k].temp || !T) r.temp = true; if (!T && /^(in|no)$/.test(o[k].s)) r.s = o[k].s; if (r.temp && !r.s && K.late(r.ts, Date.now())) { if (!tidied[k]) { tidied[k] = 1; removeRequest(k).catch(function () { /* HR's desk clears it as well */ }); } continue; } m[k] = r; } S.mine = m;
    }
    function desk() { var o = K.sort(raw, box, Date.now()); S.all = { all: { items: o.real } }; S.temp = o.temp; return o; }
    function sweep() { swept = true; desk().gone.forEach(function (g) { (g[1] ? net.put(g[0], [[['items', g[1]], null]]) : net.del(g[0])).catch(function () { /* next time */ }); }); } // Temp trips older than 14 days
    if (all) { net.list('*/trips', function (o) { raw = o; desk(); if (T) { mine(o); came('sent'); } came('desk'); }, lost); net.list('guests', function (o) { box = o; desk(); came('box'); }, lost); }
    else if (T) net.list(home + 'trips', function (o) { mine(o); came('sent'); }, lost);
    if (!T) net.doc('guests/' + S.uid, function (d) { mine((d && d.items) || {}); came('sent'); }, lost);
    if (T || all) net.list(all ? '*/answers' : home + 'answers', function (o) { S.decisions = o; came('answers'); }, lost);
    if (T) {
      net.list(home + 'lists', function (o) { var next = {}, k; for (k in srv) next[k] = {}; for (k in o) next[listKey(T, k)] = o[k].items || {}; srv = next; for (k in srv) show(k); came('lists'); }, lost);
      net.list(home + 'drafts', function (o) { base = {}; for (var k in o) base[T + '~' + k] = o[k]; mixDrafts(); came('drafts'); }, lost);
      net.doc(home + 'notes/focus', function (d) { var o = {}; if (d) o[T] = d; S.focus = o; came('focus'); }, lost);
    }
    var line = function () { S.offline = root.navigator.onLine === false; changed(); }; root.addEventListener('online', line); root.addEventListener('offline', line); S.offline = root.navigator.onLine === false;
    root.addEventListener('pagehide', flush); root.document.addEventListener('visibilitychange', function () { if (root.document.visibilityState === 'hidden') flush(); });
    changed();
  }
  /* what was planned on this device before the key was typed joins the shared space. Where a colleague has started already, theirs stays */
  function carry(T) {
    var n = 0, jobs = [], k, m, a, d, key;
    for (k in left.lists) { m = /^(.*)-(\d{4})$/.exec(k); if (!m || m[1] !== T) continue; a = TS.tl.add(list(T, m[2]), TS.tl.sorted(left.lists[k]).map(function (x) { return { id: x.id, e: x.e }; }), Date.now()); if (a.n) { n += a.n; jobs.push(saveList(T, m[2], a.part)); } delete left.lists[k]; }
    for (k in left.drafts) { if (k.indexOf(T + '~') !== 0 && k.indexOf('none~') !== 0) continue; d = left.drafts[k]; key = T + k.slice(k.indexOf('~')); if (d && !d.x && !base[key]) { d = clone(d); d.dept = T; cloudDraft(key, d); } delete left.drafts[k]; }
    if (left.focus[T]) { if (!S.focus[T]) jobs.push(saveFocus(T, left.focus[T])); delete left.focus[T]; }
    writeLS(); if (n) net.joined(n); Promise.all(jobs).catch(function (e) { unsaved(e); });
  }
  /* without a key, the app can be open in two tabs: take over what the other one saved */
  function followMine() { var l = readLS(), k; if (!l.rev || l.rev === S.rev) return; S.rev = l.rev; ['prefs', 'drafts', 'focus'].forEach(function (n) { S[n] = l[n] && typeof l[n] === 'object' ? l[n] : {}; }); if (l.me) S.me = l.me; srv = l.lists || {}; S.lists = {}; for (k in srv) show(k); for (k in ops) show(k); changed(); }
  /* HR loaded a new setup while the app was open */
  function reload() { S.cfg = mergeCfg(later); changed(); }
  /* what the department has, with this person's newest changes on top until they are saved */
  function mixDrafts() {
    var o = {}, k, add = function (m) { for (var q in m) if (!o[q] && !gone[q]) o[q] = one(q); }; for (k in S.drafts) if (/^none~/.test(k)) o[k] = S.drafts[k];
    add(base); add(fly); add(typed); S.drafts = o;
  }
  function one(key) {
    var d = H.lay({ picks: {}, own: {}, roles: {}, gains: [], stays: [], why: '' }, base[key]); // every part is there, even when a colleague has just sent or removed the trip
    (fly[key] || []).forEach(function (p) { d = H.lay(d, p); }); return H.lay(d, typed[key]);
  }
  function draftAt(key) { return 'teams/' + net.me.team + '/drafts/' + key.slice(net.me.team.length + 1); }
  function cloudDraft(key, d) {
    var had = S.drafts[key], p, k; clearTimeout(timer[key]);
    if (key.indexOf(net.me.team + '~') !== 0) { if (d) S.drafts[key] = d; else delete S.drafts[key]; return; } // made for another department
    if (!d) {
      delete typed[key]; delete S.drafts[key]; if (!had) return; gone[key] = 1; var back = function () { delete gone[key]; mixDrafts(); changed(); };
      write(draftAt(key), function () { return net.del(draftAt(key)); }).then(back, function (e) { back(); unsaved(e); }); return;
    }
    delete gone[key]; d = clone(d); d.t = H.after(Date.now(), had && had.t); p = H.diff(had, d); typed[key] = typed[key] || {}; for (k in p) typed[key][k] = p[k];
    S.drafts[key] = d; timer[key] = setTimeout(function () { push(key); }, HOLD);
  }
  function push(key) {
    var part = typed[key], fields = [], k; clearTimeout(timer[key]); if (!part) return Promise.resolve(); delete typed[key];
    for (k in part) fields.push([[k], part[k]]); (fly[key] = fly[key] || []).push(part);
    var done = function () { var q = fly[key]; if (!q) return; q.splice(q.indexOf(part), 1); if (!q.length) delete fly[key]; mixDrafts(); };
    return write(draftAt(key), function () { return net.put(draftAt(key), fields); }).then(function () { done(); S.unsaved = false; }, function (e) { done(); unsaved(e); });
  }
  function flush() { return Promise.all(Object.keys(typed).map(push)); }
  function unsaved(e) { if (e && e.code === 'permission-denied') net.lost(e); else S.unsaved = true; changed(); }
  /* something that must reach the others before we say so */
  function soon(fn) {
    if (root.navigator && root.navigator.onLine === false) return Promise.reject({ code: 'offline' }); var t;
    return Promise.race([fn(), new Promise(function (ok, no) { t = setTimeout(function () { no({ code: 'slow' }); }, 15000); })]).then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; });
  }

  /* ---------- on its own: everything stays in this browser ---------- */
  function solo(l) {
    S.solo = true; S.mode = 'local'; S.admin = !TS.link || !!TS.link.hr; S.gotFound = true;
    ['mine', 'sent', 'gone', 'own', 'desk', 'off', 'decisions'].forEach(function (k) { S[k] = l[k] && typeof l[k] === 'object' ? l[k] : {}; });
    S.pid = typeof l.pid === 'string' && l.pid ? l.pid : 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); S.demo = l.demo || 0;
    if (l.scans && typeof l.scans === 'object') S.scans = l.scans; if (l.found) S.found = l.found; else { S.found = {}; (D.FOUND || []).forEach(function (e) { S.found[e.id] = clone(e); }); }
    fresh(l); S.ready = true; S.rev = l.rev; openMine(l); changed();
    root.addEventListener('storage', function (e) { if (e.key === LS()) follow(); }); root.addEventListener('focus', follow); root.document.addEventListener('visibilitychange', follow);
  }
  /* the app can be open in two tabs. When the other one has saved something, take it over here, so neither writes over the other */
  function follow() {
    var l = readLS(), k; if (!l.rev || l.rev === S.rev) return; S.rev = l.rev;
    ['mine', 'sent', 'gone', 'own', 'desk', 'off', 'decisions', 'prefs', 'drafts', 'focus', 'found'].forEach(function (n) { S[n] = l[n] && typeof l[n] === 'object' ? l[n] : {}; });
    if (l.me && l.me.team !== S.me.team) S.me = l.me; S.demo = l.demo || 0; srv = l.lists || {}; S.lists = {}; for (k in srv) show(k); for (k in ops) show(k); fresh(l); changed();
  }
  /* HR's own changes count until a newer setup is published */
  function fresh(l) {
    var at = TS.setup.at; S.hasCfg = !!l.cfg && (+l.cfgAt || 0) > at; S.cfg = mergeCfg(S.hasCfg ? l.cfg : null); S.cfgAt = S.hasCfg ? +l.cfgAt : 0;
    S.pastAt = l.past && (+l.pastAt || 0) > at ? +l.pastAt : 0; S.past = clone(S.pastAt ? l.past : D.PAST); mix();
  }
  /* everyone's requests and ratings, from this person, from HR's files and from the published setup */
  function mix() {
    var all = { me: { items: S.mine } }, fb = {}, k, add = function (u, items) { for (var id in items) { var o = fb[u] = fb[u] || { items: {} }; if (!S.off[u + '|' + id] && (!o.items[id] || (items[id].at || 0) >= (o.items[id].at || 0))) o.items[id] = items[id]; } };
    for (k in D.FB) if (k !== S.pid) add(k, (D.FB[k] && D.FB[k].items) || {});
    for (k in S.desk) { all[k] = { items: S.desk[k].req || {}, sample: !!S.desk[k].sample }; add(k, S.desk[k].fb || {}); }
    add('me', S.own); S.all = all; S.fb = fb;
  }
  function keepSolo() { mix(); writeLS(); changed(); }
  /* a setup published while the app was open */
  function renew() { fresh(readLS()); writeLS(); changed(); }
  /* has HR been sent this version of the request? */
  function inFile(r) { var x = S.sent[r.id]; return x && x.ts === r.ts ? x.at : 0; }
  /* what HR has not been told yet */
  function unsent() {
    return Object.keys(S.mine).filter(function (k) { return S.mine[k] && !inFile(S.mine[k]); }).length + Object.keys(S.gone).length + Object.keys(S.own).filter(function (k) { var x = S.sent['f:' + k]; return !x || x.ts !== S.own[k].at; }).length;
  }
  function outbox() { return TS.box.make({ org: D.ORG.id, by: S.pid, at: Date.now(), req: S.mine, fb: S.own }); }
  function markSent(at) { var k; for (k in S.mine) if (S.mine[k].ts <= at) S.sent[k] = { ts: S.mine[k].ts, at: at }; for (k in S.own) if (S.own[k].at <= at) S.sent['f:' + k] = { ts: S.own[k].at, at: at }; S.gone = {}; writeLS(); changed(); }
  /* files HR adds: put them together with what is on the desk */
  function take(got) {
    var r = TS.box.merge({ from: S.desk, dec: S.decisions }, got, S.pid); S.desk = r.desk.from; S.decisions = r.desk.dec; keepSolo(); return r.n;
  }
  function dropReq(id) { S.desk = TS.box.drop({ from: S.desk, dec: {} }, id).from; keepSolo(); }
  /* the rows HR is looking at, as data for the file */
  function deskPart(ids) { var from = clone(S.desk); from[S.pid] = { at: Date.now(), req: S.mine, fb: S.own }; return TS.box.part({ from: from, dec: S.decisions }, { org: D.ORG.id, at: Date.now(), ids: ids, fb: true }); }
  /* a file HR sent back: only the answers to this person's own requests are read */
  function reply(got) { var n = 0; for (var k in got.dec) if (S.mine[k] && (!S.decisions[k] || S.decisions[k].at < got.dec[k].at)) { S.decisions[k] = got.dec[k]; n++; } if (n) keepSolo(); return n; }

  /* one write at a time per document */
  function write(path, fn) {
    flying[path] = (flying[path] || 0) + 1; var end = function () { flying[path]--; };
    var p = (queue[path] || Promise.resolve()).catch(function () {}).then(fn); queue[path] = p; p.then(end, end); return p;
  }
  async function put(path, data) { return write(path, function () { return db.doc(path).set(data); }); }

  function savePrefs(p) { for (var k in p) S.prefs[k] = p[k]; writeLS(); }
  function mineAt(name) { return 'data/users/' + S.uid + '/' + name; }
  function shared() { return !net && S.mode === 'db' && !!S.uid && S.canWrite; }
  function together() { return !!net && !S.guest; } // working in a department's shared space
  /* the team someone is in follows them to any device */
  function saveMe(team) { if (together()) return; S.me = { team: team || '', t: Date.now() }; writeLS(); known.then(function () { if (shared()) put(mineAt('me'), S.me).catch(function () {}); }); }
  function draft(key) { var d = S.drafts[key]; return d && !d.x ? d : null; }
  /* a finished draft leaves a small mark, so an older copy on another device does not bring it back */
  function saveDraft(key, d) {
    if (together()) { cloudDraft(key, d); changed(); return; }
    d = d || { x: 1 }; d.t = Date.now(); S.drafts[key] = d; clearTimeout(draftT);
    var all = Object.keys(S.drafts); if (all.length > 200) all.sort(function (a, b) { return (S.drafts[a].t || 0) - (S.drafts[b].t || 0); }).slice(0, all.length - 200).forEach(function (k) { delete S.drafts[k]; });
    writeLS();
    draftT = setTimeout(function () { if (shared()) put(mineAt('drafts'), { json: JSON.stringify(S.drafts) }).catch(function () {}); }, 1500);
  }

  /* ---------- travel lists: srv is what the database last told us, ops our own changes on their way there ---------- */
  var srv = {}, ops = {};
  function listKey(team, fy) { return (team || 'none') + '-' + fy; }
  function list(team, fy) { return S.lists[listKey(team, fy)] || {}; }
  function lay(o, part) { for (var k in part) if (part[k]) o[k] = part[k]; else delete o[k]; return o; }
  function show(key) { var a = {}, k, o = lay({}, srv[key] || {}); (ops[key] || []).forEach(function (p) { lay(o, p); }); for (k in S.lists) a[k] = S.lists[k]; a[key] = o; S.lists = a; }
  async function saveList(team, fy, part) {
    var key = listKey(team, fy), q = ops[key] = ops[key] || [], end = function (ok) { q.splice(q.indexOf(part), 1); if (ok && !together()) srv[key] = lay(lay({}, srv[key] || {}), part); show(key); writeLS(); changed(); };
    q.push(part); show(key); changed(); await known;
    try {
      if (together()) { var at = 'teams/' + team + '/lists/' + fy; await write(at, function () { return net.put(at, Object.keys(part).map(function (k) { return [['items', k], part[k]]; })); }); }
      else if (shared()) { var path = mineAt('list-' + key); await write(path, async function () { var ref = db.doc(path), s = await ref.get(); if (s.exists) await ref.update({ items: part }); else await ref.set({ items: part }); }); }
    } catch (e) { end(false); throw e; }
    end(true);
  }
  /* a trip to HR. With a shared database it goes to the department's space when this device has the key, marked Temp when the key
     was not typed again. Without a key it waits in HR's Temp box */
  async function saveRequest(item, temp) {
    if (S.mode === 'local') { S.mine[item.id] = clone(item); keepSolo(); return; }
    if (!S.uid) throw { code: 'signed_out' };
    if (net) {
      var r = clone(item), T = net.me.team || (!temp && net.me.next); r.ts = H.after(Date.now(), (S.decisions[r.id] || {}).at); delete r.temp; delete r.s;
      if (!T) { if (!S.mine[r.id] && Object.keys(S.mine).length >= 20) throw { code: 'many' }; await soon(function () { return net.put('guests/' + S.uid, [[['items', r.id], r], [['at'], net.now()]]); }); return; }
      if (!net.me.team) { var old = await soon(function () { return net.once('teams/' + T + '/trips/' + r.id); }); if (old && !old.temp) throw { code: 'there' }; } // the department sent this one itself
      if (temp) r.temp = true; await soon(function () { return net.set('teams/' + T + '/trips/' + r.id, r); }); return;
    }
    var path = 'requests/' + S.uid, part = { items: {} }; part.items[item.id] = item;
    await write(path, async function () {
      var ref = db.doc(path), s = await ref.get();
      if (s.exists) await ref.update(part); else await ref.set(part);
    });
    mineNow(item.id, clone(item));
  }
  /* show our own change straight away; the shared copy follows */
  function mineNow(id, item) {
    var m = {}; for (var k in S.mine) m[k] = S.mine[k]; if (item) m[id] = item; else delete m[id];
    S.mine = m; if (S.admin) { var a = {}; for (var u in S.all) a[u] = S.all[u]; a[S.uid] = { items: m }; S.all = a; } changed();
  }
  async function removeRequest(id) {
    if (S.mode === 'local') { if (S.sent[id]) S.gone[id] = 1; delete S.sent[id]; delete S.mine[id]; keepSolo(); return; }
    if (net) { await soon(function () { return S.guest ? net.put('guests/' + S.uid, [[['items', id], null], [['at'], net.now()]]) : net.del('teams/' + net.me.team + '/trips/' + id); }); return; }
    var part = { items: {} }; part.items[id] = null;
    await write('requests/' + S.uid, function () { return db.doc('requests/' + S.uid).update(part); });
    mineNow(id, null);
  }
  /* the key was typed: a Temp trip of the department counts from now on */
  function makeReal(id) { return soon(function () { return net.put('teams/' + net.me.team + '/trips/' + id, [[['temp'], null]]); }); }
  /* HR takes a Temp trip in (t: a row of S.temp). swap: in the place of the one the department sent */
  async function accept(t, swap) {
    var to = 'teams/' + t.r.dept + '/trips/' + t.r.id, r; if (!t.from) { await soon(function () { return net.put(to, [[['temp'], null]]); }); return; }
    r = clone(t.r); r.ts = H.after(Date.now(), (S.decisions[r.id] || {}).at); if (swap) await soon(function () { return net.del(to); });
    await soon(function () { return net.set(to, r); }); await soon(function () { return net.put('guests/' + t.from, [[['items', r.id, 's'], 'in']]); });
  }
  function refuse(t) { return soon(function () { return t.from ? net.put('guests/' + t.from, [[['items', t.r.id, 's'], 'no']]) : net.del('teams/' + t.r.dept + '/trips/' + t.r.id); }); }
  async function decide(id, s) {
    var d = { s: s, at: Date.now() };
    if (S.mode === 'local') { S.decisions[id] = d; writeLS(); changed(); return; }
    if (net) { var r = S.all.all.items[id]; if (!r) throw { code: 'gone' }; await soon(function () { return net.set('teams/' + r.dept + '/answers/' + id, { dept: r.dept, s: s, at: Math.max(d.at, r.ts) }); }); return; }
    await put('decisions/' + id, d);
    var a = {}; for (var k in S.decisions) a[k] = S.decisions[k]; a[id] = d; S.decisions = a; changed();
  }
  async function saveConfig(c) {
    if (S.mode === 'local') { S.cfg = mergeCfg(c); S.hasCfg = true; S.cfgAt = Date.now(); writeLS(); changed(); return; }
    if (net) { await soon(function () { return net.set('app/config', { j: JSON.stringify(c), at: Date.now() }); }); return; }
    var n = seen, d = clone(c); await put('config/app', d);
    if (n === seen) { S.cfg = mergeCfg(d); S.hasCfg = true; changed(); } // use what we saved now, not when its echo arrives
  }
  async function resetConfig() {
    if (S.mode === 'local') { S.cfg = mergeCfg(null); S.hasCfg = false; S.cfgAt = 0; writeLS(); changed(); return; }
    if (net) { await soon(function () { return net.del('app/config'); }); return; }
    var n = seen; await write('config/app', function () { return db.doc('config/app').delete(); });
    if (n === seen) { S.cfg = mergeCfg(null); S.hasCfg = false; changed(); }
  }
  /* what searches found, and what changed about an event since. A change sits beside the event, under x-<event>-<year>, so it can be taken back */
  async function saveFound(list) {
    for (var i = 0; i < list.length; i++) { putNow('found', list[i].id, list[i]); if (db && S.canWrite) await put('events/' + list[i].id, list[i]).catch(function () {}); }
    if (S.mode === 'local') writeLS();
  }
  async function removeFound(id) { putNow('found', id, null); if (db) await write('events/' + id, function () { return db.doc('events/' + id).delete(); }); else writeLS(); }
  function fixId(id, fy) { return 'x-' + id + '-' + fy; }
  async function saveFix(f) { var id = fixId(f.id, f.fy), v = S.found[id] ? TS.scan.stack(S.found[id], f) : f; putNow('found', id, v); if (db && S.canWrite) await put('events/' + id, v).catch(function () {}); else if (S.mode === 'local') writeLS(); }
  function removeFix(id, fy) { return removeFound(fixId(id, fy)); }
  /* the web version: one list for everyone (found.json), with new events, changes, and when each was last looked at */
  function takeNews(j) {
    var o = {}, all = function (L, key) { (Array.isArray(L) ? L : []).forEach(function (x) { if (x && typeof x.id === 'string') o[key(x)] = x; }); }; all(clone(D.FOUND || []), function (x) { return x.id; });
    all(j.found, function (x) { return x.id; }); all(j.fix, function (x) { return fixId(x.id, x.fy); }); S.found = o; S.scans = j.scans && typeof j.scans === 'object' ? j.scans : {}; if (S.solo) writeLS(); changed();
  }
  async function saveQuotes(id, q) { S.quotes[id] = q; if (db && S.canWrite) await put('quotes/' + id, q).catch(function () {}); changed(); }
  /* when something was last looked at. Shared, so it never says who or for which team */
  async function saveScan(key, info) { putNow('scans', key, info); if (db && S.canWrite) await put('scans/' + key, info).catch(function () {}); }

  /* our own change shows at once; the shared copy follows */
  function putNow(kind, id, v) { var o = {}; for (var k in S[kind]) o[k] = S[kind][k]; if (v) o[id] = v; else delete o[id]; S[kind] = o; changed(); }
  async function keep(kind, id, v) {
    if (S.mode === 'local') { putNow(kind, id, v); if (kind === 'past') S.pastAt = Date.now(); writeLS(); return; }
    if (net) { await soon(function () { return v ? net.set(kind + '/' + id, v) : net.del(kind + '/' + id); }); return; }
    if (v) await put(kind + '/' + id, v); else await write(kind + '/' + id, function () { return db.doc(kind + '/' + id).delete(); });
    putNow(kind, id, v);
  }
  function savePast(t) { return keep('past', t.id, t); }
  function removePast(id) { return keep('past', id, null); }
  async function saveFocus(team, f) { var o = {}; for (var k in S.focus) o[k] = S.focus[k]; o[team] = f; S.focus = o; writeLS(); changed(); await known; if (together()) await net.set('teams/' + team + '/notes/focus', f); else if (shared()) await put(mineAt('focus-' + team), f); }

  /* trip ratings: one document per person, one entry per trip, so nobody can write over someone else's */
  var fbSeen = null, fbList = [];
  function feedback() { if (fbSeen !== S.fb) { fbSeen = S.fb; fbList = TS.fb.flat(S.fb); } return fbList; }
  function fbNow(u, id, v) {
    var o = {}, d = { items: {} }, k; for (k in S.fb) o[k] = S.fb[k]; var it = (o[u] && o[u].items) || {}; for (k in it) d.items[k] = it[k];
    if (v) d.items[id] = v; else delete d.items[id]; o[u] = d; S.fb = o; changed();
  }
  async function saveFeedback(f) {
    var v = TS.fb.clean(f); if (!v) throw { code: 'invalid_argument' };
    if (S.mode === 'local') { S.own[v.id] = v; keepSolo(); return; }
    if (!S.uid) throw { code: 'signed_out' };
    if (net) { await soon(function () { return net.put('feedback/' + S.uid, [[['items', v.id], v]]); }); return; }
    var path = 'feedback/' + S.uid, part = { items: {} }; part.items[v.id] = v;
    await write(path, async function () { var ref = db.doc(path), s = await ref.get(); if (s.exists) await ref.update(part); else await ref.set(part); });
    fbNow(S.uid, v.id, v);
  }
  async function removeFeedback(u, id) {
    if (S.mode === 'local') { if (u === S.uid) delete S.own[id]; else { S.off[u + '|' + id] = 1; if (S.desk[u] && S.desk[u].fb) delete S.desk[u].fb[id]; } keepSolo(); return; }
    if (net) { await soon(function () { return net.put('feedback/' + u, [[['items', id], null]]); }); return; }
    var part = { items: {} }; part.items[id] = null;
    await write('feedback/' + u, function () { return db.doc('feedback/' + u).update(part); });
    fbNow(u, id, null);
  }

  function requests() {
    var out = [];
    Object.keys(S.all).forEach(function (u) { var doc = S.all[u] || {}, it = doc.items || {}; Object.keys(it).forEach(function (k) { if (it[k]) { var r = clone(it[k]); r.uid = u; r.sample = !!doc.sample; out.push(r); } }); });
    return out;
  }
  function myRequests() { return Object.keys(S.mine).map(function (k) { return S.mine[k]; }).filter(Boolean).sort(function (a, b) { return b.ts - a.ts; }); }
  /* a request edited after HR answered goes back to waiting */
  function status(r) { if (r.s === 'no') return 'no'; var d = S.decisions[r.id]; return d && d.s && d.at >= r.ts ? d.s : 'new'; }
  function samples() { return Object.keys(S.all).filter(function (u) { return S.all[u] && S.all[u].sample; }); }
  async function clearSamples() {
    var ids = samples(); if (S.solo) { ids.forEach(function (u) { for (var k in S.desk[u].req) delete S.decisions[k]; delete S.desk[u]; }); S.demo = 2; keepSolo(); return; }
    for (var i = 0; i < ids.length; i++) {
      var items = S.all[ids[i]].items || {};
      for (var k in items) if (S.decisions[k]) await write('decisions/' + k, function (p) { return function () { return db.doc(p).delete(); }; }('decisions/' + k)).catch(function () {});
      await write('requests/' + ids[i], function (p) { return function () { return db.doc(p).delete(); }; }('requests/' + ids[i]));
    }
  }

  TS.store = { flush: flush, reload: reload, inFile: inFile, unsent: unsent, outbox: outbox, markSent: markSent, take: take, dropReq: dropReq, deskPart: deskPart, reply: reply, renew: renew, keepSolo: keepSolo, S: S, on: on, start: start, use: useSoon, savePrefs: savePrefs, saveMe: saveMe, draft: draft, saveDraft: saveDraft, list: list, saveList: saveList, saveRequest: saveRequest, removeRequest: removeRequest, makeReal: makeReal, accept: accept, refuse: refuse, decide: decide, saveConfig: saveConfig, resetConfig: resetConfig,
    saveFound: saveFound, removeFound: removeFound, saveFix: saveFix, removeFix: removeFix, takeNews: takeNews, saveQuotes: saveQuotes, saveScan: saveScan, savePast: savePast, removePast: removePast, saveFocus: saveFocus, feedback: feedback, saveFeedback: saveFeedback, removeFeedback: removeFeedback, requests: requests, myRequests: myRequests, status: status, samples: samples, clearSamples: clearSamples, clone: clone };
})(window);
