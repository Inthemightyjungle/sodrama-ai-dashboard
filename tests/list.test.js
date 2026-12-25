// the travel list: order, adding, arranging, clashes and the text people copy. Expected values are worked out by hand.
const assert=require('assert'); let ok=0,bad=0; const t=(n,f)=>{try{f();ok++}catch(e){bad++;console.log('FAIL',n,'|',String(e.message).split('\n').slice(0,6).join(' '))}};
let L; try{L=require('../js/tlist.js')}catch(e){console.log('tlist.js is missing');process.exit(1)}
const it=(o,at)=>({o,at:at||1,e:{name:'x'}});

// ---- reading what is stored
t('in the order people chose',()=>assert.deepEqual(L.sorted({b:it(2),a:it(1),c:it(3)}).map(x=>x.id),['a','b','c']));
t('two in the same place: the older one first',()=>assert.deepEqual(L.sorted({b:it(1,9),a:it(1,5)}).map(x=>x.id),['a','b']));
t('removed and broken entries are left out',()=>assert.deepEqual(L.sorted({a:it(1),gone:null,odd:'x',num:4,'bad/id':it(2),noplace:{at:3,e:{name:'n'}}}).map(x=>x.id),['a','noplace']));
t('nothing stored, nothing shown',()=>{assert.deepEqual(L.sorted(null),[]);assert.deepEqual(L.sorted(undefined),[])});

// ---- adding many at once
t('new trips go to the end, in the order they were ticked',()=>{const r=L.add({a:it(1),b:it(4)},[{id:'n1',e:{name:'N1'}},{id:'n2',e:{name:'N2'}}],77);assert.equal(r.n,2);assert.equal(r.had,0);assert.deepEqual([r.part.n1.o,r.part.n2.o,r.part.n1.at,r.part.n1.e.name],[5,6,77,'N1'])});
t('trips already there are not added twice or moved',()=>{const r=L.add({a:it(1)},[{id:'a',e:{}},{id:'b',e:{}},{id:'b',e:{}}],1);assert.equal(r.n,1);assert.equal(r.had,1);assert.deepEqual(Object.keys(r.part),['b'])});
t('a trip that was removed can come back',()=>{const r=L.add({a:null},[{id:'a',e:{}}],1);assert.equal(r.n,1);assert.equal(r.part.a.o,1)});

// ---- moving
t('drag the last to the front',()=>assert.deepEqual(L.move(['a','b','c','d'],'d',0),['d','a','b','c']));
t('drag the first to third',()=>assert.deepEqual(L.move(['a','b','c','d'],'a',2),['b','c','a','d']));
t('past the end stays at the end, before the start stays at the start',()=>{assert.deepEqual(L.move(['a','b','c'],'a',9),['b','c','a']);assert.deepEqual(L.move(['a','b','c'],'c',-3),['c','a','b'])});
t('an unknown trip changes nothing',()=>assert.deepEqual(L.move(['a','b'],'zz',0),['a','b']));
t('saving an order writes only what changed',()=>{const p=L.place({a:it(1),b:it(2),c:it(3)},['a','c','b'],()=>null,5);assert.deepEqual(Object.keys(p).sort(),['b','c']);assert.equal(p.c.o,2);assert.equal(p.b.o,3);assert.equal(p.c.at,1,'the day it was added stays')});
t('a sent request takes a place the first time the list is arranged',()=>{const p=L.place({a:it(1)},['r','a'],id=>({name:'From '+id}),9);assert.equal(p.r.o,1);assert.equal(p.r.at,9);assert.equal(p.r.e.name,'From r');assert.equal(p.a.o,2)});

// ---- clashes: the days away overlap, touching on the same day counts
const row=(id,out,back,off)=>({id,out,back,off:!!off});
t('finds trips on the same days',()=>assert.deepEqual(L.clashes([row('a','2027-07-10','2027-07-14'),row('b','2027-07-14','2027-07-18'),row('c','2027-08-01','2027-08-03')]),{a:['b'],b:['a']}));
t('declined trips do not clash',()=>assert.deepEqual(L.clashes([row('a','2027-07-10','2027-07-14'),row('b','2027-07-12','2027-07-18',1)]),{}));
t('three on the same days',()=>assert.deepEqual(L.clashes([row('a','2027-07-01','2027-07-09'),row('b','2027-07-02','2027-07-03'),row('c','2027-07-05','2027-07-06')]),{a:['b','c'],b:['a'],c:['a']}));

// ---- the text for the team: no prices, no names of people
t('one line for each trip',()=>assert.equal(L.text('Studio travel list, FY27/28',[{name:'AWE Asia',city:'Shanghai',when:'14\u201316 Jul 2027',who:'2 AI workflow builders',stat:'With HR'},{name:'NAB Show',city:'Las Vegas',when:'17\u201321 Apr 2027',who:'1 team lead',stat:''}]),
  'Studio travel list, FY27/28\n1. AWE Asia, Shanghai, 14\u201316 Jul 2027. 2 AI workflow builders. With HR\n2. NAB Show, Las Vegas, 17\u201321 Apr 2027. 1 team lead'));
console.log('list rules:',ok,'pass',bad,'fail');process.exit(bad?1:0);
