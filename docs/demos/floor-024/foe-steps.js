// How monsters get about: each goes the way its clip was made for, at the speed of its feet, and into nothing. No Three.js here.
import { near } from './mover.js';

const detours = [0,.5,-.5,1,-1,1.6,-1.6,2.3,-2.3], probe = .4, quarter = Math.PI/2, walker = .35; // metres the ground keeps clear around a point
const clamp = (v,low,high) => Math.min(high,Math.max(low,v));

// foe.stand(x, z, y) gives the height of the ground, or null where nothing can stand. crowd is the list of all monsters.
export function createSteps({crowd, player}) {
  // How much room is left between two of them, less than nothing when they overlap. (x, z) is where `foe` would be.
  function room(foe, x, z, other) {
    let least = Infinity;
    const s = Math.sin(foe.yaw), c = Math.cos(foe.yaw), so = Math.sin(other.yaw), co = Math.cos(other.yaw);
    const own = foe.spec.discs, its = other.spec.discs;
    for (let i = 0; i < own.length; i++) for (let j = 0; j < its.length; j++) {
      const ahead = own[i][0], far = its[j][0];
      least = Math.min(least,Math.hypot(x+s*ahead-other.x-so*far,z+c*ahead-other.z-co*far)-own[i][1]-its[j][1]);
    }
    return least;
  }
  function toPlayer(foe, x, z) {
    const {discs} = foe.spec, s = Math.sin(foe.yaw), c = Math.cos(foe.yaw);
    let least = Infinity;
    for (let i = 0; i < discs.length; i++) least = Math.min(least,Math.hypot(x+s*discs[i][0]-player.x,z+c*discs[i][0]-player.z)-discs[i][1]-player.radius);
    return least;
  }
  // Closer than touching only when it was closer still.
  const clear = (now, then) => then >= 0 || then > now;
  function free(foe, x, z, angle) {
    const wide = foe.spec.discs[0][1]+Math.abs(foe.spec.discs[0][0])-walker;
    if (!foe.inside(x,z) || foe.stand(x,z,foe.ground) === null) return false;
    if (wide > .05) for (let a = -1; a < 2; a++) if (foe.stand(x+Math.sin(angle+a)*wide,z+Math.cos(angle+a)*wide,foe.ground) === null) return false;
    // The fallen are in the way until they are gone.
    for (const other of crowd) if (other !== foe && !other.gone && !clear(room(foe,foe.x,foe.z,other),room(foe,x,z,other))) return false;
    // In a leap over his head the player does not hold it up.
    return foe.over || clear(toPlayer(foe,foe.x,foe.z),toPlayer(foe,x,z));
  }
  // One step along a direction, or none.
  function shift(foe, angle, far) {
    const x = foe.x+Math.sin(angle)*far, z = foe.z+Math.cos(angle)*far;
    if (!far || !free(foe,x,z,far < 0 ? angle+Math.PI : angle)) return 0;
    foe.ground = foe.stand(x,z,foe.ground);
    foe.x = x;
    foe.z = z;
    return far;
  }
  // The way to go that is open, near the one wanted.
  function way(foe, angle) {
    for (const off of detours) {
      const a = angle+off*(foe.hand ?? 1);
      if (free(foe,foe.x+Math.sin(a)*probe,foe.z+Math.cos(a)*probe,a)) return a;
    }
    return null;
  }
  function turn(foe, to, rate = foe.spec.turn) {
    const off = near(to,foe.yaw), by = clamp(off*.2,-rate/60,rate/60);
    foe.yaw = near(foe.yaw+by,0);
    return Math.abs(by)*60;
  }
  // Feet step in time with the ground that passes below them, also when it only turns. Negative speeds run the clip backwards.
  function tread(foe, speed, turning) {
    const {gaits,stand:still} = foe.spec, go = Math.abs(speed), step = Math.max(go,turning*.35);
    if (step < .12 || !gaits) { foe.play(still,.25); foe.time += 1/60; return; }
    const gait = gaits.find(g => step <= g[2]);
    foe.play(gait[0],.18);
    foe.time += Math.sign(speed || 1)*Math.min(step/gait[1],3)/60;
  }
  // Speeds up and slows down within a fifth of a second.
  const ease = (foe, to) => { foe.speed += clamp(to-foe.speed,-foe.spec.speed/12,foe.spec.speed/12); return foe.speed; };

  // Along its own nose, curving towards the angle.
  function walk(foe, angle, speed) {
    const open = way(foe,angle), turned = turn(foe,open ?? angle), off = Math.abs(near(open ?? angle,foe.yaw));
    const gone = shift(foe,foe.yaw,ease(foe,open === null ? 0 : speed*Math.max(0,1-off/1.2))/60);
    if (!gone) foe.speed = 0;
    tread(foe,gone*60,turned);
  }
  function back(foe, angle, speed) {
    const turned = turn(foe,angle), gone = shift(foe,foe.yaw,ease(foe,-speed)/60);
    if (!gone) foe.speed = 0;
    tread(foe,gone*60,turned);
  }
  function face(foe, angle) {
    foe.speed = 0;
    tread(foe,0,turn(foe,angle));
  }
  // A crab goes along its own side: +1 to its left, which is +X.
  function sidle(foe, angle, speed, watch) {
    const side = foe.hand, open = way(foe,angle);
    const turned = turn(foe,watch ?? (open ?? angle)-side*quarter), lies = foe.yaw+side*quarter, off = Math.abs(near(open ?? angle,lies));
    const gone = shift(foe,lies,ease(foe,open === null ? 0 : speed*Math.max(0,1-off/1.2))/60);
    if (!gone) { foe.speed = 0; if (open === null || watch !== undefined) foe.hand = -side; }
    tread(foe,gone ? side*gone*60 : 0,turned);
  }
  // A hop is one whole round of its clip. It only moves while it is in the air, so nothing drags over the ground.
  function hop(foe, angle, far) {
    const {clip,steps,air,most,rate} = foe.spec.hop;
    if (!foe.hopping) {
      const open = way(foe,angle);
      if (open === null || far < .15) { face(foe,angle); return; }
      foe.hopping = Math.min(far,most);
      foe.hopWay = open;
      foe.play(clip,.12,true);
    }
    foe.time += rate/60;
    const t = foe.time*60;
    if (t < air[0]) turn(foe,foe.hopWay,8);
    else if (t < air[1]) shift(foe,foe.hopWay,foe.hopping*rate/(air[1]-air[0]));
    if (t >= steps) { foe.hopping = 0; foe.play(foe.spec.stand,.1); }
  }
  // Out of one another, when a turn has brought them too close.
  function part(foe) {
    for (const other of crowd) {
      if (other === foe || other.gone) continue;
      const gap = room(foe,foe.x,foe.z,other);
      if (gap < 0) shift(foe,Math.atan2(foe.x-other.x,foe.z-other.z),Math.min(-gap,.008));
    }
  }
  return {walk,back,face,sidle,hop,part,turn,shift,toPlayer};
}
