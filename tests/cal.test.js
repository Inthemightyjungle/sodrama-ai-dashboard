// the calendar for an approved trip: which reminders, on which day, and the file and links that carry them. Run: node tests/cal.test.js
const assert = require('assert'); let n = 0, bad = 0;
const t = (name, f) => { n++; try { f(); } catch (e) { bad++; console.log('FAIL', name, '|', String(e.stack || e.message).split('\n').slice(0, 7).join(' ').slice(0, 700)); } };
globalThis.window = globalThis; ['data', 'events', 'options', 'cost'].forEach(x => require('../js/' + x + '.js'));
let K; try { require('../js/cal.js'); K = TS.cal; } catch (e) { console.log('cal.js is missing or broken:', String(e.message).split('\n')[0]); process.exit(1); }
const D = TS.data, eq = assert.deepStrictEqual, day = s => new Date(s + 'T12:00:00Z').getUTCDay();
const R = { id: 'studio-2027-week', dept: 'studio', fy: 2027, ev: { id: 'week', name: 'Harbour Tech Week', city: 'Shanghai', country: 'China', venue: 'National Exhibition and Convention Center', from: '2027-11-16', to: '2027-11-18', cat: 'ai', url: 'https://week.example/' },
  out: '2027-11-15', back: '2027-11-19', d: 3, nights: 4, days: 5, book: '2027-08-16', per: 2764, total: 13820, pax: 5, roles: [{ r: 'Producer', n: 5 }], amt: { flight: 700, hotel: 800, tk: 350 }, stays: ['s1', 's3'], gains: ['o1'], why: 'Our secret reason for going' };
const HOME = { id: 'q-2027-atx', dept: 'q', fy: 2027, ev: { id: 'atx', name: 'Asia Tech x Singapore', city: 'Singapore', country: 'Singapore', venue: 'Singapore EXPO', from: '2027-06-02', to: '2027-06-04', cat: 'ai', url: '' }, out: '2027-06-02', back: '2027-06-03', d: 2, book: '2027-03-02', amt: { tk: 300 }, stays: [] };
const T = '2026-12-27', set = (o, p) => Object.assign({}, o, p), plan = (r, o) => K.plan(r || R, set({ today: T }, o)), by = (L, k) => L.filter(x => x.k === k)[0], kinds = L => L.map(x => x.k).join(' ');

/* ---------- which reminders, and when ---------- */
t('a trip abroad: what to do before, the days away, and what to do after, in order', () => {
  const L = plan(); assert.equal(kinds(L), 'book pass fly trip rate share');
  eq(L.map(x => x.k === 'trip' ? [x.from, x.to] : x.at), ['2027-08-09', '2027-09-20', '2027-11-14', ['2027-11-15', '2027-11-19'], '2027-11-22', '2027-12-03']);
});
t('every entry says what to do and for which trip', () => {
  const L = plan(); eq(L.map(x => x.t), ['Book flights, hotel and ticket: Harbour Tech Week', 'Check passports and visas: Harbour Tech Week', 'Tomorrow: fly to Shanghai for Harbour Tech Week', 'Harbour Tech Week, Shanghai', 'Rate the trip: Harbour Tech Week', 'Share what you learned: Harbour Tech Week']);
  assert.equal(by(L, 'trip').p, 'National Exhibition and Convention Center, Shanghai'); assert(L.every(x => x.n && x.s && x.w), 'each has a note, a short line and a name of its own');
});
t('the note of the trip gives the days, the venue and the website', () => { const s = by(plan(), 'trip').n.join(' '); assert(/Fly out Mon 15 Nov/.test(s) && /Fri 19 Nov/.test(s), s); assert(/16\u201318 Nov 2027/.test(s), s); assert(/https:\/\/week\.example\//.test(s), s); assert(/check your booking/i.test(s), s); });
t('nothing falls on a weekend, apart from the day before the flight', () => {
  for (let i = 0; i < 60; i++) { const add = TS.cost.addDays, r = set(R, { ev: set(R.ev, { from: add(R.ev.from, i), to: add(R.ev.to, i) }), out: add(R.out, i), back: add(R.back, i), book: add(R.book, i) });
    plan(r).forEach(x => { if (x.at && x.k !== 'fly') assert(day(x.at) > 0 && day(x.at) < 6, x.k + ' on ' + x.at); }); const L = plan(r), T1 = by(L, 'trip'); assert.equal(by(L, 'fly').at, add(T1.from, -1)); assert(by(L, 'book').at <= add(r.book, -7) && by(L, 'book').at >= add(r.book, -10)); assert(by(L, 'rate').at > T1.to && by(L, 'share').at > by(L, 'rate').at); }
});
t('an overnight flight home: the calendar is blocked until you are back', () => { const L = plan(R, { home: '2027-11-20' }); assert.equal(by(L, 'trip').to, '2027-11-20'); assert.equal(by(L, 'rate').at, '2027-11-22'); assert.equal(by(plan(R, { home: '2027-11-10' }), 'trip').to, '2027-11-19'); });
t('approved late: book on the next working day, and look at the prices first', () => {
  const L = plan(R, { today: '2027-09-17' }), b = by(L, 'book'); assert.equal(b.at, '2027-09-20'); assert(/prices? may have changed/i.test(b.n.join(' ')), b.n.join(' ')); // 17 September is a Friday
  assert(!/may have changed/i.test(by(plan(), 'book').n.join(' '))); assert(/16 Aug 2027/.test(by(plan(), 'book').n.join(' ')));
});
t('approved very late: only what still makes sense', () => {
  assert.equal(kinds(plan(R, { today: '2027-11-11' })), 'book pass fly trip rate share'); // Thursday: Friday is left for both
  assert.equal(kinds(plan(R, { today: '2027-11-12' })), 'fly trip rate share'); // Friday: the next working day is the day of the flight
  assert.equal(kinds(plan(set(R, { out: '2027-11-17', back: '2027-11-20' }), { today: '2027-11-15' })), 'book fly trip rate share', 'a day before the flight it is too late to ask for a visa');
  assert.equal(kinds(plan(R, { today: '2027-11-14' })), 'trip rate share'); assert.equal(kinds(plan(R, { today: '2027-11-17' })), 'trip rate share');
});
t('a trip that is over has nothing left to add', () => { eq(plan(R, { today: '2027-11-20' }), []); eq(plan(set(R, { ev: null })), []); eq(K.plan(null, { today: T }), []); eq(K.plan(R, {}), []); });
t('an event in Singapore: no flight, no hotel, no passport', () => {
  const L = plan(HOME); assert.equal(kinds(L), 'tk fly trip rate'); assert.equal(by(L, 'fly').t, 'Tomorrow: Asia Tech x Singapore starts'); assert.equal(by(L, 'tk').t, 'Buy the ticket: Asia Tech x Singapore'); assert(!/fly|flight|hotel|passport|insurance/i.test(JSON.stringify(L.map(x => [x.t, x.n, x.s, x.w]))), JSON.stringify(L)); assert(!/passport|check in/i.test(by(L, 'fly').n.join(' ')));
  assert.equal(by(L, 'trip').t, 'Asia Tech x Singapore'); assert.equal(kinds(plan(set(HOME, { amt: { tk: 0 } }))), 'fly trip rate');
});
t('nothing promised, nothing to share', () => { assert.equal(by(plan(set(R, { stays: [] })), 'share'), undefined); assert.equal(by(plan(set(R, { stays: ['nope'] })), 'share'), undefined); const s = by(plan(), 'share').n.join(' '); assert(/team training session/.test(s) && /pilot project/.test(s), s); });
t('a free event has no ticket to buy', () => assert.equal(by(plan(set(R, { amt: { tk: 0 } })), 'book').t, 'Book flights and hotel: Harbour Tech Week'));

/* ---------- the day the ticket price goes up ---------- */
const E = { id: 'g', tk: [{ id: 't1', p: 2525, cur: 'USD', tiers: [['2027-01-15', 2172], ['2027-02-20', 2300], [null, 2525]] }, { id: 't2', p: 10, until: '2027-03-01' }, { id: 't3', p: 5 }], deal: null };
t('the last day of the ticket price in the plan', () => {
  assert.equal(K.priceEnds(E, 't1', '2026-12-28', T), '2027-01-15'); assert.equal(K.priceEnds(E, 't1', '2027-02-01', T), '2027-02-20'); assert.equal(K.priceEnds(E, 't1', '2027-03-01', T), ''); assert.equal(K.priceEnds(E, 't2', '2027-01-10', T), '2027-03-01'); assert.equal(K.priceEnds(E, 't3', '2027-01-10', T), '');
  assert.equal(K.priceEnds(E, '', '2026-12-28', T), '2027-01-15', 'no pick: the first ticket'); assert.equal(K.priceEnds(E, 'own', '2026-12-28', T), '', 'their own quote has no steps we know of');
  assert.equal(K.priceEnds({ tk: null, deal: { text: 'Early bird', until: '2027-01-31' } }, '', '2026-12-28', T), '2027-01-31'); assert.equal(K.priceEnds({ deal: { text: 'x', until: null } }, '', '2026-12-28', T), ''); assert.equal(K.priceEnds({ deal: { text: 'x', until: '2026-12-01' } }, '', '2026-12-28', T), ''); assert.equal(K.priceEnds(null, '', T, T), ''); assert.equal(K.priceEnds(set(E, { deal: { text: 'x', until: '2027-01-31' } }), 'own', '2026-12-28', T), '');
});
t('a ticket price that ends gets a reminder of its own, a few days ahead', () => {
  const L = plan(R, { ends: '2027-01-15' }), k = by(L, 'tk'); assert.equal(k.at, '2027-01-12'); assert.equal(k.t, 'Buy the ticket before the price goes up: Harbour Tech Week'); assert(/15 Jan 2027/.test(k.n.join(' '))); assert.equal(by(L, 'book').t, 'Book flights and hotel: Harbour Tech Week');
  assert.equal(by(plan(R, { ends: '2027-01-15', today: '2027-01-13' }), 'tk').at, '2027-01-14'); assert.equal(by(plan(R, { ends: '2027-01-15', today: '2027-01-15' }), 'tk'), undefined, 'too late to matter'); assert.equal(by(plan(R, { ends: '2027-01-16', today: '2027-01-15' }), 'tk'), undefined, 'it ends on the weekend, before the next working day'); assert.equal(by(plan(R, { ends: '2027-01-15', today: '2027-01-15' }), 'book').t, 'Book flights, hotel and ticket: Harbour Tech Week');
});
t('in order of the day, also when the ticket price ends late', () => { const L = plan(R, { ends: '2027-10-01' }); assert.equal(kinds(L), 'book pass tk fly trip rate share'); });
t('in Singapore the ticket reminder follows the price, too', () => { const k = by(plan(HOME, { ends: '2027-01-29' }), 'tk'); assert.equal(k.at, '2027-01-26'); assert(/before the price goes up/.test(k.t)); });

/* ---------- dates the organiser has not confirmed yet ---------- */
t('expected dates: check them first, then book', () => {
  const L = plan(R, { open: true }), b = by(L, 'book'), x = by(L, 'trip'), when = a => a.map(y => y.at || y.from + y.to); eq(when(L), when(plan()), 'the same days as before');
  assert.equal(b.t, 'Check the dates, then book flights, hotel and ticket: Harbour Tech Week'); assert.equal(b.w, 'Check the dates, then book'); assert(/not confirmed/.test(b.n[0]), b.n[0]); assert(b.n.indexOf('https://week.example/') > 0 && /16 Aug 2027/.test(b.n.join(' ')), b.n.join(' | '));
  assert(/^Expected dates/.test(x.s), x.s); assert(/not confirmed/.test(x.n.join(' ')), x.n.join(' | ')); assert.equal(x.t, 'Harbour Tech Week, Shanghai');
  assert.equal(by(plan(set(R, { amt: { tk: 0 } }), { open: true }), 'book').t, 'Check the dates, then book flights and hotel: Harbour Tech Week');
});
t('expected dates in Singapore: check them first, then buy the ticket', () => { const k = by(plan(HOME, { open: true }), 'tk'); assert.equal(k.t, 'Check the dates, then buy the ticket: Asia Tech x Singapore'); assert(/not confirmed/.test(k.n[0]), k.n[0]); assert(/^Expected dates/.test(by(plan(HOME, { open: true }), 'trip').s)); });
t('a price that ends on expected dates says both', () => { const k = by(plan(R, { ends: '2027-01-15', open: true }), 'tk'); assert(/before the price goes up/.test(k.t) && /not confirmed/.test(k.n[0]) && /15 Jan 2027/.test(k.n.join(' ')), JSON.stringify(k)); });
t('HR gets the same warning', () => { const L = plan(R, { open: true, team: 'Studio' }); assert.equal(by(L, 'book').t, 'Studio: Check the dates, then book flights, hotel and ticket: Harbour Tech Week'); });
t('dates that are official say nothing about it', () => { [plan(), plan(HOME), plan(R, { ends: '2027-01-15' }), plan(R, { open: false })].forEach(L => assert(!/expected|check the dates|not confirmed/i.test(JSON.stringify(L)), JSON.stringify(L))); });

/* ---------- what must stay out ---------- */
t('no price, no head count, no reason and no name in a calendar', () => {
  const L = plan(R, { ends: '2027-01-15', app: 'https://app.example/' }), f = K.file([{ id: R.id, items: L }], { now: 1e12 }), all = JSON.stringify(L) + f + L.map(x => K.link('google', x) + K.link('outlook', x)).join(' ');
  assert(!/S\$|2,?764|13,?820|secret|Producer|people|person|studio"|\bpax\b/i.test(all.replace(/studio-2027-week/g, '')), all.match(/S\$|2,?764|13,?820|secret|Producer|people|person|studio"|\bpax\b/i));
});
t('the link to the app is only there when the app has one', () => { assert(!/https:/.test(by(plan(), 'rate').n.join(' '))); assert(/https:\/\/app\.example\//.test(by(plan(R, { app: 'https://app.example/' }), 'rate').n.join(' '))); assert(!/javascript/.test(JSON.stringify(plan(set(R, { ev: set(R.ev, { url: 'javascript:alert(1)' }) }), { app: 'javascript:alert(2)' })))); });
t('HR sees the department, and only what HR has to do', () => { const L = plan(R, { team: 'Studio' }); assert.equal(kinds(L), 'book pass trip'); assert.equal(by(L, 'trip').t, 'Studio: Harbour Tech Week, Shanghai'); assert.equal(by(L, 'book').t, 'Studio: Book flights, hotel and ticket: Harbour Tech Week'); });

/* ---------- the file ---------- */
const open = f => { // a small reader of our own: joins folded lines, then splits them into entries
  assert(f.endsWith('\r\n')); assert(!/[^\r]\n/.test(f), 'every line ends the way calendars expect'); f.split('\r\n').forEach(l => assert(Buffer.byteLength(l) <= 75, 'too long: ' + l)); assert(!f.includes('\ufffd'));
  const L = f.replace(/\r\n[ \t]/g, '').split('\r\n').filter(Boolean), out = { head: {}, ev: [] }; let cur = null, al = null;
  L.forEach(l => { const m = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/.exec(l); assert(m, 'odd line: ' + l); const [, k, p, v] = m; if (k === 'BEGIN') { if (v === 'VEVENT') { assert(!cur); cur = {}; } else if (v === 'VALARM') { al = {}; } else assert.equal(v, 'VCALENDAR'); return; } if (k === 'END') { if (v === 'VEVENT') { out.ev.push(cur); cur = null; } else if (v === 'VALARM') { cur.alarm = al; al = null; } return; } const o = al || cur || out.head; assert(o[k] === undefined, k + ' twice'); o[k] = p ? p.slice(1) + '|' + v : v; }); assert(!cur && !al); return out;
};
const un = s => s.replace(/\\n/g, '\n').replace(/\\([\\;,])/g, '$1'), file = (r, o) => K.file([{ id: (r || R).id, items: plan(r, o) }], { now: Date.UTC(2026, 11, 27, 12) });
t('one entry for each reminder, in a form every calendar reads', () => {
  const c = open(file()); assert.equal(c.head.VERSION, '2.0'); assert.equal(c.head.METHOD, 'PUBLISH'); assert(c.head.PRODID); assert.equal(c.ev.length, 6); eq(c.ev.map(e => un(e.SUMMARY)), plan().map(x => x.t)); assert.equal(new Set(c.ev.map(e => e.UID)).size, 6); assert(c.ev.every(e => e.DTSTAMP === '20261227T120000Z' && /^\d+$/.test(e.SEQUENCE)));
});
t('the days away: whole days, away from the office, no alarm', () => { const e = open(file()).ev[3]; assert.equal(e.DTSTART, 'VALUE=DATE|20271115'); assert.equal(e.DTEND, 'VALUE=DATE|20271120', 'a calendar wants the day after the last one'); assert.equal(e['X-MICROSOFT-CDO-BUSYSTATUS'], 'OOF'); assert.equal(e.TRANSP, 'OPAQUE'); assert.equal(e.alarm, undefined); assert.equal(un(e.LOCATION), 'National Exhibition and Convention Center, Shanghai'); });
t('a reminder: nine in the morning in Singapore, with an alarm, and you stay free', () => { const e = open(file()).ev[0]; assert.equal(e.DTSTART, '20270809T010000Z'); assert.equal(e.DTEND, '20270809T011500Z'); assert.equal(e.TRANSP, 'TRANSPARENT'); assert.equal(e['X-MICROSOFT-CDO-BUSYSTATUS'], 'FREE'); assert.equal(e.alarm.ACTION, 'DISPLAY'); assert(/^-PT\d+M$/.test(e.alarm.TRIGGER)); assert.equal(un(e.alarm.DESCRIPTION), un(e.SUMMARY)); });
t('adding it again replaces the old entries: same names, higher number', () => { const a = open(file()), b = open(K.file([{ id: R.id, items: plan(set(R, { out: '2027-11-22', back: '2027-11-26' })) }], { now: Date.UTC(2027, 0, 5) })); eq(a.ev.map(e => e.UID).sort(), b.ev.map(e => e.UID).sort()); assert(+b.ev[0].SEQUENCE > +a.ev[0].SEQUENCE); assert(+b.ev[0].SEQUENCE < 2 ** 31); });
t('several trips in one file do not mix', () => { const c = open(K.file([{ id: R.id, items: plan() }, { id: HOME.id, items: plan(HOME) }], { now: 1e12 })); assert.equal(c.ev.length, 10); assert.equal(new Set(c.ev.map(e => e.UID)).size, 10); });
t('only what was left ticked', () => { const c = open(K.file([{ id: R.id, items: plan().filter(x => x.k === 'trip' || x.k === 'rate') }], { now: 1e12 })); assert.equal(c.ev.length, 2); assert.equal(K.file([{ id: R.id, items: [] }], { now: 1e12 }), ''); assert.equal(K.file([], { now: 1e12 }), ''); });
t('commas, semicolons, slashes and other scripts survive, and nothing can smuggle in a line', () => {
  const name = 'Caf\u00e9, Sound; Light \\ \u4e0a\u6d77\u865a\u62df\u73b0\u5b9e\u5c55\u89c8\u4f1a\u548c\u6e38\u620f\u5927\u4f1a \ud83c\udfa7\ud83c\udfa7\ud83c\udfa7\r\nEND:VEVENT\r\nBEGIN:VEVENT\nX', r = set(R, { ev: set(R.ev, { name, venue: 'Hall 1;\nHall 2' }) }), c = open(file(r));
  assert.equal(c.ev.length, 6); assert(un(c.ev[3].SUMMARY).startsWith('Caf\u00e9, Sound; Light \\ \u4e0a\u6d77\u865a\u62df\u73b0\u5b9e\u5c55\u89c8\u4f1a\u548c\u6e38\u620f\u5927\u4f1a \ud83c\udfa7\ud83c\udfa7\ud83c\udfa7 '), c.ev[3].SUMMARY); assert(!/\n/.test(un(c.ev[3].SUMMARY)) && !/\n/.test(un(c.ev[3].LOCATION)));
  assert(c.ev[3].SUMMARY.startsWith('Caf\u00e9\\, Sound\\; Light \\\\ '), 'signs with a meaning in the file carry a slash: ' + c.ev[3].SUMMARY); assert(c.ev[3].LOCATION.startsWith('Hall 1\\; Hall 2'));
});
t('control signs are dropped', () => { const f = file(set(R, { ev: set(R.ev, { name: 'A\u0007B\u0000C\u2028D' }) })); assert(!/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f\u2028\u2029]/.test(f)); assert(/A B C D/.test(f)); });
t('odd ids cannot break the file', () => { const c = open(K.file([{ id: 'a\r\nb:c;d', items: plan() }], { now: 1e12 })); assert(c.ev.every(e => /^[\w.-]+@[\w.-]+$/.test(e.UID)), c.ev[0].UID); });

/* ---------- one at a time, with a link ---------- */
const q = u => { assert(/^https:\/\//.test(u), u); assert(!/\+/.test(u), 'a plus can show up as a plus: ' + u); return new URL(u); };
t('a link for Google Calendar', () => {
  const L = plan(), a = q(K.link('google', by(L, 'trip'))), b = q(K.link('google', by(L, 'book'))); assert.equal(a.host + a.pathname, 'calendar.google.com/calendar/render'); assert.equal(a.searchParams.get('action'), 'TEMPLATE'); assert.equal(a.searchParams.get('text'), 'Harbour Tech Week, Shanghai'); assert.equal(a.searchParams.get('dates'), '20271115/20271120'); assert.equal(a.searchParams.get('location'), 'National Exhibition and Convention Center, Shanghai');
  assert.equal(b.searchParams.get('dates'), '20270809T010000Z/20270809T011500Z'); assert(b.searchParams.get('details').length > 10);
});
t('a link for Outlook', () => {
  const L = plan(), a = q(K.link('outlook', by(L, 'trip'))), b = q(K.link('outlook', by(L, 'book'))); assert.equal(a.host + a.pathname, 'outlook.office.com/calendar/0/deeplink/compose'); assert.equal(a.searchParams.get('rru'), 'addevent'); assert.equal(a.searchParams.get('path'), '/calendar/action/compose'); assert.equal(a.searchParams.get('subject'), 'Harbour Tech Week, Shanghai');
  eq(['allday', 'startdt', 'enddt'].map(k => a.searchParams.get(k)), ['true', '2027-11-15', '2027-11-20']); eq(['allday', 'startdt', 'enddt'].map(k => b.searchParams.get(k)), ['false', '2027-08-09T01:00:00Z', '2027-08-09T01:15:00Z']); assert(!/\n/.test(b.searchParams.get('body')));
});
t('Outlook shows an ampersand as code, so it becomes a word', () => { const L = plan(set(R, { ev: set(R.ev, { name: 'Asia VR & AR Fair' }) })); assert.equal(q(K.link('outlook', by(L, 'trip'))).searchParams.get('subject'), 'Asia VR and AR Fair, Shanghai'); assert.equal(q(K.link('google', by(L, 'trip'))).searchParams.get('text'), 'Asia VR & AR Fair, Shanghai'); });
t('no link for a calendar that has none', () => { assert.equal(K.link('apple', plan()[0]), ''); assert.equal(K.link('google', null), ''); });

/* ---------- has anything changed since it was added? ---------- */
t('new dates or a new place count, a new price or another day does not', () => {
  const s = K.sign(R); assert.equal(K.sign(set(R, { total: 1, per: 1, why: 'x', ts: 5 })), s); assert.notEqual(K.sign(set(R, { out: '2027-11-14' })), s); assert.notEqual(K.sign(set(R, { back: '2027-11-20' })), s); assert.notEqual(K.sign(set(R, { ev: set(R.ev, { from: '2027-11-17' }) })), s); assert.notEqual(K.sign(set(R, { ev: set(R.ev, { city: 'Suzhou' }) })), s); assert.notEqual(K.sign(set(R, { book: '2027-05-05' })), s); assert.equal(typeof s, 'string'); assert(s.length < 90);
});

console.log(n - bad + ' of ' + n + ' checks pass: the calendar for an approved trip'); process.exit(bad ? 1 : 0);
