/* Travel Scanner with Firebase: signing in, the people list, and the line to the shared database.
   js/where.js names the project. Without it, the app runs on its own (solo.js).
   This file only decides what to show. What each person may read and change is decided by firestore.rules, on Google's side. */
(function (root) {
  'use strict';
  var TS = root.TS, conf = root.TRAVEL_SCAN_CLOUD, C = TS.cost, U = TS.ui, DB = TS.store, A = TS.app, X = A.acts, st = TS.st, P = TS.setup, H = TS.share, doc = document, loc = root.location, nav = root.navigator;
  var esc = U.esc, icon = U.icon, plural = U.plural, LIB = 'vendor/firebase-13.4.0/firebase-', HOME = new URL('./', doc.baseURI).href;
  var FA, FS, auth, db, who = null, card = null, up = false, stop = [], g = { p: 'wait', email: '', err: '', note: '', busy: '', see: false };
  var sharp = !!(root.matchMedia && root.matchMedia('(hover: hover) and (pointer: fine)').matches);

  /* ---------- the line to Firebase ---------- */
  function part(n) { return import(new URL(LIB + n + '.js', HOME).href); }
  async function load() {
    var a = await part('app'), b = await Promise.all([part('auth'), part('firestore')]); FA = b[0]; FS = b[1];
    var app = a.initializeApp({ apiKey: conf.apiKey, authDomain: conf.authDomain, projectId: conf.projectId, appId: conf.appId });
    auth = FA.initializeAuth(app, { persistence: [FA.indexedDBLocalPersistence, FA.browserLocalPersistence] }); auth.languageCode = 'en';
    db = FS.initializeFirestore(app, { localCache: FS.memoryLocalCache(), ignoreUndefinedProperties: true }); // nothing from the database is kept on the device
    if (conf.emulator) { FA.connectAuthEmulator(auth, conf.emulator.auth, { disableWarnings: true }); FS.connectFirestoreEmulator(db, conf.emulator.db[0], conf.emulator.db[1]); }
  }
  function at(path) { return FS.doc(db, path); }
  function now() { return FS.serverTimestamp(); }
  var net = {
    me: null,
    doc: function (path, cb, err) { return listen(FS.onSnapshot(at(path), function (s) { if (s.metadata.fromCache && !s.exists()) return; cb(s.exists() ? s.data() : null); }, err)); },
    list: function (path, cb, err) {
      var group = path.indexOf('*/') === 0; // "*" stands for every department
      return listen(FS.onSnapshot(group ? FS.collectionGroup(db, path.slice(2)) : FS.collection(db, path), function (s) { if (s.metadata.fromCache && !s.size) return; var o = {}; s.forEach(function (d) { o[d.id] = d.data(); }); cb(o); }, err));
    },
    set: function (path, data) { return FS.setDoc(at(path), data); },
    /* change only these fields: [[['items', 'nab'], value], ...]. null takes a field away */
    put: function (path, fields) {
      var data = {}, only = fields.map(function (f) { var o = data, p = f[0], i; for (i = 0; i < p.length - 1; i++) o = o[p[i]] = o[p[i]] || {}; o[p[i]] = f[1] == null ? FS.deleteField() : f[1]; return new (Function.prototype.bind.apply(FS.FieldPath, [null].concat(p)))(); });
      return FS.setDoc(at(path), data, { mergeFields: only });
    },
    del: function (path) { return FS.deleteDoc(at(path)); },
    join: function (team) { return change(who.email, { team: team }); },
    lost: lost
  };
  function listen(off) { stop.push(off); return off; }
  function hush() { stop.forEach(function (f) { f(); }); stop = []; }

  /* ---------- who is here ---------- */
  async function begin() {
    show('wait');
    try { await load(); } catch (e) { if (root.console) console.error(e); show(nav.onLine === false ? 'offline' : 'trouble'); return; }
    FA.onAuthStateChanged(auth, function (u) {
      if (up || who) { if (!u || !who || u.uid !== who.uid) loc.reload(); return; } // signed out, or someone else signed in, in another tab
      if (!u) { show('signin'); return; }
      if (g.p === 'setup' || g.busy) return; // the form that made this sign-in carries on by itself
      enter(u);
    });
    if (TS.solo) setTimeout(TS.solo.worker, 1500);
  }
  root.addEventListener('online', function () { if (g.p === 'offline') loc.reload(); });
  async function enter(u) {
    g.email = (u.email || '').toLowerCase(); if (!u.emailVerified) { show('verify'); return; }
    who = { uid: u.uid, email: g.email }; show('wait');
    try { var r = await FA.getIdTokenResult(u); if (!r.claims.email_verified) await FA.getIdToken(u, true); } catch (e) { if (nav.onLine === false || /network/.test(e.code || '')) { who = null; show('offline'); return; } } // a pass from before the address was confirmed
    var wait = setTimeout(function () { if (!card) show(nav.onLine === false ? 'offline' : 'slow'); }, 12000);
    listen(FS.onSnapshot(at('people/' + who.email), { includeMetadataChanges: true }, function (s) {
      if (s.metadata.hasPendingWrites || (s.metadata.fromCache && !s.exists())) return; clearTimeout(wait); // a change counts once the database has taken it
      var d = s.exists() ? s.data() : null;
      if (up) { if (!d || d.role !== card.role || d.team !== card.team) { up = false; loc.reload(); } return; } // HR changed something: start again with the new access
      card = d; if (!d) { show('out'); return; } if (d.role !== 'hr' && !d.team) { show('team'); return; } company();
    }, function (e) { clearTimeout(wait); lost(e); }));
  }
  /* the company's setup, then the app itself */
  var asked = false, setup; // setup: undefined until the database answers, null until HR has loaded one
  function company() {
    if (asked) { ready(); return; } asked = true;
    net.doc('app/setup', function (d) {
      setup = null; try { setup = d && JSON.parse(d.j); } catch (e) { /* the same as none */ } if (!up) { ready(); return; }
      if (setup && setup.at !== P.at) try { P.apply(setup); DB.reload(); st.setup = null; U.toast('HR has updated the setup'); } catch (e) { /* keep the one we have */ }
    }, lost);
  }
  function ready() {
    if (up || setup === undefined || !card || (card.role !== 'hr' && !card.team)) return;
    try { if (!setup) throw 0; P.apply(setup); } catch (e) { show(card.role === 'hr' ? 'load' : 'soon'); return; } open();
  }
  function open() {
    net.me = { uid: who.uid, email: who.email, hr: card.role === 'hr', team: card.team || '' }; TS.net = net; up = true;
    doc.getElementById('app').innerHTML = ''; TS.boot(); var seen = card.seen && card.seen.toMillis ? card.seen.toMillis() : 0;
    if (Date.now() - seen > 6 * 36e5) FS.setDoc(at('people/' + who.email), { seen: now() }, { mergeFields: ['seen'] }).catch(function () {});
  }
  /* the database said no: access has changed, or this device has an old pass. Start again, but never in circles */
  var ended = false;
  function lost(e) {
    if (root.console && !(e && e.code === 'permission-denied')) console.error(e); if (ended) return; ended = true; var k = 'travel-scan.again', last = 0; try { last = +root.sessionStorage.getItem(k) || 0; root.sessionStorage.setItem(k, Date.now()); } catch (x) { /* one try is enough */ last = Date.now(); }
    setTimeout(function () { if (Date.now() - last > 6e4) loc.reload(); else { hush(); up = false; show('trouble'); } }, 900);
  }
  async function leave() {
    try { await Promise.race([DB.flush ? DB.flush() : 0, new Promise(function (ok) { setTimeout(ok, 2500); })]); } catch (e) { /* leave anyway */ }
    ended = true; hush(); up = false; who = null; try { root.localStorage.removeItem('travel-scan.' + (TS.data.ORG.id || 'sample')); } catch (e) { /* nothing kept */ }
    try { await FA.signOut(auth); await FS.terminate(db); } catch (e) { /* reload clears the rest */ } loc.replace(HOME);
  }

  /* ---------- the way in ---------- */
  var SAY = {
    'auth/invalid-credential': 'That email and password do not match. First time here? Choose that below.', 'auth/invalid-email': 'Type your email address, like name@company.com.', 'auth/email-already-in-use': 'This email already has a password. Sign in, or choose Forgot your password.', 'auth/weak-password': 'Choose a longer password, at least 8 characters.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.', 'auth/user-disabled': 'This sign-in is switched off. Ask HR.', 'auth/operation-not-allowed': 'Signing in is not switched on yet. Ask whoever set up the app.', 'auth/network-request-failed': 'No connection. Check your internet, then try again.'
  };
  ['auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'].forEach(function (k) { SAY[k] = SAY['auth/invalid-credential']; }); SAY['auth/configuration-not-found'] = SAY['auth/operation-not-allowed']; SAY['auth/password-does-not-meet-requirements'] = SAY['auth/weak-password'];
  function say(e) { return SAY[e && e.code] || 'That did not work. Try again in a moment.'; }
  function box(id, label, type, auto, more) {
    var pw = type === 'password'; return '<label class="fld" for="' + id + '">' + label + '</label><div class="gin"><input class="in" id="' + id + '" name="' + (pw ? 'password' : 'email') + '" type="' + (pw && g.see ? 'text' : type) + '" autocomplete="' + auto + '" autocapitalize="off" spellcheck="false" maxlength="200"' + (pw ? '' : ' inputmode="email" value="' + esc(g.email) + '"') + (more || '') + '>'
      + (pw ? '<button type="button" class="lnk see" data-act="gsee" aria-pressed="' + g.see + '">' + (g.see ? 'Hide' : 'Show') + '</button>' : '') + '</div>';
  }
  function btn(act, label, solid, ic) { return '<button type="button" class="btn' + (solid ? ' solid' : '') + '" data-act="' + act + '"' + (g.busy ? ' disabled' : '') + '>' + (ic ? icon(ic) : '') + label + '</button>'; }
  function go(label) { return '<button type="submit" class="btn solid xl"' + (g.busy ? ' disabled' : '') + '>' + (g.busy ? '<span class="spin"></span>' + g.busy : label) + '</button>'; }
  function link(act, label) { return '<button type="button" class="lnk" data-act="' + act + '"' + (g.busy ? ' disabled' : '') + '>' + label + '</button>'; }
  var PAGE = {
    wait: function () { return '<p class="scan" role="status"><span class="spin"></span>Opening Travel Scanner</p>'; },
    signin: function () { return '<h1 tabindex="-1">Sign in</h1><p>Plan work trips, see the cost and send them to HR.</p><form data-form="signin" novalidate>' + box('g-email', 'Work email', 'email', 'username') + box('g-pass', 'Password', 'password', 'current-password') + err() + go('Sign in') + '</form><div class="gl">' + link('gsetup', 'First time here?') + link('greset', 'Forgot your password?') + '</div>'; },
    setup: function () { return '<h1 tabindex="-1">First time here?</h1><p>Use the work email HR has for you, and choose a password.</p><form data-form="setup" novalidate>' + box('g-email', 'Work email', 'email', 'username') + box('g-new', 'Choose a password, 8 characters or more', 'password', 'new-password') + err() + go('Continue') + '</form><div class="gl">' + link('gback', 'I have a password already') + '</div>'; },
    verify: function () { return '<h1 tabindex="-1">Check your email</h1><p>We sent a link to <b>' + esc(g.email) + '</b>. Open it, then come back here.</p>' + err() + '<div class="gb">' + btn('gcheck', g.busy || 'I have opened it', true, g.busy ? '' : 'check') + '</div><p class="note">' + icon('info') + '<span>Not there? Look in your junk folder first.</span></p><div class="gl">' + link('gagain', 'Send it again') + link('gleave', 'Use another email') + '</div>'; },
    reset: function () { return '<h1 tabindex="-1">Choose a new password</h1><p>We will email you a link.</p><form data-form="reset" novalidate>' + box('g-email', 'Work email', 'email', 'username') + err() + go('Email me the link') + '</form><div class="gl">' + link('gback', 'Back to sign in') + '</div>'; },
    sent: function () { return '<h1 tabindex="-1">Check your email</h1><p>If <b>' + esc(g.email) + '</b> has a sign-in here, a link to choose a new password is on its way. Look in your junk folder too.</p><div class="gb">' + btn('gback', 'Back to sign in', true) + '</div>'; },
    out: function () { return '<h1 tabindex="-1">You are not on the list yet</h1><p>Ask HR to add <b>' + esc(g.email) + '</b> to Travel Scanner. This page opens by itself when they do.</p><div class="gb">' + btn('gleave', 'Sign out') + '</div>'; },
    team: function () { return '<h1 tabindex="-1">Nearly there</h1><p>HR still has to set your department. This page opens by itself when they do.</p><div class="gb">' + btn('gleave', 'Sign out') + '</div>'; },
    soon: function () { return '<h1 tabindex="-1">Almost ready</h1><p>HR is still setting up Travel Scanner. This page opens by itself when they finish.</p><div class="gb">' + btn('gleave', 'Sign out') + '</div>'; },
    load: function () { return '<h1 tabindex="-1">Load your company\u2019s setup</h1><p>The setup file holds your departments, goals, rates and past trips. You only do this once.</p>' + err() + '<div class="gb">' + btn('cload', g.busy || 'Choose the setup file', true, g.busy ? '' : 'file') + btn('csample', 'Try it with a sample company') + '</div><div class="gl">' + link('gleave', 'Sign out') + '</div>'; },
    offline: function () { return '<h1 tabindex="-1">No connection</h1><p>Travel Scanner needs the internet to open your department\u2019s plans. This page opens by itself when you are back online.</p><div class="gb">' + btn('gretry', 'Try again', true, 'refresh') + '</div>'; },
    slow: function () { return '<h1 tabindex="-1">Still trying</h1><p>The connection is slow, or this network blocks Google\u2019s database. Try another network if this takes long.</p><div class="gb">' + btn('gretry', 'Try again', true, 'refresh') + '</div><div class="gl">' + link('gleave', 'Sign out') + '</div>'; },
    trouble: function () { return '<h1 tabindex="-1">That did not open</h1><p>Try again. If it keeps happening, tell HR.</p><div class="gb">' + btn('gretry', 'Try again', true, 'refresh') + (who ? btn('gleave', 'Sign out') : '') + '</div>'; }
  };
  function err() { return (g.err ? '<p class="err" role="alert">' + icon('info') + esc(g.err) + '</p>' : '') + (g.note ? '<p class="note good" role="status">' + icon('check') + '<span>' + esc(g.note) + '</span></p>' : ''); }
  function draw() {
    if (up) return; doc.title = 'Travel Scanner';
    U.render(doc.getElementById('app'), '<div class="sky" data-k="sky" aria-hidden="true"><img src="img/sky.jpg" alt=""></div><main id="main" class="gate" data-k="gate"><section class="glass gc" data-k="g-' + g.p + '"><div class="gm">' + icon('brand', 'mark') + '<span>Travel Scanner</span></div>' + PAGE[g.p]() + '</section></main>');
  }
  function show(p) {
    var was = g.p; g.p = p; g.err = g.note = g.busy = ''; g.see = false; draw(); if (was === p || p === 'wait') return;
    var i = sharp && Array.prototype.filter.call(doc.querySelectorAll('.gate input'), function (x) { return !x.value; })[0], h = i || doc.querySelector('.gate h1'); if (h) h.focus({ preventScroll: true }); // on a phone the keyboard waits until someone taps
  }
  async function busy(label, fn) { g.busy = label; g.err = g.note = ''; draw(); try { await fn(); } catch (e) { g.busy = ''; g.err = e && e.say || say(e); draw(); } }
  var FORM = {
    signin: function (mail, pw) { if (!pw) { g.err = 'Type your password.'; draw(); return; } busy('Signing in', async function () { var r = await FA.signInWithEmailAndPassword(auth, mail, pw); g.busy = ''; await enter(r.user); }); },
    setup: function (mail, pw) { if (pw.length < 8) { g.err = SAY['auth/weak-password']; draw(); return; } busy('One moment', async function () { var r = await FA.createUserWithEmailAndPassword(auth, mail, pw); g.email = mail; var bad = null; try { await mailLink(r.user); } catch (e) { bad = e; } show('verify'); if (bad) { g.err = 'We could not send the email. Press Send it again.'; draw(); } }); },
    reset: function (mail) { busy('Sending', async function () { try { await toHome(function (o) { return FA.sendPasswordResetEmail(auth, mail, o); }); } catch (e) { if (e.code !== 'auth/user-not-found') throw e; } show('sent'); }); } // the same answer either way, so it does not tell who has a sign-in
  };
  /* links in emails bring people back here. If the project does not know this address yet, send the plain link */
  async function toHome(fn) { try { return await fn({ url: HOME }); } catch (e) { if (!/continue-uri|unauthorized-domain/.test(e.code || '')) throw e; return fn(); } }
  function mailLink(u) { return toHome(function (o) { return FA.sendEmailVerification(u, o); }); }
  doc.addEventListener('submit', function (e) {
    var f = e.target.getAttribute('data-form'); if (!f || !FORM[f]) return; e.preventDefault(); if (g.busy || !auth) return;
    var m = e.target.querySelector('[name=email]').value.trim().toLowerCase(), p = e.target.querySelector('[name=password]'); g.email = m; if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { g.err = SAY['auth/invalid-email']; draw(); return; } FORM[f](m, p ? p.value : '');
  });
  function typed() { var i = doc.getElementById('g-email'); if (i) g.email = i.value.trim(); }
  X.gsetup = function () { typed(); show('setup'); }; X.greset = function () { typed(); show('reset'); }; X.gback = function () { typed(); show('signin'); }; X.gretry = function () { loc.reload(); }; X.gleave = function () { leave(); };
  X.gsee = function () { typed(); g.see = !g.see; draw(); var i = doc.querySelector('.gate [name=password]'); if (i) i.focus(); };
  X.gagain = function () { busy('Sending', async function () { await mailLink(auth.currentUser); g.busy = ''; g.note = 'Sent again.'; draw(); }); };
  X.gcheck = function () { busy('Checking', async function () { var u = auth.currentUser; await FA.reload(u); if (!u.emailVerified) throw { say: 'Not confirmed yet. Open the link in the email, then press this again.' }; await FA.getIdToken(u, true); g.busy = ''; await enter(u); }); };

  /* ---------- your own account ---------- */
  function bar() { return '<button type="button" class="rnd me" data-k="me" data-act="cme" aria-label="Your account, ' + esc(who.email) + '" title="Your account">' + esc(who.email.charAt(0).toUpperCase()) + '</button>'; }
  function line() { // one line above the page when something needs attention
    if (DB.S.offline) return '<p class="cline" role="status" data-k="cline">' + icon('info') + '<span>No connection. Your changes are sent when you are back online, so keep this page open.</span></p>';
    if (DB.S.unsaved) return '<p class="cline" role="alert" data-k="cline">' + icon('alert') + '<span>Your last change did not save. Make it again, or reload the page.</span></p>'; return DB.S.late ? '<p class="cline" role="status" data-k="cline">' + icon('info') + '<span>This is taking a while. Your network may be slow.</span></p>' : '';
  }
  X.cme = function () { st.modal = { t: 'cloud-me' }; A.paint(); };
  X.cleave = function () { st.modal = null; A.draw(); leave(); };
  X.cpass = async function () { try { await toHome(function (o) { return FA.sendPasswordResetEmail(auth, who.email, o); }); U.toast('We emailed you a link'); } catch (e) { U.toast(say(e)); } };
  function dlg(m) {
    if (m.t === 'cloud-me') { var d = A.dept(card.team); return A.dlgHead('Your account', esc(who.email)) + '<dl class="cme"><div><dt>Department</dt><dd>' + esc(d ? d.name : 'Not set') + '</dd></div><div><dt>Access</dt><dd>' + (card.role === 'hr' ? 'HR desk and Setup' : 'Your department') + '</dd></div></dl><div class="dlg-f"><button type="button" class="btn" data-act="cpass">New password</button><button type="button" class="btn solid" data-act="cleave">Sign out</button></div>'; }
    return '';
  }

  /* ---------- people (HR only) ---------- */
  var pp = { on: false, all: null, q: '', text: '', team: '', role: 'staff', err: '', done: null, busy: false, more: false };
  function change(mail, o) { var f = Object.keys(o).map(function (k) { return [[k], o[k]]; }); return net.put('people/' + mail, f.concat([[['changed'], now()], [['changedBy'], who.email]])); }
  function teams(v, none) { return '<option value="">' + none + '</option>' + A.cfg().depts.map(function (d) { return '<option value="' + esc(d.id) + '"' + (d.id === v ? ' selected' : '') + '>' + esc(d.name) + '</option>'; }).join(''); }
  function roles(v) { return [['staff', 'Staff'], ['hr', 'HR']].map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === v ? ' selected' : '') + '>' + r[1] + '</option>'; }).join(''); }
  function invite(L) { return 'Hi, you can now plan work trips in Travel Scanner.\n\n1. Open ' + HOME + '\n2. Press "First time here?" and use ' + (L.length === 1 ? 'this email address: ' + L[0] : 'your work email address') + '\n3. Open the link we email you, then come back and carry on.'; }
  function person(p) {
    var me = p.email === who.email, lock = me || p.owner, s = p.seen && p.seen.toMillis ? 'Last opened ' + C.fmtDate(C.ds(new Date(p.seen.toMillis()))) : 'Has not signed in yet', id = esc(p.email);
    return '<li data-k="pp-' + id + '"><span class="av" aria-hidden="true">' + esc(p.email.charAt(0).toUpperCase()) + '</span><span class="pw"><b>' + id + '</b><small>' + (me ? 'You' : p.owner ? 'Owner' : s) + '</small></span><label class="vh" for="pt-' + id + '">Department of ' + id + '</label><select class="in" id="pt-' + id + '" data-in="ppset" data-key="team" data-id="' + id + '">' + teams(p.team, 'No department') + '</select><label class="vh" for="pr-' + id + '">Access of ' + id + '</label><select class="in pr" id="pr-' + id + '" data-in="ppset" data-key="role" data-id="' + id + '"' + (lock ? ' disabled title="' + (me ? 'Ask someone else in HR to change this' : 'The owner always stays in HR') + '"' : '') + '>' + roles(p.role) + '</select>'
      + (lock ? '<span class="nx"></span>' : '<button type="button" class="rnd" data-act="ppdel" data-id="' + id + '" aria-label="Remove ' + id + '" title="Remove">' + icon('x') + '</button>') + '</li>';
  }
  function people() {
    if (!pp.on) { pp.on = true; net.list('people', function (o) { pp.all = Object.keys(o).map(function (k) { return o[k]; }); A.paint(); }, lost); }
    var L = (pp.all || []).slice().sort(function (a, b) { var r = function (p) { return p.email === who.email ? 0 : p.owner ? 1 : p.role === 'hr' ? 2 : 3; }; return r(a) - r(b) || (a.email < b.email ? -1 : 1); }), q = pp.q.trim().toLowerCase(), F = L.filter(function (p) { var d = A.dept(p.team); return !q || p.email.indexOf(q) >= 0 || (d && d.name.toLowerCase().indexOf(q) >= 0); }), cut = pp.more || q ? F : F.slice(0, 40), hr = L.filter(function (p) { return p.role === 'hr'; }).length, none = L.filter(function (p) { return p.role !== 'hr' && !A.dept(p.team); }).length;
    return '<section class="blk" data-k="people"><h2>People</h2><p class="sub">Only people on this list can open the app. Staff see their own department. HR sees every trip that is sent.</p><div class="pane padd"><label class="fld ps">Work emails<textarea class="in" id="pp-new" data-in="ppnew" rows="2" placeholder="Paste one or many" autocapitalize="off" spellcheck="false">' + esc(pp.text) + '</textarea></label><label class="fld">Department<select class="in" id="pp-team" data-in="ppteam">' + teams(pp.team, 'Choose') + '</select></label><label class="fld">Access<select class="in" id="pp-role" data-in="pprole">' + roles(pp.role) + '</select></label><button type="button" class="btn solid" data-act="ppadd"' + (pp.busy ? ' disabled' : '') + '>' + (pp.busy ? '<span class="spin"></span>Adding' : icon('plus') + 'Add') + '</button>'
      + (pp.err ? '<p class="err" role="alert">' + icon('info') + esc(pp.err) + '</p>' : '') + (pp.done ? '<p class="note good" role="status">' + icon('check') + '<span>' + esc(pp.done.t) + (pp.done.L.length ? ' They still need to be told. <button type="button" class="lnk" data-act="ppinv">Copy the invite</button>' : '') + '</span></p>' : '') + '</div>'
      + (none ? '<p class="note">' + icon('alert') + '<span>' + plural(none, 'person has', 'people have') + ' no department, so they cannot get in yet.</span></p>' : '')
      + (pp.all ? '<div class="phd"><span>' + plural(L.length, 'person', 'people') + ', ' + hr + ' in HR</span>' + (L.length > 6 ? '<label class="lfb">' + icon('search') + '<span class="vh">Find someone</span><input class="in" id="pp-q" data-in="ppq" autocomplete="off" placeholder="Find by email or department" value="' + esc(pp.q) + '"></label>' : '') + '</div><ul class="pane ppl">' + cut.map(person).join('') + (F.length ? '' : '<li class="no1">Nobody matches</li>') + '</ul>' + (cut.length < F.length ? '<button type="button" class="btn moreb" data-act="ppmore">' + icon('down') + 'Show ' + (F.length - cut.length) + ' more</button>' : '') : '<p class="scan"><span class="spin"></span>Loading the list</p>') + '</section>';
  }
  var ins = A.ins;
  ins.ppnew = function (t) { pp.text = t.value; pp.err = ''; pp.done = null; }; ins.ppteam = function (t) { pp.team = t.value; pp.err = ''; }; ins.pprole = function (t) { pp.role = t.value; pp.err = ''; }; ins.ppq = function (t) { pp.q = t.value; };
  ins.ppset = function (t) {
    var p = (pp.all || []).filter(function (x) { return x.email === t.dataset.id; })[0], k = t.dataset.key, o = {}; if (!p || p[k] === t.value) return; o[k] = t.value; p[k] = t.value;
    change(p.email, o).then(function () { U.toast(k === 'role' ? (o.role === 'hr' ? 'Now in HR' : 'Now staff') : 'Department changed'); }, function () { U.toast('That did not save. Try again.'); });
  };
  X.ppmore = function () { pp.more = true; A.paint(); };
  X.ppadd = async function () {
    var r = H.emails(pp.text), have = {}; (pp.all || []).forEach(function (p) { have[p.email] = 1; }); var L = r.good.filter(function (x) { return !have[x]; }), old = r.good.length - L.length; pp.done = null;
    pp.err = r.bad.length ? (r.bad.length === 1 ? 'This is not a full email address: ' : 'These are not full email addresses: ') + r.bad.slice(0, 4).join(', ') : !r.good.length ? 'Type or paste at least one email address.' : !pp.team && pp.role !== 'hr' ? 'Choose their department.' : !L.length ? (old === 1 ? 'This person is' : 'They are') + ' on the list already.' : ''; if (pp.err) { A.paint(); return; }
    pp.busy = true; A.paint();
    try {
      for (var i = 0; i < L.length; i += 400) { var b = FS.writeBatch(db); L.slice(i, i + 400).forEach(function (m) { b.set(at('people/' + m), { email: m, role: pp.role, team: pp.team, added: now(), addedBy: who.email }); }); await b.commit(); }
      var d = A.dept(pp.team); pp.text = ''; var x = doc.getElementById('pp-new'); if (x) x.value = ''; pp.done = { L: L, t: plural(L.length, 'person', 'people') + ' added' + (pp.role === 'hr' ? ' to HR' : ' to ' + (d ? d.name : '')) + (old ? ', and ' + old + ' on the list already' : '') + '.' };
    } catch (e) { pp.err = 'That did not save. Try again.'; } pp.busy = false; A.paint();
  };
  X.ppinv = async function () { try { await nav.clipboard.writeText(invite(pp.done.L)); U.toast('Copied. Paste it in an email or Teams'); } catch (e) { U.toast('This browser blocked copying.'); } };
  X.ppdel = function (t) { st.modal = { t: 'confirm', title: 'Remove ' + t.dataset.id + '?', text: 'They can no longer open the app. What their department planned and sent stays.', act: 'ppgone', yes: 'Remove', id: t.dataset.id }; A.paint(); };
  X.ppgone = async function (t) { st.modal = null; A.paint(); try { await net.del('people/' + t.dataset.id); U.toast('Removed'); } catch (e) { U.toast('That did not work. Try again.'); } };

  /* ---------- the company's setup, as a file ---------- */
  function setupFile() { return '<section class="blk" data-k="cfile"><h2>Setup file</h2><p class="sub">Your departments, goals, rates and past trips in one file. No people, and no requests.</p><div class="pane shr"><div class="shr-r">' + icon('download') + '<span><b>Save a copy</b><small>Before a big change, or to start another year</small></span><button type="button" class="btn" data-act="csave">Save</button></div><div class="shr-r">' + icon('file') + '<span><b>Load a setup file</b><small>It replaces the setup for everyone</small></span><button type="button" class="btn" data-act="cload">Choose the file</button></div></div></section>'; }
  function pack() { var S = DB.S, p = P.pack ? P.clone(P.pack) : { v: 1, id: 'company', org: {} }; p.v = 1; p.at = Date.now(); p.cfg = P.clone(S.cfg); p.past = P.clone(S.past); delete p.fb; return p; }
  X.csave = function () { TS.send.save(JSON.stringify(pack(), null, 1) + '\n', TS.send.safeName(P.named('travel setup') + ' ' + C.fmtDate(A.TODAY)) + '.json', 'application/json'); U.toast('Saved to your downloads'); };
  /* store a setup. Past trips have their own place, because HR adds to them all year */
  async function keep(p) {
    var q = P.clone(p), past = q.past || {}, b = FS.writeBatch(db), n = 0; delete q.past; delete q.fb; q.at = Date.now();
    b.set(at('app/setup'), { j: JSON.stringify(q), at: q.at }); if (up && DB.S.hasCfg) b.delete(at('app/config')); Object.keys(past).slice(0, 300).forEach(function (k) { var t = past[k]; if (t && t.name && !(up && DB.S.past[k])) { t.id = k; b.set(at('past/' + k), t); n++; } }); await b.commit();
  }
  var inp = doc.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.hidden = true; inp.id = 'cs-in'; inp.setAttribute('aria-hidden', 'true'); doc.body.appendChild(inp);
  X.cload = function () { inp.value = ''; inp.click(); };
  inp.onchange = async function () {
    var f = inp.files[0], p, bad = 'That is not a Travel Scanner setup file. It ends in .json.'; if (!f) return; if (!up) { g.err = ''; g.busy = 'Loading'; draw(); }
    try { p = JSON.parse(await f.text()); if (!p || p.v !== 1 || !p.cfg || !Array.isArray(p.cfg.depts) || !p.cfg.depts.length) throw 0; } catch (e) { if (up) U.toast(bad); else { g.busy = ''; g.err = bad; draw(); } return; }
    if (up) { st.modal = { t: 'confirm', title: 'Load this setup for everyone?', text: 'It has ' + plural(p.cfg.depts.length, 'department') + '. Departments, goals and rates are replaced. People, lists and requests stay.', act: 'cloadyes', yes: 'Load it', p: p }; A.paint(); return; }
    try { await keep(p); } catch (e) { g.busy = ''; g.err = 'That did not save. Try again.'; draw(); }
  };
  X.cloadyes = async function () { var p = st.modal.p; st.modal = null; A.paint(); try { await keep(p); } catch (e) { U.toast('That did not save. Try again.'); } };
  X.csample = async function () { g.busy = 'Loading'; draw(); try { await keep({ v: 1, id: 'sample', org: {}, cfg: TS.data.CONFIG }); } catch (e) { g.busy = ''; g.err = 'That did not save. Try again.'; draw(); } };

  TS.cloud = { on: !!conf, begin: begin, bar: bar, line: line, dlg: dlg, people: people, setupFile: setupFile };
})(window);
