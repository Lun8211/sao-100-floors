// pzair.js — 第 61 层 转移门广场的「空气」（2026-12-29；做法跟虚幻引擎的体积雾、Niagara 粒子同一路，全部在网页里算）
//   ① 光柱：画完场景以后，每个点沿着视线走二十几步，每一步问太阳（月亮）的影子图「这里照不照得到」→ 拱洞、柱子、大门挡住的地方自己切出一道一道，时间换了光柱也跟着换
//      顺便算进去：火盆旁边的空气是暖的、夜里水池上面贴着一层青青的薄气
//   ② 火星：八座火盆，每座几十颗，往上飘、被湖风带着走，黄昏和夜里才有
//   ③ 水雾：四座喷泉脚下一团团很淡的水气，太阳从后面照过来会亮，夜里带一点池底的青光
//   光柱只画四分之一大小（雾本来就糊），再照远近放大回去，跟針葉島（conair.js）用同一个出口；两座岛离得很远，不会同时要画。手机不做光柱，火星、水雾减半
import * as THREE from 'three';
import { FIRES, GRAND, PZ, RING, toWorld } from './plazaplan.js';

const { max, floor, hypot, PI, sin } = Math, TAU = PI * 2, f1 = (v) => { const q = String(+(+v).toFixed(5)); return /[.e]/.test(q) ? q : q + '.0'; }, F0 = GRAND.pool.f * Math.SQRT1_2, R = 59, TOP = 31;
const rnd = (i, s) => { const x = sin(i * 127.1 + s * 311.7) * 43758.5453; return x - floor(x); };
// 各时段：空气里的薄雾、贴地的薄雾、喷泉旁边的水气各多浓；光柱多亮、四面八方的光多亮。白天全是 0＝整段不画（几乎看不出来，省显卡）
const LOOK = { day: [0, 0, 0, 1.0, 0.05], dusk: [0.0017, 0.003, 0.012, 1.0, 0.05], night: [0.0100, 0.008, 0.018, 2.4, 0.05] };
const VS = 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const MARCH = /* glsl */`
varying vec2 v; uniform highp sampler2D tZ; uniform highp sampler2DShadow tSh; uniform sampler2D tN; uniform mat4 uI, uSM; uniform vec3 uC, uF, uSunD, uSunC, uSkyC; uniform vec4 uK; uniform float uT, uAmb, uLamp;
void main() {
  vec4 q = uI * vec4(v * 2.0 - 1.0, 1.0, 1.0); vec3 d = normalize(q.xyz / q.w - uC); float L = -textureLod(tZ, v, 0.0).r / max(dot(d, uF), 1e-3);
  vec2 o = uC.xz - vec2(${f1(PZ.x)}, ${f1(PZ.z)}); float a = dot(d.xz, d.xz) + 1e-6, b = dot(o, d.xz), c = dot(o, o) - ${f1(R * R)}, D = b * b - a * c; if (D <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  D = sqrt(D); float t0 = max(0.0, (-b - D) / a), t1 = min(L, (-b + D) / a), iy = 1.0 / (abs(d.y) < 1e-4 ? 1e-4 : d.y), y0 = (${f1(PZ.y - 0.2)} - uC.y) * iy, y1 = (${f1(PZ.y + TOP)} - uC.y) * iy; t0 = max(t0, min(y0, y1)); t1 = min(t1, max(y0, y1)); if (t1 <= t0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), T = 1.0, dt = (t1 - t0) / float(STEPS), mu = dot(d, uSunD), hi = smoothstep(0.10, 0.40, uSunD.y), ph = 0.24 + 0.36 * pow(max(0.0, 0.5 + 0.5 * mu), 2.0) + mix(0.30, 0.85, hi) * pow(max(0.0, mu), 5.0);   /* hi＝太阳（月亮）够不够高：黄昏贴着海面，光平着照进来，会把大门冲淡，另外压低 */ vec3 I = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 X = uC + d * (t0 + dt * (float(i) + j)); vec2 p = X.xz - vec2(${f1(PZ.x)}, ${f1(PZ.z)}), e = abs(p); float h = max(X.y - ${f1(PZ.y)}, 0.0), r = length(p), ed = smoothstep(${f1(R)}, ${f1(R - 9)}, r) * smoothstep(${f1(TOP)}, ${f1(TOP - 12)}, h); if (ed < 0.004) continue;
    float n1 = textureLod(tN, X.xz * 0.013 + vec2(uT * 0.0019 + X.y * 0.007, -uT * 0.0012), 2.0).r, n2 = textureLod(tN, X.xz * 0.034 + vec2(-uT * 0.0034, uT * 0.0024 + X.y * 0.04), 2.0).g, fq = length(e - ${f1(F0)});
    float de = ed * (uK.x * exp(-h / 15.0) * (0.45 + 1.15 * smoothstep(0.28, 0.72, n1 * 0.6 + n2 * 0.4)) + uK.y * exp(-h / 0.50) * smoothstep(0.40, 0.72, n1 * 0.45 + n2 * 0.55)) + uK.z * exp(-fq * fq / 7.0 - h / 1.9) * (0.35 + n2); if (de < 1e-6) continue;
    vec4 s = uSM * vec4(X, 1.0); float sh = 1.0; if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) sh = texture(tSh, vec3(s.xy, s.z - 0.0004));
    // 这道光是从哪里进来的：往太阳那边退回去，退到拱廊那一圈时有多高 → 低过压顶石＝从拱洞、柱子中间穿进来的
    float sa = dot(uSunD.xz, uSunD.xz) + 1e-5, sb = dot(p, uSunD.xz), sq = (sqrt(max(sb * sb - sa * (dot(p, p) - ${f1(RING.r * RING.r)}), 0.0)) - sb) / sa, hc = h + sq * uSunD.y, th = smoothstep(${f1(RING.yp + 2.2)}, ${f1(RING.yp - 1.0)}, hc) * mix(0.42, mix(1.0, 2.1, hi), smoothstep(${f1(RING.yb - 0.9)}, ${f1(RING.yPin)}, hc));
    float d0 = de; de *= 0.07 + th; vec3 lg = vec3(0.0), l = uSunC * (sh * ph * uK.w) + uSkyC * uAmb;
    if (uLamp > 0.01) {   // 火盆旁边的空气是暖的；水池上面一层青气
      vec2 g = vec2(max(e.x, e.y), min(e.x, e.y)), w = (p.x > 0.0 && e.x > e.y ? e : g) - (p.x > 0.0 && e.x > e.y ? vec2(${f1(-GRAND.fire.gz)}, 13.5) : vec2(${f1(41 - GRAND.fire.off)}, 7.7)); float y = h - ${f1(GRAND.fire.h + 0.6)}; lg += vec3(1.0, 0.42, 0.13) * (uLamp * 4.6 / (dot(w, w) + y * y + 1.6));
      lg += vec3(0.10, 0.62, 0.74) * (uLamp * uLamp * 0.20 * exp(-h / 0.9) * smoothstep(19.0, 20.5, r) * smoothstep(33.4, 32.0, r) * smoothstep(7.6, 8.8, g.y)); }
    I += (l * de + lg * d0) * (T * dt); T *= exp(-de * dt);
  }
  gl_FragColor = vec4(I, T);
}`;
// 抹掉颗粒：只跟差不多远的邻居平均（跟 conair.js 同一支）
const BLUR = /* glsl */`varying vec2 v; uniform sampler2D t; uniform highp sampler2D tZ; uniform vec2 p; void main() { float z = textureLod(tZ, v, 0.0).r; vec4 s = textureLod(t, v, 0.0) * 0.28; float w = 0.28; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = v + p * float(i); float k = (0.22 - 0.04 * abs(float(i))) * exp(-abs(textureLod(tZ, q, 0.0).r - z) / (0.8 - 0.06 * max(z, -4000.0))); s += textureLod(t, q, 0.0) * k; w += k; } gl_FragColor = s / w; }`;
export const PZ_AIR = { draw: () => null };   // 后期那一段叫的（map.js 的 effect.render，排在針葉島那支后面）

// ───────── 火星、水雾 ─────────  一片片面向镜头的小方块；aS＝[乱数, 乱数, 乱数, 哪一种]、aP＝从哪里冒出来
function motes(ctx) {
  const half = ctx.lo ? 0.5 : 1, nS = Math.round(34 * half), nM = Math.round(13 * half), S = [], P = []; let k = 0;
  for (const [lx, lz] of FIRES) { const [x, z] = toWorld(lx, lz); for (let i = 0; i < nS; i++, k++) { S.push(rnd(k, 1), rnd(k, 2), rnd(k, 3), 0); P.push(x - PZ.x, GRAND.fire.h + 0.25, z - PZ.z); } }
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) for (let i = 0; i < nM; i++, k++) { const a = ((i + rnd(k, 5) * 0.7) / nM) * TAU, r = 1.3 + 1.7 * rnd(k, 6); S.push(rnd(k, 1), rnd(k, 2), rnd(k, 3), 1); P.push(sx * F0 + Math.cos(a) * r, 0.25, sz * F0 + sin(a) * r); }
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4)); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 3)); g.instanceCount = k; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 56);
  const col = () => ({ value: new THREE.Color() }), U = { uT: { value: 0 }, uK: { value: 0 }, uD: { value: 0 }, uF: { value: 1 }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: col(), uSkyC: col() };
  const m = new THREE.ShaderMaterial({ name: '廣場的火星和水霧', uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
attribute vec4 aS; attribute vec3 aP; uniform float uT, uK; varying vec2 vQ; varying vec4 vS; varying float vL, vN, vY; varying vec3 vW;
void main() {
  bool ms = aS.w > 0.5; float l = fract(uT * (ms ? 0.075 + 0.05 * aS.y : 0.24 + 0.34 * aS.y) + aS.x), n = floor(uT * (ms ? 0.075 + 0.05 * aS.y : 0.24 + 0.34 * aS.y) + aS.x), h = fract(sin(n * 12.99 + aS.z * 78.2) * 43758.5), a = (aS.y + h) * 6.2832; vL = l; vS = vec4(aS.xyz, aS.w); vS.y = fract(aS.y + h * 0.618); vQ = position.xy * 2.0;
  vec3 p; float s;
  if (ms) { p = vec3(cos(a) * 0.25 + l * 0.9, l * 1.25, sin(a) * 0.25 + l * 0.35); s = 1.5 + 1.9 * l + 0.7 * aS.z; }   // 水雾：慢慢鼓大、往上、被风推开
  else { float rr = 0.10 + 0.34 * aS.z; p = vec3(cos(a + l * 3.0) * rr * (0.5 + l) + l * l * (0.9 + 1.3 * h), l * (1.7 + 3.4 * aS.z), sin(a + l * 3.0) * rr * (0.5 + l) + l * l * 0.4) + vec3(sin(uT * 2.3 + aS.x * 40.0), 0.0, cos(uT * 1.9 + aS.z * 30.0)) * 0.14 * l; s = 0.013 + 0.014 * h; }   // 火星：打着转往上，越高越被风带走
  vW = aP + p; vY = vW.y; vec4 e = modelViewMatrix * vec4(vW, 1.0); vN = -e.z; if (!ms) s = max(s, vN * 0.0011);   // 太远的火星：不小于一个像素，换成比较暗（不会一闪一闪）
  e.xy += position.xy * (ms ? vec2(s, s * 0.72) : vec2(s, s * 1.7)); gl_Position = (!ms && uK < 0.02) ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * e; }`,
    fragmentShader: /* glsl */`
uniform float uK, uT, uD, uF; uniform vec3 uSunD, uSunC, uSkyC; varying vec2 vQ; varying vec4 vS; varying float vL, vN, vY; varying vec3 vW;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float r = dot(vQ, vQ); if (r > 1.0) discard;
  if (vS.w > 0.5) {
    float n = nz(vQ * 1.5 + vS.xy * 19.0 + vec2(uT * 0.05, -uT * 0.09)) * 0.62 + nz(vQ * 3.6 + vS.yz * 17.0 - vec2(0.0, uT * 0.15)) * 0.38, a = (1.0 - r) * (1.0 - r) * smoothstep(0.0, 0.22, vL) * (1.0 - smoothstep(0.45, 1.0, vL)) * smoothstep(0.22, 0.70, n) * 0.23 * smoothstep(0.10, 0.75, vY) * smoothstep(0.7, 2.6, vN) * uF;   // 贴着水面、贴着镜头都慢慢淡掉，不会切出一条直线
    vec3 V = normalize(cameraPosition - (vW + vec3(${f1(PZ.x)}, ${f1(PZ.y)}, ${f1(PZ.z)}))); float bk = max(-dot(V, uSunD), 0.0);
    vec3 c = uSkyC * 0.95 + uSunC * (0.13 + 0.75 * pow(bk, 4.0)) * (1.0 - 0.55 * uD) + vec3(0.10, 0.55, 0.66) * uK * uK * (1.0 - uD) * 0.42 * exp(-vY * 0.7); gl_FragColor = vec4(c * a, a);
  } else { float a = (1.0 - r) * smoothstep(0.0, 0.06, vL) * (1.0 - smoothstep(0.50, 1.0, vL)) * uK * uF * (0.55 + 0.45 * sin(uT * 9.0 + vS.x * 60.0)) * min(1.0, 14.0 / max(vN, 1.0)); gl_FragColor = vec4(mix(vec3(3.0, 1.05, 0.20), vec3(1.9, 0.36, 0.05), vL) * a, 0.0); }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const o = new THREE.Mesh(g, m); o.name = 'plaza-motes'; o.position.set(PZ.x, PZ.y, PZ.z); o.updateMatrixWorld(true); o.matrixAutoUpdate = false; o.renderOrder = 6; o.userData.noMirror = true; ctx.scene.add(o); return { o, U };
}

export function plazaAir(ctx) {
  const { scene, sun } = ctx, r = ctx.renderer, M = motes(ctx), hemi = scene.children.find((q) => q.isHemisphereLight), sd = new THREE.Vector3(), V3 = () => ({ value: new THREE.Vector3() }), col = () => ({ value: new THREE.Color() });
  const off = typeof location !== 'undefined' && /[?&]noair=1/.test(location.search); let near = 1e9, ready = false, asked = false, draws = 0, fade = 0, was = 0; const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), bs = new THREE.Sphere(new THREE.Vector3(PZ.x, PZ.y + TOP / 2, PZ.z), 62), K = new THREE.Vector4(), Ka = new THREE.Vector4(), Kb = new THREE.Vector4();
  const U = { tZ: { value: null }, tSh: { value: null }, tN: { value: null }, uI: { value: new THREE.Matrix4() }, uSM: { value: new THREE.Matrix4() }, uC: V3(), uF: V3(), uSunD: V3(), uSunC: col(), uSkyC: col(), uK: { value: new THREE.Vector4() }, uT: { value: 0 }, uAmb: { value: 0.3 }, uLamp: { value: 0 } };
  const light = () => { if (sun) { sd.copy(sun.position).sub(sun.target.position).normalize(); for (const u of [U, M.U]) { u.uSunD.value.copy(sd); u.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity / PI); } } if (hemi) for (const u of [U, M.U]) u.uSkyC.value.copy(hemi.color).multiplyScalar(hemi.intensity / PI); };
  let go = async () => {};   // 手机不做光柱：空的也要回一个 Promise，不然下面接 .catch 会报错
  if (!ctx.lo && r && ctx.compile) {
    const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null), S = new THREE.Scene(), C = new THREE.Camera(); tri.frustumCulled = false; S.add(tri);
    const pass = (name, fs, u, d = {}) => { const m = new THREE.ShaderMaterial({ uniforms: u, defines: d, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }); m.name = name; return m; };
    const mM = pass('廣場的光柱', MARCH, U, { STEPS: 26 }), BU = { t: { value: null }, tZ: U.tZ, p: { value: new THREE.Vector2() } }, mB = pass('廣場的光柱抹平', BLUR, BU), HF = { type: THREE.HalfFloatType, depthBuffer: false }, A = new THREE.WebGLRenderTarget(4, 4, HF), B = new THREE.WebGLRenderTarget(4, 4, HF), run = (m, to) => { tri.material = m; r.setRenderTarget(to); r.render(S, C); };
    go = async () => {
      const t = await new THREE.TextureLoader().loadAsync(new URL('./textures/lw_mist.jpg', import.meta.url).href); if (t.image.decode) await t.image.decode().catch(() => {}); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; r.initTexture(t); U.tN.value = t; if (sun.shadow.map) U.tSh.value = sun.shadow.map.depthTexture;
      const G = new THREE.Group(); for (const m of [mM, mB]) { const o = new THREE.Mesh(tri.geometry, m); o.frustumCulled = false; G.add(o); } await ctx.compile(G, C, S); const gl = r.getContext(); ready = [mM, mB].every((m) => { const p = r.properties.get(m).currentProgram; return !!p && gl.getProgramParameter(p.program, gl.LINK_STATUS) !== false; }); if (!ready) console.warn('廣場的光柱：这台电脑编不过，不画');   // 编不过还硬画的话，整个画面会变黑
    };
    PZ_AIR.draw = (cam, tZ, w0, h0) => {
      if (!ready || near > 210 || !sun.shadow.map || off) { fade = 0; return null; } const k = U.uK.value; if (k.x + k.y + k.z < 2e-5) return null; fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (!fr.intersectsSphere(bs)) return null; const w = max(2, w0 >> 2), h = max(2, h0 >> 2); if (A.width !== w || A.height !== h) { A.setSize(w, h); B.setSize(w, h); }
      U.tZ.value = tZ; U.uI.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.uC.value.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(U.uF.value); U.uSM.value.copy(sun.shadow.matrix); U.tSh.value = sun.shadow.map.depthTexture;   /* 影子图有两张轮流用 */
      const ac = r.autoClear, nu = r.shadowMap.needsUpdate, au = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.needsUpdate = false; r.shadowMap.autoUpdate = false;
      run(mM, A); BU.t.value = A.texture; BU.p.value.set(1 / w, 0); run(mB, B); BU.t.value = B.texture; BU.p.value.set(0, 1 / h); run(mB, A); r.autoClear = ac; r.shadowMap.needsUpdate = nu; r.shadowMap.autoUpdate = au; draws++; return A;
    };
  }
  window.__pzair = () => ({ ready, near, draws, k: U.uK.value.toArray(), lamp: U.uLamp.value });
  // t＝秒、w＝夜灯亮几成、d＝几成黄昏（慢慢换时间时一起慢慢换）、cam＝镜头
  return { mesh: M.o, U, update(t, w, d, cam) {
    near = cam ? hypot(cam.position.x - PZ.x, max(0, cam.position.y - PZ.y), cam.position.z - PZ.z) : 1e9; if (near < 900 && !asked && window.__mapReady) { asked = true; go().catch((e) => console.warn('廣場的光柱', e)); }
    const z = cam ? near * Math.min(1, 1.732 / cam.projectionMatrix.elements[5]) : near; M.o.visible = z < 190; if (near > 260 && !M.o.visible) { was = t; return; } light();
    M.U.uT.value = U.uT.value = t % 3600; M.U.uK.value = w; M.U.uD.value = d; M.U.uF.value = 1 - Math.min(1, max(0, (z - 140) / 50));
    // 白天＝[w 0, d 0]、黄昏＝[0.55, 1]、夜里＝[1, 0]：照这两个数字混，换时间才不会跳
    const kn = max(0, Math.min(1, w - 0.55 * d)), kd = Math.min(1, d), k0 = max(0, 1 - kn - kd); K.fromArray(LOOK.day).multiplyScalar(k0).add(Ka.fromArray(LOOK.dusk).multiplyScalar(kd)).add(Kb.fromArray(LOOK.night).multiplyScalar(kn)); U.uAmb.value = LOOK.day[4] * k0 + LOOK.dusk[4] * kd + LOOK.night[4] * kn; U.uLamp.value = w;
    fade = Math.min(1, fade + max(0, Math.min(0.1, t - was)) * 0.8); was = t; const f = fade * (1 - Math.min(1, max(0, (near - 150) / 55))); U.uK.value.set(K.x * f, K.y * f, K.z * f, K.w);   // 走近慢慢浮出来，走远慢慢淡掉
  } };
}
