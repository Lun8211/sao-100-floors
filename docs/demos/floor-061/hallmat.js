// hallmat.js — 大殿每一种料子长什么样（石灰石、大理石、金、古铜、星空蓝、彩玻璃、绒布、蜡烛……）
//   只管「料子」：颜色、粗不粗糙、是不是金属、凹凸、自己发多亮；光怎么照在 lair 那边算。摄影棚（tools/hallmini.cjs）和真的房间用同一段，看到的才会一样
//   tStA / tStN＝外面那座塔的石墙照片（lt_a.jpg 颜色乘 2 用、lt_n.jpg 红绿＝凹凸、蓝＝这是第几块石头）
export const HALL_SURF = /* glsl */`
uniform sampler2D tStA, tStN;
float hH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hH2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
#ifdef HNTEX
uniform sampler2D tHN;   // 256×256 的随机点
float hN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return textureLod(tHN, (i + f + 0.5) * 0.00390625, 0.0).r; }
#else
float hN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hH(i), hH(i + vec2(1.0, 0.0)), f.x), mix(hH(i + vec2(0.0, 1.0)), hH(i + vec2(1.0, 1.0)), f.x), f.y); }
#endif
float hF(vec2 p) { return hN(p) * 0.55 + hN(p * 2.13 + 7.1) * 0.29 + hN(p * 4.31 + 3.7) * 0.16; }
// 八角星：p＝离星心多远（除以半径）、w＝边边糊多宽
float hStar(vec2 p, float w) { p = abs(p); float a = max(p.x, p.y), b = (p.x + p.y) * 0.70711, d = min(max(a * 1.75 + min(p.x, p.y) * 2.6, 0.0), max(b * 2.35 + abs(p.x - p.y) * 1.85, 0.0)); return smoothstep(1.0 + w, 1.0 - w, d); }
// 蜻蜓翅膀的脉：一格一格不规则的小格子。回 x＝离格子边多远、y＝这一格的随机数
vec2 hCell(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = hH2(i + g), r = g + 0.15 + 0.7 * o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = hH(i + g + 5.3); } else if (d < b) b = d; } return vec2(sqrt(b) - sqrt(a), id); }
// 湖底的大星图：一圈圈金线、24 道刻度、中间大八角星、散落的星星
float hLine(float d, float w, float px) { return smoothstep(w + px, max(w - px, 0.0), abs(d)) * min(1.0, w * 2.0 / px); }
float hallMap(vec2 p, float px) { float r = length(p), a = atan(p.x, p.y), g = 0.0; g += hLine(r - 20.0, 0.16, px) + hLine(r - 21.2, 0.06, px) + hLine(r - 46.0, 0.20, px) + hLine(r - 47.6, 0.07, px) + hLine(r - 84.0, 0.22, px) + hLine(r - 86.2, 0.08, px) + hLine(r - 119.0, 0.26, px) + hLine(r - 122.0, 0.10, px);
  float s = 0.2617994, k = mod(a + s * 0.5, s) - s * 0.5; if (r > 86.2 && r < 119.0) g += hLine(k * r, 0.10, px); if (r > 84.0 && r < 86.2) { float q = mod(a, s / 6.0) - s / 12.0; g += hLine(q * r, 0.06, px); }
  if (r < 46.0) { float n = 0.7853982, q = abs(mod(a + n * 0.5, n) - n * 0.5), y = cos(q) * r, x = sin(q) * r; g += hLine((x - (46.0 - y) * 0.2679) * 0.966, 0.17, px); if (r > 21.2) { float e = abs(mod(a, n) - n * 0.5); y = cos(e) * r; x = sin(e) * r; g += hLine((x - (40.0 - y) * 0.36) * 0.94, 0.09, px) * step(y, 40.0); } if (r < 20.0) { q = abs(mod(a, n) - n * 0.5); y = cos(q) * r; x = sin(q) * r; g += hLine((x - (20.0 - y) * 0.42) * 0.92, 0.12, px); g += smoothstep(3.2 + px, 3.2 - px, r) * 0.9; } }
  if (r > 47.6 && r < 118.0) { vec2 c = p / 9.0, i = floor(c), o = hH2(i + 7.0); float R = mix(0.05, 0.13, pow(hH(i + 2.0), 2.0)); vec2 d = (fract(c) - 0.5 - (o - 0.5) * 0.6) / R; g += hStar(d, clamp(px / (9.0 * R), 0.03, 1.0)) * step(0.35, hH(i + 4.0)); }
  return clamp(g, 0.0, 1.0); }
struct Surf { vec3 al; float rg, mt; vec2 bp; vec3 em; float id; };   // 颜色、粗糙、金属、凹凸往哪边斜、自己发的光、第几块石头
const vec3 GOLD = vec3(1.00, 0.70, 0.30), LAPIS = vec3(0.011, 0.030, 0.118);
// k＝料子（KIND）、t＝深浅 0～1、rnd＝这一件的随机数、u＝花纹的位置（米）、P＝在房间哪里、N＝朝哪、px＝一个画素几米、ux uy＝u 往旁边一格差多少、sky＝窗外的天多亮什么颜色、tm＝时间
Surf hallSurf(float k, float t, float rnd, vec2 u, vec3 P, vec3 N, float px, vec2 ux, vec2 uy, vec3 sky, float tm) {
  Surf s; s.em = vec3(0.0); s.bp = vec2(0.0); s.mt = 0.0; s.rg = 0.9; s.id = 0.5; s.al = vec3(0.5); float n1 = hF(u * 0.11 + rnd * 17.0), n2 = hF(u * 0.9 + rnd * 31.0), fn = smoothstep(0.35, 0.05, px);
  if (k < 10.0 || (k > 35.0 && k < 45.0)) {   // 蜜色石灰石（stone、rough）
    float T = 10.24, ty = u.y / T, fy = fract(ty) * T, row = floor(ty) * 7.0 + step(1.62, fy) + step(2.86, fy) + step(4.38, fy) + step(5.70, fy) + step(7.52, fy) + step(8.80, fy), h1 = hH(vec2(row, 3.7)); vec2 q = vec2(u.x / T + h1, ty); vec3 c = textureGrad(tStA, q, ux / T, uy / T).rgb * 2.0, n = textureGrad(tStN, q, ux / T, uy / T).rgb;
    s.bp = (n.xy * 2.0 - 1.0) * 1.2; s.bp *= mix(1.0, 0.55, smoothstep(0.30, 0.90, length(s.bp))); s.id = n.z; float s1 = sin(6.2832 * (n.z * 2.0 + h1 * 5.0)), s2 = sin(6.2832 * (n.z * 3.0 + h1 * 9.0)), f = 1.0 - smoothstep(0.35, 1.1, px); c *= 1.0 + f * (0.08 * s1 + 0.05 * s1 * s1 * s1); c *= mix(vec3(1.0), s2 > 0.0 ? vec3(1.04, 1.0, 0.93) : vec3(0.965, 0.995, 1.03), abs(s2) * f * 0.8);
    s.al = vec3(0.640, 0.540, 0.400) * c * (0.86 + 0.28 * n1) * mix(0.80, 1.12, t); s.al *= mix(vec3(1.0), vec3(0.80, 0.70, 0.60), smoothstep(0.55, 0.85, hN(vec2(u.x * 0.55, u.y * 0.045) + rnd * 9.0)) * 0.35); s.rg = 0.86;
    if (k > 35.0) { s.al *= 0.72; s.bp += (vec2(hN(u * 1.7), hN(u * 1.7 + 9.0)) - 0.5) * 1.2; }
  } else if (k < 25.0) {   // 磨亮的白大理石：灰金色的纹
    vec2 w = u * 0.22 + rnd * 23.0; float a = hF(w + hF(w * 1.7) * 1.6), v1 = 1.0 - smoothstep(0.0, 0.035 + px * 0.05, abs(a - 0.5)), v2 = 1.0 - smoothstep(0.0, 0.016 + px * 0.05, abs(hF(w * 2.6 + 11.0) - 0.47)); s.al = mix(vec3(0.80, 0.765, 0.70), vec3(0.70, 0.66, 0.595), n1) * mix(0.72, 1.05, t); s.al = mix(s.al, vec3(0.40, 0.34, 0.27), v1 * 0.55 * smoothstep(0.35, 0.6, n1)); s.al = mix(s.al, vec3(0.62, 0.46, 0.24), v2 * 0.35); s.rg = 0.20 + 0.14 * n2; s.bp = (vec2(hN(u * 0.7), hN(u * 0.7 + 5.0)) - 0.5) * 0.05;
  } else if (k < 35.0) { s.al = vec3(0.62, 0.535, 0.41) * (0.8 + 0.35 * n1); s.rg = 0.8;   // 石像（另外有自己的凹凸图）
  } else if (k < 70.0) {   // 金：敲打的痕迹、凹处发黑
    s.al = GOLD * (0.80 + 0.30 * n1) * mix(0.62, 1.06, t); s.mt = 1.0; s.rg = 0.30 + 0.18 * n2; s.bp = (vec2(hN(u * 2.6 + rnd * 5.0), hN(u * 2.6 + 13.0)) - 0.5) * 0.07 * fn;
  } else if (k < 90.0) { float g = smoothstep(0.55, 0.78, n1 * 0.6 + n2 * 0.4); s.al = mix(vec3(0.46, 0.27, 0.12), vec3(0.10, 0.20, 0.16), g * 0.7) * (0.7 + 0.6 * n2); s.mt = mix(0.95, 0.35, g); s.rg = mix(0.38, 0.75, g);   // 古铜，有一点铜绿
  } else if (k < 110.0) { s.al = vec3(0.085, 0.078, 0.072) * (0.7 + 0.6 * n2); s.mt = 0.7; s.rg = 0.5 + 0.2 * n1;   // 黑铁
  } else if (k < 130.0) {   // 星空蓝：深蓝底＋金箔星星；t 大于 0.75＝穹顶用的（星星大、疏）
    float big = step(0.75, t), c = mix(2.4, 7.0, big); s.al = LAPIS * (0.55 + 0.9 * n1) + vec3(0.02, 0.028, 0.06) * smoothstep(0.55, 0.85, n2); s.rg = 0.42; vec2 g = u / c, i = floor(g), o = hH2(i + rnd * 0.0 + 3.0); float r = mix(0.10, 0.30, pow(hH(i + 1.7), 2.5)); vec2 d = (fract(g) - 0.5 - (o - 0.5) * 0.45) / r; float st = hStar(d, clamp(px / (c * r) * 0.9, 0.02, 1.0)) * step(0.22, hH(i + 9.1)) * smoothstep(1.4, 0.5, px / (c * r)); float tw = 0.75 + 0.25 * sin(tm * (0.6 + o.x) + o.y * 40.0);
    s.al = mix(s.al, GOLD, st); s.mt = st; s.rg = mix(s.rg, 0.28, st); s.em = GOLD * st * mix(0.035, 0.16, big) * tw + LAPIS * mix(0.10, 0.55, big) * (0.4 + n1);
  } else if (k < 150.0) {   // 彩玻璃：光从后面透过来。t：0～0.3 高窗（一串圆牌、蓝底）、0.3～0.6 玫瑰窗（u＝离圆心几米）、0.6 以上＝普通小窗
    float ld; vec3 c; s.al = vec3(0.012); s.rg = 0.22; vec2 q; float fam;
    if (t < 0.3) { float cy = 6.4, yy = mod(u.y, cy) - cy * 0.5, iy = floor(u.y / cy); vec2 m = vec2(u.x, yy); float r = length(m), ring = 2.35; vec2 v = hCell(u * vec2(1.25, 0.85) + 3.0); ld = smoothstep(0.0, 0.09 + px, v.x) ; fam = v.y; vec3 blue = mix(vec3(0.03, 0.10, 0.62), vec3(0.05, 0.30, 0.72), fam);
      c = blue; if (r < ring) { float a = atan(m.y, m.x), pet = cos(a * 6.0) * 0.32 + 1.35; c = r < pet ? mix(vec3(0.95, 0.52, 0.12), vec3(1.0, 0.80, 0.40), fam) : mix(vec3(0.62, 0.05, 0.07), vec3(0.05, 0.42, 0.40), step(0.6, fam)); if (r < 0.62) c = vec3(0.70, 0.85, 1.0); ld *= smoothstep(0.0, 0.10 + px, abs(r - pet)); } ld *= smoothstep(0.0, 0.14 + px, abs(r - ring)) * smoothstep(0.0, 0.10 + px, abs(abs(u.x) - 2.75)); if (abs(u.x) > 2.75) c = mix(vec3(0.90, 0.60, 0.20), vec3(0.75, 0.10, 0.08), step(0.5, fract(u.y * 0.6)));
    } else if (t < 0.6) { float r = length(u), a = atan(u.x, u.y), n = r < 9.0 ? 12.0 : 24.0, sg = 6.28318 / n, aa = mod(a + sg * 0.5, sg) - sg * 0.5; q = vec2(aa * r, r); vec2 v = hCell(vec2(q.x * 0.95, r * 0.62) + floor((a + sg * 0.5) / sg) * 7.0); ld = smoothstep(0.0, 0.08 + px, v.x); fam = v.y; float z = r / 28.0;   // 一瓣一瓣的翅脉：中间金、往外青、蓝、紫，边上红宝石
      c = mix(vec3(1.0, 0.74, 0.30), vec3(0.10, 0.62, 0.66), smoothstep(0.10, 0.30, z)); c = mix(c, vec3(0.04, 0.17, 0.80), smoothstep(0.30, 0.55, z)); c = mix(c, vec3(0.30, 0.08, 0.62), smoothstep(0.62, 0.86, z)); c = mix(c, vec3(0.80, 0.07, 0.10), step(0.90, z)); c = mix(c, vec3(1.0, 0.66, 0.24), step(0.80, fam) * 0.85); c *= 0.75 + 0.6 * hH(vec2(fam, 3.0));
    } else { vec2 g = vec2(u.x + u.y, u.x - u.y) / 0.9, e = abs(fract(g) - 0.5); fam = hH(floor(g)); ld = smoothstep(0.0, 0.05 + px, 0.5 - e.x) * smoothstep(0.0, 0.05 + px, 0.5 - e.y); c = fam < 0.45 ? vec3(0.04, 0.16, 0.68) : fam < 0.7 ? vec3(0.06, 0.46, 0.48) : fam < 0.9 ? vec3(0.95, 0.60, 0.20) : vec3(0.70, 0.07, 0.09); }
    ld = mix(ld, 0.72, smoothstep(0.20, 0.9, px)); c *= 0.70 + 0.55 * fam; s.em = c * sky * mix(0.02, 1.0, ld) * (0.72 + 0.5 * hN(u * 0.35 + 3.0));
  } else if (k < 170.0) {   // 深蓝金线绒布：u.x＝−1～1（左右）、u.y＝从上往下（半个宽度当 1）
    float e = abs(u.x), y = mod(u.y, 3.4) - 1.7, w = max(px, 0.004); vec2 d = vec2(u.x, y); float em = hStar(d / 0.62, 0.05) * step(0.12, length(d) ) + smoothstep(0.03, 0.0, abs(length(d) - 0.78)) + smoothstep(0.02, 0.0, abs(e - 0.80)) + smoothstep(0.04, 0.02, abs(e - 0.92)); em += smoothstep(0.03, 0.0, abs(abs(y) - 1.55 + 0.25 * cos(u.x * 9.0))) * step(e, 0.78); em = clamp(em, 0.0, 1.0); s.al = mix(vec3(0.016, 0.028, 0.105) * (0.7 + 0.6 * n2), GOLD * 0.8, em); s.mt = em * 0.8; s.rg = mix(0.95, 0.42, em);
  } else if (k < 190.0) { s.al = vec3(0.86, 0.78, 0.62); s.rg = 0.5; s.em = vec3(1.0, 0.52, 0.20) * 0.22 * t * t;   // 蜡烛：越靠近火越透亮
  } else if (k < 210.0 && t > 0.86) {   // 吊灯上的彩玻璃：一格格尖拱小窗，里面点着火。t 0.87～0.93＝大圈（一格 1.96 米）、0.94 以上＝小灯塔（一面一扇窗）；u.y 从 5.86 算起
    float big = step(0.935, t), W = mix(1.9635, 2.6, big), H = mix(4.6, 6.8, big), hw = W * 0.5 - 0.17, hs = H - W * 0.95; vec2 q = vec2(mod(u.x, W) - W * 0.5, u.y - 5.86); float id = floor(u.x / W), d = q.y < hs ? hw - abs(q.x) : 2.0 * hw - length(vec2(abs(q.x) + hw, q.y - hs)); d = min(d, q.y - 0.30);
    float inw = mix(smoothstep(0.0, 0.05 + px, d), 0.62, smoothstep(0.7, 2.2, px)); vec2 g = vec2(q.x + q.y, q.x - q.y) / 0.62, e = abs(fract(g) - 0.5); float f = hH(floor(g) + id * 7.0 + floor(rnd * 9.0)), ld = mix(smoothstep(0.0, 0.07 + px, 0.5 - max(e.x, e.y)), 0.72, smoothstep(0.20, 0.8, px));
    vec3 c = f < 0.42 ? vec3(1.0, 0.47, 0.09) : f < 0.68 ? vec3(0.95, 0.055, 0.035) : f < 0.90 ? vec3(0.05, 0.15, 1.0) : vec3(0.04, 0.62, 0.30); c = mix(c, vec3(1.0, 0.47, 0.17), smoothstep(0.12, 0.60, px) * 0.75);
    s.em = c * inw * ld * (0.75 + 1.7 * exp(-dot(q - vec2(0.0, H * 0.42), q - vec2(0.0, H * 0.42)) * mix(0.55, 0.22, big))) * mix(0.85, 1.65, smoothstep(0.06, 0.30, px)); s.al = mix(GOLD * 0.55, vec3(0.02), inw); s.mt = 1.0 - inw; s.rg = 0.32;
  } else if (k < 210.0) { s.al = vec3(0.05); s.em = t < 0.33 ? vec3(0.55, 0.86, 1.10) : t < 0.66 ? vec3(1.9, 0.95, 0.36) : vec3(1.5, 1.35, 1.05); s.rg = 0.3;   // 自己会亮的：t 小＝冷白星灯、中＝暖火、大＝暖白
  } else if (k < 230.0) { float g = hN(vec2(u.x * 7.0, u.y * 0.5) + rnd * 9.0); s.al = mix(vec3(0.075, 0.036, 0.018), vec3(0.16, 0.080, 0.038), g) * (0.8 + 0.4 * n1); s.rg = 0.42 + 0.2 * g;   // 深色木头
  } else if (k > 245.0) { vec2 w = P.xz * 0.05 + 3.0; float v = 1.0 - smoothstep(0.0, 0.04, abs(hF(w + hF(w * 1.7) * 1.4) - 0.5)), g = hallMap(P.xz, max(px, 0.01)); s.al = mix(vec3(0.030, 0.050, 0.075), vec3(0.085, 0.115, 0.145), n1) + vec3(0.05, 0.055, 0.05) * v; s.al = mix(s.al, GOLD, g); s.mt = g; s.rg = mix(0.35, 0.28, g); s.em = GOLD * g * 0.02;   // 湖底：深青大理石镶金线的大星图
  } else { s.al = vec3(0.004); s.rg = 1.0; }
  return s;
}
`;
