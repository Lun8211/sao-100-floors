// The close-up of a chief: when it comes, how long it is, what a press does, and where the camera stands.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createCinema } from '../docs/demos/floor-024/burst-cinema.js';
import { createMeetings, entrances, short, viewOf } from '../docs/demos/floor-024/entrance.js';
import { floor, walls, waters, toMap } from '../docs/demos/floor-024/chamber-plan.js';
import { guardian } from '../docs/demos/floor-024/combat-data.js';

test('the whole of it once, a short one after a defeat, else none', () => {
  const m = createMeetings();
  assert.equal(m.ask('bellback'),entrances.bellback.length);
  assert.equal(m.ask('bellback'),0,'walking out and in again');
  m.lost('bellback');
  assert.equal(m.ask('bellback'),short);
  assert.equal(m.ask('bellback'),0);
  assert.equal(createMeetings().ask('bellback',true),short,'reduced motion');
  assert.equal(short,36);
});
test('chiefs are chosen by data: two to two and a half seconds; others have none', () => {
  for (const row of Object.values(entrances)) assert.ok(row.length >= 120 && row.length <= 150 && !/[魔咒術]/.test(row.name+row.reading));
  assert.equal(entrances.bellback.name,guardian.name);
  const m = createMeetings();
  for (const id of ['slime','goblin','crab'].filter(id => !entrances[id])) assert.equal(m.ask(id),0,id);
  assert.ok(entrances.bellback.length < guardian.wakes.length,'it is still waking when the fight goes on');
});
test('it holds the bars and the name, ends by itself and leaves no skill behind', () => {
  const c = createCinema(), foe = {};
  c.enter(entrances.bellback,144,foe,false);
  const v = c.view();
  assert.deepEqual([v.phase,v.name,v.reading,v.foe],['cut','撞鐘背甲','守層首領',foe]);
  for (let i = 0; i < 143; i++) assert.equal(c.step(),null);
  assert.ok(c.entering && c.deaf);
  assert.equal(c.step(),null);
  assert.ok(!c.cutting && !c.entering && c.view() === null && !c.deaf);
});
test('a press ends it at the next step and counts for nothing else until a moment after it is let go', () => {
  const c = createCinema();
  c.enter(entrances.bellback,144,{},false);
  c.press(true);
  assert.ok(c.entering);
  c.step();
  assert.ok(!c.entering && c.deaf);
  for (let i = 0; i < 60; i++) c.step();
  assert.ok(c.deaf,'still held');
  c.press(false);
  assert.ok(c.deaf);
  for (let i = 0; i < 6; i++) c.step();
  assert.ok(!c.deaf);
  c.press(true);
  assert.ok(!c.deaf,'outside a close-up a press is nothing special');
  c.start({id:'x',name:'x'},'#fff');
  assert.ok(!c.entering && !c.deaf && !c.skip(),'a burst is as before');
});
test('the camera of the guardian stays in the chamber, over the water, and does not jump', () => {
  const [x,y] = toMap([0,0]), foe = {x,z:-y,ground:floor,yaw:Math.PI}, [u0,v0,u1,v1] = walls.chamber;
  for (const aspect of [390/844,844/390,16/9]) for (const brief of [false,true]) {
    let last = null;
    for (let i = 0; i <= 144; i++) {
      const {eye,look} = viewOf('bellback',i/144,foe,{aspect,brief}), u = eye.x-x, v = -eye.z-y;
      assert.ok(u > u0+1 && u < u1-1 && v > v0+1 && v < v1-1 && eye.y > waters[1]+.5,[aspect,u,v].join());
      if (last) assert.ok(Math.hypot(eye.x-last.x,eye.y-last.y,eye.z-last.z) < .15);
      last = eye;
      if (i === 144) assert.ok(Math.abs(look.y-floor-1.4) < .01);
    }
  }
});
