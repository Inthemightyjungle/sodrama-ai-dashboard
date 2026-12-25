/* Who may do what. The same cases run on the small checker here (rules.test.js) and on Firebase's emulator (emulator.mjs).
   Each case: [what it shows, who, operation, path, data, allowed?]. NOW stands for the server's own clock. */
'use strict';
const NOW = { now: true }, person = (email, role, team, more) => Object.assign({ email, role, team, added: 1, addedBy: 'owner@example.com' }, more);
const trip = (id, dept, more) => Object.assign({ id, dept, ts: 5, fy: 2027, ev: { id: 'nab', name: 'NAB Show' }, pax: 2, total: 9000, why: 'We need to see the new cameras before we buy.', roles: [{ r: 'Producer / director', n: 2 }] }, more);
const SEED = {
  'people/owner@example.com': person('owner@example.com', 'hr', 'studio', { owner: true }),
  'people/hr@example.com': person('hr@example.com', 'hr', ''),
  'people/ana@example.com': person('ana@example.com', 'staff', 'studio'),
  'people/ben@example.com': person('ben@example.com', 'staff', 'studio'),
  'people/dee@example.com': person('dee@example.com', 'staff', 'design'),
  'people/new@example.com': person('new@example.com', 'staff', ''),
  'app/setup': { j: '{}', at: 1 }, 'app/config': { j: '{}', at: 2 },
  'past/ibc': { id: 'ibc', name: 'IBC', from: '2026-09-10', to: '2026-09-13', d: [{ id: 'studio' }] },
  'feedback/uid-ana': { items: { ibc: { x: 5, r: 4 }, nab: { x: 3, r: 3 } } },
  'teams/studio/lists/2027': { items: { nab: { o: 1, at: 1 } } },
  'teams/studio/drafts/2027.nab': { t: 1, why: 'Because', roles: { Producer: 1 } },
  'teams/studio/notes/focus': { pts: ['Faster sets'], at: 1 },
  'teams/studio/trips/studio-2027-nab': trip('studio-2027-nab', 'studio'),
  'teams/studio/answers/studio-2027-nab': { dept: 'studio', s: 'ok', at: 9 },
  'teams/design/trips/design-2027-nab': trip('design-2027-nab', 'design'),
};
const who = (name, verified) => ({ uid: 'uid-' + name, email: name + '@example.com', verified: verified !== false });
const OWNER = who('owner'), HR = who('hr'), ANA = who('ana'), BEN = who('ben'), DEE = who('dee'), NEW = who('new'), OUT = who('stranger'), HALF = who('ana', false), NOBODY = null, CAPS = { uid: 'uid-ana', email: 'Ana@Example.com', verified: true };
const add = (email, more) => Object.assign({ email, role: 'staff', team: 'design', added: NOW, addedBy: 'hr@example.com' }, more);
const chg = more => Object.assign({ changed: NOW, changedBy: 'hr@example.com' }, more);
const S = 'teams/studio/';

/* op "set" replaces a document, "put" changes the given fields, "get", "list" and "del" are what they say */
const CASES = [];
const yes = (n, w, op, p, d) => CASES.push([n, w, op, p, d, true]), no = (n, w, op, p, d) => CASES.push([n, w, op, p, d, false]);

/* strangers */
for (const [n, w] of [['nobody signed in', NOBODY], ['a stranger', OUT], ['someone who has not confirmed their email', HALF]]) {
  for (const p of ['app/setup', 'app/config', 'past/ibc', 'feedback/uid-ana', S + 'lists/2027', S + 'drafts/2027.nab', S + 'notes/focus', S + 'trips/studio-2027-nab', S + 'answers/studio-2027-nab', 'people/owner@example.com']) no(n + ' cannot read ' + p, w, 'get', p);
  for (const p of ['people', 'past', 'feedback', S + 'lists', S + 'drafts', S + 'trips', '*/trips', '*/answers']) no(n + ' cannot list ' + p, w, 'list', p);
  no(n + ' cannot add themselves', w, 'set', 'people/stranger@example.com', { email: 'stranger@example.com', role: 'hr', team: 'studio', added: NOW, addedBy: 'stranger@example.com' });
  no(n + ' cannot send a trip', w, 'set', S + 'trips/x', trip('x', 'studio')); no(n + ' cannot change the setup', w, 'set', 'app/setup', { j: '{}', at: 3 });
}
yes('a stranger may learn that they are not on the list', OUT, 'get', 'people/stranger@example.com'); no('but not before confirming the email', { ...OUT, verified: false }, 'get', 'people/stranger@example.com');
yes('capitals in the email do not matter', CAPS, 'get', 'people/ana@example.com'); yes('and open the same space', CAPS, 'get', S + 'lists/2027');

/* staff, in their own department */
for (const p of ['app/setup', 'app/config', 'past/ibc', 'feedback/uid-ana', S + 'lists/2027', S + 'drafts/2027.nab', S + 'notes/focus', S + 'trips/studio-2027-nab', S + 'answers/studio-2027-nab', 'people/ben@example.com']) yes('staff can read ' + p, BEN, 'get', p);
for (const p of ['past', 'feedback', S + 'lists', S + 'drafts', S + 'trips', S + 'answers']) yes('staff can list ' + p, BEN, 'list', p);
yes('a colleague can add to the shared list', BEN, 'put', S + 'lists/2027', { items: { ibc: { o: 2, at: 2 } } }); yes('start next year\u2019s list', BEN, 'set', S + 'lists/2028', { items: { nab: { o: 1, at: 1 } } });
yes('carry on with a colleague\u2019s draft', BEN, 'put', S + 'drafts/2027.nab', { why: 'A better reason', t: 2 }); yes('start a draft', BEN, 'set', S + 'drafts/sp-k2x', { t: 1, d: 2, ev: { name: 'Something' }, roles: {} }); yes('throw a draft away', BEN, 'del', S + 'drafts/2027.nab');
yes('change the focus', BEN, 'set', S + 'notes/focus', { pts: ['Two'], brief: '', topics: [], words: [], ai: false, at: 3 });
yes('send a trip', BEN, 'set', S + 'trips/studio-2027-ibc', trip('studio-2027-ibc', 'studio')); yes('update a trip a colleague sent', BEN, 'set', S + 'trips/studio-2027-nab', trip('studio-2027-nab', 'studio', { ts: 9, pax: 3 })); yes('withdraw it', BEN, 'del', S + 'trips/studio-2027-nab');
yes('rate a trip', BEN, 'set', 'feedback/uid-ben', { items: { ibc: { x: 4, r: 4 } } }); yes('change their own rating', ANA, 'put', 'feedback/uid-ana', { items: { ibc: { x: 1, r: 4 } } });
yes('note when they opened the app', BEN, 'put', 'people/ben@example.com', { seen: NOW });

/* staff, everywhere else */
for (const p of ['lists/2027', 'drafts/2027.nab', 'notes/focus', 'trips/studio-2027-nab', 'answers/studio-2027-nab']) { no('another department cannot read ' + p, DEE, 'get', S + p); no('nor someone without a department ' + p, NEW, 'get', S + p); }
for (const p of [S + 'lists', S + 'drafts', S + 'trips', S + 'answers', '*/trips', '*/answers', 'people']) no('another department cannot list ' + p, DEE, 'list', p);
no('nor add to its list', DEE, 'put', S + 'lists/2027', { items: { ibc: { o: 2, at: 2 } } }); no('nor touch its drafts', DEE, 'put', S + 'drafts/2027.nab', { why: 'x', t: 2 }); no('nor delete them', DEE, 'del', S + 'drafts/2027.nab'); no('nor send trips in its name', DEE, 'set', S + 'trips/y', trip('y', 'studio')); no('nor withdraw them', DEE, 'del', S + 'trips/studio-2027-nab');
no('a trip cannot claim another department', BEN, 'set', S + 'trips/y', trip('y', 'design')); no('nor another id', BEN, 'set', S + 'trips/y', trip('z', 'studio')); no('nor nobody going', BEN, 'set', S + 'trips/y', trip('y', 'studio', { pax: 0 })); no('nor a price below zero', BEN, 'set', S + 'trips/y', trip('y', 'studio', { total: -5 })); no('nor a book instead of a reason', BEN, 'set', S + 'trips/y', trip('y', 'studio', { why: 'x'.repeat(1501) }));
no('staff cannot approve', BEN, 'set', S + 'answers/studio-2027-nab', { dept: 'studio', s: 'ok', at: 10 }); no('nor clear an answer', BEN, 'del', S + 'answers/studio-2027-nab');
no('staff cannot change the setup', BEN, 'set', 'app/config', { j: '{}', at: 3 }); no('nor reset it', BEN, 'del', 'app/config'); no('nor the past trips', BEN, 'set', 'past/x', { id: 'x', name: 'X' }); no('nor remove one', BEN, 'del', 'past/ibc');
no('staff cannot make themselves HR', BEN, 'put', 'people/ben@example.com', { role: 'hr', changed: NOW, changedBy: 'ben@example.com' }); no('nor move department', BEN, 'put', 'people/ben@example.com', { team: 'design', changed: NOW, changedBy: 'ben@example.com' }); no('nor slip it in with the visit note', BEN, 'put', 'people/ben@example.com', { seen: NOW, team: 'design' }); no('nor add friends', BEN, 'set', 'people/pal@example.com', add('pal@example.com', { addedBy: 'ben@example.com' })); no('nor remove colleagues', BEN, 'del', 'people/ana@example.com'); no('nor see who is on the list', BEN, 'get', 'people/ana@example.com');
no('nor write someone else\u2019s rating', BEN, 'put', 'feedback/uid-ana', { items: { ibc: { x: 1, r: 1 } } }); no('nor remove it', BEN, 'put', 'feedback/uid-ana', { items: { ibc: null } });
no('no extra fields with a rating', BEN, 'set', 'feedback/uid-ben', { items: {}, note: 'hi' }); no('nor hundreds of them', BEN, 'set', 'feedback/uid-ben', { items: Object.fromEntries(Array.from({ length: 301 }, (x, i) => ['t' + i, { x: 1, r: 1 }])) });
no('no extra fields on a list', BEN, 'put', S + 'lists/2027', { note: 'hi' }); no('nor a list for a made-up year', BEN, 'set', S + 'lists/soon', { items: {} }); no('nor extra fields on a draft', BEN, 'put', S + 'drafts/2027.nab', { t: 2, secret: 1 }); no('nor any other document', BEN, 'set', S + 'notes/diary', { pts: [], at: 1 }); no('nor any other collection', BEN, 'set', 'notes/x', { a: 1 }); no('nor in the department', BEN, 'set', S + 'files/x', { a: 1 }); no('nor read one', BEN, 'list', S + 'files');

/* HR */
for (const p of ['people', 'past', 'feedback', '*/trips', '*/answers', S + 'trips', S + 'answers']) yes('HR can list ' + p, HR, 'list', p);
for (const p of ['lists/2027', 'drafts/2027.nab', 'notes/focus']) no('HR cannot read what a department is still planning: ' + p, HR, 'get', S + p); no('nor list the drafts', HR, 'list', S + 'drafts'); no('nor every draft at once', HR, 'list', '*/drafts'); no('nor every list at once', HR, 'list', '*/lists');
for (const s of ['ok', 'hold', 'no', 'new']) yes('HR can answer: ' + s, HR, 'set', S + 'answers/studio-2027-nab', { dept: 'studio', s, at: 10 }); no('but not with anything else', HR, 'set', S + 'answers/studio-2027-nab', { dept: 'studio', s: 'maybe', at: 10 }); no('nor for the wrong department', HR, 'set', S + 'answers/x', { dept: 'design', s: 'ok', at: 10 }); no('nor with a note about a person', HR, 'set', S + 'answers/x', { dept: 'studio', s: 'ok', at: 10, by: 'me' });
no('HR cannot rewrite a request', HR, 'set', S + 'trips/studio-2027-nab', trip('studio-2027-nab', 'studio', { total: 1 })); yes('but can clear one', HR, 'del', S + 'trips/studio-2027-nab');
yes('HR can change the setup', HR, 'set', 'app/config', { j: '{"a":1}', at: 3 }); yes('load a new one', HR, 'set', 'app/setup', { j: '{"a":1}', at: 3 }); yes('reset the changes', HR, 'del', 'app/config'); no('but not lose the setup', HR, 'del', 'app/setup'); no('nor file it under another name', HR, 'set', 'app/other', { j: '{}', at: 3 }); no('nor save something else in it', HR, 'set', 'app/setup', { j: { a: 1 }, at: 3 });
yes('HR can add a past trip', HR, 'set', 'past/nab-26', { id: 'nab-26', name: 'NAB Show', from: '2026-04-18', to: '2026-04-22', d: [] }); yes('and remove one', HR, 'del', 'past/ibc'); yes('and take a rating away', HR, 'put', 'feedback/uid-ana', { items: { ibc: null } }); no('but not change one', HR, 'put', 'feedback/uid-ana', { items: { ibc: { x: 5, r: 5 } } }); no('nor add one for someone', HR, 'put', 'feedback/uid-ana', { items: { zzz: { x: 5, r: 5 } } });
yes('HR can add someone', HR, 'set', 'people/pal@example.com', add('pal@example.com')); yes('as HR', HR, 'set', 'people/pal@example.com', add('pal@example.com', { role: 'hr', team: '' })); no('but not as owner', HR, 'set', 'people/pal@example.com', add('pal@example.com', { owner: true })); no('nor under another address', HR, 'set', 'people/pal@example.com', add('other@example.com')); no('nor without an address', HR, 'set', 'people/pal', add('pal')); no('nor in someone else\u2019s name', HR, 'set', 'people/pal@example.com', add('pal@example.com', { addedBy: 'owner@example.com' })); no('nor with a made-up date', HR, 'set', 'people/pal@example.com', add('pal@example.com', { added: 5 })); no('nor with a phone number', HR, 'set', 'people/pal@example.com', add('pal@example.com', { phone: '1' })); no('nor with a role that does not exist', HR, 'set', 'people/pal@example.com', add('pal@example.com', { role: 'boss' }));
yes('HR can move someone', HR, 'put', 'people/ana@example.com', chg({ team: 'design' })); yes('make them HR', HR, 'put', 'people/ana@example.com', chg({ role: 'hr' })); yes('remove them', HR, 'del', 'people/ana@example.com'); yes('and set their own department', HR, 'put', 'people/hr@example.com', chg({ team: 'studio' }));
no('HR cannot lock themselves out', HR, 'put', 'people/hr@example.com', chg({ role: 'staff' })); no('nor remove themselves', HR, 'del', 'people/hr@example.com'); no('nor demote the owner', HR, 'put', 'people/owner@example.com', chg({ role: 'staff' })); no('nor remove the owner', HR, 'del', 'people/owner@example.com'); yes('but can move the owner\u2019s department', HR, 'put', 'people/owner@example.com', chg({ team: 'design' })); no('nor make someone the owner', HR, 'put', 'people/ana@example.com', chg({ owner: true })); no('nor change an address', HR, 'put', 'people/ana@example.com', chg({ email: 'x@example.com' }));
yes('the owner can make HR staff again', OWNER, 'put', 'people/hr@example.com', { role: 'staff', changed: NOW, changedBy: 'owner@example.com' });
module.exports = { SEED, CASES, NOW };
