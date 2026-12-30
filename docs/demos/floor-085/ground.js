// 腳下的地面：畫面上看到多高，角色就站多高。地形取實際三角網格的面高（粗格內插與 heightAt 可差到兩公尺），
// 石室與圓廳的地坪、廣場台階寫在這裡，橋面與石階由建造程式登記。道具的碰撞也依畫出來的形狀量取。
// 不依賴 three.js，供測試直接使用。座標為樓層平面 (x 東, y 北)。
import { FLOOR, LAKE, NODES, WATER_LEVEL, heightAt, signedDist } from './data.js';

export const CAVE_BOX = { x0: -238, x1: 126, y0: 1176, y1: 1512 }; // 石窟谷道用細網格補丁
export const CAVE_STEP = { low: 8, high: 4 }, TERRAIN_STEP = { low: 24, high: 14 }; // 手機地形格距 24：流水迴廊壓到 42k 以下
const R = FLOOR.radius + 20, OX = FLOOR.center.x - R, OY = FLOOR.center.y - R;
export const TERRAIN_AT = [OX, OY]; // 粗網格的原點
const inside = (x, y, B) => x >= B.x0 && x <= B.x1 && y >= B.y0 && y <= B.y1;

// 湖內頂點壓到水面下：粗網格內插會把淺灘抬出水面（白天看到一片沙地蓋住湖水）
export const vertexH = (x, y) => (signedDist(x, y, LAKE) < 0 ? Math.min(heightAt(x, y), WATER_LEVEL - 0.9) : heightAt(x, y));
const known = new Map();
const vH = (x, y) => { const k = x * 8192 + y; let h = known.get(k); if (h === undefined) { if (known.size > 20000) known.clear(); known.set(k, h = vertexH(x, y)); } return h; };
// 與 nature.js gridMesh 同原點、同對角線（a-b-d、b-e-d）
function gridSurface(ox, oy, step, x, y) {
  const x0 = ox + Math.floor((x - ox) / step) * step, y0 = oy + Math.floor((y - oy) / step) * step, u = (x - x0) / step, v = (y - y0) / step;
  const b = vH(x0 + step, y0), d = vH(x0, y0 + step);
  if (u + v <= 1) { const a = vH(x0, y0); return a + u * (b - a) + v * (d - a); }
  const e = vH(x0 + step, y0 + step); return e + (1 - u) * (d - e) + (1 - v) * (b - e);
}
export function terrainAt(x, y, low = !!globalThis.__f085LowSpec) {
  const k = low ? 'low' : 'high', st = TERRAIN_STEP[k], B = CAVE_BOX;
  // 補丁實際畫到整數格為止（手機格距 8，東緣比 CAVE_BOX 多 4 公尺）
  const fs = CAVE_STEP[k], P = { x0: B.x0, y0: B.y0, x1: B.x0 + Math.round((B.x1 - B.x0) / fs) * fs, y1: B.y0 + Math.round((B.y1 - B.y0) / fs) * fs };
  if (!inside(x, y, P)) return gridSurface(OX, OY, st, x, y);
  const fine = gridSurface(B.x0, B.y0, fs, x, y);
  // 粗網格只挖掉整格都在補丁內的部分；邊緣兩層都畫，看到的是較高的那層
  const i = OX + Math.floor((x - OX) / st) * st, j = OY + Math.floor((y - OY) / st) * st;
  return inside(i, j, B) && inside(i + st, j + st, B) ? fine : Math.max(fine, gridSurface(OX, OY, st, x, y));
}

// 圓形地坪：rings 為 [半徑, 高度]，由內而外。廣場三層台階（set-pieces.js）、機關房地坪（places.js）、圓廳中央池與地坪、兩階低台（places.js、set-pieces.js）；
// 改那邊的高度要改這裡，browser_floor_085_clip.py 會比對
const node = (id) => NODES.find((n) => n.id === id), laid = (id, rings) => { const n = node(id), h = heightAt(n.x, n.y); return { x: n.x, y: n.y, rings: rings.map(([r, t]) => [r, h + t]), r: rings[rings.length - 1][0] }; };
export const HALL = { step: 14.02, inner: 0.65, outer: 0.42 }; // 圓廳中央池與地坪；地面光紋與捲浪也照這兩個高度鋪
const discs = [{ x: 0, y: 0, rings: [[9.5, 0.96], [16, 0.84], [23.9, 0.72]], r: 23.9 }, laid('sluice', [[20, 0.35]]), laid('hall', [[HALL.step, HALL.inner], [31.6, HALL.outer], [33.6, 0.4], [35.4, 0.1]])];
const decks = [], treads = new Map(), CELL = 16; // 踏面依 16 公尺格登記
// 平板（橋面）：中心、局部 x 與 z 半寬、three.js 的 y 軸轉角
export const layDeck = (x, y, h, hx, hz, ry) => decks.push({ x, y, h, hx, hz, c: Math.cos(ry), s: Math.sin(ry) });
// 石階與門檻：把網格朝上的面取樣成 0.2 公尺高度格；只收離地 rise 公尺以內、踩得上去的面
export function layTreads(geometry, matrix, rise = 1.2, base = floorAt, steep = 0.7) {
  const p = geometry.attributes.position, ix = geometry.index, e = matrix.elements, S = 0.2, cells = new Map(), v = [[], [], []];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let t = 0, n = ix ? ix.count : p.count; t < n; t += 3) {
    for (let k = 0; k < 3; k++) { const i = ix ? ix.getX(t + k) : t + k, x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      v[k] = [e[0] * x + e[4] * y + e[8] * z + e[12], -(e[2] * x + e[6] * y + e[10] * z + e[14]), e[1] * x + e[5] * y + e[9] * z + e[13]]; }
    const [a, b, c] = v, den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-6) continue;
    const span = Math.max(a[2], b[2], c[2]) - Math.min(a[2], b[2], c[2]), size = Math.sqrt(Math.abs(den)); if (span > size * steep) continue; // 太陡，站不住
    for (let i = Math.ceil(Math.min(a[0], b[0], c[0]) / S); i <= Math.max(a[0], b[0], c[0]) / S; i++) for (let j = Math.ceil(Math.min(a[1], b[1], c[1]) / S); j <= Math.max(a[1], b[1], c[1]) / S; j++) {
      const x = i * S, y = j * S, q = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, w = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den;
      if (q < -1e-6 || w < -1e-6 || q + w > 1 + 1e-6) continue;
      const h = q * a[2] + w * b[2] + (1 - q - w) * c[2], g = base(x, y); if (h < g || h > g + rise) continue;
      const key = i * 65536 + j; if (h > (cells.get(key) ?? -Infinity)) cells.set(key, h);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  // 身體半徑內有踏面就算站上去：往外擴一格半，不會半個人埋在階梯側面
  const wide = new Map(cells);
  for (const [key, h] of cells) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const k = key + di * 65536 + dj; if (h > (wide.get(k) ?? -Infinity)) wide.set(k, h); }
  if (!cells.size) return;
  const t = { cells: wide, S, x0: x0 - 2 * S, y0: y0 - 2 * S, x1: x1 + 2 * S, y1: y1 + 2 * S };
  for (let i = Math.floor(t.x0 / CELL); i <= t.x1 / CELL; i++) for (let j = Math.floor(t.y0 / CELL); j <= t.y1 / CELL; j++) { const k = i * 4096 + j; if (!treads.has(k)) treads.set(k, []); treads.get(k).push(t); }
}

// 不含水面
export function floorAt(x, y) {
  let h = terrainAt(x, y);
  for (const d of discs) { const q = Math.hypot(x - d.x, y - d.y); if (q < d.r) h = Math.max(h, d.rings.find((g) => q < g[0])[1]); }
  for (const d of decks) { const dx = x - d.x, dz = d.y - y; if (Math.abs(dx * d.c - dz * d.s) < d.hx && Math.abs(dx * d.s + dz * d.c) < d.hz) h = Math.max(h, d.h); }
  for (const t of treads.get(Math.floor(x / CELL) * 4096 + Math.floor(y / CELL)) || []) if (x > t.x0 && x < t.x1 && y > t.y0 && y < t.y1) h = Math.max(h, t.cells.get(Math.round(x / t.S) * 65536 + Math.round(y / t.S)) ?? -Infinity);
  return h;
}
// 角色站的高度；淺灘涉水不沉到湖底。只限湖邊：離湖的低地比水面還低，在那裡墊高會整個人浮在半空
export const groundAt = (x, y) => { const h = floorAt(x, y); return h < WATER_LEVEL - 0.6 && signedDist(x, y, LAKE) < 4 ? WATER_LEVEL - 0.6 : h; };
// 地面標示（攻擊預兆圈）鋪在哪個高度：貼著地面，淺灘則浮在水面
export const markAt = (x, y) => { const h = groundAt(x, y); return h < WATER_LEVEL && signedDist(x, y, LAKE) < 4 ? WATER_LEVEL : h; };

// 陡坡當成岩壁：地形每公尺高低差超過 STEEP 就上不去也不往下跳，身體也不貼進坡腳；來回規則相同，走得到的地方都走得回來。
// 已經站在坡上的人（傳送、被擊退）可以往下走
const STEEP = 1.2, REACH = 0.4, AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * REACH, Math.sin(i * Math.PI / 4) * REACH]);
const wall = (x, y, h) => Math.max(...AROUND.map(([dx, dy]) => terrainAt(x + dx, y + dy))) - h;
export function canClimb(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0), h0 = terrainAt(x0, y0), h1 = terrainAt(x1, y1);
  if (h1 - h0 < -STEEP * d) return wall(x0, y0, h0) > STEEP * REACH;
  if (h1 - h0 > STEEP * d + 0.001) return false;
  const near = wall(x1, y1, h1); return near <= STEEP * REACH || near <= wall(x0, y0, h0) + 1e-4;
}

// 道具碰撞：取離地 0.45–1.55 公尺（身體高度）那一段的平面輪廓，用圓或順著道具方向的矩形中較小的一個
const LOW = 0.45, HIGH = 1.55;
const reader = (geometry, e) => { const p = geometry.attributes.position; return (i) => { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); return [e[0] * x + e[4] * y + e[8] * z + e[12], -(e[2] * x + e[6] * y + e[10] * z + e[14]), e[1] * x + e[5] * y + e[9] * z + e[13]]; }; };
function band(tri, lo, hi) {
  for (const [lim, sg] of [[lo, 1], [hi, -1]]) { const cut = []; tri.forEach((a, i) => { const b = tri[(i + 1) % tri.length], d0 = sg * (a[2] - lim), d1 = sg * (b[2] - lim); if (d0 >= 0) cut.push(a); if (d0 * d1 < 0) { const k = d0 / (d0 - d1); cut.push(a.map((q, m) => q + (b[m] - q) * k)); } }); tri = cut; if (!tri.length) break; }
  return tri;
}
const triangles = (geometry, at, run) => { const ix = geometry.index; for (let t = 0, n = ix ? ix.count : geometry.attributes.position.count; t < n; t += 3) run([0, 1, 2].map((k) => at(ix ? ix.getX(t + k) : t + k))); };
export function addSolid(collider, geometry, matrix, tag, { ry = 0, min = 0.12 } = {}) {
  const e = matrix.elements, g = groundAt(e[12], -e[14]), c = Math.cos(ry), s = Math.sin(ry), out = [];
  triangles(geometry, reader(geometry, e), (tri) => out.push(...band(tri, g + LOW, g + HIGH)));
  if (!out.length) return null;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, y] of out) { const u = x * c + y * s, v = -x * s + y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, x = um * c - vm * s, y = um * s + vm * c, hu = (u1 - u0) / 2, hv = (v1 - v0) / 2, r = Math.max(...out.map((q) => Math.hypot(q[0] - x, q[1] - y)));
  if (Math.max(hu, hv) < min) return null;
  return Math.PI * r * r < 4 * hu * hv ? collider.addCircle(x, y, r, tag) : collider.addBox(x, y, hu, hv, ry, tag);
}
// 有門洞或彎曲的物件（石門、斷枝）：沿面逐格放小圓，門洞保持暢通；low 是這一格最低的面，鏡頭用來避開頭上的外挑岩面。
// base：斜坡上的石頭改成逐點和這個地面比高度，才會和 layTreads 踩得上去的範圍剛好接起來
export function addShell(collider, geometry, matrix, tag, lo = LOW, hi = HIGH, base = null) {
  const S = 0.3, seen = new Map();
  triangles(geometry, reader(geometry, matrix.elements), (tri) => {
    const g = base ? 0 : groundAt((tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3), poly = base ? tri : band(tri, g + lo, g + hi);
    for (let k = 1; k + 1 < poly.length; k++) {
      const [a, b, c] = [poly[0], poly[k], poly[k + 1]], low = Math.min(a[2], b[2], c[2]), n = Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])) / S) + 1;
      for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const p = i / n, q = j / n, px = a[0] + (b[0] - a[0]) * p + (c[0] - a[0]) * q, py = a[1] + (b[1] - a[1]) * p + (c[1] - a[1]) * q; if (base && a[2] + (b[2] - a[2]) * p + (c[2] - a[2]) * q < base(px, py) + lo) continue; const x = Math.round(px / S), y = Math.round(py / S), key = x * 65536 + y; const o = seen.get(key); if (o) o.low = Math.min(o.low, low); else { const c = collider.addCircle(x * S, y * S, S / 2, tag); c.low = low; seen.set(key, c); } }
    }
  });
}

// 整個場景掃一遍：踩得上去的鋪面登記高度，擋路的低矮物件（岩塊、樹籬、灌木、樹根、欄杆、房舍外牆）依畫出來的形狀加碰撞。
// 花草與布料不擋路；名單外的物件在各自的建造程式登記
const PAVED = /^(door-paving|curb:)/, LOWLY = /^(zones|roots|plaza-soil|p2-((fg-)?branch|root|leaves)|prop:(rock_\w+|shore_stones|flower_box|stall):main|(prop|plaza-rock):rock_\w+:rock)/; // 矮到跨得過去的：踩上去
const SOLID = /^(zones|town$|roots|shroud-posts|street-bushes|plaza-(box-hedges|soil|rock:)|hedge:|bridge-rail-caps|p2-(root|branch|maze-log|bounty-sign|corridor-lamp)|prop:(shrub_(round|flower)|flower_box|laundry_line|stall|shore_stones):main|prop:rock_\w+:rock)/, ROCK = /:rock$/;
export function solidify(scene, collider, buildings, make) {
  const each = (o, run) => { const mat = [].concat(o.material)[0]; if (mat.alphaTest > 0 || (mat.transparent && mat.opacity < 0.95)) return; if (!o.isInstancedMesh) return run(o.geometry, o.matrixWorld); const m = make(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); run(o.geometry, m.premultiply(o.matrixWorld)); } };
  scene.updateMatrixWorld(true);
  const paved = [], low = [], solid = [], homes = [];
  scene.traverse((o) => { if (o.isMesh) { if (PAVED.test(o.name)) paved.push(o); if (LOWLY.test(o.name)) low.push(o); if (SOLID.test(o.name)) solid.push(o); } });
  for (const b of buildings) b.g.traverse((o) => { if (o.isMesh && !o.name.startsWith('COL_') && !/Portal|Water/i.test(o.name + [].concat(o.material)[0].name)) homes.push([o, b.kind]); });
  for (const o of paved) each(o, (g, m) => layTreads(g, m, 0.9));
  for (const [o, kind] of homes) each(o, (g, m) => (kind === 'bridge' ? layTreads(g, m, 1.15, terrainAt) : layTreads(g, m, 0.85)));
  for (const o of low) each(o, (g, m) => (ROCK.test(o.name) ? layTreads(g, m, LOW, terrainAt, 1.6) : layTreads(g, m, LOW, groundAt))); // 石頭腳邊的斜面窄，陡一點也踩在上面，腳才不會埋進去
  for (const [o] of homes) each(o, (g, m) => addShell(collider, g, m, 'house'));
  for (const o of solid) each(o, (g, m) => (ROCK.test(o.name) ? addShell(collider, g, m, 'prop', LOW, HIGH, terrainAt) : addShell(collider, g, m, 'prop'))); // 石頭比人高時，中間也填滿
}
