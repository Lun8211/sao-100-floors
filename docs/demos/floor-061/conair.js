// conair.js — 第 61 层 針葉島的空气（2026-12-27 整座重做）
//   林子里一道道光柱、湾面上贴着水的薄雾、瀑布脚的水气，都是真的「光打在雾里」：画完场景以后，每个点沿着视线走十几步，
//   每一步问太阳的影子图「这里照不照得到」→ 树冠、山壁挡住的地方自然切出一道一道，树在哪、光柱就在哪，太阳换位置也跟着换
//   哪里有多少雾＝textures/cn_air.png（isle_src/bake/con_floor.py 算好，256×256）：R＝地多高、G＝树冠多密、B＝湾里的水面、A＝瀑布的水气
//   只画四分之一大小（雾本来就糊）再照远近放大回去；离岛 430 米外、镜头很高的时候整个不算
import * as THREE from 'three';
import { CI } from './conplan.js';

const X0 = 732, Z0 = -414, W = 348, R = 212, TOP = 112, { max, floor } = Math, f1 = (v) => { const q = String(+(+v).toFixed(5)); return /[.e]/.test(q) ? q : q + '.0'; };
// 各时段：林子里的雾、湾面的雾、水气各多浓；光柱多亮、四面八方的光多亮
const LOOK = { day: [0.0062, 0.030, 0.030, 1.0, 0.55], dusk: [0.0085, 0.060, 0.034, 1.15, 0.6], night: [0.0070, 0.075, 0.034, 1.5, 0.5] };
const VS = 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const MARCH = /* glsl */`
varying vec2 v; uniform highp sampler2D tZ; uniform highp sampler2DShadow tSh; uniform sampler2D tA, tN; uniform mat4 uI, uSM; uniform vec3 uC, uF, uSunD, uSunC, uSkyC; uniform vec4 uK; uniform float uT, uAmb, uJ;
void main() {
  vec4 q = uI * vec4(v * 2.0 - 1.0, 1.0, 1.0); vec3 d = normalize(q.xyz / q.w - uC); float L = -textureLod(tZ, v, 0.0).r / max(dot(d, uF), 1e-3);
  vec2 o = uC.xz - vec2(${f1(CI.x)}, ${f1(CI.z)}); float a = dot(d.xz, d.xz) + 1e-6, b = dot(o, d.xz), c = dot(o, o) - ${f1(R * R)}, D = b * b - a * c; if (D <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  D = sqrt(D); float t0 = max(0.0, (-b - D) / a), t1 = min(L, (-b + D) / a), iy = 1.0 / (abs(d.y) < 1e-4 ? 1e-4 : d.y), y0 = (-0.3 - uC.y) * iy, y1 = (${f1(TOP)} - uC.y) * iy; t0 = max(t0, min(y0, y1)); t1 = min(min(t1, max(y0, y1)), t0 + 300.0); if (t1 <= t0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uJ * 5.588238, vec2(0.06711056, 0.00583715)))), T = 1.0, tp = t0, mu = dot(d, uSunD), ph = 0.20 + 0.40 * pow(max(0.0, 0.5 + 0.5 * mu), 2.0) + 1.10 * pow(max(0.0, mu), 6.0); vec3 I = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    float u = (float(i) + j) / float(STEPS), t = t0 + (t1 - t0) * u * sqrt(u), dt = t - tp; tp = t; vec3 X = uC + d * t; vec4 m = textureLod(tA, (X.xz - vec2(${f1(X0)}, ${f1(Z0)})) / ${f1(W)}, 0.0); float h = X.y - m.r * 102.0; if (h < -1.5) continue;
    float n1 = textureLod(tN, X.xz * 0.011 + vec2(uT * 0.0016 + X.y * 0.006, -uT * 0.0011), 2.0).r, n2 = textureLod(tN, X.xz * 0.027 + vec2(-uT * 0.0030, uT * 0.0021 + X.y * 0.03), 2.0).g, up = max(h, 0.0);
    float de = uK.x * m.g * exp(-up / 19.0) * (0.35 + 1.5 * smoothstep(0.25, 0.75, n1 * 0.65 + n2 * 0.35)) + uK.y * m.b * exp(-max(X.y, 0.0) / 1.7) * smoothstep(0.34, 0.74, n1 * 0.55 + n2 * 0.45) + uK.z * m.a * exp(-up / 8.0) * (0.5 + n2);
    if (de < 1e-5) continue; vec4 s = uSM * vec4(X, 1.0); float sh = 1.0; if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) sh = texture(tSh, vec3(s.xy, s.z - 0.0004));
    I += (uSunC * (sh * ph * uK.w) + uSkyC * (uAmb * (1.0 - 0.55 * m.g * exp(-up / 24.0)))) * (T * de * dt); T *= exp(-de * dt);
  }
  gl_FragColor = vec4(I, T);
}`;
// 抹掉颗粒：只跟差不多远的邻居平均
const BLUR = /* glsl */`varying vec2 v; uniform sampler2D t; uniform highp sampler2D tZ; uniform vec2 p; void main() { float z = textureLod(tZ, v, 0.0).r; vec4 s = textureLod(t, v, 0.0) * 0.28; float w = 0.28; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = v + p * float(i); float k = (0.22 - 0.04 * abs(float(i))) * exp(-abs(textureLod(tZ, q, 0.0).r - z) / (0.8 - 0.06 * max(z, -4000.0))); s += textureLod(t, q, 0.0) * k; w += k; } gl_FragColor = s / w; }`;
// 合成那一支（map.js）里用的：四个小格子里挑远近跟自己差不多的
export const CON_AIR = {
  DECL: /* glsl */`uniform sampler2D tAir; uniform float uAir; uniform vec2 uAirP;
    vec4 airUp(vec2 uv) { float d = -texture2D(tZ, uv).r; vec2 g = uv / uAirP - 0.5, f = fract(g), o = (floor(g) + 0.5) * uAirP; vec4 s = vec4(0.0); float w = 1e-5; for (int i = 0; i < 4; i++) { vec2 e = vec2(float(i & 1), float(i >> 1)), q = o + e * uAirP; float k = (abs(e.x - 1.0 + f.x) + 0.01) * (abs(e.y - 1.0 + f.y) + 0.01) * (0.002 + exp(-abs(-texture2D(tZ, q).r - d) / (0.5 + 0.05 * min(d, 9000.0)))); s += texture2D(tAir, q) * k; w += k; } return s / w; }`,
  draw: () => null,
};

export function buildConAir(ctx) {
  const { scene, camera, renderer: r, sun, lo } = ctx; if (lo) return { solids: [], update() {} };   // 手机不做：它连后期那几道都省着用
  const hemi = scene.children.find((o) => o.isHemisphereLight), V3 = () => ({ value: new THREE.Vector3() }), col = () => ({ value: new THREE.Color() }), U = { tZ: { value: null }, tSh: { value: null }, tA: { value: null }, tN: { value: null }, uI: { value: new THREE.Matrix4() }, uSM: { value: new THREE.Matrix4() }, uC: V3(), uF: V3(), uSunD: V3(), uSunC: col(), uSkyC: col(), uK: { value: new THREE.Vector4() }, uT: { value: 0 }, uAmb: { value: 0.5 }, uJ: { value: 0 } };
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null), S = new THREE.Scene(), C = new THREE.Camera(); tri.frustumCulled = false; S.add(tri);
  const pass = (name, fs, u, d = {}) => { const m = new THREE.ShaderMaterial({ uniforms: u, defines: d, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }); m.name = name; return m; };
  const mM = pass('針葉島的雾光', MARCH, U, { STEPS: 18 }), BU = { t: { value: null }, tZ: U.tZ, p: { value: new THREE.Vector2() } }, mB = pass('針葉島的雾光抹平', BLUR, BU), HF = { type: THREE.HalfFloatType, depthBuffer: false }, A = new THREE.WebGLRenderTarget(4, 4, HF), B = new THREE.WebGLRenderTarget(4, 4, HF), run = (m, to) => { tri.material = m; r.setRenderTarget(to); r.render(S, C); };
  let ready = false, near = 1e9, draws = 0, day = ''; const K = new THREE.Vector4(), v = new THREE.Vector3();
  ctx.near(700, async () => {
    const L = new THREE.TextureLoader(), url = (n) => new URL('./textures/' + n, import.meta.url).href, load = async (n) => { const t = await L.loadAsync(url(n)); if (t.image.decode) await t.image.decode().catch(() => {}); t.colorSpace = THREE.NoColorSpace; t.flipY = false; return t; }, [a, n] = await Promise.all([load('cn_air.png'), load('lw_mist.jpg')]);
    a.generateMipmaps = false; a.minFilter = THREE.LinearFilter; a.premultiplyAlpha = false; n.wrapS = n.wrapT = THREE.RepeatWrapping; r.initTexture(a); r.initTexture(n); U.tA.value = a; U.tN.value = n; U.tSh.value = sun.shadow.map.depthTexture;
    const G = new THREE.Group(); for (const m of [mM, mB]) { const o = new THREE.Mesh(tri.geometry, m); o.frustumCulled = false; G.add(o); } await ctx.compile(G, C, S); /* 照真的画的那个小场景编：那里没有灯，跟大场景编出来的不是同一支 */ ready = true;
  });
  // 后期那一段叫的（map.js 的 effect.render）：tZ＝离镜头几米那张小图；回传雾光（rgb＝加上去的光、a＝后面的东西剩几成），没有就 null
  CON_AIR.draw = (cam, tZ, w0, h0) => {
    if (!ready || near > 430 || cam.position.y > 260 || !sun.shadow.map) return null; const w = max(2, w0 >> 2), h = max(2, h0 >> 2); if (A.width !== w || A.height !== h) { A.setSize(w, h); B.setSize(w, h); }
    U.tZ.value = tZ; U.uI.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.uC.value.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(U.uF.value); U.uSM.value.copy(sun.shadow.matrix); U.tSh.value = sun.shadow.map.depthTexture;   /* 影子图有两张轮流用 */ v.copy(sun.position).sub(sun.target.position).normalize(); U.uSunD.value.copy(v);
    const ac = r.autoClear, nu = r.shadowMap.needsUpdate, au = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.needsUpdate = false; r.shadowMap.autoUpdate = false;
    run(mM, A); BU.t.value = A.texture; BU.p.value.set(1 / w, 0); run(mB, B); BU.t.value = B.texture; BU.p.value.set(0, 1 / h); run(mB, A); r.autoClear = ac; r.shadowMap.needsUpdate = nu; r.shadowMap.autoUpdate = au; draws++; return A;
  };
  window.__conair = () => ({ ready, near, draws, size: [A.width, A.height], k: U.uK.value.toArray() });
  return {
    solids: [],
    update(dt, t, d) {
      near = d; if (d > 460 || !ready) return; U.uT.value = t % 7200; const n = ctx.time(), L = LOOK[n] || LOOK.day, k = day ? 1 - Math.exp(-dt * 1.6) : 1; day = n; K.set(L[0], L[1], L[2], L[3]); U.uK.value.lerp(K, k); U.uAmb.value += (L[4] - U.uAmb.value) * k;
      U.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI); if (hemi) U.uSkyC.value.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI);
    },
  };
}
void floor;
