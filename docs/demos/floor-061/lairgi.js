// lairgi.js — 放招的光会照到四周、被柱子挡住、再弹到旁边（虚幻引擎叫 Lumen）（2026-12-26）
//   有灯亮的时候，每一格画面做一张小图：空气的格子（48×20×48，离原点左右前后各 190 米、高 170 米）。石头、王、水、雾上色时都来拿（lair.js 的 giAir、giLit）
//      「照不照得到」真的去追踪光线：从空气往灯走，每一步先查 SDF（离最近的石头多远）就放心走那么远；碰到柱子、树干＝影子，擦过去＝软软的半影
//   弹来弹去的光事先在电脑上算好（light/gibake.py，跟着 light/go.sh 一起重算）：灯放在一千多个地方的答案压成 12 份；这里看灯在哪、多大，把 12 份照比例加起来就好，所以很快
//   用法：const gi = buildGI({ renderer, U: 房间共用的那包, sig: 这间房的指纹 })；gi.load(await loadLairGI())；每格 gi.step([[x, y, z, 多大, 红, 绿, 蓝], …])（最亮的排前面）；gi.on；gi.want＝false 就用旧的画法；gi.mats()；gi.free()
import * as THREE from 'three';

const { min, max, log, floor } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), TX = 5, RK = 12, NX = 48, NY = 20, NZ = 48, HALF = 190, SO = [-HALF, -2, -HALF], SS = [HALF * 2, 144, HALF * 2];   // RK＝压成几份、N?＝空气的格子、TX＝空气那张图一排放几层（lair.js 的 giAir 也照这个）、SO SS＝SDF 从哪里开始、多大（HALF 跟 light/gibake.py、lair.js 的 giAir 一样，要改一起改）
const VS = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', RAY = /* glsl */`
uniform highp sampler3D tSD; uniform vec3 uCo[RK]; uniform vec4 uGL[3]; uniform vec3 uGC[3]; uniform float uB; uniform vec4 uWF;
float sweep(float l) { float x = (l - uWF.x) / uWF.y; return uWF.z <= 0.0 ? 1.0 : 1.0 + uWF.z * (x > 0.0 ? exp(-x * x * 6.0) : exp(x * 1.1)); }   // 跟 lair.js 的 giSweep 一样
float sdf(vec3 p) { return textureLod(tSD, (p - SO) / SS, 0.0).r * 32.0 - 8.0; }
// 从 P 看得到灯多少：rl＝灯看起来多大（影子边边多软）
float seen(vec3 P, vec3 X, float rl) {
  vec3 d = X - P; float D = length(d), k = rl / D, r = 1.0, t = 0.0, e = D - min(rl, D * 0.6); d /= D;
  for (int i = 0; i < STEPS; i++) { float h = sdf(P + d * t) - 0.3; r = min(r, h / max(k * t, 0.5)); if (r < -0.35 || t > e) break; t += clamp(h, 0.9, 30.0); }
  r = clamp((r + 0.35) / 1.35, 0.0, 1.0); return r * r * (3.0 - 2.0 * r); }
`;
const run2 = (n) => Array.from({ length: n }, () => new THREE.Vector3());

export function buildGI({ renderer: R, U, sig }) {
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null), S = new THREE.Scene(), C = new THREE.Camera(); tri.frustumCulled = false; S.add(tri);
  const off = { depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }, Q = { tA: { value: null }, tSD: { value: null }, uCo: { value: run2(RK) }, uGL: U.uGL, uGC: U.uGC, uWF: U.uWF, uB: { value: 1 } }, mat = (name, fs, d, vs = VS) => { const m = new THREE.ShaderMaterial({ uniforms: Q, defines: d, vertexShader: vs, fragmentShader: fs, ...off }); m.name = name; return m; };
  let D = null, H = null, ra = null, ready = false, on = false, want = true, last = '';
  const HF = { type: THREE.HalfFloatType, depthBuffer: false }, v3 = (a) => `vec3(${a.map((x) => (+x).toFixed(5)).join(', ')})`;
  const M = (() => {
    const DEF = { RK, SO: v3(SO), SS: v3(SS) }, SUM = (t) => /* glsl */`vec3 B = vec3(0.0); for (int k = 0; k < RK / 4; k++) { vec4 u = texelFetch(${t}, ivec3(c, k), 0) * 2.0 - 1.0039; u *= abs(u); B += u.x * uCo[k * 4] + u.y * uCo[k * 4 + 1] + u.z * uCo[k * 4 + 2] + u.w * uCo[k * 4 + 3]; } B = max(B, vec3(0.0)) * uB;`;
    return {
      // 空气：格子刚好在石头里面就往外挪一点
      air: mat('反彈光：空氣', RAY + /* glsl */`uniform highp sampler2DArray tA;
void main() { ivec2 c = ivec2(gl_FragCoord.xy), g = c / ivec2(${NX}, ${NZ}); vec3 q = vec3(vec2(c - g * ivec2(${NX}, ${NZ})) + 0.5, float(g.y * ${TX} + g.x) + 0.5), P = vec3(q.x / ${NX}.0 * ${HALF * 2}.0 - ${HALF}.0, 170.0 * pow(q.z / ${NY}.0, 1.8182) + 0.02, q.y / ${NZ}.0 * ${HALF * 2}.0 - ${HALF}.0); float h = sdf(P);
  if (h < 1.4) { vec2 e = vec2(1.5, 0.0); vec3 n = vec3(sdf(P + e.xyy) - sdf(P - e.xyy), sdf(P + e.yxy) - sdf(P - e.yxy), sdf(P + e.yyx) - sdf(P - e.yyx)); float l = length(n); if (l > 1e-3) P += n / l * min(1.6 - h, 6.0); }
  vec3 E = vec3(0.0); float a = 0.0; for (int i = 0; i < 3; i++) { if (uGL[i].w <= 0.0) continue; vec3 d = uGL[i].xyz - P; vec3 k = uGC[i] / (1.0 + dot(d, d) / (uGL[i].w * uGL[i].w)); if (max(k.r, max(k.g, k.b)) < 0.004) continue; float v = seen(P, uGL[i].xyz, 0.30 * uGL[i].w); if (i == 0) a = v; else E += k * v * 0.5; }
  ${SUM('tA')} gl_FragColor = vec4(E + B, a); }`, { ...DEF, STEPS: 14 }),
    };
  })();
  const draw = (m, to) => { tri.material = m; R.setRenderTarget(to); R.render(S, C); }, guard = (fn) => { const r0 = R.getRenderTarget(), ac = R.autoClear, xr = R.xr.enabled; R.xr.enabled = false; R.autoClear = false; fn(); R.setRenderTarget(r0); R.autoClear = ac; R.xr.enabled = xr; };
  // 第一次要用的时候才跟显卡要一张图（离开房间会还回去，再进来重要）
  function prep() { if (ready) return; ra ||= new THREE.WebGLRenderTarget(NX * TX, NZ * Math.ceil(NY / TX), HF); ra.texture.name = '空氣裡的光'; U.tGA.value = ra.texture; ready = true; }
  // 灯在 (x, y, z)、多大 w → 12 个数，乘上颜色加进 uCo（四周八个格子照远近分；大小在两种中间）
  const co = new Float32Array(RK * 3), gi = (g, v) => { let i = 0; while (i < g.length - 2 && v > g[i + 1]) i++; return i + clamp((v - g[i]) / (g[i + 1] - g[i])); };
  function add(x, y, z, w, r, g, b) {
    const { GX, GY, GZ, GW, V } = H, X = gi(GX, x), Y = gi(GY, y), Z = gi(GZ, z), ix = min(floor(X), GX.length - 2), iy = min(floor(Y), GY.length - 2), iz = min(floor(Z), GZ.length - 2), fx = X - ix, fy = Y - iy, fz = Z - iz, u = clamp(log(w / GW[0]) / log(GW[1] / GW[0])), k = w < GW[0] ? (w / GW[0]) ** 2 : 1, nx = GX.length, ny = GY.length, nz = GZ.length;
    for (let e = 0; e < 16; e++) { const p = (e & 1 ? fx : 1 - fx) * (e & 2 ? fy : 1 - fy) * (e & 4 ? fz : 1 - fz) * (e & 8 ? u : 1 - u) * k; if (p < 1e-5) continue; let o = (((e >> 3) * nz + iz + ((e >> 2) & 1)) * ny + iy + ((e >> 1) & 1)) * nx + ix + (e & 1); o *= RK; for (let j = 0; j < RK; j++) { const v = V[o + j] * p; co[j * 3] += v * r; co[j * 3 + 1] += v * g; co[j * 3 + 2] += v * b; } }
  }
  return {
    get on() { return on; }, get want() { return want; }, set want(v) { want = v; last = ''; if (!v) { on = false; U.uGI.value.x = 0; } }, get ready() { return Boolean(D); }, Q,
    // d＝loadLairGI() 读到的。指纹不对＝形状改过，不能用
    load(d) {
      if (!d || d.H.sig !== sig || d.H.RK !== RK || d.H.NX !== NX || d.H.HALF !== HALF) { if (d) console.warn('反彈光跟形狀對不上（要重新跑 light/go.sh）：先用舊的畫法'); return false; } H = d.H; const { SX, SY, SZ } = H, arr = (a, w, h) => { const t = new THREE.DataArrayTexture(a, w, h, RK / 4); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
      const sd = new THREE.Data3DTexture(d.d, SX, SY, SZ); sd.format = THREE.RedFormat; sd.minFilter = sd.magFilter = THREE.LinearFilter; sd.unpackAlignment = 1; sd.needsUpdate = true; Q.tSD.value = sd; Q.tA.value = arr(d.a, NX * TX, NZ * Math.ceil(NY / TX)); D = d; return true;
    },
    step(L) {
      if (!D || !want || !L.length) { if (on) { on = false; U.uGI.value.x = 0; last = ''; } return; } const key = L.map((l) => l.map((v) => v.toFixed(3)).join()).join(';') + U.uWF.value.toArray().join(); if (on && key === last) return; last = key; prep(); co.fill(0); for (const l of L) add(...l); const c = Q.uCo.value; for (let j = 0; j < RK; j++) c[j].set(co[j * 3], co[j * 3 + 1], co[j * 3 + 2]);
      for (let i = 0; i < 3; i++) { const l = L[i]; if (l) { U.uGL.value[i].set(l[0], l[1], l[2], l[3]); U.uGC.value[i].set(l[4], l[5], l[6]); } else { U.uGL.value[i].w = 0; U.uGC.value[i].set(0, 0, 0); } }
      Q.uB.value = U.uGI.value.y; guard(() => { draw(M.air, ra); }); on = true; U.uGI.value.x = 1;
    },
    mats: () => { const g = new THREE.Group(); for (const k in M) g.add(new THREE.Mesh(tri.geometry, M[k])); return g; }, maps: () => [Q.tA.value, Q.tSD.value].filter(Boolean),
    warm() { if (!D || ready) return; for (const m of [Q.tA.value, Q.tSD.value]) R.initTexture(m); prep(); },   // 先把图传给显卡：第一次放招才不会顿一下
    free() { if (ra) ra.dispose(); for (const k of ['tA', 'tSD']) if (Q[k].value) Q[k].value.dispose(); ra = null; U.tGA.value = null; ready = on = false; last = ''; U.uGI.value.x = 0; },
  };
}
