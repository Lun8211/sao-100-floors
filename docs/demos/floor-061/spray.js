// spray.js — 溅起来的大浪（2026-12-26 重做两次：旧的一片片直直的水幕像草；一团团圆圆的水又像果冻）
//   真的大浪是白的：几万颗很细的水珠，中间很密所以白、边缘很稀所以透。照这个道理做：
//   ① 每一颗水珠各自飞：外面一圈水膜（先喷出来的最高、最外面），中间一束束往上冲的水，水面上一圈翻滚的白沫，还有很轻的水雾（被空气拖住、飘着慢慢落）
//   ② 水膜会被扯破：照「一格一格的随机推挤」把水珠推到一起，就自己变成一丝丝、一个个洞，再碎成珠子
//   ③ 先画进一张小图，只记「这里有多少水、多远」；再整个画面上一次色：上面和朝光那边有多厚的水挡着 → 哪里亮哪里暗，才有立体感；稀的地方看得到后面（稍微折歪、偏青）
//   ④ 落下的速度照真的重量算，大浪就会慢慢落（太快会像小水花）
//   水里的倒影、手机：不做 ③，直接画少一点的水珠
//   用法：const W = buildSpray({ renderer, lo, shade, U, head })；W.add(x, z, 多大, 几秒开始, 多高（米）, 种类)；每格画特效以前 W.draw(cam, src, now)
//   种类：0＝小水柱、1＝大浪（一圈水膜＋中间几束）、2＝只有中间一大束、很高
import * as THREE from 'three';

const FLY = /* glsl */`
attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vD; varying vec3 vG; uniform vec4 uSR, uPM; uniform vec2 uNK; uniform float uSG, uWY[26]; uniform vec4 uWP;   // uWP、uWY＝光束从哪里射（x、z）、扫几秒、每 0.1 秒指着哪个方向；uSG＝重力的几倍开根号（时间就快几倍）；vG＝碎水花的花样从哪里取、要不要碎；iA＝在哪（x、z）、多大、几秒开始；iB＝多高、随机、种类、中间放薄几成；uSR.x＝一公尺外一个像素多大
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(uint a, uint b, uint c) { return vec3(pcg(uvec3(a, b, c))) * (1.0 / 4294967295.0); }
// 平滑的随机（三个数一组，-0.5～0.5）：横的那边 F 格绕一圈接得起来
vec3 vn(vec2 p, float F, uint s) { vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); uint x0 = uint(mod(i.x, F)), x1 = uint(mod(i.x + 1.0, F)), y = uint(i.y + 64.0); return mix(mix(rnd(x0, y, s), rnd(x1, y, s), f.x), mix(rnd(x0, y + 1u, s), rnd(x1, y + 1u, s), f.x), f.y) - 0.5; }
// 现在这一颗：在哪（p）、往哪飞（v）、多大（ra）、多浓（op）、多亮（li）、是不是雾（fog）；回传要不要画
bool drop(out vec3 p, out vec3 v, out float ra, out float op, out float li, out float fog) {
  float id = floor(position.x / 3.0), t = uLT.x - iA.w, R = iA.z, H = iB.x, kd = iB.z, T = clamp(0.784 * sqrt(H), 1.1, 3.9) / uSG, g = 8.0 * H / (T * T), V0 = sqrt(2.0 * g * H) * 1.12, up = T * 0.5, q = t / T; uint n = uint(id), sd = uint(iB.y * 60000.0);
  vec3 a1 = rnd(n, sd, 1u), a2 = rnd(n, sd, 2u), a3 = rnd(n, sd, 3u), base = vec3(iA.x, 0.0, iA.y), d = vec3(0.0); fog = 0.0; li = 1.0; op = 1.0; p = base; v = vec3(0.0); bool ok = t > 0.0 && t < T * 1.5, boil = false;
  float ca = kd < 0.5 ? 0.24 : kd < 1.5 ? 0.50 : 0.0, cb = ca + (kd < 0.5 ? 0.50 : kd < 1.5 ? 0.24 : 0.76), cc = cb + 0.12, te = 0.0, nk = 1.0, k = mix(0.18, 0.62, a3.x) * uSG, rb = 0.0, vy = 0.0, jit = 0.010;
  ra = (kd < 0.5 ? 0.055 : 0.041) * pow(R / 12.0, 0.30) * exp((a2.x + a2.y + a2.z - 1.5) * 0.9); if (a3.z > 0.985) { ra *= 1.5; li = 1.6; }
  bool puff = id < (kd < 0.5 ? 30.0 : 260.0), haze = !puff && n % (kd < 0.5 ? 9u : 18u) == 0u;   // haze＝混在水珠里、跟着一起飞的一小团水雾：把水珠之间填成柔柔的一片白
  if (kd > 3.5) {   // 第 4 种：光束贴着湖面射过去，底下的水被劈成两道墙往两边倒；光束扫到哪里，那一刻那里的水就被掀起来。R＝多长、H＝多高
    float s = pow(a1.x, 1.25), b9 = floor(a1.y * 3.0), e0 = (b9 + 0.12 * fract(a1.y * 3.0)) / 3.0 * uWP.z, d0 = 6.0 + s * (R - 6.0), qi = min(e0 * 10.0, 23.9), yw = mix(uWY[int(qi)], uWY[int(qi) + 1], fract(qi)), sg = a3.y < 0.5 ? -1.0 : 1.0; vec3 f = vec3(sin(yw), 0.0, cos(yw)), r = vec3(f.z, 0.0, -f.x) * sg;
    float lb = 0.80 + 0.75 * vn(vec2(d0 * 0.075, b9 * 5.0 + sg * 2.0 + 20.0), 997.0, sd + 73u).x + 0.65 * vn(vec2(d0 * 0.30, b9 * 7.0 + sg * 3.0 + 20.0), 997.0, sd + 74u).x, hh = H * (0.30 + 0.70 * smoothstep(0.0, 0.16, s)) * (1.0 - 0.40 * s) * max(lb, 0.15) * (0.10 + 0.90 * pow(a1.z, 1.15));
    puff = id < 60.0; haze = !puff && n % 60u == 0u; g = 20.0 * uSG * uSG; te = e0 + d0 / 420.0; vy = sqrt(2.0 * g * hh) * 1.08; base = vec3(uWP.x, 0.0, uWP.y) + f * (d0 + 1.4 * (a2.y - 0.5)) + r * (2.6 + 1.4 * a2.z); d = r * ((2.4 + 5.6 * a1.z) * (0.90 + 0.20 * a2.x)) + f * (3.0 + 4.0 * a2.y); k = mix(0.10, 0.30, a3.x) * uSG; q = (t - te) / max(2.0 * vy / g, 0.1); jit = 0.0; ok = t > te && lairMap(base.xz).a < 0.24; nk = 1.0; li *= 0.66 + 0.60 * a1.z; ra *= 1.10;
    if (puff) { fog = 1.0; vy = 2.0 + 6.0 * a1.z; d *= 0.8; k = 1.1 * uSG; }
  } else if (kd > 2.5) {   // 第 3 种：一圈水浪贴着水面往外滚（砸得很重的时候）。浪头一路往外跑，跑到哪里就从哪里把水掀起来，所以随时都是完整的一圈；R＝滚多远、H＝浪多高
    float Td = R / 34.0, s = pow(a1.x, 0.80), fr = R * (1.0 - exp(-1.15 * s)) / 0.6834, vf = 57.2 * exp(-1.15 * s), F1 = floor(5.0 + R * 0.16), az = a1.y * 6.2831853, lb = 0.72 + 1.15 * vn(vec2(a1.y * F1, s * 4.0), F1, sd + 11u).x + 0.75 * vn(vec2(a1.y * F1 * 3.0, s * 9.0 + 3.0), F1 * 3.0, sd + 12u).x, hh = H * smoothstep(0.0, 0.03, s) * (1.0 - 0.50 * s) * max(lb, 0.12) * (0.10 + 0.90 * pow(a1.z, 1.9)); base.y = H * 0.20 * smoothstep(0.0, 0.03, s) * (1.0 - 0.6 * s);   // 从浪头上喷出来（以前从水底下喷，整片被浪挡住）
    vec3 dr = vec3(sin(az), 0.0, cos(az)); puff = id < 1500.0; haze = !puff && n % 14u == 0u;
    g = 13.0 * uSG * uSG; te = s * Td; vy = sqrt(2.0 * g * hh) * 1.08; base += dr * (fr + 2.0 - 3.2 * a2.y * a2.y - 0.6 * a3.y); d = dr * (vf * (0.42 + 0.62 * a2.x)) + vec3(dr.z, 0.0, -dr.x) * ((a3.z - 0.5) * 5.0); k = mix(0.35, 0.95, a3.x) * uSG; q = (t - te) / max(2.0 * vy / g, 0.1); jit = 0.0; ok = t > te && lairMap(base.xz).a < 0.24; nk = smoothstep(0.02, 0.26, s); li *= 0.80 + 0.45 * a1.z; ra *= 1.25; if (puff) { fog = 1.0; vy = 1.5 + 5.0 * a1.z; d *= 0.80; k = 1.1 * uSG; }
  } else if (!puff && a1.x < ca) {   // 外面一圈水膜
    float u = a1.y, s = pow(a1.z, 0.85), F = 13.0, G = 3.0; for (int o = 0; o < 4; o++) { float fo = float(o), kk = 1.45 * smoothstep(0.02 + 0.09 * fo, 0.16 + 0.17 * fo, q); vec3 w = vn(vec2(u * F, s * G), F, sd + 11u + uint(o)); u += kk * w.x / F; s += kk * w.y / G; F = floor(F * 2.45); G *= 2.45; }
    s = abs(s); float s1 = min(s, 1.0), lb = vn(vec2(u * 5.0, 0.5), 5.0, sd + 31u).x * 1.1 + vn(vec2(u * 12.0, 1.5), 12.0, sd + 32u).x * 0.8, fg = vn(vec2(u * 38.0, 2.5), 38.0, sd + 33u).x * smoothstep(0.35, 0.0, s), hf = 0.60 * clamp(0.74 + 0.85 * lb, 0.18, 1.45), ew = vn(vec2(u * 9.0, s * 2.5 + 0.5), 9.0, sd + 34u).y, el = mix(0.78, 1.44, pow(s1, 0.65)) + 0.12 * lb + 0.42 * ew * smoothstep(0.0, 0.3, s1), az = u * 6.2831853 + 0.35 * ew * (1.0 - s1);
    te = s * 0.34 * up; vy = V0 * sqrt(hf) * (1.0 - 0.60 * s1) * (1.0 + 0.34 * fg); rb = R * (0.12 + 0.07 * s); d = vec3(sin(az), 0.0, cos(az)) * (vy / tan(el)); jit = 0.015; li *= 0.75 + 0.5 * (1.0 - s1); ra *= 0.90;
  } else if (!puff && a1.x < cb) {   // 中间一束束
    float J = kd < 0.5 ? 13.0 : kd < 1.5 ? 22.0 : 17.0, j = floor(a1.y * J), m = pow(a1.z, 0.62), G = 6.0; vec3 b1 = rnd(uint(j), sd, 77u), b2 = rnd(uint(j), sd, 78u); for (int o = 0; o < 3; o++) { vec3 w = vn(vec2(j * 3.0 + 0.5, m * G), 997.0, sd + 51u + uint(o)); m += 1.35 * smoothstep(0.0, 0.25 + 0.15 * float(o), q) * w.y / G; G *= 2.6; }
    m = clamp(m, 0.0, 1.06); float az = (j + b1.x) * 2.39996, tl = j < 1.0 ? 0.04 : mix(0.05, kd > 1.5 ? 0.24 : kd < 0.5 ? 0.34 : 0.50, b1.y), hf = j < 1.0 ? 1.0 : mix(0.94, 0.26, b1.z), sp = sqrt(a2.x) * (0.030 + 0.070 * (1.0 - m)) * (1.0 + 0.8 * b2.z), an = a2.y * 6.2831853; vec3 wb = vn(vec2(j * 5.0 + 2.5, m * 3.0), 997.0, sd + 61u) * vec3(0.30, 0.0, 0.30);
    te = (1.0 - m) * 0.26 * up; vy = V0 * sqrt(hf) * (0.30 + 0.70 * m); d = (vec3(sin(az), 0.0, cos(az)) * tan(tl) + wb + vec3(cos(an), 0.0, sin(an)) * sp) * vy; base += vec3(cos(an), 0.0, sin(an)) * (R * 0.055 * sqrt(a2.x)); li *= 0.70 + 0.45 * m;
  } else if (!puff && a1.x < cc) {   // 水面上翻滚的白沫
    boil = true; float an = a1.z * 6.2831853, rr = R * (0.06 + 0.92 * pow(a1.y, 0.62)) * (0.30 + 0.70 * min(1.0, q * 3.2)), pr = (0.34 + 0.36 * a2.x) / uSG, x = fract(t / pr + a2.y), hh = R * 0.050 * (0.35 + 1.9 * a2.z * a2.z) * smoothstep(1.05, 0.45, q) * smoothstep(0.0, 0.05, q); p = base + vec3(sin(an) * rr, 4.0 * hh * x * (1.0 - x) - 0.03, cos(an) * rr); v = vec3(sin(an) * R * 0.25 / T, 4.0 * hh * (1.0 - 2.0 * x) / pr, cos(an) * R * 0.25 / T); op = (1.0 - smoothstep(0.55, 1.05, q)) * 0.46; ra *= 1.9; li = 0.85;
  } else {   // 水雾：很轻，冲出去就被空气拖住，飘着慢慢落；puff＝更大片、看不出一颗颗的那种
    float an = a1.y * 6.2831853, tl = 0.10 + 0.75 * a1.z * a1.z; k = (puff ? 1.7 : 2.2 + 2.6 * a3.y) * uSG; te = a2.x * 0.35 * up; vy = V0 * (0.35 + 1.35 * a2.y); d = vec3(sin(an), 0.0, cos(an)) * (vy * tan(tl)); rb = R * 0.10; ra *= 0.70; jit = 0.020; if (puff) fog = 1.0;
  }
  if (!boil) { float a = t - te, a0 = max(a, 0.0), ex = exp(-k * a0), E = (1.0 - ex) / k, gk = fog > 0.5 ? g * 0.30 / k : g / k; base += normalize(vec3(d.x, 0.0, d.z) + 1e-5) * rb; p = base + d * E + (a3 - 0.5) * (R * jit * (0.4 + 2.4 * a0)); p.y = base.y + (vy + gk) * E - gk * a0 + (a3.y - 0.5) * R * jit * a0; v = d * ex; v.y = (vy + gk) * ex - gk; ok = ok && a > 0.0 && (p.y > 0.0 || fog > 0.5);
    if (fog > 0.5) { ra = R * (0.045 + 0.16 * min(1.0, a0 / T * 1.3)) * (0.6 + 0.8 * a3.x); op = smoothstep(0.0, 0.10, a0 / T) * (1.0 - smoothstep(0.45, 1.25, a0 / T)) * 0.030; if (kd > 2.5) { ra = H * (0.20 + 0.50 * min(1.0, a0 / T * 1.3)) * (0.6 + 0.8 * a3.x); op *= 1.3; } }
    else if (haze) { fog = 0.25; ra = (kd > 2.5 ? H * 4.5 : min(R, 30.0)) * (0.012 + 0.026 * min(1.0, a0 / T * 1.8)) * (0.6 + 0.8 * a3.x); op = 0.075 * (1.0 - smoothstep(0.35, 0.95, q)); li = min(li, 1.0); }
    else { op = (1.0 - smoothstep(0.85, 1.20, q)) * 0.46; ra *= 2.0; } }
  if (kd > 2.5) op *= fog > 0.5 || haze ? nk * nk * 0.75 : 0.45 + 0.55 * nk; if (kd > 3.5) op *= fog > 0.5 || haze ? 0.5 : 1.7;
  op *= mix(1.0, boil ? 0.8 : fog > 0.5 ? 0.06 : haze ? 0.22 : a1.x < ca ? 0.85 : a1.x < cb ? 0.34 : 0.4, iB.w);   // iB.w＝中间放薄：水往外炸开，看得到里面的王
  if (fog < 0.5) { ra *= uNK.x; op *= uNK.y; ok = ok && uPM.x < 1.5; }   /* 少画了几成就补几成（spray.js 的 pack 算） */
  else { float kp = kd < 0.5 || kd > 3.5 ? 1.0 : kd > 2.5 ? uPM.y : uPM.z; ok = ok && uPM.x != 1.0 && fract(id * 0.61803399) < kp; op *= uPM.w / kp; }   /* 水雾：留几成、其余的浓度补上去。uPM＝这一趟画什么（0 全部、1 只有水珠、2 只有雾）、大浪的雾留几成、水柱的雾留几成、再浓几倍 */
  return ok; }
`, CORNER = /* glsl */`
  vec4 c = viewMatrix * vec4(p, 1.0); float z = max(-c.z, 0.5); vec2 dv = (mat3(viewMatrix) * v).xy; float ln = length(dv); dv = ln > 1e-3 ? dv / ln : vec2(0.0, 1.0); float mn = z * uSR.x * 0.75, r = max(ra, mn), fa = ra / r, sl = fog > 0.5 ? r : r + ln * 0.5 * 0.026, cn = position.x - 3.0 * floor(position.x / 3.0); fa *= fa * (r / sl);   // 太小的放大到一个像素、浓度照面积减；飞得快的拉长一点（快门 1/55 秒）
  vQ = cn < 0.5 ? vec2(0.0, 2.0) : vec2(cn < 1.5 ? -1.7320508 : 1.7320508, -1.0); c.xy += dv * (vQ.y * sl) + vec2(dv.y, -dv.x) * (vQ.x * r);`;

export const HEAVY = 1.9;   // 水有多重：1＝照真的重量慢慢落（看起来轻飘飘）；1.9＝一样高、落得快四成
export function buildSpray({ renderer, lo, shade, U, head }) {
  const { random, max, min, sqrt } = Math, N = lo ? [1500, 9000] : [2400, 31000], POOL = lo ? [64, 6] : [110, 12];   // 小水柱、大浪：一个几颗、同时最多几个
  U.uSR = { value: new THREE.Vector4(0.002, 1, 0.001, 0.001) }; const PM = lo ? [0, 0.25, 0.25, 2.4] : [0, 0.5, 1, 1], PR = [0, 0.25, 0.25, 2.52]; U.uPM = { value: new THREE.Vector4(...PM) }; U.tSpr = { value: null }; U.tSp2 = { value: null }; U.uWP = { value: new THREE.Vector4(0, 0, 1, 0) }; U.uWY = { value: new Float32Array(26) }; U.uSG = { value: sqrt(HEAVY) }; U.uSV = { value: 1 }; U.uKeep = { value: 0.84 }; U.uNK = { value: new THREE.Vector2(1, 1) };   // uSV＝水雾还剩几成（黑洞打开会被吸走）；uKeep＝挡在王前面的水拿掉几成
  let rt = null, rm = null, now = 0, end = -1; const PS = new THREE.Scene(), sets = [], MM = [];   // MM＝只有倒影才画的那几份（平常藏起来，省三角形）
  const thick = lo ? null : new THREE.ShaderMaterial({ uniforms: U, vertexShader: head + FLY + `
void main() { vHu = 0.0; vec3 p, v; float ra, op, li, fog; bool ok = drop(p, v, ra, op, li, fog); vec3 rr = rnd(uint(position.x / 3.0), uint(iB.y * 60000.0), 9u); float zn = max(-(viewMatrix * vec4(p, 1.0)).z, 1.0), kn = 1.0, gs = 0.0;
  if (fog < 0.2) { gs = step(0.94, rr.z) * smoothstep(26.0, 14.0, zn); float r0 = ra; ra = min(ra, zn * mix(0.0013 + 0.0024 * rr.x * rr.x * rr.x, 0.0042, gs)); kn = ra / r0; op = min(op * min(1.0 / kn, 7.0), 3.0); v *= mix(1.0, 0.30, gs) * mix(0.45, 1.0, smoothstep(0.2, 1.0, kn)); } else if (fog < 0.5) { op *= smoothstep(6.0, 34.0, zn); ok = ok && zn > 7.0; } else { op *= smoothstep(4.0, 13.0, zn); ok = ok && zn > 4.5; }   // 离得近的缩成很细的一颗（kn＝缩剩几成），二十颗里有一颗大一点、看得出是透明的（gs）；贴着镜头的雾团放淡、太近的不画，免得像棉花，也省显卡
 if (fog < 0.2 && iA.z > 29.0) ra = max(ra, zn * 0.0028 * (0.45 + 1.0 * rr.x * rr.x) * uNK.x * smoothstep(150.0, 230.0, zn));
 ${CORNER} vG = vec3(rr.xy, gs > 0.5 ? -1.0 : fog < 0.2 ? smoothstep(0.45, 0.95, kn) : 0.0);
  float nr = smoothstep(2.0, 6.0, z); vD = fog > 0.5 ? vec4(0.0, 0.0, op * nr, z) : vec4(fa * op * nr, fa * op * nr * li, 0.0, z); gl_Position = ok && z > 1.5 ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0); }`, fragmentShader: head + /* glsl */`
uniform highp sampler2D tDp; uniform vec4 uDn, uSR; varying vec2 vQ; varying vec4 vD; varying vec3 vG;
void main() { float d = dot(vQ, vQ); if (d > 1.0) discard; float e = uDn.x * uDn.y / (uDn.y - textureLod(tDp, gl_FragCoord.xy * uSR.zw, 0.0).r * (uDn.y - uDn.x)), w = (1.0 - d) * (1.0 - d) * 2.2 * clamp((e - vD.w) / 0.4, 0.0, 1.0); if (vG.z < -0.5) w = (0.28 + 0.75 * smoothstep(0.45, 0.90, d) + 4.5 * exp(-dot(vQ - vec2(-0.30, 0.34), vQ - vec2(-0.30, 0.34)) * 34.0)) * smoothstep(1.0, 0.82, d) * clamp((e - vD.w) / 0.4, 0.0, 1.0); else if (vG.z > 0.01) { vec4 n = lairN(vQ * vec2(0.17, 0.055) + vG.xy * 7.0, 0.0), n2 = lairN(vQ * vec2(0.36, 0.15) - vG.yx * 5.0, 0.0); w *= mix(1.0, 0.10 + 3.3 * smoothstep(0.46, 0.68, n.a * 0.55 + n2.a * 0.45), vG.z); }   // 碎成一丝丝：横的细、顺着飞的方向长
  float a = w * vD.x, m = w * vD.z; gl_FragColor = vec4(a, w * vD.y, m, (a + m) * vD.w); }`, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  N.forEach((n, k) => {
    const g = new THREE.InstancedBufferGeometry(), ix = new Float32Array(n * 9); for (let i = 0; i < n * 3; i++) ix[i * 3] = i; g.setAttribute('position', new THREE.BufferAttribute(ix, 3)); const A = [0, 1].map((j) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(POOL[k] * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(j ? 'iB' : 'iA', a); return a; }); g.instanceCount = 0;
    if (thick) { const m = new THREE.Mesh(g, thick); m.frustumCulled = false; PS.add(m); }
    const g2 = lo ? g : new THREE.InstancedBufferGeometry(); if (!lo) { g2.setAttribute('position', g.getAttribute('position')); g2.setAttribute('iA', A[0]); g2.setAttribute('iB', A[1]); g2.setDrawRange(0, Math.floor(n / 6) * 3); g2.instanceCount = 0; }   // 倒影只画六分之一
    const gm = shade(g2, k ? '王濺起的大浪' : '王濺起的水柱', FLY + 'float thru(vec3 P) { return lairFog(vec3(1.0), P, cameraPosition).g - lairFog(vec3(0.0), P, cameraPosition).g; } varying vec3 vL;\nvoid main() { vec3 p, v; float ra, op, li, fog; bool ok = drop(p, v, ra, op, li, fog); ra *= fog > 0.5 ? ' + (lo ? '1.1' : '1.26') + ' : ' + (lo ? '1.7' : '2.0') + ';' + CORNER + ` vD = fog > 0.5 ? vec4(0.0, 0.0, op * 0.30, z) : vec4(fa * op, li, 0.0, z); vL = lairLit0(p, vec3(0.0, 1.0, 0.0), 0.0, 1.0); vL = mix(vec3(dot(vL, vec3(0.3333))), vL, 0.35) * vec3(0.78, 1.0, 1.20) * 2.0; vL *= 1.25 * thru(p) / (1.0 + 0.9 * max(vL.r, max(vL.g, vL.b))); gl_Position = ok && z > 1.5${lo ? '' : ' && uMir > 0.5'} ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0); }`, /* glsl */`
varying vec2 vQ; varying vec4 vD; varying vec3 vL; void main() { float d = dot(vQ, vQ); if (d > 1.0) discard; float w = 1.0 - d, a = min(1.0, w * vD.x * 1.5) * 0.62 + w * w * vD.z; gl_FragColor = vec4(vL * (a * (vD.z > 0.0 ? 0.85 : min(vD.y, 1.8))), a);`, 8.5);
    if (!lo) { gm.visible = false; MM.push(gm); } sets.push({ g, g2, A, L: [], on: 0, n, pool: POOL[k], dirty: false });
  });
  // 上色：整个画面一次；没有水的地方马上跳过
  const comp = lo ? null : shade(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), '王濺起的水（上色）', 'void main() { gl_Position = uMir > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(position.xy, 0.0, 1.0);\n}', /* glsl */`
uniform sampler2D tSpr, tSp2; uniform float uSV, uKeep; uniform vec4 uSR, uQL[3]; uniform vec3 uQC[3]; uniform mat4 uPI;
float thru(vec3 P) { return lairFog(vec3(1.0), P, cameraPosition).g - lairFog(vec3(0.0), P, cameraPosition).g; }
vec3 veil2(vec2 u, float z) { return textureLod(tHz, u, 0.0).rgb * pow(clamp(z / eye(textureLod(tDp, u, 0.0).r), 0.0, 1.0), 0.30); }   // 前面那一层雾
// 从这一点往光的方向走，路上有多少水挡着（dir＝画面上一米往哪走）
float wall(vec2 u, vec2 dir) { float s = 0.0, d = 0.30; for (int i = 0; i < 5; i++) { s += (1.0 - exp(-0.55 * textureLod(tSpr, u + dir * d, 1.6 + 0.5 * float(i)).r)) * (0.9 + 0.55 * float(i)); d *= 1.85; } return s; }   // 每一步最多挡那么多：水再厚也是慢慢暗下去，不会一格就全黑、变成一块直边的灰
void main() {
  if (uDn.z < 0.5) discard; vec2 sz = vec2(textureSize(tDp, 0)), u = gl_FragCoord.xy / sz; vec4 a = (textureLod(tSpr, u, 0.0) + textureLod(tSp2, u, 0.0)) * uSV; if (a.r + a.b < 0.004) discard;
  vec4 w = uPI * vec4(u * 2.0 - 1.0, 1.0, 1.0); vec3 D = normalize(w.xyz / w.w - cameraPosition), F0 = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); float z = a.a / (a.r + a.b), zr = z / max(dot(D, F0), 0.2), kc = 0.0, km = 0.0; vec3 P = cameraPosition + D * zr, V = -D;
  // 不管哪一招，水都不会把王盖成白的：挡在王前面（二十几米以内）的水自动变薄。看这条视线离王身上那六颗球多近
  float er = eye(textureLod(tDp, u, 0.0).r) / max(dot(D, F0), 0.2); for (int i = 0; i < 5; i++) if (uLS[i].w > 0.0) { vec3 q = uLS[i].xyz - cameraPosition; float tt = dot(q, D), gp = tt - zr; float fr = max(smoothstep(-5.0, 2.0, gp), smoothstep(12.0, 5.0, abs(er - tt))), dd = length(q - D * tt) / uLS[i].w; kc = max(kc, smoothstep(6.0, 2.6, dd) * fr); if (i == 0) kc = max(kc, 0.80 * smoothstep(12.0, 5.0, abs(er - tt)) * smoothstep(9.5, 5.5, dd)); km = max(km, smoothstep(7.0, 2.6, dd) * fr); } kc *= mix(0.30, 1.0, smoothstep(2.0, 5.5, P.y));   // 贴着水面的浪花不让（只挡得到脚）； er＝这一格后面的东西多远：就是王的话，剩下的水一定都在牠前面
  { float r1 = a.r * (1.0 - uKeep * kc), b1 = a.b * (1.0 - uKeep * km); r1 = mix(r1, 0.17 * (1.0 - exp(-r1 / 0.17)), kc); b1 = mix(b1, 0.07 * (1.0 - exp(-b1 / 0.07)), km); a = vec4(r1, a.g * r1 / max(a.r, 1e-4), b1, a.a * (r1 + b1) / (a.r + a.b)); }   // 再厚的水，挡在王前面也只剩薄薄一层（以前只拿掉八成四，水一多还是全白）
    // 雾让开的范围大一点，连翅膀也看得到
  if (a.r + a.b < 0.004) discard; vec2 m1 = vec2(uSR.y * sz.y / sz.x, uSR.y) / z;   // m1＝一米在画面上多长
  vec2 e = uSR.zw * 2.5, gr = vec2(textureLod(tSpr, u + vec2(e.x, 0.0), 1.4).r - textureLod(tSpr, u - vec2(e.x, 0.0), 1.4).r, textureLod(tSpr, u + vec2(0.0, e.y), 1.4).r - textureLod(tSpr, u - vec2(0.0, e.y), 1.4).r); vec3 kv = mat3(viewMatrix) * -uLK, uv3 = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0); float up = exp(-0.20 * wall(u, uv3.xy * m1)), sd = exp(-0.26 * wall(u, kv.xy * m1)), tr = thru(P);
  vec3 am = lairLit0(P, vec3(0.0, 1.0, 0.0), 0.0, 1.0); am = mix(vec3(dot(am, vec3(0.3333))), am, 0.22) * vec3(0.76, 1.0, 1.24) * 2.3 /* 新房间本来就暗：水花要自己亮一点、偏蓝白，才像水 */; vec3 sn = uLG[0] * (uLT.y * pow(clamp(lairAir(P).r, 0.0, 1.0), uLX.x) * uLW.x), li = am * (0.46 + 1.95 * up) + sn * (sd * (0.40 + 0.9 * pow(max(dot(V, uLK), 0.0), 4.0)));
  for (int i = 0; i < 2; i++) if (uQL[i].w > 0.0) { vec3 L = uQL[i].xyz - P; float d2 = dot(L, L); vec3 lv = mat3(viewMatrix) * (L / sqrt(d2)); li += uQC[i] * (0.30 * exp(-0.22 * wall(u, lv.xy * m1)) / (1.0 + d2 / (uQL[i].w * uQL[i].w))); }
  li *= 1.0 + 1.6 * smoothstep(150.0, 230.0, z);
  float g = clamp(a.g / max(a.r, 1e-3), 0.4, 3.0); { vec2 L2 = normalize(kv.xy + uv3.xy * 0.8 + 1e-4); float q1 = lairN(vec2(dot(P, vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])) * 0.19, P.y * 0.050 - uLT.x * 0.21), 0.0).a, dn = smoothstep(0.5, 2.0, a.r); g *= mix(1.30, clamp(1.0 - 2.2 * dot(gr, L2) / (a.r + 0.25), 0.55, 1.25) * (0.56 + 0.62 * smoothstep(0.30, 0.70, q1)), dn); } vec3 wh = li * g; wh *= mix(vec3(0.80, 0.93, 1.0), vec3(1.0), smoothstep(0.0, 5.0, P.y)); wh /= 1.0 + 0.62 * max(wh.r, max(wh.g, wh.b));   // 白沫；靠近水面的地方水厚，带一点青
  // 稀的地方：看得到后面，稍微折歪、偏一点青；密的地方：白
  float al = 1.0 - exp(-1.20 * a.r), cv = smoothstep(0.10, 0.70, a.r); al *= 0.91; vec3 ve = veil2(u, z), bg = behind(clamp(-gr * vec2(0.012, 0.018), -0.03, 0.03)) * exp(-vec3(0.42, 0.12, 0.09) * min(a.r, 2.5)) + vec3(0.02, 0.10, 0.11) * wh * min(a.r, 1.5) * tr;
  vec3 o = (wh * tr + ve) * al + bg * (cv * (1.0 - al)); float oa = al + cv * (1.0 - al);
  float n1 = lairN(vec2(dot(P, vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])), P.y - uLT.x * 0.9) * 0.055, 2.0).a, mi = min(0.60, 1.0 - exp(-a.b * (0.55 + 0.9 * n1))); vec3 mc = li * 0.80; mc = mc / (1.0 + 0.7 * max(mc.r, max(mc.g, mc.b))) * tr + ve;
  gl_FragColor = vec4(o * (1.0 - mi) + mc * mi, oa + mi - oa * mi);`, 8.5);
  // 只画正在飞的：落完的拿掉，还没轮到喷的先等着（以前全部先算进去，E 砸下来那一刻会多出三十几万个三角形）
  const MOST = lo ? 6e4 : 1.2e5; let few = false, cap = MOST, ez = 1, ez1 = 1;   // ez＝整格太重时水珠剩几成（慢慢换，少掉的由大小、浓度补回来）
  const pack = () => { for (const s of sets) { const n0 = s.L.length; s.L = s.L.filter((q) => now < q[8]); const on = s.L.filter((q) => now > q[3] - 0.02); if (!s.dirty && s.L.length === n0 && on.length === s.on) continue; s.dirty = false; s.on = on.length; on.forEach((q, i) => { s.A[0].array.set(q.slice(0, 4), i * 4); s.A[1].array.set(q.slice(4, 8), i * 4); }); s.A.forEach((a) => { a.needsUpdate = true; }); s.g.instanceCount = s.g2.instanceCount = on.length; few = true; }
    if (few) { few = false; const all = sets.reduce((a, s) => a + s.on * s.n, 0), k = min(1, cap * ez / max(1, all)); U.uNK.value.set(k ** -0.25, k ** -0.5); for (const s of sets) { s.g.setDrawRange(0, Math.floor(s.n * k) * 3); if (s.g2 !== s.g) s.g2.setDrawRange(0, Math.floor(s.n * k / 6) * 3); } } };   // MOST＝同时最多几颗水珠（一颗一个三角形）：好几道叠在一起时每道少画一点
  return {
    rich(n = 0) { cap = lo ? MOST : n || MOST; few = true; },   // 出场影片那一下：水珠名额放宽或收紧（0＝平常）
    ease(v = 1) { ez1 = v; },   // 整格快到 110 万个三角形的时候：同时飞的水珠少画几成（bossroom.js 的管家）
    add(x, z, R, t0, H, kind, thin = 0) { const s = sets[kind > 0.5 ? 1 : 0], T = min(3.9, max(1.1, 0.784 * sqrt(H))) / U.uSG.value, e = t0 + (kind > 3.5 ? U.uWP.value.z + R / 420 + T * 1.25 : kind > 2.5 ? R / 34 + T * 1.25 : T * (kind > 0.5 ? 1.5 : 1.35)); if (s.L.length >= s.pool) s.L.shift(); s.L.push([x, z, R, t0, H, random(), kind, thin, e]); s.dirty = true; end = max(end, e); return e - t0; },
    draw(cam, src, t) {
      now = t; if (ez !== ez1) { ez += Math.max(-0.02, Math.min(0.02, ez1 - ez)); few = true; } pack(); if (lo) return; comp.visible = now < end && U.uSV.value > 0.01 && sets.some((s) => s.on); if (!comp.visible) return; const k = src.width > 1400 ? 0.5 : 1, w = max(2, Math.round(src.width * k)), h = max(2, Math.round(src.height * k));
      if (!rt) { rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); rt.texture.name = '濺起的水有多少'; rm = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rm.texture.name = '水霧有多少'; PS.name = '濺起的水有多少'; } if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      const tn = Math.tan(cam.fov * Math.PI / 360), r0 = renderer.getRenderTarget(), ac = renderer.autoClear, al = renderer.getClearAlpha(), cc = renderer.getClearColor(new THREE.Color()); const P = U.uPM.value, w2 = max(2, w >> 1), h2 = max(2, h >> 1); if (rm.width !== w2 || rm.height !== h2) rm.setSize(w2, h2); U.tSpr.value = U.tSp2.value = null; renderer.autoClear = false; renderer.setClearColor(0x000000, 0);
      // 先画水雾（一半大小，只有最前面那几颗是雾），再画水珠
      { const was = sets.map((s) => s.g.drawRange.count); sets.forEach((s, i) => s.g.setDrawRange(0, min(was[i], (i ? 1500 : 60) * 3))); P.x = 2; U.uSR.value.set(2 * tn / h2, 0.5 / tn, 1 / w2, 1 / h2); renderer.setRenderTarget(rm); renderer.clear(); renderer.render(PS, cam); sets.forEach((s, i) => s.g.setDrawRange(0, was[i])); }
      P.x = 1; U.uSR.value.set(2 * tn / h, 0.5 / tn, 1 / w, 1 / h); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(PS, cam); P.x = 0; renderer.setClearColor(cc, al); renderer.setRenderTarget(r0); renderer.autoClear = ac; U.tSpr.value = rt.texture; U.tSp2.value = rm.texture;
    },
    fade(v) { U.uSV.value = v; },
    mirror(on) { for (const m of MM) m.visible = on; if (!lo) U.uPM.value.set(...(on ? PR : PM)); },   // 画倒影前后叫
    path(x, z, yaw, g, sec = 0) { const P = U.uWP.value, Y = U.uWY.value; P.x = x; P.y = z; if (sec) P.z = sec; if (yaw === null) return; for (let i = g <= 0 ? 0 : Math.floor(g * 10) + 1; i < 26; i++) Y[i] = yaw; },   // 光束现在指着哪边（g＝射了几秒）：还没到的那些格先填现在的方向
    airy(v) { for (const s of sets) for (const q of s.L) if (q[3] < now && q[7] < v) { q[7] = v; s.dirty = true; } },   // 飞着的雾变淡：中间放薄的那个数慢慢加上去
    heavy(v) { U.uSG.value = sqrt(v); },   // 换几倍重
    tick(t) { now = t; if (lo || !comp.visible) pack(); },
    off() { end = -1; for (const s of sets) { s.L = []; s.dirty = true; } pack(); if (comp) comp.visible = false; },
    free() { if (rt) { rt.dispose(); rm.dispose(); } rt = rm = null; U.tSpr.value = U.tSp2.value = null; }, mats: () => { const g = new THREE.Group(); if (thick) for (const m of PS.children) g.add(new THREE.Mesh(m.geometry, thick)); return g; }, get tris() { return N[0] * 12 + N[1] * 2; },
  };
}
