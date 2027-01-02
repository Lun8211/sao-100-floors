// 無需 GPU。驗證轉向、切地形精度和靜止機位快取，亦核對五梭城門牌。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as T from '../floor-041/three.module.min.js';
import { terrainBlocks } from './relief.js';
import { terrainVisibility } from './terrain-visibility.js';
import { town, nearbyLots, shops, index, townView } from './town-plan.js';
import { shopLots } from './lots.js';
import { cadence, screenBudget, shareGovernor } from './viewer-performance.js';

// 紫藤的城只留兩百塊門牌，其中五十五塊蓋了房子，其餘是空地。
assert.equal(town.length, 200);
assert.equal(town.filter((q) => !q.ghost).length, 55);
assert.equal(index.size, town.length);
// 以舊版逐棟查詢為基準，負座標、街角與距離臨界點也不得漏選。
const near = nearbyLots();
for (const q of [town[0], ...town.filter((_, i) => i % 41 === 0)]) {
  for (const offset of [0, 52, 112, 152, 168]) {
    const x = q.east + offset, z = q.south, found = [];
    near(x, z, (i, d) => found.push([i, d]));
    const expected = [];
    for (const [i, site] of town.entries()) {
      const d = Math.hypot(site.east - x, site.south - z);
      if (d <= (site.type === 5 ? 168 : site.type !== 4 ? 112 : site.id.startsWith('P') ? 152 : 52))
        expected.push([i, d]);
    }
    assert.deepEqual(found.sort((a, b) => a[0] - b[0]), expected);
  }
}
assert.equal(shops.length, 50);
assert.equal(shopLots.length, 26);
for (const q of town) {
  assert.equal(index.get(q.id), q);
  for (const a of ['street', 'back', 'roof']) {
    const view = townView(q, a);
    assert([...view.eye, ...view.target].every(Number.isFinite), q.id);
  }
}
for (const q of shops) assert(index.has(q.rear));
for (const [width, height, q, budget, mobile, limit] of [
  [3840, 2160, 'auto', 1, false, 2600000],
  [3840, 2160, 'high', 1, false, 4194304],
  [3840, 2160, 'eco', 0.67, false, 950000],
  [1280, 820, 'auto', 1, true, 950000],
  [390, 844, 'high', 1, true, 1800000],
]) {
  const dpr = screenBudget(width, height, 3, q, budget, mobile);
  assert(dpr > 0 && dpr <= (mobile ? 1.25 : 1.55));
  assert(Math.floor(width * dpr) * Math.floor(height * dpr) <= limit);
}

for (const hz of [60, 90, 120, 144]) {
  for (const fps of [25, 60]) {
    const due = cadence();
    let draws = 0;
    for (let n = 0; n < hz * 10; n++) if (due(n * 1000 / hz, fps)) draws++;
    assert.equal(draws, fps * 10);
    assert(due(60000, fps));
    assert(!due(60001, fps));
    assert(due(60002, fps, true));
  }
}
for (const [nx, ny] of [[228, 228], [324, 398]]) {
  for (const stride of [1, 2]) {
    const seen = new Uint8Array(nx * ny);
    const ends = terrainBlocks(nx, ny, stride, (x, y) => {
      assert(x < nx && y < ny && !(x % stride || y % stride));
      assert.equal(seen[y * nx + x]++, 0);
      return 6;
    });
    assert.equal(ends.at(-1), (6 * nx * ny) / (stride * stride));
    assert.equal(seen.reduce((a, b) => a + b), (nx * ny) / (stride * stride));
  }
}
const clip = terrainVisibility();
const camera = new T.PerspectiveCamera(56, 1.5, 0.1, 1600);
const geo = new T.PlaneGeometry(1200, 1200, 80, 80).rotateX(-Math.PI / 2);
const mesh = new T.Mesh(geo);
mesh.rotation.y = 0.315;
mesh.position.x = 28;
mesh.updateMatrixWorld();
const rows = [[mesh]],
  data = mesh.userData;
data.full = geo.index;
const coarse = new T.Uint32BufferAttribute(
  geo.index.array.filter((_, k) => k % 6 < 3),
  1,
);
const pos = geo.attributes.position,
  point = new T.Vector3();
camera.position.set(0, 55, 0);
let draws = 0;
for (const source of [data.full, coarse, data.full]) {
  data.source = source;
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12;
    camera.lookAt(160 * Math.sin(a), 0, 160 * Math.cos(a));
    camera.updateMatrixWorld();
    const before = data.buffer?.array.slice();
    data.buffer?.clearUpdateRanges();
    clip(rows, camera, j === 0);
    if (before) {
      const first = data.buffer.updateRanges[0]?.start ?? geo.drawRange.count;
      assert.deepEqual(data.buffer.array.subarray(0, first), before.subarray(0, first));
    }
    const count = geo.drawRange.count,
      version = geo.index.version;
    assert(mesh.visible && count > 0 && count < source.count);
    const visible = new Set(geo.index.array.subarray(0, count));
    for (const i of new Set(source.array)) {
      point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).project(camera);
      if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 1)
        assert(visible.has(i), 'Visible vertex removed');
    }
    clip(rows, camera, false);
    assert.equal(geo.index.version, version);
    draws++;
  }
}
// 自動畫質。cost 依解析度回報每幀毫秒，畫面照 60 Hz 對齊，所以快慢幀會交錯。
function drive(cost, { frames = 900, labour = 6, quality = 'auto', governor = shareGovernor(), floor } = {}) {
  let share = 1,
    owed = 0,
    low = 1;
  for (let i = 0; i < frames; i++) {
    owed += cost(share) / 16.667;
    const beats = Math.max(1, Math.floor(owed));
    owed = Math.max(0, owed - beats);
    share = governor.next(beats / 60, labour, quality, floor);
    low = Math.min(low, share);
  }
  return { share, low, governor };
}
const pixels = (full) => (share) => full * share * share;
assert.equal(drive(pixels(14)).low, 1, '跑得動就不降');
assert(drive(pixels(22)).low < 1, '持續慢於 50 FPS 時嘗試降低像素負擔');
{
  const { governor } = drive(pixels(60));
  governor.ease();
  assert.equal(governor.next(0, 0, 'high'), 1, '單幀切換高畫質也要立刻回到全解析度');
}
assert(drive(pixels(26)).low < 1, '快慢幀交錯也要降');
assert.equal(drive(pixels(60)).share, 0.65, '很吃力時降到底');
assert.equal(drive(pixels(60), { quality: 'high' }).low, 1, '高畫質不降');
assert.equal(drive(pixels(60), { floor: 0.87 }).low, 0.87, '花海最多降一檔');
assert.equal(drive(pixels(60), { floor: 0.75 }).low, 0.75, '城裡最多降兩檔');
{
  const { governor } = drive(pixels(60));
  assert.equal(governor.next(1 / 60, 6, 'auto', 0.87), 0.87, '從城裡走進花海，立刻回到花海的下限');
}
assert.equal(drive(pixels(40), { labour: 36 }).low, 1, '卡在程式運算時不降');
assert.equal(drive(() => 30, { frames: 400 }).low, 0.87, '降了沒用會先試');
assert.equal(drive(() => 30, { frames: 120 }).share, 1, '降了沒用就還原');
assert.equal(drive((share) => 50 + 20 * share * share).share, 0.75, '像素只佔一部分時，降到有用的那一檔');
{
  // 試降的那一刻剛好走進更重的畫面，也要在幾秒內再試。
  let n = 0;
  const heavy = (share) => (n++ > 8 && n < 60 ? 110 : 55) * share * share;
  assert(drive(heavy, { frames: 260 }).share < 1, '一次誤判不能長時間停用');
}
{
  const { governor, share } = drive(pixels(60));
  assert.equal(share, 0.65);
  assert.equal(drive(pixels(8), { frames: 6000, governor }).share, 1, '不吃力後回到完整解析度');
}
// Object.assign 會把 get 和 set 變成固定的值。自動畫質曾因此失效，畫面也不報錯。
const here = new URL('./', import.meta.url);
for (const file of readdirSync(here).filter((f) => f.endsWith('.js'))) {
  const code = readFileSync(new URL(file, here), 'utf8');
  for (let i = code.indexOf('Object.assign('); i >= 0; i = code.indexOf('Object.assign(', i + 1)) {
    let depth = 0,
      end = i + 13;
    do depth += { '(': 1, ')': -1 }[code[end++]] ?? 0;
    while (depth && end < code.length);
    assert(!/^\s*(get|set) \w+\(/m.test(code.slice(i, end)), file + ' 用 Object.assign 複製了 get 或 set');
  }
}
// 著色器關掉了錯誤檢查，變數取到保留字只會安靜地不畫。
const reserved = 'long short half fixed input output common partition active filter sample noinline volatile goto extern external interface flat smooth superp class union enum typedef template this resource'.split(' ');
for (const file of readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.js'))) {
  const code = readFileSync(new URL(file, import.meta.url), 'utf8');
  for (const [, names] of code.matchAll(/\b(?:float|int|vec[234]|mat[234]|sampler2D) ([\w, ]+?)[;=(){]/g)) for (const name of names.split(',')) assert(!reserved.includes(name.trim()), `${file} 的著色器用了保留字 ${name}`);
}
console.log('PASS', town.length, 'addresses and trees,', draws, 'terrain views, 5 pixel budgets, spatial queries, 4 refresh rates and quality rules');
