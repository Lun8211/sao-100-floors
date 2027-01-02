// 第 61 层：亚丝娜的家（室内）——照原作设定集（Design Works）的室内设定画：客厅、厨房、卧室、梳妆角
// 2026-12-24 第十批 home 整间重做：形状在 home_geo.js、做东西的工具在 home_kit.js、事先算好的光在 home_light.js
// 盖在外面那栋「亚丝娜的家」二楼里面（map.js 摆位置）：窗户开的洞看出去就是真的赛尔姆堡；外墙是单面的，从里面看不到
// 座标：原点＝房子中心、地板高度；x 往右、z 往前（-z 是有落地窗和阳台的那面），单位米；房子 9.8 × 9.8 m
// 光怎么来的（室内不吃外面那盏太阳灯，自己一套）：
//   ① 墙、地、天花板：一张事先用光线追踪算好的「光的照片」（天光从窗户进来、在地板墙面之间弹来弹去、家具底下的暗）
//   ② 家具：一格一格的「光的方块」（每 25 厘米记着四面八方来的光）× 每个点自己的凹处暗（也是事先算好的）
//   ③ 太阳直接照进来那几块：换时间时从太阳那边看一次屋子，拍一张影子图 → 地上有窗格、桌椅的影子，越远越糊
//   ④ 反光：看反射的方向会打到哪面墙、是不是窗户 → 釉砖、铜锅、地板都映得出窗户
// 夜里：落地灯、壁灯、床头灯、炉火各自的光也都算好了；炉火会一闪一闪
import { worldNow } from './clock.js';
import { homeSteps, LAMP, H, X0, X1, Z0, Z1, XK, ZB, W2, ROOMS } from './home_geo.js';
import LIGHT from './home_light.js';

const f1 = (x) => (Number.isInteger(x) ? x + '.0' : String(+x.toFixed(4)));
// 「光的方块」怎么排：左半右半各几格、上下几格、前半后半各几格（home_bake.mjs 用同一份）
export const VOL = { x: [24, 13], y: 14, z: [23, 14], m: 0.05 };

// ================= 着色器 =================
const VS = /* glsl */`
attribute vec4 aM; attribute vec4 aC;
varying vec3 vP, vN, vCam; varying vec4 vC; varying vec2 vU; varying vec4 vM;
#ifdef SHELL
attribute vec2 aL; varying vec2 vL;
#endif
void main() {
  vP = position; vN = normal; vC = aC; vU = uv; vM = aM * vec4(255.0, 1.0, 1.0, 255.0);
  vCam = transpose(mat3(modelMatrix)) * (cameraPosition - modelMatrix[3].xyz);   // 镜头搬到屋子自己的座标
#ifdef SHELL
  vL = aL;
#endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const COMMON = /* glsl */`
#define PI 3.14159265
uniform highp sampler3D tVA, tVB; uniform vec3 uSunL, uSunC, uWin, uWinG, uLampC, uFireC; uniform float uFl, uT, uLit, uEm;
varying vec3 vP, vN, vCam; varying vec4 vC; varying vec2 vU; varying vec4 vM;
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + 1.0), f.x), f.y); }
float fb(vec2 p) { return ns(p) * 0.5 + ns(p * 2.03 + 7.1) * 0.27 + ns(p * 4.1 + 3.7) * 0.15 + ns(p * 8.3) * 0.08; }
float ign() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
void roomOf(vec3 p, out vec3 lo, out vec3 hi) {
  lo = vec3(p.x > ${f1(XK)} ? ${f1(XK + W2)} : ${f1(X0 + W2)}, 0.0, p.z > ${f1(ZB)} ? ${f1(ZB + W2)} : ${f1(Z0 + W2)});
  hi = vec3(p.x > ${f1(XK)} ? ${f1(X1 - W2)} : ${f1(XK - W2)}, ${f1(H)}, p.z > ${f1(ZB)} ? ${f1(Z1 - W2)} : ${f1(ZB - W2)});
}
// 这个位置、朝这个方向的面，收到多少光（四面八方弹来的）
vec3 volE(vec3 p, vec3 n) {
  vec3 lo, hi; roomOf(p, lo, hi); bvec2 r = bvec2(p.x > ${f1(XK)}, p.z > ${f1(ZB)});
  vec3 g = clamp((p - lo - ${f1(VOL.m)}) / (hi - lo - ${f1(2 * VOL.m)}), 0.0, 1.0), N = vec3(r.x ? ${f1(VOL.x[1] - 1)} : ${f1(VOL.x[0] - 1)}, ${f1(VOL.y - 1)}, r.y ? ${f1(VOL.z[1] - 1)} : ${f1(VOL.z[0] - 1)});
  vec3 q = (vec3(r.x ? ${f1(VOL.x[0])} : 0.0, 0.0, r.y ? ${f1(VOL.z[0])} : 0.0) + 0.5 + g * N) / vec3(${f1(VOL.x[0] + VOL.x[1])}, ${f1(VOL.y)}, ${f1(VOL.z[0] + VOL.z[1])});
  vec4 a = texture(tVA, q); vec3 d = texture(tVB, q).xyz * 2.0 - 1.0; float l = min(length(d), 0.94), c = dot(d, n) / max(l, 1e-3);
  float qn = 0.5 * (1.0 + c), P = 1.0 + 2.0 * l, A = (1.0 - l) / (1.0 + l);
  return a.rgb * (1.0 + a.a * uFl) * (A + (1.0 - A) * (P + 1.0) * pow(max(qn, 0.0), P));
}
float inR(vec2 q, vec4 r, float w) { vec2 a = smoothstep(r.xy - w, r.xy + w, q) * (1.0 - smoothstep(r.zw - w, r.zw + w, q)); return a.x * a.y; }
// 从 p 往 R 看过去会看到什么（墙、地、窗户）；ro＝多粗糙（越粗糙窗户的边越糊）
vec3 envR(vec3 p, vec3 R, float ro) {
  vec3 lo, hi; roomOf(p, lo, hi); vec3 iv = 1.0 / (sign(R) * max(abs(R), vec3(1e-4))), t3 = max((lo - p) * iv, (hi - p) * iv); float t = max(0.0, min(t3.x, min(t3.y, t3.z)));
  vec3 h = p + R * t, n = t == t3.x ? vec3(-sign(R.x), 0.0, 0.0) : t == t3.y ? vec3(0.0, -sign(R.y), 0.0) : vec3(0.0, 0.0, -sign(R.z));
  vec3 al = n.y > 0.5 ? vec3(0.27, 0.15, 0.08) : vec3(0.78, 0.71, 0.57); if (n.y < 0.5 && h.y < 0.12) al = vec3(0.09, 0.04, 0.02); float w = 0.012 + ro * (0.25 + t * 0.55), m = 0.0, g = 0.0; if (p.x > ${f1(XK)} && p.z < ${f1(ZB)} && n.y < 0.5) al = mix(vec3(0.06, 0.09, 0.07), al, smoothstep(0.84 - w * 0.6, 0.9 + w * 0.6, h.y));
  vec3 c = al * volE(h + n * 0.1, n);
  if (n.z > 0.5 && p.z < ${f1(ZB)}) { if (p.x < ${f1(XK)}) { m = inR(h.xy, vec4(-2.33, 0.23, -0.67, 2.44), w); g = max(1.0 - smoothstep(0.03, 0.03 + w, abs(h.x + 1.5)), max(1.0 - smoothstep(0.018, 0.02 + w, abs(h.y - 0.918)), 1.0 - smoothstep(0.018, 0.02 + w, abs(h.y - 1.718)))); g *= 1.0 - smoothstep(0.02, 0.2, w); } else m = inR(h.xy, vec4(2.44, 1.02, 3.56, 2.18), w); }
  else if (n.x > 0.5 && p.x < ${f1(XK)} && p.z > ${f1(ZB)}) m = inR(h.zy, vec4(2.24, 0.92, 3.56, 2.28), w);
  else if (n.x < -0.5 && p.x > ${f1(XK)} && p.z > ${f1(ZB)}) m = inR(h.zy, vec4(2.6, 0.0, 3.6, 2.2), w);
  c = mix(c, mix(uWinG, uWin, smoothstep(0.9 - w, 1.7 + w, h.y)) , m * (1.0 - g * 0.85));
  return c;
}
`;

const FS = /* glsl */`
uniform sampler2D tLM, tSh, tWd, tWn, tFd, tFn; uniform mat4 uShM; uniform vec4 uLp[8];
#ifdef SHELL
varying vec2 vL;
#endif
${COMMON}
vec2 tN; float tR;
vec3 tx(sampler2D D, sampler2D N, vec2 p, float T, vec3 mean) { vec2 q = p / T; vec3 n = texture2D(N, q).rgb; tN = n.xy * 2.0 - 1.0; tR = n.z; return texture2D(D, q).rgb / mean; }
#define WOODT(p, T) tx(tWd, tWn, p, T, vec3(0.116, 0.025, 0.01))
#define FACET(p, T) tx(tFd, tFn, p, T, vec3(0.4426, 0.2507, 0.1259))
// 凹凸：s＝贴图座标、b＝往哪边歪
vec3 bump(vec3 N, vec2 s, vec2 b) { vec3 q0 = dFdx(vP), q1 = dFdy(vP), a = cross(q1, N), c = cross(N, q0); vec2 s0 = dFdx(s), s1 = dFdy(s); vec3 T = a * s0.x + c * s1.x, B = a * s0.y + c * s1.y; float d = max(dot(T, T), dot(B, B)); return d < 1e-20 ? N : normalize((T * b.x + B * b.y) * inversesqrt(d) + N); }
float shadowTap(vec2 q) { return texture2D(tSh, q).r; }
// 太阳照不照得到（影子越远越糊）；纱帘挡掉一半多
float sunVis(vec3 p, vec3 n) {
  vec4 s = uShM * vec4(p + n * 0.014 + uSunL * 0.006, 1.0); vec3 q = s.xyz * 0.5 + 0.5; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
  float a0 = ign() * 6.2831853, z = q.z - 0.0006, bz = 0.0, bn = 0.0;
  for (int i = 0; i < NB; i++) { float a = a0 + float(i) * 2.3999632, r = sqrt((float(i) + 0.5) / float(NB)) * 0.0075, d = shadowTap(q.xy + vec2(cos(a), sin(a)) * r); if (d < z) { bz += d; bn += 1.0; } }
  if (bn < 0.5) return 1.0; float w = clamp((z - bz / bn) * 0.02 * ${f1(1)} * SHK, 0.00035, 0.0075), v = 0.0;
  for (int i = 0; i < NP; i++) { float a = a0 + float(i) * 2.3999632, r = sqrt((float(i) + 0.5) / float(NP)) * w; v += step(z, shadowTap(q.xy + vec2(cos(a), sin(a)) * r)); }
  return v / float(NP);
}
float veil(vec3 p) { float t = (${f1(Z0 + 0.22)} - p.z) / min(uSunL.z, -0.02); vec2 q = p.xy + uSunL.xy * t; if (p.x > ${f1(XK)} || q.y > 2.5 || t < 0.0) return 1.0; float a = abs(q.x + 1.5), k = smoothstep(0.6, 0.63, a) * (1.0 - smoothstep(1.03, 1.06, a)); return 1.0 - k * (0.62 + 0.16 * sin(a * 84.0)); }
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }

void main() {
  vec3 N = normalize(vN), V = normalize(vCam - vP), al = vC.rgb * vC.rgb, em = vec3(0.0), n0 = N; float code = floor(vM.x + 0.5), ro = vM.y, aux = vM.z, sd = floor(vM.w + 0.5), ao = vC.a, metal = 0.0, F0 = 0.04, sheen = 0.0, trans = 0.0, occ = 1.0; vec2 uv = vU;
  float px = max(length(dFdx(vP)), length(dFdy(vP)));   // 一个像素有几米大（远了就不画太细的纹）
#ifdef RUG
  { float l = aux; vec2 g = (uv + 0.0035 * vec2(ns(uv * 19.0), ns(uv * 19.0 + 7.0))) * 430.0; vec2 c = floor(g), f = fract(g) - 0.5; float r1 = h21(c), r2 = h21(c + 17.3), fine = 1.0 - smoothstep(0.0009, 0.0035, px); vec2 off = (vec2(r1, r2) - 0.5) * 0.7 * l; float th = 1.0 - (0.35 + 0.65 * r1) * (0.85 + 0.3 * ns(uv * 9.0));
    float tuft = 1.0 - smoothstep(0.2, 0.5, length(f - off) + l * 0.12); if (l > 0.02 && mix(1.0 - l * 0.9, tuft, fine) < mix(0.12, 0.12 + 0.62 * l * l + th * 0.25, fine)) discard;
    // 花样：白边 + 一排小白三角 + 里面一圈暗线
    vec2 q = uv + (vec2(r1, r2) - 0.5) * 0.004, e = min(q, vec2(2.6, 2.0) - q); float d = min(e.x, e.y), s = e.x < e.y ? q.y : q.x, tri = 0.05 + 0.046 * (1.0 - abs(fract(s / 0.071) - 0.5) * 2.0);
    al = mix(al, vec3(0.72, 0.68, 0.58), 1.0 - smoothstep(-0.0015, 0.0015, d - tri)); al *= 1.0 - 0.35 * (smoothstep(0.128, 0.131, d) - smoothstep(0.139, 0.142, d)); al *= (0.7 + 0.36 * l) * (1.0 + (r2 - 0.5) * mix(0.08, 0.26, fine)) * (0.84 + 0.3 * fb(uv * 7.0)); N = normalize(N + vec3((r1 - 0.5), 0.0, (r2 - 0.5)) * mix(0.15, 0.6, fine)); occ = 0.45 + 0.55 * l; sheen = 0.5; ro = 1.0; }
#else
  if (code < 0.5) {   // 灰泥墙：很淡的抹刀痕
    vec3 c = FACET(uv, 1.7); float m = fb(uv * 1.7), g = dot(c, vec3(0.3, 0.6, 0.1)); al *= mix(1.0, g, 0.03) * (0.965 + 0.07 * m); vec2 w = vec2(ns(uv * 6.0 + 0.7) - ns(uv * 6.0 + vec2(0.9, 0.7)), ns(uv * 6.0 + vec2(3.1, 0.2)) - ns(uv * 6.0 + vec2(3.1, 0.4))); N = bump(N, uv, tN * 0.09 + w * 0.05);
  } else if (code < 1.5) {   // 木头：顺着长边的木纹、每块深浅不同、棱边磨亮
    vec3 c = WOODT(uv + vec2(sd * 0.37, sd * 0.61), 0.95); c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.3); al *= mix(vec3(1.0), c, 0.52) * (0.86 + 0.26 * h11(sd)); float sc = fb(uv * vec2(3.0, 26.0) + sd); al *= 0.93 + 0.14 * sc; al = mix(al, al * 1.55 + 0.012, aux * smoothstep(0.35, 0.8, fb(uv * 21.0 + sd))); N = bump(N, uv, tN * 0.42); ro = clamp(ro * (0.78 + 0.5 * tR * 0.6 + 0.35 * sc), 0.16, 1.0);
  } else if (code < 2.5 || code > 18.5) {   // 布：一上一下的织纹；绒布粗一点
    bool vel = code > 18.5; float T = vel ? 900.0 : 1300.0, fk = 1.0 - smoothstep(0.1, 0.42, px * T * 0.32); vec2 w = uv * T, cw = floor(w / PI); float k = sin(w.x) * sin(w.y), r = h21(cw); al *= 1.0 + (0.13 * k + 0.16 * (r - 0.5)) * fk; al *= 0.93 + 0.14 * fb(uv * (vel ? 38.0 : 23.0));
    if (!vel && aux > 0.4 && aux < 0.6) { vec2 e = min(uv - vec2(sd * 0.137, 0.0), vec2(0.74, 0.622) - uv + vec2(sd * 0.137, 0.0)); float d = min(e.x, e.y), s = e.x < e.y ? uv.y : uv.x - sd * 0.137, tr = 0.016 + 0.018 * (1.0 - abs(fract(s / 0.0286) - 0.5) * 2.0); al = mix(al, vec3(0.74, 0.7, 0.6), 1.0 - smoothstep(-0.0006, 0.0006, d - tr)); }
    vec2 fbr = vec2(cos(w.x) * sin(w.y), sin(w.x) * cos(w.y)) * 0.3 * fk, big = vec2(ns(uv * 31.0) - 0.5, ns(uv * 31.0 + 9.0) - 0.5) * (vel ? 0.16 : 0.11); N = bump(N, uv, fbr + big); sheen = vel ? 0.4 : 0.22; ro = 0.95;
  } else if (code < 3.5) {   // 石头：细颗粒 + 几条灰脉
    vec2 q = uv + sd * 0.31; vec3 c = FACET(q, 1.1); float v = abs(fb(q * 2.1 + fb(q * 3.3) * 1.6) - 0.5), v2 = abs(fb(q * 5.3 + 4.0) - 0.48), lum = dot(al, vec3(0.33)); al *= mix(1.0, dot(c, vec3(0.3, 0.6, 0.1)), 0.1) * (0.95 + 0.1 * fb(q * 9.0)); float vn = (1.0 - smoothstep(0.0, 0.05, v)) * 0.24 + (1.0 - smoothstep(0.0, 0.025, v2)) * 0.1; al = lum > 0.2 ? mix(al, al * vec3(0.62, 0.6, 0.58), vn) : al + vn * 0.05; N = bump(N, uv, tN * (lum > 0.2 ? 0.14 : 0.05)); ro *= 0.8 + 0.4 * fb(q * 14.0);
  } else if (code < 4.5) {   // 铸铁：细砂粒、边上磨出金属光
    vec3 c = FACET(uv * 1.0 + sd, 0.34); al *= 0.8 + 0.3 * fb(uv * 40.0); N = bump(N, uv, tN * 0.34 + (vec2(ns(uv * 700.0), ns(uv * 700.0 + 5.0)) - 0.5) * 0.22 * (1.0 - smoothstep(0.0005, 0.002, px))); F0 = 0.13; ro = clamp(ro * (0.75 + 0.5 * fb(uv * 23.0)), 0.25, 1.0); al = mix(al, vec3(0.13, 0.12, 0.11), aux * 0.55); F0 = mix(F0, 0.4, aux * 0.5);
  } else if (code < 5.5) {   // 铜、锡：手印和擦痕，凹处暗
    float s = fb(uv * vec2(17.0, 60.0) + sd), t = fb(uv * 31.0 + sd * 3.0); metal = 1.0; al *= mix(vec3(0.5, 0.42, 0.34), vec3(1.0), smoothstep(0.2, 0.75, ao + 0.25 * t)); ro = clamp(ro * (0.65 + 0.8 * s * t * 2.0), 0.09, 0.8); N = bump(N, uv, (vec2(ns(uv * vec2(60.0, 9.0) + sd), ns(uv * vec2(9.0, 60.0) + sd)) - 0.5) * 0.09);
  } else if (code < 6.5) {   // 瓷：釉很薄、边上露一点胎
    al *= 0.95 + 0.08 * fb(uv * 17.0 + sd); N = bump(N, uv, (vec2(ns(uv * 24.0 + sd), ns(uv * 24.0 + 7.0)) - 0.5) * 0.035); F0 = 0.055; ro *= 0.8 + 0.5 * ns(uv * 50.0);
  } else if (code < 7.5) {   // 釉面砖：每块微微歪、颜色差一点点，缝凹下去；中间一排绿菱形
    vec2 q = vec2(uv.x, uv.y - 0.9) / 0.1125, c = floor(q), f = fract(q) - 0.5; float r1 = h21(c + 3.0), r2 = h21(c + 41.0), aa = px / 0.1125 * 0.8 + 0.001; vec2 a = abs(f); float e = max(a.x, a.y), gr = smoothstep(0.482 - aa, 0.482 + aa, e), rd = smoothstep(0.42, 0.485, e);
    al *= 0.88 + 0.14 * r1; al *= mix(vec3(1.0), vec3(1.0, 0.975, 0.93), r2); float dm = a.x + a.y; if (c.y > 3.5 && c.y < 4.5) { al = mix(al, vec3(0.022, 0.16, 0.055) * (0.75 + 0.6 * r2 + 0.25 * ns(uv * 90.0)), 1.0 - smoothstep(0.375 - aa, 0.375 + aa, dm)); }
    vec2 tl = (vec2(r1, r2) - 0.5) * 0.035 + (vec2(ns(uv * 28.0), ns(uv * 28.0 + 5.0)) - 0.5) * 0.045; vec2 bv = (a.x > a.y ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y))) * rd * 0.5 * (1.0 - gr); N = bump(N, uv, tl + bv); al = mix(al, vec3(0.42, 0.38, 0.32) * (0.85 + 0.2 * ns(uv * 40.0)), gr); ro = mix(0.07 + 0.05 * r2, 0.95, gr); F0 = mix(0.055, 0.03, gr); occ = 1.0 - 0.35 * gr;
  } else if (code < 8.5) {   // 木地板：一条条长短不一的板，每块深浅不同，边上有小倒角
    float w = 0.142, i = floor(uv.x / w), fx = uv.x / w - i, L = 1.5, z = uv.y + h11(i * 7.3) * L * 3.0, j = floor(z / L), fz = z / L - j, id = h21(vec2(i, j) + 5.0), id2 = h21(vec2(i, j) + 77.0); float ex = min(fx, 1.0 - fx) * w, ez = min(fz, 1.0 - fz) * L, e = min(ex, ez), aa = px * 0.8;
    vec3 c = WOODT(vec2(uv.y + id * 9.0, uv.x + id2 * 5.0), 1.0); c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.28); al *= mix(vec3(1.0), c, 0.55) * (0.76 + 0.42 * id) * mix(vec3(1.06, 0.98, 0.9), vec3(0.95, 1.0, 1.05), id2); float wr = fb(uv * vec2(9.0, 2.0)); al *= 0.9 + 0.2 * wr;
    vec2 bv = ex < ez ? vec2(fx < 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, fz < 0.5 ? -1.0 : 1.0); float bk = (1.0 - smoothstep(0.0008, 0.0042, e)); vec2 tw = tN.yx; N = bump(N, uv, tw * 0.2 + bv * bk * 0.55 + (vec2(id, id2) - 0.5) * 0.014); float gp = 1.0 - smoothstep(0.0007 - aa * 0.4, 0.0011 + aa, e); al *= 1.0 - 0.68 * gp; ro = clamp(0.24 + 0.28 * wr + 0.1 * tR + 0.5 * gp, 0.1, 1.0); occ = 1.0 - 0.6 * gp;
  } else if (code < 9.5) {   // 陶土地砖：每块深浅不同、边上圆圆的倒角、砖缝
    float s = 0.235; vec2 q = uv / s; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 c = floor(q), f = fract(q) - 0.5, a = abs(f); float r1 = h21(c + 2.0), r2 = h21(c + 31.0), wob = 0.006 * (ns(uv * 30.0) - 0.5), aa = px / s * 0.8, e = max(a.x, a.y) + wob, gr = smoothstep(0.482 - aa, 0.486 + aa, e), rd = smoothstep(0.4, 0.485, e);
    vec3 t = FACET(uv + r1 * 3.0, 0.8); al *= (0.68 + 0.52 * r1) * mix(vec3(1.05, 0.95, 0.86), vec3(0.96, 1.0, 1.02), r2) * mix(1.0, dot(t, vec3(0.3, 0.6, 0.1)), 0.3) * (0.86 + 0.28 * fb(uv * 13.0 + r2 * 9.0)); vec2 bv = (a.x > a.y ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y))) * rd * rd * 0.6 * (1.0 - gr); N = bump(N, uv, tN * 0.12 + bv + (vec2(r1, r2) - 0.5) * 0.03); al = mix(al, vec3(0.3, 0.25, 0.19) * (0.8 + 0.3 * ns(uv * 60.0)), gr); ro = mix(0.26 + 0.24 * fb(uv * 6.0), 0.95, gr); occ = 1.0 - 0.35 * gr;
  } else if (code < 10.5) {   // 红砖
    vec3 c = FACET(uv + sd * 0.7, 0.42); al *= mix(1.0, dot(c, vec3(0.3, 0.6, 0.1)), 0.55) * mix(vec3(1.0), vec3(0.8, 0.82, 0.9), step(0.72, h11(sd + 3.0))) * (0.8 + 0.4 * fb(uv * 28.0)); al = mix(al, vec3(0.5, 0.43, 0.34), 0.35 * smoothstep(0.62, 0.8, fb(uv * 11.0 + sd))); N = bump(N, uv, tN * 0.4);
  } else if (code < 12.5) {   // 灯罩：一褶一褶的布，里面有灯就透出光；aux 0＝灯泡
    if (aux < 0.5) { em = uLampC * uLit * 5.0; al *= 0.9; ro = 0.3; } else { float p = sin(uv.x * 6.2831853), y = uv.y; al *= 0.94 + 0.06 * p; N = bump(N, uv, vec2(p * 0.18, 0.0)); em = uLampC * uLit * mix(1.15, 0.42, smoothstep(0.05, 0.95, y)) * (0.93 + 0.09 * p) * (0.92 + 0.12 * h21(floor(uv * vec2(1.0, 90.0)))); trans = 0.5; }
  } else if (code < 13.5) {   // 木炭、余火：裂缝里红红的
    vec2 q = uv * 26.0 + sd; float c = abs(fb(q + fb(q * 1.7) * 0.8) - 0.5), k = 1.0 - smoothstep(0.0, 0.1, c), b = fb(q * 0.6 + uT * 0.05), pul = 0.75 + 0.25 * sin(uT * 1.3 + b * 9.0); al *= 0.5 + 0.8 * fb(q * 2.0); al = mix(al, vec3(0.17, 0.16, 0.15), 0.6 * smoothstep(0.55, 0.75, fb(q * 1.3 + 4.0)) * max(0.0, N.y)); em = mix(vec3(1.0, 0.14, 0.015), vec3(1.0, 0.45, 0.1), k * b) * (k * 1.6 + 0.35 * smoothstep(0.45, 0.7, b)) * aux * aux * uEm * pul; N = bump(N, uv, (vec2(ns(q * 2.0), ns(q * 2.0 + 5.0)) - 0.5) * 0.7);
  } else if (code < 14.5) {   // 叶子：叶脉、背光透过来
    if (dot(N, V) < 0.0) N = -N; float m = abs(uv.x - 0.5), v = abs(fract(uv.y * 9.0 - m * 5.0) - 0.5); al *= (0.8 + 0.3 * h11(sd + floor(uv.y))) * (1.0 + 0.55 * (1.0 - smoothstep(0.02, 0.07, m))) * (0.92 + 0.12 * v) * (0.85 + 0.3 * ns(uv * vec2(3.0, 14.0))); trans = 0.6; sheen = 0.0;
  } else if (code < 15.5) {   // 画：湖、远山、几棵树（水彩），四周留白
    vec2 q = uv; vec2 b = min(q, 1.0 - q); float fr = smoothstep(0.1, 0.103, min(b.x * 0.75, b.y)); q = (q - 0.1) / 0.8; float s2 = aux * 40.0; vec3 sky = mix(vec3(0.85, 0.66, 0.45), vec3(0.25, 0.44, 0.66), smoothstep(0.42, 1.0, q.y + 0.1 * fb(q * 4.0 + s2))); sky = mix(sky, vec3(0.9, 0.86, 0.78), 0.5 * smoothstep(0.5, 0.75, fb(q * vec2(3.0, 7.0) + s2)));
    float hz = 0.42, m1 = hz + 0.2 * fb(vec2(q.x * 2.6 + s2, 1.0)), m2 = hz + 0.1 * fb(vec2(q.x * 5.0 + s2, 4.0)) - 0.02; vec3 c = sky; c = mix(c, vec3(0.3, 0.4, 0.5), smoothstep(m1 + 0.01, m1, q.y)); c = mix(c, vec3(0.13, 0.24, 0.17), smoothstep(m2 + 0.008, m2, q.y)); vec3 wt = mix(vec3(0.12, 0.25, 0.36), vec3(0.62, 0.55, 0.45), 0.6 * smoothstep(0.45, 0.7, fb(q * vec2(3.0, 26.0) + s2))); c = mix(c, wt, smoothstep(hz + 0.004, hz - 0.004, q.y)); float tr = smoothstep(0.02, 0.0, length((q - vec2(0.18 + 0.6 * h11(s2), 0.36)) * vec2(1.3, 0.5)) - 0.1 * fb(q * 13.0 + s2) - 0.05); c = mix(c, vec3(0.06, 0.13, 0.06) * (0.6 + 1.2 * fb(q * 30.0)), tr); c *= 0.8 + 0.4 * fb(q * 22.0);
    al = mix(vec3(0.72, 0.68, 0.6), c, fr); N = bump(N, uv, (vec2(ns(q * 60.0), ns(q * 60.0 + 3.0)) - 0.5) * 0.1); ro = 0.25; F0 = 0.045;
  } else if (code < 16.5) { metal = 1.0; ro = 0.02 + 0.05 * smoothstep(0.55, 0.9, fb(uv * 9.0)); }   // 镜子
  else if (code < 17.5) {   // 上漆的木头：刷痕、棱边磨出底下的木色
    float s = fb(uv * vec2(5.0, 95.0) + sd), t = fb(uv * 17.0 + sd); al *= (0.86 + 0.24 * s) * (0.94 + 0.1 * h11(sd)); float wr = aux * smoothstep(0.42, 0.72, t); al = mix(al, max(al, vec3(0.2, 0.12, 0.065)) * 1.05, wr * 0.75); N = bump(N, uv, vec2(0.0, (ns(uv * vec2(9.0, 330.0) + sd) - 0.5) * 0.12)); ro = clamp(ro * (0.75 + 0.55 * t) + wr * 0.3, 0.14, 1.0);
  } else {   // 熏黑的炉膛（aux 1＝砌砖）、灰、盆土
    float s = fb(uv * 21.0 + sd); if (aux > 0.5) { vec2 q = uv / vec2(0.2, 0.07); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 a = abs(fract(q) - 0.5); float g = max(smoothstep(0.46, 0.49, a.x), smoothstep(0.4, 0.47, a.y)); al *= mix(0.8 + 0.4 * h21(floor(q)), 0.4, g); } al *= 0.55 + 0.9 * s; N = bump(N, uv, (vec2(ns(uv * 90.0), ns(uv * 90.0 + 4.0)) - 0.5) * 0.7); F0 = 0.02;
  }
#endif
  if (dot(N, V) < 0.02) N = normalize(N + V * (0.03 - dot(N, V)));
  float nv = max(dot(N, V), 0.02);
  // ---- 四面八方弹来的光 ----
#ifdef SHELL
  vec4 lm = texture2D(tLM, vL); vec3 E = lm.rgb * (1.0 + lm.a * uFl); { vec3 e0 = volE(vP + n0 * 0.1, n0), e1 = volE(vP + n0 * 0.1, N); E *= clamp(e1 / max(e0, vec3(1e-4)), 0.6, 1.5); } E *= occ; ao = clamp(dot(lm.rgb, vec3(0.33)) / max(1e-4, dot(volE(vP + n0 * 0.12, n0), vec3(0.33))), 0.25, 1.0);
#else
  vec3 mb = max(vec3(ao), ((ao * (2.0404 * al - 0.3324) + (-4.7951 * al + 0.6417)) * ao + (2.7552 * al + 0.6903)) * ao);   // 凹处：光在里面多弹几次，浅色的东西凹处不会死黑
  vec3 E = volE(vP + n0 * 0.03, N) * mb * occ;
  if (trans > 0.0) E += volE(vP - N * 0.05, -N) * trans * ao * (code > 13.5 ? vec3(1.1, 1.25, 0.35) : vec3(1.0, 0.85, 0.6));
#endif
  // ---- 太阳（夜里是月亮）直接照进来 ----
  float nl = dot(N, uSunL), gl = dot(n0, uSunL), sv = 0.0; vec3 sunC = uSunC;
  if (gl > 0.0 || trans > 0.0) { sv = sunVis(vP, gl > 0.0 ? n0 : -n0) * veil(vP) * smoothstep(0.0, 0.1, abs(gl)); }
  vec3 dif = al * (1.0 - metal) * (E + sunC * sv * (max(nl, 0.0) + trans * max(-nl, 0.0) * 0.7));
  // ---- 反光 ----
  vec3 f0 = mix(vec3(F0), al, metal), R = reflect(-V, N), sp = vec3(0.0); float so = clamp(pow(nv + ao, exp2(-16.0 * ro * 0.6 - 1.0)) - 1.0 + ao, 0.0, 1.0);
  vec4 kr = ro * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a4 = min(kr.x * kr.x, exp2(-9.28 * nv)) * kr.x + kr.y; vec2 ab = vec2(-1.04, 1.04) * a4 + kr.zw;
  vec3 env = ro < 0.72 ? envR(vP + n0 * 0.01, R, ro) : volE(vP + n0 * 0.05, R) * 0.55;
  sp += env * (f0 * ab.x + ab.y) * so * mix(1.0, 0.55, step(13.5, code) * step(code, 14.5));
  { float a = max(ro * ro, 0.02); if (sv > 0.0 && nl > 0.0) { vec3 h = normalize(uSunL + V); float nh = max(dot(N, h), 0.0), vh = max(dot(V, h), 0.0); sp += sunC * sv * nl * min(ggx(nh, a), 60.0) * (f0 + (1.0 - f0) * pow(1.0 - vh, 5.0)) * 0.25 * PI / max(0.12, mix(nl, 1.0, a) * mix(nv, 1.0, a)) * 0.6; }
    for (int i = 0; i < 8; i++) { vec4 q = uLp[i]; if (q.w <= 0.0) continue; if ((q.x > ${f1(XK)}) != (vP.x > ${f1(XK)}) || (q.z > ${f1(ZB)}) != (vP.z > ${f1(ZB)})) continue; vec3 L = q.xyz - vP; float d2 = dot(L, L); L *= inversesqrt(d2); float l = dot(N, L); if (l <= 0.0) continue; vec3 h = normalize(L + V); float vh = max(dot(V, h), 0.0), a2 = min(1.0, a + 0.05 / sqrt(d2 + 0.02)); sp += (i > 5 ? uFireC * (1.0 + uFl * 0.8) : uLampC) * q.w * l / (d2 + 0.15) * min(ggx(max(dot(N, h), 0.0), a2), 40.0) * (f0 + (1.0 - f0) * pow(1.0 - vh, 5.0)) * so * 0.35 / max(0.2, mix(nv, 1.0, a)); } }
  if (metal > 0.5) sp += f0 * E * 0.28;   // 金属不会全黑：旁边的光总会漫进来一点
  if (sheen > 0.0) dif += (E + sunC * sv * 0.5) * mix(vec3(0.5), al, 0.6) * sheen * pow(1.0 - nv, 3.0);   // 布边上一圈毛毛的亮
  vec3 col = dif + sp + em;
#ifdef SHAFT
  if (uSunL.z < 0.0 && uSunC.r > 0.1) {   // 空气里看得到的光柱：从镜头走到这一点，路上几处照得到太阳
    vec3 d = vP - vCam; float L = length(d), acc = 0.0, j = ign(); vec3 lo, hi; for (int i = 0; i < 18; i++) { vec3 p = vCam + d * ((float(i) + j) / 18.0); if (p.z > ${f1(ZB)} || p.z < ${f1(Z0 + 0.1)} || p.y < 0.0 || p.y > 3.3) continue; vec4 s = uShM * vec4(p, 1.0); vec3 q = s.xyz * 0.5 + 0.5; acc += step(q.z, shadowTap(q.xy)) * veil(p); }
    float mu = dot(d / L, uSunL), ph = 0.35 + 0.65 * pow(max(mu, 0.0), 3.0); col += uSunC * acc / 18.0 * L * 0.015 * ph; }
#endif
  if (!(col.r + col.g + col.b >= 0.0)) col = vec3(0.0);   // 万一算出「不是数字」
  gl_FragColor = vec4(clamp(col, 0.0, 9.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// 纱帘：看得到后面，褶子侧着的地方厚、白；背后有光就整片发亮
const FS_SHEER = /* glsl */`
${COMMON}
void main() { vec3 V = normalize(vCam - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; float nv = dot(N, V); vec2 w = vU * 1500.0; float px = length(fwidth(vU)), k = 1.0 + 0.1 * sin(w.x) * sin(w.y) * (1.0 - smoothstep(0.0006, 0.002, px)), hem = step(vP.x > -4.3 ? vP.y : vP.y - 0.75, 0.13);
  float a = 1.0 - pow(1.0 - 0.3 * k * (1.0 + hem * 0.7), 1.0 / max(nv, 0.16)); vec3 out3 = vP.z > ${f1(ZB)} ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0); float th = 0.55 + 0.45 * abs(dot(N, out3));
  vec3 E = volE(vP + N * 0.05, N) * 0.8 + mix(uWinG, uWin, smoothstep(0.3, 1.8, vP.y)) * 0.3 * th + uSunC * 0.3 * max(0.0, -uSunL.z) * step(vP.z, ${f1(ZB)}) * th;
  gl_FragColor = vec4(vec3(0.93, 0.9, 0.84) * E * (0.94 + 0.08 * ns(vU * 40.0)), clamp(a, 0.0, 0.96));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// 玻璃：只有反光（越斜着看越像镜子）
const FS_GLASS = /* glsl */`
${COMMON}
void main() { vec3 V = normalize(vCam - vP), N = normalize(vN); if (dot(N, V) < 0.0) { gl_FragColor = vec4(0.0); return; } N = normalize(N + vec3(ns(vU * 2.3) - 0.5, ns(vU * 2.3 + 5.0) - 0.5, 0.0) * 0.012); float f = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 R = reflect(-V, N); gl_FragColor = vec4(envR(vP + N * 0.3, R, 0.02) * f * 1.4, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// 火焰：往上窜的火舌（黄昏、夜里）
const FS_FLAME = /* glsl */`
${COMMON}
void main() { vec2 q = vec2(vU.x * 2.0 - 1.0, vU.y); float s = vM.w * 0.37, t = uT * 1.35 + s; q.x += (ns(vec2(q.y * 2.6 - t * 1.6, s)) - 0.5) * 0.9 * q.y; float w = 0.86 * pow(max(0.0, 1.0 - q.y), 0.85) * (0.6 + 0.4 * smoothstep(0.0, 0.12, q.y)), n = fb(vec2(q.x * 1.9 + s, q.y * 2.4 - t * 2.1)); float d = (w - abs(q.x)) / 0.62 + (n - 0.5) * 1.1 - q.y * 0.35; float a = smoothstep(0.0, 0.42, d) * smoothstep(0.0, 0.07, q.y) * (0.8 + 0.2 * sin(t * 7.0));
  vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.62, 0.18), smoothstep(0.1, 0.75, d)); c = mix(c, vec3(1.0, 0.85, 0.5), smoothstep(0.6, 1.1, d) * 0.7); gl_FragColor = vec4(c * a * uEm * 1.9 * (1.0 + uFl * 0.6), 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// 叶片卡（flora.js 拍好的合图）
const FS_CARD = /* glsl */`
uniform sampler2D tFA, tFB;
${COMMON}
void main() { vec4 a = texture2D(tFA, vU), b = texture2D(tFB, vU); vec2 dx = dFdx(vU) * vec2(4096.0, 2048.0), dy = dFdy(vU) * vec2(4096.0, 2048.0); float ml = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-8)), al = min(1.0, a.a * (1.0 + ml * 0.3));
#ifdef A2C
  al = clamp((al - 0.4) / max(fwidth(al), 1e-4) + 0.5, 0.0, 1.0); if (al < 0.02) discard;
#else
  if (al < 0.4) discard; al = 1.0;
#endif
  vec3 V = normalize(vCam - vP), N = normalize(vN), c = a.rgb * a.rgb * vC.rgb * vC.rgb; vec3 e0 = dFdx(vP), e1 = dFdy(vP); vec2 s0 = dFdx(vU), s1 = dFdy(vU); float sg = s0.x * s1.y - s1.x * s0.y < 0.0 ? -1.0 : 1.0; vec3 G = normalize(cross(e0, e1)); if (dot(G, V) < 0.0) G = -G; vec3 T = (e0 * s1.y - e1 * s0.y) * sg, B = (e1 * s0.x - e0 * s1.x) * sg; vec2 nb = b.xy * 2.0 - 1.0; vec3 L = normalize(normalize(T + 1e-9) * nb.x + normalize(B + 1e-9) * nb.y + G * 0.6); N = normalize(mix(N, L, 0.55));
  vec3 E = volE(vP, N) + volE(vP, -N) * b.z * vec3(1.1, 1.2, 0.4) * 0.8; float f = 0.03 + 0.2 * pow(1.0 - max(dot(L, V), 0.0), 4.0); vec3 col = c * E * mix(1.0, b.a, 0.85) * 1.1 + envR(vP, reflect(-V, L), 0.45) * f * b.a; gl_FragColor = vec4(col, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ================= 每个时间的光 =================
// sun＝从哪边照进来（屋子自己的座标，指向太阳；比外面的太阳斜一点，光才拉得进屋里——电影的打光）；其他＝各层光各拿几成（home_light.js 的 day / dusk / lamp / fire）
const LOOKS = {
  day: { sun: [-0.34, 0.5, -0.8], sunC: [2.9, 2.45, 1.85], win: [1.5, 1.75, 2.1], winG: [0.85, 0.9, 0.85], mix: { day: [3.6, 3.85, 4.3], dusk: [0, 0, 0], lamp: 0, fire: 0.25 }, lit: 0.0, fire: 0.18 },
  dusk: { sun: [-0.26, 0.29, -0.92], sunC: [4.6, 2.35, 0.95], win: [2.1, 1.15, 0.62], winG: [0.75, 0.42, 0.3], mix: { day: [0, 0, 0], dusk: [2.1, 2.1, 2.35], lamp: 0.28, fire: 1.0 }, lit: 0.45, fire: 0.75 },
  night: { sun: [0.25, 0.5, -0.83], sunC: [0.055, 0.085, 0.16], win: [0.03, 0.045, 0.09], winG: [0.03, 0.028, 0.035], mix: { day: [0.1, 0.15, 0.27], dusk: [0, 0, 0], lamp: 0.85, fire: 1.9 }, lit: 1, fire: 1 },
};

export function buildAsunaHome(THREE, TK = null, { renderer = null, half = false, flora = null, scene = null } = {}) {
  const group = new THREE.Group(), inside = new THREE.Group(), balcony = new THREE.Group(); inside.visible = false; group.add(balcony, inside);
  const real = !!(renderer && renderer.isWebGLRenderer && !renderer.stub);
  // ---- 先放一个「什么都没算好」的小贴图，光的档案解开以后换掉 ----
  const tex3 = (data, w, h, d) => { const t = new THREE.Data3DTexture(data, w, h, d); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const HF = THREE.DataUtils.toHalfFloat, flat3 = (v) => tex3(new Uint16Array(v.map(HF)), 1, 1, 1), blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  const U = { tVA: { value: flat3([0.4, 0.38, 0.34, 0]) }, tVB: { value: flat3([0.5, 0.6, 0.5, 0]) }, tLM: { value: null }, tSh: { value: blank }, uShM: { value: new THREE.Matrix4() }, uSunL: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Vector3() }, uWin: { value: new THREE.Vector3() }, uWinG: { value: new THREE.Vector3() }, uLampC: { value: new THREE.Vector3(1, 0.62, 0.3) }, uFireC: { value: new THREE.Vector3(1, 0.36, 0.08) }, uFl: { value: 0 }, uT: { value: 0 }, uLit: { value: 0 }, uEm: { value: 0 },
    uLp: { value: [LAMP.floor, LAMP.s1, LAMP.s2, LAMP.bed, LAMP.h1, LAMP.h2, LAMP.fire, LAMP.stove].map((p) => new THREE.Vector4(p[0], p[1], p[2], 0)) }, tWd: { value: TK ? TK.T.wood_diff : blank }, tWn: { value: TK ? TK.T.wood_nr : blank }, tFd: { value: TK ? TK.T.face_diff : blank }, tFn: { value: TK ? TK.T.face_nr : blank }, tFA: { value: blank }, tFB: { value: blank } };
  { const t = new THREE.DataTexture(new Uint16Array([0.4, 0.38, 0.34, 0].map(HF)), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; U.tLM.value = t; }
  const D = { NB: half ? 5 : 9, NP: half ? 8 : 18, SHK: '16.0' }, mk = (fs, def = {}, o = {}) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: fs, defines: { ...D, ...def }, ...o });
  const hi = half ? {} : { SHAFT: 1 };
  const furn = mk(FS, hi), mats = { shell: mk(FS, { SHELL: 1, ...hi }), living: mk(FS, hi, { side: THREE.DoubleSide }) /* 盆栽的叶子两面都看得到 */, kitchen: furn, bed: furn, dress: furn, rug: mk(FS, { RUG: 1, ...hi }), sheer: mk(FS_SHEER, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), glass: mk(FS_GLASS, {}, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), flame: mk(FS_FLAME, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), card: mk(FS_CARD, half ? {} : { A2C: 1 }, { side: THREE.DoubleSide }) };
  if (!half) mats.card.alphaToCoverage = true;
  // 阳台照外面的太阳（原来的石头、铁）
  const M = (o, what) => { const m = new THREE.MeshStandardMaterial(o); if (TK && what) { m.onBeforeCompile = (sh) => TK.room(sh, what); m.customProgramCacheKey = () => 'asunaBalcony-' + what; } return m; };
  mats.bstone = M({ color: '#E6DFD0', roughness: 0.8 }, 'stone'); mats.biron = M({ color: '#2B2928', roughness: 0.5, metalness: 0.45 });
  // ---- 网格：先放空壳（着色器跟着整座城一起编译），真的形状走近了才做 ----
  const stub = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2)); g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(6), 2)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(12), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(12), 4, true)); return g; };
  const mesh = {}; const ORDER = { sheer: 3, glass: 2, flame: 4 };
  for (const n of Object.keys(mats)) { const m = new THREE.Mesh(stub(), mats[n]); m.name = 'asunaHome-' + n; m.castShadow = false; m.receiveShadow = n[0] === 'b' && n !== 'bed'; m.renderOrder = ORDER[n] || 0; mesh[n] = m; (n === 'bstone' || n === 'biron' ? balcony : inside).add(m); }
  const meshes = Object.values(mesh);

  // ---- 挡人的长方形要马上有（走路用）：把形状那支先走到底太慢，所以挡人的另外记一份 ----
  const colliders = COLLIDERS();
  let steps = homeSteps(), built = null, lightReady = false, LV = null, time = 'day', dirty = true, spent = 0;
  const aoFor = (n, nv) => (LV && LV.ao[n] && LV.ao[n].length === nv ? LV.ao[n] : null);
  const noLeaf = () => { const F = flora && flora(); return !(F && F.A && F.UVR); };   // 没有叶子合图（?nodress）就不画叶片卡，免得一片片白方块
  const pack = (n, b) => {   // 一批点 → three.js 的几何
    const g = new THREE.BufferGeometry(), nv = b.nv, N = new Int16Array(nv * 4), C = new Uint8Array(nv * 4), ao = aoFor(n, nv);
    for (let i = 0; i < nv; i++) { for (let a = 0; a < 3; a++) { N[i * 4 + a] = Math.round(b.N[i * 3 + a] * 32767); C[i * 4 + a] = b.C[i * 3 + a]; } C[i * 4 + 3] = ao ? ao[i] : 255; }
    if (n === 'card' && flora) { const F = flora(), uv = b.U; if (F && F.UVR) for (let i = 0; i < nv; i++) { const r = F.UVR[b.tile[i]]; uv[i * 2] = r[0] + (r[2] - r[0]) * uv[i * 2]; uv[i * 2 + 1] = r[1] + (r[3] - r[1]) * uv[i * 2 + 1]; } if (F && F.A) { U.tFA.value = F.A; U.tFB.value = F.B; } }
    g.setAttribute('position', new THREE.BufferAttribute(b.P.slice(0, nv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(b.U.slice(0, nv * 2), 2)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(b.M.slice(0, nv * 4), 4, true)); if (n === 'shell') g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(b.L), 2));
    g.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(b.I.subarray(0, b.ni)) : b.I.slice(0, b.ni), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); if (n === 'card' && noLeaf()) g.setDrawRange(0, 0); return g;
  };
  const queue = [];
  function work(ms) {   // 做几毫秒就停，下一帧接着做；ms＝Infinity 一口气做完
    const t0 = performance.now(); if (built === true) return true;
    while (performance.now() - t0 < ms) {
      if (steps) { const r = steps.next(); if (r.done) { for (const [n, b] of Object.entries(r.value.bins)) if (mesh[n]) queue.push([n, b]); steps = null; } }
      else if (queue.length) { const [n, b] = queue.shift(), old = mesh[n].geometry; mesh[n].geometry = pack(n, b); old.dispose(); dirty = true; }
      else { built = true; break; }
    }
    spent += performance.now() - t0; return built === true;
  }

  // ---- 影子图：从太阳那边看屋子拍一张（换时间、刚做好时各拍一次）----
  const SH = half ? 1024 : 2048; let shRT = null; const shScene = new THREE.Scene(), shCam = new THREE.OrthographicCamera(), shMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }); const CAST = ['shell', 'living', 'kitchen', 'bed', 'dress'];
  function shadow() {
    if (!real || built !== true) return;
    if (!shRT) { shRT = new THREE.WebGLRenderTarget(SH, SH, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); shRT.depthTexture = new THREE.DepthTexture(SH, SH, THREE.UnsignedIntType); shRT.depthTexture.minFilter = shRT.depthTexture.magFilter = THREE.NearestFilter; }
    const L = U.uSunL.value, c = new THREE.Vector3(0, 1.4, -0.4), up = new THREE.Vector3(0, 1, 0); shCam.position.copy(c).addScaledVector(L, 12); shCam.up.copy(up); shCam.lookAt(c); shCam.updateMatrixWorld();
    const inv = shCam.matrixWorldInverse, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], v = new THREE.Vector3(); for (let i = 0; i < 8; i++) { v.set(i & 1 ? 4.92 : -4.95, i & 2 ? H : -0.02, i & 4 ? 4.6 : -4.95).applyMatrix4(inv); b[0] = Math.min(b[0], v.x); b[1] = Math.min(b[1], v.y); b[2] = Math.min(b[2], v.z); b[3] = Math.max(b[3], v.x); b[4] = Math.max(b[4], v.y); b[5] = Math.max(b[5], v.z); }
    shCam.left = b[0]; shCam.right = b[3]; shCam.bottom = b[1]; shCam.top = b[4]; shCam.near = -b[5] - 0.2; shCam.far = -b[2] + 0.2; shCam.updateProjectionMatrix(); U.uShM.value.multiplyMatrices(shCam.projectionMatrix, shCam.matrixWorldInverse);
    shScene.clear(); for (const n of CAST) { const m = new THREE.Mesh(mesh[n].geometry, shMat); m.frustumCulled = false; shScene.add(m); }
    { const P = [], q = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d), zz = Z0 - 0.12, Y = 3.7, strip = (xs) => { for (const [x0, x1, y0, y1] of xs) q([x0, y0, zz], [x1, y0, zz], [x1, y1, zz], [x0, y1, zz]); }; strip([[-5.4, -2.45, -0.3, Y], [-2.45, -0.55, 2.6, Y], [-0.55, 2.35, -0.3, Y], [2.35, 3.65, -0.3, 0.95], [2.35, 3.65, 2.25, Y], [3.65, 5.4, -0.3, Y]]); for (const x of [-4.95, 4.95]) q([x, -0.3, -5.2], [x, -0.3, 4.8], [x, Y, 4.8], [x, Y, -5.2]); q([-5.4, H + 0.06, -5.0], [5.4, H + 0.06, -5.0], [5.4, H + 0.06, 5], [-5.4, H + 0.06, 5]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); const m = new THREE.Mesh(g, shMat); m.frustumCulled = false; shScene.add(m); }
    const rt = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate, nu = renderer.shadowMap.needsUpdate, ac = renderer.autoClear; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.autoClear = true;
    renderer.setRenderTarget(shRT); renderer.clear(); renderer.render(shScene, shCam); renderer.setRenderTarget(rt); renderer.shadowMap.autoUpdate = au; renderer.shadowMap.needsUpdate = nu; renderer.autoClear = ac; shScene.clear(); U.tSh.value = shRT.depthTexture; dirty = false;
  }
  // ---- 各层光照这个时间的比例加起来（只在换时间时算一次）----
  const LUT = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.6);   // 存的时候开了 2.6 次方根（暗处才细）
  function light() {
    const K = LOOKS[time]; U.uSunL.value.set(...K.sun).normalize(); U.uSunC.value.set(...K.sunC); U.uWin.value.set(...K.win); U.uWinG.value.set(...K.winG); U.uLit.value = K.lit; U.uEm.value = K.fire * 1.7; mesh.flame.userData.on = K.fire > 0.5;
    const L = U.uLp.value; for (let i = 0; i < 6; i++) L[i].w = K.lit * [0.9, 0.5, 0.5, 0.6, 0.45, 0.45][i]; L[6].w = K.fire * 0.9; L[7].w = K.fire * 0.35; dirty = true;
    if (!LV) return; const X = K.mix, hf = HF, clampU = (x) => (x > 60000 ? 60000 : x);
    const mixIn = (get, n, out, dir) => { const m = [X.day, X.dusk, [X.lamp, X.lamp, X.lamp], [X.fire, X.fire, X.fire]], names = ['day', 'dusk', 'lamp', 'fire']; const src = names.map((k) => get[k]), use = [0, 1, 2, 3].filter((i) => m[i][0] + m[i][1] + m[i][2] > 0 && src[i]); for (let i = 0; i < n; i++) { let r = 0, g = 0, b = 0, f = 0, dx = 0, dy = 0, dz = 0, w = 0; for (const j of use) { const s = src[j].c, k = src[j].k, R = LUT[s[i * 3]] * k * m[j][0], G = LUT[s[i * 3 + 1]] * k * m[j][1], B = LUT[s[i * 3 + 2]] * k * m[j][2], l = R * 0.3 + G * 0.6 + B * 0.1; r += R; g += G; b += B; if (j === 3) f = l; if (dir) { const q = src[j].d; dx += (q[i * 3] / 127.5 - 1) * l; dy += (q[i * 3 + 1] / 127.5 - 1) * l; dz += (q[i * 3 + 2] / 127.5 - 1) * l; w += l; } } const l = r * 0.3 + g * 0.6 + b * 0.1; out[i * 4] = hf(clampU(r)); out[i * 4 + 1] = hf(clampU(g)); out[i * 4 + 2] = hf(clampU(b)); out[i * 4 + 3] = hf(l > 1e-6 ? f / l : 0); if (dir) { w = w || 1; dir[i * 4] = hf(dx / w * 0.5 + 0.5); dir[i * 4 + 1] = hf(dy / w * 0.5 + 0.5); dir[i * 4 + 2] = hf(dz / w * 0.5 + 0.5); dir[i * 4 + 3] = 0; } } };
    const { w, h } = LV.lm, lo = new Uint16Array(w * h * 4); mixIn(LV.lm, w * h, lo, null); const t = new THREE.DataTexture(lo, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.tLM.value.dispose(); U.tLM.value = t;
    const v = LV.vol, n = v.x * v.y * v.z, a = new Uint16Array(n * 4), d = new Uint16Array(n * 4); mixIn(v, n, a, d); U.tVA.value.dispose(); U.tVB.value.dispose(); U.tVA.value = tex3(a, v.x, v.y, v.z); U.tVB.value = tex3(d, v.x, v.y, v.z);
  }
  if (LIGHT && LIGHT.load) LIGHT.load().then((v) => { LV = v; lightReady = true; light(); for (const n in v.ao) { const g = mesh[n].geometry, c = g.attributes.aC, a = aoFor(n, c.count); if (a) { for (let i = 0; i < a.length; i++) c.array[i * 4 + 3] = a[i]; c.needsUpdate = true; } } }).catch((e) => console.warn('室内的光没载到：' + e));
  light();

  // ---- 站在这个房间看不看得到那个房间（只从门洞看出去）----
  //   exits＝看得到的窗 / 大门：每个记四片「视线夹出来的面」，外面的东西整个落在夹缝外就不用画（在屋里转头时省下一大半的城）
  const OUTS = { L: [['z', -4.52, -2.4, -0.6, 0, 2.55]], K: [['z', -4.52, 2.4, 3.6, 0.95, 2.25]], B: [['x', -4.52, 2.2, 3.6, 0.85, 2.35]], D: [['x', 4.52, 2.6, 3.6, 0, 2.25]] }; let exits = [];
  const DOORS = { L: [['K', [XK, -1.6], [XK, -0.2]], ['B', [-0.9, ZB], [0.1, ZB]]], K: [['L', [XK, -1.6], [XK, -0.2]], ['D', [2.6, ZB], [3.5, ZB]]], B: [['L', [-0.9, ZB], [0.1, ZB]]], D: [['K', [2.6, ZB], [3.5, ZB]]] };
  const norm = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  function rooms(x, y, z, yaw, fov) {   // yaw＝往哪看（atan2(dx, dz)）、fov＝左右各看多宽
    const out = new Set(), here = (z < ZB ? (x < XK ? 'L' : 'K') : x < XK ? 'B' : 'D'), go = (r, lo, hi, from) => { out.add(r);
      for (const [ax, at, p0, p1, y0, y1] of OUTS[r]) { const P = (u) => (ax === 'z' ? [u, at] : [at, u]), [px, pz] = P(p0), [qx, qz] = P(p1), dist = Math.abs(ax === 'z' ? z - at : x - at); if (dist < 0.7) { exits.push(null); continue; } const a = norm(Math.atan2(px - x, pz - z) - yaw), b = a + norm(Math.atan2(qx - x, qz - z) - yaw - a), l = Math.max(lo, Math.min(a, b) - 0.02), h2 = Math.min(hi, Math.max(a, b) + 0.02); if (l >= h2) continue;
        const A = yaw + l, B = yaw + h2, e = ax === 'z' ? [1, 0] : [0, 1], pl = [[Math.cos(A), 0, -Math.sin(A)], [-Math.cos(B), 0, Math.sin(B)]]; for (const [h, s] of [[y1 + 0.03, 1], [y0 - 0.03, -1]]) { const v = [px - x, h - y, pz - z]; let n = [-e[1] * v[1], e[1] * v[0] - e[0] * v[2], e[0] * v[1]]; const q = Math.hypot(...n), c = [(px + qx) / 2 - x, h - s * 0.5 - y, (pz + qz) / 2 - z], sg = n[0] * c[0] + n[1] * c[1] + n[2] * c[2] < 0 ? -1 : 1; pl.push(n.map((t) => (t * sg) / q)); } exits.push(pl); }
      for (const [to, p, q] of DOORS[r]) { if (to === from) continue; if (Math.min(Math.hypot(p[0] - x, p[1] - z), Math.hypot(q[0] - x, q[1] - z)) < 0.6 || (r === here && Math.abs(p[0] === q[0] ? p[0] - x : p[1] - z) < 0.35 && (p[0] === q[0] ? z > p[1] - 0.3 && z < q[1] + 0.3 : x > p[0] - 0.3 && x < q[0] + 0.3))) { go(to, -Math.PI, Math.PI, r); continue; } const a = norm(Math.atan2(p[0] - x, p[1] - z) - yaw), b = a + norm(Math.atan2(q[0] - x, q[1] - z) - yaw - a), l = Math.max(lo, Math.min(a, b) - 0.03), h2 = Math.min(hi, Math.max(a, b) + 0.03); if (l < h2) go(to, l, h2, r); } }; exits = []; go(here, -fov, fov, null); return out;
  }
  const WHICH = { living: 'L', kitchen: 'K', bed: 'B', dress: 'D', rug: 'L', flame: 'L', card: 'L' }, cp = new THREE.Vector3(), cd = new THREE.Vector3();
  let seenAt = null, mainCam = null;
  // ---- 人在屋里时：外面那座城只画窗户、大门看得到的那几块（画之前先藏、画完马上还原；别的档案自己的开关都不动）----
  if (scene) {
    const hid = [], sp = new THREE.Sphere(), inv = new THREE.Matrix4(), v = new THREE.Vector3();
    const keep = (o) => {   // 这样东西要不要画
      const A = o.geometry && o.geometry.attributes; if (A && A.aSeed && A.aCol) return false;   // 花瓣不会飘进屋里
      v.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv); if (Math.abs(v.x) < 4.8 && Math.abs(v.z) < 4.8 && v.y > -0.6 && v.y < H) return true;   // 屋里的人
      if (o.isPoints && o.parent && o.parent.name === 'cine') return true;   // 阳光里的浮尘
      if (!exits.length) return false; if (exits.includes(null)) return true; if (!o.frustumCulled || !o.geometry) return true;
      let b; if (o.boundingSphere !== undefined) { if (o.boundingSphere === null) o.computeBoundingSphere(); b = o.boundingSphere; } else { if (o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere(); b = o.geometry.boundingSphere; } if (!b) return true;
      sp.copy(b).applyMatrix4(o.matrixWorld).applyMatrix4(inv); const c = sp.center; return exits.some((pl) => pl.every((n) => n[0] * (c.x - cp.x) + n[1] * (c.y - cp.y) + n[2] * (c.z - cp.z) > -sp.radius));
    };
    const before = scene.onBeforeRender, after = scene.onAfterRender;
    scene.onBeforeRender = function (r, sc, cam, ...q) { before.call(this, r, sc, cam, ...q); if (!inside.visible || cam !== mainCam || !group.visible || r.shadowMap.needsUpdate) return; inv.copy(group.matrixWorld).invert(); for (const c of scene.children) if (c !== group) c.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.layers.mask && !keep(o)) { hid.push(o, o.layers.mask); o.layers.mask = 0; } }); };
    scene.onAfterRender = function (...q) { for (let i = 0; i < hid.length; i += 2) hid[i].layers.mask = hid[i + 1]; hid.length = 0; after.apply(this, q); };
  }
  return {
    group, meshes, colliders, H, roomU: { uRoom: { value: 0 } }, U, mesh, inside,
    bounds: [X0, Z0, X1, Z1],
    spawn: { x: 0.88, z: 0.68, dir: [-4.38, -3.68], pitch: -0.085 },   // 按「進入」站的地方：客厅靠里的角落，一眼看到壁炉、沙发、落地窗（以前站在大门里面，正对一面空墙）
    exit: { x: X1 - 0.3, z: 3.1, r: 0.55 },                       // 走到门口这一圈就出去
    door: { x: X1, z: 3.1 },                                       // 门在本地的位置（外面按这个找门口）
    setTime(name) { if (name === time) return; time = name; light(); },
    finish() { work(Infinity); },
    ready: () => built === true && (lightReady || !(LIGHT && LIGHT.load)),
    probe: () => ({ built: built === true, ms: Math.round(spent), light: lightReady, on: inside.visible, rooms: seenAt ? [...seenAt].join('') : '', tris: meshes.reduce((s, m) => s + (m.geometry.index ? m.geometry.index.count / 3 : 0), 0) }),
    // 每帧叫一次：镜头在屋里才画屋里；走近了先一点一点把形状做好。indoor＝人在屋里
    tick(camera, indoor) {
      cp.copy(camera.position); group.worldToLocal(cp); const d = Math.hypot(Math.max(0, Math.abs(cp.x) - 4.9), Math.max(0, Math.abs(cp.z) - 4.9)), inn = indoor || (d < 0.05 && cp.y > -0.2 && cp.y < H + 0.1);
      if (built !== true) { if (inn) work(Infinity); else if (d < 45) work(5); }
      inside.visible = inn && built === true; if (!inside.visible) return;
      if (dirty) shadow();
      const now = worldNow() * 0.001; U.uT.value = now % 1000; const f = Math.sin(now * 9.1) * 0.3 + Math.sin(now * 14.7 + 1.3) * 0.25 + Math.sin(now * 5.3 + 0.4) * 0.35; U.uFl.value = f * 0.2;
      camera.getWorldDirection(cd); cd.transformDirection(group.matrixWorld.clone().invert()); const hf = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), pitch = Math.min(1.4, Math.abs(Math.asin(Math.max(-1, Math.min(1, cd.y)))) + camera.fov * Math.PI / 360); mainCam = camera; seenAt = rooms(cp.x, cp.y, cp.z, Math.atan2(cd.x, cd.z), pitch > 1.2 ? Math.PI : Math.min(Math.PI, Math.atan(Math.tan(hf) / Math.max(0.2, Math.cos(pitch))) + 0.05));
      for (const n in WHICH) mesh[n].visible = seenAt.has(WHICH[n]) && (n !== 'flame' || !!mesh.flame.userData.on);
    },
  };
}

// 挡人的长方形（本地 x0, z0, x1, z1）：跟以前那版一模一样的数字（形状档 home_geo.js 也会算一次，home_bake.mjs 会对一对）
export function COLLIDERS() {
  return CB;
}
const CB = /*CB*/[[-4.6,-4.76,-2.4,-4.44],[-0.6,-4.76,2.4,-4.44],[2.4,-4.76,3.6,-4.44],[3.6,-4.76,4.6,-4.44],[-4.6,4.44,4.6,4.76],[-4.76,-4.6,-4.44,2.2],[-4.76,2.2,-4.44,3.6],[-4.76,3.6,-4.44,4.6],[4.44,-4.6,4.76,2.6],[4.44,3.6,4.76,4.6],[1.24,-4.6,1.56,-1.6],[1.24,-0.2,1.56,1.2],[-4.6,1.04,-0.9,1.36],[0.1,1.04,2.6,1.36],[3.5,1.04,4.6,1.36],[1.24,1.2,1.56,4.6],[-2,-3.15,-0.8,-2.25],[-2.51,-2.96,-1.99,-2.44],[-0.81,-2.96,-0.29,-2.44],[-4.6,-1.95,-4.05,-0.25],[-3.12,-2.35,-2.28,-1.55],[-3.12,-0.45,-2.28,0.35],[-4.6,-0.6,-4,1],[-3.82,0.53,-3.38,0.97],[0.4,-4.6,1.3,-4.05],[3.8,-4.1,4.6,-3.1],[1.5,-4.6,4.6,-4],[4,-3.05,4.6,1],[2.35,-2.8,3.25,-1.2],[-4.2,2.32,-2.1,3.88],[-4.6,1.83,-4.08,2.27],[0.68,1.88,1.32,3.92],[1.85,4.03,2.95,4.6],[4.05,1.8,4.6,2.8],[3.58,2.13,3.92,2.47],[3.65,3.6,4.6,3.72],[1.56,2.38,1.94,3.42]]/*CB*/;
