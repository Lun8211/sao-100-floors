// face3.js — 王的脸「蜻蜓王」（2026-12-27 层主四选一挑中）：两颗宝石一样的大複眼在头顶靠近、往两边斜；中间是鼓起的月白额板（玉石＋金月牙）、两片面甲一样的脸颊；嘴是两片像花瓣的玉白大颚，吼的时候往左右打开，里面透玉绿的光
//   用法：import { face } 来自 './face3.js';   在 build(k) 里叫 face(k)；不用自己包 k.on（全部跟着「頭」）
//   张嘴：外壳档要多接两处 —— EXTRA 最后面加 ...JAW；tick 第一行加 jaw(turn, bone)。大颚就会照「下巴」那根骨头的角度往左右打开；没接也不会坏，只是大颚不动
//   o.slots：我用的颜色号码照 king_f.js 的 TINTS（4 淡玉青、5 暖月白、7 亮金、10 深青、11 翡翠、12 亮翠、13 淡玉、14 淡金、15 奶白）；别的外壳档要用就给 16 个数字对照
//   o.eye(k, s, { C, E, dirOf })：给了就不做我的複眼，改用你的。s＝1 左／-1 右；C＝眼球中心；E(方向, 几倍大)＝眼睛表面的点；dirOf(x, y)＝从眼睛正中心往外 x、y 弧度的方向
//   会单独亮的：複眼、嘴里的光、触角尖、额头玉石＝k.lit 的 1 号（跟翅膀眼纹一起）；其他＝0 号
import { PI, sin, cos, abs, min, max, hypot, sqrt, TAU, cl, ss, add, sub, lerp, g2, curve, tools } from './c_head.js';
import { mix, nrm, crs } from './forest.js';
const key = (T, v) => { for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const a = T[max(0, i - 2)], b = T[i - 1], c = T[i], d = T[min(T.length - 1, i + 1)], h = c[0] - b[0], t = (v - b[0]) / h, m0 = (c[1] - a[1]) / max(1e-6, c[0] - a[0]) * h, m1 = (d[1] - b[1]) / max(1e-6, d[0] - b[0]) * h; return b[1] * (2 * t ** 3 - 3 * t * t + 1) + m0 * (t ** 3 - 2 * t * t + t) + c[1] * (3 * t * t - 2 * t ** 3) + m1 * (t ** 3 - t * t); } return T[T.length - 1][1]; };

// 大颚和下巴自己的转轴（原来的 左颚／右颚 转轴在下面外侧，照它转根部会翻出来交叉）
const PIV = [['玉颚左', [0.30, 9.00, 9.90], [-0.35, 0, 1]], ['玉颚右', [-0.30, 9.00, 9.90], [-0.35, 0, -1]], ['玉颚下', [0, 7.10, 8.90], [1, 0, 0]]];
export const JAW = PIV.map(([name, at, ax]) => ({ name, on: '頭', at: [...at], ax, w: 0 }));
export function jaw(turn, bone) { const q = bone('下巴').quaternion, a = 2 * Math.atan2(q.x, q.w), g = ss(0.17, 0.58, a); turn('玉颚左', 0.72 * g); turn('玉颚右', 0.72 * g); turn('玉颚下', 0.50 * g); }

export function face(k, o = {}) {
  const { M, TN, paint, tris, sheet, ball } = tools(k, o), smooth = (u, v) => [0.02 + 0.10 * u, 0.12 * v], lit = k.lit || ((c, fn) => fn());   // 纹路座标给很小＝光滑，不长叶脉也不长鳞
  // 一条扁扁鼓起来的线
  const strip = (L, w, tone, up, kd = 'petal') => { const P = [], N = [], U = [], I = [], T = [], v0 = M.P.length / 3, n = L.length - 1; L.forEach((p, i) => { const t = nrm(sub(L[min(n, i + 1)], L[max(0, i - 1)])), z = typeof up === 'function' ? up(p, i / n) : up, x = nrm(crs(t, z)), r = w(i / n); for (const q of [-1, 0, 1]) { P.push(...add(add(p, x, r * q), z, q ? 0 : r * 0.45)); N.push(...nrm(add(z, x, q * 0.6))); U.push(0.05, 0.05); T.push(TN(tone)); } if (i) { const a = i * 3; for (const j of [0, 1]) I.push(a + j - 3, a + j - 2, a + j + 1, a + j - 3, a + j + 1, a + j); } }); M.use(kd, 128); tris(P, N, U, I); paint(v0, T.length, (i) => (kd === 'gold' ? tone : T[i])); };
  const petal = (C, W, up, nv, tone, cup = 0.25, nu = 4) => { M.use('petal', 128); const fr = (v) => { const p = C(cl(v)), t = nrm(sub(C(min(1, v + 0.02)), C(max(0, v - 0.02)))), x = nrm(crs(t, up)); return [p, x, crs(x, t)]; }; sheet((u, v) => { const [p, x, z] = fr(v), q = 2 * u - 1, h = W(cl(v)); return add(add(p, x, q * h), z, h * cup * (1 - q * q)); }, nu, nv, () => up, smooth, (u, v) => TN(tone(cl(v), abs(2 * u - 1)))); };
  const lance = (w, p = 0.8) => (v) => w * max(0.02, sin(PI * min(0.999, 0.05 + 0.95 * v) ** p)) ** 0.85, line = (Q, m = 4) => { const L = curve(Q.map((p) => [...p, 0]), m); return (v) => { const x = cl(v) * (L.length - 1), j = min(L.length - 2, Math.floor(x)); return lerp(L[j], L[j + 1], x - j).slice(0, 3); }; };
  const HD = k.HEAD || [0, 0, 0], has = (n, q) => { try { k.at(n); return n; } catch (e) { void e; return q; } }; JAW.forEach((e, i) => { e.at = PIV[i][1].map((v, c) => v + HD[c]); });   // 头搬到哪，转轴就跟到哪
  const WH = 4.86;   // 月白的底色（压暗一成，窗光照到才不会死白）

  // ═════════ 额板：一块鼓起来的光滑盾 ═════════
  const Y0 = 8.35, Y1 = 11.75, WI = [[0, 0.05], [0.10, 0.42], [0.26, 0.92], [0.42, 1.12], [0.58, 0.98], [0.76, 0.64], [0.90, 0.40], [1, 0.12]], ZI = [[0, 10.05], [0.15, 10.38], [0.40, 10.62], [0.62, 10.48], [0.82, 9.98], [1, 9.25]];
  const F = (X, Y) => [X * key(WI, Y), mix(Y0, Y1, Y), key(ZI, Y) - (0.35 * X * X + 0.75 * X ** 4) * (0.35 + 0.75 * key(WI, Y)) + 0.09 * g2(X, 0, 0.16) * ss(0.5, 0.15, Y)], nF = (X, Y) => { const e = 0.01, n = nrm(crs(sub(F(X + e, Y), F(X - e, Y)), sub(F(X, min(1, Y + e)), F(X, max(0, Y - e))))); return n[2] < 0 ? n.map((v) => -v) : n; }, onF = (X, Y, g) => add(F(X, Y), nF(X, Y), g);
  // 脸颊：像面甲的一片，从额板下面往外包着眼睛、往下收成尖下巴
  const inn = line([[0.10, 8.95, 10.20], [0.46, 8.42, 10.32], [0.58, 7.75, 10.12], [0.34, 7.10, 9.78], [0.05, 6.36, 9.46]]), outr = line([[0.95, 9.75, 9.85], [2.05, 9.15, 9.30], [2.32, 8.20, 8.55], [1.60, 7.20, 8.35], [0.40, 6.30, 9.05]]), chk = (s, u, v, g = 0) => { const p = lerp(inn(v), outr(v), u), n = nrm([0.45, -0.10, 0.88]), q = add(p, n, 0.34 * max(0, sin(PI * u)) ** 0.8 * sin(PI * cl(0.12 + 0.80 * v)) ** 0.7 + g); return [q[0] * s, q[1], q[2]]; };
  // 複眼的形状：顶上往中间靠、下面往外斜
  const eyeOf = (s) => { const C = [2.52 * s, 9.98, 6.95], R = [2.02, 2.72, 2.72], ax = nrm([0.52 * s, 0.10, 0.85]), X = nrm(crs([0, 1, 0], ax)), Y = crs(ax, X); return { C, E: (d, q = 1) => { const y = d[1], w = 1 - 0.20 * max(0, -y) ** 1.6 - 0.10 * max(0, y) ** 2; return [C[0] + d[0] * R[0] * w * q + s * (0.42 * max(0, -y) ** 1.3 - 1.18 * max(0, y) ** 1.6), C[1] + y * R[1] * q, C[2] + d[2] * R[2] * w * q - 0.55 * max(0, y) ** 2 - 0.30 * max(0, -y)]; }, dirOf: (x, y) => { const th = hypot(x, y), q = th < 1e-6 ? 0 : sin(th) / th; return add(add(ax.map((v) => v * cos(th)), X, x * q), Y, y * q); } }; };

  k.on('頭', () => {
    lit(0, () => { M.use('skin', 128); sheet((u, v) => F(2 * u - 1, v), 12, 12, () => [0, 0, 1], smooth, (u, v) => { const X = abs(2 * u - 1); return TN(WH + 0.15 * g2(X, 0, 0.5) - 0.35 * ss(0.65, 1, X)); }); });
    // 后脑：接脖子的一颗圆圆的头壳
    lit(0, () => { M.use('skin', 128); sheet((u, v) => { const a = u * TAU, b = (0.02 + 0.96 * v) * PI, w = 1 - 0.25 * max(0, -cos(b)) ** 1.3; return [sin(b) * cos(a) * 2.05 * w, 9.35 + cos(b) * 2.75, 6.60 + sin(b) * sin(a) * 2.45 * w]; }, 12, 8, (p) => [p[0], p[1] - 9.35, p[2] - 6.6], smooth, (u, v) => TN(WH - 0.7 * v)); });
    for (const s of [1, -1]) {
      const { C, E, dirOf } = eyeOf(s), nE = (d) => nrm(sub(E(d, 1.05), E(d, 1)));
      if (o.eye) o.eye(k, s, { C, E, dirOf }); else {
        // ═════════ 複眼：细六角格，下玉绿、中间青翠、顶上一点金；暗金的格线；每一格里一点光 ═════════
        M.use('gold', 120); sheet((u, v) => { const a = u * TAU, b = v * 2.0; return E(dirOf(cos(a) * b, sin(a) * b), 0.978); }, 16, 6, (p) => sub(p, C), smooth);
        const P = [], N = [], U = [], I = [], T = [], GP = [], GN = [], GU = [], GI = [], h = 0.128, sq3 = sqrt(3), hx = -0.42 * s, hy = 0.62;
        for (let j = -17; j <= 17; j++) for (let i = -17; i <= 17; i++) {
          const x = h * sq3 * (i + 0.5 * (abs(j) % 2)), y = h * 1.5 * j, th = hypot(x, y); if (th > 1.90) continue; const d0 = dirOf(x, y), c = E(d0), n0 = nE(d0); if (c[2] < 5.1) continue;
          const up = cl(0.5 + 0.5 * d0[1]), rim = ss(1.05, 1.75, th), f9 = abs(sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1, u9 = up + 0.05 * (f9 - 0.5), base = u9 < 0.47 ? mix(1.72, 2.62, ss(0.06, 0.47, u9)) - 0.15 * rim : key([[0.47, 11.95], [0.62, 12.15], [0.74, 12.60], [0.87, 13.35], [1, 14.1]], min(1, u9)) - 0.22 * rim * ss(0.85, 0.6, up), o0 = P.length / 3;
          for (let q = 0; q < 6; q++) { const a = (q + 0.5) / 6 * TAU, e = add(E(dirOf(x + cos(a) * h * 0.940, y + sin(a) * h * 0.940)), n0, 0.012); P.push(...e); N.push(...nrm(add(n0, nrm(sub(e, c)), 0.38))); U.push(0.05, 0.05); T.push(TN(base + (u9 < 0.47 ? 0.16 : 0.34) * sin(a) - 0.05)); } I.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3, o0, o0 + 3, o0 + 5, o0 + 3, o0 + 4, o0 + 5);
          const hot = Math.exp(-((x - hx) ** 2 + (y - hy) ** 2) / 0.10), r = 0.100 * ss(0.12, 0.85, hot); if (r > 0.012) { const g0 = GP.length / 3; for (let q = 0; q < 6; q++) { const a = (q + 0.5) / 6 * TAU; GP.push(...add(E(dirOf(x + cos(a) * r, y + sin(a) * r)), n0, 0.030)); GN.push(...n0); GU.push(0, 0); } GI.push(g0, g0 + 1, g0 + 2, g0, g0 + 2, g0 + 3, g0, g0 + 3, g0 + 5, g0 + 3, g0 + 4, g0 + 5); }
        }
        lit(1, () => { const v0 = M.P.length / 3; M.use('petal', 128); tris(P, N, U, I); paint(v0, T.length, (i) => T[i]); M.use('glow', 200); tris(GP, GN, GU, GI); });
        // 一弯柔和的反光
        lit(1, () => strip(Array.from({ length: 11 }, (_, i) => { const a = mix(0.95, 2.15, i / 10), d = dirOf(cos(a) * 0.88 * -s, sin(a) * 0.88); return add(E(d), nE(d), 0.05); }), (t) => 0.006 + 0.085 * sin(PI * cl(t)) ** 0.9, 15, (p) => nrm(sub(p, C))));
      }
      // ═════════ 脸颊面甲：里外两条金边、两笔玉色纹 ═════════
      lit(0, () => { M.use('skin', 128); sheet((u, v) => chk(s, u, v), 8, 11, () => [0.35 * s, -0.1, 0.93], smooth, (u, v) => TN(WH + 0.08 - 0.50 * g2(u, 1, 0.25) - 0.20 * ss(0.70, 1, v))); });
      strip(Array.from({ length: 13 }, (_, i) => chk(s, 0.01, i / 12, 0.02)), (t) => 0.016 + 0.040 * sin(PI * cl(t)) ** 0.7, 215, [0.2 * s, 0, 0.98], 'gold'); strip(Array.from({ length: 13 }, (_, i) => chk(s, 0.985, i / 12, 0.03)), (t) => 0.016 + 0.045 * sin(PI * cl(t)) ** 0.7, 215, [0.6 * s, 0, 0.8], 'gold');
      lit(0, () => { for (const [u0, u1, v0, v1, w] of [[0.80, 0.30, 0.24, 0.52, 0.055], [0.74, 0.34, 0.40, 0.66, 0.040]]) strip(Array.from({ length: 8 }, (_, i) => { const t = i / 7; return chk(s, mix(u0, u1, t), mix(v0, v1, t ** 1.3), 0.025); }), (t) => 0.004 + w * sin(PI * cl(t) ** 0.7), 11.7, [0.35 * s, -0.1, 0.93]); });
      strip(Array.from({ length: 13 }, (_, i) => onF(0.97 * s, mix(0.04, 0.95, i / 12), 0.03)), (t) => 0.014 + 0.040 * sin(PI * cl(t)) ** 0.7, 215, [0.4 * s, 0, 0.9], 'gold');   // 额板的金边
      // 眼睛后面往后飘的长花瓣
      lit(0, () => { for (let i = 0; i < 9; i++) { const t = i / 8, a = mix(1.05, -1.05, t), p = [C[0] + s * (0.95 + 0.45 * cos(a) - 0.75 * max(0, sin(a)) ** 1.6), C[1] + sin(a) * 2.35, C[2] - 1.15 + 0.2 * sin(i * 2)], d = nrm([s * (0.92 - 0.15 * abs(t - 0.4)), 0.95 * sin(a) + 0.38, -0.95]), l = 3.9 + 1.5 * sin(PI * cl(0.15 + t * 0.7)) - 0.7 * (i % 2); k.sway((x, y, z) => 0.10 * cl(hypot(x - p[0], y - p[1], z - p[2]) / l), () => petal(line([p, add(add(p, d, l * 0.4), [0, 0.22, 0.10]), add(p, d, l * 0.75), add(add(p, d, l), [0, 0.45 - 0.5 * t, -0.25])]), lance(0.38, 0.72), nrm([s * 0.75, 0.35, 0.75]), 6, (v, e) => (i % 2 ? mix(3.8, 4.8, v) : mix(3.0, 4.7, v ** 0.8)) - 0.3 * e, 0.22, 2)); } });
      // ═════════ 触角：细细的一支往后弯，会轻轻晃，尖端一点光 ═════════
      { const Q = line([[0.50 * s, 11.45, 9.35], [1.25 * s, 12.75, 10.35], [2.95 * s, 13.75, 10.20], [5.05 * s, 13.75, 8.70], [6.90 * s, 12.80, 6.50]], 5), root = Q(0), sw = (x, y, z) => 0.028 * hypot(x - root[0], y - root[1], z - root[2]); k.sway(sw, () => { lit(0, () => { M.use('skin', 128); sheet((u, v) => { const p = Q(v), t = nrm(sub(Q(min(1, v + 0.02)), Q(max(0, v - 0.02)))), x = nrm(crs(t, [0, 0.3, 1])), y = crs(x, t), a = u * TAU, r = mix(0.105, 0.030, v ** 0.7); return add(add(p, x, cos(a) * r), y, sin(a) * r); }, 5, 15, (p) => sub(p, Q(cl((abs(p[0]) - 0.5) / 6.4))), smooth, (u, v) => TN(mix(4.7, 6.2, v))); }); lit(1, () => { M.use('glow', 200); ball(Q(1), 0.15, 6, 5); }); }); }
    }
    // ═════════ 额头：一颗玉石，下面托着金月牙；小王冠三支尖叶 ═════════
    { const p = onF(0, 0.50, 0.02), n = nF(0, 0.50), a = [1, 0, 0], b = crs(n, a); lit(1, () => { M.use('petal', 128); sheet((u, v) => { const q = u * TAU, h = v * PI / 2; return add(add(add(p, a, cos(q) * sin(h) * 0.20), b, sin(q) * sin(h) * 0.30), n, cos(h) * 0.17); }, 12, 4, () => n, smooth, (u, v) => TN(mix(13.2, 11.6, v))); }); strip(Array.from({ length: 13 }, (_, i) => { const q = i / 12 * TAU; return add(add(p, a, cos(q) * 0.235), b, sin(q) * 0.345); }), () => 0.042, 225, n, 'gold'); strip(Array.from({ length: 17 }, (_, i) => { const q = mix(-0.90, 0.90, i / 16) * PI * 0.70 - PI / 2, x = cos(q) * 0.62, y = 0.50 + (sin(q) * 0.66 + 0.02) / (Y1 - Y0); return onF(x / key(WI, y), y, 0.035); }), (t) => 0.010 + 0.105 * max(0, sin(PI * t)) ** 1.1, 235, n, 'gold'); }
    for (const [x, y0, y1, w, tl] of [[0, 11.20, 13.10, 0.30, 0], [0.44, 11.15, 12.60, 0.23, 0.34], [-0.44, 11.15, 12.60, 0.23, -0.34]]) { const Q = (v) => [x + tl * v * v, mix(y0, y1, v), 9.62 - 0.55 * v + 0.32 * sin(PI * v) - 0.25 * abs(x)], W = lance(w, 0.66), up = nrm([x * 0.5, 0.28, 0.95]); lit(0, () => petal(Q, W, up, 6, (v, q) => mix(WH + 0.1, 3.2, v ** 1.2) - 0.25 * q, 0.35)); for (const e of [1, -1]) strip(Array.from({ length: 8 }, (_, i) => add(add(Q(i / 7), [1, 0, 0], e * W(i / 7)), up, 0.02)), () => 0.026, 225, up, 'gold'); }
    // 喉咙：深处一团玉绿的光，嘴张开才看得到
    M.use('dark', 0); ball([0, 7.75, 9.15], [0.62, 0.95, 0.62], 8, 6); lit(1, () => { M.use('petal', TN(13)); ball([0, 7.75, 9.55], [0.42, 0.80, 0.26], 8, 6); M.use('glow', 200); ball([0, 7.80, 9.76], [0.07, 0.17, 0.06], 6, 4); });
  });
  // ═════════ 大颚：两片像花瓣的玉白，平常合起来，吼的时候往左右打开 ═════════
  const mw = (w) => (v) => w * max(0.03, sin(PI * min(0.999, 0.07 + 0.93 * v) ** 0.85)) ** 0.8;
  for (const s of [1, -1]) k.on(has(s > 0 ? '玉颚左' : '玉颚右', '頭'), () => { const Q = line([[0.26 * s, 9.10, 9.85], [0.35 * s, 8.35, 10.52], [0.29 * s, 7.45, 10.58], [0.05 * s, 6.55, 9.95]]), up = [0.38 * s, 0.05, 0.92]; lit(0, () => petal(Q, mw(0.40), up, 9, (v, q) => mix(WH + 0.15, 3.3, ss(0.35, 1, v)) - 0.25 * q, 0.5)); lit(1, () => petal((v) => add(Q(v), [0.02 * s, 0, -0.10]), mw(0.34), up, 6, () => 12.8, 0.45, 2)); strip(Array.from({ length: 10 }, (_, i) => add(Q(mix(0.05, 0.99, i / 9)), [0.10 * s, 0, 0.205 * sin(PI * cl(0.07 + 0.90 * i / 9))])), (t) => 0.008 + 0.034 * max(0, sin(PI * t)) ** 0.8, 220, up, 'gold'); });
  k.on(has('玉颚下', '頭'), () => lit(0, () => petal(line([[0, 7.70, 9.20], [0, 7.05, 9.62], [0, 6.50, 9.62], [0, 5.98, 9.30]]), lance(0.36, 0.60), [0, -0.12, 1], 7, (v, q) => mix(4.6, 3.1, v ** 1.3) - 0.25 * q, 0.35)));
}
