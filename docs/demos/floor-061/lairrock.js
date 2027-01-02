// lairrock.js — 「森林大教堂」所有石头、金、玻璃、树皮、叶子的材质（2026-12-27）
//   料子长什么样＝hallmat.js（石、金、铁、蜡）、forest.js（树皮、苔、叶）、hallglass.js（彩玻璃）；这里管「光怎么照上去」：
//     窗户和天花板真的照进来的光（lairsun.js）＋弹来弹去的光和灯火（空气里的格子，或每个点烤好的）＋凹处变暗＋金和湿石头映出四周＋放招的光＋地裂（scar.js）＋墙上的刀疤（rift.js）
//   两种编法：平常的、PIECE（飞出去的碎块；CUTMESH＝hallbreak.js 切出来的）；PLAIN＝简单版（没有裂缝刀疤，编得快，房间先靠它开门）
import { HALL_SURF } from './hallmat.js';
import { GLASS_GLSL } from './hallglass.js';
import { FOREST_FAST, LEAF_TEX } from './leaftex.js';
import { TURN_GLSL } from './clockwork.js';

// 会动的：长旗随风飘、叶子和垂藤轻轻晃
export const MOVE_GLSL = /* glsl */`uniform vec4 uWind;   // 时间、多大、王拍翅膀的风往哪吹（x、z）
void hallMove(inout vec3 p, inout vec3 n, vec2 u, vec4 k) { float kd = k.x * 255.0; if (kd > 230.5 && kd < 234.5) { float t = uWind.x, r = k.z * 40.0, h = u.y * 0.9 + 0.1; p += vec3(sin(t * 0.8 + p.x * 0.05 + p.y * 0.09), 0.35 * sin(t * 1.3 + p.z * 0.11 + r), cos(t * 0.7 + p.z * 0.06 + r)) * (0.16 * h * uWind.y); p.xz += uWind.zw * h * 0.4; return; }
  if (kd < 155.0 || kd > 165.0) return; float h = clamp(u.y / 8.67, 0.0, 1.0), t = uWind.x, r = k.z * 40.0, a = h * (0.35 + 0.9 * h) * uWind.y, w1 = sin(t * 0.9 + r - h * 5.0 + u.x * 0.8), w2 = sin(t * 2.1 + r * 1.7 - h * 11.0 + u.x * 1.9); p += n * (a * (0.85 * w1 + 0.30 * w2)); p.xz += uWind.zw * h * h; }`;
export const ENV_GLSL = /* glsl */`// 金、湿石头映出来的大教堂：房间当成一个大方盒，算视线撞到哪面墙、那里是窗是墙是烛光（不用图）。w＝多糊
vec3 hall0(vec3 P, vec3 R, float rg) {
  float mir = 1.0; if (R.y < 0.0) { P = vec3(P.xz - R.xz * (max(P.y, 0.02) / R.y), 0.02).xzy; R.y = -R.y; mir = 0.45; }
  vec3 lo = vec3(-174.0, 0.0, -374.0), hi = vec3(174.0, 450.0, 158.0); P = clamp(P, lo + 2.0, hi - 2.0); vec3 S = vec3(R.x < 0.0 ? -1.0 : 1.0, 1.0, R.z < 0.0 ? -1.0 : 1.0), t3 = (mix(lo, hi, S * 0.5 + 0.5) - P) / (S * max(abs(R), vec3(1e-3))); float t = min(t3.x, min(t3.y, t3.z)); vec3 h = P + R * t; float w = 0.03 + rg * 0.5; vec3 c = vec3(0.0), day = uLG[1] / vec3(1.25, 1.80, 2.30);
  if (t3.x <= t) { float f = abs(fract((h.z + 174.0) / 66.667) - 0.5); c = mix(vec3(0.02, 0.10, 0.36), vec3(0.75, 0.42, 0.12), 0.25) * day * (smoothstep(0.36 + w, 0.36 - w, f) * smoothstep(172.0 - w * 90.0, 172.0 + w * 90.0, h.y) * smoothstep(278.0 + w * 90.0, 278.0 - w * 90.0, h.y)); }
  else if (t3.z <= t) { bool fr = R.z < 0.0; float r = length(vec2(h.x, h.y - (fr ? 258.0 : 292.0))), q = fr ? 130.0 : 78.0; c = mix(vec3(0.95, 0.55, 0.16), vec3(0.03, 0.26, 0.50), smoothstep(q * 0.3, q * 0.85, r)) * day * (smoothstep(q * (1.0 + w), q * (1.0 - w), r) * (fr ? 0.6 + 0.9 * uLL.y : 0.7)); }
  else c = vec3(0.05, 0.07, 0.08) * day * smoothstep(130.0 + w * 60.0, 90.0 - w * 40.0, length(h.xz));
  c += uLG[2] * (smoothstep(50.0 + w * 40.0, 0.0, h.y) * 0.075 * lairOn(6.0)); return (c + vec3(0.004, 0.006, 0.008)) * mir; }`;
export const ROCK_VS = (NOISE_VS) => /* glsl */`${NOISE_VS} varying vec4 vLv, vDv, vK; attribute vec4 aK, aLv, aDv;
#ifdef MOVE
${MOVE_GLSL}
${TURN_GLSL}
#endif
void main() { vec3 p = position, n = normal; vK = aK * 255.0; bool spin = false;
#ifdef MOVE
  hallMove(p, n, uv, aK); spin = hallTurn(p, n);
#endif
  vP = (modelMatrix * vec4(p, 1.0)).xyz; vN = mat3(modelMatrix) * n; vU = uv; vA = vec4(1.0, 1.0, aK.z, spin ? 1.0 : 0.0); vLv = spin ? vec4(position, 0.0) : aLv; vDv = aDv; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;   // vA.w＝1：会转的，vLv 改放「没转的时候在哪」

// 先画一遍「有多远」用的：叶子照形状剪掉，跟 forest.js 的 forestSurf 剪在同一条线上；位置用同一支 ROCK_VS，算出来才会一模一样
export const PRE_FS = /* glsl */`varying vec2 vU; varying vec4 vK; uniform float uLod;
${LEAF_TEX}
void main() { if (vK.x > 230.5 && vK.x < 234.5 && vK.y < 248.5) { float px = max(length(dFdx(vU)), length(dFdy(vU))) * exp2(uLod); if (leafCut(vU) > max(0.0, px * 0.10)) discard; } gl_FragColor = vec4(1.0); }`;

export const rockFS = ({ NOISE_VS, LAIR_GLSL, OUT, SCAR_GLSL, RIFT_GLSL, RIFT_LIT, PIECE_GLSL }) => /* glsl */`
${NOISE_VS} varying vec4 vLv, vDv;
#if defined(PIECE) && !defined(CUTMESH)
#define vK vec4(0.0)
#else
varying vec4 vK;
#endif
uniform float uGN; uniform sampler2D tKnN; uniform vec4 uNP[8], uNQ; uniform float uMir, uVol;   // uNP＝离镜头最近的几盏灯（位置、多亮）
     // tKnN＝骑士像自己的凹凸和凹处；凹处变暗在 haze.js（跟着画面算）；uMir＝1 正在画水里的倒影
${LAIR_GLSL}
${HALL_SURF}
${GLASS_GLSL}
${FOREST_FAST}
#if !defined(PIECE) && !defined(PLAIN)
${SCAR_GLSL}
#endif
#ifdef PIECE
${PIECE_GLSL}
#endif
vec3 fresh(float h, float p, float q) { return mix(vec3(0.420, 0.370, 0.295), vec3(0.720, 0.645, 0.520), h) * (0.52 + 0.80 * p) * (0.80 + 0.32 * q); }   // 刚断掉的石头：比外面乾净、亮一点
#if !defined(PIECE) && !defined(PLAIN)
${RIFT_GLSL}
#elif defined(PIECE)
${RIFT_LIT}
#endif
${ENV_GLSL}
#define ROSE_K 0.55
// MAINV＝只画在画面上的、MIRROR＝只画在倒影里的：另一边才用得到的那几句先拿掉；COLD＝这一格王和人的影子、招式的光都碰不到的石头（lair.js 的 cool() 分的）
#ifdef MAINV
#define uMir 0.0
#endif
#ifdef MIRROR
#define uMir 1.0
#endif
// 贴着外墙：阳光是从墙背后来的，墙只有一层皮，影子图分不清前后，拱线和檐口上会漏出一条条亮线 → 三米内不收直接的阳光
float sunIn(int i, vec3 P) { float s = i == 1 ? -P.x : P.x, d = abs(P.z) < 172.0 ? 335.8 - s : s < 175.0 ? 169.7 - s : 99.0; if (i == 2) d = min(d, (abs(P.x) < 170.0 ? 158.0 : 169.6) - P.z); return smoothstep(1.7, 3.4, d); }
vec3 hallEnv(vec3 P, vec3 R, float rg) { float w = 0.05 + rg * 0.7; return hall0(P, R, rg) * 0.4 + (hall0(P, normalize(R + vec3(0.0, w, 0.0)), rg + 0.2) + hall0(P, normalize(R - vec3(0.0, w, 0.0)), rg + 0.2)) * 0.3; }
void main() {
  if (uMir > 0.5 && vP.y < 0.0) discard;
  vec4 K = vK; vec3 P0 = vP; vec2 U = vU; vec3 N = normalize(vN); bool leaf = K.x > 230.5 && K.x < 234.5, wild = K.x > 224.0 && K.x < 234.5, spin = false;
#ifndef PIECE
  spin = vA.w > 0.5; if (spin) P0 = vLv.xyz;
#endif
#ifdef PIECE
  if (uMir < 0.5) { float cd = length(cameraPosition - vP); if (cd < 4.6 && fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(floor(uLT.x * 60.0), 64.0) * 5.588238, vec2(0.06711056, 0.00583715)))) > smoothstep(1.5, 4.6, cd)) discard; }   // 石头太靠近镜头：散成细点看穿
  P0 = vQ;
#ifndef CUTMESH
  vec3 am = abs(vM); U = am.y > max(am.x, am.z) ? vQ.xz : am.x >= am.z ? vQ.zy : vQ.xy; K = vec4(abs(vA.w - 7.0) < 0.5 ? 1000.0 : abs(vA.w - 2.0) < 0.5 ? 60.0 : 0.0, 128.0, vA.z * 255.0, 0.0);
#endif
#endif
  vec2 u1 = dFdx(U), u2 = dFdy(U); vec3 p1 = dFdx(vP), p2 = dFdy(vP), E = cameraPosition - vP; float dist = length(E), px = max(length(u1), length(u2)); vec3 Vw = E / dist; if (!gl_FrontFacing) N = -N; vec3 Ng = N; float lod = exp2(uLod);
  bool broke = K.x > 900.0, glass = K.x > 135.0 && K.x < 150.0, bed = K.x > 245.0 && K.x < 254.0; if (K.x > 254.5 && K.x < 256.0) broke = true; float beat = K.w / 16.0 - 2.0; vec3 day = uLG[1] / vec3(1.25, 1.80, 2.30);
  Surf s; float ao = 1.0, wet = 0.0, sh = 1.0; vec4 a = lairN(U * 0.1, 1.0), b = lairN(U * 0.425 + 0.37, 1.0);
  if (wild) forestSurf(K.x, K.y, U, P0, N, px * lod, s); else s = hallSurf(broke ? 0.0 : K.x, K.y / 255.0, K.z / 255.0, U, P0, N, px * lod, u1 * lod, u2 * lod, vec3(1.0), uLT.x);
  if (glass) { s.al = vec3(0.01); s.mt = 0.0; s.rg = 0.25; s.bp = vec2(0.0); s.em = glassDeep(s.em) * day * (uWB.x * (P0.z < -370.0 ? 1.5 + 1.2 * uLL.y : 1.9)); }
  else if (broke) {   // 断面：照片石纹（只取一整块石头中间那一段，来回照镜子，才不会有砖缝），一大一小转个方向叠起来；再加大的起伏和一道道裂纹
    vec4 c = lairN(U * 1.9 + 0.11, 0.0); const float T9 = 10.24; vec2 w1 = U + (a.gb - 0.5) * 1.4, w2 = vec2(U.x * 0.766 - U.y * 0.643, U.x * 0.643 + U.y * 0.766) * 2.6 + 5.0, x1 = u1 * lod / T9, y1 = u2 * lod / T9;
    vec2 q1 = vec2(w1.x / T9, (6.62 + 0.72 * (abs(fract(w1.y / 2.88) * 4.0 - 2.0) - 1.0)) / T9), q2 = vec2(w2.x / T9, (6.62 + 0.72 * (abs(fract(w2.y / 2.88) * 4.0 - 2.0) - 1.0)) / T9); vec3 t1 = textureGrad(tStA, q1, x1, y1).rgb * 2.0, t2 = textureGrad(tStA, q2, x1 * 2.6, y1 * 2.6).rgb * 2.0, n1 = textureGrad(tStN, q1, x1, y1).rgb, n2 = textureGrad(tStN, q2, x1 * 2.6, y1 * 2.6).rgb;
    float ck = 1.0 - smoothstep(0.0, 0.020 + px * 0.05, abs(a.a - 0.48)), cj = 1.0 - smoothstep(0.0, 0.030 + px * 0.08, abs(b.a - 0.52)), hi = smoothstep(0.25, 0.75, b.r * 0.6 + a.r * 0.4); s.al = fresh(hi, 0.36 + 0.34 * b.r, c.r) * mix(vec3(1.0), t1 * t1, 0.95) * mix(vec3(1.0), t2, 0.75) * mix(0.86, 1.08, hi) * (1.0 - 0.62 * ck) * (1.0 - 0.34 * cj); s.rg = 0.88; s.mt = 0.0; s.em = vec3(0.0);
    s.bp = (n1.xy * 2.0 - 1.0) * 1.9 + (n2.xy * 2.0 - 1.0) * 1.1 + (a.gb - 0.5) * 2.3 + (b.gb - 0.5) * 1.7 + (c.gb - 0.5) * 0.5; }
  else if (K.x < 45.0 || (K.x > 150.0 && K.x < 235.0 && dot(s.em, vec3(1.0)) < 0.001)) {   // 石头：冷暖深浅、一块块大石、一片片水渍、青苔
    s.al *= vec3(0.86, 0.75, 0.58) * mix(vec3(0.94, 0.97, 1.0), vec3(1.05, 1.0, 0.92), lairN(P0.xz * 0.004 + P0.y * 0.0026, 1.0).a);
    if (K.x < 10.0) { vec2 g = U / vec2(8.4, 3.6); float rw = floor(g.y); g.x += 0.5 * mod(rw, 2.0) + 0.23 * hH(vec2(rw, 3.0)); vec2 id = floor(g), f = fract(g); float e = min(min(f.x, 1.0 - f.x) * 8.4, min(f.y, 1.0 - f.y) * 3.6), w = max(0.10, px * 0.7); s.al *= mix(1.0, mix(0.42, 1.0, smoothstep(w * 0.4, w * 1.6, e)), clamp(0.55 / max(px, 0.55), 0.0, 1.0)) * (0.80 + 0.42 * hH(id + 1.7)); s.al *= 0.74 + 0.42 * smoothstep(0.30, 0.68, lairN(vec2(P0.x + P0.z, P0.y * 0.16) * 0.030, 1.0).a); }
    if (K.x > 25.0 && K.x < 35.0) { s.al *= 1.18; if (K.y > 252.5) { vec4 q = texture2D(tKnN, U); s.bp = (q.xy * 2.0 - 1.0) * 1.15; ao = q.z; s.al *= 0.55 + 0.45 * q.z; } } mossOn(K.x, P0, N, s); }   // 深浅 255＝石骑士，有自己的凹凸图
  ao = pow(clamp(ao, 0.0, 1.0), 1.35);
#ifndef COLD
  gSun = kingSun(vP); gSky = kingSky(vP); if (vP.y < 22.0) sh = lairMan(vP);
#endif
#ifdef PIECE
#ifndef CUTMESH
  ao *= vA.x;
#endif
#endif
  // 凹凸：照贴图的方向转到房间里
  { vec3 q1 = cross(p2, N), q2 = cross(N, p1), T = q1 * u1.x + q2 * u2.x, B = q1 * u1.y + q2 * u2.y; float iv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); N = normalize(N + (T * s.bp.x + B * s.bp.y) * iv); } vec3 sg = vec3(0.0);
#if !defined(PIECE) && !defined(PLAIN)
  if (uSN > 0 && uMir < 0.5 && Ng.y > 0.55 && vP.y < 3.2 && !wild) { vec2 tl; vec4 k = scarStone(vP.xz, 0.6 * max(length(p1), length(p2)), lairN(vP.xz * 0.21 + uLT.x * 0.021, 1.0).a, lairN(vP.xz * 0.77, 0.0).a * 0.6 + lairN(vP.xz * 2.3, 0.0).a * 0.4, tl); s.al *= 1.0 - k.x; s.mt *= 1.0 - k.x; s.rg = mix(s.rg, 0.8, k.x); sg = k.yzw; N = normalize(N + vec3(tl.x, 0.0, tl.y)); }   // 王砸裂的地面（scar.js）
  if (uGashN > 0 && dot(vP.xz, vP.xz) > 13900.0 && !glass) { float rough = s.rg; vec4 k = riftAt(vP, Ng, Vw, dist, max(length(p1), length(p2)), uLT.x, uMir, s.al, N, wet, rough, ao); s.rg = rough; sg += k.rgb; s.em *= 1.0 - k.a; }   // 星刃劈开的墙（rift.js）
#elif defined(PIECE)
  if (uGashN > 0) sg += s.al * riftLit(vP, N);
#endif
  vec3 F0 = mix(vec3(0.04), s.al, s.mt), al = s.al * (1.0 - s.mt), col = sg; float rr = s.rg * s.rg + 0.02, nv = max(dot(N, Vw), 0.02);
  // ① 窗户、天花板真的照进来的光：三道，各问一次照不照得到、是什么颜色
  float rn = fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(floor(uLT.x * 60.0), 64.0) * 5.588238, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < NSUN; i++) { float ng = dot(Ng, -uSK[i]), nl = max(dot(N, -uSK[i]), 0.0); if (ng <= 0.0 && !leaf) continue; float near = sunIn(i, vP); if (near <= 0.0) continue; vec3 q = vP + Ng * (leaf ? 0.0 : 0.30) - uSK[i] * (leaf ? 1.6 : 0.3), c = uMir > 0.5 ? wlAt(i, q, vec2(0.0), uSI.w * 0.9, 0.72) : wlSoft(i, q, rn, clamp(max(length(p1), length(p2)) / uSI.w * 0.45, 1.1, 6.0), uSI.w * 0.9); if (c.r + c.g + c.b < 0.004) continue; c *= uSC[i] * (uLT.y * near); if (i == 0) c *= gSun * sh; else if (i == 2) c *= gSky;
    if (leaf) { vec3 g9 = c * (al * abs(dot(N, uSK[i])) * 0.9 + leafGlow(al, Vw, -uSK[i]) * 0.8); col += g9 / (1.0 + 3.2 * max(0.0, max(g9.r, g9.g) - 0.16)); continue; } col += (al + F0 * (s.mt * 0.42)) * c * nl; vec3 H = normalize(Vw - uSK[i]); float n1 = max(0.0, dot(N, H)), d1 = n1 * n1 * (rr * rr - 1.0) + 1.0; col += c * (F0 * min(rr * rr / (d1 * d1), 18.0) * 0.16 * step(0.001, nl)); }
  // ② 弹来弹去的光、天光、灯火：每个点烤好的（vLv、vDv）；uVol＝1（还没烤、手机、碎块）＝问石头旁边的空气有多亮
  vec4 L = vLv; vec3 dL = vec3(0.0, 1.0, 0.0); float bL = 1.0; if (uVol > 0.5 || spin) { L = lairAir(vP + Ng * 5.0); bL = 0.62 + 0.38 * clamp(1.0 - abs(N.y) * 0.5 - N.y * smoothstep(8.0, 60.0, vP.y) * 0.5, 0.0, 1.0); } else { dL = lairOct(vDv.zw); bL = clamp(max(dot(N, dL), 0.0) / max(dot(Ng, dL), 0.22), 0.0, 2.4); }
  float up = clamp(0.85 + 0.35 * N.y, 0.3, 1.5); vec3 inL = lairCol(L, (spin ? uLW : uLQ) * vec3(ao, up * ao, bL * mix(1.0, ao, 0.8))); col += al * inL + F0 * s.mt * inL * 0.95; if (leaf) col += al * (inL * 0.8 + day * vec3(0.075, 0.135, 0.050) * (0.6 + 0.4 * N.y));
  // 前面那扇大圆窗：半径 130 米的彩色光盘，照到它前面两百米内的东西
  if (vP.z < -120.0 && !glass) { vec2 q = vP.xy - vec2(0.0, 258.0); float l = length(q); vec3 e = vec3(vec2(0.0, 258.0) + q * (min(l, 104.0) / max(l, 0.01)), -374.0) - vP; float d2 = dot(e, e); e *= inversesqrt(d2 + 1.0); float w = max(0.0, -e.z) * 16900.0 / (d2 + 16900.0) * smoothstep(-120.0, -230.0, vP.z) * ROSE_K * (0.6 + 0.9 * uLL.y), nr = dot(N, e);
    vec3 rc = mix(vec3(0.40, 0.42, 0.92), vec3(0.95, 0.30, 0.44), smoothstep(70.0, 135.0, l) * exp(-sqrt(d2) / 42.0)) * day * (w * mix(1.0, ao, 0.7)); col += al * max(0.0, nr * 0.8 + 0.2) * rc + F0 * (s.mt * max(0.0, nr * 0.75 + 0.25)) * mix(rc, vec3(dot(rc, vec3(0.34))) * vec3(1.15, 0.92, 0.70), 0.75) * 0.72; if (leaf) col += al * rc * (0.5 + 0.9 * max(0.0, -nr)); }
#ifndef COLD
  for (int i = 0; i < 4; i++) { if (uLC[i].x + uLC[i].z < 0.002) continue; vec3 e = uLP[i].xyz - vP; float q = dot(e, e); col += (al + F0 * s.mt * 0.6) * uLC[i] * (max(0.0, dot(N, e) / sqrt(q + 0.01) * 0.65 + 0.35) / (0.4 + q / max(uLP[i].w, 0.05))); }
#endif
  // 旁边几盏灯火直接照过来（空气的格子一格七米，太粗，近的地方要自己算）；火苗边上的石头整圈都透一点光
  if (dot(vP - uNQ.xyz, vP - uNQ.xyz) < uNQ.w) { vec3 nl = vec3(0.0); for (int i = 0; i < 8; i++) { vec4 p = uNP[i]; if (p.w <= 0.0) continue; vec3 e = p.xyz - vP; float q = dot(e, e); if (q > 2500.0) continue; nl += p.w * max(0.0, 1.0 / (q + 1.2) - 1.0 / (q + 90.0)) * (max(0.0, dot(N, e) * inversesqrt(q + 0.01) * 0.82 + 0.18) + 0.30 * exp(-q * 1.2)); } col += (al + F0 * s.mt * 0.6) * uLG[2] * nl * (uLQ.z * mix(1.0, ao, 0.6)); }
  if (uMir < 0.5) col += (al + F0 * s.mt * 0.3) * day * vec3(0.020, 0.025, 0.030) * ((0.62 + 0.38 * dot(N, Vw)) * ao * smoothstep(90.0, 8.0, dist));   // 靠近镜头的东西补一点点光，看得出样子
  // ③ 放招的光：问空气的格子；金子也会跟着亮
  float gga = 0.0; vec3 l0 = vec3(0.0, 1.0, 0.0), gg = vec3(0.0); if (uGI.x > 0.0) { gg = giLit(vP, Ng); gga = max(gg.r, max(gg.g, gg.b)); l0 = uGL[0].xyz - vP; l0 /= length(l0) + 0.01; col += (al + F0 * s.mt * 0.8) * gg * (mix(1.0, clamp(max(dot(N, l0), 0.0) / max(dot(Ng, l0), 0.25), 0.0, 2.2), 0.65) * mix(1.0, ao, 0.5));
    vec3 lm = vec3(uGL[0].x, -uGL[0].y, uGL[0].z) - vP; float qm = dot(lm, lm); lm *= inversesqrt(qm); float cm = max(0.0, dot(N, lm)); if (cm > 0.0 && vP.y > 0.2) { float w1 = lairN(vP.xz * 0.045 + vP.y * 0.021 + uLT.x * 0.016, 1.5).a, w2 = lairN(vP.zx * 0.061 - vP.y * 0.017 - uLT.x * 0.021, 1.5).a, fm = 1.0 + lm.y; col += al * uGC[0] * (cm * (0.16 + 0.84 * fm * fm * fm) * giAir(vP + Ng * 3.0).a / (1.0 + qm / (uGL[0].w * uGL[0].w)) * mix(1.0, 0.35 + 3.4 * pow(max(0.0, 1.0 - abs(w1 + w2 - 1.0) * 3.4), 3.0), smoothstep(60.0, 12.0, vP.y)) * uGN); } }
  // ④ 金、湿石头、大理石映出四周
  if (uMir < 0.5 || s.mt > 0.5) { vec3 R = reflect(-Vw, N), F = F0 + (max(vec3(1.0 - s.rg), F0) - F0) * pow(1.0 - nv, 5.0); if (!leaf && (s.mt > 0.2 || s.rg < 0.6)) col += (hallEnv(vP, R, s.rg) * mix(1.35, 0.35, smoothstep(0.06, 0.45, px)) + lairCol(lairAir(vP + R * 20.0), uLW * vec3(0.5, 0.8, 0.8)) * mix(0.35, 0.75, s.mt)) * F * mix(1.0, ao, 0.7) * mix(1.0 - s.rg * 0.7, 1.0, s.mt);
    if (gga > 0.0) { float n0 = max(0.0, dot(N, normalize(l0 + Vw))), d0 = n0 * n0 * (rr * rr - 1.0) + 1.0; col += (gg * min(rr * rr / (d0 * d0), 18.0) * 0.20 + giAir(vP + R * 16.0).rgb * 0.8) * F; } }
  if (K.x > 170.0 && K.x < 210.0) col += s.em * mix(0.01, 1.0, lairOn(beat)); else col += s.em * (glass ? 1.0 : uLT.w);
  if (wild) col += al * inL * mix(1.1, 0.25, smoothstep(2.0, 60.0, vP.y)); if (!bed) col *= mix(0.62, 1.0, smoothstep(0.0, 9.0, vP.y));   // 靠近水面的石头湿湿暗暗的
  if (uRg.w > 0.0) { float x9 = length(vP.xz - uRg.xy) + max(vP.y, 0.0) * 0.85 - uRg.z; vec3 c9 = normalize(vec3(uRg.x, vP.y * 0.55, uRg.y) - vP); col += (al * 2.1 + F0 * s.mt * 1.2 + 0.010) * vec3(1.0, 0.94, 0.66) * (mix(0.25, 1.0, ao) * (0.18 + 0.82 * max(dot(N, c9), 0.0))) * (uRg.w * (x9 > 0.0 ? exp(-x9 * x9 * 0.016) : exp(x9 * 0.030) * (0.25 + 0.75 * exp(x9 * 0.11)))); }   // 一圈光冲过去（lair.js 的 climb）：前面齐、后面拖尾巴
  gl_FragColor = vec4(lairFog(col, vP, cameraPosition), 1.0); ${OUT}
}`;
