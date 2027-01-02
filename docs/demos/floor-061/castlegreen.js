// 第 61 层：城堡（修道院）四周、山坡上的绿（2026-12-24 第十批）
// 以前：一团团凹凸的球贴上锯齿圆片，近看像捏出来的、远看像一颗颗绿球。
// 现在：树叶、藤、草都用 flora.js 拍好的真叶子；
//   近看＝一张张叶子枝条围成树冠，树冠中间垫一张暗的「叶球照片」（不会一眼看穿）
//   远看＝整团叶球、整棵尖树先拍成照片，贴在永远转向镜头的板子上：一团只要 2 个三角面，边缘却是一片片真叶子
// 城堡的材质（abbeymat.js）只多用一张图 tGA：下半 A（颜色开根号＋形状）、上半 B（R G 凹凸、B 透光、A 凹处暗），编码跟 flora.js 一样，叠成一张长图（城堡的贴图格快满 16 张了，省一格）。
// 料号：15＝灰白的叶子（颜色照 t、ao 染：t 0 深绿、0.5 橄榄绿、大过 0.9 秋叶），16＝自己有颜色的（常春藤、草、树皮）
// 每个顶点的 aAV：转向镜头的板子记「离中心往右、往上几米」，不转的记 0；seed 大过 127＝只绕着直轴转（尖树、草、远处树干：站着，不会躺下）
import * as THREE from 'three';
import { TILES as FT, AW, AH, growTree, lifted } from './flora.js';

const { cos, sin, sqrt, abs, min, max, hypot, PI } = Math;
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cl = (x, a = 0, b = 1) => min(b, max(a, x));
const h2 = (a, b) => { const x = sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

// ================= 小合图 =================
const GS = 2048;   // 手机（half）整张缩一半
const T = {
  holm: [0, 0, 512, 512], leaf: [512, 0, 512, 512], needle: [1024, 0, 512, 512], ivy: [1536, 0, 512, 512],
  trail: [0, 512, 512, 512], oneH: [512, 512, 256, 256], oneO: [768, 512, 256, 256], oneI: [512, 768, 256, 256], bark: [1024, 512, 512, 512], puffA: [1536, 512, 512, 512],
  puffB: [0, 1024, 512, 512], puffL: [512, 1024, 512, 512], pine: [1024, 1024, 512, 1024], pine2: [1536, 1024, 512, 1024],
  puffC: [0, 1536, 512, 512], scrub: [512, 1536, 512, 512],
};
const COPY = ['holm', 'leaf', 'needle', 'ivy', 'trail', 'oneH', 'oneO', 'oneI', 'bark'];   // 直接从 flora 的大合图缩小搬过来的
const UV = {}; for (const k in T) { const [x, y, w, h] = T[k], p = k === 'bark' ? 36 : k.startsWith('one') ? 2 : 5; UV[k] = [(x + p) / GS, 1 - (y + h - p) / GS, (x + w - p) / GS, 1 - (y + p) / GS]; }

export const ONE_UV = UV;
// 近处的真叶子、真草要用的资料（castleleaf.js 拿去用）。d＝每张枝条照片一笔：中心 3、往右半边 3、往上半边 3、正面 3、假法线 3、下面 ao、上面 ao、颜色 t、随机数、哪种、左右反；tri＝草地的三角面：三个点 9、几成是草 3、疏密 3
export const LV = { on: true, d: [], tri: [] }, LV_N = 21, KIND = { holm: 0, leaf: 1, leaf2: 2, ivy: 3, trail: 4 };
function note(K, tile, p, f, n, ao, sd, fl) {
  const k = KIND[tile]; if (K.FAR || !LV.on || k === undefined) return; const d = LV.d, a = Array.isArray(ao) ? ao : [ao, ao, ao, ao];
  for (let j = 0; j < 3; j++) d.push((p[0][j] + p[1][j] + p[2][j] + p[3][j]) / 4); for (let j = 0; j < 3; j++) d.push((p[1][j] - p[0][j]) / 2); for (let j = 0; j < 3; j++) d.push((p[3][j] - p[0][j]) / 2);
  d.push(f[0], f[1], f[2], n[0], n[1], n[2], (a[0] + a[1]) / 2, (a[2] + a[3]) / 2, K.st.t, Math.floor(sd % 127), k, fl ? -1 : 1);
}
// ---- 拍照用的小模型：一张张叶子枝条（flora 合图里的贴图座标）----
function snap() {
  const P = [], N = [], U = [], C = [], I = [], fu = (k) => { const [x, y, w, h] = FT[k], p = 6; return [(x + p) / AW, 1 - (y + h - p) / AH, (x + w - p) / AW, 1 - (y + p) / AH]; };
  return {
    P, N, U, C, I,
    card(tile, c, up, fc, hs, ws, nr, sh, fl) {
      const s = unit(cross(up, fc)), [u0, v0, u1, v1] = fu(tile), i = P.length / 3;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(...[0, 1, 2].map((j) => c[j] + s[j] * x * ws + up[j] * y * hs)); N.push(...nr); U.push((x < 0) !== fl ? u0 : u1, y < 0 ? v0 : v1); C.push(sh); }
      I.push(i, i + 1, i + 2, i, i + 2, i + 3);
    },
  };
}
// 一团叶子：几个大小不一的小球咬在一起，外面戳出几枝（轮廓才不会是一颗圆球）
function puff(o, R, { tile, lumps = 9, per = 13, hs = 0.3, flat = 0.86, ry = 0, spiky = 0.35, r0 = 0.5 }) {
  const B = [[0, 0.02, -0.05, r0]]; for (let i = 0; i < lumps; i++) { const a = i * 2.39996 + R() * 0.8, y = 1 - 1.75 * ((i + 0.5) / lumps), q = sqrt(max(0, 1 - y * y)), k = 0.42 + 0.1 * R(); B.push([cos(a) * q * k * 1.06, y * k * flat + ry, sin(a) * q * k, 0.24 + 0.12 * R()]); }
  for (const [bx, by, bz, br] of B) for (let i = 0; i < per; i++) {
    const y = 1 - 2 * ((i + 0.5) / per), a = i * 2.39996 + br * 40, q = sqrt(max(0, 1 - y * y)), d = [cos(a) * q, y, sin(a) * q], c = [bx + d[0] * br * 0.8, by + d[1] * br * 0.8, bz + d[2] * br * 0.8]; if (c[2] < -0.35) continue;
    const g = unit([R() - 0.5, 0.25 + R() * 0.5, R() - 0.5]), up = unit([0, 1, 2].map((j) => g[j] * 0.9 + d[j] * (R() < spiky ? 1.5 : 0.45))), w = dot(d, up), fc = unit([0, 1, 2].map((j) => d[j] - up[j] * w + (j === 2 ? 0.55 : 0) + (R() - 0.5) * 0.7)), H = hs * (0.72 + 0.45 * R());
    let ex = max(abs(c[0]), abs(c[1])) + H * 0.72, k = ex > 0.93 ? 0.93 / ex : 1; const rr = hypot(c[0], c[1] - ry, c[2]) / 0.72, nr = unit([c[0] * 1.2 + d[0] * 0.35, c[1] - ry + d[1] * 0.35 + 0.1, max(0.05, c[2] + 0.35) + d[2] * 0.2]);
    o.card(tile, c.map((v, j) => (j < 2 ? v * k : v)), up, fc, H, H, nr, cl(0.16 + 0.5 * rr * rr + 0.28 * (c[1] - ry) + 0.2 * d[1]), R() < 0.5);
  }
}
function pineShot(o, seed) {   // 整棵尖树：flora 的云杉长法，只拿叶片卡，树干另外补
  const k = { H: { p: [] }, S: { p: [], i: [] }, sk: { surf() {}, tube() {} }, sv(x, y, z, nx, ny, nz, col, u, v) { o.P.push(x, y - 2.0, z); k.S.p.push(x, y, z); o.N.push(...unit([nx * 1.15, ny * 0.6 + 0.12, nz * 0.8 + 0.42])); o.U.push(u, v); o.C.push(cl(sqrt(col.g / 0.2) * 1.05)); return o.P.length / 3 - 1; } };
  growTree(k, 'oldC', seed, 0, null); for (const i of k.S.i) o.I.push(i);
}
const SHOT = {
  puffA: (o, R) => puff(o, R, { tile: 'holm' }),
  puffB: (o, R) => puff(o, R, { tile: 'holm', lumps: 11, per: 11, hs: 0.25, spiky: 0.5, r0: 0.44 }),
  puffC: (o, R) => { puff(o, R, { tile: 'holm', lumps: 8, per: 10, hs: 0.27, flat: 0.62, ry: -0.14, spiky: 0.55 }); for (let i = 0; i < 9; i++) { const x = -0.6 + 0.15 * i, y = 0.12 + 0.34 * R(); o.card('leaf2', [x, y, 0.1 * R()], unit([x * 0.5 + (R() - 0.5) * 0.5, 1, 0.1]), unit([(R() - 0.5) * 0.6, 0, 1]), 0.24, 0.17, unit([x, 0.7, 0.6]), 0.75 + 0.2 * R(), R() < 0.5); } },
  puffL: (o, R) => puff(o, R, { tile: 'leaf', hs: 0.33, per: 12 }),
  scrub: (o, R) => puff(o, R, { tile: 'leaf2', lumps: 10, per: 10, hs: 0.29, flat: 0.66, ry: -0.12, spiky: 0.6 }),   // 矮矮乱乱的一丛
  pine: (o) => pineShot(o, 3), pine2: (o) => pineShot(o, 8),
};
const VS2 = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const SHOT_VS = 'attribute float aS; varying vec2 v; varying vec3 vN, vP; varying float vS; void main() { v = uv; vN = normal; vP = position; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SHOT_FS = `varying vec2 v; varying vec3 vN, vP; varying float vS; uniform sampler2D tA, tB; uniform float uMode;
void main() {
  vec4 a = texture2D(tA, v), b = texture2D(tB, v); if (a.a < 0.42) discard;
  if (uMode < 0.5) { gl_FragColor = vec4(a.rgb, 1.0); return; }
  vec3 e0 = dFdx(vP), e1 = dFdy(vP); vec2 s0 = dFdx(v), s1 = dFdy(v); float dt = s0.x * s1.y - s1.x * s0.y, sg = dt < 0.0 ? -1.0 : 1.0; vec3 G = normalize(cross(e0, e1)), T = normalize((e0 * s1.y - e1 * s0.y) * sg + 1e-9), B = normalize((e1 * s0.x - e0 * s1.x) * sg + 1e-9); if (G.z < 0.0) G = -G;
  vec2 nb = b.xy * 2.0 - 1.0; vec3 L = normalize(T * nb.x + B * nb.y + G * max(0.3, sqrt(max(0.0, 1.0 - dot(nb, nb))))), N = normalize(normalize(vN) * 0.62 + L * 0.5); N.z = max(N.z, 0.04); N = normalize(N);
  gl_FragColor = vec4(N.xy * 0.5 + 0.5, b.z * mix(0.3, 0.8, vS * vS), clamp(vS * mix(0.45, 1.0, b.a), 0.0, 1.0)); }`;
// 两倍大的底片缩成一格；透明的地方填旁边叶子的颜色（缩小时边缘才不会发黑）
const FIT_FS = `varying vec2 v; uniform sampler2D tC, tN; uniform vec2 uUse, uPx; uniform float uOut;
void main() {
  vec2 p = v * uUse; vec4 s = vec4(0.0), n = vec4(0.0);
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec2 q = p + (vec2(float(i), float(j)) - 0.5) * uPx; vec4 c = texture2D(tC, q); s += vec4(c.rgb * c.rgb * c.a, c.a); n += texture2D(tN, q) * c.a; }
  float a = s.a * 0.25;
  if (s.a <= 0.0) { float w = 1.0; for (int r = 1; r < 7; r++) { float R = exp2(float(r)) * 1.4; for (int k = 0; k < 8; k++) { float an = float(k) * 0.7854 + float(r) * 0.4; vec2 q = clamp(p + vec2(cos(an), sin(an)) * R * uPx, vec2(0.0), uUse); vec4 c = texture2D(tC, q); s += vec4(c.rgb * c.rgb, 1.0) * c.a * w; n += texture2D(tN, q) * c.a * w; } w *= 0.05; } }
  vec3 col = s.a > 0.0 ? s.rgb / s.a : vec3(0.4, 0.4, 0.35); vec4 m = s.a > 0.0 ? n / s.a : vec4(0.5, 0.5, 0.3, 0.6);
  gl_FragColor = uOut < 0.5 ? vec4(sqrt(col), a) : m; }`;
const COPY_FS = 'varying vec2 v; uniform sampler2D tC; uniform vec4 uR, uK; void main() { gl_FragColor = texture2D(tC, mix(uR.xy, uR.zw, v)) * uK; }';

export const GU = { tGA: { value: null }, uGT: { value: 0 }, uGK: { value: new THREE.Vector4(1, 1, 1, 1) } };   // uGK：透光、油光、天光、整体亮度（各时间微调）
export const greenInfo = { ms: 0, tris: 0 };
// 拍照、拼图。FL＝flora.js 的 bakeFlora 回传的东西（只在 dress.js 拍一次）
export const earlyGreen = () => [[SHOT_VS, SHOT_FS, { side: THREE.DoubleSide }], [VS2, FIT_FS], [VS2, COPY_FS]];   // 提早编译的清单
// 拍照要用的叶球、尖树（只算形状；另外一条线可以先算好，见 geow.js）→ { 哪一格: 形状 }
const shotGeo = (k) => {
  const o = snap(); SHOT[k](o, rng(k.length * 7919 + k.charCodeAt(k.length - 1) * 31));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.U, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(o.C, 1)); g.setIndex(o.I); return g;
};
export const greenGeo = () => Object.fromEntries(Object.keys(SHOT).map((k) => [k, shotGeo(k)]));
export function bakeCastleGreen(renderer, FL, { half = false, geo = null } = {}) {   // geo＝先算好的 greenGeo()
  if (!renderer || !renderer.isWebGLRenderer || renderer.stub || !FL || !FL.rtA) return null;   // node 里跑的检查没有显卡
  const t0 = performance.now(), S = half ? 0.5 : 1, W = GS * S, big = 1024 * S * 2;
  const rt = (w, h, o = {}) => { const r = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false, ...o }); r.texture.colorSpace = THREE.NoColorSpace; return r; };
  const A = rt(W, W * 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), nC = rt(big / 2, big, { depthBuffer: true }), nN = rt(big / 2, big, { depthBuffer: true });
  A.texture.minFilter = THREE.LinearMipmapLinearFilter; A.texture.anisotropy = min(4, renderer.capabilities?.getMaxAnisotropy?.() || 1);
  const uS = { tA: { value: FL.A }, tB: { value: FL.B }, uMode: { value: 0 } }, uF = { tC: { value: null }, tN: { value: nN.texture }, uUse: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2(2 / big, 1 / big) }, uOut: { value: 0 }, uR: { value: new THREE.Vector4() }, uK: { value: new THREE.Vector4(1, 1, 1, 1) } }, ivyC = [0, 1, 2].map((j) => { const L = lifted('ivy').f; return sqrt(L.reduce((s, q) => s + q.c[j], 0) / L.length / 0.62); });   // 单片藤叶是灰白的：染成跟那张藤照片平均一样的绿
  const shotM = new THREE.ShaderMaterial({ uniforms: uS, vertexShader: SHOT_VS, fragmentShader: SHOT_FS, side: THREE.DoubleSide }), full = (fs) => new THREE.ShaderMaterial({ uniforms: uF, vertexShader: VS2, fragmentShader: fs, depthTest: false, depthWrite: false }), fitM = full(FIT_FS), copyM = full(COPY_FS);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyM), qs = new THREE.Scene(), ls = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 12); quad.frustumCulled = false; qs.add(quad); cam.position.z = 5; cam.updateMatrixWorld();
  const old = { t: renderer.getRenderTarget(), ac: renderer.autoClear, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), sh: renderer.shadowMap.autoUpdate }; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
  const draw = (to, x, y, w, h, sc) => { to.viewport.set(x, y, w, h); to.scissor.set(x, y, w, h); to.scissorTest = true; renderer.setRenderTarget(to); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false); renderer.render(sc, cam); };
  const both = (k, m, last) => { const [x, y, w, h] = T[k]; quad.material = m; for (const o of [0, 1]) { uF.uOut.value = o; if (o === 0 && k === 'oneI') uF.uK.value.set(...ivyC, 1); else uF.uK.value.set(1, 1, 1, 1); if (m === copyM) uF.tC.value = o ? FL.B : FL.A; else uF.tC.value = nC.texture; A.texture.generateMipmaps = last && o === 1; draw(A, x * S, W - (y + h) * S + o * W, w * S, h * S, qs); } };
  let tris = 0;
  for (const k in SHOT) {
    const [, , w, h] = T[k], a = w / h, g = (geo && geo[k]) || shotGeo(k); tris += g.index.count / 3;
    const m = new THREE.Mesh(g, shotM), z = a < 1 ? 2 : 1; m.frustumCulled = false; ls.add(m); Object.assign(cam, { left: -a * z, right: a * z, top: z, bottom: -z }); cam.updateProjectionMatrix();
    uS.uMode.value = 0; draw(nC, 0, 0, w * S * 2, h * S * 2, ls); uS.uMode.value = 1; draw(nN, 0, 0, w * S * 2, h * S * 2, ls); uF.uUse.value.set((w * S * 2) / (big / 2), (h * S * 2) / big); both(k, fitM, false); ls.remove(m); g.dispose();
  }
  COPY.forEach((k, i) => { const [x, y, w, h] = FT[k]; uF.uR.value.set(x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH); both(k, copyM, i === COPY.length - 1); });
  renderer.setRenderTarget(old.t); renderer.autoClear = old.ac; renderer.setClearColor(old.cc, old.ca); renderer.shadowMap.autoUpdate = old.sh;
  for (const r of [nC, nN]) r.dispose(); for (const m of [shotM, fitM, copyM]) m.dispose(); quad.geometry.dispose();
  GU.tGA.value = A.texture; greenInfo.ms = Math.round(performance.now() - t0); greenInfo.tris = tris; return { A: A.texture };
}

// ================= 搭树、灌木、藤、草（K＝abbeykit.js 的工具；座标是修道院自己的米）=================
const LEAF = 15, TRUE = 16, uvOf = (tile, fl) => { const [a, b, c, d] = UV[tile]; return fl ? [[c, b], [a, b], [a, d], [c, d]] : [[a, b], [c, b], [c, d], [a, d]]; };
// 转向镜头的板子：中心 c、半宽 w、半高 h；up＝只绕直轴转（c 是脚下那一点）
function board(K, tile, c, w, h, n, ao, sd, fl, up = false) {
  const y0 = up ? 0 : -h, y1 = up ? 2 * h : h; K.withSt({ seed: (sd % 127) + (up ? 128 : 1) }, () => K.face([c, c, c, c], { n, uv: uvOf(tile, fl), ao, off: [[-w, y0], [w, y0], [w, y1], [-w, y1]] }));
}
// 不转的叶片卡
function card(K, tile, c, up, fc, hs, ws, nr, ao, sd, fl) {
  const s = unit(cross(up, fc)), p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [0, 1, 2].map((j) => c[j] + s[j] * x * ws + up[j] * y * hs)), N4 = p.map(nr), A4 = p.map(ao); note(K, tile, p, fc, unit([0, 1, 2].map((j) => N4[0][j] + N4[1][j] + N4[2][j] + N4[3][j])), A4, sd, fl); K.withSt({ seed: sd % 127 }, () => K.face(p, { ns: N4, uv: uvOf(tile, fl), ao: A4, off: [[0, 0], [0, 0], [0, 0], [0, 0]] }));
}
const NO4 = [[0, 0], [0, 0], [0, 0], [0, 0]];
// 树干：脚下慢慢张开；树皮从合图取
function trunk(K, c, h, top, r0, r1, seg, sd) {
  const [u0, v0, u1, v1] = UV.bark, rows = [[h - 0.45, r0 * 2.1], [h + 0.35, r0 * 1.15], [h + (top - h) * 0.55, (r0 + r1) / 2], [top, r1]], q = (i, j) => { const a = (j / seg) * 6.2832 + sd, r = rows[i][1] * (i ? 1 : 0.8 + 0.4 * h2(sd, j % seg)); return [c[0] + cos(a) * r, rows[i][0], c[1] + sin(a) * r]; }, nn = (j) => { const a = (j / seg) * 6.2832 + sd; return [cos(a), 0.08, sin(a)]; };
  K.withSt({ m: TRUE, t: 0, seed: 0 }, () => { for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) { const a = u0 + ((u1 - u0) * j) / seg, b = u0 + ((u1 - u0) * (j + 1)) / seg; K.face([q(i, j + 1), q(i, j), q(i + 1, j), q(i + 1, j + 1)], { ns: [nn(j + 1), nn(j), nn(j), nn(j + 1)], uv: [[b, v0], [a, v0], [a, v1], [b, v1]], ao: i ? [0.8, 0.8, i > 1 ? 0.35 : 0.7, i > 1 ? 0.35 : 0.7] : [0.5, 0.5, 0.8, 0.8], off: NO4 }); } });
}
const PUFF = ['puffA', 'puffB', 'puffL', 'puffC'];
// 一棵树 / 一丛灌木。c＝[东, 南]、h＝脚下多高、R＝树冠半径、L＝一团团 [x, y, z, 半径, 竖向]、kind oak / pine / bush、far＝远看版
export function growCastle(K, { c, h, R, L, kind, t, seed, far, S, tall = 1 }) {
  const rn = (k) => h2(seed * 2.31 + k * 1.93, k * 0.57 + seed), broad = kind === 'oak' && t > 0.36 && rn(88) > 0.55, tile = kind === 'pine' ? 'needle' : broad ? 'leaf' : 'holm';   // 多半是小叶子的冬青栎、黄杨，少数大叶子的树
  if (kind === 'pine') {
    const hh = R * 3.4 * tall, cn = [c[0], h + hh * 0.42, c[1]];
    K.withSt({ m: LEAF, t: t * 0.45, foot: -1e4, top: 1e4 }, () => {
      board(K, seed % 2 ? 'pine' : 'pine2', [c[0], h - 0.15, c[1]], hh * 0.265, hh * 0.53, [0, 0.3, 0], far ? [0.6, 0.6, 0.95, 0.95] : [0.25, 0.25, 0.55, 0.55], seed | 0, rn(1) > 0.5, true);
      if (far) return;
      const N = 9; for (let i = 0; i < N; i++) {
        const f = i / (N - 0.4), y = h + hh * (0.1 + 0.84 * f ** 0.92), ln = R * (1.02 - 0.88 * f) * (0.88 + 0.24 * rn(i)), n = max(3, Math.round(6 * (1 - 0.5 * f)));
        for (let j = 0; j < n; j++) { const a = i * 0.9 + seed + (j / n) * 6.2832 + (rn(i * 7 + j) - 0.5) * 0.4, dr = 0.6 - 0.95 * f + (rn(i + j * 3) - 0.5) * 0.3, d = unit([cos(a), -dr, sin(a)]), sd = [-sin(a), 0, cos(a)], u = cross(sd, d), cc = [c[0] + d[0] * ln * 0.5, y + d[1] * ln * 0.5, c[1] + d[2] * ln * 0.5], r2 = (rn(i * 11 + j) - 0.5) * 0.9; card(K, tile, cc, d, unit([0, 1, 2].map((q) => u[q] + sd[q] * r2 + d[q] * 0.25)), ln * 0.56, ln * 0.5, (p) => unit([p[0] - c[0], 0.35 * R + (p[1] - y) * 0.5, p[2] - c[1]]), (p) => cl(0.12 + 0.52 * (hypot(p[0] - c[0], p[2] - c[1]) / (ln + 1e-3)) ** 1.5 + 0.22 * f), seed + i * 5 + j, rn(j + i) > 0.5); }
      }
      card(K, tile, [c[0], h + hh * 0.95, c[1]], [0, 1, 0], [cos(seed), 0, sin(seed)], hh * 0.075, R * 0.17, () => [0, 1, 0], () => 0.72, seed, false); card(K, tile, [c[0], h + hh * 0.94, c[1]], [0, 1, 0], [-sin(seed), 0, cos(seed)], hh * 0.075, R * 0.17, () => [0, 1, 0], () => 0.6, seed + 3, true);
    });
    if (!far) trunk(K, c, h, h + hh * 0.5, R * 0.075 + 0.05, R * 0.04, 5, seed);
    return;
  }
  let lo = 1e9, hi = -1e9, sx = 0, sz = 0, sy = 0; for (const q of L) { lo = min(lo, q[1] - q[3]); hi = max(hi, q[1] + q[3]); sx += q[0] / L.length; sy += q[1] / L.length; sz += q[2] / L.length; }
  const bush = kind === 'bush', cen = [sx, sy - (bush ? R * 0.35 : 0), sz], sh = (p, k) => cl(0.1 + 0.34 * k + 0.5 * cl((p[1] - lo) / (hi - lo)) ** 1.2);
  K.withSt({ m: LEAF, t, foot: -1e4, top: 1e4 }, () => L.forEach(([bx, by, bz, br, ky], q) => {
    const nl = unit([bx - cen[0], (by - cen[1]) * 0.9 + 0.55 * br, bz - cen[2]]), tl = bush ? (['puffB', 'puffA', 'puffC', 'scrub'][Math.floor(rn(q + 40) * 3.99)]) : broad ? 'puffL' : PUFF[Math.floor(rn(q + 41) * 1.99)], v = 0.9 + 0.2 * rn(q + 77);
    // 远看：一团一张照片；近看：同一张照片垫在中间（暗一点），外面再围真的枝条
    const a0 = sh([0, by - br * 0.7, 0], 0.7) * v, a1 = sh([0, by + br * 0.8, 0], 1) * v; board(K, tl, [bx, by, bz], br * (far ? 1.34 : 1.12), br * (far ? 1.34 : 1.12) * (ky * 0.5 + 0.5), nl, far ? [a0, a0, a1, a1] : [a0 * 0.6, a0 * 0.6, a1 * 0.72, a1 * 0.72], seed + q * 17, rn(q + 50) > 0.5);
    if (far) return;
    const n = (bush ? 5 : 6) + Math.round(br * S * (bush ? 1.6 : 2.4));
    for (let i = 0; i < n; i++) {
      const y = 1 - 1.72 * ((i + 0.5) / n), w = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + rn(i + q * 31) * 0.9, d = [cos(a) * w, y, sin(a) * w], g0 = unit(cross(d, unit([rn(i + 3 * q) - 0.5, 0.3, rn(i + 60 + q) - 0.5]))), g1 = cross(d, g0), s = rn(i + 90 + q) * 6.28, poke = i % 3 === 1 ? 1.1 : 0.35, up = unit([0, 1, 2].map((j) => d[j] * poke + g0[j] * cos(s) + g1[j] * sin(s) + (j === 1 ? 0.2 : 0))), e = dot(d, up), fc = unit([0, 1, 2].map((j) => d[j] - up[j] * e + (rn(i * 3 + j + q) - 0.5) * 0.7));
      const hs = min(1.15 / S + br * 0.16, br * 0.62) * (0.85 + 0.4 * rn(i + 7 + q)), k = 0.66 + 0.3 * rn(i + 99 + q * 7), p = [bx + d[0] * br * k + up[0] * hs * 0.15, by + d[1] * br * ky * k + up[1] * hs * 0.15, bz + d[2] * br * k + up[2] * hs * 0.15];
      card(K, tile, p, up, fc, hs, hs * (0.9 + 0.2 * rn(i + 33)), (z) => { const f = unit([z[0] - bx, z[1] - by, z[2] - bz]), m = unit([z[0] - cen[0], z[1] - cen[1], z[2] - cen[2]]); return unit([f[0] * 0.6 + m[0] * 0.55, f[1] * 0.6 + m[1] * 0.55 + 0.14, f[2] * 0.6 + m[2] * 0.55]); }, (z) => sh(z, cl(hypot(z[0] - bx, z[1] - by, z[2] - bz) / br - 0.2)) * v, seed + i * 7 + q * 13, rn(i + 70) > 0.5);
    }
  }));
  if (bush) return;
  const q = L[0], tr = R * 0.085 + 0.06;
  if (far) { K.withSt({ m: TRUE, t: 0, foot: -1e4, top: 1e4 }, () => board(K, 'bark', [c[0], h - 0.3, c[1]], tr * 1.1, (q[1] - h) * 0.5, [0, 0.2, 0], [0.7, 0.7, 0.3, 0.3], seed, false, true)); return; }
  trunk(K, c, h, q[1], tr, R * 0.04 + 0.03, 6, seed);
  const [u0, v0, u1, v1] = UV.bark, um = u0 + (u1 - u0) * 0.4; K.withSt({ m: TRUE, t: 0, seed: 0 }, () => { for (let i = 1; i < L.length; i++) { const e = L[i]; if (e[4] < 0.8) continue; const a0 = [c[0], h + (e[1] - h) * 0.45, c[1]], a1 = [e[0], e[1], e[2]], sd = unit(cross(K.sub(a1, a0), [0, 1, 0])), w = R * 0.04 + 0.03; for (const g of [sd, [0, 1, 0]]) K.face([[-w, a0], [w, a0], [w * 0.45, a1], [-w * 0.45, a1]].map(([k, p]) => p.map((v, j) => v + g[j] * k)), { n: unit([sd[2], 0.4, -sd[0]]), uv: [[u0, v0], [um, v0], [um, v1], [u0, v1]], ao: [0.6, 0.6, 0.3, 0.3], off: NO4 }); } });
}
export function scrub(K, p, r, t, seed) {
  if (!K.FAR && LV.on) K.withSt({ m: LEAF, t }, () => { for (let i = 0; i < 11; i++) {
    const rn = (k) => h2(seed * 1.7 + i * 3.1, k + seed * 0.31), y = 1 - 1.35 * ((i + 0.5) / 11), w = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + rn(1), d = [cos(a) * w, y, sin(a) * w], g = unit([rn(2) - 0.5, 0.4 + rn(3) * 0.6, rn(4) - 0.5]), e = dot(d, g), up = unit([0, 1, 2].map((j) => g[j] - d[j] * e * 0.7 + (j === 1 ? 0.01 : 0))), s = unit(cross(up, d)), hs = r * (0.42 + 0.14 * rn(5)), c = [p[0] + d[0] * r * 0.86, p[1] + r * 0.3 + d[1] * r * 0.72, p[2] + d[2] * r * 0.86], a0 = cl(0.34 + 0.4 * y + 0.12 * rn(6));
    note(K, i % 3 ? 'leaf2' : 'holm', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [0, 1, 2].map((j) => c[j] + s[j] * x * hs + up[j] * z * hs)), d, unit([d[0], d[1] + 0.4, d[2]]), [a0, a0, a0 + 0.14, a0 + 0.14], seed + i * 3, rn(7) > 0.5);
  } });
  K.withSt({ m: LEAF, t, foot: -1e4, top: 1e4 }, () => board(K, ['scrub', 'puffC', 'puffB', 'puffA'][Math.floor(h2(seed, 3) * 3.99)], [p[0], p[1] + r * 0.42, p[2]], r * 1.3, r * (0.95 + 0.4 * h2(seed, 6)), [0, 1, 0], [0.3, 0.3, 0.85, 0.85], seed, h2(seed, 8) > 0.5));
}
// 贴着墙的一片卡：墙 F、中间在 (u, y)、转 tw、离墙 o（上边 o、下边 o2）
function onWall(K, F, tile, u, y, hs, ws, tw, o, o2, ao, sd, fl) {
  const nn = K.norm(K.sub(F.at(0, 0, 1), F.at(0, 0, 0))), p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => F.at(u + a * ws * cos(tw) - b * hs * sin(tw), y + a * ws * sin(tw) + b * hs * cos(tw), b > 0 ? o : o2));
  const n = unit([nn[0], nn[1] + 0.35, nn[2]]); note(K, tile, p, nn, n, ao, sd, fl); K.withSt({ seed: sd % 127 }, () => K.face(p, { n, uv: uvOf(tile, fl), ao, off: NO4 }));
}
// 爬墙的常春藤：一层层叶子贴着墙往上铺，越高越窄，边缘照杂讯缺一块多一块
export function climb(K, F, u, y0, w, hh, seed, t, vn) {
  const far = !!K.FAR, hs = far ? 0.84 : 0.6, dy = hs * (far ? 0.8 : 0.8), rn = (k) => h2(seed * 1.91 + k * 0.77, k * 1.31 + seed), ny = max(2, Math.round(hh / dy)); let id = 0;
  K.withSt({ m: TRUE, t: t > 0.9 ? 1 : t * 0.6, foot: -1e4, top: 1e4 }, () => { if (!far) for (let j = 0, m = Math.ceil(hh * 0.6 / 0.7); j < m; j++) for (const s of [-1, 1]) { const V = (q) => u + sin(q * 5 + seed) * w * 0.14 + s * (0.1 + 0.3 * w * q * (1 + 0.5 * sin(q * 9 + s))), y0a = y0 - 0.3 + j * 0.7, v0 = max(0, y0a - y0) / hh, v1 = (y0a + 0.7 - y0) / hh, ua = V(v0), ub = V(v1); if (ua < 0.3 || ua > F.L - 0.3) continue; onWall(K, F, 'bark', (ua + ub) / 2, y0a + 0.35, 0.38, 0.055 * (1.1 - v0), -Math.atan2(ub - ua, 0.7), 0.07, 0.07, 0.75, seed + j, false); }   // 两股老茎
    for (let j = 0; j < ny; j++) { const v = (j + 0.5) / ny, wd = w * (1.25 - 0.95 * v ** 0.8) * (0.55 + 0.9 * vn(v * 5 + seed, 3)), cx = u + sin(v * 5 + seed) * w * 0.14, nx = max(1, Math.round(wd / (hs * (far ? 1.0 : 0.95)))); for (let i = 0; i < nx; i++) { const k = id++, uu = cx + ((i + 0.5) / nx - 0.5) * wd + (rn(k) - 0.5) * hs * 0.7, y = y0 + v * hh + (rn(k + 200) - 0.5) * hs * 0.6, ed = nx > 1 ? abs((i + 0.5) / nx - 0.5) * 2 : 0.5; if (uu < hs * 0.7 || uu > F.L - hs * 0.7 || (ed > 0.5 && rn(k + 400) < 0.3) || (v < 0.12 && rn(k + 400) < 0.6)) continue; const s = hs * (0.8 + 0.45 * rn(k + 90)) * (1 - 0.25 * v), b = 0.72 + 0.28 * rn(k + 5); const eg = ed > 0.55 || v > 0.62 || nx === 1; onWall(K, F, eg && rn(k + 600) < 0.3 ? 'trail' : 'ivy', uu, y, s * (eg ? 0.7 + 0.45 * rn(k + 44) : 1.05), s * (eg ? 0.7 + 0.45 * rn(k + 45) : 1.05), (rn(k + 21) - 0.5) * (eg ? 0.5 : 1.1), 0.05 + 0.16 * rn(k + 7), 0.09 + (eg ? 0.2 : 0.42) * rn(k + 8) * rn(k + 9), [b, b, b * 0.7, b * 0.7], k + seed, rn(k + 31) > 0.5); } } });
}
// 从墙头往下垂的一帘藤：top(u)＝墙头那里多高、w 多宽、len 垂多长
export function hang(K, F, u, top, w, len, seed) {
  const far = !!K.FAR, rn = (k) => h2(seed * 2.7 + k * 0.91, k * 1.7 + seed), hw = far ? 0.95 : 0.66, n = max(1, Math.round(w / (hw * 1.25)));
  K.withSt({ m: TRUE, t: 0.45 * rn(3), foot: -1e4, top: 1e4 }, () => { for (let i = 0; i < n; i++) { const uu = u + ((i + 0.5) / n - 0.5) * w + (rn(i) - 0.5) * 0.4, l = len * (1 - 1.5 * ((i + 0.5) / n - 0.5) ** 2) * (0.55 + 0.6 * rn(i + 9)); if (uu < hw || uu > F.L - hw) continue; const y = top(uu) + 0.1; onWall(K, F, 'trail', uu, y - l / 2, l / 2, hw * (0.85 + 0.3 * rn(i + 4)), 0, 0.2, 0.16, [0.75, 0.75, 1, 1], i + seed, rn(i + 13) > 0.5); if (i % 2 === 0 || !far) onWall(K, F, 'ivy', uu + 0.2, y - 0.05, 0.42, 0.62, (rn(i + 5) - 0.5) * 0.6, 0.2, 0.24, 0.95, i + seed + 50, rn(i + 15) > 0.5); } });
}
// 草地的三角面：只记下来，真的草由 hill.js 长（gr＝那三个角几成是草、patch(x, z)＝疏密）
export function sowFace(K, V, gr, dens, id, patch) { if (K.FAR || gr[0] + gr[1] + gr[2] < 0.9) return; for (const v of V) LV.tri.push(v[0], v[1], v[2]); LV.tri.push(gr[0], gr[1], gr[2]); for (const v of V) LV.tri.push(patch(v[0], v[2]) * min(1, dens)); }

// ================= 着色器 =================
// 顶点：板子转向镜头。look＝'eye' 朝镜头那一点、'view' 朝镜头的方向（影子用：太阳是平行光）
export const boardGLSL = (look = 'eye') => `
if (aAM.x > 14.5 && (aAV.x != 0.0 || aAV.y != 0.0)) {
  vec3 gRt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), gUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  ${look === 'eye' ? 'vec3 gF = normalize(cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz); gRt = normalize(vec3(gF.z, 0.0, -gF.x) + gRt * 0.02); gUp = cross(gF, gRt);' : ''}
  if (aAM.w > 127.5) gUp = normalize(vec3(0.0, 1.0, 0.0) + gUp * 0.55);
  transformed += transpose(mat3(modelMatrix)) * (gRt * aAV.x + gUp * aAV.y);
}`;
// 片段：上色（接在 abbeymat.js 的 abShade 里，code 15、16）。算出 abLA（形状）、abLb（B 图那四个数）
export const leafGLSL = `
    vec2 u = q / AB_K, gx = dx / AB_K, gy = dy / AB_K; const vec2 HF = vec2(1.0, 0.5); vec4 a = textureGrad(tGA, u * HF, gx * HF, gy * HF); abLb = textureGrad(tGA, u * HF + vec2(0.0, 0.5), gx * HF, gy * HF);
    float ml = max(0.0, 0.5 * log2(max(dot(gx, gx), dot(gy, gy)) * ${GS * GS}.0 + 1e-8)), al = a.a * (1.0 + ml * 0.26); abLA = smoothstep(0.4, 0.4 + max(fwidth(al), 0.02), al); if (code < 15.5 && vAV.y < 0.5 && sd < 127.5) { vec3 gN = normalize(cross(dFdx(vAP), dFdy(vAP)) + 1e-9); al *= smoothstep(0.1, 0.42, abs(dot(gN, normalize(cameraPosition - vAP)))); abLA = smoothstep(0.4, 0.4 + max(fwidth(al), 0.02), al); } if (abLA < 0.02) discard;   // 远了缩小的图会越来越透明，补回来
    abHz = smoothstep(75.0, 120.0, length(vAP.xz - vec2(AB_CX, AB_CZ))); abRo = 0.8; vec3 c = a.rgb * a.rgb; float rn = abH(vec2(mod(sd, 128.0), 5.0)), bp = step(0.5, vAV.y);
    if (code < 15.5) {
      float s = clamp(ao * mix(1.0, 0.3 + 0.85 * abLb.a, bp), 0.0, 1.0), k = smoothstep(0.12, 0.72, ti);
      vec3 d0 = mix(vec3(0.014, 0.032, 0.015), vec3(0.024, 0.036, 0.013), k), d1 = mix(vec3(0.048, 0.098, 0.036), vec3(0.088, 0.117, 0.036), k), d2 = mix(vec3(0.15, 0.225, 0.07), vec3(0.212, 0.24, 0.082), k);
      vec3 r = s < 0.5 ? mix(d0, d1, s * 2.0) : mix(d1, d2, s * 2.0 - 1.0); if (ti > 0.9) r *= vec3(1.45, 0.6, 0.5);
      c *= r * (0.86 + 0.3 * rn) * 1.25;
    } else {
      float l = dot(c, vec3(0.3, 0.6, 0.1)), bk = step(abLb.b, 0.02); if (bp > 0.5) c = mix(c, l * vec3(1.05, 1.08, 0.5), 0.55) * 0.8; else if (bk < 0.5) c = mix(c, l * vec3(0.82, 1.08, 0.5), 0.6) * 0.64;   // 藤：深绿偏灰；草：橄榄；树皮照旧
      l = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(c, l * vec3(1.5, 1.16, 0.42), smoothstep(0.1, 1.0, ti) * 0.62 * step(ti, 0.9)); if (ti > 0.9) c = rn < 0.4 ? c * vec3(1.0, 0.92, 0.9) : l * mix(vec3(1.9, 0.62, 0.36), vec3(1.5, 0.98, 0.4), fract(rn * 7.0));
      c *= mix(0.4, 1.0, ao) * (0.85 + 0.3 * rn);
    }
    col = c * uGK.w;`;
// 法线：树冠大致的圆弧 + 每片叶子自己朝哪边
export const leafNormalGLSL = `
if (vAM.x > 14.5) { vec3 e0 = dFdx(-vViewPosition), e1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vAU), s1 = dFdy(vAU); float dt = s0.x * s1.y - s1.x * s0.y, sg = dt < 0.0 ? -1.0 : 1.0; vec3 G = normalize(cross(e0, e1)), T = normalize((e0 * s1.y - e1 * s0.y) * sg + 1e-9), Bt = normalize((e1 * s0.x - e0 * s1.x) * sg + 1e-9); vec2 nb = abLb.xy * 2.0 - 1.0;
  vec3 fCr = normalize(vNormal); abLn = normalize(T * nb.x + Bt * nb.y + G * max(0.3, sqrt(max(0.0, 1.0 - dot(nb, nb))))); normal = normalize(mix(fCr, abLn, vAV.y > 0.5 && vAM.x < 15.5 ? 0.62 : 0.4)); }`;
// 太阳光：绕到背面一点（叶子薄）、透光（偏黄绿）、叶面的小亮点。接在 three 的方向光那一圈里（影子已经乘好了）
export const leafSunGLSL = `
if (vAM.x > 14.5) { vec3 Ls = directLight.direction, C = directLight.color, V = geometryViewDir, dc = diffuseColor.rgb; float nl = dot(geometryNormal, Ls), w = saturate((nl + 0.28) / 1.28), l = dot(dc, vec3(0.3, 0.6, 0.1)); vec3 tr = mix(dc, vec3(1.3, 1.16, 0.3) * l, 0.42);
  reflectedLight.directDiffuse += C * (w * mix(w, 1.0, 0.45) - saturate(nl)) * dc * RECIPROCAL_PI + C * tr * abLb.z * uGK.x * (0.5 * saturate(-dot(abLn, Ls)) + 1.0 * pow(saturate(dot(V, -normalize(Ls + abLn * 0.3))), 3.0)) * RECIPROCAL_PI;
  vec3 Hf = normalize(Ls + V); float nh = saturate(dot(abLn, Hf)), d = nh * nh * (0.09 - 1.0) + 1.0; abLs += C * saturate(dot(abLn, Ls)) * (0.09 / (3.14159 * d * d)) * (0.04 + 0.96 * pow(1.0 - saturate(dot(V, Hf)), 5.0)) * 0.22 * uGK.y * step(0.02, abLb.z); }`;
export const leafEndGLSL = `
if (vAM.x > 14.5) { reflectedLight.indirectDiffuse *= mix(0.3, 1.0, abLb.a) * uGK.z; reflectedLight.directDiffuse *= mix(0.72, 1.0, abLb.a); reflectedLight.indirectSpecular *= 0.35 * abLb.a; reflectedLight.directSpecular = abLs * abLb.a; }`;
// 影子：镂空的叶子才投镂空的影子（全局影子图用）
export function greenDepth(K, base = {}) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, ...base });
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { tGA: GU.tGA }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aAU; attribute vec4 aAM; attribute vec2 aAV; varying vec2 vGU; varying float vGC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGU = aAU; vGC = aAM.x;' + boardGLSL('view')); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tGA; varying vec2 vGU; varying float vGC;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (vGC > 14.5 && texture2D(tGA, vGU / ${K.toFixed(3)} * vec2(1.0, 0.5)).a < 0.45) discard;`); };
  m.customProgramCacheKey = () => 'castle-green-depth'; return m;
}
