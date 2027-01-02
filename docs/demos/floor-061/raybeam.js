// raybeam.js — 王的星光束长什么样（2026-12-27）
//   主体：一整条会流动的光，一团团能量从嘴前往前冲，边缘被撕得参差；里面有暗的丝，不是一根均匀的亮棍子
//   星带：六条亮带绕着光束打转（里面三条、外面三条转的方向相反），转到光束后面的会变暗，才看得出是圆的
//   气环：每隔一会儿从嘴前冲出去一圈，越跑越大、往后拖着一层撕碎的气，不是一条发亮的细圈
//   这里只管样子；打不打得到人照旧由 king.js 登记（半径没有变，最亮的芯子跟打得到的地方差不多粗）
//   用法：const RY = buildRay({…})；RY.fire(从哪, 到哪, 半径几米, 几秒)；RY.aim(从哪, 到哪)；位置＝真的米
export function buildRay({ THREE, U, shade, FADE, lo, now }) {
  Object.assign(U, { uYA: { value: new THREE.Vector3() }, uYB: { value: new THREE.Vector3(0, 0, 1) }, uYT: { value: new THREE.Vector4(-99, 1, 1, 0) } });   // 两头在哪；几秒开始、多久、半径、随机
  const COM = FADE + /* glsl */`
uniform vec3 uYA, uYB; uniform vec4 uYT;
float env(float t) { return smoothstep(0.0, 0.05, t) * (1.0 + 0.55 * exp(-t * 6.0)) * (1.0 - smoothstep(uYT.y - 0.40, uYT.y, t)) * (1.0 + 0.05 * sin(t * 47.0)); }   // 刚射出来最粗，最后很快收成一条线
float pack(float d, float t) { float q = fract(d * 0.021 - t * 3.3); return q * q * q * smoothstep(1.0, 0.90, q); }   // 一团团往前冲的能量：前面陡、后面拖长
float wide(float d, float t) { return uYT.z * (0.30 + 0.70 * smoothstep(0.0, 17.0, d)) * env(t) * (1.0 + 0.30 * pack(d, t)) * smoothstep(0.0, 26.0, t * 700.0 - d + 4.0); }
`;
  const band = (n, k, row = [-1, 1]) => { const P = [], I = []; for (let j = 0; j < k; j++) for (let i = 0; i <= n; i++) { P.push(i / n, row[0], j, i / n, row[1], j); if (i < n) { const a = (j * (n + 1) + i) * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; };
  const body = (n) => { const P = [], I = []; for (let i = 0; i <= n; i++) { const u = (i / n) ** 1.5; P.push(u, -1, 0, u, 0, 0, u, 1, 0); if (i < n) for (const j of [0, 1]) { const a = i * 3 + j; I.push(a, a + 1, a + 4, a, a + 4, a + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; };   // 主体多一排中线：手机格子少，没有中线亮芯会变成锯齿；嘴前宽窄变得快，格子也密一点
  const all = [];
  // ───── 主体 ─────
  all.push(shade(body(lo ? 72 : 128), '王的星光束', COM + /* glsl */`
varying vec4 vY; varying vec3 vW;
void main() {
  float t = uLT.x - uYT.x, L = distance(uYA, uYB), d = position.x * L; vec3 S = (uYB - uYA) / L, P = uYA + S * d, e = (viewMatrix * vec4(P, 1.0)).xyz, N = cross(mat3(viewMatrix) * S, normalize(e)); float ln = length(N), w = wide(d, t) * 1.95; N /= max(ln, 1e-3); bool ok = t >= 0.0 && t < uYT.y;
  e += N * position.y * w; vY = vec4(d, position.y, t, L); vW = vec3(thru(P) * (0.10 + 0.90 * smoothstep(5.0, 30.0, length(e))) * smoothstep(0.02, 0.22, ln), w, P.y); vHu = hueAt(P); gl_Position = ok ? projectionMatrix * vec4(e, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, COM + /* glsl */`
varying vec4 vY; varying vec3 vW;
void main() {
  float d = vY.x, x = vY.y, t = vY.z, sd = uYT.w, ax = abs(x), ev = 1.0 - x * x, pk = pack(d, t), fl = exp(-t * 11.0), fw = max(fwidth(x), 1e-3);
  float n0 = lairN(vec2(d * 0.0100 - t * 1.75, x * 0.20 + sd), 0.0).a, n1 = lairN(vec2(d * 0.027 - t * 5.4, x * 0.46 + sd + 0.31), 0.0).a, n2 = lairN(vec2(d * 0.0062 - t * 1.30, x * 0.95 - sd + (n0 - 0.5) * 0.25), 0.0).a, n3 = lairN(vec2(d * 0.066 - t * 11.0, x * 0.8 + 0.7 * sd), 0.0).a;
  float ed = 0.40 + 0.42 * (n0 - 0.5) + 0.34 * (n1 - 0.5) + 0.10 * pk, body = smoothstep(ed + 0.05, ed - 0.16, ax), rag = exp(-sq((ax - ed) / 0.085)) * smoothstep(0.46, 0.66, n3 * 0.55 + n1 * 0.45);   // rag＝边上被撕开的火舌
  float wb = 0.010 * sin(d * 0.21 - t * 33.0), cw = 0.050 * (0.70 + 1.30 * pk + 0.8 * fl), co = exp(-sq(sq((x - wb) / max(cw, fw)))), gl = exp(-sq(x / (0.13 + 0.10 * pk))), fil = exp(-sq((n2 - 0.50) / 0.026)) * body, dk = smoothstep(0.62, 0.40, n1);
  vec3 c = mix(vec3(0.16, 0.03, 0.85), vec3(0.80, 0.22, 1.0), smoothstep(0.32, 0.70, n0 * 0.55 + n1 * 0.45)) * (body * (0.05 + 0.95 * smoothstep(0.46, 0.68, n1) + 0.7 * pk)) + vec3(0.78, 0.36, 1.0) * (rag * ev * 1.6) + vec3(1.0, 0.66, 1.0) * (fil * (0.8 + 1.4 * pk)) + vec3(0.30, 0.10, 1.0) * (exp(-ax * 3.4) * ev * 0.16);
  c += vec3(0.62, 0.30, 1.0) * (gl * (0.40 + 1.5 * pk)) + vec3(0.88, 0.74, 1.0) * (co * (1.7 + 2.0 * pk + 3.0 * fl) * (1.0 - 0.25 * dk));
  float al = body * 0.80 * (1.0 - 0.7 * co); gl_FragColor = vec4(soft(c, 0.50) * (vW.x * spare(1.2)), al * vW.x * spare(1.2));`, 10));
  // ───── 绕着转的星带 ─────
  all.push(shade(band(lo ? 70 : 220, lo ? 4 : 6), '王的星光束（星帶）', COM + /* glsl */`
varying vec4 vY; varying vec3 vW;
vec3 on(float d, float t, float j, vec3 S, vec3 X, vec3 Y, out vec3 rd) { float o = step(${lo ? '1.5' : '2.5'}, j), a = j * ${lo ? '3.14159' : '2.0944'} + (o > 0.5 ? 0.7 - d * 0.060 + t * 7.0 : d * 0.105 - t * 13.0), r = wide(d, t) * (o > 0.5 ? 1.18 : 0.88) * (1.0 + 0.16 * sin(d * 0.083 - t * 9.0 + j * 1.9)); rd = X * cos(a) + Y * sin(a); return uYA + S * d + rd * r; }
void main() {
  float t = uLT.x - uYT.x, L = distance(uYA, uYB), d = position.x * L, j = position.z; vec3 S = (uYB - uYA) / L, X = normalize(cross(S, vec3(0.0, 1.0, 0.0))), Y = cross(X, S), r0, r1, P = on(d, t, j, S, X, Y, r0), Q = on(d + 0.8, t, j, S, X, Y, r1), e = (viewMatrix * vec4(P, 1.0)).xyz, T = mat3(viewMatrix) * (Q - P), N = cross(T, normalize(e)); N /= max(length(N), 1e-4); bool ok = t >= 0.02 && t < uYT.y;
  float w = uYT.z * (0.065 + 0.045 * h3(j + 3.0).x) * min(1.0, env(t)), fc = dot(r0, normalize(cameraPosition - P)); e += N * position.y * max(w, -e.z * 0.0022); vY = vec4(d, position.y, t, j); vW = vec3(thru(P) * smoothstep(6.0, 30.0, length(e)) * mix(0.22, 1.0, smoothstep(-0.45, 0.35, fc)), w, 0.0); vHu = hueAt(P) + (j > 2.5 ? 0.5 * uHC.w : 0.0); gl_Position = ok ? projectionMatrix * vec4(e, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, COM + /* glsl */`
varying vec4 vY; varying vec3 vW;
void main() {
  float d = vY.x, x = vY.y, t = vY.z, j = vY.w, q = fract(d * 0.0135 - t * 2.35 + j * 0.37), tr = q * q * smoothstep(1.0, 0.94, q), n = lairN(vec2(d * 0.040 - t * 4.5, x * 0.10 + j * 0.23), 0.0).a, m = lairN(vec2(d * 0.012 - t * 1.9, x * 0.22 + j * 0.41), 0.0).a, ev = 1.0 - x * x, li = exp(-sq((x - 0.7 * (m - 0.5)) / 0.17));
  float br = 0.10 + 1.5 * tr; vec2 g = vec2(d * 0.9, x * 2.2); vec2 ig = floor(g), f = fract(g) - 0.5; vec3 h = h3(dot(ig, vec2(17.0, 131.0)) + j * 9.0); f -= (h.xy - 0.5) * 0.6; float st = exp(-dot(f, f) * 70.0) * step(0.72, h.z) * (0.5 + 0.5 * sin(t * 30.0 + h.x * 50.0));
  vec3 c = mix(vec3(0.34, 0.10, 1.0), vec3(1.0, 0.42, 0.95), n) * (ev * ev * smoothstep(0.34, 0.64, n) * br * 1.1) + vec3(1.0, 0.84, 0.98) * (li * br * (0.4 + 1.8 * smoothstep(0.42, 0.62, n)) + st * ev * 2.2 * br);
  gl_FragColor = vec4(soft(c, 0.80) * (vW.x * spare(0.6)), 0.0);`, 10.2));
  // ───── 一圈圈往前冲的气环 ─────
  all.push(shade(band(lo ? 28 : 72, lo ? 5 : 10, [0, 1]), '王的星光束（氣環）', COM + /* glsl */`
varying vec4 vY; varying vec2 vW;
void main() {
  float t = uLT.x - uYT.x, L = distance(uYA, uYB), j = position.z, T = 1.05, tt = mod(t - j * T / ${lo ? '5.0' : '10.0'}, T), em = t - tt, g = tt / T, d = 3.0 + (L - 6.0) * (1.0 - pow(1.0 - g, 1.5)) * 0.92, an = position.x * 6.2831853; bool ok = em >= -0.001 && em < uYT.y - 0.45;
  vec3 S = (uYB - uYA) / L, X = normalize(cross(S, vec3(0.0, 1.0, 0.0))), Y = cross(X, S); float n = lairN(vec2(position.x * 2.0, j * 0.37 + em), 1.0).a, R = uYT.z * (0.80 + 1.5 * (1.0 - exp(-tt * 3.2))) * (0.92 + 0.16 * n), bk = 2.5 + 15.0 * g; vec3 rd = X * cos(an) + Y * sin(an), P = uYA + S * (d - bk * position.y + 5.0 * (n - 0.5)) + rd * R * (1.0 - 0.34 * position.y);
  vec4 e = viewMatrix * vec4(P, 1.0); vY = vec4(position.x, position.y, tt, j + floor(em * 7.0)); float fc = abs(dot(normalize(rd * 0.94 + S * 0.34), normalize(cameraPosition - P))); vW = vec2(thru(P) * (1.0 - g) * (1.0 - g) * smoothstep(0.0, 0.05, tt) * smoothstep(8.0, 34.0, length(e.xyz)) * (0.45 + 1.1 * pow(1.0 - fc, 2.0)), R); vHu = hueAt(P); gl_Position = ok ? projectionMatrix * e : vec4(2.0, 2.0, 2.0, 1.0);
}`, COM + /* glsl */`
varying vec4 vY; varying vec2 vW;
void main() {
  float y = vY.y, tt = vY.z, n = lairN(vec2(vY.x * 3.0, y * 0.30 - tt * 0.9 + vY.w * 0.19), 0.0).a, m = lairN(vec2(vY.x * 9.0, y * 0.16 - tt * 0.5 + vY.w * 0.31), 0.0).a, a = smoothstep(0.0, 0.10, y) * pow(1.0 - y, 1.8) * smoothstep(0.42 + 0.20 * y, 0.70, n * 0.55 + m * 0.45);
  vec3 c = mix(vec3(0.40, 0.20, 1.0), vec3(0.95, 0.72, 1.0), a) * (a * 2.1); gl_FragColor = vec4(soft(c, 0.75) * (vW.x * spare(2.0)), a * 0.20 * vW.x * spare(2.0));`, 9.8));
  return {
    m: { set visible(v) { for (const q of all) q.visible = v; } }, end: -1, keep: 0,   // 给 starfx.js 的 SETS：没在用就整批不画
    fire(a, b, w, life) { U.uYT.value.set(now(), life, w, Math.random()); U.uYA.value.set(...a); U.uYB.value.set(...b); },
    aim(a, b) { U.uYA.value.set(...a); U.uYB.value.set(...b); },
    off() { U.uYT.value.x = -99; }, tris: all.reduce((s, q) => s + q.geometry.index.count / 3, 0),
  };
}
// 看这一招最好看的镜头：招式連播、石灯教学共用。fly＝聚光的时候一路推近；cut＝开火那一刻切到远景，看得到整道光；swp＝这几个地方的碎块先收掉，别挡在镜头前面
export const RAYCAM = { fly: [[0, 14.5, 3.0, 57, 0, 7.6, 9, 58, 0], [0.9, 15.0, 3.0, 56.7, -0.5, 9.2, 10, 50, 0], [1.5, 16.0, 3.0, 55.4, -2.6, 10.6, 11, 46, 0], [2.1, 17.5, 3.1, 53.2, -1.6, 8.0, 12, 42, 0.010], [2.55, 18.6, 3.2, 51.2, -0.9, 7.0, 11.5, 38, 0.015], [2.88, 19.4, 3.4, 49.8, -1.0, 7.0, 10.5, 35, 0.018], [6.8, 19.4, 3.4, 49.8, -1.0, 7.0, 10.5, 35, 0]], cut: [2.92, [[2.92, 51.0, 6.0, 24.0, -1.0, 10.0, 18, 62, -0.020], [3.4, 53.5, 6.4, 22.5, -1.0, 10.0, 20, 62, 0], [4.2, 56.0, 7.0, 19.0, 0.0, 10.0, 22, 61, 0], [5.0, 58.0, 7.4, 15.0, 1.0, 11.5, 24, 63, 0], [5.6, 58.0, 7.6, 14.0, 1.5, 12.5, 24, 63, 0], [6.8, 53.0, 7.0, 15.0, 0.5, 10.5, 10, 46, 0]]], swp: [[56, 32, 26], [36, 33, 15]] };
