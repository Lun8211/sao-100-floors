// Halden the shepherd and his dog Burr: walking, sitting, waiting, meeting you. Where they should be at each
// minute is in shepherd-day.js. The first time you climb the hill, from any side and at any hour, Halden is
// near the top of the slope you are on. After that he keeps to his day.
import * as THREE from 'three';
import { createHalden } from './halden.js';
import { Dog } from './dog.js';
import { groundAt, clamp, mix, hash } from './land.js';
import { createPlan, wayRound, offSlope, toSlope, reach, BRANCHES } from './shepherd-day.js';
import { createStubborn } from './stubborn.js';
import { createWelcome } from './welcome.js';

const { sin, cos, atan2, hypot, max, min, abs } = Math;
const MEETS = 145; // metres from the trunk: 85 m outside the branches (map.yaml: 80 to 150)
const HOUSE = { x: -1925, z: 430 }, turnTo = a => atan2(sin(a), cos(a));

/** Resolves once he is dressed. says: shows a notice. fine: false for phones and slower computers. met: you have met him before. */
export async function createShepherd({ scene, camera, flock, herd, solid, stone, day, speech, says, fine = true, met = false }) {
  const H = await createHalden({ fine }), B = flock.add('dog', { seed: .42 }, Dog), { life, route } = herd;
  const plan = createPlan({ route, solid, stone }); scene.add(H.mesh);
  life.avoid({ x: stone.x, z: stone.z, r: .55, own: H }); solid.push({ x: stone.x, z: stone.z, r: .46 }, H, B);
  let n = 0; const chance = () => hash(++n, 4177), between = (a, b) => a + (b - a) * chance();
  const you = { x: 0, y: 0, z: 0, speed: 0 }, near = (b, x, z) => hypot(b.x - x, b.z - z);

  // ---- Can you see this spot? Someone may only be moved from place to place while you can't. ----
  const point = new THREE.Vector3();
  function seen(x, z) {
    const eye = camera.position, y = groundAt(x, z) + 1.2, far = hypot(x - eye.x, z - eye.z); if (far > 420) return false; if (far < 30) return true;
    point.set(x, y, z).project(camera); if (point.z > 1 || abs(point.x) > 1.15 || abs(point.y) > 1.2) return far < 70;
    for (let k = 1; k < 40; k++) { const t = k / 40; if (groundAt(mix(eye.x, x, t), mix(eye.z, z, t)) > mix(eye.y, y + .5, t)) return false; } return true;
  }

  // ---- Walking ----
  /** Walk toward a point. They go round you if you stand in the way. Returns metres left. */
  function go(b, dt, x, z, speed) {
    const s = sin(b.facing), c = cos(b.facing), dx = you.x - b.x, dz = you.z - b.z, d = hypot(dx, dz), ahead = dx * s + dz * c, left = dx * c - dz * s;
    if (d < 2.4 && ahead > .1 && abs(left) < .95 && near(b, x, z) > d) { const way = left > 0 ? -1 : 1; x = b.x + s * 1.2 + c * way * 1.4; z = b.z + c * 1.2 - s * way * 1.4; }
    const was = b.facing, rest = life.stir(b, dt, { x, z, speed }); if (b === H) b.facing = was + clamp(turnTo(b.facing - was), -1.7 * dt, 1.7 * dt); /* he turns like an old man */ if (d < b.r + .34 && d > .001) { const k = (b.r + .34 - d) / d * min(1, dt * 6); b.x -= dx * k; b.z -= dz * k; } return rest;
  }
  const halt = (b, dt) => life.stir(b, dt, null);
  function face(b, dt, angle, rate = 1.5) { const off = turnTo(angle - b.facing); b.facing += clamp(off, -1, 1) * min(1, dt * rate); return abs(off); }
  /** Follow a line, a little faster when late and slower when early. s: how far along he should be. */
  function along(b, dt, line, s = Infinity) {
    const here = line.nearest(b.x, b.z), late = min(s, line.length + 5) - here, p = line.at(here + 1.6), speed = Number.isFinite(s) ? clamp(plan.PACE + .10 * late, .45, 1.5) : 1.3;
    if (line.length - here < .9) return go(b, dt, line.end.x, line.end.z, .7); go(b, dt, p.x, p.z, speed); return line.length - here;
  }
  let way = null; /** Walk to a place by a sensible way round. */
  function goTo(dt, to) { if (!way || near(to, way.end.x, way.end.z) > max(4, near(H, to.x, to.z) * .15)) way = wayRound(H, to, solid); return along(H, dt, way); }
  const late = P => near(H, P.x, P.z);
  function put(P) { way = null; H.put(P.x, P.z, P.facing ?? atan2(P.tx ?? 0, P.tz ?? 1)); if (P.how === 'sit') { H.wantsSeat = { up: stone.top }; H.sits = 1; } Object.assign(B, { y: undefined, pace: 0, errand: null }); const at = P.how === 'sit' ? bed() : beside(-.3, 1.2); B.x = at.x; B.z = at.z; B.facing = H.facing; stubborn.reset(); }
  const beside = (ahead, left) => ({ x: H.x + sin(H.facing) * ahead + cos(H.facing) * left, z: H.z + cos(H.facing) * ahead - sin(H.facing) * left });
  const bed = () => { const f = stone.facing; return { x: stone.x + sin(f) * .62 + cos(f) * 1.30, z: stone.z + cos(f) * .62 - sin(f) * 1.30 }; }; // where Burr lies when Halden sits

  // ---- Looking. He looks at people's boots first, and only then at their face. ----
  const look = { x: 0, y: 0, z: 0 }, at = (x, y, z) => { look.x = x; look.y = y; look.z = z; H.watching = look; }; let close = false, since = 0, again = 0, idles = 0, idle = null;
  function notice(dt) {
    const far = near(H, you.x, you.z), was = close; close = far < (close ? 8 : 6); since = close && was ? since + dt : 0; again = max(0, again - dt); if (close && !was && again) since = 99;
    if (close && since < 5.4) { again = 20; at(you.x, since < 1.7 ? you.y + .06 : you.y + 1.55, you.z); return; }
    // Otherwise his eyes are on the flock, now and then on the dog, or on nothing much.
    if ((idles -= dt) < 0) { const r = chance(); idle = r < .52 ? 'flock' : r < .70 ? 'dog' : null; idles = between(4, 11); }
    const turned = (x, z) => abs(turnTo(atan2(x - H.x, z - H.z) - H.facing)), { heart } = herd;
    if (idle === 'flock' && !herd.asleep && near(H, heart.x, heart.z) < 420 && turned(heart.x, heart.z) < 1.3) at(heart.x, heart.y, heart.z); else if (idle === 'dog' && turned(B.x, B.z) < 1.4) at(B.x, (B.y ?? H.y) + .4, B.z); else H.watching = null;
  }

  // ---- Talking. To you only once; after that to Burr, loud enough for you to hear. ----
  let talk = null, heard = 0; // talk: { line, t, first }; heard: seconds left in which Burr looks at you to see if you got it
  function speak(line, toBurr, then = null) { speech.say('halden', line, then); H.speaks = 1.8; if (toBurr) heard = 4.4; }
  const alone = () => near(H, B.x, B.z) > 14; // Burr is off with you somewhere, so there is nobody to say it to
  function tell(line) { if (welcome.on || talk || greeting >= 0 || H.home || alone()) return false; talk = { line, t: 0, first: line === 'bootsWet' ? 1.4 : .5, said: false }; return true; }
  // From one of the flock to the next with a small nod each, then down to the dog. He doesn't look at you at all.
  function count(missing) {
    if (welcome.on || talk || greeting >= 0 || H.home || (H.sits > 0 && H.sits < 1) || alone()) return false;
    const toward = H.sits > 0 ? H.facing : atan2(herd.heart.x - H.x, herd.heart.z - H.z), seen = herd.beasts.map(b => ({ b, a: turnTo(atan2(b.x - H.x, b.z - H.z) - toward) })).filter(({ b, a }) => abs(a) < 1.3 && near(H, b.x, b.z) < 190).sort((p, q) => q.a - p.a), n = min(9, seen.length);
    // Where his eyes go, left to right: toward nine of them if he can see enough, a little wider apart than they are, so that you can tell he is counting.
    const ways = n > 3 ? Array.from({ length: n }, (_, i) => seen[Math.round(i * (seen.length - 1) / (n - 1))].a) : [.5, .33, .16, 0, -.16, -.33, -.5], middle = (ways[0] + ways.at(-1)) / 2, wide = max(1, .55 / max(.05, abs(ways[0] - middle))), sheep = ways.map(a => toward + clamp(middle + (a - middle) * wide, -1.05, 1.05));
    talk = { line: 'oneMissing', t: 0, first: 6.2, said: false, sheep, missing, toward }; return true;
  }
  function counting(dt) {
    const { sheep, missing, first } = talk, i = Math.floor(talk.t / (first - 1) * sheep.length); talk.t += dt;
    if (talk.t < first) { const u = talk.t / (first - 1) * sheep.length - i, a = sheep[min(i, sheep.length - 1)], nod = i < sheep.length && u > .35 && u < .80 ? 2.6 : 0; at(H.x + sin(a) * 20, H.y - .2 - nod, H.z + cos(a) * 20); return; }
    if (!talk.said) { talk.said = true; speak(talk.line, true); }
    if (talk.t < first + 2.8) at(B.x, (B.y ?? H.y) + .45, B.z); else at(missing.x, H.y + 1, missing.z); // and then away over the slope, for a while
    if (talk.t > first + 8) { talk = null; idle = null; idles = 6; since = 99; close = true; again = 25; }
  }
  function talking(dt) { // a look at your boots, or at you; then down to the dog; then back to the sheep
    if (talk.sheep) return counting(dt);
    talk.t += dt; if (talk.t < talk.first) { at(you.x, talk.line === 'bootsWet' ? you.y + .05 : you.y + 1.5, you.z); return; }
    if (!talk.said) { talk.said = true; speak(talk.line, true); } at(B.x, (B.y ?? H.y) + .45, B.z);
    if (talk.t > talk.first + 3.4) { talk = null; idle = 'flock'; idles = 9; since = 99; close = true; again = 25; }
  }

  // ---- Burr. Never far from Halden, unless he is walking a little way with you, and never on the east slope (stubborn.js). ----
  const dogFace = { x: 0, y: 0, z: 0 }; let act = 'lie', actFor = 30, tilt = 0, errandIn = 12, clock = 0;
  const allowed = (x, z) => offSlope(x, z) > 3 && life.open(x, z, .6);
  /** Send him to a spot; once there he turns to `facing` and does `does`. */
  function settle(dt, to, facing, does) {
    const far = near(B, to.x, to.z), moving = far > (B.pace > .1 ? .28 : .9); if (!moving) { halt(B, dt); if (B.pace < .1 && face(B, dt, facing, 2.2) > .25 && does !== 'stand') { B.does = 'stand'; return; } B.does = does; return; }
    B.does = 'stand'; if (B.sitting < .05 && B.lying < .05) go(B, dt, to.x, to.z, clamp(.6 + far * .8, .7, 3.6)); else halt(B, dt);
  }
  const stubborn = createStubborn({ dog: B, you, go, halt, face, bed, beside, says });
  const welcome = createWelcome({ H, B, you, halt, face, settle, look: at, speak: (line, then) => speak(line, true, then) }); // you come back with the lamb
  function company(dt, how) {
    if (stubborn.update(dt, how, heard <= 0 && !talk && greeting < 0)) { if (heard > 0) { heard -= dt; B.tilts = heard > 2.1 ? .50 : heard > .3 ? -.42 : 0; } return; }
    if (heard > 0) { // he has just been told something about you: he turns to you, and his head goes to one side, then to the other
      const a = atan2(you.x - B.x, you.z - B.z), behind = abs(turnTo(a - B.facing)) > 1.2; heard -= behind ? dt * .3 : dt; B.watching = Object.assign(dogFace, { x: you.x, y: you.y + 1.5, z: you.z });
      if (behind) { B.does = 'stand'; if (B.sitting < .1 && B.lying < .1) face(B, dt, a, 2.6); } else if (how === 'flock' || how === 'walk') B.does = 'stand';
      B.tilts = behind || heard < .3 ? 0 : heard > 2.1 ? .50 : -.42; B.wags = .4; B.pants = 0; B.errand = null; halt(B, dt); tilt = 5; return;
    }
    if (welcome.on) { welcome.dog(dt); act = 'sit'; actFor = 8; return; }
    clock += dt; const far = near(B, you.x, you.z), friendly = far < 7 && !(how === 'walk' && far > 3.5);
    if (friendly) { B.watching = Object.assign(dogFace, { x: you.x, y: you.y + 1.5, z: you.z }); if ((tilt -= dt) < 0) { tilt = between(4, 9); B.tilts = B.tilts ? 0 : (chance() < .5 ? -1 : 1) * .42; } } else { B.watching = null; B.tilts = 0; }
    B.wags = friendly ? far < 3 ? .8 : .45 : how === 'walk' ? .25 : .10; B.pants = B.does === 'lie' && far > 3 && day.minute > 30 && day.minute < 75 ? .75 : 0;
    if (how === 'flock') { // back and forth behind the last of the sheep
      const p = plan.place(day.minute, 43 + 2.5 * sin(clock * .23), 8.5 * sin(clock * .19 + .6)), d = near(B, p.x, p.z); B.does = 'stand'; let { x, z } = p; const off = offSlope(x, z); if (off < 4) { const k = (4 - off) / 320; x += (x - 400) * k; z += (z + 60) * k; } if (B.sitting > .05) return halt(B, dt); go(B, dt, x + p.tx * 1.5, z + p.tz * 1.5, clamp(p.speed + .5 * (d - 1), .8, 4.2)); return;
    }
    if (how === 'walk') {
      const e = B.errand; errandIn -= dt;
      if (!e && errandIn < 0) { errandIn = between(9, 20); const spot = beside(between(5, 11), between(-4.5, 4.5)); if (allowed(spot.x, spot.z) && hypot(spot.x, spot.z) > BRANCHES - 8) { B.errand = { ...spot, sniffs: between(2.2, 5), pace: between(2.2, 3.5) }; return; } }
      if (e) { // off to smell something; then he waits until Halden has caught up
        const passed = (e.x - H.x) * sin(H.facing) + (e.z - H.z) * cos(H.facing) < 1.2; if (near(B, e.x, e.z) > .5 && !e.there) { B.does = 'stand'; go(B, dt, e.x, e.z, e.pace); if (passed) B.errand = null; return; }
        e.there = true; e.sniffs -= dt; halt(B, dt); B.does = e.sniffs > 0 ? 'sniff' : 'stand'; if (e.sniffs <= 0) B.watching ??= Object.assign(dogFace, { x: H.x, y: H.y + 1.5, z: H.z }); if (passed || near(B, H.x, H.z) > 16) B.errand = null; return;
      }
      const heel = beside(.25 + H.pace * .5, 1.15), d = near(B, heel.x, heel.z); B.does = 'stand'; if (B.sitting > .05 || B.lying > .05) return halt(B, dt); go(B, dt, heel.x + sin(H.facing) * .6, heel.z + cos(H.facing) * .6, clamp(H.pace + 1.4 * (d - .5), .15, 4.2)); return;
    }
    B.errand = null; if ((actFor -= dt) < 0) { act = act === 'lie' ? (chance() < .7 ? 'sit' : 'stand') : 'lie'; actFor = act === 'lie' ? between(45, 100) : act === 'sit' ? between(14, 28) : between(5, 9); }
    if (how === 'sit') settle(dt, bed(), stone.facing - .22, friendly && far < 3.2 && act === 'lie' ? 'sit' : act); else settle(dt, beside(.15, 1.25), friendly ? atan2(you.x - B.x, you.z - B.z) : H.facing + .2, act === 'lie' && how !== 'long' ? 'sit' : act);
  }

  // ---- The first time ----
  let waits = false; // he has seen the ground go, with the lamb on it: he stays by his stone, whatever the hour, until somebody brings it back
  const today = minute => waits ? { how: 'sit', ...plan.front } : plan.at(minute);
  let known = met, greeting = -1, stands = 0, by = 0, gap = Infinity, spoke = false; const wait = { x: 0, z: 0 }; // by: seconds you have been close to him; gap: metres between you a moment ago
  /** Running up to him, or already going past: he can't wait until you stop. */
  const inHurry = close => (you.speed > 3.2 && close < 12) || (you.speed > .6 && close < 9 && close > gap + .01);
  function whereYouClimb() { // just ahead of you, on the slope you have chosen, and beside the path rather than on it
    const a = atan2(you.x, you.z), r = clamp(hypot(you.x, you.z), BRANCHES + 6, MEETS), far = min(r, reach(a, MEETS)); let b = a + 1.9 / far; for (let k = 0; k < 12 && !life.open(far * sin(b), far * cos(b), .8); k++) b += (k % 2 ? -1 : 1) * (k + 1) * 1.1 / far; wait.x = far * sin(b); wait.z = far * cos(b); return wait;
  }
  function beforeMeeting(dt) {
    const to = whereYouClimb(), left = near(H, to.x, to.z), far = near(H, you.x, you.z); H.wantsSeat = null;
    if (left > 12 && !seen(H.x, H.z) && (!seen(to.x, to.z) || hypot(you.x - to.x, you.z - to.z) > 230)) { put({ ...to, facing: atan2(to.x, to.z) }); return 'wait'; } // that far off he would only be a few dots
    if (H.sits > 0) { halt(H, dt); return 'wait'; }
    if (far < 11 && hypot(you.x, you.z) > BRANCHES + 4 && offSlope(you.x, you.z) > 0) { way = null; if (far > 3.2) go(H, dt, you.x, you.z, 1.0); else halt(H, dt); return 'walk'; } // he comes the last few steps to you
    stands = left > (stands > 0 ? 5 : 1.1) ? 0 : 1; if (!stands && far > 4.5) { goTo(dt, to); return 'walk'; }
    halt(H, dt); way = null; face(H, dt, far < 60 ? atan2(you.x - H.x, you.z - H.z) : atan2(H.x, H.z)); return 'wait';
  }
  function greet(dt) { // your boots, then the grass ahead, then you
    greeting += dt; halt(H, dt); if (!spoke && (greeting > 4.2 || (greeting > .7 && near(H, you.x, you.z) > 5.2))) { spoke = true; speak('walkWhere', false); } // he says it even if you are already on your way
    const a = atan2(you.x - H.x, you.z - H.z), up = -hypot(you.x, you.z) || -1; face(H, dt, a, 1.8);
    if (greeting < 2.1) at(you.x, you.y + .05, you.z); else if (greeting < 4.1) at(H.x + you.x / up * 5 + sin(a) * 2, H.y + .1, H.z + you.z / up * 5 + cos(a) * 2); else at(you.x, you.y + 1.55, you.z);
    if (greeting > 7.8 || (greeting > 2.5 && near(H, you.x, you.z) > 14)) { known = true; greeting = -1; since = 99; close = true; again = 25; }
  }

  // ---- The rest of his day ----
  function keepToDay(dt, P) {
    if (P.how === 'home') { // on his way down to Longfold; once you can't see him, he is there
      if (!seen(H.x, H.z)) { H.home = true; return 'home'; } H.wantsSeat = null; if (H.sits > 0) return halt(H, dt), 'wait'; goTo(dt, { x: H.x < -60 ? -640 : -150, z: H.x < -60 ? 160 : 40 }); return 'walk';
    }
    if (H.home || (late(P) > 14 && !seen(H.x, H.z) && !seen(P.x, P.z))) { H.home = false; put(P); }
    if (P.how === 'sit') {
      const left = late(P); if (H.wantsSeat) { halt(H, dt); H.pace = 0; return 'sit'; }
      if (left > .30) { H.sits > 0 ? halt(H, dt) : left > 3.2 ? goTo(dt, { x: P.x + sin(P.facing) * 2.6, z: P.z + cos(P.facing) * 2.6 }) : go(H, dt, P.x, P.z, .75); return 'walk'; }
      halt(H, dt); if (H.pace < .06 && face(H, dt, P.facing, 1.7) < .05) { H.facing = P.facing; H.wantsSeat = { up: stone.top }; actFor = 6; act = 'sit'; } return 'sit';
    }
    H.wantsSeat = null; if (H.sits > 0) { halt(H, dt); return 'wait'; }
    if (P.how === 'stand') { idle = 'dog'; idles = 1; if (late(P) > 1.2) { goTo(dt, P); return 'stand'; } halt(H, dt); face(H, dt, P.facing); return 'stand'; } // he waits for Burr, who won't come; then he goes round
    if (P.how === 'line') { const off = P.line.nearest(H.x, H.z), q = P.line.at(off); if (near(H, q.x, q.z) > 6) { goTo(dt, P.line.at(max(off, min(P.s, off + 30)))); return 'walk'; } way = null; along(H, dt, P.line, P.s); return 'walk'; }
    const far = late(P); if (far > 30) { goTo(dt, P); return 'walk'; } way = null; const ahead = (P.x - H.x) * P.tx + (P.z - H.z) * P.tz; go(H, dt, P.x + P.tx * 1.6, P.z + P.tz * 1.6, clamp(P.speed + .35 * ahead, 0, max(1.9, P.speed + .5))); return far < 14 ? 'flock' : 'walk';
  }

  let last = null;
  return {
    halden: H, burr: B, stubborn, welcome, plan, seen, how: 'wait', get known() { return known; }, set known(v) { known = v; greeting = -1; spoke = false; talk = null; heard = 0; }, get greeting() { return greeting; },
    tell, count, set waits(v) { waits = v; }, /** Is he in the middle of something, or not here at all? */ get busy() { return welcome.on || !!talk || greeting >= 0 || !!H.home || speech.on || alone(); }, farFrom: p => H.home ? Infinity : near(H, p.x, p.z),
    /** Where he is now, for checking. */
    get place() { return H.home ? 'home' : `${H.x.toFixed(0)}, ${H.z.toFixed(0)}`; },
    /** For checking: put you a few steps from him, or on the path below the place where you first meet. slope: beside his stone, on your way to the east slope. */
    visit(player, slope = false) {
      if (slope) { const s = toSlope(stone.x, stone.z), x = stone.x + s.x * 3.6, z = stone.z + s.z * 3.6; player.place(x, z, atan2(s.x, s.z)); player.look(atan2(-s.x, -s.z), .16); return; }
      const P = known ? today(day.minute) : { x: 0, z: MEETS, facing: 0 }; if (P.x === undefined) return; const f = P.facing ?? atan2(P.tx, P.tz), a = !known ? 0 : P.how === 'flock' ? f + 2.7 : f + .6, far = known ? 8 : 26, x = P.x + sin(a) * far - (known ? 0 : 1.6), z = P.z + cos(a) * far;
      player.place(x, z, atan2(P.x - x, P.z - z)); player.look(atan2(x - P.x, z - P.z) + (known ? .22 : 0), .06);
    },
    update(dt, { player, rest }) {
      const minute = day.minute, jumped = last === null || abs(minute - last - (minute < last - 60 ? -120 : 0)) > .6; last = minute; Object.assign(you, { x: player.at.x, y: player.at.y, z: player.at.z, speed: player.speed });
      const P = today(minute); if (jumped) { greeting = -1; welcome.end(); H.home = false; if (!known) { const to = whereYouClimb(); put({ ...to, facing: atan2(to.x, to.z) }); stands = 1; } else if (P.how === 'home') H.home = true; else put(P); }
      if (!welcome.on && known && greeting < 0 && !talk && !H.home && player.carrying && welcome.sees && !speech.on) { welcome.begin(); way = null; }
      const met = known || greeting >= 0, counts = talk?.sheep && talk.t < talk.first + 3 && H.sits <= 0, how = greeting >= 0 ? (greet(dt), 'meet') : welcome.on && welcome.update(dt) ? 'meet' : counts ? (way = null, halt(H, dt), face(H, dt, talk.toward), 'wait') : met ? keepToDay(dt, P) : beforeMeeting(dt); this.how = how;
      const close = near(H, you.x, you.z); by = close < 5.6 ? by + dt : 0; if (!known && greeting < 0 && (close < 3.5 || by > 1.6 || inHurry(close)) && H.sits <= 0 && !rest.seconds) { greeting = 0; way = null; stands = 1; } gap = close;
      const home = !!H.home; if (home) { H.x = B.x = HOUSE.x; H.z = B.z = HOUSE.z; B.y = undefined; stubborn.reset(); }
      const away = hypot(H.x - camera.position.x, H.z - camera.position.z); H.mesh.visible = !home && away < 420; H.mesh.castShadow = away < 26; flock.appear(B, !home); // farther off he is only a speck
      if (home) return; company(dt, how === 'meet' ? 'wait' : how); if (greeting >= 0) act = 'sit', actFor = 8; if (talk) talking(dt); else if (greeting < 0 && !welcome.on) notice(dt); if (H.mesh.visible) H.update(dt); else { H.sits = clamp(H.sits + (H.wantsSeat ? dt / 2.3 : -dt / 1.9)); H.staff.at = null; }
    },
  };
}
