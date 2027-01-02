// Walking, running and fencing steps. Two feet live in world space: a planted foot never moves, a lifted one flies to
// where the hip will need it. No DOM and no Three.js here.
// Character space is [forward, up, right] in metres from the body's spot on the ground, angles are degrees.

import { rollAt } from '../../shared/roll/roll.js';

const rad = Math.PI/180;
const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
const mix = (a,b,k) => a+(b-a)*k;
const smooth = (v,from = 0,to = 1) => { const k = clamp((v-from)/(to-from),0,1); return k*k*(3-2*k); };
const wrap = (v,round) => v-round*Math.round(v/round);
// Ease in and out, yet still under way at both ends, so a foot neither trails nor overreaches.
const glide = (s,m) => s*s*(3-2*s)+m*s*(1-s)*(1-2*s);
const least = (a,b) => (a+b-Math.hypot(a-b,.025))/2;
const sides = ['right','left'];

// Where the ankle goes when the sole rolls by `pitch` (toes down is positive) without slipping: over the heel, or over
// the ball with the toes flat up to `bend` and from there over the tip.
export function roll(sole, pitch, bend = sole.bend) {
  const turn = ([f,u],a) => [f*Math.cos(a)+u*Math.sin(a),u*Math.cos(a)-f*Math.sin(a)];
  const over = (at,[f,u],a) => turn([f-at,u],a).map((v,i) => i ? v : v+at);
  const a = pitch*rad, start = [0,sole.height];
  const end = a < 0 ? over(sole.heel,start,a) : over(sole.toe,over(sole.ball,start,Math.min(a,bend*rad)),Math.max(0,a-bend*rad));
  return [end[0],end[1]-sole.height];
}

// Numbers of one way to move, at its top speed.
//   step       metres between two footfalls          duty    share of the cycle a foot is down
//   lag        how far the second foot is behind the first, in cycles      gap  room kept between the feet along the way
//   ahead      share of the stance in front of the hip
//   strike, push, tuck   foot pitch at touch-down, take-off and in the air       lift, early  height and timing of the swing
//   drop, bob  hips below standing, and their rise and fall        sway, yaw, tilt, twist  hips sideways and round, chest against them
//   swing, bend, pump, out   arms: to and fro, elbow, extra elbow in front, away from the body        curl  fingers
export const gaits = {
  kirito:{
    leg:{hip:[.102,.845],upper:.387,lower:.371,rest:.167},
    sole:{height:.092,heel:-.065,ball:.115,toe:.2,bend:32},
    stand:{feet:{right:[-.02,.115,9],left:[.03,.115,9]},drop:.006,lean:0,arms:[2,13,15]},
    walk:{step:.88,duty:.54,lag:.5,ahead:.5,width:.075,toe:5,strike:-19,push:44,tuck:30,lift:.05,early:.8,
      drop:.05,bob:.008,sway:.022,yaw:12,tilt:3,twist:8,lean:4,curl:24,swing:25,bend:14,pump:20,out:11},
    run:{step:1.72,duty:.26,lag:.5,ahead:.42,width:.045,toe:2,strike:-5,push:62,tuck:78,lift:.3,early:.72,
      drop:.078,bob:-.03,sway:.01,yaw:13,tilt:3,twist:17,lean:18,curl:62,swing:42,bend:84,pump:22,out:14},
    combat:{step:.56,duty:.48,lag:.22,gap:.45,ahead:.5,toe:0,strike:-4,push:34,tuck:8,lift:.05,early:.9,
      drop:.115,bob:.008,sway:.01,yaw:3,tilt:1,twist:0,lean:7,curl:22,swing:0,bend:30,pump:0,out:12,
      feet:{right:[-.16,.15,42],left:[.16,.11,2]}}
  },
  asuna:{
    leg:{hip:[.112,.787],upper:.361,lower:.342,rest:.071},
    sole:{height:.086,heel:-.055,ball:.1,toe:.185,bend:30},
    stand:{feet:{right:[0,.07,5],left:[-.01,.07,6]},drop:.004,lean:0,arms:[0,12,15]},
    walk:{step:.8,duty:.54,lag:.5,ahead:.5,width:.045,toe:2,strike:-17,push:42,tuck:28,lift:.045,early:.8,
      drop:.045,bob:.008,sway:.02,yaw:11,tilt:4,twist:7,lean:2,curl:20,swing:20,bend:16,pump:14,out:14},
    run:{step:1.58,duty:.26,lag:.5,ahead:.42,width:.03,toe:1,strike:-5,push:60,tuck:74,lift:.28,early:.72,
      drop:.07,bob:-.026,sway:.008,yaw:14,tilt:4,twist:16,lean:15,curl:55,swing:36,bend:88,pump:18,out:17},
    combat:{step:.54,duty:.48,lag:.22,gap:.43,ahead:.5,toe:0,strike:-4,push:34,tuck:8,lift:.045,early:.9,
      drop:.105,bob:.008,sway:.008,yaw:3,tilt:1,twist:0,lean:6,curl:22,swing:0,bend:30,pump:0,out:14,
      feet:{right:[.17,.09,2],left:[-.17,.11,48]}}
  }
};
// The dodge is the fencing step with one long flight.
const dash = {duty:.36,lag:.2,lift:.07,drop:.2,lean:9,push:40,gap:.56};

export function createGait(spec) {
  const {leg,sole,stand} = spec, long = leg.upper+leg.lower;
  const numbers = Object.keys(spec.walk).concat('gap').filter(k => typeof spec.walk[k] !== 'object');
  const now = {}, feet = {};
  let body = null, phase = 0, moving = false, pace = 0, way = [1,0], lead = 'right', vx = 0, vz = 0, climb = 0, push = [0,0], swing = 0, spread = 0, guard = 0, bank = 0, age = 0, height = 0, shape, rolling = null;

  const world = (b,f,r) => [b.x-f*Math.cos(b.yaw)-r*Math.sin(b.yaw),b.z+f*Math.sin(b.yaw)-r*Math.cos(b.yaw)];
  const local = (b,x,z) => { const dx = x-b.x, dz = z-b.z; return [-dx*Math.cos(b.yaw)+dz*Math.sin(b.yaw),-dx*Math.sin(b.yaw)-dz*Math.cos(b.yaw)]; };
  // Where a foot belongs under the body, as [forward, right, toes out].
  function home(side) {
    const out = side === 'right' ? 1 : -1, still = stand.feet[side], set = spec.combat.feet[side];
    const gone = smooth(pace,0,.5), calm = [mix(still[0],0,gone),mix(still[1],now.width,gone),mix(still[2],now.toe,gone)];
    let [f,r] = [set[0],set[1]*out];
    if (gone) {
      const along = f*way[0]+r*way[1], want = (side === lead ? 1 : -1)*now.gap/2;
      f += way[0]*(want-along)*gone;
      r += way[1]*(want-along)*gone;
    }
    return [mix(calm[0],f,guard),mix(calm[1]*out,r,guard),mix(calm[2],set[2],guard)*out];
  }
  function reset(b) {
    rolling = null;
    Object.assign(now,{...spec.walk,gap:.4,top:b.top ?? 2.8});
    body = {...b};
    phase = pace = vx = vz = climb = swing = spread = bank = 0;
    push = [0,0];
    guard = b.mode === 'combat' ? 1 : 0;
    moving = false;
    for (const side of sides) {
      const [f,r,toe] = home(side), [x,z] = world(b,f,r);
      feet[side] = {goal:[f,r,toe],x,z,y:b.y,yaw:b.yaw-toe*rad,q:.4,lag:side === 'right' ? 0 : -.5,from:null,lift:0,pitch:0,bend:0};
    }
    shape = posture(0);
  }
  function land(foot) { foot.from = null; foot.lift = 0; }
  function raise(foot) { foot.from = {x:foot.x,z:foot.z,y:foot.y,yaw:foot.yaw,pitch:foot.pitch,lift:foot.lift}; }
  const stage = (foot,duty) => { const p = ((phase+foot.lag)%1+1)%1; return p < duty ? p/duty : 1+(p-duty)/(1-duty); };

  // b: {x, y, z, yaw, vx, vz, mode}. mode is walk, run, combat, dodge or roll. A roll also gives `share`, how much of it is
  // over (0 to 1), and what rollWay says about its direction, so the caller decides how long it takes.
  function step(b, dt) {
    if (b.mode === 'roll') { tumble(b); return; }
    if (rolling) { adopt(b,stance()); rolling = null; }
    if (!body || Math.hypot(b.x-body.x,b.z-body.z) > .6) { reset(b); return; }
    const soon = 1-Math.exp(-dt/.06), want = b.mode === 'dodge' ? {...spec.combat,...dash} : spec[b.mode], fencing = b.mode === 'combat' || b.mode === 'dodge';
    for (const k of numbers) if (want[k] !== undefined) now[k] = mix(now[k],want[k],soon);
    guard = mix(guard,Number(fencing),soon);
    push = [vx,vz].map((v,i) => mix(push[i],([b.vx,b.vz][i]-v)/dt,1-Math.exp(-dt/.08)));
    const quick = 1-Math.exp(-dt/.03);
    [vx,vz] = [mix(vx,b.vx,quick),mix(vz,b.vz,quick)];
    climb = mix(climb,clamp((b.y-body.y)/dt,-3,3),soon);
    age += dt;
    const turned = wrap(b.yaw-body.yaw,2*Math.PI)/dt;
    body = {...b};
    now.top = mix(now.top,b.mode === 'dodge' ? 8 : b.top,soon);
    const speed = Math.hypot(vx,vz), {top} = now, share = clamp(speed/top,0,1.2);
    pace = mix(pace,smooth(speed,0,top*.8),1-Math.exp(-dt/.05));
    const go = speed > .25 && Math.hypot(b.vx,b.vz) > .2;
    if (go) {
      way = local({x:0,z:0,yaw:b.yaw},vx/speed,vz/speed);
      // The foot on the side of the way goes first, so the feet never cross.
      const first = Math.abs(way[1]) > .35 ? (way[1] > 0 ? 'right' : 'left')
        : spec.combat.feet.right[0]*way[0] > 0 ? 'right' : 'left';
      lead = first;
    }
    const cycle = clamp(2*now.step/top*Math.max(share,.12)**-.42,.2,.95);
    for (const side of sides) {
      const lag = fencing ? (side === lead ? 0 : -now.lag) : side === 'right' ? 0 : -.5;
      feet[side].lag += clamp(wrap(lag-feet[side].lag,1),-dt*3,dt*3);
    }
    const flying = sides.filter(s => feet[s].from);
    if (go && !moving) {
      // Start with the foot that is in the air, else with the one that has farther to go.
      const behind = s => { const [f,r] = local(b,feet[s].x,feet[s].z); return f*way[0]+r*way[1]; };
      const first = flying[0] ?? (fencing ? lead : behind('right') < behind('left') ? 'right' : 'left'), {q,lag,from} = feet[first];
      phase = (from ? now.duty+(q-1)*(1-now.duty) : now.duty)-lag;
    }
    moving = go;
    if (go) phase += dt/cycle;
    for (const side of sides) advance(side,dt,cycle,go);
    arms(dt);
    bank = mix(bank,clamp(turned*speed*.9,-7,7),soon);
    shape = posture(dt);
  }
  function advance(side, dt, cycle, go) {
    const foot = feet[side], other = feet[side === 'right' ? 'left' : 'right'], b = body;
    // Changing the leading foot moves both goals, so a foot in the air is led over and not thrown.
    foot.goal = home(side).map((v,i) => mix(foot.goal[i],v,1-Math.exp(-dt/.05)));
    const [f,r,toe] = foot.goal, place = world(b,f,r), yaw = b.yaw-toe*rad;
    const twist = Math.abs(wrap(foot.yaw-yaw,2*Math.PI)), usual = dt/(cycle*(foot.from ? 1-now.duty : now.duty));
    if (go) {
      const due = wrap(stage(foot,now.duty)-foot.q,2);
      foot.q += clamp(due,foot.from ? .9*usual : .25*usual,1.7*usual);
      // The body may have passed a foot sooner than its turn came, as at the start of a run.
      if (!foot.from) {
        const [df,dr] = local(b,foot.x,foot.z), gone = now.ahead-.05-((df-f)*way[0]+(dr-r)*way[1])/(Math.max(Math.hypot(vx,vz),now.top*.7)*now.duty*cycle);
        foot.q = Math.max(foot.q,Math.min(gone,foot.q+3*usual));
      }
      // A foot left far behind or twisted under the body, as after a sharp turn, lifts at once.
      const far = Math.hypot(foot.x-b.x,foot.z-b.z)/long > (b.mode === 'dodge' ? .62 : .8);
      if (!foot.from && (far || twist > 55*rad)) foot.q = Math.max(foot.q,1);
    } else if (foot.from) foot.q += Math.max(dt/mix(.26,.14,smooth(twist,.5,1.5)),dt/(cycle*(1-now.duty)));
    else {
      foot.q += clamp(.4-foot.q,-dt*5,dt*5);
      const off = Math.hypot(foot.x-place[0],foot.z-place[1]);
      if (!other.from && (off > .05 || twist > 22*rad)) foot.q = 1;
    }
    if (!foot.from && foot.q >= 1) raise(foot);
    if (foot.from && foot.q >= 2) { land(foot); foot.q -= 2; }
    const vigour = clamp(pace,0,1);
    if (!foot.from) {
      const u = foot.q;
      foot.pitch = now.strike*vigour*(1-smooth(u,0,.16/now.duty*.56))+now.push*vigour*smooth(u,.5,1.04)**1.25;
      foot.bend = clamp(foot.pitch,0,sole.bend);
      return;
    }
    const s = foot.q-1, left = (1-s)*cycle*(1-now.duty), ahead = go ? left+now.ahead*now.duty*cycle : 0, k = glide(s,.4);
    foot.x = mix(foot.from.x,place[0]+vx*ahead,k);
    foot.z = mix(foot.from.z,place[1]+vz*ahead,k);
    foot.y = mix(foot.from.y,b.y+climb*ahead,k);
    foot.yaw = foot.from.yaw+wrap(yaw-foot.from.yaw,2*Math.PI)*smooth(s,0,.9);
    const high = mix(.035,now.lift,vigour);
    foot.lift = high*Math.sin(Math.PI*s**now.early)**1.8+foot.from.lift*(1-k);
    const tuck = now.tuck*vigour, hold = smooth(s,0,.32), reachOut = smooth(s,.38,.96);
    foot.pitch = mix(mix(foot.from.pitch,tuck,hold),now.strike*vigour,reachOut);
    foot.bend = clamp(foot.pitch,0,sole.bend)*(1-smooth(s,.05,.45));
  }
  const where = side => { const foot = feet[side], [f,r] = local(body,foot.x,foot.z); return [f,foot.y-body.y+foot.lift,r]; };
  function arms(dt) {
    const apart = where('left')[0]-where('right')[0], soft = 1-Math.exp(-dt/.045);
    const full = 2*now.step*now.duty;
    swing = mix(swing,clamp(apart/full*1.15,-1,1)*(1-guard),soft);
    spread = mix(spread,clamp(apart/full,-1,1),1-Math.exp(-dt/.02));
  }

  // The whole body at this step.
  function posture(dt) {
    const vigour = clamp(pace,0,1), cos = Math.cos(2*Math.PI*(phase-now.duty/2)), twice = Math.cos(4*Math.PI*(phase-now.duty/2));
    const c = Math.cos(body.yaw), s = Math.sin(body.yaw), pull = [-push[0]*c+push[1]*s,-push[0]*s-push[1]*c];
    const bow = mix(stand.lean,now.lean,Math.max(vigour,guard))+clamp(pull[0]*.16,-5,6)*(1-.5*guard)+.5*Math.sin(age*2.1)*(1-vigour);
    const yaw = -now.yaw*spread*vigour, tilt = now.tilt*cos*vigour*(1-guard);
    const sway = now.sway*cos*vigour*(1-guard)+clamp(pull[1]*.0012,-.02,.02);
    const forward = .004*now.lean*vigour;
    // A standing leg is nearly straight. On the move the knee keeps some bend, or it would snap.
    const result = {}, joints = {}, reach = long*mix(.996,.977,Math.max(smooth(pace,0,.4),guard));
    let up = -mix(stand.drop,now.drop,Math.max(vigour,guard))+now.bob*twice*vigour+.0025*Math.sin(age*2.1)*(1-vigour);
    for (const side of sides) {
      const out = side === 'right' ? 1 : -1, foot = feet[side], [f,u,r] = where(side), toe = wrap(body.yaw-foot.yaw,2*Math.PI);
      const [on,rise] = roll(sole,foot.pitch,foot.bend);
      const hipF = forward+out*leg.hip[0]*Math.sin(yaw*rad), hipR = sway+out*leg.hip[0]*Math.cos(yaw*rad);
      const flat = Math.hypot(f+on*Math.cos(toe)-hipF,r+on*Math.sin(toe)-hipR);
      const top = u+rise+sole.height+Math.sqrt(Math.max(.16,reach*reach-flat*flat));
      // Only a foot on the ground can hold the hips down.
      const free = foot.from ? .3*smooth(foot.q-1,0,.45)*(1-smooth(foot.q-1,.45,1)) : 0;
      up = least(up,free+top-leg.hip[1]-out*leg.hip[0]*Math.sin(tilt*rad));
      result[side] = [f,u,r-out*leg.rest,foot.pitch,toe/rad,foot.bend];
      joints[side] = [out*leg.hip[0]*Math.sin(tilt*rad)+leg.hip[1]-rise-sole.height,flat];
    }
    const arm = (k,share) => ({swing:mix(stand.arms[0],now.swing*k+(now.swing ? 2 : 0),vigour),
      bend:mix(stand.arms[1],now.bend+now.pump*Math.max(0,k)-now.pump*.35*Math.max(0,-k),vigour),out:mix(stand.arms[2],now.out,vigour),curl:mix(18,now.curl,vigour)});
    up = Math.max(up,-now.drop-.14);
    // Weight does not change height at once.
    up = height = dt ? mix(height,up,1-Math.exp(-dt/.03)) : up;
    // A foot in the air comes along when the hips outrun it, so its knee never locks.
    for (const side of sides) if (feet[side].from) {
      const [high,flat] = joints[side], low = up+high-Math.sqrt(Math.max(.16,reach*reach-flat*flat));
      result[side][1] = -least(-result[side][1],-low);
    }
    return {...result,hips:[forward,up,sway],yaw,tilt,twist:now.twist*spread*vigour*(1-guard),lean:bow,
      bank,flow:(-vx*c+vz*s)*.07,arms:{right:arm(swing),left:arm(-swing)}};
  }
  // The gait waits in the stance the roll ends in, and roll() says how the body goes over.
  function tumble(b) {
    const from = rolling && b.share > rolling.share ? rolling.from : shape;
    adopt(b,stance());
    rolling = {share:b.share,from,...rollAt(b.share,{spec,back:b.back,turn:b.turn},from,stance())};
  }
  // A move of the sword owns the feet: take them from it, so the next step starts where they stand.
  function adopt(b, taken) {
    rolling = null;
    body = {...b};
    vx = vz = pace = climb = 0;
    push = [0,0];
    moving = false;
    for (const side of sides) {
      const out = side === 'right' ? 1 : -1, [f,u,r,pitch = 0,toe = 0] = taken[side], [x,z] = world(b,f,r+out*leg.rest), foot = feet[side];
      Object.assign(foot,{x,z,y:b.y,lift:Math.max(0,u),yaw:b.yaw-toe*rad,pitch,bend:clamp(pitch,0,sole.bend)});
      if (u > .004) { foot.q = 1; raise(foot); } else { land(foot); foot.q = .4; }
    }
    shape = posture(0);
  }
  const stance = () => Object.fromEntries(sides.map(side => {
    const out = side === 'right' ? 1 : -1, [f,r,toe] = spec.combat.feet[side];
    return [side,[f,0,r*out-out*leg.rest,0,toe*out,0]];
  }));
  return {step,pose:() => shape,roll:() => rolling,adopt,reset,stance,planted:() => Object.fromEntries(sides.map(s => [s,feet[s].from ? null : [feet[s].x,feet[s].z]]))};
}
