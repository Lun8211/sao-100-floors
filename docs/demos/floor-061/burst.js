// burst.js — 星塵招式一颗颗炸开的那一下（2026-12-26）：0 星火、1 水晶、2 電光、3 泡泡
//   最早是玻璃泡泡，后来是一团彩色的气（像棉花，又挡住王）。现在三种都是细的、硬的、一瞬间的东西：看得穿，不会把王盖白
//   0 星火：几百根很细的火丝往外喷，被空气拖慢、往下坠，快灭的时候噼啪闪一下；另外一批是慢慢飘的余烬
//   1 水晶：一颗颗尖尖的水晶炸碎、打着转飞出去；透过去看得到后面（折歪），转到对着光就闪一下
//   2 電光：十几条电弧从中心往外窜，有几条贴着水面爬；一秒换十几次样子
//   3 泡泡：一颗小白星炸开，一瞬间撑成一颗厚玻璃球（真的把后面的画面折歪），两三层玻璃边错开；里面是粉色的云和一大把星屑；接着玻璃一段段化成软软的花瓣飘走，最后只剩星屑
//   炸一次＝一份资料：iA 在哪、多大；iB 几秒开始、随机、多亮、多久；iC 整团往哪边冲、火丝用几成。每一根怎么飞全部在显卡上算
import * as THREE from 'three';

export const BURSTS = ['星火', '水晶', '電光', '泡泡'];

const RND = /* glsl */`
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(uint a, uint b, uint c) { return vec3(pcg(uvec3(a, b, c))) * (1.0 / 4294967295.0); }
vec3 ball(vec2 a) { float z = 2.0 * a.x - 1.0, q = sqrt(max(0.0, 1.0 - z * z)), w = 6.2831853 * a.y; return vec3(q * cos(w), z, q * sin(w)); }
// 有几股喷得特别远、有几边很短：整团才不会是一颗完美的圆球
float lobes(vec3 d, float s) { float l = 0.5 + 0.30 * sin(dot(d, vec3(2.9, 2.1, -3.3)) + s * 40.0) + 0.24 * sin(dot(d, vec3(-5.1, 4.3, 3.7)) + s * 71.0) + 0.18 * sin(dot(d, vec3(8.3, -7.1, 9.7)) + s * 23.0); return 0.30 + 1.05 * clamp(l, 0.0, 1.0); }
`;

const HALL = /* glsl */`// 水晶、泡泡照出来的房间：一排暖色的窗、头顶一束光、底下是暗暗的水
vec3 hall(vec3 d) { float day = clamp(dot(uLG[0], vec3(0.33)) * uLT.y, 0.25, 1.4), w = smoothstep(0.30, 0.70, sin(atan(d.x, d.z) * 9.0)) * smoothstep(0.04, 0.12, d.y) * smoothstep(0.55, 0.45, d.y); return vec3(0.022, 0.030, 0.045) + vec3(1.0, 0.80, 0.50) * (w * 1.5 * day) + vec3(0.75, 0.88, 1.0) * (smoothstep(0.78, 0.96, d.y) * 1.8 * day) + vec3(0.04, 0.11, 0.16) * smoothstep(-0.05, -0.7, d.y); }
`;

export function buildBurst({ many, shade, FADE, lo = false, fine = null }) {
  // ───── 星火 ─────
  const M = lo ? 70 : 320, P = [], I = []; for (let i = 0; i < M; i++) { P.push(0, -1, i, 0, 1, i, 1, -1, i, 1, 1, i); const a = i * 4; I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const SP = many(P, I, lo ? 16 : 26, 3, '王炸開的星火', FADE + RND + /* glsl */`
attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec4 vK; vec3 v0; float kd, gr;
vec3 path(float t) { t = max(t, 0.0); float E = (1.0 - exp(-kd * t)) / kd; vec3 p = iA.xyz + v0 * E - vec3(0.0, gr * (t - E) / kd, 0.0); if (p.y < 0.06) p.y = 0.06 + (0.06 - p.y) * 0.16; return p; }   // 碰到水面：贴着水跳一下
void main() {
  float id = floor(position.z + 0.5), R = iA.w; uint n = uint(id), s = uint(iB.y * 60000.0); vec3 a = rnd(n, s, 1u), b = rnd(n, s, 2u), c = rnd(n, s, 3u); float slow = step(0.76, c.x), L = iB.w * mix(0.35 + 0.85 * b.x, 1.2 + 1.3 * b.x, slow), t = uLT.x - iB.x - 0.03 * a.z, g = t / L; bool ok = t > 0.0 && g < 1.0 && fract(id * 0.61803) < iC.w;   // slow＝慢慢飘的余烬
  vec3 d = ball(a.xy); if (iA.y < R) d.y = abs(d.y) * 0.92 + 0.04; v0 = d * (R * lobes(d, iB.y) * mix(2.6 + 9.0 * b.y * b.y, 0.8 + 1.8 * b.y, slow)) + iC.xyz * (R * mix(2.6, 0.9, slow) * (0.3 + c.y)) + vec3(0.0, R * mix(2.2, 0.8, slow), 0.0); kd = mix(1.7 + 1.7 * b.z, 2.4, slow); gr = mix(12.0, 1.1, slow);
  float tl = min(max(t, 0.0), 0.055 + 0.055 * c.z + 0.050 * exp(-t * 7.0)), u = position.x; vec3 q0 = path(t), q1 = path(t - tl), wn = vec3(sin(t * 2.3 + c.y * 60.0), 0.6 * sin(t * 1.9 + c.z * 60.0), cos(t * 2.7 + a.z * 60.0)) * (0.35 * slow * min(t, 1.5)), p = mix(q0, q1, u) + wn;
  vec3 e = (viewMatrix * vec4(p, 1.0)).xyz; vec2 dv = (mat3(viewMatrix) * (q0 - q1)).xy; float ln = length(dv), z = max(-e.z, 0.5), cr = step(0.78, c.z) * smoothstep(0.78, 0.82, g) * smoothstep(0.94, 0.88, g), w0 = mix(0.028 + 0.045 * c.y * c.y, 0.026, slow) * (1.0 + 2.2 * cr), w = max(w0, z * 0.00060); dv = ln > 1e-4 ? dv / ln : vec2(0.0, 1.0);   // cr＝快灭的时候噼啪一下
  e.xy += (vec2(-dv.y, dv.x) * position.y + dv * (1.0 - 2.0 * u)) * (w * 3.0);
  float fl = 0.62 + 0.38 * sin(t * (22.0 + 34.0 * b.x) + b.y * 40.0), br = iB.z * (w0 / w) * pow(max(1.0 - g, 0.0), mix(1.35, 0.7, slow)) * mix(1.0, fl, smoothstep(0.15, 0.5, g)) * mix(1.0, 0.55, slow) * (1.0 + 7.0 * cr) * smoothstep(2.5, 6.0, z) * mix(0.10, 1.0, smoothstep(0.15, 1.10, length(p - iA.xyz) / R));   // 还挤在中间的先暗着，飞散开来才亮：不会白成一团
  vQ = vec2(u, position.y); vK = vec4(br * thru(p), min(1.0, 0.85 * exp(-t * mix(6.5, 3.0, slow)) + cr), c.y, clamp(w * 3.0 / (ln + w * 6.0), 0.01, 0.5)); vHu = hueAt(p); gl_Position = ok ? projectionMatrix * vec4(e, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
varying vec2 vQ; varying vec4 vK;
void main() {
  float k = vK.w, x = vQ.x, ax = x < k ? (k - x) / k : 0.0, r2 = vQ.y * vQ.y + ax * ax, tail = x < k ? 1.0 : pow(max(0.0, 1.0 - (x - k) / (1.0 - k)), 1.5); if (r2 > 1.0) discard;
  float co = exp(-r2 * 12.0), gl = exp(-sqrt(r2) * 4.5) * (1.0 - r2); vec3 tn = mix(vec3(0.44, 0.20, 1.0), vec3(1.0, 0.34, 0.80), smoothstep(0.25, 0.95, vK.z)), c = mix(tn * 0.42, vec3(1.0, 0.94, 0.88), vK.y) * (co * 6.0 * tail) + tn * (gl * 0.9 * tail);
  gl_FragColor = vec4(soft(c, 0.75) * (vK.x * spare(0.3)), 0.0);`, 9.2);
  if (lo) return { SP, CR: null, AR: null, BB: null, DU: null, RM: null, PT: null, tris: M * 2 * 16 };

  // ───── 水晶：五条边、一头长一头短，每个角都歪一点；一面一个方向（切得平平的）─────
  const CM = 54, cp = [], cu = []; for (let i = 0; i < CM; i++) for (let j = 0; j < 5; j++) for (const u of [1, -1]) for (let k = 0; k < 3; k++) { cp.push(k, j, i); cu.push(u); }
  const CR = many(cp, null, 24, 3, '王炸開的水晶', FADE + RND + /* glsl */`
attribute float aU; attribute vec4 iA, iB, iC; flat varying vec3 vN; varying vec3 vP, vE; flat varying vec4 vK;
mat3 turn(vec3 u, float a) { float c = cos(a), s = sin(a), q = 1.0 - c; return mat3(c + u.x * u.x * q, u.y * u.x * q + u.z * s, u.z * u.x * q - u.y * s, u.x * u.y * q - u.z * s, c + u.y * u.y * q, u.z * u.y * q + u.x * s, u.x * u.z * q + u.y * s, u.y * u.z * q - u.x * s, c + u.z * u.z * q); }
vec3 corner(float k, uint n, uint s) { if (k < 0.5) { vec3 h = rnd(n, s, aU > 0.0 ? 30u : 31u); return vec3((h.x - 0.5) * 0.16, aU > 0.0 ? 0.80 + 0.35 * h.y : -0.30 - 0.25 * h.y, (h.z - 0.5) * 0.16); } float j = mod(position.y + k - 1.0, 5.0); vec3 h = rnd(n * 8u + uint(j + 0.5), s, 40u); float an = (j + 0.55 * (h.x - 0.5)) * 1.2566371, q = 0.13 + 0.12 * h.y; return vec3(cos(an) * q, 0.16 * (h.z - 0.5), sin(an) * q); }
void main() {
  uint n = uint(position.z + 0.5), s = uint(iB.y * 60000.0); vec3 a = rnd(n, s, 11u), b = rnd(n, s, 12u), c = rnd(n, s, 13u); float R = iA.w, L = iB.w * (0.9 + b.x), t = max(uLT.x - iB.x, 0.0), g = t / L, sz = (0.26 + 1.9 * pow(c.x, 3.0)) * (0.60 + 0.10 * R);
  vec3 d = ball(a.xy); if (iA.y < R) d.y = abs(d.y); vec3 v = d * (R * lobes(d, iB.y) * (1.5 + 4.5 * b.y * b.y)) + iC.xyz * (R * 1.6 * (0.3 + c.y)) + vec3(0.0, R, 0.0), p = iA.xyz + d * (0.12 * R) + v * ((1.0 - exp(-0.9 * t)) / 0.9) - vec3(0.0, 6.5 * t * t, 0.0);
  mat3 T = turn(normalize(b - 0.48), c.z * 40.0 + t * (3.0 + 12.0 * c.y) * (a.z > 0.5 ? 1.0 : -1.0)); vec3 A = corner(0.0, n, s), B = corner(1.0, n, s), C = corner(2.0, n, s), N = normalize(cross(B - A, C - A)); if (dot(N, A + B + C) < 0.0) N = -N;
  float k = sz * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.82, g) * smoothstep(2.0, 5.0, length(p - cameraPosition)), i = position.x; bool ok = uLT.x > iB.x && g < 1.0 && p.y > -k;
  vN = T * N; vP = p + T * (i < 0.5 ? A : i < 1.5 ? B : C) * k; vE = i < 0.5 ? vec3(1.0, 0.0, 0.0) : i < 1.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0); vK = vec4(t, c.y, exp(-t * 3.0), k); vHu = hueAt(p); gl_Position = ok ? projectionMatrix * viewMatrix * vec4(vP, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
uniform vec4 uQL[3]; uniform vec3 uQC[3]; flat varying vec3 vN; varying vec3 vP, vE; flat varying vec4 vK; float thru(vec3 P) { return lairFog(vec3(1.0), P, cameraPosition).g - lairFog(vec3(0.0), P, cameraPosition).g; }
${HALL}void main() {
  vec3 N = vN, V = normalize(cameraPosition - vP); float nv = dot(N, V); if (nv <= 0.0) discard; vec3 R = reflect(-V, N); float F = 0.05 + 0.95 * pow(1.0 - nv, 5.0);
  vec3 sn = lairSun(vP) * 0.6, ti = spin(mix(vec3(0.62, 0.54, 1.0), vec3(0.96, 0.66, 0.98), vK.y), vHu), c = hall(R) * (0.30 + 3.0 * F) + sn * (pow(max(dot(R, -uLK), 0.0), 60.0) * 7.0);
  for (int i = 0; i < 3; i++) if (uQL[i].w > 0.0) { vec3 l = uQL[i].xyz - vP; float d2 = dot(l, l); c += uQC[i] * ((0.015 + 6.0 * pow(max(dot(R, l) / sqrt(d2), 0.0), 40.0)) / (1.0 + d2 / (uQL[i].w * uQL[i].w))); }
  vec3 w = R * 5.0, f = fract(w) - 0.5; c += vec3(1.0, 0.95, 0.90) * (smoothstep(0.30, 0.0, length(f)) * step(0.74, h3(dot(floor(w), vec3(1.0, 7.0, 31.0))).x) * 5.0);   // 转到某个角度就闪一下
  vec3 fc = floor(vE * 3.0 + 0.5), N2 = normalize(h3(dot(fc, vec3(3.0, 11.0, 29.0)) + vK.y * 97.0) - 0.5 - 0.35 * N); c += ti * hall(reflect(refract(-V, N, 0.64), N2)) * (0.9 * (1.0 - F));   // 里面的切面：光在里头再折一次
  float ed = min(vE.x, min(vE.y, vE.z)), el = smoothstep(fwidth(ed) * 1.6 + 0.015, 0.0, ed); c += ti * ti * (vK.z * (0.03 + 0.5 * (1.0 - nv) * (1.0 - nv)) + el * (0.05 + 0.6 * vK.z));   // 刚炸开的时候里面还在发光；棱边亮一点
  vec2 o = (mat3(viewMatrix) * N).xy * 0.030; vec3 bg = uMir > 0.5 ? vec3(0.02, 0.03, 0.05) : vec3(behind(o * 0.90).r, behind(o).g, behind(o * 1.12).b); float s = spare(0.25);   // 透过去看到后面：红绿蓝歪得不一样多
  gl_FragColor = vec4((softh(c, 0.9, 0.0) * thru(vP) + bg * ti * ((0.28 + 0.72 * nv) * (1.0 - F))) * s, s);`, 9.4);
  CR.m.geometry.setAttribute('aU', new THREE.Float32BufferAttribute(cu, 1));

  // ───── 電光：0～7 从中心窜出去（前四条贴着水面爬）、8～12 从别条中间分出来 ─────
  const AM = 13, AS = 22, ap = [], ai = []; for (let i = 0; i < AM; i++) for (let k = 0; k <= AS; k++) { const a = (i * (AS + 1) + k) * 2; ap.push(k / AS, -1, i, k / AS, 1, i); if (k < AS) ai.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const AR = many(ap, ai, 24, 3, '王炸開的電光', FADE + RND + /* glsl */`
attribute vec4 iA, iB, iC; varying vec4 vR;
vec3 zg(float q, float r) { float i = floor(q), f = fract(q); return mix(h3(i + r), h3(i + 1.0 + r), f) - 0.5; }
vec3 zig(float s, float r) { return zg(s * 3.0, r) * 0.52 + zg(s * 8.0, r + 13.0) * 0.28 + zg(s * 21.0, r + 29.0) * 0.13; }
vec3 way(uint n, uint s, uint f, float u, float r) {   // 第 n 条、换到第几个样子、走到几成
  vec3 h = rnd(n, s, 21u), j = rnd(n, s + f * 131u, 22u), d = normalize(ball(h.xy) + (j - 0.5) * 0.7); float R = iA.w, len = R * (0.9 + 1.7 * h.z * h.z + 0.5 * j.x), k = smoothstep(0.0, 0.14, u); vec3 q = zig(u, r + float(n) * 7.0) * (len * 0.42 * k);
  vec2 e = normalize(d.xz + 1e-3); if (iA.y < R) d.y = abs(d.y); bool sea = n < 4u && iA.y < R * 1.6; vec3 p = sea ? vec3(iA.x + e.x * len * 1.5 * u + q.x, 0.12 + iA.y * pow(1.0 - u, 9.0), iA.z + e.y * len * 1.5 * u + q.z) : iA.xyz + d * (len * u) + q; p.y = max(p.y, 0.12); return p; }   // sea＝贴着水面爬的
vec3 on(uint n, uint s, uint f, float u, float r) { bool br = n >= 8u; vec3 h = rnd(n, s + f * 17u, 24u), p = way(br ? n - 8u : n, s, f, br ? 0.25 + 0.45 * h.x : u, r); if (br) { p += (normalize(h - 0.45) * u + zig(u, r + float(n) * 11.0) * smoothstep(0.0, 0.2, u) * 0.5) * (iA.w * 0.75); p.y = max(p.y, 0.12); } return p; }
void main() {
  float t = uLT.x - iB.x, a = t / iB.w, q = max(t, 0.0) * 15.0, r = floor(q) * 3.7 + iB.y * 97.0, u = position.x; uint n = uint(position.z + 0.5), s = uint(iB.y * 60000.0), f = uint(floor(q)); bool ok = a >= 0.0 && a < 1.0; vec3 P = on(n, s, f, u, r), e = (viewMatrix * vec4(P, 1.0)).xyz, e2 = (viewMatrix * vec4(on(n, s, f, u + 0.02, r), 1.0)).xyz, N = cross(e2 - e, e); N /= max(length(N), 1e-4);
  float w0 = (0.16 + 0.045 * iA.w) * (1.0 - 0.62 * u) * (n < 8u ? 1.0 : 0.62), w = max(w0, -e.z * 0.0016), v = iB.z * (w0 / w) * (0.14 + 0.86 * exp(-fract(q) * 3.0)) * step(0.24, rnd(n, s + f * 131u, 25u).x) * (1.0 - a * a) * (n < 8u ? 1.0 : 0.6); e += N * position.y * w; vR = vec4(u, position.y, v * thru(P), 0.0); vHu = 0.8 * hueAt(P); gl_Position = ok ? projectionMatrix * vec4(e, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
varying vec4 vR;
void main() {
  float x = abs(vR.y), w = max(0.085, fwidth(vR.y) * 0.8), q = x / w; vec3 c = mix(vec3(0.58, 0.30, 1.0), vec3(0.30, 0.22, 1.0), x) * (exp(-x * 3.4) * (1.0 - x * x) * 2.4) + vec3(0.95, 0.93, 1.0) * (exp(-q * q) * (0.085 / w) * 14.0);
  gl_FragColor = vec4(soft(c, 0.72) * (vR.z * smoothstep(1.0, 0.92, vR.x) * spare(0.5)), 0.0);`, 10.2);

  // ───── 泡泡：玻璃球壳和里面的云 ─────   iA 在哪、多大；iB 几秒炸开、随机、慢几倍、里面的云多浓（旁边陪衬的淡一点）
  //   下面的 T 都是「炸开后几秒」：0.10 撑到九成、0.20～0.36 玻璃化开、0.85 云散光
  const BVS = FADE + /* glsl */`
attribute vec4 iA, iB; varying vec2 vQ, vS; varying vec4 vK; varying float vT;
void main() {
  float T = (uLT.x - iB.x) / iB.z, s = iA.w * (1.10 - 0.95 * exp(-max(T, 0.0) / 0.050) + 0.16 * max(T - 0.22, 0.0)); bool ok = T > 0.0 && T < 0.9; vec4 c = viewMatrix * vec4(iA.xyz, 1.0); float z = max(-c.z, 1.0); s *= z / sqrt(max(z * z - s * s, 0.2 * z * z));
  vS = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * (0.5 * s / z); vQ = position.xy * PAD; c.xy += vQ * s; vK = vec4(T, iB.y, s, iB.w); vT = thru(iA.xyz) * smoothstep(2.0, 7.0, z - s * 0.6); vHu = bhue(iA.xyz); gl_Position = ok ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
}`, SHELL = /* glsl */`
varying vec2 vQ, vS; varying vec4 vK; varying float vT;
float own(vec2 q) { return clamp(vHu + uBH * 0.50 * clamp(q.y * 0.85 + q.x * 0.40, -1.0, 1.0), -2.45, 1.12); }   // 每颗自己也渐变：右上暖、左下冷
// 球壳：T 几秒、d 离中心多远（1＝最外面）、di 离里面那层的中心多远（1＝里面那层）、an／ai 角度、brk 化开几成、on 还在不在
#define SHELL_AT float T = vK.x, sd = vK.y, l = length(vQ), px = fwidth(l) * 0.9 + 1e-4, an = atan(vQ.y, vQ.x), d = l / (1.0 + 0.012 * sin(an * 2.0 + sd * 20.0 + T * 14.0) + 0.008 * sin(an * 3.0 - T * 17.0 + sd * 9.0)), zz = sqrt(max(1.0 - d * d, 0.0)); vec3 h = h3(sd * 61.0); float ri = 0.69 + 0.10 * h.x; vec2 qi = vQ - vec2(h.y - 0.5, -0.45 * h.z) * 0.19; float di = length(qi) / ri, ai = atan(qi.y, qi.x); vec4 na = lairN(vec2(an * 0.318310 + sd * 7.0, sd * 13.0 + T * 0.12), 0.0); float brk = smoothstep(0.17, 0.33, T + 0.20 * (na.a - 0.5)), on = (1.0 - brk) * smoothstep(0.0, 0.012, T);
`;
  const BQ = [[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3]], BB = many(...BQ, 120, 2, '王的泡泡', BVS.replace('PAD', '1.16'), HALL + SHELL + /* glsl */`
void main() {
  SHELL_AT if (d > 1.15) discard; vec2 u = vQ / max(l, 1e-4);
  // 厚玻璃：两圈之间把后面的画面整个折过来（越靠外折得越多），中间只放大一点点；红绿蓝折得不一样多
  float din = d / max(di, 1e-3), s = clamp((d - din) / max(1.0 - din, 1e-3), 0.0, 1.0), body = smoothstep(1.0, 1.0 - 2.5 * px, d), gap = smoothstep(1.0 - px, 1.0 + px, di) * body, ro = mix(d * 0.93, mix(1.32, -0.30, pow(s, 0.8)), gap), cov = uMir > 0.5 || uDn.z < 0.5 ? 0.0 : (gap * 0.72 + (body - gap) * 0.20) * on; vec3 bg = vec3(0.0);
  if (cov > 0.004) bg = vec3(behind(u * ((ro * 0.955 - d) * vS)).r, behind(u * ((ro - d) * vS)).g, behind(u * ((ro * 1.045 - d) * vS)).b) * mix(vec3(1.02, 0.86, 1.0), spin(vec3(1.10, 0.62, 0.90), own(vQ)), 0.75 * uBH);
  vec3 N = vec3(vQ, zz), W = (2.0 * zz * N - vec3(0.0, 0.0, 1.0)) * mat3(viewMatrix), pk = vec3(1.0, 0.20, 0.62), wm = vec3(1.0, 0.62, 0.76);
  // 里面的星云：前后两层转的方向相反（看得出有深度），从下往上 紫蓝 → 粉 → 蜜桃，亮的地方有细丝；一开始中间是白热的
  float g1 = T * 2.4 + 1.5 * d + sd * 9.0, g2 = -T * 1.5 + 1.1 * d + sd * 23.0; vec2 p1 = vec2(vQ.x * cos(g1) - vQ.y * sin(g1), vQ.x * sin(g1) + vQ.y * cos(g1)) / (0.50 + 0.70 * zz), p2 = vec2(vQ.x * cos(g2) - vQ.y * sin(g2), vQ.x * sin(g2) + vQ.y * cos(g2)) / (0.85 + 0.25 * zz);
  vec4 n = lairN(p1 * 0.17 + sd * 5.0, 0.0), m = lairN(p1 * 0.44 + (n.gb - 0.5) * 0.50 - sd * 3.0, 0.0), k = lairN(p2 * 0.36 + (n.rg - 0.5) * 0.30 + sd * 11.0, 0.0);
  float cl = smoothstep(0.40, 0.66, n.a * 0.50 + m.a * 0.50), cb = smoothstep(0.44, 0.72, k.a * 0.65 + n.r * 0.35), th = pow(max(0.0, 1.0 - abs(2.0 * m.a - 1.0)), 12.0) + 0.6 * pow(max(0.0, 1.0 - abs(2.0 * k.a - 1.0)), 14.0), ball = 1.0 - smoothstep(0.55, 1.06, d + 0.55 * (0.5 - n.a) * (0.30 + brk)), hz = smoothstep(0.015, 0.09, T) * exp(-max(T - 0.16, 0.0) * 4.4) * smoothstep(0.88, 0.60, T) * vK.w, gy = clamp(0.5 + 0.55 * vQ.y + (n.r - 0.5) * 1.5, 0.0, 1.0);
  vec3 hc = gy < 0.5 ? mix(vec3(0.20, 0.12, 1.0), pk, gy * 2.0) : mix(pk, vec3(1.0, 0.46, 0.34), gy * 2.0 - 1.0), c = hc * (ball * hz * (0.02 + 1.15 * cl * cl + 0.40 * cb * cb * (1.0 - cl)) * (0.50 + 0.50 * zz)) + mix(hc, vec3(1.0, 0.82, 0.92), 0.50) * (ball * hz * th * (0.35 + 1.1 * cl));
  float cs = max(1.0, vK.z / 3.2), cw = smoothstep(0.42, 1.0, vK.w); c += vec3(1.0, 0.88, 0.92) * ((exp(-d * d * cs * mix(12.0, 60.0, smoothstep(0.0, 0.13, T))) * exp(-T * (14.0 + 3.0 * cs)) * 3.6 + exp(-d * d * cs * 160.0) * exp(-T * 6.0) * 1.0) * cw) + pk * (exp(-d * d * 3.2) * exp(-T * 11.0) * 1.5 * (0.25 + 0.75 * cw) + gap * on * (0.03 + 0.14 * s * s + 0.40 * exp(-T * 12.0))) + hall(W) * ((0.03 + 0.97 * pow(1.0 - zz, 4.0)) * 0.70 * on * body) + mix(pk, vec3(0.62, 0.45, 1.0), 0.4) * (exp(-abs(d - 0.98) * 22.0) * 0.20 * on);
  c += hc * (uBH * body * on * (0.07 + 0.16 * s)); float al = clamp(ball * hz * (0.05 + 0.24 * cl + 0.16 * cb), 0.0, 0.5), k1 = 1.0, k2 = 1.0; if (uDn.z > 0.5) { float sc = eye(texelFetch(tDp, ivec2(fcd()), 0).r), ec = eye(gl_FragCoord.z); k1 = clamp((sc - ec + vK.z * zz * 0.9) / 0.6, 0.0, 1.0); k2 = clamp((sc - ec + vK.z * zz) / max(1.6 * vK.z * zz, 0.4), 0.0, 1.0); }   // 前半颗露在水面、石台前面，后半颗被挡住
  cov *= k1; al *= k2; gl_FragColor = vec4(softh(c, 0.20, own(vQ)) * (vT * mix(k2, k1, 0.6)) + bg * (cov * vT * (1.0 - al)), (al + cov - al * cov) * vT);`, 11.9);
  // ───── 泡泡：玻璃的亮边（细节层：用真正的 4K 画，才会细、才会利）─────
  const rg = new THREE.InstancedBufferGeometry(), rp = [], rq = [], RS = 20; for (let i = 0; i <= RS; i++) { const a = i / RS * Math.PI * 2; for (const q of [0.396, 1.022]) rp.push(Math.cos(a) * q, Math.sin(a) * q, 0); if (i < RS) { const k = i * 2; rq.push(k, k + 1, k + 3, k, k + 3, k + 2); } } rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rp), 3)); rg.setAttribute('iA', BB.A[0]); rg.setAttribute('iB', BB.A[1]); rg.setIndex(rq); rg.instanceCount = 120;
  const RM = shade(rg, '王的泡泡玻璃邊', BVS.replace('PAD', '1.06'), SHELL + /* glsl */`
float lobe(float a, float p) { return pow(0.5 + 0.5 * cos(a), p); }
// 一道弯弯的反光：x 离玻璃边多远（正＝往外）、wi／wo 往里、往外各多宽；细到不满一个点就变淡，不会闪
float arc(float x, float wi, float wo, float px) { float w = max(x < 0.0 ? wi : wo, px), k = x / w; return exp(-k * k) * min(1.0, wi / px); }
void main() {
  SHELL_AT if (d > 1.05 || di < 0.80) discard; float wd = 1.0 + 3.5 * brk, ph = 0.95 + (h.x - 0.5) * 1.1 + T * 0.9;   // 光从右上方来
  // 对着光的地方又粗又亮，两头越来越细（最外面、紧挨着的第二道、外面那层的里侧、里面那层、再里面一道）
  float q1 = lobe(an - ph, 3.5) + 0.70 * lobe(an - ph - 3.4, 7.0), q2 = lobe(an - ph - 0.5, 6.0) + 0.6 * lobe(an - ph + 2.5, 9.0), q3 = 0.9 * lobe(ai - ph + 0.3, 3.0) + 0.9 * lobe(ai - ph - 2.9, 6.0), q4 = lobe(ai - ph - 2.6, 7.0) + 0.5 * lobe(ai - ph + 0.8, 9.0);
  float r1 = arc(d - 0.986, (0.007 + 0.018 * q1) * wd, (0.0025 + 0.004 * q1) * wd, px) * (0.075 + 1.45 * q1) + arc(d - 0.957, 0.0035 * wd, 0.0035 * wd, px) * (0.015 + 0.65 * q1), r2 = arc(d - 0.915 + 0.014 * sin(an + sd * 9.0), (0.0025 + 0.008 * q2) * wd, 0.004 * wd, px) * (0.012 + 0.95 * q2), r3 = arc(di - 1.0, (0.004 + 0.006 * q3) * wd, (0.005 + 0.022 * q3) * wd, px / ri) * (0.055 + 1.25 * q3) * smoothstep(1.0, 0.95, d), r4 = arc(di - 0.90, (0.003 + 0.010 * q4) * wd, 0.004 * wd, px / ri) * (0.010 + 0.60 * q4);
  // 弯弯的反光：右上一片（靠外的一侧亮、往里慢慢淡）、左下小小一片
  float a1 = abs(mod(an - ph + 3.14159265, 6.2831853) - 3.14159265), a2 = 3.14159265 - a1, w1 = smoothstep(0.785, 0.868, d) * smoothstep(0.898, 0.876, d) * smoothstep(0.46, 0.20, a1), w2 = smoothstep(0.850, 0.880, d) * smoothstep(0.900, 0.886, d) * smoothstep(0.28, 0.08, a2);
  float rim = (r1 + r2 + r3 + r4) * (0.65 + 0.7 * na.g) + step(1.0, di) * (w1 * 0.36 + w2 * 0.26) * (0.6 + 0.8 * na.a); vec3 ir = 0.5 + 0.5 * cos(6.2831853 * (vec3(0.02, 0.36, 0.64) + an * 0.318310 + d * 2.2 + sd * 3.0 + T * 0.5)), wm = vec3(1.0, 0.66, 0.78);   // ir＝珠光：粉 → 金 → 青 → 紫
  vec3 c = mix(mix(wm, vec3(1.0, 0.90, 0.92), min(rim * 0.6, 1.0)), ir * vec3(1.15, 0.95, 1.30), 0.36 - 0.16 * uBH) * mix(vec3(1.0), vec3(1.12, 0.50, 0.86), 0.62 * uBH) * (rim * 3.6 * on / (1.0 + 0.8 * brk)); float k1 = 1.0; if (uDn.z > 0.5) k1 = clamp((eye(texelFetch(tDp, ivec2(fcd()), 0).r) - eye(gl_FragCoord.z) + vK.z * zz * 0.9) / 0.6, 0.0, 1.0);
  gl_FragColor = vec4(softh(c, 0.22, own(vQ)) * (vT * k1), 0.0);`, 11.95, { to: fine }); RM.visible = false;

  // ───── 泡泡：星屑（前面 DN 颗）、花瓣（PN 片）、开头那颗星（最后一张）─────
  const DN = 250, PN = 12, sq = (a0, a1) => { const p = [], q = []; for (let i = a0; i < a1; i++) { const a = p.length / 3; p.push(-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i); q.push(a, a + 1, a + 2, a, a + 2, a + 3); } return [p, q]; }, [dp, di] = sq(0, DN);
  const DVS = FADE + RND + /* glsl */`
attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vK, vL;
vec3 way(vec3 d, float q, float T) { float a = 0.9 * T / (0.25 + q), c = cos(a), s = sin(a); vec3 p = d * (q * (1.0 - 0.90 * exp(-T / (0.045 + 0.05 * q)) + 0.34 * (1.0 - exp(-T * 1.8)))); return iA.xyz + vec3(p.x * c + p.z * s, p.y - 0.20 * T * T, p.z * c - p.x * s) * iA.w; }   // 一下子冲开，马上被拖慢，之后慢慢转、慢慢飘
void main() {
  float id = floor(position.z + 0.5), R = iA.w, T = (uLT.x - iB.x) / iB.z; uint n = uint(id), s = uint(iB.y * 60000.0); vec3 a = rnd(n, s, 51u), b = rnd(n, s, 52u), c = rnd(n, s, 53u), e = vec3(0.0); vec2 q = position.xy; bool ok = T > 0.0; vQ = q; vL = vec4(1.0, 0.0, 0.0, 0.0); T = max(T, 0.0); vK = vec4(0.0);
  if (id < ${DN}.0) { float L = 0.50 + 0.90 * b.x, big = c.x * c.x * c.x; ok = ok && T < L; vec3 g0 = rnd(n % 9u, s, 61u), d = c.z > 0.36 ? normalize(ball(g0.xy) * (0.35 + 0.65 * g0.z) + (b.zxy - 0.5) * 1.15) : ball(a.xy); float qr = c.z > 0.36 ? (0.16 + 0.62 * g0.z) + (a.z - 0.5) * 0.42 : 0.96 * pow(a.z, 0.5); qr = max(qr, 0.04); vec3 p0 = way(d, qr, T), p1 = way(d, qr, max(T - 0.016, 0.0)); ok = ok && p0.y > 0.0;
    e = (viewMatrix * vec4(p0, 1.0)).xyz; vec2 dv = (mat3(viewMatrix) * (p0 - p1)).xy; float z = max(-e.z, 0.5), w0 = R * (0.0044 + 0.0110 * big * c.x * c.x), w = max(w0, z * 0.00050), st = step(0.970, c.x), ln = min(0.5 * length(dv), 0.7 * w) * (1.0 - st); w *= 1.0 + 3.4 * st; float H = 2.6 * w + ln; dv = ln > 1e-4 ? normalize(dv) : vec2(1.0, 0.0); w0 *= 1.0 + 3.4 * st; e.xy += dv * (q.x * H - ln) + vec2(-dv.y, dv.x) * (q.y * 2.6 * w); vL = vec4(H, ln, 2.6 * w, st);
    vK = vec4(0.0, (w0 / w) * pow(max(1.0 - T / L, 0.0), 0.75) * (0.55 + 0.45 * sin(T * (18.0 + 30.0 * b.y) + b.z * 40.0)) * (0.45 + 1.3 * c.y * c.y) * smoothstep(2.0, 6.0, z) * thru(p0), exp(-T * 12.0), b.y); vHu = bhue(p0);
  } else if (id < ${DN + PN}.0) { float g = (T - 0.17 - 0.13 * a.z) / (0.34 + 0.16 * b.x), an = 6.2831853 * (id - ${DN}.0 + 0.8 * a.x) / ${PN}.0, sg = a.y > 0.5 ? 1.0 : -1.0, E = 1.0 - exp(-2.4 * max(g, 0.0)); ok = ok && g > 0.0 && g < 1.0; vec3 d = normalize(vec3(cos(an), sin(an), (b.y - 0.5) * 1.1)); vec2 ax = normalize(mix(vec2(-d.y, d.x) * sg, d.xy, 0.15 + 0.55 * b.z * E));
    vec3 p = iA.xyz + (d * mat3(viewMatrix)) * (R * (1.03 + 0.34 * E * (0.5 + c.x))) + vec3(0.0, R * 0.10 * E, 0.0); e = (viewMatrix * vec4(p, 1.0)).xyz; e.xy += ax * (q.x * R * (0.24 + 0.22 * c.y) * (0.75 + 0.6 * E)) + vec2(-ax.y, ax.x) * (q.y * R * (0.17 + 0.15 * c.z) * (0.8 + 0.4 * E)); ok = ok && p.y > -0.2;   // 从玻璃边上化下来：先贴着边，再往外翘
    vK = vec4(1.0, smoothstep(0.0, 0.22, g) * pow(1.0 - max(min(g, 1.0), 0.0), 1.5) * iB.w * thru(p), sg, b.x); vL = vec4(1.0, g, a.x, b.y); vHu = bhue(p);
  } else { ok = ok && T < 0.24; e = (viewMatrix * vec4(iA.xyz, 1.0)).xyz; e.xy += q * min(R, 3.5 + 0.25 * R) * vec2(3.4, 2.3); vK = vec4(2.0, exp(-T * 17.0) * smoothstep(0.24, 0.12, T) * iB.w * thru(iA.xyz), iB.y, T); vHu = bhue(iA.xyz); }
  gl_Position = ok ? projectionMatrix * vec4(e, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, DFS = /* glsl */`
varying vec2 vQ; varying vec4 vK, vL;
void main() {
  vec3 c = vec3(0.0), pk = vec3(1.0, 0.24, 0.62), wm = vec3(1.0, 0.80, 0.86); float al = 0.0, sf = 0.25;
  if (vK.x < 0.5) { float x = max(abs(vQ.x) * vL.x - vL.y, 0.0) / vL.z, r2 = x * x + vQ.y * vQ.y; if (r2 > 1.0) discard; if (vL.w > 0.5) { vec2 a = abs(vQ); c = wm * (exp(-r2 * 80.0) * 5.0 + exp(-a.y * 30.0) * pow(max(1.0 - a.x, 0.0), 2.2) * 1.8 + exp(-a.x * 30.0) * pow(max(1.0 - a.y, 0.0), 2.2) * 1.8) + pk * (exp(-sqrt(r2) * 7.0) * (1.0 - r2) * 0.45); } else c = mix(mix(vec3(1.0, 0.46, 0.74), vK.w > 0.92 ? vec3(0.50, 0.86, 1.0) : vec3(0.66, 0.42, 1.0), step(0.80, vK.w)), wm, max(vK.z, step(vK.w, 0.40))) * (exp(-r2 * 11.0) * 3.6) + pk * (exp(-sqrt(r2) * 4.5) * (1.0 - r2) * 0.40); }
  else if (vK.x < 1.5) { float x = vQ.x, y = vQ.y + (0.42 * x * x - 0.16) * vK.z, w = 0.16 + 0.62 * smoothstep(-1.0, 0.45, x), k = y / w, ed = (1.0 - x * x) * (1.0 - vQ.y * vQ.y), g = exp(-k * k * 2.6) * ed * ed * (0.55 + 0.45 * smoothstep(-0.9, 0.4, x)); vec4 n = lairN(vec2(x * 0.16 + vL.z * 7.0, y * 0.30 + vL.w * 5.0 - vL.y * 0.08), 0.0); g *= 0.25 + 1.05 * smoothstep(0.30 + 0.22 * vL.y, 0.66 + 0.10 * vL.y, n.a * 0.6 + n.r * 0.4 + 0.12 * g); c = mix(pk, vec3(1.0, 0.60, 0.76), min(g * 1.2, 1.0)) * (g * 0.62); al = g * 0.16; sf = 1.0; }   // 花瓣：头大尾细、边缘化开、里面有丝，越来越稀
  else { vec2 p = vQ * vec2(3.4, 2.3); float d = length(p), an = atan(p.y, p.x) + vK.z * 6.0, ry = pow(abs(cos(an * 2.5)), 90.0) * exp(-d * 1.5) + pow(abs(cos(an * 3.5 + 1.0)), 140.0) * exp(-d * 2.1) * 0.8, ed = smoothstep(1.0, 0.7, length(vQ)); c = (wm * (exp(-d * d * 60.0) * 1.4) + mix(pk, wm, 0.35) * (ry * 0.75 + exp(-abs(p.y) * 60.0) * exp(-abs(p.x) * 1.3) * 0.8) + pk * (exp(-d * 2.8) * 0.12)) * ed; sf = 1.0; }
  float k = vK.y * spare(sf); gl_FragColor = vec4(soft(c, 0.85) * k, al * min(k, 1.0));`, DU = many(dp, di, 34, 2, '王的泡泡裡的星屑', DVS, DFS, 12.0); fine.add(DU.m);
  const share = (p, q, n, A) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('iA', A[0]); g.setAttribute('iB', A[1]); g.setIndex(q); g.instanceCount = n; return g; }, PT = shade(share(...sq(DN, DN + PN + 1), 34, DU.A), '王的泡泡化成的花瓣', DVS, DFS, 12.0); PT.visible = false;   // 花瓣本來就軟，畫在平常那一層
  return { SP, CR, AR, BB, DU, RM, PT, tris: M * 2 * 26 };
}
