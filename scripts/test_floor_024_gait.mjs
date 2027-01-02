import test from 'node:test';
import assert from 'node:assert/strict';
import { createGait, gaits, roll } from '../docs/demos/floor-024/gait.js';
import { rollWay } from '../docs/shared/roll/roll.js';
import { createMover, dodge, dodgeStep, fencingSpeed, near, speeds } from '../docs/demos/floor-024/mover.js';
import { heroes } from '../docs/demos/floor-024/combat-data.js';

const dt = 1/60, sides = ['right','left'], rest = {right:1,left:-1};
// A third character nobody has tuned: shorter, with everything scaled from one of the heroes.
const small = structuredClone(gaits.asuna);
small.leg = {hip:[.09,.66],upper:.3,lower:.29,rest:.06};
small.walk.step = .7;
small.run.step = 1.35;
small.combat.step = .48;
small.combat.gap = .38;
const cast = {...gaits,small};

// Walks a list of [steps, vx, vz, mode, yaw change per step] and hands every step to `see`.
function play(spec, plan, see = () => {}) {
  const gait = createGait(spec), b = {x:0,y:.8,z:0,yaw:0};
  let vx = 0, vz = 0, i = 0;
  gait.step({...b,vx,vz,mode:'walk',top:speeds.walk},dt);
  for (const [steps,tx,tz,mode = 'walk',turn = 0] of plan) for (let k = 0; k < steps; k++, i++) {
    const off = Math.hypot(tx-vx,tz-vz), part = Math.min(1,speeds.run/.15*dt/(off || 1));
    vx += (tx-vx)*part;
    vz += (tz-vz)*part;
    b.x += vx*dt;
    b.z += vz*dt;
    b.yaw += turn;
    gait.step({...b,vx,vz,mode,top:mode === 'run' ? speeds.run : mode === 'combat' ? speeds.combat.forward : speeds.walk},dt);
    see(gait,i,b,k);
  }
  return gait;
}
const tour = [[60,0,0],[90,-2.8,0],[90,-6,0,'run'],[70,-3.2,0,'combat'],[70,0,2.8,'combat'],[70,0,-2.8,'combat'],[70,2.2,0,'combat'],
  [90,-2,1,'combat',.03],[60,-6,0,'run'],[60,0,-2.8],[60,0,2.8],[60,0,0]];

test('a planted foot stays where it is through every gait, turn and change of gait', () => {
  for (const [name,spec] of Object.entries(cast)) {
    const held = {};
    let worst = 0;
    play(spec,tour,gait => {
      const now = gait.planted();
      for (const s of sides) {
        if (now[s] && held[s]) worst = Math.max(worst,Math.hypot(now[s][0]-held[s][0],now[s][1]-held[s][1]));
        held[s] = now[s] && (held[s] ?? now[s]);
      }
    });
    assert.ok(worst < .001,`${name} drifts ${worst}`);
  }
});
test('walking keeps a foot down, running leaves the ground, and the hips stay level enough', () => {
  for (const [name,spec] of Object.entries(cast)) {
    for (const [mode,v] of [['walk',2.8],['run',6]]) {
      let air = 0, low = 9, high = -9;
      play(spec,[[260,-v,0,mode]],(gait,i) => {
        if (i < 140) return;
        const {right,left} = gait.planted(), up = gait.pose().hips[1];
        air += !right && !left;
        low = Math.min(low,up);
        high = Math.max(high,up);
      });
      assert.ok(mode === 'walk' ? air === 0 : air > 35 && air < 75,`${name} ${mode} is in the air for ${air} of 120 steps`);
      assert.ok(high-low < .1,`${name} ${mode} bobs by ${high-low}`);
    }
  }
});
test('landings are evenly spaced at the stride of the gait', () => {
  for (const [name,spec] of Object.entries(gaits)) for (const [mode,v] of [['walk',2.8],['run',6]]) {
    const spots = [];
    let before = {};
    play(spec,[[300,-v,0,mode]],(gait,i) => {
      const now = gait.planted();
      for (const s of sides) if (now[s] && !before[s] && i > 120) spots.push(now[s][0]);
      before = now;
    });
    const gaps = spots.slice(1).map((x,i) => Math.abs(x-spots[i]));
    for (const gap of gaps) assert.ok(Math.abs(gap-spec[mode].step) < .12,`${name} ${mode} ${gap}`);
  }
});
test('fencing steps never cross or touch, whatever the direction', () => {
  for (const [name,spec] of Object.entries(gaits)) for (let a = 0; a < 360; a += 45) {
    const c = Math.cos(a*Math.PI/180), s = Math.sin(a*Math.PI/180), v = fencingSpeed(a*Math.PI/180);
    let apart = 9, crossed = 9;
    play(spec,[[40,0,0,'combat'],[150,-c*v,-s*v,'combat']],(gait,i) => {
      if (i < 40) return;
      const {right,left} = gait.pose(), wide = right[2]-left[2]+2*spec.leg.rest;
      apart = Math.min(apart,Math.hypot(right[0]-left[0],wide));
      crossed = Math.min(crossed,wide);
    });
    assert.ok(apart > .16 && crossed > 0,`${name} at ${a}: ${apart} apart, ${crossed} side by side`);
  }
});
test('nothing the skeleton gets jumps between two steps', () => {
  // Limits per step: feet 35 cm and hips 5 cm, angles 30 degrees, all against the body.
  for (const [name,spec] of Object.entries(gaits)) {
    let last;
    const most = {foot:0,hips:0,angle:0};
    play(spec,tour,(gait,i) => {
      const p = gait.pose();
      if (last) {
        for (const s of sides) {
          most.foot = Math.max(most.foot,Math.hypot(...[0,1,2].map(k => p[s][k]-last[s][k])));
          most.angle = Math.max(most.angle,Math.abs(p[s][3]-last[s][3]));
          for (const k of ['swing','bend']) most.angle = Math.max(most.angle,Math.abs(p.arms[s][k]-last.arms[s][k]));
        }
        most.hips = Math.max(most.hips,Math.hypot(...p.hips.map((v,k) => v-last.hips[k])));
        for (const k of ['lean','twist','yaw','tilt']) most.angle = Math.max(most.angle,Math.abs(p[k]-last[k]));
      }
      last = p;
    });
    assert.ok(most.foot < .35 && most.hips < .05 && most.angle < 30,`${name} ${JSON.stringify(most)}`);
  }
});
test('a hero who stops takes at most one small step with each foot and then stands', () => {
  for (const spec of Object.values(cast)) for (const [vx,mode] of [[-2.8,'walk'],[-6,'run'],[-3.2,'combat']]) {
    let before = {}, landings = {right:0,left:0}, still = 0;
    play(spec,[[113,vx,0,mode],[70,0,0,mode === 'combat' ? 'combat' : 'walk']],(gait,i,b,k) => {
      const now = gait.planted();
      if (i > 125) for (const s of sides) landings[s] += Boolean(now[s] && !before[s]);
      if (i > 170) still += Boolean(now.right && now.left);
      before = now;
    });
    assert.ok(landings.right <= 2 && landings.left <= 2 && still === 12,JSON.stringify([landings,still]));
  }
});
test('a jump to another place starts over on both feet', () => {
  const gait = play(gaits.kirito,[[100,-6,0,'run']]);
  gait.step({x:50,y:0,z:9,yaw:1,vx:0,vz:0,mode:'walk',top:2.8},dt);
  const {right,left} = gait.planted();
  assert.ok(Math.hypot(right[0]-50,right[1]-9) < .3 && Math.hypot(left[0]-50,left[1]-9) < .3);
  assert.ok(gait.pose().arms.right.swing < 5);
});
test('the sole rolls over heel, ball and toes without sinking', () => {
  const {sole} = gaits.kirito;
  for (let a = -30; a <= 80; a += 5) {
    const [f,u] = roll(sole,a), t = a*Math.PI/180, at = [f,u+sole.height];
    const point = x => [at[0]+x*Math.cos(t)-sole.height*Math.sin(t),at[1]-x*Math.sin(t)-sole.height*Math.cos(t)];
    const [,heel] = point(sole.heel), [bf,ball] = point(sole.ball);
    assert.ok(heel > -1e-9 && ball > -1e-9,`${a}: ${heel} ${ball}`);
    if (a > 0 && a <= sole.bend) assert.ok(Math.abs(ball) < 1e-9 && Math.abs(bf-sole.ball) < 1e-9);
  }
});
test('the guard of the gait is the stance the sword moves start and end in', () => {
  for (const [id,{ready}] of Object.entries(heroes)) for (const s of sides) {
    assert.equal(gaits[id].combat.feet[s][0],ready[s][0]);
  }
});

const key = (forward,right = 0) => ({forward,right,yaw:.4,analog:false}), stick = v => ({...key(v),analog:true});
// Runs the mover as main.js does, with whole steps inside frames of any length.
function drive(input, options, fps, seconds) {
  const mover = createMover();
  let carried = 0, x = 0, z = 0, gone, facing = .4, steps = 0;
  for (let f = 0; f < seconds*fps; f++) for (carried += 1/fps; carried >= dt; carried -= dt) {
    gone = mover.step(input,facing,{combat:false,held:false,target:.4,...options},dt);
    facing = gone.yaw;
    if (steps++ >= 30) { x += mover.velocity[0]*dt; z += mover.velocity[1]*dt; }
  }
  return {speed:Math.hypot(x,z)/((steps-30)*dt),mode:gone.mode,yaw:facing};
}
test('speeds are right within 2 % at 30, 60 and 144 FPS', () => {
  for (const fps of [30,60,144]) for (const [input,options,want] of [[key(1),{},2.8],[key(1,1),{},2.8],[key(1),{held:true},6],
    [key(1),{combat:true},3.2],[key(0,1),{combat:true},2.8],[key(-1),{combat:true},2.2],[key(1),{combat:true,held:true},3.2]]) {
    const {speed} = drive(input,options,fps,4);
    assert.ok(Math.abs(speed/want-1) < .02,`${fps} FPS ${JSON.stringify(options)}: ${speed} for ${want}`);
  }
});
test('keys run only with Shift, a stick runs when it is pushed all the way, and Shift alone does nothing', () => {
  assert.equal(drive(key(1),{},60,1).mode,'walk');
  assert.equal(drive(key(0),{held:true},60,1).speed,0);
  assert.equal(drive(stick(.95),{},60,1).mode,'run');
  assert.equal(drive(stick(.88),{},60,1).mode,'walk');
  assert.ok(Math.abs(drive(stick(.425),{},60,2).speed-1.4) < .03);
  const mover = createMover();
  const modes = [.8,.95,.88,.8].map(v => mover.step(stick(v),0,{},dt).mode);
  assert.deepEqual(modes,['walk','run','run','walk']);
});
test('the body looks along its way outside a fight and at the enemy in one, a turn at a time', () => {
  assert.ok(Math.abs(near(drive(key(0,1),{},60,1).yaw,.4-Math.PI/2)) < .02);
  assert.ok(Math.abs(near(drive(key(0,1),{combat:true,target:2},60,1).yaw,2)) < .02);
  const turn = createMover().step(key(0),0,{combat:true,target:3},dt).yaw;
  assert.ok(turn > 0 && turn <= 6.2832*dt+1e-9);
});
test('the dodge covers 3.6 m in 30 steps, is safe in all of them and leaves .35 s before the next', () => {
  const path = Array.from({length:dodge.steps},(_,i) => dodgeStep(i));
  assert.ok(Math.abs(path.reduce((a,b) => a+b)-3.6) < 1e-9 && path.length === 30 && path[0] > path.at(-1)*2);
  assert.deepEqual(dodge.safe,[0,dodge.steps-1]);
  assert.equal(dodge.cooldown-dodge.steps,21);
});
test('a roll takes as long as the caller says and ends in the stance', () => {
  for (const [name,spec] of Object.entries(cast)) for (const steps of [21,30]) for (const angle of [0,1.2,-1.5,Math.PI]) {
    const gait = createGait(spec), b = {x:0,y:0,z:0,yaw:0,vx:0,vz:0}, way = rollWay(angle);
    gait.reset({...b,mode:'combat'});
    let last = null, over = 0;
    for (let i = 1; i <= steps; i++) {
      gait.step({...b,mode:'roll',share:i/steps,...way},dt);
      const now = gait.roll();
      assert.ok([now,gait.pose()].every(p => Object.values(p).flat().every(v => typeof v !== 'number' || Number.isFinite(v))),name+' has a value that is not a number');
      if (last) assert.ok(Math.abs(now.flip-last.flip) < 40 && Math.abs(now.turn-last.turn) < 40,name+' jumps');
      over = Math.max(over,now.over);
      last = now;
    }
    assert.equal(over,1);
    assert.ok(Math.abs(last.turn) < 1e-6 && Math.abs(last.flip%360) < 1e-6 && last.own < 1e-6,name+' does not come to its feet');
    for (const side of sides) gait.stance()[side].forEach((v,i) => assert.ok(Math.abs(v-last[side][i]) < 1e-6));
    gait.step({...b,mode:'combat',top:3.2},dt);
    assert.equal(gait.roll(),null);
  }
});
test('a roll goes over the back when that is nearer, so nobody turns further than 100 degrees', () => {
  assert.equal(rollWay(0).back,false);
  assert.ok(rollWay(Math.PI).back && Math.abs(rollWay(Math.PI).turn) < 1e-9);
  for (let a = -3.1; a < 3.2; a += .1) assert.ok(Math.abs(rollWay(a).turn) <= 100*Math.PI/180+1e-9);
});
test('without roll data the dodge is still the long fencing step', () => {
  const gait = createGait(gaits.kirito), b = {x:0,y:0,z:0,yaw:0};
  gait.reset({...b,mode:'combat'});
  for (let i = 0; i < 21; i++) { b.x -= .1; gait.step({...b,vx:-6,vz:0,mode:'dodge',top:7},dt); }
  assert.equal(gait.roll(),null);
  assert.ok(gait.pose().hips[1] < -.1);
});
test('a step of the gait is cheap', t => {
  const from = performance.now();
  let n = 0;
  for (let i = 0; i < 5; i++) play(gaits.kirito,tour,gait => { gait.pose(); n++; });
  const ms = (performance.now()-from)/n;
  t.diagnostic(`${ms.toFixed(4)} ms for a step and a pose`);
  assert.ok(ms < .2);
});
