// Back to a wall: the camera has no room behind the hero, so he drops out of the bottom of the picture, or it hangs over him and shows
// only the floor. The view then looks down no steeper than `lowest` and gains in width what is still missing, so that both he and an
// enemy a sword's length ahead stay in the picture. From floor 24's sewer and chamber. Angles in radians, lengths in metres, time in
// seconds. Pure numbers: no DOM and no three.js here.
const deg = Math.PI / 180;
export const DEFAULTS = Object.freeze({
  lowest: 50 * deg,   // the line of sight points down at most this far (further only if the player tilted it so himself)
  widest: 44 * deg,   // half of the widest vertical field of view
  level: 12 * deg,    // the upper edge of the picture stays within this much below level
  spare: 2 * deg,     // room over his head and under the lowest part that has to show
  tall: 1.8,          // his height with his hair: a low camera close behind him does not lose his head for his legs
  body: 0.4,          // this much of him over the ground may be cut off
  lean: 0.45,         // and he may lean this far back to the wall (in a roll)
  pace: 110 * deg,    // per second
});
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function createWallView(options = {}) {
  const o = { ...DEFAULTS, ...options };
  let look = null, wide = 0;
  return {
    reset() { look = null; wide = 0; },
    /**
     * Once per frame, after the camera has its place. back: how far it is behind the hero, high: how far above his feet.
     * down: how steeply it looks down now, own: the tilt the player chose. half: half of its vertical field of view. on: false eases out.
     * rolling: his feet are to show too while there is room for them.
     * Returns {down, half} to use instead, or null when the camera may stay as it is.
     */
    step(dt, { back, high, down, own = 0, half, on = true, rolling = false }) {
      const still = Math.min(down, Math.max(o.lowest, own));
      const body = Math.atan2(high - o.body, back - o.lean) + o.spare, feet = rolling && back > 1.5 ? Math.atan2(high, back - 0.8) + o.spare : 0;
      const edge = on ? Math.max(body, feet) : 0, most = Math.max(half, o.widest);
      const upper = Math.min(o.level, Math.atan2(high - o.tall, back) - o.spare);
      const span = clamp((edge - upper) / 2, half, most), aim = Math.max(still, Math.min(edge - span, o.lowest)), more = clamp(edge - aim, half, most) - half;
      if (look === null) { if (aim === down && !more) return null; look = down; }
      look += clamp(aim - look, -o.pace * dt, o.pace * dt);
      wide += clamp(more - wide, -o.pace / 2 * dt, o.pace * dt);
      if (aim === down && Math.abs(look - down) < 1e-4 && !wide) { look = null; return null; }
      return { down: look, half: half + wide };
    },
  };
}
