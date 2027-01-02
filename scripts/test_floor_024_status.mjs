import test from 'node:test';
import assert from 'node:assert/strict';
import { createStatus, kinds, casts, grace } from '../docs/demos/floor-024/status.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';

const make = (extra = {}) => { const vitals = createVitals({max:1000}); return {vitals,status:createStatus({vitals,roll:() => 0,...extra})}; };
const run = (status, seconds) => { for (let i = 0; i < seconds*60; i++) status.step(1/60); };

test('poison and bleeding wear health down on their beat and end on time, never taking the last point', () => {
  const {vitals,status} = make();
  status.apply('poison');
  run(status,kinds.poison.seconds+.1);
  const tick = Math.round(1000*kinds.poison.percent), lost = 1000-vitals.now;
  assert.ok(lost >= 5*tick && lost <= 6*tick,'poison ticks every two seconds');
  assert.equal(status.has('poison'),false);
  vitals.hurt(vitals.now-3);
  status.apply('bleed');
  run(status,kinds.bleed.seconds+.1);
  assert.equal(vitals.now,1);
});

test('slow scales the pace, a stun locks and is followed by a grace in which none starts', () => {
  const {status} = make();
  assert.equal(status.pace,1);
  status.apply('slow');
  assert.equal(status.pace,kinds.slow.pace);
  assert.equal(status.apply('stun'),true);
  assert.equal(status.stunned,true);
  run(status,kinds.stun.seconds+.1);
  assert.equal(status.stunned,false);
  assert.equal(status.apply('stun'),false);
  run(status,grace+.1);
  assert.equal(status.apply('stun'),true);
});

test('a monster kind adds only what its table lists, by chance, and the guard crystal stops a stun', () => {
  const {status} = make();
  assert.deepEqual(status.afflict('wolf'),['bleed']);
  assert.deepEqual(status.afflict('nobody'),[]);
  const never = make({roll:() => .99});
  assert.deepEqual(never.status.afflict('wolf'),[]);
  const guarded = make({immune:() => true});
  assert.deepEqual(guarded.status.afflict('guard'),[]);
  assert.ok(Object.keys(casts).every(k => Object.keys(casts[k]).every(id => kinds[id])));
});

test('refreshing keeps one entry, clearing and a fall remove them, the view lists them for the hud', () => {
  const {vitals,status} = make();
  status.apply('poison');
  run(status,5);
  status.apply('poison');
  assert.equal(status.view().length,1);
  assert.equal(status.view()[0].left,kinds.poison.seconds);
  status.apply('slow');
  status.clear(['poison']);
  assert.deepEqual(status.view().map(e => e.id),['slow']);
  vitals.hurt(5000);
  status.step(.1);
  assert.equal(status.view().length,0);
});

test('poison and bleeding do not hold the player in a fight that is over: eight seconds after the last blow he is out of it', () => {
  for (const [source,id] of [[null,null],['wolf','bleed'],['slime','poison']]) {
    const {vitals,status} = make();
    vitals.hurt(300);
    if (source) { status.afflict(source); assert.ok(status.view().some(s => s.id === id),id); }
    const after = vitals.now;
    let steps = 0;
    while (!vitals.calm && steps < 3000) { vitals.step(false); status.step(1/60); steps++; }
    assert.equal(steps,480,String(id));
    if (source) assert.ok(vitals.now < after,'it still wears his health down');
    vitals.hurt(1);
    assert.equal(vitals.calm,false,'a blow does begin the wait again');
  }
});
