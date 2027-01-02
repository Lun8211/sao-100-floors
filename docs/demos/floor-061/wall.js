// 第 61 层 外墙的「身份」（2026-12-24）：每栋房子先抽一张身份证——墙是什么做的、什么颜色、木架哪种花样、门窗百叶配哪一套颜色……
//   墙上画的（map.js 的 facadeMaterial）和近处的真零件（parts.js）都读同一张身份证，走近走远才不会变样。
//   参考：迪南、圣马洛（花岗岩、切石）、科尔马（木架＋褪色粉刷）、圣米歇尔山小镇（石板瓦、木瓦片挂在楼上）
//   全部用算的：不加贴图、不加绘制次数；随机数一律用 fHash，不碰别人的随机数顺序
import * as THREE from 'three';

// ---- 调色盘（画面上的颜色；着色器里是一条长长的 uPal，按下面的顺序接起来）----
const STONE = ['#BFB7A9', '#CFBA92', '#C1ADA1', '#DBD3C5', '#B0B2B1', '#A69B8B', '#E1DBD0', '#C0A882'];   // 0 暖灰花岗岩 1 蜜色 2 偏粉 3 浅石灰石 4 青灰 5 深暖灰 6 刷过石灰的白 7 锈黄
const TRIM = ['#E5E0D5', '#DCCFB1', '#C5C0B5', '#CFC2B8', '#9C9993', '#E2D9C1'];                              // 窗框、线脚、转角石：白石、蜜色、灰、粉、深花岗岩、奶油色油漆
const WOOD = ['#6B5341', '#8D877C', '#744535', '#61564B', '#7C5F43', '#4A5966'];                              // 木架：深褐、银灰（晒老的橡木）、暗红褐、黑褐、赭褐、灰蓝
const SHUT = ['#7B90A2', '#87967C', '#7C3C35', '#AA8A58', '#8A6B4B', '#C6C3B7', '#3D5647', '#3B5272', '#5C8482', '#6B5F6A'];   // 百叶：灰蓝、鼠尾草、暗红、赭黄、原木、灰白、深绿、深蓝、青绿、灰紫
const DOOR = ['#2F4A6B', '#30503E', '#6B2832', '#8A5F3A', '#4C3425', '#6C8596', '#77896B', '#9A7A4C', '#2F686A', '#B9B4A4'];   // 门：深蓝、墨绿、酒红、橡木、深棕、灰蓝、鼠尾草、赭黄、青绿、灰白
const EXTRA = ['#69717C', '#857867', '#AD8773'];                                                                // 石板瓦、木瓦片、旧砖
export const PLASTER = ['#DED5C4', '#D3B98F', '#CFB1A4', '#B5BDBE', '#E0D2AC', '#C6A48B', '#BDBEA8', '#E4DED0'];   // 老石灰粉刷：米白、淡赭、淡玫瑰、淡灰蓝、奶油黄、褪色陶土、灰绿、暖白
const OFF = { stone: 0, trim: 8, wood: 14, shut: 20, door: 30, extra: 40 };
const lin = (hx) => { const c = new THREE.Color(hx); return new THREE.Vector3(c.r, c.g, c.b); };
export const WALL_PAL_U = { value: [...STONE, ...TRIM, ...WOOD, ...SHUT, ...DOOR, ...EXTRA].map(lin) };
const NP = WALL_PAL_U.value.length;
// 门、百叶配成一套：[百叶, 门]；花箱跟百叶、跟门、或原木
const SUITES = [[0, 0], [0, 3], [1, 1], [1, 3], [2, 2], [2, 4], [3, 1], [4, 3], [4, 4], [5, 5], [5, 8], [6, 2], [6, 7], [7, 2], [7, 3], [8, 4], [5, 2], [8, 9], [9, 5], [6, 6], [0, 7], [1, 4]];
// 墙的材质：0 粗花岗岩 1 整齐切石 2 粉刷 3 粉刷剥落露出石头 4 木架 5 楼上石板瓦 6 楼上木瓦片 7 砖和石间砌 8 小块乱石
const MIX = {
  avenue: [0.10, 0.25, 0.16, 0.03, 0.29, 0.05, 0.03, 0.06, 0.03],
  lake: [0.10, 0.05, 0.36, 0.16, 0.12, 0.02, 0.06, 0.04, 0.09],
  high: [0.20, 0.17, 0.17, 0.06, 0.15, 0.07, 0.05, 0.03, 0.10],
  lane: [0.16, 0.08, 0.26, 0.11, 0.18, 0.04, 0.04, 0.04, 0.09],
};
// 颜色跟墙撞在一起、看不出来的百叶（粉刷的号码 → 不配的百叶）
const CLASH = { 1: [3, 4], 2: [2], 3: [0, 5], 4: [3, 5], 5: [2, 3, 4], 6: [1], 7: [5], 0: [5] };

export function wallIds({ allHouses, MSM_HOUSES, fHash, HOUSE_FAC }) {
  const n = allHouses.length, A = new Float32Array(n * 2), msm = new Float32Array(n), info = new Array(n).fill(null), col = new Array(n).fill('#E6E2D9'), GS = 24, grid = new Map();
  const pick = (w, r) => { let s = 0; for (const x of w) s += x; r *= s; for (let k = 0; k < w.length; k++) { if (r < w[k]) return k; r -= w[k]; } return w.length - 1; };
  const of = (a, r) => a[Math.min(a.length - 1, Math.floor(r * a.length))];
  const draw = (h, i, t) => {
    const r = (k) => fHash(i, 101 + t * 40 + k, 0, 9), zone = h.kind === 'avenue' ? 'avenue' : h.base < 9 ? 'lake' : h.base > 58 ? 'high' : 'lane', w = [...MIX[zone]];
    if ((h.floors || 1) < 2) w[4] = w[5] = w[6] = 0;   // 平房没有楼上：不做木架、挂瓦
    const mat = pick(w, r(0)), o = { mat, pat: Math.floor(r(1) * 5), wood: of([0, 0, 0, 1, 1, 2, 2, 3, 4, 5], r(2)) };
    if (mat === 0) o.stone = of([0, 0, 1, 1, 2, 2, 4, 5, 7], r(3)); else if (mat === 1) o.stone = of([3, 3, 1, 6, 6, 2, 0], r(3)); else if (mat === 8) o.stone = of([0, 5, 1, 7, 2, 4], r(3)); else o.stone = of([0, 1, 2, 3, 4, 5, 7], r(3));
    const pl = mat === 2 || mat === 3 || mat === 4; o.pl = pl ? of(mat === 4 ? [0, 7, 0, 7, 4, 1, 2, 7, 3, 6] : [0, 1, 2, 3, 4, 5, 6, 7, 4, 1], r(4)) : -1;
    o.col = pl ? PLASTER[o.pl] : mat === 7 ? EXTRA[2] : STONE[o.stone];
    // 窗框、线脚的石头：跟墙不一样才跳得出来
    o.trim = pl ? of([0, 0, 1, 2, 3, 4, 5], r(5)) : mat === 7 ? of([0, 1, 5], r(5)) : o.stone === 1 || o.stone === 7 ? of([0, 2, 0], r(5)) : o.stone === 2 ? of([0, 4, 3], r(5)) : o.stone === 3 || o.stone === 6 ? of([1, 2, 0, 3], r(5)) : of([0, 1, 5, 0], r(5));
    let su = of(SUITES, r(6)); if (pl && (CLASH[o.pl] || []).includes(su[0])) su = of(SUITES.filter((s) => !(CLASH[o.pl] || []).includes(s[0])), r(7));
    [o.shut, o.door] = su; o.dst = Math.floor(r(8) * 5); o.box = of([0, 0, 1, 1, 2], r(9)); o.shSt = r(10) < 0.4 ? 1 : 0;
    o.band = mat === 4 ? 0 : of(pl ? [0, 1, 1, 2, 3, 3] : [0, 0, 1, 2, 3], r(11)); o.quoin = mat === 1 ? (r(12) < 0.4 ? 1 : 0) : mat === 7 ? 1 : mat === 0 || mat === 8 ? (r(12) < 0.6 ? 1 : 0) : r(12) < 0.5 ? 1 : 0;
    const arch = fHash(0, 0, HOUSE_FAC[i * 3 + 2], 1) >= 0.5;
    o.gf = mat === 1 ? of([0, 0, 2, 2], r(13)) : mat === 0 || mat === 8 ? of([0, 0, 0, 2], r(13)) : mat === 7 ? of([0, 1, 2], r(13)) : mat === 2 || mat === 3 ? of([0, 0, 1, 1, 2], r(13)) : of([1, 1, 2, 1, 0], r(13));
    if (arch && r(14) < (zone === 'avenue' ? 0.6 : 0.16)) o.gf = 3;                                                // 一楼做成一个个拱（拱廊店面的样子）
    o.lin = mat === 4 ? of([3, 3, 3, 4], r(15)) : mat === 0 || mat === 8 ? of([3, 3, 4, 0, 2], r(15)) : of([0, 1, 1, 2, 2, 4, 3], r(15));   // 窗楣：0 平的＋楔石 1 三角 2 弧形 3 木过梁 4 平拱（没有凸出来的楣）
    o.top = (h.floors || 1) > 2 && r(16) < 0.45 ? 1 : 0;                                                         // 挂瓦只挂最上面一层
    return o;
  };
  allHouses.forEach((h, i) => {
    if (!MSM_HOUSES.has(h)) { info[i] = { mat: 0, pat: 0, wood: 0, stone: 6, trim: 0, shut: 7, door: 8, dst: 0, box: 0, shSt: 0, band: 0, quoin: 1, gf: 0, lin: 0, top: 0, old: 1 }; return pack(i); }
    let best = null, bs = 1e9;
    const gx = Math.floor(h.x / GS), gz = Math.floor(h.z / GS), near = [], Rh = Math.hypot(h.w, h.d) / 2;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(`${gx + a},${gz + b}`) || []) { const o = allHouses[j], d = Math.hypot(o.x - h.x, o.z - h.z) - Rh - Math.hypot(o.w, o.d) / 2; if (d < 9) near.push([info[j], d < 1 ? 2 : 1]); }
    for (let t = 0; t < 7; t++) {   // 抽七次，挑跟隔壁最不一样的那张
      const o = draw(h, i, t); let s = 0;
      for (const [q, k] of near) s += k * ((q.mat === o.mat ? 5 : 0) + (q.col === o.col ? 4 : 0) + (q.shut === o.shut ? 1.5 : 0) + (q.door === o.door ? 1 : 0) + (q.trim === o.trim ? 0.6 : 0) + (q.lin === o.lin ? 0.5 : 0) + (q.mat === 4 && o.mat === 4 && q.pat === o.pat ? 2 : 0));
      if (s < bs) { bs = s; best = o; } if (s === 0) break;
    }
    info[i] = best; col[i] = best.col; const k = `${gx},${gz}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); pack(i);
  });
  function pack(i) {
    const o = info[i]; msm[i] = o.old ? 0 : o.mat === 4 ? 2 : o.mat === 5 || o.mat === 6 ? 3 : 1;
    A[i * 2] = o.mat | (o.pat << 4) | (o.wood << 7) | (o.stone << 10) | (o.trim << 13);
    A[i * 2 + 1] = o.door | (o.dst << 4) | (o.shut << 7) | (o.box << 11) | (o.band << 13) | (o.quoin << 15) | (o.gf << 16) | (o.lin << 18) | (o.top << 21);
  }
  const C = (g, k) => { const v = WALL_PAL_U.value[OFF[g] + k]; return new THREE.Color().setRGB(v.x, v.y, v.z); };
  const cache = new Map();
  // roof.js 的山墙：料（stone / plaster / brick / timber / hung）、颜色、木头颜色（tk＝第几种，roof.js 的着色器用 GABLE_WOOD 换成颜色）
  const gable = (i, HC) => { const o = info[i], m = o.mat, c = m === 5 || m === 6 ? WALL_PAL_U.value[OFF.extra + m - 5].toArray() : [HC[i * 3] * 0.97, HC[i * 3 + 1] * 0.97, HC[i * 3 + 2] * 0.97], w = WALL_PAL_U.value[OFF.wood + o.wood]; return { type: msm[i] || 1, m: m === 4 ? 'timber' : m === 5 || m === 6 ? 'hung' : m === 7 ? 'brick' : m === 2 || m === 3 ? 'plaster' : 'stone', tk: (o.wood + 0.5) / 6, col: c, dk: w.toArray().map((x) => x * 1.05) }; };
  return { A, msm, info, col, gable, of(i) { if (!cache.has(i)) { const o = info[i], wood = C('wood', o.wood); cache.set(i, { ...o, woodC: wood, stoneC: C('stone', o.stone), trimC: o.old ? null : C('trim', o.trim), shutC: C('shut', o.shut), doorC: C('door', o.door), boxC: o.box === 1 ? C('shut', o.shut) : o.box === 2 ? C('door', o.door) : null }); } return cache.get(i); } };
}
export const GABLE_WOOD = WOOD.map((x, k) => `${k < WOOD.length - 1 ? `hk < ${((k + 1) / 6).toFixed(4)} ? ` : ''}vec3(${lin(x).toArray().map((v) => v.toFixed(4))})`).join(' : ');
export const BAND_H = [0.2, 0.12, 0.3, 0];   // 每层线脚多高（3＝没有）
// 百叶的样子：每扇窗 cl＝整个关上；每一片 hf＝半关着（parts.js 搭真的、墙上画的都用这两条）
export const SHUT_CLOSED = 0.05, SHUT_HALF = 0.09;

// ---- 着色器 ----
export const WALL_VS = 'attribute vec2 aWid;\nflat varying vec2 vWid;\n';
export const WALL_DECL = `uniform vec3 uPal[${NP}];\nflat varying vec2 vWid;\nfloat wTk = 1.0; vec3 wTrim = vec3(0.8);\n#define WA(s, m) ((int(vWid.x + 0.5) >> s) & m)\n#define WB(s, m) ((int(vWid.y + 0.5) >> s) & m)\n`;
// 砌石头 / 砖：p＝墙上几米、A＝(一排多高, 一块多长, 高矮长短乱几成, 边歪歪扭扭几米)、B＝(灰缝半宽, 斜边多宽, 每块深浅差多少, 1＝砖那样错半块)
//   回传颜色；bmp＝石块四边斜下去的坡度。排的边界上下挪（高矮不一）、有的石块再切成上下两块，才不会像一格格的瓷砖
export const WBLK_GLSL = `
vec4 wH(vec2 p, float s) { vec4 q = fract(vec4(p.xyx, s * 97.13 + 0.37) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }   // 一次给四个随机数（只管石块的花样，不用跟真零件对）
vec3 wBlk(vec2 p, vec4 A, vec4 B, float seed, float pu, float pv, vec4 nG, vec3 sc, vec3 mort, out vec2 bmp) {
  float px = max(pu, pv), near = 1.0 - smoothstep(0.2 * A.x, 0.55 * A.x, px), nT = 1.0 - smoothstep(0.35 * A.x, mix(1.0, 2.6, B.w) * A.x, px);
  p += (nG.ba - 0.5) * A.w;
  // 先找最近的那条横缝（缝会上下挪），就知道自己在哪一排、上下缝各在哪
  float y = p.y / A.x + 256.0, m = floor(y + 0.5), jm = m + (wH(vec2(m, 1.0), seed).x - 0.5) * A.z, up = step(jm, y), m2 = m + up * 2.0 - 1.0, j2 = m2 + (wH(vec2(m2, 1.0), seed).x - 0.5) * A.z;
  float k = m - 1.0 + up, j0 = min(jm, j2), j1 = max(jm, j2), lo = (y - j0) * A.x, hi = (j1 - y) * A.x; vec4 hk = wH(vec2(k, 3.0), seed);
  float L = A.y * mix(0.72 + 0.56 * hk.x, 1.0, B.w), x = p.x / L + mix(hk.y, 0.5 * mod(k, 2.0), B.w) + 128.0, n = floor(x + 0.5), in1 = n + (wH(vec2(n, k), seed).x - 0.5) * A.z * 0.9, rt = step(in1, x), n2 = n + rt * 2.0 - 1.0, in2 = n2 + (wH(vec2(n2, k), seed).x - 0.5) * A.z * 0.9;
  float c = n - 1.0 + rt, g = x, i0 = min(in1, in2), i1 = max(in1, in2) - 1.0; vec4 hc = wH(vec2(c + 0.5, k), seed);
  float le = (g - i0) * L, ri = (1.0 + i1 - g) * L, hs = hc.z;
  if (A.z > 0.2 && hs < 0.2) { float m = (lo + hi) * (0.4 + hs), q = lo - m; if (q > 0.0) { lo = q; hc.xy = fract(hc.yx * 7.3 + 0.31); } else hi = -q; }   // 两块矮的叠在一起
  vec2 dd = vec2(min(le, ri), min(lo, hi)), dir = vec2(le < ri ? -1.0 : 1.0, lo < hi ? -1.0 : 1.0); float r = B.y * mix(A.z > 0.2 ? 1.7 : 0.6, 1.0, B.w), d = r - length(max(r - dd, 0.0)); if (d > r - 1e-4) d = min(dd.x, dd.y);
  float jo = 1.0 - smoothstep(B.x, B.x + px * 1.4, d), t1 = hc.x, t2 = hc.y;
  vec3 st = sc * (1.0 + B.z * (t1 - 0.55)) * mix(vec3(1.07, 0.995, 0.9), vec3(0.93, 1.0, 1.07), t2); st *= t2 > 0.93 ? 0.8 : 1.0;
  st *= 0.93 + 0.14 * wH(vec2(floor(c / 3.0) + 0.25, floor(k / mix(2.0, 5.0, B.w))), seed).x;   // 几块一群的深浅（远一点还看得到）
  st *= 1.0 + near * 0.14 * (smoothstep(0.0, B.y * 2.0, hi) - smoothstep(0.0, B.y * 2.0, lo)) * (1.0 - B.w);   // 上沿吃到天光、下沿暗一点
  float sl = smoothstep(B.x * 0.4, B.x, d) * (1.0 - smoothstep(B.y * 0.5, B.y, d)) * near; vec2 e = max(r - dd, 0.0);
  bmp = -dir * (e.x + e.y > 1e-4 ? e / max(length(e), 1e-4) : vec2(0.0)) * sl * mix(0.52, 0.3, B.w);
  return mix(sc * 0.96, mix(mix(sc * 0.97, st, nT), mort, jo * near), max(near, nT));
}
float wSeg(vec2 p, vec2 a, vec2 b) { vec2 q = b - a, w = p - a; return length(w - q * clamp(dot(w, q) / dot(q, q), 0.0, 1.0)); }
`;
export const WALL_FN = WBLK_GLSL + `
vec3 wWall(vec3 b, float u, float v, float fl, float fv, float bx, float ww, float y0, float y1, float pu, float pv, float px, float seed, float eD, float bw, float bi, float bays, float hSh, float bal, float inB, float nf, float FH, float hg, float sth, float ar, vec4 nA, vec4 nG, vec4 nF, float nD, out vec2 bmp, out float rgh) {
  int mat = WA(0, 15), pat = WA(4, 7), gf = WB(16, 3); bool gd = fl < 0.5, tim = false, til = false, pla = false;
  vec3 sC = uPal[WA(10, 7)], wood = uPal[${OFF.wood} + WA(7, 7)] * (0.74 + 0.52 * nG.a), bc = b, mo; bmp = vec2(0.0); rgh = 0.88; wTk = 0.75;
  float near = 1.0 - smoothstep(0.05, 0.16, px), nearR = 1.0 - smoothstep(0.03, 0.1, px), pk = 0.0, sg = 0.0;
  int kd = mat == 1 ? 1 : mat == 8 ? 2 : mat == 7 ? 4 : 0;
  if (mat == 2 || mat == 3) { pla = !(gd && (gf == 1 || gf == 2)); bc = sC; kd = pla ? (fHash(1.0, 3.0, seed, 13.0) < 0.35 ? 4 : 2) : 0; }
  else if (mat == 4) { tim = !gd; pla = gd && gf == 0; bc = sC; }
  else if (mat == 5 || mat == 6) { til = fl > (WB(21, 1) == 1 ? nf - 1.5 : 0.5); pla = gd && gf == 0; bc = sC; if (pla) b = uPal[3]; }
  if (gd && gf == 2) { kd = 3; if (mat == 7) bc = sC; } if (kd == 1 || kd == 3) wTk = 0.8;
  float xb = bx < 0.0 ? bx + bw * 0.5 : bx - bw * 0.5, kb = bi + step(0.0, bx), inK = step(0.5, kb) * step(kb, bays - 0.5) * ar;
  vec3 col = b;
  if (!tim && !til) {
    vec4 A, B; mo = bc * vec3(0.78, 0.77, 0.76);
    if (kd == 0) { A = vec4(0.34, 0.6, 0.34, 0.035); B = vec4(0.011, 0.06, 0.36, 0.0); mo = mix(bc * 0.8, vec3(0.5, 0.46, 0.39), 0.4); }
    else if (kd == 1) { A = vec4(0.37, 0.86, 0.1, 0.0); B = vec4(0.004, 0.016, 0.15, 0.0); mo = bc * 0.72; }
    else if (kd == 2) { A = vec4(0.19, 0.3, 0.5, 0.07); B = vec4(0.014, 0.05, 0.42, 0.0); mo = mix(bc, vec3(0.6, 0.55, 0.46), 0.6); }
    else if (kd == 3) { A = vec4(0.42, 0.95, 0.0, 0.0); B = vec4(0.011, 0.036, 0.16, 0.0); mo = bc * 0.56; }
    else { A = vec4(0.075, 0.235, 0.12, 0.006); B = vec4(0.005, 0.008, 0.34, 1.0); mo = vec3(0.52, 0.46, 0.39); bc = uPal[${OFF.extra + 2}]; }
    if (mat == 7 && kd == 4) { float bf = fract(v / 0.9); if (bf < 0.3) { A = vec4(0.27, 0.62, 0.0, 0.0); B = vec4(0.005, 0.02, 0.16, 0.0); bc = uPal[${OFF.trim} + WA(13, 7)] * 0.94; mo = bc * 0.72; v = bf * 0.9 + floor(v / 0.9) * 2.7; } }   // 砖和石间砌：每 0.9 m 一道石带
    vec2 pb = vec2(u, v); if (kd == 0 || kd == 2) { pb.y += 0.15 * sin(v * 2.3 + seed * 50.0) + 0.06 * sin(v * 5.3 + seed * 90.0); pb.x += 0.12 * sin(u * 1.7 + seed * 70.0); }
    col = wBlk(pb, A, B, seed, pu, pv, nG, bc, mo, bmp);
    if (kd == 0 || kd == 2) { float w1 = smoothstep(0.5, 0.66, nA.b * 0.5 + nA.a * 0.2 + nG.a * 0.2 + nF.b * 0.1), w2 = nA.a * 0.6 + nD * 0.4; col = mix(col, mo * (0.92 + 0.2 * nF.a), (kd == 2 ? 0.72 : 0.4) * w1); bmp *= 1.0 - 0.6 * w1; col *= (0.8 + 0.42 * w2) * mix(vec3(1.05, 1.0, 0.93), vec3(0.95, 1.0, 1.05), nA.b); }
  }
  if (pla) {
    // 老石灰粉刷：一片片云斑、抹刀的横痕、补过的方块；底下和屋檐下、墙角容易掉，露出里面的石头或砖
    vec3 p0 = b * (0.9 + 0.16 * nG.b + 0.07 * nF.a) * (1.0 + 0.16 * (nD - 0.5)) * (1.0 + 0.05 * near * sin(v * 9.0 + nG.a * 14.0 + nA.b * 9.0)) * mix(vec3(1.0), vec3(1.04, 0.99, 0.95), smoothstep(0.45, 0.7, nA.b));
    p0 = mix(p0, mix(vec3(dot(p0, vec3(0.3, 0.6, 0.1))), vec3(0.72, 0.68, 0.6), 0.5), 0.2 * max(sth, 0.0) + 0.06);   // 朝南：晒白了
    p0 *= mix(vec3(1.0), vec3(0.93, 0.97, 0.95), max(-sth, 0.0));
    vec2 rp = vec2(u, v) / vec2(1.9, 1.35) + vec2(nG.b, nG.a) * 0.13 + 64.0, rc = floor(rp), rf = fract(rp); float rh = wH(rc, seed).x;
    vec2 rq = abs(rf - vec2(0.42, 0.36)) - vec2(0.2 + rh * 1.5, 0.16 + rh); float rk = step(rh, 0.1) * (1.0 - smoothstep(0.0, 0.03 + px, max(rq.x, rq.y))); p0 = mix(p0, p0 * (rh < 0.05 ? vec3(1.1, 1.09, 1.06) : vec3(0.88, 0.89, 0.9)), rk * (1.0 - smoothstep(0.2, 0.6, px)));
    float f1 = nA.b * 0.5 + nA.a * 0.16 + nG.b * 0.22 + nF.a * 0.12, T = mat == 3 ? 0.545 : 0.735, bs = 0.16 * (1.0 - smoothstep(0.1, 1.9, hg)) + 0.05 * (1.0 - smoothstep(0.0, 0.5, eD)) + 0.03 * smoothstep(nf * FH - 1.2, nf * FH, v), q = f1 + bs - T, wd = 0.006 + 0.05 * smoothstep(0.1, 0.6, px);
    pk = smoothstep(-wd, wd, q); float rim = (1.0 - smoothstep(0.0, 0.022, abs(q - 0.008))) * near, cr = (1.0 - smoothstep(0.0, 0.004 + 0.02 * px, abs(nG.b * 0.62 + nA.a * 0.5 - 0.56))) * near * (1.0 - smoothstep(0.012, 0.04, px)) * smoothstep(0.42, 0.6, nD);
    p0 *= 1.0 - 0.32 * cr; p0 *= 1.0 + 0.1 * near * smoothstep(-0.03, -0.004, q) * (1.0 - pk);
    col = mix(p0, col * 0.94 * (1.0 - 0.36 * rim), pk); bmp = mix(vec2((nG.rg - 0.5) * 0.12) * nearR, bmp, pk); wTk = mix(0.34, 0.8, pk); rgh = 0.93;
  } else if (tim) {
    float nT = 1.0 - smoothstep(0.7, 1.4, px), nS = 1.0 - smoothstep(0.16, 0.42, px), ax = abs(bx), yS = y0, lo = step(0.2, fv) * step(fv, yS - 0.12) * (1.0 - bal), hi = step(y1 + 0.19, fv), bM = 0.0;
    vec3 inf = b * (0.95 + 0.09 * nG.b); inf = mix(inf, vec3(dot(inf, vec3(0.3, 0.6, 0.1))), 0.18 * max(sth, 0.0));
    float rail = max(1.0 - smoothstep(0.2, 0.2 + pv, fv), nS * max((1.0 - smoothstep(0.07, 0.07 + pv, abs(fv - yS + 0.05))) * (1.0 - bal), 1.0 - smoothstep(0.07, 0.07 + pv, abs(fv - y1 - 0.12))));
    float stud = max(1.0 - smoothstep(0.09, 0.09 + pu, bw * 0.5 - ax), 1.0 - smoothstep(0.19, 0.19 + pu, eD));
    stud = max(stud, nS * (1.0 - smoothstep(0.055, 0.055 + pu, min(abs(ax - 0.67), ax + 9.0 * lo))) * max(lo, hi));
    // 窗台下那一格：五种花样（跟 parts.js 的 wallTimber 同一张表）
    vec2 q = vec2(bx, fv); float ya = 0.2, yb = yS - 0.12, ym = 0.5 * (ya + yb), dg = 9.0, pw = 0.67;
    float ay = abs(fv - ym), rx = mod(bi, 2.0) < 0.5 ? bx : -bx, pv2 = pat == 1 ? min(ax, abs(ax - 0.335)) : (pat == 2 || pat == 4 ? ax : 9.0);
    vec2 r = pat == 0 || pat == 3 ? vec2(ax, ay) : pat == 4 ? vec2(rx > 0.0 ? rx - pw : rx, fv) : vec2(ax, fv); float hh = yb - ym;
    vec4 s1 = pat == 0 ? vec4(0.0, 0.0, pw, hh) : pat == 3 ? vec4(pw, 0.0, 0.0, hh) : pat == 2 ? vec4(pw, ya, 0.0, yb) : vec4(-pw, ya, 0.0, yb);
    dg = pat == 1 ? pv2 : min(pv2, wSeg(r, s1.xy, s1.zw));
    float brc = nS * (1.0 - smoothstep(0.05, 0.05 + px, dg)) * lo * step(ax, pw);
    // 窗两旁（没有百叶才看得到）
    float xa = 0.72, xB = bw * 0.5 - 0.12, ys = yS + 0.04, yt = y1 + 0.04, d2; vec2 r2 = vec2(ax, fv);
    float yq = 0.5 * (ys + yt); r2.y = pat == 3 ? abs(fv - yq) + yq : fv; vec4 s3 = pat == 1 ? vec4(0.5 * (xa + xB), ys, 0.5 * (xa + xB), yt) : pat == 2 ? vec4(xa, ys, xB, yt) : pat == 3 ? vec4(xa, yq, xB, yt) : pat == 4 ? vec4(xB, ys, xa, yq) : vec4(xB, ys, xa, yt);
    d2 = min(wSeg(r2, s3.xy, s3.zw), pat == 4 ? abs(fv - yq) : 9.0);
    brc = max(brc, (1.0 - smoothstep(0.35, 0.8, px)) * (1.0 - smoothstep(0.06, 0.06 + px, d2)) * step(yS, fv) * step(fv, yt) * step(0.62, ax) * step(0.5, eD) * (1.0 - hSh) * (1.0 - bal) * inB);
    float tm = max(rail, max(stud, brc)); inf *= 1.0 - 0.16 * near * (1.0 - tm) * smoothstep(0.42, 0.75, nD);
    rgh = mix(0.92, 0.75, tm); wTk = mix(0.2, 0.5, tm); col = mix(mix(inf, wood, 0.24), mix(inf, wood, tm), nT); bmp = vec2(0.0);
  } else if (til) {
    // 石板瓦 / 木瓦片挂在墙上：一排排错开、下缘参差；木瓦片窄、长短不齐、晒成银灰
    bool sl = mat == 5; float rH = sl ? 0.2 : 0.17, wW = sl ? 0.19 : 0.12, sr = floor(v / rH + 256.0), su = u / wW + 0.5 * mod(sr, 2.0) + (sl ? 0.0 : fract(sr * 0.618)) + 128.0; vec4 ht = wH(vec2(floor(su), sr), seed); float h1 = ht.x, h2 = ht.y;
    float fy = fract(v / rH) * rH, cut = sl && pat < 2 ? 0.07 * (1.0 - sqrt(max(0.0, 1.0 - pow(abs(fract(su) * 2.0 - 1.0), 2.0)))) : (sl ? 0.0 : 0.03 * h1), nr = 1.0 - smoothstep(0.04, 0.12, px);   // cut＝下缘是圆的（鱼鳞）/ 参差的
    float edge = smoothstep(rH - 0.05 - pv * 1.5, rH, fy), lip = 1.0 - smoothstep(0.004, 0.012 + pv, abs(fy - cut - 0.008)), und = 1.0 - smoothstep(cut - pv, cut + pv * 0.5, fy), gap = 1.0 - smoothstep(0.004, 0.004 + pu * 1.4, (0.5 - abs(fract(su) - 0.5)) * wW);
    vec3 tc = uPal[sl ? ${OFF.extra} : ${OFF.extra + 1}], th = tc * (0.72 + 0.56 * h1) * mix(vec3(1.07, 1.0, 0.93), vec3(0.93, 1.0, 1.07), h2); if (!sl) th *= 0.86 + 0.28 * nF.a;
    th *= (1.0 - 0.45 * max(edge, max(gap * 0.75, und))) * (1.0 + 0.3 * lip * (1.0 - und)); col = mix(tc * 0.93, th, nr); bmp = (vec2(h1, h2) - 0.5) * 0.18 * nearR; rgh = sl ? 0.6 : 0.9; wTk = 0.3;
  }
  if (!tim && !til && fl > -0.5) {
    vec3 tC = uPal[${OFF.trim} + WA(13, 7)] * (0.84 + 0.2 * nG.b); vec4 hr = wH(vec2(kb, fl), seed);
    // 砌了又封的旧窗洞（在两扇窗中间；只有圆拱窗的房子中间够宽）：一圈石框，里面是后来补的小砖石，顶上一道影子
    float yq = y1 - 0.18 - 1.1 * xb * xb, d = max(abs(xb) - 0.3, max(y0 + 0.12 - fv, fv - yq)), sq = inK * step(hr.y, 0.2) * (gf == 3 && gd ? 0.0 : 1.0), rw = floor(v / 0.1 + 256.0), cx = xb / 0.25 + 0.5 * mod(rw, 2.0) + 8.0, nb = 1.0 - smoothstep(0.02, 0.06, px);
    vec3 fi = mix(sC, uPal[${OFF.extra + 2}], 0.45) * (0.74 + 0.34 * wH(vec2(floor(cx), rw), seed).x) * (1.0 + 0.3 * nb * max(1.0 - smoothstep(0.04, 0.12, abs(fract(v / 0.1) - 0.04)), 1.0 - smoothstep(0.0, 0.05, abs(fract(cx) - 0.04)))) * mix(0.6, 1.0, smoothstep(0.0, 0.2, yq - fv));
    float mI = sq * step(d, 0.0), mR = sq * step(0.0, d) * (1.0 - smoothstep(0.12, 0.12 + px, d));
    // 一楼一个个石拱（拱廊店面的样子）：柱子和拱圈是切石，拱里面退进去一点
    float aR = bw * 0.5 - 0.36, aO = bw * 0.5 - 0.08, yc3 = FH - 0.24 - aO, up3 = step(yc3, fv), dA = mix(abs(bx), length(vec2(bx, fv - yc3)), up3), arc = gd && gf == 3 ? inB * step(0.0, v) : 0.0, sp3 = mix(fract(v / 0.36 + 0.5), fract(atan(bx, max(fv - yc3, 0.001)) * 3.18 + 0.5), up3), pier = arc * smoothstep(aR - px, aR, dA), rg = pier * (1.0 - step(aO, dA) * up3);
    vec3 pC = tC * (1.0 - nb * 0.36 * max(1.0 - smoothstep(0.012, 0.03, abs(sp3 - 0.5)), 1.0 - smoothstep(0.008, 0.02 + px, abs(dA - aR)))) * (0.92 + 0.14 * wH(vec2(floor(v / 0.36 + 0.5) + 9.0 * up3, kb), seed).z);
    col *= 1.0 - arc * (1.0 - pier) * 0.34 * (1.0 - smoothstep(0.0, 0.32, aR - dA)) * (1.0 - smoothstep(0.3, 0.9, px));
    col = mix(mix(mix(col, pC, rg), tC, mR), fi, mI); bmp *= 1.0 - max(rg, max(mR, mI));
  }
  // 拉住楼板的铁拉杆头：两成多的房子有；每层楼板底下一对（2026-12-24：以前东一个西一个，像乱贴的）。底下流一道锈水
  float aH = fHash(2.0, 2.0, seed, 52.0);
  if (!tim && !til && fl > -0.5 && fl < nf - 1.5 && px < 0.08 && aH < 0.24 && bays > 1.5 && (abs(kb - 1.0) < 0.1 || abs(kb - bays + 1.0) < 0.1)) {
    vec2 a0 = vec2(xb, fv - FH + 0.4), a = vec2(a0.x * 0.87 - a0.y * 0.5, (a0.x * 0.5 + a0.y * 0.87) * 0.62); a *= a.y < 0.0 ? -1.0 : 1.0;   // 上下两半一样：转半圈
    float ds = a.x > 0.0 && a.y < 0.1 ? length(a) : abs(length(a - vec2(0.0, 0.1)) - 0.1);
    ds = min(ds, max(0.0, length(a0) - 0.022)); float ir = 1.0 - smoothstep(0.012, 0.012 + px, ds), yR = FH - 0.6 - fv;
    col *= mix(vec3(1.0), vec3(0.78, 0.6, 0.44), 0.6 * (1.0 - smoothstep(0.01, 0.09 + 0.05 * nG.b, abs(xb))) * smoothstep(-0.1, 0.05, yR) * (1.0 - smoothstep(0.05, 0.9, yR)));
    col *= 1.0 - 0.4 * (1.0 - smoothstep(0.012, 0.06, ds)); col = mix(col, mix(vec3(0.045, 0.043, 0.045), vec3(0.12, 0.058, 0.03), smoothstep(0.45, 0.7, nF.a)) * (1.0 + 0.9 * smoothstep(0.004, -0.004, ds - 0.006) * step(0.0, a0.y)), ir * (1.0 - smoothstep(0.04, 0.08, px)));
  }
  // 褪得快看不见的旧招牌：一楼窗顶和二楼线脚中间一条漆过的底，上下各一道边线，磨掉了一大半
  float sgn = gd && !tim && gf != 3 && mat != 8 && aH > 0.82 ? 1.0 : 0.0, yb9 = (fv - y1 - 0.03) / (FH - y1 - 0.08);
  col = mix(col, uPal[${OFF.door} + WB(0, 15)] * (1.0 - 0.5 * smoothstep(0.32, 0.36, abs(yb9 - 0.5)) * smoothstep(0.46, 0.42, abs(yb9 - 0.5))), sgn * step(0.0, v) * step(abs(yb9 - 0.5), 0.5) * step(0.6, eD) * 0.42 * smoothstep(0.35, 0.62, nG.b * 0.5 + nA.a * 0.5) * (1.0 - smoothstep(0.1, 0.4, px)));
  return col;
}
`;
// ---- 近处真门板（parts.js 的零件材料 9）：aKind＝8.6 + 样式 × 0.15。0 对开嵌板 1 木板带铁条 2 上半玻璃 3 六块嵌板 4 对开斜拼板 ----
export const DOOR_KIND = (st) => 8.6 + st * 0.15;
export const DOOR_GLSL = `
    // 2026-12-24 第十四批重做：木纹（竖的门梃、横的横档各走各的方向）、板缝、只在门边 / 门脚 / 把手旁小块剥落的漆；玻璃看得到窗帘和屋里、映着天
    float W = dm.x, H = dm.y, sx = pm.x - 0.5 * W, hx = abs(sx), y = pm.y, brass = 0.0, irn = 0.0, gls = 0.0, rail = 0.0, seam = 0.0; int ds = int((K - 8.6) / 0.15 + 0.5);
    float fr = front * nr2;
    if (ds == 0 || ds == 3) {
      // 嵌板：对开两扇、每扇上下两块；或单扇六块（最上面两块矮）
      float a0 = 0.17, a1 = H * (ds == 0 ? 0.36 : 0.34), b0 = a1 + 0.11, b1 = ds == 0 ? H - 0.12 : H * 0.74, x0 = ds == 0 ? 0.085 : 0.05, x1 = W * 0.5 - 0.095, e0 = b1 + 0.1, e1 = H - 0.1, on3 = ds == 3 ? 1.0 : 0.0;
      float inX = pBx(hx, x0, x1, pw), pan = inX * max(pBx(y, a0, a1, pw), max(pBx(y, b0, b1, pw), on3 * pBx(y, e0, e1, pw))) * front;
      float dT = min(min(abs(a1 - y), abs(b1 - y)), on3 > 0.5 ? abs(e1 - y) : 9.0), dBt = min(min(abs(y - a0), abs(y - b0)), on3 > 0.5 ? abs(y - e0) : 9.0), dL = abs(hx - x0), dR = abs(x1 - hx), dS = min(dL, dR), bv = pan * nr2;
      c *= 1.0 - bv * (0.1 + 0.5 * (1.0 - smoothstep(0.012, 0.045, dT)) + 0.22 * (1.0 - smoothstep(0.01, 0.035, dS))) + bv * 0.4 * (1.0 - smoothstep(0.012, 0.04, dBt));
      pUpB += bv * (0.55 * (1.0 - smoothstep(0.03, 0.05, dBt)) - 0.55 * (1.0 - smoothstep(0.03, 0.05, dT))); pSdB += bv * sign(sx) * 0.55 * ((1.0 - smoothstep(0.03, 0.05, dL)) - (1.0 - smoothstep(0.03, 0.05, dR)));   // 嵌板四边的斜面真的会受光
      rail = inX * (1.0 - pan) * front; seam = max(pLn(dS, 0.0015, pw) * (1.0 - pan), ds == 0 ? pLn(abs(hx - 0.5 * (x0 + x1)), 0.002, pw) * pan * 0.7 : 0.0) * front;
      c *= 1.0 + 0.1 * (1.0 - pan) * fr; if (ds == 0) c *= 1.0 - 0.6 * pLn(hx, 0.006, pw) * fr;
    } else if (ds == 1) {
      // 竖木板 + 三道锻铁长铰链 + 一排钉头
      float q = pm.x / 0.165; seam = pLn((0.5 - abs(fract(q) - 0.5)) * 0.165, 0.004, pw) * front;
      c *= 0.86 + 0.28 * pH1(floor(q) + hs * 31.0); pSdB += (fract(q) - 0.5) * 0.16 * fr;
      float yh = min(abs(y - 0.3), min(abs(y - H * 0.52), abs(y - H + 0.3))), sw = 0.032 * (1.0 - 0.55 * smoothstep(0.1, W * 0.85, pm.x)); irn = pLn(yh, sw, pw) * step(pm.x, W * 0.86) * front; irn = max(irn, front * pLn(length(vec2(pm.x - W * 0.86, yh)), 0.045, pw));
      irn = max(irn, front * pLn(abs(length(vec2(pm.x - W * 0.8, y - 1.08)) - 0.05), 0.011, pw));
    } else if (ds == 2) {
      // 上半玻璃：三排三格，下半一块嵌板
      float yg = H * 0.47, gx = pBx(hx, -1.0, W * 0.5 - 0.13, pw) * pBx(y, yg, H - 0.13, pw), gw = (W - 0.26) / 3.0, gh = (H - 0.13 - yg) / 3.0; vec2 gc = vec2((pm.x - 0.13) / gw, (y - yg) / gh);
      float mx = abs(fract(gc.x + 0.5) - 0.5) * gw, my = abs(fract(gc.y + 0.5) - 0.5) * gh, mu = max(pLn(mx, 0.013, pw), pLn(my, 0.013, pw)); gls = gx * (1.0 - mu) * front;
      c *= 1.0 + 0.16 * gx * mu * fr; pUpB += gx * mu * fr * sign(fract(gc.y + 0.5) - 0.5) * 0.4; pSdB += gx * mu * fr * sign(fract(gc.x + 0.5) - 0.5) * 0.4;
      float pan = pBx(hx, -1.0, W * 0.5 - 0.13, pw) * pBx(y, 0.18, yg - 0.13, pw) * front, bv = pan * nr2, dT = abs(yg - 0.13 - y), dB = abs(y - 0.18), dS = abs(W * 0.5 - 0.13 - hx);
      c *= 1.0 - bv * (0.1 + 0.5 * (1.0 - smoothstep(0.01, 0.045, dT)) + 0.2 * (1.0 - smoothstep(0.01, 0.035, dS))) + 0.35 * bv * (1.0 - smoothstep(0.01, 0.04, dB)); pUpB += bv * (0.5 * (1.0 - smoothstep(0.03, 0.05, dB)) - 0.5 * (1.0 - smoothstep(0.03, 0.05, dT)));
      rail = step(hx, W * 0.5 - 0.13) * (1.0 - pan) * (1.0 - gx) * front; seam = max(pLn(dS, 0.0015, pw) * (1.0 - pan) * (1.0 - gx), pan * pLn(abs(fract(pm.x / 0.2) - 0.5) * 0.2, 0.002, pw)) * front;
      if (gls > 0.0) {   // 玻璃后面：门厅（下面木地板亮一点、远处一扇窗漏光进来）＋半截纱帘；每一小格玻璃歪得不一样，映像才会断开
        vec2 cid = floor(gc); float t1 = pH1(cid.x * 3.0 + cid.y * 7.0 + hs * 17.0), t2 = pH1(t1 * 51.0 + 3.0), cu = step(fract(hs * 5.7), 0.62), yr = clamp((y - yg) / (H - 0.13 - yg), 0.0, 1.0);
        float ct = cu * smoothstep(0.66 + 0.012 * sin(pm.x * 70.0), 0.64 + 0.012 * sin(pm.x * 70.0) - pw * 2.0, yr), dr = (1.0 - cu) * smoothstep(0.0, 0.03 + pw, hx - (W * 0.5 - 0.13) * (0.52 + 0.3 * smoothstep(0.0, 1.0, abs(yr - 0.3)))), fold = 0.72 + 0.2 * sin(pm.x * 92.0 + 1.6 * sin(y * 5.0 + hs * 20.0)) + 0.1 * sin(pm.x * 211.0 + y * 3.0);
        vec3 inr = mix(vec3(0.075, 0.05, 0.03), vec3(0.02, 0.02, 0.022), smoothstep(0.0, 0.5, yr)); vec2 fw2 = abs(vec2(sx - (hs - 0.5) * 0.3, y - H * 0.72)) - vec2(0.1, 0.2); inr += vec3(0.11, 0.13, 0.14) * (1.0 - smoothstep(0.0, 0.05, max(fw2.x, fw2.y))) * step(0.012, abs(sx - (hs - 0.5) * 0.3));
        vec3 clo = mix(vec3(0.5, 0.47, 0.4), vec3(0.36, 0.38, 0.4), step(0.5, fract(hs * 23.0))) * fold * (0.62 + 0.38 * yr); inr = mix(inr, clo, max(ct, dr) * 0.86);
        inr *= 1.0 - 0.55 * max(1.0 - smoothstep(0.0, 0.05, W * 0.5 - 0.13 - hx), 1.0 - smoothstep(0.0, 0.07, H - 0.13 - y)) * (1.0 - 0.4 * ct);
        inr *= 1.0 - 0.35 * (1.0 - smoothstep(0.013, 0.03, min(mx, my)));   // 窗棂在玻璃边上压的暗边
        c = mix(c, inr * mix(0.7, 1.0, uDayK), gls); pSdB += (t1 - 0.5) * 0.2 * gls; pUpB += ((t2 - 0.5) * 0.24 + 0.05 * sin(pm.x * 23.0 + y * 11.0)) * gls;
        float hall = step(fract(hs * 3.3), 0.6) * step(0.01, uLit); pWin = gls * hall * (max(ct, dr) * 0.34 * fold + (1.0 - max(ct, dr)) * (0.1 + 0.3 * exp(-dot(vec2(sx * 1.4, y - H * 0.8), vec2(sx * 1.4, y - H * 0.8)) * 6.0)));   // 夜里：六成的门厅里点着一盏灯，隔着纱帘透出来
       
      }
    } else {
      // 对开的斜拼板：木条往中缝斜上去
      float q = (y + hx * 0.85) / 0.17, bd = (1.0 - pBx(hx, 0.055, W * 0.5 - 0.075, pw) * pBx(y, 0.12, H - 0.1, pw)) * front; seam = pLn((0.5 - abs(fract(q) - 0.5)) * 0.13, 0.004, pw) * front * (1.0 - bd);
      c *= mix(0.86 + 0.24 * pH1(floor(q) + step(0.0, sx) * 17.0 + hs * 31.0), 1.12, bd); c *= 1.0 - 0.7 * pLn(hx, 0.006, pw) * fr; c *= 1.0 - 0.4 * front * nr * pLn(abs(hx - 0.06), 0.005, pw); pUpB += (fract(q) - 0.5) * 0.14 * (1.0 - bd) * fr;
    }
    // 木纹：顺着木头长的方向拉长的两层花纹（粗的年轮、细的木孔），漆底下也看得到；凹凸跟着走
    float wd = front * (1.0 - gls) * nr2; vec2 gu = rail > 0.5 ? vec2(pm.y * 3.6, pm.x * 0.3) : (ds == 4 ? vec2((pm.y + hx * 0.85) * 3.2, (hx - pm.y) * 0.3) : vec2(pm.x * 3.6, pm.y * 0.3)); gu += hs * 5.0;
    float gs = (rail > 0.5 ? pwv.y : pwv.x) * 3.6; vec4 g1 = pWL(gu, gs), g2 = pWL(gu * vec2(3.7, 2.3) + 0.37, gs * 3.7), g3 = pWL(gu + vec2(0.012, 0.0), gs);
    float gr = (g1.a - 0.5) * 0.62 + (g2.a - 0.5) * 0.5; c *= 1.0 + gr * wd * mix(0.32, 0.55, step(0.5, float(ds == 1))) * (0.4 + 0.6 * nr); pSdB += clamp((g3.a - g1.a) * 2.4, -0.35, 0.35) * wd * nr * (1.0 - rail); pUpB += clamp((g3.a - g1.a) * 2.4, -0.35, 0.35) * wd * nr * rail;
    c *= 1.0 - 0.55 * seam * nr2;
    // 门环或拉手、钥匙孔
    if (ds != 1) { brass = ds == 0 || ds == 4 ? max(pLn(length(vec2(hx - 0.055, y - 1.02)), 0.028, pw), pLn(abs(length(vec2(hx - W * 0.25, y - 1.36)) - 0.05), 0.011, pw)) : max(pLn(length(vec2(sx - W * 0.5 + 0.07, y - 1.02)), 0.03, pw), ds == 3 ? pLn(abs(length(vec2(sx, y - 1.42)) - 0.055), 0.012, pw) : 0.0); brass *= fr * (1.0 - gls); c *= 1.0 - 0.3 * fr * (1.0 - brass) * (ds == 0 || ds == 4 ? pLn(abs(length(vec2(hx - W * 0.25, y - 1.345)) - 0.05), 0.02, pw) : ds == 3 ? pLn(abs(length(vec2(sx, y - 1.405)) - 0.055), 0.02, pw) : 0.0); }
    // 剥漆：离门边、门脚、把手越近越容易掉，一小块一小块的；掉了露出灰褐的木头，缺口上缘一道暗线（漆有厚度）
    { float eg = min(pm.x, W - pm.x); if (ds == 0 || ds == 4) eg = min(eg, hx + 0.05); float hd = length(vec2(ds == 0 || ds == 4 ? hx - 0.055 : ds == 1 ? pm.x - W * 0.8 : sx - W * 0.5 + 0.07, (y - 1.02) * 0.7)), P = max(0.19 * exp(-eg / 0.03) * smoothstep(0.35, 0.6, pWL(vec2(0.3 + hs, y * 0.35 + step(0.0, sx) * 0.4), 0.01).b), max(0.3 * exp(-y / 0.13), 0.2 * exp(-max(hd - 0.03, 0.0) / 0.06)));
      vec2 cu = pm * vec2(1.5, 1.1) + hs * 11.0; float n1 = pWL(cu, pw * 1.5).a * 0.5 + pWL(cu * 3.1 + 0.21, pw * 4.6).a * 0.5, n2 = pWL(cu + vec2(0.0, 0.012), pw * 1.5).a * 0.5 + pWL((cu + vec2(0.0, 0.012)) * 3.1 + 0.21, pw * 4.6).a * 0.5, T = 0.755, sm = 0.012 + pw * 0.6;
      float ch = smoothstep(T - sm, T + sm, n1 + P) * wd * (1.0 - brass) * (1.0 - irn), up = smoothstep(T - sm, T + sm, n2 + P) * wd;
      vec3 bare = mix(vec3(0.15, 0.112, 0.078), vec3(0.3, 0.25, 0.19), clamp(g1.a * 0.7 + g2.a * 0.5 - 0.1, 0.0, 1.0)); c = mix(c, bare, ch * 0.85); c *= 1.0 - 0.45 * clamp(ch - up, 0.0, 1.0) * nr; pUpB += clamp(ch - up, -1.0, 1.0) * 0.5 * nr; }
    // 晒褪一点、底下溅过水发暗、上沿积灰
    c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.06, 1.0, 0.92), wd * (0.08 + 0.12 * wn.b)); c *= 0.92 + 0.16 * wn.b;
    c *= 1.0 - 0.38 * front * (1.0 - gls) * (1.0 - smoothstep(0.02, 0.26 + 0.12 * wn.a, y)) * (0.5 + 0.5 * wn.b);
    c = mix(c, mix(vec3(0.03, 0.03, 0.032), vec3(0.1, 0.05, 0.026), smoothstep(0.52, 0.7, wf.a)), irn * nr2); c = mix(c, vec3(0.5, 0.36, 0.13), brass); pIr = max(irn * nr2, brass) * 0.8;
    pGl = gls; pRgh = mix(mix(0.6 - 0.12 * g1.a, 0.3, brass), mix(0.36, 0.16, uDayK), gls);
`;
