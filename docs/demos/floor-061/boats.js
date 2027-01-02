// 第 61 层：湖上的船（2026-12-23）
//   以前：三艘网上的古船 / 小船模组，整艘一个棕色。第 41 层的船好看在：船身有色带、舷板看得出一条条、船里有肋骨和桨、三角帆有条纹和小旗。
//   现在：全部自己搭（没有搬第 41 层的代码），每一条船板都是真的叠上去的，赛尔姆堡自己的配色（漆色每艘不同 + 米白 + 金线、帆上绣城徽）。
//     sail ＝单桅帆船（7.4 m：主帆 + 两张前帆、斜桅、绳梯、帆箍、缩帆绳、甲板舱口、小锚）
//     ferry＝渡船（12.4 m：条纹遮阳篷、软垫长椅、绳栏杆、四盏灯；做好以后缩成 1/1.7，因为地图里渡船的倍率是 1.7）
//     skiffA＝划桨小船（软垫、野餐篮、水桶、桨）、skiffB＝带收起来的小帆的划桨船
//     plume＝广场旁边停的阿拉伯式木船（9.7 m：船尾高甲板、一片收起来像羽毛的高帆；2026-12-28 照原著设定集线稿加的）
//   每种四级：0 近看（6~12 千面）、1 中（约 2 千面）、2 远（约 500 面）、3 很远（一百多面）
//   座标：船头朝 +z、y 朝上、水面＝0；一共一次绘制（BatchedMesh），漆色＝每艘自己的颜色（料的编号 paintI / clothI）
import * as THREE from 'three';
import { solidKit, MC, tint, shade, mixC, V, catenary, arcPts, matCodes, fadeGLSL } from './props.js';

const { sin, cos, pow, abs, min, max, PI } = Math, { add, sub, unit, cross } = V;
const lerp = (a, b, t) => a + (b - a) * t, sat = (x) => min(1, max(0, x)), ease = (x) => { x = sat(x); return x * x * (3 - 2 * x); };

const C = {
  paint: tint('#FFFFFF', MC.paintI), cream: tint('#F1E9D8', MC.paint), gold: tint('#E0AC4A', MC.gold), goldP: tint('#D8A23C', MC.paint),
  oak: tint('#C08A54', MC.wood), oak2: tint('#AD7743', MC.wood), oak3: tint('#CF9E68', MC.wood), dark: tint('#7A5033', MC.wood), deck: tint('#DDBB88', MC.wood), deck2: tint('#D0AB76', MC.wood), black: tint('#2A211B', MC.plain),
  mast: tint('#D3A066', MC.wood), rope: tint('#D9C096', MC.rope), ropeD: tint('#8A6F4C', MC.rope), iron: tint('#33405A', MC.iron), leather: tint('#7B452A', MC.paint),
  canvas: tint('#F7F1E3', MC.cloth), canvasI: tint('#FFFFFF', MC.clothI), goldC: tint('#DCA437', MC.cloth), wicker: tint('#C99A5C', MC.wicker), glass: tint('#FFD389', MC.glass), white: tint('#FBF7EE', MC.cloth),
};

// 船壳：t＝船尾 0 → 船头 1，q＝龙骨 0 → 船舷 1；都算右舷（x > 0），左舷照镜子
function hullOf(o) {
  const { L, B, tr, sm, sb, ss, D, ov, ra } = o;
  const b = (t) => (t < 0.42 ? B * (tr + (1 - tr) * sin((t / 0.42) * PI / 2)) : B * pow(max(0, 1 - pow((t - 0.42) / 0.58, 2.35)), 0.82)) + 0.012;
  const s = (t) => sm + (t > 0.4 ? (sb - sm) * pow((t - 0.4) / 0.6, 2.1) : (ss - sm) * pow((0.4 - t) / 0.4, 1.8));
  const kl = (t) => -D + (D + 0.12) * pow(ease((t - 0.7) / 0.32), 1.7) + D * 0.45 * pow(max(0, 1 - t / 0.25), 2);
  const P = (t, q) => { const th = (q * PI) / 2, e = 0.6 + 0.85 * ease((t - 0.45) / 0.55), y0 = kl(t); return [b(t) * pow(max(0, sin(th)), e), y0 + (s(t) - y0) * (1 - pow(max(0, cos(th)), 1.25)), -L / 2 + t * L + ov * pow(t, 5) * pow(q, 1.4) - ra * pow(1 - t, 6) * q]; };
  const N = (t, q) => { const h = 0.004, t0 = min(0.985, max(0.0, t)), q0 = min(0.985, max(0.03, q)), a = sub(P(t0 + h, q0), P(t0 - h < 0 ? 0 : t0 - h, q0)), c = sub(P(t0, q0 + h), P(t0, q0 - h)); let n = unit(cross(c, a)); if (n[0] < 0) n = [-n[0], -n[1], -n[2]]; return n; };
  const qAt = (t, y) => { let a = 0, c = 1; for (let i = 0; i < 22; i++) { const m = (a + c) / 2; if (P(t, m)[1] < y) a = m; else c = m; } return (a + c) / 2; };
  const half = (t, y) => P(t, qAt(t, y))[0];
  const off = (t, q, d, sd = 1) => { const p = add(P(t, q), N(t, q), d); return [p[0] * sd, p[1], p[2]]; };
  const tz = (z) => (z + L / 2) / L;
  return { ...o, b, s, kl, P, N, qAt, half, off, tz, zt: (t) => -L / 2 + t * L };
}

// ---------- 船身（四种船共用）----------
function hull(k, H, lod, opt = {}) {
  const nu = [26, 14, 8, 5][lod], tu = (i) => i / nu, SD = [1, -1], low = C.paint, gain = (t) => 1 - ease((t - 0.86) / 0.14);
  if (lod === 0) {   // 九条船板，一条压一条（下缘往外翘 1.6 cm，底下是真的影子缝）
    const n = 9, q0 = (i) => pow(i / n, 0.92), kind = (i) => (i < 4 ? shade(low, 0.42) : i < 6 ? low : i < 8 ? C.cream : low);
    for (const sd of SD) for (let i = 0; i < n; i++) {
      const c = kind(i), a = q0(i), e = q0(i + 1), dl = 0.017, cs = [shade(c, 0.97), c, shade(c, 0.74)], qs = [a, lerp(a, e, 0.82), e];
      k.surf((u, j) => cs[j], nu, 2, (u, j) => H.off(tu(u), qs[j], dl * (1 - (qs[j] - a) / (e - a)) * gain(tu(u)), sd), (p, u, j) => { const m = H.N(tu(u), qs[j]); return [m[0] * sd, m[1], m[2]]; });
      if (i > 2) k.surf(shade(c, 0.5), nu, 1, (u, j) => H.off(tu(u), a, dl * (1 - j) * gain(tu(u)), sd), () => [0, -1, 0]);
    }
    for (const sd of SD) { for (const [i, r] of [[6, 0.011], [8, 0.014]]) k.tube(C.gold, arcPts(nu, (t) => H.off(t * 0.992, q0(i), 0.018, sd)), r, 4, { caps: false }); }
  } else {
    const B = lod === 1 ? [[0.3, 0.62, shade(low, 0.8)], [0.62, 0.68, low], [0.68, 0.695, C.goldP], [0.695, 0.885, C.cream], [0.885, 0.9, C.goldP], [0.9, 1, low]] : lod === 2 ? [[0.4, 0.68, low], [0.68, 0.885, C.cream], [0.885, 1, low]] : [[0.45, 0.68, low], [0.68, 1, C.cream]];
    for (const sd of SD) for (const [a, e, c] of B) k.surf(c, nu, 1, (u, j) => H.off(tu(u), j ? e : a, 0.012, sd), (p, u) => { const m = H.N(tu(u), (a + e) / 2); return [m[0] * sd, m[1], m[2]]; });
  }
  const inn = lod === 0 ? 5 : 1;   // 里面的船板
  for (const sd of SD) for (let i = 0; i < inn; i++) { const a = lerp(0.5, 0.99, i / inn), e = lerp(0.5, 0.99, (i + 1) / inn), c = i % 2 ? C.oak : C.oak2; k.surf((u, j) => shade(c, lod ? (j ? 1 : 0.55) : (0.55 + 0.45 * ((i + j) / inn)) * (j ? 1 : 0.86)), nu, 1, (u, j) => H.off(min(lod < 2 ? 0.985 : 0.84, tu(u)), j ? e : a, -0.03, sd), (p, u) => { const m = H.N(tu(u), (a + e) / 2); return [-m[0] * sd, -m[1], -m[2]]; }); }
  // 船舷的压条：圆角，两头接到船头柱和尾板
  const pro = lod === 0 ? [[-0.05, -0.012], [-0.052, 0.016], [-0.036, 0.03], [0.03, 0.03], [0.05, 0.018], [0.054, -0.006], [0.044, -0.032], [0.016, -0.034]] : lod === 1 ? [[-0.05, 0.02], [0.045, 0.028], [0.05, -0.03]] : [[-0.055, 0.02], [0.06, 0.02]];
  for (const sd of SD) k.surf(C.oak3, nu, pro.length - 1, (u, j) => { const t = tu(u) * 0.995, p = H.P(t, 1), m = H.N(t, 0.96), l = Math.hypot(m[0], m[2]) || 1; return [(p[0] + (m[0] / l) * pro[j][0]) * sd, p[1] + pro[j][1], p[2] + (m[2] / l) * pro[j][0]]; }, (p, u) => { const t = tu(u) * 0.995, c = H.P(t, 1); return [p[0] - c[0] * sd, p[1] - c[1] + 0.004, p[2] - c[2]]; });
  // 尾板：几块横板 + 拱起来的上缘
  const rows = [0.12, 0.42, 0.62, 0.78, 0.9, 1], ar = 0.09 * (H.b(0) / 0.6), zi = 0.045, tp = (q) => H.P(0, q);
  if (lod < 2) {
    rows.slice(0, -1).forEach((a, i) => { const p = tp(a), e = tp(rows[i + 1]), c = i < 1 ? shade(low, 0.42) : i === 2 || i === 3 ? C.cream : low; k.poly(shade(c, i % 2 ? 1 : 0.95), [[-p[0], p[1], p[2]], [p[0], p[1], p[2]], [e[0], e[1], e[2]], [-e[0], e[1], e[2]]], [0, -0.1, -1]); if (i > 0) k.poly(i % 2 ? C.oak2 : C.oak, [[-p[0], p[1], p[2] + zi], [p[0], p[1], p[2] + zi], [e[0], e[1], e[2] + zi], [-e[0], e[1], e[2] + zi]], [0, 0.1, 1]); });
    const e = tp(1), m = lod ? 5 : 10, top = (f) => [e[0] * (f * 2 - 1), e[1] + ar * (1 - pow(f * 2 - 1, 2)), e[2]];
    for (const [dz, c, n] of [[0, low, -1], [zi, C.oak, 1]]) k.surf(c, m, 1, (u, j) => { const q = top(u / m); return [q[0], j ? q[1] : e[1], q[2] + dz]; }, () => [0, 0, n]);
    k.sweep(C.oak3, arcPts(m, (f) => { const q = top(f); return [q[0] * 1.03, q[1] + 0.012, q[2] + zi / 2]; }), [0, 0, 1], 0.09, 0.035);
    if (lod === 0) {   // 金边 + 名牌
      k.tube(C.gold, [...arcPts(8, (f) => { const p = tp(lerp(1, 0.42, f)); return [-p[0] * 0.95, p[1], p[2] - 0.008]; }), ...arcPts(8, (f) => { const p = tp(lerp(0.42, 1, f)); return [p[0] * 0.95, p[1], p[2] - 0.008]; })], 0.011, 4);
      const y = (tp(0.62)[1] + tp(0.9)[1]) / 2, z = tp(0.78)[2] - 0.014, w = H.b(0) * 0.95; k.rbox(low, 0, y, z, w, 0.13, 0.02, { b: 0.006 }); k.tube(C.gold, arcPts(24, (f) => { const a = f * PI * 2, n = 4, c = cos(a), s = sin(a); return [Math.sign(c) * pow(abs(c), 2 / n) * w * 0.49, y + Math.sign(s) * pow(abs(s), 2 / n) * 0.058, z - 0.012]; }), 0.006, 4, { caps: false });
      for (const x of [-0.3, 0, 0.3]) star(k, [x * w, y, z - 0.014], x ? 0.026 : 0.04);
    }
  } else { const a = tp(0.45), e = tp(1); k.poly(low, [[-a[0], a[1], a[2]], [a[0], a[1], a[2]], [e[0], e[1] + 0.03, e[2]], [-e[0], e[1] + 0.03, e[2]]], [0, 0, -1]); k.poly(C.oak2, [[-a[0], a[1], a[2] + 0.04], [a[0], a[1], a[2] + 0.04], [e[0], e[1] + 0.03, e[2] + 0.04], [-e[0], e[1] + 0.03, e[2] + 0.04]], [0, 0, 1]); }
  // 龙骨、船头柱
  if (lod < 2) {
    const st = arcPts(lod ? 4 : 9, (f) => { const p = H.P(1, lerp(1, 0.05, f)); return [0, p[1] + (1 - f) * (1 - f) * 0.1, p[2] + 0.012]; }), ke = arcPts(lod ? 5 : 18, (f) => { const t = lerp(0.985, 0.0, f); return [0, H.kl(t) - 0.028, H.P(t, 0)[2]]; });
    k.sweep(C.oak2, [...st, ...ke], [1, 0, 0], (f) => (f < 0.4 ? 0.09 : 0.07), 0.12);
  }
}
const star = (k, c, r) => { for (let i = 0; i < 8; i++) { const a = (i * PI) / 4, f = i % 2 ? 0.55 : 1, w = 0.16; k.poly(C.gold, [add(c, [cos(a + PI / 2) * r * w, sin(a + PI / 2) * r * w, 0]), add(c, [cos(a) * r * f, sin(a) * r * f, 0]), add(c, [-cos(a + PI / 2) * r * w, -sin(a + PI / 2) * r * w, 0])], [0, 0, -1]); } };

// 舱底：一条条木板 + 底下一层暗的（板缝里看到的是黑的，不是湖水）
function floor(k, H, lod, y = 0.21, t0 = 0.04, t1 = 0.9) {
  const nu = [16, 8, 5, 3][lod], T = (i) => lerp(t0, t1, i / nu);
  k.surf(shade(C.dark, 0.62), nu, 1, (u, j) => [(j ? 1 : -1) * (H.half(T(u), y) - 0.005), y - (lod < 2 ? 0.022 : 0), H.zt(T(u))], () => [0, 1, 0]);
  if (lod > 1) return;
  const w = lod ? 0.24 : 0.125, n = Math.floor((H.b(0.42) - 0.1) / w);
  for (let j = -n; j <= n; j++) {
    const x = j * w, need = abs(x) + w * 0.42; let a = t0, b = t1; while (a < b && H.half(a, y) < need) a += 0.012; while (b > a && H.half(b, y) < need) b -= 0.012;
    if (b - a < 0.08) continue; const c = [C.oak, C.oak3, C.oak2][(j + 30) % 3];
    k.rbox(shade(c, 0.86), x, y - 0.012, H.zt((a + b) / 2), w - 0.012, 0.024, (b - a) * H.L, { b: lod ? 0 : 0.003 });
  }
}
function ribs(k, H, ts) { for (const t of ts) for (const sd of [-1, 1]) k.sweep(C.dark, arcPts(5, (f) => H.off(t, lerp(0.52, 0.965, f), -0.05, sd)), [0, 0, 1], 0.036, 0.036, { caps: false }); }
function stringer(k, H, q, t0, t1, n) { for (const sd of [-1, 1]) k.sweep(C.oak2, arcPts(n, (f) => H.off(lerp(t0, t1, f), q, -0.075, sd)), [0, 1, 0], 0.06, 0.022, { caps: false }); }
// 横座板：两块板 + 两头的弯木撑
function thwart(k, H, t, lod, { y = H.s(t) - 0.17, w = 0.27 } = {}) {
  const hw = H.half(t, y) - 0.035, z = H.zt(t);
  if (lod === 0) {
    for (const s of [-1, 1]) k.rbox(s > 0 ? C.oak3 : C.oak, 0, y, z + (s * w) / 4, hw * 2, 0.032, w / 2 - 0.006, { b: 0.007 });
    for (const sd of [-1, 1]) for (const dz of [-0.07, 0.07]) { k.sweep(C.dark, [[sd * (hw - 0.2), y + 0.026, z + dz], [sd * (hw - 0.08), y + 0.032, z + dz], [sd * (hw - 0.015), y + 0.08, z + dz], [sd * (H.b(t) - 0.06), H.s(t) - 0.02, z + dz]], [0, 0, 1], 0.03, 0.035); k.disc(C.gold, [sd * (hw - 0.15), y + 0.046, z + dz], 0.008, [0, 1, 0], 6); }
  } else k.rbox(C.oak, 0, y, z, hw * 2, 0.035, w, { b: 0 });
  return y + 0.016;
}
// ---------- 零件 ----------
function lantern(k, x, y, z, s = 1, lod = 0) {
  const g = lod ? 6 : 12; k.turn(C.iron, [[0.0, 0], [0.075, 0], [0.078, 0.02], [0.055, 0.035], [0.055, 0.045]], g, x, y, z, s);
  k.turn(C.glass, [[0.046, 0.045], [0.056, 0.09], [0.056, 0.15], [0.046, 0.19]], g, x, y, z, s); k.turn(C.iron, [[0.085, 0.188], [0.088, 0.196], [0.05, 0.235], [0.026, 0.262], [0.024, 0.28], [0, 0.285]], g, x, y, z, s);
  if (!lod) { for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; k.rod(C.gold, [x + cos(a) * 0.064 * s, y + 0.04 * s, z + sin(a) * 0.064 * s], [x + cos(a) * 0.064 * s, y + 0.195 * s, z + sin(a) * 0.064 * s], 0.0055 * s, 0.0055 * s, 4); } k.ring(C.gold, [x, y + 0.3 * s, z], 0.024 * s, 0.005 * s, [1, 0, 0], 10, 4); k.ring(C.gold, [x, y + 0.19 * s, z], 0.086 * s, 0.006 * s, [0, 1, 0], g, 4); }
}
function cleat(k, x, y, z, ry = 0, s = 1) { const c = cos(ry), n = sin(ry), W = (a, h) => [x + a * n * s, y + h * s, z + a * c * s]; k.rbox(C.gold, x, y + 0.008 * s, z, 0.04 * s, 0.016 * s, 0.12 * s, { b: 0.004, ry }); for (const a of [-0.03, 0.03]) k.rod(C.gold, W(a, 0.01), W(a, 0.045), 0.009 * s, 0.009 * s, 5); k.tube(C.gold, [W(-0.09, 0.056), W(-0.045, 0.046), W(0.045, 0.046), W(0.09, 0.056)], (t) => (0.006 + 0.007 * sin(t * PI)) * s, 5); }
function coil(k, x, y, z, R = 0.19, r = 0.016, turns = 3) { const n = 15, pts = []; for (let i = 0; i <= turns * n; i++) { const f = i / n, a = f * PI * 2; pts.push([x + cos(a) * (R - f * r * 1.7), y + r + (f > turns - 1.05 ? r * 1.5 : 0) + 0.004 * sin(a * 3), z + sin(a) * (R - f * r * 1.7)]); } pts.push([x + R * 0.2, y + r * 1.2, z + R * 1.5]); k.tube(C.rope, pts, r, 5); }
function bucket(k, x, y, z, s = 1) {
  const cs = [C.oak, C.oak3, C.oak2]; k.turn((r, h, a) => cs[Math.floor((a / (PI * 2)) * 11.99) % 3], [[0.1, 0], [0.1, 0], [0.13, 0.24], [0.118, 0.24], [0.092, 0.03], [0, 0.03]], 12, x, y, z, s);
  for (const [h, r] of [[0.05, 0.108], [0.2, 0.127]]) k.ring(C.iron, [x, y + h * s, z], r * s, 0.007 * s, [0, 1, 0], 14, 4); k.tube(C.rope, arcPts(8, (f) => [x + (f * 2 - 1) * 0.125 * s, y + (0.23 + 0.1 * sin(f * PI)) * s, z + 0.05 * sin(f * PI) * s]), 0.008 * s, 4);
}
function fender(k, H, t, sd, lod) {
  const p = H.P(t, 0.86), x = (p[0] + 0.085) * sd, y = p[1] - 0.1, z = p[2], g = lod ? 6 : 10;
  k.turn((r, h) => (abs(h) <= 0.0451 ? C.paint : tint('#E9DDC4', MC.rope)), [[0, -0.19], [0.045, -0.18], [0.07, -0.13], [0.074, -0.05], [0.074, -0.045], [0.074, 0.045], [0.074, 0.05], [0.07, 0.13], [0.045, 0.18], [0, 0.19]], g, x, y, z);
  const r = H.P(t, 1); if (!lod) k.ring(C.gold, [x, y + 0.2, z], 0.018, 0.006, [0, 0, 1], 8, 4); k.tube(C.rope, [[x, y + 0.2, z], [(r[0] + 0.062) * sd, r[1] - 0.02, z], [(r[0] + 0.02) * sd, r[1] + 0.04, z], [(r[0] - 0.06) * sd, r[1] + 0.03, z]], 0.0095, lod ? 3 : 5);
}
function oar(k, a, b, lod) {   // a＝握把那头、b＝桨叶尖
  const d = unit(sub(b, a)), L = V.len(sub(b, a)), side = unit(cross([0, 1, 0], d)), up = cross(d, side), at = (f, s = 0, u = 0) => add(add(add(a, d, f * L), side, s), up, u);
  k.tube(C.oak3, [at(0.05), at(0.35), at(0.74)], (t) => 0.024 - 0.006 * t, lod ? 4 : 8); k.tube(C.leather, [at(0.0), at(0.055)], 0.019, lod ? 4 : 8);
  if (!lod) { k.tube(C.ropeD, [at(0.27), at(0.36)], 0.028, 8); k.ring(C.gold, at(0.735), 0.021, 0.005, d, 10, 4); }
  const nb = lod ? 3 : 8, W = (f) => 0.018 + 0.062 * pow(sin(min(1, f * 1.25) * PI / 2), 1.4) * (f > 0.93 ? 0.86 : 1);
  for (const [f0, f1, c] of [[0, 0.6, C.oak3], [0.6, 0.68, C.cream], [0.68, 1, C.paint]]) k.surf(c, max(1, Math.round(nb * (f1 - f0))), 2, (i, j) => { const f = lerp(f0, f1, i / max(1, Math.round(nb * (f1 - f0)))); return at(0.73 + 0.27 * f, (j - 1) * W(f), 0.012 * (1 - abs(j - 1)) - 0.03 * f * f); }, () => up);
}
function oarlock(k, H, t, sd) { const r = H.P(t, 1), x = r[0] * sd, y = r[1] + 0.03, z = r[2]; k.rbox(C.gold, x, y + 0.006, z, 0.07, 0.014, 0.17, { b: 0.003 }); k.rod(C.gold, [x, y, z], [x, y + 0.05, z], 0.012, 0.012, 6); k.tube(C.gold, arcPts(9, (f) => { const a = lerp(-0.25, PI + 0.25, f); return [x, y + 0.112 - sin(a) * 0.058, z + cos(a) * 0.056]; }), 0.0105, 5); }
function cushion(k, x, y, z, sx, sz, lod, ry = 0) {
  k.rbox(C.canvasI, x, y + 0.035, z, sx, 0.07, sz, { b: lod ? 0 : 0.022, ry }); if (lod) return;
  const c = cos(ry), n = sin(ry); for (const h of [0.014, 0.057]) k.tube(C.goldC, arcPts(16, (f) => { const a = f * PI * 2, q = 6, cx = Math.sign(cos(a)) * pow(abs(cos(a)), 2 / q) * sx * 0.5, cz = Math.sign(sin(a)) * pow(abs(sin(a)), 2 / q) * sz * 0.5; return [x + cx * c + cz * n, y + h, z - cx * n + cz * c]; }), 0.007, 4, { caps: false });
}
function basket(k, x, y, z, ry) {
  const c = cos(ry), n = sin(ry), W = (a, h, b) => [x + a * c + b * n, y + h, z - a * n + b * c], el = (a, r) => { const q = 3; return [Math.sign(cos(a)) * pow(abs(cos(a)), 2 / q) * 0.21 * r, Math.sign(sin(a)) * pow(abs(sin(a)), 2 / q) * 0.14 * r]; };
  k.surf(C.wicker, 20, 3, (i, j) => { const e = el((i / 20) * PI * 2, 0.86 + 0.05 * j); return W(e[0], j * 0.062, e[1]); }, (p) => [p[0] - x, 0, p[2] - z], { swap: false });
  k.tube(tint('#A97B45', MC.rope), arcPts(20, (f) => { const e = el(f * PI * 2, 1.02); return W(e[0], 0.19, e[1]); }), 0.014, 5, { caps: false });
  k.surf(C.white, 8, 6, (i, j) => { const e = [(i / 8 - 0.5) * 0.36, (j / 6 - 0.5) * 0.23]; return W(e[0], 0.2 + 0.035 * sin(i * 1.7 + j) * cos(j * 1.3) + 0.03 * (1 - pow(e[0] / 0.2, 2)), e[1]); }, () => [0, 1, 0]);
  k.tube(C.goldC, arcPts(8, (f) => W((f - 0.5) * 0.36, 0.222 + 0.03 * sin(f * 9), 0.05)), 0.006, 3); k.tube(tint('#A97B45', MC.rope), arcPts(12, (f) => W(cos(f * PI) * 0.2, 0.19 + sin(f * PI) * 0.2, 0)), 0.013, 5);
}
function volute(k, H, s = 1) { const p = H.P(1, 1), n = 26; k.tube(C.gold, arcPts(n, (f) => { const a = -PI / 2 + f * PI * 2 * 1.45, r = (0.115 - 0.085 * f) * s; return [0, p[1] + 0.13 * s + sin(a) * r + 0.1 * s, p[2] + 0.035 - cos(a) * r]; }), (t) => (0.024 - 0.011 * t) * s, 6); k.ball(C.gold, 0, p[1] + 0.23 * s, p[2] + 0.035, 0.026 * s, 0.026 * s, 0.026 * s, 8); }
// 船头两边的金色卷草：贴着最上面那条漆
function scroll(k, H) { for (const sd of [-1, 1]) { k.tube(C.gold, arcPts(22, (f) => H.off(lerp(0.7, 0.93, f), 0.955 + 0.022 * sin(f * PI * 4), 0.021, sd)), (t) => 0.004 + 0.005 * sin(t * PI), 4); for (const f of [0.13, 0.38, 0.63, 0.88]) { const p = H.off(lerp(0.7, 0.93, f), 0.955, 0.022, sd); k.ball(C.gold, p[0], p[1], p[2], 0.013, 0.013, 0.013, 6); } } }

// ---------- 帆 ----------
// S(u, v, d)＝帆面上的点（u 沿帆脚、v 往上、d 离帆面多远）；rows＝[[v0, v1, 颜色], …]（色带边缘是真的分开的）
function sailCloth(k, S, wh, rows, nu, dv) { for (const [a, b, c] of rows) { const nv = max(1, Math.round((b - a) / dv)); k.surf(c, nu, nv, (i, j) => S(i / nu, lerp(a, b, j / nv), 0), () => [1, 0, 0], { uv: (i, j) => wh(i / nu, lerp(a, b, j / nv)) }); } }
// 城徽：一圈 + 三座塔 + 水波（照路灯长旗上那个蓝底金徽）；at(a, b, d)＝以徽章中心为原点的平面座标 → 帆面
function crest(k, at, R, lod) {
  for (const sg of [1, -1]) {
    const d = 0.012 * sg, n = [sg, 0, 0], q = (p) => at(p[0] * R, p[1] * R, d), g = lod ? 12 : 28;
    if (lod === 2) { k.surf(C.goldC, 9, 1, (i, j) => { const a = (i / 9) * PI * 2, r = j ? 1 : 0.84; return q([cos(a) * r, sin(a) * r]); }, () => n); k.poly(C.goldC, [q([-0.5, -0.4]), q([0.5, -0.4]), q([0, 0.6])], n); continue; }
    for (const [r0, r1] of lod ? [[0.88, 1]] : [[0.93, 1], [0.84, 0.87]]) k.surf(C.goldC, g, 1, (i, j) => { const a = (i / g) * PI * 2, r = j ? r1 : r0; return q([cos(a) * r, sin(a) * r]); }, () => n);
    for (const [x, w, h0, h1, h2] of [[0, 0.115, -0.3, 0.2, 0.66], [-0.32, 0.085, -0.3, 0, 0.34], [0.32, 0.085, -0.3, 0, 0.34]]) { k.poly(C.goldC, [q([x - w, h0]), q([x + w, h0]), q([x + w, h1]), q([x - w, h1])], n); k.poly(C.goldC, [q([x - w * 1.5, h1]), q([x + w * 1.5, h1]), q([x, h2])], n); if (!lod) k.poly(C.canvasI, [at((x - w * 0.35) * R, -0.12 * R, d * 1.6), at((x + w * 0.35) * R, -0.12 * R, d * 1.6), at((x + w * 0.35) * R, 0.0 * R, d * 1.6), at((x - w * 0.35) * R, 0.0 * R, d * 1.6)], n); }
    k.poly(C.goldC, [q([-0.5, -0.38]), q([0.5, -0.38]), q([0.46, -0.3]), q([-0.46, -0.3])], n);
    if (!lod) for (const [y, w] of [[-0.5, 0.52], [-0.63, 0.4]]) k.surf(C.goldC, 14, 1, (i, j) => { const x = (i / 14 - 0.5) * 2 * w; return q([x, y + 0.035 * sin((i / 14) * PI * 5) + (j ? 0.05 : 0)]); }, () => n);
  }
}
const BANDS = (lod) => (lod < 2 ? [[0, 0.085, C.canvasI], [0.085, 0.105, C.canvas], [0.105, 0.13, C.goldC], [0.13, 0.86, C.canvas], [0.86, 0.875, C.goldC], [0.875, 1, C.canvasI]] : lod === 2 ? [[0, 0.09, C.canvasI], [0.09, 0.105, C.canvas], [0.105, 0.135, C.goldC], [0.135, 0.87, C.canvas], [0.87, 1, C.canvasI]] : [[0, 0.12, C.canvasI], [0.12, 1, C.canvas]]);
// 桅杆 + 主帆 + 前帆 + 绳索。m＝{ z 桅杆在哪, top 桅顶, boom 横杆多高, foot 帆脚多长, y0 桅脚, jib: [[前角 z, y, 顶多高, 后角 z, y], …] }
function rig(k, H, lod, m) {
  const G = [10, 6, 4, 3][lod], { z, top, boom, foot, y0 } = m, bt = 0.26, dir = (v) => { const a = bt + 0.16 * v; return [sin(a), -cos(a)]; };   // 帆往右舷张开
  const mast = [0, 1].map((f) => [0, lerp(y0, top, f), z - 0.12 * f]), mz = (y) => z - (0.12 * (y - y0)) / (top - y0);
  k.tube(C.mast, lod ? mast : arcPts(6, (f) => [0, lerp(y0, top, f), z - 0.12 * f]), (t) => 0.078 - 0.042 * t * t, G);
  const y1 = boom + 0.1, HH = top - 0.42 - y1, chord = (v) => foot * pow(1 - v, 0.95) + 0.1 + 0.2 * sin(PI * v) * (1 - v * 0.4);
  const S = (u, v, d = 0) => { const c = chord(v), D = dir(v), bl = 0.13 * c * sin(PI * pow(u, 0.72)) * (0.55 + 0.45 * sin(PI * min(1, v * 0.9 + 0.12))) + d, y = y1 + v * HH - 0.1 * sin(PI * u) * (1 - v) * (1 - v) + 0.06 * u * (1 - v); return [D[0] * u * c + bl * -D[1], y, mz(y) - 0.07 + D[1] * u * c + bl * D[0]]; };
  sailCloth(k, S, (u, v) => [u * chord(v), v * HH + 0.3], BANDS(lod), [10, 5, 3, 1][lod], [0.055, 0.12, 0.3, 1][lod]);
  if (lod < 3) { const u0 = 0.42, v0 = 0.36, c0 = chord(v0); crest(k, (a, b, d) => S(u0 + a / c0, v0 + b / HH, d), m.crest || 0.5, lod); }
  // 横杆
  const D0 = dir(0), be = [D0[0] * (foot + 0.32), boom + 0.05, mz(boom) + D0[1] * (foot + 0.32)]; k.tube(C.mast, [[0, boom, mz(boom) - 0.05], [be[0] * 0.5, boom + 0.03, lerp(mz(boom), be[2], 0.5)], be], (t) => 0.043 + 0.012 * sin(t * PI), max(3, G - 2));
  // 前帆：三个角之间的弯布
  (m.jib || []).slice(0, lod === 3 ? 1 : 9).forEach(([tz, ty, hy, cz, cy], q) => {
    const T0 = [0, ty, tz], Hd = [0, hy, mz(hy) + 0.05], Cl = [0.42, cy, cz], F = (u, v, d = 0) => { const a = add(T0, sub(Hd, T0), v), b = add(Cl, sub(Hd, Cl), v), w = V.len(sub(b, a)), p = add(a, sub(b, a), u); return [p[0] + 0.15 * w * sin(PI * pow(u, 0.75)) * sin(PI * min(1, v * 0.8 + 0.2)) + d, p[1] - 0.06 * sin(PI * u) * (1 - v), p[2]]; };
    const w0 = V.len(sub(Cl, T0)), hh = hy - ty; sailCloth(k, F, (u, v) => [u * w0 * (1 - v), v * hh + 0.1], BANDS(lod), [7, 4, 2, 1][lod], [0.07, 0.14, 0.35, 1][lod]);
    if (lod < 2) { k.tube(C.rope, arcPts(lod ? 2 : 6, (f) => F(0, f)), 0.013, lod ? 3 : 5); k.rod(C.rope, F(1, 0), [H.b(0.42) - 0.08, H.s(0.42) + 0.03, H.zt(0.42) - q * 0.4], 0.009, 0.009, lod ? 3 : 4); }
    if (lod === 0) { k.tube(C.rope, arcPts(8, (f) => F(1, f)), 0.008, 4); k.tube(C.rope, arcPts(8, (f) => F(f, 0)), 0.008, 4); k.ring(C.gold, F(1, 0), 0.03, 0.007, [1, 0, 0], 10, 4); }
  });
  if (lod === 3) return;
  // 桅顶：金球、长条旗
  const hd = [0, top, mz(top)]; if (lod < 2) { k.turn(C.gold, [[0.036, 0], [0.05, 0.015], [0.05, 0.03], [0.03, 0.045], [0.05, 0.085], [0.03, 0.125], [0.008, 0.19], [0, 0.2]], G, hd[0], hd[1], hd[2]); }
  const fl = (u, j) => [0.05 + 0.1 * sin(u * 7) * u, top - 0.1 - (j ? 0.17 * (1 - u * 0.82) : 0) - 0.12 * u - 0.03 * sin(u * 9), hd[2] - 0.03 - u * (m.flag || 1.15)], nf = lod ? 3 : 12; k.surf(C.canvasI, nf, 1, (i, j) => fl(i / nf, j), () => [1, 0, 0]); if (!lod) k.surf(C.goldC, nf, 1, (i, j) => { const a = fl(i / nf, 0), b = fl(i / nf, 1); return add(add(a, sub(b, a), j ? 0.62 : 0.4), [1, 0, 0], 0.006); }, () => [1, 0, 0]);
  // 桅支索（两边各三根）、前后拉索
  const hy = top * 0.8, r = lod ? 0.012 : 0.0095, sd3 = lod < 2 ? [-0.32, 0, 0.32] : [0];
  for (const sd of [-1, 1]) {
    const foots = sd3.map((d) => { const t = H.tz(z - 0.18 + d), p = H.P(t, 1); return [(p[0] + 0.035) * sd, p[1] + 0.06, p[2]]; }), up = [0.035 * sd, hy, mz(hy)];
    foots.forEach((f) => { k.rod(C.ropeD, f, up, r, r, 3); if (!lod) { const u = unit(sub(up, f)); for (const h of [0.05, 0.17]) { const c = add(f, u, h); k.turn(C.dark, [[0, -0.02], [0.03, -0.018], [0.034, 0], [0.03, 0.018], [0, 0.02]], 8, c[0], c[1], c[2]); } k.rbox(C.gold, f[0], f[1] - 0.12, f[2], 0.012, 0.2, 0.035, { b: 0.003 }); } });
    if (!lod) for (let i = 1; i < 11; i++) { const f = 0.05 + i * 0.066, a = add(foots[0], sub(up, foots[0]), f), b = add(foots[2], sub(up, foots[2]), f); k.tube(C.rope, [a, add(add(a, sub(b, a), 0.5), [0, -0.02, 0]), b], 0.0065, 3, { caps: false }); }   // 绳梯
  }
  if (m.jib) { const j = m.jib[0]; k.rod(C.ropeD, [0, j[1], j[0]], [0, j[2] + 0.12, mz(j[2]) + 0.03], r, r, 3); }
  if (lod < 2) { const e = H.P(0, 1); for (const sd of [-1, 1]) k.rod(C.ropeD, [e[0] * 0.8 * sd, e[1] + 0.05, e[2] + 0.05], [0, top * 0.93, mz(top * 0.93)], r, r, 3); const a = [be[0] * 0.86, boom, lerp(mz(boom), be[2], 0.86)], b = [0.12, H.s(0.04) + 0.1, H.zt(0.03)]; for (const d of [0, 0.05]) k.rod(C.rope, add(a, [d, -0.03, 0]), add(b, [d, 0, 0]), 0.009, 0.009, 4); if (!lod) for (const c of [a, b]) { k.rbox(C.dark, c[0] + 0.025, c[1] - 0.05, c[2], 0.05, 0.1, 0.07, { b: 0.014 }); k.ring(C.gold, [c[0] + 0.025, c[1] - 0.05, c[2]], 0.028, 0.008, [1, 0, 0], 8, 4); } }
  if (lod) return;
  // 帆箍、帆脚系绳、缩帆绳、撑条、桅脚的金箍和系索
  for (let i = 0; i < 9; i++) { const y = y1 + (HH * (i + 0.4)) / 9.6; k.ring(i % 2 ? C.oak3 : C.oak2, [0, y, mz(y) - 0.012], 0.086 - 0.0035 * i, 0.011, [0, 1, 0.12], 10, 4); }
  for (let i = 1; i < 9; i++) { const p = S(i / 9.4, 0), q = [lerp(0, be[0], i / 10.6), boom + 0.02, lerp(mz(boom), be[2], i / 10.6)]; k.ring(C.rope, add(p, sub(q, p), 0.45), V.len(sub(p, q)) * 0.55 + 0.035, 0.0065, [D0[0], 0, D0[1]], 9, 3); }
  for (const v of [0.17, 0.27]) for (let i = 1; i < 9; i++) for (const sg of [1, -1]) { const p = S(i / 9, v, 0.012 * sg), e = S(i / 9 + 0.004 * sg, v - 0.028, 0.03 * sg); k.rod(C.rope, p, e, 0.0065, 0.005, 3); }
  k.tube(C.rope, arcPts(14, (f) => S(1, f)), 0.009, 4); k.tube(C.rope, arcPts(8, (f) => S(f, 0)), 0.009, 4);
  for (const v of [0.3, 0.5, 0.7]) k.tube(C.cream, [S(0.99, v, 0.008), S(0.83, v + 0.008, 0.008), S(0.67, v + 0.016, 0.008)], 0.011, 4);
  k.rbox(C.mast, 0, hy, mz(hy), 0.62, 0.035, 0.05, { b: 0.01 }); for (const y of [boom - 0.12, boom + 0.12, hy - 0.05, hy + 0.05]) k.turn(C.gold, [[0.07, -0.018], [0.083, -0.018], [0.083, 0.018], [0.07, 0.018]].map(([a, b]) => [a - 0.0052 * y, b]), 12, 0, y, mz(y));
  for (const sd of [-1, 1]) { cleat(k, 0.075 * sd, y0 + 0.75, mz(y0 + 0.75), 0, 0.8); k.rod(C.rope, [0.08 * sd, y0 + 0.78, mz(1)], [0.04 * sd, hy, mz(hy) + 0.02], 0.007, 0.007, 3); }
}
// 前甲板：一条条甲板木 + 黑缝、舱口、小锚
function foredeck(k, H, lod, td, o = {}) {
  const nu = lod ? 5 : 10, T = (i) => lerp(td, 0.985, i / nu), Y = (t, x) => H.s(t) - 0.02 + 0.055 * (1 - pow(x / max(0.05, H.b(t)), 2)), lim = (t) => max(0.004, H.b(t) - 0.045);
  k.surf(lod < 2 ? C.black : C.deck, nu, 2, (i, j) => { const t = T(i), x = (j - 1) * lim(t); return [x, Y(t, x) - (lod < 2 ? 0.008 : 0), H.P(t, 1)[2]]; }, () => [0, 1, 0]);
  if (lod > 1) return;
  const w = lod ? 0.2 : 0.1, n = Math.ceil(H.b(td) / w);
  for (let j = -n; j < n; j++) k.surf([C.deck, C.deck2, C.oak3][(j + 30) % 3], nu, 1, (i, q) => { const t = T(i), l = lim(t), x = max(-l, min(l, (j + q) * w + (q ? -0.004 : 0.004))); return [x, Y(t, x), H.P(t, 1)[2]]; }, () => [0, 1, 0]);
  if (o.fl !== undefined) {   // 隔舱墙
    const y0 = o.fl - 0.03, z = H.zt(td) - 0.02, hw = (y) => H.half(td, y) - 0.02, n2 = lod ? 4 : 11, yt = Y(td, 0) - 0.02;
    for (let i = 0; i < n2; i++) { const x0 = lerp(-hw(H.s(td) - 0.1), hw(H.s(td) - 0.1), i / n2), x1 = lerp(-hw(H.s(td) - 0.1), hw(H.s(td) - 0.1), (i + 1) / n2), c = [C.oak, C.oak2, C.oak3][i % 3], g = lod ? 0 : 0.004, lo = (x) => { const m = abs(x); let y = y0; while (y < yt - 0.1 && hw(y) < m) y += 0.03; return y; }; k.poly(shade(c, 0.8), [[x0 + g, lo(x0), z], [x1 - g, lo(x1), z], [x1 - g, min(yt, Y(td, x1)), z], [x0 + g, min(yt, Y(td, x0)), z]], [0, 0, -1]); }
    k.poly(C.black, [[-hw(yt - 0.1), yt - 0.1, z + 0.01], [hw(yt - 0.1), yt - 0.1, z + 0.01], [hw(yt - 0.1), yt, z + 0.01], [-hw(yt - 0.1), yt, z + 0.01]], [0, 0, -1]); k.poly(C.black, [[-hw(y0 + 0.12), y0, z + 0.01], [hw(y0 + 0.12), y0, z + 0.01], [hw(yt - 0.1), yt - 0.1, z + 0.01], [-hw(yt - 0.1), yt - 0.1, z + 0.01]], [0, 0, -1]);
    if (!lod) { const dh = (yt - y0) * 0.72, dy = y0 + 0.05 + dh / 2; k.rbox(C.paint, 0, dy, z - 0.012, 0.44, dh, 0.03, { b: 0.006 }); k.rbox(C.cream, 0, dy, z - 0.026, 0.3, dh - 0.14, 0.014, { b: 0.004 }); k.ball(C.gold, 0.17, dy, z - 0.04, 0.018, 0.018, 0.018, 8); for (const h of [-0.3, 0.3]) k.rbox(C.gold, -0.18, dy + dh * h, z - 0.03, 0.1, 0.018, 0.01, { b: 0.003 }); }
  }
  const e = lim(td); k.sweep(C.oak2, arcPts(lod ? 3 : 8, (f) => { const x = lerp(-e, e, f); return [x, Y(td, x) - 0.03, H.P(td, 1)[2] - 0.015]; }), [0, 0, 1], 0.035, 0.15);
}
function anchor(k, x, y, z, s = 1) { const c = C.iron; k.rod(c, [x, y + 0.03 * s, z - 0.25 * s], [x, y + 0.05 * s, z + 0.25 * s], 0.016 * s, 0.013 * s, 6, true); k.rod(c, [x - 0.15 * s, y + 0.05 * s, z + 0.17 * s], [x + 0.15 * s, y + 0.05 * s, z + 0.17 * s], 0.012 * s, 0.012 * s, 6, true); k.tube(c, arcPts(10, (f) => { const a = lerp(-1.15, 1.15, f); return [x + sin(a) * 0.17 * s, y + 0.035 * s, z - (0.08 + cos(a) * 0.17) * s]; }), (t) => (0.009 + 0.011 * sin(t * PI)) * s, 6); for (const q of [-1, 1]) k.poly(c, [[x + q * 0.125 * s, y + 0.05 * s, z - 0.17 * s], [x + q * 0.2 * s, y + 0.05 * s, z - 0.15 * s], [x + q * 0.165 * s, y + 0.05 * s, z - 0.09 * s]], [0, 1, 0]); k.ring(C.gold, [x, y + 0.055 * s, z + 0.285 * s], 0.035 * s, 0.008 * s, [0, 1, 0], 10, 4); }
function rudder(k, H, lod) {
  const e = H.P(0, 1), top = e[1] + 0.2; k.sweep(C.oak2, arcPts(lod ? 2 : 6, (f) => [0, lerp(-H.D * 0.75, top, f), e[2] + 0.05 * (1 - f) - lerp(0.22, 0.12, f)]), [1, 0, 0], 0.045, (f) => lerp(0.4, 0.17, pow(f, 0.7)));
  if (!lod) for (const y of [0.12, e[1] - 0.12]) k.rbox(C.gold, 0, y, e[2] - 0.12, 0.062, 0.035, 0.26, { b: 0.006 });
  k.tube(C.oak3, [[0, top - 0.05, e[2] - 0.16], [0, top - 0.02, e[2] + 0.25], [0, top + 0.05, e[2] + 0.62], [0, top + 0.13, e[2] + 0.95]], (t) => 0.03 - 0.011 * t, lod ? 4 : 8); if (!lod) { k.ball(C.gold, 0, top + 0.135, e[2] + 0.965, 0.03, 0.03, 0.03, 8); k.tube(C.leather, [[0, top + 0.085, e[2] + 0.76], [0, top + 0.12, e[2] + 0.91]], 0.025, 8); }
}

// ================= 广场旁边停的阿拉伯式木船（2026-12-28 转移门广场照原著重做）=================
//   设定集线稿：大门左右各停一艘，船尾有一截抬高的甲板（船舷线在那里折上去）、尖船头往前翘；一片收起来的高帆直直立着，像一根羽毛／柳叶——
//   靠桅杆那边是直的，另一边慢慢鼓出来，上下都收尖，上面全是一条条直的褶。帆比桅杆还高，所以从广场里看，它从拱洞下面一直伸到拱脚
const W = { teak: tint('#7F5A3B', MC.wood), teak2: tint('#6B4A30', MC.wood), teak3: tint('#91694A', MC.wood), old: tint('#543822', MC.wood), tar: tint('#3A2A1F', MC.paint), rail: tint('#A37E57', MC.wood), dk: tint('#CDB189', MC.wood), dk2: tint('#BFA078', MC.wood), dk3: tint('#D6BD97', MC.wood), sail: tint('#ECD7AC', MC.cloth), sailW: tint('#D5B783', MC.cloth), lash: tint('#A98A5C', MC.rope), fend: tint('#9C7F55', MC.rope), clay: tint('#B5714B', MC.stone), clay2: tint('#C99567', MC.stone), sack: tint('#A88D62', MC.cloth) };
const hsh = (a, b = 0) => { const q = sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
// 照表查，中间滑滑地接过去：L＝[[位置, 值], …]
const tab = (L, x) => { let i = 1; while (i < L.length - 1 && L[i][0] < x) i++; const a = L[i - 1], b = L[i], p = L[max(0, i - 2)], n = L[min(L.length - 1, i + 1)], h = b[0] - a[0], t = sat((x - a[0]) / h), ma = ((b[1] - p[1]) / (b[0] - p[0])) * h, mb = ((n[1] - a[1]) / (n[0] - a[0])) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * mb; };

// 收起来的羽毛帆。m＝{ y0 帆脚多高, h 帆多高, W 最宽几米, mz(y) 桅杆中线在哪 }；帆在桅杆后面（−z 那边），靠桅杆的一边是直的
const TIES = [0.06, 0.15, 0.27, 0.41, 0.56, 0.71, 0.85, 0.94];
function plumeSail(k, lod, m) {
  const WT = [[0, 0.16], [0.05, 0.32], [0.14, 0.62], [0.26, 0.88], [0.39, 1], [0.52, 0.95], [0.66, 0.75], [0.8, 0.46], [0.9, 0.235], [0.97, 0.085], [1, 0.02]], NP = 24;   // NP＝绕一圈几道褶
  const pin = (v) => { let q = 0; for (const a of TIES) q = max(q, 1 - abs(v - a) / 0.045); return q > 0 ? q * q * (3 - 2 * q) : 0; };   // 绑绳那里收紧几成（只收一点点：外缘要是一整道顺的弧）
  const wide = (v) => m.W * tab(WT, v), thick = (v) => 0.05 + 0.4 * wide(v), Y = (v) => m.y0 + m.h * v, tip = (v) => 0.14 * pow(max(0, v - 0.72) / 0.28, 2);   // 帆尖往船头轻轻弯过去
  // f＝第几道褶（0～NP 绕一圈，0＝靠桅杆、NP/2＝鼓出来的那边）→ 角度：每道褶宽窄不一样、往上走慢慢扭一点。格子就顺着褶走，褶缝才是一条干净的线
  const ang = (f, v) => { const a = (f / NP) * PI * 2; return a + 0.1 * sin(a * 3 + 1.7) + 0.05 * sin(a * 7 + v * 5) + 0.2 * sin(v * 2.6 + 0.5) * sin(a / 2) * sin(a / 2) + 0.03 * sin(v * 13 + a * 2); };
  const hump = (f) => { const p = f - Math.floor(f); return pow(abs(sin(p * PI)), 0.7); }, big = (f) => 0.62 + 0.38 * hsh(((Math.floor(f) % NP) + NP) % NP, 3);
  // 帆面上的点：v＝多高、d＝离帆面多远；fl＝要不要褶（0＝把褶包起来的那层皮，绑绳和布边用）
  const S = (f, v, d = 0, fl = 1) => {
    const w = wide(v), T = thick(v), g = ang(f, v), pk = pin(v), D = min(0.12, 0.13 * T + 0.01) * (0.8 + 0.2 * sin(v * 8 + (f / NP) * PI * 2)), dep = fl * D * (1 - hump(f) * big(f)) * (1 - 0.35 * pk), sq = 1 - 0.035 * pk, c = cos(g), s = sin(g);
    const rx = (T / 2) * sq * Math.sign(s) * pow(abs(s), 0.9) * (1 + 0.14 * c), rz = w * (0.5 - 0.5 * c * (c < 0 ? sq : 1)), nx = s / max(0.1, T), nz = c / max(0.1, w), l = Math.hypot(nx, nz) || 1, o = (d - dep) * min(1, 0.25 + w * 1.6);
    return [rx + (nx / l) * o, Y(v) + 0.01 * sin(g * 3 + v * 30) * fl, m.mz(Y(v)) - 0.1 + tip(v) - rz + (nz / l) * o];
  };
  const tone = (f, v) => {
    const i = ((Math.floor(f) % NP) + NP) % NP, h = hump(f), pk = pin(v), sm = sat((wide(v) - 0.04) / 0.5) * (lod ? 0.6 : 1), cut = (0.24 + 0.5 * hsh(Math.round(f) % NP, 11)) * sm, a = (1 - cut * (1 - pow(h, 0.75))) * (1 - 0.17 * hsh(i, 1) * sm) * (1 - 0.16 * pk) * (1 - 0.18 * pow(1 - v, 5)) * (0.97 + 0.03 * sin(v * 60 + i * 2));
    return mixC(shade(W.sail, a), shade(W.sailW, a), 0.6 * hsh(i, 7) + 0.4 * pow(1 - v, 3));
  };   // 褶缝里暗、鼓起来的地方亮：远远看也是一条条的
  const per = [3, 2, 0, 0][lod], nu = lod < 2 ? NP * per : [0, 0, 12, 5][lod], nv = [30, 11, 7, 4][lod], F = (i) => (i / nu) * NP, Vv = (j) => (lod ? pow(j / nv, 0.92) : j / nv), face = (f, v) => sub(S(f, v, 0.1, 0), S(f, v, 0, 0));
  k.surf((i, j) => (lod < 2 ? tone(F(i), Vv(j)) : shade(W.sail, 0.8 - 0.16 * (i % 2))), nu, nv, (i, j) => S(F(i), Vv(j), 0, lod < 2 ? 1 : 0), (p, i, j) => face(F(i), Vv(j)), { uv: (i, j) => [Vv(j) * m.h, (F(i) / NP) * 3.1 + 0.2] });
  if (lod === 3) return;
  // 盖在外面的几片布边：从上到下一整条，边缘轻轻翻起来
  const flaps = lod === 0 ? [[8.5, 1.5, 0.05, 0.95], [15.5, -1.5, 0.07, 0.93], [5.5, 1.2, 0.12, 0.86], [18.6, -1.2, 0.1, 0.88]] : [];
  for (const [f0, df, v0, v1] of flaps) {
    const j0 = Math.round(v0 * nv), n = Math.round(v1 * nv) - j0, R = [0, 0.34, 0.66, 0.88, 1], ff = (v, r, e) => f0 + 0.35 * sin(v * 5 + f0) + df * r * (0.25 + 0.75 * e) * (0.86 + 0.14 * sin(v * 9 + f0)), at = (j, q) => { const t = j / n, v = (j0 + j) / nv, e = pow(sin(PI * sat(t * 0.97 + 0.015)), 0.5), r = R[q]; return S(ff(v, r, e), v, q ? 0.02 + (0.022 + 0.014 * sin(v * 19 + f0)) * r * r * e * (1 - 0.9 * pin(v)) : -0.09, 0); };
    k.surf((j, q) => { const v = (j0 + j) / nv; return shade(q > 3 ? W.sailW : W.sail, [0.4, 0.78, 0.97, 1, 0.86][q] * (1 - 0.14 * pin(v)) * (1 - 0.14 * pow(1 - v, 5))); }, n, 4, at, (p, j, q) => face(ff((j0 + j) / nv, R[q], 1), (j0 + j) / nv), { uv: (j, q) => [(j / n) * m.h * (v1 - v0), 0.1 + q * 0.07] });
  }
  // 鼓出来那边的帆边：一条薄薄的布翅，羽毛的边
  if (lod < 2) { const n = lod ? 8 : 28, at = (j, q) => { const v = lerp(0.05, 0.965, j / n), e = pow(sin(PI * sat(j / n)), 0.6), p = S(NP / 2, v, 0, 0); return [p[0] + 0.035 * sin(v * 15) * (q / 2) * e, p[1] - 0.03 * q, p[2] + 0.05 - (q / 2) * (0.07 + 0.075 * e * (1 - 0.3 * pin(v)))]; }; k.surf((j, q) => shade(q === 2 ? W.sailW : W.sail, [0.5, 0.82, 0.95][q]), n, 2, at, () => [1, 0, 0], { uv: (j, q) => [(j / n) * m.h, q * 0.06] }); }
  // 斜桁：帆收在这根长杆上，杆绑在桅杆后面，比桅杆高出一截，尖端轻轻弯
  const yd = (f) => { const y = lerp(m.y0 - 0.35, Y(0.985), f), v = sat((y - m.y0) / m.h); return [0, y, m.mz(y) - 0.13 + tip(v)]; };
  k.tube(C.mast, arcPts(lod === 0 ? 12 : lod === 1 ? 5 : 2, yd), (f) => 0.062 - 0.036 * f, [8, 4, 3][lod], { caps: lod === 0 });
  if (lod > 1) return;
  // 绑绳：每一处斜斜地绕一圈半，打个结、垂一小截绳尾
  TIES.forEach((v, q) => {
    if (lod) { if (q % 2) return; k.tube(W.old, arcPts(6, (f) => S(f * NP, v, 0.014, 0)), 0.017, 3, { closed: true }); return; }
    const tn = 1.55, f0 = 5 + q * 7.3, P0 = (t) => { const f = f0 + t * tn * NP; return S(f, v + ((t - 0.5) * 0.07 + 0.045 * cos((f / NP) * PI * 2)) / m.h, 0.034, 0); };
    k.tube(W.lash, arcPts(22, P0), 0.0145, 3, { caps: false }); const e = P0(1), o = Math.sign(e[0]) || 1; k.tube(W.lash, arcPts(4, (t) => [e[0] + o * (0.03 + 0.02 * sin(t * 4)), e[1] - t * (0.24 + 0.16 * hsh(q)), e[2] + 0.03 * sin(t * 5 + q)]), 0.0095, 3, { caps: false }); k.ball(W.lash, e[0] + o * 0.015, e[1], e[2], 0.026, 0.024, 0.026, 5);
  });
}

function dhow(k, H, lod) {
  const near = lod === 0, SD = [1, -1], nu = [18, 9, 6, 3][lod], tu = (i) => i / nu, TP = 0.345, HP = 0.84;   // TP＝船尾高甲板到哪里、HP＝那里的船舷再高多少
  const rise = (t) => HP * ease((TP + 0.03 - t) / 0.085), yd = (t) => H.sm - 0.75 + 0.3 * (H.s(t) - H.sm), yp = (t) => H.s(TP) + 0.1 + 0.35 * (H.s(t) - H.s(TP)), hn = (t) => { const m = H.N(t, 0.96), l = Math.hypot(m[0], m[2]) || 1; return [m[0] / l, m[2] / l]; };
  const up = (t, h, sd, o = 0) => { const p = H.P(t, 1), n = hn(t); return [(p[0] + n[0] * o - 0.05 * h) * sd, p[1] + h, p[2] + n[1] * o - 0.2 * h * (1 - t / 0.42)]; };
  const cap = (t) => max(0, rise(t));
  // ---- 船壳：一条条柚木板，水线以下涂黑焦油，靠上面漆一条颜色（每艘自己的）----
  const n = 13, q0 = (i) => pow(i / n, 0.9), gain = (t) => 1 - ease((t - 0.88) / 0.12), wd = [W.teak, W.teak2, W.teak3];
  if (near) {
    for (const sd of SD) for (let i = 0; i < n; i++) {
      const a = q0(i), e = q0(i + 1), dl = 0.013, c = i < 6 ? W.tar : i === 10 ? C.paint : wd[(i * 2 + (i >> 2)) % 3], qs = [a, lerp(a, e, 0.86), e], cs = [0.9, 1, 0.62], wear = (u) => (i < 6 ? 1 : 0.9 + 0.17 * hsh(i * 3 + (sd > 0 ? 0 : 50), Math.floor(u / (5 + (i % 3))))) * (i === 6 ? 0.72 : i === 7 ? 0.88 : 1);
      k.surf((u, j) => shade(c, cs[j] * wear(u)), nu, 2, (u, j) => H.off(tu(u), qs[j], dl * (1 - (qs[j] - a) / (e - a)) * gain(tu(u)), sd), (p, u, j) => { const m = H.N(tu(u), qs[j]); return [m[0] * sd, m[1], m[2]]; });
      if (i > 5) k.surf(shade(c, 0.42), nu, 1, (u, j) => H.off(tu(u), a, dl * (1 - j) * gain(tu(u)), sd), () => [0, -1, 0]);
    }
    for (const sd of SD) for (const i of [10, 11]) k.tube(C.cream, arcPts(nu, (f) => H.off(min(f, 0.994), q0(i), 0.016, sd)), 0.0115, 3, { caps: false });
  } else {
    const B = lod === 1 ? [[0.02, 0.5, W.tar], [0.5, q0(8), W.teak2], [q0(8), q0(10), W.teak3], [q0(10), q0(11), C.paint], [q0(11), 1, W.teak2]] : lod === 2 ? [[0.05, q0(10), W.teak], [q0(10), q0(11), C.paint], [q0(11), 1, W.teak2]] : [[0.48, q0(10), W.teak], [q0(10), 1, C.paint]];
    for (const sd of SD) for (const [a, e, c] of B) k.surf((u, j) => shade(c, j ? 0.98 : 0.7), nu, 1, (u, j) => H.off(tu(u), j ? e : a, 0.008, sd), (p, u) => { const m = H.N(tu(u), (a + e) / 2); return [m[0] * sd, m[1], m[2]]; });
  }
  // 两道粗护木（吃水线上面一道、船舷下面一道），船身才有厚度
  if (lod < 2) for (const sd of SD) { k.sweep(W.old, arcPts(near ? nu : 7, (f) => H.off(lerp(0.004, 0.985, f), q0(8), 0.03, sd)), [0, 1, 0], 0.075, 0.06, { caps: near }); if (near) for (let i = 1; i < 22; i++) { const p = H.off(i / 23, q0(8), 0.062, sd), m = H.N(i / 23, q0(8)); k.disc(C.iron, p, 0.013, [m[0] * sd, m[1], m[2]], 6); } }
  // ---- 里面：船舷内侧、一根根肋骨 ----
  const inn = near ? 3 : 1, tA = TP;
  if (lod < 3) for (const sd of SD) for (let i = 0; i < inn; i++) { const nn = near ? 18 : lod === 1 ? 7 : 3, T = (u) => lerp(tA, 0.985, u / nn), Q = (u, f) => lerp(H.qAt(T(u), yd(T(u)) - 0.03), 0.995, f); k.surf((u, j) => shade(wd[i], 0.62 + 0.36 * ((i + j) / inn)), nn, 1, (u, j) => H.off(T(u), Q(u, (i + j) / inn), -0.05, sd), (p, u) => { const m = H.N(T(u), 0.9); return [-m[0] * sd, 0, -m[2]]; }); }
  if (near) for (const sd of SD) for (let i = 0; i < 11; i++) { const t = lerp(0.39, 0.93, i / 10); k.sweep(W.old, arcPts(3, (f) => H.off(t, lerp(H.qAt(t, yd(t) - 0.02), 0.985, f), -0.085, sd)), [0, 0, 1], 0.075, 0.07, { caps: false }); }
  // ---- 甲板 ----
  const deck = (Y, lim, ta, tb, w, m) => {
    const T = (i) => lerp(ta, tb, i / m), yy = (t, x) => Y(t) + 0.045 * (1 - pow(x / max(0.05, H.b(t)), 2)), zz = (t) => H.zt(t) - (ta < 0.1 ? (H.ra + 0.02) * pow(1 - t / tb, 3) : 0), mxb = max(...arcPts(8, (f) => lim(lerp(ta, tb, f))));
    k.surf((i, j) => shade(lod ? W.dk2 : C.black, j === 1 ? 1 : 0.75), m, 2, (i, j) => { const t = T(i), x = (j - 1) * lim(t); return [x, yy(t, x) - (near ? 0.01 : 0), zz(t)]; }, () => [0, 1, 0]); if (!near) return;
    const nn = Math.ceil(mxb / w); for (let j = -nn; j < nn; j++) k.surf((i, q) => { const x = abs((j + q) * w) / max(0.1, lim(T(i))); return shade([W.dk, W.dk2, W.dk3][(j + 60) % 3], (0.92 + 0.12 * hsh(j, Math.floor((i + (j & 3)) / 4))) * (1 - 0.3 * pow(sat(x), 5))); }, m, 1, (i, q) => { const t = T(i), l = lim(t), x = max(-l, min(l, (j + q) * w + (q ? -0.004 : 0.004))); return [x, yy(t, x), zz(t)]; }, () => [0, 1, 0], { swap: false });
  };
  deck(yd, (t) => max(0.01, H.half(t, yd(t)) - 0.05), TP - 0.01, 0.955, 0.13, near ? 11 : lod === 1 ? 5 : 2);
  deck(yp, (t) => H.b(t) - 0.05, 0.004, TP, 0.13, near ? 6 : lod === 1 ? 3 : 1);
  // ---- 船舷压条（在船尾那一截变成腰线，高的那段另外有一条，往前折下来：线稿里那个折角）----
  const rail = (pt, a, b, m, w, h, c) => { for (const sd of SD) k.sweep(c, arcPts(m, (f) => pt(lerp(a, b, f), sd)), [0, 1, 0], h, w, { caps: near }); };
  if (lod < 2) rail((t, sd) => up(t, 0.02, sd, -0.02), 0.0, 0.992, near ? 20 : 8, 0.17, 0.065, W.rail); else for (const sd of SD) k.surf(W.rail, nu, 1, (u, j) => up(tu(u), 0.03, sd, j ? 0.06 : -0.1), () => [0, 1, 0]);
  const tE = TP + 0.03, mr = [16, 6, 3, 2][lod], Tr = (i) => (lod === 3 ? [0, 0.29, tE][i] : tE * (1 - pow(1 - i / mr, 1.25)));
  for (const sd of SD) {   // 高的那段：外面两条板、中间漆色的镶板；里面一层
    const lay = near ? [[0.03, 0.3, W.teak3], [0.3, 0.68, C.paint], [0.68, 1, W.teak]] : lod === 1 ? [[0.03, 0.3, W.teak3], [0.3, 0.7, C.paint], [0.7, 1, W.teak]] : [[0, 1, W.teak3]];
    for (const [a, b, c] of lay) k.surf((u, j) => shade(c, j ? 0.98 : 0.84), mr, 1, (u, j) => up(Tr(u), cap(Tr(u)) * (j ? b : a), sd, 0.02), (p, u) => { const h = hn(Tr(u)); return [h[0] * sd, 0, h[1]]; });
    if (lod < 3) k.surf((u, j) => shade(W.teak2, j ? 0.92 : 0.6), mr, 1, (u, j) => up(Tr(u), cap(Tr(u)) * j, sd, -0.045), (p, u) => { const h = hn(Tr(u)); return [-h[0] * sd, 0, -h[1]]; });
    if (near) for (const f of [0.3, 0.68]) k.tube(C.cream, arcPts(mr, (g) => { const t = 0.33 * g; return up(t, cap(t) * f, sd, 0.024); }), 0.011, 3, { caps: false });
  }
  if (lod < 2) { rail((t, sd) => up(t, cap(t) + 0.03, sd, -0.012), 0.0, tE, near ? 15 : 6, 0.16, 0.07, W.rail); if (near) for (const sd of SD) for (let i = 0; i < 6; i++) { const t = 0.02 + i * 0.056; k.sweep(W.old, [up(t, 0.02, sd, -0.08), up(t, cap(t), sd, -0.08)], [0, 0, 1], 0.07, 0.06, { caps: false }); } }
  // ---- 尾板：横板 + 漆色的雕花板 + 拱起来的上缘 ----
  const rows = near ? [0.3, 0.46, 0.58, 0.7, 0.8, 0.9, 1] : [0.4, 0.8, 1], tw = (y) => (y <= H.s(0) ? H.half(0, y) : up(0, y - H.s(0), 1)[0]), tz = (y) => (y <= H.s(0) ? H.P(0, H.qAt(0, y))[2] : up(0, y - H.s(0), 1)[2]), ys = [...rows.map((q) => H.P(0, q)[1]), ...(near ? [0.28, 0.62] : []).map((h) => H.s(0) + h), H.s(0) + HP];
  ys.slice(0, -1).forEach((a, i) => { const e = ys[i + 1], c = a < 0.25 ? W.tar : near ? (i === ys.length - 3 ? C.paint : wd[i % 3]) : W.teak2, b = i === ys.length - 2 && lod < 2 ? 0.17 : 0; for (const [dz, s, cc] of lod === 3 ? [[0, -1, c]] : [[0, -1, c], [0.07, 1, shade(W.teak2, 0.8)]]) k.surf((u, j) => shade(cc, j ? 1 : near ? 0.66 : 0.85), b ? 8 : 1, 1, (u, j) => { const f = (b ? u / 8 : u) * 2 - 1, y = (j ? e : a) + (j ? b * (1 - f * f) : 0); return [f * tw(j ? e : a), y, tz(j ? e : a) + dz - (j ? b * (1 - f * f) * 0.2 : 0)]; }, () => [0, 0, s]); });
  if (lod < 2) { const y = H.s(0) + HP, x = tw(y); k.sweep(W.rail, arcPts(near ? 12 : 5, (f) => { const g = f * 2 - 1; return [g * x * 1.03, y + 0.17 * (1 - g * g) + 0.03, tz(y) - 0.02 + 0.03]; }), [0, 0, 1], 0.17, 0.07); }
  if (near) {
    const y = H.s(0) + 0.45, z = tz(y) - 0.012, x = tw(y); k.tube(C.goldP, arcPts(30, (f) => { const a = f * PI * 2, c = cos(a), s = sin(a), e = 0.4; return [Math.sign(c) * pow(abs(c), e) * x * 0.8, y + Math.sign(s) * pow(abs(s), e) * 0.125, z]; }), 0.009, 4, { caps: false }); for (const g of [-0.56, -0.28, 0, 0.28, 0.56]) star(k, [g * x, y, z - 0.006], g ? 0.05 : 0.085);
  }
  // ---- 船头柱：往前往上翘，头上一个雕圆的木头 ----
  { const a = H.P(1, 1), b = H.P(1, 0.86), d = unit(sub(a, b)), hd = near ? 6 : 1, top = arcPts(hd, (f) => { const u = 0.52 * (1 - f); return [0, a[1] + d[1] * u + 0.1 * u * u, a[2] + d[2] * u - 0.25 * u * u + 0.03]; }), st = arcPts(lod ? [0, 5, 2, 2][lod] : 14, (f) => { const p = H.P(1, lerp(0.985, 0.04, f)); return [0, p[1], p[2] + 0.035]; }), ke = lod < 2 ? arcPts(near ? 16 : 4, (f) => { const t = lerp(0.97, 0, f); return [0, H.kl(t) - 0.03, H.P(t, 0)[2]]; }) : [];
    k.sweep(W.teak2, [...top, ...st, ...ke], [1, 0, 0], lod < 2 ? 0.13 : 0.16, (f) => (f < 0.5 ? 0.21 : 0.16)); if (near) { const p = top[0]; k.surf((i, j) => (j === 1 || j === 2 ? C.paint : W.teak3), 14, 5, (i, j) => { const g = (i / 14) * PI * 2, r = [0.001, 0.1, 0.13, 0.125, 0.1, 0.075][j]; return [cos(g) * r * 0.8, p[1] + [0.17, 0.14, 0.07, 0.0, -0.05, -0.08][j], p[2] + 0.015 + sin(g) * r]; }, (q) => [q[0], q[1] - p[1] - 0.02, q[2] - p[2]]); k.ring(C.goldP, [0, p[1] - 0.055, p[2] + 0.015], 0.092, 0.013, [0, 1, 0], 14, 5); } }
  if (lod < 2) rudder(k, H, lod);
  // ---- 桅杆、帆 ----
  const zm = H.zt(0.635), mt = 9.15, mz = (y) => zm + 0.028 * (y - 1.4);
  k.tube(C.mast, arcPts(near ? 9 : 1, (f) => { const y = lerp(yd(0.635) - 0.03, mt, f); return [0, y, mz(y)]; }), (f) => 0.125 - 0.058 * f, [14, 6, 3, 3][lod], { caps: lod < 2 });
  plumeSail(k, lod, { y0: 2.12, h: 9.3, W: 1.36, mz });
  if (lod === 3) return;
  // 船头斜桅：线稿里船头伸出来的那根斜斜的短杆
  const bw = H.P(1, 1), bs = [[0.16, yd(0.84) + 0.35, H.zt(0.8)], [0.15, bw[1] + 0.12, bw[2] - 0.25], [0.13, bw[1] + 0.72, bw[2] + 1.05]]; k.tube(C.mast, lod < 2 ? bs : [bs[1], bs[2]], (f) => 0.068 - 0.024 * f, [10, 5, 3][lod]);
  // 桅索：每边两根、用大木滑车拉紧；前后各一根
  const hy = 8.4, rr = lod ? 0.016 : 0.0125, ties = [[0.5, 0], [0.575, 0.03]];
  if (lod < 2) {
    for (const sd of SD) for (const [t, dz] of ties) {
      const f = up(t, 0.02, sd, 0.035), u = [0.05 * sd, hy - dz * 8, mz(hy) + dz], d = unit(sub(u, f)); if (lod) { k.rod(C.ropeD, f, u, rr, rr, 3); continue; }
      const b0 = add(f, d, 0.28), b1 = add(f, d, 1.15); k.rod(C.ropeD, b1, u, rr, rr, 5); for (const o of [-0.022, 0, 0.022]) k.rod(C.rope, add(b0, [0, 0, 1], o), add(b1, [0, 0, 1], o), 0.0075, 0.0075, 4); k.rod(C.ropeD, add(f, d, -0.12), b0, 0.013, 0.013, 5);
      for (const c of [b0, b1]) { k.ball(W.old, c[0], c[1], c[2], 0.042, 0.092, 0.07, 7); k.ring(W.lash, c, 0.083, 0.011, [1, 0, 0], 9, 3); } k.rbox(C.iron, f[0], f[1] - 0.2, f[2], 0.02, 0.36, 0.05, { b: 0.004 });
    }
    k.rod(C.ropeD, [0.13, bs[2][1] - 0.06, bs[2][2] - 0.08], [0, 8.95, mz(8.95)], rr, rr, lod ? 3 : 5); const e = up(0.03, HP + 0.05, -1, -0.02); k.rod(C.ropeD, e, [0, 8.9, mz(8.9)], rr, rr, lod ? 3 : 5);
  }
  if (lod) {   // 中等的、远的：甲板上只留几团看得出来的东西
    if (lod === 1) { k.rbox(W.teak2, 0, yd(0.5) + 0.12, H.zt(0.5), 1.15, 0.24, 0.95, { b: 0 }); k.poly(shade(W.teak, 0.7), [[-H.b(TP) + 0.06, yd(TP), H.zt(TP)], [H.b(TP) - 0.06, yd(TP), H.zt(TP)], [H.b(TP) - 0.06, yp(TP), H.zt(TP)], [-H.b(TP) + 0.06, yp(TP), H.zt(TP)]], [0, 0, 1]); for (const x of [-0.42, 0.42]) k.rbox(W.old, x, yd(0.82) + 0.36, H.zt(0.82), 0.13, 0.75, 0.14, { b: 0 }); k.tube(W.teak3, [[-0.5, yd(0.82) + 0.45, H.zt(0.82)], [0.5, yd(0.82) + 0.45, H.zt(0.82)]], 0.12, 6); const e = up(0.0, HP + 0.2, 1, -0.4); lantern(k, 0, e[1] + 0.05, e[2], 1.5, 1); }
    return;
  }
  // ================= 近看才有的 =================
  for (const y of [3.0, 4.9, 6.8, 8.45]) for (const o of [0, 0.04]) k.ring(W.lash, [0, y + o, mz(y) - 0.055], 0.165 - 0.004 * y, 0.018, [0, 1, 0.1 - o * 3], 9, 3);   // 把斜桁绑在桅杆上的绳圈
  k.turn(C.iron, [[0.066, 0], [0.082, 0.01], [0.082, 0.07], [0.066, 0.08]], 14, 0, mt - 0.2, mz(mt - 0.15)); k.turn(C.gold, [[0.066, 0], [0.095, 0.02], [0.095, 0.05], [0.05, 0.08], [0.075, 0.14], [0.05, 0.2], [0.015, 0.25], [0, 0.26]], 14, 0, mt, mz(mt));
  k.turn(W.old, [[0.27, 0], [0.27, 0.06], [0.2, 0.1], [0.135, 0.12]], 14, 0, yd(0.635) + 0.03, mz(1.45)); for (const y of [1.75, 1.95]) k.turn(C.iron, [[0.12, -0.02], [0.134, -0.018], [0.134, 0.018], [0.12, 0.02]], 14, 0, y, mz(y));
  // 桅脚的横栏：两根柱 + 一根横木，系着升帆的绳子
  { const z = H.zt(0.585), y = yd(0.585); for (const s of SD) { k.rbox(W.old, s * 0.4, y + 0.36, z, 0.11, 0.74, 0.11, { b: 0.014 }); k.rod(C.rope, [s * 0.2, y + 0.63, z + 0.02], [s * 0.04, 8.5, mz(8.5) + 0.07], 0.011, 0.011, 4); for (const o of [0.12, 0.28]) k.turn(W.rail, [[0, 0], [0.013, 0.01], [0.013, 0.17], [0.022, 0.19], [0.022, 0.2], [0.018, 0.27], [0.024, 0.3], [0, 0.32]], 5, s * o, y + 0.5, z); k.tube(C.rope, arcPts(18, (f) => { const a = f * PI * 6; return [s * 0.2 + sin(a) * 0.055, y + 0.6 + 0.06 * sin(a * 0.5) + f * 0.03, z + 0.03 + cos(a) * 0.045]; }), 0.012, 4); } k.rbox(W.teak3, 0, y + 0.62, z, 1.08, 0.075, 0.13, { b: 0.012 }); }
  // 舱口：高起来的框 + 一格格的木栅
  { const z = H.zt(0.475), y = yd(0.475) + 0.03, w = 1.2, d = 1.0; k.poly(C.black, [[-w / 2, y + 0.06, z - d / 2], [w / 2, y + 0.06, z - d / 2], [w / 2, y + 0.06, z + d / 2], [-w / 2, y + 0.06, z + d / 2]], [0, 1, 0]); for (const s of SD) { k.rbox(W.teak2, s * w / 2, y + 0.1, z, 0.09, 0.26, d + 0.09, { b: 0.014 }); k.rbox(W.teak2, 0, y + 0.1, z + s * d / 2, w, 0.26, 0.09, { b: 0.014 }); } for (let i = 1; i < 9; i++) k.rbox(W.teak3, -w / 2 + (w * i) / 9, y + 0.165, z, 0.05, 0.045, d - 0.07, { b: 0 }); for (let i = 1; i < 7; i++) k.rbox(W.teak, 0, y + 0.178, z - d / 2 + (d * i) / 7, w - 0.07, 0.03, 0.05, { b: 0 }); }
  // 船尾舱的前墙：竖板、两扇矮门、两级木梯
  { const z = H.zt(TP), y0 = yd(TP) + 0.01, y1 = yp(TP) + 0.02, X = H.b(TP) - 0.05, m = 18; for (let i = 0; i < m; i++) { const a = lerp(-X, X, i / m), b = lerp(-X, X, (i + 1) / m); k.poly(shade(wd[(i * 5) % 3], 0.78 + 0.12 * hsh(i, 9)), [[a + 0.004, y0, z], [b - 0.004, y0, z], [b - 0.004, y1, z], [a + 0.004, y1, z]], [0, 0, 1]); } k.poly(C.black, [[-X, y0, z - 0.012], [X, y0, z - 0.012], [X, y1, z - 0.012], [-X, y1, z - 0.012]], [0, 0, 1]);
    k.rbox(W.rail, 0, y1 + 0.005, z + 0.03, X * 2, 0.085, 0.13, { b: 0.014 }); for (const s of SD) { k.rbox(C.paint, s * 0.2, y0 + 0.38, z + 0.018, 0.375, 0.66, 0.035, { b: 0.008 }); k.rbox(W.teak3, s * 0.2, y0 + 0.38, z + 0.036, 0.26, 0.5, 0.016, { b: 0.005 }); k.ring(C.gold, [s * 0.05, y0 + 0.38, z + 0.05], 0.03, 0.006, [0, 0.1, 1], 10, 4); for (const h of [0.18, 0.58]) k.rbox(C.iron, s * 0.31, y0 + h, z + 0.046, 0.13, 0.025, 0.01, { b: 0.002 }); k.rbox(W.old, s * 0.42, y0 + 0.4, z + 0.03, 0.06, 0.76, 0.06, { b: 0.01 }); }
    const lx = 0.86; for (const s of SD) k.sweep(W.old, [[lx + s * 0.2, y0, z + 0.36], [lx + s * 0.2, y1 + 0.03, z + 0.08]], [1, 0, 0], 0.035, 0.1); for (let i = 1; i < 4; i++) { const f = i / 4.1; k.rbox(W.teak3, lx, lerp(y0, y1, f), z + lerp(0.36, 0.08, f), 0.38, 0.03, 0.15, { b: 0.006 }); } }
  // 绞盘：两根粗柱夹着一根八角滚筒，缆绳绕在上面，插着两根推杆
  { const z = H.zt(0.815), y = yd(0.815) + 0.03; for (const s of SD) { k.rbox(W.old, s * 0.46, y + 0.38, z, 0.13, 0.8, 0.17, { b: 0.018 }); k.rbox(W.rail, s * 0.46, y + 0.79, z, 0.17, 0.05, 0.21, { b: 0.012 }); k.sweep(W.old, [[s * 0.46, y + 0.42, z + 0.06], [s * 0.46, y + 0.02, z + 0.5]], [1, 0, 0], 0.09, 0.1); k.ring(C.iron, [s * 0.33, y + 0.46, z], 0.128, 0.017, [1, 0, 0], 16, 5); }
    k.tube(W.teak3, [[-0.62, y + 0.46, z], [-0.52, y + 0.46, z], [-0.3, y + 0.46, z], [0, y + 0.46, z], [0.3, y + 0.46, z], [0.52, y + 0.46, z], [0.62, y + 0.46, z]], 0.115, 8); k.tube(C.rope, arcPts(46, (f) => { const a = f * PI * 2 * 6; return [-0.2 + f * 0.27, y + 0.46 + sin(a) * 0.138, z + cos(a) * 0.138]; }), 0.022, 4); k.tube(C.rope, arcPts(12, (f) => [0.07 + f * 0.03, lerp(y + 0.335, bw[1] - 0.15, pow(f, 1.6)), lerp(z + 0.05, bw[2] - 0.35, f)]), 0.02, 5);
    k.rod(W.rail, [0.2, y + 0.46, z], [0.24, y + 1.12, z - 0.42], 0.03, 0.024, 8, true); k.rod(W.rail, [-0.27, y + 0.46, z], [-0.3, y + 0.86, z + 0.62], 0.03, 0.024, 8, true); }
  // 甲板上的东西：卷好的缆绳、水桶、陶罐、绑好的货包、小锚
  const on = (t, x) => yd(t) + 0.045 * (1 - pow(x / H.b(t), 2)) + 0.004; const heap = (x, y, z, R, r, tn, up2) => k.tube(C.rope, arcPts(tn * 12, (f) => { const a = f * PI * 2 * tn, l = f * tn, w = min(Math.floor(l / 3), Math.ceil(tn / 3) - 1), g = (l - w * 3) / 3, q = w % 2 ? 1 - g : g; return [x + cos(a) * (R - q * r * 5), y + r + w * r * 1.8 * up2 + 0.004 * sin(a * 3), z + sin(a) * (R - q * r * 5)]; }), r, 4, { caps: false }); heap(0.72, on(0.42, 0.72), H.zt(0.415), 0.29, 0.026, 5, 1); heap(-0.62, on(0.72, 0.6), H.zt(0.725), 0.24, 0.022, 3, 1); heap(-0.9, yp(0.2) + 0.035, H.zt(0.2), 0.25, 0.022, 3, 1);
  { const x = -0.98, z = H.zt(0.575), y = on(0.575, x); k.turn((r, h, a) => (abs(h - 0.35) > 0.27 && r > 0.2 ? W.teak2 : [W.teak, W.teak3, W.teak2][Math.floor((a / (PI * 2)) * 14.99) % 3]), [[0, 0], [0.23, 0], [0.25, 0.08], [0.283, 0.22], [0.29, 0.35], [0.283, 0.48], [0.25, 0.62], [0.23, 0.7], [0.205, 0.7], [0.205, 0.665], [0, 0.665]], 13, x, y, z); for (const [h, r] of [[0.07, 0.253], [0.2, 0.284], [0.5, 0.284], [0.63, 0.253]]) k.turn(C.iron, [[r - 0.012, h - 0.024], [r + 0.004, h - 0.022], [r + 0.004, h + 0.022], [r - 0.012, h + 0.024]], 13, x, y, z); k.rbox(W.dk3, x, y + 0.685, z, 0.12, 0.03, 0.12, { b: 0.006, ry: 0.4 }); }
  const jar = (x, z, y, s, c) => { k.turn(c, [[0, 0], [0.1, 0], [0.13, 0.05], [0.205, 0.22], [0.215, 0.32], [0.17, 0.45], [0.085, 0.53], [0.075, 0.6], [0.105, 0.64], [0.105, 0.66], [0.07, 0.655], [0.055, 0.6]], 12, x, y, z, s); for (const a of [0.5, 0.5 + PI]) k.tube(c, arcPts(5, (f) => { const r = (0.085 + 0.1 * sin(f * PI) + 0.06 * f) * s; return [x + cos(a) * r, y + lerp(0.6, 0.42, f) * s, z + sin(a) * r]; }), 0.018 * s, 4); k.turn(C.cream, [[0.2, 0.225], [0.2085, 0.226], [0.2165, 0.27], [0.21, 0.28]], 12, x, y, z, s); };
  jar(-0.98, H.zt(0.44), on(0.44, 0.98), 1, W.clay); jar(-1.03, H.zt(0.495), on(0.495, 1.0), 0.86, W.clay2);
  { const z = H.zt(0.545), y = on(0.545, 0.98), x = 0.98; k.surf((i, j) => shade(W.sack, (0.62 + 0.38 * sat(1.25 - j / 6)) * (0.9 + 0.1 * sin(i * 2.3 + j))), 16, 8, (i, j) => { const a = (i / 16) * PI * 2, b = (j / 8) * PI, e = (q, h) => Math.sign(q) * pow(abs(q), h), l = 1 + 0.035 * sin(a * 3 + b * 4) + 0.02 * sin(a * 7); return [x + e(cos(a), 0.55) * e(sin(b), 0.45) * 0.265 * l, y + 0.2 + e(cos(b), 0.6) * 0.205, z + e(sin(a), 0.55) * e(sin(b), 0.45) * 0.38 * l]; }, (p) => [p[0] - x, p[1] - y - 0.2, p[2] - z]); for (const d of [-0.2, 0.17]) k.tube(C.ropeD, arcPts(16, (f) => { const a = f * PI * 2, e = 0.36; return [x + Math.sign(cos(a)) * pow(abs(cos(a)), e) * 0.268, y + 0.2 + Math.sign(sin(a)) * pow(abs(sin(a)), e) * 0.208, z + d]; }), 0.012, 4, { caps: false }); }
  anchor(k, 0.42, on(0.9, 0.3) + 0.02, H.zt(0.875), 1.5);
  // 船舷上的系缆柱、护舷的绳球、船尾灯、船头的眼环
  for (const sd of SD) { for (const [t, h] of [[0.86, 0.03], [0.09, cap(0.09) + 0.05]]) { const p = up(t, h, sd, -0.02); for (const d of [-0.09, 0.09]) k.turn(W.old, [[0.045, 0], [0.042, 0.17], [0.056, 0.19], [0.05, 0.22], [0, 0.23]], 7, p[0], p[1], p[2] + d); } for (const t of [0.27, 0.62]) { const p = H.P(t, 0.8), x = (p[0] + 0.12) * sd, y = p[1] - 0.12; k.turn((r, h) => shade(W.fend, 0.72 + 0.28 * abs(sin(h * 42))), arcPts(9, (f) => { const h = lerp(-0.24, 0.24, f), e = Math.sqrt(max(0, 1 - pow(abs(h) / 0.24, 3.2))); return [0.095 * e * (0.93 + 0.07 * abs(sin(h * 42))), h]; }), 7, x, y, p[2]); const r = up(t, cap(t) + 0.07, sd, 0); k.tube(W.lash, [[x, y + 0.23, p[2]], [r[0] + 0.105 * sd, r[1] - 0.06, p[2]], [r[0] + 0.07 * sd, r[1] + 0.012, p[2]], [r[0] - 0.1 * sd, r[1] + 0.012, p[2]], [r[0] - 0.135 * sd, r[1] - 0.2, p[2]]], 0.0115, 4); } }
  { const y = H.s(0) + HP + 0.2, z = tz(H.s(0) + HP) + 0.02; k.tube(C.iron, [[0, y - 0.05, z], [0, y + 0.42, z - 0.04], [0, y + 0.52, z - 0.14], [0, y + 0.5, z - 0.26]], 0.017, 7); k.ring(C.iron, [0, y + 0.47, z - 0.26], 0.025, 0.006, [1, 0, 0], 10, 4); lantern(k, 0, y + 0.02, z - 0.26, 1.45); }
  lantern(k, -0.62, yp(TP) + 0.08, H.zt(TP) - 0.08, 1.15); oar(k, [1.12, yd(0.45) + 0.1, H.zt(0.4)], [0.98, yd(0.7) + 0.32, H.zt(0.79)], 0);
}

// ================= 每一种船 =================
const SPEC = {
  sail: { L: 7.4, B: 1.2, tr: 0.6, sm: 0.74, sb: 1.24, ss: 0.92, D: 0.55, ov: 0.42, ra: 0.12 },
  ferry: { L: 12.4, B: 1.95, tr: 0.62, sm: 1.02, sb: 1.85, ss: 1.32, D: 0.7, ov: 0.75, ra: 0.2 },
  skiffA: { L: 5.2, B: 0.84, tr: 0.56, sm: 0.52, sb: 0.86, ss: 0.66, D: 0.34, ov: 0.26, ra: 0.1 },
  skiffB: { L: 5.4, B: 0.88, tr: 0.6, sm: 0.54, sb: 0.9, ss: 0.68, D: 0.34, ov: 0.3, ra: 0.1 },
  plume: { L: 8.0, B: 1.52, tr: 0.68, sm: 2.12, sb: 3.42, ss: 2.62, D: 0.8, ov: 1.35, ra: 0.4 },
};
function draw(kind, lod) {
  const G = { p: [], n: [], c: [], t: [], i: [] }, k = solidKit(G), H = hullOf(SPEC[kind]), near = lod === 0;
  if (kind === 'plume') dhow(k, H, lod); else hull(k, H, lod);
  if (kind === 'sail') {
    floor(k, H, lod, 0.22, 0.03, 0.72); foredeck(k, H, lod, 0.66, { fl: 0.22 });
    if (near) { ribs(k, H, [0.08, 0.15, 0.22, 0.29, 0.36, 0.43, 0.5, 0.57, 0.63]); stringer(k, H, 0.86, 0.03, 0.66, 14); }
    if (lod < 2) {
      thwart(k, H, 0.5, lod); thwart(k, H, 0.3, lod);
      for (const sd of [-1, 1]) {   // 船尾两边的长座 + 软垫
        const y = 0.52, n = lod ? 3 : 8, T = (i) => lerp(0.03, 0.27, i / n);
        for (let j = 0; j < (lod ? 1 : 3); j++) { const w = lod ? 0.36 : 0.115; k.surf([C.oak, C.oak3, C.oak2][j], n, 1, (i, q) => [sd * (H.half(T(i), y) - 0.04 - (j + q) * w + (q ? 0.006 : 0)), y, H.zt(T(i))], () => [0, 1, 0]); }
        k.sweep(C.oak2, arcPts(n, (f) => [sd * (H.half(lerp(0.03, 0.27, f), y) - 0.395), y - 0.03, H.zt(lerp(0.03, 0.27, f))]), [1, 0, 0], 0.025, 0.07);
        const zc = H.zt(0.16); cushion(k, sd * (H.half(0.16, y) - 0.23), y, zc, 0.3, 0.72, lod, -sd * 0.12);
        fender(k, H, 0.3, sd, lod); if (near) fender(k, H, 0.52, sd, lod);
      }
      rudder(k, H, lod);
      const bz = H.P(1, 1)[2], by = H.s(1) + 0.05; k.tube(C.mast, [[0, by - 0.02, bz - 0.95], [0, by + 0.05, bz], [0, by + 0.24, bz + 1.15]], (t) => 0.056 - 0.02 * t, lod ? 5 : 9); k.rod(C.ropeD, [0, by + 0.2, bz + 1.08], [0, 0.35, bz - 0.12], 0.011, 0.011, 3);
      if (near) {
        k.turn(C.gold, [[0, -0.05], [0.045, -0.05], [0.045, 0.03], [0.028, 0.05], [0, 0.07]].map(([a, b]) => [a, b]), 10, 0, by + 0.235, bz + 1.13); k.ring(C.gold, [0, by + 0.05, bz + 0.03], 0.066, 0.014, [0, 0.15, 1], 12, 5);
        const hy = H.s(0.75) + 0.05, hz = H.zt(0.76); k.rbox(C.oak2, 0, hy, hz, 0.5, 0.09, 0.44, { b: 0.012 }); k.rbox(C.deck, 0, hy + 0.05, hz, 0.42, 0.03, 0.36, { b: 0.008 }); k.ring(C.gold, [0, hy + 0.07, hz - 0.1], 0.03, 0.007, [0, 1, 0.3], 10, 4); for (const x of [-0.13, 0.13]) k.rbox(C.gold, x, hy + 0.068, hz + 0.15, 0.03, 0.008, 0.08, { b: 0.002 });
        anchor(k, 0.3, H.s(0.84) + 0.02, H.zt(0.82), 0.72); coil(k, -0.24, H.s(0.84) + 0.02, H.zt(0.83), 0.13, 0.013); for (const sd of [-1, 1]) { cleat(k, sd * (H.b(0.88) - 0.12), H.s(0.88) + 0.015, H.zt(0.88), sd * 0.4); const e = H.P(0.045, 1); cleat(k, sd * e[0], e[1] + 0.03, e[2], sd * -0.15); cleat(k, sd * H.P(0.42, 1)[0], H.s(0.42) + 0.03, H.zt(0.42), 0); }
        coil(k, 0.3, 0.215, H.zt(0.42), 0.17, 0.014); bucket(k, -0.42, 0.215, H.zt(0.41), 0.95); scroll(k, H);
        const e = H.P(0, 1); k.rod(C.mast, [e[0] * 0.62, e[1] + 0.05, e[2] + 0.02], [e[0] * 0.62, e[1] + 1.0, e[2] - 0.14], 0.014, 0.01, 6); k.surf((i, j) => (j < 1 || j > 3 ? C.goldC : C.canvasI), 8, 4, (i, j) => [e[0] * 0.62 + 0.05 * sin(i * 0.9) * (i / 8), e[1] + 0.98 - j * 0.085 - 0.012 * i - 0.02 * sin(i * 0.9), e[2] - 0.14 - i * 0.075 + (1 - j / 4) * -0.02], () => [1, 0, 0]);   // 船尾小旗
        lantern(k, -e[0] * 0.62, e[1] + 0.09, e[2] + 0.02, 1.05);
      }
    }
    const bz = H.P(1, 1)[2]; rig(k, H, lod, { z: H.zt(0.6), top: 7.5, boom: 1.62, foot: 3.15, y0: 0.2, crest: 0.52, jib: [[bz + 1.1, 1.52, 6.7, 1.35, 1.5], [bz - 0.05, 1.42, 5.1, 0.95, 1.45]] });
  } else if (kind === 'ferry') {
    floor(k, H, lod, 0.42, 0.03, 0.78); foredeck(k, H, lod, 0.74, { fl: 0.42 });
    if (near) { ribs(k, H, arcPts(12, (f) => lerp(0.05, 0.71, f))); stringer(k, H, 0.86, 0.03, 0.72, 18); }
    if (lod < 2) {
      for (const t of [0.4, 0.49, 0.65]) { const y = 0.86, hw = H.half(t, y) - 0.05, z = H.zt(t); thwart(k, H, t, lod, { y, w: 0.42 }); for (const sd of [-1, 1]) cushion(k, sd * hw * 0.52, y + 0.016, z, hw * 0.86, 0.38, lod); if (near) for (const sd of [-1, 1]) k.sweep(C.dark, [[sd * hw * 0.55, 0.42, z], [sd * hw * 0.52, 0.65, z], [sd * hw * 0.55, y - 0.02, z]], [0, 0, 1], 0.05, 0.06); }
      for (const sd of [-1, 1]) {   // 船尾遮阳篷下的长椅（带靠背、软垫）
        const y = 0.88, n = lod ? 3 : 8, T = (i) => lerp(0.05, 0.33, i / n), ns = lod ? 1 : 4, w = 0.46 / ns;
        for (let j = 0; j < ns; j++) k.surf([C.oak, C.oak3, C.oak2, C.oak3][j], n, 1, (i, q) => [sd * (H.half(T(i), y) - 0.05 - (j + q) * w + (q ? 0.008 : 0)), y, H.zt(T(i))], () => [0, 1, 0]);
        k.sweep(C.oak2, arcPts(n, (f) => [sd * (H.half(lerp(0.05, 0.33, f), y) - 0.51), y - 0.04, H.zt(lerp(0.05, 0.33, f))]), [1, 0, 0], 0.03, 0.09);
        for (const t of [0.11, 0.19, 0.27]) cushion(k, sd * (H.half(t, y) - 0.29), y, H.zt(t), 0.4, 0.86, lod, -sd * 0.1);
        for (const t of [0.24, 0.45, 0.62]) fender(k, H, t, sd, lod);
        // 绳栏杆：金头木柱 + 两道垂下来的绳
        const ps = [0.36, 0.44, 0.52, 0.6, 0.68, 0.76].map((t) => { const p = H.P(t, 1); return [p[0] * sd, p[1], p[2]]; }); ps.forEach((p) => { k.rod(C.cream, p, [p[0], p[1] + 0.52, p[2]], 0.024, 0.02, lod ? 4 : 7); if (near) k.ball(C.gold, p[0], p[1] + 0.55, p[2], 0.036, 0.042, 0.036, 8); });
        for (let i = 0; i < ps.length - 1; i++) for (const h of near ? [0.48, 0.26] : [0.48]) k.tube(C.rope, catenary([ps[i][0], ps[i][1] + h, ps[i][2]], [ps[i + 1][0], ps[i + 1][1] + h, ps[i + 1][2]], 0.07, near ? 6 : 2), 0.015, near ? 5 : 3, { caps: false });
      }
      rudder(k, H, lod); if (near) { volute(k, H, 1.7); scroll(k, H); }
      for (const [x, z, y] of [[0, H.zt(0.35) - 0.12, 2.43], [0, H.zt(0.045) + 0.35, 2.43]]) lantern(k, x, y, z, 1.35, lod);
      for (const sd of [-1, 1]) { const t = 0.84, p = H.P(t, 1); k.rod(C.iron, [p[0] * sd * 0.8, p[1], p[2]], [p[0] * sd * 0.8, p[1] + 0.75, p[2]], 0.026, 0.02, near ? 7 : 4); lantern(k, p[0] * sd * 0.8, p[1] + 0.75, p[2], 1.5, lod); }
      if (near) { coil(k, 0.4, H.s(0.82) + 0.02, H.zt(0.8), 0.24, 0.022); anchor(k, -0.45, H.s(0.82) + 0.03, H.zt(0.8), 1.2); for (const sd of [-1, 1]) { cleat(k, sd * (H.b(0.9) - 0.15), H.s(0.9) + 0.02, H.zt(0.9), sd * 0.4, 1.5); const e = H.P(0.03, 1); cleat(k, sd * e[0], e[1] + 0.03, e[2], 0, 1.5); } bucket(k, -1.0, 0.43, H.zt(0.56), 1.1); }
    }
    if (lod < 3) {
    // 遮阳篷：六根柱 + 拱起来的条纹布 + 波浪形垂边
    const t0 = 0.045, t1 = 0.35, yT = 2.55, nx = near ? 8 : lod === 1 ? 4 : 2, ns = near ? 12 : 6, X = (t) => H.b(t) * 0.99, top = (f, u) => { const t = lerp(t0, t1, f), x = (u * 2 - 1) * X(t); return [x, yT + 0.34 * (1 - pow(abs(u * 2 - 1), 2.2)) + 0.03 * sin(f * PI), H.zt(t)]; };
    for (let i = 0; i < ns; i++) { const c = i % 2 ? C.canvas : C.canvasI; k.surf(c, 1, nx, (a, b) => top((i + a) / ns, b / nx), () => [0, 1, 0]); for (const sd of [0, 1]) k.surf(c, near ? 4 : 1, 1, (a, b) => { const p = top((i + a / (near ? 4 : 1)) / ns, sd); return [p[0] * 1.012, p[1] - (b ? 0.11 + 0.09 * (near ? sin((a / 4) * PI) : 0.7) : 0), p[2]]; }, () => [sd ? 1 : -1, 0, 0]); }
    for (const f of [0, 1]) k.surf((i) => (i % 2 ? C.canvas : C.canvasI), nx * 2, 1, (a, b) => { const p = top(f, a / (nx * 2)); return [p[0], p[1] - (b ? 0.16 : 0), p[2] + (f ? 0.012 : -0.012)]; }, () => [0, 0, f ? 1 : -1]);
    for (const f of [0, 0.5, 1]) for (const u of [0, 1]) { const p = top(f, u), t = lerp(t0, t1, f), r = H.P(t, 1); k.tube(C.cream, [[r[0] * (u ? 1 : -1), r[1], r[2]], [p[0], p[1], p[2]]], near ? 0.03 : 0.035, near ? 8 : lod === 1 ? 4 : 3, { caps: false }); if (near) { k.ball(C.gold, p[0], p[1] + 0.05, p[2], 0.045, 0.055, 0.045, 8); k.turn(C.gold, [[0.03, 0], [0.045, 0.01], [0.045, 0.04], [0.03, 0.05]], 8, r[0] * (u ? 1 : -1), r[1] + 0.03, r[2]); } }
    }
    if (lod === 2) for (const t of [0.4, 0.49, 0.65]) k.rbox(C.canvasI, 0, 0.9, H.zt(t), H.half(t, 0.9) * 1.8, 0.06, 0.42, { b: 0 });
    const bz = H.P(1, 1)[2]; rig(k, H, lod, { z: H.zt(0.57), top: 11.2, boom: 3.25, foot: 4.3, y0: 0.4, crest: 0.8, flag: 1.7, jib: [[bz - 0.02, 2.15, 9.9, 2.0, 2.5]] });
  } else if (kind !== 'plume') {
    const A = kind === 'skiffA'; floor(k, H, lod, 0.2, 0.03, 0.95);
    if (near) { ribs(k, H, [0.12, 0.21, 0.3, 0.39, 0.48, 0.57, 0.66, 0.75, 0.83]); stringer(k, H, 0.84, 0.04, 0.86, 16); }
    if (lod < 2) {
      const yb = thwart(k, H, 0.4, lod); thwart(k, H, 0.63, lod); const ys = thwart(k, H, 0.13, lod, { y: H.s(0.13) - 0.2, w: 0.5 });
      { const t = 0.86, y = H.s(t) - 0.13, n = 5; k.surf(C.oak3, n, 2, (i, j) => { const q = lerp(0.8, 0.965, i / n); return [(j - 1) * (H.half(q, y) - 0.03), y, H.zt(q)]; }, () => [0, 1, 0]); }   // 船头小三角座
      const hw = H.half(0.13, ys) - 0.06; cushion(k, 0, ys, H.zt(0.13), hw * 1.86, 0.42, lod);
      oar(k, [-0.3, yb + 0.03, -1.55], [-0.22, yb + 0.05, 1.42], lod); oar(k, [0.33, yb + 0.03, -1.5], [0.2, yb + 0.05, 1.47], lod);
      for (const sd of [-1, 1]) { fender(k, H, 0.3, sd, lod); if (near) { fender(k, H, 0.6, sd, lod); oarlock(k, H, 0.5, sd); } }
      if (near) {
        volute(k, H, 0.85); scroll(k, H); const e = H.P(0, 1); lantern(k, e[0] * 0.55, e[1] + 0.05, e[2] + 0.03, 0.9); coil(k, 0, H.s(0.86) - 0.125, H.zt(0.875), 0.11, 0.011); for (const sd of [-1, 1]) { const q = H.P(0.9, 1); cleat(k, sd * q[0], q[1] + 0.03, q[2], sd * 0.5, 0.8); } { const y = H.s(1) - 0.14, z = H.P(1, 0.88)[2] + 0.06; k.rod(C.gold, [0, y, z], [0, y, z + 0.05], 0.012, 0.01, 6); k.ring(C.gold, [0, y - 0.034, z + 0.052], 0.04, 0.009, [1, 0, 0], 12, 5); }
        if (A) { basket(k, 0.24, 0.215, H.zt(0.27), 0.35); bucket(k, -0.3, 0.215, H.zt(0.52), 0.8); k.surf((i, j) => (j === 0 || j === 5 ? C.goldC : C.canvasI), 10, 5, (i, j) => { const x = (i / 10 - 0.5) * (H.half(0.4, yb) * 1.1), d = (j / 5 - 0.5) * 0.46, w = 0.135; return [x + 0.12, yb + 0.012 - (abs(d) > w ? (abs(d) - w) * 1.4 : 0) + 0.006 * sin(i * 1.9 + j), H.zt(0.4) + Math.sign(d) * min(abs(d), w + 0.012)]; }, (p) => [0, 1, (p[2] - H.zt(0.4)) * 6]); }   // 搭在座板上的毯子
        else { const y = yb + 0.09, a = [0.02, y, -1.35], b = [0.05, y + 0.03, 1.75]; k.tube(C.mast, [add(a, [0, 0, -0.35]), add(b, [0, 0, 0.3])], 0.03, 8); k.tube(C.canvas, arcPts(18, (f) => { const p = add(a, sub(b, a), f); return [p[0] + 0.05, p[1] + 0.02 + 0.008 * sin(f * 40), p[2]]; }), (t) => 0.062 + 0.016 * sin(t * 47) * sin(t * PI) - 0.03 * pow(abs(t * 2 - 1), 6), 10, { squash: [0.8, 1.15] }); k.tube(C.canvasI, arcPts(3, (f) => [0.055, y + 0.022, lerp(-0.5, -0.2, f)]), 0.078, 10, { caps: false, squash: [0.8, 1.15] }); for (const z of [-1.0, -0.35, 0.3, 0.95, 1.5]) k.ring(C.rope, [0.045, y + 0.012, z], 0.078, 0.009, [0, 0, 1], 12, 4); coil(k, -0.24, 0.215, H.zt(0.3), 0.14, 0.013); }
      }
    }
  }
  // 船舱里越往下越暗（接触阴影）；渡船缩成 1/1.7（地图里渡船的倍率是 1.7）
  k.fade(0.15, H.sm, 0.72, 0, (x, y, z) => { const t = H.tz(z); return t > 0.02 && t < 0.95 && y > 0.1 && y < H.sm && abs(x) < H.half(min(0.95, max(0.02, t)), max(0.12, y)) - 0.012; });
  const sc = kind === 'ferry' ? 1 / 1.7 : 1, g = new THREE.BufferGeometry(), P = new Float32Array(G.p); if (sc !== 1) for (let i = 0; i < P.length; i++) P[i] *= sc;
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(G.n), 3)); g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(G.c), 3)); g.setAttribute('aTk', new THREE.BufferAttribute(new Float32Array(G.t), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(G.i), 1));
  return g;
}

function mooring(kind, lod) {
  const G = { p: [], n: [], c: [], t: [], i: [] }, k = solidKit(G), g = [12, 7, 4, 3][lod];
  if (kind === 'pile') {   // 木桩：桩身 + 三道铁箍 + 缠几圈的绳 + 金色桩帽；y＝0 是水面
    k.turn((r, h) => (h < 0.12 ? shade(C.dark, 0.5) : h < 0.4 ? shade(C.dark, 0.8) : C.oak2), [[0.15, -1.6], [0.15, 0.1], [0.148, 0.12], [0.146, 0.38], [0.145, 0.42], [0.14, 1.5]], g, 0, 0, 0);
    if (lod < 3) k.turn(C.gold, [[0.155, 1.44], [0.165, 1.46], [0.165, 1.5], [0.12, 1.57], [0.05, 1.63], [0, 1.65]], g, 0, 0, 0); else k.disc(C.gold, [0, 1.5, 0], 0.14, [0, 1, 0], 3);
    if (lod < 2) for (const h of [0.55, 1.34]) k.turn(C.iron, [[0.143, h - 0.03], [0.156, h - 0.028], [0.156, h + 0.028], [0.143, h + 0.03]], g, 0, 0, 0);
    if (lod === 0) { for (const h of [0.55, 1.34]) for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; k.ball(C.gold, cos(a) * 0.157, h, sin(a) * 0.157, 0.014, 0.014, 0.014, 6); } k.tube(C.rope, arcPts(52, (f) => { const a = f * PI * 2 * 4; return [cos(a) * 0.165, 1.02 + f * 0.13, sin(a) * 0.165]; }), 0.018, 5); k.tube(C.rope, arcPts(8, (f) => [0.165 + 0.02 * sin(f * 6), 1.03 - f * 0.3, 0.02 * sin(f * 9)]), 0.016, 5); } else if (lod === 1) k.turn(C.rope, [[0.14, 1.0], [0.178, 1.02], [0.178, 1.14], [0.14, 1.16]], g, 0, 0, 0);
  } else if (kind === 'ring') {   // 墙上的铁环：底座朝 +z
    if (lod < 2) { k.rbox(C.iron, 0, 0, 0.015, 0.2, 0.2, 0.03, { b: lod ? 0 : 0.006 }); k.rod(C.iron, [0, 0.03, 0.02], [0, 0.03, 0.09], 0.02, 0.018, g > 7 ? 7 : 4); k.ring(C.iron, [0, -0.07, 0.085], 0.1, 0.014, [0, 0.12, 1], lod ? 8 : 16, lod ? 3 : 6); if (!lod) for (const x of [-0.075, 0.075]) for (const y of [-0.075, 0.075]) k.ball(C.gold, x, y, 0.032, 0.012, 0.012, 0.008, 6); } else k.rbox(C.iron, 0, -0.04, 0.04, 0.12, 0.2, 0.04, { b: 0 });
  } else if (kind === 'hitch') {   // 套在广场系船柱上的绳圈：绕三圈，半径 1（map.js 照柱子的粗细放大），圈的下面那道在 y＝0
    if (lod === 0) k.tube(C.rope, arcPts(66, (f) => { const a = f * PI * 6; return [cos(a) * (1 + 0.05 * sin(f * 9)), f * 0.42 + 0.05 * sin(a * 0.5 + 1), sin(a) * (1 + 0.05 * sin(f * 9))]; }), 0.082, 6);
    else k.turn(C.rope, [[0.95, -0.08], [1.08, 0.02], [1.08, 0.42], [0.95, 0.5]], g, 0, 0.0, 0);
  } else if (kind === 'bend') k.tube(C.rope, arcPts([7, 4, 2, 1][lod], (f) => { const a = f * 1.22; return [0, 0.10 * (cos(a) - 1), 0.10 * sin(a)]; }), lod ? 0.018 : 0.016, [6, 3, 3, 3][lod], { caps: false });   // 缆绳翻过石头边的弯头：从平的 +z 弯到往下 70 度，半径 10 公分
  else k.tube(C.rope, arcPts([12, 6, 3, 1][lod], (f) => [0, -4 * 0.13 * f * (1 - f), f]), lod ? 0.018 : 0.016, [6, 3, 3, 3][lod], { caps: false });   // 缆绳：从 (0,0,0) 到 (0,0,1)，中间垂 0.13 m
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(new Float32Array(G.p), 3)); o.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(G.n), 3)); o.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(G.c), 3)); o.setAttribute('aTk', new THREE.BufferAttribute(new Float32Array(G.t), 3)); o.setIndex(new THREE.BufferAttribute(new Uint32Array(G.i), 1));
  return o;
}

export const BOAT_LEN = { sail: SPEC.sail, ferry: SPEC.ferry, skiffA: SPEC.skiffA, skiffB: SPEC.skiffB, plume: SPEC.plume };
export const BOAT_KINDS = ['sail', 'ferry', 'skiffA', 'skiffB', 'plume'];
export const PAINTS = ['#2A4E93', '#1F7C82', '#A83A3A', '#6A559E', '#3B7A57', '#4F86BE'];   // 王蓝、湖绿、砖红、紫藤、林绿、天蓝
export function boatGeo() { const geo = {}; for (const n of BOAT_KINDS) geo[n] = [0, 1, 2, 3].map((l) => draw(n, l)); for (const n of ['pile', 'ring', 'line', 'hitch', 'bend']) geo[n] = [0, 1, 2, 3].map((l) => mooring(n, l)); return geo; }   // 只算形状（另外一条线可以先算好，见 geow.js）
export function buildBoatKit(TK, geo = boatGeo()) {
  const mat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.7, side: THREE.DoubleSide, emissive: '#000000' });
  mat.userData.sail = { value: 0.14 }; mat.userData.lamp = { value: 0.25 }; mat.userData.sailT = { value: 0 };   // 帆布透多少光、船灯多亮（map.js 照时间改）
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSailGlow = mat.userData.sail; sh.uniforms.uBoatLamp = mat.userData.lamp; sh.uniforms.uSailT = mat.userData.sailT;
    matCodes(sh, TK, { inst: 'bInst' });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCol;\nvarying vec3 vCol2;\nvarying float vBy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCol2 = aCol; vBy = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol2;\nvarying float vBy;\nuniform float uSailGlow, uBoatLamp, uSailT;')
      // 漆色（每艘自己的颜色）只染「漆」和「彩帆」；水线附近湿湿的：暗一点、亮一点反光
      .replace('#include <color_fragment>', '#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_BATCHING_COLOR)\nvec3 bInst = vColor.rgb;\n#ifdef USE_COLOR_ALPHA\n' + fadeGLSL('vColor.a') + '\n#endif\n#else\nvec3 bInst = vec3(0.03, 0.08, 0.29);\n#endif\ndiffuseColor.rgb *= vCol2 * mix(0.55, 1.0, smoothstep(-0.02, 0.2, vBy));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(0.55, 1.0, smoothstep(0.02, 0.2, vBy));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float bm = floor(vMc.z + 0.5); if (bm == 7.0 || bm == 10.0) totalEmissiveRadiance += diffuseColor.rgb * uSailGlow; else if (bm == 12.0) totalEmissiveRadiance += diffuseColor.rgb * uBoatLamp; }')
      // 太阳在帆的另一面：光从布里透过来，暖暖的（黄昏才开）
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n{ float bm = floor(vMc.z + 0.5); if (uSailT > 0.0 && (bm == 7.0 || bm == 10.0)) reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * directionalLights[ 0 ].color * vec3(1.0, 0.80, 0.52) * (uSailT * max(0.0, -dot(normal, directionalLights[ 0 ].direction))); }\n#endif');
  };
  mat.customProgramCacheKey = () => 'boat61-3';
  return { geo, mat, tris: (n, l) => geo[n][l].index.count / 3 };
}
