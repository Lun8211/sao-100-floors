// world-height.test.mjs — 地面高度、走路規則、水文的不變量
// 跑法：node docs/demos/floor-007/tests/world-height.test.mjs（約 1 分鐘，含逐格可達性）
import { createWorldHeight, WORLD_HEIGHT, WALK } from '../world-height.js';
import { CITY2_ROAD, HILL_TOWN, HILL_PLAZA, HILL_COLLIDERS, HILL_LOOKOUT, HILL_PORT, HILL_INN, HILL_MARKET, HILL_LABOUR } from '../second-city.js';
import { LECTIO_COLLIDERS, LECTIO_CITY, LECTIO_TOWER, LECTIO_BUILDINGS } from '../lectio-plain.js';
import { EAST_ROADS, RIVER, SEA_Y, riverInfo, bridgeDeckAt, eastRoadInfo } from '../east-plain.js';
import { EXPLORE_VIEWPOINT, EXPLORE_INTEL } from '../exploration.js';
import { collisionGrid, eastPlants } from '../east-scenery.js';
import { MAP_SITES, SITE_COLLIDERS, BROOK, SALT, QUAY } from '../map-sites.js';
import { OUTSKIRT_COLLIDERS } from '../lectio-outskirts.js';
import { TRIBULA_PATH } from '../tribula.js';
import { WAYSTATION_BRANCH } from '../waystation.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ' ' + detail : ''}`);
};
const w = createWorldHeight();
const hillRoad = CITY2_ROAD.map(([x, z, y]) => [x + HILL_TOWN.dx, z + HILL_TOWN.dz, y]).filter(([x, z]) => Math.hypot(x - HILL_LOOKOUT.x, z - HILL_LOOKOUT.z) > 13); // 最後 13 m 接主堡入口階，由 megastructure.test.mjs 驗

// ── 1. 道路：腳底貼路面、坡度走得上去 ──
for (const [name, line, grade] of [...EAST_ROADS.map((r) => [r.name_zh, r.pts, r.grade ? r.grade + .03 : .10]), ['山城路', hillRoad, .13], ['特里布拉路', TRIBULA_PATH, .2], ['驛站支路', WAYSTATION_BRANCH, .2]]) {
  const dev = Math.max(...line.map(([x, z, y]) => Math.abs(w.walkAt(x, z) - y)));
  const g = Math.max(...line.slice(1).map((p, i) => Math.abs(p[2] - line[i][2]) / Math.hypot(p[0] - line[i][0], p[1] - line[i][1])));
  check(`${name}：走路高度貼路面、坡度在限內`, dev < .35 && g < grade, `最大差 ${dev.toFixed(2)}m 最大坡 ${(g * 100).toFixed(1)}%`);
}
check('山城入城廣場高度', Math.abs(w.walkAt(HILL_PLAZA.x, HILL_PLAZA.z) - HILL_PLAZA.y) < .1);
check('萊克西奧廣場平整', [[0, 9], [9, 0], [-9, 0], [0, -9], [30, 0], [0, 40]].every(([a, b]) => Math.abs(w.walkAt(LECTIO_CITY.x + a, LECTIO_CITY.z + b) - LECTIO_CITY.y) < .05));
check('萊克西奧房屋同一平面', LECTIO_BUILDINGS.every((b) => Math.abs(w.surfaceAt(b.x, b.z) - LECTIO_CITY.y) < .05), `n=${LECTIO_BUILDINGS.length}`);
check('主城廣場維持 0', Math.abs(w.walkAt(0, 0)) < 1e-6 && Math.abs(w.walkAt(50, 20)) < 1e-6);

// ── 2. 畫面與走路同源：五張面片疊起來不留洞，頂面就是腳底 ──
{
  let n = 0, hole = 0, above = 0, worst = 0, bad = 0;
  for (let x = -178; x < 440; x += 3.7) for (let z = -230; z < 200; z += 3.7) {
    if (x < 100 && (Math.abs(x) > 178 || Math.abs(z) > 178)) continue;
    const h = w.heightAt(x, z), t = w.terrainMeshAt(x, z), s = w.surfaceAt(x, z); n++;
    if (!Number.isFinite(h)) bad++;
    if (!Number.isFinite(s)) hole++;
    above = Math.max(above, t - h);
    if (Math.hypot(x, z) > 113 && w.walkable(x, z)) worst = Math.max(worst, s - w.walkAt(x, z)); // 走路高度可高於地面（橋、階梯），不可低於畫面
  }
  check('高度皆為有限數', bad === 0, `n=${n}`);
  check('地面沒有破洞', hole === 0);
  check('主地形面片不高於地面', above < 1e-9 && w.terrainMeshAt(300, 60) <= w.heightAt(300, 60));
  check('腳不會沉入畫面地面', worst < 1e-6, `最深 ${worst.toFixed(3)}m`);
}

// ── 3. 斷層：高度函式每走 1cm 的跳動（最近路段切換、面片硬切都會在這裡現形）──
{
  let worst = 0, at = '';
  const probe = (x, z, dx, dz, len) => { let prev = w.heightAt(x, z); for (let d = .01; d < len; d += .01) { const h = w.heightAt(x + dx * d, z + dz * d), j = Math.abs(h - prev); if (j > worst) { worst = j; at = `${(x + dx * d).toFixed(1)},${(z + dz * d).toFixed(1)}`; } prev = h; } };
  probe(120, -60, 1, 0, 60); probe(120, 40, 1, 0, 90); probe(200, -210, 0, 1, 90); // 主島／平原交接、河、西門
  probe(300, -60, 0, 1, 45); probe(205, 40, 1, 0, 40); // 平原／山城交接
  probe(110, -5, 1, 0, 25); probe(110, 25, 1, 0, 25); // 主島東坡梯田（舊值 1.0m）
  for (let k = 0; k < 5; k++) probe(265, 92 - k * 13.5, 0, 1, 12); // 山城平行山路之間（舊值 3.8m）
  check('接縫沒有斷層', worst < .35, `最大 ${worst.toFixed(2)}m/1cm @ ${at}`);
}

// ── 4. 水文 ──
{
  const down = RIVER.every((p, i) => !i || p[2] <= RIVER[i - 1][2]);
  check('河水只往下流、在海平面入海', down && RIVER.at(-1)[2] === SEA_Y, `${RIVER[0][2].toFixed(1)}m → ${SEA_Y}m`);
  let dry = 0, over = 0, n = 0;
  for (const [x, z, y] of RIVER) { if (z < -330 || z > 78) continue; n++; if (y - w.surfaceAt(x, z) < .4) dry++; }
  for (let i = 1; i < RIVER.length - 1; i++) { const [x, z, y] = RIVER[i]; if (z < -330 || z > 60) continue; const a = RIVER[i - 1], b = RIVER[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (const s of [-1, 1]) { const px = x - (b[1] - a[1]) / l * s * 10.5, pz = z + (b[0] - a[0]) / l * s * 10.5; if (w.surfaceAt(px, pz) < y + .1) over++; } }
  check('河道全程有水', dry === 0, `斷流 ${dry}/${n}`);
  check('河岸高於水面、不溢流', over === 0, `溢流點 ${over}`);
  const spans = EAST_ROADS.map((r) => r.pts.reduce((b, p) => { const d = riverInfo(p[0], p[1]); return d.d < b.d ? { d: d.d, clear: p[2] - d.y, x: p[0], z: p[1] } : b; }, { d: 1e9 })).filter((b) => b.d < 3);
  check('三座橋淨空 ≥1.8m', spans.length === 3 && spans.every((b) => b.clear >= 1.8), spans.map((b) => b.clear.toFixed(1)).join('/'));
  const b = spans[0];
  check('橋上走橋面、橋下走河床', bridgeDeckAt(b.x, b.z) !== null && w.walkAt(b.x, b.z) - w.walkAt(b.x, b.z, w.surfaceAt(b.x, b.z)) > 2);
  check('西溪只往下流、溪床低於水面', BROOK.every((p, i) => !i || p[2] <= BROOK[i - 1][2]) && BROOK.slice(4, -4).every(([x, z, y]) => eastRoadInfo(x, z).d < 9 || w.surfaceAt(x, z) < y + .12), `${BROOK[0][2].toFixed(1)}m → ${BROOK.at(-1)[2].toFixed(2)}m`);
  check('河可涉水、外海不可走', w.walkable(188, -60) && !w.walkable(260, 230) && w.waterDepthAt(188, -60) > 0);
}

// ── 5. 物理：上不去的就是上不去，走得下去就下得去 ──
{
  let cliffs = 0, jumps = 0;
  for (let x = 215; x < 385; x += 3) for (let z = -10; z < 130; z += 3) for (const [dx, dz] of [[.2, 0], [-.2, 0], [0, .2], [0, -.2]]) {
    const f = w.walkAt(x, z), g = w.walkAt(x + dx, z + dz, f); if (g - f > WALK.stepUp) { cliffs++; if (w.canStep(x, z, x + dx, z + dz, f)) jumps++; }
  }
  check('高過一階的落差一律擋下', jumps === 0, `測到 ${cliffs} 處高差`);
}

// ── 6. 可達性：依真實走路規則從主城逐格走 ──
{
  const plants = eastPlants(w), hit = collisionGrid([...HILL_COLLIDERS, ...LECTIO_COLLIDERS, ...OUTSKIRT_COLLIDERS, ...SITE_COLLIDERS.filter((c) => c.r === undefined)], [...plants.trunks, HILL_LOOKOUT, ...SITE_COLLIDERS.filter((c) => c.r !== undefined)]), S = 1;
  const flood = (sx, sz) => { const seen = new Set(), q = [[Math.round(sx), Math.round(sz), w.walkAt(sx, sz)]]; const key = (a) => `${a[0]},${a[1]},${Math.round(a[2] / 2.5)}`; seen.add(key(q[0]));
    for (let h = 0; h < q.length; h++) { const [i, j, f] = q[h]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = i + a * S, z = j + b * S; if (!w.walkable(x, z) || hit(x, z, .35) || !w.canStep(i, j, x, z, f)) continue; const g = [x, z, w.walkAt(x, z, f)], k = key(g); if (!seen.has(k)) { seen.add(k); q.push(g); } } }
    return q; };
  const P = Object.fromEntries(MAP_SITES.map((s) => [s.id, s.at])); // 規劃圖地標：走路到得了才算蓋好
  const L = { 迷宮塔前: [-128, -25], 獸骨肋廊: [-119.7, -40], 鞍部山口: P.saddle, 搖晃巨岩: [-89, -128], 哈林樹宮前: [-67, -145], 鹽田堤: [SALT.x, SALT.z], 魚市: [QUAY.x, QUAY.z - 3], 魚市棧橋: [QUAY.x, QUAY.pierZ - 2], 涼亭: P.pavilion, 風車台: [163.5, -144], 北路盡頭: [234, -300] };
  const T = { ...L, 主城東北口: [74, -54], 主城東南口: [77, 56], 萊克西奧轉移門前: LECTIO_CITY.portal.landing, 萊克西奧東門外: [312, -150], 驛站: [126, -106.5], 山城入城廣場: [297, 125], 觀景點: [EXPLORE_VIEWPOINT.x, EXPLORE_VIEWPOINT.z], 情報點: [EXPLORE_INTEL.x, EXPLORE_INTEL.z], 山城碼頭: HILL_PORT.landing, 棧橋盡頭: [384, 132], 旅店: [HILL_INN.doorX, HILL_INN.doorZ], 市集: [HILL_MARKET.x, HILL_MARKET.z + 3.4], 勞務: [HILL_LABOUR.x, HILL_LABOUR.z], 東北果園: [380, -190], 山城東坡: [405, 70] };
  for (const [label, from] of [['主城出發', [77, 56]], ['觀景點回程', [EXPLORE_VIEWPOINT.x, EXPLORE_VIEWPOINT.z]], ['萊克西奧回程', LECTIO_CITY.portal.landing]]) {
    const q = flood(...from), miss = Object.entries(T).filter(([, [x, z]]) => !q.some(([a, b]) => Math.hypot(a - x, b - z) < 3)).map(([k]) => k);
    check(`${label}：${Object.keys(T).length} 個地點都走得到`, miss.length === 0, `格數 ${q.length}${miss.length ? ' 到不了：' + miss.join('、') : ''}`);
  }
  // 地標視線：過橋前抬頭就要看得到鐘塔頂，路才有方向感
  const sees = (x, z, eye, tx, tz, ty) => { const n = 160; for (let i = 1; i < n; i++) { const t = i / n; if (w.surfaceAt(x + (tx - x) * t, z + (tz - z) * t) > eye + (ty - eye) * t) return false; } return true; };
  const top = LECTIO_CITY.y + LECTIO_TOWER.h, eye = (x, z) => w.walkAt(x, z) + 1.7;
  check('平原路、縱貫路看得到萊克西奧鐘塔', [[136, -90], [166, -90], [206, 18], [228, -54]].every(([x, z]) => sees(x, z, eye(x, z), LECTIO_TOWER.x, LECTIO_TOWER.z, top)));
  { const { x, z } = EXPLORE_VIEWPOINT, e = eye(x, z);
    check('觀景點同時看得到萊克西奧與主城', sees(x, z, e, LECTIO_CITY.x, LECTIO_CITY.z, LECTIO_CITY.y + 8) && sees(x, z, e, 0, 0, 6)); }
  check('萊克西奧南門看得到山城瞭望塔', sees(255, -100, eye(255, -100), HILL_LOOKOUT.x, HILL_LOOKOUT.z, HILL_LOOKOUT.y + 17));
}
console.log(failed ? `${failed} 項失敗` : '全部通過');
process.exit(failed ? 1 : 0);
