// The hollow ground on the east slope. When a root dies the soil drains away, and the turf is left
// hanging over nothing. The floor's rules (floors/floor-026/environment.yaml, hollow_system):
//   20 s before: birds fly up. 12 s: every goat looks up, turns the same way and takes a step.
//   6 s: the flock runs. 3 s: roots tear and a curved crack opens. Then the ground falls.
// The first three need an awake flock close by. The crack always comes.
// It never happens under the tree, on a path, where the flock walks, or while you sit.
import { landAt, pits, mix, smooth, hash, roll, flockTrail, southPath, northPath, distanceTo } from './land.js';
import { landUniforms } from './ground.js';

const { hypot, sin, cos, atan2, min, max, PI } = Math;
export const MOST = 5, WARNING = 20, CRACK = 3;
export const LAMB_HOLE = { x: 300, z: -20, r: 7.2 }; // where the lost lamb is, until somebody has brought it back
const ZONE = { x: 400, z: -60, r: 320 }, TREE_SAFE = 80, ROOT_REACH = 1.7; // metres
const NEAR = [{ stop: 1, due: 37 }, { stop: 2, due: 44.5 }, { stop: 3, due: 52.2 }]; // beside three of the flock's patches, and the minute each falls if nobody comes
export const edgeAt = (a, s) => 1 + .075 * sin(2 * a + s) + .06 * sin(3 * a + 2.3 * s) + .035 * sin(5 * a + 4.1 * s) + .02 * sin(9 * a + 7 * s);

export function createHollows({ route, life, rocks, draw, faller }) { // faller: the lamb, which its hole doesn't keep out
  const line = []; for (let s = 0; s < route.length; s += 4) { const p = route.at(s); if (hypot(p.x, p.z) < 720) line.push([p.x, p.z]); }
  const patches = route.stops.slice(1, -1).map(s => ({ ...route.at(s.s), spread: s.spread }));
  let spots = [], days = 0, last = null, forLamb = true, lambDown = false, shake = 0, morning = false; const heard = []; // heard: things to be heard, for sound.js

  function allowed(x, z, r) {
    return hypot(x, z) > TREE_SAFE + r && hypot(x, z) < 610 - r && hypot(x - ZONE.x, z - ZONE.z) < ZONE.r - r && spots.every(s => hypot(s.x - x, s.z - z) > s.r + r + 30)
      && rocks.every(q => hypot(q.x - x, q.z - z) > r * 1.15 + q.size + .8) && [flockTrail, southPath, northPath, line].every(l => distanceTo(l, x, z) > r * 1.15 + 6);
  }
  /** New hollow places each day, always the same ones for the same day. */
  function choose(day = days) {
    spots = []; let n = 0; const random = () => hash(day * 101 + 13, ++n);
    const add = (more, at) => {
      for (let i = 0; i < 400; i++) {
        const r = mix(6.2, 9.6, random()), [x, z] = at(r, random); if (!allowed(x, z, r)) continue;
        const seed = random() * 6.28, high = shapeOf(x, z, r), low = min(...high), tall = max(...high); if (tall - low > 3.4) continue;
        spots.push({ x, z, r, seed, floor: low - mix(5, 6.4, random()), from: random() * 6.28, rootAt: atan2(-z, -x), t: null, open: false, id: spots.length, ...more }); return;
      }
    };
    const shapeOf = (x, z, r) => Array.from({ length: 24 }, (_, k) => landAt(x + r * cos(k * PI / 12), z + r * sin(k * PI / 12)));
    if (forLamb) { const { x, z, r } = LAMB_HOLE; spots.push({ x, z, r, seed: 2.1, floor: min(...shapeOf(x, z, r)) - 5.6, from: 4.2, rootAt: atan2(-z, -x), t: null, open: false, id: 0, stop: 'lamb', lamb: true, ready: false }); }
    for (const { stop, due } of NEAR) { const p = patches[stop - 1]; add({ stop, due }, (r, random) => { const a = random() * 6.28, d = p.spread + r + 3 + 6 * random(); return [p.x + d * cos(a), p.z + d * sin(a)]; }); }
    // Two more far from the flock's patches. Nobody warns you there but the crack.
    for (let i = forLamb ? 1 : 0; i < 2; i++) add({ stop: 0 }, (r, random) => { for (;;) { const x = 90 + 330 * random(), z = -260 + 480 * random(); if (patches.every(p => hypot(p.x - x, p.z - z) > p.spread + 45)) return [x, z]; } });
    spots.forEach(shape); draw.build(spots);
  }
  function shape(s) {
    s.far = (s.r * 1.25) ** 2; s.sag = 0;
    s.bank = k => .80 * smooth(k, .42, .92); // soil heaped along the walls
    s.k = (x, z) => hypot(x - s.x, z - s.z) / (s.r * edgeAt(atan2(z - s.z, x - s.x), s.seed));
    s.under = (x, z, h, d, a) => { const k = d / (s.r * edgeAt(a, s.seed)); return k >= 1 ? h : s.open ? s.floor + s.bank(k) + .05 * roll(x * 1.3, z * 1.3) : h - s.sag * (1 - smooth(k, .5, 1)); };
    // The way out: up a dead root on the side toward the tree. u from 0 to 1.
    s.climb = u => { const lip = smooth(u, .86, 1), k = mix(mix(.74, .885, smooth(u, 0, .5)), 1.14, lip), a = s.rootAt + .10 * sin(u * 5), R = s.r * edgeAt(a, s.seed) * k, x = s.x + R * cos(a), z = s.z + R * sin(a), top = landAt(s.x + s.r * edgeAt(a, s.seed) * 1.14 * cos(a), s.z + s.r * edgeAt(a, s.seed) * 1.14 * sin(a)), low = s.floor + s.bank(.74); return { x, z, y: u < .86 ? mix(low, top - .95, smooth(u, .02, .90)) : mix(mix(low, top - .95, smooth(u, .02, .90)), top, lip), facing: atan2(cos(a), sin(a)), top }; };
  }
  function open(s, quietly) {
    if (s.open) return; s.open = true; s.block = { x: s.x, z: s.z, r: s.r * 1.12, own: s.lamb ? faller : null }; life.avoid(s.block); if (!pits.includes(s)) pits.push(s);
    if (!quietly) heard.push({ name: 'ground-falls', at: s });
  }
  function reset(minute) { // the morning after, every hole has been filled again
    for (const s of spots) { life.allow(s.block); } pits.length = 0; choose();
    for (const s of spots) if (s.lamb ? lambDown : s.stop && minute > s.due + .5) { s.t = 999; open(s, true); }
  }

  function begins(s, { player, minute, head, resting }) { // does it start now?
    const at = hypot(player.at.x, player.at.z), k = hypot(player.at.x - s.x, player.at.z - s.z);
    if (resting || at < TREE_SAFE - 4) return 0; // never while you rest, never seen from under the tree
    if (!s.stop) return k < s.r * .8 ? -CRACK : 0;
    const busy = spots.some(o => o !== s && o.t !== null && o.t < 25); // one at a time
    if (s.lamb) return s.ready && !busy ? -WARNING : 0; // quest.js says when
    const there = !head.moving && head.stop === s.stop && head.leaves * 60 > WARNING + 25;
    if (busy) return 0;
    return there && (minute >= s.due || (k < s.r + 15 && head.leaves < 90)) ? -WARNING : 0;
  }
  function update(dt, { player, minute, head, resting }) {
    const jumped = last === null || Math.abs(minute - last) > .6 && !(minute < 1 && last > 119);
    if (jumped) reset(minute); else if (minute < last - 60) morning = true; last = minute;
    if (morning && !player.hole && !player.falling && player.climbing < 0 && !lambDown) { morning = false; days++; reset(minute); } // nobody fills a hole with you in it, or the lamb
    shake = 0;
    for (const s of spots) {
      if (s.t === null) { const start = begins(s, { player, minute, head, resting }); if (start) { s.t = start; if (start < -CRACK) heard.push({ name: 'birds-fly-up', at: s }); } else continue; }
      const was = s.t; s.t += dt; const passed = t => was < t && s.t >= t;
      if (s.stop && passed(-6.4)) heard.push({ name: 'flock-running', at: s.herd ?? null });
      if (passed(-CRACK) || was === -CRACK) { heard.push({ name: 'roots-tearing', at: s }); pits.push(s); }
      s.sag = .34 * smooth(s.t, -CRACK, 0); if (passed(0)) { const on = s.k(player.at.x, player.at.z) < 1.02 ? player.at : s.lamb ? faller : null; s.rider = on && { x: on.x, z: on.z }; open(s); } // a piece of turf goes down flat under whoever stands on it
      const near = 1 - smooth(hypot(player.at.x - s.x, player.at.z - s.z), 14, 70); shake = max(shake, near * (.35 * smooth(s.t, -CRACK, -.3) * (s.t < 0 ? 1 : 0) + (s.t > 0 ? smooth(s.t, .5, 1.0) * Math.exp(-max(0, s.t - 1.0) * 2.2) : 0)));
    }
    spots.forEach((s, i) => { landUniforms.uPits.value[i].set(s.x, s.z, s.r, s.t === null || s.t < -CRACK ? 0 : s.t < 0 ? .02 + .97 * (s.t + CRACK) / CRACK : 1); landUniforms.uPitMore.value[i].set(s.seed, s.from, 0, s.sag); });
    // Grass only looks at the two nearest.
    const order = [...spots].sort((a, b) => hypot(a.x - player.at.x, a.z - player.at.z) - hypot(b.x - player.at.x, b.z - player.at.z));
    for (let i = 0; i < 2; i++) { const s = order[i]; if (!s) continue; landUniforms.uPitNear.value[i].copy(landUniforms.uPits.value[s.id]); landUniforms.uPitNearMore.value[i].copy(landUniforms.uPitMore.value[s.id]); }
  }
  const active = () => spots.find(s => s.t !== null && s.t < 60 && s.t > -WARNING - 1);
  return {
    update, heard, choose, reset, get lambSpot() { return spots.find(s => s.lamb) ?? null; }, set lambDown(v) { lambDown = v; }, /** No hole for the lamb on the mornings to come. */ set forLamb(v) { forLamb = v; }, get spots() { return spots; }, get shake() { return shake; }, get days() { return days; },
    /** The one that is about to fall, or has just fallen. */
    get active() { return active(); },
  };
}
