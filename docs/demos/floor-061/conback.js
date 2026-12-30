// conback.js — 第 61 层 針葉島大木屋后面那间房（2026-12-29 层主：后面是假窗 → 做成真的房间）
//   楼下卧房＋浴桶（走得进去）、楼上阁楼（从外面高窗看得到）。形状、光在电脑上先做好（isle_src/lodge/room_c.mjs）：lb_mesh.bin、lb_l0～3.webp、lb_d0～3.webp（没有炉火那份：隔着墙照不到）；木纹布纹、反光的算法跟前厅（conhall.js）共用
//   画哪些：人在这间＝整间；人在前厅、门开着＝门里看得到的那份；人在屋外＝窗里看得到的那份
import { tiers } from './rockpile.js';
import { bitmap } from './imgcut.js';
import * as THREE from 'three';
const { abs, sign, PI } = Math, PB = new THREE.Vector3(1.2, 1.7, -4.55);   // 反射图从哪里拍
export const BZ = -3.0, inBack = (p) => abs(p.x) < 6.45 && p.z < BZ && p.z > -6.05 && p.y > 0 && p.y < 3.2;   // 在不在这间（楼下）

export async function buildBack({ renderer, base, rest, U, mats, tex2, root, hallTris, blank, dirty }) {
  const { loadGround } = await import('./groundbin.js'), url = (n) => base + n, G = await loadGround([new URL('./data/lb_mesh.bin', import.meta.url).href]); if (!G || !G.pos) throw new Error('后面房间的模型没载到');
  const M = G.meta, nv = G.pos.length / 3, D = M.DR; if (M.hall[1] !== hallTris) throw new Error('后面房间跟前厅不是同一批'); await rest();
  const P = new Float32Array(nv * 3), O = new Int16Array(nv * 2), T = new Uint16Array(nv * 4), C = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = G.pos[i * 3 + k] / 4000; C[i * 4 + k] = G.col[i * 3 + k]; } C[i * 4 + 3] = G.mat[i]; O[i * 2] = G.oct[i * 2] * 64; O[i * 2 + 1] = G.oct[i * 2 + 1] * 64; T[i * 4] = G.uv[i * 2]; T[i * 4 + 1] = G.uv[i * 2 + 1]; T[i * 4 + 2] = G.lm[i * 2]; T[i * 4 + 3] = G.lm[i * 2 + 1]; } await rest();
  const A = { position: new THREE.BufferAttribute(P, 3), aO: new THREE.BufferAttribute(O, 2, true), aT: new THREE.BufferAttribute(T, 4, true), aC: new THREE.BufferAttribute(C, 4, true) };
  // 自己的：光照图、反射图、光柱、盒子多大、门转几度；其他的（时间、灯多亮、木纹……）跟前厅同一份
  const V = { ...U, uPc: { value: PB }, tC: { value: U.tC.value }, uBo: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uBs: { value: Array.from({ length: 4 }, () => new THREE.Vector4(1, 1, 1, 1)) }, uBn: { value: 0 }, uDm: { value: new THREE.Matrix4() }, uPr: { value: 0 }, uB0: { value: new THREE.Vector3(-6.45, 0, -5.95) }, uB1: { value: new THREE.Vector3(6.45, 3.15, -3.15) }, uSd: { value: -1 }, uEc: { value: new THREE.Vector3(0.6, 0, 0) }, uW: { value: [0, 0, 0, 0, 0] } }; for (let i = 0; i < 5; i++) { V['tL' + i] = { value: blank }; V['tD' + i] = { value: blank }; }
  const twin = (m) => { const q = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: V, side: m.side, defines: { ...m.defines }, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, transparent: m.transparent, depthWrite: m.depthWrite, blending: m.blending, blendSrc: m.blendSrc, blendDst: m.blendDst }); q.name = m.name + '（后面）'; return q; }, mat = twin(mats.mat), dmat = twin(mats.dmat), gm = twin(mats.gm);
  const mk = (I, m, name, far = 7) => { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, far > 7 ? 5 : 1.6, -4.55), far); const o = new THREE.Mesh(g, m); o.name = name; o.matrixAutoUpdate = false; o.userData.noMirror = true; o.visible = false; root.add(o); o.updateMatrixWorld(true); return o; };
  // 楼下切左右两块，楼上的在屋里看不到；门板自己一块（会转）
  const L = [], R = [], I = G.idx; for (let i = 0; i < M.door; i += 3) { const a = I[i] * 3; if (P[a + 1] > 3.3) continue; (P[a] > 0 ? R : L).push(I[i], I[i + 1], I[i + 2]); }
  const half = [L, R].map((q, i) => { const o = mk(q, mat, 'lodge-back-' + i); o.geometry.boundingSphere.set(new THREE.Vector3(i ? 3.3 : -3.3, 1.6, -4.55), 4.2); return o; }), leaf = mk(I.subarray(M.door), dmat, 'lodge-back-door'), thru = mk(G.bm, mat, 'lodge-back-thru'), out = mk(G.bo, mat, 'lodge-back-out', 11); leaf.frustumCulled = false; await rest();
  // 窗玻璃（从屋里看的倒影）
  const W = M.WINS, gg = new THREE.BufferGeometry(); { const p = [], n = []; for (const k in W) { const w = W[k], f = abs(w.x[2]) > 0.5, q = (u, v) => (f ? [w.o[0] - sign(w.o[0]) * 0.02, w.o[1] + v * w.h / 2, w.o[2] + u * w.w / 2] : [w.o[0] + u * w.w / 2, w.o[1] + v * w.h / 2, w.o[2] + 0.02]); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(...q(u, v)); n.push(...(f ? [-sign(w.o[0]), 0, 0] : [0, 0, 1])); } } gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); }
  const glass = new THREE.Mesh(gg, gm); glass.name = 'lodge-back-glass'; glass.renderOrder = 3; glass.matrixAutoUpdate = false; glass.userData.noMirror = true; glass.visible = false; root.add(glass); glass.updateMatrixWorld(true);
  // 烛火（楼下、楼上都在这）
  const fg = new THREE.InstancedBufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); fg.setIndex([0, 1, 2, 0, 2, 3]); fg.setAttribute('aF', new THREE.InstancedBufferAttribute(Float32Array.from(M.FL.flat()), 4)); fg.instanceCount = M.FL.length;
  const flames = new THREE.Mesh(fg, mats.fm); flames.name = 'lodge-back-flames'; flames.frustumCulled = false; flames.renderOrder = 5; flames.matrixAutoUpdate = false; flames.userData.noMirror = true; flames.visible = false; root.add(flames); flames.updateMatrixWorld(true);
  // 白天从右边窗子斜进来的光柱（太阳方向跟前厅同一个）
  const setB = (t) => { const w = W.r3; V.uBn.value = t === 'day' ? 1 : 0; V.uBo.value[0].set(...w.o, 0); V.uBs.value[0].set(w.w / 2, w.h / 2, w.nx, w.ny); };
  // 五份光：要用到的才载
  const got = [], GN = [2.3, 1.8, 1.5, 1, 0], need = (i) => i > 3 ? null : got[i] || (got[i] = (async () => { const [a, b] = await Promise.all([bitmap(url('lb_l' + i + '.webp')), bitmap(url('lb_d' + i + '.webp'))]); V['tL' + i].value = tex2(a); V['tD' + i].value = tex2(b); renderer.initTexture(V['tL' + i].value); renderer.initTexture(V['tD' + i].value); a.close(); b.close(); got[i].ok = true; api.stale = true; dirty(); })().catch((e) => { console.warn('后面房间的光照图：' + e); setTimeout(() => { got[i] = null; }, 10000); }));
  // 反射图：在这间里自己拍一张方块照片
  const crt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), ps = new THREE.Scene(), pc = new THREE.CubeCamera(0.12, 30, crt), sky = []; for (const o of [...half, leaf]) { const c = new THREE.Mesh(o.geometry, o.material); c.matrixAutoUpdate = false; c.frustumCulled = false; ps.add(c); } for (const k in W) { const w = W[k], f = abs(w.x[2]) > 0.5, q = new THREE.Mesh(new THREE.PlaneGeometry(w.w, w.h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); q.position.set(w.o[0] + (f ? 0.03 : 0), w.o[1], w.o[2] - (f ? 0 : 0.03)); if (f) q.rotation.y = PI / 2; sky.push(q); ps.add(q); } pc.position.copy(PB); ps.add(pc);
  const pm = new THREE.PMREMGenerator(renderer); let prt = null, face = 0, blankC = U.tC.value;
  const shoot = (sc) => {   // 一格只拍一面
    const rt = renderer.getRenderTarget(), af = renderer.getActiveCubeFace(), ac = renderer.autoClear, sa = renderer.shadowMap.autoUpdate;
    if (face < 6) { const v = U.uCam.value.clone(), n = V.uBn.value, e = U.uExp.value; U.uCam.value.copy(PB); V.tC.value = blankC; V.uPr.value = 0; V.uBn.value = 0; U.uExp.value = 1; for (const q of sky) q.material.color.copy(sc); if (pc.coordinateSystem !== renderer.coordinateSystem) { pc.coordinateSystem = renderer.coordinateSystem; pc.updateCoordinateSystem(); } pc.updateMatrixWorld(true); renderer.autoClear = true; renderer.shadowMap.autoUpdate = false; crt.texture.generateMipmaps = face === 5; renderer.setRenderTarget(crt, face); renderer.render(ps, pc.children[face]); U.uCam.value.copy(v); V.uBn.value = n; U.uExp.value = e; face++; }
    else { V.tC.value = blankC; prt = pm.fromCubemap(crt.texture, prt); V.tC.value = prt.texture; V.uPr.value = 1; api.stale = false; face = 0; dirty(); }
    renderer.setRenderTarget(rt, af); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sa;
  };
  const X0 = D.x - D.w / 2, h1 = new THREE.Matrix4(), turn = (u, a) => { h1.makeTranslation(X0, 0, D.z - 0.02); u.value.makeRotationY(a).premultiply(h1).multiply(h1.makeTranslation(-X0, 0, -(D.z - 0.02))); }, all = [...half, leaf, thru, out, glass, flames]; let ang = 0;
  const api = {
    V, D, WINS: W, meshes: all, mats: [mat, dmat, gm], stale: true, mb: Uint32Array.from(G.mb), tris: G.idx.length / 3, need, turn, ready: (tw) => Promise.all(tw.map((v, i) => (v > 0 ? need(i) : 0))),
    low(q) { tiers(q.CUT, out, q.camera, [1, 2, 3].map((k) => Uint32Array.from(G['bo#' + k])), [14, 28, 60]); },
    door(a) { ang = a; turn(V.uDm, a); }, get open() { return ang > 0.004; },
    // m＝'in' 人在这间、'thru' 从门口看进来、'out' 从窗外看、'' 不画
    show(m) { half[0].visible = half[1].visible = glass.visible = m === 'in'; leaf.visible = flames.visible = m !== ''; thru.visible = m === 'thru'; out.visible = m === 'out'; },
    outside(c) { return (c.z < -6.4 && -6.45 - c.z > 0.08 * abs(c.x)) || (c.x > 6.95 && c.x - 6.9 > 0.08 * abs(c.z + 3.85)); },   // 站的地方看不看得到这四扇窗的正面
    time(t) { setB(t); api.stale = true; face = 0; }, tick(sc, calm, hot, w) { V.uEc.value.copy(U.uEc.value); for (let i = 0; i < 4; i++) { if (w[i] > 0) need(i); V.uW.value[i] = got[i] && got[i].ok ? U.uW.value[i] * GN[i] : 0; } V.uW.value[3] *= 1 + 2.6 * U.uW.value[0] + 0.4 * U.uW.value[1]; if (hot && calm && api.stale && w.every((v, i) => i > 3 || v <= 0 || (got[i] && got[i].ok))) shoot(sc); },
  };
  setB('day'); api.door(0); return api;
}
