import assert from 'node:assert/strict';
import test from 'node:test';
import { foes as kinds, limits, shots, weaken } from '../docs/demos/floor-024/foe-data.js';
import { weapons } from '../docs/demos/floor-024/foe-weapons.js';
import { createFoes } from '../docs/demos/floor-024/foes.js';
import { sweep } from '../docs/demos/floor-024/hit.js';
import { near } from '../docs/demos/floor-024/mover.js';
import { createVitals } from '../docs/demos/floor-024/vitals.js';
import { readClips, weaponPath } from './floor_024_foe_clips.mjs';

const round = (x, z) => Math.hypot(x,z) < 14 ? 0 : null;
function dice(seed = 7) { return () => { seed = seed*16807%2147483647; return seed/2147483647; }; }
// A field with the player in the middle and the monsters some metres north of him.
function field(names, {seed, far = 5, stand = round, ...options} = {}) {
  const foes = createFoes(names.map((kind,i) => ({kind,at:[(i-(names.length-1)/2)*2.4,-far],...kinds[kind].water ? {depth:.45,inside:(x,z) => Math.hypot(x,z) < 9} : {}})),{stand,random:dice(seed),...options});
  foes.player.radius = .26;
  return foes;
}
const run = (foes, n, each = () => {}) => { for (let i = 0; i < n; i++) { foes.step(); each(i); } };
function until(foes, done, most = 4000) {
  for (let i = 0; i < most; i++) { if (done()) return i; foes.step(); }
  assert.fail('it never happened: '+foes.all.map(f => f.id+' '+f.state+' '+f.plan?.id));
}
const starts = (foe, id) => () => foe.plan?.id === id && ['warning','block'].includes(foe.state);
const distance = (foes, foe) => Math.hypot(foe.x-foes.player.x,foe.z-foes.player.z);

test('the data agree with the clips of the models and with the design', () => {
  for (const [kind,spec] of Object.entries(kinds)) {
    const model = readClips(spec.file);
    assert.ok(spec.level >= 37 && spec.level <= 42,kind);
    const used = [...spec.rest,spec.stand,spec.notice.clip,spec.hit[0],spec.death[0],spec.threat,spec.flee?.clip,spec.hop?.clip,...(spec.gaits ?? []).map(g => g[0]),...spec.attacks.flatMap(a => a.clips.map(c => c[1]))];
    for (const clip of used.filter(Boolean)) assert.ok(model.clips.includes(clip),kind+' '+clip);
    for (const [clip,steps] of [spec.hit,spec.death]) assert.ok(Math.abs(model.length(clip)*60-steps) < 2,kind+' '+clip);
    for (const attack of spec.attacks) {
      const [from,clip] = attack.clips.at(-1);
      if (attack.shield) continue;
      // `tail`: the last clip is a loop that runs on until the attack is over.
      assert.ok(attack.tail ? from+model.length(clip)*60 <= attack.end : Math.abs(from+model.length(clip)*60-attack.end) < 12,kind+' '+attack.id+' ends with its clip');
      assert.ok(attack.warn >= (attack.heavy ? 40 : 30),kind+' '+attack.id+' warns long enough');
      assert.ok(attack.lock < attack.warn,'it turns no more just before it strikes');
      if (attack.shot) assert.ok(shots[attack.shot.kind]);
      else assert.ok(attack.strike[0] >= attack.warn && attack.strike[1] < attack.end);
      assert.deepEqual(weapons[kind]?.[attack.id] ?? null,weaponPath(kind,spec.file,attack)?.flat() ?? null,kind+' '+attack.id+' rows are those of the clip');
    }
  }
  const {crab,perch} = kinds, [charge,pinch] = crab.attacks, [leap] = perch.attacks;
  assert.deepEqual([crab.level,crab.health,charge.damage,pinch.damage,charge.warn,pinch.warn,charge.weak[1]-charge.weak[0]],[38,3400,900,600,120,42,72]);
  assert.deepEqual([perch.level,perch.health,leap.damage,leap.warn,leap.lock,leap.rush[2],leap.rise,leap.weak[1]-leap.weak[0]],[40,3000,1100,120,96,6,2.4,180]);
});

test('every monster notices, comes, warns, strikes, rests, and does so again', () => {
  for (const kind of Object.keys(kinds)) {
    const foes = field([kind],{far:kinds[kind].sense-.4}), [foe] = foes.all, seen = new Set(), attacks = new Set();
    assert.equal(foe.state,'rest');
    run(foes,3600,() => { seen.add(foe.state); if (foe.plan && foe.state === 'attack') attacks.add(foe.plan.id); });
    for (const state of ['notice','approach','warning','attack','recover']) assert.ok(seen.has(state),kind+' '+state);
    assert.ok(attacks.size === kinds[kind].attacks.filter(a => !a.shield).length,kind+' uses '+[...attacks]);
  }
});

test('the weapon meets a player who stands still, and only in the steps that are drawn', () => {
  for (const kind of Object.keys(kinds)) for (const attack of kinds[kind].attacks.filter(a => a.strike)) {
    const foes = field([kind],{far:2.8}), [foe] = foes.all, body = [{id:'hero',capsules:[{a:[0,.3,0],b:[0,1.5,0],radius:.26}]}];
    until(foes,starts(foe,attack.id));
    // These may begin from a little farther off than they reach: here they are close enough.
    const close = {'goldperch bite':1.4,'guard slam':1.35}[kind+' '+attack.id];
    if (close) { const k = Math.min(1,close/distance(foes,foe)); foe.x *= k; foe.z *= k; }
    let hit = 0, at = 0;
    while (foe.plan === attack) {
      foes.step();
      if (!foe.striking) continue;
      const found = sweep(foe.blade,body,foe.struck,foe.reach);
      if (found.length) { hit++; at = foe.t; }
    }
    assert.equal(hit,1,kind+' '+attack.id+' hits once');
    assert.ok(at >= attack.strike[0] && at <= attack.strike[1]);
  }
});

test('never more than two warn or attack, and of a pack only one', () => {
  for (const names of [['wolf','wolf','wolf'],['crab','wolf','slime','goblin','guard','wolf']]) for (const seed of [3,11]) {
    const foes = field(names,{seed}), busy = list => list.filter(f => ['warning','attack'].includes(f.state)).length;
    let most = 0;
    run(foes,3600,i => {
      Object.assign(foes.player,{x:Math.sin(i/130)*3,z:Math.cos(i/170)*2});
      most = Math.max(most,busy(foes.all));
      assert.ok(busy(foes.all) <= limits.attacking);
      assert.ok(busy(foes.all.filter(f => f.kind === 'wolf')) <= 1);
    });
    assert.ok(most > 0);
  }
  assert.equal(field(Array(9).fill('slime')).all.length,limits.alive);
});

test('they keep out of walls, of one another and of the player, and their feet keep pace with the ground', () => {
  // A wall with a gap runs across the field.
  const stand = (x, z) => Math.abs(z+3) < .4 && Math.abs(x-2) > 1.6 ? null : round(x,z), discs = f => f.spec.discs.map(([far,r]) => [f.x+Math.sin(f.yaw)*far,f.z+Math.cos(f.yaw)*far,r]);
  for (const names of [['wolf','wolf','wolf'],['crab','goblin','slime'],['guard','goblin','wolf']]) {
    const foes = field(names,{stand,far:6});
    const turned = new Map();
    let worst = 0;
    run(foes,3000,i => {
      Object.assign(foes.player,{x:Math.sin(i/200)*2,z:1+Math.cos(i/160)});
      for (const f of foes.all) {
        assert.notEqual(stand(f.x,f.z),null,f.id+' stands in the wall');
        const gone = Math.hypot(f.x-f.px,f.z-f.pz)*60, gait = f.spec.gaits?.find(g => g[0] === f.clip);
        assert.ok(gone <= (f.plan?.rush || f.hopping ? 9 : f.spec.speed+1.3),f.id+' jumps '+gone);
        assert.ok(Math.abs(near(f.yaw,f.pyaw))*60 < 8.1,f.id+' turns at once');
        if (gait && f.state === 'approach' && turned.get(f)?.clip === f.clip && gone > .3) {
          const feet = Math.abs(f.time-turned.get(f).time)*60*gait[1];
          if (Math.abs(near(f.yaw,f.pyaw))*60 < .5) assert.ok(Math.abs(feet-gone) < .55+gone*.1,`${f.id} slides: ${gone} over the ground, ${feet} with the feet`);
        }
        turned.set(f,{clip:f.clip,time:f.time});
        for (const g of foes.all) if (g !== f) for (const [x,z,r] of discs(f)) for (const [u,v,q] of discs(g)) worst = Math.max(worst,r+q-Math.hypot(x-u,z-v));
      }
    });
    assert.ok(worst < .25,names+' overlap by '+worst);
  }
});

test('in its weak phase a monster takes half as much again, the gate guard only from ahead', () => {
  for (const [kind,id] of [['crab','charge'],['perch','leap'],['wolf','leap'],['slime','slam'],['goblin','strike'],['guard','punch']]) {
    const foes = field([kind],{far:2.8}), [foe] = foes.all;
    until(foes,starts(foe,id));
    const ahead = () => [foe.x+Math.sin(foe.yaw),1,foe.z+Math.cos(foe.yaw)], behind = () => [foe.x-Math.sin(foe.yaw),1,foe.z-Math.cos(foe.yaw)];
    assert.equal(foe.share(ahead()),1);
    until(foes,() => foe.weak);
    assert.equal(foe.share(ahead()),weaken,kind);
    assert.equal(foe.share(behind()),kind === 'guard' ? 1 : weaken,kind);
    until(foes,() => !foe.weak);
    assert.equal(foe.share(ahead()),1);
  }
});

test('a parry staggers, blows do not stop an attack, and the guard blocks from ahead', () => {
  const foes = field(['crab'],{far:2.8}), [crab] = foes.all;
  until(foes,starts(crab,'charge'));
  crab.hurt(1500);
  assert.equal(crab.state,'warning');
  until(foes,() => crab.state === 'attack');
  crab.parried();
  assert.equal(crab.state,'staggered');
  assert.equal(crab.share([0,0,0]),weaken);
  assert.equal(until(foes,() => crab.state !== 'staggered'),72);
  const two = field(['slime'],{far:2.8}), [slime] = two.all;
  until(two,starts(slime,'slam'));
  slime.parried();
  assert.equal(slime.state,'warning','its weight cannot be turned aside');
  until(two,() => slime.state === 'approach');
  slime.hurt(1000);
  assert.equal(slime.state,'staggered');
  assert.equal(slime.weak,false);
  const gate = field(['guard'],{far:2}), [guard] = gate.all;
  until(gate,() => { if (guard.state === 'approach') guard.hurt(1); return guard.shielding; });
  assert.ok(guard.share([guard.x+Math.sin(guard.yaw),1,guard.z+Math.cos(guard.yaw)]) < 1);
  assert.equal(guard.share([guard.x-Math.sin(guard.yaw),1,guard.z-Math.cos(guard.yaw)]),1);
});

test('from a little way off the crab charges first, and pinches at most once between two charges', () => {
  const foes = field(['crab'],{far:2.6}), [crab] = foes.all, order = [];
  let before = null;
  run(foes,6000,() => { if (crab.plan && crab.state === 'warning' && before !== 'warning') order.push(crab.plan.id); before = crab.state; });
  assert.equal(order[0],'charge');
  assert.ok(order.includes('pinch') && !order.join().includes('pinch,pinch'));
});

test('the perch cannot be hit under water and lets go when the player leaves it', () => {
  const foes = field(['perch'],{far:4}), [perch] = foes.all;
  until(foes,starts(perch,'leap'));
  assert.equal(perch.capsules.length,0);
  foes.player.z = 12;
  run(foes,1);
  assert.equal(perch.fighting,false);
  foes.player.z = 0;
  until(foes,() => perch.state === 'attack');
  run(foes,20);
  assert.ok(perch.capsules.length && perch.rise > 1);
});

test('a monster led too far goes home and is whole again', () => {
  const foes = field(['goblin'],{far:6,stand:(x, z) => 0}), [goblin] = foes.all;
  until(foes,starts(goblin,'strike'));
  goblin.hurt(500);
  Object.assign(foes.player,{x:0,z:20});
  until(foes,() => goblin.state === 'return');
  until(foes,() => goblin.state === 'rest');
  assert.equal(goblin.health,goblin.spec.health);
  assert.ok(Math.hypot(goblin.x,goblin.z+6) < .6);
});

test('a wolf wakes its pack, a hurt gleaner turns and runs, and a thrown nut can be met', () => {
  const pack = field(['wolf','wolf','wolf'],{far:8.5});
  until(pack,() => pack.all.some(f => f.state === 'notice'));
  assert.ok(pack.all.every(f => f.fighting));
  const foes = field(['goblin'],{far:2.8}), [goblin] = foes.all;
  until(foes,() => goblin.state === 'approach');
  goblin.calm = 1e6;
  goblin.hurt(goblin.health*.8);
  assert.equal(goblin.state,'flee');
  const d = distance(foes,goblin);
  run(foes,200);
  assert.ok(distance(foes,goblin) > d+1.5);
  const thrower = field(['goblin'],{far:6}), [one] = thrower.all, body = [{id:'hero',capsules:[{a:[0,.3,0],b:[0,1.5,0],radius:.26}]}];
  let hit = false;
  until(thrower,() => { const shot = thrower.shots.find(s => s.striking); hit ||= Boolean(shot && sweep(shot.blade,body,shot.struck,shot.reach).length); if (hit) shot.landed(); return hit; });
  assert.equal(thrower.shots.some(s => s.live),false);
  assert.equal(one.alive,true);
});

test('the fallen come back after a while when nobody is near, and a reset brings back all', () => {
  const foes = field(['slime','wolf'],{again:{after:300,away:6}}), [slime,wolf] = foes.all;
  slime.hurt(1e6);
  assert.equal(slime.alive,false);
  assert.equal(slime.open,false);
  run(foes,600);
  assert.equal(slime.state,'dead');
  assert.equal(slime.gone,true);
  Object.assign(foes.player,{x:0,z:9});
  run(foes,1);
  assert.deepEqual([slime.state,slime.health],['rest',slime.spec.health]);
  wolf.hurt(900);
  foes.reset();
  assert.ok(foes.all.every(f => f.state === 'rest' && f.health === f.spec.health && f.x === f.px));
  assert.equal(foes.engaged,false);
});

test('they leave alone a player who is down', () => {
  const foes = field(['wolf'],{far:4}), [wolf] = foes.all;
  until(foes,() => wolf.state === 'approach');
  foes.player.down = true;
  run(foes,2);
  assert.equal(wolf.fighting,false);
});

test('health falls, waits eight seconds out of a fight and fills within three', () => {
  const v = createVitals();
  assert.deepEqual([v.now,v.max],[6494,6494]);
  v.hurt(900);
  assert.equal(v.now,5594);
  for (let i = 0; i < 1000; i++) v.step(true);
  assert.equal(v.now,5594);
  for (let i = 0; i < 479; i++) v.step(false);
  assert.equal(v.now,5594);
  for (let i = 0; i < 180; i++) v.step(false);
  assert.equal(v.now,v.max);
  v.hurt(1e6);
  for (let i = 0; i < 2000; i++) v.step(false);
  assert.equal(v.now,0,'nobody gets up by waiting');
  v.restore();
  assert.equal(v.now,v.max);
});
