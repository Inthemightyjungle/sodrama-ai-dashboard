/* Travel Scanner with Firebase: access keys, the line to the shared database, and HR's page for the keys.
   Nobody signs in. Firebase gives each device a random number, and the keys typed on a device decide what it opens:
     a department's key   the space that department shares. It is typed again to send a trip for real
     the HR key           the HR desk and Setup, for twelve hours
     the app link         for looking around. Plans stay on the device, and what is sent waits for HR as Temp
   A key is never kept on the device: not in the browser's storage, and not in the page once it has been used.
   js/where.js names the project. Without it, the app runs on its own (solo.js).
   This file only decides what to show. What each key may read and change is decided by firestore.rules, on Google's side. */
(function (root) {
  'use strict';
  var TS = root.TS, conf = root.TRAVEL_SCAN_CLOUD, C = TS.cost, U = TS.ui, DB = TS.store, A = TS.app, X = A.acts, st = TS.st, P = TS.setup, H = TS.share, K = TS.keys, doc = document, loc = root.location, nav = root.navigator;
  var esc = U.esc, icon = U.icon, plural = U.plural, LIB = 'vendor/firebase-13.4.0/firebase-', HOME = new URL('./', doc.baseURI).href, MIN = 6e4, HALF = 720 * MIN;
  var FA, FS, auth, db, lib = null, watched = false, up = false, ended = false, stop = [], code = null, first = false, made = '', later = '', g = { p: 'wait', err: '', note: '', busy: '', see: false };
  var me = { uid: '', team: '', hr: false, until: 0, next: '' }; // next: a department whose key was typed a moment ago, on the way into its space
  var sharp = !!(root.matchMedia && root.matchMedia('(hover: hover) and (pointer: fine)').matches);

  /* ---------- the line to Firebase ---------- */
  function part(n) { return import(new URL(LIB + n + '.js', HOME).href); }
  function load() {
    return lib || (lib = (async function () {
      var a = await part('app'), b = await Promise.all([part('auth'), part('firestore')]); FA = b[0]; FS = b[1];
      var app = a.initializeApp({ apiKey: conf.apiKey, authDomain: conf.authDomain, projectId: conf.projectId, appId: conf.appId });
      auth = FA.initializeAuth(app, { persistence: [FA.indexedDBLocalPersistence, FA.browserLocalPersistence] });
      db = FS.initializeFirestore(app, { localCache: FS.memoryLocalCache(), ignoreUndefinedProperties: true }); // nothing from the database is kept on the device
      if (conf.emulator) { FA.connectAuthEmulator(auth, conf.emulator.auth, { disableWarnings: true }); FS.connectFirestoreEmulator(db, conf.emulator.db[0], conf.emulator.db[1]); }
    })().catch(function (e) { lib = null; throw e; }));
  }
  /* this device's random number. It is only made once someone types a key or opens a link */
  async function connect() {
    await load(); await auth.authStateReady(); if (!auth.currentUser) await FA.signInAnonymously(auth); me.uid = auth.currentUser.uid; if (watched) return; watched = true;
    FA.onAuthStateChanged(auth, function (u) { if (!ended && (!u || u.uid !== me.uid)) { ended = true; loc.reload(); } }); // locked in another tab
  }
  function at(path) { return FS.doc(db, path); }
  function now() { return FS.serverTimestamp(); }
  function ms(t) { return t && t.toMillis ? t.toMillis() : +t || 0; }
  /* only these fields: [[['items', 'nab'], value], ...]. null takes a field away */
  function only(fields) { var data = {}; return { only: fields.map(function (f) { var o = data, p = f[0], i; for (i = 0; i < p.length - 1; i++) o = o[p[i]] = o[p[i]] || {}; o[p[i]] = f[1] == null ? FS.deleteField() : f[1]; return new (Function.prototype.bind.apply(FS.FieldPath, [null].concat(p)))(); }), data: data }; }
  var net = {
    me: me, now: now, lost: lost,
    doc: function (path, cb, err) { return listen(FS.onSnapshot(at(path), function (s) { if (s.metadata.fromCache && !s.exists()) return; cb(s.exists() ? s.data() : null); }, err)); },
    list: function (path, cb, err) {
      var q = path.split('?'), c = path.indexOf('*/') === 0 ? FS.collectionGroup(db, path.slice(2)) : FS.collection(db, q[0]); // "*" stands for every department, "?team" for documents of that kind
      return listen(FS.onSnapshot(q[1] ? FS.query(c, FS.where('kind', '==', q[1])) : c, function (s) { if (s.metadata.fromCache && !s.size) return; var o = {}; s.forEach(function (d) { o[d.id] = d.data(); }); cb(o); }, err));
    },
    once: async function (path) { var s = await FS.getDocFromServer(at(path)); return s.exists() ? s.data() : null; },
    set: function (path, data) { return FS.setDoc(at(path), data); },
    put: function (path, fields) { var f = only(fields); return FS.setDoc(at(path), f.data, { mergeFields: f.only }); },
    del: function (path) { return FS.deleteDoc(at(path)); },
    joined: function (n) { U.toast((later ? later + '. ' : '') + plural(n, 'trip') + ' from this device joined the shared list'); }
  };
  /* ---------- keys go by a plain request ----------
     Google's library remembers every document it has touched for as long as the page is open, and a key must not stay behind.
     The key is in the body, never in the address. */
  var DOCS = 'projects/' + (conf || {}).projectId + '/databases/(default)/documents';
  async function plainly(verb, body) {
    var e = conf.emulator, r = await root.fetch((e ? 'http://' + e.db[0] + ':' + e.db[1] : 'https://firestore.googleapis.com') + '/v1/' + DOCS + ':' + verb, { method: 'POST', headers: { Authorization: 'Bearer ' + await auth.currentUser.getIdToken(), 'Content-Type': 'application/json', 'X-Goog-Api-Key': conf.apiKey }, body: JSON.stringify(body), cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw { code: r.status === 403 ? 'permission-denied' : r.status === 429 ? 'resource-exhausted' : r.status >= 500 ? 'unavailable' : 'refused' }; return r.json();
  }
  function boxed(o) { var f = {}; for (var k in o) f[k] = typeof o[k] === 'number' ? { integerValue: String(o[k]) } : typeof o[k] === 'string' ? { stringValue: o[k] } : { mapValue: { fields: boxed(o[k]) } }; return f; }
  /* one change: the fields of a document, only: just these fields, stamp: the field that gets the database's own time */
  function change(path, o, only, stamp) { var w = { update: { name: DOCS + '/' + path, fields: boxed(o) } }; if (only) w.updateMask = { fieldPaths: only }; if (stamp) w.updateTransforms = [{ fieldPath: stamp, setToServerValue: 'REQUEST_TIME' }]; return w; }
  /* what does this key open? null: nothing */
  async function door(k) { var r = await quick(plainly('batchGet', { documents: [DOCS + '/doors/' + k] })), f = r[0] && r[0].found && r[0].found.fields; return f ? { kind: f.kind.stringValue, team: f.team.stringValue } : null; }
  /* put a key on this device. For a department's key and the HR key, with proof that it was typed just now */
  async function pass(field, k) { var o = {}, v = o[field] = { k: k }; if (field === 'team' || field === 'desk') { v.n = K.once(); v.p = await K.proof(k, v.n); } return quick(plainly('commit', { writes: [change('passes/' + me.uid, o, [field], v.n && field + '.at')] })); }
  /* a new HR key. It carries the next number, so the one before it ends in the same step. start: the start link that is used up with it */
  async function newHr(k, start) {
    if (nav.onLine === false) throw { code: 'offline' }; var n = ((await quick(net.once('app/keys'))) || {}).hr || 0, w = [change('doors/' + k, { kind: 'hr', team: '', gen: n + 1 }, null, 'at'), change('app/keys', { hr: n + 1 }, ['hr'])]; if (start) w.push({ delete: DOCS + '/doors/' + start }); return quick(plainly('commit', { writes: w }));
  }
  function listen(off) { stop.push(off); return off; }
  function hush() { stop.forEach(function (f) { f(); }); stop = []; }
  /* something we wait for on screen: no answer after a while is an answer too */
  function quick(p) { var t; return Promise.race([p, new Promise(function (ok, no) { t = setTimeout(function () { no({ code: 'slow' }); }, 15000); })]).then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; }); }

  /* ---------- what went wrong, in plain words ---------- */
  var OFF = 'No connection. Check your internet, then try again.', BAD = 'That key does not work. Check it, or ask HR for the new one.', FULL = 'The database has reached its free limit for today. It starts again at about 4 pm. Tell HR if this happens often.';
  var SAY = { slow: 'The connection is slow. Try again in a moment.', offline: OFF, unavailable: OFF, 'auth/network-request-failed': OFF, 'permission-denied': BAD, 'resource-exhausted': FULL, 'auth/too-many-requests': 'Many new devices opened the app from this network. Try again in an hour.', 'auth/operation-not-allowed': 'The app is not switched on yet. Ask whoever set it up.' };
  SAY['auth/quota-exceeded'] = SAY['auth/too-many-requests']; SAY['auth/admin-restricted-operation'] = SAY['auth/configuration-not-found'] = SAY['auth/operation-not-allowed'];
  function say(e) { return e && e.say || (nav.onLine === false || (e instanceof TypeError && /import|fetch|load/i.test(e.message)) ? OFF : SAY[e && e.code]) || 'That did not work. Try again in a moment.'; }

  /* ---------- what this device has opened. Never the keys themselves ---------- */
  var NOTE = 'travel-scan.open', WORD = 'travel-scan.say', mem = null;
  function note() { var o = mem; try { o = JSON.parse(root.localStorage.getItem(NOTE) || 'null') || mem; } catch (e) { /* a private window */ } o = o || {}; return { team: typeof o.team === 'string' ? o.team : '', desk: +o.desk || 0, link: !!o.link, look: !!o.look }; }
  function keepNote(n) { mem = n; try { root.localStorage.setItem(NOTE, JSON.stringify(n)); } catch (e) { /* the key is needed again next time */ } }
  /* start again with other keys. A short message comes along */
  function again(t, hash) { ended = true; try { if (t) root.sessionStorage.setItem(WORD, t); if (hash) root.history.replaceState(null, '', hash); } catch (e) { /* it opens without the message */ } loc.reload(); }
  function word() { var t = ''; try { t = root.sessionStorage.getItem(WORD) || ''; root.sessionStorage.removeItem(WORD); } catch (e) { /* none */ } return t; }
  function dn(id) { var d = up && A.dept(id); return d ? d.name : ''; }

  /* ---------- opening ---------- */
  var SHUT = 'The HR desk closes after 12 hours. Type the HR key to open it again.', NOLINK = 'That link does not work any more. Ask HR for the new one.', USED = 'That start link was used already. Ask whoever set up the app for a new one.', NEWHR = 'There is a new HR key. Type it to open the HR desk again.';
  async function begin() {
    code = K.readLink(loc.hash); if (code) try { root.history.replaceState(null, '', loc.pathname + loc.search); } catch (e) { /* the code stays in the address bar */ }
    var n = note(); later = word(); if (TS.solo) setTimeout(TS.solo.worker, 1500);
    if (!code && !n.team && !n.desk && !(n.link && n.look)) { show('key', later); load().catch(function () { /* tried again when someone types a key */ }); return; }
    show('wait'); try { await connect(); if (code) await byLink(n); else start(); } catch (e) { trouble(e); }
  }
  root.addEventListener('online', function () { if (g.p === 'offline') loc.reload(); });
  root.addEventListener('storage', function (e) { if (e.key !== NOTE || !up || ended) return; var n = note(); if (n.team !== me.team || !!n.desk !== me.hr) again(); }); // a key was typed in another tab
  /* a link from HR: the app link, or the one that makes the first HR key */
  async function byLink(n) {
    var c = code, d = await door(c.k);
    if (c.start) { if (!d || d.kind !== 'start') { show('key', '', USED); return; } await pass('start', c.k); show('start'); return; }
    if (n.team || n.desk) { start(); return; } if (!d || d.kind !== 'link') { n.link = n.look = false; keepNote(n); show('key', '', NOLINK); return; }
    await pass('link', c.k); n.link = true; keepNote(n); count(n); start();
  }
  function start() {
    var n = note(), hr = n.desk > Date.now() - HALF + MIN; if (n.desk && !hr) { n.desk = 0; keepNote(n); later = later || SHUT; }
    if (!n.team && !hr && !(n.link && n.look)) { show('key', later); return; }
    me.team = n.team; me.hr = hr; me.until = hr ? n.desk + HALF : 0; show('wait'); company();
  }
  /* the company's setup, then the app itself */
  var asked = false, setup, slow; // setup: undefined until the database answers, null until HR has loaded one
  function company() {
    if (asked) { ready(); return; } asked = true; slow = setTimeout(function () { if (setup === undefined) show(nav.onLine === false ? 'offline' : 'slow'); }, 12000);
    net.doc('app/setup', function (d) {
      clearTimeout(slow); setup = null; try { setup = d && JSON.parse(d.j); } catch (e) { /* the same as none */ } if (!up) { ready(); return; }
      if (setup && setup.at !== P.at) try { P.apply(setup); DB.reload(); st.setup = null; U.toast('HR has updated the setup'); } catch (e) { /* keep the one we have */ }
    }, lost);
  }
  function ready() { if (up || setup === undefined) return; try { if (!setup) throw 0; P.apply(setup); } catch (e) { first = me.hr; show(me.hr ? 'load' : 'soon'); return; } open(); }
  function open() {
    TS.net = net; up = true; doc.getElementById('app').innerHTML = ''; if (me.hr && (first || (!me.team && loc.hash.length < 2))) try { root.history.replaceState(null, '', first ? '#setup' : '#hr'); } catch (e) { /* it opens on the first page */ }
    TS.boot(); if (later) U.toast(later); watch(); var seen = null, mark = function (d) { var a = d.at || {}; return JSON.stringify([me.team && a[me.team], me.hr && d.hr, !me.team && !me.hr && a['*link']]); };
    net.doc('app/keys', function (d) { var a = mark(d || {}); if (seen !== null && a !== seen) changed(); seen = a; }, lost); // HR replaced a key
  }
  /* the HR desk closes by itself. Ten minutes before that, it says so */
  var bell = [];
  function watch() {
    bell.forEach(clearTimeout); bell = []; if (!me.hr) return; var t = me.until - Date.now();
    bell = [setTimeout(function () { A.paint(); }, Math.max(0, t - 10 * MIN) + 50), setTimeout(function () { var n = note(); n.desk = 0; keepNote(n); again(SHUT); }, Math.max(0, t - MIN / 2))];
  }

  /* ---------- the database said no ---------- */
  async function works(path) { try { await quick(net.once(path)); return true; } catch (e) { if (e && e.code === 'permission-denied') return false; throw e; } }
  /* which key stopped working? Forget that one, and say so */
  async function stale() {
    var n = note(), t = '', d = dn(n.team);
    if (n.desk && (n.desk < Date.now() - HALF + MIN || !await works('guests/-'))) { t = n.desk < Date.now() - HALF + MIN ? SHUT : NEWHR; n.desk = 0; }
    if (n.team && !await works('teams/' + n.team + '/notes/focus')) { t = (d ? d + ' has' : 'There is') + ' a new access key. Ask HR for it, then type it here.'; n.team = ''; n.look = false; }
    if (n.link && !n.team && !n.desk && !await works('app/keys')) { t = t || 'That link no longer works. Ask HR for the new one.'; n.link = n.look = false; }
    if (t) keepNote(n); return t;
  }
  async function changed() { if (ended) return; try { var t = await stale(); if (t && !ended) again(t); } catch (e) { /* the lines to the database tell us soon */ } }
  async function lost(e) {
    if (ended) return; ended = true; if (root.console && !(e && /denied|exhausted/.test(e.code))) console.error(e);
    if (e && e.code === 'resource-exhausted') { hush(); up = false; show('full'); return; }
    try { var t = await stale(); if (t) { again(t); return; } } catch (x) { /* no answer: just start again */ }
    var k = 'travel-scan.again', last = 0; try { last = +root.sessionStorage.getItem(k) || 0; root.sessionStorage.setItem(k, Date.now()); } catch (x) { last = Date.now(); } // but never in circles
    setTimeout(function () { if (Date.now() - last > MIN) loc.reload(); else { hush(); up = false; show('trouble'); } }, 900);
  }

  /* ---------- typing a key ---------- */
  /* someone typed a key: what does it open? Put that on this device. want: it has to be the key of this department */
  async function use(text, want) {
    var l = K.readLink(text), k = l ? l.k : K.tidy(text), d, n, f, r; if (!k) throw { say: String(text || '').trim() ? 'That is not a whole key. It has at least 12 letters and numbers.' : 'Type your access key.' };
    if (nav.onLine === false) throw { code: 'offline' }; await quick(connect()); d = await door(k); if (!d) throw { say: l ? NOLINK : BAD };
    if (want && (d.kind !== 'team' || d.team !== want)) throw { say: d.kind === 'team' ? 'That key is for ' + (dn(d.team) || 'another department') + '. This needs the key of ' + dn(want) + '.' : 'That is not the key of ' + dn(want) + '.' };
    f = { team: 'team', hr: 'desk', link: 'link', start: 'start' }[d.kind]; await pass(f, k); n = note(); r = { kind: d.kind, team: d.team }; if (f === 'start') code = { k: k, start: true };
    if (f === 'team') { if (n.team !== d.team) r.waiting = await adopt(d.team); n.team = d.team; } if (f === 'desk') { n.desk = Date.now(); me.until = n.desk + HALF; } if (f === 'link') n.link = n.look = true;
    if (f !== 'start') { keepNote(n); await count(n); } return r;
  }
  /* HR sees how many devices use a key, and when it was last typed. Never which key a device has */
  function count(n) { return quick(net.set('seen/' + me.uid, { team: n.team, hr: !!n.desk, at: now() })).catch(function () { /* only a count */ }); }
  /* what this device sent as Temp counts once it has the key. A trip the department sent itself stays as it is */
  async function adopt(team) {
    var d = await quick(net.once('guests/' + me.uid)), it = (d && d.items) || {}, gone = [], out = { n: 0, had: 0 }, k, r, old;
    for (k in it) {
      r = TS.box.clean(it[k], k); if (!r || r.dept !== team || it[k].s === 'no') continue; gone.push([['items', k], null]); if (it[k].s) continue;
      old = await quick(net.once('teams/' + team + '/trips/' + k)); if (old && !old.temp) { out.had++; continue; } r.ts = H.after(Date.now(), old && old.ts); await quick(net.set('teams/' + team + '/trips/' + k, r)); out.n++;
    }
    if (gone.length) await quick(net.put('guests/' + me.uid, gone.concat([[['at'], now()]]))); return out;
  }

  /* ---------- the pages before the app opens ---------- */
  function keyIn(id, label, act) {
    return '<label class="fld" for="' + id + '">' + label + '</label><div class="gin"><input class="in keyin' + (g.see ? ' seen' : '') + '" id="' + id + '" name="key" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="2000" placeholder="XXXX-XXXX-XXXX"' + (act ? ' data-enter="' + act + '"' : '') + '>'
      + '<button type="button" class="lnk see" data-act="gsee" aria-pressed="' + g.see + '">' + (g.see ? 'Hide' : 'Show') + '</button></div>';
  }
  function btn(act, label, solid, ic) { return '<button type="button" class="btn' + (solid ? ' solid' : '') + '" data-act="' + act + '"' + (g.busy ? ' disabled' : '') + '>' + (g.busy && solid ? '<span class="spin"></span>' + g.busy : (ic ? icon(ic) : '') + label) + '</button>'; }
  function link(act, label) { return '<button type="button" class="lnk" data-act="' + act + '"' + (g.busy ? ' disabled' : '') + '>' + label + '</button>'; }
  function line2(t, bad) { return t ? '<p class="' + (bad ? 'err" role="alert">' + icon('info') : 'note" role="status">' + icon('info')) + '<span>' + esc(t) + '</span></p>' : ''; }
  function big(k) { return '<p class="bigkey" translate="no">' + esc(K.show(k)) + '</p>'; }
  var PAGE = {
    wait: function () { return '<p class="scan" role="status"><span class="spin"></span>Opening Travel Scanner</p>'; },
    key: function () {
      var n = note(); return '<h1 tabindex="-1">Enter your access key</h1><p>HR has one for each department. It opens your department\u2019s trips.</p>' + line2(g.note) + '<form data-form="key" novalidate>' + keyIn('g-key', 'Access key') + line2(g.err, true) + '<button type="submit" class="btn solid xl"' + (g.busy ? ' disabled' : '') + '>' + (g.busy ? '<span class="spin"></span>' + g.busy : 'Open') + '</button></form>'
        + '<div class="gl">' + (n.link ? link('glook', 'No key yet? Look around first') : '<span>No key? Ask HR.</span>') + '</div>';
    },
    start: function () { return '<h1 tabindex="-1">Make the HR key</h1><p>HR types it to open the HR desk. Whoever has it sees every department\u2019s budget, so keep it inside HR.</p>' + line2(g.err, true) + '<div class="gb">' + btn('gmake', 'Make the HR key', true, 'key') + '</div>'; },
    made: function () { return '<h1 tabindex="-1">This is the HR key</h1><p>Save it now, for example in your password manager. It is not shown again.</p>' + big(made) + line2(g.err, true) + '<div class="gb">' + btn('gcopy', 'Copy it', false, 'copy') + btn('gsaved', 'I have saved it', true) + '</div>'; },
    soon: function () { return '<h1 tabindex="-1">Almost ready</h1><p>HR is still setting up Travel Scanner. This page opens by itself when they finish.</p><div class="gl">' + link('gkey', 'Enter an access key') + '</div>'; },
    load: function () { return '<h1 tabindex="-1">Load your company\u2019s setup</h1><p>The setup file holds your departments, goals, rates and past trips. You only do this once.</p>' + line2(g.err, true) + '<div class="gb">' + btn('cload', 'Choose the setup file', true, 'file') + btn('csample', 'Try it with a sample company') + '</div>'; },
    offline: function () { return '<h1 tabindex="-1">No connection</h1><p>Travel Scanner needs the internet to open your department\u2019s plans. This page opens by itself when you are back online.</p><div class="gb">' + btn('gretry', 'Try again', true, 'refresh') + '</div>'; },
    slow: function () { return '<h1 tabindex="-1">Still trying</h1><p>The connection is slow, or this network blocks Google\u2019s database. Try another network if this takes long.</p><div class="gb">' + btn('gretry', 'Try again', true, 'refresh') + '</div>'; },
    full: function () { return '<h1 tabindex="-1">Closed until 4 pm</h1><p>' + FULL + '</p><div class="gb">' + btn('gretry', 'Try again', true, 'refresh') + '</div>'; },
    trouble: function () { return '<h1 tabindex="-1">That did not open</h1><p>' + (g.err ? esc(g.err) : 'Try again. If it keeps happening, tell HR.') + '</p><div class="gb">' + btn('gretry', 'Try again', true, 'refresh') + btn('gforget', 'Use another key') + '</div>'; }
  };
  function draw() {
    if (up) return; doc.title = 'Travel Scanner';
    U.render(doc.getElementById('app'), '<div class="sky" data-k="sky" aria-hidden="true"><img src="img/sky.jpg" alt=""></div><main id="main" class="gate" data-k="gate"><section class="glass gc" data-k="g-' + g.p + '"><div class="gm">' + icon('brand', 'mark') + '<span>Travel Scanner</span></div>' + PAGE[g.p]() + '</section></main>');
  }
  function show(p, n, e) {
    var was = g.p; g.p = p; g.note = n || ''; g.err = e || ''; g.busy = ''; g.see = false; if (p === 'key') later = ''; draw(); if (was === p || p === 'wait') return;
    var i = sharp && doc.querySelector('.gate input'), h = i || doc.querySelector('.gate h1'); if (h) h.focus({ preventScroll: true }); // on a phone the keyboard waits until someone taps
  }
  function trouble(e) { if (root.console && !(e && e.code)) console.error(e); if (e && e.code === 'resource-exhausted') { show('full'); return; } if (say(e) === OFF) { show('offline'); return; } if (e && e.code === 'slow') { show('slow'); return; } show('trouble', '', say(e)); }
  async function busy(label, fn) { if (g.busy) return; g.busy = label; g.err = g.note = ''; draw(); try { await fn(); } catch (e) { g.busy = ''; if (e && e.code === 'resource-exhausted') { show('full'); return; } g.err = say(e); draw(); } }
  function typedIn(id) { var i = doc.getElementById(id); return i ? i.value : ''; }
  var FORM = {
    key: function () { var v = typedIn('g-key'); busy('Opening', async function () { var r = await use(v); if (r.kind === 'start') { show('start'); return; } later = r.waiting && r.waiting.n ? 'What you sent as Temp is a real request now' : ''; asked ? again(later) : start(); }); },
    ckey: async function () {
      var m = st.modal, v = typedIn('c-key'), r, w; if (!m || m.busy) return; m.busy = true; m.err = ''; A.paint();
      try { r = await use(v); } catch (e) { m.busy = false; m.err = say(e); A.paint(); return; } m.busy = false;
      if (r.kind === 'link' || r.kind === 'start') { m.err = 'That is a link, not a key. Type the key of a department, or the HR key.'; A.paint(); return; }
      if ((r.kind === 'hr' && me.hr) || r.team === me.team && r.team) { if (r.kind === 'hr') watch(); st.modal = null; U.toast(r.kind === 'hr' ? 'The HR desk stays open until ' + clock(me.until) : dn(r.team) + ' is open already'); A.paint(); return; }
      if (me.team) await DB.flush(); w = r.waiting || { n: 0 }; again(r.kind === 'hr' ? 'The HR desk is open' : w.n ? 'What you sent as Temp is a real request now' : dn(r.team) + '\u2019s space is open', r.kind === 'hr' ? '#hr' : w.n ? '#requests' : loc.hash === '#past' ? '#past' : '#list');
    }
  };
  doc.addEventListener('submit', function (e) { var f = e.target.getAttribute('data-form'); if (!f || !FORM[f]) return; e.preventDefault(); FORM[f](); });
  doc.addEventListener('input', function (e) { if (e.target.name !== 'key') return; if (!up) { if (g.err) { g.err = ''; draw(); } } else if (st.modal && st.modal.err) { st.modal.err = ''; A.paint(); } });
  X.gsee = function (b) { g.see = !g.see; if (up) A.draw(); else draw(); var i = b.parentNode.querySelector('input'); if (i) i.focus(); };
  X.glook = function () { busy('Opening', async function () { await quick(connect()); var n = note(); n.look = true; keepNote(n); start(); }); };
  X.gkey = function () { var n = note(); n.look = false; keepNote(n); hush(); asked = false; show('key'); }; X.gretry = function () { loc.reload(); }; X.gforget = function () { keepNote({ link: note().link }); loc.reload(); };
  /* the first HR key. It is shown first, and only counts once someone has saved it. The start link is used up in that same step, so it makes one key and never a second */
  X.gmake = function () { made = K.make('hr'); show('made'); };
  X.gsaved = function () {
    busy('Opening', async function () {
      try { await newHr(made, code.k); } catch (e) { if (!e || e.code !== 'permission-denied') throw e; if (!await door(made)) { made = ''; code = null; show('key', '', USED); return; } } // pressed again after a lost answer: then this key is there already
      await use(made); made = ''; code = null; start();
    });
  };
  X.gcopy = function () { copy(K.show(made), 'Copied. Save it somewhere safe'); };
  async function copy(t, said) { U.toast(await U.copy(t) ? said : 'This browser blocked copying.'); }

  /* ---------- keys while the app is open ---------- */
  function clock(t) { return new Date(t).toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit' }); }
  function bar() { return '<button type="button" class="rnd me" data-k="me" data-act="cme" aria-label="Access keys on this device" title="Access keys">' + icon('key') + '</button>'; }
  function under() { return DB.S.guest && !me.hr ? '<button type="button" class="btn" data-act="ckey">' + icon('key') + 'Enter your access key</button>' : ''; }
  function line() { // one line above the page when something needs attention
    var o = function (ic, t, b) { return '<p class="cline" role="' + (ic === 'alert' ? 'alert' : 'status') + '" data-k="cline">' + icon(ic) + '<span>' + t + '</span>' + (b || '') + '</p>'; };
    if (DB.S.offline) return o('info', 'No connection. Your changes are sent when you are back online, so keep this page open.'); if (DB.S.unsaved) return o('alert', 'Your last change did not save. Make it again, or reload the page.'); if (DB.S.late) return o('info', 'This is taking a while. Your network may be slow.');
    return me.hr && me.until - Date.now() < 10 * MIN ? o('clock', 'The HR desk closes at ' + clock(me.until) + '.', '<button type="button" data-act="ckey">Keep it open</button>') : '';
  }
  /* a page that opens with a key this device does not have */
  function closed(h, t) { return '<section class="pane empty" style="margin-top:60px"><h1 tabindex="-1">' + h + '</h1><p>' + t + '</p><button type="button" class="btn solid" data-act="ckey">' + icon('key') + 'Enter the key</button></section>'; }
  function form(m, label) { return '<form data-form="ckey" class="kform" novalidate>' + keyIn('c-key', label) + line2(m.err, true) + '<div class="dlg-f"><button type="submit" class="btn solid"' + (m.busy ? ' disabled' : '') + '>' + (m.busy ? '<span class="spin"></span>Opening' : 'Open') + '</button></div></form>'; }
  function dlg(m) {
    if (m.t === 'cloud-key') { var d = A.dept(), plans = DB.S.guest && d && (A.entries(st.fy).length || DB.myRequests().length); return A.dlgHead('Enter your access key', 'Your department\u2019s key opens the list you share. The HR key opens the HR desk.') + form(m, 'Access key') + (plans ? '<p class="note">' + icon('info') + '<span>With the key of ' + esc(d.name) + ', what you planned here joins the shared list.</span></p>' : ''); }
    if (m.t === 'cloud-me') return A.dlgHead('This device', 'What the keys typed here have opened.') + '<dl class="cme"><div><dt>Department</dt><dd>' + esc(dn(me.team) || 'None yet') + '</dd></div><div><dt>HR desk</dt><dd>' + (me.hr ? 'Open until ' + clock(me.until) : 'Closed') + '</dd></div></dl>' + form(m, 'Add another key') + '<div class="lockr"><span>' + icon('lock') + 'Shared computer? Lock it when you leave.</span><button type="button" class="btn" data-act="cleave">Lock this device</button></div>';
    if (m.t === 'cloud-hr') return A.dlgHead('The new HR key', 'Everyone in HR needs it. The old one stops working when you press the button below.') + big(m.k) + line2(m.err, true) + '<div class="dlg-f"><button type="button" class="btn" data-act="khrcopy">' + icon('copy') + 'Copy it</button><button type="button" class="btn solid" data-act="khryes"' + (m.busy ? ' disabled' : '') + '>' + (m.busy ? '<span class="spin"></span>One moment' : 'I have saved it') + '</button></div>';
    return '';
  }
  X.cme = function () { g.see = false; st.modal = { t: DB.S.guest && !me.hr ? 'cloud-key' : 'cloud-me' }; A.paint(); };
  X.ckey = function () { g.see = false; st.modal = { t: 'cloud-key' }; A.draw(); var i = sharp && doc.getElementById('c-key'); if (i) i.focus(); };
  /* forget every key typed here, and what was planned here without one */
  X.cleave = async function () {
    st.modal = null; A.draw(); try { await Promise.race([DB.flush(), new Promise(function (ok) { setTimeout(ok, 2500); })]); } catch (e) { /* lock it anyway */ }
    ended = true; try { await quick(Promise.all([net.del('seen/' + me.uid).catch(function () { /* it had nothing open */ }), net.del('passes/' + me.uid)])); } catch (e) { /* without the note below, this browser cannot use it either */ } hush(); up = false; mem = null;
    try { root.localStorage.removeItem(NOTE); root.localStorage.removeItem('travel-scan.' + (TS.data.ORG.id || 'sample')); } catch (e) { /* nothing kept */ } try { await FA.signOut(auth); await FS.terminate(db); } catch (e) { /* the reload clears the rest */ } loc.replace(HOME);
  };

  /* ---------- the key in the Send window ---------- */
  var typedAt = 0; // when a key was last typed to send something. The database keeps its own clock: ten minutes
  function minutes() { return Math.max(0, Math.ceil((typedAt + 9 * MIN - Date.now()) / MIN)); }
  function ask(m, team, real) {
    var left = me.team === team ? minutes() : 0; if (left) return '<p class="note">' + icon('key') + '<span>Your key is still open for ' + plural(left, 'more minute') + '.</span></p>';
    var t = m.temp ? '' : real ? 'HR has this trip already, so a change needs the key.' : 'Without the key it goes as Temp: not in the budget, and removed after 14 days.'; if (!me.team) t += ' With the key, your list joins the one ' + esc(dn(team)) + ' shares.';
    return '<div class="kask">' + keyIn('s-key', 'Access key for ' + esc(dn(team)), 'sendall') + (t ? '<p class="lbl">' + t + '</p>' : '') + '</div>';
  }
  /* before trips go out for real. Throws { say } when the key is not right */
  async function unlock(team) { if (me.team === team && minutes()) return null; try { var r = await use(typedIn('s-key'), team); typedAt = Date.now(); if (me.team !== team) me.next = team; return r; } catch (e) { throw { say: say(e) }; } }
  /* after sending. A device that has just typed its first key goes on in the department's space */
  function moved(t, hash) { if (!me.next) return false; again(t, hash); return true; }

  /* ---------- HR's page for the keys ---------- */
  var kk = { on: false, team: null, link: null, seen: {}, see: {}, busy: false }; // the HR key is not in here: nobody can read it back
  function doors(kind, team) { var D = kk[kind] || {}; return Object.keys(D).filter(function (k) { return !team || D[k].team === team; }).sort(function (a, b) { return (ms(D[b].at) || 9e15) - (ms(D[a].at) || 9e15); }); }
  /* devices that fit, and typed a key after the given moment */
  function used(fit, since) { var o = { n: 0, last: 0 }, u, s, t; for (u in kk.seen) { s = kk.seen[u]; t = ms(s.at) || Date.now(); if (fit(s) && t >= since) { o.n++; o.last = Math.max(o.last, t); } } return o; }
  function usedBy(team) { var k = doors('team', team)[0]; return used(function (s) { return s.team === team; }, k ? ms(kk.team[k].at) - 5e3 : 9e15); }
  function rnd(act, id, ic, label, on) { return '<button type="button" class="rnd" data-act="' + act + '" data-id="' + esc(id) + '" aria-label="' + esc(label) + '" title="' + esc(label.split(' for ')[0]) + '"' + (on == null ? '' : ' aria-pressed="' + on + '"') + '>' + icon(ic) + '</button>'; }
  function keyRow(d) {
    var k = doors('team', d.id)[0], u = k && usedBy(d.id), see = k && kk.see[k], nm = esc(d.name);
    return '<li data-k="ky-' + esc(d.id) + '">' + icon(d.icon || 'people') + '<span class="kyw"><b>' + nm + '</b><small>' + (k ? '<span class="kyc" translate="no">' + esc(see ? K.show(k) : K.hide(k)) + '</span> <span>' + (u.n ? plural(u.n, 'device') + ', typed ' + C.fmtDate(C.ds(new Date(u.last || Date.now())), true) : 'Not used yet') + '</span>' : 'No key yet') + '</small></span><span class="kyb">'
      + (k ? rnd('kshow', k, 'eye', (see ? 'Hide' : 'Show') + ' the key for ' + d.name, !!see) + rnd('knew', d.id, 'refresh', 'New key for ' + d.name) + '<button type="button" class="btn" data-act="kcopy" data-id="' + esc(d.id) + '">' + icon('copy') + 'Copy message</button>' : '<button type="button" class="btn" data-act="kone" data-id="' + esc(d.id) + '">' + icon('key') + 'Make a key</button>') + '</span></li>';
  }
  function keys() {
    if (!kk.on) { kk.on = true; ['team', 'link'].forEach(function (t) { net.list('doors?' + t, function (o) { kk[t] = o; A.paint(); }, lost); }); net.list('seen', function (o) { kk.seen = o; A.paint(); }, lost); }
    var D = A.cfg().depts, none = D.filter(function (d) { return !doors('team', d.id).length; }), old = doors('team').filter(function (k) { return !A.dept(kk.team[k].team); }), lk = doors('link')[0], u = lk ? used(function (s) { return !s.team && !s.hr; }, ms(kk.link[lk].at) - 5e3) : { n: 0 }, h = used(function (s) { return s.hr; }, Date.now() - HALF);
    return '<section class="blk" data-k="keys"><h2>Access keys</h2><p class="sub">Give each department its key. It opens the list they share, and they type it again to send a trip for real. Nobody signs in.</p>'
      + (!kk.team || !kk.link ? '<p class="scan"><span class="spin"></span>Loading the keys</p>' : (none.length > 1 ? '<div class="pane kall"><span><b>' + (none.length === D.length ? 'No department has a key yet' : none.length + ' departments have no key yet') + '</b><small>You can make a new one for any department later.</small></span><button type="button" class="btn solid" data-act="kall"' + (kk.busy ? ' disabled' : '') + '>' + (kk.busy ? '<span class="spin"></span>Making them' : icon('key') + 'Make ' + none.length + ' keys') + '</button></div>' : '')
        + '<ul class="pane kys">' + D.map(keyRow).join('') + old.map(function (k) { return '<li data-k="ko-' + k + '">' + icon('alert') + '<span class="kyw"><b>' + esc(kk.team[k].team) + '</b><small>This department is no longer in the setup, but its key still works.</small></span><span class="kyb"><button type="button" class="btn" data-act="kdrop" data-id="' + k + '">' + icon('trash') + 'Remove the key</button></span></li>'; }).join('') + '</ul>'
        + '<ul class="pane kys"><li data-k="ky-link">' + icon('link') + '<span class="kyw"><b>App link</b><small>For everyone else. They can look around, and what they send is marked Temp.' + (u.n ? ' Opened on ' + plural(u.n, 'device') + '.' : '') + '</small></span><span class="kyb">' + (lk ? rnd('klinknew', '', 'refresh', 'New app link') : '') + '<button type="button" class="btn" data-act="klink">' + icon('copy') + 'Copy link</button></span></li>'
        + '<li data-k="ky-hr">' + icon('lock') + '<span class="kyw"><b>HR key</b><small>Opens the HR desk and this page for 12 hours at a time.' + (h.n > 1 ? ' Open on ' + plural(h.n, 'device') + ' now.' : '') + '</small></span><span class="kyb"><button type="button" class="btn" data-act="khr">' + icon('refresh') + 'New HR key</button></span></li></ul>') + '</section>';
  }
  function letter(d, k) { return 'Hi, you can now plan ' + d.name + '\u2019s work trips for next year in Travel Scanner.\n\n1. Open ' + HOME + '\n2. Type your access key: ' + K.show(k) + '\n\nThe key opens one list that everyone in ' + d.name + ' shares. You type it again each time you send a trip to HR. Please keep it inside ' + d.name + '.'; }
  async function save(fn, said) { try { await quick(fn()); if (said) U.toast(said); return true; } catch (e) { U.toast(e && e.code === 'permission-denied' ? 'That did not save. Type the HR key again.' : 'That did not save. Try again.'); return false; } }
  function newDoor(kind, team) { var k = K.make(kind); return net.set('doors/' + k, { kind: kind, team: team || '', at: now() }).then(function () { return k; }); }
  /* a new key in the place of the old one. Open apps notice, because app/keys says which key changed */
  async function rotate(kind, team) {
    var k = K.make(kind), b = FS.writeBatch(db), f = only([[['at', kind === 'team' ? team : '*link'], Date.now()]]); b.set(at('doors/' + k), { kind: kind, team: team || '', at: now() });
    doors(kind, team).slice(0, 4).forEach(function (x) { b.delete(at('doors/' + x)); }); b.set(at('app/keys'), f.data, { mergeFields: f.only }); await b.commit(); return k;
  }
  X.kshow = function (b) { kk.see[b.dataset.id] = !kk.see[b.dataset.id]; A.paint(); };
  X.kone = function (b) { save(function () { return newDoor('team', b.dataset.id); }, 'Key made. Copy the message and send it'); };
  X.kall = async function () {
    if (kk.busy) return; kk.busy = true; A.paint(); var L = A.cfg().depts.filter(function (d) { return !doors('team', d.id).length; });
    await save(function () { return Promise.all(L.map(function (d) { return newDoor('team', d.id); }).concat(doors('link').length ? [] : [newDoor('link')])); }, plural(L.length, 'key') + ' made. Send each department its message'); kk.busy = false; A.paint();
  };
  X.kcopy = function (b) { var d = A.dept(b.dataset.id), k = doors('team', d.id)[0]; if (k) copy(letter(d, k), 'Copied. Send it to ' + d.name + ' only'); };
  X.knew = function (b) { var d = A.dept(b.dataset.id), n = usedBy(d.id).n; st.modal = { t: 'confirm', title: 'Make a new key for ' + d.name + '?', text: 'The old key stops working at once' + (n ? ', and ' + plural(n, 'device has', 'devices have') + ' to type the new one' : '') + '. The list and the trips stay.', act: 'knewyes', yes: 'Make a new key', id: d.id }; A.paint(); };
  X.knewyes = async function (b) { var id = b.dataset.id, k; st.modal = null; A.paint(); if (await save(async function () { k = await rotate('team', id); }, 'New key made. Send it to ' + A.dept(id).name)) { kk.see[k] = true; A.paint(); } };
  X.kdrop = function (b) { var k = b.dataset.id, t = kk.team[k].team, f = only([[['at', t], Date.now()]]); save(function () { var w = FS.writeBatch(db); w.delete(at('doors/' + k)); w.set(at('app/keys'), f.data, { mergeFields: f.only }); return w.commit(); }, 'Key removed'); };
  X.klink = async function () { var k = doors('link')[0]; if (!k && !await save(async function () { k = await newDoor('link'); })) return; copy(K.link(HOME, k), 'App link copied'); };
  X.klinknew = function () { st.modal = { t: 'confirm', title: 'Make a new app link?', text: 'The old link stops working at once. People with an access key notice nothing.', act: 'klinkyes', yes: 'Make a new link' }; A.paint(); };
  X.klinkyes = async function () { var k; st.modal = null; A.paint(); if (await save(async function () { k = await rotate('link'); })) copy(K.link(HOME, k), 'New app link copied'); };
  /* the HR key: the new one is shown first. It only starts to work, and the old one only stops, once someone has saved it */
  X.khr = function () { st.modal = { t: 'cloud-hr', k: K.make('hr') }; A.paint(); };
  X.khrcopy = function () { copy(K.show(st.modal.k), 'Copied. Save it somewhere safe'); };
  X.khryes = async function () {
    var m = st.modal; if (m.busy) return; m.busy = true; m.err = ''; ended = true; A.paint(); // the lines to the database close for a moment, with the old key
    try { await newHr(m.k); await use(m.k); again('The old HR key no longer works', '#setup'); } catch (e) {
      if (e && e.code === 'offline') { m.busy = ended = false; m.err = OFF; A.paint(); return; } // nothing was sent
      again('The HR key is still the same. Try again in a moment.', '#setup'); // a lost answer, or someone in HR was faster. If there is a new key, starting again finds out and asks for it
    }
  };

  /* ---------- the company's setup, as a file ---------- */
  function setupFile() { return '<section class="blk" data-k="cfile"><h2>Setup file</h2><p class="sub">Your departments, goals, rates and past trips in one file. No keys, and no requests.</p><div class="pane shr"><div class="shr-r">' + icon('download') + '<span><b>Save a copy</b><small>Before a big change, or to start another year</small></span><button type="button" class="btn" data-act="csave">Save</button></div><div class="shr-r">' + icon('file') + '<span><b>Load a setup file</b><small>It replaces the setup for everyone</small></span><button type="button" class="btn" data-act="cload">Choose the file</button></div></div></section>'; }
  function pack() { var S = DB.S, p = P.pack ? P.clone(P.pack) : { v: 1, id: 'company', org: {} }; p.v = 1; p.at = Date.now(); p.cfg = P.clone(S.cfg); p.past = P.clone(S.past); delete p.fb; return p; }
  X.csave = function () { TS.send.save(JSON.stringify(pack(), null, 1) + '\n', TS.send.safeName(P.named('travel setup') + ' ' + C.fmtDate(A.TODAY)) + '.json', 'application/json'); U.toast('Saved to your downloads'); };
  /* store a setup. Past trips have their own place, because HR adds to them all year. They go one by one: Google limits how much a single step may look up */
  async function keep(p) {
    var q = P.clone(p), past = q.past || {}, b = FS.writeBatch(db), L; delete q.past; delete q.fb; q.at = Date.now();
    L = Object.keys(past).slice(0, 300).filter(function (k) { return past[k] && past[k].name && !(up && DB.S.past[k]); }); await Promise.all(L.map(function (k) { var t = past[k]; t.id = k; return net.set('past/' + k, t); }));
    b.set(at('app/setup'), { j: JSON.stringify(q), at: q.at }); if (up && DB.S.hasCfg) b.delete(at('app/config')); await b.commit();
  }
  var inp = doc.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.hidden = true; inp.id = 'cs-in'; inp.setAttribute('aria-hidden', 'true'); doc.body.appendChild(inp);
  X.cload = function () { inp.value = ''; inp.click(); };
  inp.onchange = async function () {
    var f = inp.files[0], p, bad = 'That is not a Travel Scanner setup file. It ends in .json.'; if (!f) return; if (!up) { g.err = ''; g.busy = 'Loading'; draw(); }
    try { p = JSON.parse(await f.text()); if (!p || p.v !== 1 || !p.cfg || !Array.isArray(p.cfg.depts) || !p.cfg.depts.length) throw 0; } catch (e) { if (up) U.toast(bad); else { g.busy = ''; g.err = bad; draw(); } return; }
    if (up) { st.modal = { t: 'confirm', title: 'Load this setup for everyone?', text: 'It has ' + plural(p.cfg.depts.length, 'department') + '. Departments, goals and rates are replaced. Keys, lists and requests stay.', act: 'cloadyes', yes: 'Load it', p: p }; A.paint(); return; }
    try { await keep(p); } catch (e) { g.busy = ''; g.err = 'That did not save. Try again.'; draw(); }
  };
  X.cloadyes = async function () { var p = st.modal.p; st.modal = null; A.paint(); try { await keep(p); } catch (e) { U.toast('That did not save. Try again.'); } };
  X.csample = function () { busy('Loading', function () { return keep({ v: 1, id: 'sample', org: {}, cfg: TS.data.CONFIG }); }); };

  TS.cloud = { on: !!conf, begin: begin, bar: bar, under: under, line: line, dlg: dlg, closed: closed, ask: ask, unlock: unlock, moved: moved, say: say, forgetTime: function () { typedAt = 0; }, keys: keys, setupFile: setupFile };
})(window);
