// 大門前的六翼和巨劍：羽片不擋路、脫落的劍不砸到人、門抽得開。無需瀏覽器。
import assert from 'node:assert/strict';
import { HUB, arms, draw, drawn, flight, gazeAt, glance, landed, reach, shed, wings } from './seraph-plan.js';
import { WALK, heightAt, lode, plinth } from './crater-plan.js';
import { after, cordon, eggs, shell } from './crown-plan.js';
import { inward } from './spire-plan.js';

const { hypot, abs, atan2, max, min, PI } = Math;
const unit = (v) => v.map((x) => x / hypot(...v));

// ---- 六翼 ----
assert.equal(wings.length, 6);
const quills = wings.flatMap((w) => w.quills.map((q) => ({ w, q })));
assert(quills.length > 560 && quills.length < 640);
let low = 1e9;
for (const { w, q } of quills)
  for (const open of [0, 1]) {
    const d = unit(q.dir),
      tip = reach(w, q.at.map((x, i) => x + d[i] * q.long), open),
      root = reach(w, q.at, open);
    for (let k = 0; k <= 1; k += 0.25) {
      const [u, y, v] = root.map((x, i) => x + (tip[i] - x) * k);
      // 走得到的地方，羽片要在頭頂以上。王座台後面不算。
      if (hypot(u, v) < WALK && hypot(u, v - plinth.v) > plinth.r) ((low = min(low, y - heightAt(u, v))), assert(y - heightAt(u, v) > 2.6, `羽片垂得太低 ${[u, y, v].map((x) => x.toFixed(1))}`));
    }
    assert(tip[1] < 88, '羽尖頂到第 44 層的底盤');
    assert(q.path >= 0 && q.path <= 1);
  }
// 左黑右白，兩邊大致對稱。
assert(wings.every((w) => w.dark === w.at[0] < 0));

// ---- 巨劍 ----
assert.equal(arms.length, 23);
for (const a of arms) {
  const tip = a.at.map((x, i) => x + unit(a.dir)[i] * a.long);
  // 劍尖都藏在王座台裡或插進地面，不會懸空。
  assert(hypot(tip[0], tip[2] - plinth.v) < plinth.r && tip[1] < plinth.top - 1, '劍尖露在外面');
  if (a.layer === 3) {
    assert(tip[1] < 0.2, '門閂沒有插到底');
    assert(tip[1] + draw.high > 13 && a.at[1] + draw.high < 85, '抽上去以後不是擋門就是頂天');
    continue;
  }
  const { u, v, y } = a.rest,
    t = atan2(u, -v);
  assert(hypot(u, v) > WALK + 1.5, '落在走得到的地方');
  assert(abs(t - lode.turn) > lode.half && abs(abs(t) - PI) > 0.25 && abs(u) > 8, '落在金脈或門口');
  assert(cordon.every((o) => hypot(inward(o)[0] - u, inward(o)[1] - v) > 1.1), '砸到圍觀的人');
  // 飛行：起點和終點都接得上，中途不穿過坑底。
  assert.deepEqual(flight(a, 0).at, a.at);
  const end = flight(a, 99);
  assert(hypot(end.at[0] - u, end.at[1] - y, end.at[2] - v) < 1e-9 && end.dir[1] < -0.9);
  let last = a.at;
  for (let s = 0; s < landed(a.order) + 0.1; s += 1 / 60) {
    const p = flight(a, s);
    assert(p.at[1] > 0 && hypot(p.at[0], p.at[2]) < 58, '飛出坑外');
    assert(hypot(...p.at.map((x, i) => x - last[i])) < 2.6, '跳了一格 ' + s);
    last = p.at;
  }
}
for (const layer of [0, 1, 2]) assert.equal(new Set(arms.filter((a) => a.layer === layer).map((a) => a.order)).size, 6);
// 兩把插好的劍不會疊在一起。
const down = arms.filter((a) => a.rest);
for (const a of down) for (const b of down) if (a !== b) assert(hypot(a.rest.u - b.rest.u, a.rest.v - b.rest.v) > 2.4);

// ---- 時間 ----
// 蛋殼合著的時候就落完，打贏以後趕在全場安靜以前收場。
assert(glance.snap + landed(5) < min(...Object.values(eggs)) / 2);
// 抬頭那一段看得到箍斷開和最後一把劍離開，看完還留一半以上的時間給玩家。
assert(glance.from > shell.close && glance.snap > glance.from && glance.to > glance.snap + shed.crack + shed.gap * 5 + 0.8 && glance.back < min(...Object.values(eggs)) / 2);
assert(gazeAt(10) > gazeAt(50) && gazeAt(80) >= 0.13);
assert(drawn(draw.from) === 0 && drawn(draw.to) === 1 && draw.to <= after.flute.at(-1) + 1.2);
assert(max(landed(5), draw.to) < after.door + 6);
assert(shed.gap > 0 && HUB.y === plinth.top);
console.log(`PASS 六翼 ${quills.length} 片劍羽（最低離地 ${low.toFixed(1)} 公尺）、${arms.length} 把劍、三次脫落、大門抽開`);
