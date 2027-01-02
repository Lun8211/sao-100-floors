import test from 'node:test';
import assert from 'node:assert/strict';
import { chase, dummies, heroes, reach } from '../docs/demos/floor-024/combat-data.js';
import { begin, limbAt, place, poseAt } from '../docs/demos/floor-024/moves.js';
import { segmentGap, sweep as judge } from '../docs/demos/floor-024/hit.js';

const far = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const mix = (a,b,k) => a.map((v,i) => v+(b[i]-v)*k);
const post = (id,x,z,radius = .32,height = 1.8) => ({id,capsules:[{a:[x,radius,z],b:[x,height-radius,z],radius}]});
const slide = (from,to) => k => [mix(from[0],to[0],k),mix(from[1],to[1],k)];
const slack = .12, limit = .32+slack, sweep = (blade,targets,struck) => judge(blade,targets,struck,slack);

// The attacker stands at the origin facing +x; the step of the move carries the body along.
const facing = Math.PI, by = (raw,i) => [raw.by].flat()[i] ?? [raw.by].flat()[0];
// Many targets meet the same swing, so every place of a blade is worked out once per move.
const blades = new WeakMap();
function worldBlade(hero,move,t,by) {
  if (!blades.has(move)) blades.set(move,new Map());
  const known = blades.get(move), key = `${hero.id} ${by} ${t}`;
  if (!known.has(key)) known.set(key,limbAt(hero,move,t,by).map(p => place([poseAt(move,t).step,0,0],facing,p)));
  return known.get(key);
}
function attack(hero,raw,targets,window = 0,around = slack,move = begin(raw,hero.ready)) {
  const [from,to] = raw.hits[window], struck = new Set(), hits = [];
  for (let t = from; t < to; t++) hits.push(...judge(k => worldBlade(hero,move,t+k,by(raw,window)),targets,struck,around).map(h => ({...h,step:t})));
  return hits;
}

test('the player reaches 25 cm around the blade, enemies 5 cm', () => {
  assert.deepEqual(reach,{player:.25,enemy:.05});
  for (const [around,gap,hits] of [[reach.player,.24,1],[reach.player,.26,0],[reach.enemy,.04,1],[reach.enemy,.06,0]]) {
    const still = () => [[0,1,0],[1,1,0]], post = {id:'p',capsules:[{a:[.5,0,.3+gap],b:[.5,2,.3+gap],radius:.3}]};
    assert.equal(judge(still,[post],new Set(),around).length,hits,`${around} at ${gap}`);
  }
});
test('gap between crossing, parallel, overlapping and zero-length segments', () => {
  const near = (args,gap,point) => {
    const found = segmentGap(...args);
    assert.ok(Math.abs(found.gap-gap) < 1e-9 && (!point || far(found.point,point) < 1e-9),JSON.stringify(found));
  };
  near([[-1,0,0],[1,0,0],[0,-1,.5],[0,1,.5]],.5,[0,0,.25]);
  near([[-1,0,0],[1,0,0],[0,-1,0],[0,1,0]],0,[0,0,0]);
  near([[0,0,0],[1,0,0],[0,.3,0],[1,.3,0]],.3);
  near([[0,0,0],[1,0,0],[3,.0,0],[4,0,0]],2,[2,0,0]);
  near([[0,0,0],[1,0,0],[.5,0,0],[2,0,0]],0);
  near([[0,0,0],[0,0,0],[-1,.4,0],[1,.4,0]],.4,[0,.2,0]);
  near([[-1,.4,0],[1,.4,0],[0,0,0],[0,0,0]],.4,[0,.2,0]);
  near([[1,2,3],[1,2,3],[1,2,5],[1,2,5]],2,[1,2,4]);
  near([[0,0,0],[1,0,0],[2,1,0],[2,2,0]],Math.SQRT2,[1.5,.5,0]);
});
test('gap agrees with brute force on skew segments', () => {
  let seed = 7;
  const next = () => (seed = seed*16807%2147483647)/2147483647*2-1, point = () => [next(),next(),next()];
  for (let i = 0; i < 300; i++) {
    const [a,b,c,d] = [point(),point(),point(),point()];
    let least = 9;
    for (let s = 0; s <= 60; s++) for (let t = 0; t <= 60; t++) least = Math.min(least,far(mix(a,b,s/60),mix(c,d,t/60)));
    const {gap} = segmentGap(a,b,c,d);
    assert.ok(gap <= least+1e-9 && least-gap < .03);
  }
});
test('grazing counts and a miss just outside the tolerance does not', () => {
  for (const [off,hit] of [[limit-.001,1],[limit+.001,0],[-limit+.001,1],[-limit-.001,0]]) {
    const passing = slide([[-2,1,off],[-1,1,off]],[[1,1,off],[2,1,off]]);
    assert.equal(sweep(passing,[post('p',0,0)],new Set()).length,hit,`off ${off}`);
  }
  const top = 1.8+slack;
  for (const [y,hit] of [[top-.001,1],[top+.001,0]]) {
    assert.equal(sweep(slide([[-1,y,-2],[1,y,-2]],[[-1,y,2],[1,y,2]]),[post('p',0,0)],new Set()).length,hit);
  }
});
test('a blade parallel to the post, a zero-length blade and a still blade are judged alike', () => {
  const upright = (x,z) => [[x,.5,z],[x,1.4,z]], dot = (x,z) => [[x,1,z],[x,1,z]];
  for (const blade of [upright,dot]) {
    const [hit] = sweep(slide(blade(-1,.2),blade(1,.2)),[post('p',0,0)],new Set());
    // First touch is where the gap has closed to the limit, halfway to the centre line.
    const x = -Math.sqrt(limit**2-.2**2);
    assert.ok(far([hit.point[0],hit.point[2]],[x/2,.1]) < .002 && Math.abs(hit.at-(x+1)/2) < .002);
    assert.equal(sweep(slide(blade(-1,.45),blade(1,.45)),[post('p',0,0)],new Set()).length,0);
    assert.equal(sweep(() => blade(.3,0),[post('p',0,0)],new Set()).length,1);
    assert.equal(sweep(() => blade(.5,0),[post('p',0,0)],new Set()).length,0);
  }
  const ball = {id:'ball',capsules:[{a:[0,1,0],b:[0,1,0],radius:.1}]};
  assert.equal(sweep(slide(upright(-1,0),upright(1,0)),[ball],new Set()).length,1);
});
test('a blade that jumps clean over a thin target within one step still hits it', () => {
  const wire = {id:'wire',capsules:[{a:[0,0,0],b:[0,2,0],radius:0}]};
  for (const reach of [.2,1,3]) {
    const blade = slide([[-reach,1,0],[-reach,1,.9]],[[reach,1,0],[reach,1,.9]]);
    const [hit] = sweep(blade,[wire],new Set());
    assert.ok(Math.abs(hit.at-(reach-slack)/(2*reach)) < .003,`reach ${reach}`);
  }
  assert.equal(sweep(slide([[-3,1,slack+.001],[-3,1,.9]],[[3,1,slack+.001],[3,1,.9]]),[wire],new Set()).length,0);
});
test('one attack hits each target once, in the order it reaches them', () => {
  const struck = new Set(), row = [post('far',1.5,0),post('near',0,0),post('aside',0,3)];
  const pass = slide([[-1,1,0],[-1,1,1]],[[3,1,0],[3,1,1]]);
  assert.deepEqual(sweep(pass,row,struck).map(h => h.target),['near','far']);
  assert.deepEqual(sweep(pass,row,struck),[]);
  assert.equal(sweep(pass,row,new Set()).length,2);
  const body = {id:'two',capsules:[...post('',1,0).capsules,...post('',0,0).capsules]};
  const hits = sweep(pass,[body],new Set());
  assert.ok(hits.length === 1 && hits[0].point[0] < 0);
});
// Where the steps of a move carry the hero through the dummy, which here does not stop anyone, the far distance counts instead.
test('every hit of every move reaches the straw dummy, plain ones from 1.8 m and skills from where they begin', () => {
  for (const hero of Object.values(heroes)) for (const raw of [...hero.moves,...hero.skills.filter(m => !m.guard)]) {
    // A wave over the ground does not ask where the sword is.
    if (raw.area) { assert.ok(raw.area+dummies.straw.radius > chase.gap,raw.id); continue; }
    raw.hits.forEach((_,i) => {
      const reached = far => attack(hero,raw,[post('straw',far,0,dummies.straw.radius,dummies.straw.height)],i,raw.name ? reach.player : slack).length;
      const from = raw.dash ? [raw.dash+chase.gap] : raw.name ? [1.8,chase.gap] : [1.8];
      assert.equal(Math.max(...from.map(reached)),1,`${hero.id} ${raw.windup}/${i}`);
    });
  }
});
test('hits match a fine sampling of the same curve over a grid of angles and distances', t => {
  let hit = 0, missed = 0, close = 0;
  for (const hero of Object.values(heroes)) for (const raw of [...hero.moves,...hero.skills.filter(m => !m.guard)]) {
    const move = begin(raw,hero.ready), [from,to] = raw.hits[0];
    const fine = Array.from({length:(to-from)*60+1},(_,i) => worldBlade(hero,move,from+i/60,by(raw,0)));
    for (let angle = -180; angle < 180; angle += 20) for (let range = .6; range < 3.6; range += .3) {
      const target = post('p',range*Math.cos(angle*Math.PI/180),range*Math.sin(angle*Math.PI/180));
      const [{a,b}] = target.capsules;
      const least = Math.min(...fine.map(blade => segmentGap(...blade,a,b).gap));
      if (Math.abs(least-limit) < .004) { close++; continue; }
      const found = attack(hero,raw,[target],0,slack,move).length;
      assert.equal(found,least < limit ? 1 : 0,`${hero.id} ${raw.windup} angle ${angle} range ${range.toFixed(1)} gap ${least}`);
      if (found) hit++; else missed++;
    }
  }
  t.diagnostic(`${hit} hits, ${missed} misses, ${close} within 4 mm of the limit skipped`);
  assert.ok(hit > 100 && missed > 100);
});
test('30, 60, 120 and 144 frames a second give the same hits', () => {
  const row = [post('far',6.7,0),post('a',1.7,0),post('b',1.4,-.9),post('c',1.5,1),post('d',-1,0)];
  const drive = (hero,raw,fps) => {
    const move = begin(raw,hero.ready), struck = raw.hits.map(() => new Set()), log = [];
    let step = 0, owed = 0;
    while (step < raw.windup+raw.active) {
      for (owed += 60/fps; owed >= 1-1e-9; owed--, step++) {
        raw.hits.forEach(([from,to],i) => {
          if (step >= from && step < to) log.push(...sweep(k => worldBlade(hero,move,step+k,by(raw,i)),row,struck[i]).map(h => ({...h,step,i})));
        });
      }
    }
    return log;
  };
  for (const hero of Object.values(heroes)) for (const raw of [...hero.moves,...hero.skills.filter(m => !m.guard)]) {
    const [first,...others] = [60,30,120,144].map(fps => drive(hero,raw,fps));
    assert.ok(first.length || raw.area);
    for (const log of others) assert.deepEqual(log,first);
  }
});
