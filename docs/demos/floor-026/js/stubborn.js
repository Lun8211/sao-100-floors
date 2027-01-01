// Burr won't set foot on the east slope. Walk that way from Halden's stone and he comes with you, but only as far
// as the edge. There he sniffs the ground, whines, lies down and digs his paws in, and nobody can pull him on.
// He does the same every morning when the flock goes that way without him. The ground there is the most hollow on the floor.
import { landUniforms } from './ground.js';
import { clamp, mix, smooth, hash } from './land.js';
import { offSlope, toSlope } from './shepherd-day.js';

const { sin, cos, atan2, hypot, max, min, abs, PI } = Math, turnTo = a => atan2(sin(a), cos(a));
const EDGE = 3.4; // metres short of the slope: this near and no nearer
const FRONT = 1.06, ASIDE = .08; // where you kneel to pull him: metres in front of him, and a little to one side, so your knee is clear of his nose

/** dog: Burr. you: where the player is. go, halt, face, bed and beside come from shepherd.js. says: shows a notice on the screen. */
export function createStubborn({ dog: B, you, go, halt, face, bed, beside, says }) {
  let stage = null, t = 0, fond = 0, side = 1, waits = 0, cries = 0, next = 0, told = false, n = 0, pulled = 0, heaves = 0; const heard = [], eyes = { x: 0, y: 0, z: 0 }, way = { x: 0, z: 0 }, mark = { much: 0 }, spot = { x: 0, z: 0 };
  const between = (a, b) => a + (b - a) * hash(++n, 6211), near = (x, z) => hypot(B.x - x, B.z - z), cry = k => heard.push({ name: 'burr-whine-' + k, at: B });
  const begin = next_ => { stage = next_; t = 0; };
  /** The nearest place to (x, z) where he will still stand. */
  function safe(x, z, gap = EDGE) { const off = offSlope(x, z); spot.x = x; spot.z = z; if (off < gap) { const s = toSlope(x, z); spot.x -= s.x * (gap - off); spot.z -= s.z * (gap - off); } return spot; }
  /** How fast you are walking toward the slope. Below 0 is away from it. */
  const closing = () => { const s = toSlope(you.x, you.z); return way.x * s.x + way.z * s.z; };
  const look = () => { B.watching = Object.assign(eyes, { x: you.x, y: you.y + 1.4, z: you.z }); };

  function comesAlong(dt, far) { // at your side and a little ahead; near the edge he runs on, and you see him stop
    const pace = hypot(way.x, way.z), walking = pace > .5, x = walking ? way.x / pace : 0, z = walking ? way.z / pace : 0; B.does = 'stand'; B.wags = .7; B.pants = 0; B.tilts = 0; if (far < 6 && !walking) look(); else B.watching = null;
    if (B.sitting > .05 || B.lying > .05) return halt(B, dt);
    if (walking) { const s = (B.x - you.x) * z - (B.z - you.z) * x; if (abs(s) > 1.6) side = Math.sign(s); waits = 0; } else waits += dt;
    const ahead = min(1.9, 1.2 + pace * .25) + 3.4 * (1 - smooth(offSlope(B.x, B.z), 7, 15)), to = walking ? safe(you.x + x * ahead + z * side * 1.3, you.z + z * ahead - x * side * 1.3) : far > 2.6 ? safe(you.x + (B.x - you.x) / far * 1.7, you.z + (B.z - you.z) / far * 1.7) : null, left = to ? near(to.x, to.z) : 0;
    if (!to || left < .35) halt(B, dt); else go(B, dt, to.x, to.z, min(clamp(pace * .95 + 1.3 * (left - .4), .5, 5.8), .6 + 2.4 * max(0, offSlope(B.x, B.z) - EDGE))); // he brakes in time
    if (offSlope(B.x, B.z) < EDGE + .45 && (closing() > .2 || offSlope(you.x, you.z) < EDGE)) return begin('sniffs'); // this is as far as he goes
    const beyondStone = offSlope(you.x, you.z) - offSlope(bed().x, bed().z); if (far > 32 || waits > (beyondStone > -6 ? 4 : 25) || (closing() < -.5 && beyondStone > 5)) begin('home'); // you have lost interest
  }
  function refuses(dt, far, master) {
    const s = toSlope(B.x, B.z); B.pants = 0; B.wags = 0; halt(B, dt);
    if (stage === 'sniffs') { // nose to the ground: two sniffs, a whine, and down he goes
      const was = t - dt, passed = at => was < at && t >= at; if (passed(.55)) cry(2); B.does = t < 1.12 ? 'sniff' : t < 1.8 ? 'stand' : 'dig'; if (t < 1.8) face(B, dt, atan2(s.x, s.z) + clamp(turnTo(atan2(you.x - B.x, you.z - B.z) - atan2(s.x, s.z)), -.6, .6) * (master ? 0 : 1), 3); if (t > 1.12) look(); else B.watching = null;
      if (t > 1.8) { begin('digs'); B.kneads = 3.6; next = between(5, 8); cries = 0; if (!told && far < 40) { told = true; says('burrStays'); } } return;
    }
    B.does = 'dig'; if (far < 45) look(); else B.watching = null; const beyond = offSlope(you.x, you.z) < offSlope(B.x, B.z) - .5;
    if (far < 2.4) { cries = 0; next = max(next, 3); } B.tilts = far < 3.2 && !pulled && t % 9 > 6.2 ? .34 : 0;
    if (beyond && far > 2.4 && far < 60 && cries < 4 && (next -= dt) < 0) { cry(cries % 2 ? 3 : 1); cries++; next = between(6, 11); } // he calls you back, a few times
    if (pulled || master || t < 3) return;
    if (far > 60 ? t > 6 : closing() < -.5 && !beyond && far > 2.2) begin('home'); // you gave up, or you are gone
    if (far > 14 && t > 75) begin('home');
  }
  function goesHome(dt, far) {
    const to = bed(), left = near(to.x, to.z), along = far < 9 && closing() < -.3; B.does = 'stand'; B.wags = .5; B.pants = 0; B.tilts = 0; B.watching = null; if (B.sitting > .05 || B.lying > .05) return halt(B, dt);
    if (left < 1.1) return begin(null); go(B, dt, to.x, to.z, clamp(along ? hypot(way.x, way.z) + .25 : hypot(you.x - to.x, you.z - to.z) < left ? 5.2 : 2.3, 1.1, 5.6)); // he runs if you are there before him
  }
  return {
    heard, get stage() { return stage; }, /** Seconds he has been at it. */ get since() { return t; },
    reset() { begin(null); fond = 0; pulled = 0; way.x = way.z = 0; mark.much = 0; landUniforms.uClaws.value.w = 0; },
    /** Can you take hold of him from here? */
    get inReach() { return stage === 'digs' && B.dug > .7 && near(you.x, you.z) < 2.6; },
    /** Where you kneel to pull him, and which way you face. */
    get place() { const s = sin(B.facing), c = cos(B.facing); return { x: B.x + s * FRONT - c * ASIDE, z: B.z + c * FRONT + s * ASIDE, facing: turnTo(B.facing + PI) }; },
    /** Someone is pulling him, this hard (0 to 1), or has let go (0). */
    set pulled(v) { if (v > .5 && pulled <= .5) { cry(heaves++ % 2 ? 1 : 3); heard.push({ name: 'scuffle', at: B }); } if (pulled && !v) { B.kneads = 1.4; next = max(next, 4); heaves = 0; } pulled = B.pulled = v; },
    /** how: what Halden is doing. Returns true while Burr has a mind of his own. */
    update(dt, how, free) {
      const k = 1 - Math.exp(-dt * 6), dx = you.x - (way.px ?? you.x), dz = you.z - (way.pz ?? you.z), walked = hypot(dx, dz) < 12 * max(dt, .02); way.x += ((walked ? dx / max(dt, .001) : 0) - way.x) * k; way.z += ((walked ? dz / max(dt, .001) : 0) - way.z) * k; way.px = you.x; way.pz = you.z; t += dt;
      const far = near(you.x, you.z), master = how === 'stand'; fond = far < 9 ? 4 : max(0, fond - dt);
      if (stage === 'digs' && B.dug > .4) Object.assign(mark, { x: B.x, z: B.z, facing: B.facing, much: max(mark.much, min(1, B.dug * smooth(t, .6, 2.4))) }); else mark.much = max(0, mark.much - dt / 30); landUniforms.uClaws.value.set(mark.x ?? 0, mark.z ?? 0, mark.facing ?? 0, mark.much);
      if (!pulled && stage && !master && how !== 'sit') begin(null); // Halden is on his way, and Burr goes with him
      if (master && !stage) begin('morning');
      if (!stage && how === 'sit' && free && fond && closing() > .55 && closing() > .5 * hypot(way.x, way.z) && offSlope(you.x, you.z) < offSlope(B.x, B.z) + 1.5) { begin('along'); const s = toSlope(B.x, B.z); side = Math.sign((B.x - you.x) * s.z - (B.z - you.z) * s.x) || 1; }
      if (stage === 'home' && fond && closing() > .55 && offSlope(you.x, you.z) < offSlope(B.x, B.z) + 1.5) begin('along');
      if (!stage) return false;
      if (stage === 'morning') { const by = beside(.9, 1.35), to = safe(by.x, by.z), left = near(to.x, to.z); B.does = 'stand'; B.wags = .1; B.pants = 0; B.tilts = 0; B.watching = null; if (B.sitting > .05 || B.lying > .05) halt(B, dt); else if (left > .5 && t < 14) go(B, dt, to.x, to.z, clamp(.6 + left, .8, 3.8)); else begin('sniffs'); }
      else if (stage === 'along') comesAlong(dt, far); else if (stage === 'home') goesHome(dt, far); else refuses(dt, far, master);
      return true;
    },
  };
}
