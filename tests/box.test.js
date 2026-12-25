// what travels inside the Excel file, and how the HR desk puts files together. Run: node tests/box.test.js
const assert = require('assert'); let ok = 0, bad = 0;
const t = (n, f) => { try { f(); ok++; } catch (e) { bad++; console.log('FAIL', n, '|', String(e.message).split('\n').slice(0, 7).join(' ')); } };
const js = n => require('../js/' + n); let B;
try { js('data.js'); js('events.js'); js('options.js'); js('cost.js'); js('score.js'); js('feedback.js'); B = js('box.js'); } catch (e) { console.log('box.js is missing or broken:', String(e.message).split('\n')[0]); process.exit(1); }
const clone = x => JSON.parse(JSON.stringify(x));

const amt = { flight: 500, air: 100, train: 0, hotel: 400, loc: 60, tk: 300, per: 500, ins: 50, buffer: 90 }; // adds up to 2000
const req = (id, ts, o) => Object.assign({ id, ts, on: '2026-12-25', dept: 'studio', fy: 2027,
  ev: { id: 'nab', name: 'NAB Show', city: 'Las Vegas', country: 'United States', region: 'US', venue: 'Las Vegas Convention Center', from: '2027-04-03', to: '2027-04-07', a: '2027-04-04', d: 4, cat: 'broadcast', topics: ['broadcast', 'film'], st: 'ok', url: 'https://www.nabshow.com/', img: 'nab-floor', sp: false, line: 'Trade show.' },
  roles: [{ r: 'Producer', n: 1 }, { r: 'Video editor', n: 2 }], pax: 3, d: 4, nights: 5, days: 7, out: '2027-04-02', back: '2027-04-08', cur: 'USD', amt: clone(amt), per: 2000, total: 6000, conf: 71, book: '2027-01-04',
  picks: [{ k: 'flight', t: 'Singapore Airlines', b: 'est', u: 'https://example.com/f' }], gains: ['o1', 'o2'], stays: ['s1'], goals: ['g3'], why: 'We want to compare cameras.', sel: '{"d":4}', chk: false }, o);
const rate = (id, at, o) => Object.assign({ id, name: 'Hongqiao Tech Week', ev: 'hqtw', city: 'Shanghai', country: 'China', from: '2026-11-19', to: '2026-11-23', cat: 'ai', dept: 'studio', x: 4, r: 5, go: 'yes', q: 'ok', qk: [], note: 'Go on day two.', at }, o);
const by = L => Object.fromEntries(L.map(x => [x.id, x]));
const file = (who, at, reqs, rates, o) => Object.assign({ app: 'travel-scan', v: 1, org: 'acme', at, from: { [who]: { at, req: by(reqs || []), fb: by(rates || []) } }, dec: {} }, o);
const desk = () => ({ from: {}, dec: {} });
const ids = d => Object.values(d.from).flatMap(p => Object.keys(p.req)).sort();

// ---- reading a file: nothing in it is trusted
t('a good request comes through unchanged', () => assert.deepStrictEqual(B.read(file('p-one1', 5, [req('r1', 1)])).from['p-one1'].req.r1, req('r1', 1)));
t('something else entirely is refused', () => { for (const x of [null, 7, 'x', [], {}, { app: 'other', v: 1 }, { app: 'travel-scan' }]) assert.throws(() => B.read(x), e => e.code === 'file', JSON.stringify(x)); });
t('a file from a newer app says so', () => assert.throws(() => B.read(file('p-one1', 5, [], [], { v: 2 })), e => e.code === 'newer'));
t('a request with a broken heart is left out, the rest stays', () => {
  const wrong = [{ ev: null }, { ev: { ...req('x', 1).ev, from: 'soon' } }, { ev: { ...req('x', 1).ev, cat: 'party' } }, { ev: { ...req('x', 1).ev, id: '<b>' } }, { dept: 7 }, { roles: [], pax: 0 }, { roles: 'all', pax: 'three' }, { fy: 'x' }, { ts: 'now' }, { amt: null }];
  const f = file('p-one1', 5, [req('good', 1), ...wrong.map((o, i) => req('w' + i, 1, o))]); assert.deepStrictEqual(Object.keys(B.read(f).from['p-one1'].req), ['good']);
});
t('bad ids and people are left out', () => { const f = file('p-one1', 5, [req('r1', 1)]); f.from['p-one1'].req['../x'] = req('../x', 1); f.from['<img>'] = { at: 1, req: by([req('r2', 1)]), fb: {} }; f.from.__proto__x = 3; const g = B.read(f); assert.deepStrictEqual(Object.keys(g.from), ['p-one1']); assert.deepStrictEqual(Object.keys(g.from['p-one1'].req), ['r1']); });
t('links must be https, choices must be known, text has a length', () => {
  const g = B.read(file('p-one1', 5, [req('r1', 1, { ev: { ...req('x', 1).ev, url: 'javascript:alert(1)', img: '../../x', topics: ['film', 'zzz'], name: 'N'.repeat(300) }, gains: ['o1', 'nope', 7], why: 'w'.repeat(9000), picks: [{ k: 'flight', t: 5, b: 'zz', u: 'http://x' }, { k: 'yacht', t: 'a', b: 'est', u: '' }], cur: '<b>', extra: 'x' })])).from['p-one1'].req.r1;
  assert.equal(g.ev.url, ''); assert.equal(g.ev.img, ''); assert.deepStrictEqual(g.ev.topics, ['film']); assert.equal(g.ev.name.length, 80); assert.deepStrictEqual(g.gains, ['o1']); assert.equal(g.why.length, 1500); assert.deepStrictEqual(g.picks, [{ k: 'flight', t: '', b: 'est', u: '' }]); assert.equal(g.cur, 'SGD'); assert(!('extra' in g));
});
t('the money is added up again, never taken on trust', () => { const g = B.read(file('p-one1', 5, [req('r1', 1, { per: 5, total: 1 })])).from['p-one1'].req.r1; assert.equal(g.per, 2000); assert.equal(g.total, 6000); });
t('the headcount follows the roles', () => { const g = B.read(file('p-one1', 5, [req('r1', 1, { roles: [{ r: 'Producer', n: 2 }], pax: 9 })])).from['p-one1'].req.r1; assert.equal(g.pax, 2); assert.equal(g.total, 4000); });
t('ratings go through the same check as always', () => { const g = B.read(file('p-one1', 5, [], [rate('t1', 3), rate('t2', 3, { x: 9 })])).from['p-one1'].fb; assert.deepStrictEqual(Object.keys(g), ['t1']); });
t('only real decisions are read', () => assert.deepStrictEqual(B.read(file('p-one1', 5, [], [], { dec: { r1: { s: 'ok', at: 9 }, r2: { s: 'yes', at: 9 }, r3: 'ok', '../x': { s: 'ok', at: 1 } } })).dec, { r1: { s: 'ok', at: 9 } }));

// ---- the HR desk
t('two people, two files, one desk', () => { let d = desk(), a = B.merge(d, B.read(file('p-one1', 10, [req('r1', 1), req('r2', 2)]))), b = B.merge(a.desk, B.read(file('p-two2', 11, [req('r3', 3)]))); assert.deepStrictEqual(ids(b.desk), ['r1', 'r2', 'r3']); assert.deepStrictEqual(a.n, { added: 2, updated: 0, same: 0, gone: 0, rated: 0, old: 0 }); assert.equal(b.n.added, 1); });
t('the same file twice changes nothing', () => { const f = B.read(file('p-one1', 10, [req('r1', 1)])), a = B.merge(desk(), f), b = B.merge(a.desk, f); assert.deepStrictEqual(b.desk, a.desk); assert.deepStrictEqual(b.n, { added: 0, updated: 0, same: 1, gone: 0, rated: 0, old: 0 }); });
t('a newer file from the same person replaces the older one', () => {
  const a = B.merge(desk(), B.read(file('p-one1', 10, [req('r1', 1), req('r2', 2)]))), b = B.merge(a.desk, B.read(file('p-one1', 20, [req('r1', 15, { why: 'Changed.' }), req('r4', 16)])));
  assert.deepStrictEqual(ids(b.desk), ['r1', 'r4']); assert.equal(b.desk.from['p-one1'].req.r1.why, 'Changed.'); assert.deepStrictEqual(b.n, { added: 1, updated: 1, same: 0, gone: 1, rated: 0, old: 0 });
});
t('an older file added late is ignored', () => { const a = B.merge(desk(), B.read(file('p-one1', 20, [req('r1', 15)]))), b = B.merge(a.desk, B.read(file('p-one1', 10, [req('r1', 1), req('r2', 2)]))); assert.deepStrictEqual(b.desk, a.desk); assert.equal(b.n.old, 1); assert.equal(b.n.added, 0); });
t('something HR took off comes back with the same file', () => { const f = B.read(file('p-one1', 10, [req('r1', 1), req('r2', 2)])), a = B.merge(desk(), f), d = B.drop(a.desk, 'r1'); assert.deepStrictEqual(ids(d), ['r2']); assert.deepStrictEqual(ids(a.desk), ['r1', 'r2']); const b = B.merge(d, f); assert.deepStrictEqual(ids(b.desk), ['r1', 'r2']); assert.equal(b.n.added, 1); });
t('one HR person opens another one\u2019s combined file', () => {
  const mine = B.merge(desk(), B.read(file('p-one1', 10, [req('r1', 1), req('r2', 2)]))).desk;
  const theirs = { app: 'travel-scan', v: 1, org: 'acme', at: 30, part: true, from: { 'p-one1': { at: 20, req: by([req('r1', 15)]), fb: {} }, 'p-two2': { at: 11, req: by([req('r3', 3)]), fb: {} } }, dec: { r1: { s: 'ok', at: 29 } } };
  const b = B.merge(mine, B.read(theirs)); assert.deepStrictEqual(ids(b.desk), ['r1', 'r2', 'r3'], 'a part never takes anything away'); assert.equal(b.desk.from['p-one1'].req.r1.ts, 15); assert.equal(b.desk.dec.r1.s, 'ok'); assert.deepStrictEqual(b.n, { added: 1, updated: 1, same: 0, gone: 0, rated: 0, old: 0 });
});
t('a combined file never brings back an older version', () => { const mine = B.merge(desk(), B.read(file('p-one1', 20, [req('r1', 15)]))).desk, b = B.merge(mine, B.read({ app: 'travel-scan', v: 1, org: 'acme', at: 30, part: true, from: { 'p-one1': { at: 10, req: by([req('r1', 1)]), fb: {} } }, dec: {} })); assert.equal(b.desk.from['p-one1'].req.r1.ts, 15); assert.equal(b.n.same, 1); });
t('the later decision wins', () => { const d = { from: {}, dec: { r1: { s: 'ok', at: 50 }, r2: { s: 'ok', at: 5 } } }, b = B.merge(d, B.read(file('p-one1', 60, [], [], { dec: { r1: { s: 'no', at: 40 }, r2: { s: 'hold', at: 40 } } }))); assert.equal(b.desk.dec.r1.s, 'ok'); assert.equal(b.desk.dec.r2.s, 'hold'); });
t('ratings are counted once and updated', () => { const a = B.merge(desk(), B.read(file('p-one1', 10, [], [rate('t1', 3)]))); assert.equal(a.n.rated, 1); const b = B.merge(a.desk, B.read(file('p-one1', 20, [], [rate('t1', 15, { x: 2 })]))); assert.equal(b.n.rated, 1); assert.equal(b.desk.from['p-one1'].fb.t1.x, 2); assert.equal(B.merge(b.desk, B.read(file('p-one1', 21, [], [rate('t1', 15, { x: 2 })]))).n.rated, 0); });
t('merging does not touch what was passed in', () => { const d = desk(), f = B.read(file('p-one1', 10, [req('r1', 1)])), was = clone([d, f]); B.merge(d, f); assert.deepStrictEqual([d, f], was); });
t('my own requests on this desk are not doubled', () => { const b = B.merge(desk(), B.read(file('p-me00', 10, [req('r1', 1)])), 'p-me00'); assert.deepStrictEqual(ids(b.desk), []); assert.equal(b.n.same, 1); });

// ---- making a file
t('a staff file holds everything that person sent, and nothing that names them', () => { const m = B.make({ org: 'acme', by: 'p-one1', at: 99, req: by([req('r1', 1)]), fb: by([rate('t1', 3)]) }); assert.deepStrictEqual(B.read(clone(m)), clone(m)); assert.deepStrictEqual(Object.keys(m.from), ['p-one1']); assert(!m.part); });
t('a combined file holds only the rows on show', () => { const d = B.merge(B.merge(desk(), B.read(file('p-one1', 10, [req('r1', 1), req('r2', 2)]))).desk, B.read(file('p-two2', 11, [req('r3', 3)], [rate('t1', 3)]))).desk; d.dec = { r1: { s: 'ok', at: 12 }, r3: { s: 'no', at: 12 } }; const m = B.part(d, { org: 'acme', at: 50, ids: ['r1'] }); assert.deepStrictEqual(ids(m), ['r1']); assert.deepStrictEqual(m.dec, { r1: { s: 'ok', at: 12 } }); assert.equal(m.part, true); assert(!JSON.stringify(m).includes('r3')); assert.deepStrictEqual(Object.keys(m.from), ['p-one1']); });

// ---- turning it into cells and back
t('cells hold plain text that survives Excel', () => { const o = { a: 'caf\u00e9 \u4e0a\u6d77 _x000D_ <b> "q" \n', b: 'x'.repeat(70000) }, c = B.cells(o); assert(c.every(x => x.length <= 30000)); assert(c.every(x => /^[\x20-\x7e]*$/.test(x))); assert(!/_x/i.test(c.join(''))); assert(c.every(x => x === x.trim())); assert.deepStrictEqual(B.uncells(c), o); });
t('a file with spaces at every split still comes back whole', () => { const o = { b: ' '.repeat(90000) + 'end' }; assert.deepStrictEqual(B.uncells(B.cells(o)), o); });
t('damaged cells say so', () => { const c = B.cells(file('p-one1', 10, [req('r1', 1)])); for (const x of [[], ['{'], c.concat('x'), [c[0].slice(5)]]) assert.throws(() => B.uncells(x), e => e.code === 'broken'); });

console.log('box: ' + ok + ' of ' + (ok + bad) + ' checks pass'); process.exit(bad ? 1 : 0);
