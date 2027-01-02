// vol.js — 王的招式用的立体烟云（2026-12-25）
//   不是贴纸：每一团是一颗球形的范围，一条视线穿进去走二十几步，每一步去问「这里多浓、多烫」；浓的会挡光、烫的会发光（白 → 金 → 紫红 → 深蓝的烟）
//   画在一半大小的图上（烟本来就软），再照远近放大回去，边缘不会糊到柱子上；倒影里不画（倒影用简单的贴纸代替）
//   还有三样整个画面的：光把空气里的雾照亮、光被东西挡住的影子、放大回去那一步
//   一颗的种类：1 星气炸开（先白热、很快冷掉，剩下的烟被扯成一缕一缕）、2 風刃（一片弯弯的水气往前飞）。以前的炸水在 spray.js
//   用法：const V = buildVol({ renderer, room, U（starfx.js 的那包）})；V.add(种类, x, y, z, 半径, {…})；每格画之前 V.draw(镜头, 场景那张图, 现在几秒)；V.mesh＝把结果叠到画面上的那一片
import * as THREE from 'three';
import { NEAR } from './crash.js';

const MAXV = 72, N3 = 64;
export function buildVol({ renderer: r, room, U }) {
  const { max, min, floor, hypot, random } = Math, V4 = () => new THREE.Vector4(), T = (v = null) => ({ value: v });
  Object.assign(U, { t3: T(), tVB: T(), tSB: T(), uVS: { value: new THREE.Vector4(1, 1, 1, 1) }, uPV: { value: new THREE.Matrix4() }, uBM: { value: [V4(), V4()] }, uZ: T(0), uAir: T(0.012), uBC: { value: new THREE.Vector3(0.50, 0.22, 1.0) }, uGP: { value: new THREE.Vector4(0.13, 0.4, 2.0, 1.5) } });   // uVS＝一半那张图多大、第几格；uPV＝世界 → 画面；uBM＝光束的两头（w＝多亮、多粗）
  const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), FULL = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', PRE = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
  const mat = (name, vs, fs, o = {}) => { const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, ...PRE, ...o }); m.name = name; return m; }, COM = /* glsl */`
precision highp sampler3D; uniform highp sampler3D t3; uniform vec4 uVS; uniform mat4 uPI, uPV;
${room.glsl}
${NEAR}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec4 tx(vec3 p) { return textureLod(t3, p, 0.0); }
// 一半那张图的这一格：看过去的方向、最远看到哪
vec3 look(out float far) { float z = texelFetch(tDp, ivec2(gl_FragCoord.xy * 2.0), 0).r; vec4 q = uPI * vec4(gl_FragCoord.xy / uVS.xy * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec3 w = q.xyz / q.w - cameraPosition; far = length(w); return w / far; }
`;

  // ───── 立体的噪音（64 格见方、四面接得起来）：红＝一团团的云、绿＝小颗粒、蓝＝软软的起伏、透明＝另一套起伏 ─────
  const mN = mat('立體噪音', FULL, /* glsl */`
uniform float uZ;
vec3 hs(vec3 p) { uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = q.x ^ q.y ^ q.z; return vec3(n * uvec3(1597334673u, 3812015801u, 2798796415u)) / 4294967295.0; }
float gv(vec3 p, vec3 w, vec3 o, float f, float s) { return dot(hs(mod(p + o, f) + s) * 2.0 - 1.0, w - o); }
float gn(vec3 x, float f, float s) { x *= f; vec3 p = floor(x), w = fract(x), u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0); vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(gv(p, w, e.xxx, f, s), gv(p, w, e.yxx, f, s), u.x), mix(gv(p, w, e.xyx, f, s), gv(p, w, e.yyx, f, s), u.x), u.y), mix(mix(gv(p, w, e.xxy, f, s), gv(p, w, e.yxy, f, s), u.x), mix(gv(p, w, e.xyy, f, s), gv(p, w, e.yyy, f, s), u.x), u.y), u.z); }
float wn(vec3 x, float f, float s) { x *= f; vec3 i = floor(x), p = fract(x); float m = 9.0; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) { vec3 o = vec3(float(a), float(b), float(c)), d = p - o - hs(mod(i + o, f) + s); m = min(m, dot(d, d)); } return 1.0 - min(1.0, sqrt(m)); }
void main() { vec3 x = vec3(gl_FragCoord.xy / 64.0, uZ); float p1 = gn(x, 4.0, 3.0) + 0.5 * gn(x, 8.0, 17.0) + 0.25 * gn(x, 16.0, 31.0), w1 = wn(x, 4.0, 5.0) * 0.625 + wn(x, 8.0, 9.0) * 0.25 + wn(x, 16.0, 13.0) * 0.125, w2 = wn(x, 9.0, 41.0) * 0.6 + wn(x, 18.0, 47.0) * 0.4, p2 = gn(x, 5.0, 61.0) + 0.5 * gn(x, 10.0, 67.0) + 0.25 * gn(x, 20.0, 71.0), p3 = gn(x, 3.0, 83.0) + 0.5 * gn(x, 6.0, 89.0) + 0.25 * gn(x, 12.0, 97.0);
  gl_FragColor = clamp(vec4(mix(0.5 + 0.62 * p1, w1 * 1.35 - 0.12, 0.55), w2 * 1.45 - 0.22, 0.5 + 0.62 * p2, 0.5 + 0.62 * p3), 0.0, 1.0); }`, { blending: THREE.NoBlending, transparent: false });

  // ───── 一颗颗的烟云 ─────
  //   iA：中心、半径（已经算好现在多大）；iB：哪一种、过了几成（0～1）、过了几秒、随机；iC：多烫、多浓、另外两个数
  const g = new THREE.InstancedBufferGeometry(), A = [0, 1, 2].map(() => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXV * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); ['iA', 'iB', 'iC'].forEach((n, i) => g.setAttribute(n, A[i])); g.instanceCount = 0;
  const mV = mat('立體煙雲', /* glsl */`
${room.glsl}
attribute vec4 iA, iB, iC; flat varying vec4 vA, vB, vC; flat varying vec3 vL, vS;
void main() {
  vA = iA; vB = iB; vC = iC; vec4 c = viewMatrix * vec4(iA.xyz, 1.0); float d = length(c.xyz), R = iA.w; vL = lairLit0(iA.xyz + vec3(0.0, R * 0.4, 0.0), vec3(0.0, 1.0, 0.0), 0.0, 1.0); vS = uLG[0] * (uLT.y * pow(clamp(lairAir(iA.xyz + vec3(0.0, R * 0.5, 0.0)).r, 0.0, 1.0), uLX.x) * uLW.x);
  if (-c.z < R * 1.15) gl_Position = d < R * 1.6 || c.z < R ? vec4(position.xy, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);   // 人站在烟里面：整个画面都要算
  else { c.xy += position.xy * (R / sqrt(max(1.0 - R * R / (d * d), 0.06)) * (d / -c.z)); gl_Position = projectionMatrix * c; }
}`, COM + /* glsl */`
flat varying vec4 vA, vB, vC; flat varying vec3 vL, vS; uniform vec4 uQL[3], uGP; uniform vec3 uQC[3];
vec3 turnHue(vec3 c, float a) { float l0 = dot(c, vec3(0.30, 0.48, 0.22)); vec3 o = max(c * cos(a) + cross(vec3(0.57735), c) * sin(a) + vec3(0.57735) * (dot(c, vec3(0.57735)) * (1.0 - cos(a))), 0.0); return o * pow(max(l0, 1e-4) / max(dot(o, vec3(0.30, 0.48, 0.22)), 1e-4), 0.55); }
void main() {
  float far; vec3 rd = look(far), oc = (cameraPosition - vA.xyz) / vA.w; float b = dot(oc, rd), h = b * b - dot(oc, oc) + 1.0; if (h <= 0.0) discard; h = sqrt(h); float t0 = max(-b - h, 0.0), t1 = min(h - b, far / vA.w);
  float kd = vB.x, a = vB.y, t = vB.z, sd = vB.w, Tr = 1.0; vec3 so = fract(vec3(sd * 7.13, sd * 13.7, sd * 5.31)), col = vec3(0.0), ax = vec3(1.0, 0.0, 0.0), n0 = vec3(0.0, 1.0, 0.0), fw = vec3(0.0, 0.0, 1.0); int N = 20;
  if (kd > 1.5) {   // 風刃：只算它那一片薄薄的范围。vC.z＝往哪飞、vC.w＝歪多少
    fw = vec3(sin(vC.z), 0.0, cos(vC.z)); ax = vec3(fw.z, 0.0, -fw.x) * cos(vC.w) + vec3(0.0, sin(vC.w), 0.0); n0 = cross(fw, ax); float oy = dot(oc, n0), ry = dot(rd, n0); ry = abs(ry) < 1e-3 ? 1e-3 : ry; float u0 = (-0.11 - oy) / ry, u1 = (0.11 - oy) / ry; t0 = max(t0, min(u0, u1)); t1 = min(t1, max(u0, u1)); N = 12; }
  if (t1 <= t0) discard;
  vec3 am = vL; for (int j = 0; j < 2; j++) if (uQL[j].w > 0.0) { vec3 e = uQL[j].xyz - vA.xyz; am += uQC[j] * (0.32 / (1.0 + dot(e, e) / (uQL[j].w * uQL[j].w))); }
  float dt = (t1 - t0) / float(N), s = t0 + dt * fract(ign(gl_FragCoord.xy + uVS.z * 5.588238) + fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233)) + uVS.z) * 43758.5453) * 0.35), er = 0.32 + 0.30 * smoothstep(0.05, 1.0, a);   // er＝被扯掉多少
  for (int i = 0; i < N; i++) {
    vec3 p = oc + rd * s; s += dt; float d = 0.0, sg = 10.0; vec3 em = vec3(0.0);
    if (kd < 1.5) {
      // 形状：低频的大坑大包把一颗球撑歪，再用小的咬出裂缝；丝＝噪音正好在一半的地方（一条条很细的线）
      float q = length(p); vec3 w = p * (0.23 + 0.03 * a) + so; vec4 n = tx(w - vec3(0.0, 0.03 * t, 0.0)), m = tx(w * 2.4 + (n.bar - 0.5) * 0.46 + so.yzx), k = tx(w * 5.6 + (m.bar - 0.5) * 0.30 + so.zxy); float sp = q + ((0.50 - n.r) * 1.70 + (0.50 - m.r) * 0.75) * uGP.z, bl = m.r * 0.45 + k.r * 0.35 + k.g * 0.20; d = smoothstep(0.80, 0.56, sp) * smoothstep(1.0, 0.86, q) * smoothstep(er, er + 0.12, bl) * mix(1.0, smoothstep(0.02, 0.50, q), smoothstep(0.08, 0.40, t));
      if (d > 0.004) { float sh = smoothstep(0.74, 0.36, tx(w * 2.4 + (n.bar - 0.5) * 0.46 + so.yzx + vec3(0.02, 0.09, 0.012)).r), v1 = pow(max(0.0, 1.0 - abs(2.0 * k.a - 1.0)), 9.0), v2 = pow(max(0.0, 1.0 - abs(2.0 * m.a - 1.0)), 14.0), rim = smoothstep(0.52, 0.76, sp), g1 = exp(-t * 2.4);
        em = turnHue(vec3(0.20, 0.05, 0.62) * (0.16 * g1 + 0.85 * rim * g1) + vec3(0.78, 0.26, 1.0) * ((v1 * 1.5 + v2 * 2.4) * g1 * (0.30 + 0.9 * sh)) + vec3(1.0, 0.62, 0.92) * (v1 * v2 * 7.0 * g1), vC.w) * uGP.x + vec3(1.0, 0.86, 0.95) * (7.0 * uGP.y * exp(-t * 13.0) * smoothstep(0.55, 0.0, q)) + mix(vec3(0.060, 0.045, 0.115), vec3(0.22, 0.23, 0.29), a) * (am * (0.10 + 0.70 * sh) + vS * (0.25 * sh)); }
    } else {
      vec3 l = vec3(dot(p, ax), dot(p, n0), dot(p, fw)); vec4 n = tx(vec3(l.x * 1.35, l.y * 2.4, l.z * 0.30 + t * 0.9) + so); float x = 0.93 + (n.b - 0.5) * 0.20 - length(vec2(l.x, l.z + 0.34)), tip = smoothstep(0.90, 0.40, abs(l.x)) * smoothstep(-0.25, 0.20, l.z); vec4 m = tx(vec3(l.x * 3.4, l.y * 4.0, l.z * 0.7 + t * 1.7) + so.zxy); float st = smoothstep(0.40, 0.68, n.r * 0.55 + m.r * 0.45), th = 0.016 + 0.060 * clamp(x, 0.0, 0.6); d = tip * exp(-l.y * l.y / (th * th)) * smoothstep(-0.012, 0.010, x) * (exp(-x * 20.0) * 1.35 * smoothstep(0.42, 0.66, m.a * 0.6 + n.a * 0.4) + exp(-x * 3.4) * 1.0 * st) * (1.0 - a);   // 前缘乘噪音：断成一截一截
     
      em = am * (0.55 + 0.5 * st) + vS * 0.25; em *= 0.62 / (0.62 + max(em.r, max(em.g, em.b))); sg = 20.0; d *= smoothstep(2.0, 11.0, s * vA.w);   // 贴着镜头飞过的那一段看不到（不然整个画面变白），也不会亮到死白
    }
    if (d > 0.003) { float al = 1.0 - exp(-d * sg * (kd < 1.5 ? uGP.w : 1.0) * vC.y * dt); col += em * (Tr * al); Tr *= 1.0 - al; if (Tr < 0.03) break; }
  }
  float o = 1.0 - Tr, f = lairFog(vec3(1.0), vA.xyz, cameraPosition).g - lairFog(vec3(0.0), vA.xyz, cameraPosition).g; if (o < 0.003) discard; col *= f; gl_FragColor = vec4(col / (1.0 + 0.16 * max(col.r, max(col.g, col.b))), o);
}`), vm = new THREE.Mesh(g, mV); vm.name = '立體煙雲'; vm.frustumCulled = false; vm.renderOrder = 2;

  // ───── 光照亮空气里的雾：一条视线从光旁边经过，越近越亮（公式直接算）；光束也是 ─────
  const mG = mat('光照亮雾', FULL, COM + /* glsl */`
uniform vec4 uQL[3], uBM[2]; uniform vec3 uQC[3], uBC; uniform float uAir;
void main() {
  float far; vec3 rd = look(far), ro = cameraPosition, c = vec3(0.0);
  for (int i = 0; i < 3; i++) { if (uQL[i].w <= 0.0) continue; vec3 L = uQL[i].xyz - ro; float tc = dot(L, rd), D = sqrt(max(dot(L, L) - tc * tc, 0.35)), g = (atan((far - tc) / D) + atan(tc / D)) / D; vec3 X = ro + rd * clamp(tc, 0.0, far); float n = tx(X * 0.018 + vec3(0.0, uLT.x * 0.006, 0.0)).r; c += uQC[i] * (max(g, 0.0) * uQL[i].w * 0.036 * (0.25 + 1.5 * n)); }
  if (uBM[0].w > 0.001) { vec3 P = uBM[0].xyz, S = uBM[1].xyz - P, w = ro - P; float LS = length(S); S /= LS; float b = dot(rd, S), d1 = dot(rd, w), e = dot(S, w), den = max(1.0 - b * b, 1e-3), ss1 = clamp((e - b * d1) / den, 0.0, LS), tt = max(0.0, dot(P + S * ss1 - ro, rd)), D = length(ro + rd * min(tt, far) - P - S * ss1), vis = smoothstep(-1.5, 1.0, far - tt) * (0.15 + 0.85 * smoothstep(2.0, 12.0, tt)); float n = tx(vec3(ss1 * 0.030 - uLT.x * 1.4, D * 0.05, 0.3)).r; c += uBC * (uBM[0].w * (0.30 / (0.6 + D) * exp(-D * 0.16) + 0.45 * exp(-D * D / (uBM[1].w * uBM[1].w * 1.6))) * (0.15 + 1.9 * n * n) * vis); }
  gl_FragColor = vec4(c * uAir * 1.0, 0.0);
}`), gm = new THREE.Mesh(tri, mG); gm.name = '光照亮雾'; gm.frustumCulled = false; gm.renderOrder = 1;

  // ───── 影子：从每个点往最亮的两盏光走，中途有没有东西挡着（只看得到画面上的东西）─────
  const mS = mat('光的影子', FULL, COM + /* glsl */`
uniform vec4 uQL[3];
float shade(vec3 P, vec3 L, float j) { vec3 v = L - P; float len = length(v), m = min(len * 0.96, 46.0), o = 0.0; v /= len; for (int i = 0; i < 10; i++) { float u = (float(i) + j) / 10.0, s = 0.25 + m * u * u; vec4 q = uPV * vec4(P + v * s, 1.0); if (q.w < 0.2) break; vec3 e = q.xyz / q.w * 0.5 + 0.5; if (e.x < 0.0 || e.x > 1.0 || e.y < 0.0 || e.y > 1.0) break; float z = eye(textureLod(tDp, e.xy, 0.0).r), k = eye(e.z) - z; if (k > 0.10 + 0.012 * z && k < 2.2 + 0.05 * s) { o = 1.0; break; } } return o; }
void main() { float far; vec3 rd = look(far), P = cameraPosition + rd * far; float j = ign(gl_FragCoord.xy + uVS.z * 3.0), a = uQL[0].w > 0.0 && far < 260.0 ? shade(P, uQL[0].xyz, j) : 0.0, b = uQL[1].w > 0.0 && far < 260.0 ? shade(P, uQL[1].xyz, j) : 0.0; gl_FragColor = vec4(a, b, 0.0, 1.0); }`, { blending: THREE.NoBlending, transparent: false });

  // ───── 抹掉颗粒：九格里跟自己差不多远的平均一下 ─────
  const mB = mat('煙雲抹平', FULL, /* glsl */`
uniform sampler2D tVB; uniform vec4 uVS;
${NEAR}
void main() { ivec2 I = ivec2(gl_FragCoord.xy), M = ivec2(uVS.xy) - 1; float d = eye(texelFetch(tDp, I * 2 + 1, 0).r), w = 0.0; vec4 s = vec4(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 q = clamp(I + ivec2(x, y), ivec2(0), M); float z = eye(texelFetch(tDp, q * 2 + 1, 0).r), k = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) * (0.003 + exp(-abs(z - d) / (0.35 + 0.04 * d))); s += texelFetch(tVB, q, 0) * k; w += k; } gl_FragColor = s / w; }`, { blending: THREE.NoBlending, transparent: false });

  // ───── 叠到画面上：四个小格子里挑远近跟自己差不多的 ─────
  const mC = mat('煙雲叠上去', 'uniform float uMir; void main() { gl_Position = uMir > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(position.xy, 0.0, 1.0); }', /* glsl */`
uniform sampler2D tVB; uniform vec4 uVS;
${NEAR}
void main() {
  ivec2 I = ivec2(gl_FragCoord.xy); float d = eye(texelFetch(tDp, I, 0).r), w = 1e-4; vec2 g = gl_FragCoord.xy * 0.5 - 0.5, f = fract(g); ivec2 o = ivec2(floor(g)), M = ivec2(uVS.xy) - 1; vec4 s = vec4(0.0);
  for (int i = 0; i < 4; i++) { ivec2 e = ivec2(i & 1, i >> 1), q = clamp(o + e, ivec2(0), M); float z = eye(texelFetch(tDp, q * 2 + 1, 0).r), k = (e.x == 1 ? f.x : 1.0 - f.x) * (e.y == 1 ? f.y : 1.0 - f.y) + 0.002; k *= 0.004 + exp(-abs(z - d) / (0.35 + 0.04 * d)); s += texelFetch(tVB, q, 0) * k; w += k; }
  gl_FragColor = s / w;
}`), cm = new THREE.Mesh(tri, mC); cm.name = '煙雲叠上去'; cm.frustumCulled = false;

  const S = new THREE.Scene(), C = new THREE.Camera(), ONE = new THREE.Scene(), one = new THREE.Mesh(tri, mS); one.frustumCulled = false; ONE.add(one); S.add(gm, vm); let vb = null, vc = null, sb = null, n3 = null, fr = 0;
  // 做那块立体噪音（一层一层画进去）。k＝这次最多画几层：人还在外面走的时候一格画几层，才不会顿
  let nz = 0; function prime(k = N3) { if (nz >= N3) return true; if (!n3) { n3 = new THREE.WebGL3DRenderTarget(N3, N3, N3, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); n3.texture.wrapS = n3.texture.wrapT = n3.texture.wrapR = THREE.RepeatWrapping; n3.texture.name = '立體噪音'; } const r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; one.material = mN; for (const e = Math.min(N3, nz + k); nz < e; nz++) { const z = nz; U.uZ.value = (z + 0.5) / N3; mN.uniformsNeedUpdate = true; r.setRenderTarget(n3, z); r.render(ONE, C); } r.setRenderTarget(r0); r.autoClear = ac; if (nz < N3) return false; U.t3.value = n3.texture; return true; }

  const L = []; let until = -1;
  return {
    mesh: cm, prime, get busy() { return L.length > 0; },
    // 多一颗：R 最后多大、life 几秒、delay 晚几秒开始、heat 多烫、thick 多浓、grow 长多快（一秒几成）、vx/vy/vz 飘多快；aux、w＝風刃的方向和歪多少，星气的 w＝颜色转多少
    add(kind, x, y, z, R, now, { life = 1.4, delay = 0, heat = 1, thick = 1, grow = 9, vx = 0, vy = 0.35, vz = 0, r0 = 0.12, aux = 1, w = 0, seed = random() } = {}) { if (L.length > 120) L.shift(); L.push({ kind, x, y, z, R, t0: now + delay, life, heat, thick, grow, vx, vy, vz, r0, aux, w, seed }); until = max(until, now + delay + life); },
    // 画之前：先算影子、再把烟云画到一半大小的图上。cam＝镜头、src＝场景那张（要有 depthTexture）、lamp＝有没有光
    draw(cam, src, now, lamp, need) {
      prime(); const w = max(2, src.width >> 1), h = max(2, src.height >> 1); if (!vb) { const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; vb = new THREE.WebGLRenderTarget(w, h, o); vc = new THREE.WebGLRenderTarget(w, h, o); sb = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); } if (vb.width !== w || vb.height !== h) { vb.setSize(w, h); vc.setSize(w, h); sb.setSize(w, h); }
      fr = (fr + 1) % 64; U.uVS.value.set(w, h, fr, 0); U.uPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const e = cam.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
      if (lamp) { one.material = mS; r.setRenderTarget(sb); r.render(ONE, C); U.tSB.value = sb.texture; }
      for (let i = L.length - 1; i >= 0; i--) if (now - L[i].t0 > L[i].life) L.splice(i, 1);
      const on = []; for (const q of L) if (now >= q.t0) { const t = now - q.t0, k = q.grow ? q.r0 + (1 - q.r0) * (1 - Math.exp(-q.grow * t)) : 1; on.push([q, t, q.x + q.vx * t, q.y + q.vy * t, q.z + q.vz * t, q.R * k]); } for (const o of on) o.push(hypot(o[2] - cx, o[3] - cy, o[4] - cz)); on.sort((a, b) => b[6] - a[6]); const n = min(on.length, MAXV), from = on.length - n;
      for (let i = 0; i < n; i++) { const [q, t, x, y, z, R] = on[from + i], a = t / q.life; A[0].array.set([x, y, z, R], i * 4); A[1].array.set([q.kind, a, t, q.seed], i * 4); A[2].array.set([q.heat, q.thick, q.aux, q.w], i * 4); } for (const a of A) a.needsUpdate = true; g.instanceCount = n; vm.visible = n > 0; gm.visible = lamp || U.uBM.value[0].w > 0.001; cm.visible = need || vm.visible || gm.visible;
      if (cm.visible) { r.setRenderTarget(vb); const al = r.getClearAlpha(), cc = r.getClearColor(new THREE.Color()); r.setClearColor(0x000000, 0); r.clear(); cam.updateMatrixWorld(); r.render(S, cam); r.setClearColor(cc, al); U.tVB.value = vb.texture; if (vm.visible) { one.material = mB; r.setRenderTarget(vc); r.render(ONE, C); U.tVB.value = vc.texture; } }   // 没有烟团时只有光照亮的雾，本来就没有颗粒，不用抹
      r.setRenderTarget(r0); r.autoClear = ac;
    },
    off() { L.length = 0; cm.visible = false; },
    mats: () => { const q = new THREE.Group(); for (const m of [mN, mS, mG, mB, mC]) q.add(new THREE.Mesh(tri, m)); q.add(new THREE.Mesh(g, mV)); return q; },
    free() { for (const q of [vb, vc, sb]) if (q) q.dispose(); vb = vc = sb = null; U.tVB.value = U.tSB.value = null; },
    count: () => g.instanceCount,
  };
}
