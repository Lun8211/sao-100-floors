// node floors/floor-031/tools/trap-corridor.test.mjs : the timetable of the trap corridor. Reads the rules out of trap-corridor.js, which needs a browser for the rest.
// The timetable was replaced in December 2026 with the traps themselves (plate, axes, falling blades, crow heads), so the checks follow the new rules:
// Later that month an assassin moved in behind bay 7, and the user asked for fewer kinds of traps: the plates with bolts and the crow heads with poison are
// gone, and with them the checks of the bolts. The slab under the hanging stone is the only thing left that waits for a step; it has its own checks.
// An axe never rests, so it has to leave the middle free for long enough instead of warning.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../../docs/demos/floor-031/rooms/trap-corridor.js', import.meta.url), 'utf8');
const rules = source.slice(source.indexOf('const HALF'), source.indexOf('function stakes(')).replace(/^export /gm, '');
const { TRAPS, SAFE, CLOCK, SLAM, PLATE, trapPhase, caught, onPlate, STONE, stoneAt, AMBUSH, ambushPhase, aimAt, speared } = new Function(`${rules}; return { TRAPS, SAFE, CLOCK, SLAM, PLATE, trapPhase, caught, onPlate, STONE, stoneAt, AMBUSH, ambushPhase, aimAt, speared };`)();
const areas = source.slice(source.indexOf('const MARKS'), source.indexOf('function warningMarks('));
const { MARKS, markArea } = new Function(`${rules}; ${areas}; return { MARKS, markArea };`)();
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const LANES = [-2.6, -1.6, 0, 1.6, 2.6];

const CLOCKED = TRAPS.filter(({ kind }) => CLOCK[kind].period && CLOCK[kind].warn); const STONES = TRAPS.filter(({ kind }) => kind === 'stone'); const AXES = TRAPS.filter(({ kind }) => kind === 'swing');
t('every kind of trap warns before it can hit', () => {
  for (const trap of CLOCKED) for (let s = 0; s < 40; s += 0.02) if (trapPhase(trap, s).hit > 0 && !trapPhase(trap, s - 0.02).hit) assert.ok(trapPhase(trap, s - CLOCK[trap.kind].warn / 2).warn > 0.3, `${trap.kind} ${trap.z}`);
});
t('there are few traps: three kinds, at most five in all', () => { assert.equal(new Set(TRAPS.map(({ kind }) => kind)).size, 3); assert.ok(TRAPS.length <= 5); });
const passes = (trap, spot) => { for (let s = 0; s < 3; s += 0.005) if (trapPhase(trap, 5 + s, 5).hit > 0 && caught(trap, spot(s), 5 + s, 5)) return true; return false; };
t('the stone warns for at least 0.8 s: whoever walks on or steps back gets out, whoever stops does not, and one can walk round the slab', () => {
  const { warn } = CLOCK.stone; assert.ok(warn >= 0.8 && STONES.length);
  for (const trap of STONES) {
    assert.equal(trapPhase(trap, 5, 5).hit, 0); assert.equal(trapPhase(trap, 5 + warn - 0.01, 5).hit, 0); assert.ok(trapPhase(trap, 5 + warn + 0.01, 5).hit > 0); assert.equal(trapPhase(trap, 50).hit, 0);
    for (const x of [-1.1, 0, 1.1]) { assert.ok(passes(trap, () => ({ x, z: trap.z })), 'standing still'); for (const way of [-1, 1]) assert.ok(!passes(trap, (s) => ({ x, z: trap.z + way * (4 * s - PLATE.z) })), 'walking on'); }
    for (const x of [-1.6, 1.6]) assert.ok(!onPlate(trap, { x, z: trap.z }), 'room to walk round it');
  }
});
t('the stone rolls from the left all the way to the wall on the right', () => {
  assert.ok(stoneAt(0).x < -1 && stoneAt(1).x + STONE.r > 3.4 && stoneAt(1).y === STONE.r); for (let h = 0; h < 0.98; h += 0.02) assert.ok(stoneAt(h + 0.02).x >= stoneAt(h).x && stoneAt(h + 0.02).y <= stoneAt(h).y);
});
t('the assassin warns for at least 0.8 s after the aim is fixed, thrusts once, and then stands open', () => {
  assert.ok(AMBUSH.warn >= 0.8 && AMBUSH.stun >= 1);
  const seen = []; for (let s = 0; s < 8; s += 0.01) { const { stage } = ambushPhase(s); if (seen.at(-1) !== stage) seen.push(stage); } assert.deepEqual(seen, ['open', 'warn', 'hit', 'stun', 'back', 'over']);
});
t('the spear hits whoever stays, and from every place in the bay a short step gets out of its lane', () => {
  for (let x = -2.8; x <= 2.81; x += 0.2) for (let z = AMBUSH.end + 0.5; z < AMBUSH.line; z += 0.2) {
    const aim = aimAt({ x, z }); if (aim.far < AMBUSH.reach) assert.ok(speared(aim, { x, z }), `${x}, ${z} stays`);
    const free = [...Array(16).keys()].some((i) => { const a = (i / 16) * Math.PI * 2; const to = { x: x + Math.cos(a) * 1.2, z: z + Math.sin(a) * 1.2 }; return Math.abs(to.x) < 2.96 && to.z > AMBUSH.end + 0.5 && !speared(aim, to); });
    assert.ok(free && 1.2 / 4 < AMBUSH.warn, `${x}, ${z} cannot step aside`);
  }
});
t('whoever was hit starts again out of reach of the assassin, who wakes only when passed', () => {
  const spot = { x: 1.8, z: SAFE[3].z }; assert.ok(spot.z > AMBUSH.line + 1);
  for (let x = -2.8; x <= 2.81; x += 0.2) for (let z = AMBUSH.end + 0.5; z < AMBUSH.line; z += 0.2) assert.ok(!speared(aimAt({ x, z }), spot));
});
t('an axe leaves the middle free for at least a second between two passes', () => {
  for (const trap of AXES) { let free = 0; let best = []; for (let s = 0; s < 12; s += 0.01) { if (caught(trap, { x: 0, z: trap.z }, s)) { if (free) best.push(free); free = 0; } else free += 0.01; } assert.ok(best.length > 4 && best.slice(1).every((gap) => gap > 1), String(best)); }
});
t('between two axes there is a place to stand', () => {
  const [a, b] = AXES; const z = (a.z + b.z) / 2; for (let s = 0; s < 12; s += 0.02) for (const x of LANES) for (const trap of AXES) assert.ok(!caught(trap, { x, z: z + 0.3 }, s) && !caught(trap, { x, z: z - 0.3 }, s));
});
t('nothing reaches into a safe bay', () => {
  for (const { from, to } of SAFE) for (let z = to; z <= from; z += 0.1) for (const x of LANES) for (const trap of TRAPS) for (const s of [0, 0.4, 0.8, 1.2, 1.6, 2, 2.4, 2.8]) assert.ok(!caught(trap, { x, z }, s), `${trap.kind} ${trap.z} at ${x}, ${z}`);
});
t('from every safe bay the next one can be reached unhurt, at any moment, walking (4 m/s) or running (7.5 m/s)', () => {
  for (const speed of [4, 7.5]) for (let i = 1; i < SAFE.length; i++) for (let begin = 0; begin < 30; begin += 1.7) {
    // all places one can be in at a time, one step after the other: wait, go on, go back or change lane
    const step = 0.1; const dz = speed * step; const goal = Math.ceil((SAFE[i - 1].to - SAFE[i].from) / dz) + 1; const half = Math.floor(2.8 / dz); let here = new Set(Array.from({ length: 2 * half + 1 }, (_, l) => `${l - half},0`)); let done = false;
    for (let s = begin; s < begin + 30 && !done; s += step) {
      const live = [...CLOCKED, ...AXES].filter((trap) => trapPhase(trap, s + step).hit > 0 || trapPhase(trap, s + step / 2).hit > 0); const next = new Set();
      for (const place of here) { const [lane, k] = place.split(',').map(Number); for (const [a, b] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const [l, m] = [lane + a, Math.max(0, k + b)]; if (Math.abs(l) > half) continue; const spot = { x: l * dz, z: SAFE[i - 1].to - m * dz };
        if (STONES.some((trap) => onPlate(trap, spot)) || live.some((trap) => caught(trap, spot, s + step) || caught(trap, spot, s + step / 2))) continue; if (m >= goal) done = true; next.add(`${l},${m}`); } }
      here = next;
    }
    assert.ok(done, `bay ${i}, speed ${speed}, second ${begin}`);
  }
});
t('the red mark on the floor is the place that gets hit', () => {
  assert.equal(MARKS.length, TRAPS.length + STONES.length);
  for (const mark of MARKS) {
    const { trap, plate } = mark; const [x, z, w, d] = markArea(mark); const name = `${trap.kind} ${trap.z}`;
    // the place at any moment; for an axe and the stone the whole sweep
    const inside = (spot) => (plate ? onPlate(trap, spot) : trap.kind === 'swing' ? Array.from({ length: 330 }, (_, i) => i / 100).some((s) => caught(trap, spot, s)) : trap.kind === 'stone' ? passes(trap, () => spot) : caught(trap, spot, 0));
    const band = trap.kind === 'blade';   // reaches the pillars, which end the floor
    if (band) assert.ok(x === 0 && w > 6, `${name} too short`);
    for (const e of [-0.02, 0.02]) {
      assert.equal(inside({ x, z: z + d / 2 + e }), e < 0, `${name} along`);
      if (!band) assert.equal(inside({ x: x + w / 2 + e, z }), e < 0, `${name} across`);
    }
  }
});
console.log(`${n} tests passed`);
