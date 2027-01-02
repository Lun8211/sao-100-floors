// The lamb on your shoulders: the button that picks it up, once the ground has fallen and it lies at the bottom.
// Another button sets it down in front of Halden (quest.js).
// If you sit down under the tree you put it beside you first, and you take it up again when you stand.
import { groundAt } from './land.js';

const REACH = 2.1, ROUND = .78; // metres: how near you must be, and how far along the trunk you put it
/** A place on the ground beside where you sit (seat: from tree.seatNear), on your left if there is room: { x, z, facing }. */
export function besideYou({ x, z }, tree) {
  const out = Math.atan2(x, z + .4), far = Math.hypot(x, z + .4); let best = null;
  for (const side of [1, -1]) for (const more of [.10, .35, .6]) { const a = out + side * ROUND / far, r = far + more, p = { x: Math.sin(a) * r, z: -.4 + Math.cos(a) * r, facing: a - side * .5, side }, bump = Math.abs(groundAt(p.x, p.z) - groundAt(x, z)) + more * .2 + (side < 0 ? .1 : 0) + (tree.solid.some((s, n) => n && Math.hypot(s.x - p.x, s.z - p.z) < s.r + .3) ? 9 : 0); if (!best || bump < best.bump) best = { ...p, bump }; }
  return best;
}
export function createCarry({ lamb, player, tree, canvas, button, giving, quest }) { // giving: the button for setting it down. quest(): null until it has loaded
  const { lamb: L } = lamb, can = () => lamb.landed && !player.carrying && !player.lifting && !!player.hole && !player.falling && player.climbing < 0 && Math.hypot(L.x - player.at.x, L.z - player.at.z) < REACH;
  function go() { if (!can() || !player.lift(L)) return false; button.hidden = true; canvas.focus({ preventScroll: true }); return true; }
  button.addEventListener('click', go);
  function give() { if (!quest()?.give()) return false; giving.hidden = true; canvas.focus({ preventScroll: true }); return true; }
  giving.addEventListener('click', give);
  return {
    /** Is the button there? Then E belongs to it. */
    get shown() { return !button.hidden; },
    key: code => code === 'KeyE' && (go() || give()),
    update() {
      if (player.carrying && player.resting >= 0) { const p = besideYou(player.seat, tree); player.lower(p.x, p.z, p.facing); }
      else if (lamb.kept && !L.riding && player.resting < 0 && !player.carrying && !player.lifting) player.lift(L);
      const show = can(), gives = !!quest()?.canGive; if (button.hidden === show) button.hidden = !show; if (giving.hidden === gives) giving.hidden = !gives;
    },
  };
}
