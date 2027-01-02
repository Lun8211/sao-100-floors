import test from 'node:test';
import assert from 'node:assert/strict';
import { createStatus, kinds, casts, grace } from '../docs/demos/floor-024/status.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';
import { stats, edgeOf } from '../docs/demos/floor-024/combat-edge.js';
import { flankHand, pincers } from '../docs/demos/floor-024/foe-pack.js';
import { foes as foeKinds } from '../docs/demos/floor-024/foe-data.js';
import { createFoes } from '../docs/demos/floor-024/foes.js';

const make = () => { const vitals = createVitals({max:1000}); return {vitals,status:createStatus({vitals,roll:() => 0})}; };
const run = (status, seconds) => { for (let i = 0; i < seconds*60; i++) status.step(1/60); };

test('paralysis locks and slows, ends on time, cannot overlap a stun and is followed by grace', () => {
  const {status} = make();
  assert.ok(status.apply('paralyze'));
  assert.equal(status.stunned,true);
  assert.equal(status.apply('stun'),false);
  assert.equal(status.pace,kinds.paralyze.pace);
  run(status,kinds.paralyze.seconds+.1);
  assert.equal(status.stunned,false);
  assert.equal(status.apply('paralyze'),false);
  run(status,grace+.1);
  assert.ok(status.apply('paralyze'));
  assert.ok(Object.values(casts).some(c => c.paralyze));
  assert.ok(status.view().some(v => v.id === 'paralyze' && v.name === '麻痺'));
});

test('STR and AGI formula: Lv.38 is 1.0 and the design table values hold', () => {
  for (const hero of ['kirito','asuna']) { const s = stats(38,hero); assert.equal(s.damage,1); assert.equal(s.speed,1); assert.equal(s.roll,1); }
  const k = stats(45,'kirito'), a = stats(45,'asuna');
  assert.equal(k.str,98); assert.equal(k.agi,54);
  assert.ok(Math.abs(k.damage-1.049) < .001 && Math.abs(a.damage-1.028) < .001);
  assert.ok(Math.round(300*k.damage) === 315 && Math.round(780*a.damage) === 802);
  assert.ok(Math.abs(k.speed-1.009) < .001 && stats(100,'asuna').speed <= 1.3);
  assert.equal(edgeOf({level:45}).attack('kirito'),k.damage);
  assert.equal(edgeOf({level:45}).guard(),1);
});

test('a pack pincers: the second wolf takes the hand the first does not', () => {
  assert.equal(flankHand(1,[{hand:1}]),-1);
  assert.equal(flankHand(1,[{hand:-1}]),1);
  assert.equal(flankHand(-1,[]),-1);
  assert.equal(pincers([{hand:1},{hand:-1}]),true);
  assert.equal(pincers([{hand:1},{hand:1}]),false);
});

test('wolves of a pack end up going round the player from both sides, and crabs still sidle', () => {
  let seed = 11;
  const dice = () => { seed = seed*16807%2147483647; return seed/2147483647; };
  const foes = createFoes([{kind:'wolf',at:[-1.2,-8]},{kind:'wolf',at:[1.2,-8]},{kind:'wolf',at:[0,-9]}],{stand:() => 0,random:dice});
  foes.player.radius = .26;
  foes.all[0].join?.();
  let both = 0;
  for (let i = 0; i < 1500; i++) {
    foes.step();
    const circling = foes.all.filter(f => f.fighting && f.alive && !f.plan && f.held > 0);
    if (circling.length >= 2 && pincers(circling)) both++;
  }
  assert.ok(both > 100,'it was both-handed for '+both+' steps');
  const crab = createFoes([{kind:'crab',at:[0,-2.5]}],{stand:() => 0,random:dice});
  crab.player.radius = .26;
  const c = crab.all[0];
  for (let i = 0; i < 400 && !c.fighting; i++) crab.step();
  assert.ok(c.fighting);
  assert.equal(foeKinds.crab.way,'side');
});

test('the first-play tutorial opens once, never in review or automation, and the stairs lead to the ending', async () => {
  const { autoOpen, setsOff } = await import('../docs/demos/floor-024/guide-data.js');
  const { scenes } = await import('../docs/demos/floor-024/story-data.js');
  const { readFileSync } = await import('node:fs');
  assert.equal(autoOpen({guided:false}),true);
  assert.equal(autoOpen({guided:true}),false);
  assert.equal(autoOpen({guided:false,review:true}),false);
  assert.equal(autoOpen({guided:false,automated:true}),false);
  assert.equal(autoOpen({guided:true,automated:true,forced:true}),true);
  // A step or a blow is the player setting off: it closes the tutorial and is not lost. Looking round and sound are not.
  assert.ok(setsOff({id:'move.forward',phase:'start'}) && setsOff({id:'combat.skill'}) && setsOff({id:'combat.attack',phase:'fire'}));
  assert.ok(!setsOff({id:'move.forward',phase:'stop'}) && !setsOff({id:'camera.look',dx:3}) && !setsOff({id:'audio.unlock'}) && !setsOff({id:'ui.menu'}));
  assert.equal(scenes['stairs-up'].then,'ending');
  assert.ok(scenes.ending.steps.length && scenes.ending.effects.some(e => e.beat === 'ending'));
  const dir = new URL('../docs/demos/floor-024/',import.meta.url);
  assert.match(readFileSync(new URL('hud.js',dir),'utf8'),/replayGuide/);
  assert.match(readFileSync(new URL('store.js',dir),'utf8'),/from '\.\/save-adapter\.js'/);
});

test('one STR for everything: the gear and its load use the same STR and AGI as the damage, for every hero', async () => {
  const { stats } = await import('../docs/demos/floor-024/combat-edge.js');
  const { strength } = await import('../docs/demos/floor-024/gear-data.js');
  for (const hero of ['kirito','asuna','yuuki']) for (const level of [1,38,45,60]) assert.equal(strength(hero,level),stats(level,hero).str,hero+' '+level);
  assert.deepEqual([stats(38,'kirito').str,stats(38,'kirito').agi,stats(38,'asuna').str,stats(38,'asuna').agi],[84,47,47,84]);
  assert.deepEqual([stats(38,'yuuki').str,stats(38,'yuuki').agi],[47,84]);
});
