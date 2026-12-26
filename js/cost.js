/* Travel Scanner: dates and costs. Pure functions, no page access. */
(function (root) {
  'use strict';
  var D = (root.TS && root.TS.data) || (typeof require === 'function' ? require('./data.js') : null);

  /* ---------- dates (local, never UTC) ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function pd(s) { var a = String(s).split('-'); return new Date(+a[0], +a[1] - 1, +a[2], 12); }
  function ds(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(s, n) { var d = pd(s); d.setDate(d.getDate() + n); return ds(d); }
  function addMonths(s, n) {
    var d = pd(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return ds(d);
  }
  function daysBetween(a, b) { return Math.round((pd(b) - pd(a)) / 864e5); }
  function monthsBetween(a, b) { return daysBetween(a, b) / 30.44; }
  function fyOf(s) { var d = pd(s); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; }
  function fyLabel(y) { return 'FY' + pad(y % 100) + '/' + pad((y + 1) % 100); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(s, noYear) { var d = pd(s); return d.getDate() + ' ' + MON[d.getMonth()] + (noYear ? '' : ' ' + d.getFullYear()); }
  function fmtRange(a, b) {
    var x = pd(a), y = pd(b);
    if (a === b) return fmtDate(a);
    if (x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear()) return x.getDate() + '\u2013' + y.getDate() + ' ' + MON[y.getMonth()] + ' ' + y.getFullYear();
    if (x.getFullYear() === y.getFullYear()) return x.getDate() + ' ' + MON[x.getMonth()] + ' \u2013 ' + y.getDate() + ' ' + MON[y.getMonth()] + ' ' + y.getFullYear();
    return fmtDate(a) + ' \u2013 ' + fmtDate(b);
  }

  /* ---------- the same show in another financial year ---------- */
  function project(ev, fy) {
    for (var k = -4; k <= 4; k++) {
      var from = k ? addDays(ev.from, 364 * k) : ev.from;
      if (fyOf(from) !== fy) continue;
      if (k === 0) return ev;
      if (k % (ev.every || 1) !== 0) return null;
      var o = {}; for (var p in ev) o[p] = ev[p];
      o.from = from; o.to = addDays(ev.to, 364 * k); if (ev.a) o.a = addDays(ev.a, 364 * k);
      o.st = 'exp'; o.shift = k; o.deal = null;
      o.note = 'No dates yet. This follows the last known show: ' + fmtRange(ev.from, ev.to) + '.';
      return o;
    }
    return null;
  }
  function eventsFor(fy, list, today) {
    return list.map(function (e) { return project(e, fy); }).filter(function (e) { return e && e.to >= today; });
  }

  /* ---------- lookups ---------- */
  function geo(ev) {
    var c = D.CITY[ev.city] || {}, country = ev.country || c.country || 'Other';
    var k = D.COUNTRY[country] || D.COUNTRY.Other, fb = D.REGION_FALLBACK[k.region] || D.REGION_FALLBACK.Asia;
    return { city: c, country: country, k: k, fb: fb, home: !!k.home, long: !!k.long, region: k.region, cur: k.cur, iata: c.iata || '' };
  }
  function hm(t) { var a = String(t).split(':'); return +a[0] * 60 + +a[1]; }
  function clock(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function span(m) { var h = Math.floor(m / 60), r = Math.round(m % 60); return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min'; }
  /* minutes ahead of UTC in a time zone on a given day, so summer time is right */
  var OFF = {};
  function offset(tz, s) {
    var k = tz + s; if (OFF[k] != null) return OFF[k];
    var o = 480;
    try {
      var t = new Date(s + 'T12:00:00Z'), p = {};
      new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t).forEach(function (x) { p[x.type] = +x.value; });
      o = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - t.getTime()) / 6e4);
    } catch (e) { o = 480; }
    return (OFF[k] = o);
  }
  /* a flight that leaves at `min` on day 0: when it lands, in days later and minutes, local time */
  function lands(min, dur, from, to, day) { var t = min - offset(from, day) + dur + offset(to, day), sh = Math.floor(t / 1440); return { shift: sh, min: t - sh * 1440 }; }

  /* when you fly, land, check in, check out and get home.
     o.arr = days before the event you land, o.post = days after it you fly back, o.room = room ready if you land early */
  function sched(ev, o, fl) {
    o = o || {}; var g = geo(ev), d = o.d || ev.d || 2, first = ev.a || ev.from, last = addDays(first, d - 1), SG = 'Asia/Singapore';
    if (g.home) return { home: true, d: d, first: first, last: last, out: first, back: last, nights: 0, days: 0 };
    var F = (D.FLY || {})[g.iata], tz = (F && F.tz) || (g.long ? (g.region === 'US' ? 'America/Los_Angeles' : 'Europe/Paris') : 'Asia/Shanghai'), has = !!(fl && fl.dep);
    var dep = has ? hm(fl.dep) : g.long && g.region !== 'US' ? 1410 : 600, dur = has ? fl.dur : g.long ? 850 : 330, rdep = has ? hm(fl.rdep) : g.long ? 690 : 1020, rdur = has ? fl.rdur : g.long ? 860 : 330;
    var L = lands(dep, dur, SG, tz, first), arr = o.arr != null ? o.arr : g.long ? (g.region === 'US' || L.min > 840 ? 2 : 1) : 1, land = addDays(first, -arr), out = addDays(land, -L.shift);
    var post = o.post != null ? o.post : 1, back = addDays(last, post), R = lands(rdep, rdur, tz, SG, last), room = o.room != null ? !!o.room : g.long;
    var early = L.min < 720 && (L.shift > 0 || dep < 360), ci = early && room ? addDays(land, -1) : land, co = rdep < 300 ? addDays(back, -1) : back;
    return { home: false, d: d, first: first, last: last, tz: tz, has: has, out: out, dep: dep, dur: dur, land: land, landMin: L.min, shift: L.shift, arr: arr, early: early, room: room, ci: ci, co: co, back: back, rdep: rdep, rdur: rdur, post: post,
      homeOn: addDays(back, R.shift), homeMin: R.min, nights: Math.max(0, daysBetween(ci, co)), days: daysBetween(out, back) + 1 };
  }
  function stay(ev, d) { var s = sched(ev, { d: d }); return { nights: s.nights, days: s.days }; }
  function tripDates(ev, d) { var s = sched(ev, { d: d }); return { first: s.first, last: s.last, out: s.out, back: s.back }; }
  function flightLink(ev, t, to) {
    var dest = to || geo(ev).iata || ev.city; dest = { ORL: 'MCO', CHI: 'ORD' }[dest] || dest;
    return 'https://www.google.com/travel/flights?q=' + encodeURIComponent('Flights from SIN to ' + dest + ' on ' + t.out + ' through ' + t.back);
  }
  function hotelLink(ev, t, cls, name) {
    var q = name ? name + ', ' + ev.city : (ev.venue && !/announced/i.test(ev.venue) && ev.venue !== ev.city ? ev.venue + ', ' : '') + ev.city;
    return 'https://www.booking.com/searchresults.html?ss=' + encodeURIComponent(q) + '&checkin=' + t.ci + '&checkout=' + t.co + '&group_adults=1&no_rooms=1&selected_currency=SGD' + (cls ? '&nflt=class%3D' + cls : '');
  }

  /* ---------- where it happens: the event's own venue, or the usual one for that city ---------- */
  var SPOT = [[/new international expo|sniec/i, 'sniec'], [/national exhibition and convention|necc|hongqiao/i, 'necc'], [/makuhari/i, 'mak'], [/excel\b/i, 'excel'], [/olympia/i, 'oly'], [/business design/i, 'bdc'], [/shoreditch/i, 'shoreditch'], [/bitec/i, 'bitec'], [/impact/i, 'impact'], [/mandalay/i, 'mandalay'], [/venetian/i, 'venetian'], [/mgm grand/i, 'mgm']];
  var CITYV = { 'Shanghai': 'expo', 'Hangzhou': 'hz', 'Beijing': 'bj', 'Guangzhou': 'gz', 'Hong Kong': 'hk', 'Taipei': 'tpe', 'Tokyo': 'tif', 'Chiba': 'mak', 'Yokohama': 'yok', 'Seoul': 'sel', 'Busan': 'pus', 'Bangkok': 'bkk', 'Kuala Lumpur': 'kl', 'Sydney': 'syd', 'London': 'oly', 'Amsterdam': 'ams',
    'Rotterdam': 'rtm', 'Brussels': 'bru', 'Cologne': 'cgn', 'Paris': 'par', 'Cannes': 'can', 'Barcelona': 'bcn', 'Lisbon': 'lis', 'Las Vegas': 'lvcc', 'Long Beach': 'lbc', 'San Jose': 'sj', 'San Francisco': 'sf', 'Chicago': 'chi', 'Seattle': 'sea', 'Austin': 'aus', 'Orlando': 'orl', 'New Orleans': 'nola', 'Anaheim': 'ana' };
  function venueOf(ev) {
    if (!D.VENUE) return null; var k = ev.v, sure = !!(ev.venue && ev.venue !== ev.city && !/announced|area$/i.test(ev.venue));
    if (!k) { for (var i = 0; i < SPOT.length && !k; i++) if (SPOT[i][0].test(ev.venue || '')) k = SPOT[i][1]; if (k && D.CITY[ev.city] && CITYV[ev.city] == null) k = null; if (!k) { k = CITYV[ev.city]; sure = false; } }
    var V = k && D.VENUE[k]; if (!V) return null;
    return { key: k, area: V[0], name: sure ? V[1] : ev.city, lat: V[2], lon: V[3], sure: sure };
  }
  /* airport to hotel, in minutes */
  var XFER = { lv: 20, gz: 55, lbc: 45, chi: 50, sj: 55, rtm: 60, sniec: 45, expo: 55, necc: 75, tpe: 55, ams: 20, mak: 50, hz: 40, bkk: 45, bru: 30, tif: 70, oly: 45, hk: 45, aus: 20, cgn: 85, pus: 45, sf: 30, bj: 40, orl: 20, sea: 30, kl: 55, nola: 25, bcn: 20, excel: 75, sel: 70, syd: 25, can: 45, ana: 55, lis: 15, par: 60, bitec: 35, impact: 45, ldn: 65, yok: 45 };
  /* local taxi rates: currency, flag fall, km included, per km, per minute, least you pay */
  var TAXI = { 'China': ['CNY', 16, 3, 2.9, .4, 16], 'Hong Kong': ['HKD', 29, 2, 10.5, 1, 29], 'Taiwan': ['TWD', 85, 1.25, 25, 3, 85], 'Japan': ['JPY', 500, 1.1, 400, 20, 500], 'South Korea': ['KRW', 4800, 1.6, 800, 150, 4800], 'Thailand': ['THB', 35, 1, 7.5, 3, 60], 'Malaysia': ['MYR', 6, 1, 1.9, .3, 8], 'Australia': ['AUD', 5, 0, 2.8, .6, 10],
    'United Kingdom': ['GBP', 4.4, .2, 3, .3, 7], 'Netherlands': ['EUR', 4.3, 0, 3.2, .52, 10], 'Belgium': ['EUR', 2.6, 0, 2.4, .6, 8], 'Germany': ['EUR', 5, 0, 2.7, .4, 9], 'France': ['EUR', 3.2, 0, 2.2, .5, 8], 'Spain': ['EUR', 2.75, 0, 1.5, .4, 7], 'Portugal': ['EUR', 3.5, 0, .9, .25, 5], 'United States': ['USD', 5, 0, 2.3, .55, 9] };
  var METRO = { 'China': 2, 'Hong Kong': 5, 'Taiwan': 3, 'Japan': 6, 'South Korea': 3, 'Thailand': 4, 'Malaysia': 3, 'Australia': 9, 'United Kingdom': 11, 'Netherlands': 10, 'Belgium': 8, 'Germany': 10, 'France': 8, 'Spain': 8, 'Portugal': 6, 'United States': 8 };
  function cabFare(country, km, min, fx) { var t = TAXI[country]; if (!t) return Math.round(6 + km * 2.2); var v = Math.max(t[5], t[1] + Math.max(0, km - t[2]) * t[3] + min * t[4]); return Math.max(2, Math.round(v * (fx[t[0]] || 1))); }
  /* three to a cab */
  function perCab(pax) { return pax > 1 ? pax / Math.ceil(pax / 3) : 1; }

  var LINES = [
    { key: 'flight', label: 'Flight', icon: 'plane' },
    { key: 'air', label: 'Airport transfers', icon: 'car' },
    { key: 'train', label: 'Train', icon: 'train' },
    { key: 'hotel', label: 'Hotel', icon: 'bed' },
    { key: 'loc', label: 'Hotel to event', icon: 'metro' },
    { key: 'tk', label: 'Event ticket', icon: 'ticket' },
    { key: 'per', label: 'Allowance', icon: 'wallet' },
    { key: 'ins', label: 'Insurance', icon: 'umbrella' }
  ];
  var BASIS = {
    web: { label: 'Published price', q: 0.95 }, sheet: { label: 'Company budget sheet', q: 0.85 }, trip: { label: 'From a past trip', q: 0.9 },
    live: { label: 'Live search', q: 0.85 }, avg: { label: 'Estimate from Trip.com averages', q: 0.75 }, bk: { label: 'Booking site price, raised for event week', q: 0.7 }, own: { label: 'Your quote', q: 1 }, est: { label: 'Estimate', q: 0.6 },
    none: { label: 'No price yet', q: 0.25 }, set: { label: 'Company rate', q: 1 }
  };

  /* price of a ticket on the day we book it */
  function tierPrice(t, book) {
    if (!t.tiers) return t.p;
    for (var i = 0; i < t.tiers.length; i++) if (!t.tiers[i][0] || book <= t.tiers[i][0]) return t.tiers[i][1];
    return t.tiers[t.tiers.length - 1][1];
  }

  function dirLink(ev, h) {
    var v = venueOf(ev), at = h && h.ll; if (!v || !h) return '';
    return 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(h.label + ', ' + ev.city) + '&destination=' + encodeURIComponent(v.sure ? v.name + ', ' + ev.city : (at ? v.lat + ',' + v.lon : ev.city)) + '&travelmode=driving';
  }
  function words(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function (w) { return w && ['at', 'the', 'hotel', 'by', 'of', 'and'].indexOf(w) < 0; }); }
  function sameHotel(a, b) { var x = words(a), y = words(b), n = x.filter(function (w) { return y.indexOf(w) >= 0; }).length; return x[0] === y[0] && n >= 2 && n >= Math.min(x.length, y.length) * 0.75; }
  function mid(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor((a.length - 1) / 2)] : 0; }
  /* five 3-star and five 4-star hotels around the venue, best value first */
  function hotels(ev, g, c, cfg, t) {
    var v = venueOf(ev), A = v && D.HOTELS && D.HOTELS[v.area], fx = cfg.fx, base = c.hotel || g.fb.hotel || 180, out = [];
    if (!A) {
      out.push({ id: 'h3', st: 3, label: ev.hot || '3-star near the venue', s: base, lo: base * 0.8, hi: base * 1.2, b: c.hotel ? c.hb : 'est', url: hotelLink(ev, t, 3), go: 'See rooms' });
      if (ev.hx) out.push({ id: 'hx', st: 4, label: ev.hx.label, s: ev.hx.s, lo: ev.hx.lo, hi: ev.hx.hi, b: ev.hx.b, url: ev.hx.url, go: 'See this hotel' });
      out.push({ id: 'h4', st: 4, label: '4-star near the venue', s: Math.round(base * 1.5), lo: base * 1.25, hi: base * 1.8, b: 'est', url: hotelLink(ev, t, 4), go: 'See rooms' });
      return out;
    }
    var up = A.f * (ev.hf || 1), usd = fx.USD, pr = { 3: [], 4: [] }, R = A.r[v.key] || [];
    A.h.forEach(function (h) { if (h[2]) pr[h[1] > 3 ? 4 : 3].push(h[2] * usd * up); });
    var m3 = mid(pr[3]) || base, m4 = mid(pr[4]) || m3 * 1.5;
    var L = A.h.map(function (h, i) {
      var low = h[2] ? Math.round(h[2] * usd) : 0, s = Math.round((low ? h[2] * usd * up : h[1] > 3 ? m4 : m3) / 5) * 5, r = R[i] || null, name = h[0];
      var x = { id: 'b-' + words(name).join('-').slice(0, 36), st: h[1], label: name, s: s, lo: low ? Math.min(low, s) : s * 0.75, hi: s * 1.3, b: low ? 'bk' : 'est', src: low ? (h[5] ? 'EventEscapes' : 'Booking.com') : '', low: low, g: h[3] || 0, ix: i, pin: !!h[6], ll: h[7] || 0, km: r ? r[0] : null, min: r ? r[1] : null,
        url: h[4] ? 'https://www.booking.com/hotel/' + h[4] + '.html?checkin=' + t.ci + '&checkout=' + t.co + '&group_adults=1&no_rooms=1&selected_currency=SGD' : hotelLink(ev, t, 0, name), go: 'See rooms' };
      if (ev.hx && sameHotel(ev.hx.label, name)) { x.s = ev.hx.s; x.lo = ev.hx.lo; x.hi = ev.hx.hi; x.b = ev.hx.b; x.url = ev.hx.url; x.low = 0; x.top = 2; x.id = 'hx'; }
      else if (ev.hot && c.hb === 'sheet' && sameHotel(ev.hot, name)) { x.s = base; x.lo = base * 0.8; x.hi = base * 1.2; x.b = 'sheet'; x.low = 0; x.top = 2; x.id = 'h3'; }
      x.val = (x.g || 7.9) - 0.5 * (x.km == null ? 3 : x.km) - 2.2 * (x.s / (x.st > 3 ? m4 : m3) - 1) + (x.pin ? 0 : -1.5) - (low || x.top ? 0 : 1) + (x.top || 0) * 50;
      return x;
    });
    var by = function (a, b) { return b.val - a.val; }, a3 = L.filter(function (x) { return x.st < 4; }).sort(by), a4 = L.filter(function (x) { return x.st > 3; }).sort(by), hit = L.some(function (x) { return x.top; });
    if (!hit && c.hb === 'sheet') {
      var any = { id: 'h3', st: 3, label: ev.hot || 'Any 3-star, budget rate', s: base, lo: base * 0.8, hi: base * 1.2, b: 'sheet', url: hotelLink(ev, t, 3), go: 'See rooms', pin: false, km: null, min: null };
      if (ev.hot) a3.unshift(any); else a3.push(any);
    }
    out = a3.concat(a4); if (hit) out.sort(function (a, b) { return (b.top || 0) - (a.top || 0); });
    return out;
  }

  /* every choice for one cost line, in S$ per unit */
  function choices(ev, key, cfg, o) {
    o = o || {}; var g = geo(ev), c = g.city, r = cfg.rates, d = o.d || ev.d || 2, out = [], fx = cfg.fx;
    var rate = function (cur) { return fx[cur] || 1; };
    if (g.home && (key === 'flight' || key === 'hotel' || key === 'per' || key === 'ins' || key === 'train')) return out;
    if (key === 'flight') {
      var F = (D.FLY || {})[g.iata], mon = pd(ev.a || ev.from).getMonth(), when = function (x) { return flightLink(ev, sched(ev, { d: d, arr: o.arr, post: o.post, room: o.room }, x), x.to); };
      if (F) F.f.forEach(function (x) {
        var sq = x[0] === 'SQ', web = x[0] === 'TR' && c.lcc, sheet = sq && c.fl && c.b === 'sheet', s = sheet ? c.fl : web ? c.lcc.hi : Math.round(F.m[mon] * x[8] / 5) * 5;
        out.push({ id: sq ? 'fs' : x[0] === 'TR' ? 'lcc' : 'a-' + x[0], label: x[1], al: x[0], svc: x[2], stops: x[3], via: x[9], dep: x[4], dur: x[5], rdep: x[6], rdur: x[7], s: s, lo: web ? c.lcc.lo : s * 0.82, hi: web ? c.lcc.hi : s * 1.3,
          b: sheet ? 'sheet' : web ? 'web' : F.own ? 'avg' : 'est', src: web ? 'flyscoot.com' : '', go: 'Check today\u2019s fare', ref: web ? c.lcc.url : F.u, refgo: web ? 'Scoot fares' : 'Trip.com fares' });
      });
      else {
        var est = c.fl || g.fb.fl || 750, at = c.fl ? c.b : 'est';
        [['fs', 'Full-service airline, direct', 1, 'F', 0], ['g1', 'Full-service airline, one stop', 0.82, 'F', 1], ['g2', 'Budget airline', 0.6, 'B', 0]].forEach(function (x, n) { out.push({ id: x[0], label: x[1], al: '', svc: x[3], stops: x[4], via: '', s: Math.round(est * x[2]), lo: est * x[2] * 0.85, hi: est * x[2] * 1.2, b: n ? 'est' : at, go: 'Check today\u2019s fare' }); });
      }
      if (c.alt) out.push({ id: 'alt', label: c.alt.label, al: 'SQ', svc: 'F', stops: 0, via: '', dep: '17:00', dur: 320, rdep: '16:25', rdur: 350, s: c.alt.s, lo: c.alt.s * 0.85, hi: c.alt.s * 1.15, b: c.alt.b, go: 'Check today\u2019s fare', train: c.alt.train, to: c.alt.to });
      out.forEach(function (x) { x.url = when(x); });
    } else if (key === 'air') {
      if (g.home) return out;
      var a = c.air != null ? c.air : (g.fb.air || 80), ab = c.ab || 'est';
      out.push({ id: 'cab', label: a ? 'Cabs at both ends, both ways' : 'Cab to and from Changi', s: r.changi + a, lo: (r.changi + a) * 0.85, hi: (r.changi + a) * 1.2, b: ab, dest: a, url: 'https://www.google.com/search?q=' + encodeURIComponent((c.iata || ev.city) + ' airport to ' + ev.city + ' city taxi fare'), go: 'Look up fares' });
      if (a >= 50) out.push({ id: 'pub', label: 'Cab to Changi, public transport there', s: r.changi + Math.round(a * 0.4), lo: r.changi + a * 0.25, hi: r.changi + a * 0.5, b: 'est', dest: Math.round(a * 0.4), url: 'https://www.google.com/search?q=' + encodeURIComponent(ev.city + ' airport train or bus to city price'), go: 'Look up fares' });
    } else if (key === 'train') {
      var must = (ev.train || []).some(function (t) { return !t.opt; });
      if (!must) out.push({ id: 'no', label: 'No train needed', s: 0, lo: 0, hi: 0, b: 'set' });
      (ev.train || []).forEach(function (t) { out.push({ id: t.id, label: t.label, s: t.s, lo: t.s * 0.85, hi: t.s * 1.15, b: t.b, url: t.url, go: 'Look up trains' }); });
      if (must) out.push({ id: 'no', label: 'No train needed', s: 0, lo: 0, hi: 0, b: 'set' });
    } else if (key === 'hotel') {
      hotels(ev, g, c, cfg, o.sc || sched(ev, o)).forEach(function (x) { out.push(x); });
    } else if (key === 'loc') {
      var H = o.hotel, km = H && H.km, mi = H && H.min;
      if (!g.home && km != null) {
        var fare = cabFare(g.country, km, mi, fx), sh = perCab(o.pax || 1), day = Math.max(1, Math.round(2 * fare / sh)), foot = Math.max(3, Math.round(km / 4.7 * 60));
        var cab = { id: 'cab', label: 'Cab both ways', s: day, lo: day * 0.7, hi: day * 1.5, b: 'est', km: km, min: mi, fare: fare, share: sh, url: dirLink(ev, H), go: 'See the route' }, onfoot = { id: 'walk', label: 'Walk, ' + foot + ' minutes', s: 0, lo: 0, hi: 0, b: 'set', km: km, min: foot };
        if (km <= 0.6) out.push(onfoot, cab); else { out.push(cab); if (km <= 1.6) out.push(onfoot); }
        out.push({ id: 'pub', label: 'Metro or bus', s: METRO[g.country] || 8, lo: (METRO[g.country] || 8) * 0.6, hi: (METRO[g.country] || 8) * 1.4, b: 'est', km: km, min: Math.round(mi * 1.7 + 8) });
      } else {
        out.push({ id: 'cab', label: g.home ? 'Cab or MRT each day' : 'Shared cab or metro each day', s: g.k.loc, lo: g.k.loc * 0.5, hi: g.k.loc * 1.5, b: c.lb || 'est' });
        out.push({ id: 'walk', label: g.home ? 'No transport claim' : 'Hotel within walking distance', s: 0, lo: 0, hi: 0, b: 'set' });
      }
    } else if (key === 'tk') {
      (ev.tk || [{ id: 't0', label: 'Event pass', p: null }]).forEach(function (t) {
        if (t.p == null) { out.push({ id: t.id, label: t.label, s: r.ticket, lo: r.ticket, hi: r.ticket, b: 'none', url: ev.url, go: 'Check the event site', stand: true }); return; }
        var p = tierPrice(t, o.book || D.CHECKED), f = rate(t.cur);
        out.push({ id: t.id, label: t.label, s: p * f, p: p, cur: t.cur, lo: Math.min(t.lo, p) * f, hi: Math.max(t.hi, p) * f, b: t.b, src: t.src, url: t.url, go: t.url ? 'See ticket page' : '', tiers: t.tiers, until: t.until });
      });
    } else if (key === 'per') {
      var own = !!(cfg.per && cfg.per[g.country] != null), p2 = own ? cfg.per[g.country] : g.k.per;
      out.push({ id: 'day', label: 'Daily allowance, ' + g.country, s: p2, lo: p2, hi: p2, b: own || !g.k.draft ? 'set' : 'est' });
    } else if (key === 'ins') {
      var i = g.long ? r.insLong : r.insNear;
      out.push({ id: 'trip', label: 'Travel insurance for the trip', s: i, lo: i * 0.8, hi: i * 1.3, b: 'est', url: 'https://www.google.com/search?q=' + encodeURIComponent('travel insurance Singapore ' + g.country + ' business trip price'), go: 'Compare plans' });
    }
    (o.live && o.live[key] || []).forEach(function (q, n) {
      out.push({ id: 'live' + n, label: q.label, s: q.s, lo: q.lo, hi: q.hi, b: 'live', src: q.src, url: q.url, at: q.at, go: 'Open source' });
    });
    if (o.own && o.own[key]) out.push({ id: 'own', label: o.own[key].label || 'Your own quote', s: o.own[key].s, lo: o.own[key].s, hi: o.own[key].s, b: 'own', url: o.own[key].url, at: o.own[key].at, go: 'Open quote', q: o.own[key].q });
    return out;
  }

  /* how fast each kind of quote goes stale: holds for `hold` months, then halves every `half` months */
  var DECAY = { flight: [0.5, 6], hotel: [1.5, 9], tk: [1, 14], train: [2, 20], air: [6, 30], loc: [6, 30], ins: [6, 30], per: [999, 1] };

  function defaultBook(ev, cfg, today) { var b = addMonths(ev.a || ev.from, -cfg.rates.lead); return b < today ? today : b; }

  /* the full costing for one person, then the group */
  function plan(ev, o, cfg, today) {
    o = o || {}; today = today || D.CHECKED;
    var r = cfg.rates, g = geo(ev), d = o.d || ev.d || 2, book = o.book || defaultBook(ev, cfg, today), picks = o.picks || {}, lines = [], sum = 0, buf = 0, wq = 0, w = 0;
    var ctx = { d: d, book: book, live: o.live, own: o.own, pax: o.pax == null ? 1 : o.pax, arr: o.arr, post: o.post, room: o.room };
    /* the flight comes first: its times decide the nights and the allowance days */
    var fl = choices(ev, 'flight', cfg, ctx), f0 = fl.filter(function (x) { return x.id === picks.flight; })[0] || fl[0] || null, sc = sched(ev, ctx, f0); ctx.sc = sc;
    var travel = sc.out, gap = monthsBetween(book, travel), qty = { flight: 1, air: 1, train: 1, hotel: sc.nights, loc: d, tk: 1, per: sc.days, ins: 1 };
    var forced = null;
    LINES.forEach(function (L) {
      var ch = choices(ev, L.key, cfg, ctx); if (!ch.length) return;
      var want = picks[L.key]; if (L.key === 'train' && !want && forced) want = forced;
      var c = ch.filter(function (x) { return x.id === want; })[0] || (L.key === 'hotel' && want === 'h4' && ch.filter(function (x) { return x.st > 3; })[0]) || ch[0];
      if (L.key === 'hotel') ctx.hotel = c;
      if (L.key === 'flight' && c.train) forced = c.train;
      var n = c.id === 'own' && c.q != null ? c.q : qty[L.key], raw = c.s * n, amt = Math.round(raw), m = Math.max(0, monthsBetween(c.at || D.CHECKED, book)), b = 0;
      if (L.key === 'flight') b = raw * (r.driftFlight * m + (gap < 2 ? r.late : 0)) / 100;
      else if (L.key === 'hotel') b = raw * r.driftHotel * m / 100;
      else if (L.key === 'tk') b = c.tiers ? 0 : raw * (r.driftOther * m + (c.until && book > c.until ? r.afterEarly : 0)) / 100;
      else if (L.key !== 'per') b = raw * r.driftOther * m / 100;
      var k = DECAY[L.key], v = BASIS[c.b].q * (c.tiers || m <= k[0] ? 1 : Math.pow(0.5, (m - k[0]) / k[1]));
      if (c.until && book > c.until) v *= 0.6;
      if (amt > 0) { wq += v * amt; w += amt; }
      sum += amt; buf += b;
      lines.push({ key: L.key, label: L.label, icon: L.icon, qty: n, unit: c.s, raw: raw, amt: amt, lo: Math.min.apply(null, ch.map(function (x) { return x.lo; })) * n,
        hi: Math.max.apply(null, ch.map(function (x) { return x.hi; })) * n, pick: c, all: ch, valid: v });
    });
    var buffer = Math.round(buf), pax = Math.max(0, o.pax == null ? 1 : o.pax), per = sum + buffer;
    return { ev: ev, d: d, nights: sc.nights, days: sc.days, sc: sc, fl: f0, hotel: ctx.hotel || null, home: g.home, long: g.long, region: g.region, country: g.country, cur: g.cur, book: book, gap: gap,
      dates: { first: sc.first, last: sc.last, out: sc.out, back: sc.back }, lines: lines, sum: sum, buffer: buffer, perPax: per, pax: pax, total: per * pax, conf: Math.max(5, Math.min(99, Math.round(w ? 100 * wq / w : 100))) };
  }
  function lineAmt(p, key) { var l = p.lines.filter(function (x) { return x.key === key; })[0]; return l ? l.amt : 0; }

  /* what the trip has to bring back to cover its cost */
  function breakEven(total, cfg) {
    var r = cfg.rates; return { hours: Math.ceil(total / r.hour / 5) * 5, job: Math.ceil(total / (r.margin / 100) / 1000) * 1000 };
  }

  var api = { pd: pd, ds: ds, addDays: addDays, addMonths: addMonths, daysBetween: daysBetween, monthsBetween: monthsBetween, fyOf: fyOf, fyLabel: fyLabel,
    fmtDate: fmtDate, fmtRange: fmtRange, MON: MON, project: project, eventsFor: eventsFor, geo: geo, stay: stay, tripDates: tripDates, LINES: LINES, BASIS: BASIS, sched: sched, venueOf: venueOf, clock: clock, span: span, hm: hm, offset: offset, lands: lands, XFER: XFER, cabFare: cabFare, perCab: perCab, dirLink: dirLink,
    choices: choices, plan: plan, lineAmt: lineAmt, defaultBook: defaultBook, breakEven: breakEven, tierPrice: tierPrice };
  root.TS = root.TS || {}; root.TS.cost = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
