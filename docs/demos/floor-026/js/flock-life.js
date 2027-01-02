// What an animal does from one minute to the next: graze, take a few steps, look up, lie down for
// a while, or walk somewhere. They are used to people. Nobody runs away, but they do make room.
import { clamp, hash } from './land.js';

const { sin, cos, atan2, hypot, exp, min, max } = Math;
export const turnTo = a => atan2(sin(a), cos(a));
const ROOM = .42; // metres kept clear around each one

/** solid: round things nobody can walk through, { x, z, r }. `own`: the one it doesn't stop. */
export function createLife({ beasts, solid }) {
  let count = 0; const chance = () => hash(++count, 2611), between = (a, b) => a + (b - a) * chance();
  const still = solid.filter(s => !s.kind);
  const avoid = s => { if (!still.includes(s)) still.push(s); }, allow = s => { const i = still.indexOf(s); if (i >= 0) still.splice(i, 1); }; // holes come and go
  const open = (x, z, gap = ROOM + .1) => !still.some(s => hypot(s.x - x, s.z - z) < s.r + gap);
  const near = (b, dt) => { // things close enough to bump into; looked up again now and then
    if ((b.looks = (b.looks ?? 0) - dt) > 0) return b.around; b.looks = .5 + .2 * chance();
    return b.around = still.filter(s => hypot(s.x - b.x, s.z - b.z) < s.r + 5 && !(s.bough && b.climbs !== undefined) && s.own !== b).concat(beasts.filter(o => o !== b && hypot(o.x - b.x, o.z - b.z) < 5));
  };
  /** Turn and walk toward a goal { x, z, speed }, or come to a stop. Returns metres left. */
  function stir(b, dt, goal) {
    let pace = 0, left = 0;
    if (goal && b.lying < .02) {
      const dx = goal.x - b.x, dz = goal.z - b.z, off = turnTo(atan2(dx, dz) - b.facing); left = hypot(dx, dz);
      b.facing += clamp(off, -1, 1) * min(1, dt * (1.6 + goal.speed)); pace = goal.speed * max(.2, cos(off)) * clamp(left / .5, .3, 1);
    } else if (goal) left = hypot(goal.x - b.x, goal.z - b.z);
    b.pace += (pace - b.pace) * (1 - exp(-dt * (pace > b.pace ? (goal?.speed > 3 ? 4.5 : 1.8) : 4))); if (b.pace < .015 && !pace) b.pace = 0;
    b.x += sin(b.facing) * b.pace * dt; b.z += cos(b.facing) * b.pace * dt;
    for (const s of near(b, dt)) { const dx = b.x - s.x, dz = b.z - s.z, d = hypot(dx, dz), gap = s.r + ROOM - (s.kind ? .1 : 0); if (d < gap && d > .001) { const k = min(1, dt * (s.kind ? 2 : 5)) * (gap - d) / d * (b.lying > .3 ? .1 : 1); b.x += dx * k; b.z += dz * k; b.bumped = .5; } }
    b.bumped = max(0, (b.bumped ?? 0) - dt);
    return left;
  }
  function begin(b, act, seconds) { b.act = act; b.left = seconds; b.goal = null; b.liesDown = act === 'lie'; b.wants = act === 'graze' ? 'graze' : act === 'look' ? 'look' : 'stand'; }
  function walk(b, far, speed, headDown) {
    for (let i = 0; i < 8; i++) {
      const home = b.home, away = hypot(b.x - home.x, b.z - home.z) > home.r, turn = away ? atan2(home.x - b.x, home.z - b.z) + between(-.4, .4) : b.facing + between(-1.1, 1.1) * (1 + i * .25), x = b.x + sin(turn) * far, z = b.z + cos(turn) * far;
      if (!open(x, z)) continue;
      b.act = 'walk'; b.goal = { x, z, speed }; b.left = far / speed + 5; b.liesDown = false; b.wants = headDown ? 'graze' : 'stand'; return;
    }
    begin(b, 'look', 2);
  }
  function next(b, asleep) {
    if (asleep) return begin(b, 'lie', 60);
    const n = chance();
    if (b.act === 'graze') { if (n < .52) walk(b, between(.5, 1.1), .26, true); else if (n < .76) walk(b, between(2, 4.5), b.kind === 'goat' ? .95 : .78, false); else if (n < .94) begin(b, 'look', between(2.5, 5)); else begin(b, 'lie', between(25, 60)); }
    else if (b.act === 'lie') begin(b, 'look', between(2.5, 4));
    else begin(b, 'graze', between(4, 11));
  }
  // Someone walks right up to one of them: it steps out of the way.
  function givesWay(b, player, dt) {
    const dx = b.x - player.x, dz = b.z - player.z, d = hypot(dx, dz);
    if (d < 1.35 && player.speed > .3 && b.lying < .3 && !(b.aside > 0)) b.aside = 1.1;
    if (!((b.aside = max(0, (b.aside ?? 0) - dt)) > 0)) return false;
    b.liesDown = false; b.wants = 'stand'; b.watching = null; b.act = 'aside'; b.left = 0; b.goal = null; stir(b, dt, { x: b.x + dx / d * 2 + sin(b.facing) * 1.4, z: b.z + dz / d * 2 + cos(b.facing) * 1.4, speed: 1.25 }); return true;
  }
  /** Left to itself: b.home { x, z, r } is where it stays. */
  function live(b, dt, { player, asleep }) {
    if (givesWay(b, player, dt)) return;
    if (!b.act || b.act === 'travel') begin(b, asleep ? 'lie' : chance() < .8 ? 'graze' : 'look', between(1, 6));
    b.left -= dt; if (b.left <= 0 || (asleep && b.act !== 'lie')) next(b, asleep);
    // Someone comes close: lift the head, have a look, and go back to the grass.
    const near = hypot(player.x - b.x, player.z - b.z); b.bored = max(0, (b.bored ?? 0) - dt);
    if (near < 3.6 && !b.bored && b.lying < .05 && b.act !== 'walk') { begin(b, 'look', between(2.5, 4.5)); b.sees = true; b.bored = between(14, 26); }
    if (b.act !== 'look' && !(b.act === 'lie' && near < 4)) b.sees = false; else if (b.act === 'lie') b.sees = true;
    b.watching = b.sees && near < 7 && !asleep ? player : null;
    if (stir(b, dt, b.goal) < .25 && b.goal) b.left = 0;
    if (b.bumped && b.act === 'walk') b.left = min(b.left, .4);
  }
  /** On the way somewhere with the others. */
  function travel(b, dt, goal, player) {
    if (player && givesWay(b, player, dt)) return 1;
    if (b.act !== 'travel') { begin(b, 'travel', 0); b.snack = 5 + 30 * chance(); }
    b.watching = null;
    // Now and then one stops for a mouthful, then hurries to catch up.
    if ((b.snack -= dt) < 0 && b.kind === 'sheep') { b.wants = 'graze'; stir(b, dt, null); if (b.snack < -3.5) { b.snack = 25 + 50 * chance(); b.wants = 'stand'; } return 1; }
    b.wants = 'stand'; return stir(b, dt, goal);
  }
  return { live, travel, stir, begin, open, avoid, allow, chance, between };
}
