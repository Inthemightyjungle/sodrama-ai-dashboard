// the check for the web version, step by step, with made-up websites. Run: node tests/rescan.test.js
const assert = require('assert'); let ok = 0, bad = 0; const jobs = []; const t = (n, f) => jobs.push(async () => { try { await f(); ok++; } catch (e) { bad++; console.log('FAIL', n, '|', String(e.stack || e).split('\n').slice(0, 7).join(' ')); } });
const R = require('../tools/rescan.js'), D = TS.data, N = TS.scan, C = TS.cost, NOW = +new Date(2026, 11, 27, 12), DAY = 864e5;
const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], long = (a, b) => { const x = a.split('-'), y = b.split('-'); return `${+x[2]} ${M[x[1] - 1]} - ${+y[2]} ${M[y[1] - 1]} ${y[0]}`; };
const list = () => ({ v: 1, at: 0, found: [], fix: [], scans: {} });
/* answers every step the way a website would. web: what is different on some pages, hits: what a search finds */
async function walk(run, web, hits, says) {
  const log = []; let s; while ((s = await R.next(run)).do !== 'done') {
    log.push(s); assert(log.length < 200, 'it ends');
    if (s.do === 'open') await R.take(run, { results: s.input.urls.map(u => (web || {})[u] || (e => ({ url: u, title: e ? e.name : 'x', excerpts: [e && e.st === 'ok' ? long(e.from, e.to) + ', ' + e.city : 'Welcome'] }))(R.events(run, run.fy).find(e => e.url === u))) });
    else if (s.do === 'search') await R.take(run, { results: hits || [] }); else await R.take(run, says ? says(s.text) : { list: [], new: [] });
  }
  return { log, end: s };
}
t('nothing changed: every website once, in groups of 8, no reading', async () => {
  const run = R.start(list(), {}, { years: [2027], now: NOW }), w = await walk(run), urls = w.log.filter(s => s.do === 'open').flatMap(s => s.input.urls); assert(urls.length > 60); assert.equal(new Set(urls).size, urls.length); assert(w.log.every(s => s.do !== 'open' || s.input.urls.length <= 8 && s.input.objective.length <= 200)); assert(!w.log.some(s => s.do === 'read')); assert.deepStrictEqual(run.list.fix, []); assert.deepStrictEqual(run.list.found, []);
  const look = run.list.scans['look-2027']; assert.equal(look.at, NOW); assert(Object.keys(look.by).length >= urls.length); assert(run.list.scans['2027-games'].at === NOW); assert(/Checked \d+ events\. Nothing has changed\./.test(w.end.text), w.end.text); assert(!('seen-2027' in run.list.scans), 'pages seen stay out of the public file');
});
t('what was checked an hour ago is not checked again', async () => { const a = R.start(list(), {}, { years: [2027], now: NOW }); await walk(a); const b = R.start(a.list, a.notes, { years: [2027], now: NOW + 36e5 }), w = await walk(b); assert.deepStrictEqual(w.log, []); });
t('a clear change', async () => {
  const e = R.events(R.start(list(), {}, { years: [2027], now: NOW }), 2027).find(x => x.id === 'nab'), run = R.start(list(), {}, { years: [2027], now: NOW }), w = await walk(run, { [e.url]: { url: e.url, title: 'NAB Show 2027', excerpts: ['April 10-14, 2027'] } });
  assert.deepStrictEqual(run.list.fix.map(f => [f.id, f.fy, f.set.from, f.was.from, f.at]), [['nab', 2027, '2027-04-10', e.from, '2026-12-27']]); assert(/1 changed/.test(w.end.text)); assert.equal(R.events(run, 2027).find(x => x.id === 'nab').from, '2027-04-10'); assert(!w.log.some(s => s.do === 'read'));
});
t('not clear: one question, and only what stands on the page counts', async () => {
  const e = R.events(R.start(list(), {}, { years: [2027], now: NOW }), 2027).find(x => x.id === 'nab'), web = { [e.url]: { url: e.url, title: 'News', excerpts: ['We meet from April 10 to 14, 2027.'] } }, run = R.start(list(), {}, { years: [2027], now: NOW });
  const w = await walk(run, web, [], text => { assert(/\[nab\]/.test(text)); assert(!/\[ibc\]/.test(text)); return { list: [{ id: 'nab', from: '2027-04-10', to: '2027-04-14', confirmed: true }, { id: 'ibc', from: '2027-04-10', to: '2027-04-14' }], new: [] }; }); assert.equal(w.log.filter(s => s.do === 'read').length, 1); assert.deepStrictEqual(run.list.fix.map(f => f.id), ['nab']);
  const later = R.start(run.list, run.notes, { years: [2027], now: NOW + 8 * DAY }); assert(!(await walk(later, web)).log.some(s => s.do === 'read'), 'never asked twice');
});
t('a new event', async () => {
  const hit = [{ url: 'https://new.kr/', title: 'Seoul Makers Expo 2027', excerpts: ['1-3 September 2027, COEX, Seoul'] }], run = R.start(list(), {}, { years: [2027], now: NOW }), says = () => ({ list: [], new: [{ page: 'A', name: 'Seoul Makers Expo', city: 'Seoul', country: 'Korea', from: '2027-09-01', to: '2027-09-03', confirmed: true, category: 'xr', topics: ['games'], line: 'x', covers: [], gains: [] }] });
  const w = await walk(run, {}, hit, says); assert.deepStrictEqual(run.list.found.map(e => [e.id, e.url, e.live]), [['f-seoul-makers-expo-2027', 'https://new.kr/', true]]); assert(/1 new/.test(w.end.text)); assert.equal(w.log.filter(s => s.do === 'read').length, 1);
  const later = R.start(run.list, run.notes, { years: [2027], now: NOW + 9 * DAY }); assert(!(await walk(later, {}, hit, says)).log.some(s => s.do === 'read'));
});
t('a page that came back empty is opened once more', async () => {
  const run = R.start(list(), {}, { years: [2027], now: NOW }), e = R.events(run, 2027).find(x => x.id === 'nab'), asked = {}, web = new Proxy({}, { get: (o, u) => { asked[u] = (asked[u] || 0) + 1; return u === e.url ? { url: u, title: 'NAB Show', excerpts: asked[u] > 1 ? ['NAB Show 2027, April 10-14, 2027'] : [] } : undefined; } });
  const w = await walk(run, web); assert.equal(asked[e.url], 2); assert(Object.keys(asked).every(u => u === e.url || asked[u] === 1)); assert.deepStrictEqual(run.list.fix.map(f => f.id), ['nab']); assert.equal(w.log.filter(s => s.do === 'open').pop().input.urls.length, 1);
  const never = R.start(list(), {}, { years: [2027], now: NOW }); let k = 0; const w2 = await walk(never, new Proxy({}, { get: (o, u) => u === e.url ? (k++, { url: u, title: 'NAB Show', excerpts: [] }) : undefined })); assert.equal(k, 2, 'and only once more'); assert.equal(never.list.scans['look-2027'].by.nab[1], 'none');
});
t('an answer that is no use is said so, and the step stays', async () => { const run = R.start(list(), {}, { years: [2027], now: NOW }), a = await R.next(run); await assert.rejects(R.take(run, { nothing: 1 })); assert.deepStrictEqual(await R.next(run), a); });
t('it can stop in the middle and go on later', async () => { let run = R.start(list(), {}, { years: [2027], now: NOW }); await R.next(run); await R.take(run, { results: [] }); run = JSON.parse(JSON.stringify(run)); const s = await R.next(run); assert.equal(s.do, 'open'); assert(!(await walk(run)).end.text.includes('NaN')); });
t('the public file holds no names, no teams, no notes', async () => { const run = R.start(list(), {}, { years: [2027], now: NOW }); await walk(run); assert.deepStrictEqual(Object.keys(run.list).sort(), ['at', 'fix', 'found', 'scans', 'v']); });
(async () => { for (const j of jobs) await j(); console.log(ok + ' of ' + (ok + bad) + ' checks pass: the check for the web version'); process.exit(bad ? 1 : 0); })();
