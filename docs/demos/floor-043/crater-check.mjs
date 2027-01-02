// 塔頂天坑的地形檢查：柱陣、升降守恆、柱林、金脈、冰崖、站得住的地方。無需瀏覽器。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as plan from './crater-plan.js';
import { cordon, heart, heaps, mounts, party, slots, throne as seats } from './crown-plan.js';
import { createDuel } from './duel.js';
import { wilds } from './duel-plan.js';
import { TOP, doorstep, inHall, inward, spireAt, threshold, tread } from './spire-plan.js';

const { hypot, abs, max, sin, cos, atan2, PI } = Math;
const { COUNT, WALK, FIELD, EDGE, RIM, arm, balance, bedrock, plinth, columnAt, crater, field, groves, heightAt, lode, cliff, pace, redress, restore, shift, storm, trunk } = plan;
const rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url)));
const dice = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const DT = 1 / 60;
const far = (o) => hypot(...inward(o));

// ---- 柱陣 ----
assert(COUNT > 3000 && COUNT < 4000 && WALK < FIELD && FIELD < RIM && RIM < EDGE);
const white = field.white.reduce((a, b) => a + b, 0);
assert(white > COUNT * 0.42 && white < COUNT * 0.58, '黑白不均衡 ' + white / COUNT);
// 每一根都找得回自己，隨便一點也找得到最近的那一根。
for (let k = 0; k < COUNT; k += 7) assert.equal(columnAt(field.u[k] + 0.2, field.v[k] - 0.2), k);
// 黑白繞廳心半圈互換：多數柱子的正對面是另一色。
{
  let swap = 0,
    all = 0;
  for (let u = -30; u <= 30; u += 3) for (let v = -30; v <= 30; v += 3) if (hypot(u, v) > 6 && hypot(u, v) < 34) (all++, (swap += arm(u, v) > 0 !== arm(-u, -v) > 0));
  assert(swap / all > 0.8, '黑白沒有互相呼應');
}
for (const g of groves) assert(field.grove.filter((n) => n === groves.indexOf(g)).length > 25, g.id + ' 太稀');
// 走得到的地方沒有陡坎。
for (let a = 0; a < 2 * PI; a += 0.03) for (let r = 0; r < WALK - 0.3; r += 0.25) assert(abs(bedrock(sin(a) * (r + 0.25), cos(a) * (r + 0.25)) - bedrock(sin(a) * r, cos(a) * r)) < 0.1);

// ---- 站位 ----
for (const o of [...slots, ...mounts, ...heaps, heart]) assert(far(o) < 15 && abs(o.y - TOP) < 0.6);
for (const o of cordon) {
  assert(far(o) > WALK && far(o) < 46 && o.y > TOP);
  const [u, v] = inward(o);
  assert(abs(atan2(u, -v)) > cliff.wide + 0.1, '團員站進冰崖');
  assert(abs(atan2(u, -v) - lode.turn) > lode.half, '團員站在金脈上');
}
for (const p of [threshold, ...party.map((o) => o.home), ...seats]) {
  const o = tread(p, 1);
  assert(o && o.far < 0.05, '站不住 ' + inward(p));
}
assert(inHall(threshold) && !inHall(doorstep));

// ---- 高度守恆 ----
const volume = (list) => list.reduce((s, [k, y]) => s + abs(y - field.goal[k]), 0);
{
  const p = balance(12, -8, 5);
  assert(p.down.every(([k]) => !field.white[k]) && p.up.every(([k]) => field.white[k]));
  assert(abs(volume(p.down) - volume(p.up)) < 0.5, '體積不守恆');
  // 隆起的在正對面。
  const mid = (list, s) => list.reduce((n, [k]) => n + field[s][k], 0) / list.length;
  assert(mid(p.up, 'u') * mid(p.down, 'u') + mid(p.up, 'v') * mid(p.down, 'v') < 0);
  for (let n = 0; n < 9; n++) {
    const q = balance(12, -8, 5);
    if (!q) break;
    for (const [k, y] of [...q.down, ...q.up]) field.goal[k] = y;
  }
  assert(Math.min(...field.goal) >= -shift.sink - 1e-6 && Math.max(...field.goal) <= shift.rise + 1e-6);
  field.lift.set(field.goal);
  crater.moved = true;
  // 升降到底以後，每一步仍然跨得過去。
  let worst = 0;
  for (let a = 0; a < 2 * PI; a += 0.05) for (let r = 0; r < WALK - 1; r += 0.2) worst = max(worst, abs(heightAt(sin(a) * (r + 0.2), cos(a) * (r + 0.2)) - heightAt(sin(a) * r, cos(a) * r)));
  assert(worst < 0.34, '坎太陡 ' + worst);
  // 五個插座的地不動。
  for (const o of slots) assert(abs(TOP + heightAt(...inward(o)) - o.y) < 0.35, o.id);
  // 砸在隆起的白晶上會退回去。
  const best = field.goal.indexOf(Math.max(...field.goal)),
    back = redress(field.u[best], field.v[best], 5);
  assert(back && back.down.every(([k]) => field.white[k]) && back.up.every(([k]) => !field.white[k]));
  assert(abs(volume(back.down) - volume(back.up)) < 0.5);
  restore();
  assert.equal(heightAt(12, -8), bedrock(12, -8));
}

// ---- 打起來 ----
function hall(seed = 9) {
  const duel = createDuel({ level: 62, rules, camp: wilds, roll: dice(seed), safe: () => false }),
    p = { ...threshold },
    log = [];
  duel.raid.enter();
  const h = {
    duel, p, log, raid: duel.raid, pit: duel.raid.crater,
    // 走過去以後要過一格，規則那邊才知道人在哪裡。
    to(u, v) {
      Object.assign(p, spireAt(u, v, TOP + heightAt(u, v)));
      h.run(DT);
    },
    run(sec, sturdy = true) {
      for (let t = 0; t < sec; t += DT) {
        if (sturdy) duel.hero.hp = duel.hero.max;
        log.push(...duel.step(DT, p, { moving: false, facing: null }).events);
      }
    },
    has: (type) => log.find((e) => e.type === type),
  };
  h.run(6);
  h.q = duel.raid.lord();
  // 讓牠站著不動。
  h.still = (u, v) => Object.assign(h.q, spireAt(u, v, TOP + heightAt(u, v)), { state: 'stagger', hold: 99, t: 0, move: null, up: false });
  return h;
}
{
  const h = hall(),
    circle = (u, v, r) => ({ ...spireAt(u, v), facing: 0, radius: r, halfAngle: PI });
  assert.equal(h.q.id, 'gorgon');
  assert(abs(h.q.y - TOP) < 1);
  h.to(0, 38);
  h.still(12, -4);
  // 重擊：先預警，黑岩再沉。
  h.pit.impact(h.q, circle(12, -8, 4.2), { stamp: true, crush: true });
  h.run(1);
  assert(h.has('stir') && !h.has('terrace') && !field.lift.some((y) => y));
  h.run(3);
  assert(h.has('terrace') && Math.min(...field.lift) < -0.4 && Math.max(...field.lift) > 0.2);

  // 站在隆起的白晶上，貼地的震波碰不到。
  field.lift.fill(0);
  for (let k = 0; k < COUNT; k++) if (hypot(field.u[k] + 14, field.v[k] - 10) < 4) field.lift[k] = 1.2;
  h.to(-14, 10);
  assert(h.pit.clears(h.q, 'wave') && h.pit.clears(h.q, 'blow'));
  h.to(10, 20);
  assert(!h.pit.clears(h.q, 'wave'));

  // 柱林：劍技砍得斷，普通一劍砍不斷，斷口往前倒，壓得到頭目。
  const g = groves[0],
    near = [g.u - g.r - 0.6, g.v];
  h.to(...near);
  h.still(g.u + 1, g.v);
  const way = atan2(spireAt(g.u, g.v).x - h.p.x, spireAt(g.u, g.v).z - h.p.z),
    before = field.stand.filter((y) => y > 0).length;
  assert(!h.pit.slash(way, 2.6, 1, false).cut);
  assert(h.pit.slash(way, 2.6, 1, true).cut > 0);
  h.run(0.2);
  assert.equal(field.stand.filter((y) => y > 0).length, before, '裂口要先撐一下');
  h.run(0.4);
  assert(field.stand.filter((y) => y > 0).length < before && Math.max(...field.stub) > 0.55 && Math.max(...field.stub) < 1.15);
  h.pit.impact(h.q, circle(g.u, g.v, 5), { crush: true });
  h.run(pace.crack + 0.1);
  assert(h.log.filter((e) => e.type === 'slide').at(-1).list.length <= 20);

  // 劍塚：砸得到才碎。
  assert(crater.cairn);
  h.pit.impact(h.q, circle(0, 3, 3), { crush: true });
  assert(!crater.cairn);

  // 金脈：耐久過半就引雷，熔八秒，留下三塊金渣，撿一塊。
  const s = lode.spires[0];
  h.to(s.u * 0.93, s.v * 0.93);
  h.still(s.u * 0.85, s.v * 0.85);
  const aim = atan2(spireAt(s.u, s.v).x - h.p.x, spireAt(s.u, s.v).z - h.p.z);
  for (let k = 0; k < 3 && h.pit.metal.state === 'still'; k++) assert(h.pit.slash(aim, 2.6, 1, true).organ);
  assert.equal(h.pit.metal.state, 'omen');
  const hp = h.q.hp;
  h.run(pace.omen + 0.1, false);
  assert(h.has('thunder') && h.duel.hero.hp < h.duel.hero.max && h.q.hp < hp, '雷沒有劈到');
  assert.equal(h.pit.metal.state, 'molten');
  h.still(-10, 20);
  h.run(pace.molten + 0.1);
  assert.equal(h.pit.metal.state, 'still');
  h.raid.stage = 'fight';
  assert.equal(h.pit.tasks().length, 3);
  h.raid.finish(h.pit.tasks()[0]);
  assert(h.duel.hero.gilt > storm.last - 1 && !h.pit.tasks().length);

  // 王座台擋著大門：人走不進去，衝撞的頭目也推不開。打贏以後沉下去，門前才走得通。
  const front = () => plan.clear(0, -41.6, 0.34);
  assert(abs(front().u) >= plinth.r);
  h.still(0, -40);
  h.q.state = 'attack';
  h.pit.keep(h.q);
  assert(abs(inward(h.q)[0]) >= plinth.r - 1e-6 || inward(h.q)[1] >= plinth.v + plinth.r - 1e-6);
  h.still(20, 20);
  h.pit.unbar();
  h.run(plinth.sink - 0.3);
  assert(crater.bar > 0);
  h.run(0.5);
  assert(crater.bar === 0 && abs(front().v + 41.6) < 1e-6, '打贏以後走不到門前');
  crater.bar = Infinity;

  // 冰崖：打穿以後先淹、再結冰，樹幹架成橋。
  h.to(12, -WALK + 1.4);
  h.still(20, 20);
  const north = atan2(spireAt(13, -46).x - h.p.x, spireAt(13, -46).z - h.p.z);
  for (let k = 0; k < 8 && h.pit.wood.wear > 0; k++) h.pit.slash(north, 2.6, 1, true);
  assert.equal(h.pit.wood.state, 'fall');
  h.run(1);
  assert(h.has('cracked') && h.has('timber') && !crater.trunk);
  h.run(pace.flood);
  assert(crater.trunk && field.wet.some((k) => k === 2) && !field.wet.some((k) => k === 1));
  const { basin } = plan;
  h.to(basin.u + 3, basin.v - 3);
  assert(plan.wading(basin.u + 3, basin.v - 3));
  h.run(0.2);
  assert(h.duel.ill.has('waterlogged'), '踩進水裡沒有濕身');
  h.run(pace.freeze + 2.6);
  assert.equal(h.pit.wood.state, 'ice');
  assert(abs(heightAt(basin.u + 3, basin.v - 3) - plan.ICE) < 0.05, '冰面不平 ' + heightAt(basin.u + 3, basin.v - 3));
  // 樹幹：從兩頭走得上去，從旁邊會被擋住。
  let y = trunk[0][2];
  for (let n = 0; n <= 60; n++) {
    const i = Math.min(trunk.length - 2, Math.floor((n / 60) * (trunk.length - 1))),
      t = (n / 60) * (trunk.length - 1) - i,
      u = trunk[i][0] + (trunk[i + 1][0] - trunk[i][0]) * t,
      v = trunk[i][1] + (trunk[i + 1][1] - trunk[i][1]) * t,
      o = tread({ ...spireAt(u, v), y: TOP + y }, 0.3);
    assert(o && o.far < 0.05, '樹幹斷在 ' + n);
    y = o.y - TOP;
  }
  assert(tread({ ...spireAt(-9.5, -23.4), y: TOP + plan.ICE }, 1.4).far > 0.4, '從側面穿過樹幹');
  // 頭目踩破冰面，陷下去。
  h.still(basin.u + 3, basin.v - 3);
  h.pit.impact(h.q, circle(basin.u + 3, basin.v - 3, 3), { crush: true });
  assert.equal(plan.field.wet[columnAt(basin.u + 3, basin.v - 3)], 2);
  h.run(0.1);
  assert(h.has('icebreak') && h.q.state === 'stagger');

  // 倒下重來，整座坑復原。
  h.raid.reset();
  assert(crater.cairn && !crater.trunk && !field.lift.some((v) => v) && !field.wet.some((v) => v) && h.pit.wood.state === 'whole');
}
console.log(`PASS ${COUNT} 根柱子、升降守恆、四片柱林、劍塚、王座台、金脈引雷、冰崖灌水與樹橋、破冰、重來`);
