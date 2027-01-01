// map-position.test.mjs — 規劃圖對位：14 個地標與兩條主路線逐項核對，數字直接讀場景用的同一份資料
// 跑法：node docs/demos/floor-007/tests/map-position.test.mjs（數秒）
import { readFileSync } from 'node:fs';
import { MAP_SITES, SITE_ROADS, TERRACE, FLOOR_RIM, site } from '../map-sites.js';
import { EAST_ROADS, LECTIO_CORE, RIVER, eastRoadInfo, riverInfo } from '../east-plain.js';
import { LECTIO_WINDMILLS } from '../lectio-plain.js';
import { OUTSKIRT_BUILDINGS, NORTH_QUARTER, SOUTH_STORES } from '../lectio-outskirts.js';
import { HILL_TOWN } from '../second-city.js';

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ' ' + detail : ''}`); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const blockout = JSON.parse(readFileSync(new URL('../blockout.json', import.meta.url)));

check('地標共 14 項、編號連續', MAP_SITES.length === 14 && MAP_SITES.every((s, i) => s.pin === i + 1));
for (const s of MAP_SITES) { const d = dist(s.want, s.at); check(`${s.pin} ${s.name_zh}`, d <= s.tol && (d <= 6 || !!s.why), `偏 ${d.toFixed(0)}m／容許 ${s.tol}m${s.why ? '：' + s.why : ''}`); }
// 資料與場景一致：地標清單的位置就是實際蓋的位置
const poi = (n) => { const p = blockout.pois.find((q) => q.name === n); return p && [p.x, p.z]; };
check('萊克西奧、風車、迷宮塔、樹宮與場景資料同位', dist(site2('lectio'), [LECTIO_CORE.x, LECTIO_CORE.z]) < 1 && dist(site2('windmills'), mean(LECTIO_WINDMILLS)) < 3 && dist(site2('tower'), poi('迷宮塔')) < 1 && dist(site2('treePalace'), poi('哈林樹宮')) < 1);
check('西南暫定鎮已移除', !poi('沃爾普塔') || dist(poi('沃爾普塔'), [0, 0]) < 1);
// 方位關係：相對位置比絕對座標更重要
const P = (id) => site(id);
check('由西到東：塔→獸骨→鬥技場→涼亭→風車→萊克西奧', P('tower').x < P('skeleton').x && P('skeleton').x < 0 && P('pavilion').x > 0 && P('pavilion').x < P('windmills').x && P('windmills').x < P('lectio').x);
check('風車與涼亭在河西、萊克西奧與山城在河東', [...LECTIO_WINDMILLS, P('pavilion')].every((m) => m.x < riverX(m.z)) && LECTIO_CORE.x > riverX(LECTIO_CORE.z) && HILL_TOWN.dx + 255 > riverX(60));
check('走廊梯田夾在主城與河之間', TERRACE.x0 > 100 && TERRACE.x1 < riverX(TERRACE.z1) - 12);
check('商務區在城北、倉儲區在城南', NORTH_QUARTER.every((b) => b.z < LECTIO_CORE.z - 50) && SOUTH_STORES.every((b) => b.z > LECTIO_CORE.z + 50), `實建 ${OUTSKIRT_BUILDINGS.length} 棟`);
// 路線：順風與逆風都要一路接到迷宮塔
const end = (id, i) => EAST_ROADS.find((r) => r.id === id).pts.at(i);
check('兩條主路線在骸骨草原會合、終點朝塔', dist(end('saddle', -1), [-120, -19]) < 1 && EAST_ROADS.find((r) => r.id === 'fairwest').pts.some((p) => dist(p, [-120, -19]) < 4) && dist(end('fairwest', -1), site2('tower')) < 23);
check('逆風路最高點高於順風路 10m 以上', peak('head') - peak('fair') > 10, `${peak('head').toFixed(1)}m／${peak('fair').toFixed(1)}m`);
check('商隊大道接上縱貫路', eastRoadInfo(...end('caravan', -1)).d < 1 && EAST_ROADS.find((r) => r.id === 'south').near(...end('caravan', -1)).d < 5);
check('所有地標都在樓層圓盤內', MAP_SITES.every((s) => Math.hypot(s.at[0] - FLOOR_RIM.x, s.at[1] - FLOOR_RIM.z) < FLOOR_RIM.r));
console.log(failed ? `${failed} 項失敗` : '全部通過');
process.exit(failed ? 1 : 0);
function site2(id) { const s = site(id); return [s.x, s.z]; }
function mean(l) { return [l.reduce((a, m) => a + m.x, 0) / l.length, l.reduce((a, m) => a + m.z, 0) / l.length]; }
function riverX(z) { return RIVER.reduce((b, p) => (Math.abs(p[1] - z) < Math.abs(b[1] - z) ? p : b))[0]; }
function peak(route) { return Math.max(...EAST_ROADS.filter((r) => r.route === route).flatMap((r) => r.pts.map((p) => p[2]))); }
