// node --test scripts/test_floor_024_foe_reach.mjs
// What is seen is what hits: the skin of every monster in the pose it is drawn in, held against the rules that hurt.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import test from 'node:test';
register('data:text/javascript,'+encodeURIComponent(`export const resolve = (name, context, next) => next(name === 'three' ? ${JSON.stringify(new URL('../docs/demos/floor-041/three.module.min.js',import.meta.url).href)} : name,context);`));
const { heroes } = await import('../docs/demos/floor-024/combat-data.js'), { foes: kinds, shots: thrown } = await import('../docs/demos/floor-024/foe-data.js');
const { speeds } = await import('../docs/demos/floor-024/mover.js'), { createFoes } = await import('../docs/demos/floor-024/foes.js'), { sweep } = await import('../docs/demos/floor-024/hit.js'), { readClips } = await import('./floor_024_foe_clips.mjs');

const {radius:R,height:H} = heroes.kirito, flat = () => 0;
const body = (x, z, y = 0) => ({id:'hero',capsules:[{a:[x,y+R,z],b:[x,y+H-R,z],radius:R}]});
// As fight.js asks: each arm in turn.
const meets = (foe, target) => Array.from({length:foe.plan?.arms ?? 1},(_,arm) => arm).some(arm => sweep(k => foe.blade(k,arm),[target],new Set(),foe.reach).length);

// One monster at the origin with one attack, the player `apart` ahead of it. From step `from` on he stands at `then`; `each` sees every step.
function during(kind, attack, apart, from, then, each, {stand = flat, emit} = {}) {
  const spec = kinds[kind], saved = spec.attacks, foes = createFoes([{kind,at:[0,0],...spec.water ? {inside:() => true,depth:.45} : {}}],{stand,emit,random:() => .5}), [foe] = foes.all;
  spec.attacks = [{...attack,after:undefined,again:true}];
  try {
    Object.assign(foes.player,{x:0,y:stand(0,apart) ?? 0,z:apart,radius:R});
    Object.assign(foe,{provoked:true,state:'approach',t:0,pause:0,rise:spec.hover ?? 0});
    for (let i = 0; foe.state !== 'warning'; i++) { assert.ok(i < 400,kind+' '+attack.id+' begins'); foe.x = foe.z = 0; foes.step(); }
    foe.x = foe.px = foe.z = foe.pz = 0;
    const {plan} = foe;
    let left = 900;
    while (foe.t < from) { assert.ok(left--,'it comes to step '+from); foes.step(); }
    Object.assign(foes.player,then);
    while (plan.shot ? foes.shots.some(s => s.live) || foe.plan === plan : foe.plan === plan && foe.t <= plan.strike[1]) {
      assert.ok(left--,'it comes to an end');
      foes.step();
      if (each(foes,foe,plan) === false) return;
    }
  } finally { spec.attacks = saved; }
}

// The parts of a body that strike. Of the others the whole body does.
const claws = /^(hand|finger)[LR]$/, parts = {'crab charge':claws,'crab pinch':claws,'frostcrab charge':claws,'frostcrab pinch':claws,'wolf bite':/^(head|jaw)$/,'goldperch bite':/^(head|jaw)$/,'guard slam':/^(shield|foreL)$/};
const files = {};
// The skin at a step, from the spot the monster stands on.
function skin(kind, attack, step) {
  const model = files[kind] ??= readClips(kinds[kind].file), [begun,clip] = attack.clips.findLast(([at]) => at <= step), world = model.pose(clip,(step-begun)/60), [x,,z] = model.joint(world,'root'), by = parts[kind+' '+attack.id];
  return model.skin(world,by && (name => by.test(name))).map(p => [p[0]-x,p[1],p[2]-z]);
}
const cell = .05, half = 60, side = half*2+1;
// Where the middle of a player is touched by that skin, `up` above the ground: cells of 5 cm around the monster.
function touched(points, up) {
  const cells = new Uint8Array(side*side), done = new Set();
  for (const [l,h,f] of points) {
    const y = h+up, off = Math.max(0,y-(H-R),R-y), key = Math.round(l/.03)+','+Math.round(f/.03)+','+Math.round(off/.03);
    if (off >= R || done.has(key)) continue;
    done.add(key);
    const r = Math.sqrt(R*R-off*off), i = Math.round(l/cell), j = Math.round(f/cell), n = Math.ceil(r/cell);
    for (let a = i-n; a <= i+n; a++) for (let b = j-n; b <= j+n; b++) if (Math.abs(a) <= half && Math.abs(b) <= half && Math.hypot(a*cell-l,b*cell-f) <= r+cell/2) cells[(a+half)*side+b+half] = 1;
  }
  return cells;
}
// For a player on every spot of a grid in front of it: whether he is hurt and whether he sees himself touched while it hits.
function compare(kind, attack, apart) {
  const spec = kinds[kind], drawn = new Map(), hurt = [], seen = [], step = attack.rush?.[2] > 3 ? .2 : .1;
  const at = (t, up) => { const h = Math.round(up/.04)*.04, key = t+'|'+h; if (!drawn.has(key)) drawn.set(key,touched(skin(kind,attack,t),h)); return drawn.get(key); };
  for (let z = 0; z <= (attack.rush ? apart+2 : 3); z += step) for (let x = -1.8; x <= 1.81; x += step) {
    // Not where its own body is.
    if (spec.discs.some(([d,r]) => Math.hypot(x,z-d) < r+R)) continue;
    const target = body(x,z);
    let hit = false, near = false;
    during(kind,attack,apart,attack.lock+1,{x,z},(foes, foe) => {
      if (!foe.striking) return;
      hit ||= meets(foe,target);
      for (const k of [.5,1]) {
        const dx = x-foe.px-(foe.x-foe.px)*k, dz = z-foe.pz-(foe.z-foe.pz)*k, s = Math.sin(foe.yaw), c = Math.cos(foe.yaw), i = Math.round((dx*c-dz*s)/cell), j = Math.round((dx*s+dz*c)/cell);
        if (Math.abs(i) <= half && Math.abs(j) <= half) near ||= at(foe.t-1+k,foe.py+(foe.y-foe.py)*k)[(i+half)*side+j+half] === 1;
      }
    });
    if (hit) hurt.push([x,z]);
    if (near) seen.push([x,z]);
  }
  const off = (from, to) => from.map(p => Math.min(...to.map(q => Math.hypot(p[0]-q[0],p[1]-q[1]))));
  return {hurt,seen,more:Math.max(0,...off(hurt,seen)),less:Math.max(0,...off(seen,hurt))};
}

// [kind, attack, how far ahead he was when it aimed, the most metres it may hit past what is seen, and the most it may be seen past what hits].
// All that is seen and does not hurt is in the player's favour: the ice on the outside of the frost crab's claw, fins and tail, the rim of
// the snail's shell, and the belly of the gold fish as it leaves the water right beside him.
for (const [kind,id,apart,more,less] of [
  ['crab','charge',3,.21,.21],['crab','pinch',1.4,.15,.15],['frostcrab','charge',3,.21,.29],['frostcrab','pinch',1.4,.15,.45],
  ['perch','leap',4.5,.29,.41],['goldperch','leap',4.5,.21,1.45],['slime','slam',2.4,.15,.15],
  ['wolf','bite',1.3,.11,.15],['guard','slam',1.25,.21,.21],['goldperch','bite',1.4,.15,.15],['snail','ram',2.5,.43,.85]
]) test(`${kind} ${id}: it hurts where it is seen to touch, and only there`,() => {
  const {hurt,seen,more:past,less:short} = compare(kind,kinds[kind].attacks.find(a => a.id === id),apart), told = `hurt at ${hurt.length} spots, seen at ${seen.length}, past ${past.toFixed(2)} m, short ${short.toFixed(2)} m`;
  assert.ok(hurt.length && seen.length,told);
  assert.ok(past <= more && short <= less,told);
});

test('a crab hits with both claws, as far to its left as to its right',() => {
  for (const kind of ['crab','frostcrab']) for (const id of ['pinch','charge']) {
    const attack = kinds[kind].attacks.find(a => a.id === id), apart = id === 'pinch' ? 1.4 : 3, reach = [0,0];
    assert.equal(attack.arms,2);
    for (const [n,way] of [1,-1].entries()) for (let x = 0; x < 1.6; x += .05) for (let z = apart-.6; z <= apart+.61; z += .2) {
      if (Math.hypot(x,z) < .75+R) continue;
      const target = body(x*way,z);
      during(kind,attack,apart,attack.lock+1,{x:x*way,z},(foes, foe) => { if (foe.striking && meets(foe,target)) { reach[n] = Math.max(reach[n],x); return false; } });
    }
    assert.ok(reach.every(x => x >= .75 && x <= 1.1) && Math.abs(reach[0]-reach[1]) <= .21,`${kind} ${id} reaches ${reach.map(x => x.toFixed(2))}`);
  }
});

test('fight.js tries every arm of a blow',() => {
  const fight = readFileSync(new URL('../docs/demos/floor-024/fight.js',import.meta.url),'utf8');
  assert.match(fight,/arm < \(foe\.plan\?\.arms \?\? 1\); arm\+\+\) for \(const \{point\} of sweep\(k => foe\.blade\(k,arm\),\[body\],foe\.struck,foe\.reach\)\)/);
});

for (const [kind,id] of [['goblin','throw'],['slime','spit']]) test(`${kind} ${id}: it meets a player who stays, and is down right behind him`,() => {
  const attack = kinds[kind].attacks.find(a => a.id === id), {radius,past} = thrown[attack.shot.kind];
  for (const apart of [1.2,attack.range[0],(attack.range[0]+attack.range[1])/2,attack.range[1]]) for (const level of apart < 2 ? [0] : [-1.2,0,1.2]) {
    const stand = (x, z) => z > apart/2 ? level : 0, path = [], ends = [], told = `${apart} m away, ${level} m up`;
    during(kind,attack,apart,attack.lock+1,{},foes => {
      const shot = foes.shots.find(s => s.live);
      if (shot) path.push(shot.blade(0),shot.blade(1));
    },{stand,emit:(name, shot, x, y, z) => { if (['clink','splash'].includes(name)) ends.push([x,y,z]); }});
    const hits = z => { for (let i = 0; i < path.length; i += 2) if (sweep(k => path[i].map((p,n) => p.map((v,j) => v+(path[i+1][n][j]-v)*k)),[body(0,z,level)],new Set(),radius).length) return true; return false; };
    assert.ok(hits(apart),told+': he is hit');
    assert.ok(hits(apart+.5) && !hits(apart+past+radius+R+.1),told+': nobody farther behind him is');
    // The drops and the clink are where the danger ends.
    assert.equal(ends.length,1,told);
    assert.ok(ends[0][2] > apart && ends[0][2] <= apart+past+.15 && Math.abs(ends[0][1]-level) < .25,`${told}: down at ${ends[0].map(v => v.toFixed(2))}`);
  }
});
test('from high above a thrown thing still comes down',() => {
  const attack = kinds.goblin.attacks.find(a => a.id === 'throw');
  for (const drop of [2,3,4]) {
    let steps = 0, last = null;
    during('goblin',attack,2,attack.lock+1,{y:-drop},foes => { const shot = foes.shots.find(s => s.live); if (shot) { steps++; last = [shot.y,shot.z]; } },{stand:(x, z) => z > 1 ? -drop : 0});
    assert.ok(steps < thrown.nut.life && last[1] < 2+thrown.nut.past+.2,`${drop} m: ${steps} steps, ends at ${last}`);
  }
});

for (const kind of ['perch','goldperch']) test(`${kind}: it leaps over the player's head and hurts only where it comes down`,() => {
  const attack = kinds[kind].attacks[0], {over,strike,lock} = attack;
  for (const apart of [3,4.5,5.7]) {
    // Whoever has run in below it is neither hit nor pushed, and does not hold it up: it goes as far as with nobody there.
    const ends = [], z = apart/2;
    if (apart > 4) for (const x of [0,40]) {
      const target = body(x,z);
      during(kind,attack,apart,lock+1,{x,z},(foes, foe, plan) => {
        if (foe.t >= over[0] && foe.t < over[1]) assert.equal(foes.pushed([0,0]),false,'step '+foe.t);
        if (foe.striking) assert.ok(!meets(foe,target),`hit below it at step ${foe.t}, ${apart} m`);
        if (foe.t === plan.strike[1]) ends.push(foe.z);
      });
    }
    if (ends.length) assert.ok(Math.abs(ends[0]-ends[1]) < .05,`${apart} m: it comes down at ${ends}`);
    // It comes down on him who stays, and what is seen of it is clear of heads until then.
    let hit = 0;
    const target = body(0,apart);
    during(kind,attack,apart,lock+1,{},(foes, foe) => { if (!hit && foe.striking && meets(foe,target)) hit = foe.t; });
    assert.ok(hit > (strike[0]+strike[1])/2,`${apart} m: hit at step ${hit}`);
  }
});

test('the V on the water closes where the front of the leap comes down',async () => {
  const T = await import('three'), { createFoeFx } = await import('../docs/demos/floor-024/foe-fx.js');
  const ahead = Number(readFileSync(new URL('../docs/demos/floor-024/foe-group.js',import.meta.url),'utf8').match(/lurking\.bound\+([\d.]+)/)[1]);
  for (const kind of ['perch','goldperch']) for (const apart of [2.5,4.5,5.7]) {
    const attack = kinds[kind].attacks[0], scene = new T.Scene(), fx = createFoeFx(scene), wake = scene.children[1], far = [];
    let front = 0;
    during(kind,attack,apart,10,{},(foes, foe, plan) => {
      if (foe.state === 'warning') { fx.wake(foe,foe.t/plan.warn,foe.bound+ahead); far.push(wake.children[0].scale.z); }
      if (foe.striking) for (let z = apart; z < apart+2; z += .1) if (meets(foe,body(0,z))) front = Math.max(front,z-R);
    });
    assert.ok(far.every((v,i) => !i || v >= far[i-1]-.01),'it only grows');
    assert.ok(Math.abs(far.at(-1)-front) < .45,`${kind} ${apart} m: the V ends at ${far.at(-1).toFixed(2)}, the blow at ${front.toFixed(2)}`);
    fx.dispose();
  }
});

// It walks up by itself and begins wherever its `range` lets it: from there it has to reach him.
// Not so far: the moths miss now and then from the end of their 4 m, as they always did.
const early = ['moth dust'];
for (const [kind,spec] of Object.entries(kinds)) for (const attack of spec.attacks) if (attack.damage && !early.includes(kind+' '+attack.id)) test(`${kind} ${attack.id}: a player who stands still is hit every time it comes to him`,() => {
  const saved = spec.attacks, missed = [];
  let all = 0;
  spec.attacks = [{...attack,after:undefined,again:true}];
  try {
    for (let seed = 1; seed <= 8; seed++) {
      let n = seed*7919+13, plan = null, hit = false, from = 0, flying = 0;
      const foes = createFoes([{kind,at:[0,-Math.min(spec.sense-.1,2.8+seed*.4)],...spec.water ? {inside:() => true,depth:.45} : {}}],{stand:flat,random:() => (n = n*16807%2147483647)/2147483647}), [foe] = foes.all, target = body(0,0);
      Object.assign(foes.player,{radius:R});
      Object.assign(foe,{provoked:true});
      for (let i = 0; i < 3000; i++) {
        foes.step();
        if (!plan && foe.plan && foe.state === 'warning') { plan = foe.plan; hit = false; from = Math.hypot(foe.x,foe.z); }
        for (const s of attack.shot ? foes.shots : [foe]) if (s.striking && meets(s,target)) hit = true;
        flying = foes.shots.some(s => s.live);
        if (plan && !flying && foe.state !== 'warning' && foe.state !== 'attack') { all++; if (!hit) missed.push(from.toFixed(2)); plan = null; while (foe.plan && foe.state === 'recover') foes.step(); }
      }
    }
  } finally { spec.attacks = saved; }
  assert.ok(all >= 8,'it came '+all+' times');
  assert.equal(missed.length,0,`${missed.length} of ${all} missed, begun at ${[...new Set(missed)].join(', ')} m`);
});

// The three that come closer than they used to: from there nobody is caught who goes once it has aimed, at the speed of a fight. The guard's shield is on its left (+x): there he has to go sooner.
for (const [kind,id,ways] of [['wolf','bite',[1,-1]],['guard','slam',[-1]],['goldperch','bite',[1,-1]]]) test(`${kind} ${id}: begun from as far as it may, it hits who stands and misses who steps out of it`,() => {
  const attack = kinds[kind].attacks.find(a => a.id === id), apart = attack.range[1], {side,back} = speeds.combat;
  const met = (vx, vz) => {
    let hit = false, n = 0;
    during(kind,attack,apart,attack.lock+1,{},(foes, foe) => {
      const {player} = foes;
      if (foe.striking) hit ||= meets(foe,body(player.x,player.z));
      n++;
      player.x = vx*n/60; player.z = apart+vz*n/60;
    });
    return hit;
  };
  assert.ok(met(0,0),'he stands');
  assert.ok(!met(0,back),'he steps back');
  for (const way of ways) assert.ok(!met(side*way,0),'he steps aside, '+way);
});

test('goldperch: after a leap it swims up and bites, and the bite meets a player who stays',() => {
  for (let seed = 1; seed <= 6; seed++) {
    let n = seed*7919+13, bites = 0, hits = 0;
    const foes = createFoes([{kind:'goldperch',at:[0,-4],inside:() => true,depth:.45}],{stand:flat,random:() => (n = n*16807%2147483647)/2147483647}), [foe] = foes.all, {player} = foes, by = [0,0];
    Object.assign(player,{x:0,y:0,z:0,radius:R});
    foe.provoked = true;
    for (let i = 0; i < 1500 && foe.state !== 'flee'; i++) {
      foes.step();
      if (foes.pushed(by)) { player.x += by[0]; player.z += by[1]; }
      if (foe.plan?.id !== 'bite') continue;
      if (foe.state === 'warning' && foe.t === 1) bites++;
      if (foe.striking && !foe.struck.has('hero') && meets(foe,body(player.x,player.z))) { foe.struck.add('hero'); hits++; }
    }
    assert.ok(bites > 0 && hits === bites,`${hits} of ${bites} bites`);
  }
});
