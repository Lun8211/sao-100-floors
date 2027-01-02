import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { feel, hitStop } from '../docs/demos/floor-024/feel.js';
import { STOPS as stops, createShake, createBuzz, createFeel, PULSES as pulses, EVENTS, SHAKE_LIMITS as shakeLimits, BUZZ_GAPS } from '../docs/shared/feel/feel.js';

const trauma = Object.fromEntries(Object.entries(EVENTS).map(([name,e]) => [name,e.trauma]));

test('hit-stop: none on a miss, 50 ms floor for a hit, 100 ms for heavy, weak spot or a skill\'s last blow, capped', () => {
  assert.equal(hitStop({miss:true,base:6}),0);
  assert.equal(hitStop({base:0}),stops.hit);
  assert.equal(hitStop({base:3}),3);
  assert.equal(hitStop({heavy:true,base:3}),6);
  assert.equal(hitStop({crit:true}),6);
  assert.equal(hitStop({last:true,skill:true}),6);
  assert.equal(hitStop({last:true,skill:false}),3);
  assert.equal(hitStop({base:20}),stops.most);
  for (const frames of [stops.hit,stops.strong]) assert.ok(frames/60 >= .04 && frames/60 <= .11);
});

test('shake: grows with trauma, is capped, decays to rest and stays still while held or off', () => {
  const s = createShake();
  s.add(5);
  assert.equal(s.trauma,1);
  const out = s.step(1/60);
  assert.ok(Math.abs(out.x) <= shakeLimits.move && Math.abs(out.roll) <= shakeLimits.roll);
  assert.equal(s.step(1/60),out, 'same object every step');
  let moved = 0;
  for (let i = 0; i < 20; i++) { const o = s.step(1/60); moved = Math.max(moved,Math.hypot(o.x,o.y,o.z)); }
  assert.ok(moved > 0);
  const held = s.step(1/60,true);
  assert.equal(held.x+held.y+held.z+held.roll,0);
  for (let i = 0; i < 120; i++) s.step(1/60);
  assert.equal(s.trauma,0);
  assert.equal(s.step(1/60).x,0);
  s.enabled = false;
  s.add(1);
  assert.equal(s.trauma,0);
  assert.ok(trauma.hurt > trauma.hit && trauma.burst >= trauma.crit && trauma.crit > trauma.hit);
});

test('buzz: pulses by kind, throttles rapid hits, lets strong ones through sooner, fails silently', () => {
  let t = 0;
  const got = [], buzz = createBuzz({vibrate:p => got.push(p),now:() => t});
  assert.ok(buzz.pulse('hit'));
  t = 50; assert.equal(buzz.pulse('hit'),false);
  t = 80; assert.ok(buzz.pulse('crit'));
  t = 300; assert.ok(buzz.pulse('burst'));
  assert.deepEqual(got,[pulses.hit,pulses.crit,pulses.burst]);
  buzz.enabled = false;
  t = 1000; assert.equal(buzz.pulse('hurt'),false);
  assert.equal(createBuzz({vibrate:null}).pulse('hit'),false);
  assert.equal(createBuzz({vibrate:() => { throw Error('no'); },now:() => 0}).pulse('hit'),false);
  assert.ok(pulses.hit >= 15 && pulses.hit <= 25 && pulses.crit >= 40 && pulses.hurt <= 60);
});

test('feel: a landed blow shakes and buzzes by strength; a strong one punches the FOV', () => {
  let t = 0;
  const got = [], f = createFeel({vibrate:p => got.push(p),now:() => t});
  f.landed({});
  assert.equal(f.shake.trauma,trauma.hit);
  assert.equal(f.punch.value,0);
  t = 1000; f.landed({crit:true});
  assert.ok(f.punch.value > 0);
  t = 2000; f.emit('hurt');
  t = 3000; f.landed({burst:true});
  assert.deepEqual(got,[pulses.hit,pulses.crit,pulses.hurt,pulses.burst]);
  assert.equal(f.shake.trauma,1);
});

// The floor had these numbers in a module of its own until it took the shared one. A change there must not change the fights here unseen.
test('feel: the shared module gives this floor the numbers it always had', () => {
  assert.deepEqual({...stops},{hit:3,strong:6,most:7});
  assert.deepEqual({...shakeLimits},{move:.09,roll:.022,decay:1.5});
  assert.deepEqual({...BUZZ_GAPS},{gap:110,strongGap:60});
  assert.deepEqual({...pulses,burst:[...pulses.burst]},{hit:18,crit:45,hurt:55,slam:60,burst:[30,40,70]});
  let t = 0;
  // What each event adds to the shake and to the FOV punch, and how the phone buzzes.
  const table = [[f => f.landed(),.18,0,18],[f => f.landed({last:true}),.18,0,45],[f => f.landed({heavy:true}),.34,1.5,45],[f => f.landed({crit:true,heavy:true}),.4,1.5,45],
    [f => f.landed({burst:true,crit:true}),.7,2.5,[30,40,70]],[f => f.emit('guard'),.22,0,18],[f => f.emit('hurt'),.55,0,55],[f => f.emit('slam'),.6,0,60]];
  for (const [event,shake,punch,buzz] of table) {
    const got = [], f = createFeel({vibrate:p => got.push(p),now:() => t += 1000});
    event(f);
    assert.deepEqual([f.shake.trauma,f.punch.value,...got],[shake,punch,buzz]);
  }
  const f = createFeel();
  f.emit('hurt');
  const {x,y,z,roll} = f.shake.step(1/60);
  assert.deepEqual([x,y,z,roll].map(v => v.toFixed(7)),['0.0141070','-0.0032846','0.0069299','-0.0053871']);
  f.punch.add(2);
  assert.equal(f.punch.step(.05).toFixed(6),'1.100000');
});

test('feel: every event the floor names is one the shared module knows', () => {
  for (const file of ['fight.js','boss-group.js']) {
    const names = [...readFileSync(new URL('../docs/demos/floor-024/'+file,import.meta.url),'utf8').matchAll(/feel\.emit\('(\w+)'\)/g)].map(m => m[1]);
    assert.ok(names.length);
    for (const name of names) assert.ok(feel.events[name],name);
  }
});
