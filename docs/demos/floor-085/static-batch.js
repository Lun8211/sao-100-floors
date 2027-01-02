// 靜態物件合批（桌機，減少繪製次數）與分塊（手機，鏡頭外與濃霧外的不畫），畫面不變
import * as T from '../floor-041/three.module.min.js';

// 把一個網格（含 InstancedMesh 的每個實例）烘成世界座標；pick(中心點) 決定每個實例歸哪一組
function* instances(o) {
  o.updateWorldMatrix(true, false);
  if (!o.isInstancedMesh) { yield o.matrixWorld; return; }
  for (let i = 0; i < o.count; i++) { const m = new T.Matrix4(); o.getMatrixAt(i, m); yield m.premultiply(o.matrixWorld); }
}

// items：[{ geo, matrix, tint }]；只保留 attrs 列出的頂點屬性。attrs 有 'color' 時，頂點色取 tint（沒有就是白色）
export function bake(items, attrs) {
  let nv = 0, ni = 0;
  for (const { geo } of items) { const c = geo.attributes.position.count; nv += c; ni += geo.index ? geo.index.count : c; }
  const out = new T.BufferGeometry(), idx = new Uint32Array(ni), v = new T.Vector3(), nm = new T.Matrix3();
  for (const name of attrs) {
    if (name === 'color') {
      const arr = new Float32Array(nv * 3).fill(1); let o = 0;
      for (const { geo, tint } of items) for (let i = 0; i < geo.attributes.position.count; i++, o += 3) tint?.toArray(arr, o);
      out.setAttribute(name, new T.BufferAttribute(arr, 3)); continue;
    }
    const size = items[0].geo.attributes[name].itemSize, arr = new Float32Array(nv * size);
    let o = 0;
    for (const { geo, matrix } of items) {
      const a = geo.attributes[name]; nm.getNormalMatrix(matrix);
      for (let i = 0; i < a.count; i++, o += size) {
        if (name === 'position') v.fromBufferAttribute(a, i).applyMatrix4(matrix).toArray(arr, o);
        else if (name === 'normal') v.fromBufferAttribute(a, i).applyMatrix3(nm).normalize().toArray(arr, o);
        else for (let k = 0; k < size; k++) arr[o + k] = a.getComponent(i, k);
      }
    }
    out.setAttribute(name, new T.BufferAttribute(arr, size));
  }
  let o = 0, base = 0;
  for (const { geo } of items) {
    const c = geo.attributes.position.count;
    if (geo.index) for (let i = 0; i < geo.index.count; i++) idx[o++] = geo.index.getX(i) + base;
    else for (let i = 0; i < c; i++) idx[o++] = i + base;
    base += c;
  }
  out.setIndex(new T.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// 同材質的靜態網格合成一個（場景照畫，投影另交給 StaticShadows）
export function mergeMeshes(meshes, name) {
  const by = new Map();
  for (const m of meshes) (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m);
  const out = new Map();
  for (const [mat, list] of by) {
    const attrs = Object.keys(list[0].geometry.attributes).filter((k) => list.every((m) => m.geometry.attributes[k]));
    const mesh = new T.Mesh(bake(list.flatMap((m) => [...instances(m)].map((matrix) => ({ geo: m.geometry, matrix }))), attrs), mat);
    mesh.name = name; mesh.receiveShadow = true;
    for (const m of list) out.set(m, mesh);
  }
  return out; // 原網格 → 合併後的網格
}

// 小道具每種各一個 InstancedMesh：同材質、同一區（離哪個節點最近）的烘成一個網格，一區一次畫完。
// 就地換掉 lists 裡的原網格；每個實例的顏色改寫進頂點色，所以傳進來的材質不能有別人在用（tint 為 false 時不碰顏色，有顏色的就不併）
export function mergeByNode(scene, lists, nodes, name, { tint = false, pick = /./ } = {}) {
  const by = new Map(), c = new T.Vector3();
  for (const m of new Set(lists.flat())) {
    if (!m.isMesh || !pick.test(m.name) || !m.geometry.index || (!tint && m.instanceColor)) continue;
    let i = 0; m.geometry.boundingSphere || m.geometry.computeBoundingSphere();
    for (const matrix of instances(m)) {
      c.copy(m.geometry.boundingSphere.center).applyMatrix4(matrix);
      const near = nodes.reduce((a, b) => (Math.hypot(b.x - c.x, b.y + c.z) < Math.hypot(a.x - c.x, a.y + c.z) ? b : a)), key = `${near.id}|${m.material.uuid}`;
      const e = by.get(key) || by.set(key, { mat: m.material, id: near.id, items: [], from: new Set() }).get(key), color = m.instanceColor && new T.Color();
      if (color) m.getColorAt(i, color);
      e.items.push({ geo: m.geometry, matrix: matrix.clone(), tint: color }); e.from.add(m); i++;
    }
  }
  const made = new Map();
  for (const { mat, id, items, from } of by.values()) {
    if (tint) mat.vertexColors = true;
    const o = new T.Mesh(bake(items, tint ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv']), mat);
    o.name = `${name}:${id}`; o.receiveShadow = true; o.boundingSphere = o.geometry.boundingSphere; o.matrixAutoUpdate = false; scene.add(o);
    for (const m of from) (made.get(m) || made.set(m, []).get(m)).push(o);
  }
  // 沒併的同材質網格補上白色頂點色
  if (tint) for (const m of lists.flat()) if (!made.has(m) && m.material.vertexColors && !m.geometry.attributes.color) m.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 3).fill(1), 3));
  for (const list of lists) { const now = new Set(list.flatMap((m) => made.get(m) || [m])); list.length = 0; list.push(...now); }
  for (const m of made.keys()) { m.removeFromParent(); m.dispose?.(); }
}

// 不會動的投影物件：依區域合成少數幾個只在陰影貼圖出現的網格，影子形狀與原本相同。
// 會動的（主角、鎮民、敵人）不進來，照舊逐一投影。
export class StaticShadows {
  constructor(scene, sun, nodes) {
    this.nodes = nodes; this.by = new Map();
    this.group = new T.Group(); this.group.name = 'static-shadows'; this.group.visible = false; scene.add(this.group);
    // 主畫面收集物件時關閉、畫陰影貼圖時打開
    const before = scene.onBeforeRender, { shadow } = sun, update = shadow.updateMatrices;
    scene.onBeforeRender = (...a) => { this.group.visible = false; before.apply(scene, a); };
    shadow.updateMatrices = (...a) => {
      update.apply(shadow, a);
      for (const p of this.group.children) p.visible = p.userData.refs.some(shown);
      this.group.visible = true;
    };
  }
  // ref：決定影子要不要出現的物件（預設是投影物件自己）
  add(mesh, ref = mesh) {
    const m = mesh.material, cut = m.alphaTest > 0, c = new T.Vector3();
    mesh.geometry.boundingSphere || mesh.geometry.computeBoundingSphere();
    for (const matrix of instances(mesh)) {
      c.copy(mesh.geometry.boundingSphere.center).applyMatrix4(matrix);
      const near = this.nodes.reduce((a, b) => (Math.hypot(b.x - c.x, b.y + c.z) < Math.hypot(a.x - c.x, a.y + c.z) ? b : a));
      const key = [near.id, m.side, cut ? `${m.map?.uuid}:${m.alphaTest}` : ''].join('|');
      const e = this.by.get(key) || this.by.set(key, { m, cut, items: [], refs: new Set() }).get(key);
      e.items.push({ geo: mesh.geometry, matrix: matrix.clone() }); e.refs.add(ref);
    }
    mesh.castShadow = false;
  }
  build() {
    for (const [key, { m, cut, items, refs }] of this.by) {
      const mat = new T.MeshBasicMaterial({ side: m.side });
      if (cut) { mat.map = m.map; mat.alphaTest = m.alphaTest; }
      const p = new T.Mesh(bake(items, cut ? ['position', 'uv'] : ['position']), mat);
      p.name = `static-shadow:${key}`; p.castShadow = true; p.userData.refs = [...refs];
      this.group.add(p);
    }
    this.by.clear();
  }
}
function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }

// ── 分塊 ──
const cellOf = (x, z, size) => `${Math.floor(x / size)}:${Math.floor(z / size)}`;
// 依三角形所在的方格拆成多個網格，收進一個群組：頂點屬性共用同一份，只有索引不同，所以沒有接縫
export function tiled(mesh, size, name = mesh.name) {
  const geo = mesh.geometry, by = new Map(), p = geo.attributes.position, src = geo.index || { count: p.count, getX: (i) => i }, v = new T.Vector3(), g = new T.Group();
  g.name = name;
  for (let i = 0; i < src.count; i += 3) {
    const a = src.getX(i), b = src.getX(i + 1), c = src.getX(i + 2);
    const key = cellOf((p.getX(a) + p.getX(b) + p.getX(c)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3, size);
    (by.get(key) || by.set(key, []).get(key)).push(a, b, c);
  }
  for (const [key, idx] of by) {
    const t = withIndex(geo, idx), box = new T.Box3();
    // 外框只算這一塊用到的頂點（內建算法會把共用的整份頂點都算進去）
    for (const i of idx) box.expandByPoint(v.fromBufferAttribute(p, i));
    t.boundingBox = box; t.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const m = new T.Mesh(t, mesh.material); m.name = `${name}:${key}`; m.receiveShadow = mesh.receiveShadow; m.castShadow = mesh.castShadow; m.renderOrder = mesh.renderOrder; g.add(m);
  }
  return g;
}
function withIndex(geo, idx) {
  const t = new T.BufferGeometry();
  for (const [name, a] of Object.entries(geo.attributes)) t.setAttribute(name, a);
  t.setIndex(idx); return t;
}
// InstancedMesh 依實例位置拆成幾批
export function splitInstances(im, size) {
  const by = new Map(), m = new T.Matrix4(), c = new T.Color(), g = new T.Group(); g.name = im.name;
  for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); const key = cellOf(m.elements[12], m.elements[14], size); (by.get(key) || by.set(key, []).get(key)).push(i); }
  for (const [key, list] of by) {
    const o = new T.InstancedMesh(im.geometry, im.material, list.length);
    list.forEach((i, k) => { im.getMatrixAt(i, m); o.setMatrixAt(k, m); if (im.instanceColor) { im.getColorAt(i, c); o.setColorAt(k, c); } });
    o.computeBoundingSphere(); o.name = `${im.name}:${key}`; o.receiveShadow = im.receiveShadow; o.castShadow = im.castShadow; o.renderOrder = im.renderOrder; g.add(o);
  }
  return g;
}
// 把場景裡的網格換成分塊版
export function chunk(mesh, size) {
  const g = mesh.isInstancedMesh ? splitInstances(mesh, size) : tiled(mesh, size), at = mesh.parent;
  mesh.removeFromParent(); at.add(g); if (mesh.isInstancedMesh) mesh.dispose();
  return g;
}
// 整塊都在濃霧（fog.far）之外的不畫：那裡已經完全是霧色，樹木也用同一條距離
export class FogCull {
  constructor(objects) {
    this.list = [];
    for (const o of objects) o?.traverse((m) => {
      if (!m.geometry || m.isSprite) return;
      m.updateWorldMatrix(true, false);
      if (m.isInstancedMesh && !m.boundingSphere) m.computeBoundingSphere();
      m.geometry.boundingSphere || m.geometry.computeBoundingSphere();
      this.list.push([m, (m.isInstancedMesh ? m.boundingSphere : m.geometry.boundingSphere).clone().applyMatrix4(m.matrixWorld)]);
    });
  }
  update(at, far) { for (const [m, s] of this.list) m.visible = s.center.distanceTo(at) - s.radius < far; }
}

// ── 遠處建築 ──
// far-tris.json（scripts/bake_floor_085_far.py 產生）記著每個建築網格從八個方向各看得到哪些三角形；
// FAR 公尺外只畫看得到的那些，屋內、屋底與背面不畫。頂點共用同一份。
// DISTANT 公尺外（1 公尺剩八個像素）再把落在同一小格（最長邊的 1/60，約一個像素）的頂點併成一個。
const FAR = 28, DISTANT = 45;
export class FarBuildings {
  constructor(groups, data) {
    this.list = []; const cache = new Map();
    for (const g of groups) g.traverse((o) => {
      const d = o.isMesh && data[o.name]; if (!d) return;
      const full = o.geometry;
      if (full.index.count !== d.tris * 3) { console.warn(`far-tris.json 與 ${o.name} 不符，請重跑 scripts/bake_floor_085_far.py`); return; }
      if (!cache.has(full)) cache.set(full, d.seen.map((b) => {
        const bits = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), idx = [];
        for (let t = 0; t < d.tris; t++) if (bits[t >> 3] >> (t & 7) & 1) idx.push(full.index.getX(t * 3), full.index.getX(t * 3 + 1), full.index.getX(t * 3 + 2));
        full.boundingSphere || full.computeBoundingSphere();
        const far = withIndex(full, idx); far.boundingSphere = full.boundingSphere;
        return { far, tiny: coarse(far, 60, true) };
      }));
      o.updateWorldMatrix(true, false);
      this.list.push({ o, full, far: cache.get(full), inv: o.matrixWorld.clone().invert(), at: full.boundingSphere.center.clone().applyMatrix4(o.matrixWorld) });
    });
  }
  update(camera) {
    const v = new T.Vector3();
    for (const { o, full, far, inv, at } of this.list) {
      const d = at.distanceTo(camera);
      if (d < FAR) { o.geometry = full; continue; }
      v.copy(camera).applyMatrix4(inv).sub(full.boundingSphere.center);
      o.geometry = far[(Math.floor(Math.atan2(v.x, v.z) / (Math.PI * 2) * far.length) + far.length) % far.length][d > DISTANT ? 'tiny' : 'far'];
    }
  }
}

// ── 遠處鎮民（手機）──
// FOLK_FAR 公尺外身高只剩四十多個像素（橫拿），一小格約一個像素：把落在同一小格（全高的 1/34）又在貼圖同一塊的頂點併成一個，三角形約剩三分之一。
// 頂點、骨架權重與表情沿用原本的，只換索引。
// FOLK_DOT 公尺外身高不到二十個像素，小格再放大到全高的 1/20。
// facing：朝向不同的面不共用頂點（平面多的建築，明暗才不會變）。
const FOLK_FAR = 16, FOLK_DOT = 28;
export function coarse(geo, cells = 34, facing = false) {
  geo.boundingBox || geo.computeBoundingBox();
  const p = geo.attributes.position, uv = geo.attributes.uv, nor = facing && geo.attributes.normal, v = new T.Vector3(), size = geo.boundingBox.getSize(new T.Vector3()), step = Math.max(size.x, size.y, size.z) / cells;
  const cell = [], rep = [], first = new Map(), idx = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(geo.boundingBox.min).divideScalar(step).floor();
    cell[i] = `${v.x},${v.y},${v.z}`;
    const key = uv ? `${cell[i]}|${Math.floor(uv.getX(i) * 12)},${Math.floor(uv.getY(i) * 12)}${nor ? `|${Math.round(nor.getX(i) * 2)},${Math.round(nor.getY(i) * 2)},${Math.round(nor.getZ(i) * 2)}` : ''}` : cell[i];
    if (!first.has(key)) first.set(key, i); rep[i] = first.get(key);
  }
  const seen = new Set();
  for (let t = 0; t < geo.index.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => geo.index.getX(t + k));
    if (cell[a] === cell[b] || cell[b] === cell[c] || cell[a] === cell[c]) continue;
    const key = [cell[a], cell[b], cell[c]].sort().join('|'); if (seen.has(key)) continue;
    seen.add(key); idx.push(rep[a], rep[b], rep[c]);
  }
  const far = withIndex(geo, idx);
  Object.assign(far, { morphAttributes: geo.morphAttributes, morphTargetsRelative: geo.morphTargetsRelative, boundingBox: geo.boundingBox, boundingSphere: geo.boundingSphere });
  return far;
}
export class FarFolk {
  constructor(groups) {
    this.list = groups.map((g) => { const parts = []; g.traverse((o) => { if (o.isSkinnedMesh && o.geometry.index?.count > 900) parts.push({ o, full: o.geometry, far: coarse(o.geometry), dot: coarse(o.geometry, 20) }); }); return { g, parts }; });
  }
  update(camera) { for (const { g, parts } of this.list) { const d = g.position.distanceTo(camera); for (const p of parts) p.o.geometry = d > FOLK_DOT ? p.dot : d > FOLK_FAR ? p.far : p.full; } }
}

// ── 遠處主角（手機）──
// 鏡頭在主角後方八、九公尺，橫拿時全身只有六十多個像素高：小格（全高的 1/CELLS）小於 PIXEL 個實際像素時換成併過的三角形，
// 走近、特寫與合照用完整模型。頂點、骨架權重、表情與貼圖都是原本那一份。
const HERO_CELLS = 100, PIXEL = 1.15;
export class FarHero {
  constructor() { this.list = []; }
  add(holder) { holder.traverse((o) => { if (o.isSkinnedMesh && o.geometry.index?.count > 6000) { const full = o.geometry; full.boundingBox || full.computeBoundingBox(); const s = full.boundingBox.getSize(new T.Vector3()); this.list.push({ o, full, far: coarse(full, HERO_CELLS, true), size: Math.max(s.x, s.y, s.z) }); } }); }
  // pixels：一公尺在畫面上有幾個實際像素；near：這一刻一定要完整模型
  update(pixels, near) { for (const h of this.list) h.o.geometry = !near && h.size / HERO_CELLS * pixels < PIXEL ? h.far : h.full; }
}
