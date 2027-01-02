// 孤塔的走道、機關、路石和進度的檢查。無需瀏覽器。
import assert from 'node:assert/strict';
import * as plan from './spire-plan.js';
import { bells } from './carillon.js';
import { createMelody, rack } from './chimes.js';
import { phrase } from './market-tune.js';
import { createStones } from './stones.js';
import { sites } from './story.js';

const { hypot, abs } = Math;
const { inward, state, storey, tread, wayTo } = plan;
// 伸手搆不搆得到：沒標高度的東西就在地面上，山上也搆得到。塔裡上下兩層隔開。
{
  const hill = { x: 900, y: 57, z: -900 },
    inside = { ...plan.spireAt(3, 3, 60) };
  assert.equal(plan.apart({ x: 902, z: -900 }, hill), 2, '海拔高的地方按不到東西');
  assert.equal(plan.apart({ x: 902, y: 57.4, z: -900 }, hill), 2);
  assert(plan.indoors(inside) && plan.apart({ x: inside.x, z: inside.z }, inside) === Infinity, '隔著樓層也按得到');
  assert.equal(plan.apart({ x: inside.x, y: 30, z: inside.z }, inside), Infinity);
}
// 照著指路的箭頭一步一步走。
function hike(at, goal, far = 3) {
  const seen = [];
  for (let n = 0; n < 30000; n++) {
    const g = wayTo(at, goal),
      d = hypot(g.x - at.x, g.z - at.z),
      here = storey(at);
    if (seen.at(-1) !== here) seen.push(here);
    if (abs((goal.y ?? 0) - at.y) < 2.5 && hypot(goal.x - at.x, goal.z - at.z) < far) return { at, seen };
    const o = tread({ x: at.x + ((g.x - at.x) / d) * 0.2, y: at.y, z: at.z + ((g.z - at.z) / d) * 0.2 }, 1.4);
    assert(o, '腳下沒有地方 ' + inward(at) + ' ' + at.y);
    const p = plan.spireAt(o.u, o.v, o.y);
    if (hypot(p.x - at.x, p.z - at.z) < 1e-3) return { at, seen, stuck: here };
    at = p;
  }
  return { at, seen, stuck: 'lost' };
}
const { foot, camp, gateway, waystone, bridges } = plan;
state.open = true;
// 鐵閘沒升以前，上到第三座橋為止。
state.gate = false;
assert.equal(hike({ ...foot, y: 0 }, gateway).stuck, 'bridge3');
state.gate = true;
const up = hike({ ...foot, y: 0 }, gateway);
assert(!up.stuck, '走不到圓廳門前，停在 ' + up.stuck);
for (const b of bridges) assert(up.seen.includes(b.id), '沒有經過 ' + b.id);
assert.deepEqual(bridges.map((b) => plan.passed(b.y)), [0, 1, 2]);
assert.equal(plan.passed(up.at.y), 3);
const rest = hike({ ...foot, y: 0 }, camp.stone, 2);
assert(!rest.stuck && plan.inCamp(rest.at), '走不到營地的路石');
const down = hike(up.at, waystone);
assert(!down.stuck, '下不來，停在 ' + down.stuck);
// 倒下以後、傳送和進出圓廳落腳的地方都站得住。
for (const p of [camp.spot, plan.threshold, plan.doorstep, foot, ...plan.stops.slice(1).map((o) => o.spot)]) {
  const o = tread({ x: p.x, y: p.y ?? 0, z: p.z }, 0.3);
  assert(o && o.far < 0.05, '站不住 ' + inward(p));
}
// 路石：走到過的才去得了，營地要親手點亮，圓廳和戰鬥中用不了，黑幕過後人站在對的地方。
{
  const kept = { entered: false, camp: false };
  let at = { x: 0, y: 0, z: 4 },
    why = '';
  const travel = createStones({ at: () => at, keep: () => kept, busy: () => why, move: (p) => (at = { x: p.x, y: p.y ?? 0, z: p.z }), search: '' });
  const ways = (id) => travel.script(id).start.choices.flatMap((c) => c.do ?? []);
  const ride = async (id) => {
    const no = travel.request(id);
    for (let k = 0; k < 200 && travel.moving; k++) (travel.step(0.05), await null, await null, await null);
    assert(!travel.moving, '傳送停不下來');
    return no;
  };
  assert(plan.stops.every((o) => sites.has(o.id)), '路石少了提示');
  assert.deepEqual(ways('plaza'), []);
  assert((await ride('camp'))?.every(Boolean));
  kept.entered = true;
  assert.deepEqual(ways('plaza'), ['warp:base']);
  kept.camp = true;
  assert.deepEqual(ways('camp').sort(), ['warp:base', 'warp:plaza']);
  why = 'combat';
  assert.match((await ride('camp'))[1], /enemies/);
  why = '';
  assert(!(await ride('camp')) && plan.inCamp(at) && abs(at.y - 175) < 0.01, '沒有傳到營地');
  assert(!(await ride('base')) && at.y < 1 && plan.indoors(at));
  assert(!(await ride('plaza')) && hypot(at.x, at.z) < 12);
}
// 五管銅鐘：順序固定，敲錯就從頭來，笛子在打贏以前只吹四聲。
{
  const order = bells.map((o) => o.id);
  assert.deepEqual(order, ['metal', 'water', 'wood', 'fire', 'earth']);
  assert.notDeepEqual(rack, order, '照架子由左往右敲就解開了');
  assert.deepEqual([...rack].sort(), [...order].sort());
  for (let n = 0; n < 3; n++) {
    const game = createMelody();
    assert(!game.input('metal').solved && !game.input('fire').correct && game.state.step === 0);
    for (const id of order) assert(game.input(id).correct, id);
    assert.equal(game.state.status, 'solved');
  }
  assert.deepEqual([phrase(false).length, phrase(true).length], [4, 5]);
}
console.log(JSON.stringify({ up: up.seen.join(' ') }));
