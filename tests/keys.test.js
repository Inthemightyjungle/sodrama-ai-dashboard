// access keys, and trips sent without one. Run: node tests/keys.test.js
'use strict';
globalThis.window = globalThis; const path = require('path'); for (const f of ['data', 'events', 'options', 'cost', 'score', 'feedback', 'share', 'box']) require(path.join(__dirname, '../js', f + '.js'));
const K = require('../js/keys.js'), crypto = require('crypto'); let ok = 0, bad = 0;
const is = (n, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) ok++; else { bad++; console.log('FAIL', n, '|', x, 'instead of', y); } };

/* making a key */
const many = Array.from({ length: 4000 }, () => K.make('team')), all = many.join('');
is('a department key has 12 letters and numbers', many.every(k => /^[A-Z0-9]{12}$/.test(k)), true); is('the others are longer', ['link', 'hr', 'start'].map(k => K.make(k).length), [16, 16, 20]);
is('nothing that is easy to misread', /[01ILOU]/.test(all), false); is('no two are the same', new Set(many).size, 4000);
const seen = {}; for (const c of all) seen[c] = (seen[c] || 0) + 1; is('every letter is used', Object.keys(seen).length, 30); is('and as often as any other', Object.values(seen).every(n => Math.abs(n - 1600) < 220), true);
is('shown in groups of four', [K.show('K7MP4XQD9RTA'), K.show('QX5T8RWM3KDN7C4P')], ['K7MP-4XQD-9RTA', 'QX5T-8RWM-3KDN-7C4P']); is('or hidden, with enough to tell it apart', K.hide('K7MP4XQD9RTA'), 'K7MP-\u2022\u2022\u2022\u2022-\u2022\u2022\u2022\u2022');

/* reading what someone typed or pasted */
for (const [n, t] of [['as shown', 'K7MP-4XQD-9RTA'], ['small letters', 'k7mp-4xqd-9rta'], ['with spaces', ' K7MP 4XQD 9RTA '], ['without gaps', 'k7mp4xqd9rta'], ['long dashes, as Word and Outlook make them', 'K7MP\u20134XQD\u20149RTA'], ['with a full stop', 'K7MP-4XQD-9RTA.'], ['with hidden characters', 'K7MP\u200b-4XQD\u00ad-9RTA\ufeff'], ['over two lines', 'K7MP-4XQD-\r\n9RTA'], ['the whole line', '2. Type your access key: K7MP-4XQD-9RTA'], ['a whole message', 'Hi, Travel Scanner is ready.\n\n1. Open https://example.web.app\n2. Type your access key: K7MP-4XQD-9RTA\n\nPlease keep it inside Studio.']]) is('a key ' + n, K.tidy(t), 'K7MP4XQD9RTA');
is('a longer one', K.tidy('qx5t-8rwm-3kdn-7c4p'), 'QX5T8RWM3KDN7C4P'); for (const [n, t] of [['nothing', ''], ['a word', 'hello'], ['part of a key', 'K7MP-4XQD'], ['an email address', 'ana.lim@example.com is me'], ['far too much', 'A'.repeat(40)], ['no text', null]]) is(n + ' is no key', K.tidy(t), '');

/* links carry a code after the #, which browsers never send to the web server */
is('the app link', K.link('https://x.web.app/index.html?a=1#list', 'QX5T8RWM3KDN7C4P'), 'https://x.web.app/#go=QX5T8RWM3KDN7C4P'); is('the start link', K.link('https://x.web.app/', 'S2T4V6X8Z3B5D7F9H2K4', true), 'https://x.web.app/#start=S2T4V6X8Z3B5D7F9H2K4');
is('read back', [K.readLink('#go=QX5T8RWM3KDN7C4P'), K.readLink('https://x.web.app/#start=S2T4V6X8Z3B5D7F9H2K4'), K.readLink('https://x.web.app/%23go=qx5t8rwm3kdn7c4p')], [{ k: 'QX5T8RWM3KDN7C4P', start: false }, { k: 'S2T4V6X8Z3B5D7F9H2K4', start: true }, { k: 'QX5T8RWM3KDN7C4P', start: false }]);
is('wrapped by Outlook', K.readLink('https://nam02.safelinks.protection.outlook.com/?url=https%3A%2F%2Fx.web.app%2F%23go%3DQX5T8RWM3KDN7C4P&data=05'), { k: 'QX5T8RWM3KDN7C4P', start: false }); is('an ordinary page is no link', [K.readLink('#list'), K.readLink('#trip-nab'), K.readLink(''), K.readLink('#go=short')], [null, null, null, null]);

/* trips sent without a key, as HR sees them */
const D = 864e5, now = 1798200000000, trip = (dept, ev, more) => Object.assign({ id: dept + '-2027-' + ev, ts: now - 2 * D, on: '2026-12-23', dept, fy: 2027, ev: { id: ev, name: ev.toUpperCase(), city: 'Las Vegas', from: '2027-04-18', to: '2027-04-21', cat: 'broadcast', topics: [] }, roles: [{ r: 'Producer', n: 2 }], pax: 2, amt: { flight: 1000 }, per: 1000, total: 2000, why: 'x' }, more), at = o => Object.fromEntries(Object.entries(o).map(([k, r]) => [r.id, r]));
const teams = at([trip('studio', 'nab'), trip('studio', 'ibc', { temp: true }), trip('design', 'nab', { temp: true, ts: now - 15 * D })]);
const guests = { d1: { at: now - D, items: at([trip('studio', 'nab'), trip('design', 'ibc', { ts: now + 90 * D }), trip('studio', 'sxsw', { s: 'in' }), trip('studio', 'mwc', { s: 'no' }), trip('studio', 'old', { ts: now - 20 * D })]) }, d2: { at: now - 15 * D, items: at([trip('studio', 'late', { ts: now })]) }, d3: { at: now, items: { 'design-2027-nab': trip('studio', 'nab'), x: { a: 1 }, y: 5 } }, d4: { at: now }, d5: null };
const s = K.sort(teams, guests, now); is('real trips are on the desk', Object.keys(s.real), ['studio-2027-nab']); is('the others are in the Temp box, newest first', s.temp.map(t => [t.r.id, t.from]), [['design-2027-ibc', 'd1'], ['studio-2027-ibc', ''], ['studio-2027-nab', 'd1']]);
is('it says when the real one is there already', s.temp.map(t => t.dup), [false, false, true]); is('a wrong clock does not keep a trip for ever', s.temp[0].at, now - D); is('days left', s.temp.map(t => t.left), [13, 12, 12]); is('nothing odd gets through', s.temp.every(t => t.r.total === 2000 && !('s' in t.r)), true);
is('what is older than 14 days goes', s.gone, [['teams/design/trips/design-2027-nab'], ['guests/d1', 'studio-2027-old'], ['guests/d2']]);
{ const g = { d6: { at: now - 40 * D, items: at([trip('studio', 'nab', { ts: now - 40 * D, s: 'in' }), trip('studio', 'ibc', { ts: now - 40 * D, s: 'no' }), trip('studio', 'mwc', { ts: now - 40 * D })]) }, d7: { at: now - 500 * D, items: at([trip('studio', 'nab', { ts: now - 500 * D, s: 'in' })]) }, d8: { at: now - 15 * D, items: { x: 5 } }, d9: { at: now - 15 * D } };
  is('a trip that HR answered stays with its sender for a year, a Temp one does not', K.sort({}, g, now).gone, [['guests/d6', 'studio-2027-mwc'], ['guests/d7'], ['guests/d8'], ['guests/d9']]); }
is('too old to wait any longer?', [K.late(now - 13 * D, now), K.late(now - 15 * D, now)], [false, true]); is('without guests it works too', K.sort(teams, null, now).temp.length, 1); is('and with nothing', K.sort({}, {}, now), { real: {}, temp: [], gone: [] });
is('totals are worked out here, not taken from the sender', K.sort(at([trip('studio', 'nab', { total: 5, per: 1 })]), {}, now).real['studio-2027-nab'].total, 2000);

/* the proof that a key was typed just now */
(async () => {
  const want = crypto.createHash('sha256').update('K7MP4XQD9RTA:abc').digest('hex'); is('the proof is what the rules expect', await K.proof('K7MP4XQD9RTA', 'abc'), want); const n = [K.once(), K.once()]; is('a new number every time', n[0] !== n[1] && n.every(x => /^[a-z0-9]{16,40}$/.test(x)), true);
  console.log('keys: ' + ok + ' of ' + (ok + bad) + ' checks pass'); process.exit(bad ? 1 : 0);
})();
