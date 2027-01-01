// 行政巨構、主堡登頂石階、白崖步道、沃爾普塔生活場所、接合處細節：用遊戲同一套走路規則逐步走，不看資料自說自話。
import { readFileSync } from 'node:fs';
import { createWorldHeight } from '../world-height.js';
import { MEGA, MEGA_FLIGHTS, MEGA_DECKS, inMega } from '../mega-data.js';
import { KEEP, KEEP_RUNS } from '../hill-keep.js';
import { HILL_LOOKOUT, HILL_KEEP_TOP, HILL_COLLIDERS } from '../second-city.js';
import { OUTSKIRT_BUILDINGS } from '../lectio-outskirts.js';
import { eastRoadInfo } from '../east-plain.js';
import { CLIFF_PATHS, CLIFF_BOXES, CLIFF_CIRCLES } from '../cliff-walk.js';
import { CLIFF_DECKS, BROOK, brookInfo } from '../map-sites.js';
import { HORSES, LEISURE_BOXES, LEISURE_CIRCLES, HIPPO, CHURCH, THEATRE, CAFE, hippoAt } from '../leisure-data.js';
import { HOUSE_LAYOUT } from '../scenery.js';
import { planEdges } from '../edge-dressing.js';

let failed = 0; const check = (n, ok, d = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n} ${d}`); };
const hitBox = (b, x, z, p) => { const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < b.hw + p && Math.abs(dx * s + dz * c) < b.hd + p; };
const hit = (list, x, z, p = .35) => list.some((b) => (b.r ? Math.hypot(x - b.x, z - b.z) < b.r + p : hitBox(b, x, z, p)));
/** 逐步走一條折線；回傳 { ok, y, at }。 */
function walk(W, pts, y0, solids = []) {
  let [x, z] = pts[0], f = W.walkAt(x, z, y0);
  for (const [tx, tz] of pts.slice(1)) for (let i = 0; i < 4000; i++) { const d = Math.hypot(tx - x, tz - z); if (d < .05) break; const q = Math.min(1, .12 / d), nx = x + (tx - x) * q, nz = z + (tz - z) * q; if (!W.walkable(nx, nz) || !W.canStep(x, z, nx, nz, f) || hit(solids, nx, nz)) return { ok: false, y: f, at: [nx.toFixed(1), nz.toFixed(1)] }; x = nx; z = nz; f = W.walkAt(x, z, f); }
  return { ok: true, y: f, at: [x, z] };
}
const say = (r) => (r.ok ? `終點 y ${r.y.toFixed(1)}` : `卡在 ${r.at} y ${r.y.toFixed(1)}`);
for (const eco of [true, false]) {
  const W = createWorldHeight({ eco }), tag = eco ? '精簡' : '桌機', X = MEGA.x, L = HILL_LOOKOUT, near = HILL_COLLIDERS.filter((b) => b.z < 60);
  const head = [[255, -103], [256, -92], [X, -90], [X, -84], [X, -72], [X, -66]], rim = [[X, -15], [X, 6], [288, 15], [294.4, 20]];
  const side = (q) => [[X + q * 22, -68], [X + q * 22, -42], [X + q * 13, -41.5], [X + q * 13, -39], [X + q * 13, -16]];
  let r = walk(W, [...head, ...side(-1), ...rim], 9, near); check(`${tag}：萊克西奧南門→巨構石階→山城主堡腳`, r.ok && r.y > 52, say(r));
  r = walk(W, [...head, ...side(1), ...rim], 9, near); check(`${tag}：同一段走東側坡道`, r.ok && r.y > 52, say(r));
  r = walk(W, [[X, 4], [X, -15], [X - 13, -15], [X - 13, -39], [X - 13, -41.5], [X - 22, -42], [X - 22, -68], [X, -66], [X, -72], [X, -90]], 57); check(`${tag}：由崖頂原路下到基座廣場`, r.ok && r.y < 9, say(r));
  const top = [[-5.65, 19.76], [-4.2, 16.7], [-2.86, 12.6], [-1.9, 8.2], [-5.6, 6.3], [-5.5, 4.4], [4.3, 4.4], [4.3, -4.4], [-4.4, -4.4], [-4.4, .5], [-2, .5], [-1.7, -1.7], [1.7, -1.7], [1.7, 1.7]].map(([x, z]) => [x + L.x, z + L.z]);
  r = walk(W, top, 52.6, near); check(`${tag}：盤山路盡頭→主堡石階→塔頂繞一圈`, r.ok && Math.abs(r.y - HILL_KEEP_TOP.y) < .1, say(r));
  let falls = 0; for (const [sx, sz, y] of [[X - 15, -60, 15.4], [X, -46, 29.4], [X, -15, 43.4], [X - 9.5, -24, 43.4], [X - 22, -55, 22], [X + 22, -55, 22], [X - 13, -28, 36], [L.x + 1.9, L.z + 1.7, 71.3], [L.x + 4.4, L.z, 63], [L.x - 4.4, L.z + .6, 71.3]]) for (let a = 0; a < 32; a++) { let x = sx, z = sz, f = W.walkAt(x, z, y); for (let i = 0; i < 300; i++) { const nx = x + Math.cos(a / 32 * 6.2832) * .12, nz = z + Math.sin(a / 32 * 6.2832) * .12; if (!W.canStep(x, z, nx, nz, f)) break; const g = W.walkAt(nx, nz, f); if (f - g > 1.3) { falls++; break; } x = nx; z = nz; f = g; } }
  check(`${tag}：台緣與塔頂 10 點 × 32 向都走不出去`, falls === 0, `墜落 ${falls}`);
  for (const p of CLIFF_PATHS) { const s = [...CLIFF_BOXES, ...CLIFF_CIRCLES]; r = walk(W, p.pts, W.surfaceAt(...p.pts[0]), s); const back = walk(W, [...p.pts].reverse(), W.walkAt(...p.pts.at(-1)), s); check(`${tag}：${p.name_zh}來回可走`, r.ok && back.ok, `${say(r)}／回 ${say(back)}`); }
  check(`${tag}：西溪溪床一路低於水面到海（路堤涵洞除外）`, BROOK.filter((_, i) => i % 3 === 0).filter(([x, z]) => eastRoadInfo(x, z).d > 14).every(([x, z, y]) => W.surfaceAt(x, z) < y), '');
  check(`${tag}：觀景台入口落差可跨`, CLIFF_DECKS.every((d) => [0, 1, 2, 3, 4, 5, 6, 7].some((k) => { const a = k / 8 * 6.283, y = W.surfaceAt(d.x + Math.sin(a) * (d.r + .2), d.z + Math.cos(a) * (d.r + .2)); return Math.abs(d.y - y) < .42; })));
}
check('階梯坡度都在可走上限內', [...MEGA_FLIGHTS.map((f) => (f.yb - f.ya) / (f.z1 - f.z0)), ...KEEP_RUNS.map((r) => (r.yb - r.ya) / r.len)].every((g) => g < 1), '');
check('主堡仍是最高可站點', HILL_KEEP_TOP.y > Math.max(...MEGA_DECKS.map((d) => d.y)) + 20, `${HILL_KEEP_TOP.y.toFixed(1)} m`); void KEEP;
check('巨構不壓道路與倉庫', OUTSKIRT_BUILDINGS.every((b) => !inMega(b.x, b.z, Math.min(b.w, b.d) / 2)) && [...Array(60)].every((_, i) => { const z = -94 + i * 1.4; return eastRoadInfo(MEGA.x - 24, z).d > 3; }));
const houses = HOUSE_LAYOUT.map((h) => ({ x: h.x, z: h.z, r: Math.hypot(h.w, h.d) / 2 })); check('新場所不壓既有白屋', LEISURE_BOXES.every((b) => houses.every((h) => !hitBox(b, h.x, h.z, h.r * .72))));
check('場所入口沒有被自己的碰撞堵住', [[HIPPO.x, HIPPO.z + HIPPO.hd + 1], [HIPPO.x, HIPPO.z + HIPPO.hd - 1.4], [CHURCH.x, CHURCH.z + CHURCH.d / 2 + 2], [THEATRE.x + 1, THEATRE.z], [CAFE.x - 8.2, CAFE.z + 1.6]].every(([x, z]) => !hit([...LEISURE_BOXES, ...LEISURE_CIRCLES], x, z)));
check('賽馬固定：同一時刻必同位置、單調前進', HORSES.every((h) => { let p = -1; for (let i = 0; i <= 200; i++) { const v = h.habit(i / 200); if (v < p - 1e-9 || v !== h.habit(i / 200)) return false; p = v; } return true; }));
check('賽馬跑道連續、不出欄', [...Array(400)].every((_, i) => { const a = hippoAt(i / 400), b = hippoAt((i + 1) / 400); return Math.hypot(a.x - b.x, a.z - b.z) < .4; }));
{ const text = ['leisure-data.js', 'volupta-leisure.js'].map((f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n'), html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), a = html.indexOf('// 新場所：只給情報'), block = html.slice(a, html.indexOf('HILL_FORGE.x', a)); check('馬場與劇場文案無下注、賠率、獎金，也不發數值', a > 0 && !/下注|賠率|獎金|籌碼|VC|\bbet\b|odds|grantItem|addCol/i.test(text + block)); }
{ const p = planEdges(createWorldHeight({ eco: true }), { eco: true }); check('五種接合處都有細節', Object.values(p.count).every((n) => n > 120), JSON.stringify(p.count)); check('細節不擺在巨構、溪床與路面上', p.items.every((i) => !inMega(i.x, i.z) && brookInfo(i.x, i.z).d > 2.2 && eastRoadInfo(i.x, i.z).d > 3)); }
console.log(failed ? `${failed} FAIL` : 'ALL OK'); process.exit(failed ? 1 : 0);
