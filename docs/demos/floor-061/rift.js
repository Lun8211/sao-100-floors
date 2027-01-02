// rift.js — 星空刀疤（2026-12-26）
//   星刃一直飞到墙上，照着它飞的那一片平面把墙切开：柱子、拱、凹进去的壁龛一起切到，所以换个地方看，刀口还是接得起来
//   ① 刀口先划过一条白热的细线 → 从中间往外炸开、裂缝往外窜 → 里面透出来的光慢慢静下来，一直留到这一场打完
//   ② 不照砖缝裂，照石头自己会断的样子裂（riftmap.js 那张浮雕图）：有的地方只掉一层皮、有的整块凹下去、有的一路裂穿；墙的厚度一路也不一样
//      视线照着那张图往里走，碰到石头就看到断面，走穿了就是很深的星空（星云、三层远近不同的星星），镜头一动，里外会错开
//   ③ 撕开那一下，光从缝里一片片射出来（riftLight），石块、灰、星屑由 bossroom.js 叫 rubble.js 和 starfx.js 去做
//   用法：const RF = buildRift({ lo })；RF.U＝给墙的着色器；RF.add({ C, yaw, roll, R, vh })；每格 RF.update(t)；RF.clear()
import * as THREE from 'three';
import { LONG, BIG, BOW, EDGE } from './bladeway.js';
import { buildRiftMap } from './riftmap.js';

const { sin, cos, min, max, random, hypot } = Math;
export const bent = (s, u) => (s.B || 0) * (1 - Math.sqrt(max(0, 1 - min(u * u, 1) * 0.855)));   // 刀疤跟刀一样往上弯：离中间 u 成（−1～1）的地方高几米
export const riftMax = (lo) => (lo ? 5 : 12), riftKeep = (lo) => (lo ? 4 : 10);   // 位子有几个；墙上最多留几道（多出来的位子给正在合起来的那一两道）
const HUE = /* glsl */`vec3 riftHue(float h) { vec3 c = mix(vec3(0.05, 0.66, 1.0), vec3(0.08, 0.27, 1.0), smoothstep(-1.0, -0.52, h)); c = mix(c, vec3(0.44, 0.15, 1.0), smoothstep(-0.55, -0.02, h)); c = mix(c, vec3(1.0, 0.20, 0.68), smoothstep(0.05, 0.58, h)); return mix(c, vec3(1.0, 0.56, 0.26), smoothstep(0.60, 1.0, h)); }`;   // 從這頭到那頭一路漸變：青 → 深藍 → 紫 → 玫瑰 → 金

// 墙的着色器里用的。uGashA＝中心、半边多长；uGashB＝切面朝哪、还开着几成（要换掉的时候慢慢合到 0）；uGashC＝刀长的方向、撞到几秒了；uGashN＝有几道；tRM＝裂口浮雕图（凹几米、往哪边斜、离星空多近）
export const RIFT_GLSL = /* glsl */`
#ifdef RIFTLO
#define NW ${riftMax(true)}
#define NSTAR 3
#define RSTEP 5
#define RBIS 2
#else
#define NW ${riftMax(false)}
#define NSTAR 4
#define RSTEP 10
#define RBIS 4
#endif
#define NARROW 0.60   // 刀疤多宽（1＝以前那么宽；层主要刀砍的样子，窄一点长一点）
#define RZ 0.16   // 往里（离墙面）一米，花纹沿着刀挪几米：柱子侧面不会拉成一条条，转角又接得上
uniform vec4 uGashA[NW], uGashB[NW], uGashC[NW]; uniform float uGashD[NW]; uniform int uGashN; uniform sampler2D tRM;
float rfB(int i, float u) { return uGashD[i] * (1.0 - sqrt(max(0.0, 1.0 - min(u * u, 1.0) * 0.855))); }   // 刀疤跟刀一样往上弯：离中间 u 成的地方高几米
${HUE}
vec3 riftH(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float rfLod(float px, float k) { return max(0.0, log2(max(px * k, 1e-7)) + TS + uLod); }   // 一个画素看到多大一块，就用那么粗的贴图
// 裂口里面：一条顺着刀口慢慢流的银河。p＝沿着刀、横着刀几米；k＝每深一米，视线往旁边偏几米；L＝半边多长；id＝每道不一样；px＝一个画素几米
//   银河的心是暖白色、两边是渐变的星云、中间夹着暗暗的尘带和一点一点的粉红 → 四层星星（近的少而大、远的密得像沙，都挤在银河里；最亮的几颗带十字光）
vec3 riftSky(vec2 p, vec2 k, float L, float id, float px, float dist, float tm) {
  float z = L / 23.0, fl = tm * 0.20, pz = px * (1.0 + 5.0 / dist) / z; vec2 b = (p + k * 5.0) / z; float u = clamp(b.x / 23.0, -1.0, 1.0); vec3 hu = riftHue(u);
  vec4 n1 = lairN(vec2((b.x - fl) * 0.012 + id * 7.0, b.y * 0.022 + id * 3.0), 1.5); float m = b.y + (n1.a - 0.5) * 4.5; vec2 q = vec2(b.x - fl, m); vec4 n2 = lairN(q * vec2(0.034, 0.060) + (n1.gb - 0.5) * 0.12 + id, rfLod(pz, 0.060) + 0.6);
#ifdef RIFTLO
  float n3 = n2.r, n4 = n1.r;
#else
  float n3 = lairN(q * vec2(0.095, 0.150) + (n2.gb - 0.5) * 0.11, rfLod(pz, 0.150) + 0.3).a, n4 = lairN(q * vec2(0.27, 0.38) + (n2.gb - 0.5) * 0.20, rfLod(pz, 0.38) + 0.3).a;
#endif
  float cl = smoothstep(0.30, 0.76, n2.a * 0.46 + n3 * 0.32 + n4 * 0.22), co = exp(-m * m / 2.2), ha = exp(-m * m / 15.0), e = (m - (n2.a - 0.5) * 3.2) / 1.7, ln = smoothstep(0.46, 0.72, n3 * 0.50 + n4 * 0.28 + n2.r * 0.22) * exp(-e * e);
  vec3 c = vec3(0.0016, 0.0030, 0.0120) + hu * 0.022 + mix(hu, riftHue(clamp(u + (n2.a - 0.5) * 1.3 + m * 0.045, -1.0, 1.0)), 0.6) * (ha * (0.09 + 0.62 * cl * cl)) + mix(vec3(1.0, 0.84, 0.66), hu, 0.26) * (co * (0.10 + 0.80 * cl * cl)) + vec3(1.0, 0.20, 0.48) * (smoothstep(0.50, 0.88, n3 * 0.6 + n4 * 0.4) * ha * 0.42);
  c = c * (1.0 - 0.86 * ln) + vec3(0.24, 0.065, 0.045) * (ln * (1.0 - ln) * co); c /= 1.0 + 0.90 * max(c.r, max(c.g, c.b));   // 最亮的地方收住，颜色才不会洗成白的
  for (int i = 0; i < NSTAR; i++) {
    float fi = float(i), Z = 8.0 + 11.0 * fi, ce = 1.15 / (1.0 + 0.62 * fi + 0.36 * fi * fi); vec2 g0 = (p + k * Z - vec2(fl * 0.5, 0.0)) / ce + fi * 17.3 + id * 31.0, ig = floor(g0), fg = fract(g0) - 0.5; vec3 h = riftH(ig + fi * 41.0); fg -= (h.xy - 0.5) * 0.66; float by = pow(h.z, 12.0), r0 = 0.014 + 0.008 * fi + 0.040 * by, pc = px * (1.0 + Z / dist) / ce, r = max(r0, pc * 0.60), tw = 0.60 + 0.40 * sin(tm * (1.3 + 3.0 * h.x) + h.y * 40.0), on = step(fract(h.x * 3.7 + h.y * 5.3), i == 0 ? 0.30 : mix(0.10, 0.62, ha * (0.30 + 0.70 * cl))) * (1.0 - 0.7 * ln * min(fi, 1.0)), l = exp(-dot(fg, fg) / (r * r)) * min(1.0, r0 * r0 / (r * r) * (3.0 + 1.5 * fi)) * (0.025 + 0.60 * pow(h.z, 6.0) + 15.0 * by);
    vec2 af = abs(fg); float cr = by > 0.45 && i < 2 ? exp(-min(af.x, af.y) / max(0.010, pc * 0.45)) * exp(-max(af.x, af.y) * 8.0) * 1.2 * by : 0.0;   // 最亮的几颗：十字光
    c += mix(mix(vec3(0.58, 0.78, 1.0), vec3(1.0, 0.95, 0.90), h.x), h.y > 0.88 ? vec3(1.0, 0.72, 0.42) : hu * 0.6 + 0.4, step(0.72, h.y)) * ((l + cr) * on * tw); }
  return c;
}
// 第 i 道刀疤有没有裂到墙上这一点。a＝在浮雕图的哪里（xy）、往里走一米会移到哪里（zw）；b＝深浅乘几倍、这一段的墙有多厚（米）、裂开几秒了、在刀口的哪里（−1～1）；c＝离中线几米、上下翻、左右翻、横着缩几倍
bool rfOn(int i, vec3 P, vec3 Ng, vec3 g3, out vec4 a, out vec4 b, out vec4 c) {
  a = vec4(0.0); b = a; c = a; vec3 q = P - uGashA[i].xyz, n = uGashB[i].xyz, ax = uGashC[i].xyz, f = cross(ax, n); float d = dot(q, n), s = dot(q, ax), z = dot(q, f), L = uGashA[i].w, u = s / L, t = uGashC[i].w; if (t < 0.0 || abs(u) > 1.5 || abs(z) > 30.0) return false; d -= rfB(i, u);
  float k = L / 23.0, tp = pow(max(0.0, 1.0 - u * u), 0.62), sc = k * NARROW * max(tp, 0.06), id = fract(uGashA[i].x * 0.137 + uGashA[i].z * 0.071 + n.y * 3.7);
  if (abs(u) > 1.04 || abs(d) > 11.7 * sc) return false; t -= (1.0 - sqrt(max(0.0, 1.0 - min(u * u, 1.0) * 0.855))) * 0.17 + abs(d) / 80.0; if (t < 0.0) return false;   // 刀是弯的：中间先碰到墙；裂开的那一下从中间往外跑
  float sf = smoothstep(0.25, 0.65, 1.0 - abs(dot(Ng, f))); if (sf > 0.0) { vec4 j = lairN(vec2(z, d) * 0.055 + id * 5.0, 2.5); s += (j.a - 0.5) * 0.7 * sf; d += (j.r - 0.5) * 0.35 * sf; }   // 柱子侧面：沿着往里的方向也歪歪扭扭
  float fl = step(0.5, id) * 2.0 - 1.0, fs = step(0.5, fract(id * 2.0)) * 2.0 - 1.0, w = lairN(vec2(s * 0.011 + id * 9.0, id * 3.0 + z * 0.01), 4.5).a;
  a = vec4((s + z * RZ) * fs / (k * 48.0) + id * 13.0, d * fl / (sc * 24.0) + 0.5, (dot(g3, ax) + RZ * dot(g3, f)) * fs / (k * 48.0), dot(g3, n) * fl / (sc * 24.0));
  a.zw *= 1.0 - 0.85 * sf;   // 侧面是斜着看进去的：少挪一点，才不会看到旁边的石头、变成一根根黑杠
  b = vec4(k * (0.30 + 0.70 * tp) * smoothstep(0.0, 0.13, t) * (1.0 + 0.9 * sf) * uGashB[i].w, k * (0.55 + 0.45 * tp) * (0.9 + 3.6 * smoothstep(0.36, 0.64, w)) * (0.75 + 0.6 * fract(id * 5.0)), t, u); c = vec4(d, fl, fs, sc); return true;
}
vec3 rfSky(int i, vec3 P, vec3 rd, float px, float dist, float tm) { vec3 n = uGashB[i].xyz, ax = uGashC[i].xyz, f = cross(ax, n), q = P - uGashA[i].xyz; float kf = max(dot(rd, f), 0.16); q -= rd * (dot(q, f) * 0.5 / kf); return riftSky(vec2(dot(q, ax), dot(q, n) - rfB(i, dot(q, ax) / uGashA[i].w)), vec2(dot(rd, ax), dot(rd, n)) / kf, uGashA[i].w, fract(uGashA[i].x * 0.137 + uGashA[i].z * 0.071 + n.y * 3.7), px, dist, tm); }
// 墙上这一点：回传 rgb＝发光、a＝看进星空了没有。al、nn、wt、rg、ao＝石头的颜色、朝哪、多湿、多粗、多暗：裂开的地方会改
vec4 riftAt(vec3 P, vec3 Ng, vec3 Vw, float dist, float px, float tm, float mir, inout vec3 al, inout vec3 nn, inout float wt, inout float rg, inout float ao) {
  vec3 rd = -Vw, wd = vec3(0.0), g3 = rd / max(dot(Vw, Ng), 0.34) + Ng; vec4 a1 = vec4(0.0), b1 = a1, c1 = a1, a2 = a1, b2 = a1, c2 = a1; int i1 = -1, i2 = -1; float D1 = -9.0, D2 = -9.0, l1 = 0.0, l2 = 0.0, wm = float(textureSize(tRM, 0).x), lr = log2(max(px, 1e-5) * wm / 48.0) + uLod, lw = log2(wm / 2048.0);
  // 先挑「大概最深」的三道，其他的不用细算；顺便把每一道照到远处的光加起来（wd）
  ivec3 I = ivec3(-1); vec3 E = vec3(-99.0); for (int i = 0; i < NW; i++) { if (i >= uGashN) break; vec3 q = P - uGashA[i].xyz; float L = uGashA[i].w, t = uGashC[i].w; if (t < 0.0 || dot(q, q) > 2.5 * L * L + 160.0) continue;
    vec3 n = uGashB[i].xyz, ax = uGashC[i].xyz; float s = dot(q, ax) / L, u = abs(s), d = abs(dot(q, n) - rfB(i, s)), k = L / 23.0, tp = sqrt(max(0.0, 1.0 - u * u)), sc = k * NARROW * max(tp, 0.06); if (u > 1.5 || d - 3.0 * sc > 28.0 || abs(dot(q, cross(ax, n))) > 30.0) continue;
    wd += riftHue(clamp(s, -1.0, 1.0)) * (exp(-max(d - 3.0 * sc, 0.0) * 0.16) * smoothstep(1.45, 0.6, u) * smoothstep(0.0, 0.12, t) * (0.085 + 0.42 * exp(-t * 2.2)) * uGashB[i].w); if (u > 1.04 || d > 11.7 * sc || t < (1.0 - sqrt(max(0.0, 1.0 - min(u * u, 1.0) * 0.855))) * 0.17 + d / 80.0) continue;
    float e = k * (0.30 + 0.70 * tp) * uGashB[i].w * (1.0 - d / (4.4 * sc)); if (e > E.x) { E = vec3(e, E.xy); I = ivec3(i, I.xy); } else if (e > E.y) { E = vec3(E.x, e, E.y); I = ivec3(I.x, i, I.y); } else if (e > E.z) { E.z = e; I.z = i; } }
  bool h1 = false, h2 = false; for (int j = 0; j < 3; j++) { int i = I[j]; if (i < 0) break; vec4 a, b, c; if (!rfOn(i, P, Ng, g3, a, b, c)) continue; float l = max(0.0, lr - log2(c.w)), D = textureLod(tRM, a.xy, l).r * b.x;   // 刀尖那边图被横着压扁：用粗一点的，远远看才不会闪
    if (!h1 || D > D1) { a2 = a1; b2 = b1; c2 = c1; i2 = i1; D2 = D1; l2 = l1; h2 = h1; a1 = a; b1 = b; c1 = c; i1 = i; D1 = D; l1 = l; h1 = true; } else if (!h2 || D > D2) { a2 = a; b2 = b; c2 = c; i2 = i; D2 = D; l2 = l; h2 = true; } }   // 1＝最深的那道、2＝第二深
  if (!h1) return vec4(al * wd, 0.0);
  // 视线往里走，碰到石头就停；走穿了墙就是星空。两道交叉的地方，谁深听谁的
  bool two = h1 && h2; float th = two ? mix(b2.y, b1.y, 0.5 + 0.5 * smoothstep(0.0, 1.2, D1 - D2)) : b1.y, z = 0.0, sky = 0.0;
#define RFD(q) max(textureLod(tRM, a1.xy + a1.zw * (q), l1).r * b1.x, two ? textureLod(tRM, a2.xy + a2.zw * (q), l2).r * b2.x : -9.0)
  if (D1 > 0.0) { if (mir > 0.5) { z = min(D1, th); sky = step(th, D1 * 1.2); } else { float st = th / float(RSTEP); z = th; sky = 1.0; for (int k = 1; k <= RSTEP; k++) { float z1 = st * float(k); if (RFD(z1) < z1) { float z0 = z1 - st; for (int j = 0; j < RBIS; j++) { float zm = 0.5 * (z0 + z1); if (RFD(zm) < zm) z1 = zm; else z0 = zm; } z = z1; sky = 0.0; break; } } } }
  vec3 hu = riftHue(b1.w); if (two) hu = mix(hu, riftHue(b2.w), 0.5 * exp(-max(0.0, D1 - D2) * 0.9)); float t = b1.z, mh = two ? 0.5 + 0.5 * smoothstep(0.0, 1.5, D1 - D2) : 1.0, hot = mix(exp(-b2.z * 2.5), exp(-t * 2.5), mh), fk = 0.55 + 0.9 * lairN(vec2(b1.w * 1.4 - tm * 0.05, 0.3 + tm * 0.011), 0.0).a;
  if (sky > 0.5) { al = vec3(0.0); wt = 0.0; rg = 1.0; vec3 c = rfSky(i1, P, rd, px, dist, tm); if (mh < 0.99) c = mix(rfSky(i2, P, rd, px, dist, tm), c, mh); return vec4(c * (1.0 + 1.2 * hot) + hu * (exp(-max(D1 - th, 0.0) * 0.9) * (0.07 * fk + 0.75 * hot)) + mix(hu, vec3(1.0), 0.6) * (hot * hot * hot * 1.3), 1.0); }
  vec2 uv = a1.xy + a1.zw * z, u2 = a2.xy + a2.zw * z; vec4 k = textureLod(tRM, uv, l1); float A3 = textureLod(tRM, uv, 3.4 + lw).a, A5 = textureLod(tRM, uv, 5.4 + lw).a; if (two) { A3 = max(A3, textureLod(tRM, u2, 3.4 + lw).a * step(0.01, b2.x)); A5 = max(A5, textureLod(tRM, u2, 5.4 + lw).a * step(0.01, b2.x)); vec4 k2 = textureLod(tRM, u2, l2); if (k2.r * b2.x > k.r * b1.x) { k = k2; a1 = a2; b1 = b2; c1 = c2; i1 = i2; uv = u2; l1 = l2; } }
  vec3 n = uGashB[i1].xyz, ax = uGashC[i1].xyz, f = cross(ax, n), td = n - Ng * dot(n, Ng); td *= inversesqrt(max(dot(td, td), 1e-4)); vec3 ts = cross(td, Ng), e = ax + f * RZ; if (dot(ts, e) < 0.0) ts = -ts;
  float s = b1.w * uGashA[i1].w + dot(P - uGashA[i1].xyz, f) * RZ + z * dot(g3, e), d = c1.x + z * dot(g3, n), side = d > 0.0 ? 1.0 : -1.0, cut = smoothstep(0.0, 0.015 + px * 0.5, D1), gr = smoothstep(0.0, 0.13, t) * uGashB[i1].w; vec3 ain = al;
  float D2r = textureLod(tRM, uv, l1 + 2.0).r * b1.x, D4r = textureLod(tRM, uv, l1 + 4.0).r * b1.x; vec2 pt = vec2(s + z * 0.7, d + z * 0.45); vec4 w = lairN(pt * 0.16, rfLod(px, 0.16)), w2 = lairN(pt * 0.62 + 0.3, rfLod(px, 0.62));
  if (cut > 0.0) {   // 断面：新断的石头，凹进去的缝暗、凸出来的角亮
    float tp = pow(max(0.0, 1.0 - b1.w * b1.w), 0.62), dp = (0.30 + 0.70 * tp) * gr, cav = clamp(0.80 + (D4r - z) * 0.50 + (D2r - z) * 1.6, 0.22, 1.35), vein = (1.0 - smoothstep(0.0, 0.022, abs(w.a - 0.49))) * smoothstep(0.35, 0.60, w2.a);
    vec3 m = Ng + ts * (k.g * dp * c1.z + (w.g - 0.5) * 0.42 + (w2.g - 0.5) * 0.36) + td * (k.b * dp / max(tp, 0.06) * c1.y + (w.b - 0.5) * 0.42 + (w2.b - 0.5) * 0.36);
    ain = fresh(w.a * 0.65 + w2.a * 0.35, w.r, w2.r) * (1.12 * mix(1.0, cav, 0.75) * (1.0 - 0.45 * vein) * (0.62 + 0.76 * w2.r)); al = mix(al, ain * 1.15 / (1.0 + 0.16 * z), cut); ain = mix(al, ain, cut); nn = normalize(mix(nn, normalize(m), cut)); wt *= 1.0 - cut; rg = mix(rg, 0.86, cut); ao *= mix(1.0, (0.35 + 0.65 * cav) / (1.0 + 0.16 * z), cut); }
  float ew = (1.0 - cut) * smoothstep(-0.06, 0.22, D2r) * smoothstep(0.30, 0.55, w2.a); al = mix(al, fresh(w.a, w.r, w2.r) * 0.8, ew * 0.7); ain = mix(ain, al, 1.0 - cut); wt *= 1.0 - 0.7 * ew;   // 洞口外面一圈也崩掉一点皮
  // 星空照出来的光：朝着洞的那一面亮，背着的暗
  vec3 Lv = normalize(-side * td + Ng * mix(0.26, -0.30, cut)); float df = mix(0.20, 0.22, cut) + 1.45 * max(0.0, dot(nn, Lv)), gl = (0.66 * A3 * A3 + 0.40 * A5) * gr;
  vec3 c = ain * (mix(hu, vec3(0.72, 0.70, 0.82), 0.32) * (gl * df * (0.66 * fk + 1.9 * hot)) + wd * (0.6 + 0.6 * df)) + hu * (A5 * gr * (0.012 * fk + 0.11 * hot)) + mix(hu, vec3(1.0, 0.82, 0.96), 0.30) * (cut * hot * hot * (A3 * A3 * 0.8 + smoothstep(0.02, 0.16, z) * smoothstep(1.2, 0.3, z) * 0.9));   // 刚裂开的时候，靠近洞的石头和裂缝里都是烫的
  c += hu * (cut * smoothstep(0.03, 0.22, z) * smoothstep(0.9, 0.3, z) * exp(-max(abs(d) - 3.2 * c1.w, 0.0) * 0.45) * (1.0 - A3) * 0.10 * fk);   // 靠近刀口的裂缝里透一点点光
  float hl = c1.x / (0.10 + px); c += vec3(1.0, 0.90, 1.0) * (7.0 * exp(-hl * hl) * smoothstep(0.20, 0.02, t));   // 刀口先划过一条白热的线（不用 pow(x, 2.0)：x 是负的时候手机会算出坏数字、整片变黑）
  return vec4(c, 0.0);
}
`;

// 飞出来、飘着的石头：朝着刀疤的那一面被星光照亮（一条长长的灯）
export const RIFT_LIT = /* glsl */`
#ifdef RIFTLO
#define NW ${riftMax(true)}
#else
#define NW ${riftMax(false)}
#endif
uniform vec4 uGashA[NW], uGashB[NW], uGashC[NW]; uniform float uGashD[NW]; uniform int uGashN;
float rfB(int i, float u) { return uGashD[i] * (1.0 - sqrt(max(0.0, 1.0 - min(u * u, 1.0) * 0.855))); }   // 刀疤跟刀一样往上弯：离中间 u 成的地方高几米
${HUE}
vec3 riftLit(vec3 P, vec3 N) { vec3 c = vec3(0.0); for (int i = 0; i < NW; i++) { if (i >= uGashN) break; vec3 q = P - uGashA[i].xyz, ax = uGashC[i].xyz; float L = uGashA[i].w, s = clamp(dot(q, ax), -0.8 * L, 0.8 * L), t = uGashC[i].w; vec3 e = ax * s + uGashB[i].xyz * rfB(i, s / L) - q; float r = dot(e, e); if (r > 4000.0) continue; c += riftHue(s / L) * (max(0.0, dot(N, e) * inversesqrt(r + 0.01) + 0.34) * (2.6 + 6.0 * exp(-t * 1.7)) * smoothstep(0.0, 0.1, t) * uGashB[i].w / (1.0 + r / 45.0)); } return c; }
`;

export function buildRift({ lo = false, renderer }) {
  const N = riftMax(lo), RM = buildRiftMap({ renderer, lo }), f4 = () => new Float32Array(N * 4).map((_, i) => (i % 4 === 3 ? -1 : 0)), U = { uGashA: { value: f4() }, uGashB: { value: f4() }, uGashC: { value: f4() }, uGashD: { value: new Float32Array(N) }, uGashN: { value: 0 }, tRM: { value: null } }, S = [], GONE = 1.6; let now = 0;   // GONE＝合起来要几秒
  const fill = () => { U.uGashN.value = S.length; S.forEach((s, i) => { U.uGashA.value.set([s.C[0], s.C[1], s.C[2], s.L], i * 4); const h = s.off < 0 ? 0 : min(1, (now - s.off) / GONE); U.uGashB.value.set([s.n[0], s.n[1], s.n[2], 1 - h * h * (3 - 2 * h)], i * 4); U.uGashC.value.set([s.ax[0], s.ax[1], s.ax[2], max(0, now - s.t)], i * 4); U.uGashD.value[i] = s.B; }); };
  return {
    U, list: S, async warm() { await RM.warm(); U.tRM.value = RM.tex; }, get ready() { return Boolean(RM.tex); }, free() { RM.free(); U.tRM.value = null; },
    // 一道：C＝刀中间撞在墙上哪里、yaw 往哪飞、roll 斜多少、R 多大。满了就挑一道慢慢合起来：先挑镜头背后的（eye＝镜头在哪、看哪边），再挑最旧的
    add({ C, yaw, roll, R, wide = 1, eye = null, bow = BOW }) {
      if (!U.tRM.value) { RM.ready(); U.tRM.value = RM.tex; }
      const open = S.filter((s) => s.off < 0), old = (s) => now - s.t + (eye && (s.C[0] - eye.x) * eye.fx + (s.C[2] - eye.z) * eye.fz < 0 ? 1e4 : 0); if (open.length >= riftKeep(lo)) open.reduce((a, b) => (old(b) > old(a) ? b : a)).off = now;
      if (S.length >= N) S.splice(S.indexOf(S.filter((s) => s.off >= 0).sort((a, b) => a.off - b.off)[0] || S[0]), 1); const f = [sin(yaw), 0, cos(yaw)], ax = [f[2] * cos(roll), sin(roll), -f[0] * cos(roll)], n = [f[1] * ax[2] - f[2] * ax[1], f[2] * ax[0] - f[0] * ax[2], f[0] * ax[1] - f[1] * ax[0]];
      const s = { C: [...C], f, ax, n, L: R * LONG, B: bow * R * BIG / EDGE, W: (1.10 + R * 0.165) * 0.6 * wide, t: now, off: -1 }; S.push(s); fill(); return s; },
    update(t) { now = t; for (let i = S.length - 1; i >= 0; i--) if (S[i].off >= 0 && now - S[i].off > GONE) S.splice(i, 1); if (S.length || U.uGashN.value) fill(); }, clear() { S.length = 0; U.uGashN.value = 0; },
    probe: () => S.map((s) => [...s.C.map((q) => Math.round(q)), Math.round(s.L), +(now - s.t).toFixed(1)].join(' ')),
  };
}

// 撕开那一下，光从缝里射出来：一道刀疤五片光（往前、往两边各斜两片），里面一条条明暗；慢慢暗掉
export function riftLight({ many, FADE, lo, live, now }) {
  const NS = lo ? 10 : 26, NX = 5, P = [], I = []; for (let i = 0; i <= NS; i++) for (let j = 0; j <= NX; j++) P.push(i / NS * 2 - 1, (j / NX) ** 1.4, 0); for (let i = 0; i < NS; i++) for (let j = 0; j < NX; j++) { const a = i * (NX + 1) + j, b = a + NX + 1; I.push(a, b, b + 1, a, b + 1, a + 1); }
  const LT = many(P, I, lo ? 9 : 40, 4, '刀疤射出來的光', FADE + /* glsl */`
attribute vec4 iA, iB, iC, iD; varying vec4 vR, vM;
void main() {
  float t = uLT.x - iC.x, u = position.x, y = position.y; vec3 f = vec3(sin(iB.x), 0.0, cos(iB.x)), ax = vec3(f.z, 0.0, -f.x) * cos(iB.y) + vec3(0.0, sin(iB.y), 0.0), n = cross(f, ax), dr = -f * cos(iB.z) + n * sin(iB.z), p = iA.xyz + ax * (u * iA.w) + n * (iD.x * (1.0 - sqrt(max(0.0, 1.0 - u * u * 0.855))));
  vec2 C2 = abs(iA.xz), nn = vec2(1.0, 0.0); float best = min(abs(C2.x - 174.0), abs(C2.x - 341.0)), dz = min(abs(C2.y - 174.0), min(abs(iA.z + 374.0), abs(iA.z - 158.0))); if (dz < best) nn = vec2(0.0, 1.0);
  float fn = dot(f.xz, nn); if (abs(fn) > 0.2) p += f * clamp(dot(iA.xz - p.xz, nn) / fn, -14.0, 14.0);   // 光从墙面上射出来：刀口斜斜划过墙，每一段都贴回墙上
  p += dr * (y * iB.w * (0.40 + 0.60 * (1.0 - u * u)) * (0.35 + 0.65 * smoothstep(0.0, 0.45, t))) + ax * (u * y * iB.w * 0.22);
  vec4 e = viewMatrix * vec4(p, 1.0); float fa = abs(dot(normalize(cross(ax, dr)), normalize(cameraPosition - p))); vR = vec4(u, y, iC.z, t); vM = vec4(thru(p) * iC.y * smoothstep(0.05, 0.34, fa) * smoothstep(2.0, 12.0, -e.z), 0.0, 0.0, 0.0); gl_Position = t >= 0.0 && t < iC.w ? projectionMatrix * e : vec4(2.0, 2.0, 2.0, 1.0);
}`, HUE + /* glsl */`
varying vec4 vR, vM;
void main() {
  float u = vR.x, y = vR.y, t = vR.w, a = lairN(vec2(u * 0.55 + vR.z * 5.0, y * 0.05 - t * 0.012 + vR.z), 0.0).a, b = lairN(vec2(u * 1.9 + vR.z * 9.0, y * 0.10 + t * 0.03), 0.0).a, r = smoothstep(0.40, 0.72, a * 0.55 + b * 0.50), k = smoothstep(0.0, 0.12, t) * (1.15 * exp(-t * 1.9) + 0.26 * exp(-t * 0.55));
  vec3 c = mix(vec3(0.95, 0.80, 1.0), riftHue(u), smoothstep(-0.05, 0.09, y)) * ((0.18 + 1.25 * r * r) * ((1.0 - y) * (1.0 - y)) * smoothstep(0.0, 0.10, y) * smoothstep(1.0, 0.70, abs(u)) * k); gl_FragColor = vec4(soft(c, 0.70) * (spare(0.45) * vM.x), 0.0);`, 10.0);
  return { LT, burst(C, yaw, roll, R, k = 1, B = 0) { const T = lo ? 2.0 : 4.5; for (const a of lo ? [0, -0.5, 0.5] : [0, -0.30, 0.30, -0.72, 0.72]) LT.add([...C, R * LONG], [yaw, roll, a, R * (1.05 - 0.35 * Math.abs(a))], [now(), k * (1 - 0.45 * Math.abs(a)), random(), T], [B, 0, 0, 0]); LT.end = max(LT.end, now() + T); live(T); } };
}
