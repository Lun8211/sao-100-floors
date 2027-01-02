// 室內的檢查：門開在街上、每件東西走得到也看得到、窗朝塔、每個記號都有話說。無需瀏覽器。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOFT, doors, here, homes, keepers, landing, local, nudge, openRooms, overlook, rooms, settleHome, stroll, within } from './rooms-plan.js';
import { missing, roomExtras, roomScript } from './rooms-words.js';
import { untouched } from './side-plan.js';
import { createGround, townSolids, zoneOf } from './walk.js';

const { hypot } = Math,
  ground = createGround({ footing: () => 0, solids: townSolids() });
for (const r of doors) {
  assert(ground.free(r.door.x, r.door.z), r.id + ' 的門口站不下人');
  assert(['city', 'paving'].includes(zoneOf(r.door) ?? 'city'), r.id + ' 不在城裡');
}
for (const o of homes) assert(ground.free(o.door.x, o.door.z), o.id + ' 的門口站不下人');
for (const [i, a] of doors.entries()) for (const b of doors.slice(i + 1)) assert(hypot(a.door.x - b.door.x, a.door.z - b.door.z) > 3, `${a.id} 和 ${b.id} 的門疊在一起`);
const S = 0.15;
let marks = 0;
function survey(r) {
  const seen = new Set(),
    start = nudge(r, r.exit[0], r.exit[1] - 1.1),
    line = [start],
    ok = (u, v) => {
      const n = nudge(r, u, v);
      return n && hypot(n[0] - u, n[1] - v) < 0.05;
    };
  assert(start, r.id + ' 進門就卡住');
  while (line.length) {
    const [u, v] = line.pop();
    for (const [a, b] of [[S, 0], [-S, 0], [0, S], [0, -S]]) {
      const x = u + a,
        y = v + b,
        key = Math.round(x / S) + ',' + Math.round(y / S);
      if (seen.has(key) || !ok(x, y)) continue;
      seen.add(key);
      line.push([x, y]);
    }
  }
  const spots = [...seen].map((s) => s.split(',').map((n) => n * S));
  for (const m of [...r.marks, { id: r.id + '-exit', u: r.exit[0], v: r.exit[1] - 0.3 }]) {
    assert(spots.some(([u, v]) => hypot(u - m.u, v - m.v) < 1), m.id + ' 走不到');
    marks++;
  }
  // 一直往外走也穿不出牆。
  here.room = r;
  const at = { ...landing(r), y: LOFT };
  assert.equal(within(at), r);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let p = { ...at };
    for (let n = 0; n < 400; n++) p = { ...p, ...stroll(r, p, dx * 0.1, dz * 0.1) };
    const [u, v] = local(r, p);
    assert(Math.abs(u) < r.w / 2 && Math.abs(v) < r.d / 2, r.id + ' 走出牆外');
  }
  here.room = null;
}
for (const r of Object.values(rooms)) survey(r);
for (const o of homes) (settleHome(o.id), survey(rooms.cabin));
assert.equal(within({ x: 0, y: 0, z: 0 }), null);
// 朝街敞開的店：不必推門，從街心一路走進去，每件東西和掌櫃都到得了，也穿不出牆。
assert.deepEqual(openRooms.map((r) => r.id), ['forge', 'herb']);
for (const r of openRooms) {
  assert(!r.door && r.y < 0.2, r.id + ' 還要推門');
  const walk = (at, to) => {
    // 在店裡用同樣的格子找路，每一步都照街上的碰撞走。
    const key = (u, v) => Math.round(u / 0.3) + ',' + Math.round(v / 0.3),
      from = local(r, at),
      line = [[from[0], from[1], at]],
      seen = new Set([key(...from)]);
    let best = Infinity;
    while (line.length) {
      const [u, v, p] = line.shift();
      best = Math.min(best, hypot(u - to.u, v - to.v));
      for (const [a, b] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
        if (Math.abs(u + a) > 9 || v + b > 16 || seen.has(key(u + a, v + b))) continue;
        const goal = r.at(u + a, v + b),
          q = ground.move(p, goal.x - p.x, goal.z - p.z);
        if (hypot(q.x - goal.x, q.z - goal.z) > 0.05) continue;
        seen.add(key(u + a, v + b));
        line.push([u + a, v + b, q]);
      }
    }
    return { best, seen };
  };
  const street = r.at(0, 14),
    at = { x: street.x, y: ground.heightAt(street), z: street.z },
    keeper = keepers[{ forge: 'marla', herb: 'luna' }[r.id]];
  assert(ground.free(at.x, at.z), r.id + ' 門前的街心站不下人');
  for (const m of r.marks) assert(walk(at, m).best < 1, m.id + ' 從街上走不到');
  const { best, seen } = walk(at, keeper);
  assert(best < 2.2, r.id + ' 的掌櫃搭不上話');
  for (const s of seen) {
    const [u, v] = s.split(',').map((n) => n * 0.3);
    assert(v > r.d / 2 - 0.4 || (Math.abs(u) < r.w / 2 && v > -r.d / 2), r.id + ' 走出牆外');
  }
}
// 望塔客房的窗正對孤塔。
{
  const { eye, target } = overlook,
    r = rooms.loft,
    [u0, v0] = local(r, eye),
    d = hypot(target.x - eye.x, target.z - eye.z),
    [u1, v1] = local(r, { x: eye.x + (target.x - eye.x) / d, z: eye.z + (target.z - eye.z) / d });
  assert(v1 - v0 < -0.98 && Math.abs(u1 - u0) < 0.15, '窗沒有朝塔');
}
// 每個記號在每種進度下都說得出話，兩種語言都有。
assert.deepEqual(missing(), []);
const pair = (t, where) => assert(t.length === 2 && t.every((s) => typeof s === 'string' && s.trim()) && !/魔法|附魔|magic/i.test(t.join()), where + ' ' + t);
const view = (lit, side, more) => ({ stage: 'dawned', lit, side: { ...untouched(), ...side }, step: () => 'new', kinds: 0, fork: false, open: false, hauling: false, cleared: false, hour: 0, key: false, owned: [], ...more }),
  states = [view([], {}), view(['wood', 'fire', 'metal'], { clues: ['clinic', 'ink'], choice: 'blackmail', depot: ['sheets', 'seal', 'page'] }, { hour: 2 }), view(['metal', 'water', 'wood', 'fire', 'earth'], { choice: 'exposed', truth: 'revealed', handed: true, prosper: true, morning: true }, { cleared: true, key: true, owned: ['rapier'] })];
let lines = 0;
for (const r of Object.values(rooms)) {
  for (const m of r.marks) {
    (pair(m.name, m.id), pair(m.prompt, m.id));
    for (const c of states) {
      const { start } = roomScript(m.id, c);
      for (const l of start.lines) (pair(l, m.id), lines++);
      for (const o of start.choices ?? []) pair(o.text, m.id);
    }
  }
  for (const c of states) roomExtras[r.id]?.key(c);
}
assert.notDeepEqual(roomExtras.chapel.key(states[0]), roomExtras.chapel.key(states[2]));
// 做得到的動作都有人接。
const run = readFileSync(new URL('./side-run.js', import.meta.url), 'utf8');
for (const r of Object.values(rooms)) for (const m of r.marks) for (const c of states) for (const o of roomScript(m.id, c).start.choices ?? []) for (const d of o.do ?? []) if (d.startsWith('room:')) assert(run.includes(`verb === '${d.split(':')[1]}'`), d);
console.log(`PASS ${Object.keys(rooms).length} rooms, ${homes.length} home lots, ${marks} reachable marks, ${lines} lines`);
