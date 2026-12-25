/* Travel Scanner on its own: opening a company's setup from the staff link, installing the app, updates, and sharing the setup.
   begin() is where the page starts. Inside Claude none of this runs. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, U = TS.ui, DB = TS.store, A = TS.app, X = A.acts, st = TS.st, P = TS.setup, doc = document, nav = root.navigator, loc = root.location;
  var esc = U.esc, icon = U.icon, LINK = 'travel-scan.link', PACK = 'travel-scan.setup', FILE = 'setup.json';
  var note = '', ask = null, waiting = null, updating = false;
  var apple = /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  function installed() { return nav.standalone === true || (root.matchMedia && root.matchMedia('(display-mode: standalone)').matches); }
  function load(k) { try { return JSON.parse(root.localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function keep(k, v) { try { root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window: the link has to be opened again next time */ } }
  function tidy(h) { try { root.history.replaceState(null, '', loc.pathname + loc.search + (h || '')); } catch (e) { /* the key stays in the address bar */ } }

  /* ---------- opening the setup ---------- */
  async function pull(key) {
    var r, f; try { r = await root.fetch(FILE, { cache: 'no-store' }); } catch (e) { throw { code: 'net' }; }
    if (r.status === 404) throw { code: 'key' }; if (!r.ok) throw { code: 'net' };
    try { f = await r.json(); } catch (e) { throw { code: 'net' }; } return P.unlock(f, key);
  }
  function splash(html) { doc.getElementById('app').innerHTML = '<main class="boot">' + icon('brand', 'mark') + html + '</main>'; }
  function start(link, pack) { TS.link = link; P.apply(pack); TS.boot(); demo(); setTimeout(worker, 1200); }
  async function begin() {
    var got = P.readLink(loc.hash), had = load(LINK), box = load(PACK), cached; if (!had || typeof had.key !== 'string') had = null;
    cached = had && box && box.k === had.key && box.p && box.p.cfg ? box.p : null;
    if (got && had && (had.bad || []).indexOf(got.key) >= 0) { tidy(); got = null; } // a home screen icon can hold on to an old link
    if (got && had && got.key === had.key) { had.hr = got.hr; keep(LINK, had); if (cached) tidy(); }
    var want = got && !(had && got.key === had.key) ? got : had && !cached ? had : null;
    if (want) {
      splash('<p class="scan"><span class="spin"></span>Opening your company\u2019s setup</p>');
      try {
        var p = await pull(want.key); had = { key: want.key, hr: !!want.hr, bad: (had && had.bad) || [] }; keep(LINK, had); keep(PACK, { k: had.key, p: p }); tidy(); start(had, p); return;
      } catch (e) {
        if (e && e.code === 'net') { splash('<h1>No connection</h1><p>Your company\u2019s setup loads the first time you open the link. Check your internet, then try again.</p><button type="button" class="btn solid" id="again">Try again</button>'); doc.getElementById('again').onclick = function () { loc.reload(); }; return; }
        tidy(); note = 'bad'; if (had) { had.bad = (had.bad || []).concat(want.key).slice(-5); if (had.key !== want.key) keep(LINK, had); }
      }
    }
    if (had && cached) { start(had, cached); renew(had, cached); } else start(null, null);
  }
  /* look for a newer setup while people already work with the one on this device */
  async function renew(link, now) {
    try { var p = await pull(link.key); if (p.at === now.at) return; keep(PACK, { k: link.key, p: p }); P.apply(p); DB.renew(); st.setup = null; U.toast('HR has updated the teams and rates'); }
    catch (e) {
      if (!e || e.code !== 'key') return; if (link.next) { try { var q = await pull(link.next); keep(LINK, { key: link.next, hr: link.hr, bad: (link.bad || []).concat(link.key).slice(-5) }); keep(PACK, { k: link.next, p: q }); loc.reload(); return; } catch (x) { /* not online yet */ } }
      note = 'old'; A.paint();
    }
  }

  /* ---------- what the home page says about it ---------- */
  function notes(top) { // trouble goes above the headline, "this is a sample" goes below the search box
    if (!DB.S.solo || !!top !== !!note) return ''; var b = '<button type="button" class="btn sm" data-act="slink">' + icon('link') + 'Open a staff link</button>', t = '';
    if (note === 'old') t = '<b>Your company has a new staff link.</b> Ask HR for it. Until then you see the last setup you had.';
    else if (!TS.link) t = note === 'bad' ? '<b>That link did not open.</b> It may be an old one, or part of it is missing. Ask HR to send it again.' : '<b>This is a sample.</b> The teams, goals and rates are made up.';
    else if (note === 'bad') t = '<b>That link did not open.</b> You still see the setup you had.';
    return t ? '<section class="glass samp' + (top ? ' top" role="alert' : '') + '" data-k="samp">' + icon(note ? 'alert' : 'info') + '<p>' + t + '</p>' + b + '</section>' : '';
  }
  function canInstall() { return !DB.S.hosted && !installed() && (!!ask || apple); }
  function under() { return canInstall() ? '<button type="button" class="btn" data-act="sinstall">' + icon('phone') + 'Install the app</button>' : ''; }
  function foot() { return canInstall() ? '<button type="button" data-act="sinstall">Install the app</button>' : ''; }

  function dlg(m) {
    if (m.t === 'solo-link') return A.dlgHead('Open a staff link', 'HR sends it to you. You only need to do this once on each device.') + '<div class="form"><label class="fld full">Paste the whole link<input class="in" id="sl-in" data-focus data-enter="slinkgo" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://"></label></div>'
      + (m.err ? '<p class="err" role="alert" style="margin-top:14px">' + icon('info') + esc(m.err) + '</p>' : '') + '<div class="dlg-f"><button type="button" class="btn" data-act="close">Cancel</button><button type="button" class="btn solid" data-act="slinkgo">Open</button></div>';
    if (m.t === 'solo-install') return A.dlgHead('Install the app', 'Three taps, and it sits on your home screen.') + '<ol class="steps"><li>' + icon('share') + '<span>Tap <b>Share</b> at the bottom or top of Safari.</span></li><li>' + icon('plus') + '<span>Scroll down and tap <b>Add to Home Screen</b>.</span></li><li>' + icon('check') + '<span>Tap <b>Add</b>.</span></li></ol>'
      + '<p class="note">' + icon('info') + '<span>' + (DB.S.cloud ? 'Do not see it? Open this page in Safari first. The app asks for the access key once more.' : TS.link ? 'Do this now, while this window is open, so the icon opens on your own teams.' : 'Do not see it? Open this page in Safari first.') + (DB.S.cloud ? '' : ' Safari can clear a page you have not opened for a week, but not an installed app.') + '</span></p><div class="dlg-f"><button type="button" class="btn solid" data-act="close">Done</button></div>';
    if (m.t === 'solo-made') {
      var gh = repo(); return A.dlgHead('Put it online', 'The file setup.json is in your downloads. It is locked, so only people with your link can open it.')
        + '<ol class="steps"><li>' + icon('out') + '<span>' + (gh ? 'Open the <a class="lnk" href="' + esc(gh) + '" target="_blank" rel="noopener">upload page on GitHub' + icon('out') + '</a>' : 'Open the folder on your web server that holds this app.') + '</span></li><li>' + icon('file') + '<span>Drop <b>setup.json</b> there. It replaces the old one.</span></li><li>' + icon('check') + '<span>' + (gh ? 'Press <b>Commit changes</b>. ' : '') + 'Everyone has it a few minutes later.</span></li></ol>'
        + (m.fresh ? '<div class="pane shr">' + rows(m.key) + '</div><p class="note">' + icon('lock') + '<span>Copy both links now and keep them safe. Nobody can open the file without them, not even you.</span></p>' : '') + '<div class="dlg-f"><button type="button" class="btn solid" data-act="close">Done</button></div>';
    }
    return '';
  }
  X.slink = function () { st.modal = { t: 'solo-link' }; A.paint(); };
  X.slinkgo = function () {
    var i = doc.getElementById('sl-in'), g = P.readLink(i ? i.value : ''); if (!g) { st.modal.err = 'That does not look like a staff link. Copy all of it and try again.'; A.paint(); return; }
    st.modal = null; loc.hash = 'k=' + g.key + (g.hr ? '&hr=1' : '');
  };
  /* an icon added in Safari opens the address on show, so the link has to be there while someone adds it */
  X.sinstall = function () {
    if (ask) { var a = ask; ask = null; a.prompt(); if (a.userChoice) a.userChoice.then(function () { A.paint(); }); return; }
    var was = loc.hash; if (TS.link) tidy('#k=' + TS.link.key + (TS.link.hr ? '&hr=1' : ''));
    st.modal = { t: 'solo-install', leave: function () { tidy(was); } }; A.paint();
  };
  root.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; if (st.key != null) A.paint(); });
  root.addEventListener('appinstalled', function () { ask = null; U.toast('Installed'); A.paint(); if (nav.storage && nav.storage.persist) nav.storage.persist().catch(function () {}); });

  /* ---------- sharing the setup (Setup page) ---------- */
  /* the upload page of the GitHub folder this copy is served from */
  function repo() { var h = /^([\w-]+)\.github\.io$/i.exec(loc.hostname), p = loc.pathname.split('/')[1]; return h ? 'https://github.com/' + h[1] + '/' + (p && !/\.html$/.test(p) ? p : h[1] + '.github.io') + '/upload/main' : ''; }
  function rows(key) {
    return [['', 'people', 'Staff link', 'For everyone who plans a trip'], ['1', 'chart', 'HR link', 'The same, plus the HR desk and this page']].map(function (r) { return '<div class="shr-r">' + icon(r[1]) + '<span><b>' + r[2] + '</b><small>' + r[3] + '</small></span><button type="button" class="btn" data-act="scopy" data-v="' + r[0] + '" data-key="' + esc(key) + '">' + icon('copy') + 'Copy</button></div>'; }).join('');
  }
  /* ratings that arrived in files, or were removed here, since the setup was last put online */
  function newRatings() {
    var S = DB.S, at = function (u, id) { var p = D.FB[u] && D.FB[u].items && D.FB[u].items[id]; return p ? p.at : 0; };
    return Object.keys(S.fb).some(function (k) { return Object.keys(S.fb[k].items).some(function (id) { return at(k === 'me' ? S.pid : k, id) !== S.fb[k].items[id].at; }); }) || Object.keys(S.off).some(function (x) { var a = x.split('|'); return at(a[0], a[1]); });
  }
  function share() {
    var S = DB.S, key = TS.link && TS.link.key, ch = S.cfgAt || S.pastAt || newRatings(), c = A.cfg();
    var inbox = '<label class="fld shr-i">Where staff send the file, if you want a button for it<input class="in" id="se-to" data-in="set" data-path="to" type="text" maxlength="300" placeholder="An email address, or a link to a shared folder" value="' + esc(c.to || '') + '"></label>';
    if (!key) return '<section class="blk" data-k="share"><h2>Use it for your company</h2><p class="sub">Change the teams, goals and rates below and save. Then lock them into a file that only your staff link can open.</p><div class="pane shr"><div class="shr-r">' + icon('lock') + '<label class="fld" style="flex:1">Company name<input class="in" id="se-co" maxlength="40" value="' + esc(st.co || '') + '" data-in="co"></label><button type="button" class="btn solid" data-act="smake">Lock my setup</button></div>' + inbox + '</div></section>';
    return '<section class="blk" data-k="share"><h2>Share with your teams</h2><p class="sub">People open the link once. After that the app opens on your teams by itself.</p><div class="pane shr">' + rows(key)
      + '<div class="shr-r">' + icon(ch ? 'refresh' : 'check') + '<span><b>' + (ch ? 'Some changes are only on this device' : 'Everyone has this setup') + '</b><small>' + (ch ? 'Put the new setup online, and everyone gets them.' : 'Online since ' + C.fmtDate(C.ds(new Date(P.at)))) + '</small></span><button type="button" class="btn' + (ch ? ' solid' : '') + '" data-act="smake">' + icon('download') + 'Save the setup file</button></div>' + inbox + '</div><p class="lbl shr-n">Has a link gone to the wrong person? <button type="button" class="lnk" data-act="snew">Make new links</button></p></section>';
  }
  /* everything on this device that belongs in the setup */
  function packNow(name) {
    var S = DB.S, p = P.pack ? P.clone(P.pack) : { v: 1, id: '', org: {} }, fb = {}, k; for (k in S.fb) fb[k === 'me' ? S.pid : k] = { items: P.clone(S.fb[k].items) };
    p.at = Date.now(); p.id = p.id || (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'company').slice(0, 30); p.org = p.org || {}; p.org.name = name; p.cfg = P.clone(S.cfg); p.past = P.clone(S.past); p.fb = fb; return p;
  }
  X.smake = async function () {
    if (st.dirty) { U.toast('Save your changes at the bottom first'); return; }
    var fresh = !TS.link, name = fresh ? String(st.co || '').trim() : D.ORG.name; if (!name) { U.toast('Type your company name first'); var i = doc.getElementById('se-co'); if (i) i.focus(); return; }
    var key = fresh ? P.newKey() : TS.link.key, f = await P.lock(packNow(name), key); TS.send.save(JSON.stringify(f, null, 1) + '\n', FILE, 'application/json'); st.modal = { t: 'solo-made', key: key, fresh: fresh }; A.paint();
  };
  X.snew = function () { st.modal = { t: 'confirm', title: 'Make new links?', text: 'Once you put the new file online, the old links stop working and everyone needs the new one. Their own trips stay on their devices.', act: 'snewyes', yes: 'Make new links' }; A.paint(); };
  X.snewyes = async function () {
    st.modal = null; var key = P.newKey(), had = load(LINK) || TS.link, f = await P.lock(packNow(D.ORG.name), key); TS.send.save(JSON.stringify(f, null, 1) + '\n', FILE, 'application/json');
    had.next = key; keep(LINK, had); st.modal = { t: 'solo-made', key: key, fresh: true }; A.paint(); // this device moves over by itself once the file is online
  };
  X.scopy = async function (b) {
    var t = P.link(loc.href, b.dataset.key, !!b.dataset.v), ok = false; try { await nav.clipboard.writeText(t); ok = true; } catch (e) { var a = doc.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; (doc.querySelector('dialog[open]') || doc.body).appendChild(a); a.select(); try { ok = doc.execCommand('copy'); } catch (x) { ok = false; } a.remove(); }
    U.toast(ok ? (b.dataset.v ? 'HR link copied. Share it with HR only' : 'Staff link copied') : 'This browser blocked copying.');
  };
  A.ins.co = function (t) { st.co = t.value; };

  /* ---------- works offline, and tells people when there is a new version ---------- */
  function offer(w) { waiting = w; U.toast('A new version is ready', 'supdate', 'Update'); }
  X.supdate = function () { U.hush(); if (waiting) { updating = true; waiting.postMessage('go'); } else loc.reload(); };
  function worker() {
    if (!nav.serviceWorker || !(loc.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(loc.hostname))) return;
    nav.serviceWorker.addEventListener('controllerchange', function () { if (updating) { updating = false; loc.reload(); } });
    nav.serviceWorker.register('sw.js').then(function (r) {
      if (r.waiting && nav.serviceWorker.controller) offer(r.waiting);
      r.addEventListener('updatefound', function () { var w = r.installing; if (w) w.addEventListener('statechange', function () { if (w.state === 'installed' && nav.serviceWorker.controller) offer(w); }); });
      doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') r.update().catch(function () {}); });
    }).catch(function () { /* the app still works, only not offline */ });
  }

  /* ---------- the sample company has a few requests, so the HR desk has something to show ---------- */
  var DEMO = [['design', 'nab', { Designer: 1, '3D artist': 1 }, ['o1', 'o2'], ['s1', 's2'], ['g4'], 'We are choosing a new camera and LED wall this year. Seeing them side by side will save us weeks of calls and demos.', 'ok'],
    ['studio', 'nab', { Producer: 1, 'Camera operator': 1, 'Video editor': 1 }, ['o1', 'o2', 'o4'], ['s1'], ['g3', 'g4'], 'Our editing takes too long. We want to test the new AI tools with the people who make them, then train the rest of the studio.', ''],
    ['design', 'aweasia', { '3D artist': 2, 'Technical artist': 1 }, ['o1', 'o2'], ['s1', 's3'], ['g1', 'g4'], 'Clients keep asking for headset work. We will try the new devices and bring back one pilot we can build in a month.', ''],
    ['live', 'plsgz', { 'Event producer': 1, 'Technical crew': 2 }, ['o2', 'o4'], ['s2', 's4'], ['g2'], 'We rent most of our stage gear. Meeting the makers directly should help us buy the pieces we rent most often.', 'ok'],
    ['brand', 'sxsw', { 'Marketing lead': 1 }, ['o5', 'o6'], ['s5'], ['g1'], 'We want to see how other brands launch to younger audiences, and share what we learn with every team.', 'hold'],
    ['it', 'twsg', { 'Systems engineer': 2, 'Security analyst': 1 }, ['o2', 'o4'], ['s2'], ['g4'], 'Two contracts end next year. We can meet every cloud supplier in one day, without a flight.', ''],
    ['people', 'hrtech', { 'People partner': 1, 'Learning lead': 1 }, ['o1', 'o6'], ['s1', 's2'], ['g5'], 'We are planning AI training for the whole company and want to learn what worked for others.', ''],
    ['sales', 'filmart', { 'Sales manager': 1, 'Account executive': 1 }, ['o3'], ['s4'], ['g2'], 'Buyers from across Asia are in one hall. We plan ten meetings before we go.', '']];
  function demo() {
    if (TS.link || DB.S.demo) return; var fy = A.FY0 + 1, req = {}, now = Date.now(); DB.S.demo = 1;
    DEMO.forEach(function (x, i) {
      var e = A.evAt(fy, x[1]), dep = A.dept(x[0]); if (!e || !dep) return;
      var d = { d: e.d || 2, picks: {}, own: {}, book: null, roles: x[2], gains: x[3], stays: x[4], goals: x[5], why: x[6], dept: x[0] }, r = A.request(e, d, dep, A.planOf(e, d)); r.id = 'demo' + i; r.ts = now - (i + 1) * 36e5; req[r.id] = r; if (x[7]) DB.S.decisions[r.id] = { s: x[7], at: now };
    });
    DB.S.desk.demo = { at: 1, req: req, fb: {}, sample: true }; DB.keepSolo();
  }

  TS.solo = { worker: worker, begin: begin, notes: notes, under: under, foot: foot, dlg: dlg, share: share, installed: installed };
})(window);
