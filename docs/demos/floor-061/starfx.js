// starfx.js — 王的星塵招式用的特效：光球、星空球、閃電、光束、星塵、星帶、連環炸開（burst.js）、浮起来的石头、冲过去的水和夜光、把四周照亮
//   自己的设定：湖里的夜光藻被牠聚起来，变成一团团紫蓝色的星尘；长相全部自己做
//   这里只记「哪里、几秒开始、多大」，怎么动全部在显卡上算。位置＝真的米、时间＝房间的秒数（uLT.x）
//   电脑：抗锯齿和雾都做完才画（bossroom.js 的 over）；地上的光圈、把四周照亮，用场景的深度图算出每个点在哪里
//   2026-12-26：发亮的圈、玻璃泡泡、半圆光罩、直条光帘、铁丝一样的光弧都拿掉了，改成水浪、立体的气、光和影子
//   手机：直接画在场景里；没有地上光圈和照亮四周（用漣漪代替）
//   用法：const X = buildStar({ room: { glsl, U }, lo, depth: { tDp, uDn } })；X.update(现在几秒)；X.nova(…)、X.ring(…)……；X.off()＝全部收掉。X.G＝发光的、X.FL＝整个画面的两步、X.SC＝石头（要放在场景里）
import * as THREE from 'three';
import { NEAR } from './crash.js';
import { buildVol } from './vol.js';
import { buildNova } from './nova.js';
import { buildSpray } from './spray.js';
import { buildSlash } from './slash.js';
import { bent, riftLight } from './rift.js';
import { go, lift, BOW } from './bladeway.js';
import { buildBurst } from './burst.js';
import { HOLE_VS, HOLE_FS, FLOW_VS, FLOW_FS } from './hole.js';
import { buildGas } from './gas.js';
import { buildSuck } from './suckbolt.js';
import { buildRay } from './raybeam.js';

// 离镜头太近（不到 m 米）的东西：左右不变、往镜头前面推到刚好 m 米；e＝镜头在哪、f＝镜头看哪边（水平）
export const shove = (e, f, x, z, m) => { let dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); if (d < 0.5) { dx = -e.x || 1; dz = -e.z; d = Math.hypot(dx, dz) || 1; } return [e.x + dx / d * m, e.z + dz / d * m]; };   // 太近的往外推到 m 米：照它本来在哪一边推，不看镜头朝哪（以前推到镜头正前方，看哪里就冒在哪里）

export function buildStar({ renderer = null, room, lo = false, depth = null }) {
  const { PI, sin, cos, max, min, floor, random, sqrt, acos } = Math, TAU = PI * 2, V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w), rr = (a, b) => a + (b - a) * random(), some = (n) => floor(n + random());   // some(2.3)＝两个或三个，平均 2.3
  const GI = room.gi || null, dyeV = new THREE.Vector3(), mixN = (a, b, t) => a + (b - a) * t; let bk = 0; const fly = [], th = []; let wf = null; const lairWet = (x, z) => (room.wet ? room.wet(x, z) : true);   // 只给反弹光用的灯：fly＝飞着的星刃、th＝每条星帶现在画到哪
    // GI＝放招的光会反弹（lairgi.js，电脑才有）
  const U = { ...room.U, ...(room.wave || { tWv: { value: null }, uWv: { value: V4(1 / 268, 1, 1, 0) } }), tDp: depth ? depth.tDp : { value: null }, tHz: { value: null }, tBg: { value: null }, uDn: depth ? depth.uDn : { value: V4(0.1, 1000, 0, 0) }, uPI: { value: new THREE.Matrix4() }, uQL: { value: [V4(), V4(), V4()] }, uQC: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uGR: { value: [0, 1, 2, 3].map(() => V4(0, 0, -99, 1)) }, uGS: { value: [0, 1, 2, 3].map(() => V4(1, 0, 0, 0)) }, uFS: { value: V4(-99, -98, 0, 0) }, uFQ: { value: V4(30, 9, 1, 0) } };
  const G = new THREE.Group(), FL = new THREE.Group(), SC = new THREE.Group(), FN = new THREE.Group(); FN.name = '王的星塵（細節，用 4K 畫）'; FN.visible = false; G.name = '王的星塵'; FL.name = '王的星塵照在地上'; SC.name = '王浮起來的石頭'; G.visible = FL.visible = SC.visible = false; let now = 0, until = -1;
  const V = lo || !renderer ? null : buildVol({ renderer, room, U });   // 立体的气（电脑才有）：星气炸开、風刃
  const HEAD = /* glsl */`
${room.glsl}
float sq(float x) { return x * x; }   // 不用 pow(x, 2.0)：x 是负的时候有些显卡会算出坏数字（整块变黑）
uniform float uMir; const float VOL = ${V ? '1.0' : '0.0'};
uniform vec4 uHC, uHD, uHA; uniform float uBH, uHB, uWH; varying float vHu;   // uHC＝招式中心、渐变多强（0＝原来的紫）；uHD＝往哪个方向渐变（长度＝1÷多少米）、离中心往外渐变时 1÷多少米；uHA＝一头、中间、另一头各转多少色相、有几成是往外渐变
float hueAt(vec3 P) { vec3 d = P - uHC.xyz; float g = clamp(mix(dot(d, uHD.xyz), length(d) * uHD.w * 2.0 - 1.0, uHA.w), -1.0, 1.0) * 0.5 + 0.5; return mix(uHB, mix(mix(uHA.x, uHA.y, g), mix(uHA.y, uHA.z, g), g), uHC.w); }
vec3 spin(vec3 c, float a) { float co = cos(a), l0 = dot(c, vec3(0.30, 0.48, 0.22)); vec3 o = c * co + cross(vec3(0.57735), c) * sin(a) + vec3(0.57735) * (dot(c, vec3(0.57735)) * (1.0 - co)); o = max(mix(vec3(dot(o, vec3(0.30, 0.48, 0.22))), o, (1.0 + 0.30 * min(1.0, abs(a))) * (1.0 - uWH)), 0.0); return o * pow(max(l0, 1e-4) / max(dot(o, vec3(0.30, 0.48, 0.22)), 1e-4), 0.55); }   // 转色相：灰的、白的不动；转完差不多一样亮
float bhue(vec3 P) { return mix(0.4 * hueAt(P), clamp(hueAt(P) - 0.62 * uHC.w, uHB < -0.5 ? -4.9 : -2.3, 1.0), uBH); }   // 泡泡用的：粉色是底，差 0.62
vec3 softh(vec3 c, float g, float a) { c = spin(max(c, 0.0), a) * g; return c / (1.0 + 0.32 * max(c.r, max(c.g, c.b))); }   // g＝整体多亮；太亮的地方收住，颜色才不会洗成白的
vec3 soft(vec3 c, float g) { return softh(c, g, vHu); }
vec3 h3(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1) * vec3(12.9898, 78.233, 37.719)) * 43758.5453); }
`, END = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`, PRE = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
  const inst = (pos, idx, n, k) => { const g = new THREE.InstancedBufferGeometry(), A = []; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (idx) g.setIndex(idx); for (let i = 0; i < k; i++) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('i' + 'ABCDE'[i], a); A.push(a); } g.instanceCount = n; return [g, A]; };
  const shade = (g, name, vs, fs, order, o = {}) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: HEAD + vs.replace('void main() {', 'void main() { vHu = 0.0;'), fragmentShader: HEAD + NEAR + fs + END, ...PRE, ...(o.mat || {}) })); m.name = name; m.renderOrder = order; m.frustumCulled = false; (o.to || G).add(m); return m; };
  // 一次画很多个：每个有几组四个数字；新的盖掉最旧的（前面 keep 个留给固定的东西）
  // SETS＝每一批特效；hot＝这一格刚放过东西的（等 tick 记下它们画到几秒为止）。没在用的整批不画，省三角形
  const SETS = [], hot = new Set();
  const many = (pos, idx, n, k, name, vs, fs, order, keep = 0) => { const [g, A] = inst(pos, idx, n, k), m = shade(g, name, vs, fs, order); let at = keep; const set = (i, ...rows) => { rows.forEach((r, j) => { A[j].array.set(r, i * 4); A[j].needsUpdate = true; }); }; const o = { m, n, A, set, end: -1, keep, add(...rows) { set(at, ...rows); at = at + 1 >= n ? keep : at + 1; hot.add(o); m.visible = true; } }; m.visible = keep > 0; SETS.push(o); return o; };
  const QP = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], QI = [0, 1, 2, 0, 2, 3];
  const FADE = /* glsl */`float thru(vec3 P) { return lairFog(vec3(1.0), P, cameraPosition).g - lairFog(vec3(0.0), P, cameraPosition).g; }
`, SPECK = /* glsl */`
// 一颗颗沿着直线飞的细星：d 离中心多远、an 角度、n 一圈几条、far 飞多远、px 一个点多大；v 大于 0＝往外射、小于 0＝往中心流（越近越快）
float specks(float d, float an, float n, float sd, float t, float far, float v, float px) { float A = an / 6.2831853 * n, i = floor(A), f = fract(A) - 0.5; vec3 h = h3(i + sd * 91.0); float r = fract(h.x + t * v * (0.6 + 0.8 * h.y)), p = far * pow(r, 0.65), ln = far * (0.004 + 0.020 * r * h.y), w0 = far * 0.0018 * (0.6 + 1.2 * h.z), w = max(w0, px * 0.6), la = (f - (h.y - 0.5) * 0.6) * 6.2831853 / n * d, q = (d - p) / ln; return exp(-la * la / (w * w)) * (w0 / w) * exp(-q * q) * smoothstep(0.0, 0.10, r) * smoothstep(1.0, 0.86, r) * step(0.25, h.z) * (0.5 + 1.5 * h.y); }
`;

  // ───── 一颗一颗的光：0 手里的光球（玻璃球）、1 星核（瞬移之前亮起来那颗）、3 一大片柔柔的闪光、4 光束出口那颗过曝的星 ─────
  //   iA：位置、多大；iB：哪一种、几秒开始、多久、随机
  const KEEP = 9, OB = many(QP, QI, lo ? 54 : 132, 2, '王的光球', FADE + /* glsl */`
attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vK; varying float vT;
void main() {
  float t = uLT.x - iB.y, a = t / iB.z, s = iA.w, k = iB.x; vec2 pad = k < 0.5 ? vec2(6.0, 2.0) : k < 1.5 ? vec2(11.0, 7.0) : k < 3.5 ? vec2(1.0) : vec2(7.0, 3.0); bool ok = a >= 0.0 && a < 1.0 && s > 0.001;
  vec4 c = viewMatrix * vec4(iA.xyz, 1.0); c.xy += position.xy * s * pad; vQ = position.xy * pad; vK = vec4(k, t, a, iB.w); vT = thru(iA.xyz); vHu = hueAt(iA.xyz); gl_Position = ok ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
}`, SPECK + /* glsl */`
varying vec2 vQ; varying vec4 vK; varying float vT;
void main() {
  vec2 q = vQ; float d = length(q), t = vK.y, a = vK.z, sd = vK.w, al = 0.0, an = atan(q.y, q.x); vec3 c = vec3(0.0);
  float px = max(fwidth(q.y), 1e-4); if (abs(q.y) > 0.14 && d > (vK.x < 0.5 ? 2.0 : vK.x < 1.5 ? 7.0 : 3.0)) discard;   // 只有横光那一条伸得远，其他空的地方不算
  if (vK.x < 0.5) {   // 玻璃球：边缘是一圈会晃的亮玻璃，里面两层光带反方向流（前面一层、背面一层），中心一团星屑和白热点，横着一道细光
    float wob = 0.022 * sin(an * 3.0 + t * 3.1 + sd * 9.0) + 0.014 * sin(an * 7.0 - t * 4.7), dd = d + wob; al = 0.0;
    if (dd < 1.0) {
      float z = sqrt(max(1.0 - dd * dd, 0.0)), g = t * 1.5, cs = cos(g), sn = sin(g); vec3 F = vec3(q.x * cs + z * sn, q.y, z * cs - q.x * sn), K = vec3(q.x * cs - z * sn * 0.8, q.y * 0.9 + 0.3 * q.x, -z * cs - q.x * sn); vec2 u = F.xy / (1.0 + abs(F.z)), v = K.yx / (1.0 + abs(K.z));
      vec4 n = lairN(u * 0.34 + sd * 7.0 + vec2(0.0, t * 0.05), 0.0), m = lairN(v * 0.42 - sd * 3.0 - vec2(t * 0.06, 0.0) + (n.a - 0.5) * 0.10, 0.0); float fr = pow(1.0 - z, 1.7), in1 = smoothstep(1.0, 1.0 - max(0.03, px * 1.5), dd), b1 = exp(-sq((n.a - 0.53) / 0.030)), b2 = exp(-sq((m.a - 0.48) / 0.026)), cl = smoothstep(0.44, 0.72, n.a), gl = smoothstep(0.42, 0.66, m.a * 0.5 + n.r * 0.5);
      c = mix(vec3(0.045, 0.012, 0.13), vec3(0.24, 0.05, 0.36), cl) * (0.30 + 0.90 * m.a) + vec3(0.80, 0.30, 1.0) * ((b1 * 0.95 + b2 * 0.55) * (0.35 + 0.9 * d)) + mix(vec3(0.42, 0.12, 0.90), vec3(1.0, 0.74, 1.0), gl * gl) * (fr * (0.16 + 2.6 * gl)) + vec3(0.95, 0.66, 1.0) * (exp(-sq((dd - 0.955) / max(0.020, px))) * (0.25 + 2.2 * smoothstep(0.38, 0.66, n.r)));
      for (int i = 0; i < 2; i++) { float fi = float(i), a2 = t * (0.9 - 1.7 * fi) + fi; vec2 g2 = vec2(q.x * cos(a2) - q.y * sin(a2), q.x * sin(a2) + q.y * cos(a2)) * (9.0 + 6.0 * fi) / (1.0 - 0.35 * d * d), ig = floor(g2), fg = fract(g2) - 0.5; vec3 h = h3(dot(ig, vec2(17.0, 131.0)) + sd * 50.0 + fi * 9.0); fg -= (h.xy - 0.5) * 0.7; float r2 = max(0.0045, sq(px * (9.0 + 6.0 * fi) * 0.6)); c += mix(vec3(1.0, 0.84, 0.95), vec3(0.45, 0.85, 1.0), step(0.88, h.x)) * (exp(-dot(fg, fg) / r2) * step(0.42 + 0.45 * d, h.z) * (1.4 + 2.8 * h.y) * (0.45 + 0.55 * sin(t * (7.0 + 9.0 * h.x) + h.y * 40.0)) * exp(-d * 1.3)); }
      c *= in1; al = in1 * (0.44 + 0.26 * cl + 0.16 * fr);
    }
    float ray = pow(0.5 + 0.5 * cos(an * 6.0 + sd * 9.0 + 1.5 * sin(an * 3.0 + t)), 10.0); c += vec3(1.0, 0.86, 0.96) * (exp(-d * d * 75.0) * 7.0 + exp(-d * 8.0) * (0.35 + 0.9 * ray)) + vec3(0.62, 0.18, 1.0) * (0.10 * exp(-max(dd - 0.9, 0.0) * 6.5) * smoothstep(2.0, 1.2, d)) + vec3(1.0, 0.50, 0.95) * (exp(-abs(q.y) / max(0.016, px * 0.8)) * exp(-abs(q.x) * 0.62) * smoothstep(6.0, 3.5, abs(q.x)) * 1.5);
  } else if (vK.x < 1.5) {   // 星核：先是一朵粉橙色的火，几百颗细星从四面八方直直流进来，中心越来越亮，最后是一颗十几道光芒的星＋长长的横光
    float up = smoothstep(0.0, 0.80, a), g = mix(0.30, 1.0, up), A = an / 6.2831853; vec4 n = lairN(vec2(A * 2.0 + sd, d * 0.13 + t * 0.10), 0.0), m = lairN(vec2(A * 5.0 - sd, d * 0.22 + t * 0.22), 0.0); float fl = smoothstep(0.50, 0.72, n.a * 0.62 + m.a * 0.38) * exp(-sq((d - 1.0 * g - 0.35) / (0.75 * g + 0.15))), fi1 = exp(-sq((m.a - 0.52) / 0.05)) * fl;
    float ray = pow(abs(cos(an * 6.5 + sd * 9.0)), 26.0) * (0.35 + 0.9 * n.a) + pow(abs(cos(an * 2.5 + sd * 5.0)), 60.0) * 0.9, inw = 0.0; for (int i = 0; i < 4; i++) { float fi = float(i); inw += specks(d, an, 61.0 + 46.0 * fi, sd + fi * 1.7, t + fi * 0.31, 6.8, -0.62, px); }
    c = mix(vec3(1.0, 0.30, 0.42), vec3(1.0, 0.62, 0.34), n.r) * (fl * 1.5 + fi1 * 2.4) * (1.0 - 0.45 * up) + vec3(1.0, 0.42, 0.86) * (exp(-d * 2.6 / g) * 1.5 * g + ray * exp(-d * 1.9 / g) * 3.2 * g) + vec3(1.0, 0.89, 0.95) * (exp(-d * d * 20.0 / (g * g)) * 9.0 * g) + mix(vec3(1.0, 0.86, 0.96), vec3(0.55, 0.85, 1.0), step(0.90, fract(an * 17.3))) * (inw * 1.7) + vec3(0.95, 0.40, 0.95) * (exp(-abs(q.y) / max(0.022 * g, px * 0.8)) * exp(-abs(q.x) * 0.30 / g) * smoothstep(11.0, 7.0, abs(q.x)) * 1.9 * g); al = 0.30 * exp(-d * 1.1) * up;
    c *= smoothstep(0.0, 0.08, a) * smoothstep(1.0, 0.97, a);
  } else if (vK.x < 3.5) { if (d > 1.0) discard; c = (mix(vec3(0.66, 0.42, 1.0), vec3(1.0, 0.88, 0.97), exp(-d * 5.0)) * (pow(1.0 - d, 3.0) * 2.2 + exp(-d * d * 60.0) * 7.0)) * ((1.0 - a) * (1.0 - a)); }
  else {   // 光束的出口：一颗过曝的星，先大后小，十几道光芒、长长的横光，跟着光束一起变细
    float g = (0.20 + 0.62 * exp(-t * 9.0)) * smoothstep(1.0, 0.75, a), ray = pow(abs(cos(an * 5.5 + sd * 9.0)), 20.0) * (0.4 + 0.8 * lairN(vec2(an / 6.2831853 * 3.0, t * 0.4 + sd), 0.0).a) + pow(abs(cos(an * 1.5 + sd * 5.0)), 70.0);
    c = (vec3(1.0, 0.89, 0.96) * (exp(-d * d * 11.0 / (g * g)) * 9.0 + ray * exp(-d * 1.5 / g) * 3.5) + vec3(0.72, 0.28, 1.0) * (exp(-d * 1.7 / g) * 1.6)) * smoothstep(3.0, 2.2, d) + vec3(1.0, 0.45, 0.92) * (exp(-abs(q.y) / max(0.030 * g, px * 0.8)) * exp(-abs(q.x) * 0.45) * smoothstep(7.0, 4.0, abs(q.x)) * 2.4 * g); c *= smoothstep(0.0, 0.02, t); }
  float nr = spare(vK.x > 2.5 ? 2.5 : 1.0); gl_FragColor = vec4(soft(c, vK.x > 3.5 ? 0.80 : vK.x > 2.5 ? 0.30 : vK.x > 0.5 ? 0.80 : 0.85) * (vT * nr), al * nr);`, 12, KEEP);

  // ───── 星空球、星核、绕着球转的光带、星屑：都是大殿里真的立体东西，写在 nova.js ─────
  const NV = buildNova({ THREE, U, shade, FADE, lo, now: () => now }), NS = { m: { set visible(v) { for (const q of G.children) if (/^王的星(空球|核)/.test(q.name)) q.visible = v; } }, end: -1, keep: 0 }; SETS.push(NS); NS.m.visible = false;

  // ───── 一条一条的光：1 閃電、2 光束 ─────
  //   iA：从哪里、閃電有多高；iB：閃電＝往哪边歪、从几成高分叉，光束＝另一头；iC：几秒开始、多久、多宽、哪一种；iD：随机、分叉往哪边、分叉往上几成、多亮
  const SG = lo ? 12 : 56, RP = [], RI = []; for (let i = 0; i <= SG; i++) { RP.push(i / SG, -1, 0, i / SG, 1, 0); if (i < SG) { const a = i * 2; RI.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  U.uBE = { value: [new THREE.Vector3(), new THREE.Vector3()] };   // 正在射的光束：两头在哪（会跟着头扫过去）
  const RB = many(RP, RI, lo ? 24 : 64, 4, '王的閃電和光束', FADE + /* glsl */`
uniform vec3 uBE[2];
attribute vec4 iA, iB, iC, iD; varying vec4 vR; varying vec4 vM;
vec3 zg(float q, float r) { float i = floor(q), f = fract(q); return mix(h3(i + r), h3(i + 1.0 + r), f) - 0.5; }
vec3 zig(float s, float r) { return (zg(s * 3.0, r) * 0.110 + zg(s * 8.0, r + 13.0) * 0.060 + zg(s * 21.0, r + 29.0) * 0.030 + zg(s * 50.0, r + 47.0) * 0.014) * vec3(1.0, 0.25, 1.0); }   // 每次折一点点：大方向直直劈下来
vec3 on(float s, float t, float a) {
  vec3 p = iA.xyz; if (iC.w > 1.5) return iD.z > 0.5 ? mix(uBE[0], uBE[1], s) : mix(iA.xyz, iB.xyz, s);
  float r = floor(t * 11.0) * 3.7 + iD.x * 97.0, s0 = iB.y, u = s0 > 0.0 ? s0 : s, kf = clamp(iA.w / 13.0, 1.0, 3.6), ka = iA.w * pow(kf, -0.45); p += vec3(iB.x, 1.0, iB.z) * (u * iA.w) + zig(u * kf, r) * (ka * smoothstep(0.0, 0.12, u)); if (s0 > 0.0) p += vec3(sin(iD.y), iD.z, cos(iD.y)) * (s * iA.w * 0.30) + zig((s * 0.6 + 3.0) * kf, r + 41.0) * (s * ka * 0.55);
  return p; }
void main() {
  float t = uLT.x - iC.x, a = t / iC.y, s = position.x, m = iC.w, w = iC.z, v = 1.0; bool ok = a >= 0.0 && a < 1.0; vec3 P = on(s, t, a), e = (viewMatrix * vec4(P, 1.0)).xyz, e2 = (viewMatrix * vec4(on(s + 0.012, t, a), 1.0)).xyz, N = cross(e2 - e, e); N /= max(length(N), 1e-4);
  if (m < 1.5) { float q = t * 11.0; w *= 1.0 - 0.6 * s; v = (0.16 + 0.84 * exp(-fract(q) * 3.2)) * step(0.18, h3(floor(q) + iD.x * 71.0).x) * (1.0 - a * a) * smoothstep(9.0, 20.0, length(iA.xz - cameraPosition.xz)); float mw = max(w, -e.z * 0.0014); v *= w / mw; w = mw; }   // 换一条的那一下最亮、马上暗下去
  else { w *= 1.05 * smoothstep(0.0, 0.05, a) * (0.18 + 0.82 * pow(1.0 - a, 2.4)) * (1.0 + 0.22 * exp(-t * 14.0)); v = min(1.0, (1.0 - a) * 3.0) * (0.05 + 0.95 * smoothstep(5.0, 34.0, length(e))); }
  e += N * position.y * w; vR = vec4(s, position.y, m, iD.x); vM = vec4(t, v * iD.w * thru(P), P.y, a); vHu = hueAt(P); gl_Position = ok ? projectionMatrix * vec4(e, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
varying vec4 vR, vM;
void main() {
  float s = vR.x, x = vR.y, m = vR.z, sd = vR.w, t = vM.x, al = 0.0; vec3 c;
  float fw = max(fwidth(x), 1e-3), ev = 1.0 - x * x;
  if (m < 1.5) { float w = max(0.055, fw * 0.8), q = x / w; c = mix(vec3(0.74, 0.40, 1.0), vec3(0.42, 0.34, 1.0), abs(x)) * (exp(-abs(x) * 4.6) * ev * 1.5) + vec3(0.96, 0.92, 1.0) * (exp(-q * q) * (0.055 / w) * 15.0); }
  else {   // 光束：两三根平行的白热芯，外面一层边缘参差的紫光往前流，零星几条亮丝飞出边外；刚射出来那一下整条过曝
    float si = x < 0.0 ? 0.21 : 0.77, n = lairN(vec2(s * 4.0 - t * 5.0, x * 0.16 + sd), 0.0).a, n1 = lairN(vec2(s * 6.0 - t * 7.0, si + sd), 0.0).a, n2 = lairN(vec2(s * 23.0 - t * 16.0, si * 3.0 - sd), 0.0).a, ed = 0.58 + 0.85 * (n1 - 0.5) + 0.65 * (n2 - 0.5), body = smoothstep(ed, ed - 0.22, abs(x)), fl = exp(-t * 17.0), co = 0.0;
    for (int j = 0; j < 3; j++) { float fj = float(j), md = step(0.5, fj) * step(fj, 1.5), o = mix(0.40 * sin(s * 17.0 + fj * 1.57 - t * 13.0) * (0.6 + 0.4 * sin(s * 41.0 - t * 9.0 + fj)), 0.05 * sin(s * 30.0 - t * 20.0), md), w0 = 0.020 + 0.075 * md, w = max(w0, fw), k = lairN(vec2(s * 9.0 - t * 11.0, 0.13 + fj * 0.29 + sd), 0.0).a, q = (x - o) / w; co += exp(-q * q) * (w0 / w) * smoothstep(0.26, 0.50, k + 0.12 * step(0.5, fj) * step(fj, 1.5)); }
    float lk = lairN(vec2(s * 11.0 - t * 12.0, x * 0.55 + sd), 0.0).a, li = exp(-sq((lk - 0.52) / 0.022)) * smoothstep(0.10, 0.45, abs(x)) * smoothstep(1.0, 0.7, abs(x) + 0.5 * (0.6 - n1));
    c = mix(vec3(0.24, 0.05, 0.95), vec3(0.85, 0.26, 1.0), smoothstep(0.3, 0.7, n)) * (body * (0.08 + 0.95 * smoothstep(0.34, 0.68, n * 0.6 + lk * 0.4))) + vec3(0.34, 0.12, 1.0) * (exp(-abs(x) * 3.2) * ev * 0.18) + vec3(1.0, 0.85, 0.98) * (co * 2.0 + exp(-x * x * 60.0) * fl * 2.6) + vec3(1.0, 0.62, 1.0) * (li * 1.3); }
  gl_FragColor = vec4(soft(c, (m < 1.5 ? 0.70 : 0.62) * vM.y) * spare(0.6), al * spare(1.2));`, 10);

  const RY = buildRay({ THREE, U, shade, FADE, lo, now: () => now }); SETS.push(RY); RY.m.visible = false;   // 星光束的样子（raybeam.js）
  // ───── 星帶：爪子划过去留下的一条，里面像一段星河；到了时间一颗颗泡泡从头炸到尾，它就跟着散掉 ─────
  //   一条最多 NP 个点；aA：位置、几秒画的；aB：往哪个方向、几秒散掉；aC：第几点、哪一边、多宽、随机
  const NT = 4, NP = 34, TP = new Float32Array(NT * NP * 2 * 3), TA = [0, 1, 2].map(() => new THREE.BufferAttribute(new Float32Array(NT * NP * 2 * 4), 4)), TN = new Array(NT).fill(0), tg = new THREE.BufferGeometry(), TI = []; for (let k = 0; k < NT; k++) for (let i = 0; i < NP - 1; i++) { const a = (k * NP + i) * 2; TI.push(a, a + 1, a + 3, a, a + 3, a + 2); } tg.setAttribute('position', new THREE.BufferAttribute(TP, 3)); ['aA', 'aB', 'aC'].forEach((n, i) => { TA[i].setUsage(THREE.DynamicDrawUsage); tg.setAttribute(n, TA[i]); }); tg.setIndex(TI); for (let i = 0; i < NT * NP * 2; i++) TA[0].array[i * 4 + 3] = -999;
  shade(tg, '王的星帶', FADE + /* glsl */`
attribute vec4 aA, aB, aC; varying vec4 vS, vF;
void main() {
  float t = uLT.x - aA.w, lf = aB.w - uLT.x; vec3 e = (viewMatrix * vec4(aA.xyz, 1.0)).xyz, d = mat3(viewMatrix) * aB.xyz, N = cross(d, normalize(e)); float sn = length(N); N /= max(sn, 1e-4); float w = aC.z * 1.20 * smoothstep(-0.02, 0.06, t) * (1.0 + 0.45 * exp(-max(t, 0.0) * 8.0)) * (0.92 + 0.12 * sin(aC.x * 0.42 + aC.w * 30.0)); e += N * aC.y * w;
  vS = vec4(aC.x, aC.y, aC.w, w); vF = vec4(t, lf, thru(aA.xyz), smoothstep(0.08, 0.34, sn)); vHu = hueAt(aA.xyz); gl_Position = aA.w > -900.0 && lf > -0.5 ? projectionMatrix * vec4(e, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
varying vec4 vS, vF;
// 细细一条圆圆的星河：中间是深紫的芯（看成一根圆管，云纹沿着流），外面一层很淡的紫；里面有玫瑰粉的亮结和小星；刚划出来整条发亮，散掉的时候从头一段段烧光
void main() {
  float x = vS.y, s = vS.x, t = vF.x, sd = vS.z, W = max(vS.w, 0.01); vec4 n = lairN(vec2(s * 0.016 - t * 0.03, 0.5 * x * 0.12 + sd * 7.0), 0.0), m = lairN(vec2(s * 0.040 - t * 0.05, x * 0.22 - sd * 3.0), 0.0); float ev = (1.0 - x * x) * (1.0 - x * x), y = x + 0.30 * (n.a - 0.5), ed = 0.37 + 0.12 * (m.a - 0.5), r = abs(y) / ed, px = fwidth(y) / ed, rd = sqrt(max(0.0, 1.0 - r * r)), v = asin(clamp(y / ed, -1.0, 1.0)) * 0.318;
  vec4 k = lairN(vec2(s * 0.034 - t * 0.06, v * 0.62 + s * 0.012 + sd), 0.0), k2 = lairN(vec2(s * 0.055 - t * 0.09, v * 1.15 - s * 0.020 + (k.a - 0.5) * 0.4), 0.0), k3 = lairN(vec2(s * 0.115 - t * 0.13, v * 2.1 + (k2.a - 0.5) * 0.5), 0.0); float gr = lairN(vec2(s * 0.33 - t * 0.10, v * 4.6 + k3.a), 0.0).a, co = 1.0 - smoothstep(0.62 - px, 1.08 + px, r + (k.a - 0.5) * 0.34 + (k2.a - 0.5) * 0.46 + (gr - 0.5) * 0.42);
  float gd = smoothstep(0.36, 0.66, gr), nb = smoothstep(0.42, 0.70, k.a * 0.36 + k2.a * 0.42 + k3.a * 0.22) * (0.35 + 1.0 * gd), kn = pow(smoothstep(0.52, 0.76, k.a * 0.28 + k2.a * 0.30 + k3.a * 0.42), 2.0) * (0.25 + 1.1 * gd), th = pow(max(0.0, 1.0 - abs(2.0 * k3.a - 1.0)), 14.0) * smoothstep(0.35, 0.6, k2.a), hot = exp(-t * 6.0), gone = smoothstep(-0.30, 0.02, vF.y + (m.a - 0.5) * 0.45), burn = smoothstep(0.13, 0.02, abs(vF.y + (m.a - 0.5) * 0.45 - 0.02));
  vec3 gl = vec3(0.0); for (int i = 0; i < 3; i++) { float fi = float(i), sc = 2.6 + 2.6 * fi; vec2 g = vec2(s - t * 0.35, y * W) * sc + sd * 60.0 + fi * 5.0, ig = floor(g), fg = fract(g) - 0.5; vec3 h = h3(dot(ig, vec2(13.0, 91.0)) + fi * 3.0); fg -= (h.xy - 0.5) * 0.6; float q0 = 0.055 + 0.02 * fi, q = max(q0, length(fwidth(vec2(y * W))) * sc * 0.6); gl += mix(vec3(1.0, 0.78, 0.92), vec3(0.45, 0.88, 1.0), step(0.86, h.x)) * (exp(-dot(fg, fg) / (q * q)) * min(1.0, q0 * q0 / (q * q) * 1.6) * step(0.62 - 0.13 * fi, h.z) * (0.30 + 1.7 * h.y * h.y) * (0.15 + 0.85 * sin(uLT.x * (4.0 + 7.0 * h.x) + h.y * 40.0))); }
  vec3 c = co * (vec3(0.030, 0.007, 0.060) + mix(vec3(0.12, 0.06, 0.52), vec3(0.42, 0.12, 0.62), k2.r) * (nb * 0.27) + vec3(0.86, 0.32, 0.86) * (kn * 0.95) + vec3(0.80, 0.46, 1.0) * (th * 0.30) + vec3(0.50, 0.17, 0.95) * (sq(1.0 - rd) * 0.42)) + vec3(0.36, 0.14, 0.70) * (exp(-y * y * 4.0) * ev * 0.62 * (1.0 - 0.7 * co) * (0.5 + m.a)) + max(gl, 0.0) * (2.5 * max(co, ev * 0.65)) + mix(vec3(0.72, 0.24, 1.0), vec3(1.0, 0.80, 0.92), hot) * ((co * (0.3 + 1.6 * nb) + 0.30 * ev) * hot * 1.3) + vec3(1.0, 0.45, 0.80) * (burn * co * (0.12 + 0.8 * nb));
  float al = (co * (0.60 + 0.16 * gd) + (1.0 - co) * 0.24 * exp(-y * y * 4.5) * ev) * gone, nr = spare(0.7) * smoothstep(0.0, 0.03, t) * vF.w; if (al * nr < 0.004) discard; gl_FragColor = vec4(soft(c, 0.62) * (gone * nr * vF.z), al * nr);`, 11.8);

  // ───── 星塵：0 亮亮的小点、1 一团紫雾、2 往中间聚过去的点、3 慢慢往上飘的水珠、4 被震起来的碎屑（暗的）─────
  //   iA：从哪里、几秒开始；iB：往哪边多快（往中间聚的＝从中心偏多少）、多久；iC：多大、哪一种、随机、多亮
  const DS = many(QP, QI, lo ? 560 : 3400, 3, '王的星塵點', FADE + /* glsl */`
attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec4 vK; varying float vT; varying vec3 vB;
// 火星：被空气拖慢、会乱飘
vec3 fly(float t) { float s = iC.z * 60.0, w = min(t, 1.6) * 0.42; return iA.xyz + iB.xyz * ((1.0 - exp(-2.2 * t)) / 2.2) + vec3(sin(t * 2.3 + s) + 0.5 * sin(t * 5.1 + s * 1.7), sin(t * 1.9 + s * 2.3) + 0.5 * sin(t * 4.7 + s * 0.7), sin(t * 2.7 + s * 3.1) + 0.5 * sin(t * 5.7 + s * 1.3)) * w - vec3(0.0, 0.30 * t * t, 0.0); }
void main() {
  float t = uLT.x - iA.w, a = t / iB.w, k = iC.y, s = iC.x, br = iC.w; bool ok = a >= 0.0 && a < 1.0; vec3 p = iA.xyz; vec2 al = vec2(1.0, 0.0); float ln = 0.0; if (VOL > 0.5 && uMir < 0.5 && k > 0.5 && k < 1.5) ok = false;
  if (k < 0.5) { p = fly(t); vec2 dv = (mat3(viewMatrix) * (p - fly(max(t - 0.030, 0.0)))).xy; ln = length(dv); al = ln > 1e-4 ? dv / ln : al; br *= (0.55 + 0.45 * sin(t * (9.0 + 14.0 * iC.z) + iC.z * 60.0)) * (1.0 - a); }
  else if (k < 1.5) { p += iB.xyz * t; s *= 0.55 + 0.9 * a; br *= smoothstep(0.0, 0.12, a) * (1.0 - a); }
  else if (k < 2.5) { float u = (1.0 - a) * (1.0 - a), g = t * 3.0; p += vec3(iB.x * cos(g) - iB.z * sin(g), iB.y, iB.x * sin(g) + iB.z * cos(g)) * u; br *= smoothstep(0.0, 0.2, a); }
  else if (k < 3.5) { p += iB.xyz * (t * (0.35 + 0.65 * a)) + vec3(sin(t * 1.7 + iC.z * 40.0), 0.0, cos(t * 1.4 + iC.z * 31.0)) * 0.25; br *= smoothstep(0.0, 0.1, a) * smoothstep(1.0, 0.85, a); }
  else { p += iB.xyz * t; p.y -= 4.9 * t * t; ok = ok && p.y > -0.1; }
  vec4 c = viewMatrix * vec4(p, 1.0); if (k > 2.5 && k < 3.5) br *= smoothstep(4.0, 14.0, -c.z); if (k > 3.5) ok = ok && c.z < -7.0; float mn = max(-c.z, 1.0) * 0.00125; if (k < 0.5 || (k > 1.5 && k < 3.5)) { br *= min(1.0, s / mn) * smoothstep(1.2, 5.5, -c.z); s = max(s, mn); }   /* 离镜头不到一米的淡掉：不然一颗星屑会糊成一大团光 */ vec2 q = position.xy; if (k > 3.5) { float g = t * (6.0 + 9.0 * iC.z) + iC.z * 50.0; q = vec2(q.x * cos(g) - q.y * sin(g), (q.x * sin(g) + q.y * cos(g)) * (0.45 + 0.4 * iC.z)); } if (k < 0.5) c.xy += al * q.x * (s * 2.2 + ln * 0.5) + vec2(-al.y, al.x) * q.y * s * 2.2; else c.xy += q * s * (k > 0.5 && k < 1.5 ? 1.0 : k > 3.5 ? 1.0 : 2.4);
  vQ = position.xy; vK = vec4(k, br, iC.z, a); vT = thru(p); vHu = k > 2.5 ? 0.0 : hueAt(p); vB = k > 3.5 ? lairFog(lairLit(p, vec3(0.0, 1.0, 0.0), 1.0, 1.0) * 0.10, p, cameraPosition) : vec3(0.0); gl_Position = ok ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
varying vec2 vQ; varying vec4 vK; varying float vT; varying vec3 vB;
void main() {
  float d = dot(vQ, vQ), al = 0.0; vec3 c, tint = mix(mix(vec3(0.46, 0.26, 1.0), vec3(1.0, 0.48, 0.95), smoothstep(0.45, 0.80, vK.z)), vec3(0.25, 0.70, 1.0), step(0.80, vK.z)); if (vK.x > 3.5) { float q = abs(vQ.x) * 0.8 + abs(vQ.y) + 0.3 * vQ.x * vQ.y; d = q + 0.55 * vQ.x * vK.z - 0.4 * vQ.y * fract(vK.z * 7.0) > 0.62 ? 2.0 : 0.0; } if (d > 1.0) discard;
  if (vK.x > 3.5) { c = vB; al = 1.0; }
  else if (vK.x > 0.5 && vK.x < 1.5) { vec4 n = lairN(vQ * 0.16 + vK.z * 9.0 + vec2(vK.w * 0.05, 0.0), 0.0); float m = smoothstep(0.30, 0.78, n.a * 0.62 + n.r * 0.38) * (1.0 - d) * (1.0 - d); c = mix(vec3(0.14, 0.07, 0.62), vec3(0.62, 0.22, 0.85), n.r) * (m * vK.y); al = m * 0.55 * min(1.0, vK.y); }
  else if (vK.x > 2.5) { float r = sqrt(d); c = vec3(0.30, 0.50, 0.95) * (smoothstep(1.0, 0.82, r) * (0.06 + 0.60 * smoothstep(0.45, 0.92, r) * (0.55 + 0.45 * vQ.y))) * vK.y + vec3(0.9, 0.95, 1.0) * (exp(-dot(vQ - vec2(-0.28, 0.40), vQ - vec2(-0.28, 0.40)) * 60.0) * 1.4 * vK.y); al = 0.16 * smoothstep(1.0, 0.85, r) * vK.y; }
  else { if (vK.x < 0.5) tint = mix(vec3(1.0, 0.94, 0.90), mix(tint, vec3(1.0, 0.52, 0.20), step(0.45, fract(vK.z * 13.7))), smoothstep(0.02, 0.35, vK.w)); c = tint * (exp(-d * 6.0) * 1.9 * vK.y) + mix(tint, vec3(1.0), 0.6) * (exp(-d * 30.0) * 3.4 * vK.y); }
  float nr = spare(vK.x > 0.5 && vK.x < 1.5 ? 2.5 : 0.4); gl_FragColor = vec4((vK.x > 3.5 ? c : soft(c, 0.50) * vT) * nr, al * nr);`, 9);

  // ───── 会闪的十字星芒：星帶四周、掌心、泡泡旁边 ─────
  //   iA：哪里、几秒开始；iB：往哪边多快、多久；iC：光芒多长、随机、多亮
  const ST = many(QP, QI, lo ? 90 : 420, 3, '王的星塵點（星芒）', FADE + /* glsl */`
attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec4 vK;
void main() {
  float t = uLT.x - iA.w, a = t / iB.w, r = iC.y, tw = 0.5 + 0.5 * sin(t * (3.0 + 6.0 * r) + r * 40.0), s = iC.x * (0.40 + 0.75 * tw * tw); bool ok = a >= 0.0 && a < 1.0; vec3 p = iA.xyz + iB.xyz * t + vec3(sin(t * 1.3 + r * 50.0), sin(t * 1.7 + r * 31.0), cos(t * 1.1 + r * 23.0)) * 0.14; vec4 c = viewMatrix * vec4(p, 1.0); s = max(s, -c.z * 0.0045); float nc = smoothstep(1.5, 7.0, -c.z), g = (fract(r * 5.3) - 0.5) * 0.24 + (r > 0.8 ? 0.785 : 0.0); vQ = position.xy; c.xy += mat2(cos(g), sin(g), -sin(g), cos(g)) * position.xy * s;
  vK = vec4(iC.z * (0.30 + 0.95 * tw * tw) * smoothstep(0.0, 0.08, a) * smoothstep(1.0, 0.75, a) * nc * thru(p), r, a, 0.0); vHu = hueAt(p); gl_Position = ok ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
varying vec2 vQ; varying vec4 vK;
void main() {
  vec2 q = abs(vQ); float d = length(q), px = length(fwidth(vQ)) * 0.55, w = max(0.020, px), k = 0.020 / w; if (d > 1.0) discard; vec3 tn = vK.y < 0.12 ? vec3(0.35, 0.80, 1.0) : mix(vec3(0.80, 0.42, 1.0), vec3(1.0, 0.50, 0.80), fract(vK.y * 9.0));
  float ax = exp(-q.y / w) * pow(1.0 - q.x, 2.5), ay = exp(-q.x / w) * pow(max(0.0, 1.0 - q.y * 1.55), 2.5), co = exp(-d * d / max(0.0040, px * px * 1.4)); vec3 c = vec3(1.0, 0.93, 0.95) * (co * 6.0) + mix(vec3(1.0, 0.93, 0.95), tn, 0.62) * ((ax + ay * 0.8) * 3.0 * (0.4 + 0.6 * k)) + tn * (exp(-d * 8.0) * 1.1 + (ax + ay) * 0.7) * (1.0 - d);
  gl_FragColor = vec4(soft(c, 0.62) * (vK.x * spare(0.4)), 0.0);`, 12.2);
  const SL = buildSlash({ many, shade, FADE, tg, lo, now: () => now, DS, ST }), ES = { m: SL.E, end: -1, keep: 0 }, RL = riftLight({ many, FADE, lo, live: (s) => live(s, 1.6), now: () => now }); SETS.push(ES); SL.E.visible = false;   // 星刃和爪子划过的刀光
  const BU = buildBurst({ many, shade, FADE, lo, fine: FN }); FN.add(ST.m); let popK = 3, popS = 1;   // 一颗颗炸开的样子：0 星火、1 水晶、2 電光、3 泡泡
  // 炸在脸上的：往前推到看得清楚的地方、缩小一点（以前是不画，低低扫过来的那种整串都不见了）
  const clear = (x, z, r) => { const d = Math.hypot(x - ey.x, z - ey.z); if (d < 26) r *= 0.55 + 0.45 * (max(d, 9) / 26); const m = 9 + 1.6 * r; if (d < m) [x, z] = shove(ey, ef, x, z, m); return [x, z, r]; };
  const glint = (x, y, z, vx, vy, vz, life, size, bright = 1, delay = 0) => ST.add([x, y, z, now + delay], [vx, vy, vz, life], [size, random(), bright, 0]);

  // ───── 泡泡爆开的时候照在水面上的一大片光（躺平的一片；水面有波纹，所以是一丝丝的）─────
  //   iA：哪里（x、z）、多大、几秒开始；iB：多久、多亮、随机
  const TN9 = [];   // 画倒影时先藏起来的那几样
  const LP = many(QP, QI, lo ? 20 : 64, 2, '王的星塵照在水面', FADE + /* glsl */`
attribute vec4 iA, iB; varying vec3 vQ, vP; varying float vT;
void main() { float t = uLT.x - iA.w, a = t / iB.x; bool ok = a >= 0.0 && a < 1.0 && uMir < 0.5; vP = vec3(iA.x + position.x * iA.z, 0.10, iA.y + position.y * iA.z); vQ = vec3(position.xy, iB.y * smoothstep(0.0, 0.05, t) * (1.0 - a) * (1.0 - a)); vT = thru(vP); vHu = hueAt(vP); gl_Position = ok ? projectionMatrix * viewMatrix * vec4(vP, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }`, /* glsl */`
varying vec3 vQ, vP; varying float vT;
void main() {
  float d = dot(vQ.xy, vQ.xy); if (d > 1.0) discard; float z = eye(gl_FragCoord.z), hid = uDn.z > 0.5 ? smoothstep(-0.040 * z, -0.012 * z, eye(texelFetch(tDp, ivec2(gl_FragCoord.xy), 0).r) - z) : 1.0, l = log2(max(1.0, z * 0.05)); vec4 n = lairN(vP.xz * 0.050 + uLT.x * 0.012, l), m = lairN(vP.xz * 0.19 + (n.gb - 0.5) * 0.30 - uLT.x * 0.03, l);
  float g = exp(-d * 4.5) * (1.0 - d), wv = 0.30 + 1.5 * smoothstep(0.38, 0.72, m.a * 0.6 + n.a * 0.4); gl_FragColor = vec4(soft(mix(vec3(0.46, 0.24, 1.0), vec3(1.0, 0.74, 0.96), g * g) * (g * wv * vQ.z), 0.50) * (vT * hid), 0.0);`, 8);

  // ───── 炸起来的水：在 spray.js（几万颗水珠：密的地方白、稀的地方透）─────
  const SW = buildSpray({ renderer, lo: lo || !renderer, shade, U, head: HEAD });

  // ───── 黑洞（潮汐重壓举在头上那颗）：怎么弯光线在 hole.js ─────
  const GAS = buildGas({ renderer, lo }); let gasTo = -9, gasOn = false, gasH = 0, gasD = 0, gasRest = false;   // gasRest＝这一格先不算气（让给窗光图）
  Object.assign(U, GAS.U);   // 黑洞外面那圈气：真的算它怎么流
  Object.assign(U, { uHO: { value: V4(0, 0, 0, 0) }, uHQ: { value: V4(0, 0, 0, 0) }, uHN: { value: V4(0, 1, 0, 0) } }); const HG = new THREE.BufferGeometry(); HG.setAttribute('position', new THREE.Float32BufferAttribute(QP, 3)); HG.setIndex(QI); let hs = 0, hl = -9;
  const HO = shade(HG, '王舉起來的黑洞', FADE + HOLE_VS, HOLE_FS, 11.3), hn = new THREE.Vector3(), hu = new THREE.Vector3(), hv = new THREE.Vector3(); HO.visible = false;
  const HF = (() => { const n = lo ? 110 : 520, m = 9, P = [], I = []; for (let i = 0; i <= m; i++) { P.push(i / m, -1, 0, i / m, 1, 0); if (i < m) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const [g, [a, b]] = inst(P, I, n, 2); for (let i = 0; i < n; i++) { a.array.set([rr(5.4, 12), rr(0, TAU), rr(-1, 1) * rr(0.2, 1), random()], i * 4); b.array.set([rr(1.1, 2.6), rr(0.05, 0.17) * (i % 9 ? 1 : 1.9), random(), rr(0.35, 1.15)], i * 4); } return shade(g, '王的黑洞吸進去的星流', FADE + FLOW_VS, FLOW_FS, 11.6); })(); HF.visible = false; let hb = -9;
  // 盘子朝哪：刚长出来那一秒照镜头的位置挑好（差十几度就看到边、再歪一点），之后不变，人走动时才看得出它是立体的
  const tilt = (x, y, z) => { hn.set(ey.x - x, ey.y - y, ey.z - z).normalize(); hu.set(0, 1, 0).addScaledVector(hn, -hn.y).normalize(); hv.crossVectors(hn, hu); const A = 0.40, B = 0.34; hu.multiplyScalar(cos(B)).addScaledVector(hv, sin(B)).multiplyScalar(cos(A)).addScaledVector(hn, sin(A)); U.uHN.value.set(hu.x, hu.y, hu.z, 0); };

  // ───── 画水以前的画面留一份（一半大小）：水要透过去看后面 ─────
  const GB = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; void main() { gl_FragColor = vec4(texture2D(t, v).rgb, 1.0); }', depthTest: false, depthWrite: false, toneMapped: false }), GQ = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), GB), GS = new THREE.Scene(), GC = new THREE.Camera(); GB.name = '水後面的畫面'; GQ.frustumCulled = false; GS.add(GQ); let gb = null, wetTo = -1;

  // ───── 浮起来的石头：湖底的碎石一块块浮到半空，慢慢转；一放手就掉下去；被黑洞吸住的会往四面八方炸出去 ─────
  //   uFS：几秒浮起来、几秒放手、中心 x、z；uFQ：散多远、最高几米、下面多亮
  Object.assign(U, { uHB: { value: 0 }, uWH: { value: 0 }, uBH: { value: 1 }, uHC: { value: V4(0, 0, 0, 0) }, uHD: { value: V4(0, 0, 0.04, 0.04) }, uHA: { value: V4(0, 0, 0, 0) } });
  Object.assign(U, { uFC: { value: V4(0, 0, 0, 0) }, uFE: { value: V4(5, 0, 0, 0) }, uFK: { value: V4(0, 0, 1e6, 0) } }); let RK = null;   // uFK＝放手那一刻镜头在哪；RK＝大石头的资料
  const NK = lo ? 40 : 200, NG = lo ? 110 : 700; for (const [NK_, tiny] of [[NK, 0], [NG, 1]]) { const NK = NK_, [g, A] = inst([...new THREE.IcosahedronGeometry(1, tiny ? 0 : lo ? 1 : 2).getAttribute('position').array], null, NK, 2);   // tiny＝很小的碎石、水草（一颗 20 面）
    for (let i = 0; i < NK; i++) { const q = sqrt((i + 0.5) / NK), a = i * 2.39996 + rr(-0.3, 0.3); A[0].array.set([a, 0.16 + 0.84 * q, rr(0.10, 1), random()], i * 4); if (!tiny) RK = { A, n: NK }; const b = random(); A[1].array.set([tiny ? 0.05 + 0.24 * b * b * b + 0.05 * random() : 0.32 + 2.3 * b * b * b * b + 0.45 * random(), random(), random(), random()], i * 4); }
    shade(g, tiny ? '王浮起來的碎石' : '王浮起來的石頭', `const float TINY = ${tiny}.0;` + /* glsl */`
varying float vF; uniform vec4 uFS, uFQ, uFC, uFE, uFK; attribute vec4 iA, iB; varying vec3 vP, vN, vO; varying float vR;
mat3 turn(vec3 u, float a) { float c = cos(a), s = sin(a), q = 1.0 - c; return mat3(c + u.x * u.x * q, u.y * u.x * q + u.z * s, u.z * u.x * q - u.y * s, u.x * u.y * q - u.z * s, c + u.y * u.y * q, u.z * u.y * q + u.x * s, u.x * u.z * q + u.y * s, u.y * u.z * q - u.x * s, c + u.z * u.z * q); }
void main() {
  // t＝浮起来几秒、d＝放手以后几秒、tr＝放手那一刻浮了几秒、k＝缩小几成（贴着镜头、要收掉的时候）
  float t = uLT.x - uFS.x - iA.w * 0.35, d = uLT.x - uFS.y, tr = max(0.0, min(t, uFS.y - uFS.x - iA.w * 0.35)), sz = iB.x, k = 1.0, up = 1.0 - exp(-(2.2 + 1.2 * iB.y) * max(t, 0.0)), h = (0.6 + iA.z * uFQ.y * (1.0 + 0.5 * TINY)) * up * (1.0 + 0.10 * t) + 0.18 * sin(t * 1.4 + iA.w * 40.0) * up - 0.7; float gq = clamp(uFC.w * 1.6 - iA.w * 0.6, 0.0, 1.0); gq *= gq * (3.0 - 2.0 * gq); if (d > 0.0 && gq < 0.5) h -= 9.0 * d * d; bool ok = t > 0.0 && (h > -0.5 - 1.35 * sz || gq > 0.5);
  vec3 u0 = position, s0 = iB.yzw * 6.0; float lump = 0.70 + 0.20 * sin(dot(u0, vec3(2.1, 1.3, -1.7)) + s0.x) + 0.15 * sin(dot(u0, vec3(-2.9, 3.4, 1.1)) + s0.y) + 0.10 * sin(dot(u0, vec3(6.3, -5.1, 7.7)) + s0.z) + 0.05 * sin(dot(u0, vec3(-13.0, 11.0, 9.0)) + s0.x); { vec3 cut = normalize(iB.wyz - 0.45); lump *= 1.0 - 0.75 * max(0.0, dot(u0, cut) * lump - 0.52); cut = normalize(vec3(iA.w, iB.w, iB.y) - vec3(0.7, 0.3, 0.5)); lump *= 1.0 - 0.80 * max(0.0, dot(u0, cut) * lump - 0.48); } vec3 q = u0 * lump * vec3(1.15, 0.50 + 0.38 * iB.w, 0.74 + 0.3 * iB.z);
  // 一半是人工的东西：铺路的石板、断掉的柱子、砌墙的方石；很小的那批里有一些是水草
  float fm = fract(iB.z * 7.31 + iA.w * 3.17); vF = 0.0; if (TINY < 0.5 && fm > 0.45) { vec3 au = abs(u0), cb = u0 / max(au.x, max(au.y, au.z)); vF = 1.0; q = fm < 0.68 ? cb * vec3(1.30, 0.16, 0.98) : fm < 0.82 ? u0 / max(length(u0.xz), au.y) * vec3(0.78, 0.70, 0.78) : cb * vec3(1.0, 0.55, 0.62); q *= 0.90 + 0.16 * lump; vec3 hb = fm < 0.68 ? vec3(1.30, 0.16, 0.98) : fm < 0.82 ? vec3(0.78, 0.70, 0.78) : vec3(1.0, 0.55, 0.62);
    for (int j = 0; j < 4; j++) { vec3 e = normalize(fract(vec3(iB.y, iB.w, iA.w) * (3.7 + 2.9 * float(j)) + 0.31 * float(j)) - 0.5); e = normalize(e / hb); q -= e * max(0.0, dot(q, e) - dot(abs(e), hb) * (0.50 + 0.22 * fract(iA.w * 9.1 + 0.37 * float(j)))); } }   // 敲掉四个角：断掉的石头不会是整整齐齐的方块
   if (TINY > 0.5 && fm > 0.80) { vF = 2.0; q = vec3(u0.y * 7.0, u0.x * 0.35 + 0.9 * u0.y * u0.y, u0.z * 0.12); }
  float ang = (iB.y - 0.5) * 2.4 * tr + iA.w * 9.0; vec3 c = vec3(uFS.z + sin(iA.x) * iA.y * uFQ.x * (1.0 + 0.2 * TINY), h, uFS.w + cos(iA.x) * iA.y * uFQ.x * (1.0 + 0.2 * TINY));
  if (gq > 0.0) {
    float ga = iA.x + gq * 4.0 + tr * (0.8 + 0.8 * iB.z), ro = uFE.x * (2.4 + 2.6 * iB.z);
    if (d > 0.0 && gq > 0.5) {   // 炸出去：照重力飞。vv＝往上多快、bv＝往外多快、T＝几秒落地
      float vv = 8.0 + 21.0 * iB.w, y0 = uFC.y + 1.0, T0 = (vv + sqrt(vv * vv + 36.0 * y0)) / 18.0, bv = min(4.0 + 38.0 * iB.z, 97.0 / T0), sp = (iB.y - 0.5) * 11.0;
      // 往镜头那边飞的：从两边擦过去，不会撞在镜头上（方向在放手那一刻就定好）
      vec2 cv = uFK.xz - uFC.xz; float cl = max(length(cv), 1.0), ca = atan(cv.x, cv.y), cw = asin(clamp((5.0 + 2.2 * sz) / cl, 0.0, 0.9)) + uFK.w, df = mod(ga - ca + 3.14159265, 6.2831853) - 3.14159265, gb = (df < 0.0 ? -1.0 : 1.0) * (cw + abs(df) * (1.0 - cw / 3.14159265)) - df; ga = ca + df;   // gb＝要多转多少
      float s0 = 3.0 + bv * T0, g0 = ga + gb * smoothstep(0.08, 0.60, s0 / cl); vec2 dr = vec2(sin(g0), cos(g0)), L = uFC.xz + dr * s0; float gy = lairMap(L).a * 1.2 - 0.5; bool st = gy > 0.15; float yl = st ? gy + 0.28 * sz : 0.0, T = (vv + sqrt(max(vv * vv + 36.0 * (y0 - yl), 0.0))) / 18.0, f = min(d, T), e = max(d - T, 0.0), s1 = 3.0 + bv * f, y = y0 + vv * f - 9.0 * f * f, vi = 18.0 * T - vv; ang += sp * f;
      if (e > 0.0 && st) {   // 落在石台上：弹两下、躺平，过几秒才慢慢收掉
        float v1 = min(0.30 * vi, 6.5), T1 = v1 / 9.0, v2 = 0.34 * v1, T2 = v2 / 9.0, kb = lairMap(L + dr * (bv * (0.42 * T1 + 0.18 * T2 + 0.03))).a > 0.55 ? 1.0 : 0.06, e1 = min(e, T1), e2 = clamp(e - T1, 0.0, T2), e3 = max(e - T1 - T2, 0.0);
        y = yl + v1 * e1 - 9.0 * e1 * e1 + v2 * e2 - 9.0 * e2 * e2; s1 += kb * bv * (0.42 * e1 + 0.18 * e2 + 0.03 * (1.0 - exp(-4.0 * e3))); ang += sp * (0.6 * e1 + 0.3 * e2); ang = mix(ang, floor(ang / 6.2831853 + 0.5) * 6.2831853, smoothstep(0.0, T1 + T2, e)); k = 1.0 - smoothstep(3.6 + 1.2 * iB.y, 4.4 + 1.2 * iB.y, e);
      } else if (e > 0.0) {   // 落水：钻进去、很快被水拖慢，整块沉下去才收掉
        float E = (1.0 - exp(-7.0 * e)) / 7.0; y = -0.9 * vi * E - 1.4 * e; s1 += 0.8 * bv * E; ang += sp * E; ok = ok && y > -0.4 - 1.35 * sz; }
      g0 = ga + gb * smoothstep(0.08, 0.60, s1 / cl); c = vec3(uFC.x + sin(g0) * s1, y, uFC.z + cos(g0) * s1);
    } else c = mix(c, uFC.xyz + vec3(sin(ga) * ro, (iB.y - 0.5) * uFE.x * 1.6 + 0.25 * ro * sin(ga + 1.0), cos(ga) * ro), gq);
  }
  float cd = length(c - cameraPosition); k *= d > 0.0 ? smoothstep(1.5 + 1.3 * sz, 3.2 + 2.8 * sz, cd) : smoothstep(4.0 + 5.0 * sz, 5.5 + 6.5 * sz, cd); ok = ok && k > 0.001;   // 贴着镜头的慢慢缩小，不会突然不见
  q = turn(normalize(iB.yzw - 0.48), ang) * q * (sz * k); vN = q; vO = u0 * sz; vP = c + q; vR = iA.w; gl_Position = ok ? projectionMatrix * viewMatrix * vec4(vP, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, /* glsl */`
uniform vec4 uFQ, uFS; varying vec3 vP, vN, vO; varying float vR, vF;
void main() {
  vec3 N = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.0) N = -N; N = normalize(N * (vF > 0.5 ? 1.0 : 0.45) + normalize(vN + 1e-4) * (vF > 0.5 ? 0.10 : 1.0)); vec4 n = lairN(vO.xy * 0.17 + vR * 5.0, 0.0), m = lairN(vO.zy * 0.29 + vO.x * 0.11 + vR * 3.0, 0.0); N = normalize(N + vec3(n.g - 0.5, m.g - 0.5, n.b - 0.5) * 1.5 + vec3(m.b - 0.5, 0.0, m.g - 0.5) * 0.9); vec3 alb = mix(vec3(0.045, 0.050, 0.052), vec3(0.24, 0.23, 0.21), smoothstep(0.25, 0.75, n.r * 0.5 + m.r * 0.5)) * (0.55 + 0.45 * smoothstep(0.30, 0.55, m.a)); if (vF > 1.5) alb = mix(vec3(0.05, 0.085, 0.03), vec3(0.16, 0.15, 0.06), n.r); else if (vF > 0.5) { alb = alb * 0.75 + vec3(0.07, 0.068, 0.060); vec2 w = abs(vN.y) > 0.35 * length(vN) ? vO.xz : vO.xy + vO.zz * 0.7; vec4 h1 = lairN(w * 0.62 + vR * 9.0, 0.0), h2 = lairN(w * 1.9 + vR * 4.0, 0.0); alb *= (0.62 + 1.05 * h1.r) * (0.70 + 0.95 * h2.r); alb = mix(alb, vec3(0.040, 0.060, 0.034), smoothstep(0.56, 0.74, h1.a) * 0.55); alb *= 1.0 - 0.75 * (1.0 - smoothstep(0.0, 0.022, abs(h1.a - 0.47))); N = normalize(N + vec3(h2.g - 0.5, h2.b - 0.5, h1.g - 0.5) * 1.25 + vec3(h1.b - 0.5, 0.0, h1.g - 0.5) * 0.9); }   /* 石板近看要有石纹、裂缝、青苔 */
  float up = uFQ.z * exp(-1.4 * max(0.0, uLT.x - uFS.y));   // 从下面照上来的紫光：放手以后就熄掉
  vec3 s = uLG[0] * (uLT.y * pow(clamp(lairAir(vP).r, 0.0, 1.0), uLX.x) * uLW.x * lairShade(vP)), c = alb * (lairLit(vP, N, 0.0, 1.0) + s * max(0.0, dot(N, -uLK))); c += alb * vec3(0.75, 0.62, 1.5) * (up * max(0.0, 0.15 - N.y) * exp(-max(vP.y, 0.0) * 0.12)) + (lairLit(vP, reflect(-V, N), 0.0, 1.0) * 0.16 + vec3(0.05, 0.045, 0.12) * up) * pow(1.0 - max(0.0, dot(N, V)), 4.0) * (0.3 + m.r);
  c += alb * lairLit(vP, vec3(0.0, 1.0, 0.0), 0.0, 1.0) * (0.42 * (1.0 - max(N.y, 0.0)));   // 背光那一面：四周的水和雾也会反一点光过来，不会黑成一块
  c *= mix(0.40, 1.0, smoothstep(-0.55, 0.45, N.y + (vP.y - 0.42) * 0.9)); gl_FragColor = vec4(lairFog(c, vP, cameraPosition), 1.0);`, 1, { to: SC, mat: { transparent: false, depthWrite: true, blending: THREE.NormalBlending } }); }

  // ───── 整个画面一次：从深度图算出每个点在哪里 → 把四周照亮（uQL、uQC）、冲过去的水和夜光（uGR、uGS）─────
  if (!lo) {
    const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), WHERE = /* glsl */`
uniform mat4 uPI; uniform vec4 uQL[3], uGR[4], uGS[4], uVS; uniform vec3 uQC[3]; uniform sampler2D tSB;
vec3 where(out float z) { vec2 u = gl_FragCoord.xy / vec2(textureSize(tDp, 0)); z = texelFetch(tDp, ivec2(gl_FragCoord.xy), 0).r; vec4 q = uPI * vec4(u * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
`, full = (name, fs, order, o) => { const m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: HEAD.replace('varying float vHu;', 'const float vHu = 0.0;') + NEAR + WHERE + fs + END, ...PRE, depthTest: false, ...o })); m.name = name; m.renderOrder = order; m.frustumCulled = false; FL.add(m); return m; };
    full('王的光照亮四周', /* glsl */`
void main() {
  float z; vec3 P = where(z), N = cross(dFdx(P), dFdy(P)), V = cameraPosition - P, c = vec3(0.0); if (z > 0.99999) discard; float nl = length(N); N = nl > 1e-6 ? N / nl : vec3(0.0, 1.0, 0.0); if (dot(N, V) < 0.0) N = -N; vec2 uv = gl_FragCoord.xy / vec2(textureSize(tDp, 0)), px = 1.0 / uVS.xy; vec3 sh = vec3(0.0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) if (i == 0 || j == 0) sh.xy += textureLod(tSB, uv + vec2(float(i), float(j)) * px * 1.6, 0.0).rg / 5.0;
  for (int i = 0; i < 3; i++) { if (uQL[i].w <= 0.0) continue; vec3 L = uQL[i].xyz - P; float d = length(L); c += uQC[i] * ((1.0 - 0.92 * (i == 0 ? sh.x : i == 1 ? sh.y : 0.0)) * (0.22 + 0.78 * max(0.0, dot(N, L) / max(d, 0.1))) / (1.0 + d * d / (uQL[i].w * uQL[i].w))); }
  c /= 1.0 + 0.36 * max(c.r, max(c.g, c.b)); if (uLS[0].w > 0.0) c *= mix(0.45, 1.0, smoothstep(9.0, 20.0, distance(P, uLS[0].xyz)));   // 王自己离灯太近：弱一点，才看得到牠原本的颜色
  gl_FragColor = vec4(c, 1.0);`, 0, { blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }).userData.lamp = true;   // 原本的颜色 ×（1＋光）：暗的石头还是暗，只是被照到
    // 一圈水往外冲（以前是一圈发亮的线，像霓虹灯）：湖里＝浪推到哪里，水里的夜光藻就亮到哪里，浪过了慢慢熄掉；石头上＝一层薄薄的水盖过去，前面一条参差的白沫
    //   uGR：中心 x、z、几秒开始、冲多远；uGS：几秒收完、多强、随机、1＝普通招式（夜光淡一点、偏蓝）
    full('冲过去的水和夜光', /* glsl */`
uniform sampler2D tWv; uniform vec4 uWv;
float cells(vec2 g, float k) { vec2 i = floor(g), f = fract(g) - 0.5; vec3 h = h3(dot(i, vec2(27.0, 113.0))); f -= (h.xy - 0.5) * 0.7; float r0 = 0.004 + 0.012 * h.x * h.x, r = r0 + k * k * 0.30; return exp(-dot(f, f) / r) * min(1.0, r0 / r * 1.4 + 0.10) * step(0.45, h.z) * (0.3 + 1.7 * h.y * h.y) * (0.6 + 0.4 * sin(uLT.x * (4.0 + 6.0 * h.x) + h.y * 40.0)); }
void main() {
  float z; vec3 P = where(z); if (z > 0.99999 || P.y > 3.6 || P.y < -1.2) discard; vec3 V = cameraPosition - P, N = cross(dFdx(P), dFdy(P)); float dist = length(V), nl = length(N), sea = step(lairMap(P.xz).a, 0.24); V /= dist; N = nl > 1e-6 ? N / nl : vec3(0.0, 1.0, 0.0); if (dot(N, V) < 0.0) N = -N; if (sea < 0.5 && (N.y < 0.55 || P.y > 1.6)) discard;
  float pw = min(length(fwidth(P.xz)), 2.0), lt = log2(256.0 * pw + 1e-3); vec4 n1 = lairN(P.xz * 0.021 + uLT.x * 0.008, max(0.0, lt - 5.6)), n2 = lairN(P.xz * 0.075 + (n1.gb - 0.5) * 0.30 - uLT.x * 0.016, max(0.0, lt - 3.8)), n3 = lairN(P.xz * 0.26 + (n2.gb - 0.5) * 0.30 + uLT.x * 0.022, max(0.0, lt - 2.0)); vec3 c = vec3(0.0); float al = 0.0, gl = 0.0, fo = 0.0, fi = 0.0, ws = 0.0;
  for (int i = 0; i < 4; i++) {
    float t = uLT.x - uGR[i].z, a = t / uGS[i].x; if (a < 0.0 || a > 1.0) continue; float R = uGR[i].w, s = t * 34.0 / R, fr = R * (1.0 - exp(-1.15 * s)) / 0.6834; vec2 dv = P.xz - uGR[i].xy; float d0 = length(dv), x = fr - d0 + (n1.a - 0.5) * (2.0 + 0.10 * R) + (n2.a - 0.5) * (1.4 + 0.02 * R); if (x < -0.6) continue;
    float k = min(1.4, uGS[i].y) * (1.0 - smoothstep(0.45, 1.0, a)), bk = smoothstep(-0.6, 1.0, x) * exp(-max(x, 0.0) / (5.0 + 0.16 * R)); gl += k * bk * mix(1.0, 0.45, uGS[i].w); ws = max(ws, uGS[i].w);
    float st = lairN(vec2(atan(dv.y, dv.x) * 2.2 + uGS[i].z * 9.0, d0 * 0.045 - t * 0.5), max(0.0, lt - 3.0)).a; fo = max(fo, k * (exp(-sq((x - 0.7) / 0.9)) * (0.35 + 0.9 * n3.a) + exp(-max(x, 0.0) / 6.0) * smoothstep(0.48, 0.66, st * 0.6 + n3.a * 0.4) * step(0.0, x) * 0.8)); fi = max(fi, min(1.0, k) * smoothstep(0.0, 1.2, x) * exp(-max(x, 0.0) / 16.0)); }
  if (gl + fo + fi < 0.004) discard; vec3 alg = mix(vec3(0.10, 0.26, 1.0), vec3(0.16, 0.85, 1.0), n2.r); vec3 pu = mix(vec3(0.16, 0.12, 1.0), vec3(0.52, 0.22, 1.0), n2.r); alg = mix(pu, alg, ws);
  float net = 1.0 - smoothstep(0.02, 0.20, abs(n3.a - 0.5)), cl = smoothstep(0.38, 0.66, n2.a * 0.6 + n1.a * 0.4);
  if (sea > 0.5) { vec4 w = textureLod(tWv, P.xz * uWv.x + 0.5, 0.0) * uWv.w; float en = smoothstep(0.10, 2.4, w.a), cr = smoothstep(0.0, 1.0, w.b); c = alg * (gl * (0.06 + 0.62 * en) * (0.04 + 0.62 * cl * net * net + 0.30 * cr * n3.a)) + mix(alg, vec3(0.85, 0.95, 1.0), 0.55) * (gl * (0.25 + en) * (0.3 + cl) * (cells(P.xz * 1.1, pw * 1.1) * 1.6 + cells(P.xz * 2.7 + 7.0, pw * 2.7) * 1.0)); }
  else { vec3 N1 = normalize(vec3((n3.g - 0.5) * 0.9, 1.0, (n3.b - 0.5) * 0.9)), li = lairLit(P, N1, 0.0, 1.0), rf = lairLit(P + vec3(0.0, 2.0, 0.0), reflect(-V, N1), 0.0, 1.0); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(N1, V), 0.0), 5.0), f = clamp(fo, 0.0, 1.0) * smoothstep(0.30, 0.62, n3.a * 0.7 + n2.a * 0.45); c = (rf * (fr * 1.3) + li * vec3(0.05, 0.10, 0.11)) * fi; al = fi * 0.42; vec3 wh = li * 0.95; wh /= 1.0 + 0.8 * max(wh.r, max(wh.g, wh.b)); c = c * (1.0 - f) + wh * f; al = al + f * (1.0 - al); }
  float k = lairFog(vec3(1.0), P, cameraPosition).g - lairFog(vec3(0.0), P, cameraPosition).g; vec3 hc = sea > 0.5 ? softh(c, 0.80, 0.7 * hueAt(P) * (1.0 - ws)) : c; gl_FragColor = vec4(hc * k, al * k);`, 1, {}).userData.ring = true;
  }

  // ───── 外面叫的（位置＝米、时间＝秒）─────
  const live = (sec, tint = sec) => { until = max(until, now + sec); hue.end = max(hue.end, now + tint); G.visible = FL.visible = FN.visible = true; }, lamps = [], ol = [], pn = { t: -1, n: 0 }, rl = [], w9 = () => bm.w / 0.62; let gi = 0, rt0 = 0, cg = 0;   /* rl＝跟着光束走的三盏灯；cg＝从几秒开始聚光 */   // ol＝现在亮着的光球（每颗的位置、多大）；tint＝这一招的颜色再留几秒（刀疤慢慢飘星屑的时候，颜色不用跟着留）
  const lamp = (x, y, z, rad, cr, cg, cb, life, hold = 0, delay = 0, pure = false) => { if (lo) return; lamps.push({ x, y, z, rad, c: [cr, cg, cb], t0: now + delay, life, hold, pure }); for (let i = lamps.length - 1; i >= 0 && lamps.length > 16; i--) if (now > lamps[i].t0 + lamps[i].hold + lamps[i].life) lamps.splice(i, 1); if (lamps.length > 16) lamps.shift(); live(life + hold + delay, pure ? 0 : undefined); };   // hold＝先亮几秒再慢慢暗；pure＝就用这个颜色，不要染成这一招的渐变色（石灯的冷火）
  const bead = (x, y, z, r, kind, delay, life) => { OB.add([x, y, z, r], [kind, now + delay, life, random()]); live(delay + life); };
  const spark = (x, y, z, n, v, { life = 1.2, size = 0.09, up = 0, r0 = 0.4, bright = 1, delay = 0 } = {}) => { if (lo) n = Math.ceil(n * 0.25); for (let i = 0; i < n; i++) { const a = rr(0, TAU), c = rr(-1, 1), s = sqrt(1 - c * c), q = v * rr(0.25, 1.1); DS.add([x + s * cos(a) * r0, y + c * r0, z + s * sin(a) * r0, now + delay], [s * cos(a) * q, c * q + up, s * sin(a) * q, life * rr(0.6, 1.3)], [size * rr(0.5, 1.6), 0, random(), bright]); } live(delay + life * 1.3); };
  if (V) { V.mesh.renderOrder = 11.5; G.add(V.mesh); }
  // 空气被震到（画面会扭一下）、全场变暗再闪亮
  // 跟着色器里 hueAt、spin 一样的算法（给灯用）
  const hueJ = (x, y, z) => { const C = U.uHC.value, D = U.uHD.value, A = U.uHA.value, dx = x - C.x, dy = y - C.y, dz = z - C.z, g0 = dx * D.x + dy * D.y + dz * D.z, g1 = Math.hypot(dx, dy, dz) * D.w * 2 - 1, g = min(1, max(-1, g0 + (g1 - g0) * A.w)) * 0.5 + 0.5; const B0 = U.uHB.value; return B0 + (((A.x + (A.y - A.x) * g) * (1 - g) + (A.y + (A.z - A.y) * g) * g) - B0) * C.w; };
  const dye = (c, x, y, z) => { if (U.uHC.value.w < 0.01 && !U.uHB.value && !U.uWH.value) return c; const a = hueJ(x, y, z), k = 0.57735, co = cos(a), si = sin(a), m = (c[0] + c[1] + c[2]) * k * k * (1 - co), o = [c[0] * co + k * (c[2] - c[1]) * si + m, c[1] * co + k * (c[0] - c[2]) * si + m, c[2] * co + k * (c[1] - c[0]) * si + m].map((q) => max(0.02, q)), L = (q) => q[0] * 0.30 + q[1] * 0.48 + q[2] * 0.22, u = (L(c) / L(o)) ** 0.55, wh = U.uWH.value, l0 = L(o); return o.map((q) => (q + (l0 - q) * wh) * u); };
  const hue = { w: 0, to: 0, on: 1, end: -1 };   // 渐变多强：慢慢升上去、招式完了慢慢退回紫色
  const ey = new THREE.Vector3(0, 0, 1e6), ef = { x: 0, z: -1 }, sk = [], ex = { dk: 0, want: 0, end: -9, fl: -99, fk: 0, last: 0 }, bm = { a: [0, 0, 0], b: [0, 0, 1], t0: -99, life: 1, w: 1, k: 5 }, pv = new THREE.Vector3();
  // 炸出去的大石头各自几秒后落在哪（跟上面着色器同一套算式）：水花、声音照这个放
  const falls = () => { const C = U.uFC.value, E = U.uFK.value, [a, b] = RK.A.map((q) => q.array), T1 = U.uFS.value.y - U.uFS.value.x, cx = E.x - C.x, cz = E.z - C.z, cl = max(1, Math.hypot(cx, cz)), ca = Math.atan2(cx, cz), L = []; for (let i = 0; i < RK.n; i++) { const j = i * 4, s = b[j], bz = b[j + 2], vv = 8 + 21 * b[j + 3], T = (vv + sqrt(vv * vv + 36 * (C.y + 1))) / 18, bv = min(4 + 38 * bz, 97 / T), cw = Math.asin(min(0.9, (5 + 2.2 * s) / cl)) + E.w; let g = a[j] + 4 + max(0, T1 - a[j + 3] * 0.35) * (0.8 + 0.8 * bz); const d = ((g - ca + PI) % TAU + TAU) % TAU - PI; const q = 3 + bv * T, u = min(1, max(0, (q / cl - 0.08) / 0.52)); g = ca + d + ((d < 0 ? -1 : 1) * (cw + Math.abs(d) * (1 - cw / PI)) - d) * u * u * (3 - 2 * u); const x = C.x + sin(g) * q, z = C.z + cos(g) * q; L.push({ x, z, t: T, s, wet: lairWet(x, z) }); } return L.sort((p, q) => p.t - q.t); };
  const shock = (x, y, z, R, sec = 0.7, k = 0.03, delay = 0) => { if (y <= 1.01) k *= 0.55; sk.push({ x, y, z, R, sec, k, t0: now + delay }); if (sk.length > 6) sk.shift(); };
  // ───── 被黑洞吸进去的雷：在 suckbolt.js ─────
  const SB = buildSuck({ THREE, many, FADE, lo, U, now: () => now, live, LP, DS, lamp, wet: lairWet, eyeAt: () => ey });
  const TL = new Array(NT).fill(0), tapeStart = (k) => { TN[k] = TL[k] = 0; for (let i = 0; i < NP * 2; i++) TA[0].array[(k * NP * 2 + i) * 4 + 3] = -999; TA[0].needsUpdate = true; };
  return {
    G, FL, FN, SC, U, V, bead, spark, lamp, lo, tapeStart, shock,
    // 聚气的时候全场暗下来（k＝多暗、sec＝几秒后放开）、爆开那一瞬间闪一下（之后眼睛要适应一下）
    dim(k, sec) { ex.want = k; ex.end = now + sec; }, flash(k) { if (k > 0.45) k = 0.45 + (k - 0.45) * 0.4; ex.fl = now; ex.fk = k; ex.want = 0; ex.dk *= 0.4; },
    get expo() { const g = now - ex.fl, e = Math.exp(-g * 13); return (1 - 0.62 * ex.dk) * (1 + ex.fk * (0.9 * e - 0.32 * Math.exp(-g * 2.0) * (1 - e))); },
    // 现在画面上哪里被震歪：每个＝画面位置、多大一圈、多歪（lens.js 用）
    warps(cam, out) { for (let i = sk.length - 1; i >= 0; i--) if (now - sk[i].t0 > sk[i].sec) sk.splice(i, 1); for (let i = 0; i < out.length; i++) { const q = sk[sk.length - 1 - i]; out[i].w = 0; if (!q || now < q.t0) continue; const a = (now - q.t0) / q.sec; pv.set(q.x, q.y, q.z).applyMatrix4(cam.matrixWorldInverse); const z = -pv.z; if (z < 1) continue; const f = cam.projectionMatrix.elements[5] / z * 0.5; pv.applyMatrix4(cam.projectionMatrix); out[i].set(pv.x * 0.5 + 0.5, pv.y * 0.5 + 0.5, q.R * (1 - Math.exp(-4.2 * a)) * f, q.k * (1 - a) * (1 - a) * min(1, a * 12)); } },
    // 每格画之前（电脑）：影子、立体烟云先画好
    before(cam, src) { SW.draw(cam, src, now); U.uPI.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); if (V) V.draw(cam, src, now, U.uQL.value[0].w > 0, false); },
    // 炸起来的水（R＝多大、sec＝飞几秒、k＝多高）：三层水幕
    water(x, z, R, sec = 1.7, k = 1, layers = 3, thin = 0) { const T = SW.add(x, z, R, now, R * 0.96 * k, layers < 3 ? 2 : 1, thin);   // thin＝中间放薄几成
      wetTo = max(wetTo, now + T); live(T); },
    // 有没有透明的水要画、把现在的画面留一份给它
    get wet() { return now < wetTo; }, grab(to) { const sh = to.width > 2100 ? 1 : 0, w = max(2, to.width >> sh), h = max(2, to.height >> sh), r = renderer, r0 = r.getRenderTarget(); if (!gb) gb = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); if (gb.width !== w || gb.height !== h) gb.setSize(w, h); GB.uniforms.t.value = to.texture; r.setRenderTarget(gb); r.render(GS, GC); r.setRenderTarget(r0); GB.uniforms.t.value = null; return gb.texture; },
    // 聚气：星点从四面八方卷进来（每一格叫，dt＝这一格几秒、k＝多浓）
    gather(x, y, z, r, dt, k = 1) { if (r > 3.8) { r = 3.8 + (r - 3.8) * 0.3; k *= 0.72; } for (let i = some((lo ? 40 : 420) * dt * k); i > 0; i--) { const a = rr(0, TAU), c = rr(-1, 1), s = sqrt(1 - c * c), q = r * rr(1.2, 3.4); DS.add([x, y, z, now], [s * cos(a) * q, c * q, s * sin(a) * q, rr(0.35, 0.65)], [rr(0.04, 0.11), 2, random(), 1.2]); } live(0.8); },
    // 手里的光球：每一格告诉它在哪、多大；r＝0 就收掉
    orb(i, x, y, z, r, big = 0) { if (r > 1.9 && !big) r = 1.9 + (r - 1.9) * 0.35; ol[i] = r > 0.05 ? [x, y, z, r] : null; OB.set(i, [x, y, z, r], [0, -3 - i * 3.7, 1e7, 0.13 + i * 0.17]); if (r > 0) live(0.4); },
    // 瞬移以前亮起来的星核
    star(x, y, z, r, sec) { NV.core(x, y, z, r, sec); hot.add(NS); NS.m.visible = true; live(sec); for (let i = lo ? 50 : 220; i > 0; i--) { const a = rr(0, TAU), c = rr(-1, 1), q = sqrt(1 - c * c), d = r * rr(3, 8); DS.add([x, y, z, now + rr(0, sec * 0.75)], [q * cos(a) * d, c * d, q * sin(a) * d, rr(0.45, 0.8)], [rr(0.03, 0.07), 2, random(), 1.2]); } lamp(x, y, z, 16, 1.3, 0.8, 2.1, 0.1, sec); },
    // 炸成一整颗星空球
    nova(x, y, z, R) { NV.add(x, y, z, R); hot.add(NS); NS.m.visible = true; const q = Math.hypot(x - ey.x, y - ey.y, z - ey.z) < R * 1.35 ? 0.16 : 1;   // 人被包在球里：旁边的东西离灯太近，会整片洗成白的
      wetTo = max(wetTo, now + 1.0); live(1.5); bead(x, y, z, R * 2.1, 3, 0, 0.16); spark(x, y, z, 260, R * 1.7, { life: 1.3, size: 0.075, r0: 0.6, delay: 0.90, bright: 1.4 }); lamp(x, y, z, R * 1.6, 10 * q, 4.4 * q, 14 * q, 0.7, 0.45); lamp(x, y, z, R * 1.3, 11 * q, 8 * q, 13 * q, 0.35, 0.05, 0.88); shock(x, y, z, R * 2.6, 0.9, 0.045); shock(x, y, z, R * 1.5, 0.7, 0.03, 0.95); this.flash(0.42); },
    // 星帶：tapeStart＝新的一条（收掉旧的）；tapeAdd＝在后面接一点（w 多宽、gone 再过几秒散掉）
    tapeAdd(k, x, y, z, w, gone) { if (GI) th[k] = [x, y, z, now]; hot.add(ES); SL.E.visible = true;
      const i = TN[k]; if (i >= NP) return; const b = (k * NP + i) * 2, sd = 0.13 + 0.21 * k, [A, B, C] = TA.map((q) => q.array); let dx = 0, dy = 0, dz = 1; if (i) { const p = (b - 2) * 4; dx = x - A[p]; dy = y - A[p + 1]; dz = z - A[p + 2]; const L = Math.hypot(dx, dy, dz) || 1; TL[k] += L; dx /= L; dy /= L; dz /= L; for (const q of [b - 2, b - 1]) { const u = i === 1 ? 0 : 1; let ex = B[q * 4] * u + dx, ey = B[q * 4 + 1] * u + dy, ez = B[q * 4 + 2] * u + dz; const m = Math.hypot(ex, ey, ez) || 1; B[q * 4] = ex / m; B[q * 4 + 1] = ey / m; B[q * 4 + 2] = ez / m; } }   // TL＝这一条到这里几米；前一点的方向取两边的平均，转弯才圆
      for (let j = b; j < (k * NP + NP) * 2; j++) { const e = j >= b + 2; A.set([x, y, z, now], j * 4); B.set([dx, dy, dz, now + gone], j * 4); C.set([TL[k], e ? 0 : (j & 1) * 2 - 1, w * min(1, 0.22 + i * 0.13) * min(1, 0.12 + (NP - 1 - i) * 0.13), sd], j * 4); }   // 后面还没画到的点都先叠在最前面这一点上；头尾慢慢变细
      if (i % 4 === 2 && y < 6) LP.add([x, z, w * 3.0, now], [max(0.3, gone), 0.34 / (1 + (y / 3) ** 2), random(), 0]); TN[k]++; TA.forEach((q) => { q.needsUpdate = true; }); live(gone + 0.5);
    },
    // 留下一点紫雾＋亮点
    mist(x, y, z, r, k = 1) { if (lo) for (let i = some(0.4 * k); i > 0; i--) DS.add([x + rr(-r, r) * 0.4, y + rr(-r, r) * 0.3, z + rr(-r, r) * 0.4, now], [rr(-0.3, 0.3), rr(0.0, 0.4), rr(-0.3, 0.3), rr(0.9, 1.4)], [r * rr(0.7, 1.1), 1, random(), rr(0.4, 0.7)]); for (let i = some((lo ? 0.6 : 1.7) * k); i > 0; i--) glint(x + rr(-r, r) * 0.85, y + rr(-0.6, 1.0) * r * 0.75, z + rr(-r, r) * 0.85, rr(-0.35, 0.35), rr(0.0, 0.6), rr(-0.35, 0.35), rr(1.1, 1.9), rr(0.45, 1.25), rr(0.8, 1.3)); for (let i = some((lo ? 2 : 8) * k); i > 0; i--) DS.add([x + rr(-r, r) * 0.9, y + rr(-r, r) * 0.6, z + rr(-r, r) * 0.9, now], [rr(-0.5, 0.5), rr(0.1, 0.7), rr(-0.5, 0.5), rr(1.0, 1.8)], [rr(0.025, 0.065), 0, random(), 1.5]); live(2.2); },
    // 掌心上面飘着的亮星（位置散开、几乎不动）
    motes(x, y, z, r, n, sec = 1.2) { n = lo ? Math.ceil(n * 0.4) : some(n * 1.5); for (let i = 0; i < n; i++) { const a = rr(0, TAU), q = r * sqrt(random()), h = rr(-0.25, 1) * r * 0.6, w = rr(0.5, 1.3); glint(x + cos(a) * q, y + h, z + sin(a) * q, -sin(a) * q * w - cos(a) * q * 0.3, rr(-0.1, 0.5), cos(a) * q * w - sin(a) * q * 0.3, sec * rr(0.8, 1.5), (0.32 + 1.5 * random() ** 2.2), rr(0.9, 1.4)); if (!lo) for (let j = 0; j < 3; j++) { const b = rr(0, TAU), u = r * 1.2 * sqrt(random()); DS.add([x + cos(b) * u, y + rr(-0.3, 1) * r * 0.6, z + sin(b) * u, now], [-sin(b) * u * w, rr(0.0, 0.6), cos(b) * u * w, sec * rr(0.7, 1.3)], [rr(0.022, 0.055), 0, random(), 1.4]); } } live(sec * 1.7); },
    rich(n = 0) { SW.rich(n); }, ease(v) { if (SW.ease) SW.ease(v); },
    // 过一会儿炸开的一颗（最早是玻璃泡泡，后来是一团气）：一瞬间的白光 → 火丝／水晶／电弧往外喷；dir＝整团顺着哪边冲
    pop(x, y, z, r, delay = 0, dir = null) {
      if (!lo && popK === 3) r *= popS; [x, z, r] = clear(x, z, r); const t0 = now + delay, sd = random(), p = dir || [0, 0, 0], k = lo ? 0 : popK, at = [x, y, z, r], lit = 0.50 / (1 + (y / (1.6 * r)) ** 2);
      if (k === 3) {   // 泡泡：中间一颗大的、旁边叠一两颗错开的（圈圈才会一层套一层）、外面一两颗小的
        const ts = 1.12 + 0.06 * r, q = r * 1.12, lb = 0.50 / (1 + (y / (2.6 * r)) ** 2); BU.BB.add([x, y, z, q], [t0, sd, ts, r > 7 ? 0.62 : 1]); BU.RM.visible = BU.PT.visible = true; BU.DU.add([x, y, z, q], [t0, sd, ts, 1]); wetTo = max(wetTo, t0 + 0.5 * ts);
        const more = (n, a0, a1, b0, b1, w) => { for (let i = 0; i < n; i++) { const a = rr(0, TAU), c = rr(-0.45, 0.85), s = sqrt(1 - c * c), e = q * rr(a0, a1); BU.BB.add([x + s * cos(a) * e, max(0.6, y + c * e), z + s * sin(a) * e, q * rr(b0, b1)], [t0 + rr(0.03, 0.12) * ts, random(), ts * rr(0.85, 1.05), w]); } }; more(some(r > 2.8 ? 1.2 : 0.5), 0.22, 0.55, 0.52, 0.86, 0.45); more(some(0.8), 0.95, 1.35, 0.18, 0.36, 0.6);
        LP.add([x, z, 4.5 + r * 3.0, t0], [1.0, lb * 2.4, random(), 0]); live(delay + 1.45 * ts); return; }
      if (k === 1) { BU.CR.add(at, [t0, sd, 1, 1.25], [...p, 0]); wetTo = max(wetTo, t0 + 2.5); } else if (k === 2) BU.AR.add(at, [t0, sd, 1, rr(0.36, 0.55)], [0, 0, 0, 0]); BU.SP.add(at, [t0, sd, [1, 0.55, 0.85][k], [1, 0.7, 0.65][k]], [...p, [1, 0.34, 0.34][k]]);
      bead(x, y, z, r * [0.62, 0.55, 0.75][k] * min(1, (Math.hypot(x - ey.x, z - ey.z) / 38) ** 2), 3, delay, 0.07); for (let i = lo ? 1 : 2; i > 0; i--) glint(x + rr(-r, r), y + rr(-0.3, 1) * r, z + rr(-r, r), rr(-0.8, 0.8), rr(0, 1.2), rr(-0.8, 0.8), rr(0.4, 0.8), rr(0.5, 1.2), 1.1, delay + rr(0.05, 0.25));
      LP.add([x, z, r * 3.0, t0], [0.6, lit, random(), 0]); live(delay + 2.6); },
    // 等一下这里会炸：先亮起一颗星，亮到炸开为止（泡泡才用）
    seed(x, y, z, r, sec) { if (lo || popK !== 3) return; [x, z] = clear(x, z, r); glint(x, y, z, 0, 0, 0, sec + 0.04, rr(1.3, 2.1), 1.7); live(sec); },
    get burst() { return popK; }, set burst(v) { popK = v; }, get bubble() { return popS; }, set bubble(v) { popS = v; }, get grad() { return U.uBH.value; }, set grad(v) { U.uBH.value = v; },
    // 一圈水往外冲：湖里夜光藻跟着亮、石头上一层水盖过去
    ring(x, z, R, sec = 1.4, k = 1, wt = 0) { if (lo) return; U.uGR.value[gi].set(x, z, now, R); U.uGS.value[gi].set(sec, k, random(), wt); gi = (gi + 1) % 4; live(sec); },
    // 一道閃電
    bolt(x, y, z, h, life = 0.45, delay = 0) { const sd = random(), dx = rr(-0.35, 0.35), dz = rr(-0.35, 0.35); for (let i = lo ? 2 : 6; i > 0; i--) RB.add([x, y, z, h], [dx, rr(0.18, 0.88), dz, 0], [now + delay, life * rr(0.5, 0.9), min(0.26, h * 0.009), 1], [sd, rr(0, TAU), rr(-0.3, 0.9), rr(0.8, 1.3)]); RB.add([x, y, z, h], [dx, 0, dz, 0], [now + delay, life, min(0.40, h * 0.0135), 1], [sd, 0, 0, 2.0]); live(delay + life); },
    beam() {}, aim() {},   // 只给 king.js 登记打人用（它包了一层）；看得到的光束＝下面的 ray、rayTo
    // 星光束：从 a 射到墙上的 b，半径 w 米；rayTo＝射到一半改方向（每一格叫）
    ray(a, b, w, life) { Object.assign(bm, { a, b, w: w * 0.62, t0: now, life, k: 8, hold: 1 }); RY.fire(a, b, w, life); hot.add(RY); RY.m.visible = true; rl.length = 0; if (!lo) for (const u of [0.10, 0.36, 0.70]) { lamp(...a, 38, 0.62, 0.34, 1.35, 0.35, life - 0.3); rl.push([u, lamps[lamps.length - 1]]); } this.rayTo(a, b); live(life * 1.3); },
    rayTo(a, b) { RY.aim(a, b); bm.a = a; bm.b = b; const g = now - bm.t0; SW.path(a[0], a[2], Math.atan2(b[0] - a[0], b[2] - a[2]), g); OB.set(8, [...a, bm.w * 1.5], [4, bm.t0, bm.life, 0.31]); OB.set(7, [...b, g > 0.12 ? bm.w * 2.0 : 0], [4, bm.t0 + 0.12, bm.life - 0.12, 0.67]); for (const [u, q] of rl) { q.x = mixN(a[0], b[0], u); q.y = mixN(a[1], b[1], u) + 3; q.z = mixN(a[2], b[2], u); }
      if (g < bm.life - 0.35) for (let i = some((lo ? 60 : 520) * min(0.05, max(0.004, now - rt0))); i > 0; i--) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d = [0, 1, 2].map((j) => (b[j] - a[j]) / L), u = random() ** 1.4 * 0.8, e = rr(0, TAU), q = w9() * rr(0.7, 1.7), v = rr(60, 150), p = [a[0] + d[0] * u * L + cos(e) * d[2] * q, a[1] + d[1] * u * L + sin(e) * q, a[2] + d[2] * u * L - cos(e) * d[0] * q]; if (p[1] > 0.4) DS.add([...p, now], [d[0] * v + cos(e) * d[2] * 6, d[1] * v + sin(e) * 6, d[2] * v - cos(e) * d[0] * 6, rr(0.25, 0.6)], [rr(0.05, 0.16), 0, random(), rr(1.0, 2.0)]); } rt0 = now; },
    // 收尾冲上屋顶的光柱（跟光束同一套画法，稍微歪一点点才算得出绕圈的方向）
    pillar(x, z, w, h, life) { this.column(x, z, w * 0.62, h, life); RY.fire([x, -1, z], [x + h * 0.02, h, z], w, life); hot.add(RY); RY.m.visible = true; live(life * 1.2); },
    // 已经飞在空中的水雾变淡（v＝几成；只影响现在这些，下一招的水照旧）
    airy(v) { SW.airy(v); },
    // 这里放闪电会不会挡镜头：45 米以外、而且不在镜头和 L（王、光束经过的几个点）中间才可以
    open(x, z, L) { const ax = x - ey.x, az = z - ey.z, d = Math.hypot(ax, az); if (d < 45) return false; return L.every(([px, pz]) => { const bx = px - ey.x, bz = pz - ey.z, e = Math.hypot(bx, bz); return d > e + 6 || ax * bx + az * bz < 0.90 * d * e; }); },
    // 嘴前正在聚的光：星点往里流的一朵火，跟着头走；r＝0 就收掉。hush＝全部收成一点
    charge(x, y, z, r, sec) { if (r > 0.02) { if (!cg) cg = now; OB.set(7, [x, y, z, r], [1, cg, sec, 0.43]); live(0.4); } else { cg = 0; OB.set(7, [0, 0, 0, 0], [0, -99, 1, 0]); } },
    // 光束底下的湖被劈开：两道水墙往两边倒，跟着光束扫（L 多长、H 多高、sec＝光束扫几秒、n 叠几份）
    split(x, z, L, H, sec, n = 2) { SW.path(x, z, null, -1, sec); for (let i = 0; i < n; i++) { const T = SW.add(x, z, L, now, H * [1, 0.78, 0.55][i], 4); wetTo = max(wetTo, now + T); live(T); } },
    jet(x, z, R, k = 2, delay = 0, kind = 0) { if (Math.hypot(x - ey.x, z - ey.z) < 8 + R || !lairWet(x, z)) return; const T = SW.add(x, z, R, now + delay, R * 0.96 * k, kind); wetTo = max(wetTo, now + delay + T); live(delay + T); },   // 只看得到的水柱（不登记打人）
    // 飞出去的弯弯的星刃：往 yaw 飞、歪 roll、半径 R、一秒 v 米；后面跟着三道淡一点的残影
    blade(x, y, z, yaw, roll, R, v, life = 1.2, k = 1, A = null, bow = BOW) { SL.blade(x, y, z, yaw, roll, R, v, life, k, A, bow); lamp(x + Math.sin(yaw) * 14, y + 2, z + Math.cos(yaw) * 14, 26, 1.1, 0.7, 1.9, 0.7, 0.10); live(A ? A.th + 0.4 : life * 1.2); if (GI) { fly.push({ x, y: max(3, y), z, vx: Math.sin(yaw), vz: Math.cos(yaw), v, A, t0: now, life: A ? A.th : life, k }); if (fly.length > 6) fly.shift(); } },
    // 星刃撞到墙（s＝rift.js 那一道）：光从裂口射出来、一整排星屑往外喷、整个房间亮一下
    gash(s, yaw, roll, R, near = 1) { const { C, f, ax, n, L } = s, m = (a, b, c) => { const h = b + bent(s, a / L); return [0, 1, 2].map((j) => C[j] + ax[j] * a + n[j] * h - f[j] * c); }, k = 0.55 + 0.45 * near; RL.burst(C, yaw, roll, R, 1, s.B || 0);
      for (let i = lo ? 40 : 330; i > 0; i--) { const u = rr(-0.96, 0.96), p = m(u * L, rr(-1, 1), rr(3, 9)), q = 5 + 40 * random() ** 2.2, w = rr(-0.32, 0.32); if (p[1] < 0.3) continue; DS.add([...p, now + 0.10 * u * u + 0.45 * random() ** 3], [(-f[0] + n[0] * w + ax[0] * u * 0.3) * q + rr(-2, 2), (n[1] * w + ax[1] * u * 0.3) * q + rr(-2, 3), (-f[2] + n[2] * w + ax[2] * u * 0.3) * q + rr(-2, 2), rr(0.8, 2.6)], [rr(0.05, 0.15), 0, random(), rr(0.9, 2.2)]); }
      if (!lo) for (let i = 0; i < 16; i++) { const u = rr(-0.9, 0.9), p = m(u * L, rr(-0.8, 0.8), rr(4, 8)); ST.add([...p, now + 0.12 * u * u + rr(0, 0.5)], [-f[0] * rr(1, 7), rr(-0.4, 0.8), -f[2] * rr(1, 7), rr(0.4, 1.0)], [rr(1.2, 2.8), random(), rr(0.6, 1.2), 0]); }
      const o = m(0, 0, 17), a = m(L * 0.55, 0, 14), b = m(-L * 0.55, 0, 14); lamp(...o, 34, 1.7 * k, 0.95 * k, 3.1 * k, 1.1, 0.08); lamp(...a, 22, 1.5 * k, 0.55 * k, 1.5 * k, 1.8, 0.10); lamp(...b, 22, 0.40 * k, 0.95 * k, 2.0 * k, 1.8, 0.10); shock(...m(0, 0, 6), 46, 0.75, 0.034 * k); this.flash(0.12 * k); live(3.0, 1.6); },
    // 裂口慢慢飘出星屑（n 颗）
    ooze(s, n) { const { C, f, ax, n: m, L } = s; for (let i = 0; i < n; i++) { const u = rr(-0.85, 0.85), b = rr(-1, 1) * s.W * 0.5 * (1 - u * u), h = b + bent(s, u), p = [0, 1, 2].map((j) => C[j] + ax[j] * u * L + m[j] * h - f[j] * rr(-6, 3)); if (p[1] > 0.5) DS.add([...p, now], [-f[0] * rr(0.8, 4) + rr(-0.8, 0.8), rr(-0.3, 1.6), -f[2] * rr(0.8, 4) + rr(-0.8, 0.8), rr(2.4, 4.4)], [rr(0.05, 0.13), 0, random(), rr(0.6, 1.5)]); } live(4.4, 0); },
    // 風刃：一片弯弯的水气往 yaw 飞（R 多大、v 一秒几米）；wind＝拍翅膀那一下，好几片一起
    vapor(x, y, z, yaw, roll, R, v, life = 0.8, delay = 0) { if (V) { V.add(2, x, y, z, R, now, { life, delay, thick: 1, grow: 6, r0: 0.45, vx: sin(yaw) * v, vy: 0, vz: cos(yaw) * v, aux: yaw, w: roll }); live(delay + life); } },
    // 一根小水柱（可以晚一点才喷）、冲到屋顶的光
    geyser(x, z, R, sec = 1.6, k = 1.3, delay = 0, push = 0) { if (push) { const m = 13 + 1.4 * R; if (Math.hypot(x - ey.x, z - ey.z) < m) [x, z] = shove(ey, ef, x, z, m); } else if (Math.hypot(x - ey.x, z - ey.z) < 6 + 0.8 * R) return null;   // push＝太近就往前推，不要不画
      const T = SW.add(x, z, R, now + delay, R * 0.96 * k, 0); wetTo = max(wetTo, now + delay + T); live(delay + T); return [x, z]; },   // 回传真的画在哪里（没画＝null）：打王的时候没画出来的就不算打到人
    // 一圈水浪往外滚（R 滚多远、H 浪多高、n 叠几份：越大圈要越多水）
    surge(x, z, R, H, delay = 0, n = 1) { for (let i = 0; i < n; i++) { const T = SW.add(x, z, R * rr(0.97, 1.03), now + delay + i * 0.05, H * rr(0.92, 1.08), 3); wetTo = max(wetTo, now + delay + T); live(delay + T); } },
    // 一阵光从 (x, y, z) 往外扫：石头、水、王依序亮一下，柱子的影子跟着往外拉（v 一秒几米、g 那一圈比平常亮几倍）
    sweep(x, y, z, rad, c, life = 1.1, v = 75, g = 5, delay = 0) { if (lo) return; lamp(x, y, z, rad, ...c, life, 0.05, delay); if (wf && wf.t0 + wf.life > now + delay && wf.L.rad > rad) return; wf = { t0: now + delay, v, g, life: life + 0.05, L: lamps[lamps.length - 1] }; },
    // 以前的半圆光罩（2026-12-26）：改成一圈水浪；星塵招式再加一阵光往外扫
    dome(x, z, R, sec = 1.1, k = 1, delay = 0, wt = 0) { if (lairWet(x, z)) this.surge(x, z, R * 0.80, min(11, 1.6 + R * 0.085) * (0.6 + 0.4 * k), delay, lo || wt ? 1 : R > 90 ? 2 : 1); if (!wt) this.sweep(x, 5 + R * 0.05, z, min(46, R * 0.55), [0.9 * k, 0.6 * k, 1.7 * k], 0.50 + R * 0.004, 55 + R * 0.3, 6, delay); },
    // 冲到屋顶的光：没有实心的柱子，只有光从雾里透出来
    column(x, z, w, h, life = 1.3) { if (lo) return; Object.assign(bm, { a: [x, 0.2, z], b: [x, h, z], w: w * 2.4, t0: now, life, k: 190, hold: 0 }); live(life * 1.2); },
    // 黑洞：每一格都要叫（不叫就自己不见）；suck＝水珠、星屑从湖面飞进去；石头被吸过去几成
    brew() { gasTo = now + 0.12; gasH = 0; },   // E 一开始就叫：气先卷起来，洞打开时才不是空的
    hole(x, y, z, R, k = 1, hot = 0, dir = 0) { if (R > 0.05) { gasTo = now + 0.12; gasH = hot; } SW.fade(R > 0.05 ? 1 - min(1, max(0, (k - 0.4) / 0.6) * 2.2) : 1);   /* 四周的水雾被吸走（不然只盖在王身上，整只变白） */ const d = min(0.1, max(0, now - hl)); if (now - hl > 0.3) { hb = now; hs = 5; } if (now - hb < 1.0) tilt(x, y, z); hs += d * (4.2 + 14 * hot); hl = now; U.uHO.value.set(x, y, z, max(R, 0.01)); U.uHQ.value.set(k, hs, 0.13, hot); HO.visible = HF.visible = R > 0.05; if (!lo) wetTo = max(wetTo, now + 0.06); live(0.3); },
    suck(x, y, z, R, n) { if (lo) n = Math.ceil(n * 0.3); for (let i = 0; i < n; i++) { const a = rr(0, TAU), q = R * sqrt(random()); DS.add([x, y, z, now], [cos(a) * q, 0.3 - y + 3 * random(), sin(a) * q, rr(0.7, 1.25)], [rr(0.05, 0.16), 2, random(), 1.3]); } live(1.3); },
    pull(x, y, z, R, k) { U.uFC.value.set(x, y, z, k); U.uFE.value.x = R; },
    rain(x, z, r, n, h = 34) { if (lo) n = Math.ceil(n * 0.3); for (let i = 0; i < n; i++) { const a = rr(0, TAU), q = r * sqrt(random()), v = rr(13, 21), y = h * rr(0.5, 1); DS.add([x + cos(a) * q, y, z + sin(a) * q, now], [rr(-0.6, 0.6), -v, rr(-0.6, 0.6), y / v], [0.035 + 0.09 * random() ** 2, 3, random(), 1]); } live(2.6); },
    // 水珠慢慢往上飘；碎屑被震起来
    rise(x, y, z, n, r, sec = 2.6) { if (lo) n = Math.ceil(n * 0.3); for (let i = 0; i < n; i++) { const a = rr(0, TAU), q = r * sqrt(random()); DS.add([x + cos(a) * q, y, z + sin(a) * q, now], [0, rr(1.2, 4.6), 0, sec * rr(0.7, 1.15)], [0.025 + 0.13 * random() ** 2.5, 3, random(), 1]); } live(sec * 1.2); },
    chips(x, y, z, n, v, r0 = 0.5) { if (lo) n = Math.ceil(n * 0.3); for (let i = 0; i < n; i++) { const a = rr(0, TAU), o = v * rr(0.1, 0.55); DS.add([x + cos(a) * r0 * random(), y, z + sin(a) * r0 * random(), now], [cos(a) * o, v * rr(0.35, 1.0), sin(a) * o, 3], [0.04 + 0.17 * random() ** 2, 4, random(), 1]); } live(3); },
    storm: SB.storm, gulp: SB.gulp,   // 雷被吸进去、收紧时一口气抽光
    // 石头浮起来（散多远、最高几米）、放手
    lift(x, z, R, h, k = 1) { U.uFS.value.set(now, 1e9, x, z); U.uFQ.value.set(R, h, k, 0); U.uFC.value.w = 0; SC.visible = true; }, drop(keep = null) { if (U.uFS.value.y > 1e8) { U.uFS.value.y = now; if (keep) U.uFK.value.set(keep[0], ey.y, keep[1], keep[2]); else U.uFK.value.set(ey.x, ey.y, ey.z, 0); } return falls(); },   // keep＝展示的时候：镜头等下会走到哪边 [x, z, 多让开几弧度]，石头从两旁飞
    // 画之前：镜头在哪（从深度图算位置要用）
    // 这一招用哪三种颜色：c＝中心（米）、d＝往哪个方向渐变（x、y、z）、len＝中心到一头几米、a＝[一头, 中间, 另一头] 各把紫色转多少（弧度：-1.45 青、-0.9 蓝、0 紫、0.75 玫瑰、1.3 珊瑚、2.0 金）、out＝有几成是从中心往外渐变
    tone(c, d, len, a, out = 0) { U.uHC.value.set(c[0], c[1], c[2], U.uHC.value.w); const l = Math.hypot(...d) || 1; U.uHD.value.set(d[0] / l / len, d[1] / l / len, d[2] / l / len, 1 / len); U.uHA.value.set(a[0], a[1], a[2], out); hue.to = 1; hue.t = now; },
    get hue() { return hue; }, base(h, w) { U.uHB.value = h; U.uWH.value = w; },   // 底色转多少、加几成月白（王换样子的时候换：kingstar.js 的 tone）
    at(p, cam = null) { ey.copy(p); if (cam) { const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]); if (l > 0.2) { ef.x = -e[8] / l; ef.z = -e[10] / l; } } },   // 镜头在哪（还没画也要知道：黑洞的盘子、水柱照它挑位置）
    eye(cam) { ey.setFromMatrixPosition(cam.matrixWorld); U.uPI.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); },
    update(t) {
      const dt = min(0.1, max(0, t - ex.last)); ex.last = t; if (t > ex.end) ex.want = 0; ex.dk += (ex.want - ex.dk) * min(1, dt * 3.2); if (V) { const g = (t - bm.t0) / bm.life, k = g >= 0 && g < 1 ? min(1, g * 20) * (bm.hold ? min(1, (1 - g) * 5) : (1 - g) ** 1.6) : 0; bk = k; U.uBM.value[0].set(...bm.a, k * bm.k); U.uBM.value[1].set(...bm.b, bm.w * 0.8); if (k > 0) U.uBC.value.set(...dye([0.50, 0.22, 1.0], ...bm.a)); }
      now = t; { const to = hue.on && !(hue.to && t > hue.end) ? hue.to : 0; hue.w += (to - hue.w) * min(1, dt * 5); U.uHC.value.w = hue.w < 0.004 ? 0 : hue.w; } SW.tick(t); { const g = t < gasTo; if (g && dt > 0) { if (!gasOn) { GAS.again(); gasD = 0; } gasD += dt; if (!gasRest || gasD > 0.045) { GAS.step(gasD, gasH, 0, true); gasD = 0; } } gasOn = g; } if (HO.visible && t - hl > 0.12) { HO.visible = false; SW.fade(1); } if (SC.visible && t - U.uFS.value.y > 8.6) SC.visible = false;   /* 最慢的：飞三秒、在石台上躺五秒 */ if (!G.visible) return; if (t > until) { G.visible = FL.visible = FN.visible = false; for (const q of U.uQL.value) q.w = 0; if (GI) GI.step([]); return; }
      for (const o of hot) o.end = max(o.end, until); hot.clear(); for (const o of SETS) if (!o.keep) o.m.visible = t < o.end + 0.1; if (BU.RM) { BU.RM.visible = BU.BB.m.visible; BU.PT.visible = BU.DU.m.visible; } if (lo) return;
      const L = []; for (const q of lamps) { const g = t - q.t0; if (g < 0 || g > q.hold + q.life) continue; const k = g < q.hold ? min(1, g / max(0.02, min(0.08, q.hold))) : max(0, 1 - (g - q.hold) / q.life) ** 2; L.push([k * (q.c[0] + q.c[1] + q.c[2]), k, q]); } { let n = 0, m = 0; const p = [0, 0, 0]; for (const q of ol) if (q) { for (let j = 0; j < 3; j++) p[j] += q[j] * q[3]; n += q[3]; m = max(m, q[3]); } if (n > 0) { const k = min(1, n / 2.4); L.orb = [0, k, { x: p[0] / n, y: p[1] / n, z: p[2] / n, rad: 8 + 2.5 * m, c: [1.8, 1.0, 2.6] }]; } } L.sort((a, b) => b[0] - a[0]); for (let i = 0; i < 3; i++) { const l = L[i] || (i === 2 ? L.orb : null); if (l) { U.uQL.value[i].set(l[2].x, l[2].y, l[2].z, l[2].rad); U.uQC.value[i].set(...(l[2].pure ? l[2].c : dye(l[2].c, l[2].x, l[2].y, l[2].z))).multiplyScalar(l[1] * 0.34); } else U.uQL.value[i].w = 0; }
      if (GI) { const Z = L.map((l) => [l[2], l[1]]); if (L.orb) Z.push([L.orb[2], L.orb[1]]); if (bk > 0.02) for (const u of bm.b[1] - bm.a[1] > 100 ? [0.04, 0.12, 0.25] : [0.15, 0.5, 0.85]) Z.unshift([{ x: mixN(bm.a[0], bm.b[0], u), y: mixN(bm.a[1], bm.b[1], u), z: mixN(bm.a[2], bm.b[2], u), rad: 30, c: [2.1, 1.3, 3.4] }, bk]);   // 光束：整条都会照亮旁边
        for (const q of fly) { const g = t - q.t0; if (g >= 0 && g < q.life) { const u = q.A ? go(q.v, g) : q.v * g; Z.push([{ x: q.x + q.vx * u, y: q.y + (q.A ? q.A.up * lift(g, q.A.th, q.v) : 0), z: q.z + q.vz * u, rad: 26, c: [1.1, 0.75, 1.9] }, q.k * min(1, g * 12) * (q.A ? 0.75 : (1 - g / q.life) ** 1.2)]); } }
        if (wf) { const a = (t - wf.t0) / wf.life, W = U.uWF.value; if (a >= 1 || a < 0) { W.z = 0; if (a >= 1) wf = null; } else W.set((t - wf.t0) * wf.v, 7 + 9 * a, wf.g * (1 - a), 0); }
        for (const q of th) if (q && t >= q[3] && t - q[3] < 0.45) Z.push([{ x: q[0], y: max(1.2, q[1]), z: q[2], rad: 30, c: [1.8, 1.0, 3.2] }, (1 - (t - q[3]) / 0.45) ** 2]); const pw = (q) => q[1] * (q[0].c[0] + q[0].c[2]) + (wf && q[0] === wf.L && U.uWF.value.z > 0 ? 99 : 0); Z.sort((a, b) => pw(b) - pw(a));   // 最亮的三盏现场追踪影子，其余只算弹光
        GI.step(Z.slice(0, 12).map(([q, k]) => { dyeV.set(...(q.pure ? q.c : dye(q.c, q.x, q.y, q.z))); { const m = (dyeV.x + dyeV.y + dyeV.z) / 3; dyeV.set(m + (dyeV.x - m) * 0.55, m + (dyeV.y - m) * 0.55, m + (dyeV.z - m) * 0.55).multiplyScalar(k * 0.22); } return [q.x, q.y, q.z, q.rad * 0.62, dyeV.x, dyeV.y, dyeV.z]; })); }   // 0.62：近的亮、远的暗，才有明暗
      for (const m of FL.children) m.visible = m.userData.lamp ? !(GI && GI.on) && (L.length > 0 || Boolean(L.orb)) : U.uGR.value.some((r, i) => t - r.z < U.uGS.value[i].x);
    },
    prime(k) { return V ? V.prime(k) : true; }, free() { if (GI) GI.free(); SW.free(); GAS.free(); if (V) V.free(); if (gb) gb.dispose(); gb = null; }, mats: () => { const g = V ? V.mats() : new THREE.Group(); g.add(SW.mats(), GAS.mats()); if (GI) g.add(GI.mats()); if (V) g.add(new THREE.Mesh(GQ.geometry, GB)); return g; },
    get gassy() { return gasOn; }, set gasRest(v) { gasRest = v; },
    heavy: (v) => SW.heavy(v),   // 水的重力几倍
    // 画倒影的时候：浮起来的石头不画（那时候水面翻得很厉害，看不出来）
    thin(on) { if (on) { TN9.length = 0; for (const m of [LP.m, ST.m, DS.m, BU.RM, BU.PT, BU.DU && BU.DU.m]) if (m && m.visible) { m.visible = false; TN9.push(m); } } else for (const m of TN9) m.visible = true; SW.mirror(on); for (const q of SC.children) if (q.isMesh) q.visible = !on; if (BU.CR) BU.CR.m.visible = !on && now < BU.CR.end + 0.1; },
    off() { SB.off(); for (const q of U.uQL.value) q.w = 0; fly.length = th.length = 0; wf = null; U.uWF.value.z = 0; if (GI) GI.step([]); SW.off(); SW.fade(1); gasTo = -9; gasOn = false; gasH = 0; hot.clear(); for (const o of SETS) { o.end = -1; if (!o.keep) o.m.visible = false; } if (V) V.off(); sk.length = 0; ex.dk = ex.want = 0; ex.fl = -99; bm.t0 = -99; RY.off(); cg = 0; until = wetTo = hue.end = -1; lamps.length = ol.length = 0; G.visible = FL.visible = FN.visible = SC.visible = false; U.uFS.value.set(-99, -98, 0, 0); U.uFC.value.w = 0; HO.visible = HF.visible = false; for (const [M, j, k, v] of [[OB, 0, 3, 0], [NV, 1, 0, -999], [RB, 2, 0, -999], [SL.BL, 2, 0, -999], [DS, 0, 3, -999], [ST, 0, 3, -999], [LP, 0, 3, -999], [BU.SP, 1, 0, -999], ...(lo ? [] : [[BU.CR, 1, 0, -999], [BU.AR, 1, 0, -999], [BU.BB, 1, 0, -999], [BU.DU, 1, 0, -999]])]) { const a = M.A[j].array; for (let i = 0; i < M.n; i++) a[i * 4 + k] = v; M.A[j].needsUpdate = true; } for (let k = 0; k < NT; k++) tapeStart(k); for (const r of U.uGR.value) r.z = -99; },
    tris: RY.tris + SW.tris + BU.tris + SB.tris + OB.n * 2 + 6 + RB.n * SG * 2 + (DS.n + ST.n + LP.n) * 2 + TI.length / 3 + NK * (lo ? 80 : 320) + NG * 20,
  };
}
