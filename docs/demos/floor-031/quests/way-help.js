/**
 * What the small map says and when it offers help. No DOM and no three.js; the picture is in mini-map.js. Units: metres, seconds. ai_assisted: true
 * The player finds the way alone: the map shows where the goal lies, the way itself only when asked for (T), and help is offered only to somebody who gets no nearer.
 */
const WINDS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
/** North is -z, east is +x. */
export const windOf = (dx, dz) => WINDS[Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8];
export const whereTo = (from, to) => (Math.hypot(to.x - from.x, to.z - from.z) < 12 ? '就在附近' : `在${windOf(to.x - from.x, to.z - from.z)}方`);   // how far is under the map

const PATIENCE = 40;           // seconds on foot without getting nearer
const NEARER = 8;              // this much nearer counts
const NEAR = 25;               // so near one sees it, or walks beside somebody
/** tick(dt, { key: the goal, far, walking }) returns true when it is time to offer help, once for every goal. */
export function createPatience() {
  let key = null; let best = Infinity; let lost = 0; let offered = false;
  return { tick(dt, now) {
    if (now.key !== key) { ({ key } = now); best = now.far; lost = 0; offered = false; }
    if (now.far < best - NEARER || now.far < NEAR) { best = Math.min(best, now.far); lost = 0; } else if (now.walking) lost += dt;
    if (offered || lost < PATIENCE) return false; offered = true; return true;
  }, asked() { offered = true; } };
}

/** What is left of a way: from the point nearest to the player on. `off`: how far they have left it. */
export function restOf(points, at) {
  let n = 0; let off = Infinity; points.forEach((p, i) => { const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < off) { off = d; n = i; } }); return { points: points.slice(n), off };
}
/** From the middle of the map: where a mark stands in it, `edge` if it had to be held back at the rim. `x`, `z` in metres from the player, `turn` = the camera's yaw. */
export function onDisc(x, z, turn, scale, radius) {
  const px = (x * Math.cos(turn) - z * Math.sin(turn)) * scale; const py = (x * Math.sin(turn) + z * Math.cos(turn)) * scale; const far = Math.hypot(px, py); const k = far > radius ? radius / far : 1;
  return { x: px * k, y: py * k, edge: k < 1 };
}
