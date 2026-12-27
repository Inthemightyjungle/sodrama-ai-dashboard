/* Travel Scanner: Rescan. The button on every page, what it does, and what people see of it.
   Looking costs no AI: plain code opens the events' own websites and compares (scan.js). One look counts for everyone.
   A clear new date is taken over at once. Only what is different but not clear, and pages about events we do not have, go to Claude
   for one short read (ai.js). Whatever was looked at or read is noted with the shared data, so nobody does it twice:
     events/x-<event>-<year>   what changed about an event, and what it was before
     scans/look-<year>         for each event: when it was last looked at, what its page said, the mark of the last difference that was dealt with, and when we last searched around for it
     scans/seen-<year>         pages a search brought back before
     scans/<year>-<topic>      when a topic was last searched
     scans/run-<year>          somebody is at it right now
   These notes never say who looked, or for which team.
   The web version has no look-up of its own. It takes the newest shared list (found.json), which is made in the same way. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, N = TS.scan, U = TS.ui, DB = TS.store, AI = TS.ai, A = TS.app, st = TS.st, X = A.acts;
  var esc = U.esc, icon = U.icon, plural = U.plural, has = A.has, DAY = 864e5, ME = Math.random().toString(36).slice(2, 9), wanted = false;

  /* ---------- what is known ---------- */
  function copy(o) { var r = {}, k; for (k in o) r[k] = o[k]; return r; }
  function note(name, fy) { var v = DB.S.scans[name + '-' + fy]; return v && typeof v === 'object' ? v : {}; }
  function memo(fy) { var m = note('look', fy).by; return m && typeof m === 'object' ? m : {}; }
  function last(fy) { return +note('look', fy).at || 0; }
  function day(t) { return C.ds(new Date(t)); }
  function ago(t) { var d = C.daysBetween(day(t), day(Date.now())); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 15 ? d + ' days ago' : C.fmtDate(day(t)); }
  function when(fy) { return ago(last(fy) || +C.pd(D.CHECKED)); }
  function young(d, days) { return /^\d{4}-\d\d-\d\d$/.test(d) && C.daysBetween(d, A.TODAY) <= days; }
  function running() { return st.news.s === 'run'; }
  /* the topics on screen that nobody has searched for this year, and the ones to search again */
  function missing(fy) { var o = N.topics(DB.S.scans, fy); return (st.dept ? A.topicsNow() : []).filter(function (t) { return !o[t]; }); }
  function stale(fy) { var T = st.dept ? A.topicsNow() : []; return N.fresh(T.length ? T : Object.keys(N.topics(DB.S.scans, fy)), DB.S.scans, fy, Date.now(), 7); }
  /* a team's own focus words are private, so when they were last searched is only kept on this device */
  function words(fy) {
    var f = st.dept && A.focusOf(st.dept), W = f ? f.words.slice(0, 3) : []; if (!W.length) return null;
    var h = N.hash(fy + '|' + W.join('|')); return (DB.S.prefs.sought || {})[h] > Date.now() - 7 * DAY ? null : { w: W, h: h };
  }

  /* what is new about an event, in two words. The pictures go with them */
  function kind(e) { var w = (e.chg && e.chg.was) || {}; return e.off ? 'Cancelled' : w.from ? 'New dates' : w.city || w.venue != null ? 'New place' : w.p ? 'New price' : ''; }
  var PIC = { Cancelled: 'x', 'New dates': 'calendar', 'New place': 'pin', 'New price': 'tag' };
  function pill(e) {
    var k = kind(e); if (k && (e.off || young(e.chg.at, 30))) return '<span class="pill chg">' + icon(PIC[k]) + k + '</span>';
    return e.live && young(e.at, 14) ? '<span class="pill">' + icon('plus') + 'Just added</span>' : '';
  }
  /* changed in the last 30 days, or added in the last 14 */
  function recent(fy) {
    var L = A.evs(fy, true), c = L.filter(function (e) { return kind(e) && e.chg && young(e.chg.at, 30); }), a = L.filter(function (e) { return e.live && !e.off && young(e.at, 14) && c.indexOf(e) < 0; }), by = function (x, y) { return x.from < y.from ? -1 : 1; };
    return { chg: c.sort(by), add: a.sort(by) };
  }

  /* ---------- one run ---------- */
  async function run(o) { // {fy, topics, words, only: one event, first: right after Search}
    var fy = o.fy, now = Date.now(), lock = note('run', fy), ctl = new AbortController(), only = o.only ? A.evAt(fy, o.only) : null, by = copy(memo(fy)), round = +note('look', fy).ar || 0, seen = copy(note('seen', fy).u), ask = [], cand = [], sought = [], looked = false, held = 0, err = null;
    var n = st.news = { s: 'run', step: o.first ? 'find' : 'look', fy: fy, first: !!o.first, only: only ? only.id : '', done: 0, of: 0, chg: [], sure: [], add: [], read: 0, left: 0, ctl: ctl }, opt = { signal: ctl.signal, wait: function (on) { n.wait = on; A.paint(); } };
    if (lock.by !== ME && now - (+lock.at || 0) < 18e4) { n.s = 'done'; if (!o.first) U.toast('Someone is checking right now. What they find shows up here too.'); A.paint(); return; }
    A.paint(); var all = function () { return A.evs(fy, true); };

    async function hold(on) { var t = Date.now(); if (on ? t - held < 6e4 : !held) return; held = on ? t : 0; await DB.saveScan('run-' + fy, { at: held, by: on ? ME : '' }); }
    /* what this run knows goes to everyone, group by group */
    async function save() { by = N.newer(by, memo(fy)); await DB.saveScan('look-' + fy, { at: looked ? Date.now() : last(fy), by: by, ar: round }); await hold(true); }
    async function take(f) { f.at = A.TODAY; var L = f.set.from || f.set.city || f.set.venue || f.set.tk || f.set.off ? n.chg : n.sure; if (!has(L, f.id)) L.push(f.id); await DB.saveFix(f); }
    /* what the pages say about one event: nothing to do, a change that is clear, or something to read */
    async function heard(e, v, wide) { var r = N.hear(by, e, v, wide, Date.now(), fy); if (r.fix) await take(r.fix); if (r.ask && !ask.some(function (a) { return a.e.id === e.id; })) ask.push(r.ask); }
    /* 1. the events' own websites */
    async function looks() {
      var L = all(), due = only ? [only].filter(N.page) : N.due(L, by, now), had = {}, again = {}, i = 0, j, g, urls, P, p; n.of = due.length; looked = !only; A.paint();
      while (i < due.length) {
        g = N.batch(due, i, again); urls = g.map(function (e) { return e.url; }).filter(function (u, q, a) { return !had[u] && a.indexOf(u) === q; }); P = urls.length ? await AI.look(urls, opt) : [];
        for (j = 0; j < urls.length; j++) had[urls[j]] = N.pageOf(P, urls[j]); // two shows can share one website
        for (j = 0; j < g.length; j++) { p = had[g[j].url]; if (N.thin(p) && !again[g[j].id]) { again[g[j].id] = 1; due.push(g[j]); } else await heard(g[j], N.judge(g[j], [p], { known: L }), false); }
        for (j in had) if (N.thin(had[j])) delete had[j]; // to be opened again
        i += g.length; n.done = Math.min(n.of, i); await save(); A.paint();
      }
    }
    /* 2. dates that are not official yet, and nothing about them on the event's own page: a few each day through a plain search */
    async function around() {
      var L = all(), T = only ? L.filter(function (e) { return e.id === only.id && e.st !== 'ok' && /^(none|\?)?$/.test((by[e.id] || [])[1] || ''); }) : now - round > 20 * 36e5 ? N.around(L, by, now).slice(0, 6) : [], i, j, g, P; if (!T.length) return;
      n.step = 'find'; A.paint();
      for (i = 0; i < T.length; i += 3) {
        g = T.slice(i, i + 3); P = await AI.seek(N.eventAsk(g), opt);
        for (j = 0; j < g.length; j++) await heard(g[j], N.judge(g[j], P, { found: 1, known: L }), true);
        round = only ? round : Date.now(); await save();
      }
    }
    /* 3. events we do not have yet: each topic once a week, for everyone */
    async function find() {
      var T = o.topics || [], known = all(), jobs = [], i, j, P, f, e; for (i = 0; i < T.length; i += 3) jobs.push({ t: T.slice(i, i + 3) }); if (o.words) jobs.push({ w: o.words.w }); if (!jobs.length) return;
      n.step = 'find'; A.paint();
      for (i = 0; i < jobs.length; i++) {
        var L = jobs[i].w || jobs[i].t; P = await AI.seek(N.topicAsk(L, fy, Math.floor(now / (7 * DAY))), opt); f = N.finds(P, known, seen, fy, A.TODAY, cand); cand = cand.concat(f.L); seen = f.seen;
        for (j = 0; j < f.about.length; j++) { e = known.filter(function (x) { return x.id === f.about[j][0]; })[0]; if (e) await heard(e, N.judge(e, [f.about[j][1]], { found: 1, known: known }), true); }
        sought.push(jobs[i]); await hold(true);
      }
    }
    /* 4. one short read of what is different or new, and nothing else */
    async function read() {
      var Q = ask.slice(0, 8), W = cand.slice(0, 10), r = null, i; if (!Q.length && !W.length) return; n.step = 'read'; A.paint();
      try { r = await AI.read({ fy: fy, ask: Q, cand: W, known: all(), signal: ctl.signal }); } catch (e) { if (e && e.code === 'cancelled') n.stopped = true; else n.say = AI.msg(e); }
      n.left = ask.length + cand.length - (r ? Q.length + W.length : 0); if (!r) return; n.read = Q.length + W.length; cand = cand.slice(W.length);
      for (i = 0; i < Q.length; i++) { N.heeded(by, Q[i]); if (r.fix[Q[i].e.id]) await take(r.fix[Q[i].e.id]); }
      if (r.got.length) { await DB.saveFound(r.got); n.add = r.got.map(function (x) { return x.id; }); }
    }

    try { await hold(true); if (!o.first) { await looks(); await around(); } if (!only) await find(); } catch (e) { err = e || {}; }
    if (err && err.code === 'blind') { await hold(false); await without(o, n); return; }
    if (!err || err.code === 'busy') await read();
    if (err) { n.busy = err.code === 'busy'; n.stopped = n.stopped || err.code === 'cancelled'; if (!n.busy && !n.stopped) n.say = AI.msg(err); }
    /* pages nobody has read yet are not marked as seen, and their topics are searched again next time */
    if (sought.length) {
      cand.forEach(function (c) { delete seen[c.k]; }); var keep = {}; Object.keys(seen).slice(-600).forEach(function (k) { keep[k] = seen[k]; }); await DB.saveScan('seen-' + fy, { at: Date.now(), u: keep });
      if (!cand.length) for (var i = 0; i < sought.length; i++) { if (sought[i].w) sawWords(o.words.h); else for (var j = 0; j < sought[i].t.length; j++) await DB.saveScan(fy + '-' + sought[i].t[j], { at: Date.now(), n: n.add.length }); }
    }
    if (Object.keys(by).length) await save(); await hold(false); n.s = 'done'; tell(n); A.paint();
  }
  function sawWords(h) { var o = {}, s = DB.S.prefs.sought || {}, k; for (k in s) if (s[k] > Date.now() - 30 * DAY) o[k] = s[k]; o[h] = Date.now(); DB.savePrefs({ sought: o }); }

  /* this person has no free look-up. What others found counts just the same. Only after a week, and only when they say yes, does their own Claude look */
  async function without(o, n) {
    var fy = o.fy, t = last(fy) || +C.pd(D.CHECKED);
    if (o.first) { await claude({ fy: fy, topics: o.topics, words: o.words }, n); return; }
    n.s = 'done'; n.blind = true;
    if (!o.only && Date.now() - t < 7 * DAY) U.toast('Last checked ' + ago(t) + '. That is recent enough, so nothing was used.'); else st.modal = { t: 'scanask', fy: fy, only: o.only || '' };
    A.paint();
  }
  /* Claude searches the web: dates that are not official yet, and topics nobody has searched for a week */
  function open(fy, only) { return A.evs(fy, true).filter(function (e) { return only ? e.id === only : e.st !== 'ok' && !e.off; }).sort(function (a, b) { return A.onList(b) - A.onList(a) || (a.from < b.from ? -1 : 1); }).slice(0, 12); }
  async function claude(o, n) {
    var fy = o.fy, i, L = o.dates ? open(fy, o.only) : [], T = o.topics || [], by = copy(memo(fy)), F, got; n = n || (st.news = { first: false, chg: [], sure: [], add: [], left: 0, fy: fy }); n.s = 'run'; n.step = L.length ? 'dates' : 'find'; n.ctl = new AbortController(); n.only = o.only || ''; n.done = 0; n.of = L.length; n.read = 0; n.ai = true; A.paint();
    try {
      var a = await AI.init(); if (!a.web) { n.s = 'off'; A.paint(); return; }
      if (L.length) {
        F = await AI.recheck({ fy: fy, list: L, signal: n.ctl.signal }); for (i = 0; i < F.length; i++) { F[i].at = A.TODAY; (F[i].set.from ? n.chg : n.sure).push(F[i].id); await DB.saveFix(F[i]); }
        L.forEach(function (e) { var k = by[e.id] || [0, '', '', 0]; by[e.id] = [Date.now(), F.some(function (f) { return f.id === e.id; }) ? 'same' : k[1] || 'none', k[2] || '', Date.now()]; }); n.done = L.length; await DB.saveScan('look-' + fy, { at: o.only ? last(fy) : Date.now(), by: by, ar: Date.now() });
      }
      if (T.length || o.words) {
        n.step = 'find'; A.paint(); got = await AI.scan({ topics: T.length ? T : A.topicsNow(), fy: fy, words: o.words ? o.words.w : [], known: A.evs(fy, true), signal: n.ctl.signal });
        await DB.saveFound(got); n.add = got.map(function (e) { return e.id; }); for (i = 0; i < T.length; i++) await DB.saveScan(fy + '-' + T[i], { at: Date.now(), n: got.length }); if (o.words) sawWords(o.words.h);
      }
    } catch (e) { if (e && e.code === 'cancelled') n.stopped = true; else n.say = AI.msg(e); }
    n.s = 'done'; tell(n); A.paint();
  }

  /* ---------- the web version: the list everyone shares ---------- */
  function marks(fy) { var o = {}; A.evs(fy, true).forEach(function (e) { o[e.id] = [e.from, e.to, e.city, e.venue, e.off || '', ((e.tk || [])[0] || {}).p].join('|'); }); return o; }
  async function fetchList(pressed) {
    var fy = st.fy, n, was = marks(fy), j = null, now2; if (pressed) { n = st.news = { s: 'run', step: 'list', fy: fy, chg: [], sure: [], add: [], read: 0, left: 0, done: 0, of: 0 }; A.paint(); }
    try { var r = await fetch('found.json', { cache: 'no-cache' }); j = r.ok ? await r.json() : null; } catch (e) { j = null; }
    if (j && j.v === 1) DB.takeNews(j); if (!pressed) return; n.s = 'done';
    if (!j || j.v !== 1) U.toast('No connection. This is the list from ' + when(fy) + '.');
    else { now2 = marks(fy); Object.keys(now2).forEach(function (k) { if (!was[k]) n.add.push(k); else if (was[k] !== now2[k]) n.chg.push(k); }); tell(n); }
    A.paint();
  }

  /* ---------- what people see ---------- */
  function sum(n) { return [n.chg.length ? n.chg.length + ' changed' : '', n.sure.length ? n.sure.length + ' confirmed' : '', n.add.length ? n.add.length + ' new' : ''].filter(Boolean); }
  function tell(n) {
    var L = sum(n), t, e, ai = n.ai ? '' : n.read ? ' Claude read ' + plural(n.read, 'short extract') + '.' : ' No AI used.'; if (n.first) return; // after Search, the results page says it
    if (n.only) { e = A.evAt(n.fy, n.only); t = n.say || (n.chg.length ? 'Checked: ' + (kind(e || {}) || 'something changed').toLowerCase() + '.' : n.sure.length ? 'Checked: the dates are official now.' : 'Checked, nothing changed.') + ai; }
    else if (n.step === 'list') t = L.length ? U.listing(L) + ' since you opened the app.' : 'This list is up to date. Last checked ' + when(n.fy) + '. No AI used.';
    else {
      t = n.stopped && !n.done ? 'Stopped.' : n.of ? 'Checked ' + (n.done < n.of ? n.done + ' of ' : '') + plural(n.of, 'event') + (L.length ? ': ' + U.listing(L) + '.' : '. Nothing has changed.') : L.length ? U.listing(L) + '.' : 'Looked for new events, and found none.'; if (!n.stopped || n.done) t += ai;
      if (n.busy || n.stopped && n.done < n.of) t += ' The rest follows next time.'; if (n.left) t += ' ' + plural(n.left, 'page') + ' still to read.'; if (n.say) t += ' ' + n.say;
    }
    U.toast(t, L.length && !n.only ? 'news' : '', 'See what changed');
  }
  function press() {
    var n = st.news, fy = st.fy, W, T, L; if (n.s === 'run') { U.toast(progress(n) + ' You can carry on with your work.', n.ctl ? 'stopscan' : '', 'Stop'); return; }
    if (!DB.S.hosted) { fetchList(true); return; }
    T = stale(fy); W = words(fy); L = N.due(A.evs(fy, true), memo(fy), Date.now());
    if (!L.length && !T.length && !W) { var R = recent(fy), c = R.chg.length + R.add.length; U.toast('Already checked ' + when(fy) + ', so there is nothing to look at yet.', c ? 'news' : '', 'See what changed'); return; }
    run({ fy: fy, topics: T, words: W });
  }
  /* right after Search: only topics nobody has searched for this year. Everything else is on the list already */
  function first() {
    if (!DB.S.hosted || running()) return; if (!DB.S.gotScans) { wanted = true; return; } wanted = false;
    var T = missing(st.fy), W = words(st.fy); if (T.length || W) run({ fy: st.fy, topics: T, words: W, first: true });
  }
  function progress(n) {
    var y = n.fy !== st.fy ? ' in ' + C.fyLabel(n.fy) : ''; if (n.wait) return 'Taking a short break, then it goes on by itself.';
    return n.step === 'read' ? 'Claude is reading what is different.' : n.step === 'dates' ? 'Claude is looking for official dates.' : n.step === 'list' ? 'Getting the newest list.' : n.step === 'find' || !n.of ? 'Looking for new events' + y + '.' : 'Checking ' + Math.min(n.of, n.done + 1) + ' of ' + plural(n.of, 'event') + y + '.';
  }
  function button() {
    var on = running(), t = on ? progress(st.news) : 'Last checked ' + when(st.fy);
    return '<button type="button" class="btn rs" data-k="rs" data-act="rescan"' + (on ? ' aria-busy="true"' : '') + ' aria-label="' + (on ? 'Checking now' : 'Rescan: look for new events and changes') + '" data-tip="' + esc(t) + '|' + (on ? 'You can carry on with your work.' : 'Adds new events and updates what changed, for everyone.\nNo AI used to look.') + '">' + (on ? '<span class="spin"></span>' : icon('refresh')) + '<span class="tx">' + (on ? 'Checking' : 'Rescan') + '</span></button>';
  }
  /* the line under the results */
  function line() {
    var n = st.news, fy = st.fy, T, R, c, wrap = function (h, live) { return '<div class="scan" data-k="scan"' + (live ? ' role="status"' : '') + '>' + h + '</div>'; };
    var g = '<a class="lnk" href="' + esc('https://www.google.com/search?q=' + encodeURIComponent(A.topicsNow().slice(0, 3).map(function (t) { return D.TOPICS[t]; }).join(' OR ') + ' conference OR expo ' + fy)) + '" target="_blank" rel="noopener">Search Google' + icon('out') + '</a>';
    if (n.s === 'run') return wrap('<span class="spin"></span><span>' + progress(n) + (n.step === 'find' && n.ai ? ' This can take a minute.' : '') + '</span>' + (n.ctl ? '<button type="button" class="btn sm" data-act="stopscan">Stop</button>' : ''), 1);
    R = recent(fy); c = [R.chg.length ? R.chg.length + ' changed' : '', R.add.length ? R.add.length + ' new' : ''].filter(Boolean); T = DB.S.hosted ? missing(fy) : [];
    return wrap(icon(n.say || n.s === 'off' ? 'info' : 'check') + '<span>' + (n.s === 'off' ? 'Live web search is not switched on for your Claude account.' : n.say ? esc(n.say) : n.first && n.fy === fy ? (n.add.length ? plural(n.add.length, 'new event') + ' found on the web.' : 'The web search found nothing new.') : 'Last checked ' + when(fy) + '.' + (c.length && !n.first ? ' ' + U.listing(c) + ' lately.' : '')) + (T.length ? ' ' + esc(U.listing(T.map(function (t) { return D.TOPICS[t]; }))) + (T.length === 1 ? ' was' : ' were') + ' not searched yet.' : '') + '</span>'
      + (c.length ? '<button type="button" class="btn sm" data-act="news">' + icon('list') + 'See what changed</button>' : '') + (T.length ? '<button type="button" class="btn sm" data-act="findnew">' + icon('globe') + 'Search the web for more</button>' : '<button type="button" class="btn sm" data-act="rescan">' + icon('refresh') + 'Rescan</button>') + g + (DB.S.hosted ? '' : '<button type="button" class="btn sm" data-act="special">' + icon('plus') + 'Special request</button>'), 1);
  }

  /* ---------- on an event's own page ---------- */
  function host(u) { return esc(N.host(u)); }
  /* "West Bund, Shanghai" and the city Shanghai: say it once */
  function place(v, c) { if (/to be announced/i.test(v || '')) v = ''; return !v || !c ? v || c || '' : v.toLowerCase().indexOf(c.toLowerCase()) >= 0 ? v : v + ', ' + c; }
  function wasText(e) { var w = (e.chg && e.chg.was) || {}, L = []; if (w.from) L.push(C.fmtRange(w.from, w.to)); if (w.venue || w.city) L.push(place(w.venue, w.city)); if (w.p) L.push(w.cur + ' ' + (+w.p).toLocaleString('en-SG') + ' a pass'); return esc(L.join('. ')); }
  function box(e) {
    if (e.sp) return ''; var fy = C.fyOf(e.from), k = memo(fy)[e.id] || [0], n = st.news, kd = kind(e), chg = e.chg && kd && (e.off || young(e.chg.at, 60)), url = chg && U.safeUrl(e.chg.url), busy = n.s === 'run' && n.only === e.id, t;
    t = !k[0] ? (e.live ? 'Added ' + ago(+C.pd(e.at || A.TODAY)) + '.' : 'Checked ' + ago(+C.pd(D.CHECKED)) + '.') : 'Checked ' + ago(k[0]) + (k[1] === '?' ? ', but its website could not be opened.' : k[1] === 'ask' ? '. Its website shows something different.' : k[1] === 'none' ? '. Its website has no dates for this year yet.' : chg ? '. This is what its website says.' : ', nothing changed.');
    return (chg ? '<section class="pane chgb" data-k="chg" role="note"><span class="chgi">' + icon(PIC[kd]) + '</span><div><h2>' + kd + '</h2><p>' + (e.off ? 'The website says this one is not taking place.' : 'It was ' + wasText(e) + '.') + ' Found ' + (url ? 'on <a class="lnk" href="' + esc(url) + '" target="_blank" rel="noopener">' + host(url) + icon('out') + '</a>' : '') + ' ' + ago(+C.pd(e.chg.at)) + '.</p></div>' + (DB.S.hosted && DB.S.canWrite ? '<button type="button" class="btn sm" data-act="unfix" data-id="' + esc(e.id) + '" data-v="' + fy + '">That is wrong</button>' : '') + '</section>' : '')
      + '<p class="chkl" data-k="chk">' + (busy ? '<span class="spin"></span><span>' + progress(n) + '</span>' : icon(k[1] === 'ask' || k[1] === '?' ? 'info' : 'check') + '<span>' + t + '</span>' + (DB.S.hosted && N.page(e) ? '<button type="button" class="lnk" data-act="checkone" data-id="' + esc(e.id) + '" data-v="' + fy + '">Check again</button>' : '')) + '</p>';
  }
  /* ---------- a trip that was sent before its event changed ---------- */
  function moved(r) {
    if (!r.ev || /^sp-/.test(r.ev.id) || r.ev.to < A.TODAY || DB.status(r) === 'no') return null; var e = A.evAt(r.fy, r.ev.id); if (!e) return null;
    return e.off ? { t: 'Cancelled', off: 1 } : e.from !== r.ev.from || e.to !== r.ev.to ? { t: C.fmtRange(e.from, e.to) } : e.city !== r.ev.city ? { t: esc(e.city), place: 1 } : null;
  }
  function movedNote(r) {
    var m = moved(r); if (!m) return '';
    return '<p class="mvd">' + icon('alert') + '<span>' + (m.off ? '<b>This event was cancelled.</b>' : '<b>' + (m.place ? 'The place' : 'Dates') + ' changed since you sent it.</b> Now ' + m.t + '.') + '</span>' + (m.off ? '' : '<button type="button" class="btn sm" data-act="editreq" data-id="' + esc(r.id) + '">Update the request</button>') + '</p>';
  }
  function movedPill(r) { var m = moved(r); return m ? '<span class="pill chg">' + icon(m.off ? 'x' : m.place ? 'pin' : 'calendar') + (m.off ? 'Cancelled by the organiser' : 'Now ' + m.t) + '</span>' : ''; }

  /* ---------- windows ---------- */
  function row(e, fresh) {
    var kd = fresh ? '' : kind(e), w = wasText(e), now2 = kd === 'New place' ? esc(place(e.venue, e.city)) : kd === 'New price' ? esc(e.tk[0].cur + ' ' + (+e.tk[0].p).toLocaleString('en-SG') + ' a pass') : C.fmtRange(e.from, e.to);
    return '<li class="nwr" data-k="nw-' + esc(e.id) + '"><img src="img/t/' + A.imgOf(e) + '.jpg" alt=""' + A.pos(e) + '><div><h3><a class="hit" href="#trip-' + esc(e.id) + '" data-act="openfrom" data-id="' + esc(e.id) + '" data-v="' + C.fyOf(e.from) + '">' + esc(e.name) + '</a></h3>'
      + (fresh ? '<p>' + esc(e.city) + ', ' + C.fmtRange(e.from, e.to) + '</p>' : kd === 'Cancelled' ? '<p>Not taking place this year</p>' : '<p><span class="vh">Was </span><s>' + w + '</s> <span class="vh">Now </span><b>' + now2 + '</b></p>') + A.rateLine(A.onEvent(e)) + '</div>' + (fresh ? '' : '<span class="pill chg">' + icon(PIC[kd]) + kd + '</span>') + '</li>';
  }
  function dlg(m) {
    if (m.t === 'scanask') {
      var L = open(m.fy, m.only), T = m.only ? [] : stale(m.fy);
      return A.dlgHead('Let Claude check instead?', 'The free check needs the Parallel Search connector, and it is not connected to your Claude.') + '<p class="ask1">Claude can search the web instead. That uses some of your Claude usage, so it only looks for ' + esc(U.listing([L.length ? (m.only ? 'the dates of ' + L[0].name : 'the official dates of ' + plural(L.length, 'event')) : '', T.length ? 'new events on ' + plural(T.length, 'topic') : ''].filter(Boolean)) || 'new events') + '. What it finds is shared with everyone.</p>'
        + '<p class="note">' + icon('info') + '<span>To use the free check, open Settings in Claude, choose Connectors and add Parallel Search.</span></p><div class="dlg-f"><button type="button" class="btn" data-act="close">Not now</button><button type="button" class="btn solid" data-act="scanai">Let Claude check</button></div>';
    }
    var R = recent(st.fy), n = R.chg.length + R.add.length;
    return A.dlgHead('What changed', C.fyLabel(st.fy) + ', last checked ' + when(st.fy)) + (n ? '' : '<p class="ask1">Nothing has changed lately.</p>') + (R.chg.length ? '<h3 class="nwh">Changed</h3><ul class="nws">' + R.chg.map(function (e) { return row(e); }).join('') + '</ul>' : '') + (R.add.length ? '<h3 class="nwh">New on the list</h3><ul class="nws">' + R.add.map(function (e) { return row(e, 1); }).join('') + '</ul>' : '');
  }

  /* ---------- buttons ---------- */
  X.rescan = function () { press(); };
  X.stopscan = function () { U.hush(); if (st.news.ctl) st.news.ctl.abort(); };
  X.findnew = function () { if (!running()) run({ fy: st.fy, topics: missing(st.fy), words: words(st.fy), first: true }); };
  X.news = function () { U.hush(); st.modal = { t: 'news' }; A.paint(); };
  X.checkone = function (t) { if (running()) { press(); return; } run({ fy: +t.dataset.v, only: t.dataset.id }); };
  X.scanai = function () { var m = st.modal; st.modal = null; claude({ fy: m.fy, only: m.only, dates: true, topics: m.only ? [] : stale(m.fy), words: m.only ? null : words(m.fy) }); };
  X.unfix = function (t) {
    var fy = +t.dataset.v, e = A.evAt(fy, t.dataset.id); if (!e || !e.chg) return;
    st.modal = { t: 'confirm', title: 'Put back what it was?', text: e.off ? 'Everyone sees this event again. The same change does not come back by itself.' : 'Everyone sees ' + ((e.chg.was.from && C.fmtRange(e.chg.was.from, e.chg.was.to)) || 'the old details') + ' again. The same change does not come back by itself.', act: 'unfixyes', yes: 'Put it back', id: e.id + '|' + fy }; A.paint();
  };
  X.unfixyes = function (t) { var a = t.dataset.id.split('|'); st.modal = null; DB.removeFix(a[0], +a[1]).then(function () { U.toast('Put back'); }, function () { U.toast('That did not save. Try again.'); }); A.paint(); };
  DB.on(function () { if (wanted && DB.S.gotScans) first(); });

  TS.news = { button: button, line: line, box: box, pill: pill, movedNote: movedNote, movedPill: movedPill, dlg: dlg, first: first, fetchList: fetchList, when: when, last: last, kind: kind };
})(window);
