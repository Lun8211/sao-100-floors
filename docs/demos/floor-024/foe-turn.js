// Brings an enemy that attacks from outside the picture back into it. Careful on purpose: it turns only while no attacker is in sight,
// slowly, and never against the player: a drag or the arrow keys stop it, and it waits until a while after he has let go. While he
// walks nothing turns either: his way follows the camera, so a turn would bend it, and he who runs from a foe would run back to it.
// Angles in radians, time in seconds. No DOM and no three.js here.
export const turning = {speed:1.2, gain:2.6, start:.35, edge:.94, inside:.55, wait:2.5};
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));

// Winding up or striking. A chief shows a cue before each blow instead of these states.
export const attacking = foe => Boolean(foe.fighting && foe.kind !== 'rival' && (['warning','attack'].includes(foe.state) || foe.cue));

/** The camera angle (see actions.js) that looks from a to b over the ground. */
export const yawTo = (a, b) => Math.atan2(b.z-a.z,a.x-b.x);
/** Half the width of the picture as an angle; `fov` is the vertical angle in degrees. */
export const halfWidth = (fov, aspect) => Math.atan(Math.tan(fov*Math.PI/360)*aspect);

export function createFoeTurn() {
  let foe = null, speed = 0, last = null, wait = 0, grabbed = false;
  return {
    get foe() { return foe; },
    /**
     * Each step. yaw: the camera angle now. eye: where the camera stands, hero: whom it follows, both {x, z}. half: halfWidth().
     * foes: all that may attack. on: the setting, false also in a close-up. holding: a finger or button is still down on the picture.
     * walking: he pushes the stick or a key to walk.
     * Returns how far to turn; the caller adds it to the angle.
     */
    step(dt, {yaw, eye, hero, foes = [], half, on = true, holding = false, walking = false}) {
      if (last !== null && Math.abs(wrap(yaw-last)) > 1e-9) { grabbed = true; wait = turning.wait; }
      else if (grabbed && holding) wait = turning.wait;
      else { grabbed = false; wait = Math.max(0,wait-dt); }
      last = yaw;
      if (!on || wait || walking) { foe = null; speed = 0; return 0; }
      const off = f => Math.abs(wrap(yawTo(eye,f)-yaw)), threats = foes.filter(attacking);
      if (foe && (!foe.fighting || off(foe) < half*turning.inside)) foe = null;
      if (!foe && threats.length && threats.every(f => off(f) > half*turning.edge)) {
        const far = f => Math.hypot(f.x-hero.x,f.z-hero.z);
        foe = threats.reduce((a,b) => far(b) < far(a) ? b : a);
      }
      const gap = foe ? wrap(yawTo(hero,foe)-yaw) : 0, want = Math.sign(gap)*Math.min(turning.speed,Math.abs(gap)*turning.gain);
      const most = turning.speed*dt/turning.start; // so it sets off and stops softly
      speed += Math.max(-most,Math.min(most,want-speed));
      last = yaw+speed*dt;
      return speed*dt;
    }
  };
}
