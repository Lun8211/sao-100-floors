// tsr.js — 少画一点、拼得更清楚（2026-12-26；虚幻引擎叫 TSR，时间超分辨率）
//   每一格只画大约四分之一的点，而且每次都故意偏一点点（不到一个点）；十几格的点合起来，就等于把整张 4K 都画过一遍，边缘也不会有锯齿
//   怎么拼：① 先算这个点上一格在哪（镜头怎么动、王的哪一段骨头怎么动）② 去上一张拼好的图拿那个地方的颜色 ③ 跟这一格旁边九个点比一比，差太多＝东西变了，旧的不能信 ④ 新旧合起来存着，下一格再用
//   用法：T.aim(镜头, 小图宽, 高)＝先偏；T.bones(王)；画完 T.join(小图, 有深度的那张, 镜头, 大图宽, 高, 上下黑边) 回传拼好的大图（亮度是压过的，要用 TSR_PX 还原）；T.still(镜头)＝把偏的拿掉；T.cut()＝换画面了，从头拼
import * as THREE from 'three';
const { min, max, floor, hypot, abs } = Math, V = (v = null) => ({ value: v });
// 亮度压到 0～1 存着（太亮的点才不会把旁边一起拉亮），用的时候还原
export const TSR_PX = 'vec3 unT(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004); }';
// 王身上的每一段：[跟哪根骨头动, 到哪根骨头, 粗（那一头、这一头）] 或 [骨头, 从（骨头自己的座标）, 到, 粗] 或 [最后一根骨头, '尖', 粗]（照上一节的长度再伸出去）；单位是还没放大三倍的。第一个粗写成负的＝那一段有长毛（尾巴），离得比较远的毛也算它的
const SEG = (() => { const L = [[0, [0, 0, -1.3], [0, 0.1, 1.0], 1.15, 1.05], [1, 2, 0.6, 0.7], [2, [0, 0, 0], [0, -0.35, 1.5], 1.0, 0.9]]; for (let i = 0; i < 18; i += 2) L.push([5 + i, 7 + i, (0.95 - 0.030 * i) * (i < 10 ? 1 : -1), 0.89 - 0.030 * i]); L.push([23, 24, -0.40, 0.35], [24, [0, 0, 0], [0, 0, -1.7], -0.32, 0.26]); for (let s = 0; s < 2; s++) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const b = 25 + s * 12 + k * 4 + j; L.push([b, b + 1, j === 2 ? 0.55 : 0.42, j === 2 ? 0.85 : 0.40]); } for (const f of [50, 53]) L.push([2, f, 0.30, 0.22], [f, f + 1, 0.22, 0.20], [f + 1, f + 2, 0.20, 0.20], [f + 2, [0, 0, 0], [f < 52 ? 1.05 : -1.05, 0.10, -0.18], 0.20, 0.20]); return L; })(), NB = SEG.length;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = floor(i / b); } return r; }, JIT = Array.from({ length: 32 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

export function buildTSR({ renderer: r }) {
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null), S = new THREE.Scene(), C = new THREE.Camera(); tri.frustumCulled = false; S.add(tri);
  const pass = (name, fs, u) => { const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 v;\n' + fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }); m.name = name; return m; }; const BIG = (W, H) => { const t = new THREE.WebGLRenderTarget(W, H, { count: 2, depthBuffer: false, type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, generateMipmaps: false }), n = t.textures[1]; n.type = THREE.UnsignedByteType; n.format = THREE.RedFormat; t.texture.name = '拼好的大圖'; n.name = '拼了幾格'; return t; };   // 拼好的大图：颜色 4 个字节、拼了几格 1 个字节（以前一张 8 个字节，4K 光是搬来搬去就要一两毫秒）
  const v4 = () => new THREE.Vector4(), uS = V(v4()), uJ = V(new THREE.Vector2()), uJ0 = V(new THREE.Vector2()), kt = new THREE.DataTexture(new Float32Array(NB * 3 * 4), 3, NB, THREE.RGBAFormat, THREE.FloatType);
  // ───── 一、每个点上一格在哪（小图大小）：红绿＝差多少、蓝＝这个点多远、透明＝1 上一格就看得到、0.7 看得到但旁边有东西自己在动、0.4 刚刚才露出来、0 刚露出来而且是动的东西让开的 ─────
  const mM = pass('拼圖 上一格在哪', /* glsl */`#define NB ${NB}
layout(location = 0) out highp vec4 oM; layout(location = 1) out highp vec4 oT; uniform highp sampler2D tD, tP, tK, tW; uniform sampler2D tC; uniform mat4 uA, uB, uMeB[3]; uniform vec4 uS, uC, uMe[3], uKa[NB], uKb[NB]; uniform vec2 uJ, uJ0, uN;   // uMe＝玩家的人物：脚在哪、多粗；uMeB＝他从上一格怎么走过来的
vec2 seen(vec3 P) { vec4 k = uB * vec4(P, 1.0); return k.xy / max(k.w, 1e-3) * 0.5 + 0.5; }
vec3 back(int i, vec3 X) { vec4 P = vec4(X, 1.0); return vec3(dot(texelFetch(tK, ivec2(0, i), 0), P), dot(texelFetch(tK, ivec2(1, i), 0), P), dot(texelFetch(tK, ivec2(2, i), 0), P)); }
vec3 yc(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 tm(vec3 c) { c = clamp(c, 0.0, 200.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }
float far(float z) { return 2.0 * uN.x * uN.y / (uN.y + uN.x - (z * 2.0 - 1.0) * (uN.y - uN.x)); }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), e = ivec2(uS.xy) - 1, q = c; float z0 = texelFetch(tD, c, 0).r, z = z0; vec4 wn = vec4(0.0, 0.0, 1e4, 0.0), wo = texelFetch(tW, c, 0);
  for (int i = 0; i < 9; i++) { ivec2 k = clamp(c + ivec2(i % 3 - 1, i / 3 - 1), ivec2(0), e); float d = texelFetch(tD, k, 0).r; if (d < z) { z = d; q = k; } vec4 f = texelFetch(tW, k, 0); if (f.a > 0.0 && f.b < wn.b) wn = f; }   // 边缘照前面那个东西动
  vec2 u = (vec2(q) + 0.5) * uS.zw; vec4 h = uA * vec4(u * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec3 X = h.xyz / h.w, Y = X;
  if (uC.w > 0.0 && distance(X, uC.xyz) < uC.w) {   // 王：离哪一段最近，就跟着那一段动
    float b1 = 99.0, b2 = 99.0; int i1 = 0, i2 = 0;
    for (int i = 0; i < NB; i++) { vec3 ab = uKb[i].xyz - uKa[i].xyz, ap = X - uKa[i].xyz; float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0), d = distance(ap, ab * t) / mix(abs(uKa[i].w), uKb[i].w, t); if (d < b1) { b2 = b1; i2 = i1; b1 = d; i1 = i; } else if (d < b2) { b2 = d; i2 = i; } }
    float lm = uKa[i1].w < 0.0 ? 2.9 : 1.5; if (b1 < lm) { vec3 a = back(i1, X), b = back(i2, X); float w = 0.5 * smoothstep(0.30, 0.0, b2 - b1); Y = mix(X, mix(a, b, w), smoothstep(lm, lm * 0.8, b1)); }
  }
  float dy = length((seen(Y) - seen(X)) * uS.xy) > 0.05 ? 1.0 : 0.0;   // dy＝扣掉镜头的移动以后，自己还在动
  for (int j = 0; j < 3; j++) if (uMe[j].w > 0.0 && X.y > uMe[j].y + 0.03 && X.y < uMe[j].y + 2.2 && distance(X.xz, uMe[j].xz) < uMe[j].w) Y = (uMeB[j] * vec4(X, 1.0)).xyz;   // 玩家的人物：整个人一起算
  vec4 k = uB * vec4(Y, 1.0); vec2 mv = k.xy / max(k.w, 1e-3) * 0.5 + 0.5 - (u - uJ * uS.zw); if (wn.a > 0.0 && wn.b < far(z)) { mv = wn.xy; k.w = wn.a; vec4 h2 = uA * vec4(u * 2.0 - 1.0, (uN.y + uN.x - 2.0 * uN.x * uN.y / wn.b) / (uN.y - uN.x), 1.0); dy = length((mv - (seen(h2.xyz / h2.w) - (u - uJ * uS.zw))) * uS.xy) > 0.05 ? 1.0 : 0.0; }   // 前面是翅膀：照翅膀自己报告的
  vec2 at = (gl_FragCoord.xy - uJ) * uS.zw + mv; float m = 0.0, was = dy; ivec2 g = ivec2(floor(at * uS.xy + uJ0 - 0.5));   // was＝这里上一格或现在有自己在动的东西（存的时候距离写成负的）
  for (int i = 0; i < 4; i++) { float o = texelFetch(tP, clamp(g + ivec2(i & 1, i >> 1), ivec2(0), e), 0).b; m = max(m, abs(o)); was = max(was, step(o, 0.0)); }
  oM = vec4(mv, (wo.a > 0.0 ? min(wo.b, far(z0)) : far(z0)) * (dy > 0.5 ? -1.0 : 1.0), k.w > 0.0 && k.w < m * 1.05 + 0.35 ? 1.0 - 0.3 * was : 0.4 * (1.0 - was));
  vec4 t9 = texelFetch(tC, c, 0); oT = vec4(yc(tm(t9.rgb)), t9.a);   // 顺便把这个点的颜色压好、换成亮度＋颜色存一张：拼大图时一个点要看九次，先换好就不用换九次
}`, { tC: V(), tD: V(), tP: V(), tW: V(), tK: V(kt), uA: V(new THREE.Matrix4()), uB: V(new THREE.Matrix4()), uS, uJ, uJ0, uN: V(new THREE.Vector2()), uC: V(v4()), uKa: V(SEG.map(v4)), uKb: V(SEG.map(v4)), uMe: V([0, 1, 2].map(v4)), uMeB: V([0, 1, 2].map(() => new THREE.Matrix4())) });
  // 翅膀是半透明的，深度图里没有它：另外画一次，只写「上一格在哪、现在多远、上一格多远」（被挡住的不写）
  let wm = null, wt = null, ww = false, fl = null, f2 = null; const WS = new THREE.Scene(), WU = { tD: mM.uniforms.tD, uN: mM.uniforms.uN, uB: mM.uniforms.uB, uG: V(new THREE.Matrix4()), uWm0: V(new THREE.Matrix4()), uWp0: V([0, 1, 2, 3].map(v4)), uWq0: V([0, 1, 2, 3].map(v4)) }, WM = { uJ, uS };
  const wingOf = (K) => { const G = K.wingGL, G0 = G.slice(G.indexOf('vec3 wAt(')).split('wAt(').join('wAt0(').split('uWp[').join('uWp0[').split('uWq[').join('uWq0['), m = new THREE.ShaderMaterial({ uniforms: { ...WU, ...WM, uWp: K.W.uWp, uWq: K.W.uWq, uWm: K.W.uWm, tV: K.W.tV }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    vertexShader: G.split('varying vec4 vW; varying vec3 vP, vN;').join('') + `uniform vec4 uWp0[4], uWq0[4]; uniform mat4 uWm0, uG, uB; varying vec4 vA, vB, vW; varying vec3 vP;
${G0}
vec4 low(vec4 q) { float k = q.y - 0.30; if (k < 0.9) q.y = 0.30 + 0.9 * exp((k - 0.9) / 0.9); return q; }
void main() { int id = int(aW.w + 0.5); float hd = floor(aW.w * 0.5 + 0.01), sd = mod(aW.w + 0.01, 2.0) < 0.5 ? 1.0 : -1.0; vec3 p = wAt(aW.x, aW.y, aW.z, id, hd), o = wAt0(aW.x, aW.y, aW.z, id, hd); p.x *= sd; o.x *= sd; vec4 q = low(modelMatrix * uWm * vec4(position + p, 1.0)); vP = q.xyz; vW = vec4(aW.xyz, hd); vA = projectionMatrix * viewMatrix * q; vB = uB * low(uG * uWm0 * vec4(position + o, 1.0)); gl_Position = vA; }`,
    fragmentShader: `uniform highp sampler2D tD; uniform sampler2D tV; uniform vec2 uN, uJ; uniform vec4 uS; varying vec4 vA, vB, vW; varying vec3 vP;
${K.wingCut[0]}
void main() { { ${K.wingCut[1]} }
 float z = texelFetch(tD, ivec2(gl_FragCoord.xy), 0).r, d = 2.0 * uN.x * uN.y / (uN.y + uN.x - (z * 2.0 - 1.0) * (uN.y - uN.x)); if (vA.w > d + 0.02) discard; gl_FragColor = vec4(vB.xy / max(vB.w, 1e-3) * 0.5 + 0.5 - (gl_FragCoord.xy - uJ) * uS.zw, vA.w, max(vB.w, 1e-3)); }` }); m.name = '拼圖 翅膀上一格在哪'; const o = new THREE.Mesh(K.wing.geometry, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; WS.add(o); return o; };
  // ───── 二、拼成大图 ─────
  const mR = pass('拼圖 新舊合起來', /* glsl */`layout(location = 0) out highp vec4 oC; layout(location = 1) out highp vec4 oN; uniform highp sampler2D tM; uniform sampler2D tC, tH, tN; uniform vec4 uS, uT, uQ; uniform vec2 uJ;   // uS 小图、uT 大图（宽、高、1/宽、1/高）；uQ＝有没有上一张、最多记几格、多利、镜头是不是停着
uniform float uDi; vec3 yc(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 cy(vec3 c) { float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
// 比较利的取法（五次就够）
vec4 cubic(vec2 u) { vec2 s = u * uT.xy, o = floor(s - 0.5) + 0.5, f = s - o, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), wm = w1 + w2, a = (o - 1.0) * uT.zw, b = (o + w2 / wm) * uT.zw, d = (o + 2.0) * uT.zw;
  float k0 = wm.x * w0.y, k1 = w0.x * wm.y, k2 = wm.x * wm.y, k3 = w3.x * wm.y, k4 = wm.x * w3.y; vec4 m = textureLod(tH, b, 0.0); return vec4(max((textureLod(tH, vec2(b.x, a.y), 0.0).rgb * k0 + textureLod(tH, vec2(a.x, b.y), 0.0).rgb * k1 + m.rgb * k2 + textureLod(tH, vec2(d.x, b.y), 0.0).rgb * k3 + textureLod(tH, vec2(b.x, d.y), 0.0).rgb * k4) / (k0 + k1 + k2 + k3 + k4), 0.0), m.a); }
void main() {
  vec2 p = v * uS.xy + uJ; ivec2 c = ivec2(floor(p)), e = ivec2(uS.xy) - 1; vec2 f = p - vec2(c) - 0.5; vec4 M = texelFetch(tM, clamp(c, ivec2(0), e), 0); vec2 h = v + M.xy; float go = length(M.xy * uT.xy), n = 0.0; vec4 H = vec4(0.0);
  if (uQ.x > 0.5 && (M.w > 0.5 || (M.w > 0.2 && uQ.w > 0.5 && go < 0.35)) && h.x > 0.0 && h.y > 0.0 && h.x < 1.0 && h.y < 1.0) { if (go < 0.03) { H = texelFetch(tH, ivec2(gl_FragCoord.xy), 0); n = texelFetch(tN, ivec2(gl_FragCoord.xy), 0).r * 32.0; } else { H = cubic(h); n = textureLod(tN, h, 0.0).r * 32.0; } }
  vec3 a = vec3(0.0), b = a, m1 = a, m2 = a, lo = vec3(9.0), hi = vec3(-9.0); float wa = 0.0, wb = 0.0, re = 1.0;   // re：1＝石头、王；0＝水面、特效（画的时候会把透明度乘小），花样自己会动，旧的不能多信
  for (int i = 0; i < 9; i++) { ivec2 o = ivec2(i % 3 - 1, i / 3 - 1); vec4 t = texelFetch(tC, clamp(c + o, ivec2(0), e), 0); vec3 k = t.rgb; re = min(re, t.a); vec2 d = vec2(o) - f; float r2 = dot(d, d), g = exp(-1.9 * r2), s = exp(-uQ.z * r2); a += k * g; wa += g; b += k * s; wb += s; m1 += k; m2 += k * k; lo = min(lo, k); hi = max(hi, k); }
  vec3 now = a / wa; float al = 1.0, w = exp(-uQ.z * dot(f, f));
  if (n > 0.0) {
    float st = 1.0 - clamp(go * 0.22, 0.0, 1.0), hard = smoothstep(0.5, 1.0, re), same = uQ.w * (1.0 - smoothstep(0.05, 0.35, go)) * hard; m1 /= 9.0; vec3 sg = sqrt(max(m2 / 9.0 - m1 * m1, 0.0)), ra = hi - lo, y = yc(H.rgb);
    // 镜头没动、不是水：四周平均起来的亮度跟旧的差不多＝没变 → 旧的放心用（不然细毛、窗格这一格刚好没画到就会闪）
    if (same > 0.0) { vec2 z = uS.zw * 0.75; float mh = yc((textureLod(tH, h + z, 0.0).rgb + textureLod(tH, h - z, 0.0).rgb + textureLod(tH, h + vec2(z.x, -z.y), 0.0).rgb + textureLod(tH, h - vec2(z.x, -z.y), 0.0).rgb) * 0.25).x; same *= 1.0 - smoothstep(0.9, 1.9, abs(m1.x - mh) / (0.10 * m1.x + 0.55 * sg.x + 0.015)); }
    if (M.w > 0.55 && M.w < 0.85) { same = 0.0; n = min(n, 6.0); }   // 旁边有东西自己在动：旧的不能久留
    if (M.w < 0.5) n *= same;
    vec3 g = sg * mix(mix(1.05, 1.6, hard), 2.1, st) + 0.004 + same * (ra * 1.5 + 0.10), e1 = sg * 0.6 * st + same * (ra * 1.5 + 0.10), l = max(lo - e1, m1 - g), u = min(hi + e1, m1 + g), ce = 0.5 * (l + u), ex = 0.5 * (u - l) + 0.0015, q = abs(y - ce) / ex; float mx = max(q.x, max(q.y, q.z));
    if (mx > 1.0) { y = ce + (y - ce) / mx; n *= mix(1.0, 0.35, clamp((mx - 1.0) * 0.8, 0.0, 1.0)); }
    n = min(n, mix(mix(5.0, uQ.y, st), 26.0, same)); now = mix(now, b / wb, clamp(n * 0.35 - 0.3, 0.0, 1.0));   // 还没拼几格（或旧的刚被丢掉）：用糊一点的；拼多了：只信离这个点最近的那一个
    al = w / (n + w); now = mix(y, now, al); n += w; } else n = 0.30;
  now = max(cy(now), 0.0); oC = vec4(now + uintBitsToFloat(floatBitsToUint(now) & 0x7F800000u) * vec3(0.015625, 0.015625, 0.03125) * (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uJ * 977.0, vec2(0.06711056, 0.00583715)))) * uDi), 1.0); oN = vec4(n / 32.0, 0.0, 0.0, 1.0);   // 这种图只记得住 6 位，写进去会往下舍：先加零到一格的乱数（一格多大看它的指数），平均起来刚好不变，不会越存越暗
}`, { tM: V(), tC: V(), tH: V(), tN: V(), uDi: V(1), uS, uT: V(v4()), uQ: V(new THREE.Vector4(0, 12, 7.0, 0)), uJ });
  mM.glslVersion = mR.glslVersion = THREE.GLSL3; const HF = { type: THREE.HalfFloatType, depthBuffer: false }, NF = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, run = (m, to) => { tri.material = m; r.setRenderTarget(to); r.render(S, C); };
  let A = null, B = null, m0 = null, m1 = null, fresh = true, i = 0, on = false, pj = [0, 0], first = true; const P0 = new THREE.Matrix4(), I0 = new THREE.Matrix4(), VP = new THREE.Matrix4(), PV = new THREE.Matrix4(), pm = new THREE.Matrix4(), prev = SEG.map(() => new THREE.Matrix4()), D = new THREE.Matrix4(), a3 = new THREE.Vector3(); const me0 = [0, 1, 2].map(() => ({ m: new THREE.Matrix4(), o: null })), one0 = []; let pf = 0, had = false;
  // 换镜头了吗：一格之内跑超过三米、转超过十几度、或视角一下子变很多
  const jumped = (cam) => { const a = cam.matrixWorld.elements, b = pm.elements, d = hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]), k = a[8] * b[8] + a[9] * b[9] + a[10] * b[10], f = cam.projectionMatrix.elements[5] / (pf || 1); return d > 3 || k < 0.965 || f > 1.25 || f < 0.8; };
  // 挂在下面的（新王的外壳、花瓣、彩窗碎片）也要一起接。一定要在第一次编、第一次画以前接好：three.js 只记第一次看到的那份名单，之后才加的不会送给显卡（全部变成 0）
  //   那样每一格都会报告「我上一格在半个画面以外」，整只王被拖成斜斜的糊影（2026-12-27 层主截图）。真的有晚到的，就把名单清掉让它重认
  const link = (f) => f.traverse((o) => { const u = o.material && o.material.uniforms; if (!u || u.uB === WU.uB) return; Object.assign(u, { tD: WU.tD, uN: WU.uN, uB: WU.uB, uJ, uS }); const p = r.properties.get(o.material); if (p.uniformsList) p.uniformsList = null; });
  const flowOf = (K) => { if (!K) return; if (K.flow && K.flow !== fl) WS.add(fl = K.flow); if (K.spin && K.spin !== f2) WS.add(f2 = K.spin); for (const f of [fl, f2]) if (f) link(f); };   // K.flow＝打碎的石块（rubble.js）自己报告往哪动
  return {
    get on() { return on; }, get jit() { return uJ.value; }, get mv() { return fresh ? null : m1; }, get PV() { return mM.uniforms.uB.value; },   // mv＝拼完以后：每个点上一格在哪（blur.js 拖影用）；PV＝那时候用的「世界 → 上一格的画面」
    // 画之前：把镜头偏一点点（w、h＝小图多大）
    aim(cam, w, h) { if (on) this.still(cam); if (first || jumped(cam)) fresh = true; P0.copy(cam.projectionMatrix); I0.copy(cam.projectionMatrixInverse); pj = [uJ.value.x, uJ.value.y]; const [x, y] = JIT[i = (i + 1) % JIT.length], e = cam.projectionMatrix.elements; uJ0.value.set(...pj); uJ.value.set(x, y); e[8] -= 2 * x / w; e[9] -= 2 * y / h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); on = true; },
    still(cam) { if (!on) return; cam.projectionMatrix.copy(P0); cam.projectionMatrixInverse.copy(I0); on = false; },
    plain(cam) { cam.projectionMatrix.copy(P0); },   // 暂时看没偏的（算特效在画面哪里用）
    cut() { fresh = true; },
    // 玩家的人物（第三人称才有；没有就给 null）：告诉它这个人从上一格怎么走过来的，衣服才不会糊
    //   三个人一起上场的时候给一排（最多三个）
    me(o, R = 0.7) { const u = mM.uniforms, L = !o ? one0 : Array.isArray(o) ? o : [o]; for (let j = 0; j < 3; j++) { const q = L[j], w = u.uMe.value[j], p = me0[j]; if (!q) { w.w = 0; p.o = null; continue; } q.updateWorldMatrix(true, false); const M = q.matrixWorld, e = M.elements; u.uMeB.value[j].copy(M).invert().premultiply(w.w > 0 && p.o === q ? p.m : M); w.set(e[12], e[13], e[14], R); p.m.copy(M); p.o = q; } },
    // 王这一格每一段骨头在哪、从上一格怎么过来的（K＝kingbody.js 的王；null＝没有王）
    bones(K) {
      flowOf(K); if (K && K.skin) { mM.uniforms.uC.value.w = 0; had = ww = false; return; }
      const u = mM.uniforms; ww = !!(K && K.root.visible && K.wing && K.wing.visible && K.wingGL); if (!K || !K.root.visible) { u.uC.value.w = 0; had = false; return; }
      if (ww) { if (!wm) wm = wingOf(K); const g = K.wing.matrixWorld, L = wm.__l ||= { g: new THREE.Matrix4(), m: new THREE.Matrix4(), p: [0, 1, 2, 3].map(v4), q: [0, 1, 2, 3].map(v4) }, c = had ? L : { g, m: K.W.uWm.value, p: K.W.uWp.value, q: K.W.uWq.value }; wm.matrixWorld.copy(g); WU.uG.value.copy(c.g); WU.uWm0.value.copy(c.m); c.p.forEach((x, n) => WU.uWp0.value[n].copy(x)); c.q.forEach((x, n) => WU.uWq0.value[n].copy(x)); L.g.copy(g); L.m.copy(K.W.uWm.value); K.W.uWp.value.forEach((x, n) => L.p[n].copy(x)); K.W.uWq.value.forEach((x, n) => L.q[n].copy(x)); } const B = K.B, d = kt.image.data, s = hypot(B[0].matrixWorld.elements[0], B[0].matrixWorld.elements[1], B[0].matrixWorld.elements[2]);
      SEG.forEach((g, n) => { const M = B[g[0]].matrixWorld, l = g.length === 5, tip = g[1] === '尖', a = u.uKa.value[n], b = u.uKb.value[n]; if (l) { a3.set(...g[1]).applyMatrix4(M); a.set(a3.x, a3.y, a3.z, g[3] * s); a3.set(...g[2]).applyMatrix4(M); b.set(a3.x, a3.y, a3.z, g[4] * s); } else { const e = M.elements; a.set(e[12], e[13], e[14], g[2] * s); if (tip) a3.copy(B[g[0]].position).applyMatrix4(M); else a3.setFromMatrixPosition(B[g[1]].matrixWorld); b.set(a3.x, a3.y, a3.z, g[3] * s); }
        if (had) D.copy(M).invert().premultiply(prev[n]); else D.identity(); const m = D.elements; for (let k = 0; k < 3; k++) d.set([m[k], m[k + 4], m[k + 8], m[k + 12]], (n * 3 + k) * 4); prev[n].copy(M); });
      kt.needsUpdate = true; had = true; const c = u.uKa.value[0]; u.uC.value.set(c.x, c.y, c.z, 11 * s);
    },
    // low＝这一格画好的小图、src＝有 depthTexture 的那张、W×H＝要拼成多大、bars＝上下黑边各几成（不拼）
    join(low, src, cam, W, H, bars = 0) {
      const w = low.width, h = low.height, r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; if (!A) { A = BIG(W, H); B = BIG(W, H); m0 = new THREE.WebGLRenderTarget(w, h, { ...HF, ...NF, count: 2 }); m1 = new THREE.WebGLRenderTarget(w, h, { ...HF, ...NF, count: 2 }); fresh = true; }
      if (A.width !== W || A.height !== H) { A.setSize(W, H); B.setSize(W, H); fresh = true; } const re = m0.width !== w || m0.height !== h; if (re) { m0.setSize(w, h); m1.setSize(w, h); }
      const u = mM.uniforms, q = mR.uniforms; uS.value.set(w, h, 1 / w, 1 / h); q.uT.value.set(W, H, 1 / W, 1 / H); u.tD.value = src.depthTexture; u.tP.value = m1.texture; u.uN.value.set(cam.near, cam.far); u.uA.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uB.value.copy(fresh ? VP.multiplyMatrices(P0, cam.matrixWorldInverse) : PV); if (fresh || re) { r.setRenderTarget(m1); const c = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.setClearColor(new THREE.Color(1e4, 1e4, 1e4), 1); r.clear(); r.setClearColor(c, al); u.uJ0.value.copy(uJ.value); }   // 1e4＝上一格什么都没挡着（写 1 的话，缩小那一格会以为全部刚露出来、整张变锯齿）

      for (const z of [m0, B]) { const e = z === m0 ? 3 : 0, y = max(0, floor(z.height * bars) - e); z.scissorTest = bars > 0; z.scissor.set(0, y, z.width, Math.min(z.height - y, Math.ceil(z.height * (1 - 2 * bars)) + 2 * e)); }   // 小图多算三行：拼黑边旁边那几行的时候会看到外面一点点（没算的话会读到 1e4，边边冒黄光）
      if (!wt) wt = new THREE.WebGLRenderTarget(w, h, { ...HF, ...NF }); if (wt.width !== w || wt.height !== h) wt.setSize(w, h); { const c = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(wt); r.clear(); r.setClearColor(c, al); if (wm) wm.visible = ww; if ((ww && wm) || (fl && fl.visible) || (f2 && f2.visible)) r.render(WS, cam); } u.tW.value = wt.texture;
      u.tC.value = low.texture; run(mM, m0); q.tM.value = m0.textures[0]; q.tC.value = m0.textures[1]; q.tH.value = A.textures[0]; q.tN.value = A.textures[1]; q.uQ.value.x = fresh ? 0 : 1; { const a = cam.matrixWorld.elements, b = pm.elements; let k = 0; for (let i = 0; i < 12; i++) k = max(k, abs(a[i] - b[i])); const d = hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]); q.uQ.value.w = !fresh && k < 4e-5 && d < 2e-3 && abs(P0.elements[5] / (pf || 1) - 1) < 1e-4 ? 1 : 0; } run(mR, B); [A, B] = [B, A]; [m0, m1] = [m1, m0];
      PV.multiplyMatrices(P0, cam.matrixWorldInverse); pm.copy(cam.matrixWorld); pf = P0.elements[5]; fresh = first = false; r.setRenderTarget(r0); r.autoClear = ac; return A;
    },
    mats: () => { const g = new THREE.Group(); for (const m of [mM, mR]) g.add(new THREE.Mesh(tri.geometry, m)); if (wm) g.add(new THREE.Mesh(wm.geometry, wm.material)); for (const o of [fl, f2]) if (o) { const q = new THREE.Mesh(o.geometry, o.material); if (o.isBatchedMesh) Object.assign(q, { isBatchedMesh: true, _multiDrawInstances: null, _colorsTexture: null, _matricesTexture: null, _indirectTexture: null, _multiDrawStarts: new Int32Array([0]), _multiDrawCounts: new Int32Array([3]), _multiDrawCount: 1 }); g.add(q); for (const c of o.children) if (c.isMesh) g.add(new THREE.Mesh(c.geometry, c.material)); /* 挂在下面的：新王的外壳、花瓣 */ } return g; }, /* 碎块是一次画很多段（hallbreak.js 的 rig）：先编的替身也要是同一种，不然第一次打碎东西才又编一支 */ warm(K) { if (!wm && K && K.wingGL) wm = wingOf(K); flowOf(K); }, set: mR.uniforms.uQ.value,
    free() { for (const x of [A, B, m0, m1, wt]) if (x) x.dispose(); A = B = m0 = m1 = wt = null; fresh = first = true; had = false; mM.uniforms.uMe.value.w = 0; },
  };
}
