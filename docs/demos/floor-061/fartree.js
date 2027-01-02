// 第 61 层：远处的树＝「真树拍的照片板」（2026-12-24）
// 以前：50 米外是几张大叶片、150 米外是多面球和三角锥，小岛上像摆了一堆积木。
// 现在：网页打开时，把近看用的那棵精细树（flora.js 的 growTree）从好几个角度拍下来，存成两张大图：
//   A＝颜色（开根号存）+ 形状；B＝R G 这一点朝哪边、B 透光多少、A 凹处多暗
//   图里没有太阳光，所以白天、黄昏、夜里的光都是当场算的，不会「光烤死在照片里」。
// 全岛四千多棵树（连街树）合成一个网格、一次画完：每棵一张板（2 个三角面），永远朝着镜头；
//   镜头越高，就换成越往下看的那张照片，两张之间慢慢混过去。画影子的时候，板子改成朝着太阳。
import * as THREE from 'three';
import { floraLight, floraUniforms, FTREE, UVR, AW as FAW, AH as FAH } from './flora.js';
import { fadeGLSL } from './props.js';

const { cos, sin, min, max, abs, PI, hypot, atan2 } = Math;
export const TREE_FADE = 1.3;            // 换级淡几秒
const TP = 256, AW = 4096;               // 一格多大、合图多宽（手机减半）
const PITCH = [0, 25, 55, 90];           // 拍的俯角：平视、斜上 25 度、55 度、正上方
const AZ = 3;                            // 绕着树拍几个方向（每隔 60 度一个；照片左右翻过来＝从正后面看，所以等于 6 个方向）
const TILT = PI / 3;
// 照片板的颜色乘多少，换过去才跟近看的真树一样（量的：同一个位置各拍一张，2026-12-25）
const TONE = {day: {linden: [0.78, 0.8, 0.88], holm: [0.85, 0.87, 0.95], lilac: [0.92, 0.93, 0.95], snow: [0.98, 0.98, 0.96], oldR: [0.9, 0.91, 0.99], oldRd: [0.9, 0.91, 0.99], oldRh: [0.73, 0.76, 0.8], oldC: [0.67, 0.69, 0.76], pine: [0.67, 0.69, 0.76], cypress: [0.67, 0.69, 0.76]}, dusk: {linden: [0.71, 0.73, 0.81], holm: [0.74, 0.74, 0.83], lilac: [0.83, 0.85, 0.94], snow: [0.85, 0.82, 0.91], oldR: [0.74, 0.76, 0.83], oldRd: [0.78, 0.78, 0.87], oldRh: [0.72, 0.73, 0.81], oldC: [0.71, 0.7, 0.79], pine: [0.71, 0.7, 0.79], cypress: [0.71, 0.7, 0.79]}, night: {linden: [1.17, 1.17, 1.23], holm: [1.35, 1.33, 1.35], lilac: [1.18, 1.18, 1.19], snow: [1.04, 1.04, 1.03], oldR: [1.14, 1.12, 1.2], oldRd: [1.0, 0.99, 1.05], oldRh: [1.16, 1.12, 1.23], oldC: [0.81, 0.79, 0.84], pine: [0.81, 0.79, 0.84], cypress: [0.81, 0.79, 0.84]}};

// ================= 拍照 =================
const SHOT_VS = `
attribute vec3 aC; attribute vec3 aK; uniform vec3 uR, uU, uF; uniform vec4 uBox; uniform float uZ;
varying vec3 vP, vN, vC, vK; varying float vY;
void main() {
  vP = vec3(dot(position, uR), dot(position, uU), dot(position, uF)); vN = vec3(dot(normal, uR), dot(normal, uU), dot(normal, uF)); vC = aC; vK = aK; vY = position.y;
  gl_Position = vec4((vP.x - uBox.x) / uBox.y, (vP.y - uBox.z) / uBox.w, -vP.z / uZ, 1.0);
}`;
const SHOT_FS = (bk) => `
varying vec3 vP, vN, vC, vK; varying float vY; uniform sampler2D tFA, tFB; uniform float uMode, uLow, uZ; uniform vec2 uAt, uIn;
void main() {
  if (vY < uLow) discard;                                    // 地底下那截树干不拍
  vec3 N = normalize(vN + vec3(0.0, 0.0, 1e-5)), col; vec4 m; float tr = 0.0;
  if (vK.z < 0.5) {                                          // 叶片卡
    vec2 u = vK.xy, dx = dFdx(u) * uAt, dy = dFdy(u) * uAt; float ml = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-8));
    vec4 a = texture2D(tFA, u); m = texture2D(tFB, u); vec3 e0 = dFdx(vP), e1 = dFdy(vP), G = normalize(cross(e0, e1)); if (G.z < 0.0) G = -G;
    float al = min(1.0, a.a * (1.0 + ml * 0.3)) * smoothstep(0.1, 0.42, G.z); if (al < 0.4) discard;
    vec2 s0 = dFdx(u), s1 = dFdy(u); float dt = s0.x * s1.y - s1.x * s0.y, sg = dt < 0.0 ? -1.0 : 1.0; vec3 T = (e0 * s1.y - e1 * s0.y) * sg, Bt = (e1 * s0.x - e0 * s1.x) * sg; vec2 nb = m.xy * 2.0 - 1.0;
    vec3 L = normalize(normalize(T + 1e-9) * nb.x + normalize(Bt + 1e-9) * nb.y + G * max(0.3, sqrt(max(0.0, 1.0 - dot(nb, nb)))));
    N = normalize(mix(N, L, 0.45)); col = vC * a.rgb * a.rgb; tr = m.b;
  } else {                                                   // 树干、树枝：树皮那一格（自己绕圈）
    vec2 b = vec2(vK.y / 0.62, vK.x / 1.05), q = vec2(${bk[0]}, ${bk[1]}) + fract(b) * vec2(${bk[2]}, ${bk[3]}); vec4 a = textureLod(tFA, q, 2.0); m = textureLod(tFB, q, 2.0); col = vC * a.rgb * a.rgb * vec3(1.5, 1.36, 1.22) * (0.5 + 0.5 * m.a); float ins = smoothstep(uIn.x, uIn.y, vY); col *= 1.0 - 0.5 * ins; m.a = 1.0 - 0.6 * ins;   // 树冠里面的枝干晒不到太阳
  }
  if (uMode < 0.5) gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), 1.0);
  else if (uMode < 1.5) { if (N.z < 0.02) N = normalize(vec3(N.xy, 0.02)); gl_FragColor = vec4(N * 0.5 + 0.5, clamp(vP.z / uZ * 0.5 + 0.5, 0.0, 1.0)); }
  else if (uMode < 2.5) gl_FragColor = vec4(tr, m.a, 0.0, 1.0);
  else gl_FragColor = vec4(vec3(vK.z < 0.5 ? 0.0157 : 0.2), 1.0);   // 数这一点前后叠了几层叶子
}`;
const MIX_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// 底片（三倍大）缩成一格：凹处的暗、透光一起算；空白的地方填旁边叶子的颜色（缩小时边缘才不会发黑）
const MIX_FS = `
varying vec2 vUv; uniform sampler2D tC, tN, tL, tT; uniform vec2 uUse, uPx, uPad; uniform float uOut, uStep;
void main() {
  vec2 p = ((vUv - 0.5) * uPad + 0.5) * uUse; vec4 s = vec4(0.0); vec3 n = vec3(0.0); vec2 lt = vec2(0.0); float hz = 0.0, ly = 0.0;
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) { vec2 q = p + (vec2(float(i), float(j)) - 1.0) * uPx * uStep; vec4 c = texture2D(tC, q), m = texture2D(tN, q); s += vec4(c.rgb * c.rgb * c.a, c.a); n += (m.xyz * 2.0 - 1.0) * c.a; hz += m.a * c.a; lt += texture2D(tL, q).rg * c.a; ly += texture2D(tT, q).r * c.a; }
  float a = s.a / 9.0, ao = 1.0, tr = 0.5; vec3 col = vec3(0.08, 0.12, 0.04);
  if (s.a > 0.0) {
    col = s.rgb / s.a; hz /= s.a; lt /= s.a; n = normalize(n + vec3(0.0, 0.0, 1e-4)); tr = lt.x * pow(0.8, max(0.0, ly / s.a / 0.0157 - 1.5));
    float oc = 0.0, ow = 0.0;                                // 旁边有没有更靠前的叶团：有就是凹进去的地方，暗
    for (int k = 0; k < 48; k++) { float f = (float(k) + 0.5) / 48.0, r = 0.13 * f, an = float(k) * 2.39996; vec2 q = p + vec2(cos(an), sin(an) + 0.25) * r * uUse; if (q.x < 0.0 || q.y < 0.0 || q.x > uUse.x || q.y > uUse.y) continue; float w = 1.0 - 0.6 * f, d = texture2D(tN, q).a * texture2D(tC, q).a - hz; oc += w * clamp((d - 0.02 - 0.1 * f) * 9.0, 0.0, 1.0); ow += w; }
    ao = mix(1.0, lt.y, 0.6) * (1.0 - 0.8 * oc / max(ow, 1e-3));
  } else {
    vec4 d = vec4(0.0); float w = 1.0;
    for (int r = 1; r < 10; r++) { float R = exp2(float(r)) * 1.4; for (int k = 0; k < 8; k++) { float an = float(k) * 0.7854 + float(r) * 0.4; vec2 q = clamp(p + vec2(cos(an), sin(an)) * R * uPx, vec2(0.0), uUse); vec4 c = texture2D(tC, q); d += vec4(c.rgb * c.rgb, 1.0) * c.a * w; } w *= 0.05; }
    if (d.a > 0.0) col = d.rgb / d.a; n = vec3(0.0, 0.0, 1.0);
  }
  gl_FragColor = uOut < 0.5 ? vec4(sqrt(col), a) : vec4(n.xy * 0.5 + 0.5, tr, ao);
}`;
// 每种样子（look）× 每个方向 × 每个俯角一格：平视、25 度拍 3 个方向，55 度、正上方拍 1 个
const viewsOf = () => { const V = []; for (let a = 0; a < AZ; a++) for (const p of [0, 1]) V.push([a, p]); V.push([0, 2], [0, 3]); return V; };
// looks＝[{ kind, tp }]，tp＝dress.js 的样板（近看那一级）。回 { A, B, info, n, W, H, ms }；info＝给顶点着色器查的小表（每格在合图哪里、照片有多宽多高、树冠在哪）
export const earlyTree = () => { const ub = UVR.bark, gx = 32 / FAW, gy = 32 / FAH, BK = [ub[0] + gx, ub[1] + gy, ub[2] - ub[0] - 2 * gx, ub[3] - ub[1] - 2 * gy], fs = SHOT_FS(BK.map((v) => v.toFixed(6))); return [[SHOT_VS, fs, { side: THREE.DoubleSide }], [SHOT_VS, fs, { side: THREE.DoubleSide, blending: THREE.CustomBlending }], [MIX_VS, MIX_FS]]; };   // 提早编译的清单
export function bakeTreeCards(renderer, flora, looks, { half = false } = {}) {
  const S = half ? 0.5 : 1, V = viewsOf(), nv = looks.length * AZ, info = new Float32Array(nv * 10 * 4), put = (x, y, a) => info.set(a, (y * nv + x) * 4), slots = [];
  let cx = 0, cy = 0, rh = TP; for (const pass of [0, 1, 2]) { if (pass === 2 && looks.some((L) => L.kind === 'pine')) { cx = 0; cy += TP; rh = 3 * TP; } for (const L of looks) { L.thin = L.kind === 'oldC' || L.kind === 'cypress'; if ((L.kind === 'pine' ? 2 : +L.thin) !== pass) continue; const w = pass === 2 ? 1.25 * TP : pass ? TP / 2 : TP; for (const v of V) { if (cx + w > AW) { cx = 0; cy += rh; } slots.push([L, v, cx, cy, w, rh]); cx += w; } } }   // 巨松三十米高：照片用三倍高的格子，不然 54 米外一换就糊
  const AH = cy + rh, t0 = performance.now(), geos = new Map();
  // 照片框：照这个方向看过去，叶子和树干占多宽多高（叶片卡的四个角是透明的，往里收一点）
  for (const L of looks) {
    const tp = L.tp, Q = [], C = tp.cards; for (let c = 0; c < C.length; c += 2) { const b = C[c], n = C[c + 1], m = [0, 1, 2].map((k) => (tp.sp[b * 3 + k] + tp.sp[b * 3 + 3 + k] + tp.sp[b * 3 + 6 + k] + tp.sp[b * 3 + 9 + k]) / 4); for (let i = b; i < b + n; i++) Q.push(m[0] + (tp.sp[i * 3] - m[0]) * 0.86, m[1] + (tp.sp[i * 3 + 1] - m[1]) * 0.86, m[2] + (tp.sp[i * 3 + 2] - m[2]) * 0.86); }
    let top = 0; for (let i = 1; i < Q.length; i += 3) top = max(top, Q[i]); L.low = -0.035 * top; for (let i = 0; i < tp.hp.length; i += 3) if (tp.hp[i + 1] > L.low) Q.push(tp.hp[i], tp.hp[i + 1], tp.hp[i + 2]); L.Q = Q; L.top = top;
  }
  const li = new Map(looks.map((L, i) => [L, i])), frame = (L, a, p) => {
    const al = a * TILT, th = (PITCH[p] * PI) / 180, F = [cos(al) * cos(th), sin(th), sin(al) * cos(th)], R = [sin(al), 0, -cos(al)], U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]];
    let x0 = 1e9, x1 = -1e9, y0 = p < 3 ? L.low * cos(th) : 1e9, y1 = -1e9; const Q = L.Q; for (let i = 0; i < Q.length; i += 3) { const x = Q[i] * R[0] + Q[i + 2] * R[2], y = Q[i] * U[0] + Q[i + 1] * U[1] + Q[i + 2] * U[2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { F, R, U, box: [(x0 + x1) / 2, (x1 - x0) / 2, y0, y1] };
  };
  for (const [L, [a, p], x, y, w, h] of slots) { const f = frame(L, a, p), i = li.get(L) * AZ; for (let k = p < 2 ? a : 0; k < (p < 2 ? a + 1 : AZ); k++) { put(i + k, p, [x / AW, 1 - (y + h) / AH, w / AW, h / AH]); put(i + k, 4 + p, f.box); const Sp = FTREE[L.kind]; put(i + k, 8, [Sp.cy, Sp.ry * 1.12, Sp.rx * 1.12, L.top]); put(i + k, 9, [1, 1, 1, 1]); } }
  const T = new THREE.DataTexture(info, nv, 10, THREE.RGBAFormat, THREE.FloatType); T.needsUpdate = true;
  const out = { info: T, n: nv, W: AW * S, H: AH * S, PW: AW, PH: AH, looks: looks.map((L) => L.kind), ms: 0, tris: 0 };
  if (!renderer || !renderer.isWebGLRenderer || renderer.stub || !flora.rtA) { out.A = new THREE.Texture(); out.B = new THREE.Texture(); return out; }   // node 里跑的检查没有显卡
  const SS = 3, big = TP * S * 6, rt = (w, h, o = {}) => { const r = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false, ...o }); r.texture.colorSpace = THREE.NoColorSpace; return r; };
  const A = rt(AW * S, AH * S, { magFilter: THREE.LinearFilter }), B = rt((AW * S) / 2, (AH * S) / 2, { magFilter: THREE.LinearFilter }), nC = rt(big, big, { depthBuffer: true }), nN = rt(big, big, { depthBuffer: true }), nL = rt(big, big, { depthBuffer: true }), nT = rt(big, big); for (const r of [A, B]) r.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const ub = UVR.bark, gx = 32 / FAW, gy = 32 / FAH, BK = [ub[0] + gx, ub[1] + gy, ub[2] - ub[0] - 2 * gx, ub[3] - ub[1] - 2 * gy], U = { tFA: { value: flora.A }, tFB: { value: flora.B }, uMode: { value: 0 }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector4() }, uZ: { value: 1 }, uLow: { value: 0 }, uIn: { value: new THREE.Vector2() }, uAt: { value: new THREE.Vector2(flora.W, flora.H) } };
  const shot = (o) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: SHOT_VS, fragmentShader: SHOT_FS(BK.map((v) => v.toFixed(6))), side: THREE.DoubleSide, ...o }), sm = shot({}), am = shot({ depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const M = { tC: { value: nC.texture }, tN: { value: nN.texture }, tL: { value: nL.texture }, tT: { value: nT.texture }, uUse: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2(1 / big, 1 / big) }, uPad: { value: new THREE.Vector2(1, 1) }, uOut: { value: 0 }, uStep: { value: 1 } }, mm = new THREE.ShaderMaterial({ uniforms: M, vertexShader: MIX_VS, fragmentShader: MIX_FS, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mm), qs = new THREE.Scene(), ls = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const old = { t: renderer.getRenderTarget(), ac: renderer.autoClear, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), sh: renderer.shadowMap.autoUpdate, su: renderer.shadowMap.needsUpdate };
  renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
  const draw = (r, x, y, w, h, sc) => { r.viewport.set(x, y, w, h); r.scissor.set(x, y, w, h); r.scissorTest = true; renderer.setRenderTarget(r); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false); renderer.render(sc, cam); };
  let mesh = null, was = null; const done = slots.length; let n = 0;
  for (const [L, [a, p], x, y, w, h] of slots) {
    if (was !== L) {
      if (mesh) { ls.remove(mesh); mesh.geometry.dispose(); }
      const tp = L.tp, ns = tp.sp.length / 3, nh = tp.hp.length / 3, g = new THREE.BufferGeometry(), P = new Float32Array((ns + nh) * 3), N = new Float32Array((ns + nh) * 3), C = new Float32Array((ns + nh) * 3), K = new Float32Array((ns + nh) * 3), I = new Uint32Array(tp.si.length + tp.hi.length);
      P.set(tp.sp); P.set(tp.hp, ns * 3); N.set(tp.sn); N.set(tp.hn, ns * 3); C.set(tp.sc); C.set(tp.hc, ns * 3); for (let i = 0; i < ns; i++) { K[i * 3] = tp.su[i * 2]; K[i * 3 + 1] = tp.su[i * 2 + 1]; } for (let i = 0; i < nh; i++) { K[(ns + i) * 3] = tp.ht[i * 3]; K[(ns + i) * 3 + 1] = tp.ht[i * 3 + 1]; K[(ns + i) * 3 + 2] = 1; }
      I.set(tp.si); for (let i = 0; i < tp.hi.length; i++) I[tp.si.length + i] = tp.hi[i] + ns;
      for (const [k, v] of [['position', P], ['normal', N], ['aC', C], ['aK', K]]) g.setAttribute(k, new THREE.BufferAttribute(v, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); mesh = new THREE.Mesh(g, sm); mesh.frustumCulled = false; ls.add(mesh); was = L; out.tris += I.length / 3;
    }
    const f = frame(L, a, p), b = f.box, ss = h > TP ? 2 : SS, pw = w * S * ss, ph = h * S * ss; U.uR.value.set(...f.R); U.uU.value.set(...f.U); U.uF.value.set(...f.F); U.uBox.value.set(b[0], b[1], (b[2] + b[3]) / 2, (b[3] - b[2]) / 2); U.uZ.value = L.top * 1.3; U.uLow.value = L.low; { const Sp = FTREE[L.kind]; U.uIn.value.set(Sp.cy - Sp.ry * 1.02, Sp.cy - Sp.ry * 0.7); }
    mesh.material = sm; U.uMode.value = 0; draw(nC, 0, 0, pw, ph, ls); U.uMode.value = 1; draw(nN, 0, 0, pw, ph, ls); U.uMode.value = 2; draw(nL, 0, 0, pw, ph, ls); mesh.material = am; U.uMode.value = 3; draw(nT, 0, 0, pw, ph, ls);
    M.uUse.value.set(pw / big, ph / big); n++; for (const [r, o, q] of [[A, 0, 1], [B, 1, 2]]) { M.uOut.value = o; M.uStep.value = q; r.texture.generateMipmaps = n === done; draw(r, (x * S) / q, (((AH - y - h) * S) / q), (w * S) / q, (h * S) / q, qs); }
  }
  renderer.setRenderTarget(old.t); renderer.autoClear = old.ac; renderer.setClearColor(old.cc, old.ca); renderer.shadowMap.autoUpdate = old.sh; renderer.shadowMap.needsUpdate = old.su;
  if (mesh) mesh.geometry.dispose(); for (const r of [nC, nN, nL, nT]) r.dispose(); for (const m of [sm, am, mm]) m.dispose(); quad.geometry.dispose();
  out.A = A.texture; out.B = B.texture; out.ms = performance.now() - t0; return out;
}

// ================= 照片板的材质 =================
// 顶点：照镜头（画影子时照太阳）的方向把一张板撑开，正好通过树冠中间；照俯角挑两张照片、算各占几成
const CARD_PARS = `
attribute vec4 aT; attribute vec4 aL; attribute float aFd; attribute vec3 aWd;
uniform sampler2D tFL; uniform float uFV, uFM, uFdT;
varying vec2 vFq; varying vec4 vFa, vFb; varying float vFx;
vec3 ftP, ftD; vec4 ftK, ftE; float ftH;
#define FTI(y) texelFetch(tFL, ivec2(int(aL.x + 0.5), (y)), 0)
void ftPlace() {
  ftK = FTI(8); float s = aT.w; vec3 O = aT.xyz, C = O + vec3(0.0, ftK.x * s, 0.0), cam = -(viewMatrix[3].xyz * mat3(viewMatrix)); bool orth = abs(projectionMatrix[2][3]) < 0.5;
  ftD = orth ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cam - C);
  ftH = length(ftD.xz); vec3 r = ftH > 1e-3 ? vec3(ftD.z, 0.0, -ftD.x) / ftH : vec3(1.0, 0.0, 0.0), u = cross(ftD, r);
  float a = clamp(degrees(atan(ftD.y, ftH)), 0.0, 90.0), t; int i;
  if (a < ${PITCH[1]}.0) { i = 0; t = a / ${PITCH[1]}.0; } else if (a < ${PITCH[2]}.0) { i = 1; t = (a - ${PITCH[1]}.0) / ${PITCH[2] - PITCH[1]}.0; } else { i = 2; t = (a - ${PITCH[2]}.0) / ${90 - PITCH[2]}.0; }
  ftE = mix(FTI(4 + i), FTI(5 + i), t); vFa = FTI(i); vFb = FTI(i + 1); vFx = smoothstep(0.25, 0.75, t); vFq = position.xy * 0.5 + 0.5;
  float wd = mix(1.0, aWd.z, dot(aWd.xy, aWd.xy) > 0.5 ? abs(dot(r.xz, aWd.xy)) : 1.0);   // 墙在画面左右边才压窄
  ftP = O + r * ((ftE.x + position.x * ftE.y) * aL.y * aL.z * wd * s) + u * (mix(ftE.z, ftE.w, vFq.y) * s);
  float pull = ftK.x * max(0.0, ftD.y) * s; if (orth) ftP += ftD * pull; else ftP += (cam - ftP) * min(0.5, pull / max(1.0, distance(cam, O)));   // 往镜头这边拉到树冠中间：画面上的位置不变
  if (aL.w > 0.5 && abs(aL.w - uFV) > 0.5) ftP = O;          // 迷宫区没在用的那一套：挤成一点＝画不出来
}`;
const CARD_FRAG = (c) => `
uniform sampler2D tFB2; varying vec2 vFq; varying vec4 vFa, vFb; varying float vFx;
vec4 ftS(sampler2D t, vec4 T, float ml, float k) { vec2 hb = min(vec2(0.5), 0.5 * exp2(ceil(ml)) / (T.zw * vec2(${c.W}.0, ${c.H}.0))); return textureLod(t, T.xy + clamp(vFq, hb, 1.0 - hb) * T.zw, max(0.0, ml - k)); }
float ftMl() { vec2 sz = vFa.zw * vec2(${c.W}.0, ${c.H}.0), dx = dFdx(vFq) * sz, dy = dFdy(vFq) * sz; return clamp(0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-8) - 0.25, 0.0, ${c.W > 3000 ? 7 : 6}.0); }`;
function cardMaterials(cards, U, ctx) {
  const UF = floraUniforms(); UF.uFs.value = 0; UF.uFk.value.set(1, 2.3, 0.7, 0.85);   // 透光多一点（树冠边缘那圈亮边）、反光少一点（缩小以后的叶子不会一整片反光）
  const V = { tFL: { value: cards.info }, uFV: U.uFV, uFM: U.uFM, uFdT: U.clock }, lim = `if (aFd < -0.5 && uFM < 0.5 && ftQ >= 1.0) ftP = aT.xyz;`;
  const mat = new THREE.MeshLambertMaterial({ map: cards.A, alphaTest: 0.4, side: THREE.DoubleSide }); mat.alphaToCoverage = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, V, ctx.uSelf ? { uDSelf: ctx.uSelf } : {});
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
{ float ml = ftMl(); vec4 a = ftS(map, vFa, ml, 0.0); fB = ftS(tFB, vFa, ml, 1.0);
  if (vFx > 0.004) { vec4 a2 = ftS(map, vFb, ml, 0.0), b2 = ftS(tFB, vFb, ml, 1.0); float w1 = (1.0 - vFx) * (a.a + 0.02), w2 = vFx * (a2.a + 0.02), k = w2 / (w1 + w2); a = vec4(mix(a.rgb, a2.rgb, k), mix(a.a, a2.a, vFx)); fB = mix(fB, b2, k); }
  a.a = min(1.0, a.a * (1.0 + ml * 0.12)); diffuseColor *= vec4(a.rgb * a.rgb * vFc, a.a); }`);
    floraLight(sh, { B: cards.B }, { ...UF, tree: '1.0' });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + CARD_PARS + '\nattribute vec3 aC; varying vec3 vFc, vDPW; varying vec4 vFe; varying float vFdK;')
      .replace('#include <uv_vertex>', `ftPlace(); float ftQ = clamp((uFdT - abs(aFd)) * ${(1 / TREE_FADE).toFixed(3)}, 0.0, 1.0); vFdK = uFM > 0.5 ? 1.0 : aFd > 0.5 ? ftQ : aFd < -0.5 ? 2.0 + ftQ : 1.0; ${lim}
vFc = aC * FTI(9).rgb * (1.0 + (ftK.z < ftK.y * 0.8 ? 0.3 : 0.06) * smoothstep(80.0, 420.0, length((viewMatrix * vec4(aT.xyz, 1.0)).xyz)));   // 远处的针叶树被天光提亮一点，不然一片黑（换级的 54 米那里不变）
{ float ch = max(0.0, ftH), sh = abs(ftD.y), hy = sqrt(ftK.y * ftK.y * ch * ch + ftK.z * ftK.z * sh * sh), H = ftE.w - ftE.z; vFe = vec4((ftK.x * ch - ftE.z) / H, H / hy, ftK.z / hy, 0.0); }
#include <uv_vertex>`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = ftD;').replace('#include <begin_vertex>', 'vec3 transformed = ftP; vDPW = ftP;')
      // 收影子：板子上每一点都当成在树冠朝太阳那一面的外皮上（不然自己的影子板会把自己切成一半亮一半黑）
      .replace('#include <shadowmap_vertex>', `#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
{ vec3 L = normalize(vec3(directionalShadowMatrix[0][0][2], directionalShadowMatrix[0][1][2], directionalShadowMatrix[0][2][2])); if (L.y < 0.0) L = -L; vec3 C = aT.xyz + vec3(0.0, ftK.x * aT.w, 0.0); worldPosition.xyz += L * (0.5 * ftK.z * aT.w - dot(worldPosition.xyz - C, L)); }
#endif
#include <shadowmap_vertex>`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + CARD_FRAG(cards).replace('uniform sampler2D tFB2; ', '') + '\nvarying vec3 vFc, vDPW; varying vec4 vFe; varying float vFdK; uniform vec4 uDSelf;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + fadeGLSL('vFdK'))
      // 整个树冠像一颗蛋：用来算「背着太阳的那半边」有多暗（近看的树是真的影子，照片板没有厚度，用算的）
      .replace('normal = normalize(mix(fCr, fLn, uFk.x)); }', 'vec2 cq = vec2((vFq.x - 0.5) * 2.0, (vFq.y - vFe.x) * vFe.y * vFe.z); vec3 cn = vec3(cq, sqrt(max(0.05, 1.0 - dot(cq, cq)))); fCr = normalize(normalize(T + 1e-9) * cn.x + normalize(Bt + 1e-9) * cn.y + G * cn.z); fLn = normalize(normalize(T + 1e-9) * nb.x + normalize(Bt + 1e-9) * nb.y + G * max(0.3, sqrt(max(0.0, 1.0 - dot(nb, nb))))); normal = fLn; }')
      .replace('C *= mix(0.62, 1.32, smoothstep(-0.45, 0.6,', 'C *= mix(0.42, 1.26, smoothstep(-0.6, 0.45,')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight - totalEmissiveRadiance, diffuseColor.rgb * uDSelf.rgb, uDSelf.a) + totalEmissiveRadiance;\n#include <opaque_fragment>');
    if (ctx.addNightGround) ctx.addNightGround(sh, 'vDPW', '0.85', 'diffuseColor.rgb * clamp(0.12 / max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.01), 1.0, 2.0)', 0.55);
  };
  mat.customProgramCacheKey = () => 'tree-cards-4' + cards.W;
  const depth = new THREE.MeshDepthMaterial({ map: cards.A, alphaTest: 0.4, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, V);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + CARD_PARS).replace('#include <uv_vertex>', 'ftPlace(); if (aFd < -0.5) ftP = aT.xyz;\n#include <uv_vertex>').replace('#include <begin_vertex>', 'vec3 transformed = ftP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + CARD_FRAG(cards).replace('uniform sampler2D tFB2; ', '')).replace('#include <map_fragment>', '{ float ml = ftMl(); diffuseColor.a *= mix(ftS(map, vFa, ml, 0.0).a, ftS(map, vFb, ml, 0.0).a, vFx); }');
  };
  depth.customProgramCacheKey = () => 'tree-cards-depth-2' + cards.W;
  return { mat, depth, UF };
}

// ================= 全岛的树 =================
// round / con：map.js「树」那段排好的两份名单（每棵 { x, y, z, s, dark?, v?, gone? }；v＝迷宫区哪一套，没有＝一直都在）
// 接口跟以前的多面球一样：swap.hide 把一棵藏起来（dress.js 换成真的叶子）/ 还原，同一个时钟、点阵互补地淡；swap.busy 现在永远是 false（不再分块换）
//   号码：圆树第 i 棵＝i、针叶树第 j 棵＝round.length + j、街树接在后面（swap.add 回传号码）
export function buildTrees({ scene, round, con, walls = null }) {
  const n0 = round.length + con.length, MAX = n0 + 700, T = new Float32Array(MAX * 4), L = new Float32Array(MAX * 4), C = new Float32Array(MAX * 3).fill(1), Fd = new Float32Array(MAX), Wd = new Float32Array(MAX * 3), hid = new Uint8Array(MAX), GONE = -0.6;   // Wd＝往哪边挪（空的那边，单位向量；没挪＝0）、从侧面看压成几成宽
  const clock = { value: 0 }, U = { uFV: { value: 0 }, uFM: { value: 0 }, clock }, st = { trees: 0, hidden: 0, draws: 0, drawsLast: 0, squeezed: 0, moved: 0, tris: 0, bakeMs: 0, atlas: '' };
  let n = n0, mesh = null, dirty = false, attrs = null;
  // 树冠旁边有墙：板子缩窄一点、往空的那边挪一点，不插进去（近看的树是一片片叶子挪，见 dress.js 的 fitTree）
  const fit = (x, y, z, s, K, sw = 1) => {   // sw＝这棵多胖（跟近看的真树一样）
    const R = K.rx * 1.1 * s * sw; let k = 1, ox = 0, oz = 0; const F = walls ? walls.far(x, z, R) : null;
    if (F && F.near < R) {
      let lo = 1, px = 0, pz = 0; for (let a = 0; a < 16; a++) { const c = cos(a * 0.3927), q = sin(a * 0.3927); let g = 1; for (const h of [1, 1.38]) { const e = h === 1 ? 1 : 0.8,   // 只看树冠中间、上面：矮墙只碰到最底下几片叶子，不用整张压窄
        yy = y + K.cy * h * s, t = walls.hit(F, [x, yy, z], [x + c * R * e, yy, z + q * R * e]); if (t < 1) g = min(g, t / e); } if (g < 1) { px -= c * (1 - g); pz -= q * (1 - g); lo = min(lo, g); } }
      if (lo < 1) { const m = hypot(px, pz) || 1, d = min(0.22 * R, (1 - lo) * 0.5 * R); ox = (px / m) * d; oz = (pz / m) * d; k = max(0.5, min(1, lo + d / R)); }
    }
    // 2026-12-25：旁边是房子不再压窄、不挪（近看的真树也没有，一换就变形）；墙在哪边记下来，给顶点着色器看角度压
    const m = hypot(ox, oz); if (k < 1) st.squeezed++; if (m) st.moved++; return [ox, oz, k, m ? ox / m : 0, m ? oz / m : 0];
  };
  // 登记一棵：look＝第几种长相（bake 时那份名单的号码）；翻不翻面、哪个方向照号码抽（每次打开都一样）
  const pick = (i) => { let h = (i * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h ^ (h >>> 13)) >>> 0; };
  const set = (i, t, look, kind, tint) => { const [ox, oz, k, ux, uz] = fit(t.x, t.y, t.z, t.s, FTREE[kind], t.sw || 1), h = pick(i); Wd.set([ux, uz, k], i * 3); T.set([t.x + ox, t.y, t.z + oz, t.s], i * 4); L.set([look * AZ + (h % AZ), h & 8 ? 1 : -1, t.sw || 1, t.v === 'low' ? 1 : t.v === 'high' ? 2 : 0], i * 4); { const g = kind === 'oldC' || kind === 'pine' ? 1.14 : 1; C.set((tint || [1, 1, 1]).map((v) => v * g), i * 3); } };
  const last = { v: '' }, swap = {
    round, con, clock, fade: TREE_FADE, owned: false, count: () => n,
    busy: () => false,
    // 照原来名单的第几棵登记长相（dress.js 抽好的长相、颜色，两边一样换的时候才看不出）
    dress(i, t, look, kind, tint) { set(i, t, look, kind, tint); },
    add(t, look, kind, tint) { if (n >= MAX) return -1; set(n, t, look, kind, tint); return n++; },
    // 换时间（白天 / 黄昏 / 夜里）：照片板的颜色照 TONE 乘
    tone(name) { st.tone = name; const c = swap.cards; if (!c) return; const D = c.info.image.data, M = TONE[name] || TONE.day; c.looks.forEach((k, i) => { for (let a = 0; a < AZ; a++) D.set([...(M[k] || [1, 1, 1]), 1], (9 * c.n + i * AZ + a) * 4); }); c.info.needsUpdate = true; },
    // 藏起来（换成真的叶子）/ 还原。t0＝从哪一秒开始淡，null＝马上；yaw、cam＝还原时真树转了几度、镜头在哪：挑最像的那张照片，剪影对得上
    hide(i, h, t0 = null, yaw = null, cam = null) {
      if (!!hid[i] === h) return; hid[i] = h ? 1 : 0; st.hidden += h ? 1 : -1; Fd[i] = t0 === null ? (h ? GONE : 0) : h ? -t0 : t0; dirty = true;
      if (!h && yaw !== null) { const b = atan2(cam.z - T[i * 4 + 2], cam.x - T[i * 4]) - yaw, q = ((Math.round(b / TILT) % 6) + 6) % 6; L[i * 4] = Math.floor(L[i * 4] / AZ) * AZ + (q % 3); L[i * 4 + 1] = q < 3 ? 1 : -1; }
    },
    // 走近、要换成真树了：真树该转几度，从镜头这边看过去才跟照片一样
    turn(i, cam) { return atan2(cam.z - T[i * 4 + 2], cam.x - T[i * 4]) - (L[i * 4] % AZ) * TILT - (L[i * 4 + 1] < 0 ? PI : 0); },
    // 拍照、搭网格（dress.js 把植物合图和每种树的样板准备好以后叫一次）。looks＝[{ kind, tp }]
    bake(flora, looks, ctx) {
      const cards = bakeTreeCards(ctx.renderer, flora, looks, { half: ctx.half }), { mat, depth, UF } = cardMaterials(cards, U, ctx);
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
      attrs = [['aT', T, 4], ['aL', L, 4], ['aC', C, 3], ['aFd', Fd, 1], ['aWd', Wd, 3]].map(([k, a, z]) => { const b = new THREE.InstancedBufferAttribute(a, z); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; });
      // 占位的树（t.gone）没有登记长相：大小是 0，画不出来
      g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -720), 6000); mesh = new THREE.Mesh(g, mat); mesh.customDepthMaterial = depth; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'trees';
      mesh.onBeforeRender = (r, s, cam) => { st.draws++; U.uFM.value = cam.layers.mask === 1 ? 1 : 0; };   // 湖面倒影的镜头（只看第 0 层）：真的叶子不画，所以近处的树也用照片板
      scene.add(mesh); st.trees = 0; for (let i = 0; i < n; i++) if (T[i * 4 + 3] > 0) st.trees++; st.tris = n * 2; st.bakeMs = Math.round(cards.ms); st.atlas = `${cards.W}×${cards.H}`; swap.cards = cards; swap.mat = mat; swap.UF = UF; swap.tone(st.tone || 'day'); return cards;
    },
  };
  return {
    stats: st, swap,
    update(cam, labV) {
      if (!swap.owned) clock.value = performance.now() / 1000;
      st.drawsLast = st.draws; st.draws = 0;
      if (labV !== last.v) { last.v = labV; U.uFV.value = labV === 'low' ? 1 : labV === 'high' ? 2 : 0; }
      if (dirty && attrs) { dirty = false; attrs[1].needsUpdate = attrs[3].needsUpdate = true; }
    },
  };
}
