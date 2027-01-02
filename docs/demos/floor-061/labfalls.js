// labfalls.js — 第 61 层 迷宮島的瀑布、水潭、溪流、水雾（2026-12-26 整座重建）
//   两道 126 米的大瀑布从塔身第 ±2 间的出水口冲下来 → 塔脚的水潭 → 两条二十几米宽的河→ 一层层跌下四道悬崖 → 流进大湖
//   怎么做才像真的水（给以后的人）：
//   ① 贴图照「掉了几秒」去读，不照几米：水越掉越快，水丝就自己越拉越长。落下照真的重量加空气阻力算（最快约每秒 30 米），所以大瀑布看起来是慢慢落的，才显得大
//   ② 贴图是几百万颗水珠撒出来的（isle_src/bake/lw_water.py）：水束、箭头形的水团、细水珠三样，照落到哪里换着比例混 → 出口是一整片光滑的水，往下才撕开、散掉
//   ③ 大瀑布不是一片平板，是一根弯出来的半圆筒：只画朝外那面，站哪里都只叠一层；越靠轮廓水越薄，所以边是碎的
//   ④ 小瀑布照网格真正的高度，一小步一小步让水往下滑、往外跳，所以是贴着石壁的；碰到石头会让开
//   ⑤ 水潭、溪、雾要知道地多高：把地形和石头从正上方拍一张高度图（tH），水边、石头边的白沫和雾的软边都查它
//   ⑥ 光自己算：太阳、天光每一格跟着场景走（换时段、慢慢换时间都对），塔挡住太阳的地方会暗；夜里只剩月光，不会自己发亮
//   叫画次数：远的那份 1 次；近的那份 6 次（石头、水面、瀑布、水珠、雾画到小图、小图贴回来）
import * as THREE from 'three';
import { mouths, mouthW, FORD, streamAt, TW, AX, FALL, LV, onRing, toAxis, streamD, slice, labH, pools, nearRoad, rivW } from './labplan.js';
import { labLandTop } from './labland.js';
import * as LF from './lodfade.js';   // 换远近模型时慢慢渐变

const { min, max, abs, floor, round, hypot, sin, cos, exp, sqrt, PI } = Math, TAU = PI * 2;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dice = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const at = (r, sd, off = 0) => onRing(r, streamD(r, sd) + off / r);   // 沿着溪：离塔中心 r 米、往旁边偏 off 米
const VT = 32, GR = 9.8, dropY = (t) => (VT * VT / GR) * Math.log(Math.cosh(GR * t / VT)), dropT = (y) => (VT / GR) * Math.acosh(exp(y * GR / (VT * VT)));   // 掉 t 秒落几米、落 y 米要几秒（VT＝最快每秒几米）
const LAND_R = 185, LIP = 166.1;   // 大瀑布落在离塔中心几米、石槽的唇在哪（塔那边 labtower.js：槽底 G+124.6、两边石沿顶 G+126.9、唇伸到 165.6～165.9）

// 各时段：skyH / skyZ＝水面照到的天（贴地平线 / 高处），跟湖水（water.js 的 LOOK）同一组；teal＝厚的水透出来的颜色；bow＝彩虹多浓；灰＝光的颜色收掉几成（夜里月光很蓝，白水照单全收会像蓝色灯管）
const LOOK = { day: ['#CFE1EF', '#6F9FD2', '#3A93A3', 1, 0], dusk: ['#F6B071', '#83434A', '#4A5F66', 0.25, 0.18], night: ['#2D3D5E', '#131C31', '#23475C', 0, 0.40] };

// ───────── 着色器共用 ─────────
const LIGHT = /* glsl */`
uniform vec3 uSunD, uSunC, uSkyC, uGndC, uSkyH, uSkyZ, uTeal; uniform vec4 uTW; uniform float uT;
// 塔挡不挡得到太阳：从这一点往太阳走，会不会撞到那根大圆柱（0＝整个在影子里）
float towerSun(vec3 p) { vec2 q = p.xz - uTW.xy, l = uSunD.xz; float ll = max(dot(l, l), 1e-5), b = -dot(q, l) / ll; if (b < 0.0) return 1.0; vec2 c = q + l * b; float up = p.y + uSunD.y * b; return max(smoothstep(uTW.z - 5.0, uTW.z + 3.0, length(c)), smoothstep(uTW.w - 30.0, uTW.w, up)); }
vec3 skyL(float ny) { return mix(uGndC, uSkyC, 0.5 + 0.5 * ny); }
`, FOGV = /* glsl */`
#include <fog_pars_vertex>
`, OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;`;   // 颜色先乘好透明度再交出去（material.premultipliedAlpha），反光、白沫、透明的水才能放在同一次画

// ───────── 往下掉的水 ─────────
const FALL_VS = LIGHT + FOGV + /* glsl */`
attribute vec2 aU; attribute vec4 aK; varying vec3 vP, vN; varying vec2 vU; varying vec4 vK; varying float vS;
void main() { vP = position; vN = normal; vU = aU; vK = aK; vS = towerSun(position); vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const FALL_FS = LIGHT + /* glsl */`
#include <fog_pars_fragment>
uniform sampler2D tF, tM; uniform vec4 uPh; varying vec3 vP, vN; varying vec2 vU; varying vec4 vK; varying float vS;   // vU＝横着几米、掉了几秒；vK＝落到几成、靠边几成、随机、水有几成（碰到石头变少）；uPh＝各层贴图现在走到哪
void main() {
  vec3 V = cameraPosition - vP; float d = length(V); V /= d; vec3 N = normalize(vN); float nv = dot(N, V), big = step(50.0, vK.z), f = vK.x, sd = fract(vK.z * 0.37), t = vU.y;
  vec4 w = texture2D(tM, vec2(vU.x / 23.0 + sd, t * 0.21 - uPh.z)); float push = (w.b - 0.5) * (0.6 + 2.2 * f * big), u = vU.x + push;
  vec4 a = texture2D(tF, vec2(u / 8.0 + sd, t / 1.6 - uPh.x)), b = texture2D(tF, vec2(u / 17.0 - sd + 0.03 * dot(V.xz, vec2(N.z, -N.x)), t / 3.1 - uPh.y + 0.10 * w.b));
  float br = mix(smoothstep(0.0, 0.16, f), smoothstep(0.02, 0.30, f), big), pulse = 0.62 + 0.80 * smoothstep(0.30, 0.72, w.b), low = smoothstep(0.30, 1.0, f) * big;   // br＝撕开了几成、low＝散成水珠几成
  float torn = a.r * mix(0.95, 0.42, low) + (b.g * 1.05 + a.g * 0.55) * mix(0.55, 1.05, big) + a.b * mix(0.25, 0.75, low) + b.r * 0.22, den = mix(0.95 + 0.28 * (a.r - 0.4) + 0.2 * (b.r - 0.4), torn * pulse, br);
  float e = abs(vK.y) + (w.r - 0.55) * mix(0.35, 0.9, f) + (b.r - 0.4) * 0.30 * br; den *= mix(1.0, 1.18, f * big) * smoothstep(1.02, mix(0.86, mix(0.42, 0.52, big), f), e); den *= mix(smoothstep(0.10, 0.60, vK.w + (a.r - 0.4) * 0.5), 1.0, big);
  den *= mix(1.0, smoothstep(1.04, 0.86, abs(vK.y) + 0.30 * (a.b + b.r - 0.5)), br * big); float path = smoothstep(0.02 + 0.22 * br * b.r, mix(0.30, 0.80, f * big), nv), al = 1.0 - exp(-pow(max(den, 0.0), 1.35) * mix(3.4, mix(2.6, 1.9, low), br) * path); al *= smoothstep(0.0, 0.03, f + big * 0.03) * smoothstep(1.0, 0.965, f) ; al = min(al, 0.97); if (al < 0.025) discard;
  // 颜色：密的地方白、薄的地方透出一点青；向着太阳看会亮
  vec3 tg = normalize(vec3(N.z, 0.0, -N.x) + 1e-5); vec3 Nb = normalize(N + tg * (a.r - b.r) * 0.55); float df = clamp(dot(Nb, uSunD) * 0.62 + 0.38, 0.0, 1.0), bk = max(-dot(V, uSunD), 0.0); bk = pow(bk, 5.0) * (1.0 - 0.55 * al);
  float cre = mix(1.0, 0.52 + 0.62 * smoothstep(0.10, 1.10, den), br); vec3 li = skyL(0.35 + 0.5 * Nb.y) * 1.15 + uSunC * (vS * (0.80 * df + 1.35 * bk));
  vec3 wh = li * mix(vec3(0.70, 0.86, 0.90), vec3(0.93, 0.96, 0.97), smoothstep(0.15, 0.85, den)) * cre;
  float gl = (1.0 - br) * big; if (gl > 0.0) { float F = 0.04 + 0.96 * pow(1.0 - max(nv, 0.0), 4.0); vec3 g = uTeal * li * (0.60 + 0.72 * a.r) + mix(uSkyH, uSkyZ, 0.35) * (F * 0.8 + 0.22 * smoothstep(0.45, 0.95, a.r)); wh = mix(wh, g, gl * 0.82); }   // 刚离开石头：一整片厚厚的、发青的水
  gl_FragColor = vec4(wh, al);` + OUT + '}';

// ───────── 水面（水潭、溪、流进湖里那一片）─────────
const SURF_VS = LIGHT + FOGV + /* glsl */`
attribute vec4 aF, aS; varying vec3 vP; varying vec4 vF, vS; varying float vL;   // aF＝往哪流（x、z，每秒几米）、几成白沫、离落水的地方几米；aS＝横着几米、沿着溪几米、是不是水潭、岸边收掉几成
void main() { vP = position; vF = aF; vS = aS; vL = towerSun(position); vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const GROUND = /* glsl */`
uniform sampler2D tH; uniform vec4 uAx;
float groundY(vec2 p, float lod) { vec2 q = p - uTW.xy; float s = dot(q, uAx.xy), t = q.y * uAx.x - q.x * uAx.y, v = clamp((abs(t) - 60.0) / 285.0, 0.012, 0.988) * 0.5 + (t < 0.0 ? 0.0 : 0.5); return textureLod(tH, vec2((s - 150.0) / 550.0, v), lod).r + 60.0; }
`;
const SURF_FS = LIGHT + GROUND + /* glsl */`
#include <fog_pars_fragment>
uniform sampler2D tF, tS; uniform vec4 uPh, uPw; varying vec3 vP; varying vec4 vF, vS; varying float vL;
void main() {
  float dep = vP.y - groundY(vP.xz, 0.0), lake = smoothstep(0.0, 0.9, -vS.z); if (dep < 0.0) discard; dep = mix(dep, min(dep, 0.35), min(lake * 4.0, 1.0));
  vec3 V = cameraPosition - vP; float d = length(V); V /= d; vec2 p = vP.xz, fl = vF.xy; float c1 = uPw.x, c2 = uPw.y, k = abs(c1 * 2.0 - 1.0);   // 顺着水流推两份贴图，轮流淡入淡出 → 看得出往哪流、又不会越拉越长
  vec3 s = mix(texture2D(tS, (p - fl * (c1 - 0.5) * 1.9) / 4.3).rgb, texture2D(tS, (p - fl * (c2 - 0.5) * 1.9) / 4.3 + 0.37).rgb, k); vec2 rp = (s.gb - 0.5) * 2.0;
#ifndef LITE
  vec3 s2 = mix(texture2D(tS, (p.yx - fl.yx * (c1 - 0.5) * 1.9) / 1.35 + 0.6).rgb, texture2D(tS, (p.yx - fl.yx * (c2 - 0.5) * 1.9) / 1.35 + 0.13).rgb, k); s.r = max(s.r, 0.62 * s2.r); rp += (s2.bg - 0.5) * 1.2 * smoothstep(60.0, 10.0, d);
#endif
  float pool = clamp(vS.z, 0.0, 1.0), spd = length(fl), di = vF.w; vec2 rd = fl / max(spd, 0.05);
  float st = texture2D(tF, vec2(vS.x / 7.0 + 0.04 * rp.x, vS.y / 15.0 - uPh.w)).r * (1.0 - pool);   // 溪里拖长的水线
  float ph = di * 1.7 - uPw.z + 2.2 * rp.x + 9.0 * texture2D(tS, p / 47.0).r + 4.0 * texture2D(tS, p / 19.0 + 0.3).g, am = pool * exp(-di / 7.5) * smoothstep(1.0, 4.0, di) * (1.0 - lake); rp = rp * (0.13 + 0.10 * min(spd, 2.5)) + rd * cos(ph) * am * 0.11 + vec2(0.10 * (st - 0.4));
  vec3 N = normalize(vec3(-rp.x, 1.0, -rp.y)); float cv = max(dot(N, V), 0.02), F = 0.02 + 0.98 * pow(1.0 - cv, 5.0);
  // 水里：浅的清、看得到底；深一点偏青
  vec3 li = skyL(1.0) + uSunC * (vL * max(uSunD.y, 0.05)); float ab = 1.0 - exp(-dep * (0.90 + 0.30 / max(V.y, 0.25))), aB = ab * 0.76;   /* 半米深就看得出水色，水潭中间是蓝绿色 */ vec3 col = uTeal * li * (0.85 + 0.35 * s.r * ab);
  // 照到的天；反射的方向打到塔身就是石头的颜色
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.01; vec3 rc = mix(uSkyH, uSkyZ, pow(clamp(R.y, 0.0, 1.0), 0.55)) * mix(0.42, 1.0, smoothstep(0.0, 0.42, R.y)); { vec2 q = p - uTW.xy; float A = dot(R.xz, R.xz) + 1e-5, B = dot(q, R.xz), C = dot(q, q) - uTW.z * uTW.z, D = B * B - A * C; float hit = B < 0.0 ? smoothstep(0.0, 15000.0, D) : 0.0; if (hit > 0.0) { float tt = (-B - sqrt(max(D, 0.0))) / A; vec2 n = normalize(q + R.xz * tt); vec3 stn = vec3(0.34, 0.33, 0.31) * (skyL(0.0) + uSunC * max(dot(vec3(n.x, 0.0, n.y), uSunD), 0.0)); rc = mix(rc, stn, 0.42 * hit * smoothstep(420.0, 330.0, vP.y + R.y * tt)); } }
  vec3 H = normalize(V + uSunD); float sp = pow(max(dot(N, H), 0.0), 320.0) * 9.0 * vL; vec3 rf = rc * F + uSunC * sp * (0.05 + F);
  // 白沫：落水的地方、水边、石头边、急的地方
  float edge = smoothstep(0.30, 0.03, dep) * (0.16 + 0.16 * min(spd, 2.0)), ring = am * smoothstep(0.55, 1.0, sin(ph)) * 0.16, cov = clamp(vF.z * (0.80 + 0.35 * st) + edge + ring + (st - 0.36) * 0.85 * smoothstep(0.4, 1.4, spd), 0.0, 1.0);
  float th = 1.0 - cov, lace = s.r + 0.16 * st, fm = smoothstep(th - 0.06, th + 0.52, lace * 1.1 + 0.50 * cov) * smoothstep(0.02, 0.22, cov); fm = min(fm, 0.93); vec3 fc = li * (0.70 + 0.28 * s.r) * vec3(0.90, 0.95, 0.97);
  float al = 1.0 - (1.0 - aB) * (1.0 - F); vec3 c = col * aB * (1.0 - F) + rf; al *= 1.0 - lake; c *= 1.0 - lake; c = mix(c, fc, fm); al = mix(al, 1.0, fm); float so = smoothstep(0.0, 0.09, dep) * vS.w; al *= so; if (al < 0.012) discard;
  gl_FragColor = vec4(c * so / al, al);` + OUT + '}';

// ───────── 水珠：每一片是「一把水珠」，不是一颗，也不是一条线 ─────────
const DROP_VS = LIGHT + FOGV + /* glsl */`
attribute vec4 iA, iB, iC; uniform float uPx; varying vec2 vQ, vR; varying vec4 vC; varying float vD;   // vD＝看得出一颗颗几成；iA＝从哪里（x、y、z）、哪一种（0 从大瀑布边上甩出来、1 落水溅起来、2 飘在空中）；iB＝四个随机；iC＝往外的方向（x、z）、多大、几秒一轮
void main() {
  float T = fract(uT / iC.w + iB.w), t = T * iC.w, k = 1.0, sz = 1.0; vec2 n = iC.xy, tg = vec2(-n.y, n.x); vec3 p = iA.xyz, v = vec3(0.0, -1.0, 0.0);
  if (iA.w < 0.5) { float y = 104.49 * log(cosh(0.30625 * t)), f = y / 126.0, x = iB.x * 2.0 - 1.0; float hw = 5.2 + 4.0 * pow(f, 1.3), q = sign(x) * pow(abs(x), 0.45), out0 = 18.9 * (1.0 - exp(-0.12 * t)) / 0.521; p.xz += tg * (q * hw * (1.0 + 0.10 * iB.y)) + n * (out0 + (1.2 + 4.0 * f) * sqrt(max(1.0 - q * q, 0.0)) + 0.6 + 2.4 * iB.z * f); p.y -= y; sz = mix(0.45, 1.5, f) * (0.6 + 0.8 * iB.y); v.y = -32.0 * tanh(0.30625 * t); k = smoothstep(0.05, 0.22, f) * smoothstep(1.0, 0.94, f) * 0.46; sz *= 1.3; }
  else if (iA.w < 1.5) { float an = (iB.x - 0.5) * 5.2, up = sqrt(9.0 * iC.z) * (0.35 + 0.95 * iB.y * iB.y), hv = iC.z * (0.20 + 0.75 * iB.z), life = 2.0 * up / 9.8; t = T * iC.w; float q = t / life; vec2 dr = n * cos(an) + tg * sin(an); p.xz += dr * (hv * t) + tg * ((iB.z - 0.5) * iC.z * 0.9) + n * ((iB.y - 0.5) * iC.z * 0.4); p.y += up * t - 4.9 * t * t; v = vec3(dr.x * hv, up - 9.8 * t, dr.y * hv); sz = iC.z * (0.050 + 0.105 * min(q, 1.0)) * (0.6 + 0.8 * iB.x); k = smoothstep(0.0, 0.10, q) * smoothstep(1.02, 0.55, q) * 0.85; }
  else { float a = 6.2832 * T; p += vec3(sin(a + iB.x * 40.0), 0.6 * sin(a * 2.0 + iB.y * 40.0), cos(a + iB.z * 40.0)) * (1.2 + 2.0 * iB.x); p.y -= 2.4 * (T - 0.5); sz = 0.5 + 0.9 * iB.y; k = sin(3.14159 * T) * 0.13; v = vec3(0.3, -0.6, 0.2); }
  vec4 mv = viewMatrix * vec4(p, 1.0); float z = max(-mv.z, 0.3), mn = z * uPx * 1.6, r = max(sz, mn); k *= min(1.0, sz * sz / (r * r) * 1.6) * smoothstep(2.0, 7.0, z); vD = smoothstep(12.0, 60.0, r / (z * uPx));
  vec2 dv = (mat3(viewMatrix) * v).xy; float ln = length(dv); dv = ln > 1e-3 ? dv / ln : vec2(0.0, 1.0); float str = 1.0 + min(ln * 0.018, 0.55); vec2 c = position.xy; mv.xy += dv * (c.y * r * str) + vec2(dv.y, -dv.x) * (c.x * r); vQ = c; vR = iB.xy * 7.0 + c * (0.075 + 0.05 * iB.z) * (0.7 + 0.9 * min(sz, 2.0));
  vec3 V = normalize(cameraPosition - p); float s = towerSun(p); vC = vec4(skyL(0.6) * 1.15 + uSunC * s * (0.45 + 1.7 * pow(max(-dot(V, uSunD), 0.0), 5.0)), k); vec4 mvPosition = mv; gl_Position = k > 0.004 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
#include <fog_vertex>
}`;
const DROP_FS = /* glsl */`
#include <fog_pars_fragment>
uniform sampler2D tM; varying vec2 vQ, vR; varying vec4 vC; varying float vD;
void main() { float r = length(vQ); if (r > 1.0) discard; float g = texture2D(tM, vR).g, e = 1.0 - r * r, a = (0.80 * smoothstep(0.05 + 0.50 * r, 0.85 + 0.45 * r, g + 0.10) * e * vD + mix(0.22, 0.06, vD) * e * e) * vC.w; if (a < 0.02) discard; gl_FragColor = vec4(vC.rgb * vec3(0.92, 0.96, 0.98), a);` + OUT + '}';

// ───────── 水雾 ─────────
const MIST_VS = LIGHT + FOGV + /* glsl */`
attribute vec4 iA, iB, iC; varying vec2 vQ, vR, vY; varying vec3 vP, vD; varying vec4 vC; varying float vS;   // iA＝从哪里、多大；iB＝随机、几秒一轮、飘多远、升多高；iC＝往外的方向（x、z）、多浓、画在小图的第几格（0～2）
void main() {
  float T = fract(uT / iB.y + iB.x), a = iB.x * 51.0; vec2 tg = vec2(-iC.y, iC.x); vec3 p = iA.xyz; p.xz += (iC.xy * (0.25 + 0.75 * fract(iB.x * 7.1)) + tg * (fract(iB.x * 13.7) - 0.5) * 1.35) * iB.z * T; p.y += iB.w * T * (0.4 + 0.6 * fract(iB.x * 3.3)); float sz = iA.w * (0.55 + 0.75 * T);
  vec4 mv = viewMatrix * vec4(p, 1.0); float dc = length(mv.xyz); vec2 c = position.xy; mv.xy += c * sz; vec3 rx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), ry = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vP = p + (rx * c.x + ry * c.y) * sz; vD = vP - cameraPosition; vQ = c; float an = a + (T - 0.5) * 0.7, co = cos(an), si = sin(an); vR = mat2(co, si, -si, co) * c * 0.21 + iB.x * vec2(3.7, 9.1);
  float k = iC.z * smoothstep(0.0, 0.18, T) * smoothstep(1.0, 0.45, T) * smoothstep(sz * 0.35, sz * 1.3 + 4.0, dc); vS = sz; vC = vec4(skyL(0.7) * 1.05, towerSun(p)); vC.w = floor(vC.w * 63.0) + k * 0.99; vec4 mvPosition = mv; gl_Position = k > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); vY = gl_Position.yw; gl_Position.y = (gl_Position.y + (2.0 * iC.w - 2.0) * gl_Position.w) / 3.0;
#include <fog_vertex>
}`;
const MIST_FS = LIGHT + GROUND + /* glsl */`
#include <fog_pars_fragment>
uniform sampler2D tM; uniform float uBow; varying vec2 vQ, vR, vY; varying vec3 vP, vD; varying vec4 vC; varying float vS;
void main() {
  float r = length(vQ); if (r > 1.0 || abs(vY.x) > vY.y) discard; float s = floor(vC.w) / 63.0, k = fract(vC.w), n = texture2D(tM, vR + vec2(0.0, -uT * 0.006)).r * 0.62 + texture2D(tM, vR * 2.3 - vec2(uT * 0.009, 0.0)).r * 0.38, a = k * pow(max(1.0 - r, 0.0), 1.35) * 1.25 * smoothstep(0.36, 0.80, n + 0.20 - 0.35 * r); if (a < 0.003) discard;
  float hi = vP.y - groundY(vP.xz, vS > 5.0 ? 3.5 : 2.0), rr = length(vP.xz - uTW.xy) - uTW.z - 8.0 * clamp(1.0 - (vP.y - 92.45) / 40.0, 0.0, 1.0); a *= smoothstep(-0.2, 0.32 * vS, hi) * smoothstep(0.0, 6.0, rr); if (a < 0.003) discard;   // 靠近地、石头、塔身慢慢变薄，才不会有一条切线
  vec3 D = normalize(vD); float mu = dot(D, uSunD), pg = 0.42 + 2.3 * pow(max(mu, 0.0), 6.0) + 0.25 * mu * mu; vec3 c = (vC.rgb * (0.70 + 0.55 * n) + uSunC * (s * pg * (0.45 + 0.85 * n))) * vec3(0.96, 1.0, 1.03);
  float an = degrees(acos(clamp(-mu, -1.0, 1.0))), q = (an - 40.2) / 2.3; if (uBow > 0.0 && q > -0.6 && q < 1.6) { vec3 b = vec3(exp(-pow((q - 0.98) * 2.9, 2.0)), exp(-pow((q - 0.58) * 2.9, 2.0)), exp(-pow((q - 0.18) * 2.9, 2.0))); c += b * uSunC * (uBow * s * 0.42); a = min(1.0, a * (1.0 + 0.35 * max(b.r, max(b.g, b.b)) * uBow * s)); }   // 淡彩虹：背着太阳看，离正对面 40～42.5 度那一圈
  gl_FragColor = vec4(c, a);` + OUT + '}';

// 雾本来就糊，直接用整个萤幕的精细度画要 6～10 毫秒（一团叠一团）；先画到六分之一大小的图上，再用每道瀑布前面一片看不见的板子把那一块贴回来：板子会被前面的树、石头挡住，后面的不会
const PLATE_VS = /* glsl */`
#include <fog_pars_vertex>
attribute vec4 iA, iB; varying vec4 vQ;   // iA＝在哪、多大；iB.x＝读小图的第几格
void main() { vec4 mvPosition = viewMatrix * vec4(iA.xyz, 1.0); float z = -mvPosition.z, q = max(z - iA.w * 0.42, min(z, 1.2)); mvPosition.xyz *= q / max(z, 0.1); mvPosition.xy += position.xy * iA.w * (q / max(z, 0.1)) * vec2(1.15, 1.0); if (z < -iA.w) mvPosition.z = 1.0; gl_Position = projectionMatrix * mvPosition; vQ = vec4(gl_Position.xyw, iB.x);
#include <fog_vertex>
}`;
const PLATE_FS = /* glsl */`uniform sampler2D tMist; uniform float uOn, uRow; varying vec4 vQ; void main() { vec2 u = vQ.xy / vQ.z * 0.5 + 0.5; float hh = 0.6 / uRow; u.y = (clamp(u.y, hh, 1.0 - hh) + vQ.w) / 3.0; vec4 c = texture2D(tMist, u); float a = (c.a - 0.050) / 0.950; if (uOn < 0.5 || a < 0.004) discard; gl_FragColor = vec4(c.rgb / c.a, a);   // 淡到看不出来的地方整个跳过：大片半透明最费显卡
 
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a; }`;

// ───────── 远的那份：一条条细细会动的白线＋脚下一点雾，一次画完 ─────────
const FAR_VS = LIGHT + FOGV + /* glsl */`
attribute vec4 aK, aW; varying vec4 vK; varying vec3 vC; varying float vFd; uniform float uPx;   // aK＝横（-1～1）、掉了几秒、落到几成、哪一种（0～1 水、2 雾）；aW＝往旁边的方向（x、z）、半宽、随机
void main() { vec3 p = position; vK = aK; float dc = length(cameraPosition - p), hw = max(aW.z, dc * uPx * 0.9); vFd = smoothstep(2500.0, 3400.0, dc); vec4 mvPosition; if (aK.w > 1.5) { mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xy += aK.xy * aW.z; } else { p.xz += aW.xy * (aK.x * hw); mvPosition = viewMatrix * vec4(p, 1.0); }
  vK.w += fract(aW.w) * 0.49; float s = towerSun(p + vec3(0.0, 1.0, 0.0)); vec3 V = normalize(cameraPosition - p); vC = skyL(0.4) * 1.1 + uSunC * s * (0.52 + 1.2 * pow(max(-dot(V, uSunD), 0.0), 5.0)); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const FAR_FS = /* glsl */`
#include <fog_pars_fragment>
uniform float uT; uniform vec3 uTeal; varying vec4 vK; varying vec3 vC; varying float vFd; float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); } float n1(float x) { float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
void main() { float a, sd = fract(vK.w) * 90.0; vec3 cc = vec3(0.90, 0.95, 0.97); if (vK.w > 0.75 && vK.w < 1.5) { a = smoothstep(1.0, 0.86, abs(vK.x)) * 0.86; cc = uTeal * 0.78; } else if (vK.w > 1.5) { float r = length(vK.xy); a = smoothstep(1.0, 0.0, r) * (0.26 + 0.10 * sin(uT * 0.35 + sd)); } else { float x = vK.x, q = vK.y - mod(uT, 600.0); float n = n1(q * 1.7 + sd) * 0.55 + n1(q * 4.3 + sd + x * 1.5) * 0.45; n = smoothstep(0.18, 0.82, n); a = smoothstep(1.0, 0.35, abs(x) + 0.35 * (n - 0.5)) * mix(0.92, 0.45 + 0.60 * n, smoothstep(0.0, 0.3, vK.z)) * smoothstep(1.0, 0.95, vK.z); }
  a *= 1.0 - 0.78 * vFd; if (a < 0.004) discard; gl_FragColor = vec4(vC * cc * (1.0 - 0.35 * vFd), a);` + OUT + '}';

export const WATER = { GROUND, LOOK, FALL_VS, FALL_FS, SURF_VS, SURF_FS, DROP_VS, DROP_FS, MIST_VS, MIST_FS, PLATE_VS, PLATE_FS, FAR_VS, FAR_FS, dropY, dropT };   // 針葉島的瀑布（confall.js）用同一套水

// ───────── 近的那份要用的形状（纯计算）：另外一条线先算好（geow.js 的 labrock）；没有的话主程式一小段一小段自己算 ─────────
//   top(x, z)＝网格画出来的地多高；lo＝手机。回 { fg 瀑布, sg 水面, rg 石头, DA 水珠, MA 雾, PLATE / PG 贴回来的雾, solids 挡人的, wetP 深水, info 检查用 }
const geo = (A, idx) => { const g = new THREE.BufferGeometry(); for (const [k, a, n] of A) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); return g; };
export function* fallsNear(top, lo) {
    const PO = pools(), pool = (sd, j) => PO.find((p) => p.sd === sd && p.j === j), solids = [], H = (r, sd, off = 0) => { const [x, z] = at(r, sd, off); return top(x, z) ?? labH(x, z); }, rnd = dice(6161);

    // ① 量：沿着两条溪，地多高 → 哪里是崖、水面多高
    const RUN = {}; for (const sd of [-1, 1]) {
      const r0 = 172, dr = 0.5, n = round((720 - r0) / dr), g = new Float32Array(n), gA = (r) => { const u = cl((r - r0) / dr, 0, n - 1.001), i = floor(u); return mix(g[i], g[i + 1], u - i); }; for (let i = 0; i < n; i++) { g[i] = H(r0 + i * dr, sd); if (i % 20 === 0) yield; }
      let end = r0; for (let i = 0; i < n; i++) if (g[i] > 0.05) end = r0 + i * dr;   // 水边（湖面 0 米）
      const falls = []; let from = 205; for (let j = 0; j < 4; j++) {   // 一道道悬崖：从上一段的平地往外走，第一次掉超过 1.5 米的地方＝崖口；掉到底＝崖脚
        const p = pool(sd, j + 1), yb = p ? p.y : 0.35, stop = p ? p.r : end; let r = from; while (r < stop && gA(r) - gA(r + 3) < 2.6) r += 0.5; let q = r + 2; while (q < stop + 4 && gA(q) > yb - 0.1) q += 0.5; falls.push({ lip: r, foot: q, yb, p }); from = q + 8;
      }
      const seg = []; for (let j = 0; j < 5; j++) {   // 每一段水面：水潭 → 下一道崖口（最后一段到湖边）
        if (j === 4) { const f = falls[3].foot; seg.push({ sd, j, c: f + 1, R: 5, p: null, a: f - 2, b: f + 3, lev: [[f - 2, 0.14], [f + 0.5, 0.16], [f + 3, 0.18]], wl: 0.10 }); continue; }   // 最后一道直接落进湖里
        const p = pool(sd, j), c = p ? p.r : falls[j - 1].foot + 2, R = p ? p.R : 5, a = max(170.5, c - R - 4), b = j < 4 ? falls[j].lip + 1.4 : end + 1; if (b - a < 3) { seg.push(null); continue; }
        let out = -1e9; for (let r = c + R * 0.5; r < min(c + R + 7, b - 2); r += 1) out = max(out, gA(r)); let rim = 1e9; if (p) for (let k = 0; k < 20; k++) { const th = (k / 20) * TAU, u = cos(th), v = sin(th); if (abs(v) < 0.74) continue; let h = -1e9; for (let e = 0.80; e < 1.40; e += 0.08) h = max(h, H(c + u * R * e, sd, p.o + v * R * e)); rim = min(rim, h); yield; }
        const N = max(3, round((b - a) / (lo ? 3.0 : 2.1))), lev = [], wl = p ? max(min(p.y, rim - 0.06, out + 0.95), H(c, sd) + 0.5) : gA(c) + 0.4; let L = wl;
        for (let i = 0; i <= N; i++) { const r = a + ((b - a) * i) / N, inP = r < c + R * 0.8; let bank = 1e9; if (j < 4 && r > falls[j].lip - 0.2 && lev.length) { lev.push([r, lev[lev.length - 1][1] - 0.01]); continue; } if (!inP) for (const q of [-1, 1]) { let h = -1e9; for (const o of [-0.5, 1, 2.5, 4]) h = max(h, H(r, sd, q * (rivW(r) + o))); bank = min(bank, h); } if (!inP) { const w = max(gA(r) + 0.20, min(L, gA(r) + 0.55, bank - 0.06)); L = mix(L, w, 0.55); L = max(L, gA(r) + 0.16); } lev.push([r, max(L, j === 4 ? 0.10 : -9)]); yield; }
        seg.push({ sd, j, c, R, p, a, b, lev, wl }); }
      RUN[sd] = { gA, falls, seg, end }; }

    // ② 石头：瀑布脚下、水潭边、溪里
    const ROCK = [], put = (r, sd, off, s, sink = 0.35, wetY = -1e9) => { const [x, z] = at(r, sd, off); if (nearRoad(x, z, s * 1.05 + 0.4) || hypot(H(r + 1.2, sd, off) - H(r - 1.2, sd, off), H(r, sd, off + 1.2) - H(r, sd, off - 1.2)) > 2.0) return; /* 门前大广场的两头就在水潭边：石头不压到石板上 */ ROCK.push({ x, z, s, y: H(r, sd, off) - s * sink, sd, wetY }); };
    for (const sd of [-1, 1]) { const { falls, seg } = RUN[sd];
      for (const [a, q, s] of [[-2.6, 0.93, 1.9], [-1.9, 1.02, 1.2], [-1.4, 0.98, 0.8], [-0.95, 1.04, 1.0], [-0.62, 1.00, 1.5], [0.58, 1.01, 0.8], [0.9, 1.03, 1.6], [1.25, 0.99, 2.1], [1.7, 0.98, 1.0], [2.05, 1.03, 1.5], [2.35, 0.95, 2.4], [2.75, 1.04, 1.1], [-2.95, 0.62, 1.7], [3.0, 0.52, 1.3]]) { const S = seg[0], e = q + (rnd() - 0.5) * 0.06; put(max(171, S.c + cos(a * sd) * S.R * e), sd, S.p.o + sin(a * sd) * S.R * e, s * (0.85 + 0.3 * rnd()), 0.35, S.wl); }
      falls.forEach((F, j) => { F.hw = rivW(F.lip) * [0.90, 0.98, 0.84, 0.94][(j + (sd > 0 ? 2 : 0)) % 4]; F.rocks = []; const n = 3 + ((j + (sd > 0 ? 1 : 0)) % 2); for (let k = 0; k < n; k++) { const f = 0.10 + 0.55 * rnd(), o = (((k + 0.5) / n) * 2 - 1 + (rnd() - 0.5) * 0.36) * F.hw * 0.88, s = 0.9 + 1.2 * rnd(); F.rocks.push([o, f, s]); }
        const S = seg[j + 1], wl = S ? S.wl : 0.1; for (let k = 0; k < 13; k++) { const q = k % 2 ? 1 : -1, e = 0.10 + 1.02 * rnd(); put(F.foot + rnd() * 3.6 - 0.8, sd, q * (F.hw * e + 0.4), (0.55 + 1.5 * rnd() * rnd()) * (e > 0.85 ? 1.3 : 1), 0.35, wl); } });
      { const F = falls[3], n = 11; for (let k = 0; k < n; k++) { const o = (((k + 0.5) / n) * 2 - 1 + (rnd() - 0.5) * 0.12) * (F.hw + 2.5), s = 1.1 + 1.7 * rnd(); put(F.foot - 2.6 + 2.8 * rnd(), sd, o, s, 0.42, 1.2); if (rnd() < 0.7) put(F.foot - 1.0 + 2.6 * rnd(), sd, o + (rnd() - 0.5) * 3.4, 0.6 + 0.7 * rnd(), 0.30, 1.0); } }   /* 水帘脚：一排大小不一的石头，把崖脚那条直线打散 */
      { const M = mouths()[sd]; for (let k = 0; k < 16; k++) { const q = k % 2 ? 1 : -1, r = M.r0 + 1 + (k < 8 ? 9 : 34) * rnd(), w = mouthW(r, sd); put(r, sd, q * (w - 3.5 + 7 * rnd() * rnd()), (k < 8 ? 1.5 : 0.6) + 1.7 * rnd() * rnd(), 0.30, 0.25); } }   /* 河口两边、水帘脚旁边 */
      for (const S of seg) if (S) for (let r = S.c + S.R + 2; r < S.b - 3; r += 5 + 8 * rnd()) { const q = rnd() < 0.5 ? -1 : 1, e = rnd(); put(r, sd, q * (0.6 + (rivW(r) - 1) * sqrt(e)), 0.5 + 1.3 * rnd() ** 2.0, 0.42, H(r, sd) + 0.5); }
      for (const S of seg) if (S) for (const q of [-1, 1]) for (let r = S.c - S.R * 0.6; r < S.b - 2; r += 2.6 + 5.2 * rnd()) { const e = abs(r - S.c), w = max(rivW(r), e < S.R ? sqrt(S.R * S.R - e * e) + q * (S.p ? S.p.o : 0) : 0), k = 1 + floor(2.4 * rnd()); for (let i = 0; i < k; i++) put(r + (rnd() - 0.5) * 2.4, sd, q * (w - 0.6 + 3.6 * rnd()), 0.35 + (i ? 0.5 : 1.15) * rnd() ** 1.5, 0.50, S.wl - 0.3); } }   /* 沿着两岸：一颗大的旁边几颗小的，半埋在石滩里 */

    // ③ 小瀑布：每一条直线自己往下滑、往外跳
    const FP = [], FU = [], FK = [], FI = [], sheet = (rows, cols, fn) => { const b = FP.length / 3; for (let i = 0; i <= rows; i++) for (let k = 0; k <= cols; k++) { const v = fn(i, k); FP.push(...v[0]); FU.push(...v[1]); FK.push(...v[2]); } for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) { const p = b + i * (cols + 1) + k, q = p + cols + 1; FI.push(p, q, p + 1, p + 1, q, q + 1); } };
    const FEET = []; for (const sd of [-1, 1]) for (let j = 0; j < 4; j++) {
      const F = RUN[sd].falls[j], S = RUN[sd].seg[j], S1 = RUN[sd].seg[j + 1], yb = S1 ? S1.wl : 0.1, C = lo ? 10 : 20, Rw = lo ? 12 : 22, cols = [], ed = 1 - 3.4 / F.hw, y0 = S ? S.lev[S.lev.length - 1][1] : RUN[sd].gA(F.lip) + 0.4; let tEnd = 0, rEnd = 0;
      for (let k = 0; k <= C; k++) { const v = (k / C) * 2 - 1, o0 = v * F.hw, wob = 0.5 * sin(v * 5 + j * 2 + sd); let r = F.lip - 1.6, y = y0 + 0.03, vr = 2.0 + 0.5 * (1 - v * v), vy = 0, t = 0; const L = [[r, y, 0, o0]], dt = 0.06;
        for (let n = 0; n < 160 && y > yb - 0.15; n++) { const yp = y; vy -= GR * dt; vr *= 0.992; vy *= 1 - 0.018; r += vr * dt; y += vy * dt; t += dt; const f = cl((y0 - y) / max(y0 - yb, 1)), o = o0 * (1 + 0.05 * f) + wob * f, gy = H(r, sd, o) + mix(0.10, 0.50, 1 - v * v); if (y < gy) { y = min(gy, yp); const sl = cl((H(r - 0.4, sd, o) - H(r + 0.4, sd, o)) / 0.8, 0, 6), sp = min(hypot(vr, vy) * 0.97, 15), k2 = 1 / hypot(1, sl); vr = max(1.3, sp * k2); vy = -sp * k2 * sl; } L.push([r, y, t, o]); if (r > F.foot + 5) break; } if (L.length < 2) L.push([r + 0.6, min(y, yb) - 0.2, 0.06, o0]);
        const len = [0]; for (let i = 1; i < L.length; i++) len.push(len[i - 1] + hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); const row = []; let q = 0; for (let i = 0; i <= Rw; i++) { const s = (len[len.length - 1] * i) / Rw; while (q < len.length - 2 && len[q + 1] < s) q++; const e = cl((s - len[q]) / max(1e-6, len[q + 1] - len[q])), A = L[q], B = L[min(q + 1, L.length - 1)]; row.push([0, 1, 2, 3].map((m) => mix(A[m], B[m], e))); } cols.push(row); if (abs(v) < 0.3) { tEnd = max(tEnd, t); rEnd = max(rEnd, r); } yield; }
      const seed = 1.7 + j * 3.1 + (sd > 0 ? 17 : 0); sheet(Rw, C, (i, k) => { const [r, y, t, o] = cols[k][i], [x, z] = at(r, sd, o), f = i / Rw, v = (k / C) * 2 - 1; let m = 1; for (const [ro, rf, rs] of F.rocks) { const e = f - rf, w = rs * (1.05 - 1.5 * max(e, 0)); if (e > -0.045 && w > 0) m = min(m, ss(0.45, 1.25, abs(o - ro * (1 + 0.05 * f)) / w)); } return [[x, y, z], [o, t], [f, cl((abs(v) - ed) / (1 - ed)) * (v < 0 ? -1 : 1), seed, m]]; });   /* 水帘很宽：只有最旁边三米多慢慢变薄、碎开，中间一样密 */
      FEET.push({ sd, j: j + 1, r: rEnd, y: yb, hw: F.hw, h: y0 - yb }); }

    // ④ 两道大瀑布：弯出来的半圆筒
    const TE = {}; for (const sd of [-1, 1]) { const S = RUN[sd].seg[0], yb = S.wl - 0.25, te = TE[sd] = dropT(FALL.y - yb), a = AX.a + sd * FALL.d, nx = cos(a), nz = sin(a), C = lo ? 12 : 20, Rw = lo ? 26 : 40, r1 = LIP;
      sheet(Rw, C, (i, k) => { const v = (k / C) * 2 - 1, q = i - 2, t = q < 0 ? q * 0.55 : te * (q / (Rw - 2)) ** 0.92, y = q < 0 ? 0 : dropY(t), f = y / (FALL.y - yb), th = v * 1.75, hw = 7.1 - 1.8 * ss(0, 1.2, t) + 4.6 * f ** 1.3, dp = mix(0.55, 6.0, f ** 0.8), r = q < 0 ? r1 + q * 8 : r1 + ((LAND_R - r1) * (1 - exp(-0.12 * t))) / (1 - exp(-0.12 * te)), off = sin(th) / sin(1.5708) * hw, out = dp * (cos(th) - 0.35) * (q < 0 ? 0.3 : 1);
        return [[TW.x + nx * (r + out) - nz * off, FALL.y + 0.55 - y - (q < 0 ? 0 : 0.35 * ss(0, 0.5, t)) - 0.25 * v * v * (1 - f), TW.z + nz * (r + out) + nx * off], [v * 7.2, max(t, q * 0.18) + 0.4], [f, v, 100 + sd * 0.7, 1]]; }); yield; }
    const fg = geo([['position', FP, 3], ['aU', FU, 2], ['aK', FK, 4]], FI); fg.computeVertexNormals(); { const p = fg.attributes.position, n = fg.attributes.normal; let w = 0; for (let i = 0; i < p.count; i++) w += (p.getX(i) - TW.x) * n.getX(i) + (p.getZ(i) - TW.z) * n.getZ(i); if (w < 0) { const ix = fg.index.array; for (let i = 0; i < ix.length; i += 3) { const q = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = q; } fg.computeVertexNormals(); } } yield;

    // ⑤ 水面：水潭和溪接成一整条；最后在湖面上散开一片
    const SP = [], SF = [], SS = [], SI = [], C = lo ? 8 : 16; for (const sd of [-1, 1]) for (const S of RUN[sd].seg) { if (!S) continue;
      const fo = S.j ? FEET.find((q) => q.sd === sd && q.j === S.j) : null, ft = fo ? fo.r : LAND_R, fw = fo ? fo.hw * 0.90 : 8, rows = S.lev.map(([r, y]) => [r, y, 0]); if (S.j === 4) { const e = S.b; rows.length = Math.max(2, rows.length); for (let k = 1; k <= 7; k++) rows.push([e + k * 3.2, 0.18, k / 7]); }
      const b0 = SP.length / 3; rows.forEach(([r, y, fan], i) => { const e = abs(r - S.c), pw = e < S.R + 4 ? sqrt((S.R + 4) ** 2 - e * e) + abs(S.p ? S.p.o : 0) : 0, hw = S.j === 4 ? rivW(r) + 1 + 9 * fan : max(pw, (rivW(r) + 3.2) * ss(S.a - 1, S.a + 9, r) + 10 * fan), inP = ss(S.R + 5, S.R - 2, r - S.c) * (S.p ? 1 : 0), nxt = rows[min(i + 1, rows.length - 1)], pre = rows[max(i - 1, 0)], sl = cl((pre[1] - nxt[1]) / max(0.5, nxt[0] - pre[0]), 0, 0.6);
        for (let k = 0; k <= C; k++) { const v = (k / C) * 2 - 1, off = v * hw, [x, z] = at(r, sd, off), [x2, z2] = at(r + 0.5, sd, off), dl = hypot(x2 - x, z2 - z), sp = (1.5 + 4 * sl) * (1 - 0.6 * v * v), [x3, z3] = at(r, sd, off + 0.5), tl = hypot(x3 - x, z3 - z), ex = max(0, abs(off) - fw) * (off < 0 ? -1 : 1), dr = r - ft, di = max(0.01, hypot(ex, dr)) /* 离水帘落下的那一条线几米 */, ax = ((x2 - x) / dl) * (dr / di) + ((x3 - x) / tl) * (ex / di), az = ((z2 - z) / dl) * (dr / di) + ((z3 - z) / tl) * (ex / di), rs = 2.6 * exp(-di / 9), fx = mix(((x2 - x) / dl) * sp, ax * rs + ((x2 - x) / dl) * 0.35, inP), fz = mix(((z2 - z) / dl) * sp, az * rs + ((z2 - z) / dl) * 0.35, inP), lipF = S.j < 4 ? ss(S.b - 7, S.b, r) * 0.45 : 0, big = S.j ? 1 : 1.9, land = exp(-((max(0, di - (S.j ? 1.8 : 4)) / (3.0 * big)) ** 1.4));
          SP.push(x, y - (fan ? 0 : 0.30 * ss(0.8, 1, abs(v))), z); SF.push(fx, fz, cl(0.98 * land + 0.22 * exp(-di / (6 * big)) + lipF + 0.9 * sl + (fan ? 0.80 * (1 - fan) ** 0.6 * (1 - v * v) + 0.20 : 0)), di); SS.push(off, r, fan ? -fan : inP, fan ? (1 - fan * fan) * (1 - v ** 4) : (i === rows.length - 1 && S.j < 4 ? 0 : 1) * ss(1, 0.86, abs(v))); }
        if (i) for (let k = 0; k < C; k++) { const p = b0 + (i - 1) * (C + 1) + k, q = p + C + 1; SI.push(p, p + 1, q, p + 1, q + 1, q); } }); yield; }
    const sg = geo([['position', SP, 3], ['aF', SF, 4], ['aS', SS, 4]], SI);

    // 石头做成一个网格：底下湿湿的发黑、上面长青苔
    const RP = [], RN = [], RC = [], cW = new THREE.Color('#4A4B47'), cD = new THREE.Color('#A29C8E'), cM = new THREE.Color('#66743F'), cc = new THREE.Color(); const ICO = [1, 2].map((q) => new THREE.IcosahedronGeometry(1, q)), KEY = new Map();
    for (const o of ROCK) { const g = ICO[o.s > 1.3 && !lo ? 1 : 0].attributes.position, sx = 1 + 0.35 * rnd(), sy = 0.66 + 0.25 * rnd(), sz = 1, ro = rnd() * TAU, ca = cos(ro), sa = sin(ro), CUT = Array.from({ length: 11 }, (_, i) => { const a = rnd() * TAU, u = i ? rnd() * 1.7 - 0.7 : 0.94, q = sqrt(max(0, 1 - u * u)); return [q * cos(a), u, q * sin(a), i ? 0.46 + 0.36 * rnd() : 0.52 + 0.2 * rnd()]; }), b = RP.length, vs = []; KEY.clear();
      for (let i = 0; i < g.count; i++) { let x = g.getX(i), y = g.getY(i), z = g.getZ(i); for (const [a, c, e, h] of CUT) { const d = x * a + y * c + z * e - h; if (d > 0) { x -= a * d; y -= c * d; z -= e * d; } } const w = 1; x *= sx * w * o.s; y *= sy * w * o.s; z *= sz * w * o.s; vs.push([x * ca - z * sa, y, x * sa + z * ca]); }   // 用几个平面切一颗球：有棱有角、又不是方块
      for (let i = 0; i < vs.length; i += 3) { const [A, B, D] = [vs[i], vs[i + 1], vs[i + 2]], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = D[0] - A[0], wy = D[1] - A[1], wz = D[2] - A[2], n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx]; for (const v of [A, B, D]) { KEY.set(v, n); } }
      for (const v of vs) { const m = KEY.get(v), l = hypot(...m) || 1, ny = m[1] / l, Y = o.y + o.s * 0.5 + v[1]; RP.push(o.x + v[0], Y, o.z + v[2]); RN.push(m[0] / l, ny, m[2] / l); const we = 1 - ss(0.15, 0.75, Y - o.wetY), mo = ss(0.35, 0.8, ny + 0.25 * sin(v[0] * 5 + v[2] * 4)) * (1 - 0.75 * we); cc.copy(cD).lerp(cM, 0.62 * mo).lerp(cW, 0.85 * we); RC.push(cc.r, cc.g, cc.b); } void b; yield; }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(RN, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(RC, 3)); rg.setAttribute('aPave', new THREE.BufferAttribute(new Uint8Array(RP.length / 3), 1)); rg.setAttribute('aRock', new THREE.BufferAttribute(new Uint8Array(RP.length / 3).fill(3), 1));
    for (const o of ROCK) if (o.s > 0.7) solids.push({ x: o.x, z: o.z, r: o.s * 1.45, h: { x: o.x, z: o.z, w: o.s * 1.9, d: o.s * 1.9, yaw: 0, top: o.y + o.s * 1.3 } });
    yield;

    // ⑥ 水珠、雾
    const PLATE = [], PG = [], DA = [[], [], []], MA = [[], [], []], half = lo ? 0.5 : 1, drop = (o, k, dir, s, life) => { DA[0].push(...o, k); DA[1].push(rnd(), rnd(), rnd(), rnd()); DA[2].push(dir[0], dir[1], s, life); }, puff = (o, s, life, go, up, dir, k, y) => { MA[0].push(...o, s); MA[1].push(rnd(), life, go, up); MA[2].push(dir[0], dir[1], k, y); };
    for (const sd of [-1, 1]) { const S = RUN[sd].seg[0], a = AX.a + sd * FALL.d, n = [cos(a), sin(a)], [x0, z0] = onRing(LIP, sd * FALL.d), [lx, lz] = onRing(LAND_R + 1.5, sd * FALL.d), y = S.wl;
      for (let i = 0; i < 280 * half; i++) drop([x0, FALL.y, z0], 0, n, 1, TE[sd]); for (let i = 0; i < 470 * half; i++) { const o = (rnd() - 0.5) * 13; drop([lx - n[1] * o, y - 0.1, lz + n[0] * o], 1, n, 4.2 + 4.2 * rnd(), 1.5 + 1.1 * rnd()); } for (let i = 0; i < 70 * half; i++) { const u = rnd() * TAU, q = 5 + 17 * sqrt(rnd()); drop([lx + n[0] * 6 + cos(u) * q, y + 1.5 + 9 * rnd() ** 1.6, lz + n[1] * 6 + sin(u) * q], 2, n, 1, 5 + 5 * rnd()); }
      for (let i = 0; i < 22 * half; i++) { const o = (rnd() - 0.5) * 12, b = i % 3; puff([lx - n[1] * o + n[0] * b, y + 1 + b * 2.5, lz + n[0] * o + n[1] * b], 9 + 7 * rnd() + b * 3, 9 + 6 * rnd(), 15 + 10 * rnd(), 7 + 16 * rnd(), n, 0.27, 0); }
      for (let i = 0; i < 4 * half; i++) puff([lx + n[0] * 5, y + 10 + 8 * i, lz + n[1] * 5], 22 + 7 * rnd(), 22 + 9 * rnd(), 28, 18 + 12 * rnd(), n, 0.22, 0); PLATE.push(lx + n[0] * 10, y + 16, lz + n[1] * 10, 33); PG.push(0, 0, 0, 0); }
    for (const F of FEET) { const d = streamD(F.r, F.sd), a = AX.a + d, n = [cos(a), sin(a)], [x, z] = at(F.r + 0.6, F.sd), k = cl(F.h / 20, 0.4, 1.1); for (let i = 0; i < 26 * F.hw * half; i++) { const o = (rnd() - 0.5) * 2.05 * F.hw; drop([x - n[1] * o, F.y - 0.05, z + n[0] * o], 1, n, (1.7 + 2.1 * rnd()) * k, 0.85 + 0.6 * rnd()); } for (let i = 0; i < 11 * half; i++) { const o = (rnd() - 0.5) * 1.7 * F.hw; puff([x + n[0] - n[1] * o, F.y + 0.8 + (i % 5) * 0.6, z + n[1] + n[0] * o], (4.8 + 3.0 * rnd()) * k, 6 + 4 * rnd(), 4.5, 5 + 3 * rnd(), n, 0.38, 1 + (F.j & 1)); } PLATE.push(x + n[0] * 2, F.y + 5, z + n[1] * 2, 14 + F.hw); PG.push(1 + (F.j & 1), 0, 0, 0); }
    const wetP = []; for (const sd of [-1, 1]) for (const S of RUN[sd].seg) if (S && S.p) wetP.push([S.p.x, S.p.z, S.R * (S.j ? 0.60 : 0.66)]);
    const F32 = (a) => new Float32Array(a), info = { 石头: ROCK.length, 瀑布脚: FEET.map((F) => { const [x, z] = at(F.r, F.sd); return [F.sd, F.j, +x.toFixed(1), +F.y.toFixed(1), +z.toFixed(1), +F.h.toFixed(1)]; }), 水面: [-1, 1].map((sd) => RUN[sd].seg.map((S) => S && [+S.wl.toFixed(2), +S.lev[S.lev.length - 1][1].toFixed(2)])), 崖: [-1, 1].map((sd) => RUN[sd].falls.map((F) => [F.lip, F.foot])) };
    return { fg, sg, rg, DA: DA.map(F32), MA: MA.map(F32), PLATE: F32(PLATE), PG: F32(PG), solids, wetP, info };
}

export function buildLabFalls(ctx) {
  let landTop = null; const ford = (x, z) => { const [e, sd, r] = streamAt(x, z), q = r - mouths()[sd].r0; if (q < FORD[0] - 3 || q > FORD[1] + 3 || e > mouthW(r, sd) + 16) return null; if (!landTop) landTop = labLandTop(ctx.land().geometry.attributes.position); const y = landTop(x, z); return y !== null && y > -0.66 && y < 0.34 ? y : null; };   // 河口的浅滩：水深到膝盖，踩着走得过去（湖里别处不行）
  const { scene, camera, renderer, sun, TK, lo } = ctx, hemi = scene.children.find((o) => o.isHemisphereLight) || { color: new THREE.Color(1, 1, 1), groundColor: new THREE.Color(1, 1, 1), intensity: 1 };
  const col = () => ({ value: new THREE.Color() }), U = { uT: { value: 0 }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: col(), uSkyC: col(), uGndC: col(), uSkyH: col(), uSkyZ: col(), uTeal: col(), uTW: { value: new THREE.Vector4(TW.x, TW.z, TW.r, ctx.ceil || TW.ceil) }, uAx: { value: new THREE.Vector4(AX.ca, AX.sa, 0, 0) }, uPh: { value: new THREE.Vector4() }, uPw: { value: new THREE.Vector4() }, uPx: { value: 0.001 }, uBow: { value: 0 }, tF: { value: null }, tS: { value: null }, tM: { value: null }, tH: { value: null } };
  const mat = (name, vs, fs, o = {}) => { const m = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, premultipliedAlpha: true, fog: true, defines: lo ? { LITE: 1 } : {}, ...o }); m.name = name; return m; };
  const mesh = (g, m, order, mir) => { const o = new THREE.Mesh(g, m); o.name = m.name; o.renderOrder = order; o.matrixAutoUpdate = false; if (!mir) o.userData.noMirror = true; g.computeBoundingSphere(); return o; };
  const PO = pools(), pool = (sd, j) => PO.find((p) => p.sd === sd && p.j === j);

  // ───── 远的：开网页时做（照图纸的算式估高度，不用等网格）─────
  let far; {
    const P = [], K = [], W = [], I = [], strip = (pts, hw, seed) => {   // pts＝[[x, y, z, 往旁边 x, z, 掉了几秒], …]
      pts.forEach(([x, y, z, tx, tz, t], i) => { const b = P.length / 3, f = i / (pts.length - 1); for (const q of [-1, 0, 1]) { P.push(x, y, z); K.push(q, t, f, 0); W.push(tx, tz, hw * (0.85 + 0.4 * f), seed); } if (i) for (const q of [0, 1]) I.push(b - 3 + q, b + q, b - 2 + q, b - 2 + q, b + q, b + 1 + q); }); };
    const puff = (x, y, z, s, seed) => { const b = P.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, z); K.push(u, v, 0, 2); W.push(0, 0, s, seed); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    for (const sd of [-1, 1]) {
      const d = sd * FALL.d, a = AX.a + d, tx = -sin(a), tz = cos(a), L = [], TE = dropT(FALL.y - pool(sd, 0).y); for (let i = 0; i <= 18; i++) { const t = (i / 18) * TE, [x, z] = onRing(LIP + (LAND_R - LIP) * (1 - exp(-0.12 * t)) / (1 - exp(-0.12 * TE)) + 1, d); L.push([x, FALL.y - dropY(t), z, tx, tz, t]); } strip(L, 6.6, sd * 0.31 + 0.5);
      for (let i = 0; i < 4; i++) { const [x, z] = onRing(LAND_R + 3 + 3 * i, d + (i - 1.5) * 0.035); puff(x, pool(sd, 0).y + 6 + 3 * (i % 2), z, 15, i * 0.23 + 0.1); }
      for (let j = 0; j < 4; j++) { let r = pool(sd, j + 1)?.r ?? 0, g; if (!r) { r = 540; for (let n = 0; n < 6; n++) { g = slice(streamD(r, sd)); r = g.c[j] + g.w[j] + 5; } } const Q = []; for (let i = 0; i <= 10; i++) { const q = r - (pool(sd, j + 1) ? 11 : 4) - (10 - i) * 1.15, [x, z] = at(q, sd), [x2, z2] = at(q, sd, 1); Q.push([x, max(labH(x, z), j === 3 ? -0.6 : LV[j + 1] - 1) + 0.9, z, x2 - x, z2 - z, i * 0.22]); } strip(Q, rivW(r) * 0.84, j * 0.2 + sd * 0.05 + 0.1); for (const e of [-0.5, 0.5]) { const [x, z] = at(r + 1, sd, e * rivW(r)); puff(x, LV[j + 1] + 4, z, 11, j * 0.17 + e * 0.2 + 0.1); } }
    }
    for (const sd of [-1, 1]) for (let j = 0; j < 5; j++) { const p = pool(sd, j), r0 = p ? p.r - 6 : 0; if (!p) continue; let e = 1e9; const g = slice(streamD(p.r, sd)); e = j < 4 ? g.c[j] - g.w[j] - 1 : g.S + 4; const n = max(2, round((e - r0) / 11)), L = []; for (let i = 0; i <= n; i++) { const q = r0 + ((e - r0) * i) / n, [x, z] = at(q, sd), [x2, z2] = at(q, sd, 1); L.push([x, max(0.25, min(p.y + 0.25, labH(x, z) + 0.8)), z, x2 - x, z2 - z, i]); } const b = P.length / 3; L.forEach(([x, y, z, tx, tz], i) => { for (const q of [-1, 0, 1]) { P.push(x, y, z); K.push(q, i / n, 0, 1); W.push(tx, tz, rivW(r0) * 0.96, 0.1); } if (i) for (const q of [0, 1]) { const c = b + i * 3; I.push(c - 3 + q, c + q, c - 2 + q, c - 2 + q, c + q, c + 1 + q); } }); }
    far = mesh(geo([['position', P, 3], ['aK', K, 4], ['aW', W, 4]], I), mat('迷宮島远处的瀑布', FAR_VS, FAR_FS, { side: THREE.DoubleSide }), 3, true); scene.add(far);
  }

  // ───── 近的：第一次走近才做 ─────
  const solids = []; let near = null, wetP = PO.map((p) => [p.x, p.z, p.R * (p.j ? 0.60 : 0.66)]), info = {};
  ctx.near(900, async () => {
    const rest = ctx.rest;
    const BASE = new URL('./textures/', import.meta.url).href, loader = new THREE.TextureLoader(), load = async (n, an) => { const t = await loader.loadAsync(BASE + n + '.jpg'); if (t.image.decode) await t.image.decode().catch(() => {}); await new Promise((r) => setTimeout(r, 0)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = lo ? 2 : an; if (renderer.initTexture) renderer.initTexture(t); return t; };
    const TX = Promise.all([load('lw_fall', 4), load('lw_surf', 4), load('lw_mist', 1)]);
    const D = await ctx.shape('labrock', 'falls', () => fallsNear(labLandTop(ctx.land().geometry.attributes.position), lo)), { fg, sg, rg, PLATE, PG } = D; solids.push(...D.solids);
    const rocks = mesh(rg, ctx.land().material, 0, false); rocks.name = '迷宮島溪边的石头'; rocks.castShadow = rocks.receiveShadow = true; await rest();
    const quad = (n, A) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n === 3 ? [0, 2, 0, -1.7320508, -1, 0, 1.7320508, -1, 0] : [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); if (n === 4) g.setIndex([0, 1, 2, 0, 2, 3]); A.forEach((a, i) => g.setAttribute('i' + 'ABC'[i], new THREE.InstancedBufferAttribute(new Float32Array(a), 4))); g.instanceCount = A[0].length / 4; return g; };
    const dg = quad(3, D.DA), mg = quad(4, D.MA);

    // ⑦ 高度图：地形＋石头从正上方拍一张（左右两条溪各占一半）
    const rt = new THREE.WebGLRenderTarget(lo ? 512 : 1024, lo ? 512 : 1024, { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
    { const mt = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTW: U.uTW, uAx: U.uAx, uSd: { value: 1 } }, vertexShader: 'uniform vec4 uTW, uAx; uniform float uSd; varying float vY; void main() { vec2 q = position.xz - uTW.xy; float s = dot(q, uAx.xy), t = q.y * uAx.x - q.x * uAx.y; vY = position.y; gl_Position = vec4((s - 150.0) / 550.0 * 2.0 - 1.0, (uSd * t - 60.0) / 285.0 * 2.0 - 1.0, -position.y / 1000.0, 1.0); }', fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vY - 60.0, 0.0, 0.0, 1.0); }' }), sc = new THREE.Scene(), cam = new THREE.Camera(), two = [ctx.land().geometry, rg].map((g) => { const m = new THREE.Mesh(g, mt); m.frustumCulled = false; sc.add(m); return m; });
      await rest(); await ctx.compile(sc, cam, sc);
      const shot = (sd, k) => { const r0 = renderer.getRenderTarget(), ac = renderer.autoClear, cc0 = renderer.getClearColor(new THREE.Color()), ca0 = renderer.getClearAlpha(), sm = renderer.shadowMap.needsUpdate, sz = rt.width; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color().setRGB(-85, 0, 0, THREE.LinearSRGBColorSpace), 1); renderer.autoClear = false; if (sd < 0 && !k) renderer.clear(); two.forEach((m, i) => { m.visible = i === k; });
        mt.uniforms.uSd.value = sd; rt.viewport.set(0, sd > 0 ? sz / 2 : 0, sz, sz / 2); renderer.setRenderTarget(rt); renderer.render(sc, cam); rt.viewport.set(0, 0, sz, sz); renderer.setRenderTarget(r0); renderer.autoClear = ac; renderer.setClearColor(cc0, ca0); renderer.shadowMap.needsUpdate = sm; };
      for (const sd of [-1, 1]) for (const k of [0, 1]) { shot(sd, k); await rest(); }   /* 左右、地和石头分四格拍：挤在同一格会多画 42 万个三角形 */ mt.dispose(); }
    U.tH.value = rt.texture; [U.tF.value, U.tS.value, U.tM.value] = await TX;

    const mist = mesh(mg, mat('迷宮島的水雾', MIST_VS, MIST_FS), 0, false), MS = new THREE.Scene(), MR = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), UP = { tMist: { value: MR.texture }, uOn: { value: 1 }, uRow: { value: 100 } }, plate = mesh(quad(4, [PLATE, PG]), mat('迷宮島贴回去的水雾', PLATE_VS, PLATE_FS), 6, false), c0 = new THREE.Color(); Object.assign(plate.material.uniforms, UP); mist.frustumCulled = false; MS.add(mist);
    plate.onBeforeRender = (r, sc, cam) => {   // 跟主画面用同一个镜头、同一刻，转头时雾才不会慢一拍；湖面倒影那一趟不画
      UP.uOn.value = cam === camera ? 1 : 0; if (cam !== camera) return; r.getDrawingBufferSize(siz); const w = max(8, round(siz.x / 6)), h = max(8, round(siz.y / 6)); if (MR.width !== w || MR.height !== h * 3) MR.setSize(w, h * 3); UP.uRow.value = h;
      const rt0 = r.getRenderTarget(), ac = r.autoClear, a0 = r.getClearAlpha(), au = r.shadowMap.autoUpdate, nu = r.shadowMap.needsUpdate; r.getClearColor(c0); MS.fog = sc.fog; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.setRenderTarget(MR); r.setClearColor(0x000000, 0); r.autoClear = true; r.render(MS, cam); r.setRenderTarget(rt0); r.setClearColor(c0, a0); r.autoClear = ac; r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = nu; };
    const g = new THREE.Group(); g.name = '迷宮島的水'; g.add(rocks, mesh(sg, mat('迷宮島的溪和水潭', SURF_VS, SURF_FS), 3, false), mesh(fg, mat('迷宮島的瀑布', FALL_VS, FALL_FS), 4, true), mesh(dg, mat('迷宮島的水珠', DROP_VS, DROP_FS), 5, false), plate);
    for (const o of g.children.slice(3)) o.frustumCulled = false;
    if (ctx.gi) ctx.gi(rocks); MS.fog = scene.fog; await ctx.compile(g); await ctx.compile(MS, camera, MS); near = g; g.visible = false; scene.add(g); if (ctx.dirty) ctx.dirty();
    wetP = D.wetP;
    info = { 三角形: [...g.children, mist].map((o) => [o.name, round((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.geometry.instanceCount && o.geometry.instanceCount < 1e6 ? o.geometry.instanceCount : 1))]), ...D.info };
  });

  // ───── 每一格 ─────
  let day = '', grey = 0; const v = new THREE.Vector3(), cA = new THREE.Color(), siz = new THREE.Vector2(), one = (t) => t - floor(t);
  // 站在这里听到的水声（sound.js 一秒问四次）：f 瀑布、r 河，各多大（0～1）、从哪边来（世界座标）。两道大瀑布几百米外还隐隐听得到，八道小的走近才有
  const HF = pools().map((p) => [p.x, p.z, p.y, p.j ? 20 : 126, p.j ? 0.62 : 1, p.j ? 17 : 44]), HR = []; for (const sd of [-1, 1]) for (let r = 196; r < 640; r += 11) { const a = streamD(r, sd); if (r < slice(a).S - 4) { const [p, q] = onRing(r, a); HR.push([p, q, labH(p, q), rivW(r)]); } }
  const hear = (x, y, z) => { let f = 0, a = 0, b = 0, n = 0, r = 0, u = 0, w = 0; for (const [p, q, h, H, g, R] of HF) { const e = hypot(p - x, q - z, max(0, h - y, y - h - H)), k = g / (1 + (e / R) ** 1.7); f = 1 - (1 - f) * (1 - k); a += p * k; b += q * k; n += k; } for (const [p, q, h, V] of HR) { const e = hypot(max(0, hypot(p - x, q - z) - V * 0.8), max(0, y - h - 3)), k = 0.7 / (1 + (e / 13) ** 1.7); if (k > r) { r = k; u = p; w = q; } } return { f, fx: a / n, fz: b / n, r, rx: u, rz: w }; };
  return {
    hear, solids, deck: ford, wet: (x, z) => wetP.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r), get parts() { return near; }, get info() { return { 远: far.geometry.index.count / 3, ...info }; },
    update(dt, t, d) {
      const on = !!near && d < 1000; if (near) LF.show(near, on); LF.show(far, !on); if (d > 6000) return;
      U.uT.value = t % 3600; U.uPh.value.set(one(t / 1.6), one((t * 0.94) / 3.1), one(t * 0.17), one(t * 0.14)); U.uPw.value.set(one(t / 1.9), one(t / 1.9 + 0.5), (t * 3.6) % TAU, 0);
      v.copy(sun.position).sub(sun.target.position).normalize(); U.uSunD.value.copy(v); U.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity / PI); U.uSkyC.value.copy(hemi.color).multiplyScalar(hemi.intensity / PI); U.uGndC.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / PI);
      const n = ctx.time(), L = LOOK[n] || LOOK.day, k = day ? 1 - exp(-dt * 1.6) : 1; day = n; U.uSkyH.value.lerp(cA.set(L[0]), k); U.uSkyZ.value.lerp(cA.set(L[1]), k); U.uTeal.value.lerp(cA.set(L[2]), k); U.uBow.value += (L[3] - U.uBow.value) * k; grey += (L[4] - grey) * k; for (const c of [U.uSunC.value, U.uSkyC.value, U.uGndC.value]) { const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; c.lerp(cA.setRGB(l * 1.12, l * 1.22, l * 1.42, THREE.LinearSRGBColorSpace), grey); }
      renderer.getDrawingBufferSize(siz); U.uPx.value = 1 / (camera.projectionMatrix.elements[5] * max(siz.y, 1)) * 2;
    },
  };
}
