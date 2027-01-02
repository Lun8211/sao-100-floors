// 第 61 层修道院：每一栋的位置和尺寸（真实的米；东 e、南 s、高 h；教堂地面＝0）
// 平面照 Édouard Corroyer 1877 年《Description de l'abbaye du Mont Saint-Michel》的平面图逐面墙量（公有领域）；
// 高度从正南面照片和 1875 年剖面图量：金天使顶 78、方塔檐口 33.6、中殿屋脊 19.2、唱诗堂屋脊 28.8、南面楼脚 −26、北面楼脚 −23
import { M, RAMP } from './abbeykit.js';

const D2 = Math.PI / 180, TC = [2, 0];   // TC＝方塔中心（尖塔在这上面）
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];

// 2026-12-23 城堡底部跟地面接起来：
//   墙脚、扶壁脚一律往下伸到比脚下最低的地再低 3 米以上（画出来的地形网格、岩坡都量过）
//   从高处看得到背面的墙（女儿墙、山墙、残墙）补上背面和顶面：F＝墙、prof＝墙顶折线 [u, h]、h0＝背面从多高起、th＝多厚、ends＝左右两头也封
function slab(K, F, prof, h0, th, o = {}) {
  const N = prof.length - 1, at0 = F.at, at = (u, h, z) => at0(z < 0 ? Math.min(prof[N][0] - (o.m1 ?? 0), Math.max(prof[0][0] + (o.m0 ?? 0), u)) : u, h, z);   // m0、m1：转角斜切，背面往里收几米
  K.withSt({ m: o.m ?? K.st.m, seed: 0, ao: 0.92 }, () => {
    K.flat([...prof.map(([u, h]) => [-u, h]), [-prof[prof.length - 1][0], h0], [-prof[0][0], h0]].filter((p, i, L) => i === 0 || Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) > 0.01).reverse(), [], (a, h) => at(-a, h, -th), { n: [-F.n[0], 0, -F.n[1]] });
    if (o.cap !== false) for (let i = 0; i + 1 < prof.length; i++) { const [u0, y0] = prof[i], [u1, y1] = prof[i + 1]; if (Math.abs(u1 - u0) + Math.abs(y1 - y0) > 0.02) K.quad(at(u0, y0, 0), at(u1, y1, 0), at(u1, y1, -th), at(u0, y0, -th)); }
    if (o.ends) { const [a, b] = [prof[0], prof[prof.length - 1]]; K.quad(at(a[0], h0, -th), at(a[0], h0, 0), at(a[0], a[1], 0), at(a[0], a[1], -th)); K.quad(at(b[0], h0, 0), at(b[0], h0, -th), at(b[0], b[1], -th), at(b[0], b[1], 0)); }
  });
}
const flatTop = (F, h) => [[0, h], [F.L, h]];
const box6 = (K, F, u0, u1, h0, h1, o0, o1) => { K.box2(F, u0, u1, h0, h1, o0, o1); K.withSt({ ao: 0.5 }, () => K.quad(F.at(u0, h0, o0), F.at(u1, h0, o0), F.at(u1, h0, o1), F.at(u0, h0, o1))); };   // 六面都有的石块（底下看得到的时候用）

// ---------- 教堂：中殿、侧廊、南北横翼、方塔 ----------
export function church(K) {
  const { wall, band, corb, fbox, butt, ring, gableRoof, coping, roof, withSt, face, quad } = K;
  K.set({ m: M.ASH, foot: -2, t: 0.55, top: 15 });
  const bay = [-7.1, -12.3, -17.9, -23.6], pier = [-9.6, -15, -20.7];
  for (const s of [1, -1]) {   // 中殿高窗那层（南、北）
    const F = s > 0 ? wall([-27.2, 5.6], [-4.6, 5.6], 6, 14.5, { ops: bay.map((e) => ({ k: 'arc', u: e + 27.2, h: 9.7, w: 1.15, H: 2.5, sp: 0.22, hood: 0.13 })) })
      : wall([-4.6, -5.6], [-27.2, -5.6], 6, 14.5, { ops: bay.map((e) => ({ k: 'arc', u: -4.6 - e, h: 9.7, w: 1.15, H: 2.5, sp: 0.22, hood: 0.13 })) });
    for (const e of pier) { const u = s > 0 ? e + 27.2 : -4.6 - e; fbox(F, u - 0.45, u + 0.45, 6, 13.9, 0, 0.26, 'b'); }
    band(F, 0, F.L, 9.1, 0.22, 0.16); corb(F, 0, F.L, 14.15, { sp: 0.85 });
    // 侧廊
    const A = s > 0 ? wall([-27.2, 10], [-3.7, 10], -15, 7, { ops: [-7.1, -12.3, -16.2].map((e) => ({ k: 'arc', u: e + 27.2, h: 2.4, w: 1.6, H: 3.5, sp: 0.3, hood: 0.15 })) })
      : wall([-3.7, -10], [-27.2, -10], -15, 7, { ops: bay.map((e) => ({ k: 'arc', u: -3.7 - e, h: 2.4, w: 1.6, H: 3.5, sp: 0.3, hood: 0.15 })) });
    for (const e of [-9.6, -14.4]) { const u = s > 0 ? e + 27.2 : -3.7 - e; butt(A, u, 1.1, [[-15, 0.7]], 6.2, { k: 1.2 }); }
    band(A, 0, A.L, 1.7, 0.2, 0.15); corb(A, 0, A.L, 6.65, { sp: 0.85 });
    roof(s > 0 ? [[-27.2, 6.95, 10.5], [-3.7, 6.95, 10.5], [-3.7, 9.7, 5.6], [-27.2, 9.7, 5.6]] : [[-3.7, 6.95, -10.5], [-27.2, 6.95, -10.5], [-27.2, 9.7, -5.6], [-3.7, 9.7, -5.6]]);
    withSt({ m: M.LEAD }, () => { const z = s * 10.5; quad(...(s > 0 ? [[-27.2, 6.78, z], [-3.7, 6.78, z], [-3.7, 6.95, z], [-27.2, 6.95, z]] : [[-3.7, 6.78, z], [-27.2, 6.78, z], [-27.2, 6.95, z], [-3.7, 6.95, z]])); });
  }
  gableRoof([-27.3, 0], [-4.6, 0], 5.6, 14.6, 19.2, { ov: 0.62, end: 0.05 });
  {   // 南侧廊的大门：伸出来的尖拱门廊，上面一个石山墙
    const w = 7.4, F = wall([-25.1, 12.5], [-17.7, 12.5], 0, 5, { prof: [[0, 5.2], [w / 2, 9], [w, 5.2]], ops: [{ k: 'lan', u: w / 2, h: 0, w: 4.4, H: 6.3, sp: 0.55, dep: 0.35, glass: false, blind: M.CARVE, hood: 0.2, sub: [{ k: 'rect', u: w / 2 - 0.85, h: 0, w: 1.35, H: 3.1, wood: 1, dep: 0.3, glass: false }, { k: 'rect', u: w / 2 + 0.85, h: 0, w: 1.35, H: 3.1, wood: 1, dep: 0.3, glass: false }] }] });
    wall([-25.1, 9.9], [-25.1, 12.5], 0, 5.2); wall([-17.7, 12.5], [-17.7, 9.9], 0, 5.2);
    roof([[-25.3, 5.0, 12.4], [-21.4, 8.95, 12.4], [-21.4, 8.95, 9.4], [-25.3, 5.0, 9.4]]); roof([[-21.4, 8.95, 12.4], [-17.5, 5.0, 12.4], [-17.5, 5.0, 9.4], [-21.4, 8.95, 9.4]]);
    coping(F, 0, w, 5.2, 9.05, { z0: -0.5 }); band(F, 0, 1.35, 3.6, 0.22, 0.16); band(F, w - 1.35, w, 3.6, 0.22, 0.16);
  }
  // 南横翼：山墙 + 圆窗，两边斜着收上去的厚扶壁
  K.set({ foot: 1, top: 16 });
  {
    wall([-3.7, 5.6], [-3.7, 20.3], -15, 12.6, { ops: [{ k: 'arc', u: 10.9, h: 6.6, w: 1.3, H: 3, sp: 0.25, hood: 0.13 }] });
    const F = wall([-3.7, 20.3], [8.2, 20.3], -15, 12, { prof: [[0, 11.4], [0.9, 12.4], [5.95, 20.4], [11, 12.4], [11.9, 11.4]], ops: [{ k: 'round', u: 5.95, h: 10.9, w: 3.5, sp: 0.45, dep: 0.45, gt: 0.2 }, { k: 'arc', u: 3.4, h: 5.6, w: 1.35, H: 2.9, sp: 0.25, hood: 0.14 }, { k: 'arc', u: 8.5, h: 5.6, w: 1.35, H: 2.9, sp: 0.25, hood: 0.14 }] });
    withSt({ m: M.CARVE }, () => { const c = [5.95, 12.65]; if (!K.FAR) { K.bar(F, seq(24, (i) => [c[0] + 2.32 * Math.cos((i / 24) * 6.2832), c[1] + 2.32 * Math.sin((i / 24) * 6.2832)]), 0.3, 0, 0.16, true); for (const x of [-0.9, 0, 0.9]) K.bar(F, [[c[0] + x, c[1] - 1.7], [c[0] + x, c[1] + 1.7]], 0.05, -0.9, -0.8); for (const y of [-0.9, 0, 0.9]) K.bar(F, [[c[0] - 1.7, c[1] + y], [c[0] + 1.7, c[1] + y]], 0.05, -0.9, -0.8); } });
    butt(F, 1.16, 2.3, [[-15, 1.7], [5.2, 1.25]], 13.2, { k: 1.6 }); butt(F, 10.74, 2.3, [[-15, 1.7], [5.2, 1.25]], 13.2, { k: 1.6 });
    coping(F, 0.5, 11.4, 12.2, 20.5, {}); if (K.FAR) slab(K, F, [[0, 11.4], [0.9, 12.4], [5.95, 20.4], [11, 12.4], [11.9, 11.4]], 11, 0.6); band(F, 2.2, 9.7, 9.9, 0.25, 0.18);
    const E = wall([8.2, 20.3], [8.2, 5.6], -15, 12.6, { ops: [{ k: 'arc', u: 2.6, h: 6.6, w: 1.3, H: 3, sp: 0.25, hood: 0.13 }] }); corb(E, 0, 8, 12.3); band(E, 0, 8, 5.9, 0.22, 0.16);
    gableRoof([2.25, 5.6], [2.25, 19.9], 5.95, 12.75, 20.2, { ov: 0.5, end: 0 }); for (const m of [0, 1]) K.flat([[0, 11.1], [0.9, 12.1], [5.3, 19.1], [5.3, 19.33], [0, 12.7]].map(([u, h]) => [m ? 11.9 - u : u, h]), [], (u, h) => F.at(u, h, -0.44));
    // 后面高一截的第二道山墙（照片上看得到两层斜边）
    const gp = { prof: [[0, 13.2], [5.95, 21.3], [11.9, 13.2]] }, G = wall([-3.7, 17.9], [8.2, 17.9], 11, 13.2, gp); wall([8.2, 17.3], [-3.7, 17.3], 11, 13.2, gp); if (K.FAR) for (const i of [0, 1]) { const [p, q] = [gp.prof[i], gp.prof[i + 1]]; K.quad(G.at(p[0], p[1], 0), G.at(q[0], q[1], 0), G.at(q[0], q[1], -0.6), G.at(p[0], p[1], -0.6)); } coping(G, 0, 11.9, 13.2, 21.35, { plain: true, z0: -0.75, z1: 0.15 });
    // 横翼东边的半圆小祭坛
    ring([8.2, 14.6], 2.9, 2.9, -15, 7.2, { a0: -90 * D2, a1: 90 * D2, seg: 12 }); K.ring([8.2, 14.6], 3.2, 0, 7.2, 10, { a0: -90 * D2, a1: 90 * D2, seg: 12 }); withSt({ m: M.SLATE }, () => ring([8.2, 14.6], 3.3, 0.01, 7.25, 10.1, { a0: -90 * D2, a1: 90 * D2, seg: 12, slope: true }));
    // 西边的圆楼梯塔（尖锥顶）
    ring([-4.7, 12.3], 2.15, 2.15, -15, 14.7, { seg: 22 }); K.ringCorb([-4.7, 12.3], 2.15, 14.5, { d: 0.22, hh: 0.4 });
    for (const [t, y] of [[100, 9], [150, 12], [80, 12.2]]) slit(K, [-4.7, 12.3], 2.15, t * D2, y);
    K.coneRoof([-4.7, 12.3], 2.72, 14.95, 5.7, { seg: 22, ri: 2.0 }); withSt({ m: M.LEAD }, () => ring([-4.7, 12.3], 0.16, 0.02, 20.3, 21.6, { seg: 6 }));
  }
  // 北横翼：大尖拱窗（四格火焰花格）
  {
    wall([-3.7, -20], [-3.7, -5.6], -15, 12.6, { ops: [{ k: 'arc', u: 4.4, h: 6, w: 1.3, H: 3, sp: 0.25, hood: 0.13 }] });
    const F = wall([8.2, -20], [-3.7, -20], -15, 12, { prof: [[0, 12.4], [5.95, 20.2], [11.9, 12.4]], ops: [{ k: 'lan', u: 5.95, h: 1.7, w: 6.6, H: 11, r: 0.86, sp: 0.55, dep: 0.5, fill: 'g4', hood: 0.22, bw: 0.24 }] });
    butt(F, 0.7, 1.5, [[-15, 1.6], [4, 1.1]], 12.6); butt(F, 11.2, 1.5, [[-15, 1.6], [4, 1.1]], 12.6); coping(F, 0, 11.9, 12.4, 20.3); if (K.FAR) slab(K, F, [[0, 12.4], [5.95, 20.2], [11.9, 12.4]], 12, 0.6); band(F, 1.6, 10.3, 0.9, 0.25, 0.18);
    const E = wall([8.2, -5.6], [8.2, -20], -15, 12.6, { ops: [{ k: 'arc', u: 11, h: 6, w: 1.3, H: 3, sp: 0.25, hood: 0.13 }] }); corb(E, 3, E.L, 12.3);
    gableRoof([2.25, -5.6], [2.25, -19.7], 5.95, 12.75, 20, { ov: 0.5, end: 0 }); for (const m of [0, 1]) K.flat([[0, 12.1], [3.4, 16.5], [3.4, 16.84], [0, 12.7]].map(([u, h]) => [m ? 11.9 - u : u, h]), [], (u, h) => F.at(u, h, -0.34));
  }
  // 方塔：下层两扇小窗、上层三扇看得穿的高拱窗、顶上一排小盲拱
  K.set({ foot: 8, top: 33.6, t: 0.6 });
  const T = 6.6, c = [[TC[0] - T, T], [TC[0] + T, T], [TC[0] + T, -T], [TC[0] - T, -T]], U3 = [3.25, 6.6, 9.95];
  for (let i = 0; i < 4; i++) {
    const F = wall(c[i], c[(i + 1) % 4], 7.5, 33.6, { ops: [...[4.2, 9].map((u) => ({ k: 'arc', u, h: 18.5, w: 1.1, H: 2.9, sp: 0.2, dep: 0.9, glass: false, hood: 0.13 })), ...U3.map((u) => ({ k: 'arc', u, h: 24.9, w: 1.45, H: 6.2, sp: 0.42, dep: 0.75, see: true, hood: 0.2 }))] });
    for (const [a, b] of [[0, 1.15], [12.05, 13.2]]) fbox(F, a, b, 7.5, 31.9, 0, 0.24, 'b');
    for (const u of [4.92, 8.28]) fbox(F, u - 0.24, u + 0.24, 24.3, 31.2, 0, 0.12, 'b');
    band(F, 0, 13.2, 22.7, 0.34, 0.32); band(F, 0, 13.2, 24.1, 0.22, 0.2); band(F, 0, 13.2, 17.6, 0.24, 0.2); K.arcade(F, 0, 13.2, 31.75, 1.25, 17, 0.26); band(F, -0.3, 13.5, 33.1, 0.4, 0.42);
    if (!K.FAR) for (const u of U3) for (const s of [-1, 1]) for (const [o, r] of [[0.02, 0.13], [-0.32, 0.1]]) { const p = F.at(u + s * (o > 0 ? 1.12 : 0.86), 0, o); withSt({ m: M.CARVE }, () => { ring([p[0], p[2]], r, r, 24.9, 29.9, { seg: 7 }); ring([p[0], p[2]], r, r * 2, 29.9, 30.25, { seg: 7 }); ring([p[0], p[2]], r * 1.9, r, 24.7, 24.95, { seg: 7 }); K.disc([p[0], p[2]], r * 2, 30.25, { seg: 7 }); K.face(seq(7, (i) => [p[0] + Math.cos((i / 7) * 6.2832) * r * 1.9, 24.7, p[2] + Math.sin((i / 7) * 6.2832) * r * 1.9]), { n: [0, -1, 0], ao: 0.5 }); }); }
  }
  if (!K.FAR) withSt({ ao: 0.42 }, () => {   // 塔里面：四面内墙开同样的洞，才看得穿过去
    const t = 5.45, d = [[TC[0] + t, t], [TC[0] - t, t], [TC[0] - t, -t], [TC[0] + t, -t]];
    for (let i = 0; i < 4; i++) wall(d[i], d[(i + 1) % 4], 23.6, 33.2, { ops: U3.map((u) => ({ k: 'arc', u: u - 1.15, h: 24.9, w: 1.45, H: 6.2, dep: 0.02, see: true })) });
    K.capPoly([[TC[0] - t, t], [TC[0] + t, t], [TC[0] + t, -t], [TC[0] - t, -t]], 23.7, M.CARVE);
    withSt({ m: M.WOOD, ao: 0.25 }, () => face([[TC[0] - t, 33.1, t], [TC[0] - t, 33.1, -t], [TC[0] + t, 33.1, -t], [TC[0] + t, 33.1, t]], { n: [0, -1, 0] }));
  });
}
// 圆塔上的窄缝窗：一圈凸起的石框 + 黑缝
function slit(K, c, r, t, h, w = 0.28, H = 1.2) {
  const L = K.local([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r], t), F = { at: (u, y, o = 0) => { const p = L(o, -u); return [p[0], y, p[1]]; } };
  K.withSt({ m: M.DARK }, () => K.quad(F.at(-w / 2, h, 0.05), F.at(w / 2, h, 0.05), F.at(w / 2, h + H, 0.05), F.at(-w / 2, h + H, 0.05)));
  if (!K.FAR) K.withSt({ m: M.CARVE }, () => K.bar(F, [[-w / 2 - 0.09, h - 0.09], [w / 2 + 0.09, h - 0.09], [w / 2 + 0.09, h + H + 0.09], [-w / 2 - 0.09, h + H + 0.09]], 0.18, -0.1, 0.09, true));
}

// ---------- 方塔的石板尖顶 + 铜绿色的尖塔 + 金色大天使（1897 年 Petitgrand 设计、Frémiet 雕像）----------
export function spire(K) {
  const { ring, withSt, face, faceO, rod, balu, wall, garg, pinn, quad } = K, [cx, cz] = TC;
  K.set({ foot: -1e4, top: 1e4, t: 0.5, seed: 0 });
  // 四方慢慢变八角：[高, 半边, 角切掉多少（1＝四方、0.414＝正八角）]
  const lv = [[33.55, 7.35, 1], [34.6, 6.65, 0.98], [36.6, 5.55, 0.92], [39, 4.35, 0.8], [41.4, 3.25, 0.62], [43.3, 2.6, 0.414], [45.9, 2.45, 0.414]];
  const pts = ([h, a, k]) => [[a, a * k], [a, -a * k], [a * k, -a], [-a * k, -a], [-a, -a * k], [-a, a * k], [-a * k, a], [a * k, a]].map((p) => [cx + p[0], h, cz + p[1]]);
  withSt({ m: M.SLATE }, () => { for (let i = 0; i + 1 < lv.length; i++) { const A = pts(lv[i]), B = pts(lv[i + 1]); for (let j = 0; j < 8; j++) { const k = (j + 1) % 8, p = [A[j], A[k], B[k], B[j]].filter((q, x, L) => x === 0 || Math.hypot(q[0] - L[x - 1][0], q[2] - L[x - 1][2], q[1] - L[x - 1][1]) > 0.02); if (p.length > 2) face(p); } } });
  withSt({ m: M.LEAD }, () => { const A = pts(lv[0]); for (let j = 0; j < 8; j++) { const a = A[j], b = A[(j + 1) % 8]; if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.1) quad([a[0], a[1] - 0.22, a[2]], [b[0], b[1] - 0.22, b[2]], b, a); } });
  if (!K.FAR) { const a = lv[0][1], y = lv[0][0] - 0.22; withSt({ m: M.WOOD, seed: 0, ao: 0.45 }, () => face([[cx - a, y, cz - a], [cx + a, y, cz - a], [cx + a, y, cz + a], [cx - a, y, cz + a]], { n: [0, -1, 0] })); }   // 檐底（以前从塔下面往上看，尖塔的底边是穿的）
  for (let i = 0; i < 4; i++) { const a = i * 90 * D2; K.lucarne([cx + Math.cos(a) * 5.35, cz + Math.sin(a) * 5.35], a, 36.7, 0.95, 1.25, 1.3); }
  for (let j = 0; j < 8; j += 1) for (let i = 0; i + 1 < lv.length; i++) rod(pts(lv[i])[j], pts(lv[i + 1])[j], 0.07, M.LEAD, 4);
  const oct = (r, h, off = 0.5) => seq(8, (i) => { const t = -((i + off) / 8) * Math.PI * 2; return [cx + Math.cos(t) * r, h, cz + Math.sin(t) * r]; });
  K.set({ m: M.COPPER, t: 0.5 });
  // 挑出去的走道（底下一圈花托、八头滴水兽、透空栏杆）
  const O8 = (r0, r1, h0, h1, o = {}) => { const A = oct(r0, h0), B = oct(r1, h1); for (let i = 0; i < 8; i++) face([A[i], A[(i + 1) % 8], B[(i + 1) % 8], B[i]], o); };
  O8(2.65, 2.65, 45.5, 45.8); O8(2.65, 3.3, 45.8, 46.5, { ao: 0.6 }); O8(3.3, 3.42, 46.5, 46.5, { ao: 0.5 }); O8(3.42, 3.42, 46.5, 46.8); O8(3.42, 2.0, 46.8, 46.82); face(oct(2.25, 46.83), { n: [0, 1, 0] });   // 灯笼层的地板（2026-12-23 以前绕反了，等于没有，从上面看得到塔肚子）
 
  const g = oct(3.36, 0);
  for (let i = 0; i < 8; i++) {
    const a = g[i], b = g[(i + 1) % 8], F = K.frame([a[0], a[2]], [b[0], b[2]]); balu(F, 0, F.L, 46.8, 1.1, { post: 1.3, pat: 1, m: M.COPPER });
    if (!K.FAR) for (let k = 0; k < 4; k++) { const u = (F.L * (k + 0.5)) / 4; K.quad(F.at(u - 0.2, 45.85, -0.62), F.at(u + 0.2, 45.85, -0.62), F.at(u + 0.26, 46.48, 0.02), F.at(u - 0.26, 46.48, 0.02)); }
    const t = -((i + 0.5) / 8) * Math.PI * 2; garg([cx + Math.cos(t) * 3.3, cz + Math.sin(t) * 3.3], t, 46.35, 1.6);
  }
  // 灯笼层：八面小尖拱，看得穿
  const W = oct(2.2, 0), V = oct(1.98, 0);
  for (let i = 0; i < 8; i++) {
    const a = W[i], b = W[(i + 1) % 8], op = { k: 'lan', u: Math.hypot(b[0] - a[0], b[2] - a[2]) / 2, h: 47.7, w: 0.95, H: 3, dep: 0.16, sp: 0.12, see: true, hood: 0.08 }, F = wall([a[0], a[2]], [b[0], b[2]], 46.8, 51.7, { ops: [op], m: M.COPPER });
    if (!K.FAR) { const p = V[(i + 1) % 8], q = V[i]; withSt({ ao: 0.4 }, () => wall([p[0], p[2]], [q[0], q[2]], 46.8, 51.7, { m: M.COPPER, ops: [{ ...op, hood: 0, sp: 0, dep: 0.02, u: Math.hypot(p[0] - q[0], p[2] - q[2]) / 2 }] })); }
    withSt({ m: M.GOLD }, () => { for (const s of [-1, 1]) K.fbox(F, op.u + s * 0.68 - 0.13, op.u + s * 0.68 + 0.13, 49.3, 49.65, 0, 0.16); });
    K.fbox(F, 0, F.L, 51.5, 51.95, 0, 0.34);
    const t = -((i + 0.5) / 8) * Math.PI * 2, d = [Math.cos(t), Math.sin(t)], px = [cx + d[0] * 2.78, cz + d[1] * 2.78];
    garg([cx + d[0] * 2.55, cz + d[1] * 2.55], t, 51.45, 1.1);
    // 八根细尖柱，上半截镀金
    withSt({}, () => K.obox(px, t, 0.17, 0.17, 46.8, 54.2)); pinn(px, 54.2, 0.34, 3.9, t, { m: M.GOLD, shaft: 0.08, panel: false, n: 6 });
    rod([px[0], 53.4, px[1]], [cx + d[0] * 1.6, 54.6, cz + d[1] * 1.6], 0.07, M.COPPER, 4); rod([px[0], 51.4, px[1]], [cx + d[0] * 2.1, 52, cz + d[1] * 2.1], 0.09, M.COPPER, 4);
    withSt({ m: M.GOLD }, () => { for (let k = 0; k < 3; k++) { const u = (F.L * (k + 0.5)) / 3, h = k === 1 ? 1.05 : 0.62, w = k === 1 ? 0.3 : 0.2, q = [[u - w, 51.95], [u + w, 51.95], [u + w * 0.5, 51.95 + h * 0.45], [u + w * 1.1, 51.95 + h * 0.6], [u, 51.95 + h], [u - w * 1.1, 51.95 + h * 0.6], [u - w * 0.5, 51.95 + h * 0.45]]; K.flat(q, [], (x, y) => F.at(x, y, 0.3)); K.flat(q.map((x) => [-x[0], x[1]]), [], (x, y) => F.at(-x, y, 0.24)); } });
  }
  // 尖塔本身：八面，每条棱一排往上翘的卷叶
  const S0 = 51.95, S1 = 73.4, r0 = 1.86, r1 = 0.2, rr = (h) => r0 + (r1 - r0) * Math.pow((h - S0) / (S1 - S0), 0.93), lev = K.FAR ? [S0, 60, S1] : seq(12, (i) => S0 + ((S1 - S0) * i) / 11);
  for (let i = 0; i + 1 < lev.length; i++) O8(rr(lev[i]), rr(lev[i + 1]), lev[i], lev[i + 1]); O8(2.5, 1.8, 51.94, 51.95); if (!K.FAR) face(oct(2.05, 51.6).reverse(), { n: [0, -1, 0], ao: 0.4 });   // 灯笼层的天花板；最后那圈：灯笼层的顶（以前中间空一圈，看得进塔肚子）
  if (!K.FAR) for (let i = 0; i < 8; i++) {
    const t = -((i + 0.5) / 8) * Math.PI * 2, d = [Math.cos(t), Math.sin(t)], p = [-d[1], d[0]];
    rod([cx + d[0] * r0, S0, cz + d[1] * r0], [cx + d[0] * r1, S1, cz + d[1] * r1], 0.075, M.COPPER, 5);
    for (let k = 0; k < 19; k++) {
      const h = S0 + 2.6 + k * 0.98; if (h > S1 - 0.6) break;
      const R = rr(h) + 0.03, s = 0.34 * (1 - k * 0.022), a = (x, y, z) => [cx + d[0] * (R + x) + p[0] * y, h + z, cz + d[1] * (R + x) + p[1] * y], mid = a(0.1, 0, 0.1);
      withSt({ m: k % 6 === 1 ? M.GOLD : M.COPPER }, () => { const A1 = a(0, 0, -0.12), T1 = a(s * 1.15, 0, s * 0.85), L1 = a(-s * 0.16, s * 0.34, s * 0.3), R1 = a(-s * 0.16, -s * 0.34, s * 0.3), B1 = a(0, 0, s * 0.75); faceO([A1, T1, L1], mid); faceO([A1, R1, T1], mid); faceO([B1, L1, T1], mid); faceO([B1, T1, R1], mid); });
    }
    if (i % 2 === 0) {   // 四扇镀金边的小天窗
      const tm = t - Math.PI / 8, h = 56, c = [cx + Math.cos(tm) * rr(h) * 0.93, cz + Math.sin(tm) * rr(h) * 0.93]; const L = K.local(c, tm), q = (x, y, z) => { const w = L(x, y); return [w[0], z, w[1]]; };
      withSt({ m: M.DARK }, () => face([q(0.34, 0.2, h), q(0.34, -0.2, h), q(0.34, -0.2, h + 0.7), q(0.34, 0, h + 1.05), q(0.34, 0.2, h + 0.7)]));
      withSt({ m: M.GOLD }, () => { for (const s of [1, -1]) for (const r of [q(0, 0, h), q(0, 0, h + 9)]) faceO([q(0.42, s * 0.36, h + 0.7), q(0.42, 0, h + 1.6), q(-0.5, 0, h + 1.6), q(-0.2, s * 0.36, h + 0.7)], r); for (const s of [1, -1]) for (const r of [q(-1, 0, h), q(2, 0, h)]) faceO([q(0.4, s * 0.2, h), q(0.4, s * 0.32, h), q(0.4, s * 0.32, h + 0.75), q(0.4, s * 0.2, h + 0.75)], r); });   // 薄片两面都要有
    }
  }
  for (const h of [59.5, 65.5, 70.5]) withSt({ m: M.COPPER }, () => { O8(rr(h) + 0.02, rr(h) + 0.12, h - 0.15, h, { ao: 0.7 }); O8(rr(h) + 0.12, rr(h) + 0.02, h, h + 0.2); });
  withSt({ m: M.GOLD }, () => { ring(TC, 0.24, 0.46, 73.3, 73.6, { seg: 12 }); ring(TC, 0.46, 0.46, 73.6, 73.8, { seg: 12 }); ring(TC, 0.46, 0.24, 73.8, 74.05, { seg: 12 }); ring(TC, 0.24, 0.3, 74.05, 74.4, { seg: 12 }); });
  angel(K, [cx, 74.3, cz]);
}
// 两点之间一段粗细会变的圆棒（手脚、剑）
function limb(K, a, b, r0, r1, n = 8) {
  const d = K.norm(K.sub(b, a)), up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s = K.norm(K.cross(d, up)), t = K.cross(s, d), pt = (c, r, k) => { const w = (k / n) * Math.PI * 2; return c.map((x, j) => x + r * (s[j] * Math.cos(w) + t[j] * Math.sin(w))); };
  const nd = (k) => { const w = (k / n) * Math.PI * 2; return s.map((x, j) => x * Math.cos(w) + t[j] * Math.sin(w)); };
  for (let i = 0; i < n; i++) { const q = [pt(a, r0, i), pt(a, r0, i + 1), pt(b, r1, i + 1), pt(b, r1, i)], m = [nd(i), nd(i + 1), nd(i + 1), nd(i)], e1 = K.sub(q[1], q[0]), e2 = K.sub(q[2], q[0]), c = K.cross(e1, e2), f = c[0] * m[0][0] + c[1] * m[0][1] + c[2] * m[0][2] < 0; K.face(f ? q.reverse() : q, { n: m[0], ns: f ? m.reverse() : m }); }
}
// 金色大天使米迦勒：站在龙上、右手举剑过头、左手拿盾、翅膀往上张开（照 Frémiet 的雕像；朝南）
function angel(K, o) {
  const at = (x, y, z) => [o[0] + x, o[1] + y, o[2] + z];
  K.withSt({ m: M.GOLD, seed: 0, t: 0.5 }, () => {
    if (K.FAR) { K.ring([o[0], o[2]], 0.42, 0.2, o[1], o[1] + 2.6, { seg: 6 }); for (const s of [1, -1]) { K.faceO([at(0, 2, 0.3), at(s * 0.7, 3.7, 0.4), at(s * 0.95, 2.6, 0.4)], at(0, 2, -3)); K.faceO([at(0, 2, 0.3), at(s * 0.7, 3.7, 0.4), at(s * 0.95, 2.6, 0.4)], at(0, 2, 3)); } K.ring([o[0], o[2]], 0.05, 0.02, o[1] + 2.6, o[1] + 4, { seg: 4 }); return; }
    const lathe = (c, pr, seg = 12, sx = 1, sz = 1) => { for (let i = 0; i + 1 < pr.length; i++) for (let k = 0; k < seg; k++) { const p = (r, y, q) => { const w = -(q / seg) * Math.PI * 2; return [c[0] + Math.cos(w) * r * sx, c[1] + y, c[2] + Math.sin(w) * r * sz]; }, A = [p(pr[i][0], pr[i][1], k), p(pr[i][0], pr[i][1], k + 1), p(pr[i + 1][0], pr[i + 1][1], k + 1), p(pr[i + 1][0], pr[i + 1][1], k)]; const w0 = -((k + 0.0) / seg) * Math.PI * 2, w1 = -((k + 1) / seg) * Math.PI * 2, sl = (pr[i][0] - pr[i + 1][0]) / (Math.abs(pr[i + 1][1] - pr[i][1]) + 1e-3), nn = (w) => K.norm([Math.cos(w) / sx, sl, Math.sin(w) / sz]); K.face([A[0], A[1], A[2], A[3]], { n: nn(w0), ns: [nn(w0), nn(w1), nn(w1), nn(w0)] }); } };
    // 龙：趴在脚下、尾巴绕半圈
    let q = null; for (let i = 0; i <= 10; i++) { const w = -0.6 + i * 0.5, r = 0.42 - i * 0.012, p = at(Math.cos(w) * r, 0.12 + 0.05 * Math.sin(i), Math.sin(w) * r); if (q) limb(K, q, p, 0.15 - i * 0.011, 0.15 - (i + 1) * 0.011, 6); q = p; }
    limb(K, at(0.3, 0.15, 0.34), at(0.46, 0.34, 0.6), 0.14, 0.05, 6);
    // 腿、战裙、胸甲、头、头盔
    limb(K, at(-0.12, 0.2, 0.02), at(-0.13, 0.85, 0.05), 0.09, 0.12); limb(K, at(-0.13, 0.85, 0.05), at(-0.1, 1.45, 0), 0.12, 0.16); limb(K, at(0.18, 0.32, 0.14), at(0.15, 0.95, 0.17), 0.085, 0.12); limb(K, at(0.15, 0.95, 0.17), at(0.1, 1.45, 0.02), 0.12, 0.16);
    lathe(at(0, 1.2, 0), [[0.36, 0], [0.3, 0.2], [0.23, 0.42]], 14, 1, 0.85); lathe(at(0, 1.6, 0), [[0.22, 0], [0.24, 0.12], [0.31, 0.42], [0.3, 0.6], [0.16, 0.72], [0.09, 0.78], [0.09, 0.86]], 12, 1, 0.72);
    lathe(at(0, 2.44, 0.03), [[0.02, 0], [0.12, 0.06], [0.145, 0.17], [0.125, 0.28], [0.03, 0.36]], 10); lathe(at(0, 2.64, 0.02), [[0.16, 0], [0.165, 0.04], [0.02, 0.24]], 10);
    for (const s of [1, -1]) lathe(at(s * 0.31, 2.02, 0), [[0.02, -0.13], [0.12, -0.05], [0.13, 0.05], [0.03, 0.16]], 8);
    limb(K, at(-0.32, 2.05, 0), at(-0.6, 2.38, 0.05), 0.085, 0.075); limb(K, at(-0.6, 2.38, 0.05), at(-0.5, 2.86, 0.1), 0.075, 0.055);   // 举剑的手
    limb(K, at(-0.52, 2.8, 0.1), at(-0.2, 4.15, 0.1), 0.045, 0.012, 4); limb(K, at(-0.68, 2.92, 0.1), at(-0.32, 2.83, 0.1), 0.03, 0.03, 4);
    limb(K, at(0.32, 2.02, 0), at(0.52, 1.68, 0.12), 0.085, 0.07); limb(K, at(0.52, 1.68, 0.12), at(0.4, 1.42, 0.38), 0.07, 0.055);
    lathe(at(0.42, 1.35, 0.45), [[0.01, -0.34], [0.2, -0.16], [0.24, 0.1], [0.2, 0.28], [0.01, 0.34]], 10, 1, 0.22);
    // 斗篷
    for (const s of [1, -1]) { const C = [at(0, 2.2, -0.2), at(s * 0.3, 2.15, -0.16), at(s * 0.4, 0.75, -0.36), at(0, 0.55, -0.42)]; K.faceO(C, at(0, 1.4, 1)); K.faceO(C, at(0, 1.4, -2)); }
    // 翅膀：每边 11 根羽毛，两层
    for (const s of [1, -1]) for (const [lay, n, len, z] of [[0, 11, 1.95, -0.3], [1, 8, 1.15, -0.22]]) for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = (86 - t * 88) * D2, L = len * (1 - 0.42 * t), b = [s * (0.2 + 0.42 * (1 - t) * 0.9), 1.95 + 0.75 * (1 - t)], dx = Math.cos(a) * s, dy = Math.sin(a), w = 0.105 - lay * 0.012, nx = -dy * w, ny = dx * w, zz = z - 0.18 * t - i * 0.004;
      const f = [at(b[0] - nx * 0.6, b[1] - ny * 0.6, zz), at(b[0] + dx * L * 0.72 - nx, b[1] + dy * L * 0.72 - ny, zz - 0.12), at(b[0] + dx * L, b[1] + dy * L, zz - 0.2), at(b[0] + dx * L * 0.72 + nx, b[1] + dy * L * 0.72 + ny, zz - 0.12), at(b[0] + nx * 0.6, b[1] + ny * 0.6, zz)];
      K.faceO(f, at(0, 2, 5)); K.faceO(f, at(0, 2, -5));
    }
  });
}

// ---------- 唱诗堂 + 后殿：高窗、两层飞扶壁、一圈小礼拜堂、几十支小尖塔 ----------
export function choir(K) {
  const { wall, band, butt, balu, pinn, flyer, obox, withSt, roof, garg, capPoly, fbox } = K;
  K.set({ m: M.ASH, foot: 8, top: 24, t: 0.4 });
  const mir = (L) => L.slice().reverse().map((p) => [p[0], -p[1]]);
  // 高的那层：三间直的 + 五边形后殿
  const HS = [[8.6, 5.6], [12.1, 5.6], [15.6, 5.6], [19.1, 5.6], [22.7, 4.15], [24.5, 1.65]], H = [...HS, ...mir(HS)], big = [];
  for (let i = 0; i + 1 < H.length; i++) {
    const L = Math.hypot(H[i + 1][0] - H[i][0], H[i + 1][1] - H[i][1]), str = L > 3.3 && Math.abs(H[i][1]) > 5, w = Math.min(2.55, L * 0.72);
    const F = wall(H[i], H[i + 1], 7, 24, { ops: [{ k: 'lan', u: L / 2, h: 12.5, w, H: 9.7, r: 0.95, sp: 0.32, dep: 0.4, fill: w > 2.3 ? 'g3' : 'g2', hood: 0.16, bw: 0.15, gt: 0.8 }, ...[-1, 0, 1].map((k) => ({ k: 'lan', u: L / 2 + k * w * 0.36, h: 9.3, w: w * 0.24, H: 2.1, dep: 0.4 }))] });
    band(F, 0, L, 8.7, 0.22, 0.16); band(F, 0, L, 11.7, 0.22, 0.18); band(F, -0.1, L + 0.1, 23.55, 0.42, 0.4); balu(F, 0, L, 24.05, 1.15, { out: 0.3, post: 1.75 }); void str;
    big.push(F);
  }
  // 墙角的细扶壁 + 顶上小尖塔
  for (const p of H.slice(1, -1)) { const a = Math.abs(p[1]) > 5 ? (p[1] > 0 ? 90 : -90) * D2 : Math.atan2(p[1], p[0] - 19.1), c = [p[0] + Math.cos(a) * 0.25, p[1] + Math.sin(a) * 0.25]; obox(c, a, 0.5, 0.42, 7, 24.2); pinn([c[0] + Math.cos(a) * 0.12, c[1] + Math.sin(a) * 0.12], 24.2, 0.72, 3.9, a, { n: 5 }); }
  // 石板顶：直段两坡、后殿五面往屋脊尽头收
  { const e = 24.0, k = 0.9, R0 = [8.6, 28.9, 0], R1 = [18.6, 28.9, 0], q = H.map((p) => [p[0] > 19.2 ? 18.6 + (p[0] - 18.6) * k : p[0], e, p[1] * k]);
    roof([q[0], q[3], R1, R0]); roof([q[8], q[11], R0, R1]); for (let i = 3; i < 8; i++) roof([q[i], q[i + 1], R1]);
    for (let i = 3; i < 9; i++) K.rod(q[i], R1, 0.09); K.rod(R0, R1, 0.15); capPoly(H, 24.02, M.LEAD);
    withSt({ m: M.GOLD }, () => { K.ring([18.6, 0], 0.1, 0.05, 28.9, 32.4, { seg: 6 }); K.ring([18.6, 0], 0.02, 0.3, 30, 30.3, { seg: 8 }); K.ring([18.6, 0], 0.3, 0.02, 30.3, 30.6, { seg: 8 }); K.finial([18.6, 0], 31.6, 0.4); });
    K.lucarne([13.5, 3.3], 90 * D2, 25.6, 0.9, 1.2, 1.3); K.lucarne([20.6, 2.4], 50 * D2, 25.4, 0.9, 1.2, 1.2); K.lucarne([13.5, -3.3], -90 * D2, 25.6, 0.9, 1.2, 1.3); }
  // 低的那层：侧面礼拜堂 + 后面一圈放射形礼拜堂（往下一直到地下墓室）
  K.set({ foot: -14, top: 8, t: 0.35 });
  const LS = [[8.2, 13.6], [12.3, 13.6], [16.3, 13.6], [20.3, 13.6], [24.7, 14], [26.6, 12.4], [27.1, 9.9], [29.3, 9.75], [31, 8.2], [31.5, 6.2], [30.4, 3.85], [33.7, 3.4], [35.3, 1.4]], Lw = [...LS, ...mir(LS)];
  for (let i = 0; i + 1 < Lw.length; i++) {
    const L = Math.hypot(Lw[i + 1][0] - Lw[i][0], Lw[i + 1][1] - Lw[i][1]), w = Math.min(2.7, L * 0.66), ops = [];
    if (L > 1.9 && !(i === 9 || i === 15)) { ops.push({ k: 'lan', u: L / 2, h: 1.5, w, H: Math.min(5.6, 3.4 + w), r: 0.95, sp: 0.26, dep: 0.4, fill: w > 2.2 ? 'g3' : 'g2', hood: 0.14, bw: 0.13 }); if (w > 1.3) ops.push({ k: 'lan', u: L / 2, h: -9.5, w: Math.min(1.1, w * 0.6), H: 3.2, sp: 0.35, dep: 0.5 }); }
    const F = wall(Lw[i], Lw[i + 1], -51, 8, { ops }); band(F, -0.05, L + 0.05, 0.6, 0.26, 0.2); band(F, -0.05, L + 0.05, -4.2, 0.3, 0.24); band(F, -0.1, L + 0.1, 7.5, 0.42, 0.36);
    balu(F, 0, L, 8.02, 1.15, { out: 0.26, post: 2 });
  }
  capPoly(Lw, 8.0, M.LEAD);
  // 礼拜堂转角的扶壁 + 低一圈小尖塔（+12.5 米左右）
  const cor = [[24.7, 14, 62], [26.6, 12.4, 30], [29.3, 9.75, 62], [31.2, 7.4, 22], [33.7, 3.4, 52], [35.3, 1.4, 14]];
  for (const [e, s, d] of cor) for (const g of [1, -1]) {
    const a = d * D2 * g, F = K.frame(add([e, s * g], [Math.sin(a) * -5, Math.cos(a) * 5]), add([e, s * g], [Math.sin(a) * 5, Math.cos(a) * -5]));   // 面朝 a 的一条线
    butt(F, 5, 0.95, [[-51, 1.75], [-4.4, 1.3], [0.6, 0.95]], 8.4, { k: 1.3 }); const c = [e + Math.cos(a) * 0.5, s * g + Math.sin(a) * 0.5]; obox(c, a, 0.5, 0.42, 6.6, 9.4); pinn(c, 9.4, 0.8, 4.3, a, { n: 6 }); garg([e + Math.cos(a) * 0.9, s * g + Math.sin(a) * 0.9], a, 7.3, 1.2);
  }
  // 飞扶壁：外墩 → 内墩 → 高墙，每道上下两层
  const pier2 = (c, a, la, lb, h0, h1, ph, w) => {
    withSt({ top: h1 + 4 }, () => {
      obox(c, a, la, lb, h0, h1); const F = K.frame; void F;
      withSt({ m: M.CARVE }, () => { if (!K.FAR) for (const y of [Math.max(h0, -18) + (h1 - Math.max(h0, -18)) * 0.45, h1 - 0.4]) { obox(c, a, la + 0.12, lb + 0.12, y, y + 0.22, { bot: true }); obox(c, a, la + 0.12, lb + 0.12, y + 0.22, Math.min(y + 0.5, h1 - 0.02), { taper: Math.min(0.88, (la - 0.02) / (la + 0.12), (lb - 0.02) / (lb + 0.12)), cap: false }); } });
      if (!K.FAR) for (const g of [1, -1]) { const L = K.local(c, a), p0 = L(la * 0.62, g * lb), G = K.frame(add(p0, [Math.cos(a) * -g * -5, Math.sin(a) * -g * -5]), add(p0, [Math.cos(a) * -g * 5, Math.sin(a) * -g * 5])); void G; }
    });
    pinn(c, h1, w, ph - h1, a, { shaft: 0.3 });
    if (!K.FAR) { const q = K.local(c, a)(la, 0), y = h1 - (h1 - Math.max(h0, -18)) * 0.18, r = w * 0.31; pinn(q, y, w * 0.62, 3.6, a, { n: 4 }); withSt({ m: M.CARVE, ao: 0.7 }, () => obox(q, a, 0.05, 0.05, y - 0.75, y, { taper: r / 0.05, cap: false })); }
  };
  const run = (dir, base, wallAt, o = {}) => {   // dir＝朝外的角度、base＝墙上那一点；内墩、外墩沿着 dir 排
    const d = [Math.cos(dir), Math.sin(dir)], at = (r) => add(base, d, r), rI = o.rI ?? 4, rO = o.rO ?? 8.3;
    pier2(at(rI), dir, 0.75, 0.5, 8, 19.2, o.hI ?? 26.3, 0.98); pier2(at(rO), dir, 1.25, 0.58, -51, 15.6, o.hO ?? 24.2, 1.12);
    for (const [y0, y1] of [[12.6, 15], [17.1, 20.3]]) flyer(at(rI - 0.7), at(0.05), y0, y1, { w: 0.62 });
    for (const [y0, y1] of [[9.9, 11.8], [13.4, 15.6]]) flyer(at(rO - 1.2), at(rI + 0.7), y0, y1, { w: 0.62 });
    garg(at(rO + 1.2), dir, 13.6, 1.35); void wallAt;
  };
  for (const g of [1, -1]) {
    for (const e of [12.1, 15.6]) run(90 * D2 * g, [e, 5.6 * g]);
    if (g < 0) run(-90 * D2, [19.1, -5.6]);
    run(48.5 * D2 * g, [22.7, 4.15 * g], 0, { rI: 4.3, rO: 8.6 }); run(15 * D2 * g, [24.5, 1.65 * g], 0, { rI: 4.2, rO: 8.6, hO: 23 });
  }
  // 东南角最高的那支方塔（里面是楼梯，通到「花边楼梯」）
  {
    const c = [21.7, 12.4]; withSt({ top: 27 }, () => { for (const [h0, h1, hw] of [[-51, 9, 1.68], [9, 17, 1.3], [17, 24.6, 1.2]]) obox(c, 0, hw, hw, h0, h1); });
    withSt({ m: M.CARVE }, () => { if (!K.FAR) for (const [y, r] of [[8.8, 1.84], [16.8, 1.55], [24.2, 1.55]]) { obox(c, 0, r, r, y, y + 0.3, { bot: true }); } });
    if (!K.FAR) for (let i = 0; i < 4; i++) { const a = i * 90 * D2, F = K.frame([c[0] + Math.cos(a) * 1.3 - Math.sin(a) * -1.3, c[1] + Math.sin(a) * 1.3 + Math.cos(a) * 1.3], [c[0] + Math.cos(a) * 1.3 + Math.sin(a) * 1.3, c[1] + Math.sin(a) * 1.3 - Math.cos(a) * 1.3]); void F; pinn(K.local(c, a)(1.15, 1.15), 23.6, 0.55, 4.4, a, { n: 5 }); for (const h of [11, 14, 19, 22]) withSt({ m: M.DARK }, () => { const p = K.local(c, a), z = h < 17 ? 1.32 : 1.22, q = (y, x) => { const w = p(z, -y); return [w[0], x, w[1]]; }; K.quad(q(-0.13, h), q(0.13, h), q(0.13, h + 1), q(-0.13, h + 1)); }); }
    pinn(c, 24.6, 1.9, 9, 45 * D2, { n: 9, shaft: 0.22 });
    const f = flyer([20.62, 12.0], [19.2, 5.8], 16, 20.6, { w: 1.0, lift: 0.9 }); void f; flyer([20.6, 11.4], [19.2, 5.8], 11.4, 14.6, { w: 0.62 });
    for (const z of [0.5, -0.5]) withSt({ m: M.PIERCE, seed: 1 }, () => { const a = f.F.at(0, f.hi(0) + 0.1, z), b = f.F.at(f.F.L, f.hi(1) + 0.1, z), up = (p) => [p[0], p[1] + 1.05, p[2]], uv = [[0, 0], [f.F.L, 0], [f.F.L, 1], [0, 1]]; K.face([a, b, up(b), up(a)], { uv }); K.face([b, a, up(a), up(b)], { uv: [uv[1], uv[0], uv[3], uv[2]] }); });
  }
  void fbox;
}

// ---------- 运货滑道上的木橇（2026-12-23）：麻袋、木桶、粗绳；顶上的滚木、洞里露出一半的大木轮 ----------
//   真的那条石坡就是这样用的：人在洞里的大木轮里面踩，绳子卷起来，把木橇沿着石坡拉上去
//   F＝有洞的那面墙、S＝石坡（u 从下头 0 到上头 S.L）、h0 / h1＝下头、上头的石面多高。用的都是木头料（M.WOOD），st.seed 250 ~ 253＝麻袋、粗绳、新木料、木桶（abbeymat.js）
function sledge(K, F, S, h0, h1) {
  const POS = 0.78;   // 木橇正中间在石坡的哪里：0＝最上头、1＝最下头
  const { withSt } = K, SACK = 250, ROPE = 251, TIM = 252, CASK = 253, wood = (seed, fn, t = 0.4) => withSt({ m: M.WOOD, seed, t, foot: -1e4, top: 1e4 }, fn);
  // 一圈圈的点连成圆滚滚的东西（麻袋、木桶、绳子、滚木）：R[第几圈][绕一圈第几个]，法线照前后左右的点算
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function tube(R, uvf, ao = 1, aoS = null) {   // aoS＝每一圈自己的明暗
    const m = R.length, n = R[0].length, cen = R.map((r) => r.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n], [0, 0, 0]));
    const nor = R.map((r, i) => r.map((p, j) => { const A = sub(r[(j + 1) % n], r[(j + n - 1) % n]), B = sub(R[Math.min(m - 1, i + 1)][j], R[Math.max(0, i - 1)][j]); let v = crs(A, B); const l = Math.hypot(...v) || 1; v = v.map((x) => x / l); return dot(v, sub(p, cen[i])) < 0 ? v.map((x) => -x) : v; }));
    for (let i = 0; i + 1 < m; i++) for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, q = [[i, j, j], [i, k, j + 1], [i + 1, k, j + 1], [i + 1, j, j]], p = q.map(([a, b]) => R[a][b]), ns = q.map(([a, b]) => nor[a][b]), uv = q.map(([a, , c]) => uvf(a, c / n)), aq = aoS ? q.map(([a]) => aoS[a]) : ao;
      const f = crs(sub(p[1], p[0]), sub(p[3], p[0])), g = crs(sub(p[2], p[1]), sub(p[3], p[2])), s = dot(f, ns[0]) + dot(g, ns[2]);
      if (s < 0) K.face(p.slice().reverse(), { ns: ns.slice().reverse(), n: ns[0], uv: uv.slice().reverse(), ao: aoS ? aq.slice().reverse() : ao }); else K.face(p, { ns, n: ns[0], uv, ao: aq });
    }
  }
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function rope(pts, r, aoS) {   // 粗麻绳：沿着折线走
    if (K.FAR) return; const R = [], L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + len(pts[i], pts[i - 1]));
    pts.forEach((p, i) => { const d0 = sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]), l = Math.hypot(...d0) || 1, d = d0.map((x) => x / l), a0 = crs(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]), l1 = Math.hypot(...a0), a = a0.map((x) => x / l1), b = crs(d, a); R.push(Array.from({ length: 6 }, (_, j) => { const w = (j / 6) * Math.PI * 2; return p.map((x, k) => x + (a[k] * Math.cos(w) + b[k] * Math.sin(w)) * r); })); });
    wood(ROPE, () => tube(R, (i, w) => [w, L[i]], 1, aoS));
  }
  // ---- 石坡上的座标：a＝沿坡往上几米、v＝离石面多高、w＝往旁边（都是修道院米；游戏里 1 米＝这里 1.335）----
  const th = Math.atan2(h1 - h0, S.L), c = Math.cos(th), s = Math.sin(th), u0 = S.L * (1 - POS) - 0.9, hb = h0 + ((h1 - h0) * u0) / S.L, T = (a, v, w) => S.at(u0 + a * c - v * s, hb + a * s + v * c, w);
  // 一根方木：从 A 到 B（[a, v, w]），hw＝往 w 那边的半宽（横着的木头＝往 a 那边）、hv＝另一边的半厚
  function beam(A, B, hw, hv, seed = TIM, ao = 1) {
    const acr = Math.abs(B[2] - A[2]) > 0.5, d0 = sub(B, A), l = Math.hypot(...d0), d = d0.map((x) => x / l), side = acr ? [1, 0, 0] : [0, 0, 1], up0 = crs(d, side), ul = Math.hypot(...up0) || 1, up = up0.map((x) => x / ul), sd = crs(up, d);
    const P = (e, i, j) => { const o = e ? B : A; return T(...o.map((x, k) => x + sd[k] * hw * i + up[k] * hv * j)); }, m = T(...A.map((x, k) => (x + B[k]) / 2));
    wood(seed, () => {
      for (const [i, j, i2, j2, wd] of [[-1, 1, 1, 1, hw], [-1, -1, 1, -1, hw], [1, -1, 1, 1, hv], [-1, -1, -1, 1, hv]]) { const ln = l + (A[0] * 3.7 + A[2] * 5.3), q0 = 0.05 + ((i + j) & 1) * 0.01; K.faceO([P(0, i, j), P(1, i, j), P(1, i2, j2), P(0, i2, j2)], m, { uv: [[q0, ln - l], [q0, ln], [q0 + wd * 2, ln], [q0 + wd * 2, ln - l]], ao }); }
      for (const e of [0, 1]) K.faceO([P(e, -1, -1), P(e, 1, -1), P(e, 1, 1), P(e, -1, 1)], m, { ao });
    });
  }
  const slab3 = (a0, a1, v0, v1, w0, w1, seed, ao = 1) => { const q = (i, j, k) => T(i ? a1 : a0, j ? v1 : v0, k ? w1 : w0), m = T((a0 + a1) / 2, (v0 + v1) / 2, (w0 + w1) / 2); wood(seed, () => { for (const f of [[[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]]) K.faceO(f.map((x) => q(...x)), m, { ao }); }); };

  const LT = h1;   // 石台多高（石台在上面 south() 里盖，跟石坡顶端、洞口底一样高）
  if (K.FAR) { slab3(0, 3.5, 0.14, 0.5, -0.7, 0.7, TIM); slab3(0.1, 2.0, 0.5, 1.45, -0.62, 0.62, SACK); slab3(2.05, 3.4, 0.5, 1.15, -0.56, 0.56, CASK); return; }

  // 滚木：两根柱子架一根圆木，绳子从上面绕进洞里
  const RO = -0.16, RH = LT + 0.98, RR = 0.17, fb = (a, b, x, y, p, q) => wood(TIM, () => K.box2(F, a, b, x, y, p, q));
  for (const u of [2.02, 3.78]) { fb(u - 0.12, u + 0.12, LT, LT + 1.32, RO - 0.13, RO + 0.13); wood(TIM, () => { const m = F.at(u, LT + 0.3, RO); K.faceO([F.at(u - 0.05, LT, RO + 0.13), F.at(u - 0.05, LT, RO + 0.33), F.at(u - 0.05, LT + 0.7, RO + 0.13)], m); K.faceO([F.at(u + 0.05, LT, RO + 0.13), F.at(u + 0.05, LT, RO + 0.33), F.at(u + 0.05, LT + 0.7, RO + 0.13)], m); K.faceO([F.at(u - 0.05, LT, RO + 0.33), F.at(u + 0.05, LT, RO + 0.33), F.at(u + 0.05, LT + 0.7, RO + 0.13), F.at(u - 0.05, LT + 0.7, RO + 0.13)], m); }); }
  const cyl = (us, r, n = 10) => us.map(([u, k]) => Array.from({ length: n }, (_, j) => { const w = (j / n) * Math.PI * 2; return F.at(u, RH + Math.sin(w) * r * k, RO + Math.cos(w) * r * k); }));
  wood(TIM, () => tube(cyl([[1.95, 0.6], [2.14, 0.6], [2.14, 1], [3.66, 1], [3.66, 0.6], [3.85, 0.6]], RR), (i, w) => [w * 1.07, i * 0.5]));
  withSt({ m: M.DARK, ao: 1 }, () => { for (const u of [2.24, 3.56]) tube(cyl([[u - 0.05, 1.08], [u + 0.05, 1.08]], RR), (i, w) => [w, i]); });

  // 洞里露出一半的大木轮：人在里面踩的那一圈踏板（弯弯的一片木板，两边有轮圈）
  { const oc = -4.06, hc = LT + 1.66, WR = 2.42, u1 = 2.08, u2 = 2.9, at = (f, r, u) => F.at(u, hc + Math.sin(f) * r, oc + Math.cos(f) * r), m = F.at(2.5, hc, oc);
    for (let k = -5; k <= 5; k++) { const f = k * 0.137, d = 0.054; wood(TIM, () => { K.faceO([at(f - d, WR, u1), at(f + d, WR, u1), at(f + d, WR, u2), at(f - d, WR, u2)], m, { uv: [[0.05, 0], [0.31, 0], [0.31, u2 - u1], [0.05, u2 - u1]], ao: 0.62 }); K.faceO([at(f + d, WR, u1), at(f + d, WR - 0.08, u1), at(f + d, WR - 0.08, u2), at(f + d, WR, u2)], at(f, WR, 2.5), { ao: 0.4 }); }); }
    for (const [a, b] of [[u1 - 0.02, u1 + 0.09], [u2 - 0.07, u2 + 0.04]]) for (let k = -6; k < 6; k++) { const f = k * 0.115, g = f + 0.115; wood(TIM, () => { K.faceO([at(f, WR + 0.12, a), at(g, WR + 0.12, a), at(g, WR + 0.12, b), at(f, WR + 0.12, b)], m, { uv: [[0.05, f * 2.5], [0.05, g * 2.5], [0.16, g * 2.5], [0.16, f * 2.5]], ao: 0.7 }); K.faceO([at(f, WR + 0.12, b), at(g, WR + 0.12, b), at(g, WR - 0.2, b), at(f, WR - 0.2, b)], at(f, WR, b - 1), { uv: [[0.05, f * 2.5], [0.05, g * 2.5], [0.3, g * 2.5], [0.3, f * 2.5]], ao: 0.55 }); }); }
  }

  // 木橇：两根滑木（前头翘起来）、横梁、铺板、下头一面挡板（石坡很陡，货全靠它挡着）、两边的木桩和扶杆
  for (const w of [-0.55, 0.55]) { beam([-0.12, 0.25, w], [3.6, 0.25, w], 0.07, 0.11); beam([3.55, 0.27, w], [3.92, 0.5, w], 0.065, 0.09); }
  for (const a of [0.15, 1.25, 2.35, 3.42]) beam([a, 0.41, -0.76], [a, 0.41, 0.76], 0.07, 0.055);
  for (let i = 0; i < 5; i++) beam([0.0, 0.49, -0.56 + i * 0.28], [3.5 - (i % 2) * 0.05, 0.49, -0.56 + i * 0.28], 0.128, 0.024, TIM, 0.85);
  for (const w of [-0.62, 0.62]) { beam([-0.02, 0.2, w], [-0.02, 1.86, w], 0.065, 0.06); beam([0.02, 1.62, w * 1.18], [1.22, 0.5, w * 1.18], 0.035, 0.05); }
  for (let i = 0; i < 6; i++) beam([0.07, 0.62 + i * 0.222, -0.72 + (i % 2) * 0.03], [0.07, 0.62 + i * 0.222, 0.72 - (i % 3) * 0.02], 0.026, 0.103);
  for (const w of [-0.71, 0.71]) { for (const a of [1.25, 2.35, 3.42]) beam([a, 0.38, w], [a, 1.16, w], 0.04, 0.045); beam([0.02, 1.04, w * 1.09], [3.55, 1.04, w * 1.09], 0.03, 0.042); }
  for (const v of [0.66, 0.9]) beam([3.47, v, -0.7], [3.47, v, 0.7], 0.026, 0.1);

  // 麻袋：长长一包，口扎起来
  const rn = (k, j) => { const x = Math.sin(k * 91.7 + j * 47.3) * 43758.5453; return x - Math.floor(x); };
  function sack(a, v, w, k, rot = 0) {
    const L = 0.94 + 0.08 * rn(k, 1), wx = 0.315 + 0.02 * rn(k, 2), hx = 0.205 + 0.025 * rn(k, 3), n = 10, pr = [[0, 0.05], [0.03, 0.52], [0.12, 0.86], [0.34, 1], [0.62, 1], [0.83, 0.84], [0.93, 0.5], [0.965, 0.2], [1.03, 0.34], [1.045, 0.05]], ca = Math.cos(rot), sa = Math.sin(rot);
    const R = pr.map(([t, r]) => Array.from({ length: n }, (_, j) => { const f = (j / n) * Math.PI * 2, C = Math.cos(f), Z = Math.sin(f), sq = (x) => Math.sign(x) * Math.abs(x) ** 0.8, wob = 1 + 0.06 * Math.sin(f * 3 + k * 1.7 + t * 5) + 0.04 * Math.sin(t * 17 + k), x = (t - 0.5) * L, y = sq(C) * wx * r * wob, z = sq(Z) * hx * r * wob * (Z < 0 ? 0.92 : 1); return T(a + x * ca - y * sa, v + z, w + x * sa + y * ca); }));
    wood(SACK, () => tube(R, (i, u) => [u * 1.6, pr[i][0] * L]), rn(k, 5));
  }
  let k = 1; for (const [v, rows, W] of [[0.7, [0.62, 1.56], 0.325], [1.07, [0.6, 1.48], 0.315]]) for (const a of rows) for (const w of [-W, W]) { sack(a + 0.05 * (rn(k, 6) - 0.5), v + 0.02 * rn(k, 7), w, k, 0.14 * (rn(k, 8) - 0.5)); k++; }
  sack(0.63, 1.42, -0.16, 21, 0.2); sack(0.68, 1.4, 0.4, 22, -0.12); sack(1.45, 1.4, 0.05, 23, 0.32);
  // 木桶：横着放，四道铁箍
  for (const [a, v, k0] of [[2.42, 0.86, 1], [3.06, 0.86, 2]]) {
    const n = 14, rr = (x) => 0.355 - 0.07 * (x / 0.56) ** 2, ringAt = (x, r) => Array.from({ length: n }, (_, j) => { const f = (j / n) * Math.PI * 2; return T(a + Math.cos(f) * r, v + Math.sin(f) * r, x); });
    wood(CASK, () => { tube([-0.56, -0.3, 0, 0.3, 0.56].map((x) => ringAt(x, rr(x))), (i, u) => [u * 2.2 + k0, i * 0.28]); for (const e of [-1, 1]) K.faceO(ringAt(e * 0.54, rr(0.56) - 0.03), T(a, v, 0), { ao: 0.75 }); });
    withSt({ m: M.DARK, ao: 1 }, () => { for (const x of [-0.5, -0.26, 0.26, 0.5]) tube([ringAt(x - 0.028, rr(x) + 0.012), ringAt(x + 0.028, rr(x) + 0.012)], (i, u) => [u, i]); });
  }
  // 绑货的绳子
  for (const [a, top] of [[0.62, [[-0.5, 1.5], [-0.3, 1.63], [-0.1, 1.65], [0.18, 1.6], [0.4, 1.655], [0.6, 1.575], [0.71, 1.42]]], [1.5, [[-0.3, 1.52], [-0.1, 1.635], [0.12, 1.65], [0.32, 1.56]]]]) {   // 拉紧的绳子：从扶杆直直拉到最上面那包，绕过去再拉下来
    rope([[-0.775, 1.05], ...top, [0.775, 1.05]].map(([w, v]) => T(a + 0.03 * Math.sin(w * 9), v, w)), 0.026);
    for (const w of [-0.774, 0.774]) rope([[-0.05, 1.105, 0], [-0.045, 1.05, 0.055], [-0.01, 0.985, 0.01], [0.02, 1.04, -0.05], [0.045, 1.1, 0], [0.05, 1.04, 0.055], [0.055, 0.975, 0.02], [0.03, 0.8, 0.03]].map(([x, v, y]) => T(a + x, v, w + y * Math.sign(w))), 0.026);   // 在扶杆上绕两圈打个结，绳尾垂下来
  }
  for (const w of [-0.3, 0.32]) rope([[3.5, 0.98], [3.36, 1.1], [3.06, 1.245], [2.74, 1.2], [2.42, 1.245], [2.1, 1.2], [1.98, 1.04]].map(([a, v]) => T(a, v, w)), 0.026);
  // 拉的绳子：两根滑木前头各一条 → 铁环 → 一条粗绳沿着石坡上去，绕过滚木进洞里
  const ring0 = T(4.85, 0.46, 0), rin = (f) => T(4.95 + Math.cos(f) * 0.11, 0.46, Math.sin(f) * 0.11);
  for (const w of [-0.55, 0.55]) { rope([T(3.86, 0.47, w), T(4.84, 0.46, w * 0.05)], 0.034); rope([T(3.8, 0.34, w - 0.09), T(3.82, 0.56, w - 0.08), T(3.83, 0.57, w + 0.08), T(3.8, 0.34, w + 0.09)], 0.03); }
  withSt({ m: M.DARK, ao: 1 }, () => { const n = 10, R = Array.from({ length: n + 1 }, (_, i) => { const f = (i / n) * Math.PI * 2, C = rin(f), o = sub(C, T(4.95, 0.46, 0)), l = Math.hypot(...o), e = o.map((x) => x / l), up = sub(T(4.95, 1.46, 0), T(4.95, 0.46, 0)); return Array.from({ length: 5 }, (_, j) => { const w = (j / 5) * Math.PI * 2; return C.map((x, q) => x + (e[q] * Math.cos(w) + up[q] * Math.sin(w)) * 0.024); }); }); tube(R, (i, u) => [u, i]); });
  void ring0;
  const wrap = [2.2, 1.9, 1.57, 1.2].map((f) => F.at(3.04, RH + Math.sin(f) * (RR + 0.045), RO - Math.cos(f) * (RR + 0.045)));   // 绕过滚木上面
  rope([T(5.05, 0.46, 0), ...wrap, F.at(3.3, RH + 0.12, -1.5), F.at(3.34, RH + 0.11, -2.1), F.at(3.38, RH + 0.1, -2.66)], 0.043, [1, 1, 1, 1, 0.95, 0.7, 0.25, 0.02]);
}

// ---------- 南面：修道院长住所（东头大块 + 中段 + 圆角塔 + 西段）、内庭大楼梯、三大盲拱的平台墙、吊货斜坡 ----------
export function south(K) {
  const { wall, band, corb, butt, ring, withSt, hipRoof, chim, fbox, capPoly, crenel } = K, B = -59;
  K.set({ m: M.ASH, foot: -26, top: 4.4, t: 0.62 });
  const W1 = { w: 1.15, H: 1.75, fill: 'cross', dep: 0.35, sp: 0.06, sill: 1 }, W2 = { w: 0.8, H: 1.5, fill: 'mull', dep: 0.35, sill: 1 }, W3 = { w: 0.62, H: 1.2, dep: 0.35 };
  // 东头大块：四个高尖盲拱、五扇方窗
  {
    const a = [15.9, 34.9], b = [31.3, 29.6], c = [27.6, 19.8], d = [14.2, 25.6], L = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (i) => 2.35 + (i * (L - 4.7)) / 3;
    const F = wall(a, b, B, 4.55, { ops: [...seq(5, (i) => ({ ...W1, u: 1.75 + (i * (L - 3.5)) / 4, h: 1.7 })), ...seq(4, (i) => ({ k: 'lan', u: x(i), h: -20.5, w: 2.9, H: 19.6, sp: 0.16, dep: 0.5, blind: true, hood: 0.12, sub: i === 0 || i === 3 ? (i ? [{ ...W3, u: x(i), h: -12 }] : [{ ...W3, u: x(i), h: -9.5 }, { ...W3, u: x(i), h: -15.5 }]) : [{ k: 'lan', u: x(i), h: -6.4, w: 1.25, H: 3.4, fill: 'g2', bw: 0.1, dep: 0.3 }, { ...W2, u: x(i), h: -11.4 }, { ...W2, u: x(i), h: -16.4 }] }))] });
    for (const u of [0.55, L / 2, L - 0.55]) butt(F, u, u === L / 2 ? 1.0 : 1.2, [[B, 2.3], [-17, 1.7], [-9, 1.15]], -1.6);
    for (const u of [x(0.5), x(2.5)]) butt(F, u, 0.8, [[B, 1.4], [-13, 0.9]], -4.5);
    band(F, 0, L, -21.2, 0.3, 0.24); corb(F, 0, L, 4.05, { sp: 0.8, d: 0.26, hh: 0.32, lip: 0.26 });
    const E = wall(b, c, B, 4.55, { ops: [{ ...W1, u: 3, h: 1.7 }, { ...W1, u: 7.4, h: 1.7 }, { ...W2, u: 3, h: -4 }, { ...W2, u: 7.4, h: -4 }, { ...W3, u: 5.2, h: -10 }, { ...W3, u: 5.2, h: -16 }] }), Le = E.L; corb(E, 0, Le, 4.05, { sp: 0.8, d: 0.26, hh: 0.32, lip: 0.26 }); butt(E, 0.55, 1.2, [[B, 2.1], [-15, 1.4]], -2); butt(E, Le - 0.6, 1.2, [[B, 1.8], [-15, 1.2]], -2);
    wall(c, d, B, 4.55, { ops: seq(4, (i) => ({ ...W1, u: 2 + i * 3.3, h: 1.4 })) }); wall(d, a, B, 4.55);
    hipRoof([a, b, c, d], 4.45, [18.6, 29.6], [25.6, 26.9], 9.2);
    for (const [e, s] of [[17.6, 27.6], [19.4, 32.3], [28.9, 24.4], [26.6, 29.6]]) chim([e, s], -19 * D2, 4.4, 10.6, 0.42, 0.75);
  }
  // 中段：往西弯的一排（楼上方窗、一条托石线、两个尖盲拱、一格格小窗）
  {
    const p = [[-14.2, 33.2], [-3.9, 34], [6.2, 32.9], [15.9, 31.2]], q = [[15.9, 25.2], [6, 26.4], [-14.2, 26.2]], ro = 4.35;
    const F0 = wall(p[0], p[1], B, 4.58, { ops: [{ ...W1, u: 5.4, h: 1.5, w: 1.6, H: 1.9 }, { ...W2, u: 5.6, h: -4.3 }, { ...W2, u: 5.6, h: -9.4 }, { ...W3, u: 2.2, h: -13.5 }, { ...W3, u: 7.6, h: -17 }] });
    butt(F0, 0.66, 1.3, [[B, 2.9], [-16, 2], [-7, 1.2]], 1.2, { k: 1.8 });
    const F1 = wall(p[1], p[2], B, 4.58, { ops: [{ ...W1, u: 3.4, h: 1.6 }, { ...W1, u: 7.9, h: 1.6 }, { k: 'lan', u: 3, h: -11, w: 1.9, H: 9.2, blind: true, sp: 0.14, dep: 0.35, sub: [{ ...W2, u: 3, h: -5.6 }, { ...W3, u: 3, h: -9.6 }] }, { k: 'lan', u: 5.5, h: -11, w: 1.9, H: 9.2, blind: true, sp: 0.14, dep: 0.35, sub: [{ ...W2, u: 5.5, h: -5.6 }] }, { ...W2, u: 8.6, h: -3.6 }, { ...W2, u: 8.6, h: -8 }, { ...W3, u: 8.6, h: -13 }, { ...W3, u: 4.2, h: -15.5 }] });
    const F2 = wall(p[2], p[3], B, 4.58, { ops: [{ ...W1, u: 2, h: 1.6 }, { ...W1, u: 6.4, h: 1.6 }, ...[-3.6, -8, -13].flatMap((h, j) => [{ ...(j < 2 ? W2 : W3), u: 2.4, h }, { ...(j < 2 ? W2 : W3), u: 6.6, h }]), { ...W3, u: 4.4, h: -18 }] });
    corb(F1, 7, F1.L, -0.5, { sp: 0.6, d: 0.3, hh: 0.4 }); corb(F2, 0, F2.L, -0.5, { sp: 0.6, d: 0.3, hh: 0.4 });
    for (const F of [F0, F1, F2]) { corb(F, 0, F.L, 3.98, { sp: 0.8, d: 0.24, hh: 0.3, lip: 0.24 }); }
    butt(F1, 1.6, 1.0, [[B, 2.2], [-17, 1.5]], -11.5); butt(F1, 6.9, 1.1, [[-34.2, 2.5], [-18, 1.7], [-10, 1.1]], -1.2);   // 这根正好在大门门洞上面：脚停在门楼的平台里（-34.2 ＝ 98.5 米高），一路插到地里的话门洞深处会冒出一根石柱
    butt(F2, 4.4, 1.0, [[B, 2.0], [-19, 1.2]], -11.5);
    wall([-14.2, 26.2], p[0], B, 4.58, { ops: [{ ...W1, u: 3.6, h: 1.5 }, { ...W2, u: 3.6, h: -4 }] });   // 跟三大盲拱那片墙接起来（以前中间有一条 0.3 米的缝，一路看进内庭）
   
    wall(q[0], q[1], B, 4.58, { ops: seq(3, (i) => ({ ...W1, u: 1.8 + i * 3.2, h: 1.3 })) }); wall(q[1], q[2], B, 4.58, { ops: seq(6, (i) => ({ ...W1, u: 1.8 + i * 3.3, h: 1.3 })) });
    const r = (pt, h, o = 0.45) => [pt[0], h, pt[1] + o], R = [[-11.4, 29.7], [-3.9, 30.1], [6.1, 29.6], [15.9, 28.2]], hr = 7.9;   // 屋顶：跟着墙弯
    for (let i = 0; i < 3; i++) { K.roof([i ? r(p[i], ro - 0.15) : [-14.6, ro - 0.15, 33.62], r(p[i + 1], ro - 0.15), [R[i + 1][0], hr, R[i + 1][1]], [R[i][0], hr, R[i][1]]]); K.rod([R[i][0], hr, R[i][1]], [R[i + 1][0], hr, R[i + 1][1]], 0.13); }
    K.roof([[15.9, ro, 24.9], [6, ro, 26.1], [R[2][0], hr, R[2][1]], [R[3][0], hr, R[3][1]]]); K.roof([[6, ro, 26.1], [-14.6, ro, 26.1], [R[0][0], hr, R[0][1]], [R[1][0], hr, R[1][1]], [R[2][0], hr, R[2][1]]]);   // 屋脊是弯的：以前跳过中间那点，屋顶上有一条半米宽的缝
    K.roof([[-14.6, ro, 26.1], [-14.6, ro - 0.15, 33.62], [R[0][0], hr, R[0][1]]]);
    withSt({ m: M.ASH }, () => K.faceO([[15.85, ro - 0.3, 31.6], [15.85, hr - 0.02, 28.2], [15.85, ro - 0.3, 24.95]], [0, ro, 28]));   // 东头的三角（以前没封，看得进屋顶里面）
    K.eave([[-14.6, ro - 0.15, 33.62], r(p[1], ro - 0.15), r(p[2], ro - 0.15), r(p[3], ro - 0.15), [15.9, ro, 24.9], [6, ro, 26.1], [-14.6, ro, 26.1]]);
    // 八角楼梯塔：下面一层层收小的托座
    const c = [-3.9, 34.3]; withSt({ m: M.CARVE }, () => { ring(c, 0.02, 1.7, -17, -14.4, { seg: 8, flat: 1, ao: 0.8 }); ring(c, 1.85, 1.85, -14.4, -14, { seg: 8, flat: 1 }); ring(c, 1.75, 1.75, -6, -5.7, { seg: 8, flat: 1 }); ring(c, 1.8, 1.8, 0.2, 0.5, { seg: 8, flat: 1 }); ring(c, 1.85, 1.95, 4, 4.4, { seg: 8, flat: 1 }); for (const [r0, r1, h] of [[1.7, 1.85, -14.4], [1.6, 1.75, -6], [1.6, 1.8, 0.2], [1.6, 1.85, 4]]) ring(c, r0, r1, h, h, { seg: 8, flat: 1, ao: 0.5 }); for (const [r0, h] of [[1.85, -14], [1.75, -5.7], [1.8, 0.5]]) ring(c, r0, 1.55, h, h + 0.05, { seg: 8, flat: 1 }); });
    ring(c, 1.62, 1.62, -14, 4.2, { seg: 8, flat: 1 }); for (const [t, y] of [[90, 1.8], [90, -2.4], [90, -8], [90, -11.6], [45, 0.6], [45, -5], [135, -3.6], [135, -10]]) slit(K, c, 1.55, t * D2, y, 0.34, 1.15);
    K.coneRoof(c, 2.15, 4.55, 5.0, { seg: 8, flat: 1, ri: 1.5 }); withSt({ m: M.LEAD }, () => ring(c, 0.14, 0.02, 9.1, 10.4, { seg: 6 }));
    for (const [e, s] of [[-7.4, 29.4], [1.2, 29.4], [9.6, 28.7], [13.4, 28]]) chim([e, s], 0, 4.8, 10.4, 0.42, 0.8);
  }
  // 内庭大楼梯（教堂和住所中间）、上面两座小桥
  {
    K.withSt({ m: M.PAVE }, () => { K.steps([25.7, 21.45], [8, 22.8], 5.5, -14.3, -6.6, 42); K.steps([8, 22.8], [-14.2, 22.8], 5.5, -6.6, -0.02, 40); });
    // 院子地面：跟着楼梯一路往上（比楼梯低一点），东头平的一直接到守卫大厅、总管楼的墙；四边都伸进墙里
    K.withSt({ m: M.PAVE, ao: 0.8 }, () => { const y = (e, h) => [[e, h, 27.2], [e, h, 9.6]], a = y(28.2, -14.3), a1 = y(25, -14.3), b = y(8, -7), c = y(-14.3, -0.45); K.quad(a1[0], a[0], a[1], a1[1]); K.quad(b[0], a1[0], a1[1], b[1]); K.quad(c[0], b[0], b[1], c[1]); });
    capPoly([[28.1, 17.6], [37, 11.6], [35, 2], [28.1, 2]], -14.32, M.PAVE); capPoly([[36.3, 11.1], [40.75, 16.85], [44.2, 13], [43.9, 12.1], [37.1, 9.5]], -14.32, M.PAVE);   // 后面那块：Perrine 塔和总管楼中间的小天井（以前没有地板，从上面看下去 50 米深）
    for (const z of [1, -1]) for (const [p0, p1, h0, h1, w] of [[[25.7, 21.45], [8, 22.8], -14.3, -6.6, 2.7], [[8, 22.8], [-14.2, 22.8], -6.6, -0.02, 2.74]]) {   // 楼梯两边的石头矮墙（把踏步两侧的空档封起来）
      const S = K.frame(p0, p1), o = (u, h, d) => S.at(u, h, z * (w + d)), up = 0.55, q = (d) => [o(0, h0 - 1, d), o(S.L, h1 - 1, d), o(S.L, h1 + up, d), o(0, h0 + up, d)], mid = (d) => S.at(S.L / 2, (h0 + h1) / 2, z * (w + d));
      K.faceO(q(0.35), mid(0)); K.faceO(q(0), mid(0.35)); withSt({ m: M.CARVE }, () => { const A = q(0), C = q(0.35), m = mid(0.2); K.faceO([A[3], A[2], C[2], C[3]], [m[0], m[1] - 20, m[2]]); });
    }
    // 两座石桥（教堂和住所之间）：两面墙、桥洞、桥面、矮墙都是实的（以前两面墙朝里、桥是空的）
    for (const [e0, e1, s0, h, w] of [[12, 14.2, 13.4, 1.4, 7], [-1.76, 0.26, 20.1, 4, 4.2]]) {
      const s1 = 26.6, y0 = h - 4, L = s1 - s0, op = (dep) => ({ ops: [{ k: 'seg', u: L / 2, h: y0, w, H: 2, see: true, dep }] }), F = wall([e0, s0], [e0, s1], y0, h, op(e1 - e0)), G = wall([e1, s1], [e1, s0], y0, h, op(0.1));
      for (const Q of [F, G]) { crenel(Q, 0, L, h, { mw: 1.2, gap: 0.8, hh: 0.8, low: 0.5 }); } corb(F, 0, L, h - 0.2, { sp: 0.7 });
      capPoly([[e0, s1], [e1, s1], [e1, s0], [e0, s0]], h - 0.1, M.PAVE); withSt({ ao: 0.5 }, () => { for (const [a, b] of K.FAR ? [[s0, s1]] : [[s0, s0 + (L - w) / 2], [s1 - (L - w) / 2, s1]]) K.quad([e0, y0, a], [e1, y0, a], [e1, y0, b], [e0, y0, b]); });
    }
  }
  // Saut-Gautier 平台：三个高大的尖盲拱，顶上矮墙；西头那个拱里有洞，运货的石头滑道从这里一直滑到山下
  {
    K.set({ foot: -22, top: 1.2, t: 0.7 });
    const a = [-28.4, 23.4], b = [-14.2, 26.2], L = Math.hypot(b[0] - a[0], b[1] - a[1]), x = [2.6, 7.2, 11.7];
    const F = wall(a, b, B, 1.2, { ops: x.map((u, i) => ({ k: 'lan', u, h: -21 + i * 1.2, w: 3.5, H: 18 - i * 1.2, r: 0.9, sp: 0.2, dep: 1.1, blind: true, hood: 0.14, sub: i === 0 ? [{ k: 'arc', u: 2.9, h: -9.6, w: 1.7, H: 3.4, glass: false, dep: 1.4 }] : i === 1 ? [{ ...W3, u, h: -8 }] : [{ ...W3, u: u + 0.4, h: -10 }] })) });
    butt(F, 0.66, 1.3, [[B, 3.2], [-17, 2.2], [-8, 1.4]], -1.2, { k: 1.7 }); band(F, 0, L, -1.7, 0.3, 0.24); band(F, 0, L, 0.05, 0.26, 0.26); withSt({ m: M.CARVE }, () => box6(K, F, 0, L, 1.05, 1.28, -0.55, 0.12)); slab(K, F, flatTop(F, 1.06), -0.02, 0.45, { cap: false });
    capPoly([[-28.4, 23.4], [-14.2, 26.2], [-14.2, 9.9], [-28.4, 9.9]], -0.02, M.PAVE); wall([-14.2, 26.2], [-14.2, 9.9], -4, -0.02); { const G = wall([-28.4, 18.6], [-28.4, 23.4], B, 1.2); slab(K, G, flatTop(G, 1.2), -0.02, 0.45); }
    // 运货滑道（从上面那个拱洞一路滑到最下层花园的地上；从哪到哪见 abbeykit.js 的 RAMP）
    const { a: rA, b: rB, ha: h1, hb: h0, hw, cu } = RAMP, S = K.frame(rB, rA), W = hw + cu, up = (p, k) => [p[0], p[1] + k, p[2]], mid = K.lerp(S.at(0, h0, 0), S.at(S.L, h1, 0), 0.5), ang = Math.atan2(rB[1] - rA[1], rB[0] - rA[0]);
    withSt({ m: M.PAVE, t: 0.8 }, () => K.quad(S.at(0, h0, hw), S.at(S.L, h1, hw), S.at(S.L, h1, -hw), S.at(0, h0, -hw)));
    for (const z of [1, -1]) {
      const A = S.at(0, h0, z * W), C = S.at(S.L, h1, z * W), a2 = S.at(0, h0, z * hw), c2 = S.at(S.L, h1, z * hw);
      K.faceO([[A[0], h0 - 3, A[2]], [C[0], -36, C[2]], up(C, 0.75), up(A, 0.75)], up(mid, -3));   // 两边的石墙一直伸进地里
      K.quad(...(z > 0 ? [up(a2, -0.5), up(A, -0.5), up(A, 0.75), up(a2, 0.75)] : [up(A, -0.5), up(a2, -0.5), up(a2, 0.75), up(A, 0.75)]));
      withSt({ m: M.CARVE }, () => { K.faceO([up(A, 0.75), up(C, 0.75), up(c2, 0.75), up(a2, 0.75)], up(mid, -9)); K.faceO([up(a2, 0), up(c2, 0), up(c2, 0.75), up(a2, 0.75)], [2 * a2[0] - mid[0], a2[1], 2 * a2[2] - mid[2] + z * 9]); });
      if (!K.FAR) { const c = S.at(0.1, 0, z * (hw + cu / 2)); K.obox([c[0], c[2]], ang, 0.34, 0.34, h0 - 1.5, h0 + 1.2); withSt({ m: M.CARVE }, () => K.obox([c[0], c[2]], ang, 0.42, 0.42, h0 + 1.2, h0 + 1.36, { bot: true })); }   // 下头两根小石墩
    }
    { const c = S.at(-0.4, 0, 0); withSt({ m: M.PAVE, t: 0.8 }, () => K.obox([c[0], c[2]], ang, 0.42, W, h0 - 2, h0)); }   // 落地那块石板
    if (!K.FAR) for (const x2 of [-0.55, 0.55]) K.rod(S.at(0, h0 + 0.12, x2), S.at(S.L, h1 + 0.12, x2), 0.08, M.WOOD, 4);
    sledge(K, F, S, h0, h1);   // 装粮食的木橇、绳子、顶上接到洞口的石台
    // 上头：石台从石坡顶端接到洞口（以前中间断了一米多，从上面看得到一条深沟），跟石坡、洞口底一样高；两边矮墙、两条木轨都跟着接进去
    const OI = -1.34, WB = 1.44, wu = (z, k) => F.at(2.9 + z * k, h1, OI);
    withSt({ m: M.PAVE, t: 0.8 }, () => K.faceO([S.at(S.L, h1, -hw), S.at(S.L, h1, hw), wu(1, hw), wu(-1, hw)], F.at(2.9, h1 - 5, -0.5)));
    for (const z of [1, -1]) {
      const A = S.at(S.L, h1, z * W), C = wu(z, WB), a2 = S.at(S.L, h1, z * hw), c2 = wu(z, hw), low = (p) => [p[0], -21.4, p[2]], O = F.at(2.9, h1 - 3, -0.5);
      K.faceO([low(A), low(C), up(C, 0.75), up(A, 0.75)], O);
      withSt({ m: M.CARVE }, () => { K.faceO([up(A, 0.75), up(C, 0.75), up(c2, 0.75), up(a2, 0.75)], O); K.faceO([a2, c2, up(c2, 0.75), up(a2, 0.75)], F.at(2.9 + z * 3, h1 + 0.4, -0.5)); });
    }
    if (!K.FAR) for (const x2 of [-0.55, 0.55]) K.rod(S.at(S.L, h1 + 0.12, x2), F.at(2.9 + x2, h1 + 0.1, -0.42), 0.08, M.WOOD, 4);   // 木轨接到滚木后面为止（再进去是大木轮）
  }
  void fbox; void crenel;
}

// ---------- 西面：古典式教堂正面、大平台、两旁的楼、罗贝尔院长的楼和倒掉的客栈、下面四道斜扶壁 ----------
export function west(K) {
  const { wall, band, corb, butt, ring, withSt, gableRoof, coping, capPoly, fbox, chim, box2 } = K, B = -59;
  K.set({ m: M.ASH, foot: 0, top: 16, t: 0.75 });
  {   // 1780 年的正面：下层大门 + 半圆窗、上层拱窗、三角顶，两边斜着收下来
    const a = [-28, -10.4], b = [-28, 10.4], F = wall(a, b, -4, 9, { prof: [[0, 9], [2.6, 9.4], [4.9, 11.4], [4.9, 15.4], [10.4, 19.6], [15.9, 15.4], [15.9, 11.4], [18.2, 9.4], [20.8, 9]], ops: [
      { k: 'rect', u: 10.4, h: 0, w: 2.3, H: 4.1, glass: false, wood: 2, dep: 0.45, sp: 0.1, hood: 0.14 }, { k: 'arc', u: 10.4, h: 5.4, w: 2.4, H: 1.25, dep: 0.4, sp: 0.15, hood: 0.14 }, { k: 'arc', u: 10.4, h: 10.6, w: 2.1, H: 3.9, dep: 0.4, sp: 0.15, hood: 0.16 },
      { k: 'rect', u: 2.6, h: 0, w: 1.3, H: 2.5, glass: false, dep: 0.5 }, { k: 'rect', u: 18.2, h: 0, w: 1.3, H: 2.5, glass: false, wood: 1, dep: 0.5 }, { k: 'seg', u: 3, h: 5.7, w: 1.25, H: 1.25, dep: 0.35, hood: 0.12 }, { k: 'seg', u: 17.8, h: 5.7, w: 1.25, H: 1.25, dep: 0.35, hood: 0.12 }] });
    withSt({ m: M.CARVE }, () => {   // 柱子：下层六根、上层四根（半圆柱 + 柱头 + 柱脚）
      for (const [us, h0, h1, r] of [[[0.5, 5.6, 7.9, 12.9, 15.2, 20.3], 0, 7.9, 0.42], [[5.6, 7.9, 12.9, 15.2], 9.9, 14.5, 0.36]]) for (const u of us) { const p = F.at(u, 0, 0.12), c = [p[0], p[2]]; ring(c, r, r * 0.88, h0 + 0.7, h1 - 0.5, { seg: 14 }); ring(c, r * 0.9, r * 1.3, h1 - 0.5, h1 - 0.12, { seg: 14 }); fbox(F, u - r * 1.35, u + r * 1.35, h1 - 0.12, h1 + 0.1, 0, 0.12 + r * 1.35); fbox(F, u - r * 1.3, u + r * 1.3, h0, h0 + 0.55, 0, 0.12 + r * 1.3); ring(c, r * 1.25, r, h0 + 0.55, h0 + 0.75, { seg: 14 }); }
      fbox(F, 0, 20.8, 7.95, 8.5, 0, 0.32); band(F, 0, 20.8, 8.75, 0.42, 0.62); for (const [x0, x1] of [[4.9, 8.6], [12.2, 15.9]]) fbox(F, x0, x1, 8.0, 9.0, 0, 0.72);
      fbox(F, 4.9, 15.9, 14.55, 15.05, 0, 0.32); band(F, 4.9, 15.9, 15.1, 0.32, 0.55); fbox(F, 4.9, 15.9, 9.35, 9.8, 0, 0.5);
      for (const u of [0.55, 20.25]) { const p = F.at(u, 0, -0.1); K.obox([p[0], p[2]], 0, 0.45, 0.45, 9, 10.2); K.obox([p[0], p[2]], 0, 0.42, 0.42, 10.2, 12.6, { taper: 0.45 }); }
      K.bar(F, seq(9, (i) => [10.4 + 2.6 * Math.cos((i / 8) * Math.PI), 15.7 + 1.9 * Math.sin((i / 8) * Math.PI)]), 0.25, 0, 0.2);
    });
    slab(K, F, [[0, 9], [2.6, 9.4], [4.9, 11.4], [4.9, 15.4], [10.4, 19.6], [15.9, 15.4], [15.9, 11.4], [18.2, 9.4], [20.8, 9]], -0.1, 1.12, { ends: true }); coping(F, 4.5, 16.3, 15.1, 19.6, { plain: true, z1: 0.6, z0: -0.7, t: 0.45, keep: true });
  }
  // 大平台（以前中殿的位置）：石板地、矮墙；下面高高的石墙
  K.set({ foot: -26, top: 0.4, t: 0.6 });
  const T = [[-44.6, 10.1], [-28, 10.1], [-28, -19], [-52, -19], [-52, -7.2], [-60, -6.4], [-61, 8.3], [-52, 9.4]];
  {
    capPoly([T[0], T[1], T[2], T[3], T[4], T[5], T[6], T[7]], 0, M.PAVE);
    const N = wall([-28, -19], [-52, -19], B, 0, { ops: [...seq(3, (i) => ({ k: 'arc', u: 4 + i * 5, h: -11, w: 2, H: 4.6, sp: 0.3, dep: 0.5, hood: 0.14 })), ...seq(4, (i) => ({ k: 'lan', u: 3 + i * 5, h: -20, w: 0.8, H: 2.6, dep: 0.4 }))] }); for (const u of [6.6, 11.6, 16.8, 23.2]) butt(N, u, 1.5, [[B, 2.9], [-18, 2.0], [-8, 1.2]], -2);
    const W1 = wall([-52, -19], [-52, -7.2], B, 0, { ops: [{ k: 'arc', u: 5, h: -10, w: 1.3, H: 3, sp: 0.25, dep: 0.4 }] }), W2 = wall([-52, -7.2], [-60, -6.4], B, 0), W3 = wall([-60, -6.4], [-61, 8.3], B, 0, { ops: [{ k: 'arc', u: 4.5, h: -9, w: 1.1, H: 2.6, dep: 0.4 }, { k: 'arc', u: 10, h: -9, w: 1.1, H: 2.6, dep: 0.4 }] });
    butt(W1, 0.8, 1.8, [[B, 3.4], [-17, 2.3], [-7, 1.4]], -1.4); butt(W1, 8.4, 1.4, [[B, 2.6], [-15, 1.6]], -4); butt(W3, 6.4, 1.6, [[B, 3.2], [-18, 2.2], [-8, 1.3]], -2); butt(W3, 13.4, 2.6, [[B, 5.2], [-24, 4.2], [-14, 3], [-6, 1.8]], 0.4, { k: 2 });
    const S1 = wall([-61, 8.3], [-52, 9.4], B, 0), S2 = wall([-52, 9.4], [-44.4, 10.05], B, 0); butt(S1, 1.4, 2.2, [[B, 4.2], [-22, 3.2], [-10, 2]], -1, { k: 2 });
    [N, W1, W2, W3, S1, S2].forEach((F, i) => { const y = (i % 2) * 0.015; band(F, 0, F.L, -0.6, 0.26, 0.24); box2(F, y, F.L - y, 0, 1.0 + y, -0.5, 0); withSt({ m: M.CARVE }, () => box6(K, F, y, F.L - y, 1.0 + y, 1.22 + y, -0.58, 0.1)); });   // 转角两块压顶石差 1.5 厘米：叠在一起才不会闪
    ring([-61, -7], 1.9, 1.9, B, 1.4, { seg: 18 }); K.ringCorb([-61, -7], 1.9, 1.2, { d: 0.25, hh: 0.45 }); K.disc([-61, -7], 1.9, 1.52, { m: M.PAVE });
    if (!K.FAR) for (const [x0, y0, x1, y1] of [[-41, -4, -33, -3.7], [-41, -3.7, -40.7, 3.7], [-41, 3.7, -33, 4]]) K.prism([[x0, y1], [x1, y1], [x1, y0], [x0, y0]], 0, 0.35);   // 地上石头围边（旧中殿的痕迹）
  }
  // 平台南边那栋（J）：墙上四扇长拱窗、方窗；西头是装大轮子的吊货间
  K.set({ foot: -24, top: 3.6, t: 0.68 });
  {
    const a = [-44.4, 17.4], b = [-28.4, 18.6], F = wall(a, b, B, 3.85, { ops: [...seq(4, (i) => ({ k: 'rect', w: 1, H: 1.5, u: 5.2 + i * 2.9, h: 0.4, fill: 'cross', dep: 0.35, sill: 1 })), ...seq(3, (i) => ({ k: 'rect', w: 0.8, H: 1.3, u: 5.4 + i * 3.9, h: -4, fill: 'mull', dep: 0.35 })), ...seq(4, (i) => ({ k: 'arc', w: 0.95, H: 3, u: 4.9 + i * 3, h: -11, sp: 0.2, dep: 0.5 })), { k: 'rect', w: 2.1, H: 4.2, u: 1.7, h: -1.6, glass: false, dep: 1.4 }] });
    band(F, 3.4, F.L, -5.2, 0.24, 0.2); band(F, 0, F.L, -12, 0.28, 0.22); butt(F, 3.4, 1.1, [[B, 2.4], [-17, 1.6], [-9, 1]], 0.4); butt(F, 9.6, 1.0, [[B, 2.2], [-18, 1.4]], -12.4); butt(F, F.L - 0.6, 1.2, [[B, 2.6], [-17, 1.8], [-8, 1.1]], 1.4);
    corb(F, 0, F.L, 3.3, { sp: 0.8, d: 0.24, hh: 0.3, lip: 0.24 });
    const G = wall([-44.4, 10], a, B, 3.6, { prof: [[0, 3.6], [3.7, 7.8], [7.4, 3.6]], ops: [{ k: 'rect', w: 1.0, H: 1.5, u: 3.7, h: 3, dep: 0.35 }, { k: 'arc', w: 1.1, H: 2.2, u: 2, h: 0, glass: false, wood: 1, dep: 0.3 }] }); coping(G, 0, 7.4, 3.6, 7.9);
    const E = wall(b, [-28.4, 10], -2, 3.6, { prof: [[0, 3.6], [4.3, 7.8], [8.6, 3.6]] }); coping(E, 0, 8.6, 3.6, 7.9); wall([-28.4, 10], [-44.4, 10], -2, 3.8, { ops: seq(3, (i) => ({ k: 'rect', w: 0.8, H: 1.2, u: 3 + i * 5, h: 1.3, dep: 0.3 })) });
    K.roof([[-44.45, 3.45, 17.8], [-28.35, 3.45, 19], [-28.35, 7.8, 14.3], [-44.45, 7.8, 13.7]]); K.roof([[-28.35, 3.5, 9.7], [-44.45, 3.5, 9.7], [-44.45, 7.8, 13.7], [-28.35, 7.8, 14.3]]); K.eave([[-44.45, 3.45, 17.8], [-28.35, 3.45, 19], [-28.35, 3.5, 9.7], [-44.45, 3.5, 9.7]]); K.rod([-44.4, 7.85, 13.7], [-28.4, 7.85, 14.3], 0.13); chim([-36, 15.5], 0, 4.4, 9.6);
    withSt({ m: M.SLATE }, () => K.quad(F.at(0.1, 3.3, 1), F.at(3.2, 3.3, 1), F.at(3.2, 4.6, -0.4), F.at(0.1, 4.6, -0.4)));   // 吊货间的小斜顶
    if (!K.FAR) { withSt({ m: M.WOOD, seed: 0, ao: 0.5 }, () => K.quad(F.at(0.1, 3.16, 0), F.at(3.2, 3.16, 0), F.at(3.2, 3.16, 1), F.at(0.1, 3.16, 1))); withSt({ m: M.LEAD, seed: 0 }, () => K.quad(F.at(0.1, 3.16, 1), F.at(3.2, 3.16, 1), F.at(3.2, 3.3, 1), F.at(0.1, 3.3, 1))); withSt({ m: M.CARVE }, () => { const c = (u) => [F.at(u, 3.16, -0.4), F.at(u, 3.16, 1), F.at(u, 3.3, 1), F.at(u, 4.6, -0.4)]; K.face(c(0.1)); K.face(c(3.2).reverse()); }); }   // 底、前缘、两边（以前只有薄薄一片）
  }
  // 倒掉半边的客栈：墙顶高低不平，两个大尖龛、三个拱；外面一层矮平台
  K.set({ m: M.RUB, foot: -30, top: -4, t: 0.8 });
  {
    const a = [-60.6, 15.6], b = [-44.6, 23.6], c = [-44.2, 17.4], d = [-61, 9.4], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const F = wall(a, b, B, -5, { prof: [[0, -4.2], [1.6, -4], [2.4, -4.6], [5, -4.4], [5.6, -3.9], [8, -4.2], [9, -5], [11.4, -4.8], [12.4, -4.4], [15, -5.2], [16.2, -6.6], [L, -7.2]], ops: [{ k: 'arc', u: 3.4, h: -13, w: 1.2, H: 2.6, sp: 0.25, dep: 0.6, glass: false }, { k: 'lan', u: 7.4, h: -14, w: 2.7, H: 6.6, sp: 0.3, dep: 0.9, blind: true, sub: [{ k: 'arc', u: 7.4, h: -12.6, w: 1.2, H: 2.8, glass: false }] }, { k: 'lan', u: 12, h: -14, w: 2.7, H: 6.6, sp: 0.3, dep: 0.9, blind: true, sub: [{ k: 'arc', u: 12, h: -12.6, w: 1.2, H: 2.8, glass: false }] }, { k: 'rect', u: 5, h: -16.6, w: 0.6, H: 0.9, glass: false }] });
    slab(K, F, [[0, -4.2], [1.6, -4], [2.4, -4.6], [5, -4.4], [5.6, -3.9], [8, -4.2], [9, -5], [11.4, -4.8], [12.4, -4.4], [15, -5.2], [16.2, -6.6], [L, -7.2]], -16, 1.75, { ends: true, m0: 0.6, m1: 1.5 }); const Wd = wall(d, a, B, -4.4, { ops: [{ k: 'arc', u: 3, h: -12, w: 1.1, H: 2.6, glass: false, dep: 0.6 }] }); const Wb = wall(b, c, B, -7); slab(K, Wd, flatTop(Wd, -4.4), -16, 1.1, { ends: true, m1: 0.5 }); slab(K, Wb, flatTop(Wb, -7), -16, 1.1, { ends: true, m0: 0.5 });
    capPoly([d, a, b, c, [-44.3, 10], [-52, 9.3]], -15, M.GRASS);
    butt(F, 1.32, 2.6, [[B, 5.6], [-26, 4.6], [-17, 3.2], [-9, 1.9]], -4.5, { k: 2 });
    withSt({ m: M.CARVE, t: 0.95 }, () => butt(F, L - 0.92, 1.8, [[B, 3.6], [-22, 2.8]], -8, { k: 2 }));
    // 前面的矮平台（两个低拱）和四道又长又斜的扶壁
    const p = [-58, 21.6], q = [-43.4, 28.4], P = wall(p, q, -61, -16.6, { ops: [{ k: 'arc', u: 9, h: -19.6, w: 1.9, H: 1.6, glass: false, dep: 1 }, { k: 'arc', u: 13, h: -19.6, w: 1.9, H: 1.6, glass: false, dep: 1 }], top: -16 }), PL = P.L; capPoly([p, q, [-42, 23.4], [-60, 14]], -17.4, M.GRASS); box6(K, P, 0, PL, -16.6, -16.2, -0.7, 0.1); slab(K, P, flatTop(P, -16.6), -17.5, 0.6, { cap: false });
    for (const [a0, b0] of [[[-60.8, 15.6], p], [q, [-41.6, 22]]]) { const G = wall(a0, b0, -61, -16.6); box6(K, G, 0, G.L, -16.62, -16.22, -0.7, 0.09); slab(K, G, flatTop(G, -16.6), -17.6, 0.6, { cap: false }); }
    for (const u of [0.9, 5.3, 9.8, 14.6]) withSt({ m: M.ASH, t: 0.85 }, () => butt(P, u, 1.7, [[-61, 5.6], [-34, 3.8], [-26, 2.4]], -17.4, { k: 2.4, foot: -44 }));
  }
}

// ---------- 北面：奇迹楼（东：食堂；西：回廊）----------
export function merveille(K) {
  const { wall, band, butt, withSt, coping, crenel, capPoly, fbox, chim, ring, garg, roof } = K, B = -39, Bt = -30;
  K.set({ m: M.ASH, foot: -22, top: 9, t: 0.3 });
  const NE = [49.2, -33], SE = [46.6, -19.6], SW = [12.6, -25], NW = [12.2, -38.6];
  {   // 北墙东半：七间，每间最上面四条又高又窄的深缝窗、中间双尖拱窗、下面单尖拱窗
    const F0 = K.frame(NE, NW), L = F0.L, n = 7, bw = L / n, ops = [];
    for (let i = 0; i < n; i++) {
      const u = bw * (i + 0.5); for (let k = 0; k < 4; k++) ops.push({ k: 'lan', u: u + (k - 1.5) * bw * 0.225, h: 0.9, w: 0.42, H: 6.2, sp: 0.24, dep: 0.9 });
      if (i !== 3) { ops.push({ k: 'lan', u, h: -6.9, w: 1.7, H: 5.6, sp: 0.35, dep: 0.45, fill: 'g2', hood: 0.14, bw: 0.14 }); ops.push({ k: 'lan', u, h: -14, w: 1.0, H: 4.2, sp: 0.35, dep: 0.55, hood: 0.12 }); } else ops.push({ k: 'lan', u, h: -3.8, w: 1.5, H: 2.9, sp: 0.3, dep: 0.45, fill: 'mull', hood: 0.14 });
    }
    const F = wall(NE, NW, B, 7.9, { ops });
    for (let i = 0; i <= n; i++) { const u = Math.min(L - 0.8, Math.max(0.8, bw * i)); butt(F, u, 1.55, [[B, 3.3], [-18, 2.5], [-8, 2.0]], 1.6, { k: 1.7, top: 9 }); garg(F.at(u, 0, 0.1).filter((_, j) => j !== 1), Math.atan2(F.n[1], F.n[0]), 7.3, 1.5); }
    const m = bw * 3.5; fbox(F, m - bw * 0.5, m + bw * 0.5, B, -4.6, 0, 2.2, 'bs'); withSt({ m: M.SLATE }, () => K.quad(F.at(m - bw * 0.5, -4.6, 2.3), F.at(m + bw * 0.5, -4.6, 2.3), F.at(m + bw * 0.5, -3.7, 0), F.at(m - bw * 0.5, -3.7, 0)));
    band(F, 0, L, 0.2, 0.24, 0.2); band(F, 0, L, -7.8, 0.24, 0.2); band(F, 0, L, 7.6, 0.3, 0.3); crenel(F, 0, L, 7.9, { mw: 2.6, gap: 1.0, hh: 0.85, low: 0.5 });
    // 东山墙：每层两扇窗，最上面两个半圆大龛
    const E0 = K.frame(SE, NE), W = E0.L, E = wall(SE, NE, B, 8, { prof: [[0, 7.6], [W / 2, 16], [W, 7.6]], ops: [...[W * 0.32, W * 0.68].flatMap((u) => [{ k: 'arc', u, h: 1.2, w: 2.5, H: 7.2, blind: true, dep: 0.6, sp: 0.2, sub: [{ k: 'lan', u, h: 2, w: 0.9, H: 5, dep: 0.4 }] }, { k: 'lan', u, h: -6.9, w: 1.5, H: 5.4, sp: 0.32, dep: 0.45, fill: 'g2', hood: 0.14 }, { k: 'lan', u, h: -14, w: 1.0, H: 4.2, sp: 0.35, dep: 0.55, hood: 0.12 }]), { k: 'lan', u: W / 2, h: 10.4, w: 0.6, H: 2.2, dep: 0.5 }] });
    butt(E, W / 2, 1.5, [[B, 3], [-17, 2.3], [-7, 1.7]], 7.4, { k: 1.7 }); butt(E, W - 0.8, 1.6, [[B, 3.2], [-17, 2.4], [-7, 1.8]], 6, { k: 1.7 }); slab(K, E, [[W * 0.0535, 8.5], [W / 2, 16], [W * 0.9465, 8.5]], 8.5, 1); coping(E, 0, W, 7.6, 16.1); band(E, 0, W, 0.2, 0.24, 0.2); band(E, 0, W, -7.8, 0.24, 0.2);
    withSt({ m: M.RUB, t: 0.15 }, () => { const a = -0.2, b = W + 0.4, t = 0.05; K.quad(E.at(a, Bt, 3.6), E.at(b, Bt, 3.6), E.at(b, -17.5, t), E.at(a, -17.5, t)); K.quad(E.at(a, B, 3.6), E.at(b, B, 3.6), E.at(b, Bt, 3.6), E.at(a, Bt, 3.6)); K.flat([[t - 0.5, B], [3.6, B], [3.6, Bt], [t, -17.5], [t - 0.5, -17.5]], [], (o, y) => E.at(a, y, o), { n: [-E.d[0], 0, -E.d[1]] }); K.flat([[0.5 - t, -17.5], [-t, -17.5], [-3.6, Bt], [-3.6, B], [0.5 - t, B]], [], (o, y) => E.at(b, y, -o), { n: [E.d[0], 0, E.d[1]] }); /* 斜石脚两头也封起来 */ });
    const S = wall(SW, SE, B, 7.6, { ops: seq(28, (i) => ({ k: 'lan', u: 2 + i * 1.13, h: 1.6, w: 0.42, H: 5, sp: 0.2, dep: 0.8 })) }); band(S, 0, S.L, 7.4, 0.3, 0.3);
    // 西山墙（回廊那边看过来）：大尖拱窗 + 两支方烟囱
    const Wg = wall(NW, SW, -9, 8, { prof: [[0, 7.6], [6.8, 15.6], [13.6, 7.6]], ops: [{ k: 'lan', u: 6.8, h: 7.6, w: 2.3, H: 4.6, sp: 0.3, dep: 0.4, fill: 'g2', hood: 0.16 }] }); slab(K, Wg, [[0, 7.6], [6.8, 15.6], [13.6, 7.6]], 7.6, 0.85); coping(Wg, 0, 13.6, 7.6, 15.7);
    const r0 = [(SW[0] + NW[0]) / 2, (SW[1] + NW[1]) / 2], r1 = [(SE[0] + NE[0]) / 2, (SE[1] + NE[1]) / 2], hr = 15.4, up = (p, h) => [p[0], h, p[1]], ins = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    withSt({}, () => { roof([up(ins(NE, SE, 0.07), 7.9), up(ins(NW, SW, 0.07), 7.9), up(r0, hr), up(r1, hr)]); roof([up(ins(SW, NW, -0.03), 7.5), up(ins(SE, NE, -0.03), 7.5), up(r1, hr), up(r0, hr)]); }); K.rod(up(r0, hr), up(r1, hr), 0.16); if (!K.FAR) for (let i = 1; i < 12; i++) { const p = K.lerp(up(r0, hr), up(r1, hr), i / 12); withSt({ m: M.LEAD }, () => ring([p[0], p[2]], 0.07, 0.02, hr, hr + 0.8, { seg: 5 })); }
    capPoly([NW, SW, ins(SE, SW, 0.035), ins(NE, NW, 0.035)], 7.55, M.LEAD);
    for (const k of [0.27, 0.75]) { const p = ins(NW, SW, k); chim([p[0] + 1, p[1]], 0.1, 8, 18.4, 0.75, 1.0); }
    // 西北角楼梯小塔
    ring([13.6, -39.4], 0.02, 1.7, -7.4, -4, { seg: 8, flat: 1, ao: 0.8 }); ring([13.6, -39.4], 1.7, 1.7, -4, 11, { seg: 8, flat: 1 }); K.ringCorb([13.6, -39.4], 1.7, 10.8, { d: 0.16, hh: 0.3 }); withSt({ m: M.CARVE }, () => ring([13.6, -39.4], 1.95, 0.02, 11, 14.6, { seg: 8, flat: 1 }));
  }
  {   // Corbins 塔：八角楼梯塔，顶上一圈小拱 + 石尖顶
    const c = [48.35, -18.15]; K.withSt({ top: 12 }, () => { withSt({ m: M.RUB, t: 0.15 }, () => { ring(c, 3.9, 3.9, B, Bt, { seg: 16 }); ring(c, 3.9, 2.9, Bt, -17, { seg: 16 }); }); ring(c, 2.9, 3.1, -17, -16.7, { seg: 16 }); ring(c, 3.1, 2.3, -16.7, -16.55, { seg: 16 }); ring(c, 2.5, 2.42, -16.7, 9.6, { seg: 8, flat: 1 }); });
    for (const [t, y] of [[10, 5], [10, -1], [10, -7], [10, -12], [55, 2], [55, -4.5], [55, -10.5], [-35, 3.5], [-35, -3], [-35, -9]]) slit(K, c, 2.36, t * D2, y, 0.32, 1.35);
    withSt({ m: M.CARVE }, () => { ring(c, 2.38, 2.72, 9.4, 9.75, { seg: 8, flat: 1 }); ring(c, 2.72, 2.3, 9.75, 10, { seg: 8, flat: 1 }); });
    const o = seq(8, (i) => { const t = -((i + 0.5) / 8) * Math.PI * 2 + Math.PI / 8 * 0; return [c[0] + Math.cos(t) * 2.35, c[1] + Math.sin(t) * 2.35]; });
    for (let i = 0; i < 8; i++) { const F = wall(o[i], o[(i + 1) % 8], 9.9, 13.1, { m: M.CARVE, ops: [-0.42, 0.42].map((d) => ({ k: 'lan', u: 0.9 + d, h: 10.3, w: 0.5, H: 2.2, dep: 0.35, glass: false, hood: 0.07 })) }); band(F, 0, F.L, 12.9, 0.26, 0.22); }
    withSt({ m: M.CARVE, foot: -1e4 }, () => { ring(c, 2.5, 0.05, 13.15, 21.6, { seg: 8, flat: 1 }); if (!K.FAR) ring(c, 2.25, 2.5, 13.1, 13.15, { seg: 8, flat: 1, ao: 0.5 }); }); if (!K.FAR) for (let i = 0; i < 8; i++) { const t = -((i + 0.5) / 8) * Math.PI * 2; K.rod([c[0] + Math.cos(t) * 2.5, 13.15, c[1] + Math.sin(t) * 2.5], [c[0], 21.6, c[1]], 0.09, M.CARVE, 5); } K.finial(c, 21.3, 0.42);
  }
  // 西半：回廊。北墙扶壁更密、窗的样子一间一个样；院子是草地，四边斜石板顶
  K.set({ foot: -22, top: 6, t: 0.32 });
  {
    const a = NW, b = [-14.6, -45.4], c = [-20.4, -20.2], d = [11.4, -13.6], F0 = K.frame(a, b), L = F0.L, n = 7, bw = L / n, ops = [];
    for (let i = 0; i < n; i++) {
      const u = bw * (i + 0.5); for (const k of [-1, 0, 1]) ops.push({ k: 'rect', u: u + k * 0.55, h: 1.5, w: 0.26, H: 0.95, dep: 0.5, glass: false });
      if (i === 3 || i === 4) ops.push({ k: 'round', u, h: -4.2, w: 2, sp: 0.2, dep: 0.45 }); else ops.push({ k: 'seg', u, h: -4.1, w: 2.2, H: 1.6, sp: 0.2, dep: 0.45, fill: 'mull' });
      if (i % 3 !== 2) ops.push({ k: 'lan', u, h: -8.6, w: 1.5, H: 2.6, sp: 0.2, dep: 0.45, fill: 'g2' });
      ops.push({ k: 'lan', u, h: -19, w: 2.1, H: 8.6, blind: true, dep: 0.7, sub: [{ k: 'lan', u, h: -16.6, w: 0.75, H: 4.6 }] });
    }
    const F = wall(a, b, B, 5.4, { ops }); for (let i = 1; i <= n; i++) butt(F, Math.min(L - 0.7, bw * i), 1.2, [[B, 3], [-18, 2.3], [-9, 1.9]], 3.4, { k: 1.8 }); band(F, 0, L, 0.7, 0.22, 0.18); band(F, 0, L, 5.1, 0.3, 0.26); K.box2(F, 0, L, 5.4, 6.2, -0.5, 0);
    for (const u of [bw * 2, bw * 5]) { const p = F.at(u, 0, -0.6); chim([p[0], p[2]], 0.12, 2.6, 9.2, 0.5, 0.7); }
    // 西墙：上面三个拱、大窗、门；西北角方塔
    const W = wall(b, c, B, 5, { ops: [...[8.6, 11, 13.4].map((u) => ({ k: 'arc', u, h: 0.6, w: 1.6, H: 2.7, dep: 0.5, sp: 0.15, hood: 0.12 })), { k: 'seg', u: 11, h: -7.6, w: 3.6, H: 3.8, dep: 0.5, sp: 0.35, fill: 'g3', hood: 0.16 }, { k: 'lan', u: 11.6, h: -22, w: 2.6, H: 5, dep: 0.8, sp: 0.4, glass: false, hood: 0.16 }, { k: 'rect', u: 6.4, h: -14, w: 1, H: 1.6, fill: 'cross' }, { k: 'rect', u: 16.6, h: -13, w: 1, H: 1.6, fill: 'cross' }, { k: 'rect', u: 18.4, h: -4, w: 1, H: 1.6, fill: 'cross' }, { k: 'lan', u: 21.4, h: 0.4, w: 1, H: 2.4 }] });
    butt(W, 8, 1.4, [[B, 2.6], [-15, 1.6]], -8.4); butt(W, 14.8, 1.5, [[B, 2.8], [-14, 1.8]], -3); band(W, 0, W.L, -0.4, 0.24, 0.2); band(W, 0, W.L, 4.7, 0.3, 0.26); K.box2(W, 0, W.L, 5, 5.8, -0.5, 0);
    const t = [[-20.8, -42.2], [-14.55, -40.95], [-13.55, -46.15], [-19.8, -47.4]], TW = K.prism(t, B, 7.6, { capM: M.LEAD, w: seq(4, () => ({ ops: [2.4, -3.4, -9.4, -15].map((h) => ({ k: 'rect', u: 3, h, w: 0.75, H: 1.4, fill: 'mull' })) })) }); TW.forEach((G, i) => { band(G, 0, G.L, 7.2, 0.3, 0.28); K.box2(G, 0, G.L, 7.6, 8.5 + (i % 2) * 0.015, -0.4, (i % 2) * 0.015); }); butt(TW[2], 0.6, 1.3, [[B, 2.6], [-12, 1.7]], 2); butt(TW[3], 4.6, 1.3, [[B, 2.6], [-12, 1.7]], 2);
    slab(K, W, flatTop(W, 5), 4.2, 0.5, { cap: false }); slab(K, F, flatTop(F, 5.4), 4.2, 0.5, { cap: false }); for (const [p, q] of [[c, d], [d, [11.85, -38.6]]]) { const G = wall(p, q, p === c ? B : -9, 5, {}); slab(K, G, flatTop(G, 5), 3.6, 0.5); }
    // 院子：草地在 −2.4；四边小柱廊 + 石板斜顶
    const ins = 4.6, C = [c, d, a, b], cen = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4], I4 = C.map((p, i) => { const q = C[(i + 1) % 4], r = C[(i + 3) % 4], u = K.norm([q[0] - p[0], 0, q[1] - p[1]]), v = K.norm([r[0] - p[0], 0, r[1] - p[1]]); return [p[0] + (u[0] + v[0]) * ins, p[1] + (u[2] + v[2]) * ins]; }); void cen;
    capPoly([[11.55, -24.6], [12.75, -24.8], [12.35, -38.7], [11.8, -38.7]], 4.9, M.LEAD); wall([11.4, -25.25], [12.9, -25.25], B, 5, {});   // 回廊和食堂中间：以前是一条直通到地的深缝
    capPoly(I4, -2.4, M.GRASS);
    for (let i = 0; i < 4; i++) {
      const p = C[i], q = C[(i + 1) % 4], r = I4[i], s = I4[(i + 1) % 4]; roof([[r[0], 0.9, r[1]], [s[0], 0.9, s[1]], [q[0], 4.6, q[1]], [p[0], 4.6, p[1]]]);
      const G = K.frame(s, r), m = Math.max(4, Math.round(G.L / 1.1)), w = G.L / m;   // 朝院子的小尖拱柱廊
      withSt({ m: M.CARVE, foot: -2.4 }, () => { K.wall(s, r, K.FAR ? 0.3 : -1.9, 0.9, { m: M.CARVE, ops: K.FAR ? [] : seq(m, (k) => ({ k: 'lan', u: w * (k + 0.5), h: -1.89, w: w * 0.72, H: 2.3, see: true, dep: 0.25 })) }); K.box2(G, 0, G.L, -2.4, -1.9, -0.3, 0.02); });
      { const n = (a, b) => [a[0] + (b[0] - a[0]) * 0.17, a[1] + (b[1] - a[1]) * 0.17], q1 = n(q, s), p1 = n(p, r); withSt({ m: M.WOOD, ao: 0.3 }, () => K.quad([q1[0], -2.4, q1[1]], [p1[0], -2.4, p1[1]], [p1[0], 3.8, p1[1]], [q1[0], 3.8, q1[1]])); } withSt({ ao: 0.4 }, () => capPoly([p, q, s, r], -2.35, M.PAVE));
    }
  }
  // 食堂南边那栋低一点的四坡顶、回廊跟教堂正面之间两栋（山墙朝西）
  K.set({ foot: -2, top: 6, t: 0.4 });
  {
    const c = [[24.8, -15.4], [39, -12.6], [40.4, -18.6], [25.6, -21.4]]; K.prism(c, B, -1.42, { cap: false, w: seq(4, () => ({ ops: [] })) }); K.hipRoof(c, -1.5, [28.4, -18], [37, -16], 2.6);
    const g = (e0, e1, s0, s1, he, hr, ops, o) => { const F = wall([e0, s0], [e0, s1], B, he, { prof: [[0, he], [(s1 - s0) / 2, hr], [s1 - s0, he]], ops }); coping(F, 0, s1 - s0, he, hr + 0.1); wall([e1, s0], [e0, s0], B, he, { ops: seq(2, (i) => ({ k: 'arc', u: 2.5 + i * 3.6, h: he - 5, w: 0.9, H: 2, dep: 0.4 })) }); if (o !== 1) wall([e0, s1], [e1, s1], B, he); wall([e1, s1], [e1, s0], B, he, { prof: [[0, he], [(s1 - s0) / 2, hr], [s1 - s0, he]] }); K.gableRoof([e0, (s0 + s1) / 2], [e1, (s0 + s1) / 2], (s1 - s0) / 2, he, hr, { end: 0 }); return F; };
    const F = g(-28, -14, -18.8, -10.6, 5.2, 10, [{ k: 'arc', u: 4.1, h: 5.4, w: 1.2, H: 2.4, sp: 0.2, dep: 0.4 }, { k: 'rect', u: 2, h: 0, w: 1.3, H: 2.4, glass: false, wood: 1 }, { k: 'arc', u: 5.6, h: 1.2, w: 1.1, H: 2.2 }]);
    const G = g(-28.4, -20.6, -26, -18.8, 1.6, 5.6, [{ k: 'rect', u: 3.6, h: 0.2, w: 1, H: 1.6, fill: 'cross' }, { k: 'rect', u: 3.6, h: -5, w: 1, H: 1.6, fill: 'cross' }], 1); butt(G, 0.6, 1.3, [[B, 2.6], [-14, 1.7]], -2); void F; chim([-17, -14.7], 0, 7, 12.4); chim([-23, -22.4], 0, 3, 7.6);
    capPoly([[-29, -7], [36.5, -2.5], [47.4, -9], [48.9, -14.6], [48.2, -17], [47.2, -20.6], [12, -26], [11, -14.4], [-20, -21], [-29, -21]], -7.6, M.PAVE);
  }
}

// ---------- 东面：门楼两座圆塔、守卫大厅（四坡顶大屋）、Perrine 塔、总管楼 ----------
export function east(K) {
  const { wall, band, corb, butt, ring, withSt, hipRoof, crenel, chim, capPoly, balu } = K, B = -57;
  K.set({ m: M.ASH, foot: -24, top: -3, t: 0.35 });
  {   // 守卫大厅：东、南两面高窗
    const a = [30.4, 7.2], b = [50, 14.9], c = [54.4, 4.2], d = [35.2, -3.4], S = wall(a, b, B, -3.38, { ops: seq(5, (i) => ({ k: 'lan', u: 3.4 + i * 3.7, h: -13.5, w: 1.1, H: 6.6, sp: 0.35, dep: 0.5, hood: 0.13 })) }), E = wall(b, c, B, -3.38, { ops: [{ k: 'lan', u: 3.6, h: -14, w: 1.4, H: 7.4, sp: 0.35, dep: 0.5, fill: 'g2', hood: 0.14 }, { k: 'lan', u: 7.9, h: -14, w: 1.4, H: 7.4, sp: 0.35, dep: 0.5, fill: 'g2', hood: 0.14 }, { k: 'rect', u: 5.8, h: -21, w: 0.9, H: 1.4 }] });
    wall(c, d, B, -3.38, { ops: seq(3, (i) => ({ k: 'lan', u: 8 + i * 4, h: -11.5, w: 1.1, H: 5 })) }); wall(d, a, B, -3.38);
    for (const u of [0.6, 5.3, 9, 12.7, 16.4, 20.4]) butt(S, u, 1.0, [[B, 2.2], [-17, 1.5]], -5.4); for (const u of [0.6, 5.8, 10.9]) butt(E, u, 1.1, [[B, 2.6], [-17, 1.8]], -5); corb(S, 0, S.L, -3.9, { sp: 0.75, d: 0.28 }); corb(E, 0, E.L, -3.9, { sp: 0.75, d: 0.28 }); band(S, 0, S.L, -14.6, 0.24, 0.2); band(E, 0, E.L, -14.9, 0.24, 0.2);
    hipRoof([a, b, c, d], -3.55, [36.4, 3.6], [48.4, 8.3], 3.4); chim([40.4, 1.2], 0.37, -2.4, 4.8); chim([44, 9.6], 0.37, -2.4, 4.8);
  }
  {   // 门楼：两座圆塔中间一道深拱门，顶上城齿；塔身下半截深浅石一圈圈相间
    const p = [[56.4, -7], [51.6, -9.2]], top = -3.4;
    for (const c of p) {
      withSt({ top: top + 2 }, () => { ring(c, 2.1, 2.1, -15.5, top, { seg: 24 }); withSt({ m: M.CARVE }, () => { ring(c, 2.25, 2.25, -12.2, -11.9, { seg: 24 }); ring(c, 2.25, 2.12, -11.9, -11.7, { seg: 24 }); ring(c, 1.6, 2.35, -17, -15.5, { seg: 24, ao: 0.75 }); ring(c, 2.35, 2.12, -15.5, -15.3, { seg: 24 }); }); K.obox(c, Math.atan2(-2.2, -4.8) + Math.PI / 2, 1.7, 1.7, B, -16.6); });
      withSt({ m: M.CARVE }, () => { ring(c, 2.3, 2.3, top - 0.3, top, { seg: 24 }); }); K.disc(c, 2.1, top + 0.02, { m: M.PAVE });
      ring(c, 2.2, 2.2, top, top + 0.8, { seg: 24 }); ring(c, 1.75, 1.75, top, top + 0.8, { seg: 24, inn: 1, ao: 0.7 }); ring(c, 2.2, 1.75, top + 0.8, top + 0.8, { seg: 24 });   // 里侧以前面朝外，从塔顶往下看是穿的
      for (let i = 0; i < 7; i++) { const t0 = (i / 7) * Math.PI * 2, t1 = t0 + 0.58; ring(c, 2.2, 2.2, top + 0.8, top + 2, { a0: t0, a1: t1, seg: 4 }); const q = (t, r, h) => [c[0] + Math.cos(t) * r, h, c[1] + Math.sin(t) * r]; ring(c, 2.2, 1.75, top + 2, top + 2, { a0: t0, a1: t1, seg: 4 }); ring(c, 1.75, 1.75, top + 0.8, top + 2, { a0: t0, a1: t1, seg: 4, inn: 1, ao: 0.8 }); for (const t of [t0, t1]) K.faceO([q(t, 2.2, top + 0.8), q(t, 1.75, top + 0.8), q(t, 1.75, top + 2), q(t, 2.2, top + 2)], q((t0 + t1) / 2, 2, top + 1)); }
      for (const [t, y] of [[-100, -7], [-60, -9.6], [-110, -14.2], [-20, -8], [-150, -9]]) slit(K, c, 2.1, t * D2, y, 0.26, 1.5);
    }
    const F = wall([55.4, -8.6], [52.6, -9.9], B, top + 0.2, { ops: [{ k: 'arc', u: 1.55, h: -24, w: 2.3, H: 4.2, glass: false, dep: 1.6, sp: 0.2 }, { k: 'rect', u: 1.55, h: -12.5, w: 0.9, H: 1.6, fill: 'cross' }, { k: 'rect', u: 1.55, h: -7.6, w: 0.7, H: 1.1, fill: 'mull' }] }); slab(K, F, flatTop(F, top + 0.2), -6.05, 0.62, { cap: false }); corb(F, 0, F.L, top - 0.6, { sp: 0.7, d: 0.7, hh: 0.9, w: 0.32 }); crenel(F, 0, F.L, top + 0.2, { mw: 1, gap: 0.7, hh: 0.9, low: 0.5 });
    const E0 = K.frame([54.4, 4.2], [57.8, -5.4]); slab(K, E0, flatTop(E0, top), -6.05, 0.62, { cap: false }); const E = wall([54.4, 4.2], [57.8, -5.4], B, top, { ops: [{ k: 'rect', u: 4, h: -9, w: 0.9, H: 1.5, fill: 'cross' }, { k: 'rect', u: 6.6, h: -14, w: 0.5, H: 1.3 }] }); crenel(E, 0, E.L, top, { mw: 1.5, gap: 0.9, hh: 0.9, low: 0.6 }); corb(E, 0, E.L, top - 0.1, { sp: 0.7, d: 0.4, hh: 0.5 });
    const W = wall([50.2, -10], [48.4, -17], B, top - 1, {}); slab(K, W, flatTop(W, top - 1), -7.8, 0.62, { cap: false }); crenel(W, 0, W.L, top - 1, { mw: 1.5, gap: 0.9, hh: 0.9, low: 0.6 }); wall([51, -10.6], [47, -15.4], B, -6, {}); capPoly([[36, -3.4], [54.4, 4.2], [57.4, -5.4], [51, -9.6], [47.6, -15], [36, -12]], -6, M.PAVE);
    chim([53.4, -3.6], 0.3, -6, 1.6, 0.55, 0.55);
  }
  {   // Perrine 塔 + 总管楼（屋檐上一条连拱石栏杆）
    const t = [[40.6, 16.6], [45.4, 19.6], [48.2, 15.2], [43.6, 12.6]], T = K.prism(t, B, -1.4, { capM: M.LEAD, w: seq(4, () => ({ ops: [-6, -11.5, -17].map((h) => ({ k: 'rect', u: 2.8, h, w: 0.7, H: 1.4, fill: 'mull' })) })) }); T.forEach((F, i) => { corb(F, 0, F.L, -1.7, { sp: 0.65, d: 0.4, hh: 0.55 }); crenel(F, 0, F.L, -1.4 + (i % 2) * 0.015, { mw: 1.3, gap: 0.8, hh: 0.8, low: 0.5 }); });
    const c = [44.4, 16]; ring(c, 2.15, 2.15, -1.45, -0.5, { seg: K.FAR ? 8 : 4, a0: 0.55, a1: 0.55 + Math.PI * 2, flat: 1 }); K.coneRoof(c, 2.6, -0.6, 4.8, { seg: 4, a0: 0.55, a1: 0.55 + Math.PI * 2, flat: 1, ri: 2.2 }); withSt({ m: M.LEAD }, () => ring(c, 0.1, 0.02, 4.1, 5.6, { seg: 5 }));
    for (const [e, s, r] of [[40.6, 16.8, 1.32], [41.6, 12.2, 1.15]]) { ring([e, s], r, r, B, -0.27, { seg: 12 }); K.coneRoof([e, s], r + 0.36, -0.3, 3.2, { seg: 12, ri: 1.0 }); }
    K.set({ foot: -25, top: -4 });
    const a = [28.4, 27.6], b = [41.4, 17.6], d = [36.6, 11.4], e = [24.6, 19.6], F = wall(a, b, B, -4.6, { ops: [...seq(4, (i) => ({ k: 'rect', u: 2.6 + i * 3.8, h: -8.4, w: 0.95, H: 1.7, fill: 'cross', sill: 1 })), ...seq(4, (i) => ({ k: 'rect', u: 2.6 + i * 3.8, h: -13.4, w: 0.8, H: 1.5, fill: 'mull' })), ...seq(2, (i) => ({ k: 'lan', u: 4.5 + i * 7, h: -21, w: 0.8, H: 2.4 }))] }); butt(F, 0.7, 1.1, [[B, 2], [-17, 1.3]], -6.5); butt(F, 8, 1.1, [[B, 2.2], [-17, 1.5]], -6.5); butt(F, F.L - 0.7, 1.1, [[B, 2], [-17, 1.3]], -6.5);
    wall(b, d, B, -4.6); wall(d, e, B, -4.6, { ops: seq(3, (i) => ({ k: 'rect', u: 3 + i * 4, h: -8, w: 0.9, H: 1.6, fill: 'cross' })) }); wall(e, a, B, -4.6); corb(F, 0, F.L, -4.9, { sp: 0.7, d: 0.34 }); balu(F, 0, F.L, -4.56, 1.0, { out: 0.2, pat: 2 });
    capPoly([a, b, d, e], -4.62, M.LEAD); hipRoof([a, b, d, e], -4.5, [28.6, 22], [37.6, 15.2], -0.6, { ov: -0.3 }); chim([33, 19], -0.65, -3, 1.4);
  }
}
export const PARTS = [church, spire, choir, south, west, merveille, east];
