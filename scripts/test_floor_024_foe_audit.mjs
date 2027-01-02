// node --test scripts/test_floor_024_foe_audit.mjs
// Every kind of monster, alone on flat ground: with the player within its reach (and while he keeps hitting it) it starts an attack
// within a few seconds, and the basic combo of the starter sword at Lv.38 kills it in a sensible number of blows, its health never
// coming back while it is fought. The frost crab is tried as main.js places it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFoes } from '../docs/demos/floor-024/foes.js';
import { foes as kinds } from '../docs/demos/floor-024/foe-data.js';
import { stats } from '../docs/demos/floor-024/combat-edge.js';

const combo = [300,320,320,560]; // Kirito's basic combo (combat-data.js); the sword and the level multiply by 1 at Lv.38
const rng = seed => { let s = seed; return () => (s = s*16807%2147483647)/2147483647; };
const field = (place, seed = 7) => {
  const foes = createFoes([{at:[0,0],...place}],{stand:() => 0,random:rng(seed)});
  foes.player.radius = .3;
  return foes;
};
// Where the player stands: inside the reach of its closest attack that hits.
const reach = spec => {
  const r = Math.min(...spec.attacks.filter(a => a.strike || a.shot).map(a => a.range[0]+(Math.min(a.range[1],a.range[0]+1.5)-a.range[0])/2));
  return Math.max(.9,r);
};
const point = foe => {
  if (foe.spec.spot) { const [l,u,f] = foe.spec.spot.at, s = Math.sin(foe.yaw), c = Math.cos(foe.yaw); return [foe.x+l*c+f*s,foe.y+u,foe.z-l*s+f*c]; }
  return [foe.x+Math.sin(foe.yaw)*.5,foe.y+.5,foe.z+Math.cos(foe.yaw)*.5];
};
const at = (foes, d) => Object.assign(foes.player,{x:0,z:d,y:0});

// Steps until it first warns of an attack; `blows` hits it every 20 steps while it is not attacking.
function firstAttack(place, blows, seed) {
  const foes = field(place,seed), [foe] = foes.all;
  at(foes,reach(foe.spec));
  for (let i = 0; i < 900; i++) {
    foes.step();
    if (['warning','attack'].includes(foe.state)) return i;
    if (blows && i%20 === 0) foe.hurt(Math.round(120*foe.share(point(foe))));
    if (!foe.alive || foe.state === 'flee') return foe.state === 'flee' && foe.spec.flee ? i : -1;
  }
  return Infinity;
}
// Blows of the combo until it is dead, one every 22 steps, the player staying in front of it; its health must not jump back up.
function hitsToKill(place) {
  const foes = field(place), [foe] = foes.all;
  at(foes,reach(foe.spec));
  let hits = 0, low = foe.health;
  for (let i = 0; i < 20000 && foe.alive; i++) {
    foes.step();
    assert.ok(foe.health <= low,`${place.kind}: health came back from ${low} to ${foe.health} in ${foe.state}`);
    if (i%22) continue;
    const n = hits%combo.length, mult = 1+Math.min(.25,Math.floor((hits+1)/10)*.05);
    foe.hurt(Math.round(combo[n]*mult*foe.share(point(foe))));
    low = foe.health;
    hits++;
  }
  assert.ok(!foe.alive,`${place.kind} still alive after ${hits} hits`);
  return hits;
}

const frostPlace = {kind:'frostcrab',level:.2,inside:() => true,passive:true,stroll:0}; // as main.js puts it in the reed shallows
const asPlaced = {...frostPlace,passive:false,hunts:() => false}; // the old placement: wakes, then turns home and heals
const places = [...Object.keys(kinds).filter(k => k !== 'frostcrab').map(kind => ({kind})),frostPlace,{kind:'heron',passive:true}];
const table = [];
for (const place of places) {
  const label = place.kind+(place.passive ? ' (passive)' : '');
  test(`${label}: attacks the player within reach, also while being hit`, () => {
    for (const seed of [3,7,11]) {
      const idle = place.passive ? null : firstAttack(place,false,seed), hit = firstAttack(place,true,seed);
      if (idle !== null) assert.ok(idle < 420,`${label} did not attack in reach (seed ${seed}): ${idle}`);
      assert.ok(hit >= 0 && hit < 420,`${label} did not attack while hit (seed ${seed}): ${hit}`);
      if (seed === 7) table.push({kind:label,idle,hit});
    }
  });
  test(`${label}: the basic combo takes a fair share of its health`, () => {
    const hits = hitsToKill(place);
    assert.ok(hits >= 3 && hits <= 40,`${label}: ${hits} hits to kill`);
    const row = table.find(r => r.kind === label);
    if (row) row.kill = hits;
  });
}
// The player always ahead of the snail or always behind it, and one blow of the combo every 22 steps.
function snailBlows(spec, front, seed) {
  const foes = createFoes([{kind:'snail',at:[0,0]}],{stand:() => 0,random:rng(seed)}), [foe] = foes.all, edge = stats(spec.level).damage;
  foes.player.radius = .3;
  let hits = 0;
  for (let i = 0; i < 6000 && foe.alive; i++) {
    const s = Math.sin(foe.yaw), c = Math.cos(foe.yaw), far = front ? 1.6 : -2.1, on = front ? .5 : -.9;
    Object.assign(foes.player,{x:foe.x+s*far,z:foe.z+c*far,y:0});
    foes.step();
    if (i%22) continue;
    foe.hurt(Math.round(combo[hits%4]*edge*(1+Math.min(.25,Math.floor((hits+1)/10)*.05))*foe.share([foe.x+s*on,foe.y+.5,foe.z+c*on])));
    hits++;
  }
  assert.ok(!foe.alive,'the snail still lives');
  return hits;
}
test('the snail falls to 13 to 16 blows from the front and to 8 to 11 from behind', () => {
  const spec = kinds.snail;
  for (const seed of [3,7,11]) {
    const front = snailBlows(spec,true,seed), behind = snailBlows(spec,false,seed), told = `Lv.${spec.level} ${spec.health} HP: ${front} from the front, ${behind} from behind`;
    assert.ok(front >= 13 && front <= 16 && behind >= 8 && behind <= 11 && front-behind >= 4,told);
  }
});
test('report', () => { console.table(table); });
test('main.js places the frost crab as one that fights back once struck', async () => {
  const {readFileSync} = await import('node:fs');
  const main = readFileSync(new URL('../docs/demos/floor-024/main.js',import.meta.url),'utf8'), line = main.split('\n').find(l => l.includes("kind:'frostcrab'"));
  assert.ok(line.includes('passive:true') && !line.includes('hunts:() => false'),line);
  // What the old placement did: struck, it went home and its health filled again.
  const foes = field(asPlaced), [foe] = foes.all;
  at(foes,1.2);
  foe.hurt(600);
  for (let i = 0; i < 1200; i++) foes.step();
  assert.equal(foe.health,kinds.frostcrab.health);
});
