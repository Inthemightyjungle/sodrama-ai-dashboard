// sharing one space between colleagues: what to save, and how two people's changes come together. Run: node tests/share.test.js
const assert = require('assert'); let ok = 0, bad = 0; const t = (n, f) => { try { f(); ok++; } catch (e) { bad++; console.log('FAIL', n, '|', String(e.message).split('\n').slice(0, 8).join(' ')); } };
const H = require('../js/share.js'), clone = x => JSON.parse(JSON.stringify(x));
const draft = { d: 2, picks: { flight: 'sq' }, own: {}, book: null, roles: { Producer: 1 }, gains: ['o1'], stays: [], goals: null, why: 'Because', dept: 'studio' };
t('nothing changed, nothing to save', () => { assert.deepStrictEqual(H.diff(draft, clone(draft)), {}); assert.deepStrictEqual(H.diff({ picks: { a: 1, b: 2 } }, { picks: { b: 2, a: 1 } }), {}); });
t('only the parts that changed', () => { const n = clone(draft); n.why = 'Better'; n.roles.Editor = 2; assert.deepStrictEqual(H.diff(draft, n), { why: 'Better', roles: { Producer: 1, Editor: 2 } }); });
t('a part that is gone is marked as gone', () => { const n = clone(draft); delete n.gains; n.book = undefined; assert.deepStrictEqual(H.diff({ ...draft, off: true }, n), { gains: null, off: null }); });
t('a new draft is saved whole', () => { const d = H.diff(null, draft); assert.equal(d.why, 'Because'); assert(!('goals' in d) && !('book' in d)); });
t('a change laid over the old copy gives the new one', () => { const n = clone(draft); n.why = ''; n.d = 3; delete n.stays; const was = clone(draft), got = H.lay(was, H.diff(draft, n)); assert.deepStrictEqual(H.diff(got, n), {}); assert.deepStrictEqual(was, draft, 'the old copy is left alone'); });
t('two colleagues change different parts of one trip', () => { const a = clone(draft), b = clone(draft); a.why = 'From Ana'; b.roles = { Producer: 2 }; const both = H.lay(H.lay(draft, H.diff(draft, a)), H.diff(draft, b)); assert.equal(both.why, 'From Ana'); assert.deepStrictEqual(both.roles, { Producer: 2 }); });
t('the same trip always gets the same request', () => { assert.equal(H.reqId('studio', 2027, 'nab'), 'studio-2027-nab'); assert.equal(H.reqId('studio', 2027, 'sp-k2x'), 'studio-2027-sp-k2x'); const long = H.reqId('studio', 2027, 'an event/with odd (letters) é'.repeat(9)); assert(/^[A-Za-z0-9_.-]{1,120}$/.test(long), long); });
t('a newer change is always later, even when a clock is slow', () => { assert.equal(H.after(100, 50), 100); assert.equal(H.after(100, 100), 101); assert.equal(H.after(100, 900), 901); assert.equal(H.after(100), 100); });
console.log('share: ' + ok + ' of ' + (ok + bad) + ' checks pass'); process.exit(bad ? 1 : 0);
