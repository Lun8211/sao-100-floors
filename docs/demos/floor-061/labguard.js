// labguard.js — 迷宮塔大门前两尊 25 米高的守门骑士石像（2026-12-26）
//   · 形状：Blender 里一片片盔甲砌起来、披风用布料模拟，融成一整块再雕石缝、缺角、裂纹（isle_src/bake/lg_form.py → lg_cloth.py → lg_detail.py），再减面（lg_low.py、lg_far.py）、打包（lg_pack.py）
//   · data/lg_mesh.bin 一份形状三种粗细（近、120 米外、500 米外）；textures/lg_n.webp 红绿＝凹凸、蓝＝看得到几成天空（开根号存）
//   · 两尊共用一份：一尊照镜子（左右翻），一左一右对称；两尊＝两次叫画
//   · 石头照 labtower.js 的 towerMaterial：同一个底色、水痕、灰、青苔、贴近时同一种石头颗粒，站在塔旁边才像同一座采石场来的
import { floorFetch } from './files.js';
import * as THREE from 'three';
import { GUARD, at } from './labplan.js';
import { COURT_FIRES } from './labcourt.js';
import * as LF from './lodfade.js';   // 换远近模型时慢慢渐变

const { atan2, cos, floor, hypot, max, min, sin } = Math, F = (q) => { const s = String(+(+q).toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };
const NEAR = 130, FAR = 900, UV_M = 34.0;   // 换粗细的距离；贴图一整张大约是几米（贴颗粒用）

const HEAD = /* glsl */`
varying vec3 vTkP, vGp; varying vec2 vGu; uniform sampler2D tGn, tNz, u_faceD, u_faceN; uniform float uBase; uniform vec3 uFire, uFireP[ 4 ];
float gA = 1.0, gRg = 0.93, gGr = 0.0; vec2 gDx, gDy; vec3 gN = vec3(0.0, 0.0, 1.0);
float gHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 gTurn(vec3 eye, vec3 N, vec3 b) { vec3 q0 = dFdx(eye), q1 = dFdy(eye), q1p = cross(q1, N), q0p = cross(N, q0), T = q1p * gDx.x + q0p * gDy.x, B = q1p * gDx.y + q0p * gDy.y; float d = max(dot(T, T), dot(B, B)); return d < 1e-20 ? N : normalize((T * b.x + B * b.y) * inversesqrt(d) + N * b.z); }   // 跟烤图时（lg_pack.py）同一条公式
`;
// 接得起来的噪音小图（64 格一轮；第四格是两倍密的），写法跟 labtower.js 的一样
function noiseMap() {
  let s0 = 77; const rnd = () => { s0 = (s0 + 0x6D2B79F5) | 0; let t = Math.imul(s0 ^ (s0 >>> 15), 1 | s0); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const n = 256, c = 64, D = new Uint8Array(n * n * 4), q = [0, 1, 2, 3].map(() => Float32Array.from({ length: c * c }, rnd)), mix = (a, b, t) => a + (b - a) * t;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 4; k++) { const f = k === 3 ? 2 : 1, u = (x * c * f) / n, v = (y * c * f) / n, i = floor(u), j = floor(v), a = u - i, b = v - j, e = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), g = (p, r) => q[k][((r % c) * c) + (p % c)]; D[(y * n + x) * 4 + k] = 255 * mix(mix(g(i, j), g(i + 1, j), e), mix(g(i, j + 1), g(i + 1, j + 1), e), t); }
  const t = new THREE.DataTexture(D, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
function guardMaterial({ TK, lo }, tGn, uFire) {
  const tNz = noiseMap();
  const m = new THREE.MeshStandardMaterial({ color: '#CCC0AB', roughness: 0.93, metalness: 0 }); m.name = '守門石像';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TK.uni('face'), { tGn: { value: tGn }, tNz: { value: tNz }, uBase: { value: GUARD.y }, uFire, uFireP: { value: COURT_FIRES.slice(0, 4).map(([s, y, t]) => { const [x, z] = at(s, t); return new THREE.Vector3(x, y + 3.2, z); }) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTkP, vGp; varying vec2 vGu;').replace('#include <project_vertex>', '#include <project_vertex>\nvTkP = (modelMatrix * vec4(transformed, 1.0)).xyz; vGp = transformed; vGu = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{ gDx = dFdx(vGu); gDy = dFdy(vGu); vec3 tx = texture2D(tGn, vGu).rgb; gN.xy = tx.xy * 2.0 - 1.0; gN.z = sqrt(max(0.05, 1.0 - dot(gN.xy, gN.xy))); gA = tx.b * tx.b;
  float hy = vTkP.y - uBase, px = max(length(gDx), length(gDy)) * ${F(UV_M)}; vec3 Nw = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); float up = smoothstep(0.30, 0.8, Nw.y), low = 0.0;
  vec2 pw = vec2(dot(vTkP.xz, vec2(0.83, 0.56)), hy); vec4 na = texture2D(tNz, pw * vec2(1.7, 0.10) / 64.0 + 0.14), nb = texture2D(tNz, (vTkP.xz * 1.1 + vTkP.y * vec2(0.71, 0.93)) / 64.0), nc = texture2D(tNz, pw * vec2(0.21, 0.15) / 64.0 + 0.37); float n1 = nc.r, n2 = na.g, n3 = nb.r, n4 = nb.a;   // 三次查图就有七种噪音（现场算要慢一倍）
  vec3 al = vec3(0.86, 0.835, 0.785);   // 塔的石墙有石缝、有深有浅，平均起来比底色暗一点、暖一点；照拍出来的颜色对的
  low = 1.0 - smoothstep(0.0, 4.5, hy + (nc.g - 0.5) * 3.0);
  // 一层层巨石：每一层深浅、冷暖差一点点
  float row = floor((hy - 1.2) / 1.9); float r1 = gHash(vec2(row, 3.7)), r2 = gHash(vec2(row + floor(nc.b * 3.0), 9.1)); al *= 0.90 + 0.18 * r1; al *= mix(vec3(0.975, 0.997, 1.02), vec3(1.025, 1.0, 0.955), r2);
  ${lo ? '' : `if (px < 0.05) { float T = 1.9, w = 0.62 * (1.0 - smoothstep(0.012, 0.05, px)); vec2 q = vGu * ${F(UV_M)} / T, dx = gDx * ${F(UV_M)} / T, dy = gDy * ${F(UV_M)} / T; vec3 d = textureGrad(u_faceD, q, dx, dy).rgb, n = textureGrad(u_faceN, q, dx, dy).rgb; al *= mix(vec3(1.0), vec3(dot(d, vec3(0.3, 0.6, 0.1)) / 0.2958), w * 0.8); gN.xy += (n.xy * 2.0 - 1.0) * w * 0.7; gN = normalize(gN); }   // 贴近看：加一层石头的颗粒`}
  al *= 0.82 + 0.26 * n1; al *= mix(vec3(1.0), vec3(1.02, 1.0, 0.965), n3);
  float shade = smoothstep(0.80, 0.30, gA), run = smoothstep(0.50, 0.82, n2 * 0.80 + shade * 0.26) * (1.0 - up); al *= mix(vec3(1.0), vec3(0.50, 0.505, 0.50), run * 0.72);   // 从肩甲、手肘、披风的褶子往下流的黑水痕
  al *= mix(vec3(1.0), vec3(1.15, 1.14, 1.10), smoothstep(0.72, 0.9, na.b) * (1.0 - up) * 0.55);   // 几道石灰白
  al *= 1.0 - 0.26 * low * (0.5 + n3); al *= mix(vec3(1.0), vec3(0.64, 0.625, 0.59), smoothstep(0.52, 0.06, gA));   // 角落积的灰
  float edge = clamp(length(gN.xy) - 0.35, 0.0, 1.0); al *= 1.0 + 0.10 * edge * up;
  float moss = smoothstep(0.54, 0.74, n3 * 0.40 + n4 * 0.30 + 0.40 * up + 0.24 * low * (0.4 + 0.6 * n2) + 0.12 * smoothstep(0.7, 0.2, gA) - 0.05) * smoothstep(-0.5, 0.05, Nw.y) * (1.0 - 0.75 * smoothstep(20.5, 22.5, hy));   // 肩上、脚边、布褶子里；头盔上只留一点点
  gRg = 0.93 + 0.05 * moss; diffuseColor.rgb *= al; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.075, 0.095, 0.030), vec3(0.150, 0.165, 0.055), n4), moss * 0.80); diffuseColor.rgb *= mix(0.30, 1.0, smoothstep(0.0, 0.035, gA)); gGr = 0.16 * smoothstep(16.0, 0.0, hy) + 0.05; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRg;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = gTurn(-vViewPosition, normal, gN);')
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
{ float a = clamp(gA * 1.08 + 0.03, 0.0, 1.0); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= a * a; reflectedLight.directDiffuse *= mix(0.72, 1.0, smoothstep(0.05, 0.4, a));
#if NUM_DIR_LIGHTS > 0
  float sy = max(0.0, dot(directionalLights[ 0 ].direction, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseColor) * directionalLights[ 0 ].color * vec3(0.27, 0.262, 0.232) * (sy * gGr * a * 1.15);   // 晒亮的广场把光弹上来
#endif
  if (uFire.r > 0.0) { vec3 Nf = normalize((vec4(normal, 0.0) * viewMatrix).xyz); for (int i = 0; i < 4; i++) { vec3 p = uFireP[ i ] - vTkP; float d2 = dot(p, p); reflectedLight.directDiffuse += diffuseColor.rgb * uFire * (i < 2 ? 0.8 : 0.6) * (max(0.0, dot(Nf, p * inversesqrt(d2)) * 0.85 + 0.15) / (1.0 + d2 * 0.0055 + d2 * d2 * 5.0e-6)) * a; } }   // 大台阶两头的火盆：黄昏、夜里从脚下往上照（跟塔门口那两盏同一种算法，照得远一点，才照得到脸）
}`);
  };
  m.shadowSide = THREE.DoubleSide; m.customProgramCacheKey = () => 'labguard-3' + (lo ? 'l' : ''); return m;
}

export function buildLabGuard(ctx) {
  const { scene, camera, renderer, nightLit, lo, half } = ctx, BASE = new URL('./textures/', import.meta.url).href, solids = [], S = [], [ox, oz] = at(0, 0), [s1, s2] = at(1, 0), [t1, t2] = at(0, 1), ux = s1 - ox, uz = s2 - oz, vx = t1 - ox, vz = t2 - oz;
  for (const q of [1, -1]) {   // 脸朝城、往中间转一点点；照镜子的那一尊 x 翻过来
    const [x, z] = at(GUARD.s, q * GUARD.t), dx = ux * cos(GUARD.yaw) - q * vx * sin(GUARD.yaw), dz = uz * cos(GUARD.yaw) - q * vz * sin(GUARD.yaw), yaw = atan2(dx, dz); S.push({ q, x, z, yaw }); solids.push({ x, z, r: hypot(8.4, 9) / 2, h: { x, z, w: 9, d: 8.4, yaw: atan2(dz, dx), top: GUARD.y + 25 } });
  }
  let G = null, g0 = 0; const uFire = { value: new THREE.Color(0, 0, 0) }, W = { day: 0, dusk: 0.45, night: 1 }, info = window.__labguard = { near: null, lod: [-1, -1] };
  ctx.near(1500, async () => {
    const T0 = performance.now(), rest = () => new Promise((r) => (document.hidden ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))));
    const [buf, tex] = await Promise.all([floorFetch(new URL('./data/lg_mesh.bin', import.meta.url).href).then((r) => { if (!r.ok) throw new Error('lg_mesh.bin ' + r.status); return r.arrayBuffer(); }), new Promise((ok, no) => { const t = new THREE.TextureLoader().load(BASE + 'lg_n.webp', () => ok(t), undefined, () => no(new Error('lg_n.webp'))); t.flipY = false; })]);
    tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = lo ? 2 : 8; if (half && tex.image.width > 1024) { const c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').drawImage(tex.image, 0, 0, 1024, 1024); tex.image = c; } tex.needsUpdate = true; await rest(); renderer.initTexture(tex); await rest();
    const [nv, ...ni] = new Uint32Array(buf, 0, 4); let o = 32; const pos = new Int16Array(buf, o, nv * 3); o += nv * 6; const uv = new THREE.BufferAttribute(new Uint16Array(buf, o, nv * 2), 2, true); o += nv * 4;
    const nn = ni[0] + ni[1] + ni[2], ix = new Uint16Array(buf, o, nn), nor = new Int8Array(buf, o + nn * 2, nv * 3), P = new THREE.BufferAttribute(new Float32Array(nv * 3), 3); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) P.array[i * 3 + k] = pos[i * 3 + k] * (26 / 32767);
    const ball = new THREE.Sphere(new THREE.Vector3(0, 12.5, 0), 14.2), box = new THREE.Box3(new THREE.Vector3(-4.9, 0, -4.7), new THREE.Vector3(4.9, 25.2, 4.7)), N = new THREE.BufferAttribute(new Int8Array(nv * 4), 4, true); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) N.array[i * 4 + k] = nor[i * 3 + k]; const I = new THREE.BufferAttribute(ix.slice(), 1), g = new THREE.Group(); g.name = 'labguard';
    const mat = nightLit(guardMaterial(ctx, tex, uFire)), start = [0, ni[0], ni[0] + ni[1]];
    for (const q of S) { const e = new THREE.BufferGeometry(); e.setAttribute('position', P); e.setAttribute('normal', N); e.setAttribute('uv', uv); e.setIndex(I); e.boundingSphere = ball.clone(); e.boundingBox = box.clone(); const m = new THREE.Mesh(e, mat); m.name = 'labguard-' + (q.q > 0 ? 'n' : 's'); m.position.set(q.x, GUARD.y, q.z); m.rotation.y = q.yaw; m.scale.x = q.q; m.updateMatrixWorld(true); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.userData.noMirror = true; q.lod = (k) => { if (k === q.k) return; q.k = k; LF.range(m, start[k], ni[k]); ctx.dirty(); }; q.lod(2); g.add(m); q.m = m; }
    await ctx.compile(g);   // 塔和回廊都不接共用天光（自己有烤好的明暗），石像也不接，阴影那面的颜色才一样
    await rest(); for (const m of g.children) { let w = true; m.frustumCulled = false; m.onAfterRender = () => { if (w) { w = false; m.frustumCulled = true; } }; }   /* 先画一次，再照平常那样看不到就不画 */ scene.add(g); G = g; info.show = (v) => { g.visible = v; }; info.near = { tri: ni.map((n) => n / 3), nv, all: floor(performance.now() - T0) }; ctx.dirty();
  });
  return { solids, update(dt, t, d) {
    if (!G || d > 1700) return; g0 += ((W[ctx.time ? ctx.time() : 'day'] || 0) - g0) * min(1, dt * 1.6); const fl = g0 * (0.92 + 0.05 * sin(t * 7.3) + 0.04 * sin(t * 12.7 + 1.3)) * 0.74; uFire.value.setRGB(fl, 0.58 * fl, 0.28 * fl); /* 比火焰本身淡一点：太橘的话，照到远一点的石头会变成暗红色 */ const c = camera.position; S.forEach((q, i) => { const l = hypot(c.x - q.x, c.y - GUARD.y - 12, c.z - q.z), f = q.k === 0 ? 1.06 : 1, e = q.k === 1 ? 1.06 : 1, k = l < NEAR * f ? 0 : l < FAR * e ? 1 : 2; q.lod(lo ? max(1, k) : k); info.lod[i] = q.k; });
  } };
}
