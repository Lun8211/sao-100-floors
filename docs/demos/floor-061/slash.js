// slash.js — 星刃：8 号星塵劃痕、9 号雙爪交叉（2026-12-26）
//   以前是四五根一样粗的白光管子。现在是一片弯弯的月牙：
//   ① 刀口细得像一条线、最亮，两头收成尖；一颗亮点从这头滑到那头
//   ② 刀身往后拖、分成两片：从正面看是中间宽、两头尖的一片，里面是深色的星空，一丝丝光往后流，尾端长长短短
//   ③ 飞过的地方留下一路星屑，慢慢熄掉（旁边跟着的两条细线像铁丝，2026-12-26 拿掉）
//   ④ 爪子划过去那一下，沿着手走的路也有细细的刀光，一闪就没
//   用法：const SL = buildSlash({ THREE, many, shade, FADE, tg, lo, now, DS, ST })；SL.blade(x, y, z, 朝哪, 斜多少, 多大, 一秒飞几米, 几秒, 多亮)；SL.E＝刀光那一片（跟星带用同一份点）
import { go, lift, T1, ACC, BIG, BOW, EDGE, GROW } from './bladeway.js';
export function buildSlash({ many, shade, FADE, tg, lo, now, DS, ST }) {
  const { random, sin, cos, max, min, PI } = Math, rr = (a, b) => a + (b - a) * random(), NS = lo ? 28 : 60, NX = lo ? 6 : 10, P = [], I = [];
  for (let i = 0; i <= NS; i++) for (let j = 0; j <= NX; j++) { const q = j / NX * 2 - 1; P.push(i / NS, Math.sign(q) * Math.abs(q) ** 1.5, 0); }   // 靠刀口的地方切得密一点
  for (let i = 0; i < NS; i++) for (let j = 0; j < NX; j++) { const a = i * (NX + 1) + j, b = a + NX + 1; I.push(a, b, b + 1, a, b + 1, a + 1); }
  { const n0 = P.length / 3; for (let i = 0; i <= NS; i++) for (const q of [-1, 0, 1]) P.push(i / NS, q, 1); for (let i = 0; i < NS; i++) for (let j = 0; j < 2; j++) { const a = n0 + i * 3 + j, b = a + 3; I.push(a, b, b + 1, a, b + 1, a + 1); } }   // 刀口：另外一条细带子（z＝1），永远正对镜头，边缘才会顺
  // iA：从哪里、多大；iB：朝哪、斜多少、一秒几米、飞到墙的时候长大几倍；iC：几秒开始、多久、刀身往后多长、半边多厚；iD：随机、几秒撞到墙（0＝不撞，飞一段就淡掉）、多亮、撞到之前抬高几米（bladeway.js）
  const BL = many(P, I, lo ? 6 : 12, 5, '王的星刃', FADE + /* glsl */`
attribute vec4 iA, iB, iC, iD, iE; varying vec4 vR, vM; varying vec3 vL;
// 刀上的一点（ph＝离中间几弧度）在第 t 秒的位置；Rt＝那时候多大。几乎直直往前，一路长大、升高（跟 bladeway.js 一样）
float goS(float t) { float u = max(t - ${T1.toFixed(3)}, 0.0) * step(0.01, iD.y); return iB.z * t + ${(ACC / 2).toFixed(1)} * u * u; }
vec3 atB(float ph, float t, vec3 f, vec3 ax, vec3 n, out float Rt) { float S = goS(t), k = iD.y > 0.01 ? pow(clamp(S / goS(iD.y), 0.0, 1.0), ${GROW.toFixed(2)}) : 0.0; Rt = iA.w * (0.88 + 0.12 * smoothstep(0.0, 0.10, t)) * (iD.y > 0.01 ? 1.0 + (iB.w - 1.0) * k : 1.0 + 0.30 * min(t / iC.y, 1.0)); return iA.xyz + vec3(0.0, iD.w * k, 0.0) + f * (S + (cos(ph) - 1.0) * Rt * 0.95) + ax * (sin(ph) * Rt) + n * (iE.x * Rt * (1.0 - cos(ph)) / ${EDGE.toFixed(4)}); }
void main() {
  float t = uLT.x - iC.x, wl = step(0.01, iD.y), a = min(t / iC.y, mix(9.0, 0.86, wl)), s = position.x, x = position.y, q = abs(x), ph = (s - 0.5) * 2.0 * 1.18, tip = pow(max(0.0, sin(3.14159 * s)), 0.72), R, R1; vec3 f = vec3(sin(iB.x), 0.0, cos(iB.x)), ax = vec3(f.z, 0.0, -f.x) * cos(iB.y) + vec3(0.0, sin(iB.y), 0.0), n = cross(f, ax), E = atB(ph, max(t, 0.0), f, ax, n, R);
  float gr = R / iA.w, tl = (0.05 + 0.13 * tip) * smoothstep(0.0, 0.14, t), W = iC.w * tip * gr; vec3 p = atB(ph * (1.0 - 0.10 * q), max(0.0, t - tl * q), f, ax, n, R1) - f * (iC.z * tip * q * 0.35) + n * (sign(x) * W * pow(q, 0.80)); vec4 e = viewMatrix * vec4(p, 1.0); float wr = 0.0, L = length(p - E) / max(q, 0.02);   // 刀身＝刀刚刚飞过的那一段（飞得越快拖得越长）
  if (position.z > 0.5) { p = E; e = viewMatrix * vec4(p, 1.0); vec3 d = mat3(viewMatrix) * (f * (-sin(ph) * 0.95) + ax * cos(ph) + n * (iE.x * sin(ph) / ${EDGE.toFixed(4)})); wr = max(0.62 * gr * (0.10 + 0.90 * tip), -e.z * 0.0085 * (0.25 + 0.75 * tip)); e.xyz += normalize(cross(d, normalize(e.xyz))) * (x * wr); }
  float v = smoothstep(0.0, 0.03, a) * pow(max(0.0, 1.0 - a * mix(1.0, 0.5, wl)), 0.6) * smoothstep(4.0, 18.0, -e.z) * iD.z; vR = vec4(s, x, iD.x, 0.0); vM = vec4(t, v * thru(p), a, tip); vL = vec3(ph * R, q * L, position.z > 0.5 ? -wr : W); vHu = hueAt(p); gl_Position = t >= 0.0 && (wl > 0.5 ? t < iD.y + 0.24 : a < 1.0) ? projectionMatrix * e : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
varying vec4 vR, vM; varying vec3 vL;
void main() {
  float s = vR.x, x = vR.y, q = abs(x), sd = vR.z, thin = vR.w, t = vM.x, a = vM.z, tip = vM.w, px = max(fwidth(x), 1e-4), sg = x < 0.0 ? 0.0 : 0.37, s1 = s + (s - 0.5) * q * 0.22, al = 0.0; vec3 c;
  float fl = exp(-t * 18.0), gn = exp(-sq((s - t * 2.9 + 0.08) / 0.050)) * smoothstep(0.45, 0.25, t), end = smoothstep(0.0, 0.07, s) * smoothstep(1.0, 0.93, s);
  if (vL.z < 0.0) {   // 刀口：中间细细一条白热，旁边一圈很快暗下去的光
    float w0 = max(0.075, (0.050 + 0.035 * fl) * (0.35 + 0.65 * tip) / -vL.z), w = max(w0, px * 0.80), co = exp(-x * x / (w * w)) * (w0 / w), ed = (1.0 - q) * (1.0 - q);
    float fk = 0.12 + 1.2 * smoothstep(0.40, 0.68, lairN(vec2(s * 1.6 - t * 1.1 + sd, 0.31), 0.0).a);   // 刀口忽明忽暗，不是一条均匀的灯管
    c = vec3(1.0, 0.95, 0.99) * (co * (2.6 * fk * fk + 5.0 * fl + 11.0 * gn)) + vec3(0.80, 0.62, 1.0) * (exp(-q * 4.2) * ed * (0.34 + 0.30 * fk + 1.2 * gn)); c *= end; }
  else {
    float n1 = lairN(vec2(s1 * 1.1 + sd + sg - t * 0.20, q * 0.30 - t * 0.10), 0.0).a, n2 = lairN(vec2(s1 * 2.0 - sd + sg - t * 0.42, q * 0.85 - t * 0.16), 0.0).a, n3 = lairN(vec2(s1 * 3.1 + sd * 3.0 + sg - t * 0.75, q * 2.6 - t * 0.22 + (n2 - 0.5) * 0.35), 0.0).a;   // 纹路顺着刀走（以前是横的，像梳子）
    float rc = (0.26 + 0.95 * smoothstep(0.34, 0.66, n1 * 0.45 + n2 * 0.55)) * (1.0 - 0.45 * a), bd = pow(clamp(1.0 - q / rc, 0.0, 1.0), 1.25), fi = smoothstep(0.44, 0.64, n3 * 0.62 + n2 * 0.38), rs = smoothstep(0.50, 0.68, n3);
    // 刀身里的小星星：照米数排格子，不会被拉长
    vec3 st = vec3(0.0); for (int i = 0; i < 2; i++) { float k = float(i), sc = 1.3 + 1.5 * k; vec2 g = vec2(vL.x, vL.y + x * vL.z) * sc + sd * 70.0 + k * 9.0, ig = floor(g), fg = fract(g) - 0.5; vec3 h = h3(dot(ig, vec2(13.0, 91.0)) + k * 3.0); fg -= (h.xy - 0.5) * 0.6; float r0 = 0.07, r = max(r0, length(fwidth(g)) * 0.45); st += mix(vec3(1.0, 0.82, 0.94), vec3(0.55, 0.88, 1.0), step(0.7, h.x)) * (exp(-dot(fg, fg) / (r * r)) * min(1.0, r0 * r0 / (r * r) * 1.8) * step(0.58, h.z) * (0.4 + 1.6 * h.y) * (0.5 + 0.5 * sin(uLT.x * (6.0 + 9.0 * h.x) + h.y * 40.0))); }
    c = vec3(0.07, 0.03, 0.26) * (bd * 0.45) + mix(vec3(0.24, 0.12, 0.88), vec3(0.80, 0.34, 0.86), smoothstep(0.35, 0.65, n2)) * (bd * bd * (0.05 + 0.62 * fi)) + vec3(0.90, 0.72, 1.0) * (rs * rs * bd * bd * 0.75)   // 深色底、一丝丝的光、最亮的几丝
      + vec3(0.62, 0.40, 1.0) * (exp(-q * 10.0) * 0.16 * (0.45 + 0.55 * smoothstep(0.02, 0.30, a)))   // 刀口旁边的光
      + vec3(0.9, 0.7, 1.0) * (gn * exp(-q * 6.0) * 1.2) + st * (bd * 3.2);
    float w1 = max(0.007, px * 0.8), o = 0.115 + 0.05 * sin(s * 6.0 + sd * 40.0); c += vec3(0.95, 0.80, 1.0) * (exp(-sq((q - o) / w1)) * (0.007 / w1) * 1.4 * smoothstep(0.46, 0.62, n1));   // 刀口后面再一条更细的线，断断续续
    c *= end; al = bd * (0.42 + 0.25 * fi) * end; }
  float nr = spare(0.9) * vM.y; gl_FragColor = vec4(soft(c, 0.64) * nr, al * min(nr, 1.0));`, 10.4);

  // 爪子划过去的刀光：跟星带用同一份点，只画中间三条很细的线，半秒内熄掉
  const E = shade(tg, '王的刀光', FADE + /* glsl */`
attribute vec4 aA, aB, aC; varying vec4 vS, vF;
void main() {
  float t = uLT.x - aA.w; vec3 e = (viewMatrix * vec4(aA.xyz, 1.0)).xyz, d = mat3(viewMatrix) * aB.xyz, N = cross(d, normalize(e)); float sn = length(N); N /= max(sn, 1e-4); e += N * aC.y * 1.5;
  vS = vec4(aC.x, aC.y, aC.w, 0.0); vF = vec4(t, 0.0, thru(aA.xyz), smoothstep(0.08, 0.34, sn)); vHu = hueAt(aA.xyz); gl_Position = aA.w > -900.0 && t < 0.75 ? projectionMatrix * vec4(e, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
varying vec4 vS, vF;
void main() {
  float s = vS.x, x = vS.y, t = vF.x, px = max(fwidth(x), 1e-4), k = exp(-max(t, 0.0) * 6.5) * smoothstep(0.75, 0.5, t) * smoothstep(0.0, 0.030, t), l = 0.0; if (t < 0.0) discard;
  for (int j = 0; j < 3; j++) { float fj = float(j) - 1.0, w0 = (abs(fj) < 0.5 ? 0.050 : 0.022) * (0.25 + 0.75 * k), w = max(w0, px * 0.9), o = fj * (0.34 + 0.05 * sin(s * 0.35 + fj)), u = (x - o) / w; l += exp(-u * u) * (w0 / w) * (abs(fj) < 0.5 ? 1.0 : 0.6); }
  vec3 c = vec3(1.0, 0.90, 0.98) * (l * 9.0 * k) + vec3(0.66, 0.28, 1.0) * (exp(-x * x * 9.0) * (1.0 - x * x) * k * 0.9); gl_FragColor = vec4(soft(c, 0.80) * (spare(0.5) * vF.z * vF.w * smoothstep(0.0, 5.0, s)), 0.0);`, 12.2);

  const cool = () => { let q = random(); while ((q * 13.7) % 1 > 0.44) q = random(); return q; };   // 星屑只要冷色的（另外一半是橘色的火星）
  function blade(x, y, z, yaw, roll, R, v, life = 1.2, k = 1, A = null, bow = BOW) {   // A＝bladeway.js 算好的：几秒撞墙、抬高几米
    const t0 = now(), w = 1.18, end = A ? A.th : 0, S = (e) => (A ? go(v, e) : v * e), Y = (e) => (A ? A.up * lift(e, end, v) : 0); const big = (A && A.big) || BIG; BL.add([x, y, z, R], [yaw, roll, v, big], [t0, life, R * 0.50, R * 0.155], [random(), end, k, A ? A.up : 0], [bow, 0, 0, 0]);
    const f = [sin(yaw), 0, cos(yaw)], ax = [f[2] * cos(roll), sin(roll), -f[0] * cos(roll)], nn = [-f[2] * sin(roll), cos(roll), f[0] * sin(roll)];
    for (let i = lo ? 24 : A ? 260 : 190; i > 0; i--) { const e = A ? end * random() ** 0.8 : rr(0, min(0.80, life * 0.8)), a = min(0.86, e / life), far = A ? lift(e, end, v) : 0, Rt = R * (A ? 1 + (big - 1) * far : 1 + 0.3 * a), h = (random() ** 0.8 * (random() < 0.5 ? -1 : 1)) * w, u = S(e) + (cos(h) - 1) * Rt * 0.95 - rr(0, 2), s = sin(h) * Rt, up = bow * Rt * (1 - cos(h)) / EDGE, py = y + Y(e) + ax[1] * s + nn[1] * up + rr(-0.5, 0.5); if (py < 0.15) continue;
      DS.add([x + f[0] * u + ax[0] * s + nn[0] * up + rr(-0.5, 0.5), py, z + f[2] * u + ax[2] * s + nn[2] * up, t0 + e], [f[0] * rr(1, 9) + rr(-1.6, 1.6), rr(-1.2, 1.8), f[2] * rr(1, 9) + rr(-1.6, 1.6), rr(0.45, 1.25)], [rr(0.030, 0.085) * (1 + 1.8 * far), 0, cool(), rr(0.7, 1.7)]); }
    if (!lo) for (let i = 0; i < 7; i++) { const e = A ? rr(0.05, end) : rr(0.05, 0.55), h = rr(-0.9, 0.9) * w, u = S(e) + (cos(h) - 1) * R * 0.95, s = sin(h) * R; if (y + Y(e) + ax[1] * s > 0.3) ST.add([x + f[0] * u + ax[0] * s, y + Y(e) + ax[1] * s, z + f[2] * u + ax[2] * s, t0 + e], [f[0] * 3, 0.4, f[2] * 3, rr(0.35, 0.7)], [rr(0.5, 1.2), random(), rr(0.6, 1.2), 0]); }
  }
  return { BL, E, blade };
}
