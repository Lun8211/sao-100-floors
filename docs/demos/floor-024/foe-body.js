// Where the body and the weapon of a monster are in the world: what the sword can hit, and what hits. No Three.js here.
import { weapons } from './foe-weapons.js';
import { near } from './mover.js';

const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
const none = [];
const within = (t, span) => Boolean(span) && t >= span[0] && t < span[1];

// Adds to a foe of foes.js: settle(), which writes its place into what the others read, and blade(k).
export function embody(foe, player) {
  const {kind,spec} = foe, paths = weapons[kind] ?? {};
  const capsules = spec.body.map(b => ({a:[0,0,0],b:[0,0,0],radius:b[6]}));
  // The half length of the body along its nose and its half width.
  const long = Math.max(...spec.body.map(b => Math.max(b[2],b[5])+b[6])), wide = spec.body[0][6];
  function lifted() {
    const keys = foe.plan?.lift;
    if (!keys || foe.t <= keys[0][0]) return 0;
    for (let k = 1; k < keys.length; k++) if (foe.t <= keys[k][0]) return keys[k-1][1]+(keys[k][1]-keys[k-1][1])*(foe.t-keys[k-1][0])/(keys[k][0]-keys[k-1][0]);
    return 0;
  }
  return {
    settle() {
      foe.y = foe.ground-foe.sink+foe.rise;
      foe.foot[0] = foe.x;
      foe.foot[1] = foe.ground;
      foe.foot[2] = foe.z;
      const s = Math.sin(foe.yaw), c = Math.cos(foe.yaw), up = foe.y+lifted();
      spec.body.forEach((b,n) => {
        const {a,b:e} = capsules[n];
        for (let k = 0; k < 2; k++) {
          const p = k ? e : a, l = b[k*3], f = b[k*3+2];
          p[0] = foe.x+l*c+f*s;
          p[1] = up+b[k*3+1];
          p[2] = foe.z-l*s+f*c;
        }
      });
      const under = spec.water && !(foe.plan && foe.state !== 'approach' && within(foe.t,foe.plan.out)) && foe.state !== 'staggered';
      foe.capsules = !foe.alive || under ? none : capsules;
      // How far its body comes towards the player, who steps up to it by that.
      const turned = Math.abs(Math.cos(near(Math.atan2(player.x-foe.x,player.z-foe.z),foe.yaw)));
      foe.radius = wide+(long-wide)*turned;
    },
    // Where the weapon is at share k of this step. One with two `arms` has a row of both, one after the other.
    blade(k, arm = 0) {
      const rows = paths[foe.plan.id], [first] = foe.plan.strike ?? [1];
      const x = foe.px+(foe.x-foe.px)*k, y = foe.py+(foe.y-foe.py)*k, z = foe.pz+(foe.z-foe.pz)*k, a = foe.pyaw+near(foe.yaw,foe.pyaw)*k, s = Math.sin(a), c = Math.cos(a);
      if (!rows) { const up = y+lifted(); return [[x,up+.1,z],[x,up+.5,z]]; }
      const w = 6*(foe.plan.arms ?? 1), n = clamp(foe.t-first+1,0,rows.length/w-1), m = Math.max(0,n-1);
      const at = e => { const v = j => rows[m*w+e+j]+(rows[n*w+e+j]-rows[m*w+e+j])*k, l = v(0), f = v(2); return [x+l*c+f*s,y+v(1),z-l*s+f*c]; };
      return [at(arm*6),at(arm*6+3)];
    }
  };
}
