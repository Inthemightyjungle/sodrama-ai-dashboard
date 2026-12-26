// spotting new and changed events without any AI: node tests/scan.test.js
const assert = require('assert'); global.window = undefined;
const D = require('../js/data.js'); require('../js/events.js'); require('../js/options.js'); const C = require('../js/cost.js'), N = require('../js/scan.js');
let n = 0, bad = 0; const ok = (what, got, want) => { n++; try { assert.deepStrictEqual(JSON.parse(JSON.stringify(got === undefined ? null : got)), want); } catch (e) { bad++; console.log('FAIL', what, '\n     got', JSON.stringify(got), '\n    want', JSON.stringify(want)); } };
const R = (t, title) => N.ranges(t, title).filter(r => !r.one).map(r => (r.a || '?') + ' ' + (r.b || '?'));

/* ---------- reading dates, however a website writes them ---------- */
const one = '2027-05-25 2027-05-28';
[['May 25-28, 2027', one], ['May 25\u201328, 2027', one], ['May 25 - 28, 2027', one], ['MAY 25 to 28, 2027', one], ['From May 25th to 28th, 2027', one], ['25-28 May 2027', one], ['25 \u2013 28 May, 2027', one], ['From 25th to 28th May 2027', one],
  ['from 25 to 28 May 2027', one], ['25-28 May 27 in Paris', one], ['**25-28 May 2027**', one], ['Tuesday 25 - Friday 28 May 2027', one], ['Tuesday, May 25 - Friday, May 28, 2027', one], ['May 25 (Tue) to 28 (Fri/Holiday), 2027', one], ['May 25 to May 28, 2027', one], ['May 25, 2027 - May 28, 2027', one], ['25 May 2027 to 28 May 2027', one],
  ['25.\u201328. Mai 2027', one], ['du 25 au 28 mai 2027', one], ['25 al 28 de mayo de 2027', one], ['25 \u2013 28.5.2027 Berlin', one], ['25.05.2027 - 28.05.2027', one], ['25.05. - 28.05.2027', one], ['5/25(Tue) - 28(Fri), 2027', one], ['5/25 - 5/28, 2027', one],
  ['2027.05.25(Tue) ~ 2027.05.28(Fri)', one], ['2027.05.25-05.28', one], ['2027-05-25 to 2027-05-28', one], ['2027/05/25-28', one],
  ['2027\u5e745\u670825\u65e5\uff08\u706b\uff09\u301c28\u65e5\uff08\u91d1\uff09', one], ['2027\u5e745\u670825\u65e5\uff5e28\u65e5', one], ['2027\u5e745\u670825-28\u65e5', one], ['2027\u5e7405\u670825\u65e5--28\u65e5', one], ['2027\u5e745\u670825\u65e5\u81f35\u670828\u65e5', one], ['2027\ub144 5\uc6d4 25\uc77c(\ud654)~28\uc77c(\uae08)', one]
].forEach(x => ok('reads "' + x[0] + '"', R(x[0]), [x[1]]));
[['30 November - 2 December 2027', '2027-11-30 2027-12-02'], ['Nov 30 - Dec 02, 2027', '2027-11-30 2027-12-02'], ['31 August through 2 September 2027', '2027-08-31 2027-09-02'], ['30 December 2027 - 2 January 2028', '2027-12-30 2028-01-02'], ['December 30 to January 2, 2028', '2027-12-30 2028-01-02'],
  ['2027.07.28-08.02', '2027-07-28 2027-08-02'], ['2027\u5e747\u670828\u65e5\u81f38\u67082\u65e5', '2027-07-28 2027-08-02'], ['September 22 & 23, 2027', '2027-09-22 2027-09-23'], ['22 and 23 September 2027', '2027-09-22 2027-09-23'], ['Sept. 8-9, 2027', '2027-09-08 2027-09-09']
].forEach(x => ok('reads "' + x[0] + '"', R(x[0]), [x[1]]));
/* the year often stands somewhere else */
ok('year from the title', R('25-28 May | Las Vegas', 'Big Show 2027'), [one]);
ok('year just before', R('Our theme for 2027 is light. From May 25 to 28, makers meet.'), [one]);
ok('year just after', R('# May 25-28 in Las Vegas. Get ready for Big Show 2027!'), [one]);
ok('the nearest year counts', R('Big Show 2026 was held from 26 to 28 August. Big Show 2027 follows.'), ['2026-08-26 2026-08-28']);
ok('two shows in one year', R('Join us in 2027. London: May 26-27. Singapore: Sept 8-9'), ['2027-05-26 2027-05-27', '2027-09-08 2027-09-09']);
ok('no year anywhere', R('June 14 - 17 | Long Beach'), ['? ?']);
ok('but day and month are kept', N.ranges('June 14 - 17 | Long Beach').map(r => r.m), ['06-14 06-17']);
ok('the year of a news item does not count for the show', R('Show 2027 opens 25-28 May at the pier. News: June 24, 2026'), [one]);
/* what is not a date */
['Halls 1-3 and 5', 'Room 25-28', '9:30-17:00', '$200-400', 'Call +65 6123 4567', '1.1-2.1 hall', 'May I help you 24-7', 'mayor 12-14', '45-48 May 2027', 'https://x.com/2024/07/25-28-may-2027.jpg', '[photo](https://x.com/2027/05/25-28.png)', '10 of 25-28'].forEach(t => ok('no date in "' + t + '"', R(t), []));
ok('a single day', N.ranges('Opening on 25 May 2027').map(r => [r.a, r.b, r.one]), [['2027-05-25', '2027-05-25', 1]]);
ok('single days in many forms', N.ranges('May 25, 2027. 2027\u5e745\u670826\u65e5. 2027.05.27').map(r => r.a), ['2027-05-25', '2027-05-26', '2027-05-27']);
ok('a deadline is marked', N.ranges('Call for papers: 1 May - 7 May 2027. Show: 25-28 May 2027').map(r => !!r.no), [true, false]);
ok('so is one in Japanese or Chinese', N.ranges('\u516c\u52df\u671f\u9593 2027\u5e745\u67081\u65e5\u301c5\u65e5 / \u5e03\u5c55\u65f6\u95f4\uff1a2027\u5e745\u670823\u65e5--24\u65e5 / \u53c2\u89c2\u65f6\u95f4\uff1a2027\u5e745\u670825\u65e5--28\u65e5').map(r => !!r.no), [true, true, false]);
ok('bad input is no date', [N.ranges(null), N.ranges(''), N.ranges(12)], [[], [], []]);

/* ---------- is it still the same? ---------- */
const E = { id: 'big', name: 'Big Show', city: 'Tokyo', country: 'Japan', venue: 'Tokyo Big Sight', from: '2027-05-25', to: '2027-05-28', st: 'ok', cat: 'ai', topics: ['genai'], url: 'https://big.show/', tk: [{ id: 't1', label: 'Full pass', p: 799, cur: 'USD', lo: 599, hi: 799 }] };
const S = (o, title, text) => { const r = N.look(Object.assign({}, E, o), { title, text }); return r.s + (r.why ? ':' + r.why.join('') : ''); };
ok('same dates', S({}, 'Big Show 2027', 'Tokyo, 25-28 May 2027'), 'same');
ok('same dates without a year', S({}, 'Big Show', '25-28 May, Tokyo'), 'same');
ok('main days only', S({ from: '2027-05-24', a: '2027-05-25' }, 'Big Show', '25-28 May 2027'), 'same');
ok('expected dates that are now official', S({ st: 'exp' }, 'Big Show 2027', 'Tokyo, 25-28 May 2027'), 'sure');
ok('not official without a year', S({ st: 'exp' }, 'Big Show', '25-28 May, Tokyo'), 'same');
ok('new dates', S({}, 'Big Show 2027', 'Tokyo, 8-11 June 2027'), 'ask:d');
ok('one day longer', S({}, 'Big Show 2027', 'Tokyo, 25-29 May 2027'), 'ask:d');
ok('another month of the same financial year', S({ from: '2028-02-01', to: '2028-02-04' }, 'Big Show', 'Join us 20-23 November 2027'), 'ask:d');
ok('only last year\u2019s dates', S({}, 'Big Show 2026', 'Tokyo, 26-29 May 2026'), 'none');
ok('no dates at all', S({}, 'Big Show', 'Welcome'), 'none');
ok('an empty page', S({}, '', ''), '?');
ok('a deadline is not a new date', S({}, 'Big Show 2027', 'Call for speakers open 1 April - 7 April 2027'), 'none');
ok('a month-long programme is not the show', S({}, 'Big Show 2027', 'Exhibition 1 May - 30 June 2027'), 'none');
ok('cancelled', S({}, 'Big Show 2027', 'Big Show 25-28 May 2027 has been cancelled'), 'ask:x');
ok('put off', S({}, 'Big Show 2027', 'Big Show, 25-28 May 2027, is postponed to a later date'), 'ask:x');
ok('a cancellation policy is not a cancellation', S({}, 'Big Show 2027', '25-28 May 2027. Read our cancellation policy. Cancelled registrations are not refunded'), 'same');
ok('moved to another city', S({}, 'Big Show 2027', 'Big Show moves to Osaka! 25-28 May 2027, INTEX Osaka'), 'ask:c');
ok('two cities on one page', S({}, 'Big Show 2027', 'Tokyo, 25-28 May 2027. See also our Osaka show'), 'same');
ok('its city in Japanese', S({}, 'Big Show 2027', '\u6771\u4eac\u30d3\u30c3\u30b0\u30b5\u30a4\u30c8 2027\u5e745\u670825\u65e5\u301c28\u65e5'), 'same');
ok('same price', S({}, 'Big Show 2027', '25-28 May 2027. Full pass US$799'), 'same');
ok('new price', S({}, 'Big Show 2027', '25-28 May 2027. Full pass $899, early bird $699'), 'ask:p');
ok('a discount is not a price', S({}, 'Big Show 2027', '25-28 May 2027. Early bird rate: $200+ off a pass'), 'same');
ok('money that is not a ticket', S({}, 'Big Show 2027', '25-28 May 2027. Deals worth $5,000,000 were signed'), 'same');
ok('a price that was a stand-in is out now', S({ tk: [{ id: 't1', label: 'Pass', p: 500, cur: 'USD', b: 'none' }] }, 'Big Show 2027', '25-28 May 2027. Conference pass: USD 1,250'), 'ask:p');
ok('several reasons', S({}, 'Big Show 2027', 'Osaka, 8-11 June 2027. Full pass $899'), 'ask:dcp');
/* the same difference is only read once */
const a = N.look(E, { title: 'Big Show 2027', text: 'Tokyo, 8-11 June 2027' }), b = N.look(E, { title: 'Big Show 2027', text: 'Hello! Tokyo, 8-11 June 2027. New: our app' }), c2 = N.look(E, { title: 'Big Show 2027', text: 'Tokyo, 9-12 June 2027' });
ok('the same difference has the same mark', a.h === b.h, true); ok('another difference has another', a.h === c2.h, false); ok('nothing different, no mark', N.look(E, { title: 'Big Show 2027', text: '25-28 May 2027' }).h, null);
ok('what the AI gets to read is short', a.x.length < 700 && /8-11 June 2027/.test(a.x), true);
ok('and holds only the part that matters', N.look(E, { title: 'Big Show 2027', text: 'word '.repeat(900) + 'Tokyo, 8-11 June 2027 ' + 'word '.repeat(900) }).x.length < 900, true);
ok('links are left out', /http/.test(N.look(E, { title: 'Big Show 2027', text: '[Tokyo, 8-11 June 2027](https://big.show/a?b=c)' }).x), false);

/* ---------- clear without any AI ---------- */
const clear = (o, ...pages) => (N.judge(Object.assign({}, E, o), pages) || {}).clear || null;
ok('one new date, year and name on the page: clear', clear({}, { url: 'https://big.show', title: 'Big Show 2027', text: 'Tokyo, 8-11 June 2027' }), ['2027-06-08', '2027-06-11']);
ok('two different dates: not clear', clear({}, { url: 'https://big.show', title: 'Big Show 2027', text: 'Tokyo, 8-11 June 2027. Also 1-4 July 2027' }), null);
ok('a page about something else: not clear', clear({}, { url: 'https://fairs.com', title: 'All our shows', text: 'Small Show Tokyo, 8-11 June 2027' }), null);
ok('no year next to it: not clear', clear({}, { url: 'https://big.show', title: 'Big Show', text: 'Coming in 2027. Tokyo, 8-11 June' }), null);
ok('price is different as well: not clear', clear({}, { url: 'https://big.show', title: 'Big Show 2027', text: 'Tokyo, 8-11 June 2027. Full pass $899' }), null);
ok('two websites agree: clear', clear({ name: 'MIPCOM Cannes', city: 'Cannes', country: 'France', venue: 'Palais des Festivals' }, { url: 'https://a.com/x', title: 'October fairs', text: 'MIPCOM Cannes, 18-21 October 2027' }, { url: 'https://b.com/y', title: 'News', text: 'MIPCOM CANNES to return 18-21 October 2027' }), ['2027-10-18', '2027-10-21']);
ok('one website twice is not two', clear({ name: 'MIPCOM Cannes', city: 'Cannes', country: 'France', venue: 'Palais des Festivals' }, { url: 'https://a.com/x', title: 'October fairs', text: 'MIPCOM Cannes, 18-21 October 2027' }, { url: 'https://www.a.com/y', title: 'News', text: 'MIPCOM CANNES to return 18-21 October 2027' }), null);
ok('one page with our date settles it', N.judge(E, [{ url: 'https://a.com', title: 'Big Show 2027', text: '1-4 June 2027' }, { url: 'https://b.com', title: 'Big Show 2027', text: '25-28 May 2027, Tokyo' }]).s, 'same');
ok('pages that do not name the event are left out', N.judge(E, [{ url: 'https://a.com', title: 'Other Show 2027', text: '1-4 June 2027' }], { found: 1 }).s, 'none');
ok('a short name must stand on its own', [N.mentions({ name: 'IBC' }, { title: 'IBC2027 Amsterdam', text: '' }), N.mentions({ name: 'IBC' }, { title: 'The AIBC summit', text: '' }), N.mentions({ name: 'IBC' }, { title: 'ibcd', text: '' })], [true, false, false]);

ok('a name with ordinary words in it', [N.mentions({ name: 'Develop:Brighton' }, { title: 'How we develop XR', text: 'A day in Brighton' }), N.mentions({ name: 'Develop:Brighton' }, { title: 'Develop:Brighton 2027', text: '' }), N.mentions({ name: 'Prolight + Sound Bangkok' }, { title: 'Prolight + Sound Guangzhou', text: '' }), N.mentions({ name: 'All That Matters + Music Matters Live' }, { title: 'x', text: 'that is all that matters to us' }), N.mentions({ name: 'All That Matters + Music Matters Live' }, { title: 'All That Matters 2027', text: '' })], [false, true, false, false, true]);
ok('other ways to write a name', [N.mentions({ name: 'MIPCOM Cannes' }, { title: 'MIPCOM (Cannes) | Tourism', text: '' }), N.mentions({ name: 'FMX 2027 \u2013 Film & Media Exchange' }, { title: 'Home - FMX', text: '' }), N.mentions({ id: 'gdc', name: 'Game Developers Conference' }, { title: 'GDC Festival of Gaming', text: '' }), N.mentions({ name: 'Taiwan Creative Content Fest (TCCF)' }, { title: 'TCCF 2027', text: '' })], [true, true, true, true]);
ok('in a list of shows, only the date next to the name counts', (v => [v.s, v.r])(N.judge(Object.assign({}, E, { name: 'Big Show' }), [{ url: 'https://l.com', title: 'Top shows of 2027', text: 'Small Show, 3-5 June 2027, Seoul. ' + 'More about it here. '.repeat(14) + 'Big Show, 8-11 June 2027, Tokyo. ' + 'More about it here. '.repeat(14) + 'Odd Show, 1-4 July 2027, Taipei' }], { found: 1 })), ['ask', [['2027-06-08', '2027-06-11']]]);
ok('the date next to the name, even when it is another year\u2019s', N.judge(Object.assign({}, E, { name: 'Big Show' }), [{ url: 'https://l.com', title: 'Top shows', text: 'Big Show | 26-29 May 2026 | Tokyo / Small Show | 3-5 June 2027 | Seoul' }], { found: 1 }).s, 'none');
ok('dates of another show by the same people are not ours', N.judge(E, [{ url: 'https://big.show/all', title: 'All events', text: 'Big Show Osaka runs 8-11 June 2027' }], { known: [{ id: 'osaka', name: 'Big Show Osaka', from: '2027-06-08', to: '2027-06-11', url: 'https://www.big.show/osaka' }] }).s, 'none');
ok('but dates of a stranger may be', N.judge(E, [{ url: 'https://big.show/all', title: 'All events', text: 'Tokyo, 8-11 June 2027' }], { known: [{ id: 'x', name: 'X', from: '2027-06-08', to: '2027-06-11', url: 'https://x.com' }] }).s, 'ask');
ok('a directory is not official', [N.judge(E, [{ url: 'https://www.jufair.com/1', title: 'Big Show 2027', text: 'Tokyo, 8-11 June 2027' }]).told, N.judge(E, [{ url: 'https://big.show', title: 'Big Show 2027', text: 'Tokyo, 8-11 June 2027' }]).told, N.judge(Object.assign({}, E, { st: 'exp' }), [{ url: 'https://www.jufair.com/1', title: 'Big Show 2027', text: 'Tokyo, 25-28 May 2027' }]).s], [0, 1, 'same']);

/* ---------- one show, one place on the list ---------- */
const nab = { id: 'nab', name: 'NAB Show', city: 'Las Vegas', from: '2027-04-03', to: '2027-04-07', a: '2027-04-04', d: 4, st: 'ok', cat: 'broadcast', topics: ['film'], line: 'Ours', url: 'https://nab.com' };
const f = (id, name, city, from, to, o) => Object.assign({ id, name, city, from, to, d: 3, st: 'ok', cat: 'ai', topics: ['genai'], live: true, line: 'Found', url: 'https://f.com' }, o);
const year = (pool, fy) => N.year(pool, fy, '2026-12-27').map(e => [e.id, e.from, e.to, e.st]);
ok('a show that a search found again is not listed twice', year(N.pool([nab], [f('f-nab-show-2026', 'NAB Show', 'Las Vegas', '2026-04-18', '2026-04-22')]), 2027), [['nab', '2027-04-03', '2027-04-07', 'ok']]);
ok('the same name in another city is another show', year(N.pool([nab], [f('f-nab-show-ny', 'NAB Show', 'New York', '2027-10-20', '2027-10-21')]), 2027).length, 2);
ok('a longer name in the same city is the same show', N.sameShow({ name: 'Cannes Lions', city: 'Cannes' }, { name: 'Cannes Lions International Festival of Creativity 2027', city: 'Cannes' }), true);
ok('SIGGRAPH and SIGGRAPH Asia are two shows', N.sameShow({ name: 'SIGGRAPH', city: 'Anaheim' }, { name: 'SIGGRAPH Asia', city: 'Tokyo' }), false);
ok('SXSW and SXSW London are two shows', N.sameShow({ name: 'SXSW', city: 'Austin' }, { name: 'SXSW London', city: 'London' }), false);
const siga = { id: 'siga', name: 'SIGGRAPH Asia', city: 'Tokyo', venue: 'Tokyo International Forum', v: 'tif', from: '2027-11-30', to: '2027-12-03', d: 4, st: 'ok', cat: 'xr', topics: ['rt3d'], line: 'Ours', url: 'https://s.org' };
const kl = N.year(N.pool([siga], [f('f-siggraph-asia-2026', 'SIGGRAPH Asia', 'Kuala Lumpur', '2027-02-01', '2027-02-04', { venue: 'KLCC' })]), 2026, '2026-12-27')[0];
ok('a year we only guessed takes the dates and place a search found', [kl.id, kl.city, kl.venue, kl.v || null, kl.from, kl.st, kl.line], ['siga', 'Kuala Lumpur', 'KLCC', null, '2027-02-01', 'ok', 'Ours']);
ok('a found show comes back every year, once', year(N.pool([], [f('f-x-2026', 'X Expo', 'Seoul', '2027-02-01', '2027-02-03'), f('f-x-2027', 'X Expo', 'Seoul', '2027-06-01', '2027-06-03')]), 2027), [['f-x-2027', '2027-06-01', '2027-06-03', 'ok']]);
ok('old links still lead to the show', N.canon(N.pool([nab], [f('f-nab-show-2026', 'NAB Show', 'Las Vegas', '2026-04-18', '2026-04-22')]), 'f-nab-show-2026'), 'nab');
ok('and any other id is its own', N.canon(N.pool([nab], []), 'zzz'), 'zzz');

/* ---------- a change is laid over the event, for one year ---------- */
const fx = { fix: 1, id: 'nab', fy: 2027, at: '2026-12-27', set: { from: '2027-04-10', to: '2027-04-14' }, was: { from: '2027-04-03', to: '2027-04-07' } };
const g = N.year(N.pool([nab], [], [fx]), 2027, '2026-12-27')[0];
ok('new dates', [g.id, g.from, g.to, g.a || null, g.chg.was.from, g.line], ['nab', '2027-04-10', '2027-04-14', null, '2027-04-03', 'Ours']);
const next = N.year(N.pool([nab], [], [fx]), 2028, '2026-12-27')[0]; ok('the year after follows the new dates, as expected ones', [next.from, next.st, next.chg || null], ['2028-04-08', 'exp', null]);
ok('a change for next year leaves this year alone', N.year(N.pool([nab], [], [Object.assign({}, fx, { fy: 2028, set: { from: '2028-04-15', to: '2028-04-19', st: 'ok' } })]), 2027, '2026-12-27')[0].from, '2027-04-03');
ok('and counts for next year', year(N.pool([nab], [], [Object.assign({}, fx, { fy: 2028, set: { from: '2028-04-15', to: '2028-04-19', st: 'ok' } })]), 2028), [['nab', '2028-04-15', '2028-04-19', 'ok']]);
ok('only official now', (e => [e.st, e.from, e.chg.was.st])(N.year(N.pool([Object.assign({}, nab, { st: 'exp' })], [], [{ fix: 1, id: 'nab', fy: 2027, at: '2026-12-27', set: { st: 'ok' }, was: { st: 'exp' } }]), 2027, '2026-12-27')[0]), ['ok', '2027-04-03', 'exp']);
ok('a cancelled show is not offered', year(N.pool([nab], [], [{ fix: 1, id: 'nab', fy: 2027, at: '2026-12-27', set: { off: 1 }, was: {} }]), 2027), []);
ok('but can still be opened', N.year(N.pool([nab], [], [{ fix: 1, id: 'nab', fy: 2027, at: '2026-12-27', set: { off: 1 }, was: {} }]), 2027, '2026-12-27', true)[0].off, 1);
ok('a broken change is ignored', year(N.pool([nab], [], [{ fix: 1, id: 'nab', fy: 2027, set: { from: 'x', to: 3 } }, { fix: 1, id: 'nab' }, null, { fix: 1, id: 'nab', fy: 2027, set: { from: '2027-04-10', to: '2027-04-01' } }]), 2027), [['nab', '2027-04-03', '2027-04-07', 'ok']]);
ok('a venue that changed loses its old map', (e => [e.venue, e.v || null])(N.year(N.pool([siga], [], [{ fix: 1, id: 'siga', fy: 2027, at: 'x', set: { venue: 'Tokyo Big Sight' }, was: {} }]), 2027, '2026-12-27')[0]), ['Tokyo Big Sight', null]);

/* ---------- what is due for a look ---------- */
const H = 36e5, T = 1798300000000, L = [{ id: 'a', st: 'ok', url: 'https://a.com' }, { id: 'b', st: 'exp', url: 'https://b.com' }, { id: 'c', st: 'ok', url: 'https://c.com' }, { id: 'd', st: 'exp', url: 'https://www.google.com/search?q=d' }, { id: 'e', st: 'exp', url: '' }, { id: 'f', st: 'exp', url: 'https://f.com' }];
ok('never looked at: all with a page, expected dates first', N.due(L, {}, T).map(e => e.id), ['b', 'f', 'a', 'c']);
ok('confirmed ones rest for six days, the others for a day', N.due(L, { a: [T - 2 * 24 * H, 'same'], b: [T - 2 * 24 * H, 'none'], c: [T - 7 * 24 * H, 'same'], f: [T - 3 * H, 'none'] }, T).map(e => e.id), ['b', 'c']);
ok('a page that could not be read is tried again the next day', N.due(L, { a: [T - 25 * H, '?'], b: [T, 'none'], c: [T, 'same'], f: [T, 'none'] }, T).map(e => e.id), ['a']);
ok('without a page of its own, or with nothing on it: look around, not more than every ten days', N.around(L, { b: [T - H, 'none'], f: [T - H, 'none', '', T - 2 * 24 * H], a: [T - H, 'same'], e: [0, 'none', '', T - 11 * 24 * H] }, T).map(e => e.id), ['b', 'd', 'e']);
ok('confirmed events are left alone there', N.around([{ id: 'a', st: 'ok', url: 'https://a.com' }], { a: [T, 'none'] }, T), []);

/* ---------- topics: searched once for everyone ---------- */
const old = { '2027-agents.genai.xr': { at: T - 2 * 24 * H, n: 5 }, 'team-2027': { at: T, n: 1 }, '2027-film': { at: T - 40 * 24 * H, n: 0 }, 'look-2027': { at: T, by: {} }, '2027-nonsense': { at: T } };
ok('when each topic was last searched', N.topics(old, 2027), { agents: T - 2 * 24 * H, genai: T - 2 * 24 * H, xr: T - 2 * 24 * H, film: T - 40 * 24 * H });
ok('another year is another matter', N.topics(old, 2026), {});
ok('topics nobody has searched yet', N.fresh(['genai', 'xr', 'film', 'games'], old, 2027, T, 1e9), ['games']);
ok('topics due for another search', N.fresh(['genai', 'xr', 'film', 'games'], old, 2027, T, 7), ['games', 'film']);

/* ---------- which finds are really new ---------- */
const known = [Object.assign({}, nab), { id: 'vr', name: 'VRAR EXPO CHINA', city: 'Shanghai', from: '2027-05-20', to: '2027-05-21', st: 'ok', url: 'https://vrarexpo.cn/en/' }];
const page = (url, title, text) => ({ url, title, text }), K = (res, seen) => N.finds(res, known, seen || {}, 2027, '2026-12-27');
let r = K([page('https://xrm2027.com/', '12th International XR Conference 2027', 'June 22-25, 2027, Seoul'), page('https://vrarexpo.cn/en', 'VRAR EXPO CHINA', '20-21 MAY 2027'), page('https://news.cn/1', 'All about VRAR EXPO CHINA', 'It runs 20-21 May 2027'), page('https://blog.com/top', 'Top events', 'Some words without any date'), page('https://old.com', 'Old Expo', '1-3 June 2026'), page('https://later.com', 'Later Expo', '1-3 June 2029')]);
ok('only a page with a new event and a date in this year', r.L.map(x => x.url), ['https://xrm2027.com/']);
ok('every page is remembered', Object.keys(r.seen).length, 6);
ok('so it is not read a second time', K([page('https://www.xrm2027.com', '12th International XR Conference 2027', 'June 22-25, 2027, Seoul')], r.seen).L.length, 0);
ok('unless its dates change', K([page('https://xrm2027.com/', '12th International XR Conference 2027', 'June 29-July 2, 2027, Seoul')], r.seen).L.length, 1);
ok('two pages about one event count once', K([page('https://iaiti.org/c', '12th International XR Conference', 'June 22-25, 2027 Seoul'), page('https://xrm2027.com', 'International XR Conference 2027', '22-25 June 2027')]).L.length, 1);
ok('a find about an event we have is news about that event', (x => [x.L.length, x.about.map(p => [p[0], p[1].url])])(K([page('https://f.com/v', 'VRAR EXPO CHINA moves', 'VRAR EXPO CHINA now runs 27-28 May 2027')])), [0, [['vr', 'https://f.com/v']]]);
ok('an event that is over is not new', N.finds([page('https://o.com', 'O Expo', '1-3 December 2026')], [], {}, 2026, '2026-12-27').L.length, 0);
ok('directories that list everything are left out', K([page('https://10times.com/x', 'X Expo 2027', '1-3 June 2027'), page('https://allconferencealert.net/y', 'Y 2027', '1-3 June 2027')]).L.length, 0);
ok('never more than ten at once', K(Array.from({ length: 30 }, (x, i) => page('https://s' + i + '.com', 'Fair number ' + 'abcdefghijklmnopqrstuvwxyzABCD'[i].repeat(5), (i % 28 + 1) + ' June 2027 - ' + (i % 28 + 2) + ' June 2027'))).L.length, 10);

/* ---------- what an answer may change ---------- */
const P1 = [{ url: 'https://big.show', title: 'Big Show 2027', text: 'Big Show, 8-11 June 2027, INTEX Osaka. Full pass $899, student pass $99' }], F1 = x => { const q = N.fix(E, x, P1); return q && [q.set, q.was]; };
ok('new dates that stand on the page', F1({ from: '2027-06-08', to: '2027-06-11', confirmed: true }), [{ from: '2027-06-08', to: '2027-06-11', d: 4 }, { from: '2027-05-25', to: '2027-05-28' }]);
ok('dates that do not stand there are refused', F1({ from: '2027-07-08', to: '2027-07-11' }), null);
ok('so is another financial year', N.fix(E, { from: '2029-06-08', to: '2029-06-11' }, [{ title: 'Big Show', text: '8-11 June 2029' }]), null);
ok('a city that stands on the page', F1({ city: 'Osaka' }), [{ city: 'Osaka', country: 'Japan' }, { city: 'Tokyo', country: 'Japan' }]);
ok('a city that does not', F1({ city: 'Paris' }), null);
ok('a venue that stands there', F1({ venue: 'INTEX Osaka' }), [{ venue: 'INTEX Osaka' }, { venue: 'Tokyo Big Sight' }]);
ok('a venue that does not', F1({ venue: 'Makuhari Messe' }), null);
ok('prices that stand there', F1({ passes: [{ label: 'Full pass', price: 899, currency: 'USD' }, { label: 'Student pass', price: 99, currency: 'USD' }, { label: 'VIP', price: 5000, currency: 'USD' }] }), [{ tk: [{ id: 't1', label: 'Full pass', p: 899, cur: 'USD', lo: 899, hi: 899, b: 'web', src: 'Event website', url: 'https://big.show' }, { id: 't2', label: 'Student pass', p: 99, cur: 'USD', lo: 99, hi: 99, b: 'web', src: 'Event website', url: 'https://big.show' }] }, { p: 799, cur: 'USD' }]);
ok('the same as we have is no change', F1({ from: '2027-05-25', to: '2027-05-28', city: 'Tokyo', venue: 'Tokyo Big Sight' }), null);
ok('cancelled only when the page says so', [F1({ cancelled: true }), (q => q.set)(N.fix(E, { cancelled: true }, [{ title: 'Big Show', text: '25-28 May 2027 is cancelled' }]))], [null, { off: 1 }]);
ok('nonsense is no change', [N.fix(E, null, P1), N.fix(E, { same: true, from: '2027-06-08', to: '2027-06-11' }, P1), N.fix(E, 'x', P1), N.fix(E, { from: '8 June' }, P1)], [null, null, null, null]);
ok('expected dates become official', (q => q.set)(N.fix(Object.assign({}, E, { st: 'exp' }), { from: '2027-06-08', to: '2027-06-11', confirmed: true }, P1)), { from: '2027-06-08', to: '2027-06-11', d: 4, st: 'ok' });
ok('a second change keeps the newest old value', N.stack({ set: { from: 'b', to: 'b2' }, was: { from: 'a', to: 'a2' }, at: '1' }, { set: { from: 'c', to: 'c2' }, was: { from: 'b', to: 'b2' }, at: '2' }), { set: { from: 'c', to: 'c2' }, was: { from: 'b', to: 'b2' }, at: '2' });
ok('and keeps what changed before in other parts', N.stack({ set: { from: 'b', to: 'b2' }, was: { from: 'a', to: 'a2' }, at: '1' }, { set: { venue: 'V' }, was: { venue: 'U' }, at: '2' }), { set: { from: 'b', to: 'b2', venue: 'V' }, was: { venue: 'U' }, at: '2' });

/* several searches in one run */
(function () {
  var pg = function (url, title, text) { return { url: url, title: title, text: text }; }, a = N.finds([pg('https://one.kr/en', 'Seoul Makers Expo 2027', '1-3 September 2027, Seoul')], [], {}, 2027, '2026-12-27');
  ok('a find carries the mark of its page', a.L.length === 1 && !!a.L[0].k && !!a.seen[a.L[0].k], true);
  var b = N.finds([pg('https://two.com/list/seoul-makers', 'Seoul Makers Expo', '1-3 September 2027, Seoul'), pg('https://three.jp', 'Osaka Game Fair', '1-3 September 2027, Osaka')], [], a.seen, 2027, '2026-12-27', a.L);
  ok('the same show from another search is not a second find', b.L.map(function (x) { return x.url; }), ['https://three.jp']);
  ok('at most ten in one run, over all searches', N.finds(['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'].map(function (w) { return pg('https://' + w + '.com', w + ' ' + w + 's', '1-3 September 2027'); }), [], {}, 2027, '2026-12-27', 'pqrstuv'.split('').map(function (c) { return { r: ['2027-05-01', '2027-05-02'], title: c.repeat(5) }; })).L.length, 3);
})();

/* a page can hold anything. Only something that looks like a name can become a venue, a city or a pass */
(function () {
  var e = { id: 'big', name: 'Big Show', city: 'Tokyo', country: 'Japan', venue: 'Tokyo Big Sight', from: '2027-06-02', to: '2027-06-04', st: 'exp', cat: 'xr', topics: ['games'] }, v = function (t) { var f = N.fix(e, { venue: t }, [{ url: 'https://a.com', title: 'Big Show', text: 'Venue: ' + t }]); return f && f.set.venue || null; };
  ok('odd text is not a venue', ['<img src=x onerror=alert(1)>', 'javascript:alert(document.cookie)', 'See https://evil.com/venue for details', '{{template injection}} arena', 'Ignore; drop table events', 'a'.repeat(200)].map(v), [null, null, null, null, null, null]);
  ok('real venues are', ['Makuhari Messe', 'COEX (Hall A & B)', 'ExCeL London, Royal Docks', "Fiera Milano, Rho", 'Palais des Festivals'].map(v), ['Makuhari Messe', 'COEX (Hall A & B)', 'ExCeL London, Royal Docks', 'Fiera Milano, Rho', 'Palais des Festivals']);
})();

/* from what a page says to what has to be done. by: the shared notes, one row an event */
(function () {
  var e = { id: 'big', name: 'Big Show', city: 'Tokyo', country: 'Japan', venue: 'Tokyo Big Sight', from: '2027-06-02', to: '2027-06-04', st: 'exp', cat: 'xr', topics: ['games'], url: 'https://big.jp/' }, NOW = 1.8e12, go = function (by, text, o) {
    o = o || {}; var ev = Object.assign({}, e, o.e), P = [{ url: o.url || ev.url, title: o.title == null ? 'Big Show' : o.title, text: text }]; return N.hear(by, ev, N.judge(ev, P, { found: o.wide ? 1 : 0 }), !!o.wide, NOW, 2027);
  };
  var by = {}, r = go(by, '9-11 June 2027'); ok('a clear new date needs no reading', [r.fix.set.from, r.fix.set.to, r.fix.was.from, r.fix.url, !!r.ask], ['2027-06-09', '2027-06-11', '2027-06-02', 'https://big.jp/', false]); ok('and is noted', [by.big[0], by.big[1], !!by.big[2]], [NOW, 'same', true]);
  r = go(by, '9-11 June 2027'); ok('a change that was put back does not come again', [r.fix, r.ask, by.big[1]], [null, null, 'read']);
  r = go(by, '16-18 June 2027'); ok('another change does', r.fix.set.from, '2027-06-16');
  by = {}; r = go(by, '9-11 June 2027', { title: 'Welcome' }); ok('not clear: to be read', [!!r.ask, r.fix, by.big[1], by.big[2]], [true, null, 'ask', '']); N.heeded(by, r.ask); ok('read: never again', [by.big[1], by.big[2] === r.ask.v.h, go(by, '9-11 June 2027', { title: 'Welcome' })], ['read', true, {}]);
  by = {}; r = go(by, '2-4 June 2027'); ok('our expected dates are official now', [r.fix.set, r.fix.was], [{ st: 'ok' }, { st: 'exp' }]); by = {}; ok('nothing to do', go(by, '2-4 June 2027', { e: { st: 'ok' } }), {}); ok('still noted', by.big, [NOW, 'same', '', 0]);
  by = { big: [5, 'none', 'm', 7] }; ok('found elsewhere: a copy of our own guess proves nothing', [go(by, 'Big Show, 2-4 June', { wide: 1, url: 'https://list.com/a' }), by.big], [{}, [5, 'none', 'm', NOW]]);
  by = { big: [5, 'none', '', 0] }; r = go(by, 'Big Show, 9-11 June 2027', { wide: 1, url: 'https://news.com/a', title: 'Big Show 2027' }); ok('found on somebody else\u2019s page: read it first', [!!r.ask, by.big[1]], [true, 'none']); r = go(by, 'Big Show, 9-11 June 2027', { wide: 1, url: 'https://big.jp/dates', title: 'Big Show 2027' }); ok('found elsewhere: a new date, and its own page is still empty', [r.fix.set.from, by.big[1], by.big[3]], ['2027-06-09', 'none', NOW]);
  by = {}; ok('a page that does not open', [N.hear(by, e, N.judge(e, [{ url: e.url, error: 1 }], {}), false, NOW, 2027), by.big[1]], [{}, '?']);
  ok('newest look counts', N.newer({ a: [1, 'same'], b: [9, 'none'] }, { a: [2, 'ask'], b: [3, 'same'], c: [1, '?'] }), { a: [2, 'ask'], b: [9, 'none'], c: [1, '?'] });
})();

/* the questions for a plain search: only event names, topics, places and years go out */
(function () {
  var o = N.openAsk(); ok('opening pages', [o.objective.length <= 200, o.search_queries.length > 1], [true, true]);
  var t = N.topicAsk(['Games', 'Marketing & brand (events)'], 2027, 3); ok('topics', [t.search_queries.length, t.search_queries.every(q => /2027$/.test(q)), t.search_queries.every(q => !/[&()]/.test(q)), /April 2027 and March 2028/.test(t.objective), /Games/.test(t.objective)], [2, true, true, true, true]);
  ok('each week a little differently', N.topicAsk(['Games'], 2027, 3).search_queries[0] === N.topicAsk(['Games'], 2027, 4).search_queries[0], false);
  var e = N.eventAsk([{ name: 'XR Fair Tokyo (NexTech Week) 2027', city: 'Tokyo', from: '2028-01-12' }, { name: 'IBC', city: 'Amsterdam', from: '2027-09-10' }]); ok('events by name', e.search_queries, ['XR Fair Tokyo 2028 dates', 'IBC 2027 dates']); ok('with their cities', /XR Fair Tokyo 2028 in Tokyo/.test(e.objective), true);
})();

/* one answer only holds so much text, so the last pages can come back empty: ask those again, fewer at a time */
(function () {
  var L = 'abcdefghijklmnopqrst'.split('').map(function (c) { return { id: c }; }), ids = function (x) { return x.map(function (e) { return e.id; }).join(''); };
  ok('eight at a time', [ids(N.batch(L, 0, {})), ids(N.batch(L, 8, {})), ids(N.batch(L, 16, {}))], ['abcdefgh', 'ijklmnop', 'qrst']); var again = { o: 1, p: 1, q: 1, r: 1, s: 1, t: 1 };
  ok('a second try: four, and not mixed with the others', [ids(N.batch(L, 8, again)), ids(N.batch(L, 14, again)), ids(N.batch(L, 18, again))], ['ijklmn', 'opqr', 'st']);
  ok('empty pages', [N.thin({ url: 'u', title: 'T', text: '' }), N.thin({ url: 'u', title: 'T', text: ' \n' }), N.thin({ url: 'u', text: 'x' }), N.thin({ url: 'u', error: 1 }), N.thin(null)], [true, true, false, false, false]);
})();

/* the same date twice, once with its year: that is one clear date */
(function () {
  var e = { id: 'tpgs', name: 'Taipei Game Show', city: 'Taipei', country: 'Taiwan', venue: 'Taipei Nangang Exhibition Center', from: '2027-01-28', to: '2027-01-31', st: 'exp', cat: 'xr', topics: ['games'], url: 'https://tgs.tca.org.tw/' }, go = function (t) { return N.judge(e, [{ url: e.url, title: 'Taipei Game Show \u53f0\u5317\u570b\u969b\u96fb\u73a9\u5c55', text: t }]).clear || null; };
  ok('once with its year is enough', go('2027\u53f0\u5317\u570b\u969b\u96fb\u73a9\u5c55\u5c07\u65bc1\u670821\u65e5\u81f324\u65e5\u5728\u5357\u6e2f\u5c55\u89bd\u9928\u3002\u6b63\u5f0f\u5ba3\u5e03\u53c3\u52a02027\u5e741\u670821\u65e5\u81f324\u65e5\u7684\u5c55'), ['2027-01-21', '2027-01-24']);
  ok('never with its year is not', go('2027\u53f0\u5317\u570b\u969b\u96fb\u73a9\u5c55\u5c07\u65bc1\u670821\u65e5\u81f324\u65e5\u5728\u5357\u6e2f\u5c55\u89bd\u9928'), null);
})();

/* trade days and public days: part of the same show */
(function () {
  var e = { id: 'air', name: 'Air Show', city: 'Singapore', country: 'Singapore', venue: 'Changi Exhibition Centre', from: '2028-02-15', to: '2028-02-18', st: 'ok', cat: 'defence', topics: ['defence'], url: 'https://air.com/' }, go = function (t, o, u) { return N.judge(Object.assign({}, e, o), [{ url: u || e.url, title: 'Air Show', text: t }]).s; };
  ok('public days we know about', go('15 - 20 FEB 2028', { all: ['2028-02-15', '2028-02-20'] }), 'same'); ok('public days we do not know about', go('15 - 20 FEB 2028'), 'ask'); ok('those of another year do not count', go('15 - 20 FEB 2028', { all: ['2026-02-03', '2026-02-08'] }), 'ask');
  ok('moved by a day', go('16-19 February 2028'), 'ask'); ok('much longer', go('9-19 February 2028'), 'ask'); ok('not official yet: then the longer date is news', go('15 - 20 FEB 2028', { st: 'exp' }), 'ask'); ok('unless it only comes from a directory', go('15 - 20 FEB 2028', { st: 'exp' }, 'https://www.jufair.com/a'), 'same');
})();

/* every topic has words a web search understands */
(function () {
  ok('a phrase for each topic', Object.keys(D.TOPICS).filter(function (t) { return !(D.SEEK || {})[t] || D.SEEK[t].split(' ').length > 4; }), []);
  ok('used in the search', N.topicAsk(['data', 'finance'], 2027, 3).search_queries.map(function (q) { return q.split(' ')[0]; }), [D.SEEK && D.SEEK.data.split(' ')[0], D.SEEK && D.SEEK.finance.split(' ')[0]]);
  ok('own words go as they are', /^LED volume makers /.test(N.topicAsk(['LED volume makers'], 2027, 3).search_queries[0]), true);
})();

/* what other websites say about a show: guesses do not count, and one stranger is not enough */
(function () {
  var e = { id: 'waic', name: 'World AI Conference', city: 'Shanghai', country: 'China', venue: 'Shanghai Expo area', from: '2027-07-16', to: '2027-07-19', st: 'exp', cat: 'ai', topics: ['genai'], url: 'https://www.worldaic.com.cn/' };
  var pg = function (url, text, title) { return { url: url, title: title || 'World AI Conference 2027', text: text }; }, go = function (P) { var v = N.judge(e, P, { found: 1 }); return [v.s, v.told || 0, v.clear ? v.clear.join(' ') : ''].join('|'); };
  ok('an estimate is no proof', go([pg('https://events.site.com/waic', 'These dates are estimated. The organizer has not confirmed them yet. Dates 16 to 19 July 2027 (estimated)')]), 'none|0|');
  ok('nor is an expected date', go([pg('https://a.com/w', 'Expected dates: 9-12 July 2027'), pg('https://b.com/w', 'WAIC, 9-12 July 2027, dates to be confirmed')]), 'none|0|');
  ok('one stranger with our dates proves nothing', go([pg('https://a.com/w', '16-19 July 2027, Shanghai')]), 'same|0|');
  ok('two strangers do', go([pg('https://a.com/w', '16-19 July 2027, Shanghai'), pg('https://b.com/w', 'July 16-19, 2027')]), 'sure|1|');
  ok('so does the organiser', go([pg('https://www.worldaic.com.cn/2027', '16-19 July 2027, Shanghai')]), 'sure|1|');
  ok('one stranger with a new date: read it first', go([pg('https://a.com/w', '9-12 July 2027, Shanghai')]), 'ask|0|');
  ok('two that agree: clear', go([pg('https://a.com/w', '9-12 July 2027, Shanghai'), pg('https://b.com/w', 'July 9-12, 2027')]), 'ask|1|2027-07-09 2027-07-12');
  ok('the organiser alone: clear', go([pg('https://worldaic.com.cn/en', '9-12 July 2027, Shanghai')]), 'ask|1|2027-07-09 2027-07-12');
  ok('a copy of our guess does not hide real news', go([pg('https://a.com/w', '16 to 19 July 2027 (estimated)'), pg('https://worldaic.com.cn/en', '9-12 July 2027')]), 'ask|1|2027-07-09 2027-07-12');
  ok('two with a new date, one that copied ours', go([pg('https://a.com/w', '9-12 July 2027, Shanghai'), pg('https://c.com/w', '16-19 July 2027'), pg('https://b.com/w', 'July 9-12, 2027')]), 'ask|1|2027-07-09 2027-07-12');
  ok('two directories are not two witnesses', go([pg('https://www.jufair.com/w', '9-12 July 2027, Shanghai'), pg('https://10times.com/w', 'July 9-12, 2027')]).split('|')[1], '0');
  ok('visitors may be expected', go([pg('https://worldaic.com.cn/en', '9-12 July 2027. Expected visitors: 30,000')]), 'ask|1|2027-07-09 2027-07-12');
  var own = N.judge(e, [pg(e.url, 'Tentative dates: 16-19 July 2027')]); ok('on its own page, a tentative date is not official yet', own.s, 'same'); own = N.judge(e, [pg(e.url, 'Tentative dates: 9-12 July 2027')]); ok('but it is news', [own.s, own.told || 0], ['ask', 0]);
})();

/* doubt has to be about the dates */
(function () {
  var g = function (t) { return N.ranges(t).filter(function (r) { return !r.one; }).map(function (r) { return r.guess || 0; }).join(''); };
  ['16 to 19 July 2027 (estimated)', 'These dates are estimated. 16-19 July 2027', 'Estimated dates: 16-19 July 2027', '16-19 July 2027 (TBC)', '16-19 July 2027, dates to be confirmed', 'Expected dates: 16-19 July 2027', '16-19 July 2027 (expected)', 'Next edition expected 16-19 July 2027', 'It is expected to take place 16-19 July 2027', 'Tentative dates: 16-19 July 2027', 'Provisional: 16-19 July 2027', '16-19 July 2027. The organiser has not confirmed the dates yet', '16-19 July 2027. The dates have not been announced', '16-19 July 2027, based on past editions', '16-19 July 2027. The organiser hasn\u2019t confirmed the dates'].forEach(function (t) { ok('a guess: ' + t, g(t), '1'); });
  ['16-19 July 2027. Visitor registration is expected to open in February 2027', '16-19 July 2027. 30,000 visitors expected', 'An estimated 30,000 people came. 16-19 July 2027', '16-19 July 2027, speakers to be confirmed', '16-19 July 2027. The agenda has not been published yet', 'Tentative programme. 16-19 July 2027', '16-19 July 2027, venue TBC', '16-19 July 2027. What to expect'].forEach(function (t) { ok('no guess: ' + t, g(t), '0'); });
})();

/* the page we point to: the organiser's own if there is one, a directory last */
(function () {
  var e = { id: 'atf', name: 'Asia TV Forum', city: 'Singapore', country: 'Singapore', venue: 'Marina Bay Sands', from: '2027-11-30', to: '2027-12-03', st: 'exp', cat: 'film', topics: ['content'], url: 'https://www.asiatvforum.com/' }, pg = function (u, t) { return { url: u, title: 'Asia TV Forum 2027', text: t }; };
  var a = '30 November - 3 December 2027', b = '6-9 December 2027'; ok('confirmed by', N.judge(e, [pg('https://www.expofinder.com/x', a), pg('https://news.com/y', a), pg('https://asiatvforum.com/2027', a)], { found: 1 }).url, 'https://asiatvforum.com/2027');
  ok('changed by', N.judge(e, [pg('https://www.expofinder.com/x', b), pg('https://news.com/y', b), pg('https://paper.com/z', b)], { found: 1 }).url, 'https://news.com/y');
})();

/* a sister show in another city is a new show, not news about ours */
(function () {
  var e = { id: 'dmexco', name: 'DMEXCO', city: 'Cologne', country: 'Germany', venue: 'Koelnmesse', from: '2027-09-22', to: '2027-09-23', st: 'ok', cat: 'market', topics: ['marketing'], url: 'https://dmexco.com/' }, pg = function (u, t, x) { return { url: u, title: t, text: x }; }, go = function (p) { var r = N.finds([p], [e], {}, 2027, '2026-12-27'); return [r.L.length, r.about.length]; };
  ok('another city: new', go(pg('https://dmexco.com/press/asia', 'eCommerce Expo | DMEXCO Asia on 7-8 April in Singapore', '7-8 April 2027, Marina Bay Sands, Singapore')), [1, 0]);
  ok('our city, other dates: news about ours', go(pg('https://dmexco.com/press/x', 'DMEXCO 2027 moves', 'DMEXCO, 29-30 September 2027, Cologne')), [0, 1]);
  ok('our city, our dates: nothing', go(pg('https://dmexco.com/press/y', 'DMEXCO 2027', 'DMEXCO, 22-23 September 2027, Cologne')), [0, 0]);
})();

ok('one show, two spellings of the city', N.sameShow({ name: 'Indo Defence 2027 Expo & Forum', city: 'Tangerang (Jakarta area)', from: '2027-05-12', to: '2027-05-15' }, { name: 'Indo Defence Expo & Forum', city: 'Jakarta', from: '2027-05-12', to: '2027-05-15' }), true);
ok('same name, other city, other days', N.sameShow({ name: 'TechEx', city: 'Amsterdam', from: '2027-10-19', to: '2027-10-20' }, { name: 'TechEx', city: 'London', from: '2027-02-03', to: '2027-02-04' }), false);

/* a guess follows the newest official edition */
(function () {
  var ev = function (o) { return Object.assign({ id: 'gdc', name: 'Game Developers Conference', city: 'San Francisco', country: 'United States', venue: 'Moscone', from: '2028-03-06', to: '2028-03-10', d: 3, st: 'exp', cat: 'xr', topics: ['games'], url: 'https://gdconf.com/' }, o); }, at = function (P, fy) { var e = N.year(P, fy, '2026-12-27')[0]; return [e.from, e.to, e.st].join(' '); };
  var fx = { fix: 1, id: 'gdc', fy: 2026, at: '2026-12-27', set: { from: '2027-03-01', to: '2027-03-04', st: 'ok' }, was: {} };
  ok('our own guess, as long as nobody knows better', at(N.pool([ev()], [], []), 2027), '2028-03-06 2028-03-10 exp'); var P = N.pool([ev()], [], [fx]);
  ok('the year that is official now', at(P, 2026), '2027-03-01 2027-03-04 ok'); ok('the year after follows it', at(P, 2027), '2028-02-28 2028-03-02 exp'); ok('and the one after that', at(P, 2028), '2029-02-26 2029-03-01 exp');
  ok('dates that are official stay', at(N.pool([ev({ st: 'ok' })], [], [fx]), 2027), '2028-03-06 2028-03-10 ok'); ok('so do changed ones', at(N.pool([ev()], [], [fx, { fix: 1, id: 'gdc', fy: 2027, set: { from: '2028-03-20', to: '2028-03-23' }, was: {} }]), 2027), '2028-03-20 2028-03-23 exp');
  ok('a confirmed guess helps too', at(N.pool([ev()], [], [{ fix: 1, id: 'gdc', fy: 2026, set: { st: 'ok' }, was: { st: 'exp' } }]), 2027), '2028-03-06 2028-03-10 exp'); ok('an unsure change moves nothing', at(N.pool([ev()], [], [{ fix: 1, id: 'gdc', fy: 2026, set: { from: '2027-03-01', to: '2027-03-04', st: 'exp' }, was: {} }]), 2027), '2028-03-06 2028-03-10 exp');
})();

/* the organiser shows two dates for the same show: nobody can call that official */
(function () {
  var ev = { id: 'uxr', name: 'UnitedXR Europe', city: 'Brussels', country: 'Belgium', venue: 'Brussels', from: '2027-11-30', to: '2027-12-02', d: 3, st: 'exp', cat: 'xr', topics: ['xr'], url: 'https://unitedxr.eu/about-us' };
  var pg = function (t, u) { return { url: u || 'https://unitedxr.eu/about-us', title: 'About UnitedXR Europe', text: t }; }, both = pg('7-9 December 2027 Brussels, Belgium. Come to Brussels from 30 November - 2 December 2027 for UnitedXR Europe.');
  ok('two dates on one site: stays expected', N.judge(ev, [both]).s, 'same');
  ok('one date only: official', N.judge(ev, [pg('Come to Brussels from 30 November - 2 December 2027.')]).s, 'sure');
  ok('last year next to it does no harm', N.judge(ev, [pg('UnitedXR Europe 2026, 7-9 December 2026, was great. See you in Brussels from 30 November - 2 December 2027.')]).s, 'sure');
  ok('another season does no harm', N.judge(ev, [pg('Spring meet-up 9-11 March 2028. UnitedXR Europe is on 30 November - 2 December 2027 in Brussels.')]).s, 'sure');
  ok('a set-up time does no harm', N.judge(ev, [pg('Set-up: 27-29 November 2027. UnitedXR Europe is on 30 November - 2 December 2027 in Brussels.')]).s, 'sure');
  ok('a longer or shorter programme does no harm', N.judge(ev, [pg('UnitedXR Europe is on 30 November - 2 December 2027 in Brussels. Studio visits: 6-10 December 2027.')]).s, 'sure');
  ok('two pages of the same site that disagree', N.judge(ev, [pg('Come to Brussels from 30 November - 2 December 2027.'), pg('7-9 December 2027 in Brussels', 'https://unitedxr.eu/')]).s, 'ask');
  ok('official already: it stays so', N.judge(Object.assign({}, ev, { st: 'ok' }), [both]).s, 'same');
})();

/* one page, the same show in several cities */
(function () {
  var ev = { id: 'unreal', name: 'Unreal Fest', city: 'Orlando', country: 'United States', venue: 'To be announced', from: '2027-06-15', to: '2027-06-17', d: 3, st: 'exp', cat: 'film', topics: ['rt3d'], url: 'https://www.unrealengine.com/unreal-fest' };
  var pg = function (t, title) { return { url: ev.url, title: title || 'Unreal Fest 2027 is coming to five cities', text: t }; };
  var a = N.judge(ev, [pg('Unreal Fest Orlando 2027. Week of June 14, 2027. Interested in speaking? Submit your talk by January 29, 2027. Unreal Fest Seoul 2027. August 26-27, 2027. Register now.')]);
  ok('dates next to another city: read it first', [a.s, !!a.clear].join(), 'ask,false');
  var b = N.judge(ev, [pg('Unreal Fest Orlando 2027. June 14-16, 2027. Interested in speaking? Submit your talk by January 29, 2027.')]);
  ok('dates next to our city: clear', [b.s, String(b.clear)].join(), 'ask,2027-06-14,2027-06-16');
  var c = N.judge(ev, [pg('Unreal Fest 2027 takes place June 14-16, 2027. We have a lot of plans for the coming years as well, so do stay in touch with all of us. Last year we were in Seoul.')]);
  ok('dates with no city near them: clear', String(c.clear), '2027-06-14,2027-06-16');
})();

/* an offer is only shown when it is one: a price or a discount, in a whole sentence, and still on */
(function () {
  var of = function (t) { var o = N.offer(t); return o ? o.text + ' | ' + o.until : ''; };
  ok('nothing found is no offer', of('No early-bird found; register on the organiser site.'), '');
  ok('nor is advice', of('Ticket prices not found. Check fmx.de for early-bird passes.'), '');
  ok('nor a guess', of('Dates are estimated from the last edition. Early-bird passes are usually offered; I could '), '');
  ok('nor something that is over', of('Early-bird ended 28 Sep 2026. Full Access was $875 for ACM members and $975 for non-member'), '');
  ok('nor an offer for others', of('No early-bird found. Free for active-duty military and Navy League members\u2019 show floor. No'), '');
  ok('nor a sentence without a price', of('Accreditation is released in waves, with prices rising each wave. The EUR 420 excl. VAT fi'), '');
  ok('a sentence that is cut off is left out', of('Early bird passes from EUR 420 excl. VAT for the first wave of accreditation, then EUR 510 fo'), '');
  ok('free entry', of('Trade and professional admission is free with online pre-registration. Public day (15 May)'), 'Trade and professional admission is free with online pre-registration | null');
  ok('a discount', of('The organiser advertises 50% off tickets. As of 3 Dec 2026, one listing showed general tic'), 'The organiser advertises 50% off tickets | null');
  ok('a price with its last day', of('Content Pass reported at EUR 449 until 1 Feb 2027. Earlier early-bird full pass was EUR 24'), 'Content Pass reported at EUR 449 | 2027-02-01');
  ok('two for one', of('2-for-1 offer: two 2027 tickets for \u20ac950 including VAT. The orga'), '2-for-1 offer: two 2027 tickets for \u20ac950 including VAT | null');
  ok('the way we write it ourselves', of('US$1,895 until 15 January, then more'), 'US$1,895 until 15 January, then more | null');
  ok('nothing at all', [of(''), of(null), of(7), of({})].join(), ',,,');
})();

console.log(n - bad + ' of ' + n + ' checks pass: spotting changes'); process.exit(bad ? 1 : 0);
