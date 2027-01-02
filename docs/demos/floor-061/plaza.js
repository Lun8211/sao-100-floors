// plaza.js — 第 61 层 转移门广场：把砌好的石头、地面立起来（2026-12-28 整座重做）
//   图纸 plazaplan.js；大门 pzgate.js、弯拱廊 pzarc.js、转移石台 pzmon.js、石台底下的大圆坛 pztp.js、码头和边石 pzquay.js（石匠工具 pzkit.js，在 plazakit.js 合在一起）；石头材质 pzstone.js、地面 pzfloor.js
//   全部石头一次画完（一种材质）；照远近换三级、湖面倒影用中间那级；明暗是事先烤好的（isle_src/bake/pz_export.mjs → pz_bake.py，🔴 改了形状要重烤）
import { lowOf } from './rockpile.js';
import * as THREE from 'three';
import { DAIS, GRAND, PZ, QY, inPool } from './plazaplan.js';
import { plazaGeo } from './plazakit.js';
import { plazaStone } from './pzstone.js';
import { plazaFloor } from './pzfloor.js';
import { plazaWater } from './pzwater.js';
import { plazaAir } from './pzair.js';   // 拱洞的光柱、火星、水雾
import * as LF from './lodfade.js';   // 换远近模型时慢慢渐变

// 夜里圆坛最底下那道缝漏到广场地上的一圈青光（其他的光在石头材质里算：pzstone.js 的「圆坛夜里的光」）；放进夜灯那一组，跟着它一起变亮变暗
function gateGlow() {
  const U = { uGain: { value: 1 }, uT: { value: 0 } }, r0 = DAIS.ra - 0.03, r1 = r0 + 1.1, g = new THREE.RingGeometry(r0, r1, 128, 1).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vQ; void main() { vQ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vQ; uniform float uGain, uT;
void main() { float r = length(vQ), a = atan(vQ.y, vQ.x), d = r - ${r0.toFixed(3)}, f = 0.10 + 0.50 * smoothstep(-0.9, 1.2, 0.8 * sin(a * 5.0 + uT * 0.05) + 0.6 * sin(a * 13.0 - uT * 0.04)), h = 0.12 / (d * d * 6.0 + 0.16) * 0.12 * (1.0 - smoothstep(0.5, 1.08, d)); gl_FragColor = vec4(vec3(0.14, 0.48, 0.66) * (h * f * uGain * (1.0 + 0.7 * smoothstep(0.6, 1.0, uGain))), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const o = new THREE.Mesh(g, m); o.name = 'plaza-gate-glow'; o.position.set(PZ.x, PZ.y + 0.035, PZ.z); o.updateMatrixWorld(true); o.renderOrder = 3; return { o, U };
}
// 水面荡开的波纹：人在池边每走一步推一圈，偶尔有花瓣掉下来点一圈；脚步 9 圈、花瓣 3 圈各自轮流用（地面着色器的 uRp）
function ripples(V) {
  let at = 0, af = 0, lx = 1e9, lz = 0, lt = -9, ld = 0;
  return (t, dt, hero, cam) => {
    if (hero) {
      const x = hero.x - PZ.x, z = hero.z - PZ.z, m = Math.hypot(x - lx, z - lz);
      if (m > 0.62 && (t < lt || t - lt > 0.30)) { if (m < 4 && hero.y < PZ.y + 1.2) find: for (const r of [0.55, 0.85, 1.15, 1.45, 1.75]) for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (inPool(u, v)) { V[at].set(u + Math.cos(a) * 0.55, v + Math.sin(a) * 0.55, t, 1.25 - 0.40 * r); at = (at + 1) % 9; break find; } } lx = x; lz = z; lt = t; }
    }
    if ((ld -= dt) < 0 && cam) { ld = 0.7 + Math.random() * 1.1; const a = Math.random() * Math.PI * 2, r = GRAND.pool.r0 + 1 + Math.random() * (GRAND.pool.r1 - GRAND.pool.r0 - 2), u = Math.cos(a) * r, v = Math.sin(a) * r; if (inPool(u, v) && Math.hypot(cam.position.x - PZ.x - u, cam.position.z - PZ.z - v) < 32) { V[9 + af].set(u, v, t, 0.28 + Math.random() * 0.22); af = (af + 1) % 3; } }
  };
}
export function buildPlaza(ctx) {
  const { scene, geo } = ctx, G = geo || plazaGeo(), S = plazaStone(ctx), F = plazaFloor(ctx);
  const mesh = (R, name) => { const g = new THREE.BufferGeometry(), A = (n, a, s, k) => g.setAttribute(n, new THREE.BufferAttribute(a, s, k)); A('position', R.P, 3, false); A('normal', R.N, 4, true); A('aU', R.U, 2, false); A('aL', R.L, 2, true); A('aK', R.K, 4, true); g.setIndex(new THREE.BufferAttribute(R.I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); const o = new THREE.Mesh(g, S.mat); o.name = name; o.position.set(PZ.x, 0, PZ.z); o.updateMatrixWorld(true); o.receiveShadow = true; return o; };
  const LV = G.map((g, i) => mesh(g, ['plaza-stone', 'plaza-mid', 'plaza-far'][i])), [stone, mid, far] = LV; for (const o of LV) o.castShadow = true; for (const o of [mid, far]) { o.visible = false; o.userData.farLod = true; }   /* 影子：现在画哪一级，就由哪一级投 */ scene.add(...LV);
  lowOf(ctx.CUT, far, ctx.camera, { errs: [0.6, 1.6], dist: [900, 1900], tag: 'aK' });   // 几公里外（一个像素一两米）再省两级：站在东边的小岛，画面和倒影各少三万多个三角形（2026-12-29）
  if (ctx.pass) { const o = new THREE.Mesh(mid.geometry, S.mat); o.name = 'plaza-mirror'; o.position.copy(mid.position); o.updateMatrixWorld(true); o.userData.farLod = true; scene.add(o); ctx.pass.swap('m', [stone, mid], o); }   // 湖面倒影：那张图只有三分之一大，又被水波揉糊
  // 水底下的石墩：边石砌到水面下一米半就停，再往下只看得到一片暗影，用一圈筒和一个方盒接到湖底
  { const m = new THREE.MeshStandardMaterial({ color: '#5F574B', roughness: 0.95 }), a = new THREE.Mesh(new THREE.CylinderGeometry(PZ.r - 0.55, PZ.r + 0.6, 7, 96, 1, true), m), b = new THREE.Mesh(new THREE.BoxGeometry(QY.len - 0.7, 7, QY.w - 0.9), m); a.position.set(PZ.x, -4.9, PZ.z); b.position.set(QY.x0 + QY.len / 2, -4.9, PZ.z); for (const o of [a, b]) { o.receiveShadow = true; o.updateMatrixWorld(true); o.matrixAutoUpdate = false; scene.add(o); } a.name = 'plaza-foot'; b.name = 'quay-foot'; }
  if (F.mesh) { F.mesh.renderOrder = 1; scene.add(F.mesh); }   // 地面最后画：被石头挡住的那些就不用算（地面的反光比较花时间）
  let t0 = 0, clock = 0; const W = plazaWater(ctx), Q = gateGlow(), AIR = plazaAir(ctx), RIP = F.uniforms && F.uniforms.uRp ? ripples(F.uniforms.uRp.value) : null, P = { stone, mid, far, floor: F.mesh, water: W.mesh, motes: AIR.mesh, air: AIR, FU: F.uniforms, glow: Q.o, lv: 0, ok: false, U: S.U, ready: Promise.all([S.ready, F.ready]).then(() => { P.ok = true; }), update(now, cam, hero = null) {   // hero＝角色脚底在哪（没显示＝null）
      if (cam) { const d = Math.hypot(cam.position.x - PZ.x, cam.position.y, cam.position.z - PZ.z) * Math.min(1, 1.732 / cam.projectionMatrix.elements[5]), k = (n, r) => d < r * (P.lv <= n ? 1 : 0.94), n = k(0, 220) ? 0 : k(1, 1200) ? 1 : 2; if (n !== P.lv) { P.lv = n; LV.forEach((o, i) => LF.show(o, i === n)); ctx.dirty(); } }   // 换回细的要再走近一点（在交界上来回走不会一直换）；镜头拉近几倍也算
      const dt = Math.min(0.1, (now - t0) / 1000); t0 = now; clock += dt; Q.U.uT.value = clock; const [w, d] = ctx.lamps(); S.update(w, d, clock); if (F.update) F.update(clock, w, d); W.update(clock, w, d, cam); AIR.update(clock, w, d, cam); if (RIP) RIP(clock % 3600, dt, hero, cam); }, tris: () => G.map((g) => g.I.length / 3) }; return P;
}
