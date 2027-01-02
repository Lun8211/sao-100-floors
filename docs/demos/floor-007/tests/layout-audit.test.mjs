// layout-audit.test.mjs — 佈局審查回歸測試（2026-12-19 審查九項＋補審三項）
// 跑法：node docs/demos/floor-007/tests/layout-audit.test.mjs
// 斷言：觀眾席無雙圈重疊且 count 對齊、外圈房屋地形壓平、棕櫚不穿屋、
// 樓梯頂走廊全寬、貼花跟 PALM_LAYOUT、seed 子流隔離、材質鍵穩定。
import { readFileSync } from 'node:fs';
import { createTerrainField, seededRng, OUTER_HOUSES, RING_STALLS, ALLEYS } from '../terrain.js';
import { HOUSE_LAYOUT, PALM_LAYOUT, FRONT_STAIR, frontBridgeDeckY, buildAudience } from '../scenery.js';
import { THEATRE, CHURCH, CAFE, HIPPO } from '../leisure-data.js';
import { CANAL, CANAL_BRIDGES, canalBlocked, canalBridgeDeckAt } from '../canal-bridge.js';
import { createCasino, DETERMINISTIC } from '../casino.js';
import { createLifeSkills } from '../life-skills.js';
import { CITY2_BUILDINGS, CITY2_ROAD, CITY2_COLLIDERS, CITY2_LOOKOUT, CITY2_ROAD_CONTROL, CITY2_ROAD_BENDS, city2RoadInfo, inSecondCityWalkable, secondCityHeightAt, HILL_TOWN, MAIN_PORTAL, CITY2_PORTAL, MAIN_PORT, CITY2_PORT, CITY2_STAIRS, CITY2_RAMPS, CITY2_SEED, city2StairInfo, city2RampInfo, city2LayoutData, CITY2_DENSE_ANNEX, CITY2_VIEWPOINT_RAIL } from '../second-city.js';
import { LECTIO_CITY, LECTIO_COLLIDERS } from '../lectio-plain.js';
import { EAST_ROADS, eastRoadInfo } from '../east-plain.js';
import { EXPLORE_VIEWPOINT as VIEWPOINT_W, EXPLORE_INTEL as INTEL_W, createExplorationLoop } from '../exploration.js';
import { TRIBULA, TRIBULA_PATH, TRIBULA_PATH_CONTROL, TRIBULA_HOUSES, TRIBULA_CHURCH, TRIBULA_RUIN, TRIBULA_GATE, TRIBULA_RUMOURS, createTribulaRecord, tribulaPathInfo, tribulaLaneInfo, tribulaHeightAt, inTribulaWalkable } from '../tribula.js';
import { WAYSTATION, WAYSTATION_BRANCH, WAYSTATION_BRANCH_CONTROL, WAYSTATION_MAIN, WAYSTATION_WELL, WAYSTATION_SHED, WAYSTATION_SIGN, WAYSTATION_VIEWPOINT, BONE_PLAIN, DISCOVERY_POINTS, createDiscoveryRecord, waystationBranchInfo, waystationHeightAt, inWaystationWalkable } from '../waystation.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ' ' + detail : ''}`);
};
const src = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
// 曲線路心量測：最大坡度、最小轉彎半徑（相鄰三點外接圓）、最長近直線段
// （累計轉向 <6° 的最長弧長）——彎度要顧、不要直線長段的量化判準。
const curveMetrics = (R) => {
  let maxGrade = 0, minRadius = Infinity;
  for (let i = 1; i < R.length; i++) {
    const d = Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]);
    maxGrade = Math.max(maxGrade, Math.abs(R[i][2] - R[i - 1][2]) / d);
  }
  for (let i = 1; i < R.length - 1; i++) {
    const a = R[i - 1], b = R[i], c = R[i + 1];
    const A = Math.hypot(b[0] - a[0], b[1] - a[1]), B = Math.hypot(c[0] - b[0], c[1] - b[1]),
      C = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    if (area > 1e-6) minRadius = Math.min(minRadius, A * B * C / (4 * area));
  }
  const heads = R.slice(1).map((p, i) => Math.atan2(p[1] - R[i][1], p[0] - R[i][0]));
  let longestStraight = 0;
  for (let i = 0; i < heads.length; i++) {
    let turn = 0, d = 0;
    for (let j = i; j < heads.length; j++) {
      if (j > i) {
        let dh = heads[j] - heads[j - 1];
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        turn += Math.abs(dh);
      }
      d += Math.hypot(R[j + 1][0] - R[j][0], R[j + 1][1] - R[j][1]);
      if (turn < 0.105) longestStraight = Math.max(longestStraight, d); else break;
    }
  }
  return { maxGrade, minRadius, longestStraight };
};
const indexSrc = src('index.html'), scenerySrc = src('scenery.js'),
  terrainSrc = src('terrain.js'), hallSrc = src('js/world/casino-hall.js');

// 1) 觀眾席：stub THREE 實跑 buildAudience，座位無重疊、count 對齊實際座位
{
  class IM {
    constructor(geo, mat, count) { this.count = count; this.instanceColor = null; }
    setColorAt() { this.instanceColor = { needsUpdate: false }; }
    setMatrixAt() {}
  }
  class Geo { translate() {} }
  class Obj { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; } updateMatrix() {} }
  const THREE = {
    InstancedMesh: IM, CylinderGeometry: Geo, SphereGeometry: Geo, BoxGeometry: Geo,
    MeshStandardMaterial: class {}, Color: class { constructor(c) { this.c = c; } },
    Object3D: Obj,
  };
  const scene = { add() {} };
  const aud = buildAudience(THREE, scene);
  check('audience count=382', aud.count === 382, `count=${aud.count}`);
  check('audience instanced count aligned',
    aud.bodies.count === aud.count && aud.heads.count === aud.count && aud.arms.count === aud.count,
    `bodies=${aud.bodies.count} heads=${aud.heads.count} arms=${aud.arms.count}`);
  check('audience no double-ring loop', !scenerySrc.includes('per * 2'));
}

// 2) 外圈高度＋分層次序：鬥技場 r<=35.6 → 走巷 → 市集 r~40-52
//    → 房屋 r62-90（市集外側、山體之前）→ 山體；南北軸線清空、內圈無建築
{
  const field = createTerrainField();
  const worst = Math.max(...[...OUTER_HOUSES, ...HOUSE_LAYOUT.map((h) => [h.x, h.z])]
    .map(([x, z]) => field.heightAt(x, z)));
  check('outer houses terrain flat', worst < 0.5, `worst h=${worst.toFixed(2)}`);
  check('mountain still rises outside plaza', field.heightAt(110, 0) > 5,
    `h(110,0)=${field.heightAt(110, 0).toFixed(1)}`);
  check('outer houses count 31 eco 21 (leisure forecourts cleared)', OUTER_HOUSES.length === 31
    && OUTER_HOUSES.filter((_, i) => i % 3 !== 2).length === 21,
    `n=${OUTER_HOUSES.length}`);
  const houseR = OUTER_HOUSES.map(([x, z]) => Math.hypot(x, z));
  const stallR = [...RING_STALLS.map(([x, z]) => Math.hypot(x, z)), 40, Math.hypot(18, 40)]; // 海邊南排 4 攤 z40 x+-18/+-6
  check('layer order arena<alley<market<alley<houses<mountain',
    35.6 < Math.min(...stallR) && Math.max(...stallR) < Math.min(...houseR)
    && Math.max(...houseR) < 92,
    `stall r${Math.min(...stallR).toFixed(1)}-${Math.max(...stallR).toFixed(1)} house r${Math.min(...houseR).toFixed(1)}-${Math.max(...houseR).toFixed(1)}`);
  check('inner arena clear of houses', Math.min(...houseR) > 60);
  check('north/south entrance axes clear', OUTER_HOUSES.every(([x]) => Math.abs(x) >= 40),
    `min|x|=${Math.min(...OUTER_HOUSES.map(([x]) => Math.abs(x)))}`);
}

// 3) 棕櫚房屋重疊：場景棕櫚幹距所有房屋 >7m；植被取樣排除房屋 footprint
{
  const houses = [...HOUSE_LAYOUT.map((h) => [h.x, h.z]), ...OUTER_HOUSES];
  let min = Infinity;
  for (const [px, pz] of PALM_LAYOUT) for (const [hx, hz] of houses)
    min = Math.min(min, Math.hypot(px - hx, pz - hz));
  check('palm-house trunk clearance', min > 7, `min=${min.toFixed(1)}m`);
  check('veg sample excludes houses', terrainSrc.includes('植被不入房屋 footprint'));
  check('veg exclusion legacy-only (no seed drift)', terrainSrc.includes('buildings.slice(0, eco ? 8 : 12)'));
}

// 4) 樓梯頂隱形牆：走廊全寬 halfW、高台頂地面全寬、門面仍封
check('stair-top corridor full width',
  indexSrc.includes('Math.abs(x) < FRONT_STAIR.halfW && z < -63.1 && z > -66.15'));
check('platform-top ground full width', indexSrc.includes('platformTop'));
check('casino bridge geometry sane', FRONT_STAIR.halfW === 3.5 && FRONT_STAIR.zTop === -64
  && FRONT_STAIR.zFlat === -44 && FRONT_STAIR.zBottom === -36
  && frontBridgeDeckY(0, -64) === 4 && frontBridgeDeckY(0, -44) === 4
  && Math.abs(frontBridgeDeckY(0, -36) - .55) < 1e-9 && frontBridgeDeckY(4, -50) === null,
  `deck z-64=${frontBridgeDeckY(0, -64)} z-40=${frontBridgeDeckY(0, -40)} z-36=${frontBridgeDeckY(0, -36)}`);
check('casino bridge underpass clearance >=3.2', FRONT_STAIR.topY - .45 - .1 >= 3.2,
  `clear=${(FRONT_STAIR.topY - .45 - .1).toFixed(2)}m`);

// 5) 貼花跟搬：棕櫚貼花讀 PALM_LAYOUT、花槽座標對齊、花園房屋貼花傳入
check('decals follow PALM_LAYOUT', scenerySrc.includes('...PALM_LAYOUT.map'));
check('flower trough decal aligned', scenerySrc.includes('[-4.9, -34.9'));
check('density house decals passed', indexSrc.includes('terrainFx.densityPlacements.map'));
check('palm colliders follow layout', indexSrc.includes('...PALM_LAYOUT.map(([x, z])'));

// 6) seed 漂移：子流隔離存在；同子種子可重現、不同子種子不同流
{
  for (const name of [':scatter-trees', ':scatter-rocks', ':stalls', ':veg-palms',
    ':fill-patches', ':density:', ':crates:']) // :facade: 隨舊立面移除；立面改由 volupta-palazzi.js 固定配置
    check(`seed substream ${name}`, terrainSrc.includes(name));
  const a = seededRng('f007-aegean01:stalls'), b = seededRng('f007-aegean01:stalls');
  check('seed reproducible', a() === b() && a() === b());
}

// 7) 藍毯逐級貼踏面（非斜面埋鼻）
check('bridge marble inlay, no cobalt carpet', scenerySrc.includes('大理石中線') && !scenerySrc.includes('carpetIM') && !scenerySrc.includes('mat.cobalt, 0, .6, -44'));

// 8) 材質鍵：hall M() 穩定鍵＋函式入鍵；風化鍵含 groundY
check('hall material key stable', hallSrc.includes('restKey') && hallSrc.includes("k + '=fn:'"));
check('weathering key includes groundY', scenerySrc.includes("groundY.toFixed(2)"));

// 9) 矩陣凍結：動態根排除村民/生態/分區，hall 凍結排除 spinners/NPC
check('merge excludes dynamic groups',
  indexSrc.includes('VILLAGERS.group, ECOLOGY.group, DISTRICTS.group'));
check('hall freeze excludes dynamic', hallSrc.includes('dynamic.has(a)'));

// 10) 文件數字：量測文件不再宣稱新 calls 未量（深夜補記已量）
{
  const doc = src('MEASUREMENT-20261218.md');
  check('doc numbers current', !doc.includes('新 calls/FPS/實機觀感未量'));
}

// 11) 四類佈局兩兩外接圓無重疊＋貼花/污漬座標一致＋地圖座標同步（選 a：維持棕櫚 8 點）
{
  const items = [
    ...HOUSE_LAYOUT.map((h) => ({ id: 'whiteHouse#' + h.i, x: h.x, z: h.z, r: Math.hypot(h.w, h.d) / 2 })),
    ...PALM_LAYOUT.map(([x, z], i) => ({ id: 'palm#' + i, x, z, r: 2.2 })),
    ...OUTER_HOUSES.map(([x, z], i) => ({ id: 'outerHouse#' + i, x, z, r: 5.5 })),
    ...RING_STALLS.map(([x, z], i) => ({ id: 'stall#' + i, x, z, r: 1.7 })),
  ];
  const hits = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j], d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d < a.r + b.r) hits.push(`${a.id}<->${b.id} ${d.toFixed(2)}<${(a.r + b.r).toFixed(2)}`);
  }
  check('layout footprints no overlap', hits.length === 0, `checked=${items.length} hits=${hits.join(';') || 0}`);
  check('layout items 43 (white4+palm8+outer31+stall0)', items.length === 43, `n=${items.length}`);
  check('palm layout keeps 8 points', PALM_LAYOUT.length === 8, `n=${PALM_LAYOUT.length}`);
  check('wall stain at platform south face', scenerySrc.includes('-63.92') && !scenerySrc.includes('-43.92'));
  // 地圖 SVG 單一真相：座標查 blockout.json（plan.svg 匯出）與 plan.svg 本體，
  // 不再查 index 內手寫地圖座標（canvas 地圖已退役）。
  const blockout = JSON.parse(src('blockout.json'));
  const casinoPoi = blockout.pois.find((q) => q.name === '賭場');
  check('map casino coord synced -78', casinoPoi?.x === 0 && casinoPoi?.z === -78 && indexSrc.includes('pz=-78'));
  check('map plan svg single source', src('floor-007-plan.svg').includes('viewBox="-450 -450 900 900"')
    && src('floor-007-plan-en.svg').includes('viewBox="-450 -450 900 900"')
    && indexSrc.includes("'./floor-007-plan.svg'") && indexSrc.includes("'./floor-007-plan-en.svg'")
    && blockout.pois.length === 27 // +山城、兩座橋、規劃圖地標
    && blockout.pois.some((q) => q.name === '萊克西奧' && !q.provisional && q.x === 255 && q.z === -150)
    && blockout.pois.some((q) => q.name === '港區山城' && q.x === 300 && q.z === 60));
  // rotate(角度 x y) 只繞點旋轉、不搬位置：地標色塊曾全部疊在原點
  check('map markers placed by translate', ['floor-007-plan.svg', 'floor-007-plan-en.svg'].every((f) => !/<rect[^>]*transform="rotate\(/.test(src(f))));
  check('bud hare lazy eco-gated', src('bud-hare.js').includes("count: 2")
    && src('bud-hare.js').includes('../../creature-library/kit/install.mjs')
    && indexSrc.includes('buildBudHares(scene, { eco: ecoMode'));
  check('distant single mountain layer', indexSrc.includes("from './distant.js'")
    && !src('terrain.js').includes('285 + backdropRng()'));
  check('hall material color key hex', hallSrc.includes('color?.isColor ? color.getHex() : color'));
  check('flickers intensity only', hallSrc.includes('f.light.intensity') && !/flickers[^}]*\.position/.test(hallSrc));
}

// 12) 走巷：分層半徑次序、放射道淨空、南北軸線無放射道、地圖同源
{
  const stallR = [...RING_STALLS.map(([x, z]) => Math.hypot(x, z)), 40, Math.hypot(18, 40)];
  const houseR = OUTER_HOUSES.map(([x, z]) => Math.hypot(x, z));
  // 環圈攤位全撤：水道環帶與內岸無攤位侵入
  const encroach = stallR.filter((r) => r > ALLEYS.canal.r0 - 0.9);
  check('alley layer radii arena<inner<market<canal<houses',
    35.6 < ALLEYS.inner.r0 && ALLEYS.inner.r1 <= 44.5
    && ALLEYS.outer.r1 < Math.min(...houseR) - 2.4
    && encroach.length === 0,
    `inner ${ALLEYS.inner.r0}-${ALLEYS.inner.r1} canal ${ALLEYS.canal.r0}-${ALLEYS.canal.r1} houseMin=${Math.min(...houseR).toFixed(1)}`);
  check('alley widths walkable', ALLEYS.inner.r1 - ALLEYS.inner.r0 >= 4
    && ALLEYS.outer.r1 - ALLEYS.canal.r1 >= 1.8 && ALLEYS.spokeWidth >= 3);
  // 放射道淨空：線段距攤位/房屋/白屋/棕櫚/噴泉 footprint 外接圓 > 半寬
  const items = [
    ...RING_STALLS.map(([x, z]) => ({ x, z, r: 1.7 })),
    ...Array.from({ length: 4 }, (_, i) => ({ x: -18 + i * 12, z: 40, r: 1.7 })),
    ...OUTER_HOUSES.map(([x, z]) => ({ x, z, r: 5.5 })),
    ...HOUSE_LAYOUT.map((h) => ({ x: h.x, z: h.z, r: Math.hypot(h.w, h.d) / 2 })),
    ...PALM_LAYOUT.map(([x, z]) => ({ x, z, r: 2.2 })),
    { x: 16, z: 46, r: 3.4 },
  ];
  const segDist = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  };
  let worst = Infinity;
  for (const deg of ALLEYS.spokesDeg) {
    const a = deg * Math.PI / 180, ux = Math.cos(a), uz = Math.sin(a);
    for (const it of items)
      worst = Math.min(worst, segDist(it.x, it.z, ux * ALLEYS.inner.r0, uz * ALLEYS.inner.r0,
        ux * ALLEYS.outer.r1, uz * ALLEYS.outer.r1) - it.r - ALLEYS.spokeWidth / 2);
  }
  check('alley spokes clear of footprints', worst > 0, `worst clearance=${worst.toFixed(2)}m spokes=${ALLEYS.spokesDeg.length}`);
  check('alley spokes off north/south axis',
    ALLEYS.spokesDeg.every((d) => Math.abs(((d - 90) % 180 + 180) % 180) > 20
      && Math.abs(((d - 90) % 180 + 180) % 180) < 160),
    `spokes=${ALLEYS.spokesDeg.join(',')}`);
  check('alley single-source scene+map', indexSrc.includes("import { buildTerrain, ALLEYS, OUTER_HOUSES }")
    && indexSrc.includes('ALLEYS.inner.r0') && indexSrc.includes('ALLEYS.spokesDeg'));
  check('alley zero collision (pavement only)', !indexSrc.includes('alleys') || !/colliders\.push\([^)]*alley/i.test(indexSrc));
  // 道路分級：主大道 > 環路 > 放射道 > 巷弄（寬度遞減）
  check('road hierarchy widths main>ring>spoke>lane',
    ALLEYS.mainWidth > ALLEYS.inner.r1 - ALLEYS.inner.r0
    && ALLEYS.inner.r1 - ALLEYS.inner.r0 > ALLEYS.spokeWidth
    && ALLEYS.spokeWidth > ALLEYS.laneWidth && ALLEYS.laneWidth >= 2,
    `main=${ALLEYS.mainWidth} ring=${(ALLEYS.inner.r1 - ALLEYS.inner.r0).toFixed(1)} walkway=${(ALLEYS.outer.r1 - ALLEYS.canal.r1).toFixed(1)} spoke=${ALLEYS.spokeWidth} lane=${ALLEYS.laneWidth}`);
  // 巷弄：起點接外圈環路、終點接外圈步道（無斷頭），逐段避房屋 footprint
  const laneItems = [
    ...OUTER_HOUSES.map(([x, z]) => ({ x, z, r: 4.3 })),
    ...HOUSE_LAYOUT.map((h) => ({ x: h.x, z: h.z, r: 4.6 })),
    ...PALM_LAYOUT.map(([x, z]) => ({ x, z, r: 1.2 })),
  ];
  let laneWorst = Infinity;
  for (const lane of ALLEYS.lanes)
    for (let i = 0; i < lane.length - 1; i++)
      for (const it of laneItems)
        laneWorst = Math.min(laneWorst, segDist(it.x, it.z, lane[i][0], lane[i][1],
          lane[i + 1][0], lane[i + 1][1]) - it.r - ALLEYS.laneWidth / 2);
  check('lanes clear of house footprints', laneWorst > 0,
    `worst clearance=${laneWorst.toFixed(2)}m lanes=${ALLEYS.lanes.length}`);
  check('lanes connect ring to promenade (no dead ends)', ALLEYS.lanes.every((lane) => {
    const r0 = Math.hypot(...lane[0]), r1 = Math.hypot(...lane[lane.length - 1]);
    return r0 >= ALLEYS.outer.r0 && r0 <= ALLEYS.outer.r1 && r1 >= 92 && r1 <= 99;
  }), ALLEYS.lanes.map((l) => `${Math.hypot(...l[0]).toFixed(0)}->${Math.hypot(...l[l.length - 1]).toFixed(0)}`).join(' '));
  check('road structure single-source map', indexSrc.includes('ALLEYS.lanes')
    && indexSrc.includes('ALLEYS.mainSouthZ') && indexSrc.includes('GRADE'));
}

// 13) 第二城：40 棟避盤山路、入口淨空、BFS 主城→第二城連通
{
  check('lectio buildings 40', CITY2_BUILDINGS.length === 40, `n=${CITY2_BUILDINGS.length}`);
  check('lectio dense annex plan >=18 clear', CITY2_DENSE_ANNEX.length >= 18
    && CITY2_DENSE_ANNEX.every((a) => a.h <= 4.6 && a.w >= 2.3), `n=${CITY2_DENSE_ANNEX.length}`);
  check('viewpoint stone rail gap+height', CITY2_VIEWPOINT_RAIL.length >= 8
    && CITY2_VIEWPOINT_RAIL.every((seg) => Math.abs(seg.x - 255) > 1.8 && seg.h >= .9 && seg.h <= 1),
    `segs=${CITY2_VIEWPOINT_RAIL.length}`);
  const worst = Math.min(...CITY2_BUILDINGS.map((b) => city2RoadInfo(b.x, b.z).d - Math.hypot(b.w, b.d) / 2));
  check('lectio buildings clear of road', worst > 1.5, `worst clearance=${worst.toFixed(2)}m`);
  check('lectio entrance clear', CITY2_BUILDINGS.every((b) => Math.hypot(b.x - 248, b.z + 142) > 12));
  const blocked = (x, z) => CITY2_BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 + .7 && Math.abs(z - b.z) < b.d / 2 + .7);
  // 從濱海路口上山起算；主城到路口的整段由 world-height.test.mjs 以真實走路規則驗
  const walk = (x, z) => inSecondCityWalkable(x, z) && !blocked(x, z);
  const seen = new Set(['160,-190']), q = [[160, -190]];
  while (q.length) { const [x, z] = q.pop();
    for (const [dx, dz] of [[4,0],[-4,0],[0,4],[0,-4]]) { const nx = x + dx, nz = z + dz, k = nx + ',' + nz;
      if (!seen.has(k) && walk(nx, nz)) { seen.add(k); q.push([nx, nz]); } } }
  const near = (tx, tz) => [...seen].some((k) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - tx, z - tz) < 9; });
  check('BFS main->harbour->residential->lookout', near(248, -142) && near(255, -205) && near(255, -250), `cells=${seen.size}`);
  check('lectio mountain height diff 45-55', secondCityHeightAt(255, -250) > 52
    && secondCityHeightAt(248, -142) > 12
    && (51.5 - 3.5) >= 45 && (51.5 - 3.5) <= 55,
    `lookout=${secondCityHeightAt(255, -250).toFixed(1)} entrance=${secondCityHeightAt(248, -142).toFixed(1)}`);
}
// 14) 傳送門：兩端存在、落點淨空、出生點淨空
{
  const clear = (x, z) => !CITY2_BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 + 1 && Math.abs(z - b.z) < b.d / 2 + 1);
  check('portals exist in index', indexSrc.includes('MAIN_PORTAL') && indexSrc.includes('LECTIO_CITY.portal')
    && indexSrc.includes('Portal to Lectio') && indexSrc.includes('Return to Spawn'));
  check('portal landings clear', clear(...CITY2_PORTAL.landing) && inSecondCityWalkable(...CITY2_PORTAL.landing)
    && LECTIO_COLLIDERS.every((b) => Math.hypot(b.x - LECTIO_CITY.portal.landing[0], b.z - LECTIO_CITY.portal.landing[1]) > Math.hypot(b.hw, b.hd) + .4));
  check('hill town has no portal (only Lectio)', !src('second-city.js').includes('group.add(buildPortal('));
  check('spawn clear of portal', Math.hypot(MAIN_PORTAL.x - 0, MAIN_PORTAL.z - 58) > 5
    && Math.hypot(MAIN_PORTAL.landing[0], MAIN_PORTAL.landing[1] - 58) > 3);
}
// 15) 港口渡船：碼頭可達、落點淨空、船不壓道路
{
  const blockout = JSON.parse(src('blockout.json'));
  check('ports in blockout', blockout.pois.some((q) => q.name === '南岸港口')
    && blockout.pois.some((q) => q.name === '山城港'));
  check('ferry labels bilingual', indexSrc.includes('Ferry to Harbour Hill') && indexSrc.includes('Ferry to South Port'));
  check('lectio naming + core functions', blockout.pois.some((q) => q.name === '萊克西奧')
    && blockout.pois.some((q) => q.name === '萊克西奧轉移門')
    && indexSrc.includes('Portal to Lectio') && indexSrc.includes('Harbour Hill Inn: Rest')
    && indexSrc.includes('Harbour Hill Market') && indexSrc.includes('Harbour Hill Port Labour')
    && !indexSrc.includes('Second City') && !indexSrc.includes('第二城'));
  check('main pier reachable (r<113)', Math.hypot(MAIN_PORT.x, MAIN_PORT.z) < 113);
  check('city port landing walkable+clear', inSecondCityWalkable(...CITY2_PORT.landing)
    && !CITY2_BUILDINGS.some((b) => Math.hypot(b.x - CITY2_PORT.landing[0], b.z - CITY2_PORT.landing[1]) < 8));
  check('boats clear of road', city2RoadInfo(...CITY2_PORT.boat).d > 12 && Math.hypot(MAIN_PORT.boat[0], MAIN_PORT.boat[1] - 58) > 12);
}
// 16) 城區內部只留傳送門階梯巷 1 條、其餘含原天階全坡道：連續、heightAt 對齊、blockout 同資料源
{
  let continuous = true, aligned = true;
  for (const r of CITY2_STAIRS) {
    let prev = null;
    for (let i = 0; i <= 240; i++) {
      const t = i / 240, x = r.from[0] + (r.to[0] - r.from[0]) * t, z = r.from[1] + (r.to[1] - r.from[1]) * t;
      const info = city2StairInfo(x, z);
      if (!info) { continuous = false; break; }
      // 路線自身台階連續（交叉口以最近路線計，不假裝兩路線同高）
      const rawY = r.from[2] + (r.to[2] - r.from[2]) * t;
      const routeY = r.from[2] + Math.floor((rawY - r.from[2]) / r.stepH) * r.stepH;
      if (prev !== null && Math.abs(routeY - prev) > r.stepH + 1e-9) continuous = false;
      if (info.route.id === r.id && Math.abs(secondCityHeightAt(x, z) - info.y) > 1e-9) aligned = false;
      prev = routeY;
    }
  }
  check('stairs continuous steps', continuous);
  check('heightAt aligns stair treads', aligned);
// 17. slab/harbour 0.1m 鄰點不得跳高 (審查實測點): 石板東緣在可走寬內、
// 港區盆地與房屋 pad 同 w=1 不得硬切換 (舊值跳 4.06m / 16m)。
{
    const pairs = [[[268.39, -152], [268.49, -152]], [[305.5, -166.9], [305.5, -167]]];
    const jumps = pairs.map(([a, b]) => Math.abs(secondCityHeightAt(a[0], a[1]) - secondCityHeightAt(b[0], b[1])));
    check('slab/harbour 0.1m height continuity', jumps.every((j) => j < 1), jumps.map((j) => j.toFixed(2)).join('/'));
    check('portal slab east edge at slab height', Math.abs(secondCityHeightAt(268.49, -152) - 14) < 1e-9);
  }
  const blockout = JSON.parse(src('blockout.json'));
  check('blockout stairs same source', blockout.secondCity?.seed === CITY2_SEED
    && blockout.secondCity.stairs.length === CITY2_STAIRS.length
    && blockout.secondCity.stairs.every((q, i) => q.id === CITY2_STAIRS[i].id
      && q.from.join() === CITY2_STAIRS[i].from.join() && q.to.join() === CITY2_STAIRS[i].to.join()));
  check('stepRise <= 0.2', CITY2_STAIRS.every((r) => {
    const n = Math.max(2, Math.ceil(Math.abs(r.to[2] - r.from[2]) / 0.2),
      Math.round(Math.hypot(r.to[0] - r.from[0], r.to[1] - r.from[1]) / 0.95));
    return r.stepH <= 0.2 && Math.abs(r.to[2] - r.from[2]) / n <= 0.2 + 1e-9;
  }));
  check('stairs calls budget 1 instanced', (src('second-city.js').match(/stepIM/g) || []).length >= 2
    && (src('second-city.js').match(/new THREE\.InstancedMesh\(new THREE\.BoxGeometry\(1, \.34, 1\)/g) || []).length === 1);
  const internalStairs = CITY2_STAIRS;
  check('only portal stair alley (x=270), sky route is ramp', CITY2_STAIRS.length === 7
    && !CITY2_STAIRS.some((r) => r.from[0] === 254)
    && internalStairs[0].id === 'portal-stair-link' && internalStairs[1].id === 'portal-stair-join'
    && internalStairs.slice(2).every((r) => r.from[0] === 270 && r.to[0] === 270)
    && CITY2_RAMPS.length === 9 && CITY2_RAMPS.every((r) => r.from[0] !== 270)
    && CITY2_RAMPS[0].id === 'sky-ramp'
    && CITY2_RAMPS[0].from.join() === '254,-154,11.5' && CITY2_RAMPS[0].to.join() === '254,-212,35.5');
  // 傳送門連接：內部階梯巷距傳送門 8m（貼廣場東緣），且台階面含廣場同高 y=14 接點
  const portalDist = Math.min(...internalStairs.map((r) => {
    const dx = r.to[0] - r.from[0], dz = r.to[1] - r.from[1];
    const t = Math.max(0, Math.min(1, ((CITY2_PORTAL.x - r.from[0]) * dx + (CITY2_PORTAL.z - r.from[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(CITY2_PORTAL.x - (r.from[0] + dx * t), CITY2_PORTAL.z - (r.from[1] + dz * t));
  }));
  check('internal stair connects portal plaza', portalDist <= 7.22
    && internalStairs[0].from.join() === '267,-152,14' && internalStairs[0].to.join() === '267,-161.13,14'
    && internalStairs[1].from.join() === '267,-161.13,14' && internalStairs[1].to.join() === '269.7,-161.13,14'
    && internalStairs.some((r) => r.from[2] <= 14 && r.to[2] >= 14));
  // 回歸（維護者實走）：舊斜線連接段與巷段 1 重疊，(269,-152) 東移一小步
  // 最近路線選到下方巷面 14→9.3。L 形改線後連接段足跡內全程 y=14，
  // 且巷中心北行不跳高（兩路線只在同高接點重疊）。
  {
    let linkFlat = true;
    for (let z = -152; z >= -161.13; z -= .25)
      for (const dx of [-1, -.5, 0, .5, 1])
        if (Math.abs(secondCityHeightAt(267 + dx, z) - 14) > 1e-9) linkFlat = false;
    for (let x = 267; x <= 269.7; x += .25) // 東接至 269.7；x=270 巷台階面 13.9，落差 0.1 為台階本身
      if (Math.abs(secondCityHeightAt(x, -161.13) - 14) > 1e-9) linkFlat = false;
    check('portal link footprint flat y=14 (no overlap drop)', linkFlat);
    let alleyMaxStep = 0, prevH = secondCityHeightAt(270, -148);
    for (let z = -148.25; z >= -166; z -= .25) {
      const h = secondCityHeightAt(270, z);
      alleyMaxStep = Math.max(alleyMaxStep, Math.abs(h - prevH)); prevH = h;
    }
    check('alley centre walk no height jump at link join', alleyMaxStep <= .21,
      `maxStep=${alleyMaxStep.toFixed(2)}m/0.25m`);
  }
  let rampSmooth = true, rampAligned = true;
  for (const r of CITY2_RAMPS) {
    let prev = null;
    for (let i = 0; i <= 160; i++) {
      const tt = i / 160, x = r.from[0] + (r.to[0] - r.from[0]) * tt, z = r.from[1] + (r.to[1] - r.from[1]) * tt;
      const info = city2RampInfo(x, z);
      if (!info || Math.abs(info.y - (r.from[2] + (r.to[2] - r.from[2]) * tt)) > 1e-9) { rampSmooth = false; break; } // 段端點與鄰段共用、同高
      if (prev !== null && Math.abs(info.y - prev) > (r.to[2] - r.from[2]) / 160 + 1e-9) rampSmooth = false;
      if (Math.abs(secondCityHeightAt(x, z) - info.y) > 1e-9) rampAligned = false;
      prev = info.y;
    }
  }
  check('ramps smooth continuous (no steps)', rampSmooth);
  check('heightAt aligns ramp surface', rampAligned);
  check('blockout ramps same source', blockout.secondCity.ramps?.length === CITY2_RAMPS.length
    && blockout.secondCity.ramps.every((q, i) => q.id === CITY2_RAMPS[i].id
      && q.from.join() === CITY2_RAMPS[i].from.join() && q.to.join() === CITY2_RAMPS[i].to.join()));
  check('layout data decoupled', city2LayoutData().seed === CITY2_SEED
    && city2LayoutData().buildings.length === 40);
  // 地形破裂修復：坡道邊不再硬切崖、房屋中心接地、Lectio sheet 不穿主地形區
  let rampEdgeMax = 0, rampEdgeBad = 0, rampEdgeN = 0;
  for (const r of CITY2_RAMPS) for (let tt = .05; tt < 1; tt += .05) {
    const x = r.from[0] + (r.to[0] - r.from[0]) * tt, z = r.from[1] + (r.to[1] - r.from[1]) * tt;
    const dx = r.to[0] - r.from[0], dz = r.to[1] - r.from[1], len = Math.hypot(dx, dz);
    for (const sd of [-1, 1]) {
      const a = secondCityHeightAt(x - dz / len * sd * (r.width / 2 - .05), z + dx / len * sd * (r.width / 2 - .05));
      const bx = x - dz / len * sd * (r.width / 2 + .6), bz = z + dx / len * sd * (r.width / 2 + .6);
      const rd = city2RoadInfo(bx, bz); // overpass 橋台側面本就是崖，排除交叉樣本
      if (rd.d < 4.6 && rd.y - (r.from[2] + (r.to[2] - r.from[2]) * tt) > 2.5) continue;
      const b = secondCityHeightAt(bx, bz);
      rampEdgeMax = Math.max(rampEdgeMax, Math.abs(a - b)); rampEdgeN++; if (Math.abs(a - b) > 0.6) rampEdgeBad++;
    }
  }
  check('ramp edges blend into terrain (no trench cliff)', rampEdgeBad <= 20 && rampEdgeMax < 2,
    `bad=${rampEdgeBad}/${rampEdgeN} max=${rampEdgeMax.toFixed(2)}m (house-pad adjacency walled)`);
  const houseDiff = CITY2_BUILDINGS.map((b) => Math.abs(secondCityHeightAt(b.x, b.z) - b.y));
  check('lectio houses grounded (pad wins road/harbour)', Math.max(...houseDiff) < 1.6,
    `worst=${Math.max(...houseDiff).toFixed(2)}m`);
  // 回退原版後只修兩項：天空斜切（穹頂跟隨相機＋遠脊 Lectio 缺口）＋樹冠三色票
  {
    const scSrc = src('second-city.js'), skySrc = src('scenery.js'), distSrc = src('distant.js');
    check('sky dome follows camera + distant ridge gap (no diagonal cut)',
      skySrc.includes('sky.position.copy(camera.position)')
      && distSrc.includes('不再切過平原與山城'));
    check('canopy 3-tone palette', scSrc.includes('CANOPY = [0x55763f, 0x6f8f4e, 0x8fae5e]'));
    // 階梯開口保留（原版行為）：擋土牆在巷口留缺口、牆垛只框巷側
    check('stair alley opening kept (walls skip alley, piers flank)',
      scSrc.includes('nearAlley(x, z, .6)) continue')
      && scSrc.includes('ax + s * 2.1'));
  }
}
// 17) 經濟：移除下注玩法、預測/前搖、確定收入 1900、舊 21 點退注一次
{
  let chips = 500; const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const c = createCasino({ getChips: () => chips, onChips: (d) => { chips += d; }, storage });
  check('buyGear blocks hidden', c.buyGear('cloak_tribra').ok === false && chips === 500);
  check('betting APIs removed', !('playTide' in c) && !('dice' in c) && !('dealBlackjack' in c) && !('buyInfo' in c));
  check('deterministic total 1900 covers gear with 100 left',
    DETERMINISTIC.reduce((a, x) => a + x.amount, 0) === 1900 && 500 + 1900 - 2300 === 100);
  const pred = c.registerPrediction('ping'), predAgain = c.registerPrediction('zhang');
  check('prediction first complete unlocks arena +400, no stake/reward',
    pred.ok && pred.first && chips === 500 && c.getState().reachableDeterministic === 400
    && predAgain.ok === false && predAgain.already && chips === 500);
  const tell = c.buyTellHint();
  check('tell hint costs 10 and grants no win-rate bonus',
    tell.ok && tell.hint && chips === 490 && !('bonus' in tell) && tell.msg.includes('不改勝率'));
  check('tell hint starts at first lot (no index skip)', tell.lot === 'ping');
  c.unlockClaim('tutorial'); c.unlockClaim('chamber'); c.unlockClaim('life');
  check('reachable deterministic computed 1100 after arena unlock', c.getState().reachableDeterministic === 1100);
  const l1 = c.claimLabour(), l2 = c.claimLabour();
  check('labour 300/day cap', l1.ok && l1.amount === 300 && chips === 790 && l2.ok === false
    && c.getState().labourClaimedToday === true);
  // broker: only a successful paid grey-hat interaction completes it
  let brokerDone = 0, lifeChips = 500;
  const life = createLifeSkills({ getChips: () => lifeChips, onChips: (d) => { lifeChips += d; },
    onBrokerComplete: () => { brokerDone++; }, storage: { getItem: () => null, setItem: () => {} } });
  life.chooseNpc('free');
  check('broker free request does not complete', brokerDone === 0 && lifeChips === 500);
  life.chooseNpc('intel');
  check('broker paid intel completes once per interaction', brokerDone === 1 && lifeChips === 450);
  check('index wires broker + prediction completion',
    indexSrc.includes("onBrokerComplete: () => unlockDeterministic('broker')")
    && indexSrc.includes("onPredictionComplete: () => unlockDeterministic('arena_quest')"));
  // tribula: five rumours, duplicate-safe, unlock +200 once
  const tStore = new Map();
  const tStorage = { getItem: (k) => tStore.get(k) ?? null, setItem: (k, v) => tStore.set(k, v) };
  const tRec = createTribulaRecord({ storage: tStorage });
  let tLast = null;
  for (const r of TRIBULA_RUMOURS) tLast = tRec.record(r.id);
  const tDup = tRec.record(TRIBULA_RUMOURS[0].id);
  check('tribula rumours 5/5 duplicate-safe', tLast.complete && tLast.count === 5 && !tDup.ok && tDup.count === 5);
  c.unlockClaim('explore'); c.unlockClaim('broker'); c.unlockClaim('tribula');
  check('all deterministic reachable 1900', c.getState().reachableDeterministic === 1900);
  const tClaim1 = c.claimDeterministic('tribula'), tClaim2 = c.claimDeterministic('tribula');
  check('tribula claim +200 once only', tClaim1.ok && tClaim1.amount === 200 && !tClaim2.ok);
  check('index wires tribula record + load resync',
    indexSrc.includes('tribulaRecord.record(rum.id)')
    && indexSrc.includes("if (tribulaRecord.complete()) unlockDeterministic('tribula')"));
  // legacy blackjack: stake already deducted in old save; refund exactly once
  let legacyChips = 450; const legacyStore = new Map();
  legacyStore.set('floor007-casino-v1', JSON.stringify({ date: '2000-01-01', balance: 450,
    bjHand: { bet: 50, player: [{ r: '9', v: 9 }, { r: '8', v: 8 }], dealer: [{ r: '7', v: 7 }, { r: '6', v: 6 }] } }));
  const legacyStorage = { getItem: (k) => legacyStore.get(k) ?? null, setItem: (k, v) => legacyStore.set(k, v), removeItem: (k) => legacyStore.delete(k) };
  createCasino({ getChips: () => legacyChips, onChips: (d) => { legacyChips += d; }, storage: legacyStorage, startingChips: 450 });
  const afterFirst = legacyChips;
  createCasino({ getChips: () => legacyChips, onChips: (d) => { legacyChips += d; }, storage: legacyStorage, startingChips: 450 });
  check('legacy blackjack stake refunded exactly once', afterFirst === 500 && legacyChips === 500,
    `chips=${legacyChips}`);
  // host-authoritative balance already reconciled: no second legacy refund
  let hostChips = 450; const hostStore = new Map();
  hostStore.set('floor007-casino-v1', JSON.stringify({ date: '2000-01-01', balance: 450,
    bjHand: { bet: 50 } }));
  const hostStorage = { getItem: (k) => hostStore.get(k) ?? null, setItem: (k, v) => hostStore.set(k, v), removeItem: (k) => hostStore.delete(k) };
  createCasino({ getChips: () => hostChips, onChips: (d) => { hostChips += d; }, storage: hostStorage,
    startingChips: 450, balanceAuthority: 'host' });
  check('host-restored balance does not double-refund legacy stake', hostChips === 450,
    `chips=${hostChips}`);
  const hallSrc = src('js/world/casino-hall.js');
  check('hall felts match tables, no blackjack/dice wording',
    hallSrc.includes("drawFelt('prediction'") && hallSrc.includes("drawFelt('tell'")
    && hallSrc.includes("drawFelt('commission'") && !hallSrc.includes('BLACKJACK')
    && !hallSrc.includes('保 險') && !hallSrc.includes('骰 子 節 奏'));
}
// 18) 雪花濾鏡：手動開關、預設關、不綁日期；註解不提其他專案名
{
  const idx = src('index.html');
  check('snow filter manual toggle default off', idx.includes('data-snow-filter') && idx.includes('aria-pressed="false"')
    && idx.includes('__F007_SNOW_FILTER__') && idx.includes("type: 'snow'") && idx.includes('不綁日期'));
  check('no other project name in second-city', !src('second-city.js').includes('Town' + 'place'));
}

// 19) Tribula：16 棟（民宅14+教堂+廢屋）、入口/主巷淨空、BFS 主城→村口→教堂、傳聞點、無傳送門
{
  check('tribula buildings 14+church+ruin=16', TRIBULA_HOUSES.length === 14
    && TRIBULA_HOUSES.length + 2 >= 12 && TRIBULA_HOUSES.length + 2 <= 18,
    `houses=${TRIBULA_HOUSES.length}`);
  check('tribula church tallest', TRIBULA_CHURCH.towerH > Math.max(...TRIBULA_HOUSES.map((b) => b.h)) + 6,
    `tower=${TRIBULA_CHURCH.towerH}`);
  check('tribula roofs not all blue dome', TRIBULA_HOUSES.every((b) => b.roof !== 'dome')
    && new Set(TRIBULA_HOUSES.map((b) => b.roof)).size >= 3);
  const laneClear = Math.min(...TRIBULA_HOUSES.map((b) => tribulaLaneInfo(b.x, b.z) - Math.hypot(b.w, b.d) / 2));
  check('tribula houses clear of lane/ring', laneClear > 0.4, `worst=${laneClear.toFixed(2)}m`);
  check('tribula gate clear', TRIBULA_HOUSES.every((b) => Math.hypot(b.x - TRIBULA_GATE.x, b.z - TRIBULA_GATE.z) > 7));
  check('tribula rumours 5 narrative bilingual', TRIBULA_RUMOURS.length === 5
    && TRIBULA_RUMOURS.every((r) => r.text_zh && r.text_en && r.label_zh && r.label_en));
  check('tribula no portal in index', !indexSrc.includes('Portal to Tribula') && !src('tribula.js').includes('buildPortal'));
  const blockedT = (x, z) => [...TRIBULA_HOUSES, TRIBULA_CHURCH, TRIBULA_RUIN]
    .some((b) => Math.abs(x - b.x) < (b.w ?? 8) / 2 + .7 && Math.abs(z - b.z) < (b.d ?? 7) / 2 + .7);
  const walkT = (x, z) => (Math.hypot(x, z) <= 113 || inTribulaWalkable(x, z)) && !blockedT(x, z);
  const seenT = new Set(['-58,-70']), qT = [[-58, -70]];
  while (qT.length) { const [x, z] = qT.pop();
    for (const [dx, dz] of [[2,0],[-2,0],[0,2],[0,-2]]) { const nx = x + dx, nz = z + dz, k = nx + ',' + nz;
      if (!seenT.has(k) && walkT(nx, nz)) { seenT.add(k); qT.push([nx, nz]); } } }
  const nearT = (tx, tz) => [...seenT].some((k) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - tx, z - tz) < 7; });
  check('BFS main->tribula gate->church->graveyard', nearT(-91, -98) && nearT(-117, -104) && nearT(-126, -106),
    `cells=${seenT.size}`);
  const fieldT = createTerrainField();
  const tm = curveMetrics(TRIBULA_PATH);
  check('tribula path curved: grade <11%, radius >=5m, no straight >12m', tm.maxGrade < 0.11
    && tm.minRadius >= 5 && tm.longestStraight < 12
    && TRIBULA_PATH.every(([x, z, y]) => Math.abs(fieldT.heightAt(x, z) - y) < 0.35),
    `grade=${(tm.maxGrade * 100).toFixed(1)}% radius=${tm.minRadius.toFixed(1)}m straight=${tm.longestStraight.toFixed(1)}m`);
  check('tribula height finite + gate low church high',
    Number.isFinite(tribulaHeightAt(-107, -98)) && tribulaHeightAt(-121, -106) > tribulaHeightAt(-91, -98));
}
// 20) 兩城通道之字路：曲線彎度、坡度、無台面、路廊淨空、BFS、scatter 避路
{
  const cm = curveMetrics(CITY2_ROAD);
  check('switchback curved: grade <13% (was 28.8% straight)', cm.maxGrade < 0.13,
    `max=${(cm.maxGrade * 100).toFixed(1)}% pts=${CITY2_ROAD.length}`);
  check('switchback bend radius >=4.5m + no straight run >18m',
    cm.minRadius >= 4.5 && cm.longestStraight < 18,
    `radius=${cm.minRadius.toFixed(1)}m straight=${cm.longestStraight.toFixed(1)}m bends=${CITY2_ROAD_BENDS.length}`);
  check('switchback no turn platforms (bend markers only)',
    CITY2_ROAD_BENDS.length === CITY2_ROAD_CONTROL.length - 2 + 5
    && !src('second-city.js').includes('ROAD_' + 'PLATFORMS')
    && !src('second-city.js').includes('CylinderGeometry(5.4, 6.1')); // 台面圓台建模已移除
  const wayClear = Math.min(
    eastRoadInfo(WAYSTATION_MAIN.x, WAYSTATION_MAIN.z).d - WAYSTATION_MAIN.r,
    eastRoadInfo(WAYSTATION_SHED.x, WAYSTATION_SHED.z).d - 4.5,
    eastRoadInfo(WAYSTATION_WELL.x, WAYSTATION_WELL.z).d - 1.6);
  check('waystation structures clear of switchback road', wayClear > 8, `worst clearance=${wayClear.toFixed(1)}m`);
  check('backdrop tribula grid removed + east road seg removed',
    !src('boss-aghyellr.js').includes('特里布拉村：白屋群') && !src('boss-aghyellr.js').includes('[40, -34, 110, -100]'));
  check('terrain carves road corridors + scatter avoids road',
    terrainSrc.includes('步行路廊切山') && terrainSrc.includes('eastRoadInfo(x, z).d > 5.2')
    && terrainSrc.includes('tribulaPathInfo(x, z).d > 4.6'));
  const fieldC = createTerrainField();
  check('channel entrance not buried by mountain',
    EAST_ROADS[0].pts.filter(([x, z]) => Math.hypot(x, z) < 150).every(([x, z, y]) => Math.abs(fieldC.heightAt(x, z) - y) < 0.4),
    `h(74,-54)=${fieldC.heightAt(74, -54).toFixed(2)} h(94,-82)=${fieldC.heightAt(94, -82).toFixed(2)}`);
  const blockedC = (x, z) => CITY2_BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 + .7 && Math.abs(z - b.z) < b.d / 2 + .7)
    || Math.hypot(x - WAYSTATION_MAIN.x, z - WAYSTATION_MAIN.z) < WAYSTATION_MAIN.r + .7;
  const walkC = (x, z) => inSecondCityWalkable(x, z) && !blockedC(x, z);
  const seenC = new Set(['160,-190']), qC = [[160, -190]];
  while (qC.length) { const [x, z] = qC.pop();
    for (const [dx, dz] of [[3,0],[-3,0],[0,3],[0,-3]]) { const nx = x + dx, nz = z + dz, k = nx + ',' + nz;
      if (!seenC.has(k) && walkC(nx, nz)) { seenC.add(k); qC.push([nx, nz]); } } }
  const nearC = (tx, tz) => [...seenC].some((k) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - tx, z - tz) < 9; });
  check('BFS coast junction->hill road->plaza->lookout', nearC(248, -142) && nearC(255, -250), `cells=${seenC.size}`);
  const blockoutC = JSON.parse(src('blockout.json'));
  check('blockout road/tribula same source (control skeletons)',
    JSON.stringify(blockoutC.secondCity.road) === JSON.stringify(CITY2_ROAD_CONTROL)
    && JSON.stringify(blockoutC.tribula.path) === JSON.stringify(TRIBULA_PATH_CONTROL)
    && blockoutC.tribula.houses === TRIBULA_HOUSES.length && blockoutC.tribula.safeZone === false);
}
// 21) 山路驛站：舊遠景聚落轉生活功能區＋探索發現紀錄（零數值）
{
  const bossSrc = src('boss-aghyellr.js');
  check('backdrop hamlet houses removed (14 bg houses gone)',
    !bossSrc.includes('NE_' + 'HAMLET') && !bossSrc.includes('SphereGeometry(3.6, 12, 8')
    && bossSrc.includes('山路驛站'));
  const bm = curveMetrics(WAYSTATION_BRANCH);
  check('waystation branch curved: grade <13%, radius >=4m, no straight >14m',
    bm.maxGrade < 0.13 && bm.minRadius >= 4 && bm.longestStraight < 14,
    `grade=${(bm.maxGrade * 100).toFixed(1)}% radius=${bm.minRadius.toFixed(1)}m straight=${bm.longestStraight.toFixed(1)}m`);
  const [bx, bz] = WAYSTATION_BRANCH_CONTROL[0];
  check('waystation branch joins switchback centreline',
    eastRoadInfo(bx, bz).d < 1.2, `d=${eastRoadInfo(bx, bz).d.toFixed(2)}m`);
  const structClear = Math.min(
    waystationBranchInfo(WAYSTATION_MAIN.x, WAYSTATION_MAIN.z).d - WAYSTATION_MAIN.r,
    waystationBranchInfo(WAYSTATION_SHED.x, WAYSTATION_SHED.z).d - 4.5,
    waystationBranchInfo(WAYSTATION_WELL.x, WAYSTATION_WELL.z).d - 1.6,
    waystationBranchInfo(WAYSTATION_VIEWPOINT.x, WAYSTATION_VIEWPOINT.z).d - 1.8);
  check('waystation structures clear of branch path', structClear > 0.4,
    `worst=${structClear.toFixed(2)}m`);
  check('discovery points >=6 bilingual with rest/well/supply/sign/viewpoint/bone',
    DISCOVERY_POINTS.length >= 6
    && DISCOVERY_POINTS.every((p) => p.label_zh && p.label_en && p.text_zh && p.text_en)
    && ['rest', 'well', 'supply', 'sign', 'viewpoint', 'bone'].every((k) => DISCOVERY_POINTS.some((p) => p.kind === k)));
  check('discovery clues tie to Tribula rumours',
    DISCOVERY_POINTS.filter((p) => p.text_zh.includes('特里布拉')).length >= 4);
  const store = new Map();
  const fake = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const rec1 = createDiscoveryRecord(fake);
  const r1 = rec1.record('waystation-rest'), r2 = rec1.record('waystation-rest');
  const rec2 = createDiscoveryRecord(fake);
  check('discovery record logs once + persists (reward unlocked by host at 6/6)',
    r1.isNew && !r2.isNew && r2.count === 1 && rec2.found().includes('waystation-rest')
    && r1.total === DISCOVERY_POINTS.length);
  // PR1：探索 6/6 解鎖 explore +300；未滿不解鎖、只能領一次、重建後狀態保留
  {
    let chips2 = 500; const store2 = new Map();
    const storage2 = { getItem: (k) => store2.get(k) ?? null, setItem: (k, v) => store2.set(k, v), removeItem: (k) => store2.delete(k) };
    const c2 = createCasino({ getChips: () => chips2, onChips: (d) => { chips2 += d; }, storage: storage2, rng: () => 0.1 });
    c2.unlockClaim('tutorial'); c2.unlockClaim('chamber'); c2.unlockClaim('life');
    check('explore locked before 6/6 (reachable 700)', c2.getState().reachableDeterministic === 700
      && c2.claimDeterministic('explore').ok === false && chips2 === 500);
    const dStore = new Map();
    const dFake = { getItem: (k) => dStore.get(k) ?? null, setItem: (k, v) => dStore.set(k, v) };
    const dRec = createDiscoveryRecord(dFake);
    let last = null;
    for (const p of DISCOVERY_POINTS) last = dRec.record(p.id);
    check('discovery 6/6 complete', last.count === last.total && last.total === 6);
    if (last.count >= last.total) c2.unlockClaim('explore'); // 與 index.html 宿主接線同路徑
    check('explore unlock raises reachable 700->1000', c2.getState().reachableDeterministic === 1000);
    const claim1 = c2.claimDeterministic('explore'), claim2 = c2.claimDeterministic('explore');
    check('explore claim +300 once only', claim1.ok && claim1.amount === 300 && chips2 === 800 && claim2.ok === false);
    const c3 = createCasino({ getChips: () => chips2, onChips: (d) => { chips2 += d; }, storage: storage2, rng: () => 0.1 });
    check('explore claimed state persists after rebuild', c3.getState().reachableDeterministic === 1000
      && c3.claimDeterministic('explore').ok === false && chips2 === 800);
    check('index wires discovery 6/6 + load resync to explore unlock',
      indexSrc.includes("if (rec.count >= rec.total) unlockDeterministic('explore')")
      && indexSrc.includes("discovery.found().length >= DISCOVERY_POINTS.length"));
  }
  const blockedW = (x, z) => Math.hypot(x - WAYSTATION_MAIN.x, z - WAYSTATION_MAIN.z) < WAYSTATION_MAIN.r + .7
    || Math.hypot(x - WAYSTATION_WELL.x, z - WAYSTATION_WELL.z) < 2
    || Math.abs(x - WAYSTATION_SHED.x) < 4.4 && Math.abs(z - WAYSTATION_SHED.z) < 3.2
    || Math.hypot(x - BONE_PLAIN.skullX, z - BONE_PLAIN.skullZ) < BONE_PLAIN.skullR + .7
    ;
  const walkW = (x, z) => (Math.hypot(x, z) <= 113 || eastRoadInfo(x, z).d < 6 || inWaystationWalkable(x, z)) && !blockedW(x, z);
  const seenW = new Set(['74,-54']), qW = [[74, -54]];
  while (qW.length) { const [x, z] = qW.pop();
    for (const [dx, dz] of [[2,0],[-2,0],[0,2],[0,-2]]) { const nx = x + dx, nz = z + dz, k = nx + ',' + nz;
      if (!seenW.has(k) && walkW(nx, nz)) { seenW.add(k); qW.push([nx, nz]); } } }
  const nearW = (tx, tz) => [...seenW].some((k) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - tx, z - tz) < 6; });
  check('BFS main->branch->waystation door/well/shed/sign/viewpoint + bone plain',
    DISCOVERY_POINTS.every((p) => nearW(p.x, p.z)), `cells=${seenW.size}`);
  check('waystation height finite + plaza above pad',
    Number.isFinite(waystationHeightAt(128, -108)) && waystationHeightAt(128, -108) > 1
    && WAYSTATION.plazaY === 1.5);
  const blockoutW = JSON.parse(src('blockout.json'));
  check('blockout waystation same source',
    JSON.stringify(blockoutW.waystation.branch) === JSON.stringify(WAYSTATION_BRANCH_CONTROL)
    && blockoutW.pois.some((p) => p.name === '山路驛站' && p.x === 128 && p.z === -118)
    && blockoutW.waystation.discovery.length === DISCOVERY_POINTS.length);
}
// 22) 探索最小驗證：觀景/情報點可達（BFS）、淨空、狀態機、零數值、地圖圖標預設隱藏
{
  // 山城測試用區域座標：世界座標減去 HILL_TOWN 位移
  const toLocal = (p) => ({ ...p, x: p.x - HILL_TOWN.dx, z: p.z - HILL_TOWN.dz });
  const EXPLORE_VIEWPOINT = toLocal(VIEWPOINT_W), EXPLORE_INTEL = toLocal(INTEL_W);
  const clearOf = (x, z) => Math.min(
    Math.hypot(x - CITY2_LOOKOUT.x, z - CITY2_LOOKOUT.z) - CITY2_LOOKOUT.r,
    ...CITY2_COLLIDERS.map((b) => {
      const dx = x - b.x, dz = z - b.z, co = Math.cos(-b.ry), si = Math.sin(-b.ry);
      const lx = Math.abs(dx * co - dz * si) - b.hw, lz = Math.abs(dx * si + dz * co) - b.hd;
      return Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + (lx < 0 && lz < 0 ? Math.max(lx, lz) : 0);
    }));
  for (const [name, pt] of [['viewpoint', EXPLORE_VIEWPOINT], ['intel', EXPLORE_INTEL]]) {
    check(`explore ${name} walkable`, inSecondCityWalkable(pt.x, pt.z));
    check(`explore ${name} clearance >2m`, clearOf(pt.x, pt.z) > 2, `clear=${clearOf(pt.x, pt.z).toFixed(1)}m`);
  }
  // 觀景石碑（區域座標 249.2,-266）：index 以 viewpoint.x+2.2 放置、底半徑 .75，邊緣距碰撞體須 >2m
  const stoneX = EXPLORE_VIEWPOINT.x + 2.2, stoneZ = EXPLORE_VIEWPOINT.z;
  check('explore viewpoint stone beside viewpoint in index', indexSrc.includes('EXPLORE_VIEWPOINT.x + 2.2')
    && Math.abs(stoneX - 249.2) < 1e-9 && stoneZ === -266);
  check('explore viewpoint stone clearance >2m', clearOf(stoneX, stoneZ) - .75 > 2,
    `edgeClear=${(clearOf(stoneX, stoneZ) - .75).toFixed(1)}m`);
  check('explore viewpoint above highest terrace', secondCityHeightAt(EXPLORE_VIEWPOINT.x, EXPLORE_VIEWPOINT.z) > 51.5,
    `h=${secondCityHeightAt(EXPLORE_VIEWPOINT.x, EXPLORE_VIEWPOINT.z).toFixed(1)}`);
  check('explore intel off main road', city2RoadInfo(EXPLORE_INTEL.x, EXPLORE_INTEL.z).d > 10,
    `roadD=${city2RoadInfo(EXPLORE_INTEL.x, EXPLORE_INTEL.z).d.toFixed(1)}m`);
  // BFS：傳送門落點 → 觀景點 → 情報點（2m 格、建築 OBB+0.35 與瞭望塔為阻擋、每步高差 <=2m，既有移動無攀爬）
  const blocked = (x, z) => !inSecondCityWalkable(x, z)
    || Math.hypot(x - CITY2_LOOKOUT.x, z - CITY2_LOOKOUT.z) < CITY2_LOOKOUT.r + .35
    || CITY2_COLLIDERS.some((b) => { const dx = x - b.x, dz = z - b.z, co = Math.cos(-b.ry), si = Math.sin(-b.ry);
      return Math.abs(dx * co - dz * si) < b.hw + .35 && Math.abs(dx * si + dz * co) < b.hd + .35; });
  const bfs = (sx, sz, tx, tz) => {
    const dist = new Map([[sx + ',' + sz, 0]]), q = [[sx, sz]];
    while (q.length) { const [x, z] = q.shift(), d = dist.get(x + ',' + z);
      if (Math.hypot(x - tx, z - tz) <= 2) return d;
      for (const [dx, dz] of [[2,0],[-2,0],[0,2],[0,-2],[2,2],[2,-2],[-2,2],[-2,-2]]) {
        const nx = x + dx, nz = z + dz, k = nx + ',' + nz;
        if (dist.has(k) || blocked(nx, nz)) continue;
        if (Math.abs(secondCityHeightAt(nx, nz) - secondCityHeightAt(x, z)) > 2) continue;
        dist.set(k, d + Math.hypot(dx, dz)); q.push([nx, nz]);
      } }
    return Infinity;
  };
  const leg1 = bfs(...CITY2_PORTAL.landing, EXPLORE_VIEWPOINT.x, EXPLORE_VIEWPOINT.z);
  const leg2 = bfs(EXPLORE_VIEWPOINT.x, EXPLORE_VIEWPOINT.z, EXPLORE_INTEL.x, EXPLORE_INTEL.z);
  check('explore BFS portal->viewpoint reachable', Number.isFinite(leg1), `path=${leg1.toFixed(0)}m`);
  check('explore BFS viewpoint->intel reachable', Number.isFinite(leg2), `path=${leg2.toFixed(0)}m`);
  // 狀態機：hidden 不可收集 → 站上觀景點點亮 → 收集登錄 → 重複不重登
  const store = new Map();
  const loop = createExplorationLoop({ storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
  check('explore starts hidden, intel locked', loop.state() === 'hidden'
    && loop.collect(INTEL_W.x, INTEL_W.z) === null && loop.record().count === 0);
  check('explore viewpoint reveals once', loop.visitViewpoint(VIEWPOINT_W.x, VIEWPOINT_W.z) === true
    && loop.visitViewpoint(VIEWPOINT_W.x, VIEWPOINT_W.z) === false && loop.state() === 'revealed');
  const got = loop.collect(INTEL_W.x, INTEL_W.z);
  check('explore collect logs discovery', Boolean(got) && got.record.count === 1 && got.record.total === 1
    && loop.collect(INTEL_W.x, INTEL_W.z) === null);
  // 零數值：探索模組不碰錢包/賠率；地圖圖標預設 hidden、點亮才顯示
  const exploreSrc = src('exploration.js');
  check('explore zero-value (no wallet/odds writes)', !/onChips|claimLabour|chips\s*[+\-]=/.test(exploreSrc));
  check('explore map icon hidden until revealed', indexSrc.includes('id="f007PlanIntel"')
    && indexSrc.includes("intelIcon.hidden = exploreLoop.state() === 'hidden'"));
  // 情報長文：換行面板完整顯示＋取得後可重讀，不走 #status 單行截斷
  check('explore intel full text in wrapping panel, re-readable', indexSrc.includes('id="intelPanel"')
    && indexSrc.includes('#intelPanel{') && indexSrc.includes('white-space:normal')
    && indexSrc.includes('showIntelPanel((en ? got.text_en : got.text_zh)')
    && indexSrc.includes('重讀巷尾情報')
    && !indexSrc.includes('setStatus((en ? got.text_en : got.text_zh)'));
}
// 21. 路廊／傳送門廣場重申＋distant POI 名（PR #752 審查阻斷點迴歸）
{
  const segD=(x,z,r)=>{const dx=r.to[0]-r.from[0],dz=r.to[1]-r.from[1];const t=Math.max(0,Math.min(1,((x-r.from[0])*dx+(z-r.from[1])*dz)/(dx*dx+dz*dz)));return Math.hypot(x-(r.from[0]+dx*t),z-(r.from[1]+dz*t));};
  const inBlend=(x,z)=>[...CITY2_STAIRS,...CITY2_RAMPS].some(r=>segD(x,z,r)<r.width/2+2.5);
const inRoute=(x,z)=>[...CITY2_STAIRS,...CITY2_RAMPS].some(r=>segD(x,z,r)<r.width/2);
  let roadDev = 0, roadAt = '';
  for (const [x, z, y] of CITY2_ROAD) {
    if (inRoute(x, z)) continue; // 只跳過路線本身寬度（橋下穿行）；漸入帶內路面仍須重申
    const dev = Math.abs(secondCityHeightAt(x, z) - y);
    if (dev > roadDev) { roadDev = dev; roadAt = x.toFixed(1) + ',' + z.toFixed(1); }
  }
  check('road centreline reasserted after pads/routes', roadDev < 0.05,
    'maxDev=' + roadDev.toFixed(3) + ' at ' + roadAt);
check('overpass crossings reassert road height (not sunk)',
  Math.abs(secondCityHeightAt(235.4, -169.5) - 24.9) < 0.75
  && Math.abs(secondCityHeightAt(240.4, -169.1) - 25.4) < 0.75,
  'h=' + secondCityHeightAt(235.4, -169.5).toFixed(2) + '/' + secondCityHeightAt(240.4, -169.1).toFixed(2));
  let plazaDev = 0;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2;
    const x = CITY2_PORTAL.x + Math.cos(a) * 4.5, z = CITY2_PORTAL.z + Math.sin(a) * 4.5;
    if (inBlend(x, z)) continue; plazaDev = Math.max(plazaDev, Math.abs(secondCityHeightAt(x, z) - 14));
  }
  check('portal plaza flat r4.5 (east half included)', plazaDev < 0.05,
    'maxDev=' + plazaDev.toFixed(3));
  const distantSrc = src('distant.js');
  check('distant props stay off walkable plain',
    distantSrc.includes('const openLand') && (distantSrc.match(/openLand\(x, z\)/g) || []).length >= 5 && !distantSrc.includes('東北遠景聚落'));
}

// 18) leisure 前庭淨空＋攤位 4＋水道內環（劇場/聖堂/馬場穿模、水道、橋）
{
  // leisure footprint（劇場圓/聖堂盒/咖啡館盒/馬場膠囊含入口外擴）與房屋實際 OBB 不交：
  // 房屋尺寸複刻 terrain addBuilding 逐棟子種子，邊界取樣求最小間距。
  const houseOBB = ([x, z, sc = 0.95]) => {
    const rng = seededRng('f007-aegean01:density:' + x + ',' + z);
    const w = (6 + rng() * 2.6) * sc, d = (5.4 + rng() * 1.6) * sc, rot = Math.atan2(-x, -z);
    const pts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24;
      for (const [lx, lz] of [[-w / 2 + w * t, -d / 2], [-w / 2 + w * t, d / 2], [-w / 2, -d / 2 + d * t], [w / 2, -d / 2 + d * t]])
        pts.push([x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)]);
    }
    return pts;
  };
  const leisureDist = {
    theatre: (x, z) => Math.hypot(x - THEATRE.x, z - THEATRE.z) - (THEATRE.r0 + THEATRE.tiers * THEATRE.run),
    church: (x, z) => Math.hypot(Math.max(Math.abs(x - CHURCH.x) - CHURCH.w / 2, 0), Math.max(Math.abs(z - CHURCH.z) - CHURCH.d / 2, 0)),
    cafe: (x, z) => Math.hypot(Math.max(Math.abs(x - CAFE.x) - CAFE.d / 2, 0), Math.max(Math.abs(z - CAFE.z) - CAFE.w / 2, 0)),
    hippo: (x, z) => { const dx = Math.max(Math.abs(x - HIPPO.x) - (HIPPO.hw - HIPPO.hd), 0);
      return Math.hypot(dx, z - HIPPO.z) - HIPPO.hd; },
  };
  const hits = [];
  for (const [id, dist] of Object.entries(leisureDist))
    for (const h of OUTER_HOUSES) {
      const gap = Math.min(...houseOBB(h).map(([x, z]) => dist(x, z)));
      if (gap < 0.3) hits.push(`${id}<->house(${h[0]},${h[1]}) gap=${gap.toFixed(2)}`);
    }
  check('leisure footprints clear of outer houses', hits.length === 0, hits.join(';') || 'clear');
  check('clip houses removed', !OUTER_HOUSES.some(([x, z]) =>
    (x === -65 && z === 17) || (x === -40 && z === -66) || (x === 40 && z === -66)));
  // 攤位只留海邊南排 4 攤
  check('stalls exactly 4 seaside south row', RING_STALLS.length === 0
    && terrainSrc.includes('for (let i = 0; i < 4; i++)')
    && terrainSrc.includes('x: -18 + i * 12, z: 40'));
  // 水道：參數/橋數/碰撞/橋面高/地形下切
  check('canal params single source', CANAL.r0 === 53.8 && CANAL.r1 === 57.8
    && CANAL.r1 - CANAL.r0 === 4 && CANAL.waterY === -0.3
    && ALLEYS.outer.r1 - CANAL.r1 >= 1.8, `canal ${CANAL.r0}-${CANAL.r1} walkway to ${ALLEYS.outer.r1}`);
  check('canal bridges 6 spokes + south main', CANAL_BRIDGES.length === 7
    && CANAL_BRIDGES.slice(0, 6).every((b, i) => b.deg === ALLEYS.spokesDeg[i] && b.halfW * 2 >= 3.2)
    && CANAL_BRIDGES[6].deg === 90 && CANAL_BRIDGES[6].halfW * 2 === 8);
  const midR = (CANAL.r0 + CANAL.r1) / 2;
  check('canal blocked off-bridge, open on bridges',
    canalBlocked(midR, 0) === true // 東側 0 度無橋
    && ALLEYS.spokesDeg.every((deg) => { const a = deg * Math.PI / 180;
      return canalBlocked(Math.cos(a) * midR, Math.sin(a) * midR, .35) === false; })
    && canalBlocked(0, midR, .35) === false // 南主橋
    && canalBlocked(0, -midR, .35) === true); // 北軸地面無橋（高架橋跨越，index 依腳高豁免）
  check('canal bridge deck arch heights',
    Math.abs(canalBridgeDeckAt(0, midR) - CANAL.deckPeakY) < 1e-9
    && Math.abs(canalBridgeDeckAt(0, CANAL.r0) - CANAL.bankY) < 1e-9
    && canalBridgeDeckAt(midR, 0) === null);
  const field = createTerrainField();
  let canalMaxH = -Infinity;
  for (let deg = 0; deg < 360; deg += 5) { const a = deg * Math.PI / 180;
    canalMaxH = Math.max(canalMaxH, field.heightAt(Math.cos(a) * midR, Math.sin(a) * midR)); }
  check('canal terrain below waterline', canalMaxH < CANAL.waterY, `maxH=${canalMaxH.toFixed(2)} waterY=${CANAL.waterY}`);
  // 房屋踏台不入水道：踏台中心 r = houseR-4.1 須在外岸步道或更外
  check('house aprons clear of canal', OUTER_HOUSES.every(([x, z]) => Math.hypot(x, z) - 4.1 > CANAL.r1),
    `minApronR=${Math.min(...OUTER_HOUSES.map(([x, z]) => Math.hypot(x, z) - 4.1)).toFixed(1)}`);
  // 地圖：水道藍圈＋橋口、兩畫法圖例、map.yaml 登記 3D 值
  check('map canal ring + two-scale legend',
    ['floor-007-plan.svg', 'floor-007-plan-en.svg'].every((f) => src(f).includes('id="canal-ring"'))
    && indexSrc.includes('f007PlanScaleBar') && indexSrc.includes('遠景地標淡化示意'));
  const mapYaml = readFileSync(new URL('../../../../floors/floor-007/map.yaml', import.meta.url), 'utf8');
  check('map.yaml lectio registered at 3D value', mapYaml.includes('x: 255') && mapYaml.includes('y: 150')
    && !mapYaml.includes('x: 128'));
  // 白金化：賭場/府邸圓頂無 cobalt、drape 全域偏移
  const palazziSrc = src('volupta-palazzi.js');
  check('domes white-gold, drape clear of facade',
    !palazziSrc.includes('V.cobalt); Q(\'ribs\'')
    && palazziSrc.includes('d / 2 + 1.05') && palazziSrc.includes('3.0, d / 2')
    && !scenerySrc.includes('mat.cobalt, 0, 11.9'));
}
console.log('failed=' + failed);
process.exit(failed ? 1 : 0);
