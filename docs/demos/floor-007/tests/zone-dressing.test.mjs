// 分區藝術、庭院、路牌、霧層、首幀分批進場：只測純邏輯與接線，不需要瀏覽器。
import { readFileSync } from 'node:fs';
import { ZONE_ART, ENV_MAX_SAT, ACCENTS, saturation } from '../zone-art.js';
import { COURTYARDS, PENDING_COURTYARDS, COURTYARD_COLLIDERS, courtyardBoxes, courtyardRoute, courtyardWalls } from '../courtyards.js';
import { SIGNPOSTS, PLACES, STREET_PROPS, armYaw } from '../wayfinding.js';
import { TREE_PALACE_BAND, inTreePalaceBand, CLIFF_FALL } from '../map-sites.js';
import { TIDE_POOLS } from '../cliff-walk.js';
import { cliffInfo } from '../white-cliffs.js';
import { eastRoadInfo } from '../east-plain.js';
import { createWorldHeight } from '../world-height.js';
import { TRIBULA_COLLIDERS, TRIBULA_RUMOURS, BLACK_CLOAK_TRAVELLER } from '../tribula.js';
import { HILL_COLLIDERS } from '../second-city.js';
import { MIST, mistAt } from '../ground-mist.js';
import { stagePlan, STAGE } from '../staged-mount.js';
import { readsFar } from '../style-kit.js';

let failed = 0; const check = (n, ok, d = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n} ${d}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), html = read('index.html');
const inBox = (b, x, z, pad) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(-b.ry), s = Math.sin(-b.ry); return Math.abs(dx * c - dz * s) < b.hw + pad && Math.abs(dx * s + dz * c) < b.hd + pad; };

// 1. 藝術資料：每區都有五項；環境色低飽和，情報色比同區環境色飽和
const zones = Object.entries(ZONE_ART), live = zones.filter(([, z]) => z.status !== 'pending');
check('七區都登記', zones.length === 7);
check('每區有色彩、材質、情緒、功能、判準', live.every(([, z]) => Object.keys(z.palette).length === 4 && z.materials.length >= 3 && z.mood.length === 3 && z.role && z.criteria.length >= 2));
const over = live.flatMap(([id, z]) => Object.entries(z.palette).filter(([k, c]) => saturation(c) > ENV_MAX_SAT && ACCENTS[id] !== k && z.palette[k] !== z.palette.gold).map(([k, c]) => `${id}.${k}=${saturation(c).toFixed(2)}`));
check('環境色低飽和', over.length === 0, over.join());
check('情報色最飽和', live.every(([id, z]) => Object.entries(z.palette).every(([k, c]) => ACCENTS[id] === k || saturation(z.info) > saturation(c))));

// 2. 庭院：五型建、樹宮不建；入口比中庭窄一半以上；中軸走得通；不壓路、不壓屋、不進樹宮帶
const W = createWorldHeight({ eco: true });
check('五型＋一型待拍板', COURTYARDS.length === 5 && PENDING_COURTYARDS.length === 1 && !read('courtyards.js').includes("c.id === 'tree-palace'"));
check('入口壓縮、中庭釋放', COURTYARDS.every((c) => c.gap <= c.hw * 2 * .5 && c.exit > c.gap && c.exit < c.hw * 2));
for (const c of COURTYARDS) {
  const boxes = courtyardBoxes(c), route = courtyardRoute(c), dense = route.slice(1).flatMap((b, i) => Array.from({ length: 12 }, (_, k) => [0, 1].map((q) => route[i][q] + (b[q] - route[i][q]) * k / 11)));
  const hit = dense.find(([x, z]) => boxes.some((b) => inBox(b, x, z, .4))), ys = dense.map(([x, z]) => W.walkAt(x, z)), step = Math.max(...ys.slice(1).map((y, i) => Math.abs(y - ys[i])));
  check(`${c.id} 走得通`, !hit && step < .35, hit ? hit.map((v) => v.toFixed(1)).join() : `最大單步高差 ${step.toFixed(2)}`);
  const corners = boxes.flatMap((b) => [[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([i, j]) => [b.x + i * b.hw, b.z + j * b.hd]));
  check(`${c.id} 不壓道路、不進樹宮帶`, corners.every(([x, z]) => !inTreePalaceBand(x, z, 1)) && (c.id === 'village' || corners.every(([x, z]) => eastRoadInfo(x, z).d > 3)));
  check(`${c.id} 不壓既有建物`, courtyardWalls(c).every((_, i) => ![...TRIBULA_COLLIDERS, ...HILL_COLLIDERS].some((h) => inBox(h, boxes[i].x, boxes[i].z, .2))));
}
check('碰撞有接上', html.includes('boxColliders.push(...COURTYARD_COLLIDERS)') && COURTYARD_COLLIDERS.length >= 40);

// 3. 路牌：在路肩外、指得到、朝向正確
check('路牌目的地存在', SIGNPOSTS.every((s) => s.to.length >= 2 && s.to.every((k) => PLACES[k])));
check('路牌在路旁不在路中', SIGNPOSTS.every((s) => { const d = eastRoadInfo(s.x, s.z).d; return d > 2 && d < 9; }), SIGNPOSTS.map((s) => `${s.id}:${eastRoadInfo(s.x, s.z).d.toFixed(1)}`).join(' '));
check('臂的方向', Math.abs(armYaw({ x: 0, z: 0 }, { x: 10, z: 0 })) < 1e-9 && Math.abs(armYaw({ x: 0, z: 0 }, { x: 0, z: -10 }) - Math.PI / 2) < 1e-9);
check('路牌用正名', PLACES.lectio.text === 'Lectio' && PLACES.volupta.text === 'Volupta');

// 4. 白崖瀑布：貼著崖面、落進既有潮池旁；樹宮帶只是保留
const f = cliffInfo(CLIFF_FALL.x, CLIFF_FALL.z), fx = CLIFF_FALL.x + f.nx * CLIFF_FALL.s1, fz = CLIFF_FALL.z + f.nz * CLIFF_FALL.s1;
check('瀑布源頭在崖頂以下', CLIFF_FALL.top < f.top && CLIFF_FALL.top > f.top * .6, `${CLIFF_FALL.top}/${f.top.toFixed(1)}`);
check('瀑布落在崖腳淺灘、不疊既有潮池', Math.abs(W.surfaceAt(fx, fz)) < 1.2 && TIDE_POOLS.every(([x, z]) => Math.hypot(x - fx, z - fz) > 4), W.surfaceAt(fx, fz).toFixed(2));
check('setView 會同步方位', html.includes('controls.syncFromCamera(); // 視距相近'));
check('樹宮帶保留', TREE_PALACE_BAND.status === 'reserved' && inTreePalaceBand(-60, -150) && SIGNPOSTS.every((s) => !inTreePalaceBand(s.x, s.z)));

// 5. 黑斗篷旅人：沒有互動或碰撞
const text = JSON.stringify(TRIBULA_RUMOURS);
check('佈告欄改寫黑斗篷旅人', !/coffin|棺木/i.test(text + read('tribula.js')) && text.includes('黑斗篷') && text.includes('black-cloaked'));
check('旅人只是佈景', !TRIBULA_RUMOURS.some((r) => Math.hypot(r.x - BLACK_CLOAK_TRAVELLER.x, r.z - BLACK_CLOAK_TRAVELLER.z) < 6) && !html.includes('BLACK_CLOAK'));

// 6. 出生街替身：手機才建，碰撞與模型同位置
check('替身只在手機幾何檔', html.includes('if (liteGeo) buildStreetStandIns(THREE, scene)'));
check('四件有碰撞的替身位置一致', STREET_PROPS.slice(0, 4).every(([, x, z]) => html.includes(`{ x: ${x}, z: ${z}, r: `)));

// 7. 霧分層與遠景替身
check('近處與高處無霧', mistAt(MIST.start, 0) === 0 && mistAt(400, 60) < .01 && mistAt(400, 0) === MIST.density && mistAt(200, 2) > mistAt(200, 12));
check('遠景只留大塊與大窗', readsFar([8, 9, 6], 12) && readsFar([1.2, 1.6, 1], 2) && !readsFar([8, .26, 6], 12) && !readsFar([.6, .56, .6], 12) && !readsFar([.5, .8, 1], 2));

// 8. 首幀分批：近區不延後、遠區由近到遠回來
const plan = stagePlan({ x: 0, y: 3, z: 54 });
check('出生點附近不延後', !plan.some((p) => p.name.startsWith('volupta-')) && plan.some((p) => p.name === 'lectio-city'));
check('由近到遠', plan.every((p, i) => p.d > STAGE.keep && (!i || p.d >= plan[i - 1].d)));
check('首幀接線', html.includes('stagedMount?.defer(); return prewarmShaders()') && html.includes('stagedMount?.flush(); bootQueue.drain()'));
check('預熱對著實際畫布編譯', html.includes('renderer.setRenderTarget(lighting.sceneTarget ?? null)') && read('lighting.js').includes('target: surface'));

console.log(failed ? `${failed} FAILED` : 'ALL OK'); process.exit(failed ? 1 : 0);
