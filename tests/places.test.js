/* Every city with its own flights and hotels has enough to choose from, and the numbers make sense */
const assert = require('assert'); global.window = undefined;
const D = require('../js/data.js'); require('../js/events.js'); require('../js/options.js'); const C = require('../js/cost.js');
let n = 0, bad = 0; const ok = (name, got, want) => { n++; try { assert.deepStrictEqual(got, want); } catch (e) { bad++; console.log('FAIL', name, '\n     got', JSON.stringify(got), '\n    want', JSON.stringify(want)); } };
const cfg = D.CONFIG, ev = o => Object.assign({ id: 'x', name: 'X', country: (D.CITY[o.city] || {}).country, venue: 'To be announced', from: '2027-06-15', to: '2027-06-17', d: 3, st: 'exp', cat: 'film', topics: [] }, o);

/* the tables fit together */
Object.keys(D.HOTELS).forEach(k => { const A = D.HOTELS[k]; Object.keys(A.r).forEach(v => ok('ways for each hotel: ' + k + ' ' + v, A.r[v].length, A.h.length)); ok('three and four stars: ' + k, [A.h.some(h => h[1] < 4), A.h.some(h => h[1] > 3)], [true, true]); });
Object.keys(D.VENUE).forEach(v => { const a = D.VENUE[v][0]; ok('hotels for the venue ' + v, !!(D.HOTELS[a] && D.HOTELS[a].r[v]), true); ok('minutes from the airport: ' + v, C.XFER[a] > 0, true); });
const maps = require('fs').readdirSync(require('path').join(__dirname, '..', 'map')); Object.keys(D.VENUE).forEach(v => ok('a street map, or a note that there is none: ' + v, maps.includes(v + '.js'), D.VENUE[v][4] !== 0));
Object.keys(D.FLY).forEach(a => { const F = D.FLY[a]; ok('five flights: ' + a, F.f.length >= 5, true); ok('a fare for each month: ' + a, F.m.length === 12 && F.m.every(x => x > 60 && x < 4000), true);
  F.f.forEach(f => { ok('times of ' + f[0] + ' to ' + a, [/^\d\d:\d\d$/.test(f[4]), /^\d\d:\d\d$/.test(f[6]), f[5] > 50 && f[5] < 2100, f[7] > 50 && f[7] < 2100, f[8] > 0.3 && f[8] < 4, f[3] ? !!f[9] : f[9] === ''], [true, true, true, true, true, true]); }); });

/* Seattle, for Unreal Fest */
(function () {
  const e = ev({ city: 'Seattle' }), F = C.choices(e, 'flight', cfg), H = C.choices(e, 'hotel', cfg), v = C.venueOf(e);
  ok('Seattle is in the United States', D.CITY.Seattle && D.CITY.Seattle.country, 'United States'); ok('flights to Seattle', F.length >= 5 && F.every(f => f.al && f.s > 700 && f.s < 2600), true); ok('one flies direct', F.some(f => f.stops === 0 && f.al === 'SQ'), true);
  ok('hotels in Seattle', [H.filter(h => h.st < 4).length >= 5, H.filter(h => h.st > 3).length >= 5, H.every(h => h.s >= 120 && h.s < 900 && h.km > 0 && h.min > 0)], [true, true, true]);
  ok('the usual venue, not a promise', [v && v.key, v && v.sure], ['sea', false]);
  const s = C.sched(e, {}, F.find(f => f.al === 'SQ')); ok('the direct flight lands in the morning of the same day', [C.clock(s.landMin), s.shift], ['08:05', 0]);
})();
console.log(n - bad + ' of ' + n + ' checks pass: places, flights and hotels'); process.exit(bad ? 1 : 0);
