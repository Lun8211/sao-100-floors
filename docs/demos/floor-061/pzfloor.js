// pzfloor.js — 第 61 层 转移门广场和码头的地面（2026-12-28 整座重做）
//   · 排法照原著：一圈圈同心的石砖错缝排，同一圈一样长；石台外面一圈深色石环（MON.r1～r2），里面半深；最外圈一条 3.4 米宽的边石（两排大石板），比里面的砖灰一点、没那么红，柱子站在它的内缘（原著）。码头是一排排横的长石条
//   · 石头不是画的：28 块旧铺石先一块块捏成高低图（isle_src/bake/pz_floor_tex.py），拼成一张图集；这里照「第几圈第几块」挑一块、随机翻面、各自歪一点、深浅冷暖不同
//   · 反光是电影感的来源（原著那道长长的金光）：石头上有一层薄水气，低的地方是真的浅水洼（水往低处流：照每一块石头的高低算，所以边缘自然沿着缝和踩低的地方走）；
//     镜子里照得到拱廊、大门、石碑（用算式求反射光线打到哪里，照 plazaplan 的数字；越粗糙越糊、而且上下拖得比左右长，跟真的湿地一样）
//   · 远处：缩小的贴图自己变成平均色；每一块的深浅、歪斜改成沿着视线取三点平均，不会闪、也看不出格子
//   贴图取样：一般 5 次（颜色、凹凸、两张云斑、明暗），低头看脚边 6 次；手机（ctx.lo）不做视差，也只有水洼照得到建筑
//   地面明暗 pz_fl.webp：主导的人烤好放进 textures/（1024 见方；从左到右＝广场 x −57.5～57.5、从上到下＝z −57.5～57.5，大门在最上面；存「看得到几成天空」开根号），没有就当全亮
//   座标：着色器里的 vPf＝离广场中心几米（世界的方向：x 朝大门、z 往右手边、y 离石板面）
import * as THREE from 'three';
import { DAIS, GATE, GRAND, LAMP, LAMPS, MON, MONK, PZ, QY, RIM, RING } from './plazaplan.js';
import { NIGHT_SELF, plazaTex } from './pzstone.js';
import { LAND } from './pzwater.js';

const f = (x) => { const s = (+x).toFixed(5); return s; }, TAU = Math.PI * 2, W0 = 0.6;
const N1 = Math.round((RIM.in - MON.r2) / W0), W1 = (RIM.in - MON.r2) / N1, N2 = Math.round((MON.r2 - MON.r1) / W0), W2 = (MON.r2 - MON.r1) / N2, W3 = MON.r1 / Math.round(MON.r1 / W0);   // 外面几圈、一圈多宽；深色石环；里面
const RO = PZ.r - 0.42, RIM_N = 192, QH = QY.w / 2 - 0.5, QX0 = QY.x0 - PZ.x, QYL = QY.y - PZ.y, QW = QY.len / Math.round(QY.len / 0.56);   // RO＝铺到哪（外面是压边石）；码头：半宽、从哪开始、比广场低多少、一排多宽

const COMMON = /* glsl */`
varying vec3 vTkP; varying vec3 vPf;
${NIGHT_SELF}
uniform sampler2D tFA, tFN, tFAo, tFZ; uniform float uFT, uFGlow, uFDsk, uFPx; uniform vec2 uFSd; uniform vec3 uFSc; uniform vec4 uRp[12];
// 水面荡开的波纹（人走在池边、花瓣掉下来；plaza.js 的 ripples 丢进来）：每一圈＝[从哪里开始 x, z, 几时, 多大]。回传 xy＝水面斜多少、z＝高多少
vec3 pfRip(vec2 p) { vec3 s = vec3(0.0); for (int i = 0; i < 12; i++) { vec4 q = uRp[i]; float a = uFT - q.z; if (q.w < 0.004 || a < 0.0 || a > 5.5) continue; vec2 e = p - q.xy; float l = length(e), x = l - 0.95 * a; if (abs(x) > 1.0) continue; float k = q.w * exp(-x * x * 5.5 - a * 0.62) * smoothstep(0.0, 0.10, a) / (1.0 + 0.35 * l), h = cos(x * 21.0); s += vec3(e / max(l, 0.04) * (-sin(x * 21.0) * k), h * k); } return s; }
vec3 pfN = vec3(0.0, 1.0, 0.0), pfV = vec3(0.0, 1.0, 0.0); vec3 pfE = vec3(0.0); float pfPl = 0.0, pfMt = 0.0, pfR = 0.5, pfRim = 0.0, pfAO = 1.0, pfPd = 0.0, pfWt = 0.0, pfFp = 0.0; bool pfPier = false;
uvec3 pfPcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 pfH(int a, int b, int c) { return vec3(pfPcg(uvec3(a + 4096, b + 4096, c))) * (1.0 / 4294967295.0); }
void pfHH(int a, int b, out vec3 h, out vec3 h2) { uvec3 v = pfPcg(uvec3(a + 4096, b + 4096, 502)); h = vec3(v >> 16u) * (1.0 / 65536.0); h2 = vec3(v & 65535u) * (1.0 / 65536.0); }
float pfH1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pfNo(vec2 p) { vec2 i = floor(p), u = fract(p); u = u * u * u * (u * (u * 6.0 - 15.0) + 10.0); return mix(mix(pfH1(i), pfH1(i + vec2(1.0, 0.0)), u.x), mix(pfH1(i + vec2(0.0, 1.0)), pfH1(i + vec2(1.0, 1.0)), u.x), u.y); }
vec3 pfNd(vec2 p) { vec2 i = floor(p), u = fract(p), w = u * u * (3.0 - 2.0 * u), d = 6.0 * u * (1.0 - u); float a = pfH1(i), b = pfH1(i + vec2(1.0, 0.0)), c = pfH1(i + vec2(0.0, 1.0)), e = pfH1(i + vec2(1.0, 1.0)); return vec3(mix(mix(a, b, w.x), mix(c, e, w.x), w.y), d.x * mix(b - a, e - c, w.y), d.y * mix(c - a, e - b, w.x)); }   // 值、往两边的斜度
// 这一点是哪一块石头：f＝在石头里的哪里（0～1）、sz＝这块多大、t＝沿着这一排往哪边、kr＝弧长修正、h h2＝这块自己的随机数、tone＝第几种（0 一般、1 深色石环、2 里面、3 外圈大石板）
struct PfS { vec2 f, sz, t; float kr; vec3 h, h2; int tone; };
PfS pfAt(vec2 p) {
  PfS S; float r0, w, sd, n, u, len; S.tone = 0; S.kr = 1.0; float off;
  if (pfPier) { float x = p.x - ${f(QX0)}; sd = floor(x / ${f(QW)}); r0 = sd * ${f(QW)}; vec3 k = pfH(int(sd), 7, 501); n = floor(${f((QH * 2) / 1.9)} + k.x * 3.0); len = ${f(QH * 2)} / n; u = (p.y + ${f(QH)}) / len + k.y; S.t = vec2(0.0, 1.0); float c = floor(u); S.f = vec2(u - c, (x - r0) / ${f(QW)}); S.sz = vec2(len, ${f(QW)}); pfHH(int(sd), int(c), S.h, S.h2); return S; }
  { vec2 q = abs(p); float al = max(q.x, q.y); if (min(q.x, q.y) < ${f(GRAND.av)} && al > 13.95 && dot(p, p) < ${f(RIM.in * RIM.in)}) {   // 四条大道：横铺的大石板
    bool ax = q.x > q.y; float x = ax ? p.x : p.y, sgn = x > 0.0 ? 1.0 : -1.0, c0; x = abs(x) - 13.95; sd = floor(x / 1.05); vec3 k = pfH(int(sd), ax ? 11 : 12, 503 + int(sgn)); n = 5.0 + floor(k.x * 2.0); len = ${f(GRAND.av * 2)} / n; S.t = ax ? vec2(0.0, sgn) : vec2(-sgn, 0.0); u = (dot(p, S.t) + ${f(GRAND.av)}) / len; c0 = floor(u); S.f = vec2(u - c0, x / 1.05 - sd); S.sz = vec2(len, 1.05); S.tone = 4; pfHH(int(sd) + (ax ? 700 : 900), int(c0) + int(sgn) * 20, S.h, S.h2); return S; } }
  float r = max(length(p), 0.05), a = atan(p.y, p.x) * ${f(1 / TAU)};
  if (r > ${f(RIM.in)}) { S.tone = 3; w = ${f((RO - RIM.in) / 2)}; float j = min(1.0, floor((r - ${f(RIM.in)}) / w)); r0 = ${f(RIM.in)} + j * w; sd = 120.0 + j; n = 128.0; off = j * 0.5; }
  else {
    if (r > ${f(MON.r2)}) { w = ${f(W1)}; float j = floor((r - ${f(MON.r2)}) / w); r0 = ${f(MON.r2)} + j * w; sd = 20.0 + j; }
    else if (r > ${f(MON.r1)}) { S.tone = 1; w = ${f(W2)}; float j = floor((r - ${f(MON.r1)}) / w); r0 = ${f(MON.r1)} + j * w; sd = 12.0 + j; }
    else { S.tone = 2; w = ${f(W3)}; float j = floor(r / w); r0 = j * w; sd = j; }
    vec3 k = pfH(int(sd), 3, 500); n = max(6.0, floor(${f(TAU)} * (r0 + 0.5 * w) / (1.0 + 0.35 * k.x) + 0.5)); off = k.y;
  }
  float rm = r0 + 0.5 * w; u = (a + 1.0 + off / n) * n; float c = floor(u); S.f = vec2(u - c, (r - r0) / w); S.sz = vec2(${f(TAU)} * rm / n, w); S.kr = rm / r; S.t = vec2(-p.y, p.x) / r; c = mod(c, n); pfHH(int(sd), int(c), S.h, S.h2); return S;
}
// 图集里的位置（gx gy＝往右、往下一个像素差多少）；fl＝有没有翻面
void pfUV(PfS S, vec2 dx, vec2 dy, out vec2 uv, out vec2 gx, out vec2 gy, out vec2 fl) {
  bool big = S.tone == 3; vec2 cs = big ? vec2(0.25, 0.25) : vec2(0.25, 0.125); float b = floor(S.h.y * 4.0); fl = vec2(mod(b, 2.0) < 0.5 ? -1.0 : 1.0, b < 1.5 ? -1.0 : 1.0);
  float k = min(floor(S.h.x * (big ? 4.0 : 24.0)), big ? 3.0 : 23.0); vec2 c = big ? vec2(k * 0.25, 0.75) : vec2(mod(k, 4.0) * 0.25, floor(k * 0.25) * 0.125), n = vec2(S.t.y, -S.t.x), sc = fl * cs / S.sz;
  uv = c + ((S.f - 0.5) * fl + 0.5) * cs; gx = vec2(dot(dx, S.t) * S.kr, dot(dx, n)) * sc; gy = vec2(dot(dy, S.t) * S.kr, dot(dy, n)) * sc;
}
// 一块块的颜色：暖灰米色的石灰岩，有的偏粉、有的偏灰蓝、有的偏黄，深浅也不同
vec3 pfTone(PfS S) {
  float l = fract(S.h.y * 4.0), q = S.h.z, v = S.tone == 3 ? 0.6 : 1.0; vec3 c = q < 0.2 ? vec3(1.055, 0.975, 0.945) : (q < 0.4 ? vec3(0.94, 0.995, 1.085) : (q < 0.58 ? vec3(1.045, 1.0, 0.90) : vec3(1.0))); float k = 1.0 + (l - 0.5) * 0.34; if (S.h2.z < 0.05) k *= 0.86; else if (S.h2.z > 0.95) k *= 1.12;
  c = mix(vec3(1.0), c * k, v); return S.tone == 0 ? c : (S.tone == 1 ? c * vec3(0.36, 0.355, 0.38) : (S.tone == 2 ? c * vec3(0.66, 0.65, 0.66) : S.tone == 4 ? mix(vec3(1.0), c, 0.6) * vec3(1.20, 1.21, 1.22) : c * vec3(0.68, 0.80, 0.83)));
}
`;

const COLOR = /* glsl */`
{
  vec2 p = vPf.xz, dx = dFdx(vPf.xz), dy = dFdy(vPf.xz); pfPier = vPf.y < -0.2; vec3 cam = cameraPosition - vec3(${f(PZ.x)}, ${f(PZ.y)}, ${f(PZ.z)}), V = cam - vPf; float dist = length(V); V /= dist; pfV = V;
  float lx = length(dx), ly = length(dy), fp = min(lx, ly), fl1 = max(lx, ly); vec2 mj = lx > ly ? dx : dy; pfFp = fp; float near = 1.0 - smoothstep(0.0014, 0.0050, fp * uFPx);
  vec2 uv, gx, gy, fl; PfS S = pfAt(p);
#ifndef PF_LO
  // 低头看脚边：缝是真的凹下去的（沿着视线往下找一步）。斜斜看过去的时候不做：缝会被前面的石头整条挡住，变成断断续续的虚线
  float pk = (1.0 - smoothstep(3.0, 6.0, dist)) * smoothstep(0.30, 0.62, V.y); if (pk > 0.0) { vec2 st = -V.xz / max(V.y, 0.34) * 0.016 * pk; pfUV(S, dx, dy, uv, gx, gy, fl); p += st * max(0.0, 0.8 - textureGrad(tFN, uv, gx, gy).b) * 0.8; S = pfAt(p); }
#endif
  float lb = mix(0.72, 1.0, smoothstep(2.5, 7.0, dist)); pfUV(S, dx * lb, dy * lb, uv, gx, gy, fl); vec3 ca = textureGrad(tFA, uv, gx, gy).rgb, na = textureGrad(tFN, uv, gx, gy).rgb; ca = ca * ca * 2.0; vec2 er = vec2(S.t.y, -S.t.x), sl = (na.xy * 2.0 - 1.0) * fl; float hh = na.b, thin = smoothstep(0.006, 0.030, fl1) * (1.0 - smoothstep(0.50, 0.74, hh)); sl *= 1.0 - 0.7 * thin;
  // 每一块自己的深浅和歪斜；一个像素盖到好几排时沿着视线取三点平均
  vec3 tn = pfTone(S); vec2 tl = S.h2.xy - 0.5; tl = S.t * tl.x + er * tl.y;
  if (fl1 > 0.16) { float k = smoothstep(0.16, 0.34, fl1); vec3 t4 = vec3(0.0); vec2 l4 = vec2(0.0); t4 = tn; l4 = tl; for (int i = 0; i < 2; i++) { PfS Q = pfAt(vPf.xz + mj * (float(i) * 0.66 - 0.33)); t4 += pfTone(Q); vec2 a = Q.h2.xy - 0.5; l4 += Q.t * a.x + vec2(Q.t.y, -Q.t.x) * a.y; } tn = mix(tn, t4 * 0.3333, k); tl = mix(tl, l4 * 0.3333, k); }
  // 起点 (0.75, 0) 是挑过的：石台到大门这条路上刚好有几洼水，照得到拱门
  // 大片的深浅：走熟的地方亮、边边角角暗；水渍
  vec4 z1 = texture2D(tFZ, p * 0.01613 + vec2(0.75, 0.0)), z2 = texture2D(tFZ, vec2(p.x * 0.0796 - p.y * 0.0386, p.x * 0.0386 + p.y * 0.0796)); float r = length(vPf.xz), big = z1.r, md = z1.b, sm = z2.g, fn = z2.a;
  vec3 col = vec3(0.500, 0.434, 0.354) * tn * ca * (1.0 + (big - 0.5) * 0.20 + (md - 0.5) * 0.17 + (sm - 0.5) * 0.12); col *= mix(vec3(1.05, 1.0, 0.93), vec3(0.96, 1.0, 1.06), big * 0.5 + md * 0.5);
  float out1 = pfPier ? 1.0 - smoothstep(0.0, 3.0, ${f(QH)} - abs(vPf.z)) : smoothstep(44.0, 55.0, r);   // 靠拱廊、靠水边
  // 缝：沙土，有的地方长了一点青苔
  float jn = 1.0 - smoothstep(0.26, 0.50, hh), jk = 0.0; { vec2 w = 0.5 * vec2(abs(dot(dx, S.t)) + abs(dot(dy, S.t)), abs(dot(dx, er)) + abs(dot(dy, er))) + 1e-4, e = min(S.f, 1.0 - S.f) * S.sz, c = clamp((min(e + w, 0.0085) - max(e - w, -0.0085)) / (2.0 * w), 0.0, 1.0); c = mix(c, 0.017 / S.sz, smoothstep(vec2(0.3), vec2(0.8), w / S.sz)); jk = smoothstep(0.0025, 0.0075, max(w.x, w.y)); jn = mix(jn, 1.0 - (1.0 - c.x) * (1.0 - c.y), jk); }   // 缝比一个像素细：直接算这个像素里缝占几成，线才连得起来、也不会闪
  float ms = smoothstep(0.50, 0.72, md * 0.45 + sm * 0.35 + fn * 0.2 + out1 * 0.16); col = mix(col, vec3(0.205, 0.170, 0.122) * mix(ca / 0.46, vec3(0.9), jk) * (0.8 + 0.4 * fn), jn * 0.85); col = mix(col, vec3(0.082, 0.098, 0.040) * (0.6 + 0.9 * fn) * (0.6 + 0.8 * ca.g), ms * 0.8 * (1.0 - smoothstep(0.30, 0.54, hh + (fn - 0.5) * 0.10)));
  // 大气版的图样：深色石带、铜线、星章、水池。gD＝深石几成、gM＝铜几成、gP＝水池几成
  float gD = 0.0, gM = 0.0, gP = 0.0, gS = 0.0, rf = 9.0, fo = 0.0; vec3 rp = vec3(0.0); vec2 cf = vec2(9.0), sg = vec2(vPf.x < 0.0 ? -1.0 : 1.0, vPf.z < 0.0 ? -1.0 : 1.0); vec3 sC = vec3(0.0); if (!pfPier && r > 13.9 && r < ${f(RIM.in)}) {
    vec2 q = abs(vPf.xz); float ac = min(q.x, q.y), al = max(q.x, q.y), wl0 = max(fp, fl1 * 0.5) * 0.5 + 1e-4, W1 = fwidth(r) * 0.5 + 1e-4, W2 = fwidth(ac) * 0.5 + 1e-4;
    #define GB(d, h, w) clamp((min((d) + (w), (h)) - max((d) - (w), -(h))) / (2.0 * (w)), 0.0, 1.0)
    float out0 = smoothstep(-W2, W2, ac - ${f(GRAND.av + GRAND.bd)});   // 大道外面
    gD = GB(ac - ${f(GRAND.av + GRAND.bd / 2)}, ${f(GRAND.bd / 2)}, W2); gM = GB(ac - ${f(GRAND.av)}, 0.030, W2) + GB(ac - ${f(GRAND.av + GRAND.bd)}, 0.030, W2) + GB(ac - ${f(GRAND.av + GRAND.bd / 2)}, 0.014, W2);
    { float rr[3] = float[3](15.3, 35.6, 51.6), hw[3] = float[3](0.55, 0.62, 0.55); for (int i = 0; i < 3; i++) { float d = r - rr[i], o = i == 0 ? 1.0 : out0; gD = max(gD, o * GB(d, hw[i], W1)); gM += o * (GB(d - hw[i], 0.030, W1) + GB(d + hw[i], 0.030, W1)); } }
    // 星章：四个斜角（大）、每条大道上三枚（小）
    vec2 c = q - vec2(${f(43.6 / Math.SQRT2)}); float R = 3.4; if (al > ac + 0.0 && ac < 4.9) { float k = clamp(floor((al - 16.0) / 11.5), 0.0, 2.0); c = vec2(al - 21.75 - k * 11.5, q.x > q.y ? vPf.z : vPf.x); R = 2.9; }
    float d = length(c); if (d < R + 0.3) {   // 罗盘花：八个长尖（一半米白、一半赤陶）压着八个短尖（一半土黄、一半深褐），外面一圈菱形，中心一朵金花
      float W3 = fwidth(d) * 0.5 + 1e-4, u = d / R, W = W3 / R, an = atan(c.y, c.x) * ${f(8 / TAU)}, f8 = fract(an + 0.5) - 0.5, f6 = fract(an) - 0.5, a8 = f8 * ${f(TAU / 8)}, a6 = f6 * ${f(TAU / 8)}; vec2 e = vec2(cos(a8), sin(abs(a8))) * u, e2 = vec2(cos(a6), sin(abs(a6))) * u; float s1 = 0.2148 * (0.81 - e.x) - 0.9767 * e.y, s2 = 0.318 * (0.63 - e2.x) - 0.948 * e2.y, X1 = fwidth(s1) * 0.5 + 1e-4, X2 = fwidth(s2) * 0.5 + 1e-4;
      float ds = smoothstep(-W3, W3, R - d), k1 = smoothstep(-X1, X1, s1), k2 = smoothstep(-X2, X2, s2), bd = smoothstep(-W, W, u - 0.86), h1 = smoothstep(-X1, X1, f8 < 0.0 ? -e.y : e.y), h2 = smoothstep(-X2, X2, f6 < 0.0 ? -e2.y : e2.y), q3 = abs(fract(an * 4.0) - 0.5) * ${f(TAU / 32 * 0.92)}, dm = 0.043 - q3 - abs(u - 0.922), X3 = W * 1.4 + abs(fp) / R * 0.3, ct = smoothstep(-W, W, 0.175 - u), ft = 0.055 + 0.085 * abs(cos(an * ${f(TAU / 2)})) - u;
      sC = vec3(0.128, 0.120, 0.114); sC = mix(sC, mix(vec3(0.43, 0.315, 0.175), vec3(0.150, 0.098, 0.070), h2), k2); sC = mix(sC, mix(vec3(0.600, 0.530, 0.430), vec3(0.335, 0.180, 0.118), h1), k1); sC = mix(sC, mix(vec3(0.570, 0.500, 0.405), vec3(0.128, 0.120, 0.114), smoothstep(-X3, X3, dm)), bd); sC = mix(sC, vec3(0.128, 0.120, 0.114), ct);
      gS = ds; gD = mix(gD, 0.0, ds); float ln = GB(d - R + 0.03, 0.032, W3) + GB(u - 0.86, 0.0085, W) + GB(u - 0.175, 0.008, W) + (1.0 - bd) * (1.0 - ct) * (GB(s1, 0.0042, X1) + (1.0 - k1) * GB(s2, 0.0036, X2)) + smoothstep(-W, W, ft); gM = mix(gM, ln, max(ds, step(0.01, ln)));
    }
    float pd = max(max(r - ${f(GRAND.pool.r1 - 0.3)}, ${f(GRAND.pool.r0 + 0.3)} - r), ${f(GRAND.pool.c + 0.3)} - ac); gP = step(pd, 0.0); if (gP > 0.0) { gD = 0.0; gM = 0.0; gS = 0.0; } gM = clamp(gM, 0.0, 1.0); pfPl = gP; if (gS > 0.0) col = mix(col, sC * (0.76 + 0.48 * sm) * mix(vec3(1.0), clamp(ca * 2.0, 0.72, 1.3), 0.40 * (1.0 - jn)), gS);
    vec3 sl0 = vec3(0.135, 0.128, 0.122) * (0.75 + 0.5 * sm) * mix(vec3(1.0), ca * 2.0, 0.35); col = mix(col, sl0 * (1.0 - 0.45 * jn), gD); col = mix(col, vec3(0.93, 0.66, 0.30) * (0.62 + 0.42 * fn), gM); pfMt = mix(0.92, 0.50, gS) * gM;
    if (gP > 0.0) {   // 水池：半米深的池底（青色的石板、一圈圈浅线，看的时候照水折弯）、晃动的光纹、落水那一圈的白沫
      cf = vPf.xz * sg - ${f(GRAND.pool.f / Math.SQRT2)}; rf = length(cf); vec3 rd = refract(-V, vec3(0.0, 1.0, 0.0), 0.75); rp = fl1 < 0.09 ? pfRip(vPf.xz) * (1.0 - smoothstep(0.02, 0.09, fl1)) : vec3(0.0); vec2 pb = vPf.xz + rd.xz / max(-rd.y, 0.25) * 0.55 - rp.xy * 0.34; float rb = length(pb), ab = atan(pb.y, pb.x), Wb = fl1 * 0.6 + 1e-4;
      float ls = max(GB((fract(rb / 1.5) - 0.5) * 1.5, 0.022, Wb), GB((fract(ab * 9.5493) - 0.5) * 0.10472 * rb, 0.022, Wb)), th = pfH1(vec2(floor(rb / 1.5 + 0.5), floor(ab * 9.5493 + 0.5))); vec2 u1 = pb * 0.071 + vec2(uFT * 0.0061, uFT * 0.0043), u2 = pb.yx * 0.083 - vec2(uFT * 0.0052, -uFT * 0.0066);
      vec4 n5 = textureGrad(tFZ, u1, dx * 0.071, dy * 0.071), n6 = textureGrad(tFZ, u2, dx.yx * 0.083, dy.yx * 0.083), n7 = textureGrad(tFZ, u1.yx * 2.3 + 0.3, dx.yx * 0.163, dy.yx * 0.163); float fd = 1.0 - smoothstep(0.05, 0.30, fl1), ca2 = max(0.0, 1.0 - abs(n5.a - n6.a + (n7.a - 0.5) * 0.5) * 2.4) * 0.62 + max(0.0, 1.0 - abs(n7.a - n6.b) * 2.6) * 0.38; ca2 = pow(ca2, 3.4) * (0.35 + 1.5 * n6.b); ca2 = mix(0.28, ca2, fd) + max(rp.z, 0.0) * 1.15;   // 两层水纹叠起来：有粗有细、断断续续，不是一格格的网
      col = mix(vec3(0.016, 0.066, 0.070), vec3(0.026, 0.098, 0.098), th) * (0.85 + 0.30 * sm); col = mix(col, vec3(0.090, 0.150, 0.130), ls * 0.75); col *= (0.78 + (0.95 - 0.75 * uFDsk) * ca2) * (1.0 + 1.1 * uFDsk);
      float e = rf - ${f(LAND)}, fn2 = pfNo(vPf.xz * 9.0 + vec2(uFT * 0.9, -uFT * 0.7)) * 0.6 + pfNo(vPf.xz * 23.0 - vec2(uFT * 1.3, uFT * 1.1)) * 0.4; fo = clamp(exp(-e * e * 42.0) * 1.25 + exp(-max(e, 0.0) * 2.2) * step(0.0, e) * 0.42, 0.0, 1.0) * smoothstep(0.30, 0.72, mix(0.55, fn2, fd)); col = mix(col, vec3(0.62, 0.70, 0.70), fo * 0.8);
      if (uFGlow > 0.01) { vec2 w2 = abs(pb); float an = atan(min(w2.x, w2.y), max(w2.x, w2.y)), g2 = uFGlow * uFGlow * (0.4 + 0.6 * uFGlow), sp = 0.0; vec2 pq = vec2(cos(an), sin(an)) * rb; sp += exp(-dot(pq - vec2(${f(Math.cos(0.42) * 31.6)}, ${f(Math.sin(0.42) * 31.6)}), pq - vec2(${f(Math.cos(0.42) * 31.6)}, ${f(Math.sin(0.42) * 31.6)})) * 0.22) + exp(-dot(pq - vec2(${f(Math.SQRT1_2 * 31.9)}), pq - vec2(${f(Math.SQRT1_2 * 31.9)})) * 0.22) + 0.8 * exp(-dot(pq - vec2(${f(Math.SQRT1_2 * 20.6)}), pq - vec2(${f(Math.SQRT1_2 * 20.6)})) * 0.30);
        float bs = length(w2 - ${f(GRAND.pool.f / Math.SQRT2)}); pfE = vec3(0.10, 0.60, 0.74) * g2 * (0.020 + 0.17 * max(rp.z, 0.0) + 0.24 * exp(-max(bs - 1.5, 0.0) * 0.62) + 0.16 * sp) * (0.55 + 1.15 * ca2) * (1.0 + 0.5 * fo); }   // 夜里：池底的灯（喷泉脚下一圈、池边几盏），光穿过水、跟着水纹晃
    }
  }
  // 水：wl＝这里的水面有多高、hm＝石头这一点有多高（公尺）。低的先淹，所以水洼沿着缝和踩低的中间走
  float bw = z1.g * 0.40 + z1.a * 0.38 + sm * 0.22, lift = (S.h2.z - 0.5) * 0.0055 * (1.0 - smoothstep(0.2, 0.6, fl1)); vec2 lp = (S.f - 0.5) * S.sz;
  float hm = (hh - 0.70) * 0.016 + lift, gK = gP * 0.2, rim = S.tone == 3 && !pfPier ? 1.0 - smoothstep(0.35, 1.2, fl1) * 0.3 : 0.0, wl = (bw - 0.625 + 0.075 * out1) * 0.085 - 0.05 * rim - 0.012 * max(gD, gS) + gK, sw = 0.0010 + fp * 0.02, wet = smoothstep(-0.022, -0.001, wl - hm); pfRim = rim; pfWt = wet * wet; pfPd = smoothstep(-sw - 0.0012, sw + 0.0022, wl - hm);
  // 朝向：石头的凹凸＋这一块歪一点＋近看的石粒；水面是平的，只有一点点风吹的纹
  float ks = 1.25 * mix(1.0, 0.6, wet); vec2 g = (S.t * sl.x + er * sl.y) * ks + tl * 0.030; float L0 = dot(ca, vec3(0.3, 0.6, 0.1));
  if (near > 0.0) { vec3 a = pfNd(p * 430.0), b = pfNd(p * 151.0 + 9.0); float c = pfNo(p * 1050.0 + 3.0), n3 = 1.0 - smoothstep(0.0005, 0.0015, fp * uFPx), k = near * (1.0 - jn) * (1.0 - 0.6 * wet); g -= (a.yz * 0.07 + b.yz * 0.06) * k; col *= 1.0 + ((a.x - 0.5) * 0.26 + (b.x - 0.5) * 0.18 - 0.30 * smoothstep(0.74, 0.92, b.x * 0.6 + a.x * 0.4) + (c - 0.5) * 0.24 * n3) * near; }
  float dry = clamp(0.47 + (0.9 - L0) * 0.20 + (sm - 0.5) * 0.12 + (S.h.x - 0.5) * 0.10, 0.38, 0.62); pfR = mix(dry + 0.26 * rim, 0.21, wet * wet); pfR = mix(pfR, 0.85, jn * 0.7 * (1.0 - wet) * (1.0 - 0.8 * thin)); pfR = sqrt(pfR * pfR + 0.05 * smoothstep(0.002, 0.02, fp * uFPx) * (1.0 - 0.6 * pfPd));
  pfR = mix(pfR, min(pfR, 0.34 + 0.10 * sm), gD * (1.0 - gM)); pfR = mix(pfR, 0.34 + 0.14 * fn, gM); pfR = mix(pfR, min(pfR, 0.40 + 0.10 * sm), gS * (1.0 - gM)); g *= 1.0 - max(0.6 * max(gD, gM), 0.9 * gS);
  col *= mix(vec3(1.0), vec3(0.78, 0.75, 0.71), wet * wet * (1.0 - gP));
  if (pfPd > 0.0) { float far = 1.0 / (1.0 + dist * 0.10); vec2 w = vec2(0.0); vec3 a = pfNd(p * 3.1 + vec2(uFT * 0.31, uFT * 0.12)), b = pfNd(p * 7.3 - vec2(uFT * 0.22, -uFT * 0.41)); w = (a.yz * 0.010 + b.yz * 0.007) * far; if (gP > 0.0) { float e = rf - ${f(LAND)}, am = smoothstep(-0.8, 0.0, e) * exp(-max(e, 0.0) * 0.42) * (1.0 - smoothstep(0.03, 0.15, fl1)), wb = 2.6 * pfNo(vPf.xz * 1.7 + 3.0); w = w * 1.5 + rp.xy * 0.42 + cf / max(rf, 0.05) * sg * am * (0.050 * cos(rf * 15.0 - uFT * 8.0 + wb) + 0.034 * cos(rf * 27.0 - uFT * 11.5 + wb * 2.1)); }   /* 落水推出来的一圈圈水波 */ g = mix(g, w, pfPd); pfR = mix(pfR, 0.055 + 0.05 * sm + 0.05 * smoothstep(0.004, 0.03, fp), pfPd); pfR = mix(pfR, 0.5, fo * 0.8); col *= mix(1.0, 0.86, pfPd * (1.0 - gP)); }
  pfN = normalize(vec3(g.x, 1.0, g.y)); { float k = dot(pfN, V); if (k < 0.02) pfN = normalize(pfN + V * (0.02 - k)); }   // 别让石头朝着背对眼睛的方向（反光会变黑点）
  if (!pfPier) { float a = texture2D(tFAo, vec2(vPf.z, -vPf.x) * ${f(1 / 115)} + 0.5).r; pfAO = a * a; }
  diffuseColor.rgb *= col;
}
`;

// 反射光线打到什么：拱廊那一圈、大门、石碑和方尖碑、码头的灯。wh wv＝在那么远的地方左右、上下糊成几米
const REFL = /* glsl */`
float pfBf(float x, float a, float b, float w) { return clamp((min(x + w, b) - max(x - w, a)) / (2.0 * w), 0.0, 1.0); }   // 从 a 到 b 的一段，左右各糊 w 以后剩几成
float pfHole(float y, float leg, float wide, float yp, float yw, float yt) { return y < yp ? leg : (y < yw ? mix(leg, wide, sin(clamp((y - yp) / (yw - yp), 0.0, 1.0) * 1.5708)) : wide * pow(max(0.0, 1.0 - pow(clamp((y - yw) / (yt - yw), 0.0, 1.0), 1.75)), 0.62)); }   // 马蹄形的洞在这个高度的半宽
vec3 pfAm, pfSunC, pfSunD; vec4 pfAcc; float pfK = 1.0;
void pfAdd(float a, vec3 c, vec3 n) { float s = max(0.0, dot(n, pfSunD)); a = clamp(a, 0.0, 1.0) * (1.0 - pfAcc.a) * pfK; pfAcc.rgb += a * c * (pfAm * (0.80 + 0.20 * n.y) + pfSunC * s); pfAcc.a += a; }
const vec3 PFS = vec3(0.56, 0.50, 0.42), PFB = vec3(0.40, 0.265, 0.185);   // 浅色石头、砖
void pfArc(vec3 o, vec3 r, float t, float al, float nv) {
  vec3 h = o + r * t; if (al >= 0.21) {   // 干的粗石头：左右已经糊到看不出一根根柱子，直接用「这个高度平均挡掉几成」，省掉反三角函数和洞的形状
    if (h.x > ${f(RING.r * Math.cos(RING.a0))}) return; float wv = t * al + 0.03, q = pfBf(h.y, ${f(RING.yb)}, ${f(RING.yp)}, wv) * 0.74; vec3 n = vec3(-h.x, 0.0, -h.z) * ${f(1 / RING.r)}; pfAdd(q + pfBf(h.y, -9.0, ${f(RING.yb)}, wv) * 0.13, mix(PFS, PFB, 0.55), dot(n, r) > 0.0 ? -n : n); return; }
  if (h.y > 18.0 + t * al || (h.x > ${f(RING.r * Math.cos(RING.a0 - RING.da * 0.12))})) return; float a = abs(atan(h.z, h.x)), k = (a - ${f(RING.a0)}) / ${f(RING.da)};
  float wh = clamp(t * al * (0.25 + nv) + 0.03, 0.03, ${f(RING.hb)}), wv = t * al + 0.03, s = (fract(k) - 0.5) * ${f(RING.hb * 2)}, dc = ${f(RING.hb)} - abs(s), y = h.y; if (k < 0.0) { s = 9.0; dc = -k * ${f(RING.hb * 2)}; }
  float hw = mix(0.62, 0.34, smoothstep(1.9, 7.6, y)) + 0.16 * smoothstep(8.6, 9.2, y), col = pfBf(dc, -hw, hw, wh) + pfBf(${f(RING.hb * 2)} - dc, -hw, hw, wh); float ho = 1.75; if (wv < 1.4 && y > 8.0 && y < 14.0) ho = mix(pfHole(y, ${f(RING.leg)}, ${f(RING.wide)}, ${f(RING.yPin)}, ${f(RING.yWide)}, ${f(RING.yTop)}), ho, wv * 0.714);
  float wall = k < 0.0 ? 0.0 : pfBf(y, ${f(RING.yb)}, ${f(RING.yp)}, wv) - pfBf(y, ${f(RING.yb)}, ${f(RING.yTop)}, wv) * pfBf(s, -ho, ho, wh); float c = max(wall, col * pfBf(y, -9.0, 17.6, wv)); vec3 n = vec3(-h.x, 0.0, -h.z) * ${f(1 / RING.r)}; if (dot(n, r) > 0.0) n = -n;
  pfAdd(c, mix(PFS, PFB, wall * smoothstep(-wv, wv, ${f(RING.yw)} - y) * (1.0 - col)) * mix(0.62, 1.0, smoothstep(0.0, 5.0, y)), n);
}
void pfPost(vec3 o, vec3 r, vec2 at, float al, float nv, float y0, float hwA, float yA, float hwB, float yB, float yT, vec3 c, float g) {   // 一根柱子：底座半宽 hwA 到 yA 高、柱身半宽 hwB 到 yB、再收到 yT
  vec2 q = at - o.xz; float d2 = max(dot(r.xz, r.xz), 1e-5), t = dot(q, r.xz) / d2; if (t < 0.05) return; float s = abs(q.x * r.z - q.y * r.x) / sqrt(d2), y = o.y + r.y * t - y0, w = t * al * (0.25 + nv) + 0.01, wv = t * al + 0.01, hw = y < yA ? hwA : mix(hwB, hwB * g, smoothstep(yA, yB, y)); if (s > hw + w) return;
  vec2 n = normalize(o.xz - at); pfAdd(pfBf(s, -hw, hw, w) * pfBf(y, -1.0, yT, wv), c, vec3(n.x, 0.0, n.y));
}
void pfSlab(vec3 o, vec3 r, vec2 lo, vec2 hi, float yT, float al, float nv, vec3 c) {   // 一块方的（石碑、石台）
  vec2 iv = 1.0 / (r.xz + vec2(1e-5)), a = (lo - o.xz) * iv, b = (hi - o.xz) * iv, m0 = min(a, b), m1 = max(a, b); float tn = max(m0.x, m0.y), tf = min(m1.x, m1.y); if (tf < 0.0) return; tn = max(tn, 0.0); float w = tn * al * (0.25 + nv) + 0.02, y = o.y + r.y * tn; float k = smoothstep(-w, w + 0.05, tf - tn); if (k <= 0.0) return;
  vec3 n = m0.x > m0.y ? vec3(-sign(r.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(r.z)); pfAdd(k * pfBf(y, -1.0, yT, tn * al + 0.01), c, n);
}
vec4 pfRefl(vec3 o, vec3 r, float rough, float nv, out vec3 glow) {
  float al = rough * rough * 1.15 + 0.004; pfAcc = vec4(0.0); glow = vec3(0.0); vec2 d = r.xz; float a = max(dot(d, d), 1e-6), b = dot(o.xz, d), tc = -b / a; vec2 pc = o.xz + d * tc;
  if (pfPl > 0.5) {   // 水池：自己这一池的喷泉、对面的池边
    vec2 sg = vec2(o.x < 0.0 ? -1.0 : 1.0, o.z < 0.0 ? -1.0 : 1.0), oo = o.xz * sg, rr = d * sg, ax = vec2(${f(GRAND.pool.f / Math.SQRT2)}) - oo; float t = dot(ax, rr) / a;
    if (t > 0.0) { float s = abs(ax.x * rr.y - ax.y * rr.x) / sqrt(a), y = o.y + r.y * t, w = t * al * (0.25 + nv) + 0.012, hw = y < 0.12 ? 1.56 : y < 0.55 ? 1.46 : y < 0.75 ? 0.62 : y < 2.0 ? 0.40 + 0.16 * sin((y - 0.75) * 2.5) : y < 2.6 ? mix(0.42, 2.18, pow((y - 2.0) / 0.6, 0.62)) : y < 3.7 ? 0.27 : y < 4.06 ? mix(0.24, 1.15, pow((y - 3.7) / 0.36, 0.62)) : 0.40 * (1.0 - (y - 4.06) / 1.06); vec2 n = -ax / max(length(ax), 0.1) * sg; pfAdd(pfBf(s, -hw, hw, w) * pfBf(y, -1.0, 5.1, t * al + 0.012), y > 4.06 ? vec3(0.62, 0.42, 0.18) : PFS * (y > 1.9 && y < 2.55 ? 0.72 : 1.0), vec3(n.x, 0.0, n.y)); }
    float B = dot(oo, rr), q = dot(oo, oo), tb = (-B + sqrt(max(B * B - a * (q - ${f((GRAND.pool.r1 - 0.34) ** 2)}), 0.0))) / a, D = B * B - a * (q - ${f((GRAND.pool.r0 + 0.34) ** 2)}); if (rr.x < -1e-4) tb = min(tb, (${f(GRAND.pool.c + 0.34)} - oo.x) / rr.x); if (rr.y < -1e-4) tb = min(tb, (${f(GRAND.pool.c + 0.34)} - oo.y) / rr.y); if (B < 0.0 && D > 0.0) tb = min(tb, max((-B - sqrt(D)) / a, 0.0)); vec2 n = -d / sqrt(a); pfAdd(pfBf(o.y + r.y * tb, -1.0, ${f(GRAND.pool.h)}, tb * al + 0.008), PFS * 0.95, vec3(n.x, 0.0, n.y));
  }
#ifndef PF_LO
  if (al < 0.21) { pfK = 1.0 - smoothstep(0.13, 0.21, al); for (int i = 0; i < 6; i++) { vec2 at = i < 2 ? vec2(${f(-GRAND.hon[0][1])}, i == 0 ? ${f(GRAND.hon[0][0])} : ${f(-GRAND.hon[0][0])}) : vec2((i & 1) == 0 ? 7.7 : -7.7, i < 4 ? 41.0 : -41.0); pfPost(o, r, at, al, nv, 0.0, 1.05, 1.42, 0.66, 11.6, 13.2, i < 9 ? PFS : PFB, 1.0); } pfK = 1.0; }   // 六根荣誉柱
  if (al < 0.21 && dot(pc, pc) < 56.0 + 900.0 * al * al && (tc > 0.0 || dot(o.xz, o.xz) < 56.0) && r.y * max(tc - 6.0, 0.0) < 6.0 + 40.0 * al) { pfK = 1.0 - smoothstep(0.13, 0.21, al);   // 石台：四根方尖碑、石碑、台子
    for (int i = 0; i < 4; i++) { vec2 at = vec2(i < 2 ? ${f(-MON.ob[0][1])} : ${f(MON.ob[0][1])}, (i & 1) == 0 ? ${f(MON.ob[0][0])} : ${f(MON.ob[1][0])}); pfPost(o, r, at, al, nv, 0.0, ${f(MON.obw)}, ${f(MONK.y + 1.15 * MONK.k)}, ${f(0.3 * MONK.k)}, ${f(MON.obh - 0.3)}, ${f(MON.obh - 0.15)}, PFS, 0.55); }
    pfSlab(o, r, vec2(${f(0.62 * MONK.k)}, ${f(-2.32 * MONK.k)}), vec2(${f(2 * MONK.k)}, ${f(2.32 * MONK.k)}), ${f(MON.st.y)}, al, nv, PFS * 0.92); pfSlab(o, r, vec2(${f(-MON.d)}, ${f(-MON.w)}), vec2(${f(MON.d)}, ${f(MON.w)}), ${f(MON.h)}, al, nv, PFS); pfK = 1.0;
  }
#endif
  if (al < 0.21 && b < 0.0) {   // 圆坛的两级台阶：贴着台脚的水洼里照得到一道石边
    float c = dot(o.xz, o.xz) - ${f(DAIS.ra * DAIS.ra)}, D = b * b - a * c; if (c > 0.0 && D > 0.0) { float t = (-b - sqrt(D)) / a, w = t * al + 0.01; vec2 h = (o.xz + d * t) * ${f(1 / DAIS.ra)}; pfAdd(pfBf(o.y + r.y * t, -1.0, ${f(DAIS.ha)}, w), PFS * 0.9, vec3(h.x, 0.0, h.y)); t += 0.62 / sqrt(a); w = t * al + 0.01; pfAdd(pfBf(o.y + r.y * t, ${f(DAIS.ha)}, ${f(DAIS.hb)}, w), PFS * 0.9, vec3(h.x, 0.0, h.y)); }
  }
  if (al < 0.21 && d.x > 1e-4) { pfK = 1.0 - smoothstep(0.13, 0.21, al);   // 大门：两根大柱、门框
    float t = (${f(-GATE.z)} - o.x) / d.x; float zg = o.z + r.z * t; if (t > 0.0 && abs(zg) < 17.0 + t * al * 1.3) { for (int i = 0; i < 2; i++) pfPost(o, r, vec2(${f(-GATE.z)}, i == 0 ? ${f(-GATE.X)} : ${f(GATE.X)}), al, nv, 0.0, 2.35, 2.9, 1.62, 26.0, 40.8, PFS, 1.12);
      float y = o.y + r.y * t, z = zg, wh = t * al * (0.25 + nv) + 0.03, wv = t * al + 0.03; if (y > ${f(GATE.yLeg)} - wv && y < ${f(GATE.yEnd)} + wv) { float ho = pfHole(y, ${f(GATE.leg)}, ${f(GATE.wide)}, ${f(GATE.yPin)}, ${f(GATE.yWide)}, ${f(GATE.yTop)}); pfAdd(pfBf(y, ${f(GATE.yLeg)}, ${f(GATE.yEnd)}, wv) * pfBf(z, -14.8, 14.8, wh) - pfBf(y, ${f(GATE.yLeg)}, ${f(GATE.yTop)}, wv) * pfBf(z, -ho, ho, wh), mix(PFB, PFS, smoothstep(37.5, 38.4, y)), vec3(-1.0, 0.0, 0.0)); } } pfK = 1.0;
  }
  else if (al < 0.21 && d.x < -1e-4 && o.x > ${f(-GATE.z)}) {   // 站在码头上回头看：水洼里也有大门
    float t = (${f(-GATE.z)} - o.x) / d.x, y = o.y + r.y * t, z = o.z + r.z * t, wh = t * al * (0.25 + nv) + 0.03, wv = t * al + 0.03; pfK = 1.0 - smoothstep(0.13, 0.21, al); for (int i = 0; i < 2; i++) pfPost(o, r, vec2(${f(-GATE.z)}, i == 0 ? ${f(-GATE.X)} : ${f(GATE.X)}), al, nv, 0.0, 2.35, 2.9, 1.62, 26.0, 40.8, PFS, 1.12);
    float ho = pfHole(y, ${f(GATE.leg)}, ${f(GATE.wide)}, ${f(GATE.yPin)}, ${f(GATE.yWide)}, ${f(GATE.yTop)}); pfAdd(pfBf(y, ${f(GATE.yLeg)}, ${f(GATE.yEnd)}, wv) * pfBf(z, -14.8, 14.8, wh) - pfBf(y, ${f(GATE.yLeg)}, ${f(GATE.yTop)}, wv) * pfBf(z, -ho, ho, wh), mix(PFB, PFS, smoothstep(37.5, 38.4, y)), vec3(1.0, 0.0, 0.0)); pfK = 1.0;
  }
  { float c = dot(o.xz, o.xz) - ${f(RING.r * RING.r)}, D = b * b - a * c; if (D > 0.0) { D = sqrt(D); if (c > 0.0 && b < 0.0) pfArc(o, r, (-b - D) / a, al, nv); if (-b + D > 0.0) pfArc(o, r, (-b + D) / a, al, nv); } }
  if (uFGlow > 0.01 && al < 0.21) for (int i = 0; i < ${LAMPS.length}; i++) {   // 码头那排灯：黄昏、夜里在湿地上拖出一条条光
    vec3 q = vec3(${f(-LAMPS[0][1])} + float(i) * ${f(LAMPS[0][1] - LAMPS[1][1])}, ${f(LAMP.drop + QYL)}, ${f(LAMPS[0][0] + LAMP.arm)}) - o; float t = max(dot(q.xz, d) / a, 0.0), w = t * al * (0.25 + nv) + 0.17, wv = t * al + 0.26, s = (q.x * d.y - q.z * d.x) / sqrt(a), y = r.y * t - q.y; glow += (1.0 - smoothstep(0.13, 0.21, al)) * vec3(1.0, 0.60, 0.25) * exp(-s * s / (w * w) - y * y / (wv * wv)) * (0.17 * 0.26) / (w * wv);
  }
  return pfAcc;
}
`;
const RADI = /* glsl */`
#if NUM_DIR_LIGHTS > 0
{ vec3 c = directionalLights[0].color, k = vec3(0.3, 0.59, 0.11); c /= max(dot(c, k), 1e-4); irradiance = mix(irradiance, dot(irradiance, k) * c, 0.42); }
#endif
#if defined( RE_IndirectSpecular )
{ vec3 r = reflect(-pfV, pfN), gl; r.y = max(r.y, 0.004) + pfR * pfR * 0.10; r = normalize(r); pfAm = (irradiance + iblIrradiance) * RECIPROCAL_PI; pfSunC = vec3(0.0); pfSunD = vec3(0.0, 1.0, 0.0);
#if NUM_DIR_LIGHTS > 0
  pfSunC = directionalLights[0].color * RECIPROCAL_PI * 0.75; pfSunD = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
#endif
  radiance *= 1.0 + 0.5 * pfWt + 1.7 * pfPd; float nv = clamp(dot(pfN, pfV), 0.0, 1.0), kr = max(pfPd, 1.0 - smoothstep(0.42, 0.62, nv));
#ifdef PF_LO
  kr = pfPd;   // 手机：只有水洼照得到建筑
#endif
  if (kr > 0.01) { vec4 h = pfRefl(vPf, r, pfR, nv, gl); radiance = mix(radiance, radiance * (1.0 - h.a) + h.rgb + gl * uFGlow * 9.0, kr); } }
#endif
`;

function material(ctx, U) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0 }); m.defines = { ...m.defines }; if (ctx.lo) m.defines.PF_LO = 1; else m.defines.PZ_OCC = 1;   // PZ_OCC＝夜里的火光、灯光算影子（lamp.js），手机不算
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTkP; varying vec3 vPf;').replace('#include <project_vertex>', '#include <project_vertex>\nvTkP = (modelMatrix * vec4(transformed, 1.0)).xyz; vPf = transformed;')
      .replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.split('shadowNormalBias').join('shadowNormalBias * 0.12'));   // 地是平的：影子的偏移可以很小，柱脚跟影子才接得起来
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON).replace('#include <color_fragment>', '#include <color_fragment>\n' + COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pfR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pfMt;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(pfN, 0.0)).xyz);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += pfE;')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + REFL)
      .replace('#include <lights_fragment_begin>', 'material.roughness = max(material.roughness, 0.21);\n' + THREE.ShaderChunk.lights_fragment_begin.split('directionalLightShadow.shadowBias').join('directionalLightShadow.shadowBias * 0.1') + '\nmaterial.roughness = max(pfR, 0.045);')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + RADI)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\nreflectedLight.indirectDiffuse += material.diffuseContribution * directionalLights[0].color * (0.055 * RECIPROCAL_PI);\n#endif\n{ float l = dot(reflectedLight.directSpecular, vec3(0.3, 0.59, 0.11)); reflectedLight.directSpecular *= (1.0 - 0.55 * smoothstep(0.65, 0.95, uFGlow)) * (1.0 / (1.0 + 1.25 * l) + 0.035); }\nreflectedLight.indirectDiffuse *= pfAO; reflectedLight.indirectSpecular *= mix(1.0, pfAO, 0.45);\nreflectedLight.directDiffuse *= 1.0 - 0.34 * uFDsk; reflectedLight.directSpecular *= mix(vec3(1.0), vec3(0.74, 0.56, 0.34), uFDsk); reflectedLight.indirectDiffuse *= 1.0 - 0.30 * uFDsk;\n#if NUM_DIR_LIGHTS > 0\n{ vec2 sa = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xz; float q = dot(-pfV.xz, sa) / max(length(pfV.xz) * length(sa), 1e-4), k = uFDsk * (1.0 - smoothstep(uFSd.x, uFSd.y, q)) * smoothstep(-0.1, 0.6, q) * (1.0 - smoothstep(0.35, 0.8, pfV.y)) * (1.0 - 0.7 * pfRim); vec3 g = mix(vec3(1.0), uFSc, k); reflectedLight.directDiffuse *= g; reflectedLight.indirectDiffuse *= g; reflectedLight.directSpecular *= g; reflectedLight.indirectSpecular *= g * g; }\n#endif\n');   // 黄昏：地面收暗，长长的影子和那道金光才跳得出来（原著的地比墙深）；离太阳的方向越远越沉、越红（原著左边暗红、右边金黄）
  };
  m.customProgramCacheKey = () => 'pzfloor9p' + (ctx.lo ? 'l' : ''); return ctx.nightLit ? ctx.nightLit(m, 'pzNk(vTkP, 1.0)', '0.5') : m;
}

// 形状：一个圆（切 192 段，跟外圈大石板的缝对齐）＋码头一片长方形
function shape() {
  const P = [0, 0.02, 0], I = []; for (let i = 0; i < RIM_N; i++) { const a = (i / RIM_N) * TAU; P.push(Math.cos(a) * RO, 0.02, Math.sin(a) * RO); I.push(0, 1 + ((i + 1) % RIM_N), 1 + i); }
  const b = P.length / 3, x0 = QX0, x1 = QX0 + QY.len, y = QYL; P.push(x0, y, -QH, x1, y, -QH, x1, y, QH, x0, y, QH); I.push(b, b + 2, b + 1, b, b + 3, b + 2);
  const g = new THREE.BufferGeometry(), N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
}

// 四种粗细的云斑，一张 256 见方、左右上下接得起来的小图：红 5 格、绿 7 格、蓝 13 格、透明 31 格
function noiseMap() {
  const N = 256, D = new Uint8Array(N * N * 4), h = (x, y, s) => { let v = Math.imul(x * 374761393 + y * 668265263 + s * 974634777, 1274126177); v ^= v >>> 13; v = Math.imul(v, 1103515245); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }, q = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  [5, 7, 13, 31].forEach((c, k) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (const [m, a] of [[1, 0.78], [2, 0.22]]) { const n = c * m, u = (x / N) * n, w = (y / N) * n, i = Math.floor(u), j = Math.floor(w), e = q(u - i), g = q(w - j), i1 = (i + 1) % n, j1 = (j + 1) % n, s = k * 9 + m; v += a * ((h(i, j, s) * (1 - e) + h(i1, j, s) * e) * (1 - g) + (h(i, j1, s) * (1 - e) + h(i1, j1, s) * e) * g); } D[(y * N + x) * 4 + k] = Math.round(v * 255); } });
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function plazaFloor(ctx) {
  const base = ctx.texBase || new URL('./textures/', import.meta.url).href, px = (c) => { const t = new THREE.DataTexture(new Uint8Array(c), 1, 1); t.needsUpdate = true; return t; };
  const U = { tFA: { value: px([180, 180, 178, 255]) }, tFN: { value: px([128, 128, 180, 255]) }, tFAo: { value: px([255, 255, 255, 255]) }, tFZ: { value: noiseMap() }, uFT: { value: 0 }, uFGlow: { value: ctx.glow || 0 }, uFDsk: { value: 0 }, uFSd: { value: new THREE.Vector2(0.80, 0.985) }, uFSc: { value: new THREE.Vector3(0.80, 0.60, 0.56) }, uFPx: { value: 1 }, uRp: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, -99, 0)) } };
  const load = (name, k, rep) => plazaTex(base + name, ctx, rep ? 1024 : 512).then((t) => { if (!t) return false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(ctx.lo ? 4 : 8, ctx.renderer ? ctx.renderer.capabilities.getMaxAnisotropy() : 8); t.needsUpdate = true; if (ctx.renderer) ctx.renderer.initTexture(t); U[k].value = t; return true; });
  const mesh = new THREE.Mesh(shape(), material(ctx, U)); mesh.position.set(PZ.x, PZ.y, PZ.z); mesh.receiveShadow = true; mesh.name = 'plaza-floor'; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  return { mesh, uniforms: U, ready: Promise.all([load('pz_f_a.webp', 'tFA', true), load('pz_f_n.webp', 'tFN', true), load('pz_fl.webp', 'tFAo', false)]), update(t, w, d) { U.uFT.value = t % 3600; U.uFGlow.value = w; U.uFDsk.value = d; } };
}
