// the Excel files: what staff send, what HR downloads, and reading both back. Run: node tests/xlsx.test.js [folder to keep the files in]
const assert = require('assert'), fs = require('fs'), path = require('path'); let ok = 0, bad = 0; const jobs = [], t = (n, f) => jobs.push([n, f]);
globalThis.window = globalThis; globalThis.JSZip = require('../js/jszip.min.js');
['data', 'events', 'options', 'cost', 'score', 'feedback', 'setup', 'box', 'template', 'export'].forEach(n => require('../js/' + n + '.js'));
const T = globalThis.TS, D = T.data, C = T.cost, B = T.box, X = T.xlsx, cfg = D.CONFIG, out = process.argv[2];
const role = a => a.map(x => x.n + ' ' + x.r).join(', ');
T.app = { pastOf: () => [], roleText: role };
const ev = id => D.EVENTS.find(e => e.id === id);
const req = (id, ts, dept, evId, roles, o) => {
  const e = ev(evId), pax = roles.reduce((s, x) => s + x.n, 0), p = C.plan(e, { pax }, cfg, '2026-12-25'), amt = {}; C.LINES.forEach(l => { amt[l.key] = C.lineAmt(p, l.key); }); amt.buffer = p.buffer;
  return Object.assign({ id, ts, on: '2026-12-25', dept, fy: 2027, ev: { id: e.id, name: e.name, city: e.city, country: p.country, region: p.region, venue: e.venue, from: e.from, to: e.to, a: e.a || e.from, d: e.d, cat: e.cat, topics: e.topics, st: e.st, url: e.url, img: e.img, sp: false, line: e.line },
    roles, pax, d: p.d, nights: p.nights, days: p.days, out: p.dates.out, back: p.dates.back, cur: p.cur, amt, per: p.perPax, total: p.total, conf: p.conf, book: p.book, picks: p.lines.map(l => ({ k: l.key, t: l.pick.label, b: l.pick.b, u: '' })), gains: ['o1'], stays: ['s1'], goals: ['g1'], why: 'Because it helps. =1+1 & <b> "quoted"\nSecond line.', sel: '{"d":4}', chk: false }, o);
};
const A = [req('r1', 1000, 'studio', 'nab', [{ r: 'Producer', n: 1 }, { r: 'Video editor', n: 2 }]), req('r2', 2000, 'studio', 'bcasia', [{ r: 'Camera operator', n: 4 }])], Z = [req('r3', 3000, 'design', 'aweasia', [{ r: '3D artist', n: 2 }], { ev: { ...req('x', 1, 'design', 'aweasia', []).ev, name: '=HYPERLINK("http://x")' } })];
const F1 = { id: 'past1', rq: '', name: 'Tokyo Game Show', ev: 'tgs', city: 'Tokyo', country: 'Japan', from: '2026-09-17', to: '2026-09-21', mo: false, cat: 'xr', dept: 'studio', x: 4, r: 5, go: 'yes', q: 'more', qk: ['hotel'], note: 'Go on the business days.', at: 1798000000000 };
const by = L => Object.fromEntries(L.map(x => [x.id, x]));
const mine = B.make({ org: '', by: 'p-one1', at: 5000, req: by(A), fb: by([F1]) }), keep = (n, u) => { if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, n), u); } return u; };
const scored = L => L.map(r => Object.assign({}, r, { st: 'new', mo: C.pd(r.ev.from).getMonth(), sc: T.score.score({ dept: r.dept, topics: r.ev.topics, perPax: r.per, gains: r.gains, stays: r.stays, goals: r.goals }, cfg) }));
const desk = B.merge(B.merge({ from: {}, dec: {} }, mine).desk, B.make({ org: '', by: 'p-two2', at: 6000, req: by(Z), fb: {} })).desk; desk.dec = { r1: { s: 'ok', at: 7000 } };

let staff, hr;
t('the staff file reads back exactly', async () => { staff = keep('staff.xlsx', await X.trips(A, cfg, { today: '2026-12-25', dept: 'Studio', fb: [F1], data: mine })); assert.deepStrictEqual(await X.read(staff), JSON.parse(JSON.stringify(mine))); });
t('a file with one trip and no ratings reads back too', async () => { const one = B.make({ org: 'acme', by: 'p-one1', at: 5000, req: by([A[0]]), fb: {} }), u = keep('staff1.xlsx', await X.trips([A[0]], cfg, { today: '2026-12-25', dept: 'Studio', fb: [], data: one })); assert.deepStrictEqual(Object.keys((await X.read(u)).from['p-one1'].req), ['r1']); });
t('ratings alone make a file as well', async () => { const m = B.make({ org: '', by: 'p-one1', at: 5000, req: {}, fb: by([F1]) }), u = keep('staff0.xlsx', await X.trips([], cfg, { today: '2026-12-25', dept: 'Studio', fb: [F1], data: m })); assert.deepStrictEqual(Object.keys((await X.read(u)).from['p-one1'].fb), ['past1']); });
t('the workbook HR downloads reads back too', async () => { const m = B.part(desk, { org: '', at: 8000, ids: ['r1', 'r2', 'r3'], fb: true }); hr = keep('hr.xlsx', await X.build(scored(A.concat(Z)), cfg, { today: '2026-12-25', fy: 'FY27/28', fb: [F1], data: m })); assert.deepStrictEqual(await X.read(hr), JSON.parse(JSON.stringify(m))); });
t('without data there is nothing to read', async () => { const u = await X.build(scored(A), cfg, { today: '2026-12-25', fy: '', fb: [] }); await assert.rejects(X.read(u), e => e.code === 'file'); });
t('other files are refused politely', async () => { const z = new JSZip(); z.file('hello.txt', 'hi'); for (const u of [new Uint8Array(0), new TextEncoder().encode('not a zip'), await z.generateAsync({ type: 'uint8array' })]) await assert.rejects(X.read(u), e => e.code === 'file'); });
t('a file that lost part of its data says so', async () => { const big = Array.from({ length: 40 }, (_, i) => req('b' + i, i + 1, 'studio', 'nab', [{ r: 'Producer', n: 1 }])), m = B.make({ org: '', by: 'p-one1', at: 5000, req: by(big), fb: {} }), u = await X.trips(big, cfg, { today: '2026-12-25', dept: 'Studio', fb: [], data: m }); assert.equal(Object.keys((await X.read(u)).from['p-one1'].req).length, 40);
  const z = await JSZip.loadAsync(u), n = 'xl/worksheets/sheet3.xml', s = await z.file(n).async('string'); assert(/r="A3"/.test(s), 'long enough for two cells'); z.file(n, s.replace(/<c r="A3"[\s\S]*?<\/c>/, '')); await assert.rejects(X.read(await z.generateAsync({ type: 'uint8array' })), e => e.code === 'broken'); });
t('a very large file is refused before it is opened', async () => { await assert.rejects(X.read(new Uint8Array(31e6)), e => e.code === 'big'); });

(async () => { for (const [n, f] of jobs) { try { await f(); ok++; } catch (e) { bad++; console.log('FAIL', n, '|', String((e && e.message) || JSON.stringify(e)).split('\n').slice(0, 7).join(' ')); } } console.log('xlsx: ' + ok + ' of ' + (ok + bad) + ' checks pass'); process.exit(bad ? 1 : 0); })();
