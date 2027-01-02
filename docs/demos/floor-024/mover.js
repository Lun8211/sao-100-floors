// How fast and where the player goes, and which way the body looks. No DOM and no Three.js here.
import { ROLL, rollStep } from '../../shared/roll/roll.js';

export const speeds = {walk:2.8,run:6,combat:{forward:3.2,side:2.8,back:2.2}};
// The dodge is a roll. Nothing hurts during it, and .35 s pass from one to the next in which it can be hit.
// wading: the share of the way it goes in the flooded chamber, the second phase of the guardian.
export const dodge = {...ROLL,wading:.75};
const runFrom = .92, runUntil = .85;
// The rule every floor shares; the speeds are its own. `pushed` is the last answer, so the edge does not flicker.
export const stickRuns = (far, pushed) => far >= (pushed ? runUntil : runFrom);
// How much of the walking speed a half-pushed stick gives.
export const walkShare = far => Math.min(1,far/runUntil);
const gain = 1/.15; // full speed is reached within 0.15 s

export const near = (a,b) => Math.atan2(Math.sin(a-b),Math.cos(a-b));
// The stick turned by the camera, as a world direction no longer than 1.
export function wish({forward,right,yaw}) {
  const [x,z] = [-forward*Math.cos(yaw)-right*Math.sin(yaw),forward*Math.sin(yaw)-right*Math.cos(yaw)], long = Math.max(1,Math.hypot(x,z));
  return [x/long,z/long];
}
// Fencing speed by the angle between the body and its way: forward, sideways or back.
export function fencingSpeed(angle) {
  const {forward,side,back} = speeds.combat, f = Math.cos(angle), r = Math.sin(angle);
  return 1/Math.hypot(f/(f > 0 ? forward : back),r/side);
}
export const dodgeStep = age => rollStep(age);

export function createMover() {
  let vx = 0, vz = 0, pushed = false;
  return {
    get velocity() { return [vx,vz]; },
    stop() { vx = vz = 0; },
    // Speed for one step. held is Shift, target the direction of the enemy while fencing.
    step(stick, facing, {combat,held,target}, dt) {
      const [dx,dz] = wish(stick), far = Math.hypot(dx,dz);
      pushed = stick.analog && stickRuns(far,pushed);
      const run = far > 0 && !combat && (held || pushed);
      const full = combat ? fencingSpeed(near(Math.atan2(dz,-dx),facing)) : run ? speeds.run : speeds.walk;
      const share = !far ? 0 : run || !stick.analog ? 1/far : walkShare(far)/far;
      const ax = dx*share*full-vx, az = dz*share*full-vz, off = Math.hypot(ax,az), most = (run || Math.hypot(vx,vz) > speeds.combat.forward ? speeds.run : speeds.walk)*gain*dt;
      const k = off > most ? most/off : 1;
      vx += ax*k;
      vz += az*k;
      const goal = combat ? target : far ? Math.atan2(dz,-dx) : facing, turn = near(goal,facing);
      const limit = (combat ? 2*Math.PI : 4*Math.PI)*dt;
      return {mode:combat ? 'combat' : run ? 'run' : 'walk',top:run ? speeds.run : combat ? speeds.combat.forward : speeds.walk,
        yaw:facing+Math.min(limit,Math.max(-limit,turn*(1-Math.exp(-dt*18))))};
    }
  };
}
