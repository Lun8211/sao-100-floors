// 小劇場的檢查：每一場都有走位、站得住、彼此不疊、句句演得到，演完人和動物都還回去。無需瀏覽器。
import assert from 'node:assert/strict';
import { blankLife, lifeSolids } from './life-plan.js';
import { vignettes } from './life-words.js';
import { blankPlot } from './plot-plan.js';
import { away, hold, placeOf, range, speaker, stages, voices, world } from './scene-plan.js';
import { createStage } from './scene-run.js';
import { people, spots } from './story.js';
import { createGround, townSolids } from './walk.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  ground = createGround({ footing: () => 0, solids: [...townSolids(), ...lifeSolids()] }),
  ALL = ['wood', 'fire', 'metal', 'water', 'earth'];
assert.deepEqual(Object.keys(stages).sort(), vignettes.map((v) => v.id).sort());
for (const id of Object.values(voices)) assert(spots.has(id), id);
const states = [];
for (const lit of [[], ['fire'], ['fire', 'wood'], ALL]) for (const choice of ['', 'exposed', 'blackmail', 'redeemed']) for (const truth of ['', 'revealed', 'mercy_concealed']) for (const cleared of [false, true]) for (const rod of [false, true])
  states.push({ lit, cleared, side: { ...blankPlot(), choice, truth, rod, prosper: false } });
let lines = 0,
  moves = 0;
for (const v of vignettes) {
  const plan = stages[v.id],
    spot = placeOf(v),
    playable = states.filter((c) => v.when(c));
  assert(playable.length, v.id);
  if (plan.place) assert(ground.free(spot.x, spot.z, 0.4), v.id + ' 舞台被擋住');
  for (const c of playable) {
    const all = v.lines(c);
    assert(plan.beats.length >= all.length - 1, `${v.id} 走位比台詞少`);
    assert(all.every((l) => hold(l, false) > 2 && hold(l, true) < 16), v.id);
    // 每一位都站得住，而且不疊在一起。
    const spotsNow = Object.entries(plan.cast(c)).map(([id, [s, f]]) => {
      assert(spots.has(id), id);
      const want = world(spot, s, f),
        p = ground.settle(want, 3);
      assert(p && gap(p, want) < 1.1, `${v.id} ${id} 沒有地方站`);
      return p;
    });
    spotsNow.push(spot);
    spotsNow.forEach((p, i) => spotsNow.slice(i + 1).forEach((q) => assert(gap(p, q) > 0.8, v.id + ' 站得太擠')));
    // 說話的人在場。
    let who = null;
    for (const l of all) if ((who = speaker(l, who))) assert(who === v.at || who in plan.cast(c), `${v.id} ${who} 不在場`);
    lines += all.length;
  }
  const names = [...Object.keys(plan.beasts ?? {}), ...Object.keys(plan.props ?? {}), ...Object.keys(plan.cast({ side: { choice: 'exposed' } })), v.at, 'bell', 'sound'];
  for (const beat of plan.beats) for (const [t, id, verb, ...args] of beat) {
    assert(t >= 0 && t < 5 && names.includes(id), `${v.id} ${id}`);
    if (verb === 'look' && typeof args[0] === 'string') assert(names.includes(args[0]), `${v.id} 看著 ${args[0]}`);
    if (['walk', 'go', 'hop', 'fly', 'roll'].includes(verb)) assert(Math.hypot(args[0], args[1]) < 13, v.id);
    moves++;
  }
}

// ---- 真的演一遍 ----
const folkAt = () => {
  const list = new Map(people.map((p) => [p.id, { x: p.x, y: p.y, z: p.z, home: { x: p.x, z: p.z }, out: false, voice: false }]));
  return {
    list,
    spot: (id) => list.get(id),
    loan: (id, p) => Object.assign(list.get(id), { x: p.x, z: p.z, y: undefined, out: true }),
    restore: (id) => Object.assign(list.get(id), { ...list.get(id).home, out: false }),
    set: () => true,
    voice: (id, on) => (list.get(id).voice = on),
    gaze: (id, to) => assert(to === null || (Number.isFinite(to.x) && Number.isFinite(to.z)), id),
    stroll: (id, p) => (assert(ground.free(p.x, p.z, 0.3), id), Object.assign(list.get(id), { x: p.x, z: p.z })),
  };
};
for (const v of vignettes) {
  const base = states.find((c) => v.when(c)),
    c = { ...base, hour: v.hour, noon: v.noon ?? false, life: { ...blankLife(), vignettes_seen: vignettes.filter((o) => o !== v).map((o) => o.id) } },
    folk = folkAt(),
    herd = [],
    said = [],
    done = [];
  let eye = { x: 0, z: 0 },
    dropped = 0,
    built = 0;
  const spot = placeOf(v),
    zoo = { ground: () => 0, borrow: (kind, p) => (herd.push({ kind, ...p, cue: { state: p.state } }), herd.at(-1)), give: (o) => (o.cue = null) },
    stage = createStage({
      view: () => c, folk: () => folk, zoo: () => zoo, ground, seen: () => false, eye: () => eye, aim: () => null,
      props: () => (built++, { show() {}, roll() {}, toss() {}, move() {}, advance() {}, reset() {} }), drop: () => dropped++,
      line: (name, text) => text && said.push(text), done: (id) => (done.push(id), c.life.vignettes_seen.push(id)),
      busy: () => false, blink: (fn) => fn(), bell() {}, ring() {}, english: () => false,
    });
  const run = (s) => {
    for (let k = 0; k < s * 20; k++) stage.update(0.05);
  };
  // 遠處不就位，走近九十五公尺就位，走到旁邊才開演。
  eye = { x: spot.x + 200, z: spot.z };
  run(2);
  assert.equal(stage.id, null);
  eye = { x: spot.x + 40, z: spot.z };
  run(2);
  assert.equal(stage.id, v.id);
  assert(!stage.playing);
  assert.equal(herd.length, Object.keys(stages[v.id].beasts ?? {}).length);
  eye = { x: spot.x + 3, z: spot.z + 2 };
  run(1);
  assert(stage.playing, v.id);
  // 中途走掉就停，回來重演。
  eye = { x: spot.x + 30, z: spot.z };
  run(1);
  assert(!stage.playing && !done.length);
  said.length = 0;
  eye = { x: spot.x + 3, z: spot.z + 2 };
  run(70);
  assert.deepEqual([done, said.length], [[v.id], v.lines(c).length], v.id);
  assert([...folk.list.values()].every((o) => !o.voice));
  eye = { x: spot.x + 160, z: spot.z };
  run(1);
  assert([...folk.list.values()].every((o) => !o.out) && herd.every((o) => !o.cue) && dropped === built, v.id + ' 沒有還原');
}
// 站在任何一場的位置，別處的舞台都已經讓位。
for (const a of vignettes)
  for (const b of vignettes) {
    const d = away(placeOf(a), placeOf(b));
    assert(d < range.begin || d > range.dismiss, `${a.id} 和 ${b.id} 隔 ${d.toFixed(0)} 公尺，會互相擋住`);
  }
console.log(`PASS scenes: ${vignettes.length} plays, ${moves} cues, ${lines} lines staged, all returned (range ${range.begin} m)`);
