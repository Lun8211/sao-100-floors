// 索爾特崖外港的南岸：東棧橋接出的長橋、崖邊聚落、上層崖屋與通往草坡的階梯。只用零件庫現有的模型組成。
// ai_assisted: true · human_reviewed: true
// inst 是 [零件, 3×4 矩陣, 遮蔽, 燈光]，walk 是可走的三角形，solid 是碰撞，people 是居民；全部為世界座標。
const DECK = 19.3, UPPER = 30.1, HILL = 27.05;
// 平台後緣一路鋪進岩壁裡，看到的邊界就是岩石本身
const ROCK = -611, ROCK_UP = -608.4;
/** 這一帶岩面起伏減半：[x0, x1, z0, z1, 份量, 漸變公尺] */
export const quayRock = [330, 462, -634, -600, 0.45, 12];
const inst = [], walk = [], solid = [], people = [];

const put = (n, x, y, z, ry = 0, s = 1) => { const c = Math.cos(ry) * s, q = Math.sin(ry) * s; inst.push([n, [c, 0, q, x, 0, s, 0, y, -q, 0, c, z]]); };
/** 木樑：零件沿 z 長 1 公尺、頂面在 -0.07，拉成 a 到 b；w、h 是斷面倍數 */
function beam(a, b, w = 1.6, h = 1.3) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), f = d.map((v) => v / L);
  const flat = Math.hypot(f[0], f[2]), r = flat > 1e-4 ? [f[2] / flat, 0, -f[0] / flat] : [1, 0, 0];
  const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  inst.push(['plank_beam', [0, 1, 2].flatMap((k) => [r[k] * w, u[k] * h, d[k], a[k]])]);
}
/** 立柱：由 y0 到 y1，零件本身高 1.67、底在 -0.55 */
const post = (x, z, y0, y1, t = 2) => { const s = (y1 - y0) / 1.67; inst.push(['plank_post', [t, 0, 0, x, 0, s, 0, y0 + 0.55 * s, 0, 0, t, z]]); };
const quad = (a, b, c, d) => walk.push([a, b, c], [a, c, d]);
const wall = (a, b, y0, y1, t = 0.12) => solid.push({ k: 'seg', a, b, y: [y0, y1], t });
const lamp = (x, y, z, ry = 0) => { put('lamp_post', x, y, z, ry); solid.push({ k: 'cyl', c: [x, z], r: 0.1, y: [y, y + 2.4] }); };

/** 繩欄：沿折線立樁，兩道繩；y1 給斜坡用 */
function rail(a, b, y, y1 = y) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2.3)), at = (i) => [a[0] + (b[0] - a[0]) * i / n, y + (y1 - y) * i / n, a[1] + (b[1] - a[1]) * i / n];
  for (let i = 0; i <= n; i++) {
    const p = at(i); post(p[0], p[2], p[1] - 0.35, p[1] + 1.12, 1.15);
    if (i === n) break;
    const q = at(i + 1), dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz);
    for (const low of [0, 0.42]) inst.push(['rope_span', [dz / l, 0, dx, p[0], 0, 1, q[1] - p[1], p[1] - low, -dx / l, 0, dz, p[2]]]);
  }
  // 斜的欄杆分段登記，碰撞高度才跟得上腳下的坡
  for (let i = 0; i < n; i++) { const p = at(i), q = at(i + 1); wall([p[0], p[2]], [q[0], q[2]], Math.min(p[1], q[1]) - 0.2, Math.max(p[1], q[1]) + 1); }
}

/** 崖邊平台：木板鋪面、外緣大樑、每 3.6 公尺一組托樑與斜撐，斜撐腳踩進岩壁。out 是離開岩壁的方向 */
function deck(x0, x1, z0, z1, y, out, foot) {
  const w = x1 - x0, d = z1 - z0, nx = Math.max(1, Math.round(w / 2.9)), nz = Math.max(1, Math.round(d)), sx = w / nx / 2, sz = d / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) inst.push(['plank_ramp', [sx, 0, 0, x0 + (i + 0.5) * w / nx, 0, 1, 0, y, 0, 0, sz, z0 + j * sz]]);
  quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]);
  const along = out[0] === 0, a0 = along ? x0 : z0, a1 = along ? x1 : z1, n = Math.max(1, Math.round((a1 - a0) / 3.6));
  const lip = along ? (out[1] < 0 ? z0 : z1) : (out[0] < 0 ? x0 : x1), back = along ? (out[1] < 0 ? z1 : z0) : (out[0] < 0 ? x1 : x0), sgn = along ? out[1] : out[0];
  const P = (a, b, h) => (along ? [a, h, b] : [b, h, a]);
  beam(P(a0, lip - sgn * 0.25, y - 0.2), P(a1, lip - sgn * 0.25, y - 0.2), 2, 1.4);
  for (let i = 0; i <= n; i++) {
    const a = a0 + 0.2 + (a1 - a0 - 0.4) * i / n;
    beam(P(a, back - sgn * 1.2, y - 0.2), P(a, lip, y - 0.2), 1.8, 1.4);
    beam(P(a, lip - sgn * 0.5, y - 0.5), P(a, foot, y - 6.4), 1.7, 1.2);
    beam(P(a, lip - sgn * (Math.abs(lip - back) * 0.55), y - 0.5), P(a, foot, y - 4), 1.4, 1);
  }
}

/** 直線階梯，沿 x 走；每階約 0.2 公尺 */
function stairs(xa, ya, xb, yb, zc, half) {
  const n = Math.ceil(Math.abs(yb - ya) / 0.21), run = Math.abs(xb - xa) / n;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; inst.push(['plank_step', [0, 0, run / 0.31, xa + (xb - xa) * t, 0, 1.5, 0, ya + (yb - ya) * ((i + 1) / n), -half, 0, 0, zc]]); }
  for (const s of [-1, 1]) { const z = zc + s * (half - 0.08); beam([xa, ya - 0.05, z], [xb, yb - 0.05, z], 1.7, 1.5); rail([xa, z], [xb, z], ya, yb); }
  quad([xa, ya, zc - half], [xa, ya, zc + half], [xb, yb, zc + half], [xb, yb, zc - half]);
}

// ── 棧橋盡頭 ────────────────────────────────────────────────
// 西棧橋是泊位：封起橋頭、架吊臂。東棧橋往南接長橋。
rail([419, -687], [423.4, -687], DECK);
put('crane', 420.9, DECK, -689.4, -Math.PI / 2);
put('crate_stack', 422.5, DECK, -691.7, 0.2); put('rope_coil', 419.8, DECK, -692.4); put('bollard', 419.5, DECK, -687.5); put('bollard', 422.9, DECK, -687.5);

// 橋面和棧橋同寬：居民會在附近走動，橋太窄時迎面就過不去
const BX = 431.8, HALF = 2.2, WIDE = HALF / 1.7, B0 = -686, B1 = -632.4, SPANS = 7, STEP = (B1 - B0) / SPANS;
for (let i = 0; i < SPANS; i++) {
  const z = B0 + (i + 0.5) * STEP;
  inst.push(['pier_tall', [0, 0, WIDE, BX, 0, 1, 0, DECK, -STEP / 8, 0, 0, z]]);
  // 低潮時水面比橋樁腳還低，往下接到海床
  for (const e of [-0.47, 0, 0.47]) for (const s of [-1.45 * WIDE, 1.45 * WIDE]) post(BX + s, z + e * STEP, -6.4, DECK - 13.6, 2.6);
  for (const s of [-1.45 * WIDE, 1.45 * WIDE]) beam([BX + s, DECK - 14.2, z - STEP / 2], [BX + s, DECK - 14.2, z + STEP / 2], 1.6, 1.3);
}
for (const s of [-HALF, HALF]) wall([BX + s, B0], [BX + s, B1], DECK - 0.2, DECK + 1);
quad([BX - HALF, DECK, B0 - 0.1], [BX - HALF, DECK, B1 + 0.1], [BX + HALF, DECK, B1 + 0.1], [BX + HALF, DECK, B0 - 0.1]);
for (const i of [1, 3, 5]) lamp(BX + (i % 4 === 1 ? 1.95 : -1.95), DECK, B0 + i * STEP, i % 4 === 1 ? Math.PI : 0);

// ── 南岸下層：東聚落（橋頭）→ 崖邊窄道 → 西聚落 → 轉角 → 瞭望台 ──────
const N = [0, -1];
deck(408, 441, -632.4, ROCK, DECK, N, -617);
rail([408, -632.4], [BX - HALF, -632.4], DECK); rail([BX + HALF, -632.4], [441, -632.4], DECK);
rail([408, -632.4], [408, -627.4], DECK);
rail([441, -632.4], [441, -631.62], DECK); rail([441, -629.18], [441, ROCK - 2], DECK);
deck(385, 408, -627.4, ROCK, DECK, N, -617);
rail([385, -627.4], [408, -627.4], DECK);
deck(361, 385, -631.4, ROCK, DECK, N, -617);
rail([361, -631.4], [385, -631.4], DECK); rail([385, -631.4], [385, -627.4], DECK); rail([361, -631.4], [361, -626.6], DECK);
deck(346.5, 361, -626.6, ROCK, DECK, N, -617);
rail([346.5, -626.6], [361, -626.6], DECK);
deck(336.6, 346.5, -649, ROCK, DECK, [1, 0], 341.4);
rail([346.5, -649], [346.5, -626.6], DECK); rail([338, -649], [346.5, -649], DECK);

// 橋頭：崖屋、貨場、往上層的階梯
put('house_cliff', 436.2, DECK, -625, Math.PI);
stairs(425, DECK, 409, UPPER, -624.2, 1.15);
put('crane', 411.2, DECK, -630.6, Math.PI / 2);
[['crate_stack', 414.6, -631, 1.5], ['barrel_salt', 416.6, -631.3, 0], ['barrel_salt', 417.5, -631.5, 0], ['sack_pile', 419.6, -631, 0.3], ['salt_pile_small', 421.8, -631.2, 0], ['stall_salt', 425.4, -630.6, 0], ['rope_coil', 409.2, -628.6, 0], ['bench', 439.2, -631.4, 0], ['barrel_water', 440.3, -629.4, 0], ['notice_board', 428.6, -623.6, Math.PI]].forEach(([n, x, z, ry]) => put(n, x, DECK, z, ry));
lamp(429.1, DECK, -631.9, Math.PI); lamp(434.6, DECK, -631.9); lamp(408.5, DECK, -627.9);
put('bunting', 422.5, DECK + 4.6, -628.2, 0.1); put('bunting', 430.3, DECK + 4.8, -628.6, -0.08);

// 窄道下方壓著上層；西聚落曬魚、補網
put('barrel', 387, DECK, -623.2); put('crate', 402.6, DECK, -623.1, 0.3); lamp(396.4, DECK, -627);
put('house_cliff_tall', 378, DECK, -625, Math.PI);
[['buoy_shed', 365.6, -624.4, Math.PI], ['fish_line', 364, -629.6, 0], ['fish_line', 367.4, -629.6, 0], ['fish_table', 369.2, -623.2, 0], ['drying_rack', 383.4, -629.4, 1.57], ['net_pile', 362.6, -627.8, 0.4], ['basket_fish', 367.2, -624, 0], ['barrel', 362.2, -623, 0]].forEach(([n, x, z, ry]) => put(n, x, DECK, z, ry));
lamp(361.6, DECK, -630.8); lamp(384.4, DECK, -630.8, Math.PI); put('bunting', 375, DECK + 4.4, -630.6, 0.05);

// 西端瞭望台：看得到整個海灣入口
put('lookout_hut', 341.2, DECK, -644.6, Math.PI / 2); put('brazier', 345.3, DECK, -647.8); put('crate_stack', 340.2, DECK, -638.6, 0); put('winch', 345, DECK, -635.4, 1.2); put('barrel', 340.4, DECK, -633.6);
lamp(346, DECK, -627.2); lamp(346, DECK, -640, Math.PI / 2);

// ── 南岸上層 ──────────────────────────────────────────────
deck(383, 409, -628.2, ROCK_UP, UPPER, N, -614.6);
rail([383, -628.2], [409, -628.2], UPPER); rail([383, -628.2], [383, ROCK_UP - 2], UPPER);
rail([409, -628.2], [409, -625.27], UPPER); rail([409, -623.13], [409, ROCK_UP - 2], UPPER);
put('house_cliff', 390.4, UPPER, -622.4, Math.PI); put('house_cliff_tall', 401.6, UPPER, -622.2, Math.PI);
[['bee_skep', 383.8, -627.4, 0.4], ['bench', 397, -621.4, 0], ['barrel_water', 407.6, -627.2, 0], ['table_set', 384.9, -623.4, 0]].forEach(([n, x, z, ry]) => put(n, x, UPPER, z, ry));
lamp(396, UPPER, -621, Math.PI / 2); lamp(408.4, UPPER, -627.6, Math.PI); put('bunting', 392, UPPER + 4.2, -627.8, 0.06); put('bunting', 400.6, UPPER + 4.2, -627.8, -0.06);

// 屋後到岩壁之間的貨物
[['crate_stack', 432, -619.2, 0.2], ['barrel_salt', 434.4, -618.8, 0], ['sack_pile', 437.4, -619, 1.1], ['barrel', 420.6, -619.4, 0], ['crate', 418.8, -619.2, 0.5], ['crate_stack', 402, -619.6, 1.4], ['barrel_water', 394.4, -619.4, 0], ['net_pile', 389.6, -619.2, 0.7], ['crate_stack', 378.6, -619.2, 0], ['barrel_salt', 374.4, -619, 0], ['rope_coil', 366, -619.2, 0], ['basket_fish', 355, -619.4, 0]].forEach(([n, x, z, ry]) => put(n, x, DECK, z, ry));
[['crate_stack', 390, -617.4, 0.1], ['barrel', 393, -617.2, 0], ['sack_pile', 401.6, -617, 0.4]].forEach(([n, x, z, ry]) => put(n, x, UPPER, z, ry));

// ── 往東接回草坡 ────────────────────────────────────────────
stairs(441, DECK, 457.6, HILL, -630.4, 1.3);
for (const [x, y] of [[445.4, 0], [450.4, 0]]) for (const z of [-631.4, -629.4]) post(x, z, y, DECK + (HILL - DECK) * (x - 441) / 16.6 - 0.3, 2.2);

// ── 岩壁腳下的礁石，打散筆直的水線 ─────────────────────────────
[['reef_low', 398, -634, 0.6, 0.8], ['reef_low', 372, -641, 2.4, 0.9], ['reef_low', 352, -662, 4, 1], ['reef', 349, -690, 1.1, 0.8], ['reef_low', 414, -642, 3.3, 0.55], ['boulder_dark', 424, -626, 0, 1.6]].forEach(([n, x, z, ry, s]) => { put(n, x, 0, z, ry, s); });

[['merchant', 425.4, DECK, -629, Math.PI], ['porter', 415.6, DECK, -628.8, 0.6], ['fisher', 369.2, DECK, -625.4, 3.1], ['matron', 374.6, DECK, -628.6, 2.4], ['guard', 343.6, DECK, -646.6, 2.2], ['crowd', 398, UPPER, -626.2, 3], ['walk', 432, DECK, -630, 3.1], ['fisher', 352.6, DECK, -625.4, 3]].forEach(([role, x, y, z, ry], i) => people.push({ role, x, y, z, ry, site: 'market', id: `quay-${i}` }));

// ── 燈光與遮蔽 ─────────────────────────────────────────────
// 主場景的燈光是逐件算好存在資料裡的，這裡照同一個欄位補上：離燈越近越亮，平台底下的木架比較暗。
const GLOW = { lamp_post: [0.53, 2.31, 0], brazier: [0, 0.74, 0], stall_salt: [1.33, 1.73, 1.12], house_cliff: [-4.35, 1.87, 1.69], house_cliff_tall: [0.99, 1.87, 2.75] };
const place = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
const fires = inst.filter(([n]) => GLOW[n]).map(([n, m]) => place(m, GLOW[n]));
for (const e of inst) {
  const [n, m] = e, mid = n === 'plank_ramp' || n === 'plank_beam' ? [0, 0, 0.5] : [0, 0, 0], [x, y, z] = place(m, mid);
  let glow = 0;
  for (const f of fires) glow += 0.62 / (1 + 0.16 * ((f[0] - x) ** 2 + (f[1] - y) ** 2 + (f[2] - z) ** 2));
  const under = /^plank_(beam|post)$/.test(n) && (y < DECK - 0.6 || (y > DECK + 3 && y < UPPER - 0.6));
  e.push(under ? 0.62 : 0.84, n === 'lamp_post' ? 0.76 : Math.min(0.6, under ? glow * 0.35 : glow));
}

/** 長橋與南岸都算外港市集的一部分（地名、安全圈） */
export const onSouthQuay = (x, z) => (x > 334 && x < 459 && z > -651 && z < -616) || (Math.abs(x - BX) < 4 && z >= B0 && z < -630);

/** 沿著畫面上看到的岩面立一道碰撞，角色才不會走進石頭裡。cast(起點, 方向, 最遠) 回傳距離，見 cliff.js。
    ground(x, z) 是腳下判定用的地形高度：它在有些地方比畫面上的岩面更早高過木板，要停在那之前，免得踩上看不見的斜坡。 */
export function rockWalls(cast, ground = () => -Infinity) {
  const out = [], face = (from, dir, far) => { let d = Infinity; for (const h of [0.35, 0.9, 1.5]) d = Math.min(d, cast({ x: from[0], y: from[1] + h, z: from[2] }, dir, far)); return d === Infinity ? null : d - 0.05; };
  for (const [x0, x1, z, y] of [[336.6, 441, -632, DECK], [383, 409, -628, UPPER]]) {
    let last = null;
    for (let x = x0; x <= x1 + 0.01; x += 1.05) {
      const d = face([x, y, z], { x: 0, y: 0, z: 1 }, 26); let at = null; if (d !== null) { let s = 0; while (s < d && ground(x, z + s) < y + 0.1) s += 0.1; at = [x, z + Math.min(d, s + 0.25)]; }
      if (at && last) out.push({ k: 'seg', a: last, b: at, y: [y - 0.2, y + 2.2], t: 0.12 });
      last = at;
    }
  }
  return out;
}

export const southQuay = { inst, walk, solid, people };
