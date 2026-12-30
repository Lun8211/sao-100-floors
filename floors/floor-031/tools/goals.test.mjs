// Quest marks, the way to a goal, the list of the last eight, the semi-final and the film of the trophy.
//   node --test floors/floor-031/tools/goals.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const D = '../../../docs/demos/floor-031/';
const { followed, goalsOf, nextRoom, onScreen } = await import(`${D}quests/goals.js`);
const { createPatience, onDisc, restOf, whereTo, windOf } = await import(`${D}quests/way-help.js`);
const { createNight } = await import(`${D}quests/night-visit.js`);
const { bracket, ENTRANTS, nameOf, ROUNDS } = await import(`${D}quests/tournament.js`);
const { awardAt, awardShots, handedOver, lifted, PLACES } = await import(`${D}quests/award.js`);
const { createDuel, OPPONENTS } = await import(`${D}quests/duel.js`);
const { createGround, unpackGround } = await import(`${D}walk-ground.js`);
const { findPath, smoothPath } = await import(`${D}walk-path.js`);

const quest = (more) => ({ offered: false, goal: '', target: null, ...more });
const night = () => createNight({ outcome: () => null, karma: () => 0, purse: () => 0 });
const start = { guide: { mode: 'idle', x: 5, y: 0.1, z: 30 }, met: false, outcome: null, round: 'semi', night: night(), iron: quest(), drain: quest(), spots: {} };

test('At the start only Lin Mo has a mark, and the arrow leads to him', () => {
  const goals = goalsOf(start); assert.deepEqual(goals.map(({ id, sign }) => id + sign), ['main!']); assert.equal(followed(goals, null).id, 'main'); assert.ok(goals[0].text.length > 4);
});
test('The mark of Lin Mo stays with him while he walks', () => {
  const guide = { mode: 'lead', x: 5, y: 0.1, z: 30 }; const [goal] = goalsOf({ ...start, guide }); guide.x = 8; assert.equal(goal.head.x, 8, 'a copy of his place is always a moment old'); assert.equal(goal.at.x, 8);
});
// 2026-12-30: a second `CLOSE` inside startFloor31Game (metres, of the small map) hid the first one (radians, of the camera in a duel), and the camera swung round to the side.
test('No constant of floor31-game.js is hidden by a second one of the same name', () => {
  const twice = (text) => { const outer = new Set([...text.matchAll(/^const ([A-Z][A-Z_0-9]*)\b/gm)].map(([, name]) => name)); return [...text.matchAll(/^\s+.*?\b(?:const|let) ([A-Z][A-Z_0-9]*)\b/gm)].map(([, name]) => name).filter((name) => outer.has(name)); };
  assert.deepEqual(twice('const NEAR = 1;\nfunction f() {\n  const NEAR = 2;\n}'), ['NEAR']); assert.deepEqual(twice(readFileSync(new URL(`${D}floor31-game.js`, import.meta.url), 'utf8')), []);
});
test('After the night every side one can still join has its own mark, and the player chooses which one the arrow follows', () => {
  const offers = [{ side: 'order', room: 'garrison-hall', step: 'officer', goal: 'a' }, { side: 'merchants', room: 'greystone-inn', step: 'bar', goal: 'b' }]; const goals = goalsOf({ ...start, outcome: 'honorable', night: { offers, target: offers[0], goal: 'a' } });
  assert.deepEqual(goals.map(({ id, sign, text }) => id + sign + text), ['main?a', 'main-merchants?b']); assert.ok(goals.every(({ head }) => head)); assert.equal(followed(goals, null).id, 'main'); assert.equal(followed(goals, 'main-merchants').text, 'b');
});
test('The small map: winds, the rim, and what is left of the way', () => {
  assert.deepEqual([[0, -9], [9, -9], [9, 0], [0, 9], [-9, 0], [-9, -9]].map(([x, z]) => windOf(x, z)), ['北', '東北', '東', '南', '西', '西北']); assert.equal(whereTo({ x: 0, z: 0 }, { x: 0, z: -40 }), '在北方'); assert.equal(whereTo({ x: 0, z: 0 }, { x: 3, z: 3 }), '就在附近');
  for (let yaw = -7; yaw < 7; yaw += 0.3) { const ahead = onDisc(-Math.sin(yaw) * 20, -Math.cos(yaw) * 20, yaw, 2, 100); assert.ok(Math.abs(ahead.x) < 1e-9 && Math.abs(ahead.y + 40) < 1e-9, 'what lies before the camera is up'); const far = onDisc(500, 90, yaw, 2, 70); assert.ok(far.edge && Math.abs(Math.hypot(far.x, far.y) - 70) < 1e-9); }
  const way = Array.from({ length: 30 }, (_, x) => ({ x, z: 0 })); const { points, off } = restOf(way, { x: 10.2, z: 3 }); assert.equal(points[0].x, 10); assert.ok(off > 3 && off < 3.1);
});
test('Help is offered once, and only to somebody who walks and gets no nearer', () => {
  const run = (far, { walking = true, key = 'a', time = 120, from = createPatience() } = {}) => { let n = 0; for (let t = 0; t < time; t += 0.1) if (from.tick(0.1, { key, far: far(t), walking })) n++; return n; };
  assert.equal(run((t) => 200 - t * 1.4), 0, 'on the way'); assert.equal(run((t) => 80 + Math.sin(t) * 5), 1, 'lost'); assert.equal(run(() => 80, { walking: false }), 0, 'looking round'); assert.equal(run(() => 10), 0, 'beside Lin Mo');
  const from = createPatience(); run(() => 80, { from, time: 1 }); from.asked(); assert.equal(run(() => 80, { from }), 0, 'knows the key'); assert.equal(run(() => 80, { from, key: 'b' }), 1);
});
test('Every room is reached door by door, and back', () => {
  for (const to of ['guest-room', 'boss-sanctum', 'iron-store', 'black-iron-smithy']) for (const [a, b] of [[null, to], [to, null], ['guest-room', to]]) {
    let at = a; for (let i = 0; i < 9 && at !== b; i++) { const next = nextRoom(at, b); assert.notEqual(next, undefined, `${at} to ${b}`); at = next; } assert.equal(at, b);
  }
  assert.equal(nextRoom('guest-room', 'guest-room'), undefined);
});
test('The arrow stays inside its frame, also for what lies behind', () => {
  const box = { left: 60, right: 900, top: 100, bottom: 400 };
  for (let x = -3; x <= 3; x += 0.37) for (let y = -3; y <= 3; y += 0.41) for (const behind of [false, true]) { const at = onScreen({ x, y, behind }, 960, 540, box); assert.ok(at.x > 59.99 && at.x < 900.01 && at.y > 99.99 && at.y < 400.01 && Number.isFinite(at.turn), JSON.stringify([x, y, behind, at])); if (behind) assert.ok(at.edge); }
  assert.equal(onScreen({ x: 0, y: 0.1, behind: false }, 960, 540, box).edge, false);
});
test('A way over the real walking map: every step can be walked, quickly found, and a goal out of reach does not hang', () => {
  const file = readFileSync(new URL(`${D}walk-ground.bin`, import.meta.url)); const raw = file[0] === 0x1f ? gunzipSync(file) : file;
  const ground = createGround(unpackGround(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)));
  for (const [from, to] of [[[0, 41, 0.1], [30.7, 22, 0]], [[0, 41, 0.1], [2.6, 7.6, -1.4]], [[0, 4, -1.4], [-92.3, -51.9, 0]]]) {
    const a = ground.near(...from, 3); const b = ground.near(...to, 3); assert.ok(a && b, `no ground at ${from} or ${to}`); const t = performance.now(); const way = findPath(ground, a, b, { reach: 1.6 }); const took = performance.now() - t; const end = way.at(-1);
    assert.ok(Math.hypot(end.x - b.x, end.z - b.z) < 2, `${from} to ${to} ends at ${end.x}, ${end.z}`); assert.ok(took < 900, `${took} ms`);
    for (let i = 1; i < way.length; i++) assert.ok(Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z) < 0.6 && Math.abs(way[i].y - way[i - 1].y) <= 0.45, 'a jump in the way');
    const { points } = smoothPath(way); assert.ok(points.length > 2);
  }
  const a = ground.near(0, 41, 0.1, 3); assert.ok(findPath(ground, a, { x: 5000, y: 0, z: 5000 }) !== undefined);
});
test('The last eight: seven people and the player, each once; the winners go on', () => {
  for (const [round, champion] of [['semi', false], ['final', false], ['final', true]]) {
    const { quarter, semi, final } = bracket(round, champion); const all = quarter.flatMap(({ a, b }) => [a, b]); assert.deepEqual([...all].sort(), [...Object.keys(ENTRANTS), 'me'].sort());
    semi.flatMap(({ a, b }) => [a, b]).forEach((id, i) => assert.equal(id, quarter[i].won)); if (round === 'final') [final[0].a, final[0].b].forEach((id, i) => assert.equal(id, semi[i].won));
    const mine = (round === 'semi' ? semi : final)[0]; assert.deepEqual([mine.a, mine.b], ['me', ROUNDS[round].foe]); assert.ok(OPPONENTS[ROUNDS[round].foe]); assert.equal(final[0].won, champion ? 'me' : null);
  }
  assert.equal(nameOf('me', '  '), '你'); assert.equal(nameOf(null), '？');
});
// Simple simulated players, not people: this says that the semi-final asks for the parry and forgives mistakes, not that it is balanced.
test('Semi-final: who parries half of it mostly wins, who never parries does not; no sweep, no sand', () => {
  const DT = 1 / 60; const dice = (s) => { let a = s; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; };
  const wins = (right) => { let won = 0; for (let n = 0; n < 40; n++) {
    const duel = createDuel(dice(n * 977 + 5), OPPONENTS.shi); const luck = dice(n * 977 + 8); let knows = true; let last = null; const p = { x: 0, z: 3.4 };
    for (let i = 0; i < 310 / DT && !duel.result; i++) {
      const { foe } = duel; if (foe.mode === 'windup' && last !== 'windup') knows = luck() < right; last = foe.mode; assert.notEqual(foe.attack, 'sweep'); assert.equal(duel.sandReady, false);
      const far = Math.hypot(foe.x - p.x, foe.z - p.z); if (far > 1.7) { p.x += (foe.x - p.x) * 4 * DT / far; p.z += (foe.z - p.z) * 4 * DT / far; }
      if (knows && ((foe.mode === 'windup' && foe.left < 0.12) || foe.mode === 'lunge' || (foe.mode === 'cut' && !foe.struck))) duel.parry(); else if (['stagger', 'recover', 'winded', 'blind'].includes(foe.mode)) duel.strike();
      for (const e of duel.tick(DT, p)) if (e.push) { p.x += e.push[0]; p.z += e.push[1]; }
    }
    if (duel.result?.win) won++;
  } return won; };
  const [half, never] = [wins(0.5), wins(0)]; console.log(`      ${half} and ${never} of 40`); assert.ok(half >= 26 && never <= 4, `${half} and ${never}`);
});
test('The film of the trophy: five shots, words that fit the way of winning, and nothing lasts too long', () => {
  for (const outcome of ['honorable', 'tactical', 'dirty']) {
    const shots = awardShots(outcome, '$& <b>'); const long = shots.reduce((sum, { time }) => sum + time, 0); assert.deepEqual(shots.map(({ id }) => id), ['name', 'cup', 'host', 'gate', 'raise']); assert.ok(long > 14 && long < 24, `${long} s`); assert.ok(shots[0].text.includes('$& <b>'));
    for (const { id, text } of shots) assert.ok(id === 'raise' ? text === '' : text.length > 5); const seen = new Set(); for (let t = 0; t < long; t += 0.05) { const now = awardAt(shots, t); seen.add(now.shot.id); assert.ok(now.k >= 0 && now.k <= 1 && now.dark >= 0 && now.dark <= 1); } assert.equal(seen.size, 5); assert.equal(awardAt(shots, long + 0.01), null);
    assert.equal(handedOver(shots[1].time), 1, 'the cup must have changed hands before the next shot'); assert.equal(lifted(shots[4].time), 1);
  }
  assert.ok(Math.hypot(PLACES.me.x - PLACES.lu.x, PLACES.me.z - PLACES.lu.z) > 0.9);
});
