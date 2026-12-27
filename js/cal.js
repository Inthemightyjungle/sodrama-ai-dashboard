/* Travel Scanner: the calendar for an approved trip. Which reminders it gets and on which day, and the file or link that carries them.
   Plain data in, plain data out. Colleagues can often see a calendar, so nothing here says a price, a reason, who goes or how many. */
(function (root) {
  'use strict';
  var node = typeof require === 'function', D = (root.TS && root.TS.data) || (node ? require('./data.js') : null), C = (root.TS && root.TS.cost) || (node ? require('./cost.js') : null);
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], HR = ['book', 'tk', 'pass', 'trip'];

  function day(s) { return typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(C.pd(s)); }
  /* one line of plain text: no line breaks or control signs, so a name can never add lines to the file */
  function one(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 120).replace(/[\ud800-\udbff]$/, ''); }
  function web(u) { return /^https:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : ''; }
  function wd(s) { return C.pd(s).getDay(); }
  /* a deadline on a weekend moves to the Friday before it, anything else to the Monday after it */
  function before(s) { var d = wd(s); return d === 0 ? C.addDays(s, -2) : d === 6 ? C.addDays(s, -1) : s; }
  function after(s) { var d = wd(s); return d === 0 ? C.addDays(s, 1) : d === 6 ? C.addDays(s, 2) : s; }
  function short(s) { return WD[wd(s)] + ' ' + C.fmtDate(s, true); }
  function join(a) { return a.length < 2 ? a[0] || '' : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  /* the last day of the ticket price a trip was planned with, or nothing when it has no end or that day is over */
  function priceEnds(e, pick, book, today) {
    if (!e) return ''; var T = Array.isArray(e.tk) ? e.tk : [], t = pick ? T.filter(function (x) { return x.id === pick; })[0] : T[0], u = '', i;
    if (pick && T.length && !t) return ''; // their own quote
    if (t && t.tiers) { for (i = 0; i < t.tiers.length; i++) if (!t.tiers[i][0] || book <= t.tiers[i][0]) { u = t.tiers[i][0]; break; } } else u = (t && t.until) || (e.deal && e.deal.until);
    return day(u) && u >= today ? u : '';
  }

  /* what goes into the calendar, in order.
     o.today; o.home = the day you are back in Singapore; o.ends = the last day of the ticket price; o.app = the address of this app; o.team = the department, when HR adds the trip; o.open = the organiser has not confirmed the dates yet
     Each entry: k = its kind, w = its name in the window, s = one short line, t = its title in the calendar, n = its notes, and a day (at) or days (from, to) */
  function plan(r, o) {
    o = o || {}; var e = r && r.ev, today = o.today; if (!e || !e.name || !day(r.out) || !day(r.back) || !day(today)) return [];
    var g = C.geo(e), local = !!g.home, nm = one(e.name, 90), city = one(e.city, 40), out = r.out, end = day(o.home) && o.home > r.back ? o.home : r.back; if (end < today) return [];
    var L = [], pre = o.team ? one(o.team, 40) + ': ' : '', paid = !!(r.amt && +r.amt.tk > 0), book = day(r.book) ? r.book : C.addDays(out, -60), next = after(C.addDays(today, 1)), soon = function (s) { s = before(s); return s < next ? next : s; };
    var put = function (k, w, t, s, n, at, to) { if (o.team && HR.indexOf(k) < 0) return; var x = { k: k, w: w, t: pre + t, s: s, n: n.filter(Boolean) }; if (to) { x.from = at; x.to = to; } else x.at = at; L.push(x); };
    var ends = day(o.ends) && paid ? o.ends : '', tk = ends ? soon(C.addDays(ends, -3)) : '', b = soon(C.addDays(book, -7)), hold = book < today ? 'Prices may have changed since you sent the request, so look at them first.' : 'The quotes hold until ' + C.fmtDate(book) + '.', holdS = book < today ? 'Prices may have changed by now' : 'Quotes hold until ' + C.fmtDate(book);
    if (tk && (tk > ends || tk >= out)) tk = '';
    var see = o.open ? 'The organiser had not confirmed the dates when this was added. Look at the event website before you pay for anything.' : '', chk = function (s) { return o.open ? 'Check the dates, then ' + s.charAt(0).toLowerCase() + s.slice(1) : s; };
    if (tk) put('tk', 'Buy the ticket before the price goes up', 'Buy the ticket before the price goes up: ' + nm, 'This price ends on ' + C.fmtDate(ends), [see, 'This ticket price ends on ' + C.fmtDate(ends) + '.', web(e.url)], tk);
    else if (local && paid && b < out) put('tk', chk('Buy the ticket'), chk('Buy the ticket') + ': ' + nm, holdS, [see, hold, web(e.url)], b);
    if (!local) {
      var all = 'Book flights' + (paid && !tk ? ', hotel and ticket' : ' and hotel'), p = soon(C.addDays(out, -56)), land = g.country && g.country !== 'Other' ? g.country : 'the country';
      if (b < out) put('book', o.open ? 'Check the dates, then book' : all, chk(all) + ': ' + nm, holdS, [see, hold, o.open ? web(e.url) : ''], b);
      if (p <= C.addDays(out, -3)) put('pass', 'Check passports and visas', 'Check passports and visas: ' + nm, 'New ones can take weeks', ['Many countries want 6 months left on a passport.', 'Check if ' + land + ' asks for a visa or a travel permit.'], p);
    }
    if (C.addDays(out, -1) > today) put('fly', local ? 'The day before it starts' : 'The day before you fly', local ? 'Tomorrow: ' + nm + ' starts' : 'Tomorrow: fly to ' + city + ' for ' + nm, local ? 'Have your event pass ready' : 'Check in online, and pack', [local ? 'Have your event pass ready.' : 'Check in online. Pack your passport, travel insurance and event pass.'], C.addDays(out, -1));
    var first = day(e.a) ? e.a : e.from, last = C.addDays(first, Math.max(1, +r.d || 1) - 1), where = one(e.venue, 90), low = city.toLowerCase(); if (day(e.to) && last > e.to) last = e.to;
    put('trip', local ? 'Event days' : 'Days away', nm + (local || nm.toLowerCase().indexOf(low) >= 0 ? '' : ', ' + city), (o.open ? 'Expected dates, s' : local ? 'S' : 'From take-off to back home, s') + 'hown as out of office', [see ? 'Expected dates. ' + see : '', local ? '' : 'Fly out ' + short(out) + ', back in Singapore ' + short(end) + '. Check your booking for the flight times.', 'Event days: ' + C.fmtRange(first, last < first ? first : last) + '.', web(e.url)], out, end);
    L[L.length - 1].p = !where || /to be announced/i.test(where) ? city : where.toLowerCase().indexOf(low) >= 0 ? where : where + ', ' + city;
    put('rate', 'Rate the trip', 'Rate the trip: ' + nm, 'Two quick star ratings help the next team', ['Two quick star ratings in Travel Scanner tell the next team if it is worth going.', web(o.app)], after(C.addDays(end, 1)));
    var said = D.STAYS.filter(function (x) { return Array.isArray(r.stays) && r.stays.indexOf(x.id) >= 0; });
    if (said.length) put('share', 'Share what you learned', 'Share what you learned: ' + nm, join(said.map(function (x, i) { return i ? x.label.charAt(0).toLowerCase() + x.label.slice(1) : x.label; })), ['Your request said you would ' + join(said.map(function (x) { return x.todo; })) + '.', web(o.app)], after(C.addDays(end, 14)));
    return L.sort(function (x, y) { var a = x.at || x.from, c = y.at || y.from; return a < c ? -1 : a > c ? 1 : 0; });
  }

  /* what a calendar would show wrongly once it changes */
  function sign(r) { var e = (r && r.ev) || {}; return [r && r.out, r && r.back, r && r.book, e.from, e.to, one(e.city, 24)].join('|'); }

  /* ---------- the file ----------
     A reminder is a short entry at nine in the morning in Singapore, not an alarm on the trip: some calendars leave out the alarms of a file, and an entry shows up in all of them */
  function flat(s) { return s.replace(/-/g, ''); }
  function ends(x) { return x.to ? [flat(x.from), flat(C.addDays(x.to, 1))] : [flat(x.at) + 'T010000Z', flat(x.at) + 'T011500Z']; } // whole days end on the day after the last one
  function text(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function size(c) { var n = c.codePointAt(0); return n < 0x80 ? 1 : n < 0x800 ? 2 : n < 0x10000 ? 3 : 4; }
  /* a line may be 75 bytes long. What is left goes on the next one, after a space, and no sign is cut in half */
  function fold(s) { var out = '', n = 0; Array.from(s).forEach(function (c) { var b = size(c); if (n + b > 75) { out += '\r\n '; n = 1; } out += c; n += b; }); return out; }
  function file(L, o) {
    var now = (o && o.now) || Date.now(), at = new Date(now).toISOString().replace(/[-:]|\.\d+/g, ''), seq = Math.max(0, Math.floor(now / 1000) - 1700000000), out = [];
    (L || []).forEach(function (g) {
      var id = String(g.id).replace(/[^\w.-]+/g, '-');
      (g.items || []).forEach(function (x) {
        var d = ends(x), day2 = !!x.to, t = text(one(x.t, 200));
        out.push('BEGIN:VEVENT', 'UID:' + id + '-' + x.k + '@travel-scanner', 'SEQUENCE:' + seq, 'DTSTAMP:' + at, 'DTSTART' + (day2 ? ';VALUE=DATE' : '') + ':' + d[0], 'DTEND' + (day2 ? ';VALUE=DATE' : '') + ':' + d[1], 'SUMMARY:' + t, 'DESCRIPTION:' + text((x.n || []).map(function (s) { return one(s, 400); }).join('\n')));
        if (x.p) out.push('LOCATION:' + text(one(x.p, 160)));
        out.push('TRANSP:' + (day2 ? 'OPAQUE' : 'TRANSPARENT'), 'X-MICROSOFT-CDO-BUSYSTATUS:' + (day2 ? 'OOF' : 'FREE'));
        if (!day2) out.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t, 'TRIGGER:-PT15M', 'END:VALARM');
        out.push('END:VEVENT');
      });
    });
    return out.length ? ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Travel Scanner//Trips//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'].concat(out, 'END:VCALENDAR').map(fold).join('\r\n') + '\r\n' : '';
  }

  /* ---------- one entry at a time: a ready-made entry in the calendar's own page, which works on a phone too ---------- */
  function ask(base, q) { return base + '?' + q.filter(function (a) { return a[1]; }).map(function (a) { return a[0] + '=' + encodeURIComponent(a[1]); }).join('&'); }
  function link(where, x) {
    if (!x) return ''; var d = ends(x), t = one(x.t, 200), n = (x.n || []).map(function (s) { return one(s, 400); }).join(' '), time = function (s) { return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8) + (s.length > 8 ? 'T' + s.slice(9, 11) + ':' + s.slice(11, 13) + ':' + s.slice(13, 15) + 'Z' : ''); };
    if (where === 'google') return ask('https://calendar.google.com/calendar/render', [['action', 'TEMPLATE'], ['text', t], ['dates', d.join('/')], ['details', n], ['location', x.p], ['crm', x.to ? 'BUSY' : 'AVAILABLE']]);
    if (where === 'outlook') return ask('https://outlook.office.com/calendar/0/deeplink/compose', [['path', '/calendar/action/compose'], ['rru', 'addevent'], ['subject', t.replace(/\s*&\s*/g, ' and ')], ['startdt', time(d[0])], ['enddt', time(d[1])], ['allday', String(!!x.to)], ['location', x.p], ['body', n]]); // Outlook shows an ampersand in a title as code
    return '';
  }

  var api = { plan: plan, priceEnds: priceEnds, sign: sign, file: file, link: link };
  root.TS = root.TS || {}; root.TS.cal = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
