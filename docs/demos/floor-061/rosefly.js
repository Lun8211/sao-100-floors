// rosefly.js — 出场特效：大圆彩窗整面炸开，几千片玻璃停在半空，最后时间倒流、一片片飞回去拼好（2026-12-27）
//   每一片飞到哪是一条公式（秒数 → 位置），全部在显卡上算；秒数往回走就是倒着飞，所以快、慢、停、倒流都只是改一个数字
//   碎片是真的有厚度的玻璃：每一片都带着原来那扇窗的花纹——十来块深浅不同的小彩片、中间是铅条；看得穿（后面的东西隔着玻璃会歪掉、带上颜色），边是斜的、会折出彩虹；另外几千颗玻璃粉一闪一闪
//   电脑上最后才画（bossroom.js 的 over，跟透明的水同一批），才拿得到后面的画面；手机和水里的倒影用简单版
//   窗户后面＝大钟的里面：看进去一层层会转的金色齿轮，最里面是一片慢慢转的星河；窗框上留着一圈没掉下来的玻璃尖
//   裂开以前的花纹跟真的窗户同一条公式（hallglass.js），所以看不出换过；真的那扇（七件）炸开的时候先藏起来，拼好才放回来
//   用法：const RF = buildRoseFly({ lair, BR, lo, near })；RF.set({ crack: 裂到哪 0～1, s: 炸开几秒, light: 窗后面的光多亮, gear: 里面的齿轮转到几度 })＝出场影片每格叫；RF.off()＝真的窗户放回来；RF.wire(拼图用的那个网格)；RF.at＝窗户中心
import * as THREE from 'three';
import { END, ROSE } from './hallplan.js';
import { LAIR_GLSL } from './lair.js';
import { HALL_SURF } from './hallmat.js';
import { GLASS_GLSL } from './hallglass.js';
import { NEAR } from './crash.js';
import { FRAME_GLSL } from './cineframe.js';
const { PI, sin, cos, min, max, hypot, round, abs } = Math, TAU = PI * 2, RR = ROSE.front.r * 98.4 / 98, AT = [0, ROSE.front.y, END - 2.2], UV = 28 / ROSE.front.r, TH = 0.42;

// 第几秒这一片在哪：p＝这个点离碎片中心多远（z＝厚度）、C＝中心 x、y、飞多远（0～1.1）、哪一种（0 碎片、1 玻璃粉）、A、B＝随机；s＝炸开几秒；n 进来是本来朝哪、出去是转完朝哪；vl＝从碎片自己看，镜头在哪边
const FLY = /* glsl */`uniform vec4 uRs, uRt; uniform vec3 uRc; uniform float uRT;   // uRs：x 现在几秒、y 上一格几秒、z 裂到哪、w 后面的光多亮；uRt：玻璃往哪里飞（从窗心算起）、散多开；uRc：窗心；uRT：时间
vec3 turn9(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * (dot(k, v) * (1.0 - c)); }
vec3 fly9(vec3 p, vec4 C, vec4 A, vec4 B, float s, inout vec3 n, out float go, out vec3 vl) {
  float dust = C.w, r = length(C.xy), q = r / ${RR.toFixed(1)}, a = A.w * 57.0, t = max(s - 0.09 * q * (0.6 + 0.8 * A.x), 0.0), h = 1.0 - exp(-3.4 * t), F = C.z;
  // 沿着一个漏斗飞向镜头：中间空出来给王
  float ph = atan(C.y, C.x) + (A.y - 0.5) * 0.8, rho = mix(27.0, uRt.w, pow(q, 0.85)) * mix(0.92, 1.35, A.z); vec3 T = uRt.xyz + vec3(cos(ph) * rho, sin(ph) * rho * 0.92, 0.0), P0 = vec3(C.xy, 0.0), P = P0 + (T - P0) * (F * h);
  P += vec3(sin(a), cos(a * 1.7), sin(a * 2.3)) * ((5.0 + 5.0 * dust) * h * F); P.y -= 16.0 * t * t * (0.7 + 0.6 * B.x);
  float still = 1.0 - smoothstep(0.0, 0.05, t); P.z += uRs.z * still * (6.5 * exp(-r * r / 2600.0) + 1.5 * A.x); P.xy += vec2(sin(uRT * 71.0 + a), cos(uRT * 83.0 + a * 1.3)) * (0.10 * uRs.z * uRs.z * still);   // 快炸开的时候中间往外鼓、每一片都在抖
  vec3 k = normalize(vec3(A.x, A.y, B.x) * 2.0 - 1.0 + vec3(0.01, 0.02, 0.0)); float an = (A.z - 0.5) * 2.0 * (2.6 + 7.5 * B.y) * (1.0 - exp(-1.7 * t)) + (A.x - 0.5) * (1.5 + 9.0 * dust) * t; an += uRs.z * still * (A.z - 0.5) * 0.10;
  float sc = mix(1.0, B.z, smoothstep(0.0, 0.40, t)) * mix(1.0, smoothstep(0.0, 0.05, t), dust); vec3 W = uRc + P; sc *= smoothstep(5.0, 15.0, distance(W, cameraPosition)); n = turn9(n, k, an); go = smoothstep(0.01, 0.22, t); vl = turn9(cameraPosition - W, k, -an); return W + turn9(p, k, an) * sc; }`;
const ATT = 'attribute vec4 aC, aA, aB; attribute vec3 aN, aE;';
const VS = `${ATT} varying vec3 vP, vN, vE, vV; varying vec4 vU, vS;\n${FLY}
void main() { vec3 n = aN, vl; float go; vP = fly9(position, aC, aA, aB, uRs.x, n, go, vl); vN = n; vE = aE; vV = vl; vU = vec4((aC.xy + position.xy) * ${UV.toFixed(5)}, position.xy); vS = vec4(go, length(aC.xy) / ${RR.toFixed(1)} + 0.26 * aB.x, aC.w + (abs(aN.z) < 0.5 ? 2.0 : 0.0), aB.w); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
const FS = `varying vec3 vP, vN, vE, vV; varying vec4 vU, vS; uniform vec4 uRs; uniform vec3 uRc; uniform float uMir, uRT;
${LAIR_GLSL}
${HALL_SURF}
${GLASS_GLSL}
#ifdef OVER
${NEAR}
${FRAME_GLSL}
#endif
// 一片里面好几块彩玻璃：窗户原本的大格子决定主色，再分成小格子——有深有浅，夹着金、红、水蓝、乳白；ld＝0 是铅条
vec3 pane9(vec2 u, float px, out float ld) { vec3 g = glassC(u, 0.47, px); float m = max(g.r, max(g.g, g.b)), q = px * 3.3; vec3 h = g / max(m, 1e-3); vec2 v = hCell(u * 3.3 + 11.0); float f = fract(v.y * 7.31), b = fract(v.y * 13.77);
  vec3 c = mix(h, h * h, 0.4) * mix(0.42, 1.30, b); c = f > 0.87 ? vec3(1.0, 0.56, 0.12) * (0.75 + 0.5 * b) : f > 0.77 ? vec3(0.95, 0.045, 0.08) * (0.7 + 0.5 * b) : f > 0.66 ? vec3(0.04, 0.58, 0.80) * (0.7 + 0.5 * b) : f > 0.60 ? vec3(0.78, 0.84, 0.88) : c;
  ld = smoothstep(0.022, 0.078 + q, v.x); ld = mix(ld, 0.80, smoothstep(0.25, 1.0, q)) * smoothstep(0.010, 0.06, m); return c; }
// 玻璃上照出来的四周：两边一格格的高窗、头顶的天光、背后钟里面的亮光（边边是硬的，转起来才会一闪一闪）
vec3 env9(vec3 d) { float sd = smoothstep(0.50, 0.56, abs(d.x)) * smoothstep(0.985, 0.95, abs(d.x)), bar = smoothstep(0.30, 0.45, sin(d.z * 11.0 + 1.0)); vec3 c = mix(vec3(0.03, 0.04, 0.07), vec3(0.16, 0.12, 0.08), smoothstep(-0.4, 0.7, d.y)); c += vec3(4.6, 4.0, 3.2) * sd * bar * smoothstep(-0.30, -0.15, d.y) * smoothstep(0.80, 0.66, d.y);
  c += vec3(6.5, 6.0, 5.2) * smoothstep(0.86, 0.90, d.y); float w = dot(d, normalize(vec3(0.0, 0.34, -1.0))); c += vec3(3.5, 3.6, 5.0) * smoothstep(0.90, 0.94, w); return c; }
void main() {
  if (uMir > 0.5 && vP.y < 0.0) discard;
#ifdef OVER
  if (uDn.z > 0.5 && eye(gl_FragCoord.z) > eye(texelFetch(tDp, ivec2(fcd()), 0).r) + 0.05) discard;
  float cut9 = 1.0; if (uFD.y > 0.5) { if (frame9(here9()) > -uFD.z && !clock9(vP)) { cut9 = smoothstep(uFD.x * 1.18, uFD.x * 0.88, length(cameraPosition - vP)); if (cut9 < 0.004) discard; } }   // 画框外面：远的看不到，飞近了才冲出来
#endif
  vec3 N = normalize(vN), E = cameraPosition - vP; float dist = length(E), L = uRs.w, go = vS.x, dust = mod(vS.z, 2.0), side = step(1.5, vS.z); vec3 V = E / dist; if (dot(N, V) < 0.0) N = -N;
  if (side > 0.5 && go < 0.03) discard;
  vec2 u1 = dFdx(vU.xy), u2 = dFdy(vU.xy); float px = max(length(u1), length(u2)), e = min(vE.x, min(vE.y, vE.z)); vec2 de = vec2(dFdx(e), dFdy(e)); vec3 P1 = dFdx(vP), P2 = dFdy(vP);
  vec3 H = normalize(uRc + vec3(0.0, 0.0, -30.0) - vP), day = uLG[1] / vec3(1.25, 1.80, 2.30); vec4 o = vec4(0.0);
  float wd = 0.035 + dist * 0.0015, ed = smoothstep(wd, wd * 0.25, e);
  if (go < 0.999) {   // 还没飞起来：整面窗的花纹，裂缝从中间一路裂到外面，缝里漏出后面的光
    vec3 g = glassC(vU.xy, 0.47, px), c = g * day * (uWB.x * (1.5 + 1.2 * uLL.y)); float w0 = 0.10 + dist * 0.0011, ck = smoothstep(0.0, 0.07, uRs.z * 1.34 - vS.y); c += vec3(1.0, 0.88, 0.66) * (smoothstep(w0, w0 * 0.2, e) * ck * (0.6 + 11.0 * uRs.z * uRs.z)); o = vec4(c, 1.0) * (1.0 - dust); }
  if (go > 0.001) { vec4 b = vec4(0.0), wv = lairN(vU.zw * 0.050 + vS.w * 7.0, 0.0), w2 = lairN(vU.zw * 0.23 + vS.w * 3.0, 0.0); float ld = 1.0, back = max(dot(-V, H), 0.0), thr = pow(back, 5.0), fce = abs(dot(N, H));
    vec3 Tr = pane9(vU.xy, px, ld);
    if (dust > 0.5) { vec3 R = reflect(-V, N); float hot = max(dot(R, H), 0.0), tw = pow(abs(sin(uRT * 3.0 * (0.4 + vS.w) + vS.y * 91.0 + dot(N, vec3(3.0, 5.0, 2.0)))), 18.0); b.rgb = mix(vec3(1.0, 0.97, 0.92), Tr, 0.78) * (0.08 + (1.3 + 4.5 * L) * tw) * (0.35 + 1.3 * wv.a) + env9(R) * 0.05 + vec3(1.0, 0.95, 0.88) * pow(hot, 90.0) * 9.0 * L; b.a = 0.34 + 0.4 * tw; }
    else {
      // 表面：老玻璃有点不平；靠近破掉的边是斜的（像磨过的宝石），朝外倒
      vec3 X1 = cross(P2, N), X2 = cross(N, P1), G = (X1 * de.x + X2 * de.y) * sign(dot(P1, X1)); G /= max(length(G), 1e-6); float bw = max(0.42, wd * 2.6), bev = (1.0 - side) * smoothstep(bw, bw * 0.15, e);
      vec3 n = normalize(N - G * (bev * 0.85) + (wv.rgb - 0.5) * (0.42 * (1.0 - side)) + (w2.rgb - 0.5) * 0.16), R = reflect(-V, n); float nv = clamp(dot(n, V), 0.0, 1.0), fr = 0.045 + 0.955 * pow(1.0 - nv, 5.0), hot = max(dot(R, H), 0.0);
      vec3 lit = Tr * (0.045 + L * (0.30 * fce + 2.7 * thr * (0.30 + 0.70 * fce))) * (0.45 + 1.1 * wv.a), sky = env9(R) * (0.045 + fr) + vec3(1.0, 0.96, 0.90) * (pow(hot, 260.0) * 26.0 + pow(hot, 36.0) * 0.9) * (0.2 + L); sky = sky * (0.25 + 1.1 * smoothstep(0.30, 0.72, w2.g)); sky /= 1.0 + 0.55 * max(sky.r, max(sky.g, sky.b));
      vec3 c; float al;
#ifdef OVER
      vec3 nv3 = mat3(viewMatrix) * (n - N * 0.6); vec2 off = -nv3.xy * (0.030 + 0.045 * bev) * clamp(70.0 / dist, 0.35, 1.5); vec3 bg = vec3(behind(off * 0.82).r, behind(off).g, behind(off * 1.22).b); c = bg * (0.08 + 1.05 * Tr) + lit; al = 0.90;   // 看得穿：后面的东西歪掉、染上颜色，红绿蓝歪的多少不一样
#else
      c = lit + Tr * 0.05; al = 0.42 + 0.3 * fr;
#endif
      c = mix(vec3(0.018, 0.016, 0.015) + env9(reflect(-V, normalize(N + (w2.rgb - 0.5) * 0.9))) * 0.035, c, ld); al = mix(0.96, al, ld); c += sky * mix(0.35, 1.0, ld);
      if (side > 0.5) { c = mix(Tr, vec3(0.90, 1.0, 1.0), 0.35) * (0.10 + L * (0.9 + 2.2 * thr)) * (0.35 + 1.3 * w2.a) + sky; c *= gl_FrontFacing ? 1.0 : 0.4; al = 0.88; }   // 断面：光从里面透出来
      else { int k = vE.x < vE.y ? (vE.x < vE.z ? 0 : 2) : (vE.y < vE.z ? 1 : 2); float er = fract(sin(float(k) * 12.9898 + vS.w * 78.233) * 43758.5453), in2 = exp(-pow((e - bw) / (wd * 0.55), 2.0));   // 每条边亮的不一样；斜边里面还有一条细线（厚度）
        vec3 rb = 0.5 + 0.5 * cos(6.2831853 * (e / bw * 1.1 + er + vec3(0.0, 0.33, 0.67))); c += rb * (bev * (1.0 - bev) * 4.0 * (0.05 + 0.55 * L) * (0.3 + er)); c += mix(Tr, vec3(0.93, 1.0, 1.0), 0.55) * ((ed * (0.10 + 0.95 * er * er) + in2 * 0.14) * (0.5 + w2.a) * (0.30 + 2.3 * L + 1.8 * pow(hot, 6.0))); al = max(al, ed * 0.95); }
      b = vec4(c * al, al); }
    o = mix(o, b, go); }
  if (o.a < 0.004) discard; o.rgb /= 1.0 + 0.10 * max(o.r, max(o.g, o.b)); float k = max(o.a, 0.2); vec3 f = lairFog(o.rgb / k, vP, cameraPosition);
#ifdef OVER
  f += veil(); o.a *= cut9; f *= cut9;
#endif
  gl_FragColor = vec4(f * k, o.a);
}`;
// ───── 大钟的里面：从镜头看进去，一层一层算（窗框的厚度 → 近的齿轮 → 远的齿轮 → 一圈圈金环 → 星河）；最前面是窗框上没掉的玻璃尖和扯断的铅条
const HOLE_VS = 'varying vec3 vP; varying vec2 vQ; void main() { vQ = position.xy; vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }';
const HOLE_FS = `varying vec3 vP; varying vec2 vQ; uniform vec4 uRs; uniform vec2 uGA; uniform float uRT;
${LAIR_GLSL}
${HALL_SURF}
${GLASS_GLSL}
float hh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// 齿轮：离边几公尺（里面是负的）。R 半径、n 几个齿、sp 几根辐条、a 转到几度
float gear(vec2 p, float R, float n, float sp, float a) { float r = length(p), t = atan(p.y, p.x) + a, th = smoothstep(-0.30, 0.30, cos(t * n)), d = r - R * (0.955 + 0.085 * th), rim = max(d, R * 0.77 - r), w = 6.2831853 / sp, ta = mod(t, w) - w * 0.5, arm = max(abs(sin(ta)) * r - R * (0.075 - 0.035 * r / R), r - R * 0.80); return max(min(min(rim, arm), r - R * 0.21), R * 0.085 - r); }
vec3 deep9(vec2 u) {   // 星河：两条旋臂、亮的中心、暗的尘带、三层星星
  vec2 p = mat2(0.88, 0.47, -0.47, 0.88) * u; p.y *= 1.62; float r = length(p), a = atan(p.y, p.x), lr = log(r + 0.07); vec4 n1 = lairN(u * 0.62 + 0.21, 0.0), n2 = lairN(vec2(a * 0.31831 + lr * 0.55, lr * 0.42 - uGA.y * 0.03), 0.0), n3 = lairN(u * 2.3 + n1.rg * 0.12, 0.0);
  float arm = pow(0.5 + 0.5 * cos(a * 2.0 + 4.6 * lr - uGA.y * 0.5 + (n2.a - 0.5) * 3.2), 1.8) * exp(-r * 1.55) * smoothstep(0.02, 0.24, r), dst = smoothstep(0.42, 0.72, n2.b * 0.6 + n3.a * 0.4);
  vec3 c = vec3(0.010, 0.016, 0.050) + vec3(0.13, 0.07, 0.30) * n1.a * n1.a * 0.9 + vec3(0.03, 0.17, 0.26) * pow(n1.g, 2.5); c += mix(vec3(0.26, 0.42, 1.0), vec3(1.0, 0.42, 0.80), smoothstep(0.35, 0.70, n3.r)) * (arm * (0.5 + 2.4 * n3.a * n3.a) * 1.9);
  c *= 1.0 - 0.62 * dst * exp(-r * 1.4) * smoothstep(0.04, 0.22, r); c += vec3(1.0, 0.74, 0.44) * exp(-r * 5.0) * 1.5 + vec3(1.0, 0.95, 0.86) * exp(-r * r * 60.0) * 7.0;
  for (int k = 0; k < 3; k++) { float z = 17.0 + 13.0 * float(k); vec2 g = u * z + float(k) * 7.3, id = floor(g), f = fract(g) - 0.5; float h = hh(id), m = hh(id + 3.7); vec2 o = (vec2(hh(id + 1.3), hh(id + 9.1)) - 0.5) * 0.66; float d = length(f - o), tw = 0.65 + 0.35 * sin(uRT * (1.0 + 3.0 * m) + h * 40.0); c += mix(vec3(0.65, 0.80, 1.0), vec3(1.0, 0.82, 0.60), m) * (step(0.72, h) * (0.4 + 5.0 * pow(m, 5.0)) * tw * (exp(-d * d * mix(170.0, 60.0, m)) + 0.10 * m * m * exp(-abs(f.x - o.x) * 40.0) * exp(-abs(f.y - o.y) * 8.0) + 0.10 * m * m * exp(-abs(f.y - o.y) * 40.0) * exp(-abs(f.x - o.x) * 8.0))); }
  return c; }
void main() { vec3 rd = normalize(vP - cameraPosition); vec2 dq = rd.xy / max(abs(rd.z), 0.08); float L = uRs.w, r0 = length(vQ), a0 = atan(vQ.y, vQ.x), p0 = max(length(dFdx(vQ)), length(dFdy(vQ))), RW = ${RR.toFixed(1)};
  vec2 q = vQ + dq * 900.0; vec3 c = deep9(q / 400.0) * (0.85 + 1.5 * L); vec3 gold = vec3(1.0, 0.70, 0.32), dark = vec3(0.060, 0.036, 0.018);
  // 一圈圈金环（最里面）
  { q = vQ + dq * 330.0; float r = length(q), aa = p0 * 1.75; for (int i = 0; i < 3; i++) { float R = 62.0 + 46.0 * float(i), an = uGA.x * (i == 1 ? -0.35 : 0.22) + float(i), t = atan(q.y, q.x) + an, w = 1.5 + 0.5 * float(i), tick = step(0.0, cos(t * (24.0 + 12.0 * float(i))) - 0.86) * step(abs(r - R + 5.0), 4.0), d = min(abs(r - R) - w, tick > 0.5 ? -1.0 : 9.0); float m = smoothstep(aa, -aa, d); c = mix(c, dark * 1.6 + gold * (0.22 + 0.9 * L) * (0.35 + 0.65 * smoothstep(-w, w, R - r)), m * 0.92); } }
  // 两层齿轮：背着光，只有朝着中心那边的边亮
  for (int k = 0; k < 2; k++) { float D = k == 0 ? 175.0 : 66.0, aa = p0 * (1.0 + D / 440.0) * 0.9, best = 1e3, sg = 0.0; q = vQ + dq * D; c = mix(c, vec3(0.16, 0.15, 0.24) * (0.5 + 1.2 * L), k == 0 ? 0.10 : 0.14);
    for (int i = 0; i < 5; i++) { vec4 g = k == 0 ? (i == 0 ? vec4(-104.0, 52.0, 60.0, 30.0) : i == 1 ? vec4(118.0, -36.0, 72.0, 36.0) : i == 2 ? vec4(38.0, 136.0, 50.0, 26.0) : i == 3 ? vec4(-44.0, -128.0, 56.0, 28.0) : vec4(86.0, 78.0, 34.0, 18.0)) : (i == 0 ? vec4(118.0, 62.0, 56.0, 24.0) : i == 1 ? vec4(-122.0, -44.0, 64.0, 28.0) : i == 2 ? vec4(-74.0, 112.0, 40.0, 18.0) : i == 3 ? vec4(66.0, -118.0, 50.0, 22.0) : vec4(-28.0, -146.0, 38.0, 16.0)); float s = mod(float(i + k), 2.0) < 0.5 ? 1.0 : -1.0, d = gear(q - g.xy, g.z, g.w, i == 1 ? 6.0 : 5.0, uGA.x * s * 58.0 / g.z + float(i) * 0.7); if (d < best) best = d; }
    vec2 gr = vec2(dFdx(best), dFdy(best)); float m = smoothstep(aa, -aa, best), bev = smoothstep(-3.4, -0.2, best), face = dot(gr / max(length(gr), 1e-5), -normalize(q + 1e-3)); vec4 n = lairN(q * 0.012, 0.0); vec3 mt = dark * (1.3 + 1.8 * n.a) + gold * (0.045 + 0.05 * L) + gold * bev * (0.10 + max(face, 0.0) * (0.75 + 2.6 * L)) * exp(-length(q) / 260.0) * 1.3 + vec3(0.30, 0.42, 0.95) * bev * max(-face, 0.0) * 0.10; c = mix(c, mt, m); }
  // 窗框的厚度：往里面二十几米一圈石头，被里面的光擦亮
  { float b = dot(vQ, dq), aq = dot(dq, dq), cq = r0 * r0 - RW * RW, z = aq > 1e-6 ? (-b + sqrt(max(b * b - aq * cq, 0.0))) / aq : 1e3; if (z < 26.0) { vec2 h = vQ + dq * z; float an = atan(h.y, h.x), br = smoothstep(0.02, 0.06, abs(fract(an * 22.0) - 0.5)) * smoothstep(0.03, 0.09, abs(fract(z / 8.6) - 0.5)); vec4 n = lairN(vec2(an * 3.0, z * 0.07), 0.0); c = mix(vec3(0.030, 0.024, 0.020), vec3(0.62, 0.46, 0.28) * (0.10 + 0.55 * L), smoothstep(0.0, 26.0, z)) * (0.5 + n.a) * (0.45 + 0.55 * br) + gold * smoothstep(24.4, 25.4, z) * (0.2 + 0.7 * L); } }
  // 扯断的铅条、没掉下来的玻璃尖
  { float k = a0 * 2.5464791, id = floor(k), f = fract(k) - 0.5, h1 = hh(vec2(id, 3.0)), h2 = hh(vec2(id, 8.0)), ln = 0.10 + 0.34 * h1 * h1, u = clamp((1.0 - r0 / RW) / ln, 0.0, 1.0), off = (f - (h2 - 0.5) * 0.5) * r0 * 0.3927 + sin(u * 3.0 + h1 * 6.0) * 5.0 * u * u * (h2 - 0.3), d = abs(off) - mix(0.95, 0.35, u), m = smoothstep(p0, -p0, d) * step(1.0 - ln, r0 / RW); c = mix(c, vec3(0.020, 0.017, 0.016) + gold * (0.10 + 0.4 * L) * smoothstep(-0.2, 0.5, off), m); }
  { float k = a0 * 13.2 + 0.35 * sin(a0 * 5.0), id = floor(k), f = fract(k), h1 = hh(vec2(id, 1.0)), h2 = hh(vec2(id, 5.0)), h3 = hh(vec2(id, 9.0)), pk = 0.15 + 0.7 * h1, tri = f < pk ? f / pk : (1.0 - f) / (1.0 - pk), H = 1.5 + tri * (3.0 + 25.0 * h2 * h2 * h2), d = r0 - (RW - H); if (d > -p0) { vec3 g = glassC(vQ * ${UV.toFixed(5)}, 0.47, p0 * ${UV.toFixed(5)}); vec3 t = g * (0.55 + 2.2 * L) * (0.7 + 0.6 * h3) + vec3(0.90, 0.97, 1.0) * smoothstep(0.5 + p0, 0.0, abs(d)) * (0.35 + 2.0 * L) * (0.3 + 0.7 * h3); c = mix(c, c * 0.25 + t, smoothstep(-p0, p0, d) * 0.92); } }
  gl_FragColor = vec4(lairFog(c, vP, cameraPosition), 1.0); }`;

export function buildRoseFly({ lair, BR, lo = false, near = null, cut = null }) {   // near＝starfx.js 的 X.U（深度图、后面的画面）
  // ───── 形状：一圈圈的点，圈跟圈之间用三角形补满（没有空隙），再把一些相邻的两片并成一片 ─────
  let sd = 4242; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, GAP = lo ? 13 : 4.5, nr = round(RR / GAP), rings = [[[0, 0, 0, 0]]]; let ids = 1;
  for (let i = 1; i <= nr; i++) { const r = RR * i / nr, n = max(6, round(TAU * r / (GAP * 1.05))), o = rnd(), L = []; for (let j = 0; j < n; j++) { const a = (j + o + (rnd() - 0.5) * 0.80) / n * TAU, q = i === nr ? r : r + (rnd() - 0.5) * GAP * 0.90; L.push([cos(a) * q, sin(a) * q, ((a % TAU) + TAU) % TAU]); } L.sort((a, b) => a[2] - b[2]); for (const p of L) p[3] = ids++; rings.push(L); }
  const TR = []; for (let i = 0; i < nr; i++) { const A = rings[i], B = rings[i + 1]; if (A.length === 1) { B.forEach((b, j) => TR.push([A[0], b, B[(j + 1) % B.length]])); continue; }
    let a = 0, b = 0; const na = A.length, nb = B.length, an = (L, k) => L[k % L.length][2] + (k >= L.length ? TAU : 0); while (a < na || b < nb) { const p = A[a % na], q = B[b % nb]; if (b >= nb || (a < na && an(A, a + 1) < an(B, b + 1))) { TR.push([p, q, A[(a + 1) % na]]); a++; } else { TR.push([p, q, B[(b + 1) % nb]]); b++; } } }
  const turn = (t) => (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]), area = (t) => abs(turn(t)) / 2, high = (t, i) => 2 * area(t) / max(hypot(t[(i + 1) % 3][0] - t[(i + 2) % 3][0], t[(i + 1) % 3][1] - t[(i + 2) % 3][1]), 1e-3);
  const LS = [];   // 每一片：[飞多远, 顶点一串]；飞得近的放后面画，隔着近的才看得到远的
  const shard = (L) => { let x = 0, y = 0, s = 0; for (const t of L) { const k = area(t) + 1e-4; x += (t[0][0] + t[1][0] + t[2][0]) / 3 * k; y += (t[0][1] + t[1][1] + t[2][1]) / 3 * k; s += k; } x /= s; y /= s;
    const F = 0.03 + 1.07 * rnd() ** 1.10, A = [rnd(), rnd(), rnd(), rnd()], B = [rnd(), rnd(), (0.94 - 0.58 * min(F, 1)) * (0.75 + 0.55 * rnd()) / (1 + 0.035 * L.length), rnd()], V = []; const put = (p, z, n, e) => V.push([p[0] - x, p[1] - y, z, ...n, ...e]);
    const M = L.map((t) => (turn(t) < 0 ? [t[0], t[2], t[1]] : t)), Es = M.map((t, i) => [0, 1, 2].map((v) => [0, 1, 2].map((j) => (M.some((u, k) => k !== i && u.includes(t[(j + 1) % 3]) && u.includes(t[(j + 2) % 3])) ? 99 : v === j ? high(t, j) : 0))));   // 并起来的几片，中间那几条不算边
    M.forEach((t, i) => { for (const v of [0, 1, 2]) put(t[v], TH / 2, [0, 0, 1], Es[i][v]); });
    if (!lo) M.forEach((t, i) => { for (let j = 0; j < 3; j++) { if (Es[i][0][j] === 99) continue; const p = t[(j + 1) % 3], q = t[(j + 2) % 3], dx = q[0] - p[0], dy = q[1] - p[1], l = max(hypot(dx, dy), 1e-4), n = [dy / l, -dx / l, 0], h = TH / 2, o = [9, 9, 9]; put(p, -h, n, o); put(q, -h, n, o); put(q, h, n, o); put(p, -h, n, o); put(q, h, n, o); put(p, h, n, o); } });
    LS.push([F, [x, y, F, 0], A, B, V, L.length * 3]); };
  // 相邻的三角形随机并成一片（一片到十片），大小才会差很多、边才会不规则
  { const NB = TR.map(() => []), EM = new Map(), used = new Uint8Array(TR.length), mid = TR.map((t) => [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3]), od = TR.map((_, i) => i); TR.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = t[k][3], b = t[(k + 1) % 3][3], q = min(a, b) * 65536 + max(a, b), o = EM.get(q); if (o === undefined) EM.set(q, i); else { NB[i].push(o); NB[o].push(i); } } });
    for (let i = od.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [od[i], od[j]] = [od[j], od[i]]; }
    for (const i of od) { if (used[i]) continue; const r = rnd(), want = lo ? (r < 0.5 ? 1 : 2) : r < 0.20 ? 1 : r < 0.42 ? 2 : r < 0.64 ? 3 : r < 0.80 ? 4 : r < 0.92 ? 6 : 10, G = [i]; used[i] = 1; let cx = mid[i][0], cy = mid[i][1];
      while (G.length < want) { let b = -1, d = 1e9; for (const g of G) for (const k of NB[g]) if (!used[k]) { const e = hypot(mid[k][0] - cx, mid[k][1] - cy) * (0.75 + 0.5 * rnd()); if (e < d) { d = e; b = k; } } if (b < 0) break; used[b] = 1; G.push(b); cx += (mid[b][0] - cx) / G.length; cy += (mid[b][1] - cy) / G.length; }
      shard(G.map((k) => TR[k])); } }
  const big = LS.length;
  for (let i = lo ? 700 : 6500; i > 0; i--) { const a = rnd() * TAU, r = RR * Math.sqrt(rnd()), s = 0.07 + 0.46 * rnd() ** 4, o = rnd() * TAU, F = 0.03 + 1.07 * rnd() ** 0.75, V = []; for (let j = 0; j < 3; j++) V.push([cos(o + j * 2.1 + rnd()) * s, sin(o + j * 2.1 + rnd()) * s * 1.7, 0, 0, 0, 1, 9, 9, 9]); LS.push([F, [cos(a) * r, sin(a) * r, F, 1], [rnd(), rnd(), rnd(), rnd()], [rnd(), rnd(), 1, rnd()], V, 3]); }
  LS.sort((a, b) => a[0] - b[0]); let nv = 0; for (const l of LS) nv += l[4].length; const at = { position: 3, aN: 3, aE: 3, aC: 4, aA: 4, aB: 4 }, D = Object.fromEntries(Object.entries(at).map(([k, n]) => [k, new Float32Array(nv * n)])); { let i = 0; for (const [, C, A, B, V] of LS) for (const v of V) { D.position.set(v.slice(0, 3), i * 3); D.aN.set(v.slice(3, 6), i * 3); D.aE.set(v.slice(6, 9), i * 3); D.aC.set(C, i * 4); D.aA.set(A, i * 4); D.aB.set(B, i * 4); i++; } }
  const g = new THREE.BufferGeometry(); for (const [k, n] of Object.entries(at)) g.setAttribute(k, new THREE.BufferAttribute(D[k], n)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  // 不用画断面的那几份：水里倒影（玻璃粉只留七分之一）、告诉拼图「上一格在哪」
  const pick = (few) => { const q = new THREE.BufferGeometry(), I = []; let i = 0, n = 0; for (const [, C, , , V, face] of LS) { if (!C[3] || !few || n++ % 7 === 0) for (let j = 0; j < face; j++) I.push(i + j); i += V.length; } q.setIndex(I); for (const k of Object.keys(at)) q.setAttribute(k, g.attributes[k]); q.boundingSphere = g.boundingSphere; return q; }, gm = pick(true), gv = lo ? null : pick(false);
  // ───── 网格 ─────
  const U = { uRs: { value: new THREE.Vector4(0, 0, 0, 0) }, uRt: { value: new THREE.Vector4(3, -249, 454, 70) }, uRc: { value: new THREE.Vector3(...AT) }, uRT: { value: 0 }, uGA: { value: new THREE.Vector2(0, 0) } };
  const glass = { transparent: true, depthWrite: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, last = near && !lo;
  const mesh = lair.mesh(g, VS, FS, last ? { ...U, tDp: near.tDp, tHz: near.tHz, tBg: near.tBg, uDn: near.uDn, ...cut } : U, { name: '大圓彩窗的碎片', order: 6, defines: last ? { OVER: '' } : {}, mat: last ? { ...glass, depthWrite: false, depthTest: false, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } : glass }), mm = lair.mesh(gm, VS, FS, U, { name: '大圓彩窗的碎片（倒影）', order: 6, mat: glass }), hole = lair.mesh(new THREE.CircleGeometry(RR * 0.995, lo ? 48 : 96), HOLE_VS, HOLE_FS, U, { name: '大鐘的裡面', order: -0.7 });
  if (mm.parent) mm.parent.remove(mm); hole.position.set(AT[0], AT[1], AT[2] - 2.6); hole.updateMatrix(); hole.updateMatrixWorld(true); for (const m of [mesh, mm, hole]) { m.visible = false; if (m !== mesh) lair.mirrored.push(m); if (lair.slow) lair.slow.push(m); }
  // 拼图（tsr.js）要知道每一片上一格在哪（做法跟花瓣 petal.js 一样）
  let flow = null; const wire = (host) => { if (lo || !host || !host.isMesh) return; const m = new THREE.ShaderMaterial({ uniforms: { ...U }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    vertexShader: `${ATT} uniform mat4 uB; varying vec4 vA, vB;\n${FLY}\nvoid main() { vec3 n = aN, vl; float go; vA = projectionMatrix * viewMatrix * vec4(fly9(position, aC, aA, aB, uRs.x, n, go, vl), 1.0); n = aN; vB = uB * vec4(fly9(position, aC, aA, aB, uRs.y, n, go, vl), 1.0); gl_Position = vA; }`,
    fragmentShader: `uniform highp sampler2D tD; uniform vec2 uN, uJ; uniform vec4 uS; varying vec4 vA, vB;
void main() { float z = texelFetch(tD, ivec2(gl_FragCoord.xy), 0).r, d = 2.0 * uN.x * uN.y / (uN.y + uN.x - (z * 2.0 - 1.0) * (uN.y - uN.x)); if (vA.w > d * 1.004 + 0.02) discard; gl_FragColor = vec4(vB.xy / max(vB.w, 1e-3) * 0.5 + 0.5 - (gl_FragCoord.xy - uJ) * uS.zw, vA.w * 0.996, max(vB.w, 1e-3)); }` }); m.name = '拼圖 彩窗碎片上一格在哪'; const o = new THREE.Mesh(gv, m); o.name = m.name; o.frustumCulled = false; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.visible = false; host.add(o); flow = () => { const u = host.material.uniforms; for (const q of ['tD', 'uN', 'uB', 'uJ', 'uS']) if (u[q]) m.uniforms[q] = u[q]; o.visible = mesh.visible && Boolean(u.tD && u.uB && u.uS); }; };
  // ───── 真的那扇窗（六瓣＋中心）：藏起来、放回来 ─────
  const real = () => (BR && BR.things ? BR.things.filter((t) => t.mat === 'glass' && t.b && t.b[5] < END + 40 && t.b[1] > 100 && t.b[4] > 150 && abs(t.b[0] + t.b[3]) < 300) : []); let hid = null;
  const veil = (on) => { if (Boolean(hid) === on) return; if (on) { hid = real().filter((t) => !t.st); for (const t of hid) { for (const i of t.cells) lair.DEAD.add(i); for (const i of t.mir) if (lair.DEADM) lair.DEADM.add(i); } } else { for (const t of hid) if (!t.st) { for (const i of t.cells) lair.DEAD.delete(i); for (const i of t.mir) if (lair.DEADM) lair.DEADM.delete(i); } hid = null; } if (lair.repick) lair.repick(); };
  const LG = lair.U.uLG.value[3], lg = new THREE.Vector3(); let on = false;
  return {
    mesh, hole, wire, last, at: AT, r: RR, tris: nv / 3, big, uRt: U.uRt.value, real, get on() { return on; }, get light() { return on ? U.uRs.value.w : 0; },
    set({ crack = 0, s = 0, light = 0, flood = 1, gear = 0 }, t = 0) { if (!on) { on = true; lg.copy(LG); veil(true); U.uRs.value.y = s; } const u = U.uRs.value; u.y = u.x; u.x = s; u.z = crack; u.w = light; U.uRT.value = t % 97; U.uGA.value.set(gear, gear * 0.6 + t * 0.05); mesh.visible = mm.visible = hole.visible = true; LG.copy(lg).multiplyScalar(1 + 2.6 * light * flood); if (flow) flow(); },   // 窗户那边来的光（房间里事先算好的那一份）跟着变亮
    off() { if (!on) return; on = false; LG.copy(lg); mesh.visible = mm.visible = hole.visible = false; U.uRs.value.set(0, 0, 0, 0); veil(false); if (flow) flow(); },
  };
}
