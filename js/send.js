/* Travel Scanner: trips go to HR as an Excel file, and HR puts the files together on the HR desk.
   Used when the app runs on its own. Inside Claude, requests go to a shared database instead.
   With a company server later, open() and addFiles() are the two places to change. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, U = TS.ui, DB = TS.store, A = TS.app, X = A.acts, st = TS.st, doc = document, nav = root.navigator;
  var esc = U.esc, icon = U.icon, money = U.money, plural = U.plural, has = A.has;
  var XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', touch = !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
  var NOLIB = 'Part of the app did not load. Reload the page and try again.';

  function save(data, name, type) {
    var u = URL.createObjectURL(new Blob([data], { type: type || XL })), a = doc.createElement('a');
    a.href = u; a.download = name; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 6e4);
  }
  function safeName(s) { return s.replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function asFile(m) { try { var f = new File([m.u8], m.name, { type: XL }); return nav.share && nav.canShare && nav.canShare({ files: [f] }) ? f : null; } catch (e) { return null; } }

  /* ---------- staff: make the file, then share or save it ---------- */
  function mineNow() { return DB.myRequests().filter(function (r) { return r.ev && A.okEv(r.ev); }).sort(function (a, b) { return a.ev.from < b.ev.from ? -1 : a.ev.from > b.ev.from ? 1 : 0; }); }
  function rated() { return Object.keys(DB.S.own).map(function (k) { return DB.S.own[k]; }); }
  async function open(then) {
    var m = st.modal = { t: 'file', busy: true, then: then || '' }; A.paint();
    try {
      var data = DB.outbox(), L = mineNow(), teams = []; L.forEach(function (r) { var d = A.dept(r.dept); if (d && !has(teams, d.name)) teams.push(d.name); }); if (!L.length && A.dept()) teams = [A.dept().name];
      m.list = L; m.fb = rated(); m.gone = Object.keys(DB.S.gone).length; m.at = data.at; m.name = safeName(TS.setup.named((teams.length === 1 ? teams[0] + ' ' : '') + 'travel requests') + ' ' + C.fmtDate(A.TODAY)) + '.xlsx';
      m.u8 = await TS.xlsx.trips(L, A.cfg(), { today: A.TODAY, dept: teams.length === 1 ? teams[0] : '', fb: m.fb, data: data }); m.file = asFile(m);
    } catch (e) { m.err = e && e.code === 'lib' ? NOLIB : 'The file could not be made. Your trips are saved, so try again.'; if (root.console) console.error(e); }
    m.busy = false; A.paint();
  }
  function dlg(m) {
    if (m.busy) return A.dlgHead('Send to HR', 'Preparing your file') + '<p class="scan"><span class="spin"></span>This takes a second</p>';
    if (m.err) return A.dlgHead('Send to HR', '') + '<p class="err" role="alert">' + icon('info') + esc(m.err) + '</p><div class="dlg-f"><button type="button" class="btn solid" data-act="close">Close</button></div>';
    var L = m.list, n = L.length, few = L.slice(0, n > 5 ? 4 : 5), pax = L.reduce(function (s, r) { return s + r.pax; }, 0), tot = L.reduce(function (s, r) { return s + r.total; }, 0), to = A.cfg().to || '', mail = /^[^\s@]+@[^\s@]+$/.test(to), url = U.safeUrl(to);
    var what = [n ? plural(n, 'trip') + ', ' + plural(pax, 'person', 'people') + ', ' + money(tot) : '', m.gone ? plural(m.gone, 'trip') + ' withdrawn' : '', m.fb.length ? plural(m.fb.length, 'trip rating') : ''].filter(Boolean).join(', and ');
    var sv = function (solid, t) { return '<button type="button" class="btn' + (solid ? ' solid' : '') + '" data-act="fsave"' + (solid && !m.done ? ' data-focus' : '') + '>' + icon('download') + t + '</button>'; }, sh = function (solid) { return '<button type="button" class="btn' + (solid ? ' solid' : '') + '" data-act="fshare"' + (solid ? ' data-focus' : '') + '>' + icon('share') + 'Share</button>'; };
    return A.dlgHead('Send to HR', what || 'Nothing to send yet')
      + (n ? '<ul class="sendl">' + few.map(function (r) { return '<li><img src="img/t/' + A.imgOf(r.ev) + '.jpg" alt=""><span><b>' + esc(r.ev.name) + '</b><small>' + C.fmtRange(r.ev.from, r.ev.to) + ', ' + plural(r.pax, 'person', 'people') + '</small></span><b class="num">' + money(r.total) + '</b></li>'; }).join('') + (n > few.length ? '<li class="more"><span>And ' + (n - few.length) + ' more</span></li>' : '') + '</ul>' : '')
      + '<div class="filec">' + icon('file') + '<span><b>' + esc(m.name) + '</b><small>Every trip you have sent is inside, so HR always has your latest plan.</small></span></div>'
      + (m.done ? '<p class="note good" role="status">' + icon('check') + '<span>' + (m.done === 'share' ? 'Shared. HR adds the file to their desk.' : url ? 'Saved to your downloads. Now drop it in HR\u2019s folder.' : 'Saved to your downloads. Now attach it in an email or Teams chat to HR.') + '</span></p>' : '')
      + '<div class="dlg-f">' + (m.done ? sv(false, 'Save again') + (mail ? '<a class="btn" href="mailto:' + esc(encodeURIComponent(to).replace('%40', '@')) + '?subject=' + encodeURIComponent(m.name.replace(/\.xlsx$/, '')) + '&amp;body=' + encodeURIComponent('Hi, our travel requests are in the attached file. It goes into the HR desk in Travel Scanner.') + '">' + icon('send') + 'Write the email</a>' : url ? '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">' + icon('out') + 'Open HR\u2019s folder</a>' : '') + '<button type="button" class="btn solid" data-act="close">Done</button>'
        : '<button type="button" class="btn plain" data-act="close">Not now</button>' + (m.file ? touch ? sv(false, 'Save') + sh(true) : sh(false) + sv(true, 'Save the file') : sv(true, 'Save the file'))) + '</div>';
  }
  X.fopen = function () { open(''); };
  X.fsave = function () { var m = st.modal; if (!m || !m.u8) return; save(m.u8, m.name); DB.markSent(m.at); m.done = m.done || 'save'; A.paint(); };
  X.fshare = async function () {
    var m = st.modal; if (!m || !m.file) return;
    try { await nav.share({ files: [m.file], title: m.name.replace(/\.xlsx$/, '') }); DB.markSent(m.at); m.done = 'share'; }
    catch (e) { if (e && e.name === 'AbortError') return; m.file = null; U.toast('Sharing did not work here. Save the file instead.'); }
    A.paint();
  };
  /* My requests: the one button that matters, and HR's answer coming back */
  function head() {
    var n = mineNow().length, u = DB.unsent(); if (!n && !u) return '';
    return '<button type="button" class="btn' + (u ? ' solid' : '') + '" data-act="fopen">' + icon(u ? 'send' : 'file') + (u ? 'Send to HR' : 'Get the file again') + '</button>';
  }
  function back() {
    if (DB.S.admin || !mineNow().some(function (r) { return DB.inFile(r); })) return '';
    return '<p class="note backl" data-k="back">' + icon('inbox') + '<span>Did HR send a file back? <button type="button" class="lnk" data-act="freply">Open it to see their answers</button></span></p>';
  }

  /* ---------- opening files ---------- */
  var WHY = { file: 'is not a Travel Scanner file.', kind: 'is not an .xlsx file. Save it as .xlsx in Excel, then add it again.', big: 'is too big to be a Travel Scanner file.', newer: 'was made by a newer version. Reload this page, then add it again.', broken: 'is damaged. Ask the team to send it again.', lib: 'could not be opened. ' + NOLIB };
  async function readFile(f) {
    if (!/\.xlsx$/i.test(f.name || '')) throw { code: /\.(xls|xlsm|csv|ods|numbers)$/i.test(f.name || '') ? 'kind' : 'file' }; if (f.size > 30e6) throw { code: 'big' };
    var got = await TS.xlsx.read(await f.arrayBuffer()); if (got.org !== D.ORG.id) throw { code: 'org', org: got.org }; return got;
  }
  function why(e) { return e && e.code === 'org' ? (e.org ? 'belongs to a company setup. Open the HR link first, then add it again.' : 'was made with the sample teams. Ask them to open your staff link first.') : WHY[e && e.code] || WHY.broken; }
  function total(t) {
    var p = []; if (t.added) p.push(plural(t.added, 'trip') + ' added'); if (t.updated) p.push(t.updated + ' updated'); if (t.gone) p.push(t.gone + ' withdrawn'); if (t.rated) p.push(plural(t.rated, 'rating'));
    return p.length ? p.join(', ') : t.old && !t.same ? 'You already have a newer file from them' : 'Nothing new. You already had these.';
  }
  async function addFiles(files) {
    var H = st.hr, t = { added: 0, updated: 0, same: 0, gone: 0, rated: 0, old: 0 }, ok = 0, k, was = {}; if (!files.length || H.adding) return; H.adding = true; H.bad = []; A.paint();
    DB.requests().forEach(function (r) { was[r.id] = r.ts; });
    for (var i = 0; i < files.length; i++) { try { var n = DB.take(await readFile(files[i])); for (k in t) t[k] += n[k]; ok++; } catch (e) { if (root.console && !(e && e.code)) console.error(e); H.bad.push([files[i].name || 'That file', why(e)]); } }
    H.adding = false; var fresh = DB.requests().filter(function (r) { return was[r.id] !== r.ts; });
    if (fresh.length && !fresh.some(function (r) { return !H.f.fy || String(r.fy) === H.f.fy; })) H.f.fy = ''; // show what was just added, whatever year it is for
    if (ok) U.toast(total(t)); if (nav.storage && nav.storage.persist && ok) nav.storage.persist().catch(function () {}); A.paint();
  }
  async function readReply(files) {
    if (!files.length) return; try { var n = DB.reply(await readFile(files[0])); U.toast(n ? plural(n, 'answer') + ' from HR added' : 'No new answers to your trips in that file'); } catch (e) { U.toast((files[0].name || 'That file') + ' ' + why(e)); } A.paint();
  }
  var inp = doc.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,' + XL; inp.hidden = true; inp.id = 'xl-in'; inp.setAttribute('aria-hidden', 'true'); doc.body.appendChild(inp);
  function pick(fn, many) { inp.multiple = !!many; inp.value = ''; inp.onchange = function () { fn(Array.prototype.slice.call(inp.files)); }; inp.click(); }
  X.hadd = function () { pick(addFiles, true); }; X.freply = function () { pick(readReply, false); };
  X.hbad = function () { st.hr.bad = []; A.paint(); };

  /* ---------- the HR desk ---------- */
  function addBtn(solid) { return '<button type="button" class="btn' + (solid ? ' solid' : '') + '" data-act="hadd"' + (st.hr.adding ? ' disabled' : '') + '>' + (st.hr.adding ? '<span class="spin"></span>Adding' : icon('inbox') + 'Add files') + '</button>'; }
  function zone() { return '<section class="pane empty zone" data-k="zone">' + icon('inbox') + '<h2>Drop the files from staff here</h2><p>Each team sends you an Excel file. Add as many as you like, and the desk puts them together.</p>' + addBtn(true) + '</section>'; }
  function notes() {
    var b = st.hr.bad || [];
    return (b.length ? '<div class="note bad" role="alert" data-k="hbad">' + icon('alert') + '<span>' + b.slice(0, 6).map(function (x) { return '<b>' + esc(x[0]) + '</b> ' + esc(x[1]); }).join('<br>') + (b.length > 6 ? '<br>And ' + (b.length - 6) + ' more' : '') + '</span><button type="button" class="rnd" data-act="hbad" aria-label="Close">' + icon('x') + '</button></div>' : '')
      + (DB.S.full ? '<p class="note bad" role="alert">' + icon('alert') + '<span>This browser is out of space. Download the Excel file now, so nothing is lost when you close the page.</span></p>' : '');
  }
  function offBtn(r) { return r.uid === 'me' || r.sample ? '' : '<button type="button" class="rnd" data-act="hoff" data-id="' + esc(r.id) + '" aria-label="Take this request off the desk" title="Take off the desk">' + icon('trash') + '</button>'; }
  X.hoff = function (t) { st.modal = { t: 'confirm', title: 'Take this request off the desk?', text: 'It comes back if you add the same file again.', act: 'hoffyes', yes: 'Take it off', id: t.dataset.id }; A.paint(); };
  X.hoffyes = function (t) { st.modal = null; DB.dropReq(t.dataset.id); U.toast('Taken off the desk'); A.paint(); };

  /* ---------- drag files from the desktop ---------- */
  function files(e) { return DB.S.solo && e.dataTransfer && has(Array.prototype.slice.call(e.dataTransfer.types || []), 'Files'); }
  function desk() { return st.route === 'hr' && DB.S.admin; }
  doc.addEventListener('dragover', function (e) { if (!files(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = desk() || st.route === 'requests' ? 'copy' : 'none'; if (desk()) doc.body.classList.add('dropping'); });
  doc.addEventListener('dragleave', function (e) { if (!e.relatedTarget) doc.body.classList.remove('dropping'); });
  doc.addEventListener('drop', function (e) {
    if (!files(e)) return; e.preventDefault(); doc.body.classList.remove('dropping'); var L = Array.prototype.slice.call(e.dataTransfer.files);
    if (desk()) addFiles(L); else if (st.route === 'requests') readReply(L); else U.toast('Open the HR desk first, then drop the files there');
  });

  TS.send = { open: open, dlg: dlg, head: head, back: back, addBtn: addBtn, zone: zone, notes: notes, offBtn: offBtn, save: save, safeName: safeName, addFiles: addFiles, readReply: readReply };
})(window);
