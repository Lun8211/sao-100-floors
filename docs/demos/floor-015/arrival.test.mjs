// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assetsIdle, assetTicket, prepareWorld, prepareHall, trackAsset } from './arrival.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
function wait() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve=ok; reject=fail; });
  return { promise, resolve, reject };
}

function world() {
  const marks=[], compiled=[];
  const e={
    town:{batch:{}},playerRig:{}, startPreview(){this.drawn=true;},
    cb:{onArrival:(percent,phase)=>marks.push([percent,phase])},
    mats:{ground:{ready:Promise.resolve(true)}},
    gorgeScene:{ready:Promise.resolve(),status:{layout:true,failed:[]}},
    heroReady:Promise.resolve(), townReady:Promise.resolve(), floraReady:Promise.resolve(),
    _envReady:Promise.resolve(), skyReady:Promise.resolve(), programsReady:Promise.resolve(),
    buildShaders:async (...args)=>compiled.push(args)
  };
  return {e,marks,compiled};
}

test('arrival waits for a slow weapon, nearby scenes, inhabitants, nested callbacks and draw',async()=>{
  const {e,marks,compiled}=world();
  const hero=wait(),people=wait(),near=wait(),frame=wait();
  e.heroReady=hero.promise;
  const release=assetTicket();
  let opened=false;
  const result=prepareWorld(e,async progress=>{
    progress(.18); await tick(); progress(.9);
    return {peopleReady:people.promise,arrivalScenes:()=>near.promise};
  },()=>frame.promise).then(r=>{opened=true;return r;});
  await tick();
  assert.equal(compiled.length,0);
  hero.resolve();people.resolve();
  await tick();
  assert.equal(compiled.length,0);
  near.resolve();await tick();
  const nested=assetTicket();
  release(); await tick();
  assert.equal(compiled.length,0);
  nested();await tick();
  assert.equal(compiled.length,1);
  assert.equal(opened,false);
  frame.resolve();
  assert.equal((await result).limited,false);
  assert.ok(marks.every(([v],i)=>v<100 && (!i || marks[i-1][0]<=v)));
  assert.equal(marks.at(-1)[0],96);
  assert.equal(e.menuDirty,true);
  assert.equal(e.drawn,true);
});

test('models which came in late get their place, with their textures, before the world is compiled and opened',async()=>{
  const {e}=world(), order=[], leaves=wait();
  e.buildShaders=async()=>{order.push('compile');};
  const result=prepareWorld(e,async()=>{
    e.disc={core:{done:0,tick(now){assert.equal(now,true);if(!this.done){this.done=1;order.push('place');trackAsset(leaves.promise).then(()=>setTimeout(()=>{this.done=2;order.push('place late');},5));}}},peopleReady:Promise.resolve(),arrivalScenes:async()=>{}};
    return e.disc;
  },tick);
  await new Promise(resolve=>setTimeout(resolve,80));
  assert.deepEqual(order,['place']);
  leaves.resolve();
  assert.equal((await result).limited,false);
  assert.deepEqual(order,['place','place late','compile']);
});

test('the explorable world is opened by the same rule: no town, no entry',()=>{
  const source=readFileSync(new URL('./world-engine.js',import.meta.url),'utf8');
  const start=source.slice(source.indexOf('  _startWhenCompiled() {'),source.indexOf('  _ensurePostPipeline() {'));
  assert.match(start,/return prepareWorld\(this,/);
  assert.doesNotMatch(start,/background/i);
});

test('rejected optional jobs release their ticket and one callback cannot end another job',async()=>{
  await assert.rejects(trackAsset(Promise.reject(new Error('missing'))),/missing/);
  const first=assetTicket(), last=assetTicket();
  first();first();
  let done=false;
  const work=assetsIdle().then(()=>{done=true;});
  await tick();
  assert.equal(done,false);
  last();await work;
  assert.ok(done);
});

test('disc crash guard requires explicit fallback and a failed arrival scene stays blocked',async()=>{
  const {e}=world();
  assert.equal((await prepareWorld(e,async()=>null,tick)).limited,true);
  await assert.rejects(prepareWorld(e,async()=>({arrivalScenes:async()=>{throw new Error('port');}}),tick),/port/);
  e._disposed=true;
  assert.equal(await prepareWorld(e,async()=>null,tick),undefined);
});

test('opening the sluice waits for both the boss and the hero before warming the stage',async()=>{
  const boss=wait(),hero=wait(),marks=[];
  let warmed=0;
  const g={startPreview(){this.drawn=true;},hud:{onArrival:v=>marks.push(v)},stage:{warm(){warmed++;}},fight:{}};
  const enter=prepareHall(g,boss.promise,hero.promise,tick);
  boss.resolve();await tick();
  assert.equal(warmed,0);
  hero.resolve();await enter;
  assert.deepEqual(marks,[58,90,96]);
  assert.equal(g.drawn,true);
  assert.equal(warmed,1);
  g.fight=null;
  await assert.rejects(prepareHall(g,Promise.resolve(),Promise.resolve(),tick),/Crassus/);
  assert.equal(warmed,1);
});
