import test from 'node:test';
import assert from 'node:assert/strict';
import { createTravel, allOpen, TIMING } from '../travel.js';

const stones = [
  {id:'town',name:'主城',gate:'轉移門',stone:[0,0],arrive:[0,4],open:true},
  {id:'harbor',name:'漁港',stone:[-300,0],arrive:[-298,0],open:true},
  {id:'ruins',name:'舊城',stone:[200,50],arrive:[200,48],open:false},
  {id:'yard',name:'訓練場',stone:[50,-50],arrive:[50,-48],open:true,always:true},
  {id:'bank',name:'堤道',stone:[100,100],arrive:[100,98],open:true,visit:true}
];
function memory(entries = {}) {
  const items = new Map(Object.entries(entries));
  return {items,writes:0,getItem:k => items.get(k) ?? null,setItem(k,v) { this.writes++; items.set(k,v); }};
}
function setup(options = {}) {
  const walked = new Set(['town']), player = {point:[0,4]}, moves = [];
  const travel = createTravel({stones,at:() => player.point,unlocked:p => walked.has(p.id),move(p) { moves.push(p.id); player.point = p.arrive; },...options});
  return {travel,walked,player,moves};
}
const settle = () => new Promise(setImmediate);
async function run(travel, seconds, dt = 1/60) { for (let t=0;t<seconds;t+=dt) { travel.step(dt); await settle(); } }

test('a stone works once unlocked, the yard always, and the player is told once', async () => {
  const {travel,walked} = setup(), ids = () => travel.view().points.map(p => p.id);
  assert.deepEqual(ids(),['town','yard']);
  assert.equal(travel.request('harbor'),'還沒走到過這裡');
  walked.add('harbor');
  travel.step(.1);
  assert.equal(travel.view().notice,'路石記住你了：漁港');
  await run(travel,TIMING.reading+.1,.1);
  assert.equal(travel.view().notice,'');
  assert.deepEqual(ids(),['town','harbor','yard']);
  assert.equal(travel.view().points[0].name,'轉移門');
});

test('a visit stone unlocks when the player comes near and is remembered in the store', () => {
  const store = memory(), first = setup({store,key:'f:stops'});
  assert.equal(first.travel.usable('bank'),false);
  first.player.point = [103,100];
  first.travel.step(.1);
  assert.equal(first.travel.usable('bank'),true);
  assert.equal(store.items.get('f:stops'),'["bank"]');
  assert.equal(setup({store,key:'f:stops'}).travel.usable('bank'),true);
  for (const broken of [memory({'f:stops':'{oops'}),{getItem() { throw Error(); },setItem() { throw Error(); }}]) {
    const g = setup({store:broken,key:'f:stops'});
    g.player.point = [100,100]; g.travel.step(.1);
    assert.equal(g.travel.usable('bank'),true);
  }
});

test('?travel=all and review open every stone and never save', async () => {
  assert.equal(allOpen('?travel=all'),true);
  assert.equal(allOpen('?travel=1'),false);
  const store = memory(), {travel,moves,player} = setup({all:true,store});
  for (const id of ['harbor','bank','yard']) assert.ok(travel.usable(id),id);
  assert.equal(travel.request('ruins'),'這裡尚未開放');
  player.point = [100,100];
  travel.step(.1);
  assert.equal(store.writes,0);
  const review = setup({review:true});
  assert.equal(review.travel.request('ruins'),'');
  await run(review.travel,.6);
  assert.deepEqual(review.moves,['ruins']);
  assert.equal(moves.length,0);
});

test('with record the stones walked to are kept even while all are open', () => {
  const store = memory(), g = setup({all:true,record:true,store,key:'f:stops'});
  g.player.point = [100,100];
  g.travel.step(.1);
  assert.equal(store.items.get('f:stops'),'["bank"]');
  assert.equal(g.travel.view().notice,'');
});

test('home leads to the gate whatever stands against travelling, also from another stone', async () => {
  const g = setup({busy:() => 'boss'});
  g.player.point = [50,-48];
  g.travel.step(.1);
  g.travel.home();
  g.travel.recall();
  await run(g.travel,.6);
  assert.deepEqual(g.moves,['town']);
});

test('a trip lasts half a second at any frame rate and moves once in full darkness', async () => {
  for (const rate of [30,60,144]) {
    const {travel,moves,walked} = setup();
    walked.add('harbor');
    assert.equal(travel.request('harbor'),'');
    let frames = 0, seen = null;
    while (travel.moving && frames < 999) {
      const before = travel.view().dark;
      travel.step(1/rate);
      await settle();
      if (moves.length && seen === null) seen = before;
      frames++;
    }
    assert.ok(Math.abs(frames/rate-.5) <= 1/rate+1e-9,rate+' FPS');
    assert.deepEqual(moves,['harbor']);
    assert.equal(seen,1);
    assert.equal(travel.view().dark,0);
  }
});

test('every refusal gives its own text and nothing moves; a busy trip refuses another', () => {
  let code = '';
  const {travel,moves} = setup({busy:() => code});
  const texts = {duel:'決鬥中不能傳送',boss:'守層戰中不能傳送',down:'倒下時不能傳送',cargo:'現在不能傳送'};
  for (code in texts) { assert.equal(travel.request('yard'),texts[code]); assert.equal(travel.view().blocked,texts[code]); }
  code = '';
  assert.equal(travel.request('town'),'你已經在這裡');
  for (const id of ['ruins','nowhere',undefined]) assert.equal(travel.request(id),'這裡尚未開放');
  assert.equal(travel.request('yard'),'');
  assert.equal(travel.request('yard'),'正在傳送');
  assert.equal(travel.warp(),'正在傳送');
  assert.equal(moves.length,0);
  const custom = setup({busy:() => 'duel',reasons:{duel:'Duel in progress'},texts:{busy:'Not now'}});
  assert.equal(custom.travel.request('yard'),'Duel in progress');
});

test('a slow place keeps the screen black, a lost one gives up without moving', async () => {
  let finish, fail;
  const g = setup({prepare:() => new Promise((yes,no) => { finish = yes; fail = no; })});
  g.travel.request('yard');
  await run(g.travel,3);
  assert.deepEqual([g.travel.view().phase,g.moves.length],['hold',0]);
  finish(); await settle(); g.travel.step(1/60);
  assert.deepEqual(g.moves,['yard']);
  await run(g.travel,.3);
  g.player.point = [0,4];
  g.travel.request('yard');
  await run(g.travel,.4);
  fail(Error('gone'));
  await run(g.travel,.3);
  assert.equal(g.moves.length,1);
  assert.equal(g.travel.view().notice,'那裡暫時去不了');
});

test('a ferry boards any open stone; warp and recall go to the last stone; near() prompts', async () => {
  const g = setup();
  assert.equal(g.travel.canBoard('harbor'),'');
  assert.equal(g.travel.canBoard('ruins'),'這條航線尚未開放');
  assert.equal(g.travel.board('harbor'),'');
  await run(g.travel,.6);
  assert.deepEqual(g.moves,['harbor']);
  assert.equal(g.travel.warp(),'');
  await run(g.travel,.6);
  assert.deepEqual(g.moves,['harbor','town']);
  g.travel.recall();
  await run(g.travel,.6);
  assert.equal(g.moves.at(-1),'town');
  g.player.point = [1,1];
  assert.deepEqual(g.travel.near(),{target:'stone',id:'town',label:'使用轉移門'});
  g.player.point = [20,20];
  assert.equal(g.travel.near(),null);
});
