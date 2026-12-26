// Keeps found.json up to date: the list of new events and changes that everyone sees in the web version. Pressing Rescan there loads this file.
// Plain code compares what the events' own websites say with what we have. These are the same rules as behind the Rescan button inside Claude
// (js/scan.js). Only what is different but not clear, and pages about events we do not have, become one short question to answer.
// This script does not go online itself. It says what to open or to search for, and takes the answer from a file:
//   node tools/rescan.js start             begin: this financial year and the next. Or name them: start 2027 2028
//   node tools/rescan.js                   what to do now
//   node tools/rescan.js take answer.json  the answer to that, just as it came
// OPEN and SEARCH are for the web_fetch and web_search tools of the Parallel Search connector (or anything that answers in the same shape).
// At the end it writes found.json, and tools/seen.json with the pages that were seen, so nobody reads them twice. It can stop and go on at any step.
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), at = f => path.join(ROOT, f), DAY = 864e5;
if (!globalThis.window) globalThis.window = globalThis; globalThis.TS = globalThis.TS || {};
['data', 'events', 'options', 'cost', 'scan'].forEach(n => require('../js/' + n + '.js'));
let hook = null; const sample = async () => ({ text: '' }); sample.limits = async () => ({}); sample.json = async p => hook(p);
if (!TS.ui) TS.ui = { safeUrl: u => /^https:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '' };
if (!TS.store) TS.store = { S: { cfg: TS.data.CONFIG }, use: async n => n === 'sample' ? sample : null };
if (!TS.ai) require('../js/ai.js');
const D = TS.data, C = TS.cost, N = TS.scan, AI = TS.ai, plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), copy = x => JSON.parse(JSON.stringify(x));

function start(list, notes, o) { const today = C.ds(new Date(o.now)), y = C.fyOf(today); return { list: copy(list), notes: copy(notes || {}), now: o.now, years: (o.years || [y, y + 1]).slice(), y: null, fy: 0, said: [] }; }
/* every event of one year, with what changed */
function events(run, fy) { return N.year(N.pool(D.EVENTS, D.FOUND.filter(e => !run.list.found.some(x => x.id === e.id)).concat(run.list.found), run.list.fix), fy, C.ds(new Date(run.now)), true); }
function begin(run, fy) {
  const s = run.list.scans, k = s['look-' + fy] || {}, left = C.daysBetween(C.ds(new Date(run.now)), (fy + 1) + '-03-31'); run.fy = fy;
  const L = events(run, fy), by = k.by || {}, due = N.due(L, by, run.now).map(e => e.id), T = left > 100 ? N.fresh(Object.keys(D.TOPICS), s, fy, run.now, 6) : [], jobs = []; for (let i = 0; i < T.length; i += 3) jobs.push(T.slice(i, i + 3));
  run.y = { step: 'look', i: 0, by, round: +k.ar || 0, due, again: {}, had: {}, wide: null, jobs, seen: (run.notes['seen-' + fy] || {}), ask: [], cand: [], chg: [], sure: [], add: [], of: due.length };
}
const pick = (L, ids) => ids.map(id => L.find(e => e.id === id)).filter(Boolean);
/* the group at hand. An event that went off the list in between is passed over */
const group = run => N.batch(run.y.due.map(id => ({ id })), run.y.i, run.y.again).map(x => x.id);
function urlsOf(run) { const y = run.y; return pick(events(run, run.fy), group(run)).map(e => e.url).filter((u, i, a) => !y.had[u] && a.indexOf(u) === i); }
const question = run => ({ fy: run.fy, ask: run.y.ask.slice(0, 8), cand: run.y.cand.slice(0, 10), known: events(run, run.fy) });

/* what to do now: {do: 'open' | 'search' | 'read' | 'done'} */
async function next(run) {
  for (;;) {
    if (!run.y) { if (!run.years.length) return { do: 'done', text: run.said.join('\n') }; begin(run, run.years.shift()); } const y = run.y;
    if (y.step === 'look') { if (y.i < y.due.length) { const urls = urlsOf(run); if (!urls.length) { looked(run, []); continue; } return { do: 'open', input: Object.assign({ urls }, N.openAsk()) }; } y.step = 'around'; y.i = 0; y.wide = run.now - y.round > 6 * DAY ? N.around(events(run, run.fy), y.by, run.now).slice(0, 15).map(e => e.id) : []; }
    if (y.step === 'around') { if (y.i < y.wide.length) return { do: 'search', input: N.eventAsk(pick(events(run, run.fy), y.wide.slice(y.i, y.i + 3))) }; y.step = 'find'; y.i = 0; }
    if (y.step === 'find') { if (y.i < y.jobs.length) return { do: 'search', input: N.topicAsk(y.jobs[y.i], run.fy, Math.floor(run.now / (7 * DAY))) }; y.step = 'read'; }
    if (y.ask.length || y.cand.length) { let text = ''; hook = p => { text = p; throw { code: 'stop' }; }; await AI.read(question(run)).catch(e => { if (e.code !== 'stop') throw e; }); return { do: 'read', text }; }
    finish(run);
  }
}
function change(run, f) { const y = run.y, L = run.list.fix, i = L.findIndex(x => x.id === f.id && x.fy === f.fy), list = f.set.from || f.set.city || f.set.venue || f.set.tk || f.set.off ? y.chg : y.sure; f.at = C.ds(new Date(run.now)); if (i < 0) L.push(f); else L[i] = N.stack(L[i], f); if (!list.includes(f.id)) list.push(f.id); }
function heard(run, e, v, wide) { const y = run.y, r = N.hear(y.by, e, v, wide, run.now, run.fy); if (r.fix) change(run, r.fix); if (r.ask && !y.ask.some(a => a.e.id === e.id)) y.ask.push(r.ask); }
function looked(run, P) { const y = run.y, L = events(run, run.fy); urlsOf(run).forEach(u => { y.had[u] = N.pageOf(P, u); }); const g = group(run); pick(L, g).forEach(e => { const p = y.had[e.url]; if (N.thin(p) && !y.again[e.id]) { y.again[e.id] = 1; y.due.push(e.id); } else heard(run, e, N.judge(e, [p], { known: L }), false); }); Object.keys(y.had).forEach(u => { if (N.thin(y.had[u])) delete y.had[u]; }); y.i += g.length; }
/* the answer to the step at hand */
async function take(run, answer) {
  const s = await next(run), y = run.y, L = events(run, run.fy); if (s.do === 'done') return;
  if (s.do === 'read') {
    if (typeof answer === 'string') answer = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1)); if (!answer || !Array.isArray(answer.list) && !Array.isArray(answer.new)) throw Error('The answer should look like {"list":[],"new":[]}.');
    const q = question(run); hook = () => answer; const r = await AI.read(q); q.ask.forEach(a => { N.heeded(y.by, a); if (r.fix[a.e.id]) change(run, r.fix[a.e.id]); });
    r.got.forEach(e => { if (!run.list.found.some(x => x.id === e.id)) { run.list.found.push(e); y.add.push(e.id); } }); y.ask = y.ask.slice(8); y.cand = y.cand.slice(10); return;
  }
  const raw = Array.isArray(answer) ? { content: answer } : answer, body = raw && (raw.structuredContent || raw.payload || raw), txt = body && Array.isArray(body.content) ? (body.content.find(x => x && x.type === 'text') || {}).text : null, one = txt ? JSON.parse(txt) : body;
  if (!one || !Array.isArray(one.results)) throw Error('That is not an answer to this step: it has no "results".'); const P = AI.pages({ payload: one });
  if (y.step === 'look') looked(run, P);
  else if (y.step === 'around') { pick(L, y.wide.slice(y.i, y.i + 3)).forEach(e => heard(run, e, N.judge(e, P, { found: 1, known: L }), true)); y.i += 3; y.round = run.now; }
  else { const f = N.finds(P, L, y.seen, run.fy, C.ds(new Date(run.now)), y.cand, 60); y.seen = f.seen; f.about.forEach(a => { const e = events(run, run.fy).find(x => x.id === a[0]); if (e) heard(run, e, N.judge(e, [a[1]], { found: 1, known: L }), true); }); y.cand = y.cand.concat(f.L); y.jobs[y.i].forEach(t => { run.list.scans[run.fy + '-' + t] = { at: run.now, n: f.L.length }; }); y.i++; }
}
function finish(run) {
  const y = run.y, fy = run.fy, keep = {}; Object.keys(y.seen).slice(-1500).forEach(k => { keep[k] = y.seen[k]; }); run.notes['seen-' + fy] = keep; if (y.of || y.wide.length) run.list.scans['look-' + fy] = { at: y.of ? run.now : (run.list.scans['look-' + fy] || {}).at || run.now, by: y.by, ar: y.round }; run.list.at = run.now;
  const L = [y.chg.length ? y.chg.length + ' changed (' + y.chg.join(', ') + ')' : '', y.sure.length ? y.sure.length + ' confirmed (' + y.sure.join(', ') + ')' : '', y.add.length ? y.add.length + ' new (' + y.add.join(', ') + ')' : ''].filter(Boolean);
  run.said.push(C.fyLabel(fy) + ': Checked ' + plural(y.of, 'event') + (L.length ? ': ' + L.join(', ') + '.' : '. Nothing has changed.')); run.y = null;
}
/* one event a line, so a change is easy to see on GitHub */
function text(list) { const rows = L => '[' + (L.length ? '\n    ' + L.map(x => JSON.stringify(x)).join(',\n    ') + '\n  ' : '') + ']'; return '{\n  "v": 1,\n  "at": ' + list.at + ',\n  "found": ' + rows(list.found) + ',\n  "fix": ' + rows(list.fix) + ',\n  "scans": {' + Object.keys(list.scans).sort().map(k => '\n    ' + JSON.stringify(k) + ': ' + JSON.stringify(list.scans[k])).join(',') + '\n  }\n}\n'; }

module.exports = { start, next, take, events, text };
if (require.main === module) (async () => {
  const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, HERE = at('tools/.rescan.json'), [cmd, ...rest] = process.argv.slice(2); let run;
  if (cmd === 'start') run = start(read(at('found.json'), { v: 1, at: 0, found: [], fix: [], scans: {} }), read(at('tools/seen.json'), {}), { now: Date.now(), years: rest.length ? rest.map(Number) : null });
  else { run = read(HERE, null); if (!run) { console.log('Nothing is open. Begin with: node tools/rescan.js start'); process.exit(1); } }
  if (cmd === 'take') { const raw = fs.readFileSync(rest[0], 'utf8'); let a; try { a = JSON.parse(raw); } catch (e) { a = raw; } await take(run, a); }
  const s = await next(run);
  if (s.do === 'done') { fs.writeFileSync(at('found.json'), text(run.list)); fs.writeFileSync(at('tools/seen.json'), JSON.stringify(run.notes) + '\n'); fs.rmSync(HERE, { force: true }); console.log('DONE\n' + s.text); return; }
  fs.writeFileSync(HERE, JSON.stringify(run)); console.log({ open: 'OPEN these pages (web_fetch):', search: 'SEARCH (web_search):', read: 'READ and answer with JSON only. Save the answer in a file:' }[s.do] + '\n' + (s.do === 'read' ? s.text : JSON.stringify(s.input)));
})().catch(e => { console.error(e.message || e); process.exit(1); });
