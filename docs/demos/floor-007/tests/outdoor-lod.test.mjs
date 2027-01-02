// 手機幾何檔與戶外分區開關：只測純邏輯與接線，不需要瀏覽器。
import { readFileSync } from 'node:fs';
import { detectPerfTier } from '../perf-tier.js';
import { quadrants } from '../style-kit.js';
import { OUTDOOR_ZONES, SCATTER_ROOTS, LOD, isFar, lodLevel, countAtLeast, splitCells, zoneDistance } from '../outdoor-lod.js';

let failed = 0; const check = (n, ok, d = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n} ${d}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// 1. 幾何檔：手機與省電檔用 lite，桌機維持 full，網址可覆寫；畫質檔 eco／mobile 不受影響
const phone = { width: 844, height: 390, coarsePointer: true }, geo = (o) => detectPerfTier(o).geometry;
check('手機 8 核 → lite', geo({ ...phone, hardwareConcurrency: 8 }) === 'lite');
check('手機 4 核（省電檔）→ lite', geo({ ...phone, hardwareConcurrency: 4 }) === 'lite');
check('手機直式 → lite', geo({ width: 390, height: 844, coarsePointer: true }) === 'lite');
check('桌機 → full', geo({ width: 1280, height: 720 }) === 'full');
check('?geo=full 退回', geo({ ...phone, search: '?geo=full' }) === 'full' && detectPerfTier({ ...phone, search: '?geo=full' }).tier === 'mobile');
check('?geo=lite 桌機可試', geo({ width: 1280, height: 720, search: '?geo=lite' }) === 'lite');
check('無效值不生效', geo({ width: 1280, height: 720, search: '?geo=x' }) === 'full');

// 2. 分區開關：遲滯與分級
check('遠近遲滯', !isFar(LOD.far, false) && isFar(LOD.far + 1, false) && isFar(LOD.far - LOD.hysteresis + 1, true) && !isFar(LOD.far - LOD.hysteresis, true));
let k = 0; const seq = [0, 71, 65, 151, 140, 137, 60, 57].map((d) => (k = lodLevel(d, k)));
check('分級來回不跳動', seq.join() === '0,1,1,2,2,1,1,0', seq.join());
check('級距遞增', LOD.levels.every(([d, r], i, a) => !i || (d > a[i - 1][0] && r > a[i - 1][1])) && LOD.levels[0][0] === LOD.far);
check('依尺寸取前 n 件', countAtLeast([3, 2, 1, .5], 1) === 3 && countAtLeast([], 1) === 0 && countAtLeast([.1], 1) === 0);
const cells = splitCells([[0, 0], [1, 1], [500, 0], [-1, 0]], 100);
check('切格不漏件不重複', cells.length === 3 && cells.flat().sort().join() === '0,1,2,3');
const its = [[0, 0], [10, 0], [0, 10], [10, 10], [9, 9]].map(([x, z]) => ({ p: [x, 0, z] })), quad = quadrants(its)(its);
check('細雕四區不漏件不重複', quad.map(([, l]) => l.length).join() === '1,1,1,2' && new Set(quad.flatMap(([, l]) => l)).size === its.length);
const zone = (id) => OUTDOOR_ZONES.find((z) => z.id === id);
check('站在城區內算近景', OUTDOOR_ZONES.every((z) => lodLevel(zoneDistance(z, z.x, 2, z.z), 2) === 0));
check('從 Volupta 廣場看山城、Lectio 是遠景', ['hill-town', 'lectio'].every((id) => lodLevel(zoneDistance(zone(id), 0, 2, 40), 0) === 2));

// 3. 接線：分區表的群組名稱真的存在；地面高度與畫面吃同一個幾何旗標
const src = ['east-scenery', 'map-landmarks', 'terrain', 'volupta-palazzi', 'volupta-piazza', 'volupta-leisure', 'volupta-coast', 'lectio-plain', 'megastructure', 'second-city', 'estates', 'tribula', 'waystation'].map((f) => read(f + '.js')).join('\n');
const names = [...OUTDOOR_ZONES.flatMap((z) => z.roots), ...SCATTER_ROOTS], missing = names.filter((n) => !src.includes(`name = '${n}'`));
check('分區群組名稱都對得上', missing.length === 0 && new Set(names).size === names.length, missing.join());
const html = read('index.html');
check('地面高度與戶外幾何同旗標', html.includes('createWorldHeight({ eco: liteGeo })') && html.includes('buildSecondCity(THREE, scene, { eco: liteGeo') && html.includes('buildTribula(THREE, scene, { eco: liteGeo') && html.includes('buildEastLand(THREE, scene, worldHeight, { eco: liteGeo'));
check('室內場景不跟著改', html.includes('createCasinoHall(THREE, { gilded, casino: casinoSys, eco: ecoMode') && html.includes('buildArenaShell(THREE, arenaRoot, gilded, { eco: ecoMode'));

// 4. 驗收檔：手機三角面上限 65 萬、draw call 800，四個必拍視角都在
const acc = JSON.parse(read('acceptance.json'));
check('手機三角面上限', acc.budgets.phone.triangles === 650000 && acc.budgets.phone.draw_calls === 800);
check('四個必拍視角', ['lectio-mega', 'southwest-port', 'volupta-outdoor', 'tribula-palace'].every((n) => acc.views.some((v) => v.name === n)));
check('沒有視角放寬手機上限', acc.views.every((v) => (v.budgets?.phone?.triangles ?? 650000) <= 650000));

console.log(failed ? `${failed} FAILED` : 'ALL OK'); process.exit(failed ? 1 : 0);
