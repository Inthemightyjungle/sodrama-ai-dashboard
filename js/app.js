/* Travel Scanner: the staff side. Search, results, trip page, my requests. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, S = TS.score, N = TS.scan, U = TS.ui, DB = TS.store, AI = TS.ai, F = TS.fb, L0 = TS.tl, doc = document;
  var esc = U.esc, icon = U.icon, money = U.money, plural = U.plural;
  var NOW = C.ds(new Date()), TODAY = NOW < D.CHECKED ? D.CHECKED : NOW, FY0 = C.fyOf(TODAY);
  var $app = doc.getElementById('app'), $dlg = doc.getElementById('dlg');
  var calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CAT_IMG = { ai: 'singapore-dusk', film: 'virtual-production', xr: 'virtual-production', live: 'concert', people: 'singapore-bay', defence: 'airshow', broadcast: 'studio', market: 'concert' };
  var CAT_TOPICS = { ai: ['genai', 'agents'], film: ['film', 'content'], xr: ['xr', 'games'], live: ['live', 'audio'], people: ['hr', 'learning'], defence: ['defence', 'content'], broadcast: ['broadcast', 'audio'], market: ['marketing', 'events'] };
  var AREAS = [['all', 'Anywhere'], ['Singapore', 'Singapore'], ['China', 'China'], ['Asia', 'Rest of Asia'], ['Europe', 'Europe'], ['US', 'US']];
  var SORTS = [['imp', 'Most important'], ['date', 'Soonest'], ['cost', 'Lowest cost'], ['age', 'Longest running'], ['new', 'Newest']], RATED = ['rated', 'Best rated'], FEW = 5;
  var DATES = { ok: 'Dates confirmed', exp: 'Dates expected', chk: 'Check the dates' };

  var st = TS.st = { route: 'search', trip: null, dept: null, fy: FY0 + 1, topics: null, area: 'all', month: null, sort: 'imp', csort: {}, more: {}, rest: false, sel: [], pick: false, open: {}, local: false, fx: {}, tier: {},
    news: { s: 'idle' }, live: {}, drafting: false, miss: null, modal: null, scroll: {}, hr: { tab: 'events', f: { fy: String(FY0 + 1), dest: '', ev: '', dept: '', month: '', status: '' }, open: {}, tables: {} }, setup: null, sOpen: {} };

  /* with a department's key a department works together, so "my list" is "our list" */
  function ours() { return DB.S.cloud && !DB.S.guest; }
  function my(big) { return ours() ? (big ? 'Our' : 'our') : (big ? 'My' : 'my'); }
  function your() { return ours() ? 'our' : 'your'; }
  function cfg() { return DB.S.cfg; }
  function dept(id) { id = id || st.dept; return cfg().depts.filter(function (d) { return d.id === id; })[0] || null; }
  /* what a department added to its scan, cleaned on the way in */
  function strs(a, n, m) { return (Array.isArray(a) ? a : []).filter(function (x) { return typeof x === 'string' && x.trim(); }).map(function (x) { return x.trim().slice(0, m || 90); }).slice(0, n || 12); }
  function focusOf(id) { var f = DB.S.focus[id || st.dept]; return f && typeof f === 'object' ? { pts: strs(f.pts), brief: typeof f.brief === 'string' ? f.brief.slice(0, 260) : '', topics: strs(f.topics, 8, 20).filter(function (t) { return D.TOPICS[t]; }), words: strs(f.words, 8, 40).filter(AI.safeWord), at: +f.at || 0, ai: !!f.ai } : null; }
  function baseTopics() { var d = dept(), f = d && focusOf(d.id), a = d ? d.topics.slice() : []; (f ? f.topics : []).forEach(function (t) { if (!has(a, t)) a.push(t); }); return a; }
  function topicsNow() { return st.topics || baseTopics(); }
  function fyText(y) { return 'Apr ' + y + ' to Mar ' + (y + 1); }
  function has(a, x) { return (a || []).indexOf(x) >= 0; }
  function flip(a, x) { a = (a || []).slice(); var i = a.indexOf(x); if (i < 0) a.push(x); else a.splice(i, 1); return a; }

  /* ---------- events ---------- */
  function okEv(e) { return e && typeof e.name === 'string' && typeof e.city === 'string' && /^\d{4}-\d\d-\d\d$/.test(e.from) && /^\d{4}-\d\d-\d\d$/.test(e.to) && Array.isArray(e.topics) && D.CATS[e.cat] && /^[\w-]+$/.test(e.id); }
  /* tidy what earlier searches saved: top-price tickets, offers that are none, and games shows filed under marketing */
  function tidyLive(e) {
    if (!e.live) return e; var o = DB.clone(e), c = D.CITY[o.city], t = o.tk && o.tk[0], f = (t && cfg().fx[t.cur]) || 1;
    if (c && (!D.COUNTRY[o.country] || o.country === 'Other')) o.country = c.country;
    if (o.cat === 'market' && has(o.topics, 'games')) o.cat = 'xr';
    if (t && t.p === t.hi && t.lo < t.hi * 0.55) t.p = AI.usual(t.lo, t.hi);
    if (t && t.p * f > 5000) delete o.tk;
    if (o.deal) { var q = N.offer(o.deal.text); o.deal = q ? { text: q.text, until: o.deal.until || q.until } : null; }
    return o;
  }
  /* every event we know, each show once: ours, what searches found, and what changed since. Put together again only when something changes */
  var lot = {};
  function lots() {
    if (lot.f === DB.S.found && lot.c === DB.S.cfg) return lot; var all = Object.keys(DB.S.found).map(function (k) { return DB.S.found[k]; });
    lot = { f: DB.S.found, c: DB.S.cfg, y: {}, m: {}, P: N.pool(D.EVENTS, all.filter(okEv).map(tidyLive), all.filter(function (x) { return x && x.fix === 1; })) }; return lot;
  }
  /* one year's events. all: with the cancelled ones, for people who planned to go */
  function evs(fy, all) { var m = lots(), k = fy + (all ? '+' : ''); return (m.y[k] || (m.y[k] = N.year(m.P, +fy, TODAY, all))).slice(); }
  /* a show that a search found under its own name may be one we have already */
  function canon(id) { return N.canon(lots().P, id); }
  /* one event in one year. The list and the ticks remember the year too, because most events come back every year */
  function evAt(fy, id) {
    if (/^sp-/.test(id)) return evGet(id);
    var o = lots(), m = o.m[fy]; if (!m) { m = o.m[fy] = {}; evs(fy, true).forEach(function (e) { m[e.id] = e; }); } return m[canon(id)] || null;
  }
  function evGet(id) {
    if (/^sp-/.test(id)) { // a special request: it lives in its draft, on the list, or in what was sent
      var own = [st.dept].concat(cfg().depts.map(function (d) { return d.id; }), 'none').map(function (t) { var d = DB.draft(t + '~' + id); return d && d.ev; }).filter(okEv)[0]; if (own) return own;
      var m = DB.myRequests().filter(function (r) { return r.ev && r.ev.id === id; })[0]; if (m) return m.ev;
      for (var key in DB.S.lists) { var v = DB.S.lists[key][id]; if (v && okEv(v.e)) return v.e; } return null;
    }
    return [st.fy, FY0 + 1, FY0, FY0 + 2, FY0 + 3].reduce(function (e, y) { return e || evAt(y, id); }, null);
  }
  function imgOf(e) { var c = D.CITY[e.city], k = [e.img, c && c.img, CAT_IMG[e.cat]].filter(function (x) { return x && D.PHOTOS[x]; })[0]; return k || 'jewel'; }
  function pos(e) { var p = D.PHOTOS[imgOf(e)].pos; return p ? ' style="object-position:' + p + '"' : ''; }
  function catDot(cat) { var c = D.CATS[cat]; return '<span class="dot k' + c.n + '">' + icon(c.icon) + '</span>'; }
  function lens(cat, tag) { return '<span class="lens">' + catDot(cat) + '<span>' + esc(tag ? D.CATS[cat].tag : D.CATS[cat].label) + '</span></span>'; }
  function region(e) { return C.geo(e).region; }
  function monthOf(s) { return C.pd(s).getMonth(); }
  function dealOf(e) { return e.deal && e.deal.text && (!e.deal.until || e.deal.until >= TODAY) ? e.deal.text + (e.deal.until ? ', until ' + C.fmtDate(e.deal.until) : '') : ''; }
  /* ---------- how long it has run, and who has been ---------- */
  function yearsOf(e) { return e.since ? Math.max(0, +e.from.slice(0, 4) - e.since) : null; }
  function isNew(e) { var y = yearsOf(e); return !!e.isNew || (y != null && y <= 1); }
  function histText(e) {
    var y = yearsOf(e); if (e.isNew) return e.isNew; if (y == null) return e.hist || 'First year not confirmed';
    return y === 0 ? 'First ever show' : y === 1 ? 'Second year running' : (e.sq ? '' : 'About ') + y + ' years running';
  }
  function histPill(e) { return isNew(e) ? '<span class="pill new">' + icon('spark') + 'New event</span>' : yearsOf(e) != null ? '<span class="pill">' + icon('hist') + histText(e) + '</span>' : e.sp ? '' : '<span class="pill">' + icon('hist') + 'First year not confirmed</span>'; }
  var plainName = F.plain, SAME = { canon: canon, known: function (c) { return !!D.CITY[c]; } };
  function went(t, e) { return F.went(t, e, SAME); }
  /* past trips and what people said about them, worked out once and again only when something changes */
  var said = {};
  function seen() { var f = DB.feedback(), P = lots().P; if (said.p !== DB.S.past || said.f !== f || said.l !== P) said = { p: DB.S.past, f: f, l: P, trips: F.trips(DB.S.past, f), ev: {}, y: {} }; return said; }
  function pastList() { return seen().trips; }
  function onEvent(e) {
    var m = seen(), k = e.id + '|' + e.name + '|' + e.city; if (m.ev[k]) return m.ev[k];
    var T = m.trips.filter(function (t) { return went(t, e); }), ids = T.map(function (t) { return t.id; }), L = ids.length ? m.f.filter(function (f) { return has(ids, f.id); }) : [];
    return (m.ev[k] = { trips: T, said: L, s: F.stats(L) });
  }
  function pastOf(e) { return onEvent(e).trips; }
  function rating(v) { return v.toFixed(1); }
  /* every show our teams have rated, once each: with its event this year, or the next one we know of */
  function rated(fy) {
    var m = seen(); return m.y[fy] || (m.y[fy] = F.shows(m.trips, m.f, evs(fy), went).map(function (x) { x.nx = x.e || (x.trips[0].ev && evGet(x.trips[0].ev)) || null; return x; }));
  }
  function teamName(id) { var d = dept(id); return d ? d.name : ''; }
  function rateTip(at) { var s = at.s; return ' data-tip="' + rating(s.all) + ' of 5 from ' + plural(s.n, 'person', 'people') + '|Overall experience ' + rating(s.x) + '\nRelevant to our work ' + rating(s.r) + '"'; }
  /* gold stars, the number, and which team gave them: the line people must not miss when they choose */
  function rateLine(at, big, tag, words) { tag = tag || 'p'; if (words == null) words = at && at.s ? 'Rated by ' + F.teams(at.said, teamName) : ''; return at && at.s ? '<' + tag + ' class="rl' + (big ? ' big' : '') + '"' + rateTip(at) + '>' + U.stars(at.s.all) + '<b class="num">' + rating(at.s.all) + '</b>' + (words ? '<span>' + esc(words) + '</span>' : '') + '</' + tag + '>' : ''; }
  function wentWho(t) { var L = (Array.isArray(t.d) ? t.d : []).map(function (x) { var d = dept(x.id); return d ? d.name : ''; }).filter(Boolean); return L.length ? U.listing(L) : 'One of our teams'; }
  function wentWhen(t) { var x = C.pd(t.from); return C.MON[x.getMonth()] + ' ' + x.getFullYear(); }
  function repPill(p) { return p.length ? '<span class="pill rep">' + icon('alert') + 'Repeat: ' + esc(wentWho(p[0])) + ' went, ' + wentWhen(p[0]) + '</span>' : ''; }
  function ring(n, tip) { return '<span class="ring" style="--v:' + n + '"' + (tip ? ' data-tip="' + esc(tip) + '"' : '') + ' role="img" aria-label="Importance ' + n + ' of 100"><b>' + n + '</b></span>'; }
  function impTip(x) { var q = x.ip; return x.i + ' of 100, importance|Team match ' + q.team + '\nCompany priorities ' + q.prio + '\nSize and history ' + q.name + '\nValue for money ' + q.value + (q.rate != null ? '\nPast teams\u2019 rating ' + q.rate : '') + (x.fx ? '\nMatches your focus' : ''); }

  function liveOf(e) {
    var q = DB.S.quotes[e.id]; if (!q) return null; var o = {};
    ['flight', 'hotel', 'tk', 'train'].forEach(function (k) {
      o[k] = (Array.isArray(q[k]) ? q[k] : []).map(function (x) { return { label: String(x.label || 'Live price'), s: +x.s || 0, lo: +x.lo || 0, hi: +x.hi || 0, url: U.safeUrl(x.url), src: String(x.src || ''), at: /^\d{4}-\d\d-\d\d$/.test(x.at) ? x.at : D.CHECKED, st: k === 'hotel' ? (+x.st === 4 ? 4 : 3) : 0 }; }).filter(function (x) { return x.s > 0; });
    });
    return o;
  }
  /* a fitting picture for each "what it covers" tile */
  var HINT = [[/cyber|security|risk|rules|polic/i, 'shield'], [/cloud|server|data cent|infrastructure|platform|streaming/i, 'server'], [/train|skill|learn|hands-on/i, 'layers'], [/audio|sound|radio|podcast|music/i, 'mic'], [/camera|studio|broadcast|capture/i, 'camera'], [/stage|light|show control|premiere|flying/i, 'stage'], [/film|video|post|vfx|anim|3d|graphics|production/i, 'clapper'],
    [/\bAI\b|artificial|model|robot|demo/i, 'spark'], [/\b(AR|VR|XR)\b|headset|glasses|immersive|game|haptic|hardware/i, 'headset'], [/business|trade|buy|market|partner|sponsor|sell|industry|brand|meeting/i, 'handshake'], [/data|measur|result|automat|digital/i, 'chart'], [/hir|talent|employee|deleg|creator|fan|visitor|audience|start-up/i, 'people'], [/stor|content|talk|case|forum|session|brief|media/i, 'chat']];
  function hint(t, d) { for (var i = 0; i < HINT.length; i++) if (HINT[i][0].test(t)) return HINT[i][1]; return d; }
  function hints(list, d) { var used = {}; return list.map(function (t) { var h = hint(t, d), alt = ['spark', 'layers', 'compass', 'globe']; while (used[h] && alt.length) h = alt.shift(); used[h] = 1; return h; }); }
  function google(q) { return 'https://www.google.com/search?q=' + encodeURIComponent(q); }

  /* ---------- a person's working copy of a trip ---------- */
  /* every team has its own drafts, so one team's reasons never show up in another's */
  function dkey(e, team) { return (team || st.dept || 'none') + '~' + (/^sp-/.test(e.id) ? e.id : C.fyOf(e.from) + '.' + e.id); }
  function startRoles(dep) { var r = {}; if (dep && dep.roles[0]) r[dep.roles[0]] = 1; return r; }
  function draftOf(e) {
    var dep = dept(), P = lots().P, was = DB.draft(dkey(e)) || Object.keys(P.ids).filter(function (k) { return P.ids[k] === e.id; }).map(function (k) { return DB.draft(dkey({ id: k, from: e.from })); }).filter(Boolean)[0]; // started while the show was on the list twice
    return was || { d: e.d || 2, picks: {}, own: {}, book: null, roles: startRoles(dep), gains: [], stays: [], goals: null, why: '', dept: dep && dep.id };
  }
  /* the trip being worked on: the open page, or the one in the reason form on the list */
  function cur() { var m = st.modal; return m && m.t === 'why' ? evAt(m.fy, m.id) : evGet(st.trip); }
  function editOf(e, fn) { if (!e) return; var d = DB.clone(draftOf(e)); fn(d, e); if (e.sp || /^sp-/.test(e.id)) d.ev = e; if (d.req) d.ch = true; DB.saveDraft(dkey(e), d); paint(); }
  function edit(fn) { editOf(cur(), fn); }
  /* only roles the team still has, so nobody is counted who is not on show */
  function paxOf(d) { var dep = dept(d.dept) || dept(), r = d.roles || {}; return (dep ? dep.roles : Object.keys(r)).reduce(function (s, k) { return s + (+r[k] || 0); }, 0); }
  function lastBook(e) { var x = C.addDays(e.a || e.from, -10); return x < TODAY ? TODAY : x; }
  function planOf(e, d) {
    var b = d.book && d.book >= TODAY ? (d.book > lastBook(e) ? lastBook(e) : d.book) : null;
    return C.plan(e, { d: d.d, picks: d.picks, own: d.own, live: liveOf(e), book: b, pax: paxOf(d), arr: d.arr, post: d.post, room: d.room }, cfg(), TODAY);
  }
  /* the starting plan for a card, worked out once until prices or settings change */
  var memo = {}, memoCfg = null, memoQ = null, memoF = null;
  function basePlan(e) {
    if (memoCfg !== DB.S.cfg || memoQ !== DB.S.quotes || memoF !== DB.S.found) { memo = {}; memoCfg = DB.S.cfg; memoQ = DB.S.quotes; memoF = DB.S.found; }
    var k = e.id + e.from; return memo[k] || (memo[k] = C.plan(e, { live: liveOf(e) }, cfg(), TODAY));
  }
  function goalsOf(e, d) { return d.goals || S.goalsFor(e.topics, cfg().goals).slice(0, 2); }

  /* ================= shared parts ================= */
  function bar() {
    var num = { list: st.dept ? entries(st.fy).length : 0, requests: myReqs().length }, late = TS.past ? TS.past.due().length : 0, yes = TS.remind ? TS.remind.fresh().length : 0, r = st.route, L = DB.S.guest && DB.S.admin && !st.dept ? [] : [['list', 'list', my(1) + ' list'], ['requests', 'ticket', my(1) + ' requests']]; if (!DB.S.guest || DB.S.admin) L.push(['past', 'hist', 'Past trips']);
    if (DB.S.admin) L.push(['hr', 'chart', 'HR desk'], ['setup', 'sliders', 'Setup']);
    return '<div class="bar-w" data-k="bar"><header class="bar glass' + (DB.S.admin ? ' full' : '') + (DB.S.cloud ? ' kb' : '') + '"><a class="brand" href="#search" aria-label="' + esc(TS.setup.named('Travel Scanner')) + ', search">' + (D.ORG.logo ? '<img src="' + esc(D.ORG.logo) + '" alt="' + esc(D.ORG.full || D.ORG.name) + '">' : icon('brand', 'mark')) + '<span>Travel Scanner</span></a><nav class="nav" aria-label="Main">'
      + L.map(function (x) { return '<a href="#' + x[0] + '"' + (r === x[0] ? ' aria-current="page"' : '') + ' aria-label="' + x[2] + (x[0] === 'requests' ? (yes ? ', ' + plural(yes, 'trip') + ' approved' : late ? ', ' + plural(late, 'trip') + ' to rate' : '') : '') + '">' + icon(x[1]) + '<span class="tx">' + x[2] + '</span>' + (num[x[0]] ? '<span class="n">' + num[x[0]] + '</span>' : '') + (x[0] === 'requests' && (yes || late) ? '<span class="due' + (yes ? ' yes' : '') + '">' + icon(yes ? 'check' : 'star') + '</span>' : '') + '</a>'; }).join('')
      + '</nav>' + TS.news.button() + (DB.S.cloud ? TS.cloud.bar() : DB.S.solo ? '' : '<claude-comment data-k="cmt"></claude-comment><claude-share data-k="share"></claude-share>') + '</header></div>';
  }
  function year(id) {
    var max = 3, v = st.fy - FY0;
    return '<div class="year"><div class="lab"><b id="yl-' + id + '">Financial year</b><span>' + fyText(st.fy) + '</span></div>'
      + '<input class="bead" type="range" id="yr-' + id + '" min="0" max="' + max + '" step="1" value="' + v + '" data-in="fy" aria-labelledby="yl-' + id + '" aria-valuetext="' + fyText(st.fy) + '" style="--p:' + (v / max * 100) + '%">'
      + '<div class="ticks">' + [0, 1, 2, 3].map(function (i) { return '<button type="button" tabindex="-1" class="' + (i === v ? 'on' : '') + '" data-act="fy" data-v="' + (FY0 + i) + '">' + C.fyLabel(FY0 + i) + '</button>'; }).join('') + '</div></div>';
  }
  function foot() {
    return '<footer class="foot" data-k="foot"><span>Prices ' + (TS.news.last(st.fy) ? 'checked ' + C.fmtDate(D.CHECKED) + ', dates ' + TS.news.when(st.fy) : 'and dates checked ' + C.fmtDate(D.CHECKED)) + '. Always confirm before you book.</span><span>' + (TS.solo ? TS.solo.foot() : '') + '<button type="button" data-act="credits">Photo credits</button></span></footer>';
  }
  /* ---------- ticks, and what is on the list ---------- */
  function skey(e) { return C.fyOf(e.from) + '.' + e.id; }
  /* ticks belong to the year on screen. Ticks made in another year wait there */
  function ticked() { return st.sel.filter(function (k) { return k.indexOf(st.fy + '.') === 0; }); }
  function picked() { return ticked().map(function (k) { return evAt(st.fy, k.slice(5)); }).filter(Boolean); }
  function untick(L) { st.sel = st.sel.filter(function (k) { return !has(L, k); }); }
  function tickBtn(e) { return '<button type="button" class="ckb" role="checkbox" aria-checked="' + has(st.sel, skey(e)) + '" data-act="sel" data-id="' + esc(e.id) + '" data-v="' + esc(skey(e)) + '" aria-label="Select ' + esc(e.name) + '" title="Select">' + icon('check') + '</button>'; }
  function myReqs() { return DB.myRequests().filter(function (r) { return !st.dept || r.dept === st.dept; }); }
  /* a team's trips for one year: what was put on the list, plus anything already sent to HR */
  var seenE = {};
  function entries(fy) {
    var key = st.dept + '-' + fy, items = DB.S.lists[key], m = seenE[key], P = lots().P; if (m && m.i === items && m.r === DB.S.mine && m.p === P) return m.o;
    var by = {}, out = L0.sorted(items).map(function (x) { return (by[canon(x.id)] = { id: x.id, e: x.e, r: [] }); });
    myReqs().reverse().forEach(function (r) { if (r.fy !== fy || !r.ev || !okEv(r.ev)) return; var k = canon(r.ev.id), x = by[k]; if (!x) { x = by[k] = { id: r.ev.id, e: r.ev, r: [] }; out.push(x); } x.r.push(r); });
    seenE[key] = { i: items, r: DB.S.mine, p: P, o: out }; return out;
  }
  function onList(e) { return !!st.dept && entries(C.fyOf(e.from)).some(function (x) { return canon(x.id) === e.id; }); }
  function listPill(e) { return onList(e) ? '<span class="pill onlist">' + icon('check') + 'On ' + my() + ' list</span>' : ''; }
  /* the little that is kept with a list, in case the event is later taken off the site */
  function brief(e) { var o = {}; ['id', 'name', 'city', 'country', 'from', 'to', 'a', 'd', 'cat', 'topics', 'img', 'st', 'url', 'line', 'venue', 'sp'].forEach(function (k) { if (e[k] != null) o[k] = e[k]; }); return o; }
  /* put events on the list, each in its own year */
  function toList(L) {
    var years = {}, n = 0, had = 0, jobs = []; L.forEach(function (e) { if (onList(e)) { had++; return; } var y = C.fyOf(e.from); (years[y] = years[y] || []).push(e); });
    Object.keys(years).forEach(function (y) {
      var a = L0.add(DB.list(st.dept, +y), years[y].map(function (e) { return { id: e.id, e: brief(e) }; }), Date.now()); n += a.n; had += a.had;
      years[y].forEach(function (e) { var d = DB.draft(dkey(e)); if (d && d.off) { d = DB.clone(d); delete d.off; DB.saveDraft(dkey(e), d); } });
      jobs.push(DB.saveList(st.dept, +y, a.part));
    });
    var done = Promise.all(jobs); done.catch(function () { U.toast('That did not save. Try again.'); });
    return { n: n, had: had, done: done };
  }

  /* ================= search ================= */
  function vSearch() {
    var d = dept();
    return '<div class="sky" data-k="sky" aria-hidden="true"><img src="img/sky.jpg" alt=""><div class="jet"><svg viewBox="0 0 120 44"><path d="M4 23 0 6h9l14 13 66-1c12 0 22 2 26 6-3 4-14 6-26 6H24C14 30 6 28 4 23z"/><path d="M50 26 30 43h9l33-16zM58 19 44 6h7l22 13z"/><circle cx="31" cy="43" r="1.800"/><circle cx="45" cy="6" r="1.400"/></svg></div></div>'
      + '<main id="main"><section class="wrap home" data-k="home">' + (TS.solo ? TS.solo.notes(true) : '') + '<h1 tabindex="-1">Find trips worth taking</h1>'
      + '<div class="glass finder" data-k="finder">' + (!DB.S.known ? '<p class="scan" data-k="wait"><span class="spin"></span>Opening your space</p>' : !d || st.pick ? teamGrid() : '')
      + (d && !st.pick ? '<div class="about" data-k="about"><div><h2>' + icon(d.icon) + esc(d.full) + '</h2><p>' + esc(d.duty) + '</p>' + (ours() ? '' : '<button type="button" class="lnk" data-act="chteam">Change team</button>') + '</div><div class="chips" role="group" aria-label="Topics to search">' + topicChips(d) + '</div></div>' + focusPanel(d) : '')
      + '<div class="go" data-k="go">' + year('home') + '<button type="button" class="btn solid xl" data-act="search">' + icon('search') + 'Search</button></div>'
      + (st.miss === 'team' ? '<p class="err" role="alert" data-k="miss">' + icon('info') + 'Pick your team first.</p>' : '') + '</div>'
      + '<div class="under onphoto" data-k="under"><button type="button" class="btn" data-act="special">' + icon('plus') + 'Special request</button>' + (DB.S.cloud ? TS.cloud.under() : '') + (TS.solo ? TS.solo.under() : '') + '</div>' + (TS.solo ? TS.solo.notes() : '') + '</section></main>'
      + '<div class="hdock glass" data-k="hdock"><span><b>' + (d ? esc(d.name) : 'Pick your team') + '</b><span>' + fyText(st.fy) + '</span></span><button type="button" class="btn solid" data-act="search">' + icon('search') + 'Search</button></div>';
  }
  function teamGrid() {
    var d = dept(); if (ours()) return '<p class="scan" data-k="noteam">' + icon('info') + 'Your department is no longer in the setup. Ask HR to add it again.</p>';
    return '<div class="pickt" data-k="pickt"><h2>Which team are you in?</h2>' + (d ? '<button type="button" class="btn sm" data-act="keepteam">Stay with ' + esc(d.name) + '</button>' : '<span>' + (DB.S.guest ? 'What you plan stays on this device until you type an access key.' : 'Other teams cannot see what you plan here.') + '</span>') + '</div>'
      + '<div class="teams" data-k="teams" role="radiogroup" aria-label="Pick your team">' + cfg().depts.map(function (x) { return '<button type="button" class="team" role="radio" data-k="tm-' + esc(x.id) + '" aria-checked="' + (st.dept === x.id) + '" data-act="team" data-v="' + esc(x.id) + '" title="' + esc(x.full) + '">' + icon(x.icon) + '<span>' + esc(x.name) + '</span></button>'; }).join('') + '</div>';
  }
  /* what the team wants to scan for: rough points in, a clear brief out */
  function focusPanel(d, dlg) {
    var f = focusOf(d.id) || { pts: [], brief: '', topics: [], words: [] }, x = st.fx[d.id] || {}, open = dlg || st.open.focus, id = dlg ? 'd' : 's', n = f.pts.length;
    var pts = f.pts.map(function (p, i) { return '<li class="fpt" data-k="fp-' + i + '-' + esc(p.slice(0, 24)) + '"><span>' + esc(p) + '</span>' + (DB.S.canWrite ? '<button type="button" data-act="fdel" data-n="' + i + '" aria-label="Remove: ' + esc(p) + '">' + icon('x') + '</button>' : '') + '</li>'; }).join('');
    var body = (n ? '<ul class="fpts">' + pts + '</ul>' : '<p class="lbl">Add what your team wants to learn, find or fix next year. A few words each.</p>')
      + (f.brief ? '<p class="brief">' + icon('spark') + '<span>' + esc(f.brief) + '</span></p>' : '')
      + (DB.S.canWrite ? '<div class="fadd"><label class="vh" for="fadd-' + id + '">Add a point</label><input class="in" id="fadd-' + id + '" data-enter="fadd" maxlength="90" placeholder="' + (n ? 'Add another point' : 'For example: faster 3D set building') + '"><button type="button" class="btn" data-act="fadd" data-v="' + id + '">' + icon('plus') + 'Add</button>'
        + (n ? (x.busy ? '<button type="button" class="btn solid" data-act="fstop"><span class="spin"></span>Stop</button>' : '<button type="button" class="btn solid" data-act="frefine">' + icon('spark') + (DB.S.hosted ? 'Refine with AI' : 'Tidy up') + '</button>') : '') + '</div>' : '')
      + (x.err ? '<p class="err" role="alert">' + icon('info') + esc(x.err) + '</p>' : '') + (x.r ? refined(d, x.r) : '')
      + '<p class="lbl fine">' + (DB.S.solo || DB.S.guest ? 'Kept on this device only.' : DB.S.cloud ? 'Only your department can see this.' : 'Only you can see this.') + ' Leave out names, clients and budgets.</p>';
    if (dlg) return '<div class="focus on" data-k="focus">' + body + '</div>';
    return '<div class="focus' + (open ? ' on' : '') + '" data-k="focus"><button type="button" class="focus-h" data-act="focus" aria-expanded="' + !!open + '">' + icon('compass') + '<span><b>Our focus this year</b><small>' + (n ? esc(f.brief || U.listing(f.pts.slice(0, 2)) + (n > 2 ? ' and ' + (n - 2) + ' more' : '')) : 'Tell the scan what your team is looking for') + '</small></span>' + icon('down', 'chev') + '</button>' + (open ? '<div class="focus-b">' + body + '</div>' : '') + '</div>';
  }
  function refined(d, r) {
    var tog = function (k, list, name) { return list.map(function (t) { var on = !has(r.off, k + t); return '<button type="button" class="chip" aria-pressed="' + on + '" data-act="ftog" data-v="' + esc(k + t) + '">' + (on ? icon('check') : '') + esc(name(t)) + '</button>'; }).join(''); };
    return '<div class="refined" data-k="refined"><h3>' + icon('spark') + (r.ai ? 'Claude\u2019s version' : 'Tidied version') + '</h3><p class="lead2">' + esc(r.brief) + '</p><ul class="fpts">' + r.pts.map(function (p) { return '<li class="fpt"><span>' + esc(p) + '</span></li>'; }).join('') + '</ul>'
      + (r.topics.length ? '<div><span class="lbl">Topics to add</span><div class="chips">' + tog('t:', r.topics, function (t) { return D.TOPICS[t]; }) + '</div></div>' : '') + (r.words.length ? '<div><span class="lbl">Words for the web search. Tap to leave one out.</span><div class="chips">' + tog('w:', r.words, function (t) { return t; }) + '</div></div>' : '')
      + '<div class="fact"><button type="button" class="btn" data-act="fdrop">Keep ours</button><button type="button" class="btn solid" data-act="fuse">' + icon('check') + 'Use this</button></div></div>';
  }
  function topicChips(d) {
    var on = topicsNow(), all = d ? d.topics.slice() : []; on.forEach(function (t) { if (!has(all, t)) all.push(t); });
    var more = Object.keys(D.TOPICS).filter(function (t) { return !has(all, t); });
    return all.map(function (t) { return '<button type="button" class="chip soft" data-k="tp-' + t + '" aria-pressed="' + has(on, t) + '" data-act="topic" data-v="' + t + '">' + (has(on, t) ? icon('check') : '') + esc(D.TOPICS[t]) + '</button>'; }).join('')
      + (st.open.topics ? more.map(function (t) { return '<button type="button" class="chip soft" data-k="tp-' + t + '" aria-pressed="false" data-act="topic" data-v="' + t + '">' + esc(D.TOPICS[t]) + '</button>'; }).join('') : '<button type="button" class="chip soft" data-k="tp-more" data-act="moretopics">' + icon('plus') + 'More topics</button>');
  }

  function wordHit(e, words) {
    var t = (e.name + ' ' + (e.line || '') + ' ' + (e.covers || []).join(' ') + ' ' + e.topics.map(function (x) { return D.TOPICS[x]; }).join(' ')).toLowerCase();
    return (words || []).filter(function (w) { return w.toLowerCase().split(/[^a-z0-9]+/).some(function (p) { return p.length > 3 && !/^(tool|tools|event|events|training|conference|with|from|into|more|work|production|best|asia|singapore|digital|media|using)$/.test(p) && t.indexOf(p) >= 0; }); }).length;
  }
  /* the same sort menu sits on every category */
  function sortMenu(cat, how, opts) {
    return '<label class="sortm"><span class="vh">Sort ' + esc(D.CATS[cat].label) + '</span>' + icon('sort') + '<select data-in="csort" data-key="' + cat + '" id="cs-' + cat + '">' + opts.map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === how ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select></label>';
  }
  /* ================= results ================= */
  function ranked() {
    var tp = topicsNow(), d = dept(), f = d && focusOf(d.id);
    return evs(st.fy).map(function (e) {
      var r = S.relevance(tp, e.topics), p = basePlan(e), fx = !!f && !!wordHit(e, f.words), at = onEvent(e), ip = F.blend(S.importance(e, Math.min(100, r.pct + (fx ? 10 : 0)), p.perPax, cfg()), at.s);
      return { e: e, m: r.pct, hit: r.hit, p: p, rg: region(e), i: ip.total, ip: ip.parts, fx: fx, past: at.trips, at: at, s: at.s, y: yearsOf(e), nw: isNew(e) };
    });
  }
  /* how important one event is for this team, the same number the results show */
  function importance(e) {
    var d = dept(), f = d && focusOf(d.id), r = S.relevance(topicsNow(), e.topics); return F.blend(S.importance(e, Math.min(100, r.pct + (f && wordHit(e, f.words) ? 10 : 0)), basePlan(e).perPax, cfg()), onEvent(e).s).total;
  }
  function order(a, how) {
    var date = function (x, y) { return x.e.from < y.e.from ? -1 : x.e.from > y.e.from ? 1 : 0; }, n = function (v, d) { return v == null ? d : v; };
    var by = { imp: function (x, y) { return y.i - x.i || date(x, y); }, date: date, cost: function (x, y) { return x.p.perPax - y.p.perPax; }, age: function (x, y) { return n(y.y, -1) - n(x.y, -1) || date(x, y); }, 'new': function (x, y) { return y.nw - x.nw || n(x.y, 999) - n(y.y, 999) || date(x, y); }, rated: function (x, y) { return (y.s ? y.s.all : 0) - (x.s ? x.s.all : 0) || (y.s ? y.s.n : 0) - (x.s ? x.s.n : 0) || y.i - x.i || date(x, y); } };
    return a.slice().sort(by[how || st.sort]);
  }
  function shot(x) {
    var e = x.e, k = imgOf(e);
    return '<article class="shot onphoto' + (has(st.sel, skey(e)) ? ' sel' : '') + '" data-k="s-' + esc(e.id) + '"><img src="img/' + k + '.jpg" alt=""' + pos(e) + '><span class="tap" data-act="open" data-id="' + esc(e.id) + '"></span><div class="topl">' + lens(e.cat, 1) + '</div><div class="topr">' + tickBtn(e) + '</div>'
      + (x.past.length || onList(e) || TS.news.pill(e) ? '<div class="bang">' + listPill(e) + TS.news.pill(e) + repPill(x.past) + '</div>' : '')
      + '<div class="cap"><div class="capt"><div><h3><a class="hit" href="#trip-' + esc(e.id) + '" data-act="open" data-id="' + esc(e.id) + '">' + esc(e.name) + '</a></h3><p class="where">' + esc(e.city) + ', ' + C.fmtRange(e.from, e.to) + (e.st !== 'ok' ? ' (' + (e.st === 'exp' ? 'expected' : 'check') + ')' : '') + '</p>' + rateLine(x.at) + '</div>' + ring(x.i, impTip(x)) + '</div>'
      + '<p class="nums"><span><b class="num">' + money(x.p.perPax) + '</b> each</span><span>' + (x.nw ? '<span class="pill new">' + icon('spark') + 'New event</span>' : yearsOf(e) != null ? histText(e) : '') + '</span></p></div></article>';
  }
  function row(x) {
    var e = x.e, k = imgOf(e), deal = dealOf(e), at = x.at || onEvent(e), marks = listPill(e) + TS.news.pill(e) + repPill(at.trips) + histPill(e);
    if (x.fx) marks += '<span class="pill">' + icon('compass') + 'Fits your focus</span>';
    if (e.st !== 'ok') marks += '<span class="pill">' + icon(e.st === 'chk' ? 'alert' : 'clock') + DATES[e.st] + '</span>';
    if (deal) marks += '<span class="pill">' + icon('tag') + esc(deal) + '</span>';
    if (e.live) marks += '<span class="pill">' + icon('globe') + 'Found live, please check</span>';
    if (x.p.home) marks += '<span class="pill">' + icon('home') + 'No flight needed</span>';
    return '<article class="pane ev' + (has(st.sel, skey(e)) ? ' sel' : '') + '" data-k="r-' + esc(e.id) + '"><div class="ph onphoto"><img src="img/t/' + k + '.jpg" alt="" loading="lazy"' + pos(e) + '>' + (x.i ? ring(x.i, impTip(x)) : '') + '</div><div class="bd2"><h3><a class="hit" href="#trip-' + esc(e.id) + '" data-act="open" data-id="' + esc(e.id) + '">' + esc(e.name) + '</a></h3><p class="where">' + esc(e.city) + ', ' + C.fmtRange(e.from, e.to) + '</p>' + rateLine(at) + '<p class="ln">' + esc(e.line) + '</p>'
      + (marks ? '<div class="marks">' + marks + '</div>' : '') + '</div><div class="end"><b class="num">' + money(x.p.perPax) + '</b><span>each</span><div class="acts">' + tickBtn(e) + '</div></div></article>';
  }
  /* on top of every scan: what our teams have been to and how they rated it. Also trips that are not on the list of events, which nobody would see otherwise */
  function ratedCard(x) {
    var e = x.nx, t = x.trips[0], id = e ? e.id : t.id, w = F.word(x.said, 96), pic = imgOf(e || { city: t.city, cat: t.cat, img: '' });
    return '<article class="pane rcd" data-k="rcd-' + esc(id) + '"><img src="img/t/' + pic + '.jpg" alt="" loading="lazy"' + (e ? pos(e) : '') + '><div class="rcd-b"><h3>' + (e ? '<a class="hit" href="#trip-' + esc(e.id) + '" data-act="open" data-id="' + esc(e.id) + '">' + esc(e.name) + '</a>' : esc(t.name)) + '</h3>' + rateLine(x, true, 'p', x.s.n > 1 ? plural(x.s.n, 'rating') : '')
      + (w ? '<blockquote>' + esc(w) + '</blockquote>' : '') + '<div class="rcd-n"><span>' + esc(wentWho(t)) + ' went, ' + wentWhen(t) + '</span>' + (e ? '<b>' + (e.off ? 'Cancelled this year' : 'Next: ' + C.fmtRange(e.from, e.to)) + '</b>' : '<button type="button" class="btn sm" data-act="replan" data-id="' + esc(t.id) + '">' + icon('refresh') + 'Plan it again</button>') + '</div></div></article>';
  }
  function ratedStrip() {
    var tp = topicsNow(), L = F.order(rated(st.fy).filter(function (x) {
      var e = x.e, t = x.trips[0]; return (st.area === 'all' || region(e || { city: t.city, country: t.country }) === st.area) && (!st.cat || (e ? e.cat : t.cat) === st.cat) && (st.month == null || !!e && monthOf(e.from) === st.month);
    }), function (x) { return S.relevance(tp, x.e ? x.e.topics : CAT_TOPICS[x.trips[0].cat] || []).pct > 0; }), cut = st.open.rated ? L : L.slice(0, 6);
    return L.length ? '<section class="sec rated" data-k="rated"><div class="sec-h"><h2><span class="dot gold">' + icon('star') + '</span><span>Rated by our teams <small>' + L.length + '</small></span></h2><div class="sec-t">' + (cut.length < L.length ? '<button type="button" class="btn sm" data-act="allrated">Show all</button>' : '') + '<a class="btn sm" href="#past">' + icon('hist') + 'Past trips</a></div></div><div class="rcds">' + cut.map(ratedCard).join('') + '</div></section>' : '';
  }
  function vResults() {
    var d = dept(), all = ranked(), anyR = all.some(function (x) { return x.s; }), srt = st.sort === 'rated' && !anyR ? 'imp' : st.sort, opts = anyR ? SORTS.concat([RATED]) : SORTS, inArea = all.filter(function (x) { return st.area === 'all' || x.rg === st.area; });
    var hits = inArea.filter(function (x) { return x.m > 0; }), rest = inArea.filter(function (x) { return !x.m; });
    if (!topicsNow().length) { hits = inArea; rest = []; }
    var inMonth = hits.filter(function (x) { return st.month == null || monthOf(x.e.from) === st.month; });
    var shown = order(inMonth.filter(function (x) { return !st.cat || x.e.cat === st.cat; }), srt);
    var top = shown.length > 3 ? shown.slice(0, 3) : [], left = shown.slice(top.length);
    var cats = Object.keys(D.CATS).map(function (c) { var how = st.csort[c] || srt; if (how === 'rated' && !anyR) how = 'imp'; return { c: c, how: how, l: order(left.filter(function (x) { return x.e.cat === c; }), how), n: inMonth.filter(function (x) { return x.e.cat === c; }).length }; });
    var secs = cats.filter(function (g) { return g.l.length; });
    if (srt === 'imp') secs.sort(function (a, b) { return Math.max.apply(null, b.l.map(function (x) { return x.i; })) - Math.max.apply(null, a.l.map(function (x) { return x.i; })); });
    var months = [3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2], who = d ? ' for ' + esc(d.name) : '', head = { imp: 'Most important' + who, date: 'Coming up first', cost: 'Lowest cost', age: 'Longest running', 'new': top.length && top[0].nw ? 'New events' : 'Newest events', rated: 'Best rated by our teams' }[srt];
    return '<div class="amb" data-k="amb" style="background-image:url(' + TS.blur['sky'] + ')"></div><main id="main" class="wrap" data-k="results"><div class="head"><div><h1 tabindex="-1">' + (shown.length ? plural(shown.length, 'event') + who : 'Nothing matches yet') + '</h1></div>' + year('res') + '</div>'
      + '<section class="glass filters" aria-label="Filters"><div class="rowx"><div class="chips" role="group" aria-label="Topics">' + (d ? '<button type="button" class="chip focusc" data-k="focusc" data-act="focusdlg">' + icon('compass') + 'Our focus</button>' : '') + topicChips(d) + '</div></div>'
      + '<div class="rowx"><div class="seg" role="group" aria-label="Area">' + AREAS.map(function (a) { return '<button type="button" aria-pressed="' + (st.area === a[0]) + '" data-act="area" data-v="' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</div>'
      + (d ? '<button type="button" class="btn sm focusb" data-act="focusdlg">' + icon('compass') + 'Our focus' + (focusOf(d.id) && focusOf(d.id).pts.length ? '<span class="n">' + focusOf(d.id).pts.length + '</span>' : '') + '</button>' : '') + '</div>'
      + '<div class="ribbon" role="group" aria-label="Month">' + months.map(function (m) {
        var L = hits.filter(function (x) { return monthOf(x.e.from) === m && (!st.cat || x.e.cat === st.cat); });
        return '<button type="button" class="' + (L.length ? '' : 'none') + '" aria-pressed="' + (st.month === m) + '" data-act="month" data-v="' + m + '" aria-label="' + C.MON[m] + ', ' + plural(L.length, 'event') + '"><span>' + C.MON[m].charAt(0) + '<span class="mfull">' + C.MON[m].slice(1) + '</span></span><span class="ds">' + L.map(function (x) { return '<i class="k' + D.CATS[x.e.cat].n + '"></i>'; }).join('') + '</span></button>';
      }).join('') + '</div>'
      + '<div class="keys" role="group" aria-label="Type of event">' + cats.filter(function (g) { return g.n || st.cat === g.c; }).map(function (g) { return '<button type="button" class="key" data-k="ky-' + g.c + '" aria-pressed="' + (st.cat === g.c) + '" data-act="cat" data-v="' + g.c + '"><i class="k' + D.CATS[g.c].n + '"></i>' + esc(D.CATS[g.c].tag) + ' <b>' + g.n + '</b></button>'; }).join('') + '</div></section>'
      + ratedStrip() + '<div class="sortbar" data-k="sortbar">' + (top.length ? '<div><h2>' + head + '</h2>' + (srt === 'imp' ? '<p>Ranked by team match, company priorities, ' + (anyR ? 'size, value and past ratings' : 'size and history, and value') + '.</p>' : '') + '</div>' : '<span></span>') + '<div class="seg" role="group" aria-label="Sort by">' + opts.map(function (a) { return '<button type="button" aria-pressed="' + (srt === a[0]) + '" data-act="sort" data-v="' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</div></div>'
      + (shown.length ? '' : '<section class="pane empty"><h2>No events in this view</h2><p>Try a wider area, more topics or the next year.</p><div class="chips"><button type="button" class="btn" data-act="widen">Show every area and month</button><button type="button" class="btn" data-act="fy" data-v="' + Math.min(FY0 + 3, st.fy + 1) + '">See ' + C.fyLabel(Math.min(FY0 + 3, st.fy + 1)) + '</button></div></section>')
      + (top.length ? '<section class="sec first" data-k="top" aria-label="' + esc(head) + '"><div class="tops">' + top.map(shot).join('') + '</div></section>' : '')
      + secs.map(function (g) {
        var c = D.CATS[g.c], L = st.more[g.c] || st.cat === g.c ? g.l : F.few(g.l, FEW, function (x) { return !!x.s; }), left2 = g.l.length - L.length; // a rated event never hides behind the button
        return '<section class="sec" data-k="g-' + g.c + '"><div class="sec-h"><h2>' + catDot(g.c) + '<span>' + esc(c.label) + ' <small>' + g.l.length + '</small></span></h2>' + '<div class="sec-t"><button type="button" class="btn sm" data-act="selall" data-v="' + g.c + '" data-ids="' + esc(g.l.map(function (x) { return skey(x.e); }).join(' ')) + '">' + (g.l.every(function (x) { return has(st.sel, skey(x.e)); }) ? 'Untick all' : 'Select all') + '</button>' + (g.l.length > 1 ? sortMenu(g.c, g.how, opts) : '') + '</div></div><div class="list">' + L.map(row).join('') + '</div>' + (left2 ? '<button type="button" class="btn moreb" data-act="more" data-v="' + g.c + '">' + icon('down') + 'Show ' + left2 + ' more</button>' : '') + '</section>';
      }).join('') + TS.news.line()
      + (rest.length ? '<section class="sec" data-k="rest">' + (st.rest ? '<h2>Other events <small>outside your topics</small></h2><div class="list">' + order(rest, srt).map(row).join('') + '</div>' : '<button type="button" class="btn" data-act="rest">' + icon('down') + 'Show ' + plural(rest.length, 'event') + ' outside your topics</button>') + '</section>' : '')
      + '<section class="pane special" data-k="special"><img src="img/t/jewel.jpg" alt="" loading="lazy"><div><h2>Special request</h2><p>Need an event that is not listed, or not an obvious fit? Add it and tell HR why it matters.</p></div><button type="button" class="btn solid" data-act="special">' + icon('plus') + 'Add an event</button></section>' + foot() + '</main>' + tray();
  }
  /* what is ticked, and what to do with it */
  function tray() {
    var L = picked(); if (!L.length) return '';
    return '<div class="tray glass" role="region" aria-label="Selected events" data-k="tray"><span class="mini" aria-hidden="true">' + L.slice(-4).map(function (e) { return '<img src="img/t/' + imgOf(e) + '.jpg" alt="">'; }).join('') + '</span><b class="trn" aria-live="polite">' + L.length + ' selected</b><button type="button" class="btn" data-act="compare" aria-label="Compare the ticked events">' + icon('compare') + '<span class="tx">Compare</span></button><button type="button" class="btn solid" data-act="addsel">' + icon('plus') + 'Add to ' + my() + ' list</button><button type="button" class="rnd" data-act="selclear" aria-label="Untick all">' + icon('x') + '</button></div>';
  }

  /* ================= trip ================= */
  function cash(n, p) { return st.local ? U.foreign(n, p.cur, cfg().fx) : money(n); }
  function qtyText(l, p) {
    var c = l.pick, n = c.al && c.label.indexOf('partner') < 0 ? c.label : c.label;
    if (l.key === 'hotel') return (c.b === 'own' && c.label === 'Your own quote' ? 'Your quote' : n) + ', ' + plural(l.qty, 'night') + ' at ' + cash(l.unit, p);
    if (l.key === 'per') return plural(l.qty, 'day') + ' at ' + cash(l.unit, p);
    if (l.key === 'loc') return l.unit ? c.label + ', ' + plural(l.qty, 'day') + ' at ' + cash(l.unit, p) : c.label;
    if (l.key === 'flight' && c.stops != null) return n + ', ' + (c.stops ? plural(c.stops, 'stop') : 'direct');
    return n;
  }
  /* the words under each choice: what you get, and how far it is */
  function optBits(l, c) {
    var b = [];
    if (l.key === 'flight') {
      if (c.stops != null) b.push(c.stops ? plural(c.stops, 'stop') + (c.via ? ' in ' + c.via : '') : 'Direct');
      if (c.dur) b.push(C.span(c.dur)); if (c.svc) b.push(c.svc === 'B' ? 'Budget' : 'Full service');
    }
    if (l.key === 'hotel') {
      if (c.g) b.push(c.g.toFixed(1) + ' guest score');
      if (c.min != null) b.push(c.km <= 0.6 ? 'Next to the venue' : c.min + ' min to the event by cab');
    }
    if (l.key === 'loc' && c.min != null) { b.push(c.id === 'walk' ? c.km.toFixed(1) + ' km' : c.min + ' min each way'); if (c.fare) b.push('about ' + money(c.fare) + ' a ride' + (c.share > 1 ? ', shared' : '')); }
    return b;
  }
  function optRow(l, p, c) {
    var B = C.BASIS, u = U.safeUrl(c.url), u2 = U.safeUrl(c.ref), per = l.key === 'hotel' ? ' a night' : l.key === 'per' || l.key === 'loc' ? ' a day' : '', bits = optBits(l, c);
    var rg = '<b>' + cash(c.s, p) + '</b>' + (c.s && per ? '<small>' + per.trim() + '</small>' : '');
    var note = c.b === 'none' ? 'Price not out yet. Stand-in amount.' : (B[c.b].label + (c.src && c.src !== 'Live search' ? ', ' + c.src : '') + (c.b === 'web' || c.b === 'live' ? ', ' + C.fmtDate(c.at || D.CHECKED) : ''));
    if (c.tiers) note = 'Price depends on the day you book, up to ' + cash(c.hi, p); else if (l.key === 'tk' && c.hi > c.s + 1) note += '. Listed up to ' + cash(c.hi, p);
    return '<label class="opt" data-k="op-' + esc(c.id) + '"><input type="radio" name="pick-' + l.key + '" value="' + esc(c.id) + '" data-in="pick" data-key="' + l.key + '"' + (c.id === l.pick.id ? ' checked' : '') + '><span class="nm">' + (c.al ? '<i class="al">' + esc(c.al) + '</i>' : '') + '<span>' + esc(c.label) + (bits.length ? '<small>' + esc(bits.join(', ')) + '</small>' : '') + '</span></span><span class="rg">' + rg + '</span><span class="meta"><span>' + esc(note) + '</span><span class="refs">'
      + (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(c.go || 'Open source') + icon('out') + '</a>' : '') + (u2 ? '<a href="' + esc(u2) + '" target="_blank" rel="noopener">' + esc(c.refgo || 'Reference') + icon('out') + '</a>' : '') + '</span></span></label>';
  }
  /* anyone can type their own price, on every line */
  function ownForm(l, d) {
    var o = d.own[l.key] || {}, k = l.key, unit = k === 'hotel' ? ' a night' : k === 'loc' || k === 'per' ? ' a day' : '', q = k === 'hotel' ? 'Nights' : k === 'loc' || k === 'per' ? 'Days' : '', name = k === 'flight' ? 'Airline' : k === 'hotel' ? 'Hotel name' : '';
    return '<div class="own' + (l.pick.id === 'own' ? ' on' : '') + '" data-k="own-' + k + '"><b class="own-t">' + icon('pen') + (l.pick.id === 'own' ? 'Your own price is in use' : 'Type your own') + '</b><div class="own-g">'
      + '<label class="fld">S$' + unit + '<input class="in" id="own-s-' + k + '" type="number" inputmode="decimal" min="0" max="50000" value="' + esc(o.s != null ? o.s : k === 'per' ? Math.round(l.unit) : '') + '"></label>'
      + (q ? '<label class="fld">' + q + '<input class="in" id="own-q-' + k + '" type="number" inputmode="numeric" min="0" max="60" value="' + esc(o.q != null ? o.q : l.qty) + '"></label>' : '')
      + (name ? '<label class="fld grow">' + name + '<input class="in" id="own-n-' + k + '" maxlength="60" value="' + esc(o.label && o.label !== 'Your own quote' ? o.label : '') + '"></label>' : '')
      + (k === 'per' ? '' : '<label class="fld grow">Link to the quote<input class="in" id="own-u-' + k + '" type="url" placeholder="https://" value="' + esc(o.url || '') + '"></label>')
      + '<button type="button" class="btn solid" data-act="own" data-v="' + k + '">Use this</button>' + (l.pick.id === 'own' ? '<button type="button" class="btn" data-act="unown" data-v="' + k + '">Go back</button>' : '') + '</div></div>';
  }
  /* how long it has run, drawn as a line with a tick for every year */
  function trackRecord(e, past) {
    var y = yearsOf(e), end = +e.from.slice(0, 4), nw = isNew(e), url = U.safeUrl(e.su) || U.safeUrl(e.url), marks = '', facts = [];
    if (y != null && y > 0) past.forEach(function (t) { var yy = +t.from.slice(0, 4); if (yy >= e.since && yy <= end) marks += '<i class="went" style="left:' + ((yy - e.since) / y * 100).toFixed(1) + '%" data-tip="' + esc(wentWho(t) + ' went|' + wentWhen(t)) + '" tabindex="0" role="img" aria-label="' + esc(wentWho(t) + ' went, ' + wentWhen(t)) + '">' + icon('people') + '</i>'; });
    if (e.sz) facts.push('<div><span class="szs" role="img" aria-label="Size ' + e.sz + ' of 4">' + [1, 2, 3, 4].map(function (n) { return '<i class="' + (n <= e.sz ? 'on' : '') + '"></i>'; }).join('') + '</span><span>' + (e.ppl ? 'About ' + (Math.round(e.ppl / (e.ppl > 9999 ? 1000 : 100)) * (e.ppl > 9999 ? 1000 : 100)).toLocaleString('en-SG') + ' people' + (e.py ? ' in ' + e.py : '') : ['', 'Small and focused', 'Mid-size show', 'Large show', 'One of the biggest'][e.sz]) + '</span></div>');
    facts.push('<div>' + icon('people') + '<span>' + (past.length ? 'We have been: ' + esc(past.map(function (t) { return wentWho(t) + ' in ' + wentWhen(t); }).join('; ')) : 'No past trip on record') + '</span>' + (past.length && TS.past ? TS.past.rateBtn(past[0]) : '') + '</div>');
    return '<section class="blk" data-k="bh"><h2>Track record</h2><div class="pane track' + (nw ? ' isnew' : '') + '"><div class="trk-t"><b class="big">' + (nw ? (y === 1 ? 'Second year running' : 'New event') : y == null ? 'First year not confirmed' : histText(e)) + '</b>' + (e.hist ? '<span>' + esc(e.hist) + '</span>' : e.isNew ? '<span>' + esc(e.isNew) + '</span>' : '') + '</div>'
      + (y != null ? '<div class="yrs" style="--n:' + Math.max(1, y) + '"><div class="yl"><span class="now"></span>' + marks + '</div><div class="ye"><span>' + (y > 0 ? e.since + (e.sq ? '' : ', about') : '') + '</span><span>' + end + '</span></div></div>' : '')
      + (nw ? '<p class="note">' + icon('spark') + '<span>Little or no track record yet. Check the programme and speakers before you book.</span></p>' : '')
      + '<div class="trk-f">' + facts.join('') + (url ? '<a class="lnk" href="' + esc(url) + '" target="_blank" rel="noopener">' + (e.sq ? 'Where this comes from' : 'Check on the event site') + icon('out') + '</a>' : '') + '</div></div></section>';
  }
  /* the exclamation mark: one of our teams has been to this one before */
  /* this trip already went to HR: offer that request, so nobody sends it twice by accident */
  function sentBox(e, d) {
    var r = st.dept && !d.req && myReqs().filter(function (x) { return x.ev && x.ev.id === e.id && x.fy === C.fyOf(e.from); })[0];
    return r ? '<p class="note" data-k="sentbox">' + icon('ticket') + '<span>' + (DB.status(r) === 'ok' ? 'HR approved this trip.' : DB.S.solo && !DB.inFile(r) ? 'This trip is under My requests already.' : ours() ? 'Your department already sent this trip to HR.' : 'You already sent this trip to HR.') + (r.temp && !r.s ? ' It is marked Temp.' : '') + ' <button type="button" class="lnk" data-act="editreq" data-id="' + esc(r.id) + '">Open that request</button></span>' + (TS.remind ? TS.remind.btn(r) : '') + '</p>' : '';
  }
  function repeatBox(past, d, s) {
    if (!past.length) return ''; var t = past[0], mine = dept() && (Array.isArray(t.d) ? t.d : []).some(function (x) { return x.id === st.dept; }), n = +t.n || 0;
    return '<section class="pane repeat" data-k="rep" role="note"><span class="bangi">!</span><div><h2>Repeat event</h2><p>' + esc(wentWho(t)) + ' went in ' + wentWhen(t) + (n ? ' with ' + plural(n, 'person', 'people') : '') + '. ' + (mine ? 'Say what will be different this time.' : 'Check with them first, so two teams do not bring back the same thing.') + '</p>'
      + (s ? '<button type="button" class="lnk" data-act="tosaid">See what they said</button>' : '') + '</div>'
      + (mine ? '' : '<button type="button" class="chip" aria-pressed="' + !!d.chk + '" data-act="checked">' + (d.chk ? icon('check') + 'We have checked with them' : 'We have checked with them') + '</button>') + '</section>';
  }
  function miniPlan(p) {
    var s = p.sc, L = [], add = function (i, t, a, on) { L.push([i, t, a, on]); }, k, n;
    if (p.home) { for (k = 0; k < p.d; k++) add('ticket', 'Event', C.addDays(s.first, k), 1); return L; }
    add('plane', 'Fly out', s.out); if (s.land !== s.out) add('land', 'Arrive', s.land);
    n = C.daysBetween(s.land, s.first); for (k = 1; k < n; k++) add('moon', 'Rest', C.addDays(s.land, k));
    for (k = 0; k < p.d; k++) add('ticket', 'Event', C.addDays(s.first, k), 1);
    n = C.daysBetween(s.last, s.back); for (k = 1; k < n; k++) add('moon', 'Extra day', C.addDays(s.last, k));
    if (s.back === s.last) L[L.length - 1][1] = 'Event, fly home'; else add('home', 'Fly home', s.back);
    return L;
  }
  function planBtn(e, cls) { return '<button type="button" class="btn ' + cls + '" data-act="itin" data-id="' + esc(e.id) + '">' + icon('compass') + 'Show me the itinerary</button>'; }
  function costLine(l, p, e, d) {
    var off = F.lineNote(onEvent(e).said, l.key), open = !!st.open[l.key], spread = Math.round(l.hi) > Math.round(l.lo) && l.key !== 'train' && l.pick.id !== 'own', all = l.all, tabs = '';
    if (open && l.key === 'hotel' && all.some(function (c) { return c.st === 3; }) && all.some(function (c) { return c.st > 3; })) {
      var t = st.tier[e.id] || (l.pick.st > 3 ? 4 : 3);
      tabs = '<div class="seg" role="group" aria-label="Hotel class">' + [3, 4].map(function (n) { return '<button type="button" aria-pressed="' + (t === n) + '" data-act="tier" data-v="' + n + '" data-id="' + esc(e.id) + '">' + n + '-star <span class="lbl2">' + all.filter(function (c) { return (c.st > 3 ? 4 : 3) === n && c.id !== 'own'; }).length + '</span></button>'; }).join('') + '</div>';
      all = all.filter(function (c) { return c.id === 'own' || (c.st > 3 ? 4 : 3) === t; });
    }
    return '<div class="ln-w" data-k="ln-' + l.key + '"><button type="button" class="ln-h" data-act="line" data-v="' + l.key + '" aria-expanded="' + open + '" aria-label="' + esc(l.label + ', ' + cash(l.amt, p) + ', change') + '">' + icon(l.key === 'loc' ? { cab: 'car', walk: 'walk', pub: 'metro' }[l.pick.id] || l.icon : l.icon) + '<span><b>' + l.label + '</b><small>' + esc(qtyText(l, p)) + (l.pick.b === 'none' ? ' (price not out, stand-in used)' : '') + '</small>' + (off ? '<em class="pill off" data-tip="' + plural(off.n, 'person', 'people') + ' said so|From the trip feedback">' + icon(off.d) + '<span class="w1">Cost ' + off.d + ' last time</span><span class="w2">' + (off.d === 'more' ? 'More' : 'Less') + ' last time</span></em>' : '') + '</span><span class="amt"><b>' + cash(l.amt, p) + '</b>' + (spread ? '<small class="num">' + cash(l.lo, p) + ' to ' + cash(l.hi, p) + '</small>' : '') + '</span><span class="edt">' + icon(open ? 'x' : 'pen') + '</span></button>'
      + (open ? '<div class="ln-b">' + tabs + all.map(function (c) { return optRow(l, p, c); }).join('') + ownForm(l, d) + '</div>' : '') + '</div>';
  }
  function confWord(n) { return n >= 75 ? 'Good' : n >= 50 ? 'Fair' : 'Weak'; }
  function vTrip() {
    var e = evGet(st.trip); if (!e) return '<div class="amb" data-k="amb" style="background-image:url(' + TS.blur['sky'] + ')"></div><main id="main" class="wrap" data-k="trip"><section class="pane empty" style="margin-top:60px"><h1 tabindex="-1">Event not found</h1><p>It may belong to another year.</p><a class="btn solid" href="#search">Back to search</a></section></main>';
    var d = draftOf(e), dep = dept(), p = planOf(e, d), n = p.pax, k = imgOf(e), c = D.CATS[e.cat], r = S.relevance(dep ? dep.topics : [], e.topics), be = C.breakEven(p.total || p.perPax, cfg()), deal = dealOf(e);
    var url = U.safeUrl(e.url), span = Math.max(1, C.daysBetween(TODAY, lastBook(e))), at = C.daysBetween(TODAY, p.book), pc = Math.max(0, Math.min(100, at / span * 100));
    var maxD = Math.max(1, Math.min(7, C.daysBetween(e.a || e.from, e.to) + 1)), live = st.live[e.id] || {}, sent = d.req && DB.S.mine[d.req];
    var strip = miniPlan(p), ev = onEvent(e), past = ev.trips, fo = dep && focusOf(dep.id), ip = F.blend(S.importance(e, Math.min(100, r.pct + (fo && wordHit(e, fo.words) ? 10 : 0)), basePlan(e).perPax, cfg()), ev.s), pw = [['team', 'Team match'], ['prio', 'Company priorities'], ['name', 'Size and history'], ['value', 'Value for money']].concat(ev.s ? [['rate', 'Past teams\u2019 rating']] : []);
    var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return '<div class="amb" data-k="amb" style="background-image:url(' + (TS.blur[k] || TS.blur.night) + ')"></div><main id="main" class="wrap" data-k="trip">'
      + '<header class="hero onphoto" data-k="hero"><img src="img/' + k + '.jpg" alt=""' + ' style="object-position:' + (D.PHOTOS[k].pos || '50% 50%') + ';view-transition-name:pic"' + '><div class="t"><div><a class="btn" href="#results" aria-label="All events">' + icon('back') + '<span class="tx">All events</span></a></div><div><button type="button" class="btn" data-act="tolist" data-id="' + esc(e.id) + '" aria-label="' + (onList(e) ? 'On ' + my() + ' list. Open the list' : 'Add to ' + my() + ' list') + '">' + icon(onList(e) ? 'check' : 'plus') + '<span class="tx">' + (onList(e) ? 'On ' + my() + ' list' : 'Add to ' + my() + ' list') + '</span></button>' + (url ? '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener" aria-label="Event website">' + icon('out') + '<span class="tx">Event website</span></a>' : '') + '</div></div>'
      + '<div class="b"><div class="hb1">' + lens(e.cat) + (isNew(e) ? '<span class="pill new">' + icon('spark') + 'New event</span>' : '') + (TS.news.kind(e) ? TS.news.pill(e) : '') + '</div><h1 tabindex="-1">' + esc(e.name) + '</h1><div class="facts"><span>' + icon('pin') + esc(e.city + (p.country !== e.city && p.country !== 'Other' ? ', ' + p.country : '')) + '</span><span>' + icon('calendar') + C.fmtRange(e.from, e.to) + '</span><span>' + icon(e.st === 'ok' ? 'check' : e.st === 'chk' ? 'alert' : 'clock') + DATES[e.st || 'ok'] + '</span>' + (!isNew(e) && yearsOf(e) != null ? '<span>' + icon('hist') + histText(e) + '</span>' : '') + '</div>' + (ev.s ? '<button type="button" class="rh" data-act="tosaid" aria-label="Rated ' + rating(ev.s.all) + ' of 5 by ' + esc(F.teams(ev.said, teamName)) + '. See what they said">' + rateLine(ev, true, 'span') + icon('down') + '</button>' : '') + (p.home ? '' : '<div class="cta">' + planBtn(e, 'white') + '</div>') + '</div><span class="credit">' + esc(D.PHOTOS[k].cap) + '</span></header>' + sentBox(e, d) + TS.news.box(e) + repeatBox(past, d, ev.s)
      + '<div class="trip"><div class="main">'

      /* what it covers */
      + (e.line || (e.covers || []).length || e.note || deal || (e.also || []).length || e.live ? '<section class="blk" data-k="b1"><h2>What it covers</h2>' + (e.line ? '<p class="lead">' + esc(e.line) + '</p>' : '')
      + ((e.covers || []).length ? '<ul class="covers">' + e.covers.map(function (x, n) { return '<li class="pane">' + icon(hints(e.covers, c.icon)[n]) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' : '')
      + (e.note ? '<p class="note">' + icon('info') + '<span>' + esc(e.note) + '</span></p>' : '') + (deal ? '<p class="note">' + icon('tag') + '<span>' + esc(deal) + '. <a class="lnk" href="' + esc(google(e.name + ' ' + e.from.slice(0, 4) + ' early bird discount')) + '" target="_blank" rel="noopener">Look for discounts' + icon('out') + '</a></span></p>' : '')
      + (e.also || []).map(function (a) { return '<p><a class="lnk" href="' + esc(a.u) + '" target="_blank" rel="noopener">' + esc(a.t) + icon('out') + '</a></p>'; }).join('')
      + (e.live && DB.S.canWrite && DB.S.hosted ? '<p class="note">' + icon('globe') + '<span>Found on the web on ' + C.fmtDate(e.at || TODAY) + '. Check the event website first. <button type="button" class="lnk" data-act="dropfound" data-id="' + esc(e.id) + '">Remove this event</button></span></p>' : '') + '</section>' : '')
      + (e.sp ? '' : trackRecord(e, past)) + (ev.s ? TS.past.block(e, ev) : '')

      /* why it fits */
      + '<section class="blk" data-k="b2"><h2>' + (dep ? 'Why it fits ' + esc(dep.name) : 'Which team is this for?') + '</h2>'
      + (dep ? '<p class="lead">' + (r.hit.length ? r.hit.length + ' of ' + e.topics.length + ' topics match your work.' : 'This is outside your usual topics. Say why it matters in the last step.') + '</p>' : '')
      + '<div class="chips">' + e.topics.map(function (t) { return '<span class="pill' + (has(r.hit, t) ? ' on' : '') + '">' + (has(r.hit, t) ? icon('check') : '') + esc(D.TOPICS[t]) + '</span>'; }).join('') + '</div>'
      + (dep && !e.sp ? '<div class="impb pane">' + ring(ip.total) + '<div class="impp">' + pw.map(function (x) { return '<div><span>' + x[1] + '</span><div class="meter"><i style="width:' + ip.parts[x[0]] + '%"></i></div></div>'; }).join('') + '</div></div>' : '')
      + (dep ? '' : '<div style="margin-top:16px;max-width:360px">' + deptSelect('trip-dept', '') + '</div>') + '</section>'

      /* what comes back */
      + '<section class="blk" data-k="b3"><h2>What comes back</h2>' + ((e.gains || []).length ? '<ul class="gains">' + e.gains.map(function (x) { return '<li>' + icon('check') + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' : '')
      + '<div class="payoff pane"><div><span>Pays for itself if it saves</span><b class="num">' + be.hours.toLocaleString('en-SG') + ' work hours</b><span>at S$' + cfg().rates.hour + ' an hour</span></div><div><span>or helps win one job worth</span><b class="num">' + money(be.job) + '</b><span>at a ' + cfg().rates.margin + '% margin</span></div></div></section>'

      /* the plan */
      + '<section class="blk" data-k="b4"><h2>' + (p.home ? plural(p.d, 'day') + ' in Singapore' : plural(p.days, 'day') + ' away') + '</h2><ol class="days">' + strip.map(function (s) { var x = C.pd(s[2]); return '<li class="' + (s[3] ? 'on' : '') + '">' + icon(s[0]) + '<span><b>' + s[1] + '</b><br>' + WD[x.getDay()] + ' ' + C.fmtDate(s[2], true) + '</span></li>'; }).join('') + '</ol>'
      + '<div class="planrow"><label>Days at the event ' + stepper('days', p.d, 1, maxD, 'days at the event') + '</label><span>' + (p.home ? 'Local event, no flight or hotel.' : plural(p.nights, 'hotel night') + ', home by ' + C.fmtDate(p.sc.homeOn, true) + '.') + '</span></div>' + (p.home ? '' : planBtn(e, 'solid xl wide')) + '</section>'

      /* costs */
      + '<section class="blk" data-k="b5"><div class="ctop"><h2>Cost for one person</h2><div class="chips">' + (p.cur !== 'SGD' ? '<div class="seg" role="group" aria-label="Currency"><button type="button" aria-pressed="' + !st.local + '" data-act="cur" data-v="0">S$</button><button type="button" aria-pressed="' + st.local + '" data-act="cur" data-v="1">' + p.cur + '</button></div>' : '')
      + (AI.state().web ? (live.s === 'run' ? '<button type="button" class="btn sm" data-act="stopquotes"><span class="spin"></span>Stop</button>' : '<button type="button" class="btn sm" data-act="quotes">' + icon('refresh') + 'Check live prices</button>') : '') + '</div></div>'
      + (live.m ? '<p class="note" role="status" style="margin:0 0 14px">' + icon(live.s === 'err' ? 'info' : live.s === 'run' ? 'globe' : 'check') + '<span>' + esc(live.m) + '</span></p>' : '')
      + '<div class="pane costs">' + p.lines.map(function (l) { return costLine(l, p, e, d); }).join('')
      + '<div class="sumrow" data-k="buf"><span>Price buffer<small>In case prices rise before you book</small></span><b class="num">' + cash(p.buffer, p) + '</b></div>'
      + '<div class="hval" data-k="hval"><div class="lab"><b>Quote validity</b><span>' + p.conf + '% likely to hold</span></div><input class="bead" type="range" min="0" max="' + span + '" step="1" value="' + at + '" data-in="book" aria-label="Quote validity: day we book" aria-valuetext="Book by ' + C.fmtDate(p.book) + '" style="--p:' + pc + '%"><div class="lab"><small>Today</small><small>Book by ' + C.fmtDate(p.book) + '</small></div></div>'
      + '<div class="sumrow tot" data-k="one"><span>One person</span><span class="num">' + cash(p.perPax, p) + '</span></div></div></section>'

      /* people */
      + '<section class="blk" data-k="b6"><h2>Who is going?</h2><div class="pane costs">' + (dep ? roleList(dep, d) : '<div style="padding:18px 20px">' + deptSelect('trip-dept2', '') + '</div>')
      + '<div class="mult"><span class="num">' + cash(p.perPax, p) + ' \u00d7 ' + plural(n, 'person', 'people') + '</span><span class="big num">' + cash(p.total, p) + '</span></div></div><p class="note">' + icon('info') + '<span>Roles only. Please do not type anyone\u2019s name.</span></p></section>'

      /* the case, always last */
      + '<section class="blk" id="case" data-k="case"><h2>Why should we go?</h2><div class="pane ask">' + reasons(e, d)
      + (st.miss && st.miss !== 'team' ? '<p class="err" role="alert" data-k="miss2">' + icon('info') + esc(st.miss) + '</p>' : '')
      + (DB.S.canWrite ? '' : '<p class="note">' + icon('info') + '<span>You can look around, but not submit yet. Ask the owner of this page for Contributor access.</span></p>')
      + '<div class="bot"><button type="button" class="btn" data-act="draft"' + (st.drafting ? ' disabled' : '') + '>' + (st.drafting ? '<span class="spin"></span>Writing' : icon('pen') + 'Draft it for me') + '</button><button type="button" class="btn solid xl" data-act="submit"' + (DB.S.canWrite && !st.sending ? '' : ' disabled') + '>' + icon('send') + (sent ? 'Update request' : DB.S.hosted ? 'Submit to HR' : 'Send to HR') + '</button></div></div></section>'
      + '</div>'

      /* side panel */
      + '<aside class="side glass" data-k="side" aria-label="Total and quote validity"><div><div class="grp"><span class="lbl">Total for ' + plural(n, 'person', 'people') + '</span><p class="big num">' + cash(p.total, p) + '</p></div><div class="grp"><span class="lbl">One person</span><p style="font-size:22px;font-weight:620" class="num">' + cash(p.perPax, p) + '</p></div>'
      + '<div class="grp"><span class="lbl">Quotes likely to hold</span><p style="font-size:22px;font-weight:620">' + p.conf + '% <span class="lbl" style="font-weight:450">' + confWord(p.conf) + '</span></p><div class="meter"><i style="width:' + p.conf + '%"></i></div></div>'
      + '<div class="grp"><span class="lbl">Book by</span><p style="font-size:18px;font-weight:600">' + C.fmtDate(p.book) + '</p><p class="lbl">' + (p.buffer ? cash(p.buffer, p) + ' buffer each' : 'No buffer needed') + '</p></div><button type="button" class="btn solid" data-act="tocase">' + icon('send') + (sent ? 'Update request' : 'Send to HR') + '</button>' + (p.home ? '' : '<button type="button" class="btn" style="margin-top:10px" data-act="itin" data-id="' + esc(e.id) + '">' + icon('compass') + 'Show me the itinerary</button>') + '</div>'
      + '<div class="vs"><span>Today</span><div class="rail" role="slider" tabindex="0" data-vs="book" data-span="' + span + '" aria-label="Quote validity: day we book" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="' + span + '" aria-valuenow="' + at + '" aria-valuetext="Book by ' + C.fmtDate(p.book) + ', quotes ' + p.conf + ' percent likely to hold" style="--p:' + pc + '%"><span class="bd"></span></div><span>Event</span></div></aside></div>'
      + '<div class="dock glass" data-k="dock"><span><b class="num">' + cash(p.total, p) + '</b><span>for ' + plural(n, 'person', 'people') + '</span></span><button type="button" class="btn solid" data-act="tocase">' + (sent ? 'Update' : 'Send to HR') + '</button></div><div class="trip-pad"></div>' + foot() + '</main>';
  }
  function roleList(dep, d) { return '<ul class="roles">' + dep.roles.map(function (x) { return '<li data-k="ro-' + esc(x) + '"><span>' + esc(x) + '</span>' + stepper('role', +(d.roles[x] || 0), 0, 30, x, x) + '</li>'; }).join('') + '</ul>'; }
  /* the case for going. The same form sits on the trip page and on the list */
  function reasons(e, d) {
    return group('gains', 'We will bring back', D.GAINS, d.gains) + group('stays', 'After the trip, we keep', D.STAYS, d.stays) + group('goals', 'This supports', cfg().goals, goalsOf(e, d))
      + '<div><h3><label for="why">Justification</label></h3><textarea class="in" id="why" data-in="why" maxlength="1500" placeholder="In a few lines, tell HR why this event is worth it.">' + esc(d.why) + '</textarea></div>';
  }
  function group(key, title, list, on) { return '<div role="group" aria-label="' + title + '" data-k="gr-' + key + '"><h3>' + title + '</h3><div class="chips">' + list.map(function (g) { return '<button type="button" class="chip" aria-pressed="' + has(on, g.id) + '" data-act="tick" data-key="' + key + '" data-v="' + esc(g.id) + '">' + esc(g.label) + '</button>'; }).join('') + '</div></div>'; }
  function stepper(act, v, min, max, what, val) {
    var a = ' data-act="' + act + '" data-v="' + esc(val || '') + '"';
    return '<span class="step"><button type="button"' + a + ' data-n="-1" aria-label="Fewer: ' + esc(what) + '"' + (v <= min ? ' disabled' : '') + '>' + icon('minus') + '</button><b aria-live="polite">' + v + '</b><button type="button"' + a + ' data-n="1" aria-label="More: ' + esc(what) + '"' + (v >= max ? ' disabled' : '') + '>' + icon('plus') + '</button></span>';
  }
  function deptSelect(id, v) { return '<label class="fld">Your team<select class="in" id="' + id + '" data-in="dept"><option value="">Choose</option>' + cfg().depts.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === v ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>'; }

  /* ================= my requests ================= */
  var STAT = { 'new': ['clock', 'With HR', ''], ok: ['check', 'Approved', 'ok'], hold: ['pause', 'On hold', 'hold'], no: ['x', 'Declined', 'no'] };
  /* on its own, the app cannot see what HR received, so it says what this person did */
  function reqTag(r) {
    var s = DB.status(r); if (r.temp && !r.s && s === 'new') return '<span class="stat hold">' + icon('key') + 'Temp</span>'; if (!DB.S.solo || s !== 'new') return statTag(s); var at = DB.inFile(r);
    return at ? '<span class="stat">' + icon('check') + 'In your file of ' + C.fmtDate(C.ds(new Date(at)), true) + '</span>' : '<span class="stat hold">' + icon('send') + 'Not sent yet</span>';
  }
  function statTag(s) { var x = STAT[s] || STAT['new']; return '<span class="stat ' + x[2] + '">' + icon(x[0]) + x[1] + '</span>'; }
  /* sent, but it does not count yet: nobody typed the key */
  function waits(r) { return !!r.temp && !r.s && DB.status(r) === 'new'; }
  function vRequests() {
    var L = myReqs(), tmp = L.filter(waits), real = L.length - tmp.length, sum = L.filter(function (r) { return DB.status(r) !== 'no' && !waits(r); }).reduce(function (s, r) { return s + r.total; }, 0), other = [];
    DB.myRequests().forEach(function (r) { if (st.dept && r.dept !== st.dept && !has(other, r.dept)) other.push(r.dept); });
    return '<div class="amb" data-k="amb" style="background-image:url(' + TS.blur['sky'] + ')"></div><main id="main" class="wrap" data-k="reqs"><div class="head two"><div><h1 tabindex="-1">' + (real ? plural(real, 'request') + ', ' + money(sum) : L.length ? plural(L.length, 'Temp trip') : 'No requests yet') + '</h1>' + (L.length ? '' : '<p>Find an event, check the cost and send it to HR.</p>') + '</div><div class="act3">' + (DB.S.solo && TS.send ? TS.send.head() : '') + '<a class="btn' + (DB.S.solo && L.length ? '' : ' solid') + '" href="#search">' + icon('search') + 'Find an event</a></div></div>'
      + (!DB.S.ready ? '<p class="scan"><span class="spin"></span>Loading your requests</p>' : '') + (DB.S.late ? '<p class="note">' + icon('info') + '<span>Saved requests are taking a while to load. They may be out of date.</span></p>' : '')
      + (tmp.length ? '<p class="note tmpn">' + icon('key') + '<span><b>' + (tmp.length === 1 ? 'One trip is' : tmp.length + ' trips are') + ' marked Temp.</b> HR sees ' + (tmp.length === 1 ? 'it' : 'them') + ', but does not count ' + (tmp.length === 1 ? 'it' : 'them') + ' until someone types the access key. After 14 days a Temp trip is removed.</span><button type="button" class="btn solid" data-act="creal">Confirm with the key</button></p>' : '')
      + (TS.remind ? TS.remind.ask() : '') + (TS.past ? TS.past.ask() : '') + (L.length ? '<div class="reqs">' + L.map(function (r) {
        var dp = dept(r.dept); return '<article class="pane ev" data-k="q-' + esc(r.id) + '"><div class="ph"><img src="img/t/' + imgOf(r.ev) + '.jpg" alt=""' + pos(r.ev) + '></div><div class="bd2"><h3>' + esc(r.ev.name) + '</h3><p class="where">' + esc(r.ev.city) + ', ' + C.fmtRange(r.ev.from, r.ev.to) + '</p><p class="ln">' + esc(dp ? dp.name : r.dept) + ', ' + plural(r.pax, 'person', 'people') + '</p><div class="marks">' + reqTag(r) + (TS.remind ? TS.remind.btn(r) : '') + '</div>' + TS.news.movedNote(r) + '</div><div class="end"><b class="num">' + money(r.total) + '</b><span>' + money(r.per) + ' each</span><div class="acts"><button type="button" class="btn sm" data-act="sheet" data-id="' + esc(r.id) + '">' + icon('table') + 'Trip sheet</button>' + (TS.past ? TS.past.again(r) : '') + '<button type="button" class="rnd" data-act="editreq" data-id="' + esc(r.id) + '" aria-label="Edit ' + esc(r.ev.name) + '">' + icon('pen') + '</button><button type="button" class="rnd" data-act="askremove" data-id="' + esc(r.id) + '" aria-label="Withdraw ' + esc(r.ev.name) + '">' + icon('trash') + '</button></div></div></article>';
      }).join('') + '</div>' : '')
      + other.map(function (id) { var x = dept(id); return x ? '<p class="note" data-k="ot-' + esc(id) + '">' + icon('info') + '<span>You also sent requests for ' + esc(x.name) + '. <button type="button" class="lnk" data-act="team" data-v="' + esc(id) + '">Open ' + esc(x.name) + '</button></span></p>' : ''; }).join('') + (DB.S.solo && TS.send ? TS.send.back() : '') + foot() + '</main>';
  }

  /* "2 AI workflow builders, 1 team lead" */
  function roleText(a) {
    return (Array.isArray(a) ? a : []).map(function (x) {
      var r = String(x.r); if (!/^[A-Z0-9]{2}/.test(r)) r = r.charAt(0).toLowerCase() + r.slice(1);
      if (x.n > 1) r = /^director of/.test(r) ? r.replace('director', 'directors') : /(crew|staff)$/.test(r) ? r : r + 's';
      return x.n + ' ' + r;
    }).join(', ');
  }

  /* ================= dialogs ================= */
  function sheetTable(r) {
    var fx = cfg().fx, two = r.cur && r.cur !== 'SGD' && fx[r.cur], B = C.BASIS, rows = C.LINES.filter(function (l) { return r.amt[l.key] > 0; }).map(function (l) { var pk = (r.picks || []).filter(function (x) { return x.k === l.key; })[0] || {}; return [l.label, pk.t || '', r.amt[l.key], pk.b, pk.u]; });
    rows.push(['Price buffer', 'Booking by ' + C.fmtDate(r.book), r.amt.buffer || 0]);
    var line = function (a, cls) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + esc(a[0]) + '</td><td>' + esc(a[1]) + (a[3] && B[a[3]] ? '<br><small style="color:var(--ink2)">' + B[a[3]].label + '</small>' : '') + '</td><td class="r">' + money(a[2]) + '</td>' + (two ? '<td class="r">' + esc(U.foreign(a[2], r.cur, fx)) + '</td>' : '') + '</tr>'; };
    return '<div class="tblw"><table><thead><tr><th>Item</th><th>Choice</th><th class="r">S$</th>' + (two ? '<th class="r">' + r.cur + '</th>' : '') + '</tr></thead><tbody>' + rows.map(function (a) { return line(a); }).join('') + line(['One person', '', r.per], 'tt') + line(['Total', plural(r.pax, 'person', 'people') + ': ' + roleText(r.roles), r.total], 'tt') + '</tbody></table></div>';
  }
  function dlgHead(t, s) { return '<div class="dlg-h"><div><h2 id="dlg-t">' + t + '</h2>' + (s ? '<p style="color:var(--ink2);margin-top:4px">' + s + '</p>' : '') + '</div><button type="button" class="rnd" data-act="close" aria-label="Close">' + icon('x') + '</button></div>'; }
  function modal() {
    var m = st.modal, h = ''; if (!m) return '';
    if (m.t === 'credits') h = dlgHead('Photo credits', 'Photos come from Wikimedia Commons. They are cropped and resized, and some show the city rather than the event. The night views and street maps are drawn from \u00a9 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>.') + '<ul class="creds">' + Object.keys(D.PHOTOS).filter(function (k) { return !D.PHOTOS[k].map; }).map(function (k) { var p = D.PHOTOS[k]; return '<li><a href="https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(p.f.replace(/ /g, '_')) + '" target="_blank" rel="noopener">' + esc(p.cap) + '</a>, ' + esc(p.by) + ', ' + esc(p.lic) + (p.ed ? ', ' + esc(p.ed) : '') + '</li>'; }).join('') + '</ul>';
    if (m.t === 'compare') {
      var L = picked(), tp = topicsNow(), anyR = L.some(function (e) { return onEvent(e).s; });
      h = dlgHead('Side by side', 'Cost for one person') + '<div class="cmp" style="--n:' + L.length + '">' + L.map(function (e) {
        var p = planOf(e, draftOf(e)), r = S.relevance(tp, e.topics);
        return '<div><img src="img/t/' + imgOf(e) + '.jpg" alt=""' + pos(e) + '><div class="in2"><h3>' + esc(e.name) + '</h3><dl><dt>Where</dt><dd>' + esc(e.city) + '</dd><dt>When</dt><dd>' + C.fmtRange(e.from, e.to) + '</dd><dt>Dates</dt><dd>' + (e.st === 'ok' ? 'Confirmed' : e.st === 'exp' ? 'Expected' : 'To check') + '</dd><dt>History</dt><dd>' + (isNew(e) ? 'New event' : yearsOf(e) != null ? yearsOf(e) + ' years' : 'Not confirmed') + '</dd><dt>We went before</dt><dd>' + (pastOf(e).length ? '! ' + esc(wentWho(pastOf(e)[0])) : 'No') + '</dd>' + (anyR ? '<dt>Our rating</dt><dd>' + (onEvent(e).s ? '<span class="rl">' + U.stars(onEvent(e).s.all) + '<b class="num">' + rating(onEvent(e).s.all) + '</b></span>' : 'None yet') + '</dd>' : '') + '<dt>Days away</dt><dd>' + p.days + '</dd><dt>Match</dt><dd>' + r.pct + '%</dd>'
          + C.LINES.map(function (l) { var v = C.lineAmt(p, l.key); return '<dt>' + l.label + '</dt><dd>' + (v ? money(v) : 'None') + '</dd>'; }).join('') + '<dt>Buffer</dt><dd>' + money(p.buffer) + '</dd></dl><a class="btn solid" style="align-self:end" href="#trip-' + esc(e.id) + '" data-act="openfrom" data-id="' + esc(e.id) + '" data-v="' + C.fyOf(e.from) + '">Choose this</a></div></div>';
      }).join('') + '</div>';
    }
    if (m.t === 'sheet') { var r = (m.from != null ? DB.S.temp.filter(function (x) { return x.from === m.from; }).map(function (x) { return x.r; }) : DB.myRequests().concat(DB.requests())).filter(function (x) { return x.id === m.id; })[0]; if (r) { var dp = dept(r.dept); h = dlgHead(esc(r.ev.name), esc(r.ev.city) + ', ' + C.fmtRange(r.ev.from, r.ev.to) + '. ' + esc(dp ? dp.name : '') + '.') + sheetTable(r) + (r.why ? '<p class="note">' + icon('pen') + '<span>' + esc(r.why) + '</span></p>' : ''); } }
    if (m.t === 'news' || m.t === 'scanask') h = TS.news.dlg(m);
    if (m.t === 'focus' && dept()) h = dlgHead('Our focus this year', 'What ' + esc(dept().name) + ' wants to learn, find or fix. The scan and the ranking use it.') + focusPanel(dept(), true);
    if (m.t === 'past' && TS.past) h = TS.past.form(m);
    if (m.t === 'rate' && TS.past) h = TS.past.rateForm(m);
    if (m.t === 'said' && TS.past) h = TS.past.saidDlg(m);
    if (m.t === 'cal' && TS.remind) h = TS.remind.dlg(m);
    if (m.t === 'why' && TS.list) h = TS.list.whyDlg(m);
    if (m.t === 'sendall' && TS.list) h = TS.list.sendDlg(m);
    if (m.t === 'temp' && TS.hr) h = TS.hr.tempDlg(m);
    if (m.t === 'file' && TS.send) h = TS.send.dlg(m);
    if (/^solo-/.test(m.t) && TS.solo) h = TS.solo.dlg(m); if (/^cloud-/.test(m.t) && TS.cloud) h = TS.cloud.dlg(m);
    if (m.t === 'confirm') h = dlgHead(esc(m.title), esc(m.text)) + '<div class="dlg-f"><button type="button" class="btn" data-act="close">Keep it</button><button type="button" class="btn solid" data-act="' + m.act + '" data-id="' + esc(m.id || '') + '">' + esc(m.yes) + '</button></div>';
    if (m.t === 'special') {
      var f = m.f, opt = function (a, v) { return a.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join(''); };
      var been = f.name.trim().length > 3 || f.city.trim().length > 3 ? pastList().filter(function (t) { return went(t, { id: '', name: f.name, city: f.city, sp: true }); }).slice(0, 2) : [];
      h = dlgHead(m.again ? 'Plan it again' : 'Special request', m.again ? 'Pick the new dates. We will estimate the cost, and HR will see it marked as special.' : 'For an event that is not listed. We will estimate the cost, and HR will see it marked as special.')
        + '<div class="form"><label class="fld full">Event name<input class="in" id="sp-name" data-focus data-in="sp" data-key="name" maxlength="80" value="' + esc(f.name) + '"></label>'
        + '<label class="fld">City<input class="in" id="sp-city" data-in="sp" data-key="city" list="cities" maxlength="40" value="' + esc(f.city) + '"><datalist id="cities">' + Object.keys(D.CITY).sort().map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></label>'
        + '<label class="fld">Country or region<select class="in" id="sp-country" data-in="sp" data-key="country">' + opt([['', 'Choose']].concat(Object.keys(D.COUNTRY).map(function (c) { return [c, c === 'Other' ? 'Somewhere else' : c]; })), f.country) + '</select></label>'
        + '<label class="fld">First day<input class="in" type="date" id="sp-from" data-in="sp" data-key="from" min="' + TODAY + '" value="' + esc(f.from) + '"></label><label class="fld">Last day<input class="in" type="date" id="sp-to" data-in="sp" data-key="to" min="' + esc(f.from || TODAY) + '" value="' + esc(f.to) + '"></label>'
        + '<label class="fld">Type of event<select class="in" id="sp-cat" data-in="sp" data-key="cat">' + opt(Object.keys(D.CATS).map(function (c) { return [c, D.CATS[c].label]; }), f.cat) + '</select></label><label class="fld">Event website<input class="in" type="url" id="sp-url" data-in="sp" data-key="url" placeholder="https://" value="' + esc(f.url) + '"></label></div>'
        + been.map(function (t) { var L2 = seen().f.filter(function (x) { return x.id === t.id; }); return '<div class="been" role="note" data-k="bn-' + esc(t.id) + '"><span class="bangi">!</span><div><b>' + esc(wentWho(t)) + ' went to ' + esc(t.name) + ', ' + wentWhen(t) + '</b>' + rateLine({ s: F.stats(L2), said: L2 }) + '</div></div>'; }).join('')
        + (m.err ? '<p class="err" role="alert" style="margin-top:14px">' + icon('info') + esc(m.err) + '</p>' : '') + '<div class="dlg-f"><button type="button" class="btn" data-act="close">Cancel</button><button type="button" class="btn solid" data-act="makespecial">Estimate the cost</button></div>';
    }
    return h ? '<div class="dlg' + (has(['rate', 'said', 'confirm', 'why', 'sendall', 'file', 'news', 'scanask', 'cal'], m.t) || /^(solo|cloud)-/.test(m.t) ? ' slim' : '') + '">' + h + '</div>' : '';
  }

  /* ================= drawing and routes ================= */
  var raf = 0;
  function shutPage(h, t) { return '<div class="amb" data-k="amb" style="background-image:url(' + TS.blur['sky'] + ')"></div><main id="main" class="wrap" data-k="shut">' + TS.cloud.closed(h, t) + foot() + '</main>'; }
  function view() {
    var r = st.route;
    if (r === 'results') return vResults(); if (r === 'trip') return vTrip(); if (r === 'plan' && TS.plan) return TS.plan.view(evGet(st.trip)); if (r === 'list' && TS.list) return TS.list.view(); if (r === 'requests') return vRequests(); if (r === 'past' && DB.S.guest && !DB.S.admin) return shutPage('Past trips open with a key', 'With your department\u2019s access key you see who went where, and what they thought of it.'); if (r === 'past' && TS.past) return TS.past.view();
    if ((r === 'hr' || r === 'setup') && TS.hr) return TS.hr.view(r);
    return vSearch();
  }
  function draw() {
    raf = 0; if (st.drag) return; U.render($app, bar() + (DB.S.cloud ? TS.cloud.line() : '') + view());
    var tops = $app.querySelector('.tops'), k = tops ? st.sort + Array.prototype.map.call(tops.children, function (c) { return c.getAttribute('data-k'); }).join() : ''; if (tops && k !== st.topk) tops.scrollLeft = 0; st.topk = k; // new cards on a phone: start from the first one
    var h = modal(); if (h) { U.render($dlg, h); if (!$dlg.open) { try { $dlg.showModal(); } catch (e) { $dlg.setAttribute('open', ''); } $dlg.firstElementChild.scrollTop = 0; var fc = $dlg.querySelector('[data-focus]') || $dlg.querySelector('[data-act="close"]'); if (fc) fc.focus(); } } else if ($dlg.open) $dlg.close();
  }
  function paint() { if (!raf) raf = root.requestAnimationFrame(draw); }
  function parse() {
    var h = location.hash.replace(/^#/, ''), t = /^(trip|plan)-([\w-]+)$/.exec(h);
    return t ? { r: t[1], id: t[2] } : { r: has(['results', 'list', 'requests', 'past', 'hr', 'setup'], h) ? h : 'search', id: null };
  }
  function route(first) {
    var p = parse(), key = p.r + (p.id || ''); if (!first && key === st.key) return;
    st.scroll[st.key] = root.scrollY; st.key = key; st.route = p.r; st.trip = p.id; st.miss = null; st.modal = null; st.pick = false;
    if (p.r === 'trip' || p.r === 'plan') { if (p.r === 'trip') st.open = {}; var e = evGet(p.id); if (e) st.fy = C.fyOf(e.from); if (p.r === 'plan' && TS.plan) TS.plan.start(e); }
    doc.body.classList.remove('leaving'); draw();
    root.scrollTo(0, p.r === 'results' && !first ? st.scroll[key] || 0 : 0);
    if (!first) { var h1 = $app.querySelector('h1'); if (h1) h1.focus({ preventScroll: true }); }
  }
  function go(h, pic) {
    if (location.hash === h) { route(); return; }
    if (calm || !doc.startViewTransition || doc.visibilityState !== 'visible') { location.hash = h; return; }
    if (pic) pic.style.viewTransitionName = 'pic';
    try { var t = doc.startViewTransition(function () { if (pic) pic.style.viewTransitionName = ''; location.hash = h; route(); }); t.finished.catch(function () {}); t.ready.catch(function () {}); } catch (e) { location.hash = h; }
  }

  /* ================= sending ================= */
  /* what a trip still needs before HR can look at it: a short label, and the full sentence */
  function lacks(d, dep, p) {
    if (!dep) return { s: 'Needs a team', t: 'Choose your team first.' }; if (p.pax < 1) return { s: 'Needs people', t: 'Add at least one person under Who is going.' };
    if (!(d.gains || []).length) return { s: 'Needs a reason', t: 'Pick at least one thing we will bring back.' }; if ((d.why || '').trim().length < 30) return { s: 'Needs a reason', t: 'Write a short justification, or press Draft it for me.' };
    return { s: '', t: null };
  }
  function rolesOf(d, dep) { return dep.roles.filter(function (x) { return d.roles[x] > 0; }).map(function (x) { return { r: x, n: d.roles[x] }; }); }
  function request(e, d, dep, p) {
    var amt = {}; C.LINES.forEach(function (l) { amt[l.key] = C.lineAmt(p, l.key); }); amt.buffer = p.buffer;
    return { id: d.req || (DB.S.cloud ? TS.share.reqId(dep.id, C.fyOf(e.from), e.id) : 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), ts: Date.now(), on: TODAY, dept: dep.id, fy: C.fyOf(e.from),
      ev: { id: e.id, name: e.name, city: e.city, country: p.country, region: p.region, venue: e.venue || '', from: e.from, to: e.to, a: e.a || e.from, d: e.d || 2, cat: e.cat, topics: e.topics, st: e.st || 'ok', url: U.safeUrl(e.url), img: imgOf(e), sp: !!e.sp, line: e.line || '' },
      roles: rolesOf(d, dep), pax: p.pax, d: p.d, nights: p.nights, days: p.days, out: p.dates.out, back: p.dates.back, cur: p.cur, amt: amt, per: p.perPax, total: p.total, conf: p.conf, book: p.book,
      picks: p.lines.map(function (l) { return { k: l.key, t: l.pick.label, b: l.pick.b, u: U.safeUrl(l.pick.url) }; }), gains: d.gains, stays: d.stays, goals: goalsOf(e, d), why: d.why.trim().slice(0, 1500), sel: JSON.stringify({ d: d.d, picks: d.picks, own: d.own, book: d.book, roles: d.roles, arr: d.arr, post: d.post, room: d.room }), chk: !!d.chk };
  }

  /* ================= actions ================= */
  /* what someone wants the scan to look for stays in their own space */
  function keepFocus(f) { var id = st.dept; DB.saveFocus(id, { pts: f.pts, brief: f.brief || '', topics: f.topics || [], words: f.words || [], ai: !!f.ai, at: Date.now() }).catch(function () { U.toast('That did not save. Try again.'); }); paint(); }
  function setPref(k, v) { var o = {}; o[k] = v; DB.savePrefs(o); }
  /* each team is its own space: nothing ticked or typed in one carries over to another */
  function setDept(v) { st.dept = v || null; st.topics = null; st.open.topics = false; st.miss = null; st.sel = []; st.lq = ''; st.pick = false; }
  function pickDept(v) {
    var was = st.dept, sel = st.sel; setDept(v); if (!was) st.sel = sel; DB.saveMe(st.dept); if (was || !v) return;
    Object.keys(DB.S.drafts).forEach(function (k) { var d = /^none~/.test(k) && DB.draft(k); if (!d) return; d = DB.clone(d); d.dept = v; if (!paxOf(d)) d.roles = startRoles(dept()); DB.saveDraft(v + k.slice(4), d); DB.saveDraft(k, null); }); // work started before a team was picked
    oldSaved();
  }
  function askTeam() { U.toast('Pick your team first', 'goteam', 'Choose'); }
  /* events saved with the old bookmark button become the start of a list. They are only forgotten once the list has them */
  function oldSaved() {
    var L = DB.S.prefs.saved; if (!st.dept || !DB.S.known || !L || !L.length || st.moving) return;
    var E = L.map(evGet).filter(Boolean); if (E.length < L.length && !DB.S.gotFound) return; // events from live searches arrive a moment later
    st.moving = true; toList(E).done.then(function () { setPref('saved', []); st.moving = false; }, function () { /* tried again next visit */ });
  }
  /* the team saved on another device, or by an earlier visit */
  function syncMe() {
    var m = DB.S.me, y = DB.S.prefs.fy; if (!DB.S.known) return;
    if (DB.S.cloud && st.dept !== m.team && dept(m.team)) setDept(m.team); // the access key decides
    if (m !== st.me && (dept(m.team) || DB.S.ready)) { st.me = m; if (m.team && m.team !== st.dept && dept(m.team)) setDept(m.team); }
    if (!st.fyOk) { st.fyOk = true; if (y >= FY0 && y <= FY0 + 3) { st.fy = y; var e = st.trip && evGet(st.trip); if (e) st.fy = C.fyOf(e.from); } }
    oldSaved();
  }
  function setFy(y) { st.fy = y; st.month = null; setPref('fy', y); }
  var acts = {
    team: function (t) { pickDept(t.dataset.v); paint(); }, chteam: function () { st.pick = true; paint(); }, keepteam: function () { st.pick = false; paint(); },
    topic: function (t) { st.topics = flip(topicsNow(), t.dataset.v); paint(); },
    moretopics: function () { st.open.topics = true; paint(); },
    fy: function (t) { setFy(+t.dataset.v); paint(); },
    search: function () {
      if (!st.dept) { st.miss = 'team'; paint(); return; }
      st.area = 'all'; st.month = null; st.cat = null; st.sort = 'imp'; st.csort = {}; st.more = {}; st.rest = false; st.scroll.results = 0;
      var next = function () { go('#results'); TS.news.first(); };
      if (calm) next(); else { doc.body.classList.add('leaving'); setTimeout(next, 430); }
    },
    focus: function () { st.open.focus = !st.open.focus; paint(); if (st.open.focus) setTimeout(function () { var i = doc.getElementById('fadd-s'); if (i) i.focus({ preventScroll: true }); }, 60); },
    focusdlg: function () { st.modal = { t: 'focus' }; paint(); },
    fadd: function (t) {
      var i = doc.getElementById('fadd-' + (st.modal ? 'd' : 's')), v = i ? i.value.trim() : ''; if (!v) { U.toast('Type a point first'); if (i) i.focus(); return; }
      var f = focusOf(st.dept) || { pts: [], brief: '', topics: [], words: [] }; if (f.pts.length >= 10) { U.toast('Ten points is plenty. Remove one first.'); return; }
      i.value = ''; f.pts.push(v.slice(0, 90)); f.brief = ''; keepFocus(f); i.focus();
    },
    fdel: function (t) { var f = focusOf(st.dept); if (!f) return; f.pts.splice(+t.dataset.n, 1); f.brief = ''; if (!f.pts.length) { f.topics = []; f.words = []; } keepFocus(f); },
    frefine: async function () {
      var d = dept(), f = focusOf(d.id); if (!f || !f.pts.length) return; var x = st.fx[d.id] = { busy: true, ctl: new AbortController() }; paint();
      try { var r = await AI.refine({ dept: d, pts: f.pts, signal: x.ctl.signal }); r.off = []; st.fx[d.id] = { r: r }; } catch (e) { var m = AI.msg(e); st.fx[d.id] = m ? { err: m } : {}; }
      paint();
    },
    fstop: function () { var x = st.fx[st.dept]; if (x && x.ctl) x.ctl.abort(); }, ftog: function (t) { var x = st.fx[st.dept]; if (x && x.r) x.r.off = flip(x.r.off, t.dataset.v); paint(); }, fdrop: function () { st.fx[st.dept] = {}; paint(); },
    fuse: function () { var x = st.fx[st.dept], r = x && x.r; if (!r) return; var on = function (k, L) { return L.filter(function (v) { return !has(r.off, k + v); }); }; st.fx[st.dept] = {}; st.topics = null; keepFocus({ pts: r.pts, brief: r.brief, topics: on('t:', r.topics), words: on('w:', r.words), ai: r.ai }); U.toast('Focus updated'); },
    area: function (t) { st.area = t.dataset.v; paint(); }, sort: function (t) { st.sort = t.dataset.v; st.csort = {}; paint(); }, cat: function (t) { st.cat = st.cat === t.dataset.v ? null : t.dataset.v; paint(); }, more: function (t) { st.more[t.dataset.v] = true; paint(); },
    month: function (t) { var m = +t.dataset.v; st.month = st.month === m ? null : m; paint(); },
    widen: function () { st.area = 'all'; st.month = null; st.cat = null; paint(); }, rest: function () { st.rest = true; paint(); },
    sel: function (t) { st.sel = flip(st.sel, t.dataset.v); paint(); }, selclear: function () { untick(ticked()); paint(); },
    selall: function (t) { var ids = t.dataset.ids.split(' '), all = ids.every(function (k) { return has(st.sel, k); }); st.sel = st.sel.filter(function (k) { return !has(ids, k); }).concat(all ? [] : ids); if (!all) st.more[t.dataset.v] = true; paint(); },
    addsel: function () { if (!st.dept) { askTeam(); return; } var a = toList(picked()); untick(ticked()); U.toast(a.n ? plural(a.n, 'event') + ' added to ' + your() + ' list' + (a.had ? '. ' + plural(a.had, 'was', 'were') + ' already there' : '') : 'Already on ' + your() + ' list', 'golist', 'Open ' + my() + ' list'); paint(); },
    tolist: function (t) { var e = evGet(t.dataset.id); if (!st.dept) { askTeam(); return; } if (onList(e)) { go('#list'); return; } toList([e]); U.toast('Added to ' + your() + ' list', 'golist', 'Open ' + my() + ' list'); paint(); },
    golist: function () { U.hush(); go('#list'); }, goteam: function () { U.hush(); go('#search'); },
    compare: function () { var n = picked().length; if (n < 2 || n > 3) { U.toast(n < 2 ? 'Tick two or three events to compare' : 'Compare takes three at most. Untick some first.'); return; } st.modal = { t: 'compare' }; paint(); },
    open: function (t, ev) { ev.preventDefault(); var c = t.closest('.shot, .ev'); go('#trip-' + t.dataset.id, c && c.querySelector('img')); },
    openfrom: function (t, ev) { ev.preventDefault(); st.modal = null; st.fy = +t.dataset.v || st.fy; draw(); go('#trip-' + t.dataset.id); },
    line: function (t) { st.open[t.dataset.v] = !st.open[t.dataset.v]; paint(); }, cur: function (t) { st.local = t.dataset.v === '1'; paint(); },
    days: function (t) { edit(function (d, e) { d.d = Math.max(1, (d.d || e.d) + +t.dataset.n); }); },
    role: function (t) { edit(function (d) { d.roles[t.dataset.v] = Math.max(0, (+d.roles[t.dataset.v] || 0) + +t.dataset.n); }); },
    tick: function (t) { var k = t.dataset.key; st.miss = null; edit(function (d, e) { d[k] = flip(k === 'goals' ? goalsOf(e, d) : d[k], t.dataset.v); }); },
    own: function (t) {
      var k = t.dataset.v, val = function (n) { var x = doc.getElementById('own-' + n + '-' + k); return x ? x.value.trim() : ''; }, s = parseFloat(val('s')), u = val('u'), q = val('q'), n = val('n');
      if (!(s >= 0) || s > 50000) { U.toast('Type the price in S$ first'); return; } if (u && !U.safeUrl(u)) { U.toast('The link should start with https://'); return; }
      edit(function (d) { d.own[k] = { s: s, url: u, label: n.slice(0, 60) || (k === 'per' ? 'Your own rate' : 'Your own quote'), at: TODAY }; if (q !== '' && +q >= 0 && +q <= 60) d.own[k].q = Math.round(+q); d.picks[k] = 'own'; }); U.toast('Updated');
    },
    unown: function (t) { var k = t.dataset.v; edit(function (d) { delete d.own[k]; delete d.picks[k]; }); },
    tier: function (t) { st.tier[t.dataset.id] = +t.dataset.v; paint(); },
    tosaid: function () { var c = $app.querySelector('[data-k="said"]'); if (c) c.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); },
    checked: function () { edit(function (d) { d.chk = !d.chk; }); },
    itin: function (t) { go('#plan-' + t.dataset.id); },
    quotes: async function () {
      var e = evGet(st.trip), ctl = new AbortController(); st.live[e.id] = { s: 'run', ctl: ctl, m: 'Looking up flights, hotels and tickets. This can take a minute.' }; paint();
      try { var q = await AI.quotes(e, planOf(e, draftOf(e)), ctl.signal); if (q.n) { await DB.saveQuotes(e.id, q); ['flight', 'hotel', 'tk', 'train'].forEach(function (k) { if (q[k].length) st.open[k] = true; }); } st.live[e.id] = { s: 'done', m: q.n ? plural(q.n, 'live price') + ' added below. Pick the ones you want.' : 'No live prices found. The estimates below still apply.' }; }
      catch (x) { var m = AI.msg(x); st.live[e.id] = m ? { s: 'err', m: m } : {}; }
      paint();
    },
    stopquotes: function () { var l = st.live[st.trip]; if (l && l.ctl) l.ctl.abort(); },
    dropfound: function (t) { DB.removeFound(t.dataset.id); go('#results'); },
    tocase: function () { var c = doc.getElementById('case'); if (c) c.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); },
    draft: async function () {
      var e = cur(), d = draftOf(e), dep = dept(); if (!dep) { st.miss = 'Choose your team first.'; paint(); return; }
      var lab = function (L, ids) { return L.filter(function (g) { return has(ids, g.id); }).map(function (g) { return g.label; }); };
      var o = { ev: e, dept: dep, pax: paxOf(d), hit: S.relevance(dep.topics, e.topics).hit, who: Object.keys(d.roles).filter(function (k) { return d.roles[k] > 0; }).map(function (k) { return d.roles[k] + ' ' + k; }).join(', '), gains: lab(D.GAINS, d.gains), stays: lab(D.STAYS, d.stays), todo: D.STAYS.filter(function (g) { return has(d.stays, g.id); }).map(function (g) { return g.todo; }), goals: lab(cfg().goals, goalsOf(e, d)), rated: onEvent(e).s };
      st.drafting = true; paint(); var out;
      try { out = await AI.draft(o, function (t) { var b = doc.getElementById('why'); if (b && cur() && cur().id === e.id) b.value = t; }); } catch (x) { out = AI.template(o); }
      st.drafting = false; var box = doc.getElementById('why'); if (box && cur() && cur().id === e.id) box.value = out; editOf(e, function (d2) { d2.why = out; });
    },
    submit: async function () {
      var e = evGet(st.trip), d = DB.clone(draftOf(e)), dep = dept(), p = planOf(e, d), box = doc.getElementById('why'); if (box) d.why = box.value;
      st.miss = lacks(d, dep, p).t; if (st.miss) { paint(); return; }
      if (DB.S.cloud) { var had = DB.S.mine[request(e, d, dep, p).id]; st.modal = { t: 'sendall', one: { e: e, d: d, p: p, pax: p.pax, total: p.total, real: !!had && !had.temp } }; paint(); return; } // the Send window asks for the access key
      st.sending = true; paint(); var key = dkey(e, dep.id);
      try { await DB.saveRequest(request(e, d, dep, p)); DB.saveDraft(key, null); st.sending = false; if (DB.S.solo) { TS.send.open('#requests'); return; } go('#requests'); U.toast(d.req ? 'Request updated' : 'Sent to HR'); }
      catch (x) { st.sending = false; st.miss = x && x.code === 'invalid_argument' ? 'You do not have access to submit yet. Ask the page owner for Contributor access. Your draft is saved.' : x && x.code === 'offline' ? 'No connection. Your draft is safe, so send it when you are back online.' : 'It did not send. Your draft is saved, so try again in a moment.'; paint(); }
    },
    editreq: function (t) {
      var r = DB.S.mine[t.dataset.id]; if (!r) return; var s = {}; try { s = JSON.parse(r.sel || '{}'); } catch (e) { s = {}; }
      if (r.dept !== st.dept) pickDept(r.dept); st.fy = r.fy; var known = evs(r.fy).some(function (e) { return e.id === r.ev.id; }), id = known || /^sp-/.test(r.ev.id) ? r.ev.id : 'sp-' + r.ev.id, ev = DB.clone(r.ev); ev.id = id;
      var d = { d: s.d || r.d, picks: s.picks || {}, own: s.own || {}, book: s.book || null, roles: s.roles || {}, arr: s.arr, post: s.post, room: s.room, chk: !!r.chk, gains: r.gains, stays: r.stays, goals: r.goals, why: r.why, dept: r.dept, req: r.id }; if (/^sp-/.test(id)) d.ev = ev;
      DB.saveDraft(r.dept + '~' + (/^sp-/.test(id) ? id : r.fy + '.' + id), d); go('#trip-' + id); paint();
    },
    askremove: function (t) { st.modal = { t: 'confirm', title: 'Withdraw this request?', text: DB.S.solo ? 'It comes off your list. If HR has it already, send them a new file so they know.' : 'HR will no longer see it.', act: 'remove', yes: 'Withdraw', id: t.dataset.id }; paint(); },
    remove: async function (t) { st.modal = null; try { await DB.removeRequest(t.dataset.id); U.toast('Request withdrawn'); } catch (e) { U.toast('That did not work. Try again.'); } paint(); },
    sheet: function (t) { st.modal = { t: 'sheet', id: t.dataset.id, from: t.dataset.from }; paint(); }, credits: function () { st.modal = { t: 'credits' }; paint(); }, close: function () { var m = st.modal; st.modal = null; if (m && m.leave) m.leave(); if (m && m.then) go(m.then); paint(); },
    special: function () { st.modal = { t: 'special', f: { name: '', city: '', country: '', from: '', to: '', cat: 'ai', url: '' } }; paint(); },
    /* a trip that is not on the list of events, once more: a special request with everything filled in but the dates */
    replan: function (b) { var t = pastList().filter(function (x) { return x.id === b.dataset.id; })[0]; if (!t) return; var c = D.CITY[t.city]; st.modal = { t: 'special', again: true, f: { name: t.name.replace(/\s*\b20\d\d\b/g, '').trim(), city: t.city || '', country: c ? c.country : D.COUNTRY[t.country] ? t.country : '', from: '', to: '', cat: D.CATS[t.cat] ? t.cat : 'ai', url: '' } }; paint(); setTimeout(function () { var i = doc.getElementById('sp-from'); if (i) i.focus(); }, 60); },
    allrated: function () { st.open.rated = true; paint(); },
    makespecial: function () {
      var m = st.modal, f = m.f; m.err = !f.name.trim() ? 'Type the event name.' : !f.city.trim() ? 'Type the city.' : !f.country ? 'Choose the country or region.' : !f.from ? 'Pick the first day.' : (f.to && f.to < f.from) ? 'The last day is before the first day.' : f.url && !U.safeUrl(f.url) ? 'The website should start with https://' : null;
      if (m.err) { paint(); return; }
      var to = f.to || f.from, id = 'sp-' + Date.now().toString(36), e = { id: id, sp: true, name: f.name.trim(), city: f.city.trim(), country: f.country, venue: f.city.trim(), from: f.from, to: to, d: Math.min(4, C.daysBetween(f.from, to) + 1), st: 'ok', cat: f.cat, topics: CAT_TOPICS[f.cat], line: '', covers: [], gains: [], url: U.safeUrl(f.url) };
      DB.saveDraft((st.dept || 'none') + '~' + id, { d: e.d, picks: {}, own: {}, book: null, roles: startRoles(dept()), gains: [], stays: [], goals: null, why: '', dept: st.dept, ev: e }); st.fy = C.fyOf(e.from); st.modal = null; if (st.dept) toList([e]); draw(); go('#trip-' + id);
    }
  };
  var ins = {
    fy: function (t) { setFy(FY0 + +t.value); }, book: function (t) { var v = +t.value; edit(function (d) { d.book = C.addDays(TODAY, v); }); },
    pick: function (t) { edit(function (d) { d.picks[t.dataset.key] = t.value; }); }, why: function (t) { st.miss = null; edit(function (d) { d.why = t.value; }); },
    csort: function (t) { st.csort[t.dataset.key] = t.value; }, dept: function (t) { pickDept(t.value); }, sp: function (t) { st.modal.f[t.dataset.key] = t.value; if (t.dataset.key === 'city') { var c = D.CITY[t.value.trim()]; if (c) st.modal.f.country = c.country; } }
  };
  TS.app = { topicsNow: topicsNow, focusOf: focusOf, canon: canon, my: my, your: your, ours: ours, waits: waits, reqTag: reqTag, dlgHead: dlgHead, evGet: evGet, evAt: evAt, evs: evs, draftOf: draftOf, edit: edit, planOf: planOf, draw: draw, year: year, teamGrid: teamGrid, entries: entries, onList: onList, toList: toList, brief: brief, lacks: lacks, request: request, rolesOf: rolesOf, importance: importance, roleList: roleList, reasons: reasons, repPill: repPill, setFy: setFy, calm: calm, cash: cash, stepper: stepper, dkey: dkey, pastOf: pastOf, pastList: pastList, onEvent: onEvent, rateLine: rateLine, rated: rated, rating: rating, wentWho: wentWho, wentWhen: wentWhen, histText: histText, isNew: isNew, ring: ring, plainName: plainName, planBtn: planBtn, acts: acts, ins: ins, paint: paint, go: go, dept: dept, imgOf: imgOf, okEv: okEv, statTag: statTag, STAT: STAT, sheetTable: sheetTable, catDot: catDot, cfg: cfg, has: has, flip: flip, TODAY: TODAY, FY0: FY0, pos: pos, roleText: roleText, foot: foot, fyText: fyText };

  doc.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-act]'); if (!t || t.disabled) return; if (e.metaKey || e.ctrlKey) { if (t.tagName === 'A') return; } var f = acts[t.dataset.act]; if (f) f(t, e); });
  ['input', 'change'].forEach(function (n) { doc.addEventListener(n, function (e) { var t = e.target.closest && e.target.closest('[data-in]'); if (!t || !st.modal && $dlg.contains(t)) return; var f = ins[t.dataset.in]; if (f) { f(t, e); paint(); } }); });
  doc.addEventListener('keydown', function (e) { // arrow keys move between teams
    var t = e.target; if (t.getAttribute && t.getAttribute('role') === 'radio' && /^Arrow/.test(e.key)) { var L = Array.prototype.slice.call(t.parentNode.children), i = L.indexOf(t) + (/Right|Down/.test(e.key) ? 1 : -1), x = L[(i + L.length) % L.length]; e.preventDefault(); x.focus(); }
  });
  doc.addEventListener('keydown', function (e) { var a = e.target.dataset && e.target.dataset.enter; if (a && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (acts[a]) acts[a](e.target, e); } });
  $dlg.addEventListener('cancel', function (e) { e.preventDefault(); acts.close(); });
  $dlg.addEventListener('click', function (e) { if (e.target === $dlg) acts.close(); });

  /* the quote slider: drag, tap or arrow keys */
  function setBook(n, span) { n = Math.max(0, Math.min(span, Math.round(n))); edit(function (d) { d.book = C.addDays(TODAY, n); }); }
  function railAt(t, y) { var r = t.getBoundingClientRect(), span = +t.dataset.span; setBook((y - r.top) / r.height * span, span); }
  doc.addEventListener('pointerdown', function (e) { var t = e.target.closest && e.target.closest('[data-vs]'); if (!t) return; e.preventDefault(); t.focus({ preventScroll: true }); try { t.setPointerCapture(e.pointerId); } catch (x) { /* older browsers */ } t._drag = true; railAt(t, e.clientY); });
  doc.addEventListener('pointermove', function (e) { var t = e.target.closest && e.target.closest('[data-vs]'); if (t && t._drag) railAt(t, e.clientY); });
  ['pointerup', 'pointercancel'].forEach(function (n) { doc.addEventListener(n, function (e) { var t = e.target.closest && e.target.closest('[data-vs]'); if (t) t._drag = false; }); });
  doc.addEventListener('keydown', function (e) {
    var t = e.target; if (!t.dataset || !t.dataset.vs) return; var v = +t.getAttribute('aria-valuenow'), s = +t.dataset.span, k = { ArrowUp: -7, ArrowLeft: -7, ArrowDown: 7, ArrowRight: 7, PageUp: -30, PageDown: 30, Home: -9999, End: 9999 }[e.key];
    if (k) { e.preventDefault(); setBook(v + k, s); }
  });

  TS.boot = function () {
    root.addEventListener('hashchange', function () { if ((TS.net ? TS.keys : TS.setup).readLink(location.hash)) location.reload(); else route(); }); // a link from HR, pasted over the open page
    DB.on(function () { syncMe(); paint(); });
    DB.start(); // reads what this browser remembers straight away, then connects
    syncMe();
    AI.init().then(paint);
    route(true); if (DB.S.solo || DB.S.cloud) TS.news.fetchList(); // the web version: the newest list of events, the same for everyone
  };
})(window);
