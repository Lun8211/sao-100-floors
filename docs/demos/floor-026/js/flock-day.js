// The flock's day, animal by animal: who leads, who follows, who climbs the low branch, and the
// one goat that comes to lie beside you.
import { createRoute, SHEEP, GOATS } from './flock-route.js';
import { createLife, turnTo } from './flock-life.js';
import { clamp, mix, hash } from './land.js';

const { sin, cos, atan2, hypot, exp, min, max, abs, ceil, floor } = Math;
const LEAD = 0, FRIEND = 1, CLIMBERS = [2, 3], FEW = [4, 5, 10, 14, 18, 26, 30, 34, 38, 42]; // FEW: two goats and eight sheep that graze apart when something needs them to
const TREE_FROM = 35, TREE_AT = 39.6, CLIMB_DOWN = 63.5, FRIEND_GOES = 72; // minutes
const COMES_AFTER = 45; // seconds of sitting, from environment.yaml (tree_rest)
const TO_TREE = [[150, -44], [96, -30], [66, -14], [47, -8]], TO_FRIEND = [[150, -44], [96, -30], [72, 2], [50, 24], [20, 30]], FROM_TREE = [[46, -3], [56, 22]];
const HOME = { x: -4, z: 20, r: 4 }; // where the friendly goat grazes, near the seat
const EWE_FROM = 36, EWE_THERE = 41, EWE_GOES = 71.5, EWE_HOME = { x: 9, z: 19, r: 4.5 }; // the same for the mother, once her lamb is back

// Looks: which coat, how big, how long the horns. The leader is pale, so you can pick it out from far away.
const GOAT_LOOKS = [{ look: 1, size: 1.10, horns: 1.16 }, { look: 0, size: 1 }, { look: 2, size: .96, horns: .86 }, { look: 3, size: 1.02, horns: 1.05 }, { look: 4, size: .98, horns: .92 }, { look: 5, size: 1.04 }];

export function createFlockDay({ flock, solid, tree }) {
  for (let i = 0; i < GOATS + SHEEP; i++) flock.add(i < GOATS ? 'goat' : 'sheep', { seed: (i * .6180339 + .31) % 1, ...(i < GOATS ? GOAT_LOOKS[i] : { look: hash(i, 41) < .16 ? 3 : floor(3 * hash(i, 42)), size: .93 + .14 * hash(i, 43) }) });
  const beasts = [...flock.beasts], still = [...solid]; // the flock itself; the dog is added later and keeps his own hours
  solid.push(...beasts);
  const life = createLife({ beasts, solid }), route = createRoute({ open: life.open }), P = { x: 0, z: 0, tx: 0, tz: 1 };
  const friend = beasts[FRIEND], heart = { x: 0, y: 0, z: 0 };
  let last = null, asleep = false, going = false, stands = 0, apart = null; // apart: { x, z, from, until }, where the few graze, and between which minutes
  const out = minute => apart && minute > apart.from && minute < apart.until && !asleep, among = { x: 0, y: 0, z: 0 }, own = k => { const r = 1.6 + 8.2 * Math.sqrt((k + .5) / FEW.length), a = k * 2.39996 + .8; return { x: apart.x + r * sin(a), z: apart.z + r * cos(a) }; };

  // ---- The bough and the branch: a line the climbers keep to. ----
  const ways = CLIMBERS.map((_, k) => {
    const points = tree.goatWay[k], long = [0]; for (let i = 1; i < points.length; i++) long.push(long[i - 1] + hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y, points[i].z - points[i - 1].z));
    const at = u => { let i = 1; while (i < points.length - 1 && long[i] < u) i++; const a = points[i - 1], b = points[i], t = clamp((u - long[i - 1]) / (long[i] - long[i - 1])), m = hypot(b.x - a.x, b.z - a.z) || 1; return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), tx: (b.x - a.x) / m, tz: (b.z - a.z) / m }; };
    const top = (x, z) => { // how high the wood is under a hoof
      let best = Infinity, y = 0; for (let i = 1; i < points.length; i++) { const a = points[i - 1], b = points[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)), d = hypot(x - a.x - dx * t, z - a.z - dz * t); if (d < best) { best = d; const r = mix(a.r, b.r, t), e = min(d, r * .8); y = mix(a.y, b.y, t) - r + Math.sqrt(r * r - e * e); } }
      return y;
    };
    const wood = points.findIndex(p => p.branch); return { at, top, end: long.at(-1), from: long[wood] + 1.2 }; // `from`: where the branch itself begins
  });
  function climb(b, dt, goal, speed) {
    const other = beasts[CLIMBERS[1 - b.climbs]], gap = (other.u - b.u) * (goal < b.u ? -1 : 1);
    if (other.floor && min(other.u, b.u) < ways[0].from && (gap > 0 || (!gap && b.climbs)) && gap < 1.9) goal = b.u; // the bough is only wide enough for one
    const way = ways[b.climbs], off = goal - b.u, dir = off < 0 ? -1 : 1, p = way.at(b.u), turn = abs(off) > .08 ? turnTo(atan2(p.tx * dir, p.tz * dir) - b.facing) : 0, pace = abs(off) > .08 ? speed * max(0, cos(turn)) ** 2 * clamp(abs(off) / .4, .3, 1) : 0;
    b.facing += clamp(turn, -1, 1) * min(1, dt * 2.2); b.pace += (pace - b.pace) * (1 - exp(-dt * (pace > b.pace ? 2 : 5))); if (b.pace < .015 && !pace) b.pace = 0;
    b.u = clamp(b.u + dir * b.pace * dt, 0, way.end); const q = way.at(b.u), ease = 1 - exp(-dt * 5); b.x += (q.x - b.x) * ease + sin(b.facing) * b.pace * dt * (1 - ease); b.z += (q.z - b.z) * ease + cos(b.facing) * b.pace * dt * (1 - ease);
    return abs(goal - b.u);
  }
  // On the branch: bite at the bark, look about, take a step or two.
  function perch(b, dt) {
    const way = ways[b.climbs]; b.watching = null; b.liesDown = false; if (!(b.aim >= way.from)) b.aim = clamp(b.u, way.from, way.end);
    const left = climb(b, dt, b.aim, b.u < way.from ? .9 : .45); if (b.u < way.from - .1) { b.wants = 'stand'; return; }
    if (left > .1) { b.wants = 'stand'; b.left = 0; return; }
    if ((b.left -= dt) > 0) return;
    const n = life.chance(); if (n < .5) { b.wants = 'graze'; b.left = life.between(5, 12); } else if (n < .8) { b.wants = 'look'; b.left = life.between(3, 7); } else { b.aim = clamp(b.u + life.between(-2.6, 2.6), way.from, way.end); b.wants = 'stand'; b.left = 0; }
  }

  // ---- Finding a way round the trunk and its roots ----
  const CELL = .8, HALF = 36, N = 2 * ceil(HALF / CELL), cell = v => clamp(floor((v + HALF) / CELL), 0, N - 1), spot = i => (i + .5) * CELL - HALF;
  let blocked = null;
  function wayTo(from, to) {
    if (!blocked) { blocked = new Uint8Array(N * N); for (const s of still) for (let j = cell(s.z - s.r - .5); j <= cell(s.z + s.r + .5); j++) for (let i = cell(s.x - s.r - .5); i <= cell(s.x + s.r + .5); i++) if (hypot(spot(i) - s.x, spot(j) - s.z) < s.r + .42) blocked[j * N + i] = 1; }
    const inside = p => hypot(p.x, p.z) < HALF - 2; if (!inside(from)) return [to];
    const r = hypot(to.x, to.z), goal = inside(to) ? to : { x: to.x / r * (HALF - 3), z: to.z / r * (HALF - 3) }, cost = new Float32Array(N * N).fill(Infinity), rings = [[cell(goal.z) * N + cell(goal.x)]], start = cell(from.z) * N + cell(from.x); cost[rings[0][0]] = 0;
    for (let k = 0; k < rings.length; k++) for (const c of rings[k] ?? []) { // out from the goal, nearest first
      if (cost[c] < k * .5 - .5) continue; const ci = c % N, cj = floor(c / N);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj; if ((!di && !dj) || i < 0 || j < 0 || i >= N || j >= N) continue; const n = j * N + i, w = cost[c] + (di && dj ? 1.414 : 1) * (blocked[n] ? 9 : 1); if (w < cost[n] - 1e-4) { cost[n] = w; (rings[floor(w * 2)] ??= []).push(n); } }
    }
    const steps = []; let c = start; for (let k = 0; k < 400 && cost[c] > 0; k++) { let best = c; const ci = c % N, cj = floor(c / N); for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj; if (i >= 0 && j >= 0 && i < N && j < N && cost[j * N + i] < cost[best]) best = j * N + i; } if (best === c) break; c = best; steps.push({ x: spot(c % N), z: spot(floor(c / N)) }); }
    const clear = (a, b) => { const l = hypot(b.x - a.x, b.z - a.z), n = ceil(l / .4); for (let k = 0; k <= n; k++) if (blocked[cell(mix(a.z, b.z, k / n)) * N + cell(mix(a.x, b.x, k / n))]) return false; return true; };
    const way = []; let here = from; for (let k = 0; k < steps.length;) { let far = k; while (far + 1 < steps.length && clear(here, steps[far + 1])) far++; way.push(here = steps[far]); k = far + 1; }
    if (way.length && inside(to)) way.pop(); way.push(to); return way;
  }
  /** Follow b.way, a list of places. Returns true once it is there. */
  function follow(b, dt, speed, you) {
    const goal = b.way[0]; if (!goal) return true;
    const left = life.travel(b, dt, { ...goal, speed }, you); if (left < (b.way.length > 1 ? 1.1 : .3)) b.way.shift(); return !b.way.length;
  }
  function face(b, angle, dt) { const off = turnTo(angle - b.facing); b.facing += clamp(off, -1, 1) * min(1, dt * 1.7); b.pace += ((abs(off) > .12 ? .16 : 0) - b.pace) * (1 - exp(-dt * 6)); if (b.pace < .02) b.pace = 0; return abs(off); }

  // ---- The goat that keeps you company, unless the lamb you brought back does (lamb.js) ----
  let lambComes = false;
  function beside(player) { // a good place to lie, close enough to touch
    const seat = tree.seatNear(player.at.x, player.at.z); if (!seat) return null; const [ox, oz] = seat.out; let best = null;
    for (const [ahead, side] of [[1.75, 1.15], [1.45, 1.35], [2.2, 1.3], [1.2, 1.5], [2.9, .9]]) {
      for (const k of [1, -1]) { const x = seat.x + ox * ahead - oz * side * k, z = seat.z + oz * ahead + ox * side * k; if (!life.open(x, z, .55) || !life.open(x + ox * .5, z + oz * .5, .35)) continue; const far = hypot(friend.x - x, friend.z - z); if (!best || far < best.far) best = { x, z, far, facing: atan2(ox, oz) - .35 * k }; } // turned a little toward you
      if (best) return best;
    }
    return null;
  }
  function keepCompany(b, dt, { you, player, rest, minute }) {
    if (minute >= FRIEND_GOES || minute < TREE_FROM) { b.role = 'back'; b.way = null; return; }
    const sat = rest.seconds;
    if (b.role === 'tree') {
      if (!lambComes && sat > COMES_AFTER - 4 && b.liesDown) life.begin(b, 'look', 3); // wake up in time
      if (!lambComes && sat > COMES_AFTER && !b.lying) { const place = beside(player); if (place) { b.role = 'comes'; b.bed = place; b.way = wayTo(b, place); return; } }
      b.home = HOME; if (hypot(b.x - HOME.x, b.z - HOME.z) > 12) { b.way ??= wayTo(b, HOME); if (follow(b, dt, 1.05, you)) b.way = null; } else { b.way = null; life.live(b, dt, { player: you, asleep: false }); }
    } else if (b.role === 'comes') {
      if (!sat) { b.role = 'tree'; b.way = null; return; }
      if (follow(b, dt, 1.12, null)) { b.role = 'beside'; b.act = 'beside'; b.left = 3.2; stands = 0; }
    } else if (b.role === 'beside') {
      const turning = b.lying > .01 ? (b.pace = 0) : face(b, b.bed.facing, dt); b.left -= dt; b.act = 'beside';
      // First it looks at you. Then it lies down, chews, and glances up now and then.
      b.liesDown = turning < .15 && (b.liesDown || b.left < 0); if (b.left < -14 - 9 * b.seed) b.left = 3.5; b.watching = b.left > 0 ? you : null; b.wants = b.left > 0 ? 'look' : 'stand';
      stands = sat ? 0 : stands + dt; if (stands > 9) { b.role = 'tree'; b.watching = null; life.begin(b, 'look', 2.5); }
    }
  }

  // ---- Everyone else ----
  function put(b, i, h) { route.place(i, h, P); Object.assign(b, { x: P.x, z: P.z, y: undefined, pace: 0, floor: null, act: null, way: null, watching: null, goal: null, looks: 0, seen: null, role: null, facing: h.moving ? atan2(P.tx, P.tz) : 6.283 * hash(i, 91 + h.stop), lying: asleep ? 1 : 0, liesDown: asleep }); }
  /** Put everyone where they belong at this minute, at once. */
  function settle(minute) {
    const h = route.head(minute); asleep = !h.moving && (h.stop === 0 || h.stop === route.stops.length - 1); beasts.forEach((b, i) => put(b, i, h));
    if (visits(minute) && minute >= EWE_THERE) Object.assign(beasts[nearby], { x: EWE_HOME.x, z: EWE_HOME.z, role: 'seat' });
    if (out(minute)) FEW.forEach((n, k) => Object.assign(beasts[n], own(k), { role: 'apart' }));
    const between = (line, t) => { const n = line.length - 1, i = min(n - 1, floor(t * n)), f = t * n - i; return { x: mix(line[i][0], line[i + 1][0], f), z: mix(line[i][1], line[i + 1][1], f), rest: line.slice(i + 1).map(([x, z]) => ({ x, z })) }; };
    CLIMBERS.forEach((n, k) => { const b = beasts[n]; b.climbs = k; if (minute >= TREE_AT && minute < CLIMB_DOWN) { b.role = 'perch'; b.u = mix(ways[k].from, ways[k].end, .75); b.aim = b.u; const p = ways[k].at(b.u); Object.assign(b, { x: p.x, z: p.z, facing: atan2(p.tx, p.tz), floor: ways[k].top, left: 2 }); } else if (minute >= TREE_FROM && minute < TREE_AT) { const p = between([[b.x, b.z], ...TO_TREE], (minute - TREE_FROM) / (TREE_AT - TREE_FROM)); Object.assign(b, { x: p.x, z: p.z, role: 'toTree', way: p.rest }); } });
    if (minute >= TREE_AT && minute < FRIEND_GOES) Object.assign(friend, { x: HOME.x, z: HOME.z, role: 'tree' }); else if (minute >= TREE_FROM && minute < TREE_AT) { const p = between([[friend.x, friend.z], ...TO_FRIEND], (minute - TREE_FROM) / (TREE_AT - TREE_FROM)); Object.assign(friend, { x: p.x, z: p.z, role: 'toTree', way: p.rest }); }
  }
  function grazeApart(b, k, dt, you) {
    if (alarm && warned(b, FEW[k], dt)) return; const p = own(k), far = hypot(p.x - b.x, p.z - b.z);
    if (far > (b.act === 'travel' ? 1.5 : 7)) return void life.travel(b, dt, { ...p, speed: clamp(.8 + far * .03, 1, 2.2) }, you);
    b.home = { ...p, r: 3.4 }; life.live(b, dt, { player: you, asleep: false });
  }
  // ---- When the ground is about to go ----
  // Every goat looks up, turns the same way and takes one step, toward the side that will hold. Then they all run.
  let alarm = null; // { x, z, t, wx, wz }: where, seconds from the fall, and the way to go
  function warned(b, i, dt) {
    const { t } = alarm, goat = i < GOATS, luck = hash(i, 57); if (t < -12 || t > 11 + 5 * luck) { if (b.fright) { b.fright = null; b.watching = null; b.mute = false; b.twist = 0; life.begin(b, 'look', 1 + 2 * luck); } return false; }
    if (!goat && t < -10.5 + 2.6 * luck) { b.mute = true; return false; }
    b.fright ??= { gone: false }; b.mute = t < 14; b.act = 'warned'; b.liesDown = false; b.goal = null;
    const away = atan2(alarm.wx, alarm.wz), ahead = { x: b.x + alarm.wx * 30, y: (b.y ?? 0) + .7, z: b.z + alarm.wz * 30 };
    if (t < -6 + (goat ? .3 : .25 + 1.1) * luck) {
      b.wants = 'look'; if (goat) { const off = turnTo(away + .16 * (luck - .5) - b.facing); b.watching = ahead; if (t < -11.6 + .5 * luck) { life.stir(b, dt, null); return true; } if (abs(off) > .1) { face(b, away + .16 * (luck - .5), dt * 1.7); b.x += sin(b.facing) * b.pace * dt; b.z += cos(b.facing) * b.pace * dt; } else life.stir(b, dt, t > -9.2 + .5 * luck && t < -8 + .5 * luck ? { x: ahead.x, z: ahead.z, speed: .7 } : null); }
      else { b.watching = alarm; life.stir(b, dt, null); } return true;
    }
    if (!b.fright.to) { const far = 17 + 11 * hash(i, 58), side = 7 * (hash(i, 59) - .5); b.fright.to = { x: b.x + alarm.wx * far - alarm.wz * side, z: b.z + alarm.wz * far + alarm.wx * side, speed: goat ? 4.7 : 4.0 + .6 * luck }; }
    if (!b.fright.gone) { b.watching = null; b.wants = 'stand'; if (life.stir(b, dt, b.fright.to) < 1.1 || t > 3) b.fright.gone = true; return true; }
    b.wants = 'look'; b.twist = 2.3; b.watching = t > .3 ? alarm : null; life.stir(b, dt, null); return true; // and look back at where it was
  }
  function withFlock(b, i, dt, h, you) {
    if (alarm && !b.role && (b.fright || hypot(b.x - alarm.x, b.z - alarm.z) < 100) && warned(b, i, dt)) return;
    route.place(i, h, P); const dx = P.x - b.x, dz = P.z - b.z, far = hypot(dx, dz), ahead = dx * P.tx + dz * P.tz;
    const own = b.seen ? ((P.x - b.seen.x) * P.tx + (P.z - b.seen.z) * P.tz) / max(dt, .001) : h.speed; b.seen = { x: P.x, z: P.z }; b.drift = mix(b.drift ?? own, clamp(own, -1, 3), min(1, dt * 3));
    if (b.role === 'back') { if (far < 4) b.role = null; else { b.way ??= wayTo(b, { x: P.x, z: P.z }); if (b.way.length < 2) { const on = h.moving ? 6 : 0; b.way = [{ x: P.x + P.tx * on, z: P.z + P.tz * on }]; } follow(b, dt, clamp(.9 + far * .02 + (h.moving ? .8 : 0), 1.2, 2.4), you); if (!b.way.length) b.way = null; return; } }
    if (far > 90) return put(b, i, h);
    const lead = i === LEAD, soon = h.leaves * 60; // before it leads them on, the leader looks back once
    if (lead && !h.moving && soon < 30 && !asleep) {
      if (soon > 10 && far > .8) return life.travel(b, dt, { x: P.x, z: P.z, speed: 1.0 }, you);
      face(b, atan2(P.tx, P.tz), dt); b.act = 'looksBack'; b.liesDown = false; b.wants = soon < 8 ? 'look' : 'stand'; b.twist = 2.45; b.watching = soon < 8 ? heart : null; return;
    }
    if (b.twist && h.moving) { b.twist = 0; b.watching = null; }
    if (h.moving) {
      const setOff = b.act === 'travel' ? ahead > -1.6 : ahead > (lead ? .3 : 2.3) || (far > 7 && ahead > 0);
      if (setOff) { life.travel(b, dt, { x: P.x + P.tx * 1.4, z: P.z + P.tz * 1.4, speed: clamp(b.drift + .34 * (ahead - .2), 0, h.speed > 1.9 ? 2.8 : 2.4) }, lead ? null : you); return; }
      b.home = { x: b.x, z: b.z, r: 1.4 }; return life.live(b, dt, { player: you, asleep: false });
    }
    if (far > 7.5 || (b.act === 'travel' && far > 1.2)) return life.travel(b, dt, { x: P.x, z: P.z, speed: clamp(.5 + far * .1, .6, 1.8) }, you);
    b.home = { x: P.x, z: P.z, r: 4.2 }; life.live(b, dt, { player: you, asleep });
  }

  // ---- One of them goes to something by herself: the mother, to her lamb (lamb.js). ----
  let nearby = -1; // the one that grazes near the seat with her lamb, or -1
  const visits = minute => nearby >= 0 && minute >= EWE_FROM && minute < EWE_GOES && !asleep;
  function byTheSeat(b, dt) {
    if (alarm && (b.fright || hypot(b.x - alarm.x, b.z - alarm.z) < 100) && warned(b, nearby, dt)) return; b.role = 'seat'; b.snack = 60; // no mouthfuls on the way
    if (hypot(b.x - EWE_HOME.x, b.z - EWE_HOME.z) > (b.way ? 2 : 11)) { b.way ??= [...(hypot(b.x, b.z) > 120 ? TO_FRIEND.slice(0, 4).map(([x, z]) => ({ x, z })) : []), EWE_HOME]; if (b.way.length === 1 && hypot(b.x, b.z) < HALF + 4 && !b.near) { b.near = true; b.way = wayTo(b, EWE_HOME); } if (follow(b, dt, 1.35, you)) b.way = null; return; }
    b.way = null; b.near = false; b.home = EWE_HOME; life.live(b, dt, { player: you, asleep: false });
  }
  let seek = null; // { i, x, z, near, most, stays, grazes, lies }: who, where to, how close, how fast at most, whether she stays where she is now, and what she does there
  function seeks(b, dt) {
    if (b.role !== 'seeks') { b.role = 'seeks'; b.way = null; b.again = 0; b.fright = null; b.mute = false; b.goal = null; b.act = 'seeks'; }
    const far = hypot(seek.x - b.x, seek.z - b.z), on = !seek.stays && far > seek.near + (b.pace > .1 ? 0 : .9); b.watching = far < 14 && !seek.grazes && !seek.lies ? seek : null; b.liesDown = !on && !!seek.lies; b.wants = !on ? seek.grazes ? 'graze' : seek.lies ? 'stand' : 'look' : 'stand'; if (!on) { b.way = null; return void life.stir(b, dt, null); }
    if (hypot(b.x, b.z) < HALF + 4 && (b.again = (b.again ?? 0) - dt) < 0) { b.again = 1.5; b.way = wayTo(b, seek); } const goal = b.way?.length ? b.way[0] : seek;
    if (life.stir(b, dt, { x: goal.x, z: goal.z, speed: clamp(.5 + (far - seek.near) * .6, .7, seek.most ?? 4.3) }) < 1 && b.way?.length > 1) b.way.shift();
  }

  const you = { x: 0, y: 0, z: 0, speed: 0 };
  /** Called every frame with the place that is about to fall, or null. Only an awake flock close by can tell. */
  function warn(spot) {
    if (!spot || spot.t > 20 || !spot.stop || asleep) { if (alarm) for (const b of beasts) if (b.fright || b.mute) { b.fright = null; b.mute = false; b.twist = 0; b.watching = null; if (b.act === 'warned') life.begin(b, 'look', 2); } alarm = null; return; }
    if (!alarm) { const c = spot.lamb ? among : heart, dx = c.x - spot.x, dz = c.z - spot.z, l = hypot(dx, dz) || 1; alarm = { x: spot.x, z: spot.z, wx: dx / l, wz: dz / l }; } alarm.t = spot.t; alarm.y = (spot.floor ?? 0) + 5;
  }
  function update(dt, { player, rest, day }) {
    const minute = day.minute, passed = last === null ? 99 : abs(minute - last - (minute < last - 60 ? -120 : 0)); if (passed > .6) settle(minute); last = minute;
    Object.assign(you, { x: player.at.x, y: player.at.y + (rest.seconds ? 1.0 : 1.5), z: player.at.z, speed: player.speed });
    const h = route.head(minute); asleep = !h.moving && (h.stop === 0 || h.stop === route.stops.length - 1); going = h.moving;
    let x = 0, z = 0, y = 0, n = 0;
    beasts.forEach((b, i) => {
      if (i === FRIEND && minute >= TREE_FROM && minute < FRIEND_GOES && !b.role) { b.role = 'toTree'; b.way = TO_FRIEND.map(([x, z]) => ({ x, z })); }
      if (CLIMBERS.includes(i) && minute >= TREE_FROM && minute < TREE_AT + 3 && !b.role) { b.role = 'toTree'; b.way = TO_TREE.map(([x, z]) => ({ x, z })); }
      const few = FEW.indexOf(i); if (few >= 0 && out(minute)) { b.role = 'apart'; b.way = null; } else if (b.role === 'apart') { b.role = 'back'; b.way = null; }
      if (seek && i === seek.i) return seeks(b, dt); if (b.role === 'seeks') { b.role = 'back'; b.way = null; b.watching = null; }
      if (i === nearby && visits(minute)) return byTheSeat(b, dt); if (b.role === 'seat') { b.role = 'back'; b.way = null; b.near = false; }
      if (b.role === 'apart') grazeApart(b, few, dt, you);
      else if (i === FRIEND && b.role && b.role !== 'back') {
        if (b.role === 'toTree') { if (follow(b, dt, 1.35, you)) { b.role = 'tree'; b.way = null; } } else keepCompany(b, dt, { you, player, rest, minute });
      } else if (CLIMBERS.includes(i) && b.role && b.role !== 'back') {
        const way = ways[b.climbs], foot = way.at(0);
        if (b.role === 'toTree') { if (follow(b, dt, 1.35, you)) { b.role = 'foot'; b.way = wayTo(b, foot); } }
        else if (b.role === 'foot') { if (follow(b, dt, .9, null)) { const other = beasts[CLIMBERS[1 - b.climbs]]; if (other.floor && other.u < 2.2) { b.way = [foot]; b.wants = 'look'; return; } b.role = 'perch'; b.u = 0; b.aim = mix(way.from, way.end, .8); b.floor = way.top; b.act = null; } }
        else if (b.role === 'leaves') { if (follow(b, dt, 1.4, you)) { b.role = 'back'; b.way = null; } }
        else if (minute < CLIMB_DOWN) perch(b, dt);
        else { b.wants = 'stand'; b.watching = null; if (climb(b, dt, 0, .8) < .1) { b.floor = null; b.role = 'leaves'; b.way = [...wayTo(b, { x: FROM_TREE[0][0], z: FROM_TREE[0][1] }).slice(0, -1), ...FROM_TREE.map(([x, z]) => ({ x, z }))]; } }
      } else withFlock(b, i, dt, h, you);
      if (!b.role) { x += b.x; z += b.z; y += b.y ?? 0; n++; }
    });
    heart.x = x / n; heart.z = z / n; heart.y = y / n + .7;
    among.x = among.z = 0; for (const n of FEW) { among.x += beasts[n].x / FEW.length; among.z += beasts[n].z / FEW.length; } among.y = (beasts[FEW[0]].y ?? 0) + .7;
  }
  return { update, settle, warn, route, life, heart, friend, beasts, among, /** Which of them graze apart now, or null. */ get few() { return last !== null && out(last) ? FEW : null; }, set apart(v) { apart = v; }, set seek(v) { seek = v; }, set nearby(v) { nearby = v; }, set lambComes(v) { lambComes = v; }, wayTo, /** How far one of them is from its place among the others. */ strayed(i) { route.place(i, route.head(last ?? 46), P); return hypot(P.x - beasts[i].x, P.z - beasts[i].z); }, /** Back among the others at once; only when nobody can see it. */ send(i) { seek = null; beasts[i].role = null; beasts[i].way = null; }, get asleep() { return asleep; }, get going() { return going; } };
}
