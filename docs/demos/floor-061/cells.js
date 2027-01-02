// cells.js — 镜头看不到的格子不画（2026-12-26：先把三角形省下来，才放得下新的）
//   大殿的石头是一整块，以前站在哪里都整圈画（背后的墙也画了）。现在把三角形照「在哪一格」排好，每次画之前挑镜头看得到的格子，一次叫画就画好几段
//   画出来跟以前一个点都不差（cullcheck.cjs 会拿同一个镜头开和关来比）
//   用法：const C = cells(形状, (x, y, z) => 第几格, (三个点的高度) => 倒影看不看得到)（可以在另外一条线算）；pick(mesh, C, () => 现在是不是在画倒影)
import * as THREE from 'three';

// key＝三角形的重心在第几格（整数，相邻的格子号码也相邻最好，可以并成一段）；hid(最低, 最高)＝画倒影时看不到的（排在格子的后半段）
export function cells(geo, key, hid = null) {
  const p = geo.attributes.position.array, ix = geo.index.array, n = ix.length / 3, M = new Map(), { min, max } = Math;
  for (let i = 0; i < n; i++) {
    const a = ix[i * 3] * 3, b = ix[i * 3 + 1] * 3, c = ix[i * 3 + 2] * 3, k = key((p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3); let q = M.get(k); if (!q) M.set(k, q = { k, A: [], B: [], b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] });
    (hid && hid(min(p[a + 1], p[b + 1], p[c + 1]), max(p[a + 1], p[b + 1], p[c + 1])) ? q.B : q.A).push(i); for (const v of [a, b, c]) for (let j = 0; j < 3; j++) { q.b[j] = min(q.b[j], p[v + j]); q.b[j + 3] = max(q.b[j + 3], p[v + j]); }
  }
  const L = [...M.values()].sort((x, y) => x.k - y.k), o = new ix.constructor(ix.length), st = new Int32Array(L.length * 3), bx = new Float32Array(L.length * 6); let w = 0;
  L.forEach((q, i) => { st[i * 3] = w; for (const T of [q.A, q.B]) { for (const t of T) { o[w] = ix[t * 3]; o[w + 1] = ix[t * 3 + 1]; o[w + 2] = ix[t * 3 + 2]; w += 3; } if (T === q.A) st[i * 3 + 1] = w - st[i * 3]; } st[i * 3 + 2] = w - st[i * 3]; bx.set(q.b, i * 6); });
  ix.set(o); return { st, bx };   // st＝从哪开始、倒影要画几个、总共几个；bx＝这一格的盒子
}

const F = new THREE.Frustum(), M4 = new THREE.Matrix4(), P9 = new Float64Array(24), SEEN = new WeakMap();
// 同一台镜头、同一份盒子：哪几格看得到只算一次，后面几片网格直接拿来用（大殿有七八片共用同一份格子）。最多记四台镜头（画面、倒影、窗光、偷偷先画的）
const seen = (bx, n, cam, up) => {
  const m = M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; let C = SEEN.get(bx); if (!C) SEEN.set(bx, C = []);
  next: for (const q of C) { if (q.up !== up) continue; for (let i = 0; i < 16; i++) if (q.m[i] !== m[i]) continue next; return q.v; }
  const q = C.length < 4 ? { up, m: new Float64Array(16), v: new Uint8Array(n) } : C.shift(); C.push(q); q.up = up; q.m.set(m); F.setFromProjectionMatrix(M4); for (let i = 0; i < 6; i++) { const a = F.planes[i], b = a.normal; P9[i * 4] = b.x; P9[i * 4 + 1] = b.y; P9[i * 4 + 2] = b.z; P9[i * 4 + 3] = a.constant; }
  box: for (let i = 0, j = 0; i < n; i++, j += 6) { for (let k = 0; k < 24; k += 4) { const a = P9[k], b = P9[k + 1], c = P9[k + 2]; if (a * (a > 0 ? bx[j + 3] : bx[j]) + b * (b > 0 ? bx[j + 4] + up : bx[j + 1] - up) + c * (c > 0 ? bx[j + 5] : bx[j + 2]) + P9[k + 3] < 0) { q.v[i] = 0; continue box; } } q.v[i] = 1; }
  return q.v; };
// 一份名单＋一条记号：每格要问几万次「在不在名单里」，直接查记号
export class Marks extends Set { constructor(n) { super(); this.on = new Uint8Array(n); } add(i) { this.on[i] = 1; return super.add(i); } delete(i) { this.on[i] = 0; return super.delete(i); } clear() { this.on.fill(0); super.clear(); } has(i) { return this.on[i] === 1; } }
// up＝盒子上下再放大几米（水面会起浪）；half()＝现在只画倒影看得到的那半；all()＝先不要挑（比较用）；take(i)＝第 i 格归不归我画
export function pick(mesh, { st, bx }, { half = () => false, up = 0, all = () => false, take = () => true, near = false, lod = null } = {}) {   // near＝看得到的由近到远画：后面的被前面挡住就不用算颜色
 
  const n = st.length / 3, S = new Int32Array(n), C = new Int32Array(n), by = mesh.geometry.index.array.BYTES_PER_ELEMENT; mesh.isBatchedMesh = true; mesh._multiDrawInstances = mesh._colorsTexture = mesh._matricesTexture = mesh._indirectTexture = null; mesh._multiDrawStarts = S; mesh._multiDrawCounts = C; mesh._multiDrawCount = 0; mesh.frustumCulled = false;
  let a0 = 0, c0 = 0, fr = null; const part = (i, f) => { const l = lod ? lod.lv[i] : 0, q = i * 4 + l * 2 - 2; if (l && lod.tb[q + 1]) { a0 = lod.tb[q]; c0 = (fr && fr[i * 3 + l]) || lod.tb[q + 1]; } else { a0 = st[i * 3]; c0 = (fr && fr[i * 3]) || st[i * 3 + f]; } }, trim = (cam) => { fr = null; if (!lod || !lod.fr || !lod.box || lod.off || !cam.isPerspectiveCamera || all()) return; const e = cam.matrixWorld.elements, b = lod.box; if (e[12] > b[0] && e[12] < b[3] && e[13] > b[1] && e[13] < b[4] && e[14] > b[2] && e[14] < b[5]) fr = lod.fr; };   // 这一格现在从哪开始、画几个（远的用省的那份，lod.js）
  const D = near ? new Float32Array(n) : null, O = near ? new Int32Array(n) : null, L = []; if (near) mesh.onBeforeRender = (r, s, cam) => {
    trim(cam); const V9 = seen(bx, n, cam, up), e = cam.matrixWorld.elements, x = e[12], y = e[13], z = e[14], A = all(); L.length = 0;
    for (let i = 0; i < n; i++) { if (!(A || V9[i]) || !st[i * 3 + 2] || !take(i)) continue; const j = i * 6, a = Math.max(bx[j] - x, 0, x - bx[j + 3]), b = Math.max(bx[j + 1] - y, 0, y - bx[j + 4]), c = Math.max(bx[j + 2] - z, 0, z - bx[j + 5]); D[i] = a * a + b * b + c * c; L.push(i); }
    L.sort((p, q) => D[p] - D[q]); let m = 0; for (const i of L) { part(i, 2); S[m] = a0 * by; C[m++] = c0; } if (!m) { S[0] = 0; C[0] = 3; m = 1; } mesh._multiDrawCount = m; void O;
  }; else mesh.onBeforeRender = (r, s, cam) => {
    if (lod && lod.tight) trim(cam); else fr = null; /* 省掉背面以后，连着的几格就接不起来、要多分好几段，显卡反而慢半毫秒多：三角形快超过的时候才省（lair.js 的 skipPre） */ const V9 = seen(bx, n, cam, up), h = half(), A = all(); let m = 0, end = -1;
    for (let i = 0; i < n; i++) { if (!(A || V9[i]) || !st[i * 3 + (h ? 1 : 2)] || !take(i)) continue; part(i, h ? 1 : 2); const a = a0, c = c0; if (a === end) C[m - 1] += c; else { S[m] = a * by; C[m] = c; m++; } end = a + c; }
    if (!m) { S[0] = 0; C[0] = 3; m = 1; }   // 一格都看不到也画一个三角形：先偷偷画一次（bossroom.js 的 dry）时才真的暖得到
    mesh._multiDrawCount = m;
  };
  return mesh;
}
