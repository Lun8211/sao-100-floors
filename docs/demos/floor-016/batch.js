// 合批核心。同一種材質的東西只送一次 multi-draw：靜物按方格切塊，各自做視錐剔除與低面數切換；
// 生物與鎮民的部位保留原本的節點階層，每幀把世界矩陣寫進貼圖。陰影固定畫低面數版本。
// 第 16、33 層共用同一份。數字依據：docs/templates/engineering 的 E02 紅線（城鎮 120 次、大戰 150 次繪製、120 萬三角形）。
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere(), _v = new THREE.Vector3(), _e = new THREE.Vector3();
/** 陰影代理所在的圖層：主鏡頭平常看不到，只在畫陰影圖時打開 */
export const SHADE = 1;
export const stats = { lod: 1, shadeFar: 70 }, FAR = 125; // FAR：超過這個距離只畫大塊

/** 讓 SHADE 圖層只在陰影圖裡出現；所有陰影代理都靠這一道 */
export function shadowLayer(renderer) {
  const s = renderer.shadowMap; if (s.userLayered) return; s.userLayered = true; const was = s.render;
  s.render = function (lights, scene, camera) { const had = camera.layers.isEnabled(SHADE); camera.layers.enable(SHADE); was.call(s, lights, scene, camera); if (!had) camera.layers.disable(SHADE); };
}

const shown = n => { for (; n; n = n.parent) { if (!n.visible) return false; if (n.isScene) return true; } return false; };
const NAMES = ['position', 'normal', 'uv', 'color', 'aFree'];

/** 一種材質一個 Batch。put() 登記一件東西：hi／lo／shade 為幾何，near 為換低面數的距離，max 為消失距離 */
export class Batch extends THREE.BatchedMesh {
  constructor(material, geos, room, { cast = true, receive = true, spare = 0 } = {}) {
    const all = [...new Set(geos)]; let v = spare, i = spare * 3; for (const g of all) { v += g.attributes.position.count; i += g.index.count; }
    super(Math.max(1, room), Math.max(3, v), Math.max(3, i), material);
    this.frustumCulled = false; this.castShadow = cast; this.receiveShadow = receive; this.items = []; this.ids = new Map(); this.free = []; this.turn = -1; this.scan = 0; for (const g of all) this.reg(g);
  }
  reg(g) {
    let id = this.ids.get(g); if (id !== undefined) return id; if (!g.boundingSphere) g.computeBoundingSphere(); const v = g.attributes.position.count, n = g.index.count;
    if (this._geometryInitialized && (this.unusedVertexCount < v || this.unusedIndexCount < n)) this.setGeometrySize(this._maxVertexCount + Math.max(v, this._maxVertexCount), this._maxIndexCount + Math.max(n, this._maxIndexCount)); else if (!this._geometryInitialized) { this._maxVertexCount = Math.max(this._maxVertexCount, v); this._maxIndexCount = Math.max(this._maxIndexCount, n); }
    this.ids.set(g, id = this.addGeometry(g)); const r = this._geometryInfo[id]; r.ball = g.boundingSphere.clone(); return id;
  }
  /** 四級精細度：hi 近看（倒角與小零件）、mid 中距離（去倒角）、lo 遠處（去小零件）、far 天邊（只留大塊）；沒給的沿用前一級 */
  put({ hi, mid = null, lo = hi, far = lo, shade = lo, near = 26, max = 1e9, node = null, matrix = null }) {
    if (this._instanceInfo.length >= this.maxInstanceCount && !this._availableInstanceIds.length) this.setInstanceCount(this.maxInstanceCount * 2);
    const q = this.reg(hi), slot = this.addInstance(q), it = { slot, hi: q, mid: mid ? this.reg(mid) : -1, lo: this.reg(lo), far: this.reg(far), shade: shade ? this.reg(shade) : -1, near, max, node, on: true, d: 0, c: new THREE.Vector3(), r: 0, stamp: -1 };
    if (matrix) this.setMatrixAt(slot, matrix); if (!node) { const b = this._geometryInfo[q].ball; it.c.copy(b.center); it.r = b.radius; if (matrix) { _s.copy(b).applyMatrix4(matrix); it.c.copy(_s.center); it.r = _s.radius; } }
    this.items.push(it); return it;
  }
  drop(it) { const i = this.items.indexOf(it); if (i < 0) return; this.items.splice(i, 1); this.deleteInstance(it.slot); }
  /** 節點的矩陣每幀只抄一次；陰影先畫，所以由第一個用到的人負責 */
  sync(frame) {
    if (this.turn === frame) return; this.turn = frame; const A = this._matricesTexture.image.data; let any = false;
    for (const it of this.items) { const n = it.node; if (!n) continue; it.on = shown(n); if (!it.on) continue; const e = n.matrixWorld.elements, o = it.slot * 16; for (let k = 0; k < 16; k++) A[o + k] = e[k]; _s.copy(this._geometryInfo[it.hi].ball).applyMatrix4(n.matrixWorld); it.c.copy(_s.center); it.r = _s.radius; any = true; }
    if (any) this._matricesTexture.needsUpdate = true;
  }
  pick(renderer, eye, camera, shadow) {
    this.sync(renderer.info.render.frame); _e.setFromMatrixPosition(eye.matrixWorld); _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), renderer.coordinateSystem);
    if (!shadow && this.scan-- <= 0) { this.scan = 12; for (const it of this.items) it.d = it.c.distanceTo(_e) - it.r; this.items.sort((a, b) => a.d - b.d); } // 近的先畫，省下被遮住的像素
    const S = this._multiDrawStarts, C = this._multiDrawCounts, I = this._indirectTexture.image.data, G = this._geometryInfo, B = this.geometry.index.array.BYTES_PER_ELEMENT, mir = stats.mirror && !shadow, tiny = mir ? .013 : .0026, side = _e.z < -700; let n = 0; // 倒影裡看不出小東西與倒角
    for (const it of this.items) {
      if (!it.on || (shadow && it.shade < 0) || it.c.z < -700 !== side) continue; const d = it.c.distanceTo(_e) - it.r; if (d > it.max || (d > 4 && it.r / d < tiny)) continue; if (shadow && d > stats.shadeFar) continue;
      _s.center.copy(it.c); _s.radius = it.r; if (!_f.intersectsSphere(_s)) continue; const k = d / stats.lod, g = G[shadow ? it.shade : it.mid < 0 ? (k < it.near ? it.hi : k < FAR ? it.lo : it.far) : k < it.near * .3 && !mir ? it.hi : k < it.near * .85 && !(mir && d > 0) ? it.mid : k < FAR ? it.lo : it.far]; if (!g.count) continue; S[n] = g.start * B; C[n] = g.count; I[n++] = it.slot;
    }
    this._multiDrawCount = n; this._indirectTexture.needsUpdate = true;
  }
  onBeforeRender(renderer, scene, camera) { this.pick(renderer, camera, camera, false); }
  onBeforeShadow(renderer, object, camera, shadowCamera) { this.pick(renderer, camera, shadowCamera, true); }
}

/** 左右鏡像的節點：合批時不能個別翻面，所以改用索引順序相反的同一份幾何 */
const wound = g => g.userData.wound ||= (() => { const r = new THREE.BufferGeometry(), i = Array.from(g.index.array); for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]]; for (const n in g.attributes) r.setAttribute(n, g.attributes[n]); r.setIndex(i); r.boundingSphere = g.boundingSphere; r.userData.shared = true; return r; })();
/** GLB 讀進來的屬性若是交錯排列，先攤平成一般陣列 */
const flat = g => { if (g.userData.flat) return g; g.userData.flat = true; for (const n in g.attributes) { const a = g.attributes[n]; if (!a.isInterleavedBufferAttribute) continue; const t = new a.array.constructor(a.count * a.itemSize), { stride, array } = a.data; for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) t[i * a.itemSize + c] = array[i * stride + a.offset + c]; g.setAttribute(n, new THREE.BufferAttribute(t, a.itemSize, a.normalized)); } return g; };
/** 沒有附低面數版本的部位，現場併頂點做一份；陰影再粗一級 */
const lower = g => g.userData.lo ||= g.index.count > 2400 ? cluster(g, 22) : g, dim = g => g.userData.shade ||= g.index.count > 900 ? cluster(g, 11) : g;
/** 節點型物件的合批池：生物、鎮民與活動道具的每個部位仍是場景節點，動作照舊寫；同材質的部位一起送。
 *  adopt() 在第一次擺好姿勢之後呼叫，release() 在移除時呼叫 */
export function createPools(scene) {
  const pools = new Map(), own = new Map();
  const pool = (m, o) => { let b = pools.get(m); if (!b) { b = new Batch(m, [], 48, { cast: !m.transparent, receive: o.receiveShadow || !m.transparent, spare: 4096 }); b.name = 'pool'; b.renderOrder = o.renderOrder; pools.set(m, b); scene.add(b); } return b; };
  return { pools,
    adopt(root, { near = 20, max = 1e9, shadow = true } = {}) {
      root.updateMatrixWorld(true); const got = own.get(root) || []; own.set(root, got);
      root.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isBatchedMesh || o.customDepthMaterial || o.userData.solo || Array.isArray(o.material) || !o.layers.mask) return; let g = o.geometry; if (!g.index) { g = mergeVertices(g); o.geometry = g; } flat(g); if (g.userData.lo) flat(g.userData.lo); const w = o.matrixWorld.determinant() < 0 ? wound : q => q, b = pool(o.material, o); const it = b.put({ hi: w(g), lo: w(lower(g)), shade: shadow && o.castShadow !== false && !o.material.transparent ? w(dim(g)) : null, near, max, node: o }); got.push([b, it]); o.layers.mask = 0; o.userData.swap = n => { flat(n); it.hi = b.reg(w(n)); it.lo = b.reg(w(lower(n))); }; o.userData.tint = c => b.setColorAt(it.slot, c); }); return got; // swap 換幾何（表情）、tint 換色
    },
    release(root) { for (const [b, it] of own.get(root) || []) { b.drop(it); if (!b.items.length && !b.material.userData.shared) { pools.delete(b.material); scene.remove(b); b.dispose(); } } own.delete(root); },
  };
}

/** 沒有面的幾何：某個距離不必畫時用 */
export function empty(like) { const g = new THREE.BufferGeometry(); for (const n in like.attributes) { const a = like.attributes[n]; g.setAttribute(n, new THREE.BufferAttribute(new a.array.constructor(a.itemSize * 3), a.itemSize, a.normalized)); } g.setIndex([]); g.boundingSphere = new THREE.Sphere(); return g; }

/** 頂點聚合：把格子裡的頂點併成一點，去掉塌掉的面。給遠景與陰影代理用；蒙皮權重取格內第一個頂點 */
export function cluster(g, cells = 8, keep = true) {
  const p = g.attributes.position, ix = g.index ? g.index.array : null, n = p.count; g.computeBoundingBox(); const b = g.boundingBox, s = b.getSize(new THREE.Vector3()), q = Math.max(s.x, s.y, s.z) / cells || 1, map = new Map(), to = new Uint32Array(n), rep = [], sum = [];
  for (let i = 0; i < n; i++) { const x = Math.round((p.getX(i) - b.min.x) / q), y = Math.round((p.getY(i) - b.min.y) / q), z = Math.round((p.getZ(i) - b.min.z) / q), k = x + y * 1021 + z * 1042441; let id = map.get(k); if (id === undefined) { id = rep.length; map.set(k, id); rep.push(i); sum.push([0, 0, 0, 0]); } to[i] = id; const a = sum[id]; a[0] += p.getX(i); a[1] += p.getY(i); a[2] += p.getZ(i); a[3]++; }
  const m = ix ? ix.length : n, out = [], seen = new Set(); for (let i = 0; i < m; i += 3) { const a = to[ix ? ix[i] : i], c = to[ix ? ix[i + 1] : i + 1], d = to[ix ? ix[i + 2] : i + 2]; if (a === c || c === d || a === d) continue; const k = [a, c, d].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); out.push(a, c, d); }
  const r = new THREE.BufferGeometry(), P = new Float32Array(rep.length * 3); sum.forEach((a, i) => { P[i * 3] = a[0] / a[3]; P[i * 3 + 1] = a[1] / a[3]; P[i * 3 + 2] = a[2] / a[3]; }); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setIndex(out);
  if (keep) for (const k in g.attributes) { if (k === 'position' || k === 'normal') continue; const a = g.attributes[k], t = new a.array.constructor(rep.length * a.itemSize); rep.forEach((i, j) => { for (let c = 0; c < a.itemSize; c++) t[j * a.itemSize + c] = a.array[i * a.itemSize + c]; }); r.setAttribute(k, new THREE.BufferAttribute(t, a.itemSize, a.normalized)); }
  r.computeVertexNormals(); const N = g.attributes.normal; if (keep && N && N.array.constructor !== Float32Array) { const f = r.attributes.normal, t = new N.array.constructor(rep.length * N.itemSize), k = N.array.constructor === Int8Array ? 127 : 32767; for (let i = 0; i < rep.length; i++) for (let c = 0; c < 3; c++) t[i * N.itemSize + c] = f.array[i * 3 + c] * (N.normalized ? k : 1); r.setAttribute('normal', new THREE.BufferAttribute(t, N.itemSize, N.normalized)); }
  r.computeBoundingSphere(); return r;
}

/** 蒙皮主角的陰影代身：共用同一副骨架，頂點聚合成低面數，只出現在陰影圖 */
export function shadowBody(root, cells = 34) {
  const list = []; root.traverse(o => { if (o.isMesh && o.castShadow) list.push(o); });
  for (const o of list) {
    const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; if (n < 900) continue; const g = cluster(o.geometry, cells), m = o.isSkinnedMesh ? new THREE.SkinnedMesh(g, o.userData.dark || new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })) : new THREE.Mesh(g, new THREE.MeshBasicMaterial());
    if (o.isSkinnedMesh) { m.bindMode = o.bindMode; m.bind(o.skeleton, o.bindMatrix); } m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.layers.set(SHADE); m.castShadow = true; m.frustumCulled = false; o.castShadow = false; o.parent.add(m);
  }
}

/** 蒙皮主角的倒影代身：材質不變、頂點聚合。回傳 [原本的網格, 代身]，交給 water.swap */
export function mirrorBody(root, cells = 84) {
  const hi = [], lo = []; root.traverse(o => { if (o.isMesh && o.visible && o.layers.mask === 1) hi.push(o); });
  for (const o of [...hi]) {
    const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; if (n < 2500 || Array.isArray(o.material)) continue; const g = cluster(o.geometry, cells), m = o.isSkinnedMesh ? new THREE.SkinnedMesh(g, o.material) : new THREE.Mesh(g, o.material);
    if (o.isSkinnedMesh) { m.bindMode = o.bindMode; m.bind(o.skeleton, o.bindMatrix); } m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.layers.mask = 0; m.frustumCulled = false; o.parent.add(m); lo.push(m);
  }
  return [hi, lo];
}

// ── 靜物收集器 ──
/** 逐步長大的頂點桶；法線與顏色用 8 位元，省下一半以上的顯示記憶體 */
class Sink {
  constructor(free) { this.n = 0; this.m = 0; this.cap = 0; this.icap = 0; this.free = free; this.grow(256); this.igrow(512); }
  grow(k) { const c = Math.max(k, this.cap * 2), up = (a, T, s) => { const b = new T(c * s); if (a) b.set(a); return b; }; this.p = up(this.p, Float32Array, 3); this.no = up(this.no, Int8Array, 4); this.u = up(this.u, Float32Array, 2); this.c = up(this.c, Uint8Array, 4); if (this.free) this.f = up(this.f, Float32Array, 1); this.cap = c; }
  igrow(k) { const c = Math.max(k, this.icap * 2), b = new Uint32Array(c); if (this.i) b.set(this.i); this.i = b; this.icap = c; }
  vert(x, y, z, a, b, c, u, v, r, g, q, f, al = 1) { if (this.n >= this.cap) this.grow(this.n + 1); const n = this.n++; this.p[n * 3] = x; this.p[n * 3 + 1] = y; this.p[n * 3 + 2] = z; this.no[n * 4] = a * 127; this.no[n * 4 + 1] = b * 127; this.no[n * 4 + 2] = c * 127; this.u[n * 2] = u; this.u[n * 2 + 1] = v; this.c[n * 4] = Math.min(255, r * 255 + .5); this.c[n * 4 + 1] = Math.min(255, g * 255 + .5); this.c[n * 4 + 2] = Math.min(255, q * 255 + .5); this.c[n * 4 + 3] = al * 255; if (this.free) this.f[n] = f; return n; }
  tri(a, b, c) { if (this.m + 3 > this.icap) this.igrow(this.m + 3); this.i[this.m++] = a; this.i[this.m++] = b; this.i[this.m++] = c; }
  geometry() { const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.no.slice(0, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.u.slice(0, n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n * 4), 4, true)); if (this.free) g.setAttribute('aFree', new THREE.BufferAttribute(this.f.slice(0, n), 1)); g.setIndex(new THREE.BufferAttribute(this.i.slice(0, this.m), 1)); g.computeBoundingSphere(); return g; }
}
class Shade { constructor() { this.p = []; this.i = []; } geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; } }

// 倒角方塊的拓樸：每面四點內縮，邊與角用面接起來，法線沿用各面，邊緣自然帶出高光
const FACE = [], CHAMF = [], PLAIN = []; {
  const key = new Map(); for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, o = FACE.length; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0]; q[a] = s; q[b] = u; q[c] = v; key.set(a + ':' + q.join(), FACE.length); FACE.push({ a, q }); } const t = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; PLAIN.push(...t.map(k => k + o)); CHAMF.push(...t.map(k => k + o)); }
  const pos = i => FACE[i].q.map((v, k) => (k === FACE[i].a ? v : v * .9)), face = (...ids) => { const [A, B, C] = ids.slice(0, 3).map(pos), n = [0, 1, 2].map(k => { const i = (k + 1) % 3, j = (k + 2) % 3; return (B[i] - A[i]) * (C[j] - A[j]) - (B[j] - A[j]) * (C[i] - A[i]); }), out = A[0] * n[0] + A[1] * n[1] + A[2] * n[2] > 0; const w = out ? ids : [...ids].reverse(); CHAMF.push(w[0], w[1], w[2]); if (w[3] !== undefined) CHAMF.push(w[0], w[2], w[3]); };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const t of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, at = (ax, e) => { const q = [0, 0, 0]; q[a] = e; q[b] = s; q[c] = t; return key.get(ax + ':' + q.join()); }; face(at(b, -1), at(b, 1), at(c, 1), at(c, -1)); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const q = [x, y, z].join(); face(key.get('0:' + q), key.get('1:' + q), key.get('2:' + q)); }
}
const col = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1), V = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), K = new THREE.Vector3(), NM = new THREE.Matrix3(), I4 = new THREE.Matrix4(), BOX = new THREE.BoxGeometry(1, 1, 1);
export const box = Object.assign(new THREE.BoxGeometry(1, 1, 1), { isUnitBox: true });

/** grain：這些材質的紋路沿著方塊最長的一邊走；uvs：各材質每公尺重複幾次；soft：頂點色染上去的強度（0 為不染）；route：依尺寸改派材質，可一併指定頂點 alpha */
export function statics({ cell = 17, grain = ['wood'], round = .022, near = 30, uvs = {}, soft = {}, route = null, mids = ['wood', 'iron', 'plain', 'polish', 'siding', 'deck', 'hall'] } = {}) {
  const bins = new Map(), shade = new Map(); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const bin = (key, x, z, free) => { let m = bins.get(key); if (!m) bins.set(key, m = { cells: new Map(), free }); const k = `${Math.floor(x / cell)},${Math.floor(z / cell)}`; let c = m.cells.get(k); if (!c) m.cells.set(k, c = { hi: new Sink(free), mid: mids.includes(key) ? new Sink(free) : null, lo: new Sink(free), far: new Sink(free) }); return c; };
  const dark = (x, z) => { const k = `${Math.floor(x / 26)},${Math.floor(z / 26)}`; let c = shade.get(k); if (!c) shade.set(k, c = new Shade()); return c; };
  /** 一份幾何寫進桶子；投影方式與舊版相同：依法線取世界座標 */
  function write(sink, g, m, o) {
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, uvA = g.attributes.uv, ix = g.index, base = sink.n, kind = o.wrap; NM.getNormalMatrix(m); const flip = m.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i).applyMatrix4(m); N.fromBufferAttribute(n, i); const oy = N.y; N.applyMatrix3(NM).normalize(); const ax = Math.abs(N.x), ay = Math.abs(N.y), az = Math.abs(N.z); let u, v;
      if (kind === 1 && Math.abs(oy) < .8) { u = uvA.getX(i) * Math.max(1, Math.round(6.283 * o.rad * o.uv)); v = uvA.getY(i) * o.len * o.uv; if (o.along) [u, v] = [v, u]; } else if (kind === 2) { u = uvA.getX(i) * o.L.arc * o.L.radius * o.rad * o.uv; v = uvA.getY(i) * 6.283 * o.L.tube * o.rad * o.uv; } else if (kind === 3) { u = uvA.getX(i); v = uvA.getY(i); } else { if (ay > ax && ay > az) { u = V.x; v = V.z; } else if (ax > az) { u = V.z; v = V.y; } else { u = V.x; v = V.y; } u *= o.uv; v *= o.uv; }
      sink.vert(V.x, V.y, V.z, N.x, N.y, N.z, u, v, o.r * (c ? c.getX(i) : 1), o.g * (c ? c.getY(i) : 1), o.b * (c ? c.getZ(i) : 1), o.free ? o.free(V.x, V.y, V.z) : 0, o.a);
    }
    const w = (a, b, d) => (flip ? sink.tri(base + a, base + d, base + b) : sink.tri(base + a, base + b, base + d)); if (ix) for (let i = 0; i < ix.count; i += 3) w(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); else for (let i = 0; i < p.count; i += 3) w(i, i + 1, i + 2);
  }
  /** 方塊：倒角寬度以公尺計，木紋沿長邊，並隨機錯開取樣位置，相鄰木板才不會長得一樣 */
  function writeBox(sink, m, s, o, bevel) {
    const base = sink.n, h = [s.x / 2, s.y / 2, s.z / 2], long = h[1] >= h[0] && h[1] >= h[2] ? 1 : h[0] >= h[2] ? 0 : 2, q = [0, 0, 0], b = bevel ? Math.min(o.bevel ?? round, h[0] * .45, h[1] * .45, h[2] * .45) : 0; NM.getNormalMatrix(m);
    for (const { a, q: k } of FACE) {
      for (let i = 0; i < 3; i++) q[i] = k[i] * (i === a ? h[i] : h[i] - b); V.set(q[0], q[1], q[2]).applyMatrix4(m); N.set(a === 0 ? k[0] : 0, a === 1 ? k[1] : 0, a === 2 ? k[2] : 0).applyMatrix3(NM).normalize(); let u, v;
      if (o.grain) { const e = a === long ? (a + 1) % 3 : long, f = 3 - a - e; u = q[e] * o.uv + o.ou; v = q[f] * o.uv + o.ov; } else { const ax = Math.abs(N.x), ay = Math.abs(N.y), az = Math.abs(N.z); if (ay > ax && ay > az) { u = V.x; v = V.z; } else if (ax > az) { u = V.z; v = V.y; } else { u = V.x; v = V.y; } u *= o.uv; v *= o.uv; }
      sink.vert(V.x, V.y, V.z, N.x, N.y, N.z, u, v, o.r, o.g, o.b, o.free ? o.free(V.x, V.y, V.z) : 0, o.a);
    } const T = b ? CHAMF : PLAIN; for (let i = 0; i < T.length; i += 3) sink.tri(base + T[i], base + T[i + 1], base + T[i + 2]);
  }
  const stow = (key, l) => { let m = bins.get(key); if (!m) bins.set(key, m = { cells: new Map(), free: key === 'cloth' }); (m.extra ||= []).push(l); };
  const api = {
    /** 零件組：build(b) 用同一套 add() 拼好，回傳可用 place() 擺很多次的幾何 */
    prefab(build) { const sub = statics({ cell: 1e9, grain, round, near, uvs, soft, route }); build(sub); return sub.pack(); },
    pack() { const out = { parts: [], shade: null }; for (const [key, b] of bins) for (const c of b.cells.values()) out.parts.push({ key, hi: c.hi.geometry(), mid: c.mid && c.mid.m !== c.hi.m ? c.mid.geometry() : null, lo: c.lo.m ? c.lo.geometry() : null, far: c.far.m ? c.far.geometry() : null }); for (const q of shade.values()) out.shade = q; for (const p of out.parts) { p.lo ||= empty(p.hi); p.far ||= empty(p.hi); } return out; },
    place(p, m, { cast = true, far = near, max } = {}) {
      for (const q of p.parts) stow(q.key, { hi: q.hi, mid: q.mid, lo: q.lo, far: q.far, near: far, max, matrix: m }); if (!cast || !p.shade) return; const e = m.elements, d = dark(e[12], e[14]), base = d.p.length / 3, s = p.shade; for (let i = 0; i < s.p.length; i += 3) { V.set(s.p[i], s.p[i + 1], s.p[i + 2]).applyMatrix4(m); d.p.push(V.x, V.y, V.z); } for (const i of s.i) d.i.push(base + i);
    },
    add(key, geo, [x, y, z], { rot = [0, 0, 0], scale = [1, 1, 1], color = 0xffffff, uv = .25, parent = null, free = null, cast = true, bevel, along = false, wrap, lo, tiny, alpha = 1 } = {}) {
      let al = alpha; if (route) { const q = route(key, geo, scale); if (q) { if (Array.isArray(q)) [key, al] = q; else key = q; } } uv = uvs[key] ?? uv; if (geo.small && Math.max(...scale) < .75) geo = geo.small; const flat = geo.isUnitBox, S = K.set(...scale), m = _m; m.compose(P.set(x, y, z), Q.setFromEuler(E.set(...rot)), flat ? V.set(1, 1, 1) : S); if (parent) m.premultiply(parent); const w = m.clone(), size = S.clone(), e = w.elements, px = e[12], pz = e[14]; col.set(color); if (soft[key] !== undefined) col.lerp(WHITE, 1 - soft[key]);
      if (!geo.boundingSphere) geo.computeBoundingSphere(); const big = flat ? Math.max(size.x, size.y, size.z) : geo.boundingSphere.radius * 2 * w.getMaxScaleOnAxis(), thin = flat ? [size.x, size.y, size.z].sort((a, b) => a - b)[1] : big, cx = flat ? px : (_v.copy(geo.boundingSphere.center).applyMatrix4(w), _v.x), cz = flat ? pz : _v.z;
      const isG = grain.includes(key), o = { r: col.r, g: col.g, b: col.b, a: al, uv, free, grain: isG && !wrap, bevel, along: along || isG, ou: isG ? rnd() * 7 : 0, ov: isG ? rnd() * 7 : 0, rad: Math.max(scale[0], scale[2]), len: scale[1], L: geo.type === 'TorusGeometry' ? geo.parameters : null, wrap: wrap ?? (/Cylinder|Cone/.test(geo.type) ? 1 : geo.type === 'TorusGeometry' ? 2 : 0) }, c = bin(key, cx, cz, key === 'cloth'), low = tiny === undefined ? big > .5 && thin > .07 : !tiny, huge = low && big > 1.5 && thin > .32;
      if (flat) { writeBox(c.hi, w, size, o, big > .1); if (c.mid && (big > .16 || low)) writeBox(c.mid, w, size, o, false); if (low) writeBox(c.lo, w, size, o, false); if (huge) writeBox(c.far, w, size, o, false); }
      else { const g = lo || geo.userData.lo || geo; write(c.hi, geo, w, o); if (c.mid && (big > .16 || low)) write(c.mid, big > 1 ? geo : g, w, o); if (low) write(c.lo, g, w, o); if (huge) write(c.far, geo.userData.far || g, w, o); }
      if (cast && big > .35 && thin > .05) { const g = flat ? BOX : geo.userData.shade || lo || geo.userData.lo || geo, d = dark(cx, cz), p = g.attributes.position, base = d.p.length / 3, ix = g.index; if (flat) w.scale(size); for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(w); d.p.push(V.x, V.y, V.z); } if (ix) for (let i = 0; i < ix.count; i++) d.i.push(base + ix.getX(i)); else for (let i = 0; i < p.count; i++) d.i.push(base + i); }
    },
    /** 已經在世界座標的整塊幾何（地形磚、沙堆）直接放進指定材質 */
    tile(key, hi, lo, far = near) { stow(key, { hi, lo, far: lo, near: far }); },
    /** 只畫進陰影圖的代身（世界座標） */
    dark(g) { g.computeBoundingSphere(); const c = g.boundingSphere.center, d = dark(c.x, c.z), base = d.p.length / 3; d.p.push(...g.attributes.position.array); if (g.index) for (const i of g.index.array) d.i.push(base + i); else for (let i = 0; i < g.attributes.position.count; i++) d.i.push(base + i); },
    flush(scene, mats, { max = {}, receive = {}, order = {} } = {}) {
      const out = {}; let tris = 0;
      for (const [key, b] of bins) {
        const list = [...b.cells.values()].map(c => ({ hi: c.hi.geometry(), mid: c.mid && c.mid.m !== c.hi.m ? c.mid.geometry() : null, lo: c.lo.m ? c.lo.geometry() : null, far: c.far.m ? c.far.geometry() : null, near })), geos = []; list.push(...(b.extra || []));
        for (const l of list) { l.lo ||= empty(l.hi); l.far ||= empty(l.hi); geos.push(l.hi, l.lo, l.far); if (l.mid) geos.push(l.mid); tris += l.hi.index.count / 3; }
        const mesh = new Batch(mats[key], geos, list.length, { cast: false, receive: receive[key] !== false }); mesh.name = key; mesh.renderOrder = order[key] || 0; for (const l of list) mesh.put({ hi: l.hi, mid: l.mid, lo: l.lo, far: l.far, shade: null, near: l.near, max: l.max ?? max[key] ?? 1e9, matrix: l.matrix || null }); scene.add(mesh); out[key] = mesh;
      }
      const g = [...shade.values()].map(s => s.geometry()); if (g.length) { const m = new Batch(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), g, g.length, { receive: false }); m.name = 'shade'; m.layers.set(SHADE); for (const q of g) m.put({ hi: q, near: 1e9 }); scene.add(m); out.shade = m; }
      bins.clear(); shade.clear(); out.tris = tris; return out;
    },
  }; return api;
}

/** 地形磚：n×n 格，四周垂下裙邊遮住粗細磚之間的縫。paint(o, x, z, y, 坡度) 填入 o.r g b a u v */
export function tileGeo(x0, z0, size, n, height, paint, drop = 1.6) {
  const s = size / n, w = n + 3, H = new Float32Array(w * w), m = (n + 1) * (n + 1), count = m + 4 * n, p = new Float32Array(count * 3), no = new Int8Array(count * 4), uv = new Float32Array(count * 2), c = new Uint8Array(count * 4), ix = [], o = { r: 1, g: 1, b: 1, a: 1, u: 0, v: 0 }, q8 = x => Math.max(0, Math.min(255, x * 255 + .5));
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) H[j * w + i] = height(x0 + (i - 1) * s, z0 + (j - 1) * s);
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) {
    const x = x0 + i * s, z = z0 + j * s, at = (j + 1) * w + i + 1, y = H[at], dx = (H[at + 1] - H[at - 1]) / (2 * s), dz = (H[at + w] - H[at - w]) / (2 * s), l = 1 / Math.hypot(dx, 1, dz); p[k * 3] = x; p[k * 3 + 1] = y; p[k * 3 + 2] = z; no[k * 4] = -dx * l * 127; no[k * 4 + 1] = l * 127; no[k * 4 + 2] = -dz * l * 127;
    paint(o, x, z, y, 1 - l); uv[k * 2] = o.u; uv[k * 2 + 1] = o.v; c[k * 4] = q8(o.r); c[k * 4 + 1] = q8(o.g); c[k * 4 + 2] = q8(o.b); c[k * 4 + 3] = q8(o.a); if (i < n && j < n) { const a = k, b = k + 1, d = k + n + 1, e = d + 1; ix.push(a, d, b, b, d, e); }
  }
  const rim = []; for (let i = 0; i < n; i++) rim.push(i); for (let j = 0; j < n; j++) rim.push(j * (n + 1) + n); for (let i = n; i > 0; i--) rim.push(n * (n + 1) + i); for (let j = n; j > 0; j--) rim.push(j * (n + 1));
  rim.forEach((a, i) => { const k = m + i, b = rim[(i + 1) % rim.length], e = m + (i + 1) % rim.length; for (let t = 0; t < 3; t++) p[k * 3 + t] = p[a * 3 + t] - (t === 1 ? drop : 0); for (let t = 0; t < 4; t++) { no[k * 4 + t] = no[a * 4 + t]; c[k * 4 + t] = c[a * 4 + t]; } uv[k * 2] = uv[a * 2]; uv[k * 2 + 1] = uv[a * 2 + 1]; ix.push(a, b, k, k, b, e, a, k, b, k, e, b); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(ix), 1)); g.computeBoundingSphere(); return g;
}

/** 把一般幾何換成靜物桶的屬性格式（位置、8 位元法線、uv、8 位元顏色），可直接交給 tile() 或 Batch */
export function packed(g, color = 0xffffff, alpha = 1) {
  const s = g.index ? g : mergeVertices(g), n = s.attributes.position.count, k = new Sink(false), P0 = s.attributes.position, N0 = s.attributes.normal, U0 = s.attributes.uv, C0 = s.attributes.color, c = new THREE.Color(color);
  for (let i = 0; i < n; i++) k.vert(P0.getX(i), P0.getY(i), P0.getZ(i), N0.getX(i), N0.getY(i), N0.getZ(i), U0 ? U0.getX(i) : 0, U0 ? U0.getY(i) : 0, c.r * (C0 ? C0.getX(i) : 1), c.g * (C0 ? C0.getY(i) : 1), c.b * (C0 ? C0.getZ(i) : 1), 0, alpha); for (let i = 0; i < s.index.count; i += 3) k.tri(s.index.getX(i), s.index.getX(i + 1), s.index.getX(i + 2)); return k.geometry();
}

/** 給 Batch 用的幾何：屬性種類、位元數一致，缺的補上。alpha 是粗糙度（雕塑材質）或 1 */
export function fitted(g, { alpha = .5, tint = null } = {}) {
  let s = g.index ? g : mergeVertices(g); const n = s.attributes.position.count, out = new THREE.BufferGeometry(), nor = new Int8Array(n * 4), c = new Uint8Array(n * 4), N = s.attributes.normal, C = s.attributes.color, p = new Float32Array(n * 3), q = s.attributes.position; if (tint !== null) col.set(tint); else col.setRGB(1, 1, 1);
  const enc = v => Math.max(0, Math.min(1, v)) ** (1 / 2.2) * 255;
  for (let i = 0; i < n; i++) { p[i * 3] = q.getX(i); p[i * 3 + 1] = q.getY(i); p[i * 3 + 2] = q.getZ(i); nor[i * 4] = N.getX(i) * 127; nor[i * 4 + 1] = N.getY(i) * 127; nor[i * 4 + 2] = N.getZ(i) * 127; if (C && tint === null) { c[i * 4] = C.getX(i) * 255; c[i * 4 + 1] = C.getY(i) * 255; c[i * 4 + 2] = C.getZ(i) * 255; c[i * 4 + 3] = C.itemSize > 3 ? C.getW(i) * 255 : alpha * 255; } else { c[i * 4] = enc(col.r); c[i * 4 + 1] = enc(col.g); c[i * 4 + 2] = enc(col.b); c[i * 4 + 3] = alpha * 255; } }
  out.setAttribute('position', new THREE.BufferAttribute(p, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); out.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); out.setIndex(new THREE.BufferAttribute(Uint32Array.from(s.index.array), 1)); out.computeBoundingSphere(); return out;
}
export { NAMES };
