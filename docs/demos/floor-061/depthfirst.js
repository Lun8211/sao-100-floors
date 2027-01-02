// 先画深度（2026-12-24 第十一批）：每一格先用最便宜的方法把大块的墙、屋顶、修道院「有多远」画好，后面被挡住的东西显卡就不用算颜色
//   量出来的：以前主画面有一半以上是白画的（修道院大门口 40.8 毫秒里 27 毫秒花在被挡住的墙）。画面一模一样
//   规矩：只放「一定会画出来」的三角面——会挖洞（栏杆、小窗、叶子）、正在淡入淡出的都不能放，不然会挖出一个看得到底色的洞
//   往后推一点点（polygonOffset）：两支着色器算出来的深度差最后一位数也不会把自己挡掉
import * as THREE from 'three';
import { clumpSort } from './clumpgeo.js';

const VS = `
#ifdef DF_SEC
attribute float aAS; uniform float uSec[8];
#endif
void main() {
  vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  p = modelViewMatrix * p;
  gl_Position = projectionMatrix * p;
#ifdef DF_SEC
  if (aAS < 7.5 && uSec[int(aAS + 0.5)] > 1.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // 远看那份：正在换成精细版的那一块不放
#endif
}`;

//   2026-12-28（三角形 21 万 → 三四万）：后面整格看不到的房子本来就不送了，这里只留近处的大片；给了 clump（clump.js）就跟主画面同一套挑法
export function depthFirst({ on = true, clump = null } = {}) {
  const list = [], ms = { t: 0 }; let base = 0;
  // src＝原来的网格；keep(第几个顶点)＝这个三角面可不可以放；minArea＝小于几平方米的不放（装饰、线脚挡不到什么，省面）；sec＝{ value }：远看版每一块换到哪了；when()＝这一格要不要放
  function add(src, { keep = null, minArea = 0, scale = 1, sec = null, when = null, cell = 0, moved = false, near = 0, back = 0, secOn = null, solid = null } = {}) {
    if (!on || !src || !src.parent) return null; const t0 = performance.now(), g0 = src.geometry, pos = g0.attributes.position, P = pos.array, st = pos.isInterleavedBufferAttribute ? 0 : pos.itemSize, ix = g0.index ? g0.index.array : null, n = (ix ? ix.length : pos.count) / 3, out = [];
    if (!st) return null; const lim = (2 * minArea / (scale * scale)) ** 2;
    for (let t = 0; t < n; t++) {
      const a = ix ? ix[t * 3] : t * 3, b = ix ? ix[t * 3 + 1] : t * 3 + 1, c = ix ? ix[t * 3 + 2] : t * 3 + 2; if (keep && !(keep(a) && keep(b) && keep(c))) continue;
      if (lim) { const ax = P[a * st], ay = P[a * st + 1], az = P[a * st + 2], ux = P[b * st] - ax, uy = P[b * st + 1] - ay, uz = P[b * st + 2] - az, vx = P[c * st] - ax, vy = P[c * st + 1] - ay, vz = P[c * st + 2] - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < lim) continue; }
      out.push(a, b, c);
    }
    if (!out.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); if (sec) g.setAttribute('aAS', g0.attributes.aAS); g.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1)); g.boundingSphere = g0.boundingSphere; g.boundingBox = g0.boundingBox;
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', uniforms: sec ? { uSec: sec } : {}, defines: sec ? { DF_SEC: 1 } : {}, side: src.material.side, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
    const m = src.isInstancedMesh ? new THREE.InstancedMesh(g, mat, src.count) : new THREE.Mesh(g, mat); if (src.isInstancedMesh) { m.instanceMatrix = src.instanceMatrix; m.boundingSphere = src.boundingSphere; m.boundingBox = src.boundingBox; }
    m.name = 'depth-first'; m.renderOrder = -100; m.layers.set(1); m.frustumCulled = src.frustumCulled; m.matrixAutoUpdate = false; m.matrix.copy(src.matrix); m.matrixWorldNeedsUpdate = true; m.userData.noGI = true; m.userData.depthOnly = true; m.userData.src = src; m.raycast = () => {};   // 第 1 层：湖面倒影那一趟不用
    src.parent.add(m); if (clump && clump.on && cell && st === 3) clump.add(m, clumpSort(P, g.index.array, { cell, sec: secOn ? (i) => g0.attributes.aAS.array[i] : null, size: false }), { moved, near, back, solid, sec: secOn });   // cell＝照几米一格挑
    const pk = clump && clump.on && near && src.isInstancedMesh ? some(m, src, near) : null; list.push({ m, src, when, pk, tris: (out.length / 3) * (src.isInstancedMesh ? src.count : 1) }); ms.t += performance.now() - t0; return m;
  }
  // 房子的墙（一栋一个盒子）：只留近的、在画面里的、没有整栋躲在别栋后面的
  function some(m, src, near) {
    const A = src.instanceMatrix.array, N = src.count, B = new Float32Array(N * 6), C = new Float32Array(A.length), v = new THREE.Vector3(), M = new THREE.Matrix4(), g = src.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; let k0 = -1;
    for (let i = 0; i < N; i++) { M.fromArray(A, i * 16); let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let k = 0; k < 8; k++) { v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).applyMatrix4(M); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } B.set([x0, y0, z0, x1, y1, z1], i * 6); }
    m.instanceMatrix = new THREE.InstancedBufferAttribute(C, 16); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0;
    return (see) => { let n = 0, h = 7; for (let i = 0; i < N; i++) { const o = i * 6; if (!see(B[o], B[o + 1], B[o + 2], B[o + 3], B[o + 4], B[o + 5], near)) continue; for (let k = 0, a = i * 16, c = n * 16; k < 16; k++) C[c + k] = A[a + k]; n++; h = (h * 31 + i) | 0; } m.count = n; if (h !== k0) { k0 = h; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; } };
  }
  // 一大片合成一次画：pos＝共用的顶点、idx＝全部三角面（地面分很多块画，这里合成一份）；src＝看它有没有藏起来
  function geo(src, idx, name = '') {
    if (!on || !src || !src.parent) return null; const g = new THREE.BufferGeometry(), pos = src.geometry.attributes.position; g.setAttribute('position', pos); g.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: src.material.side, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }));
    m.name = 'depth-first'; m.renderOrder = -99; m.layers.set(1); m.frustumCulled = false; m.matrixAutoUpdate = false; m.matrix.copy(src.matrix); m.matrixWorldNeedsUpdate = true; m.userData.noGI = true; m.userData.depthOnly = true; m.raycast = () => {}; void name;
    src.parent.add(m); list.push({ m, src, when: null, tris: idx.length / 3 }); return m;
  }
  // 别的岛上的：离它的边半公里以上就不用先画（那么小，没有什么被它挡住；2026-12-28 以前站在城里也一直在画一公里外那座塔的深度，15 万片）
  const sp = new THREE.Sphere(), away = (o, eye) => { const s = o.src.isInstancedMesh ? o.src.boundingSphere : o.src.geometry.boundingSphere; if (!s) return false; return sp.copy(s).applyMatrix4(o.src.matrixWorld).distanceToPoint(eye) > 500; };
  return {
    add, geo,
    mark() { base = list.length; },   // 到目前为止登记的都是主岛的
    update(far = false, eye = null) { list.forEach((o, i) => { if (eye && i >= base && away(o, eye)) { o.m.visible = false; return; } o.m.visible = o.src.visible && !o.src.userData.fading && !(far && i < base) && (!o.when || o.when()); if (o.m.visible && o.pk) o.pk(clump.see()); }); },   // 画之前叫一次；far＝离主岛很远：主岛的不用先画深度
    get tris() { let s = 0; for (const o of list) if (o.m.visible) s += o.tris; return s; },   // 登记了多少（画面外的也算）；真的画了多少看 renderer.info
    probe: () => ({ n: list.length, tris: list.map((o) => o.tris), ms: +ms.t.toFixed(1), show: list.map((o) => +o.m.visible) }),
  };
}
