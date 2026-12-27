// ratings in the scan: which past trip belongs to which event, and every rated show once. Run: node tests/rated.test.js
const assert = require('assert'); let n = 0, bad = 0;
const t = (name, f) => { n++; try { f(); } catch (e) { bad++; console.log('FAIL', name, '|', String(e.stack || e.message).split('\n').slice(0, 7).join(' ').slice(0, 700)); } };
globalThis.window = globalThis; require('../js/feedback.js'); const F = TS.fb, eq = assert.deepStrictEqual;
if (!F.went || !F.shows || !F.few || !F.order) { console.log('feedback.js does not know rated shows yet'); process.exit(1); }
const E = (id, name, city, more) => Object.assign({ id, name, city, from: '2027-11-16', to: '2027-11-18', cat: 'ai' }, more), W = (id, name, city, more) => Object.assign({ id, name, city, ev: '', from: '2026-07-01', to: '2026-07-05', cat: 'ai', d: [] }, more);
const S = (id, x, r, more) => Object.assign({ id, name: 'n', dept: 'a', x, r, note: '', uid: 'u' + id + x + r, at: 1 }, more), big = { Shanghai: 1, London: 1, Anaheim: 1, Tokyo: 1 }, O = { canon: id => ({ old: 'new' })[id] || id, known: c => !!big[c] };

/* ---------- is this past trip the same show? ---------- */
t('a trip belongs to the event it is linked to', () => { assert(F.went(W('a', 'Whatever they called it', '', { ev: 'week' }), E('week', 'Tech Week', 'Shanghai'), O)); assert(!F.went(W('a', 'Cloud Summit', 'Shanghai', { ev: 'other' }), E('week', 'Tech Week', 'Shanghai'), O)); });
t('also when the event has moved to another id', () => { assert(F.went(W('a', 'X', '', { ev: 'old' }), E('new', 'Y', 'Tokyo'), O)); assert(!F.went(W('a', 'Xylo', '', { ev: 'old' }), E('old', 'Yarrow', 'Tokyo'), O)); });
t('its link leads nowhere: the same name in the same city still counts', () => { const w = W('a', 'Tech Week 2026', 'Shanghai', { ev: 'gone' }); assert(F.went(w, E('found-7', 'Tech Week', 'Shanghai'), O)); assert(!F.went(w, E('found-7', 'Tech Week', 'London'), O)); assert(!F.went(w, E('found-7', 'Tech Week Extra', 'Shanghai'), O)); });
t('without a link the name decides, whatever the year in it', () => { assert(F.went(W('a', 'SIGGRAPH 2026', 'Los Angeles'), E('sig', 'SIGGRAPH', 'Anaheim'), O), 'a show that travels'); assert(F.went(W('a', 'Podcast Show', 'London'), E('pod', 'The Podcast Show London', 'London'), O)); assert(F.went(W('a', 'Podcast Show', ''), E('pod', 'The Podcast Show London', 'London'), O)); });
t('a name inside another name is not enough in another city', () => { assert(!F.went(W('a', 'SIGGRAPH', 'Anaheim'), E('sa', 'SIGGRAPH Asia', 'Tokyo'), O)); assert(!F.went(W('a', 'AWE', 'Long Beach'), E('awe', 'AWE Asia', 'Shanghai'), O)); assert(!F.went(W('a', 'GDC', 'x'), E('g', 'GDC China', 'x'), O), 'three letters are too few'); assert(!F.went(W('a', 'Expo', 'Tokyo'), E('g', 'Food Expo', 'Tokyo'), O), 'a short word is in many names'); assert(!F.went(W('a', '', ''), E('g', '', ''), O)); });
t('a special request: the name may be typed loosely', () => { const w = W('a', 'Tech Week', 'Shanghai', { ev: 'week' }); assert(F.went(w, E('sp-1', 'Tech Week Shanghai 2028', 'Shanghai', { sp: true }), O)); assert(!F.went(w, E('sp-1', 'Design Fair', 'Shanghai', { sp: true }), O)); });
t('a special request to a place off the beaten track: our team has been there', () => {
  const w = W('a', 'Costume Learning Trip', 'Hillville', { d: [{ id: 'a' }] }); assert(F.went(w, E('sp-1', 'Film town visit', ' hillville ', { sp: true }), O)); assert(!F.went(w, E('f-1', 'Hillville Expo', 'Hillville'), O), 'an event on the list needs the name'); assert(!F.went(W('b', 'Film visit', 'Shanghai'), E('sp-1', 'Robot fair', 'Shanghai', { sp: true }), O), 'a big city says nothing');
});

/* ---------- every rated show once ---------- */
const T = [W('a27', 'Tech Week', 'Shanghai', { ev: 'week', from: '2027-02-01' }), W('a26', 'Tech Week', 'Shanghai', { ev: 'week', from: '2026-02-01' }), W('h', 'Costume Learning Trip', 'Hillville'), W('q', 'Quiet Expo', 'Tokyo', { ev: 'quiet' }), W('m1', 'Maker Camp 2025', 'Oslo', { from: '2025-05-05' }), W('m2', 'Maker Camp 2026', 'Oslo', { from: '2026-05-05' })];
const L = [S('a26', 3, 3), S('a27', 5, 4, { dept: 'b' }), S('a27', 5, 5), S('h', 5, 4), S('m1', 2, 2), S('m2', 4, 4)], EV = [E('week', 'Tech Week', 'Shanghai'), E('quiet', 'Quiet Expo', 'Tokyo'), E('else', 'Something Else', 'Rome')];
const shows = () => F.shows(T, L, EV, (w, e) => F.went(w, e, O));
t('all ratings of one show together, whichever year', () => { const x = shows().filter(y => y.e && y.e.id === 'week'); assert.equal(x.length, 1); assert.equal(x[0].s.n, 3); assert.equal(x[0].s.all, 4.2); eq(x[0].trips.map(w => w.id), ['a27', 'a26']); assert.equal(x[0].said.length, 3); });
t('a rated trip without an event this year is not lost', () => { const x = shows().filter(y => !y.e); eq(x.map(y => y.trips[0].id).sort(), ['h', 'm2']); assert.equal(x.filter(y => y.trips[0].id === 'h')[0].s.all, 4.5); });
t('the same trip in two years is one show, the newest first', () => { const m = shows().filter(y => y.trips[0].id === 'm2')[0]; eq(m.trips.map(w => w.id), ['m2', 'm1']); assert.equal(m.s.n, 2); assert.equal(m.s.all, 3);
  const C = ['2025', '2027', '2026'].map(y => W('c' + y, 'Maker Camp', 'Oslo', { from: y + '-05-05' })); eq(F.shows(C, [S('c2025', 3, 3)], [], () => false)[0].trips.map(w => w.id), ['c2027', 'c2026', 'c2025']); });
t('a trip nobody has rated is not in it', () => assert(!shows().some(y => y.trips.some(w => w.id === 'q'))));
t('nothing rated, nothing to show', () => { eq(F.shows(T, [], EV, () => true), []); eq(F.shows([], L, EV, () => true), []); });
t('a trip that fits two events is counted for the first only', () => { const x = F.shows([T[0]], [S('a27', 5, 5)], [EV[0], EV[2]], () => true); assert.equal(x.length, 1); assert.equal(x[0].e.id, 'week'); });
t('what fits the team comes first, then the best rated, then the newest', () => {
  const y = (id, all, n, from) => ({ s: { all, n }, trips: [{ id, from }] }), A = [y('low', 3, 1, '2026-01-01'), y('top', 5, 1, '2024-01-01'), y('fit', 2, 1, '2024-01-01'), y('more', 5, 4, '2023-01-01'), y('new', 3, 1, '2026-09-01')];
  eq(F.order(A, x => x.trips[0].id === 'fit').map(x => x.trips[0].id), ['fit', 'more', 'top', 'new', 'low']); eq(A.map(x => x.trips[0].id), ['low', 'top', 'fit', 'more', 'new'], 'the list itself stays as it was');
});

/* ---------- never behind "Show more" ---------- */
t('the first few, and every rated one wherever it stands', () => { const A = [1, 2, 3, 4, 5, 6, 7, 8, 9]; eq(F.few(A, 5, x => x === 8), [1, 2, 3, 4, 5, 8]); eq(F.few(A, 5, () => false), [1, 2, 3, 4, 5]); });
t('one single row is never hidden', () => { eq(F.few([1, 2, 3, 4, 5, 6], 5, () => false), [1, 2, 3, 4, 5, 6]); eq(F.few([1, 2, 3, 4, 5, 6, 7], 5, x => x === 6), [1, 2, 3, 4, 5, 6, 7]); eq(F.few([1, 2], 5, () => false), [1, 2]); eq(F.few([], 5, () => false), []); });

/* ---------- who said so ---------- */
t('the teams behind the stars', () => { const nm = id => ({ a: 'Alpha', b: 'Beta', c: 'Gamma' })[id] || ''; assert.equal(F.teams([S('1', 1, 1), S('2', 2, 2)], nm), 'Alpha'); assert.equal(F.teams([S('1', 1, 1), S('2', 2, 2, { dept: 'b' })], nm), 'Alpha and Beta'); assert.equal(F.teams([S('1', 1, 1), S('2', 2, 2, { dept: 'b' }), S('3', 2, 2, { dept: 'c' })], nm), '3 teams'); assert.equal(F.teams([S('1', 1, 1, { dept: 'zz' })], nm), 'one of our teams'); assert.equal(F.teams([S('1', 1, 1), S('1', 1, 2, { dept: 'zz' })], nm), 'Alpha'); });
t('a word from someone who went, kept short', () => {
  assert.equal(F.word([S('1', 1, 1), S('2', 2, 2, { note: 'Go for the factory tours.' })]), 'Go for the factory tours.'); assert.equal(F.word([S('1', 1, 1)]), ''); const long = F.word([S('1', 1, 1, { note: 'words '.repeat(60) })], 57); assert(long.length <= 58 && /words\u2026$/.test(long), long);
});

console.log(n - bad + ' of ' + n + ' checks pass: ratings in the scan'); process.exit(bad ? 1 : 0);
