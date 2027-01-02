// 三城外觀互不混用：主牆色在感知色差上拉得開、各自的招牌形狀只出現在自己的城；鬥技場留在賭場正下方；鍛造廠院地平整、稜堡砲朝外海。
import { readFileSync } from 'node:fs';
import { VOLUPTA } from '../volupta-piazza.js';
import { ROCOCO } from '../lectio-rococo.js';
import { FORT, FORGE, HARBOUR_BASTION } from '../hill-fortress.js';
import { ARENA } from '../arena-hall.js';
import { CELLAR } from '../estates.js';
import { HALL_CONFIG } from '../js/config.js';
import { HILL_FORGE, HILL_GATE, HILL_COLLIDERS } from '../second-city.js';
import { createWorldHeight } from '../world-height.js';

let failed = 0; const check = (n, ok, d = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n} ${d}`); };
const lab = (hex) => { const [r, g, b] = [16, 8, 0].map((s) => { const v = ((hex >> s) & 255) / 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; }), f = (t) => (t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((.4124 * r + .3576 * g + .1805 * b) / .95047), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
const dE = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i])), closest = (A, B) => Math.min(...A.flatMap((a) => B.map((b) => dE(a, b)))), chroma = (h) => Math.hypot(lab(h)[1], lab(h)[2]);

const marble = [VOLUPTA.marble, VOLUPTA.ivory], stone = [...FORT.stone, FORT.base], pastel = ROCOCO.walls.filter((h) => h !== 0xf7f0e1); // 奶油白與白大理石本來就近，靠屋頂與另外三色區分
check('山城石色與沃爾普塔大理石分得開', closest(stone, marble) > 10, `ΔE=${closest(stone, marble).toFixed(1)}`);
check('萊克西奧粉彩與沃爾普塔大理石分得開', closest(pastel, marble) > 8, `ΔE=${closest(pastel, marble).toFixed(1)}`);
check('萊克西奧粉彩與山城石色分得開', closest(pastel, stone) > 8, `ΔE=${closest(pastel, stone).toFixed(1)}`);
check('粉彩：高明度、低彩度', pastel.every((h) => lab(h)[0] > 80 && chroma(h) > 5 && chroma(h) < 25), pastel.map((h) => `${lab(h)[0].toFixed(0)}/${chroma(h).toFixed(0)}`).join(' '));

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), uses = (f, s) => src(f).includes(`'${s}'`);
check('曼薩爾屋頂只在萊克西奧', uses('lectio-rococo.js', 'mansard') && !['hill-fortress.js', 'volupta-palazzi.js', 'volupta-piazza.js', 'volupta-coast.js'].some((f) => uses(f, 'mansard')));
check('尖拱窗只在山城', uses('hill-fortress.js', 'lancet') && !['lectio-rococo.js', 'volupta-palazzi.js', 'volupta-piazza.js'].some((f) => uses(f, 'lancet')));
check('大理石欄杆只在沃爾普塔', src('volupta-piazza.js').includes('balustrade') && !['lectio-rococo.js', 'hill-fortress.js'].some((f) => src(f).includes('.balustrade(')));

const [hx, hy, hz] = HALL_CONFIG.center;
check('鬥技場在賭場正下方、比大廳更深', Math.hypot(ARENA.x - hx, ARENA.z - hz) < ARENA.wallR && ARENA.y < hy - 20, `水平差 ${Math.hypot(ARENA.x - hx, ARENA.z - hz).toFixed(0)}m、深 ${hy - ARENA.y}m`);
check('酒窖在地下且不撞大廳／鬥技場', CELLAR.y < -20 && Math.hypot(CELLAR.x - ARENA.x, CELLAR.z - ARENA.z) > 80);

const W = createWorldHeight({ eco: true }), ys = []; for (let x = -5; x <= 5; x += 1) for (let z = -3; z <= 5.5; z += 1) ys.push(W.surfaceAt(FORGE.x + 45 + x, FORGE.z + 265 + z));
check('鍛造廠院地高低差 < 0.35m', Math.max(...ys) - Math.min(...ys) < .35, `${Math.min(...ys).toFixed(2)}–${Math.max(...ys).toFixed(2)}`);
const inside = (b, x, z, r) => { const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < b.hw + r && Math.abs(dx * s + dz * c) < b.hd + r; };
check('城門門洞中央可通行（半徑 0.6m）', !HILL_COLLIDERS.some((b) => inside(b, HILL_GATE.x, HILL_GATE.z, .6)));
check('鍛造廠觀看點可站', !HILL_COLLIDERS.some((b) => inside(b, HILL_FORGE.x, HILL_FORGE.z, .45)));
check('稜堡五角、尖角朝外海', HARBOUR_BASTION.pts.length === 5 && Math.max(...HARBOUR_BASTION.pts.map((p) => p[1])) > 8);
console.log(`failed=${failed}`); process.exit(failed ? 1 : 0);
