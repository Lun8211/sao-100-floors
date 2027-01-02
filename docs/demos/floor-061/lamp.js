// 第 61 层：全城的灯（2026-12-24 第十一批）
//   给以后的人看的说明：
//   ① 光场（addNight）：每盏灯记一份资料（在哪、多亮、照多远、朝哪、四周 128 个方向各隔几米碰到房子），地面分成 4 米一格，每格记「照得到这里的灯是哪几盏」。
//      每个像素真的算附近几盏灯：离得越远越暗（1/距离²）、斜着照比较暗、被房子挡住就没有；灯座挡出脚下的圆影，铁框挡出一条条放射的暗纹；光滑的石板有反光。
//      全部放在一张小图里（以前是一张 2048×2560 的光斑图），不加绘制次数，几百盏灯跟几盏灯一样快
//   ② 玻璃灯罩（glass）：全城的灯罩合成一个网格（近的细一点、远的省一点，一共两次绘制）。玻璃是真的透明；着色器顺着视线算里面的火苗、蜡烛、后面那片玻璃
//   ③ 光晕（halo）：画在后期那一层，不会被柱子切掉一半——看灯芯有几成被挡住，光晕就淡几成。往外平滑到零，看不到圆边
//   ④ 铁件（fixtures）：提灯的铁框、灯帽、卷花托架，由 dress.js 照远近换级（淡进淡出）
//   灯登记在 NIGHT.halos：[x, y, z, 光晕几米, 颜色, { k: 哪一种, s: 放大几倍, yaw: 朝哪, v: 迷宫区哪一套 }]
import * as THREE from 'three';
import { S } from './streetkit.js';

const { sin, cos, tan, PI, min, max, hypot, floor } = Math, TAU = PI * 2, lerp = (a, b, t) => a + (b - a) * t;
const h1 = (i, k) => { let h = Math.imul(i * 7919 + k * 104729 + 17, 1274126177) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };   // 第 i 盏灯的第 k 个随机数（每次打开都一样）

// 每一种灯：I＝多亮、R＝照多远（米）、t＝光场里算哪一种（1 立着的街灯、2 挂着的提灯、3 明火、4 只有光没有灯罩）、
//   g＝玻璃 [几个面（0 圆的、-1 明火）, 下半径, 肚子, 上半径, 半高]、f＝火苗 [底在哪（-1 底～1 顶）, 多高, 多宽]（跟玻璃半高的比例）、bz＝有没有蜡烛（0 油灯头、1 蜡烛）、star＝光芒几成
const KIND = {
  street: { I: 18, R: 16.5, t: 1, g: [0, 0.172, 0.216, 0.208, 0.268], f: [-0.52, 0.8, 0.2], bz: 0, star: 1 },
  quay: { I: 48, R: 27, t: 2, g: null, star: 1 },   // 码头弯脖子灯：铁杆、玻璃跟码头一起砌（pzquay.js），这里只有光
  wall: { I: 7, R: 10.5, t: 2, g: [4, 0.088, 0, 0.14, 0.2], f: [-0.28, 0.62, 0.2], bz: 1, star: 1 },
  gate: { I: 8.5, R: 14, t: 2, g: [4, 0.2, 0, 0.275, 0.33], f: [-0.3, 0.6, 0.17], bz: 1, star: 1 },
  post: { I: 4.6, R: 10, t: 2, g: [4, 0.185, 0, 0.245, 0.29], f: [-0.3, 0.6, 0.17], bz: 1, star: 0.9 },
  lab: { I: 7, R: 15, t: 2, g: [4, 0.19, 0, 0.255, 0.3], f: [-0.3, 0.6, 0.17], bz: 1, star: 0.9 },
  door: { I: 2.4, R: 6.5, t: 2, g: [4, 0.05, 0, 0.076, 0.105], f: [-0.3, 0.62, 0.22], bz: 1, star: 0.7 },
  abbey: { I: 4.8, R: 10, t: 2, g: [4, 0.109, 0, 0.109, 0.19], f: [-0.3, 0.6, 0.2], bz: 1, star: 0.9 },
  hut: { I: 3, R: 9, t: 2, g: [4, 0.063, 0, 0.063, 0.108], f: [-0.3, 0.62, 0.22], bz: 1, star: 0.7 },
  fire: { I: 20, R: 24, t: 3, g: [-1, 0.95, 0, 0.95, 1.25], f: [0, 0, 0], bz: 0, star: 0.5 },
  glow: { I: 11, R: 16, t: 4, g: null, star: 0 },
  pool: { I: 7.5, R: 14, t: 2, g: [0, 0.15, 0.205, 0.17, 0.25], f: [-0.62, 0.86, 0.22], bz: 1, star: 0.8 },   // 转移门广场：池角的金框小提灯（框砌在 pzgrand.js）
  bowl: { I: 21, R: 27, t: 3, g: [-1, 0.95, 0, 0.95, 1.25], f: [0, 0, 0], bz: 1, star: 0.5 },   // 转移门广场：荣誉柱、大门前面的铜火盆（bz 1＝白天熄掉，迷宫那几座是白天也烧）
  hearth: { I: 2.2, R: 6, t: 4, g: null, star: 0 }, room: { I: 3.4, R: 9, t: 4, g: null, star: 0 }, desk: { I: 0.9, R: 4, t: 4, g: null, star: 0 },   // 針葉島大木屋里：炉火、大吊灯、桌灯（2026-12-29）
  cyan: { I: 0, R: 0, t: 0, g: null, star: 0.35 },
};
// 每个时间：ng＝灯照在东西上几成、on＝火苗几成、halo＝光晕几成、eh / ez＝玻璃反的天空（贴地平线 / 头顶）
const TIME = {
  day: { ng: 0, wg: 0, on: 0, halo: 0, eh: [0.62, 0.72, 0.84], ez: [0.2, 0.36, 0.62], sun: 1 },
  dusk: { ng: 0.62, wg: 1.15, on: 0.85, halo: 0.42, eh: [0.95, 0.48, 0.26], ez: [0.3, 0.15, 0.17], sun: 0.7 },
  night: { ng: 1.12, wg: 1, on: 1, halo: 1, eh: [0.03, 0.045, 0.085], ez: [0.01, 0.016, 0.034], sun: 0.08 },
};

// ================= ① 光场 =================
const TW = 512, NC = 400, NZ = 64, NA = 96, STR = 2 + NA / 3;   // 小图多宽；主岛一边几格、别的小块一边几格；一盏灯看几个方向（每格存 4 个、跟隔壁重叠 1 个 → 只要取一次）；一盏灯占几格
// 方向编号（0～4 绕一圈，不用三角函数）：着色器里的 ngDir 是同一条
const dirOf = (p) => { const y = p < 1 ? p : p < 3 ? 2 - p : p - 4, x = (p >= 1 && p < 3 ? -1 : 1) * (1 - Math.abs(y)), l = hypot(x, y); return [x / l, y / l]; }, dirNo = (x, y) => { const p = y / (Math.abs(x) + Math.abs(y) || 1); return x < 0 ? 2 - p : y < 0 ? 4 + p : p; };
export const NG = {   // 每个吃灯光的材质共用
  uPzO: { value: 0 }, uPzF: { value: 1 }, uPzH: { value: new THREE.Vector4(0, -1e4, 0, 0) },   // 转移门广场：挡光的东西那张表从小图第几格开始；角色站在哪 [x, 脚底多高, z, 有没有]；uPzF＝路人有没有画出来
  uNGMap: { value: null }, uNGOn: { value: 0 }, uNGT: { value: 0 }, uNGB: { value: 0 }, uWGOn: { value: 0 },
  uNGZ: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 1, -1)) },   // [x0, z0, 边长, 从第几格开始（-1＝没有）]：主岛、广场码头、迷宫区两套、针叶岛小屋
};
export const NG_GLSL = /* glsl */`
#ifndef NG_WET
#define NG_WET 1.0
#endif
uniform highp sampler2D uNGMap; uniform float uNGOn, uNGT, uNGB; uniform vec4 uNGZ[5];
vec4 ngTx(int i) { return texelFetch(uNGMap, ivec2(i & ${TW - 1}, i >> 9), 0); }
int ngCell(vec2 w) {
  vec2 m = (w - uNGZ[0].xy) / uNGZ[0].z; if (m.x > 0.0 && m.y > 0.0 && m.x < 1.0 && m.y < 1.0) { ivec2 c = ivec2(m * ${NC}.0); return c.x + c.y * ${NC}; }   // 主岛（最常用）
  for (int k = 1; k < 5; k++) { if (uNGZ[k].w < 0.0) continue; vec2 q = (w - uNGZ[k].xy) / uNGZ[k].z; if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) { ivec2 c = ivec2(q * ${NZ}.0); return int(uNGZ[k].w) + c.x + c.y * ${NZ}; } }
  return -1;
}
float ngDir(vec2 v) { float p = v.y / max(abs(v.x) + abs(v.y), 1e-5); return v.x < 0.0 ? 2.0 - p : v.y < 0.0 ? 4.0 + p : p; }
#ifdef PZ_OCC
// 转移门广场：火盆、提灯照出来的影子（2026-12-29；虚幻引擎的灯光影子同一个意思，这里直接用算的，不用影子图）
//   每盏灯四周分 16 个方向，每个方向记着最多 8 样会挡光的东西（柱子、石墩、站着的人）；从灯到这一点拉一条线，看它擦过那样东西多少 → 离挡住的东西越远，影子边越糊；火会跳，影子就跟着晃
uniform float uPzO, uPzF; uniform vec4 uPzH;
float pzMan(float h) { float k = (h - 0.935) / 0.066; return h < 0.50 ? mix(0.12, 0.18, h * 2.0) : (h < 0.82 ? mix(0.18, 0.245, (h - 0.5) * 3.125) : (h < 0.872 ? 0.075 : 0.118 * sqrt(max(0.0, 1.0 - k * k)))); }   // 人从脚到头：腿、身体、肩膀、脖子、头各多宽（半宽几米）
float pzCut(vec2 l, vec3 P, float ly, vec4 b, float ls, float hs) {   // b＝[x, z, 半径（负的＝人）, 顶多高]；ls、hs＝火有多宽、多高（半个）
  vec2 d = P.xz - l, e = b.xy - l; float dd = max(dot(d, d), 1e-4), t = dot(e, d) / dd; if (t <= 0.0 || t >= 0.995) return 1.0;
  float q = abs(e.x * d.y - e.y * d.x) * inversesqrt(dd), r = b.z, w = ls * (1.0 - t) + (r < 0.0 ? 0.045 : 0.012), ft = r < 0.0 ? smoothstep(0.0, 0.16, (1.0 - t) * sqrt(dd)) : 1.0; if (q > abs(r) + w) return 1.0;
#ifdef PZ_OCC_STONE
  if (r > 0.0 && distance(P.xz, b.xy) < r + (abs(r - 0.78) < 0.01 ? 0.06 : 0.32)) return 1.0;   // 石头自己不挡自己（背着灯的那面本来就照不到）
#endif
  float y = mix(ly, P.y, t), hw = hs * (1.0 - t) + 0.02; if (r < 0.0) r = pzMan(clamp((y - b.w) / 1.72 + 1.0, 0.0, 1.0));
  float ov = clamp((min(q + w, r) - max(q - w, -r)) / (2.0 * w), 0.0, 1.0); return 1.0 - ov * ov * (3.0 - 2.0 * ov) * ft * smoothstep(-hw, hw, b.w - y);
}
float pzOcc(vec4 A, vec3 P, int b, float id, float ty) {
  bool fr = ty > 2.5; vec2 o = vec2(sin(uNGT * 4.7 + id * 2.1) + 0.5 * sin(uNGT * 11.3 + id), cos(uNGT * 5.3 + id * 1.7) + 0.5 * cos(uNGT * 9.1 + id * 2.3)), l = A.xz + o * (fr ? 0.075 : 0.005);
  float ly = A.y + (fr ? 0.09 * sin(uNGT * 7.3 + id) : 0.0), ls = fr ? 0.24 : (A.w > 20.0 ? 0.10 : 0.028), hs = fr ? 0.45 : 0.10, v = 1.0; int k = b + 2 + min(int(ngDir(P.xz - A.xz) * 4.0), 15) * 2;
  for (int i = 0; i < 2; i++) { vec4 T = ngTx(k + i) - 1000.0; for (int j = 0; j < 4; j++) { if (T[j] < 0.5) { i = 2; break; } vec4 c = ngTx(int(uPzO + T[j] - 0.5)); if (c.z > 0.0 || uPzF > 0.5) v *= pzCut(l, P, ly, c, ls, hs); } if (v < 0.01) return 0.0; }
  if (uPzH.w > 0.01) v *= mix(1.0, pzCut(l, P, ly, vec4(uPzH.xz, -0.25, uPzH.y + 1.72), ls, hs), uPzH.w);
  return v;
}
#endif
// P＝这一点、N＝朝哪、wr＝背光那面也吃到几成（叶子大、石头小）、rg＝多粗糙、up＝朝天几成；回：照到多亮；S＝亮面的反光
vec3 ngLit(vec4 g, vec3 P, vec3 N, float wr, float rg, float up, out vec3 S) {
  S = vec3(0.0); vec3 E = vec3(0.0);
  vec3 V = cameraPosition - P; float vd = length(V), cf = 1.0 - smoothstep(26.0, 44.0, vd); V /= vd; float a2 = max(rg * rg, 0.03); a2 *= a2; float nv = max(dot(N, V), 0.12); float sk = max(up, 1.0 - smoothstep(9.0, 16.0, vd)); bool shiny = rg < 0.97 && sk > 0.02;   // 远处的墙：铁框的暗纹、反光都看不出来，不算
  int nL = cf > 0.0 ? 4 : 2;   // 远处只算最亮的两盏（后面几盏走远时慢慢淡掉）
  for (int i = 0; i < nL; i++) {
    float q = g[i >> 1], id = (i & 1) == 0 ? mod(q, 2048.0) : floor(q / 2048.0); if (id < 0.5) break;
    int b = int(uNGB) + (int(id) - 1) * ${STR}; vec4 A = ngTx(b); vec3 L = A.xyz - P; float d2 = dot(L, L), w = 1.0 - d2 / (A.w * A.w);
    if (w <= 0.0) continue; if (i > 1) w *= sqrt(cf);
    vec4 B = ngTx(b + 1); float ty = floor(B.w); w *= w; if (ty > 0.5 && B.r * w < 0.006 * (d2 + 1.9)) continue;   // 照到这里已经看不出来：不用查影子
    if (ty < 0.5) { E += B.rgb * w * (0.03 + 0.97 * up); continue; }   // 墙脚打灯溅出来的光：一团淡淡的
    float d = sqrt(d2), dh = length(L.xz); vec3 l = L / d;
    float u = ngDir(-L.xz) * ${(NA / 12).toFixed(1)}, ju = min(floor(u), ${NA / 3 - 1}.0), f = (u - ju) * 3.0; int k0 = min(int(f), 2); vec4 T4 = ngTx(b + 2 + int(ju));
    vec2 s = vec2(T4[k0], T4[k0 + 1]) * 1.04 + 0.3;
    vec2 sv = 1.0 - smoothstep(s, s + 0.5 + 0.12 * s, vec2(dh)); float vis = mix(sv.x, sv.y, f - float(k0)); if (vis < 0.004) continue;
#ifdef PZ_OCC
    float oc = B.r * w * vis / ((d2 + 1.9) * (0.014 + 0.06 * E.r)); if (oc > 1.0) vis *= mix(1.0, pzOcc(A, P, b, id, ty), min(oc - 1.0, 1.0));   // 比前面几盏加起来弱很多的灯：影子看不出来，不算（中间一段慢慢淡掉）
#endif
    float m = 1.0, y = l.y, fl = 0.045 * sin(uNGT * 3.1 + id * 1.7);
    float bk = 0.0, bc = 0.0; if (cf > 0.0 && ty < 2.5 && d < 13.0) { float yw = fract(B.w) * 6.2831853; vec2 h = -L.xz / max(dh, 1e-3); bc = dot(h, vec2(cos(yw), sin(yw))); float c2 = bc * bc; bk = cf * (1.0 - smoothstep(5.0, 13.0, d)) * (ty < 1.5 ? smoothstep(0.9, 1.0, abs(bc * (4.0 * c2 - 3.0))) : smoothstep(0.93, 1.0, 2.0 * abs(bc) * sqrt(max(1.0 - c2, 0.0)))); }   // 铁框挡出来的一条条暗纹
    if (ty < 1.5) m = (1.0 - 0.6 * smoothstep(0.86, 0.985, y)) * (1.0 - 0.93 * smoothstep(0.22, 0.6, -y)) * (1.0 - 0.34 * bk);   // 灯座的圆影、灯帽挡住往上的光、六根铁框
    else if (ty < 2.5) m = (1.0 - 0.62 * smoothstep(0.8, 0.97, y)) * (1.0 - 0.75 * smoothstep(0.5, 0.86, -y)) * (1.0 - 0.36 * bk) * (1.0 - 0.3 * cf * smoothstep(0.99, 1.0, -bc) * step(y, 0.1));
    else if (ty < 3.5) fl = 0.07 * sin(uNGT * 5.1 + id) + 0.06 * sin(uNGT * 11.3 + id * 2.0) + 0.05 * sin(uNGT * 17.9);
    float nd = dot(N, l), nl = clamp((nd + wr) / (1.0 + wr), 0.0, 1.0); vec3 I = B.rgb * (1.0 + fl) * w / (d2 + 1.9);
    E += I * vis * (nl * m + (ty > 2.5 ? 0.24 : wr > 0.3 ? 0.17 : 0.085));   // 火盆照着石头弹回来的多；树叶会透光   // 后面那份＝街上弹来弹去的暖光
    if (nd > 0.0 && shiny) { vec3 H = normalize(l + V); float nh = max(dot(N, H), 0.0), dn = nh * nh * (a2 - 1.0) + 1.0; S += I * m * vis * min(nd * 4.0, 1.0) * min(a2 / (dn * dn) * (0.04 + 0.96 * pow(1.0 - max(dot(V, H), 0.0), 5.0)) * mix(0.3, 0.55, up) / nv, mix(0.9, 4.0, up)) * vec3(1.0, 0.86, 0.66); }
  }
  S *= mix(0.5, 1.0, up) * sk; S = min(S, vec3(4.0)); float eM = max(E.r, 1e-4); return E * vec3(1.0, 0.86, 0.66) / (1.0 + 0.36 * eM);   // 离灯很近的地方亮度收一点，才留得住金黄色（不然整片冲成白的）
}`;
// 门窗投在地上的光（2026-12-24 第十三批）：主岛每一格（3.2 米）一小块表，10×9 个点，每个点一个字节（开根号存）；一次取 4×3 个点，中间照比例接起来
export const WG_GLSL = /* glsl */`
uniform float uWGOn;
float wgB(vec4 T, int i) { int k = i / 3; return float((uint(T[k]) >> uint(8 * (i - k * 3))) & 255u) / 255.0; }
vec3 winGround(vec3 P, vec3 N, float up, int b, float far) {   // b＝这一格的小表在哪（跟灯同一次查到的，不用另外查）
  vec2 m = (P.xz - uNGZ[0].xy) / uNGZ[0].z * ${NC}.0; ivec2 c = ivec2(m);
  vec2 q = (m - vec2(c)) * vec2(9.0, 8.0); ivec2 s = ivec2(q), g = s / ivec2(3, 2), l = s - g * ivec2(3, 2); vec2 f = q - vec2(s); vec4 T = ngTx(b + g.x + g.y * 3); int i = l.y * 4 + l.x;
  float v = mix(mix(wgB(T, i), wgB(T, i + 1), f.x), mix(wgB(T, i + 4), wgB(T, i + 5), f.x), f.y); if (v < 0.004) return vec3(0.0);
  vec4 Y = ngTx(b + 12); vec2 r = m - vec2(c); float h = P.y - mix(mix(Y.x, Y.y, r.x), mix(Y.z, Y.w, r.x), r.y);
  v *= v * 1.6 * far * mix(0.42 * (1.0 - smoothstep(0.2, 2.8, h)) * smoothstep(-2.6, -0.6, h) * (1.0 - 0.6 * clamp(N.y, -1.0, 0.0)), 1.0 - smoothstep(1.0, 3.2, abs(h)), up);   // 地面吃满；墙脚、花盆、人只沾到弹上来的
  return vec3(1.08, 0.5, 0.155) * v;
}`;
// 接到一种材质上。posVar＝世界座标、wExpr＝再乘几成（可以用 up＝朝天几成）、albExpr＝被照的颜色、wr＝背光面吃几成
export function addNight(sh, posVar, wExpr = '1.0', albExpr = 'diffuseColor.rgb', wr = 0.12, sK = '') {   // sK＝亮面的反光再乘几成
  Object.assign(sh.uniforms, NG);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NG_GLSL + WG_GLSL).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
int ngK = uNGOn > 0.001 ? ngCell((${posVar}).xz) : -1; vec4 ngG = ngK < 0 ? vec4(0.0) : ngTx(ngK);
if (ngG.x > 0.5) {   // 夜灯（黄昏刚点灯时淡一点）：这一格照得到灯才算
  vec3 ngN = inverseTransformDirection(normal, viewMatrix), ngS; float up = smoothstep(0.3, 0.7, ngN.y);
#ifdef STANDARD
  float ngR = clamp(roughnessFactor * mix(1.0, 0.56, up * NG_WET), 0.2, 1.0);   // 夜里地上有露水，石板亮一点（草地不会，见 grass.js 的 NG_WET）
#else
  float ngR = 1.0;
#endif
  vec3 ngC = ngLit(ngG, ${posVar}, ngN, ${wr.toFixed(2)}, ngR, up, ngS);
  totalEmissiveRadiance += ((${albExpr}) * ngC * (${wExpr}) + ngS${sK}) * uNGOn;
}
if (ngG.z > 0.5 && uWGOn > 0.001) { float wgD = distance(cameraPosition, ${posVar}); if (wgD < 120.0) { vec3 wgN = inverseTransformDirection(normal, viewMatrix); totalEmissiveRadiance += (${albExpr}) * winGround(${posVar}, wgN, smoothstep(0.3, 0.7, wgN.y), int(ngG.z), 1.0 - smoothstep(70.0, 120.0, wgD)) * uWGOn; } }`);
}

// ================= ② 玻璃灯罩 =================
const GLASS_VS = /* glsl */`
attribute vec4 aP, aR, aX, aC; attribute vec2 aF; uniform float uT;   // aP＝中心、编号；aR＝下半径、弯多少、上半径、半高；aX＝几个面、朝哪 cos sin、蜡烛；aC＝颜色、多亮；aF＝火苗底、火苗高
varying vec3 vP, vC; flat varying vec4 vR, vX, vK; flat varying vec2 vF; flat varying float vId; varying vec3 vW;
void main() {
  float n = aX.x, a = position.x + (n > 3.5 && n < 4.5 ? 0.2617994 : n > 4.5 ? 0.5235988 : 0.0), v = position.y, r = mix(mix(aR.x, aR.y, v), mix(aR.y, aR.z, v), v);
  if (n > 0.5) { float sg = 6.2831853 / n, ph = mod(a + sg * 0.5, sg) - sg * 0.5; r /= cos(ph); }
  vec3 p = vec3(cos(a) * r, (v * 2.0 - 1.0) * aR.w, sin(a) * r); vP = p; vR = aR; vX = aX; vK = aC; vF = aF; vId = aP.w;
  vec3 w = aP.xyz + vec3(p.x * aX.y - p.z * aX.z, p.y, p.x * aX.z + p.z * aX.y); vW = w;
  vec3 c = cameraPosition - aP.xyz; vC = vec3(c.x * aX.y + c.z * aX.z, c.y, -c.x * aX.z + c.z * aX.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const GLASS_FS = /* glsl */`
precision highp float;
uniform float uT, uLpOn, uLpSun; uniform vec3 uLpEH, uLpEZ, uSunW; varying vec3 vP, vC, vW; flat varying vec4 vR, vX, vK; flat varying vec2 vF; flat varying float vId;
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 sky(vec3 r) { float s = max(dot(r, uSunW), 0.0); return mix(uLpEH * mix(0.35, 1.0, smoothstep(-0.25, 0.05, r.y)), uLpEZ, smoothstep(0.0, 0.7, r.y)) + vec3(1.0, 0.86, 0.66) * uLpSun * (14.0 * pow(s, 900.0) + 0.5 * pow(s, 24.0)); }
void main() {
  vec3 d = normalize(vP - vC); vec4 o; float n = vX.x, H = vR.w, id = vId;
  if (n < -0.5) {   // 火盆的明火：顺着视线走 22 步，把火焰一层层加起来
    vec3 rd = d, sum = vec3(0.0); float al = 0.0, B = 2.0 * vR.x / 22.0, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < 22; i++) {
      vec3 p = vP + rd * (float(i) + j) * B; float v = (p.y + H) / (2.0 * H); if (v < 0.0 || v > 1.0) continue;
      vec3 q = p * vec3(2.9, 1.35, 2.9) - vec3(0.0, uT * 2.6, 0.0) + id; float a = n3(q) * 0.55 + n3(q * 2.2 + 5.0) * 0.3 + n3(q * 4.7) * 0.18, sw = 0.3 * v * v;
      float r = length(p.xz + sw * vec2(sin(uT * 2.1 + v * 4.0), cos(uT * 1.7 + v * 3.0))) / (vR.x * (0.92 * pow(1.0 - v, 0.6) * (0.9 + 0.8 * v) + 0.06)), k = smoothstep(0.0, 0.4, (1.0 - r) - (a - 0.2) * (0.5 + v * 1.5)) * smoothstep(0.0, 0.06, v);
      sum += k * mix(vec3(1.0, 0.17, 0.015), vec3(1.0, 0.56, 0.14), smoothstep(0.3, 1.0, k * (1.2 - v))) * mix(0.62, 0.42, v); al += k * 0.1;
    }
    float fOn = vX.w > 0.5 ? uLpOn : max(uLpOn, 0.92), dK = smoothstep(0.72, 1.0, uLpSun); o = vec4(sum * 0.36 * fOn * (1.0 + 0.9 * dK), min(al * mix(0.35, 0.80, dK), mix(0.5, 0.85, dK)) * fOn);   /* 明火白天也烧着；大太阳底下要亮一点、实一点才看得到 */ if (max(o.r, o.a) < 0.002) discard;
  } else {
    float rm = mix(mix(vR.x, vR.y, 0.5), mix(vR.y, vR.z, 0.5), 0.5), v = vP.y / H, r = length(vP.xz), th = atan(vP.z, vP.x), sl = (vR.x - vR.z) / (2.0 * H); vec3 N; vec2 pq; float hw = 1e3;
    if (n > 0.5) { float sg = 6.2831853 / n, fa = floor(th / sg + 0.5) * sg; N = normalize(vec3(cos(fa), sl, sin(fa))); pq = vec2(r * sin(th - fa), vP.y); hw = r * cos(th - fa) * tan(sg * 0.5); } else { float t = v * 0.5 + 0.5, dr = ((vR.y - vR.x) * (1.0 - t) + (vR.z - vR.y) * t) / H; N = normalize(vec3(vP.x / r, -dr, vP.z / r)); pq = vec2(th * rm, vP.y); }
    vec2 g = pq / rm * 3.1 + id * 3.7; float e = 0.12, w0 = n2(g), px = max(length(dFdx(pq)), length(dFdy(pq))) / rm, nk = 1.0 - smoothstep(0.12, 0.5, px);   // 手工玻璃：一块块微微的起伏
    vec2 wb = (vec2(n2(g + vec2(e, 0.0)), n2(g + vec2(0.0, e))) - w0) / e * nk; vec3 T = normalize(cross(vec3(0, 1, 0), N)), Bt = cross(N, T);
    vec3 Nw = normalize(N + (T * wb.x + Bt * wb.y) * 0.13); d = normalize(d + (T * wb.x + Bt * wb.y) * 0.075);
    float A = max(dot(d.xz, d.xz), 1e-3), iA = 1.0 / sqrt(A), t = max(-dot(vP.xz, d.xz) / A, 0.0), lat = (vP.x * d.z - vP.z * d.x) * iA; vec3 q = vP + d * t;
    // 火苗：一滴水的样子，尖端轻轻摆；离得很远时宽度不小于一个多像素
    float fy = vF.x * H, fh = vF.y * H, fv = (q.y - fy) / fh, pw = max(fwidth(lat), 1e-5), sw = (sin(uT * 2.6 + id * 2.1) * 0.6 + sin(uT * 7.3 + id) * 0.25) * rm * 0.05, x = lat - sw * max(fv, 0.0) * max(fv, 0.0);
    float gv = clamp(fv, 0.0, 1.0), W0 = rm * (n > 0.5 ? 0.24 : 0.21), wd = W0 * (pow(gv, 0.5) * pow(1.0 - gv, 0.72) * 1.55 + 0.03), wq = max(wd, pw * 0.8), lum = wd / wq, ex = abs(x) / wq, inF = smoothstep(-0.02, 0.03, fv) * (1.0 - smoothstep(0.96, 1.03, fv));
    float fo = (1.0 - smoothstep(0.45, 1.08, ex)) * inF * lum, fi = (1.0 - smoothstep(0.1, 0.72, ex / max(1.0 - 0.45 * gv, 0.2))) * inF * smoothstep(0.02, 0.2, fv) * (1.0 - smoothstep(0.55, 0.9, fv)) * lum, fk = 1.0 + 0.05 * sin(uT * 2.3 + id * 1.7) + 0.035 * sin(uT * 6.7 + id * 3.3);
    float on = uLpOn * vK.a * fk; vec3 em = (fo * vec3(1.0, 0.27, 0.03) * 2.3 + fi * mix(vec3(1.0, 0.44, 0.09), vec3(1.0, 0.8, 0.42), smoothstep(0.1, 1.0, fi)) * 6.5) * on; float al = fo * 0.75 * uLpOn;
    em += vec3(1.0, 0.36, 0.07) * 0.62 * on * exp(-dot(vec2(x, (fv - 0.42) * fh * 0.62), vec2(x, (fv - 0.42) * fh * 0.62)) / (rm * rm * 0.16));   // 火苗周围的空气也亮
    // 蜡烛／油灯头
    float cr = rm * (vX.w > 0.5 ? 0.34 : 0.25), ct = fy + fh * 0.03, cb = smoothstep(cr + pw, cr - pw, abs(lat)) * smoothstep(ct + pw, ct - pw, q.y);
    if (cb > 0.001) { float sh = sqrt(max(1.0 - lat * lat / (cr * cr), 0.0)), dn = max((ct - q.y) / rm, 0.0); vec3 wax = vX.w > 0.5 ? vec3(0.8, 0.68, 0.47) : vec3(0.42, 0.27, 0.09); vec3 amb = (uLpEH * 0.55 + uLpEZ * 0.2) * (0.45 + 0.55 * sh);
      em = mix(em, wax * (amb + on * (vX.w > 0.5 ? vec3(1.0, 0.45, 0.12) * (1.5 * exp(-dn * 3.2) + 0.1) : vec3(1.0, 0.6, 0.25) * 0.7 * exp(-dn * 2.0) * (0.3 + sh))), cb); al = max(al, cb); }
    float wk = smoothstep(rm * 0.022 + pw, rm * 0.022 - pw * 0.3, abs(lat)) * smoothstep(ct - pw, ct, q.y) * smoothstep(ct + rm * 0.17 + pw, ct + rm * 0.17, q.y); em *= 1.0 - 0.8 * wk * (1.0 - uLpOn); al = max(al, wk * (1.0 - 0.8 * uLpOn));   // 烛芯
    // 玻璃本身：吃到火光（离火近的地方亮）、边上一圈亮、上面熏黑一点
    vec3 fp = vec3(0.0, fy + fh * 0.42, 0.0), tl = vP - fp; float dl = length(tl), Eg = max(dot(N, tl / dl), 0.0) * rm * rm / (dl * dl + 0.12 * rm * rm);
    float ed = n > 0.5 ? min(hw - abs(pq.x), min(H - vP.y, H + vP.y) * 1.0) / rm : min(H - vP.y, H + vP.y) / rm, rim = exp(-ed * ed / 0.006) * nk, gr = n2(pq / rm * 9.0 + id), dirt = n2(pq / rm * 2.3 + id * 1.3), soot = smoothstep(0.15, 1.05, v + 0.35 * (dirt - 0.5)), fr = 0.12 + 0.1 * dirt + 0.05 * gr * nk + 0.16 * rim + 0.07 * soot + 0.06 * smoothstep(0.35, 1.0, -v);
    vec3 gc = mix(vec3(1.0, 0.47, 0.12), vec3(1.0, 0.27, 0.035), smoothstep(0.6, 2.1, dl / rm)); vec3 ge = gc * Eg * fr * 2.5 * on;
    // 后面那片玻璃、灯底、灯顶：从里面看也是亮的
    float hx = sqrt(max(rm * rm - lat * lat, 0.0)) * iA; vec3 p1 = vP + d * (t + hx), t1 = p1 - fp; float d1 = length(t1), in1 = 1.0 - smoothstep(H * 0.98, H * 1.03, abs(p1.y)); vec3 be = vec3(1.0, 0.36, 0.07) * (0.13 * rm * rm / (d1 * d1 + 0.1 * rm * rm)) * mix(1.7, 1.0, in1) * (1.0 - 0.35 * smoothstep(0.1, 1.0, p1.y / H)) * on * (1.0 - cb);
    // 反光：天空、太阳；掠射角最亮
    float nv = clamp(dot(-normalize(vP - vC), Nw), 0.0, 1.0), F = 0.045 + 0.955 * pow(1.0 - nv, 5.0); vec3 R = reflect(normalize(vP - vC), Nw); R = vec3(R.x * vX.y - R.z * vX.z, R.y, R.x * vX.z + R.z * vX.y); vec3 rf = sky(R) * F;
    float rim2 = rim * (0.35 + 0.65 * gr); rf += (uLpEH * 0.22) * rim2 + (uLpEH * 0.07) * (0.35 + 0.65 * dirt);   // 玻璃边：厚的地方亮一条；薄薄一层灰白天看得到
    vec3 tint = mix(vec3(0.97, 0.96, 0.9), vec3(0.55, 0.44, 0.32), soot * 0.55); float ab = 0.1 + 0.14 * dirt + 0.34 * soot * (0.5 + 0.5 * dirt) + 0.2 * rim2;
    o.rgb = ((em * vK.rgb + be * vK.rgb) * tint * (1.0 - 0.25 * soot) + ge * vK.rgb) * (1.0 - F) + rf; o.a = 1.0 - (1.0 - F) * (1.0 - max(al, ab));
  }
  gl_FragColor = o;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ================= ③ 光晕 =================
const HALO_VS = (z) => /* glsl */`
attribute vec4 aP, aC; attribute vec4 aS; uniform float uT, uLpHalo, uLab; uniform vec2 uRes, uFog; ${z ? 'uniform sampler2D tZ;' : ''}   // aS＝[光晕几米, 光芒几成, 哪一套（3＝转移门的青光：入夜才亮，原著黄昏那张没有）, 灯罩半径]
varying vec2 vQ; flat varying vec3 vCol; flat varying vec4 vS;
void main() {
  vQ = position.xy; vec4 c = viewMatrix * vec4(aP.xyz, 1.0); float dist = -c.z; gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vCol = vec3(0.0); vS = vec4(0.0);
  if (dist < 0.25 || uLpHalo < 0.002 || (aS.z > 0.5 && aS.z < 2.5 && abs(aS.z - uLab) > 0.5)) return;
  float ppm = projectionMatrix[1][1] * uRes.y * 0.5 / dist, sc = uRes.y / 1080.0, R = aS.x * ppm, R2 = clamp(R, 7.0 * sc, 0.34 * uRes.y);
  vec4 cp = projectionMatrix * c; vec2 ndc = cp.xy / cp.w; if (max(abs(ndc.x) - 2.0 * R2 / uRes.x, abs(ndc.y) - 2.0 * R2 / uRes.y) > 1.0) return;
  float vis = 1.0;
${z ? `  // 灯芯有几成被挡住：在灯罩那么大的一圈里看 13 个点，前面有东西就算挡住
  { vec2 uv = ndc * 0.5 + 0.5, rr = max(aS.w * ppm * 0.85, 1.3 * sc) / uRes; float s = 0.0, lim = dist - 0.1 - aS.w * 1.3 - dist * 0.004; for (int i = 0; i < 13; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) / 12.0); s += smoothstep(-0.08, 0.08, -textureLod(tZ, clamp(uv + vec2(cos(a), sin(a)) * r * rr, 0.001, 0.999), 0.0).r - lim); } vis = s / 13.0; vis = vis * vis * (3.0 - 2.0 * vis); }
  if (vis < 0.004) return;` : ''}
  float k = vis * uLpHalo * aC.a * (aS.z > 2.5 ? smoothstep(0.5, 1.0, uLpHalo) : 1.0) * (1.0 + 0.05 * sin(uT * 2.3 + aP.w * 1.7) + 0.035 * sin(uT * 6.7 + aP.w * 3.3));
  k *= mix(0.42, 1.0, min(R / (7.0 * sc), 1.0)) * (1.0 - smoothstep(uFog.x, uFog.y, dist)) * (1.0 - 0.86 * smoothstep(0.1, 0.7, R / uRes.y));   // 很远：小而暗一点；贴得很近：别糊住画面
  k *= 1.0 - smoothstep(40.0, 110.0, dist) * mix(0.5, 0.36, smoothstep(300.0, 560.0, dist));   // 站在街上往远处看，几十盏灯叠在一起：每盏淡一点，才不会糊成一片白
  vCol = aC.rgb * k; vS = vec4(R2, aS.y * (1.0 - 0.85 * smoothstep(0.18, 0.7, R / uRes.y)), 1.0 - smoothstep(3.0 * sc, 14.0 * sc, aS.w * ppm), sc);   // z＝灯罩小到看不清几成（自己画一颗亮芯）
${z ? '' : '  { vec4 c2 = projectionMatrix * vec4(c.xyz * (1.0 - min(0.3, (0.3 + aS.w * 1.6) / dist)), 1.0); cp.z = c2.z / c2.w * cp.w; }   // 往镜头挪一点点，才不会被自己的灯罩挡掉'}
  gl_Position = vec4((ndc + position.xy * R2 * 2.0 / uRes) * cp.w, cp.z, cp.w);
}`;
const HALO_FS = /* glsl */`
precision highp float; varying vec2 vQ; flat varying vec3 vCol; flat varying vec4 vS;
void main() {
  float r = length(vQ); if (r >= 1.0) discard; float w = 1.0 - r * r; w *= w; vec2 a = abs(vQ), p = vQ * vS.x / vS.w; float pr = dot(p, p);
  float sm = vS.w < 0.8 ? 0.64 / (vS.w * vS.w) : 1.0; pr /= sm; vec3 c = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.72, 0.34), exp(-pr / 1.6)) * exp(-pr / 3.2) * 1.7 * vS.z / sqrt(sm);                                                     // 远处：一颗干净的小亮点
  c += vec3(1.0, 0.5, 0.15) * (0.36 / (1.0 + r * r / 0.0042)) * w;                                               // 近处一圈紧的光
  c += vec3(1.0, 0.36, 0.09) * (0.1 / (1.0 + r * r / 0.05)) * w * w;                                            // 外面很宽很淡
  float ry = exp(-a.x * a.x / (0.00012 + 0.0006 * a.y)) / (1.0 + a.y * 13.0), rx = exp(-a.y * a.y / (0.00012 + 0.0006 * a.x)) / (1.0 + a.x * 16.0);
  c += vec3(1.0, 0.56, 0.2) * (ry * 0.42 + rx * 0.2) * w * vS.y * (1.0 - vS.z * 0.55);                            // 直的、横的光芒（像原作）
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  gl_FragColor = vec4(max(c * vCol + n * 0.0012 * step(0.0005, vCol.r), 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>                              // 一点点抖动：很淡的地方不会一圈一圈
}`;

// 房子的格子（40 米一格，查「这里在不在谁的屋里」用）
const GS = 40;
function houseGrid(houses) {
  const HB = houses.filter((h) => !h.gone && h.w).map((h) => ({ x: h.x, z: h.z, a: h.w / 2, b: h.d / 2, c: cos(h.yaw), s: sin(h.yaw), r: hypot(h.w, h.d) / 2 })), grid = new Map();
  HB.forEach((h) => { const k = `${floor(h.x / GS)},${floor(h.z / GS)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(h); }); return grid;
}
// ---- 门窗投在地上的光：每扇亮着的门窗 { x, z, nx, nz（朝外）, w（半宽）, h（窗中心离地）, y（地面）, I } ----
//   只是算数字，不用场景、不用显卡：另外一条线可以先算好（geow.js 的「winlight」）→ { u0, v0, nu, nv 哪一块, on 哪几格有光, nt 几格, D 每格 13 个点 }
export function winLight({ houses, main, wins }) {
    const grid = houseGrid(houses);
    const cs = main[2] / NC, R = 5, sx = cs / 9, sz = cs / 8;
    // 贴着别家的墙、朝着别家屋里的窗：照不到地，不算
    const W = wins.filter((q) => { const x = q.x + q.nx * 0.9, z = q.z + q.nz * 0.9, gx = floor(x / GS), gz = floor(z / GS); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const h of grid.get(`${gx + a},${gz + b}`) || []) { const dx = x - h.x, dz = z - h.z; if (Math.abs(dx * h.c + dz * h.s) < h.a - 0.1 && Math.abs(-dx * h.s + dz * h.c) < h.b - 0.1) return false; } return true; });
    let u0 = NC, u1 = 0, v0 = NC, v1 = 0; for (const q of W) { u0 = min(u0, (q.x - R - main[0]) / cs); u1 = max(u1, (q.x + R - main[0]) / cs); v0 = min(v0, (q.z - R - main[1]) / cs); v1 = max(v1, (q.z + R - main[1]) / cs); }
    u0 = max(0, floor(u0)); v0 = max(0, floor(v0)); u1 = min(NC - 1, floor(u1)); v1 = min(NC - 1, floor(v1));
    const nu = u1 - u0 + 1, nv = v1 - v0 + 1, GX = nu * 9 + 1, GY = nv * 8 + 1, ox = main[0] + u0 * cs, oz = main[1] + v0 * cs, acc = new Float32Array(GX * GY), on = new Uint8Array(nu * nv), cx = nu + 1, cyA = new Float32Array(cx * (nv + 1)), cyB = new Float32Array(cx * (nv + 1));   // acc：格子点多亮；cyA / cyB：格子角的地面高度
    for (const q of W) {
      const i0 = max(0, Math.ceil((q.x - R - ox) / sx)), i1 = min(GX - 1, floor((q.x + R - ox) / sx)), j0 = max(0, Math.ceil((q.z - R - oz) / sz)), j1 = min(GY - 1, floor((q.z + R - oz) / sz)), h2 = q.h * q.h + 0.25, A = q.I * q.h, iR = 1 / (R * R), w7 = q.w * 0.7;
      for (let j = j0; j <= j1; j++) {
        const dz = oz + j * sz - q.z; let a = i0, b = i1; if (Math.abs(q.nx) > 1e-3) { const t = ((-0.7 - dz * q.nz) / q.nx + q.x - ox) / sx; if (q.nx > 0) a = max(a, Math.ceil(t)); else b = min(b, floor(t)); } else if (dz * q.nz < -0.7) continue;   // 只走墙外那一半
        for (let i = a, o = j * GX + a; i <= b; i++, o++) {
          const dx = ox + i * sx - q.x, d = dx * q.nx + dz * q.nz, l = Math.abs(dx * q.nz - dz * q.nx) - w7, aa = l > 0 ? l * l : 0, e = 1 - (d * d + aa) * iR; if (e <= 0) continue;
          const dd = (d > 0 ? d : 0) + 0.3, r2 = dd * dd + aa + h2; acc[o] += ((A * dd * e * e) / (r2 * r2)) * (d < 0 ? 1 + d / 0.75 : 1);
        }
      }
      const a0 = max(0, floor((q.x - R - ox) / cs)), a1 = min(nu, floor((q.x + R - ox) / cs) + 1), b0 = max(0, floor((q.z - R - oz) / cs)), b1 = min(nv, floor((q.z + R - oz) / cs) + 1);
      for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const dx = ox + i * cs - q.x, dz = oz + j * cs - q.z, r = 0.6 + dx * dx + dz * dz, w = 1 / (r * r), o = i + j * cx; cyA[o] += q.y * w; cyB[o] += w; if (i < nu && j < nv) on[i + j * nu] = 1; }
    }
    const by = new Uint8Array(GX * GY); for (let i = 0; i < by.length; i++) if (acc[i] > 0.0015) by[i] = min(255, Math.sqrt(acc[i] / 1.6) * 255 + 0.5);
    let nt = 0; for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { if (!on[u + v * nu]) continue; let k = 0; for (let j = 0; j <= 8 && !k; j++) for (let i = 0, o = (v * 8 + j) * GX + u * 9; i <= 9; i++, o++) if (by[o]) { k = 1; break; } on[u + v * nu] = k; nt += k; }
    const D = new Float32Array(nt * 13 * 4); let o = 0;
    for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
      if (!on[u + v * nu]) continue; 
      for (let gz = 0; gz < 4; gz++) for (let gx = 0; gx < 3; gx++) { const p = (v * 8 + gz * 2) * GX + u * 9 + gx * 3, p1 = p + GX, p2 = p1 + GX; D[o++] = by[p] + by[p + 1] * 256 + by[p + 2] * 65536; D[o++] = by[p + 3] + by[p1] * 256 + by[p1 + 1] * 65536; D[o++] = by[p1 + 2] + by[p1 + 3] * 256 + by[p2] * 65536; D[o++] = by[p2 + 1] + by[p2 + 2] * 256 + by[p2 + 3] * 65536; }
      for (let k = 0; k < 4; k++) { const c = u + (k & 1) + (v + (k >> 1)) * cx; D[o++] = cyB[c] > 0 ? cyA[c] / cyB[c] : 0; }
    }
    return { u0, v0, nu, nv, on, nt, D };
}

// ================= 建起来 =================
//   houses＝挡光的房子；labV()＝迷宫区现在哪一套；depth＝有没有深度图（没有就画在场景里，照旧被挡）
export function buildLamps({ scene, renderer, NIGHT, houses, main, labV, depth, off = false, wins = () => [], winLit = null, bake = null, cuts = [] }) {   // wins()＝照得到地的亮门窗；winLit＝另外一条线先算好的 winLight；bake＝存档（bake.js）；cuts＝转移门广场会挡住灯光的东西 [世界 x, z, 半径（负的＝站着的人）, 顶多高]
  const tB = performance.now();
  const U = { uNGOn: NG.uNGOn, uWGOn: NG.uWGOn, uLpOn: { value: 0 }, uLpHalo: { value: 0 }, uLpSun: { value: 1 }, uLpEH: { value: new THREE.Vector3(...TIME.day.eh) }, uLpEZ: { value: new THREE.Vector3(...TIME.day.ez) } };   // 慢慢换时间时照比例走的
  const C = { uT: NG.uNGT, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uRes: { value: new THREE.Vector2(1920, 1080) }, uFog: { value: new THREE.Vector2(1e8, 2e8) }, uLab: { value: 1 }, tZ: { value: null } };
  const c = new THREE.Color(), lamps = NIGHT.halos.map((q, i) => {
    const [x, y, z, r, hex, o = {}] = q, k = o.k || 'glow', K = KIND[k], s = o.s || 1, w = h1(i, 1), b = 0.85 + 0.3 * h1(i, 2); c.set(hex);
    const col = k === 'cyan' ? [c.r, c.g, c.b] : [1, c.g * (0.8 + 0.26 * w), c.b * (0.5 + 0.7 * w)];   // 同一种灯也不一样：亮度差一成半、有的偏橙有的偏黄
    return { i: i + 1, x, y, z, r, k, K, s, yaw: o.yaw || 0, v: o.v || 0, zone: o.zone || null, col, b, w };
  });
  // ---- 光场的小图 ----
  const LV = lamps.filter((l) => l.K.I > 0), cells = [], T0 = NIGHT.zoneRect || {};
  const Z = [main, null, null, null, null], nameOf = ['', 'plaza', 'low', 'high', 'hut'], inMain = (x, z) => x > main[0] && x < main[0] + main[2] && z > main[1] && z < main[1] + main[2];
  for (let k = 1; k < 5; k++) { const L = LV.filter((l) => l.zone === nameOf[k]); if (!L.length) continue; const R = max(...L.map((l) => l.K.R * min(l.s, 1.2))), x0 = min(...L.map((l) => l.x)) - R, z0 = min(...L.map((l) => l.z)) - R; Z[k] = [x0, z0, max(max(...L.map((l) => l.x)) + R - x0, max(...L.map((l) => l.z)) + R - z0)]; }
  const list = LV.map((l) => ({ x: l.x, y: l.y, z: l.z, R: l.K.R * (l.k === 'street' ? min(l.s / 1.18, 1.2) : 1), t: l.K.t, yaw: l.yaw, zi: max(0, nameOf.indexOf(l.zone || '')), I: l.K.I * (l.k === 'street' ? (l.s / 1.18) ** 1.6 : 1) * l.b, col: l.col }));
  for (const [x, z, r, hex, y = 0] of NIGHT.ground) { c.set(hex); list.push({ x, y, z, R: r * 1.25, t: 0, yaw: 0, zi: 0, I: 0.8, col: [c.r, c.g, c.b] }); }
  if (list.length > 2046) console.warn('灯太多，光场放不下', list.length);
  let at = 0; const base = Z.map((q, k) => { if (!q) return -1; const b = at; at += k ? NZ * NZ : NC * NC; return b; }), LB = at, total = LB + list.length * STR, TH = Math.ceil(total / TW), per = new Map(); let D = new Float32Array(TW * TH * 4);
  let worst = 0, avg = 0, wgN = 0, wgMs = 0;
  // 光场的小图存起来了（2026-12-25）：灯一盏都没变才用
  const sig = [list.length, total, NC, list.reduce((q, l) => q + l.x * 3 + l.z + l.y * 5 + l.I * 7 + l.R + l.col[1] + l.yaw * 11, 0)].join(), SV = bake && bake.get('lamp');
  if (SV && SV.sig === sig) ({ D, worst, avg } = SV); else {
  // 每盏灯往四周看：几米外碰到房子
  const grid = houseGrid(houses);
  const CA = Array.from({ length: NA }, (_, i) => dirOf((i / NA) * 4));
  list.forEach((l) => {
    const sh = (l.sh = new Float32Array(NA).fill(1e3)); if (!l.t || l.zi) return;
    const gx = floor(l.x / GS), gz = floor(l.z / GS);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const h of grid.get(`${gx + a},${gz + b}`) || []) {
      const dx = h.x - l.x, dz = h.z - l.z; if (hypot(dx, dz) > l.R + h.r) continue;
      const px = -(dx * h.c + dz * h.s), pz = -(-dx * h.s + dz * h.c); if (Math.abs(px) < h.a && Math.abs(pz) < h.b) continue;   // 灯在这栋的格子里（拱门底下）：不挡
      for (let k = 0; k < NA; k++) {
        const ux = CA[k][0] * h.c + CA[k][1] * h.s, uz = -CA[k][0] * h.s + CA[k][1] * h.c; let t0 = 0, t1 = 1e3;
        for (const [p, u, e] of [[px, ux, h.a], [pz, uz, h.b]]) { if (Math.abs(u) < 1e-6) { if (Math.abs(p) > e) t1 = -1; continue; } const q0 = (-e - p) / u, q1 = (e - p) / u; t0 = max(t0, min(q0, q1)); t1 = min(t1, max(q0, q1)); }
        if (t1 > t0 && t0 < sh[k]) sh[k] = t0;
      }
    }
  });
  list.forEach((l, i) => {
    const o = (LB + i * STR) * 4; D[o] = l.x; D[o + 1] = l.y; D[o + 2] = l.z; D[o + 3] = l.R; for (let k = 0; k < 3; k++) D[o + 4 + k] = l.col[k] * l.I; D[o + 7] = l.t + min(0.9999, (((l.yaw / TAU) % 1) + 1) % 1);
    for (let j = 0; j < NA / 3; j++) for (let k = 0; k < 4; k++) D[o + 8 + j * 4 + k] = l.sh[(j * 3 + k) % NA];
  });
  list.forEach((l, i) => {
    const q = Z[l.zi], n = l.zi ? NZ : NC, cs = q[2] / n, i0 = max(0, floor((l.x - l.R - q[0]) / cs)), i1 = min(n - 1, floor((l.x + l.R - q[0]) / cs)), j0 = max(0, floor((l.z - l.R - q[1]) / cs)), j1 = min(n - 1, floor((l.z + l.R - q[1]) / cs));
    for (let j = j0; j <= j1; j++) for (let a = i0; a <= i1; a++) {
      const dx = max(0, Math.abs(q[0] + (a + 0.5) * cs - l.x) - cs / 2), dz = max(0, Math.abs(q[1] + (j + 0.5) * cs - l.z) - cs / 2), d2 = dx * dx + dz * dz; if (d2 >= l.R * l.R) continue;
      if (l.sh) { let on = false; for (let e = 0; e < 9 && !on; e++) { const x = q[0] + (a + (e % 3) / 2) * cs - l.x, z = q[1] + (j + floor(e / 3) / 2) * cs - l.z, k = (dirNo(x, z) / 4) * NA, k0 = floor(k), s = max(l.sh[k0 % NA], l.sh[(k0 + 1) % NA]) * 1.04 + 0.3; on = hypot(x, z) < s * 1.12 + 0.9; } if (!on) continue; }   // 整格都在房子后面：这盏灯不用记
      const w = (1 - d2 / (l.R * l.R)) ** 2, e = l.t ? (l.I * w) / (d2 + 9) : 0.3 * w, key = base[l.zi] + a + j * n; let L = per.get(key); if (!L) per.set(key, (L = [])); L.push([e, i + 1]);
    }
  });
  let avgN = 0; for (const [key, L] of per) { L.sort((a, b) => b[0] - a[0]); let sm = 0; for (const e of L) sm += e[0]; while (L.length > 1 && L[L.length - 1][0] < 0.03 * sm) L.pop(); worst = max(worst, L.length); avgN += L.length; const g = [0, 0, 0, 0, 0, 0, 0, 0]; for (let k = 0; k < min(8, L.length); k++) g[k] = L[k][1]; for (let k = 0; k < 2; k++) D[key * 4 + k] = g[k * 2] + g[k * 2 + 1] * 2048; }   // 着色器只看最亮的四盏；第 3 个数＝门窗光那一块表在哪
  avg = +(avgN / per.size).toFixed(2); if (bake) bake.put('lamp', () => ({ sig, D: D.slice(0, total * 4), worst, avg }));
  }
  if (main) {   // 门窗光接在灯的后面：每格 13 个点；那一格的第 3 个数＝它的资料从第几个点开始
    const t0 = performance.now(), q = winLit || winLight({ houses, main, wins: wins() }), D2 = new Float32Array(TW * Math.ceil((total + q.nt * 13) / TW) * 4); D2.set(D.subarray(0, total * 4)); D2.set(q.D, total * 4); D = D2; let b = total; wgN = q.nt;
    if (q.nt) for (let v = 0; v < q.nv; v++) for (let u = 0; u < q.nu; u++) if (q.on[u + v * q.nu]) { D[(base[0] + u + q.u0 + (v + q.v0) * NC) * 4 + 2] = b; b += 13; } wgMs = performance.now() - t0;
  }
  if (cuts.length) {   // 转移门广场：每盏灯那 128 格（本来记「几米外碰到房子」，广场上全是 1000）改记「哪个方向有什么东西挡着」：1000＋第几样。别的材质读到还是「一公里内没有房子」，不受影响
    const b0 = D.length / 4, D3 = new Float32Array(TW * Math.ceil((b0 + cuts.length) / TW) * 4); D3.set(D); cuts.forEach((q, i) => D3.set(q, (b0 + i) * 4)); D = D3; NG.uPzO.value = b0;
    list.forEach((l, i) => {
      if (l.zi !== 1 || !l.t) return; const o = (LB + i * STR) * 4 + 8, near = cuts.map(([x, z, r], n) => ({ n, x: x - l.x, z: z - l.z, r: Math.abs(r), d: hypot(x - l.x, z - l.z) })).filter((q) => q.d > 0.4 && q.d - q.r < l.R);   // 0.4 米以内＝灯自己的座
      for (let k = 0; k < 16; k++) {
        const dirs = Array.from({ length: 9 }, (_, j) => dirOf((k + j / 8) / 4)), hit = near.filter((q) => { const e = q.r + 0.4; if (q.d <= e) return true; const s = e / q.d, c = Math.sqrt(1 - s * s), ux = q.x / q.d, uz = q.z / q.d; return dirs.some(([a, b]) => a * ux + b * uz > c) || (dirNo(ux, uz) * 4 >= k && dirNo(ux, uz) * 4 < k + 1); }).sort((a, b) => a.d / a.r - b.d / b.r);
        for (let j = 0; j < 8; j++) D[o + k * 8 + j] = 1000 + (hit[j] ? hit[j].n + 1 : 0);
      }
    });
  }
  const TH2 = D.length / 4 / TW;
  { const t = new THREE.DataTexture(D, TW, TH2, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; D = null; NG.uNGMap.value = t; NG.uNGB.value = LB; Z.forEach((q, k) => { if (q) NG.uNGZ.value[k].set(q[0], q[1], q[2], base[k]); }); }
  const labZ = () => { const v = labV(); if (Z[2]) NG.uNGZ.value[2].w = v === 'low' ? base[2] : -1; if (Z[3]) NG.uNGZ.value[3].w = v === 'high' ? base[3] : -1; C.uLab.value = v === 'high' ? 2 : 1; };

  // ---- 玻璃：近的 12 边 × 4 层、远的 6 边 × 1 层，照远近分两份 ----
  const GL = lamps.filter((l) => l.K.g), prism = (ns, nv) => { const P = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i < ns; i++) P.push((i / ns) * TAU, j / nv, 0); for (let j = 0; j < nv; j++) for (let i = 0; i < ns; i++) { const a = j * ns + i, b = j * ns + ((i + 1) % ns), e = a + ns, f = b + ns; I.push(a, e, f, a, f, b); } return [P, I]; };
  const gMat = new THREE.ShaderMaterial({ uniforms: { ...U, ...C }, vertexShader: GLASS_VS, fragmentShader: GLASS_FS, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.FrontSide });
  const NAMES = [['aP', 4], ['aR', 4], ['aX', 4], ['aC', 4], ['aF', 2]], rec = GL.map((l) => { const [n, rb, rm, rt, hh] = l.K.g, s = l.s, f = l.K.f, bz = n ? (rb + rt) / 2 : 2 * rm - (rb + rt) / 2; return { l, aP: [l.x, l.y, l.z, l.i], aR: [rb * s, bz * s, rt * s, hh * s], aX: [n, cos(l.yaw), sin(l.yaw), l.K.bz], aC: [1, 0.86 + 0.28 * l.w, 0.7 + 0.6 * l.w, l.b], aF: [f[0], f[1] * (0.88 + 0.24 * l.w)] }; });
  const mkG = (ns, nv, name) => {
    const g = new THREE.InstancedBufferGeometry(), [P, I] = prism(ns, nv); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    for (const [a, k] of NAMES) { const b = new THREE.InstancedBufferAttribute(new Float32Array(GL.length * k), k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(a, b); }
    const m = new THREE.Mesh(g, gMat); m.frustumCulled = false; m.renderOrder = 3; m.name = name; scene.add(m); return m;
  };
  const gN = mkG(12, 4, 'lamp-glass-near'), gF = mkG(6, 1, 'lamp-glass-far'), last = new THREE.Vector3(1e9, 0, 0); let lastV = '';
  if (depth) for (const m of [gN, gF]) m.layers.set(1);   // 湖面倒影里只画光晕：一盏灯的玻璃在那张图上不到半个像素（2026-12-28）
  const split = (cam) => {
    let a = 0, b = 0; const v = labV();
    for (const q of rec) {
      const l = q.l; if (l.v && l.v !== v) continue; const d2 = (l.x - cam.x) ** 2 + (l.y - cam.y) ** 2 + (l.z - cam.z) ** 2, near = l.K.g[0] < 0 || d2 < (38 * max(1, l.s)) ** 2, m = near ? gN : gF, i = near ? a++ : b++;
      for (const [n] of NAMES) m.geometry.attributes[n].array.set(q[n], i * q[n].length);
    }
    for (const [m, n] of [[gN, a], [gF, b]]) { m.geometry.instanceCount = n; m.visible = n > 0; for (const [q] of NAMES) m.geometry.attributes[q].needsUpdate = true; }
  };
  // ---- 光晕：后期那一层画（有深度图）；湖面倒影里、手机上画在场景里 ----
  const hg = new THREE.InstancedBufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); hg.setIndex([0, 1, 2, 0, 2, 3]); hg.instanceCount = lamps.length;
  hg.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flatMap((l) => [l.x, l.y, l.z, l.i])), 4)); hg.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flatMap((l) => [...(l.k === 'cyan' ? [0.3, 1.25, 4.2] : [1, 0.86 + 0.28 * l.w, 0.7 + 0.6 * l.w]), l.b * (l.k === 'cyan' ? 1.4 : 1)])), 4));
  hg.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flatMap((l) => [l.r, l.K.star, l.k === 'cyan' ? 3 : l.v === 'low' ? 1 : l.v === 'high' ? 2 : 0, l.K.g ? max(l.K.g[1], l.K.g[2], l.K.g[3]) * l.s : 0.15])), 4));
  const hMat = (z) => new THREE.ShaderMaterial({ uniforms: { ...U, ...C }, vertexShader: HALO_VS(z), fragmentShader: HALO_FS + '', transparent: true, depthTest: !z, depthWrite: false, blending: THREE.AdditiveBlending });
  const hs = new THREE.Scene(), hm = new THREE.Mesh(hg, hMat(true)); hm.frustumCulled = false; hs.add(hm);
  const hIn = new THREE.Mesh(hg, hMat(false)); hIn.frustumCulled = false; hIn.renderOrder = 5; hIn.name = 'lamp-halo-in'; if (depth) hIn.layers.set(3); scene.add(hIn);   // 第 3 层＝只有湖面倒影那台镜头看得到
  const v2 = new THREE.Vector2(); hIn.onBeforeRender = (r) => { const t = r.getRenderTarget(); if (t) C.uRes.value.set(t.width, t.height); else C.uRes.value.copy(r.getDrawingBufferSize(v2)); hIn.material.uniformsNeedUpdate = true; };
  let cur = 'day'; const cc = new THREE.Color(), buildMs = +(performance.now() - tB).toFixed(1);
  return {
    U, C, lamps, KIND, NG, info: () => ({ lamps: lamps.length, lights: list.length, worst, avg, ms: buildMs,  tiles: wgN, winMs: +wgMs.toFixed(1), tex: [TW, TH2], near: gN.geometry.instanceCount, far: gF.geometry.instanceCount }),
    // 离湖边近的灯（湖面画长长的倒影用）：[x, y, z, 多亮]
    waterLights(V, cam) { const L = this.shore; for (const q of L) q[4] = (q[0] - cam.x) ** 2 + (q[2] - cam.z) ** 2; L.sort((a, b) => a[4] - b[4]); for (let i = 0; i < V.length; i++) { const q = L[i], f = q && L[V.length] ? Math.max(0, 1 - q[4] / L[V.length][4]) : 1; if (q) V[i].set(q[0], q[1], q[2], q[3] * Math.min(1, f * 4)); else V[i].set(0, 0, 0, 0); } },   // 最近的几盏给湖面；第几近换人时慢慢淡，不会忽然冒出一条
    shore: lamps.filter((l) => l.k === 'quay' || l.k === 'hut' || (l.zone === null && l.k === 'street' && l.s < 1)).map((l) => [l.x, l.y, l.z, l.K.I * l.b * l.s]),
    setTime(name, dir) { cur = name; const T = TIME[name], k = off ? 0 : 1; U.uNGOn.value = T.ng * k; U.uWGOn.value = T.wg * k; U.uLpOn.value = T.on * k; U.uLpHalo.value = T.halo * k; U.uLpSun.value = T.sun; U.uLpEH.value.set(...T.eh); U.uLpEZ.value.set(...T.ez); if (dir) C.uSunW.value.set(...dir).normalize(); },
    gain(G) { const T = TIME[cur], k = off ? 0 : G; U.uNGOn.value = T.ng * k; U.uWGOn.value = T.wg * k; U.uLpHalo.value = T.halo * k; U.uLpOn.value = T.on * k; },   // 整组灯一起调亮调暗
    update(cam, t, fog) { NG.uNGT.value = t % (20 * Math.PI); const v = labV(); if (v !== lastV || last.distanceToSquared(cam) > 4) { last.copy(cam); lastV = v; split(cam); labZ(); } if (fog) C.uFog.value.set(fog.near, fog.far); else C.uFog.value.set(1e8, 2e8); },
    // 后期：把光晕画进 target（黑底）
    halo(r, camera, tZ, target, w, h) {
      if (U.uLpHalo.value < 0.002) return false; C.tZ.value = tZ; C.uRes.value.set(w, h); const a = r.autoClear, ca = r.getClearAlpha(); r.getClearColor(cc); r.autoClear = false; r.setRenderTarget(target); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.render(hs, camera); r.autoClear = a; r.setClearColor(cc, ca); return true;
    },
    hs,
  };
}

// ================= ④ 铁件：提灯和托架（dress.js 照远近换级时叫）=================
//   k＝props.js 的 solidKit；q＝粗细（0 最精细、1 省面、2 中、3 远）；座标：原点＝灯罩中心、+x＝离开墙的方向、y 朝上
const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
// n 个面的提灯：rb / rt＝玻璃下缘、上缘的内切半径，hh＝半高；sit＝坐在石柱上（不吊）、mull＝每面中间再一根细条
function head(k, { n = 4, rb, rt, hh, q, sit = false, mull = false }) {
  const f0 = PI / n, co = 1 / cos(f0), ring = (a, y) => Array.from({ length: n }, (_, i) => [cos(f0 + (i / n) * TAU) * a * co, y, sin(f0 + (i / n) * TAU) * a * co]), u = rt / 0.14;
  const frus = (col, y0, a0, y1, a1) => { const A = ring(a0, y0), B = ring(a1, y1), sl = (a0 - a1) / Math.max(Math.abs(y1 - y0), 1e-4); for (let i = 0; i < n; i++) { const j = (i + 1) % n, m = ((i + 1) / n) * TAU; if (a1 < 1e-3) k.poly(col, [A[i], A[j], B[i]], [cos(m), sl, sin(m)]); else k.poly(col, [A[i], A[j], B[j], B[i]], [cos(m), sl, sin(m)]); } };
  const cap = (col, y, a, s) => k.poly(col, ring(a, y), [0, s, 0]), I = S.iron, D = S.ironD, G = S.gold;
  // 底盘
  const b0 = rb + 0.03 * u; cap(D, -hh, b0, 1); frus(I, -hh - 0.018 * u, b0 + 0.006 * u, -hh, b0); frus(I, -hh - 0.05 * u, rb * 0.72, -hh - 0.018 * u, b0 + 0.006 * u);
  if (sit) { frus(I, -hh - 0.1 * u, b0, -hh - 0.05 * u, rb * 0.72); } else if (q < 3) { frus(D, -hh - 0.1 * u, rb * 0.2, -hh - 0.05 * u, rb * 0.72); if (q < 2) { k.ball(G, 0, -hh - 0.118 * u, 0, 0.02 * u, 0.024 * u, 0.02 * u, q ? 6 : 10); k.rod(G, [0, -hh - 0.14 * u, 0], [0, -hh - 0.175 * u, 0], 0.009 * u, 0.002, 6); } } else cap(I, -hh - 0.05 * u, rb * 0.72, -1);
  // 角上的铁条、中间的横条
  const A = ring(rb + 0.004 * u, -hh), B = ring(rt + 0.004 * u, hh), rr = 0.0085 * u, mid = (t) => ring(lerp(rb, rt, t) + 0.005 * u, lerp(-hh, hh, t));
  if (q < 3) for (let i = 0; i < n; i++) k.rod(I, A[i], B[i], rr, rr, q ? 4 : 7);
  if (q < (mull ? 3 : 2)) { /* 大灯的第三级也留着：换级时铁条才不会变成虚线 */ const M = mid(0.64); for (let i = 0; i < n; i++) { const j = (i + 1) % n; k.rod(I, M[i], M[j], rr * 0.62, rr * 0.62, q ? 4 : 5); if (mull) { const m0 = [0, 1, 2].map((c) => (A[i][c] + A[j][c]) / 2), m1 = [0, 1, 2].map((c) => (B[i][c] + B[j][c]) / 2); k.rod(I, m0, m1, rr * 0.62, rr * 0.62, q ? 4 : 5); } if (!q) k.ball(G, ...M[i], rr * 1.5, rr * 1.5, rr * 1.5, 6); } }
  // 灯帽：一圈檐、三段往里弯的顶、透气口、小圆顶、尖
  const e = rt * 1.34, y0 = hh, y1 = hh + 0.02 * u, hr = rt * 1.02; cap(D, y0, e, -1); frus(I, y0, e, y1, e + 0.004 * u); frus(I, y1, e + 0.004 * u, y1 + hr * 0.3, rt * 0.82); frus(I, y1 + hr * 0.3, rt * 0.82, y1 + hr * 0.66, rt * 0.46); frus(I, y1 + hr * 0.66, rt * 0.46, y1 + hr, rt * 0.3);
  const yt = y1 + hr; if (q < 3) { frus(D, yt, rt * 0.22, yt + 0.03 * u, rt * 0.22); frus(I, yt + 0.03 * u, rt * 0.4, yt + 0.075 * u, rt * 0.06); cap(I, yt + 0.03 * u, rt * 0.4, -1); }
  if (q < 2) { k.turn(G, [[0.008 * u, 0], [0.018 * u, 0.012 * u], [0.02 * u, 0.026 * u], [0.008 * u, 0.042 * u], [0.012 * u, 0.056 * u], [0, sit ? 0.12 * u : 0.075 * u]], q ? 6 : 10, 0, yt + 0.07 * u, 0); const E = ring(e, y1); for (let i = 0; i < n; i++) { k.ball(G, E[i][0], E[i][1] + 0.008 * u, E[i][2], 0.013 * u, 0.016 * u, 0.013 * u, q ? 5 : 8); if (!q) { const j = (i + 1) % n, m = ((i + 1) / n) * TAU, no = [cos(m), 0.2, sin(m)]; for (let t = 0; t < 5; t++) { const P = (f, h) => [lerp(E[i][0], E[j][0], f), y1 + h, lerp(E[i][2], E[j][2], f)]; k.poly(G, [P((t + 0.12) / 5, 0), P((t + 0.88) / 5, 0), P((t + 0.5) / 5, 0.026 * u)], no); } } } }   // 檐上一圈小金冠
  return yt + 0.12 * u;
}
// 墙上的托架：wx＝墙在哪（负的）、s＝大小；top＝灯帽的钩子多高
function bracket(k, wx, s, top, q) {
  const I = S.iron, G = S.gold, sd = q === 0 ? 7 : q === 1 ? 5 : 4, hy = top + 0.17 * s, P = (x, y) => [x, y, 0], w = wx + 0.012 * s, L = -wx;
  k.rbox(I, w, hy - 0.2 * s, 0, 0.024 * s, 0.62 * s, 0.1 * s, { b: 0.006 * s });
  const arm = [P(w, hy - 0.1 * s), P(wx + L * 0.28, hy + 0.0 * s), P(wx + L * 0.62, hy + 0.035 * s), P(0.0, hy + 0.02 * s), P(0.075 * s, hy - 0.02 * s), P(0.1 * s, hy - 0.075 * s), P(0.07 * s, hy - 0.115 * s), P(0.03 * s, hy - 0.1 * s), P(0.035 * s, hy - 0.065 * s)];
  k.tube(I, q < 2 ? new THREE.CatmullRomCurve3(arm.map((p) => new THREE.Vector3(...p))).getPoints(q ? 10 : 26).map((p) => [p.x, p.y, 0]) : arm, (t) => (0.017 - 0.008 * t) * s, sd);   // 横杆，尾巴往下卷
  if (q < 3) {
    const bx = wx + L * 0.4, by = hy - 0.2 * s, r0 = min(L * 0.36, 0.2 * s);
    k.tube(I, [P(w, hy - 0.46 * s), ...arc(q === 0 ? 26 : q === 1 ? 11 : 8, (f) => { const a = lerp(-PI * 0.62, PI * 2.25, f), r = lerp(r0, r0 * 0.16, f ** 0.85); return P(bx + cos(a) * r, by + sin(a) * r); })], (t) => (0.014 - 0.006 * t) * s, sd);   // 大卷花
    if (q < 2) {
      const cx = -L * 0.17, cy = hy - 0.055 * s, r1 = L * 0.12; k.tube(I, arc(q ? 9 : 16, (f) => { const a = lerp(PI * 0.55, -PI * 1.7, f), r = lerp(r1, r1 * 0.2, f); return P(cx + cos(a) * r, cy + sin(a) * r); }), (t) => (0.0105 - 0.004 * t) * s, sd);
      for (const [x, y, r] of [[bx, by, 0.017], [cx, cy, 0.012]]) k.ball(G, x, y, 0, r * s, r * s, r * 1.3 * s, q ? 5 : 8);
      for (const y of [hy + 0.12 * s, hy - 0.52 * s]) k.ball(G, w, y, 0, 0.024 * s, 0.03 * s, 0.03 * s, q ? 6 : 10);
      if (!q) { for (const y of [hy + 0.045 * s, hy - 0.41 * s]) k.ball(G, w + 0.013 * s, y, 0, 0.007 * s, 0.012 * s, 0.012 * s, 6); for (const [a, y] of [[0.5, 0.0], [-0.4, -0.02]]) k.ball(I, wx + L * (0.5 + a * 0.3), hy + 0.045 * s + y * s, 0, 0.034 * s, 0.01 * s, 0.018 * s, 8); }   // 两颗螺丝、两片小叶子
    }
  }
  k.rod(I, [0, hy + 0.015 * s, 0], [0, top - 0.01 * s, 0], 0.0075 * s, 0.0075 * s, sd); if (q < 2) k.ring(I, [0, top, 0], 0.017 * s, 0.0055 * s, [0, 0, 1], q ? 8 : 12, 4);
}
export const FIX = {
  wall(k, q) { const t = head(k, { rb: 0.088, rt: 0.14, hh: 0.2, q }); bracket(k, -0.45, 1, t, q); },
  gate(k, q) { const t = head(k, { rb: 0.2, rt: 0.275, hh: 0.33, q, mull: true }); bracket(k, -0.72, 1.55, t, q); },
  post(k, q) { head(k, { rb: 0.185, rt: 0.245, hh: 0.29, q, sit: true, mull: true }); },
  lab(k, q) { head(k, { rb: 0.19, rt: 0.255, hh: 0.3, q, sit: true, mull: true }); },
  door(k, q) { const t = head(k, { rb: 0.05, rt: 0.076, hh: 0.105, q }); bracket(k, -0.2, 0.52, t, q + (q === 0 ? 0 : 0)); },
};
