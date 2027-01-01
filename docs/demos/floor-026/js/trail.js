// Walking along a line of points, and stepping round you when you stand in the way. Used by Wren and the townspeople.
import { clamp, mix } from './land.js';

const { sin, cos, atan2, hypot, abs, min, max } = Math;
export const turnTo = a => atan2(sin(a), cos(a));
/** points: [x, z]. at(s): the place s metres along, and which way the line runs there. */
export function track(points) {
  const long = [0]; for (let i = 1; i < points.length; i++) long.push(long[i - 1] + hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return { points, length: long.at(-1), at(s) { s = clamp(s, 0, long.at(-1) - .001); let lo = 0, hi = long.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (long[m] <= s) lo = m; else hi = m; } const [ax, az] = points[lo], [bx, bz] = points[hi], l = long[hi] - long[lo] || 1, t = (s - long[lo]) / l; return { x: mix(ax, bx, t), z: mix(az, bz, t), facing: atan2(bx - ax, bz - az) }; } };
}
/** Who walks: { x, z, facing, pace }. Keeps how far along they are (s) and how far to the side (beside). */
export function createStepper(who) {
  let beside = 0;
  return {
    s: 0, reset(s = 0) { this.s = s; beside = 0; },
    /** One step along line at speed metres a second. aside: metres to keep to the right. Returns true at the end. */
    step(line, dt, speed, you, aside = 0) {
      const p0 = line.at(this.s), f = p0.facing, dx = you.x - p0.x, dz = you.z - p0.z, ahead = dx * sin(f) + dz * cos(f), left = dx * cos(f) - dz * sin(f), inWay = ahead > -.7 && ahead < 3.2 && abs(left + aside) < 1.0, d = hypot(you.x - who.x, you.z - who.z);
      const goal = inWay ? (left + aside > 0 ? left - 1.05 : left + 1.05) : -aside * clamp(min(this.s, line.length - this.s) / 2.5); beside += clamp(goal - beside, -dt * 1.5, dt * 1.5);
      const go = d < .72 && ahead > .1 && abs(left - beside) < .55 ? 0 : speed * (inWay ? .6 : 1); this.s = min(line.length, this.s + go * dt);
      const p = line.at(this.s), q = line.at(this.s + .9), way = this.s + .9 < line.length ? atan2(q.x - p.x, q.z - p.z) : p.facing, a = line.at(this.s - .8), b = line.at(this.s + .8), across = atan2(b.x - a.x, b.z - a.z) /* turns gradually at a corner */, x = p.x + cos(across) * beside, z = p.z - sin(across) * beside, moved = hypot(x - who.x, z - who.z);
      who.x = x; who.z = z; who.pace += (min(go + .2, moved / max(dt, .001)) - who.pace) * min(1, dt * 6); who.facing += turnTo(way - who.facing) * min(1, dt * 7); return this.s >= line.length - .02;
    },
  };
}
