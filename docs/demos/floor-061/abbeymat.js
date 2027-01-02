// 第 61 层修道院的材质：一个材质画完全部料（石墙、碎石墙、石板瓦、铅皮、铜绿、镀金、彩窗、木门、草地、岩石…），所以整座修道院只要画一次
// 颜色照圣米歇尔山的照片调：灰褐花岗岩、一块块深浅不一；朝上的面长橘黄地衣；墙脚发黑长青苔；檐口下往下流的雨水痕；蓝灰石板瓦；铜绿尖塔
// 2026-12-23 墙面要更立体、远看不能只有一片黄，做了三件事：
//   ① 自己的影子图（abbey.js 的 sunShadow）：全局影子只盖镜头前面约 480 米，从主街看过来城堡身上没有影子；这张不管多远都有，跟全局的取较暗的（不会叠成双重黑）
//   ② 天光表（abbey.js 的 skyVolume）：一小格一小格算好「看得到多少天」，院子、扶壁之间、墙脚偏暗偏冷，塔和高处偏亮；只压环境光，太阳光只压一点点
//   ③ 颜色：灰米色花岗岩（黄色降下来）、每栋深浅冷暖不同（TINT）、高处洗得浅、墙脚深、石带亮、石板偏蓝灰
import * as THREE from 'three';
import { addNight } from './lamp.js';
import { TK_GLSL } from './texkit.js';
import { fadeGLSL, gateMouth } from './props.js';
import { NZ_U, NZ_GLSL } from './noise.js';
import { lite } from './lite.js';
import { CRAG_GLSL } from './crag.js';
import { GU, boardGLSL, leafGLSL, leafNormalGLSL, leafSunGLSL, leafEndGLSL } from './castlegreen.js';

const RUB_MEAN = 'vec3(0.2597, 0.2014, 0.1261)';   // castle_stone_diff 的平均颜色（线性）

const GLSL = `${NZ_GLSL}
float abSky = 1.0, abSunSh = 1.0; float abGl = 0.0, abMt = 0.0, abRo = 0.9, abLt = 0.0, abBk = 0.0, abEm = 0.0; vec2 abB = vec2(0.0); vec3 abRk = vec3(0.0); float abHz = 0.0; float abLA = 1.0; vec4 abLb = vec4(0.5, 0.5, 0.0, 1.0); vec3 abLn = vec3(0.0, 0.0, 1.0), abLs = vec3(0.0);
float abH(vec2 p) { return nzH(p); }
float abN(vec2 p) { return nzN(p); }
float abF(vec2 p) { return 0.55 * abN(p) + 0.3 * abN(p * 2.13 + 7.7) + 0.15 * abN(p * 4.31 + 3.1); }
${CRAG_GLSL}
float abBox(float x, float a, float b, float w) { return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }
vec3 abTex(sampler2D dM, sampler2D nM, vec2 p, vec2 dx, vec2 dy, float T, vec3 mean) {
  float px = max(length(dx), length(dy)), k = 1.0 - smoothstep(T * 0.1, T * 0.34, px); vec2 u = p / T; u.x += floor(u.y) * 0.377;
  vec3 a = textureGrad(dM, u, dx / T, dy / T).rgb, n = textureGrad(nM, u, dx / T, dy / T).rgb;
  tkN = (n.xy * 2.0 - 1.0) * k; tkR = n.z; return mix(vec3(1.0), a / mean, k);
}
// 这一点在修道院自己的座标（东、高、南）
vec3 abLoc(vec3 w) { vec2 d = w.xz - vec2(AB_CX, AB_CZ); return vec3(dot(d, vec2(AB_AZ, -AB_AX)), w.y, dot(d, vec2(AB_AX, AB_AZ))); }
void abShade(inout vec3 col) {
  float code = floor(vAM.x + 0.5), ao = clamp(vAM.y / 255.0, 0.0, 1.0), ti = clamp(vAM.z / 255.0, 0.0, 1.0), sd = floor(vAM.w + 0.5);
  vec2 q = vAU, dx = dFdx(q), dy = dFdy(q); float px = max(length(dx), length(dy)), pxF = px * uPxK;
  vec3 N = normalize(vAN); float up = N.y, h = vAV.x, t = vAV.y;
  float nr = 1.0 - smoothstep(0.08, 0.35, pxF), md = 1.0 - smoothstep(0.22, 0.95, pxF);
  tkN = vec2(0.0); tkR = 0.85;
  if (code < 1.5 || code == 8.0 || code == 9.0) {
    // ---------- 石头 ----------
    float n1 = abN(q * 1.15 + 3.0), n2 = abF(q * vec2(0.3, 0.42) + 9.0), n3 = abN(q * 0.07 + 21.0), n4 = abN(q * vec2(0.75, 1.5) + 31.0);
    vec3 warm = vec3(0.472, 0.415, 0.34), grey = vec3(0.428, 0.421, 0.402), brn = vec3(0.3, 0.248, 0.195);
    // 大块的变化：十几米一片的冷暖（不同年代砌的）、七八米一块修补过的、一大道一大道被雨水洗浅的
    float g1 = abN(q * vec2(0.055, 0.075) + 71.0), g2 = abN(q * vec2(0.13, 0.17) + 47.0), g3 = abN(vec2(q.x * 0.21, q.y * 0.03) + 83.0);
    vec3 c = mix(grey, warm, clamp(0.02 + ti * 0.55 + 0.45 * (n2 - 0.5) + 0.9 * (g1 - 0.5) + 0.3 * (n3 - 0.5), 0.0, 1.0));
    c *= 1.0 + 0.3 * (g1 - 0.5) + 0.26 * (smoothstep(0.35, 0.65, g2) - 0.5) + 0.2 * (g3 - 0.5);
    // 一块块石头深浅不一（一块约 0.75 × 0.37 米，跟贴图的石层同高）：有的发红褐、有的灰白
    float brow = floor(q.y / 0.3714), bh = abH(vec2(floor(q.x / 0.74 + 0.5 * abH(vec2(brow, 3.0)) + 0.5 * mod(brow, 2.0)), brow)), bh2 = fract(bh * 37.7);
    c = mix(c, brn, (0.75 * mix(0.2, step(0.8, bh), md) + 0.3 * smoothstep(0.6, 0.86, n4)) * (0.5 + 0.5 * n2)); c = mix(c, vec3(0.48, 0.465, 0.43), 0.55 * mix(0.16, step(0.84, bh2), md)); c *= 1.0 + (bh2 - 0.5) * 0.34 * md;
    c *= 0.84 + 0.34 * n2;
    vec3 s = vec3(1.0);
    if (code < 0.5) s = TEX_STONE; else if (code < 1.5) s = TEX_RUB; else if (code < 8.5) s = TEX_FACE; else s = TEX_FACE2;
    s = mix(vec3(dot(s, vec3(0.3, 0.6, 0.1))), s, 0.42);
    c *= mix(vec3(1.0), s, (code == 8.0 ? 0.7 : 0.92) * (1.0 - 0.6 * smoothstep(0.06, 0.3, px))); abBk = code == 8.0 ? 0.7 : 1.15; abB = tkN; abRo = clamp(tkR * 1.05, 0.6, 1.0);
    // 墙脚：发黑、青苔（北面更重）
    float nor = smoothstep(0.1, 0.8, N.NORTH), ft = 1.0 - smoothstep(1.5, 13.0 + 9.0 * nor, h + 7.0 * (n2 - 0.5));
    c *= 1.0 - (0.42 + 0.14 * nor) * ft * (0.5 + 0.5 * n1);
    c = mix(c, c * vec3(0.66, 0.78, 0.46), ft * smoothstep(0.35, 0.7, n4) * (0.45 + 0.45 * nor));
    c *= 1.0 - 0.12 * nor;
    // 雨水痕：窗台、檐口下面一条条往下流；高处最浓
    float sk = abN(vec2(q.x * 0.62, q.y * 0.035) + 5.0) * 0.62 + abN(vec2(q.x * 1.9, q.y * 0.07) + 2.0) * 0.38;
    c *= 1.0 - 0.38 * smoothstep(0.5, 0.78, sk) * (0.4 + 0.6 * exp(-max(t, 0.0) / 9.0)) * (1.0 - smoothstep(0.35, 0.6, abs(up)));
    c = mix(c, c * 1.3 + 0.025, smoothstep(0.66, 0.84, abN(vec2(q.x * 0.8, q.y * 0.05) + 60.0)) * 0.35 * (1.0 - smoothstep(0.35, 0.6, abs(up))));
    // 屋檐影子
    c *= 1.0 - (0.3 * exp(-max(t, 0.0) / 0.9) + 0.26 * exp(-max(t, 0.0) / 4.5)) * step(t, 40.0) * (1.0 - smoothstep(0.2, 0.5, up)) * (code < 1.5 ? 1.0 : 0.0);
    // 朝上的面：地衣（橘黄、灰白）、青苔
    float topy = max(smoothstep(0.12, 0.6, up), 0.55 * exp(-max(t, 0.0) / 2.2) * step(t, 40.0)); if (code == 8.0) topy = max(topy, 0.34 + 0.26 * smoothstep(160.0, 182.0, vAP.y));
    if (code == 9.0) topy *= 0.25;
    if (topy > 0.004) { float ln = abF(vAP.xz * 0.33 + vAP.y * vec2(0.21, 0.17)), lf = abN(vAP.xz * 2.3 + vAP.y * vec2(1.7, 1.1));
    c = mix(c, vec3(0.40, 0.285, 0.14) * (0.65 + 0.7 * lf), topy * smoothstep(0.54, 0.78, ln) * 0.42);
    c = mix(c, vec3(0.42, 0.42, 0.37), topy * smoothstep(0.56, 0.8, abF(vAP.zx * 0.6 + 11.0)) * 0.5);
    c = mix(c, vec3(0.085, 0.1, 0.035), topy * smoothstep(0.58, 0.8, abF(vAP.xz * 0.27 + 40.0)) * 0.5 * (0.5 + 0.5 * nor)); }
    if (code == 9.0) { c = mix(c, vec3(0.39, 0.35, 0.295), 0.35); }
    // 每栋自己的深浅冷暖（vAT.rgb）、青苔多少（vAT.a）；高处洗得浅、低处深；石带和压顶（雕花石）亮一点
    c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.78) * vec3(1.085, 1.045, 1.045);   // 太阳是暖的，石头本身要更灰一点，照出来才是灰米色不是土黄
    vec3 tn = vAT.rgb; float ms = vAT.a;
    if (ms > 1.5) { ms -= 2.0; float e = abLoc(vAP).x; tn *= e > 18.1 ? vec3(1.09, 1.06, 1.0) : e > -7.7 ? vec3(0.97, 0.985, 1.0) : e > -21.1 ? vec3(0.8, 0.795, 0.79) : vec3(0.93, 0.89, 0.83); }   // 南面住所其实是四栋接起来的（东头大块／中段／西段／平台），每栋石头深浅不一样
    c *= tn * mix(0.82, 1.1, smoothstep(86.0, 172.0, vAP.y)); if (code == 8.0) c *= 1.16; else if (code == 9.0) c *= 1.06;
    c = mix(c, c * vec3(0.72, 0.85, 0.58), ms * smoothstep(0.38, 0.7, 0.55 * g2 + 0.45 * n4 + 0.12 * (1.0 - smoothstep(2.0, 16.0, h))));
    col = c;
  } else if (code == 2.0) {
    // ---------- 石板瓦：一排排、每块深浅角度都差一点 ----------
    const float RH = 0.34, RW = 0.46; float row = floor(q.y / RH), uu = q.x / RW + 0.5 * mod(row, 2.0) + 0.23 * abH(vec2(row, 7.0)); vec2 id = vec2(floor(uu), row), f = vec2(fract(uu), fract(q.y / RH));
    float a = 1.0 - smoothstep(0.1, 0.3, px), r1 = abH(id), r2 = abH(id + 57.0), big = abF(q * 0.12 + vAP.xz * 0.02), sm = abF(q * vec2(0.5, 0.35) + 13.0);
    vec3 c = mix(vec3(0.074, 0.09, 0.126), vec3(0.15, 0.176, 0.225), big * 0.65 + 0.35 * sm);
    c *= mix(1.0, 0.72 + 0.56 * r1, a); c = mix(c, c * vec3(1.25, 1.1, 0.85), a * step(0.86, r2) * 0.8);
    float gapY = 1.0 - smoothstep(0.03, 0.12, f.y), gapX = 1.0 - smoothstep(0.015, 0.06, min(f.x, 1.0 - f.x)); c *= 1.0 - a * (0.55 * gapY + 0.35 * gapX * (1.0 - gapY));
    c = mix(c, vec3(0.17, 0.17, 0.13), smoothstep(0.64, 0.87, abF(q * vec2(0.8, 0.5) + 30.0)) * 0.34); c = mix(c, vec3(0.215, 0.235, 0.26), smoothstep(0.55, 0.85, abN(vec2(q.x * 0.9, q.y * 0.09) + 9.0) * 0.6 + 0.4 * abN(vec2(q.x * 3.1, q.y * 0.35) + 2.0)) * 0.5);
    abB = vec2((r1 - 0.5) * 0.2, -0.16 + (r2 - 0.5) * 0.16) * a; abBk = 1.0; abRo = 0.42 + 0.22 * r2 * a; col = c;
  } else if (code == 3.0) { float n = abF(vAP.xz * 0.5 + vAP.y * 0.4); col = mix(vec3(0.085, 0.102, 0.135), vec3(0.2, 0.225, 0.262), n); abRo = 0.55; abMt = 0.25; }
  else if (code == 13.0) {
    // ---------- 铜皮：铜绿、接缝、往下流的浅绿痕 ----------
    float n = abF(vAP.xz * 0.9 + vAP.y * vec2(0.35, 0.3)), s = abN(vec2(atan(vAP.z - AB_CZ, vAP.x - AB_CX) * 9.0, vAP.y * 0.16)), seam = 1.0 - smoothstep(0.02, 0.05 + px, abs(fract(vAP.y / 1.35) - 0.5) * 1.35);
    vec3 c = mix(vec3(0.07, 0.098, 0.1), vec3(0.2, 0.278, 0.262), n * 0.7 + 0.45 * s - 0.1); c = mix(c, vec3(0.36, 0.45, 0.42), smoothstep(0.62, 0.88, s) * 0.6); c *= 1.0 - 0.35 * seam * nr; col = c; abRo = 0.5; abMt = 0.3;
  } else if (code == 4.0 && sd > 249.5) { col = vec3(0.62, 0.47, 0.25); abRo = 0.3;   // 灯笼的玻璃
  } else if (code == 4.0) { float n = abF(vAP.xz * 3.0 + vAP.y * 2.0); col = mix(vec3(0.95, 0.6, 0.17), vec3(1.0, 0.76, 0.34), n); abRo = 0.24 + 0.16 * n; abMt = 0.92; abEm = 1.0; }
  else if (code == 5.0) {
    // ---------- 彩窗：菱形铅条，每小格玻璃角度差一点（反光一闪一闪） ----------
    vec2 g = vec2(q.x + q.y * 0.72, q.x - q.y * 0.72) * 3.1, id = floor(g), f = abs(fract(g) - 0.5); float a = 1.0 - smoothstep(0.04, 0.16, px), r = abH(id + sd), ld = (1.0 - smoothstep(0.035, 0.035 + px * 3.0, 0.5 - max(f.x, f.y))) * a;
    float bar = (1.0 - smoothstep(0.03, 0.03 + px, abs(fract(q.y / 0.95) - 0.5) * 0.95)) * a;
    vec3 c = mix(vec3(0.018, 0.026, 0.036), vec3(0.075, 0.105, 0.135), mix(0.4, r, a)); c = mix(c, vec3(0.045, 0.082, 0.078), step(0.7, ti) * 0.6);
    c = mix(c, vec3(0.03), max(ld, bar) * 0.85); col = c; abGl = 1.0 - max(ld, bar); abRo = mix(0.1, 0.5, max(ld, bar)); abB = vec2(r - 0.5, abH(id * 1.7 + sd) - 0.5) * 0.1 * a; abBk = 1.0;
    abLt = (1.0 - 0.55 * max(ld, bar)) * (0.32 + 0.9 * abH(vec2(sd, 3.0))) * mix(1.0, 0.8 + 0.4 * r, a);
  } else if (code == 14.0) {
    // ---------- 远看的窗：中间一根石条、四边石框 ----------
    float w = max(fwidth(q.x), fwidth(q.y)); vec2 u = q / AB_K; float m = 1.0 - smoothstep(0.03, 0.03 + w, abs(u.x - 0.5)), e = smoothstep(0.03, 0.03 + w, min(min(u.x, 1.0 - u.x), min(u.y, 1.0 - u.y)));
    col = mix(vec3(0.19, 0.168, 0.138) * vAT.rgb, vec3(0.028, 0.038, 0.05), e * (1.0 - 0.6 * m)); abGl = e * (1.0 - m); abRo = 0.3; abLt = e * (1.0 - m) * (0.32 + 0.9 * abH(vec2(sd, 3.0)));
  } else if (code == 6.0 && sd > 249.5) {
    // ---------- 运货木橇（abbeyparts.js 的 sledge）：250 麻袋、251 粗麻绳、252 新木料、253 木桶 ----------
    float na = 1.0 - smoothstep(0.003, 0.011, px); abRo = 0.92;   // na：近到看得见织纹、木纹（一个像素不到一公分）
    if (sd < 250.5) {
      float n = abF(q * 4.0 + ti * 31.0), g = 1.0 - smoothstep(0.012, 0.018, min(abs(q.y - 0.55), abs(q.y - 0.62))); vec2 w = q * 420.0;
      col = mix(vec3(0.3, 0.215, 0.115), vec3(0.47, 0.365, 0.215), 0.25 + 0.75 * ti) * (0.66 + 0.62 * n); col *= 1.0 + 0.2 * sin(w.x) * sin(w.y) * na;
      col = mix(col, vec3(0.06, 0.1, 0.19), 0.62 * g * step(0.35, ti)); abB = vec2(cos(w.x) * sin(w.y), sin(w.x) * cos(w.y)) * 0.22 * na; abBk = 1.0; abRo = 1.0;   // 两条蓝线：粮食袋子的记号
    } else if (sd < 251.5) {
      float f = fract(q.x / AB_K * 3.0 + q.y * 16.0), e = min(f, 1.0 - f) * 2.0; col = vec3(0.4, 0.3, 0.165) * (0.8 + 0.4 * abN(q * vec2(3.0, 6.0))) * mix(0.72, 0.42 + 0.62 * smoothstep(0.0, 0.55, e), 1.0 - smoothstep(0.006, 0.02, px));
    } else if (sd < 252.5) {
      float n = abN(vec2(q.x * 20.0, q.y * 1.1) + 3.0), k = abN(vec2(q.x * 85.0, q.y * 1.7)); col = mix(vec3(0.15, 0.092, 0.047), vec3(0.285, 0.19, 0.104), n) * (0.86 + 0.28 * abN(q * 1.3)); col *= 1.0 - 0.42 * smoothstep(0.58, 0.8, k) * na;
    } else {
      float f = abs(fract(q.x / 0.1) - 0.5), n = abN(vec2(q.x * 24.0, q.y * 1.4)); col = mix(vec3(0.13, 0.072, 0.034), vec3(0.24, 0.142, 0.072), n) * (0.82 + 0.36 * abH(vec2(floor(q.x / 0.1), 5.0))); col *= 1.0 - 0.6 * smoothstep(0.44, 0.49, f) * (1.0 - smoothstep(0.008, 0.03, px)); abRo = 0.7;
    }
  } else if (code == 6.0) { float pl = abs(fract(q.x / 0.32) - 0.5), n = abN(vec2(q.x * 16.0, q.y * 0.9)); vec3 c = ti > 0.7 ? vec3(0.075, 0.2, 0.27) : vec3(0.13, 0.066, 0.033); col = c * (0.72 + 0.5 * n) * (1.0 - 0.6 * smoothstep(0.44, 0.49, pl) * nr); abRo = 0.75; }
  else if (code == 7.0) { col = vec3(0.012); abRo = 1.0; }
  else if (code == 10.0) { float n = abF(q * 0.5), m = abN(q * 3.1); col = mix(vec3(0.075, 0.135, 0.022), vec3(0.17, 0.215, 0.05), n) * (0.7 + 0.6 * mix(0.5, m, nr)); col = mix(col, vec3(0.23, 0.18, 0.08), smoothstep(0.6, 0.85, abF(q * 0.21 + 9.0)) * 0.5); abRo = 1.0; }
  else if (code == 11.0) {
    // ---------- 透空石栏杆：把花纹中间挖掉 ----------
    vec2 u = q / AB_K, p = vec2(fract(u.x), u.y); float d;
    if (sd < 0.5) { float a = abs(length(p - vec2(0.0, 0.5)) - 0.5), b = abs(length(p - vec2(1.0, 0.5)) - 0.5); d = min(min(a, b), abs(length(p - vec2(0.5, 0.5)) - 0.17)); d = min(d, min(abs(p.x), 1.0 - p.x) + 0.01); }
    else if (sd < 1.5) { vec2 r = vec2(fract(u.x * 2.4) - 0.5, p.y); d = min(0.5 - abs(r.x), r.y > 0.55 ? abs(length(vec2(r.x, r.y - 0.55)) - 0.42) : 1.0) / 2.4; if (r.y > 0.62 && length(vec2(r.x, r.y - 0.55)) > 0.42) d = 0.0; }
    else { vec2 r = vec2(fract(u.x * 1.8) - 0.5, p.y); float hole = max(abs(r.x) - 0.3, r.y - 0.55); hole = r.y > 0.55 ? length(vec2(r.x, r.y - 0.55)) - 0.3 : hole; d = max(0.0, -hole) > 0.0 || hole < 0.0 ? 1.0 : 0.0; }
    float w = fwidth(d) + 1e-4; if (pxF < 0.4 && d > 0.07 + w * 0.5) discard; col = vec3(0.375, 0.34, 0.285) * vAT.rgb * (pxF < 0.4 ? 1.0 : 0.6) * (0.75 + 0.5 * abN(q * 1.7)); col = mix(col, vec3(0.38, 0.26, 0.11), smoothstep(0.55, 0.8, abN(q * 0.6 + 3.0)) * 0.4); if (ti > 0.95) col = mix(vec3(0.075, 0.115, 0.108), vec3(0.2, 0.285, 0.265), abN(q * 2.0)); abRo = 0.95;
  } else if (code == 12.0) {
    // ---------- 岩石坡：花岗岩 + 裂缝 + 灰白地衣，平的地方长草（ti＝长草的程度） ----------
    // 石头、草都在 crag.js（跟大山、岸边同一份，交界看不出来）
    vec3 rx = dFdx(vAP), ry = dFdy(vAP), bn, tb; float tp = 0.5 * (length(rx) + length(ry)), a2, gp, hb, nR = min(1.0, sd / 250.0), nf = max(smoothstep(AB_CZ - 6.0, AB_CZ - 30.0, vAP.z), nR), n9 = abN(vAP.xz * 0.21 + 11.0) * 0.5 + abN(vAP.xz * 0.9 + 31.0) * 0.5; abHz = nf;   // nf：北边、离城堡远的外缘（sd，abbeybase.js 的 w）＝大山的冷灰，南边＝偏黄褐的花岗岩
    vec3 c = cragRock(vAP, rx, ry, N, tp, 0.3 + 0.35 * ao, 1.0 - nf, bn, a2, gp) * (0.74 + 0.26 * ao); float sf = 1.0 - normalize(N + bn).y;
    c = mix(c, vec3(0.165, 0.128, 0.082) * (0.7 + 0.6 * n9), 0.8 * smoothstep(0.38, 0.7, ti) * (1.0 - nf) * (1.0 - smoothstep(0.2, 0.45, sf)));   // 长草的地方，草中间露出来的是土
    float g = smoothstep(0.46, 0.56, ti + 0.42 * gp + 0.6 * (n9 - 0.5)) * (1.0 - smoothstep(0.34, 0.6, sf)); vec3 gc = cragTurf(vAP.xz, tp, clamp(ti * 0.8 + 0.3 * gp, 0.0, 1.0), hb, tb);
    c = mix(c, vec3(0.1, 0.082, 0.056), 0.6 * smoothstep(0.02, 0.5, g)); abRk = mix(bn, bn * 0.22 + tb, g); abB = vec2(0.0); abRo = 0.92; col = mix(c * mix(0.55, 1.0, a2), gc, g);
  } else if (code > 14.5) {
    // ---------- 树叶、藤、草、树皮（castlegreen.js）----------${leafGLSL}
  }
  if (code < 14.5) col *= mix(0.22, 1.0, code < 1.5 || code == 8.0 ? ao * ao : ao);
  if (uFar > 0.5 && code < 1.5) col *= abs(vAM.y - 204.0) < 0.6 ? 0.67 : abs(vAM.y - 196.0) < 0.6 ? 0.57 : 1.0;   // 远看那份的盲拱是平的一片（abbeykit.js 的 opening，遮暗 0.8）：近看是凹进去、有影子的，这里压暗才接得上
}
// 自己的太阳影子：8 个点 × 显卡自带的 2×2 柔边；远看时取样圈跟一个像素一样大（不会闪）
float abSunShadow(vec3 P, vec3 N) {
  if (uShOn < 0.5) return 1.0;
  float px = max(length(dFdx(P)), length(dFdy(P)));
  vec3 s = (uShM * vec4(P + N * (0.28 + min(px, 1.2) * 0.4), 1.0)).xyz; if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
  float r = uShK * max(0.24, min(px * 0.75, 1.6)), o = 0.0, z = s.z - uShB;
  o += texture(uShT, vec3(s.xy + r * vec2(0.29, 0.12), z)); o += texture(uShT, vec3(s.xy + r * vec2(-0.12, 0.29), z)); o += texture(uShT, vec3(s.xy + r * vec2(-0.29, -0.12), z)); o += texture(uShT, vec3(s.xy + r * vec2(0.12, -0.29), z));
  o += texture(uShT, vec3(s.xy + r * vec2(0.6, 0.72), z)); o += texture(uShT, vec3(s.xy + r * vec2(-0.72, 0.6), z)); o += texture(uShT, vec3(s.xy + r * vec2(-0.6, -0.72), z)); o += texture(uShT, vec3(s.xy + r * vec2(0.72, -0.6), z));
  o *= 0.125; vec3 e = min(s, 1.0 - s); return mix(1.0, o, smoothstep(0.0, 0.02, min(e.x, e.y)));
}
// 看得到多少天（1＝没有东西挡）：表里每格存〔平均、往东、往上、往南〕，照这一面的朝向合起来
float abSkyVis(vec3 P, vec3 N) {
  vec3 l = abLoc(P + N * 1.7), n = vec3(dot(N.xz, vec2(AB_AZ, -AB_AX)), N.y, dot(N.xz, vec2(AB_AX, AB_AZ))), u = (l - uAoO) / uAoS;
  vec4 v = texture(uAoT, clamp(u, 0.0, 1.0).xzy); vec2 b = v.yw * 2.0 - 1.0; float up = clamp(n.y, 0.0, 1.0);
  float e = mix(v.x + 0.785 * dot(n.xz, b), v.z, up * up); vec2 m = min(u.xz, 1.0 - u.xz); return mix(1.0, clamp(e, 0.0, 1.0), smoothstep(0.0, 0.04, min(m.x, m.y)));
}
`;

// 风：叶子卡轻轻晃，草尖晃多一点（根不动）
const swayGLSL = `
if (aAM.x > 14.5) { float gp = uGT * 1.25 + mod(aAM.w, 128.0) * 0.37 + position.x * 0.21 + position.z * 0.17, ga = aAV.x == 0.0 && aAV.y == 0.0 ? (aAM.x < 15.5 ? 0.028 : 0.0) : aAM.x > 15.5 && aAM.y > 200.0 ? 0.05 : 0.0; transformed.xz += vec2(sin(gp) + 0.4 * sin(gp * 2.7 + 1.0), cos(gp * 0.8)) * ga; }
`;

// o：TK（texkit 的贴图）、K（放大几倍）、center＝尖塔中心（世界座标，铜皮接缝用）、uLitC（窗灯颜色）、north＝北边在世界座标的哪一轴（检查朝北用）
// shared：跟城墙（castle.js）同一组开关（窗灯、墙面打灯），换时间时一起变
export function buildAbbeyMat({ TK, K, center, uLitC, northAxis, top = 190, shared = {}, hz, dry = false }) {   // dry＝只拿来提早编译着色器：不载贴图
  const [GPX, GPZ] = [0, 1].map((k) => (center[k] - northAxis[k] * 52.5).toFixed(1));   // 大门的位置（城堡中心往南 52.5 米）
  const U = { uCLit: shared.uCLit || { value: 0 }, uCLitFar: shared.uCLitFar || { value: 0 }, uCFlood: shared.uCFlood || { value: 0 }, uGLamp: shared.uGLamp || { value: 0 }, uHz: hz || { value: 0.54 }, uLitC: uLitC || { value: new THREE.Color('#FFB45A') } };
  const PBR = new URL('../floor-001/textures/pbr/', import.meta.url).href, loader = new THREE.TextureLoader(), T = {};
  const ready = dry ? Promise.resolve((T.rubD = T.rubN = new THREE.Texture())) : Promise.all([['rubD', 'castle_stone_diff', true], ['rubN', 'castle_stone_nor', false]].map(([k, n, srgb]) => new Promise((res) => {
    T[k] = loader.load(PBR + n + '.webp', () => res(), undefined, () => { console.warn('修道院贴图载不到：' + n); res(); });
    T[k].wrapS = T[k].wrapT = THREE.RepeatWrapping; T[k].anisotropy = 8; T[k].colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  })));
  const tx = (n, p, Tm) => `abTex(u_${n}D, u_${n}N, ${p}, dx, dy, ${Tm.toFixed(2)}, vec3(${TK.MEAN[n].join(', ')}))`;
  const src = GLSL.replace(/AB_AX/g, (-northAxis[0]).toFixed(6)).replace(/AB_AZ/g, (-northAxis[1]).toFixed(6)).replace('TEX_STONE', tx('stone', 'q', 2.6)).replace('TEX_RUB', `abTex(u_rubD, u_rubN, q, dx, dy, 4.60, ${RUB_MEAN})`).replace('TEX_FACE2', tx('stone', 'q', 3.6)).replace('TEX_FACE', tx('face', 'q', 1.7)).replace('TEX_CLIFF', tx('cliff', 'q', 9))
    .replace('AB_CLIFF', `vec3(${TK.MEAN.cliff.join(', ')})`).replace(/AB_CX/g, center[0].toFixed(2)).replace(/AB_CZ/g, center[1].toFixed(2)).replace(/AB_K/g, K.toFixed(3)).replace('N.NORTH', `dot(N.xz, vec2(${northAxis[0].toFixed(4)}, ${northAxis[1].toFixed(4)}))`).replace('smoothstep(0.1, 0.8, dot', 'smoothstep(0.1, 0.8, dot');
  // 每栋：深浅冷暖（rgb）、青苔（a）。顺序＝abbey.js 的 FN：教堂、尖塔、唱诗堂、南面住所、西边客栈、北面神迹楼、东边门楼、山脚挡土墙；最后一个＝山上的树
  const TINT = [[1.08, 1.06, 1.03, 0.0], [1.14, 1.14, 1.12, 0.0], [1.2, 1.21, 1.21, 0.0], [0.98, 0.95, 0.905, 2.05], [0.78, 0.745, 0.7, 0.16], [0.95, 0.965, 0.98, 0.12], [0.88, 0.85, 0.8, 0.1], [0.7, 0.685, 0.645, 0.6], [1, 1, 1, 0]];
  const SH = { uShT: { value: null }, uShM: { value: new THREE.Matrix4() }, uShOn: { value: 0 }, uShK: { value: 1 / 240 }, uShB: { value: 0.0008 }, uAoT: { value: null }, uAoO: { value: new THREE.Vector3() }, uAoS: { value: new THREE.Vector3(1, 1, 1) } };
  const TOP = top;
  // 全局影子（只盖镜头前面一块）和自己的影子取较暗的那个：两张都有的地方不会黑两次，走出全局影子的范围也不会突然变亮
  const LFB = THREE.ShaderChunk.lights_fragment_begin.replace('? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;', '? min( abSunSh, getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) ) : abSunSh;');
  const LF2 = LFB.replace(/(NUM_DIR_LIGHTS > 0 \)[\s\S]*?RE_Direct\([^;]*\);)/, (m) => m + leafSunGLSL); if (LF2 === LFB) console.warn('修道院：叶子的太阳光没接上');
  if (!LFB.includes('min( abSunSh')) console.warn('修道院：three.js 的灯光那段改了，自己的影子没接上');   // 方塔屋顶脚的世界高度（夜里从这里往上算尖塔）
  // near：近看那几块用（uFd＝淡入淡出，见 props.js 的 fadeGLSL）；far：远看那一整份用（每个顶点带第几块 aAS，近看的淡出来时这块就淡掉）
  function make(kind, sec = 8) {
    const uFd = { value: 1 }, uSec = { value: new Float32Array(8).fill(1) }, uFar = { value: kind === 'far' ? 1 : 0 };   // 两份同一支着色器，用 uFar 分（一支要编 3.5 秒，不要编两次）
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 1, side: THREE.DoubleSide }); mat.alphaToCoverage = true;   // 叶子边缘用抗锯齿的格子慢慢淡，不会一颗颗锯齿
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, NZ_U, U, SH, GU, { uFar, uTn: { value: TINT.map((t) => new THREE.Vector4(...(kind === 'far' ? t : TINT[sec]))) } }, TK.uni('stone'), TK.uni('face'), TK.uni('cliff'), { u_rubD: { value: T.rubD }, u_rubN: { value: T.rubN }, uFd, uSec });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aAU; attribute vec4 aAM; attribute vec2 aAV; attribute vec4 aRO; uniform float uGT; varying float vRO;\nvarying vec2 vAU; varying vec4 vAM; varying vec2 vAV; varying vec3 vAP; varying vec3 vAN; varying vec4 vAT;\nattribute float aAS; uniform float uSec[8]; uniform vec4 uTn[9]; uniform float uFd, uFar; varying float vAF;')
        // 窗洞、门洞凹在墙里面，全局影子图里却只有远看版的平墙 → 先推回墙面再查，不然凹面上一粒一粒的亮斑会跟着影子图乱跳
        .replace('#include <shadowmap_vertex>', '#ifdef USE_SHADOWMAP\nif (uFar < 0.5) worldPosition.xyz += mat3(modelMatrix) * vec3(aRO.x, 0.0, aRO.y) * 8.0;\n#endif\n#include <shadowmap_vertex>')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + boardGLSL() + swayGLSL + 'vRO = uFar > 0.5 ? 0.0 : aRO.z * 8.0; vAU = aAU; vAM = aAM; vAV = aAV; vAP = (modelMatrix * vec4(transformed, 1.0)).xyz; vAN = mat3(modelMatrix) * normal;\nif (uFar > 0.5) { int sI = int(aAS + 0.5); vAT = uTn[sI]; vAF = uSec[sI]; if (vAF > 2.995) transformed = vec3(0.0, -9999.0, 0.0); } else { vAT = uTn[0]; vAF = uFd; }\nif (aAM.x > 14.5) vAV = vec2(6000.0, abs(aAV.x) + abs(aAV.y) > 0.0 ? 1.0 : 0.0);')
        // 远看那份的窗、盲拱只比墙凸出 5～9 厘米，几百米外深度分不出来会跟墙打架闪烁 → 算深度时往镜头挪半米多（画面上的位置不变）
        .replace('#include <project_vertex>', '#include <project_vertex>\nif (uFar > 0.5) { float bz = aAM.x == 14.0 || aAM.x == 7.0 || aAM.x == 6.0 ? 0.8 : aAM.x < 1.5 && (abs(aAM.y - 204.0) < 0.6 || abs(aAM.y - 196.0) < 0.6) ? 0.5 : 0.0; if (bz > 0.0) { float dz = length(mvPosition.xyz); vec4 qz = projectionMatrix * vec4(mvPosition.xyz * (1.0 - bz * (1.0 + dz / 600.0) / max(dz, 5.0)), 1.0); gl_Position.z = qz.z / qz.w * gl_Position.w; } }');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vAU; varying vec4 vAM; varying vec2 vAV; varying vec3 vAP; varying vec3 vAN; varying vec4 vAT; varying float vRO;\nuniform highp sampler2DShadow uShT; uniform highp sampler3D uAoT; uniform mat4 uShM; uniform float uShOn, uShK, uShB; uniform vec3 uAoO, uAoS;\nuniform float uCLit, uCLitFar, uCFlood, uGLamp, uFd, uHz; uniform vec3 uLitC; uniform sampler2D u_rubD, u_rubN, tGA; uniform vec4 uGK;\n' + 'uniform float uFar; varying float vAF;\n' + TK.decl('stone') + TK.decl('face') + TK.decl('cliff') + TK_GLSL + src)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + fadeGLSL('vAF'))
        .replace('#include <color_fragment>', '#include <color_fragment>\nabShade(diffuseColor.rgb); diffuseColor.a = abLA;')
        .replace('#include <lights_fragment_begin>', '{ vec3 gN = normalize(vAN); if (vAM.x < 14.5 && !gl_FrontFacing) gN = -gN; abSunSh = vAM.x > 14.5 || dot(mat3(viewMatrix) * gN, directionalLights[0].direction) > -0.35 ? abSunShadow(vAP, gN) : 1.0; abSky = abSkyVis(vAP, vAM.x > 14.5 ? vec3(0.0, 1.0, 0.0) : gN); if (vAM.x > 14.5) { abSunSh = mix(0.35, 1.0, abSunSh); abSky = 0.35 + 0.65 * abSky; } if (abs(vAM.x - 12.0) < 0.5) abSky = mix(abSky, 1.0, smoothstep(0.55, 0.95, vAM.w / 250.0)); { float rcD = smoothstep(0.15, 0.95, vRO); abSunSh *= 1.0 - 0.5 * rcD; abSky *= 1.0 - 0.18 * rcD; } }\n' + LF2)   // 窗洞、盲拱里面：越深太阳和天光照到越少
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat abAK = smoothstep(0.12, 1.02, abSky); reflectedLight.indirectDiffuse *= mix(vec3(0.2, 0.24, 0.31), vec3(1.1, 1.08, 1.05), abAK); reflectedLight.indirectSpecular *= 0.25 + 0.75 * abSky; reflectedLight.directDiffuse *= 0.62 + 0.42 * abAK;\nif (abMt < 0.5) { vec3 sp = reflectedLight.directSpecular; reflectedLight.directSpecular = sp * min(1.0, 0.12 / max(1e-4, max(sp.r, max(sp.g, sp.b)))); }')   // 屋顶、石头不会反光到发白（夜里月光擦过屋顶边会变一条白线）
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + leafEndGLSL)
        // 大门门洞里面（跟 map.js 的 gateDim 一起看）：从门口漫进来的光
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + gateMouth(...[0, 1].map((k) => (center[k] - northAxis[k] * 48.5).toFixed(1))))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec2 gd = vAP.xz - vec2(${GPX}, ${GPZ}), gn = vec2(${northAxis[0].toFixed(6)}, ${northAxis[1].toFixed(6)}); float dp = dot(gd, gn);
  if (dp > 0.0 && dp < 7.8 && abs(dot(gd, vec2(-gn.y, gn.x))) < 4.4 && vAP.y > 74.0 && vAP.y < 90.0) { vec3 mN = normalize(vAN); if (!gl_FrontFacing) mN = -mN; float mU = step(0.9, mN.y); reflectedLight.indirectSpecular *= 1.0 - 0.9 * mU; reflectedLight.indirectDiffuse += diffuseColor.rgb * (gateMouth(dp, -dot(mN.xz, gn)) * 3.4 + mU * uCFlood * 0.28 * vec3(1.0, 0.62, 0.27)); if (uGLamp > 0.001) { vec3 gL = vec3(${GPX} + gn.x * 4.9, 82.6, ${GPZ} + gn.y * 4.9) - vAP; float gD = max(length(gL), 0.5); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.62, 0.27) * (uGLamp * 1.5 * (0.3 + 0.7 * max(dot(mN, gL / gD), 0.0)) / (0.6 + 0.07 * gD * gD)); } } }`)   // mU＝朝上的（门槛石板）：跟梯级一样亮
        .replace('#include <fog_fragment>', `#include <fog_fragment>
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, max(abHz, vAM.x > 14.5 ? smoothstep(95.0, 140.0, length(vAP.xz - vec2(${center[0].toFixed(1)}, ${center[1].toFixed(1)}))) : 0.0) * uHz * mix(1.12, 0.86, smoothstep(0.0, 230.0, vAP.y)) * step(fogFar, 5e7) * (1.0 - exp(-max(0.0, vFogDepth - 110.0) / 1250.0)));   // 跟大山同一层空气（mtmat.js 的 HAZE）
#endif`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = abRo;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = abMt;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (abBk > 0.0) normal = tkBump(-vViewPosition, normal, vAU, abB * abBk);\n' + leafNormalGLSL + '\nif (abs(vAM.x - 12.0) < 0.5) normal = normalize(vNormal * (gl_FrontFacing ? 1.0 : -1.0) + (viewMatrix * vec4(abRk, 0.0)).xyz);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float code = floor(vAM.x + 0.5), px = max(length(dFdx(vAU)), length(dFdy(vAU))), nL = 1.0 - smoothstep(0.3, 0.7, px * uPxK);
  if (code == 5.0 || code == 14.0) { totalEmissiveRadiance += uLitC * abLt * uCLit * mix(0.75, 1.15, nL); if (uCLit < 0.05) { vec3 V = normalize(cameraPosition - vAP); float fr = pow(1.0 - abs(dot(V, normalize(vAN))), 3.0); totalEmissiveRadiance += abGl * mix(vec3(0.02, 0.028, 0.038), vec3(0.16, 0.21, 0.27), fr); if (vAM.z > 180.0 && code == 5.0) totalEmissiveRadiance += abGl * vec3(0.022, 0.062, 0.045) * (0.3 + 1.1 * abH(floor(vAU * 1.3))); } }
  if (abEm > 0.0) totalEmissiveRadiance += diffuseColor.rgb * (0.1 + 0.55 * uCFlood);
  if (code == 4.0 && vAM.w > 249.5) totalEmissiveRadiance += vec3(1.0, 0.56, 0.2) * (0.03 + 2.4 * uCFlood + 3.2 * uGLamp);
  if (uCFlood > 0.001 && code != 5.0 && code != 14.0 && !(code == 4.0 && vAM.w > 249.5)) {   // 夜里打灯：一盏盏灯从墙脚往上照，越高越淡、灯跟灯之间暗；尖塔另外用偏白的光；下面的挡土墙暗一半，树和草只沾到一点
    float fH = vAV.x, wy = vAP.y; bool sp = code == 13.0 || code == 4.0 || (code == 2.0 && wy > ${TOP.toFixed(1)}), nf = fH > 5000.0;
    float fB = abs(fract(vAU.x / 7.5 + 0.13 * (vAP.y - fH * ${K.toFixed(4)}) / 40.0) - 0.5) * 2.0, beam = mix(1.0 - 0.74 * smoothstep(0.05, 0.85, fB), 0.82, smoothstep(4.0, 17.0, fH)), dn = 0.6 - 0.5 * normalize(vAN).y, ao = clamp(vAM.y / 255.0, 0.0, 1.0);
    float fU = sp ? 0.4 : code > 14.5 ? 0.19 * mix(0.6, 1.0, ao) * (1.0 - smoothstep(90.0, 125.0, length(vAP.xz - vec2(${center[0].toFixed(1)}, ${center[1].toFixed(1)})))) : code == 12.0 || code == 10.0 ? 0.16 * (1.0 - abHz) : code == 2.0 || code == 3.0 ? 0.1 : code == 6.0 && floor(vAM.w + 0.5) > 249.5 ? 0.42 : nf ? 0.16 : 0.075 + 0.95 / (1.0 + pow(max(fH, 0.0) / 10.0, 1.7));
    fU *= sp ? 1.0 : mix(mix(1.05, 0.42, smoothstep(9.0, 21.0, length(vAP.xz - vec2(${GPX}, ${GPZ})))), 1.0, smoothstep(99.0, 112.0, wy)) + 0.35 * smoothstep(${(TOP - 32).toFixed(1)}, ${(TOP - 12).toFixed(1)}, wy);   // 教堂那一层再亮一点（真的也是：顶上最亮）；下面的挡土墙暗一半，只有大门附近照旧打亮（主入口）
    vec3 lc = sp ? vec3(0.8, 0.94, 0.76) : mix(vec3(1.05, 0.55, 0.19), vec3(1.0, 0.73, 0.39), smoothstep(112.0, 165.0, wy));
    totalEmissiveRadiance += diffuseColor.rgb * lc * (2.0 * uCFlood * fU * (sp || code > 14.5 ? 1.0 : beam) * max(dn, 0.05)) * (code > 14.5 ? 1.0 : mix(0.12, 1.0, ao * ao));
  }
}`);
      addNight(sh, 'vAP');
      mat.userData.ok = sh.fragmentShader.includes('abShade(diffuseColor.rgb)') && sh.vertexShader.includes('vAU = aAU') && sh.fragmentShader.includes('abB * abBk') && sh.fragmentShader.includes('min( abSunSh');   // 检查用：真的编进去了
    };
    mat.customProgramCacheKey = () => 'abbey-8';
    mat.userData.uFd = uFd; mat.userData.uSec = uSec;
    return lite(mat, 'castle');
  }
  return { U, SH, make, ready, textures: () => Object.values(T) };
}
