// plazaplan.js — 第 61 层 转移门广场的图纸（2026-12-28）
//   所有数字的唯一来源：砌石头的（plazakit.js）、材质（pzstone.js）、地面（pzfloor.js）、立起来（plaza.js）、走路和挡人（map.js）、烤明暗（isle_src/bake/pz_export.mjs）都照这里
//   尺寸从原著四张图量出来（拿人的身高当尺）：大门约 31 米高、两根大柱中心隔 18.8 米；拱廊一间 5 米宽、到尖饰 13 米高
//     → 我们的广场半径是原著的两倍（2026-12-25），所以大门、拱廊一起等比放大 1.45、1.4 倍，高矮比例还是原著的（拱廊＝大门的四成高）
//   座标：以广场中心为原点，大门朝 −z、站在中间面对大门时 +x 在右手边；y＝离石板面几米。搬到世界：toWorld(x, z)
export const PZ = { x: -2166.6, z: -720, r: 56.6, y: 3 }, QY = { x0: PZ.x + PZ.r - 2, len: 50, w: 20, y: 2.6 };   // 跟 layout.js 的 PLAZA、PIER 同一组数字（tools/pzcheck.mjs 会比）
export const toWorld = (x, z) => [PZ.x - z, PZ.z + x];
const { PI, sin, cos, asin, atan2, hypot, abs, floor, min, max } = Math, TAU = PI * 2;

// ───────── 大门 ─────────  z 离中心多远、X 柱子离门中线多远、T 门框半厚；其他是高度
export const GATE = {
  z: -(PZ.r - 3.5), X: 13.5, T: 1.46,
  leg: 7.5, wide: 9.15, yLeg: 23.6, yPin: 27.75, yWide: 29.8, yTop: 37.0,      // 门洞：耳朵里面那条直边离中线、最宽半宽、耳朵底、收腰、最宽、尖顶各多高
  yBead: 38.1, yNic: 38.62, yCor: 40.05, yEnd: 40.8,                           // 珠串线脚、一排小拱、檐口、门框顶
  nic: 18, pitch: 1.3,                                                         // 门框顶一排几个小拱、隔几米
};
// ───────── 拱廊 ─────────  r 柱子中心离广场中心、x0 第一根柱离门中线、n 几间
const R0 = 53.6, X0 = 17.4, N = 43, A0 = asin(X0 / R0), DA = (TAU - 2 * A0) / N;
export const RING = { r: R0, n: N, a0: A0, da: DA, hb: R0 * sin(DA / 2), T: 0.5,   // hb＝半间宽、T＝墙半厚
  yb: 9.2, yw: 13.96, ys: 14.88, yn: 15.42, yc: 15.8, yp: 16.32,                // 墙底、砖墙顶、大石板带顶、小拱排顶、檐口顶、压顶石顶
  leg: 1.3, wide: 2.36, yPin: 9.92, yWide: 11.38, yTop: 12.78 };                // 拱洞
export const colAt = (k) => { const a = A0 + k * DA; return [R0 * sin(a), -R0 * cos(a), a]; }, bayAt = (k) => { const a = A0 + (k + 0.5) * DA, r = R0 * cos(DA / 2); return [r * sin(a), -r * cos(a), a]; };
// ───────── 转移石台 ─────────  原著约 6.4 米宽；K＝放大几倍
//   2026-12-29：石台整座放大 MK 倍、抬到圆坛（DAIS）上面。MON0＝砌石头用的原尺寸；MON＝放大、抬高以后真正站在广场上的数字（挡人、台阶、青光、地面倒影都读它，高度都从广场的石板算起）
export const MON0 = { h: 0.46, step: 0.23, w: 4.05, d: 3.05, tw: 0.36,           // 台面多高、一级多高、台面半宽半深、踏步多深
  ob: [[-3.96, 2.96], [3.96, 2.96], [-3.96, -2.96], [3.96, -2.96]], obw: 0.45, obh: 3.86,   // 四根方尖碑在哪、方座半宽、总高
  st: { z0: -0.35, z1: -1.10, zb: -1.75, w0: 2.46, w1: 2.236, y: 2.14 },  /* 2026-12-29 收矮（原本 2.86）：圆坛把它抬高以后，站在后面看不到远处的城 */          // 石碑：脚的前缘、顶的前缘、背面、下半宽、上半宽、顶多高（离石板）
  r1: 6.1, r2: 8.1 };                                                           // 地砖从 r2 开始往外一圈圈排（圆坛盖住了里面，这两个数字不能动，不然 14 米外的砖会跟着跑）
// ───────── 圆坛 ─────────  从外往里：两级圆台阶 → 宽宽的圆台（铭文环、十六枚圆章、四座石墩铜水盆）→ 再高一级的内坛，石台站在上面
export const DAIS = { ra: 13.92, ha: 0.18, rb: 13.30, hb: 0.36, rc: 8.30, hc: 0.52,   // 三级：外半径、顶面多高
  bowl: { r: 12.12, n: 4, R: 0.68, h: 1.12 } };                                 // 石墩铜水盆：离中心几米、几座（四个斜角；正东正西正南正北空着当走道）、盆口半径、盆口离圆台面多高
const MK = 1.15, S1 = (v) => v * MK;
export const MONK = { k: MK, y: DAIS.hc };                                      // 放大几倍、抬多高
export const MON = { h: DAIS.hc + S1(MON0.h), step: S1(MON0.step), w: S1(MON0.w), d: S1(MON0.d), tw: S1(MON0.tw), ob: MON0.ob.map((q) => q.map(S1)), obw: S1(MON0.obw), obh: DAIS.hc + S1(MON0.obh),
  st: { z0: S1(MON0.st.z0), z1: S1(MON0.st.z1), zb: S1(MON0.st.zb), w0: S1(MON0.st.w0), w1: S1(MON0.st.w1), y: DAIS.hc + S1(MON0.st.y) }, r1: MON0.r1, r2: MON0.r2 };
// ───────── 大气版（2026-12-29）─────────  四条大道、四座弯月水池、六根荣誉柱、三座侧门
export const GRAND = { av: 5.0, bd: 0.9,                                       // 大道：半宽、两边深色石带多宽
  pool: { r0: 19.5, r1: 33, c: 8, h: 0.46, f: 26.4 },                           // 水池：内外半径、离大道中线多远、池边多高、喷泉离中心几米
  hon: [[-7.7, 41, 0], [7.7, 41, 0], [41, -7.7, -Math.PI / 2], [41, 7.7, -Math.PI / 2], [-41, -7.7, Math.PI / 2], [-41, 7.7, Math.PI / 2]],   // 荣誉柱：在哪、朝哪
  crown: [9, 21, 33],
  lan: { y: 1.21, hh: 0.25 },                                                    // 池角的金框小提灯：玻璃中心多高、玻璃半高
  fire: { off: 4.2, h: 1.34, s: 0.62, gz: -48.0 } };                                       // 铜火盆：摆在荣誉柱前面几米、盆口多高、火放大几倍；gz＝大门两脚前面那两座在哪                                                         // 拱廊第几间变成侧门（正右、正后、正左）
// ───────── 码头 ─────────
// 夜里的灯（2026-12-29）：十六盏池角提灯、八座火盆（六根荣誉柱、大门两脚）。拱廊照原著不挂灯
export const LANS = [0, 1, 2, 3].flatMap((k) => { const { r0, r1, c: C } = GRAND.pool, e0 = Math.sqrt(r0 * r0 - C * C), e1 = Math.sqrt(r1 * r1 - C * C), c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k]; return [[C, e1], [C, e0], [e0, C], [e1, C]].map(([x, z]) => [x * c - z * s, x * s + z * c]); });
export const FIRES = [...GRAND.hon.map(([x, z]) => (Math.abs(x) > Math.abs(z) ? [x - Math.sign(x) * GRAND.fire.off, z] : [x, z - Math.sign(z) * GRAND.fire.off])), [-GATE.X, GRAND.fire.gz], [GATE.X, GRAND.fire.gz]];
export const LAMPS = [0, 1, 2, 3].map((k) => [-(QY.w / 2 - 0.95), -PZ.r + 2 - 17 - k * 9.6]), LAMP = { h: 8.6, arm: 1.55, drop: 7.25 };   // 四盏弯脖子灯（站在广场看过去在左手边）、杆多高、往里弯出去几米、玻璃中心多高
export const RIM = { n: 48, r: PZ.r, in: 52.8 };                                // 最外一圈宽宽的边石：分几段、外半径、里半径（原著：柱子就站在它的内缘）
export const BOLL = { r: 55.72 };                                               // 蘑菇形系船柱：在柱子外面、靠水那边（原著）

// ───────── 走路：挡人的、台阶 ─────────  回世界座标（map.js 的 PLAZA_SOLID、PLAZA_STEP）
export function plazaBlocks() {
  const S = [], Y = PZ.y, at = (x, z) => { const [a, b] = toWorld(x, z); return { x: a, z: b }; }, box = (x, z, w, d, yaw, top) => S.push({ ...at(x, z), w, d, yaw, top });   // 方：w × d、转 yaw、顶多高
  for (const s of [-1, 1]) { box(s * GATE.X, GATE.z, 4.84, 4.84, 0, Y + 2.8); S.push({ ...at(s * GATE.X, GATE.z), r: 1.78, H: Y + 33 }); }
  for (let k = 0; k <= RING.n; k++) { const [x, z, a] = colAt(k); if (GRAND.crown.some((q) => k === q || k === q + 1)) { box(x, z, 2.4, 2.9, a - PI / 2, Y + 18); S[S.length - 1].low = 1; S.push({ ...at(x, z), r: 1.42, H: Y + 18 }); continue; }   /* 侧门的方塔：人照方的挡，镜头照圆的挡（才会顺着滑过去，不会跳一下） */ box(x, z, 1.36, 1.36, a - PI / 2, Y + 2.1); box(x, z, 0.9, 0.9, a - PI / 2, Y + 9); }
  for (let k = 0; k < RING.n; k++) { const a = RING.a0 + (k + 0.5) * RING.da; S.push({ ...at(BOLL.r * sin(a), -BOLL.r * cos(a)), r: 0.36, low: 1 }); }
  const q = MON.st; box(0, (q.z0 + q.zb) / 2, q.z0 - q.zb, q.w0 * 2, 0, Y + q.y); for (const [x, z] of MON.ob) box(x, z, MON.obw * 2 + 0.06, MON.obw * 2 + 0.06, 0, Y + MON.obh);
  { const w = DAIS.bowl; for (let k = 0; k < w.n; k++) { const a = (k + 0.5) / w.n * TAU; S.push({ ...at(-sin(a) * w.r, cos(a) * w.r), r: w.R + 0.02, H: Y + DAIS.hb + w.h + 0.24 }); } }   // 四座石墩铜水盆
  for (const [x, z] of GRAND.hon) box(x, z, 2.3, 2.3, 0, Y + 11);
  for (const [x, z] of FIRES) S.push({ ...at(x, z), r: 0.80, H: Y + GRAND.fire.h + 0.1, low: 1 });   // 铜火盆
  for (let k = 0; k < 4; k++) { const c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k]; for (const [x0, z0, x1, z1] of poolEdge()) { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, dx = x1 - x0, dz = z1 - z0; S.push({ ...at(mx * c - mz * s, mx * s + mz * c), w: hypot(dx, dz) + 0.06, d: 0.94, yaw: atan2(dx * c - dz * s, -(dx * s + dz * c)), top: Y + GRAND.pool.h, low: 1 }); }
    const { r0, r1, c: C } = GRAND.pool, e0 = Math.sqrt(r0 * r0 - C * C), e1 = Math.sqrt(r1 * r1 - C * C); for (const [x, z] of [[C, e0], [C, e1], [e0, C], [e1, C]]) S.push({ ...at(x * c - z * s, x * s + z * c), w: 1.06, d: 1.06, yaw: 0, top: Y + 1.85, low: 1 }); }   // 水池的矮边、四个角的方墩
  for (const a of [1, 3, 5, 7]) S.push({ ...at(GRAND.pool.f * sin(a * PI / 4), GRAND.pool.f * cos(a * PI / 4)), r: 2.2, H: Y + 4.1 });   // 喷泉（镜头不会穿进石盘里）
  for (const [x, z] of LAMPS) S.push({ ...at(x, z), r: 0.44 }); return S;
}
// 夜里会挡住火光、灯光的东西（lamp.js 的 pzOcc 照它算影子）：[世界 x, z, 半径, 顶在世界多高]；站着的人由 map.js 另外加
export function plazaCuts() {
  const L = [], add = (x, z, r, h) => { const [a, b] = toWorld(x, z); L.push([a, b, r, PZ.y + h]); };
  for (const [x, z] of GRAND.hon) { add(x, z, 1.50, 1.24); add(x, z, 0.78, 11.2); }
  for (const s of [-1, 1]) { add(s * GATE.X, GATE.z, 2.55, 2.8); add(s * GATE.X, GATE.z, 1.72, 30); }
  for (let k = 0; k <= RING.n; k++) { const [x, z] = colAt(k), t = GRAND.crown.some((q) => k === q || k === q + 1); add(x, z, t ? 1.30 : 0.50, t ? 18 : 9.2); }
  for (const [x, z] of LANS) { add(x, z, 0.50, GRAND.pool.h + 0.30); add(x, z, 0.19, 1.80); }
  for (const [x, z] of FIRES) add(x, z, 0.62, GRAND.fire.h);
  for (const a of [1, 3, 5, 7]) { const x = GRAND.pool.f * sin(a * PI / 4), z = GRAND.pool.f * cos(a * PI / 4); add(x, z, 1.42, 0.62); add(x, z, 0.50, 3.9); }
  { const w = DAIS.bowl; for (let k = 0; k < w.n; k++) { const a = (k + 0.5) / w.n * TAU; add(-sin(a) * w.r, cos(a) * w.r, w.R * 0.92, DAIS.hb + w.h); } }
  return L;
}
export const inPool = (dx, dz) => { const a = abs(dx), b = abs(dz), r = hypot(a, b), { r0, r1, c } = GRAND.pool; return r > r0 && r < r1 && min(a, b) > c; };   // 离广场中心往东 dx、往南 dz 米：是不是在水池里（不能站）
function poolEdge() {   // 水池边的中线，切成一段段（x、z 都是正的那一格）
  const { r0, r1, c } = GRAND.pool, o = 0.08, L = [], arc = (r, n) => { const a = asin(c / r); let p = null; for (let i = 0; i <= n; i++) { const t = a + (PI / 2 - 2 * a) * i / n, q = [cos(t) * r, sin(t) * r]; if (p) L.push([...p, ...q]); p = q; } }; arc(r1 + o, 18); arc(r0 - o, 8);
  const e0 = Math.sqrt(r0 * r0 - c * c), e1 = Math.sqrt(r1 * r1 - c * c); for (let i = 0; i < 8; i++) { const a = e0 + (e1 - e0) * i / 8, b = e0 + (e1 - e0) * (i + 1) / 8; L.push([c - o, a, c - o, b], [a, c - o, b, c - o]); } return L; }
export const STEPS = [[MON.d, MON.w, MON.h], [MON.d + MON.tw, MON.w + MON.tw, MON.h - MON.step]];   // 石台的台阶 [世界 x 方向半宽, 世界 z 方向半宽, 比石板高几米]，从最高那级排起
export const ROUND = [[DAIS.rc - 0.02, DAIS.hc], [DAIS.rb - 0.02, DAIS.hb], [DAIS.ra - 0.02, DAIS.ha]];   // 圆坛的三级 [半径, 比石板高几米]，从最高那级排起
const relief = (r, a) => {   // 圆坛面上雕的高低：石瓣、凹格、圆章、石芒（跟 pztp.js 同一组数字），脚才不会陷进去或浮起来
  const near = (n) => { const w = TAU / n, k = a / w; return (k - Math.round(k)) * w; };                                             // 离最近的第几等分线几弧度
  if (r < 7.5) { const q = abs(near(24)) * r / (r < 6.545 ? r * 0.1264 : 0.827 * Math.sqrt(max(1e-6, 1 - ((r - 6.545) / 0.96) ** 2))); return q < 0.97 && r < 7.46 ? (0.014 + 0.050 * min(1, max(0, (r - 3.9) / 2))) * 0.92 : 0; }
  if (r < 8.54 || r > 10.5) return 0; const x = abs(sin(near(16))) * r; if (x < 0.27 || r < 8.70 || r > 10.40) return x < 0.125 ? 0.034 * (1 - x / 0.125) * min(1, max(0, r < 9.32 ? (r - 8.54) / 0.78 : (10.5 - r) / 1.18)) : 0;   // 石条
  const e = PI / 8 - abs(near(16)) - PI / 16, d = hypot(r * cos(e) - 9.55, r * sin(e)); return d < 0.81 ? 0.004 + 0.034 * (1 - (d / 0.81) ** 2) : d < 0.86 ? 0.02 : -0.04; };   // 圆章、铜圈、凹格
export const padTop = (dx, dz) => {
  for (const [a, b, h] of STEPS) if (abs(dx) <= a && abs(dz) <= b) { if (h < MON.h || abs(dz) > 1.95 * MK || -dx < MON.st.z0 || -dx > 2.85 * MK) return h; const d = hypot(dz, -dx - 1.22 * MK); return h + MK * (0.03 + (d < 0.8 * MK ? 0.026 * (1 - (d / (0.8 * MK)) ** 2) : 0)); }   // 中间那块大石板高 3 公分、圆章再鼓一点
  const r = hypot(dx, dz); for (const [q, h] of ROUND) if (r <= q) return h + relief(r, atan2(dz, -dx)); return 0; };   // 离广场中心往东 dx、往南 dz 米：脚下比石板高几米
void floor; void cos;
