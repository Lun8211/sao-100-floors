// 手機幾何檔的戶外分區開關（floor-007）：遠區關小件、樹冠換低面數，投影只留主要量體。
// 只在 perfTier.geometry === 'lite' 啟用；?zones=0 單獨關閉、?geo=full 整組退回原本的幾何。
// 本檔只動顯示：不改高度、碰撞、座標與任何數值。距離門檻為 provisional，待實機校準。

/** 有邊界的城區：鏡頭離外緣超過 LOD.far 就切成遠景。roots 為 scene 頂層群組的 name。 */
export const OUTDOOR_ZONES = Object.freeze([
  { id: 'volupta', x: 0, z: 0, r: 95, roots: ['volupta-palazzi', 'volupta-piazza', 'volupta-leisure', 'volupta-coast', 'casino-dress'] },
  { id: 'lectio', x: 255, z: -150, r: 56, roots: ['lectio-city'] },
  { id: 'megastructure', x: 282, z: -44, r: 56, roots: ['lectio-megastructure'] },
  { id: 'hill-town', x: 300, z: 60, r: 95, roots: ['hill-town'] },
  { id: 'estates', x: 170, z: 32, r: 45, roots: ['estates'] },
  { id: 'tribula', x: -107, z: -98, r: 45, roots: ['tribula'] },
  { id: 'waystation', x: 128, z: -118, r: 40, roots: ['waystation'] },
].map(Object.freeze));
/** 撒滿全圖的植被與石塊：沒有單一中心，切格後每格自己判斷遠近。 */
export const SCATTER_ROOTS = Object.freeze(['east-land', 'map-landmarks', 'terrain-f007']);

export const LOD = Object.freeze({
  far: 70,        // 公尺，鏡頭到區塊外緣；第一級距離
  hysteresis: 12, // 回近景要再靠近這麼多，避免邊界閃爍
  levels: Object.freeze([[70, .75], [150, 1.6]].map(Object.freeze)), // [距離, 半徑]：更遠時，半徑低於此值的件不畫（約合畫面 9 像素以下）
  foliageFar: 40, foliageCell: 70, foliageSplit: 40, // 樹冠面數最集中：格子切小、較近就換低面數，站在城裡才壓得住
  shadowMin: .9,  // 投影清單：半徑低於此值不送進陰影圖（1024 圖涵蓋 160m，直徑 1.8m 約 11 格）
  cell: 100,      // 大範圍實例切格邊長
  splitRadius: 70, splitTris: 3000, // 散布半徑與面數都超過才切，免得 draw call 白漲
});

/** 遠近判定（含遲滯）。d 為鏡頭到區塊外緣的距離，負值代表在區內。 */
export function isFar(d, wasFar, { far = LOD.far, hysteresis = LOD.hysteresis } = {}) {
  return wasFar ? d > far - hysteresis : d > far;
}
export const zoneDistance = (z, x, y, zz) => Math.hypot(x - z.x, y - (z.y ?? 0), zz - z.z) - z.r;
/** 目前該用第幾級距離（0＝近景全畫），含遲滯。 */
export function lodLevel(d, was, levels = LOD.levels) {
  let k = 0; levels.forEach(([far], i) => { if (isFar(d, was > i, { far })) k = i + 1; }); return k;
}
/** radii 由大到小；回傳半徑不低於 min 的件數。 */
export function countAtLeast(radii, min) { let n = 0; while (n < radii.length && radii[n] >= min) n++; return n; }
/** 點位依 cell 分組，回傳 index 陣列的陣列。 */
export function splitCells(points, cell = LOD.cell) {
  const m = new Map();
  points.forEach(([x, z], i) => { const k = Math.floor(x / cell) + ',' + Math.floor(z / cell); (m.get(k) ?? m.set(k, []).get(k)).push(i); });
  return [...m.values()];
}

const triCount = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

export function createOutdoorLod(THREE, scene) {
  const parts = [], seen = new WeakSet(), lowOf = new Map(), roots = new Map(), sizes = new WeakMap(), last = new THREE.Vector3(Infinity, 0, 0);
  for (const z of OUTDOOR_ZONES) for (const name of z.roots) roots.set(name, z);
  for (const name of SCATTER_ROOTS) roots.set(name, null);
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color();
  let frame = 0, farCount = 0;

  /** 80 面樹冠 → 20 面，尺寸對齊原本的包圍盒；法線沿用球面，受光不變成碎面。 */
  function lowFoliage(g) {
    if (g.type !== 'IcosahedronGeometry' || g.parameters?.detail !== 1) return null;
    if (lowOf.has(g)) return lowOf.get(g);
    const low = new THREE.IcosahedronGeometry(1, 0), size = new THREE.Vector3(), mid = new THREE.Vector3(), lowSize = new THREE.Vector3();
    if (!g.boundingBox) g.computeBoundingBox();
    g.boundingBox.getSize(size); g.boundingBox.getCenter(mid);
    low.computeBoundingBox(); low.boundingBox.getSize(lowSize);
    const p = low.attributes.position, n = low.attributes.normal;
    for (let i = 0; i < p.count; i++) n.setXYZ(i, ...v.fromBufferAttribute(p, i).normalize().toArray());
    low.scale(size.x / lowSize.x * 1.04, size.y / lowSize.y * 1.04, size.z / lowSize.z * 1.04).translate(mid.x, mid.y, mid.z); // 面數少會縮水，略放大補回輪廓
    for (const name of Object.keys(g.attributes)) if (!low.attributes[name]) { lowOf.set(g, null); return null; } // 有自訂屬性就不換
    lowOf.set(g, low); return low;
  }
  const meshRadius = (o) => { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); return o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(); };
  /** 每件的半徑，已把 o 的實例改排成由大到小；遠景與投影只要取前 n 件，不必多一次 draw call。 */
  function sortedRadii(o) {
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const base = o.geometry.boundingSphere.radius, items = [];
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); const it = { m: m4.clone(), r: m4.getMaxScaleOnAxis() * base }; if (o.instanceColor) { o.getColorAt(i, c); it.c = c.clone(); } items.push(it); }
    items.sort((p, q) => q.r - p.r);
    items.forEach((it, i) => { o.setMatrixAt(i, it.m); if (it.c) o.setColorAt(i, it.c); });
    o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true;
    return items.map((it) => it.r);
  }
  const glows = (o) => [o.material].flat().some((m) => m.emissiveIntensity > 0 && m.emissive?.getHex());

  function split(o) {
    if (!o.boundingSphere) o.computeBoundingSphere();
    const leafy = !!lowFoliage(o.geometry);
    if (o.boundingSphere.radius < (leafy ? LOD.foliageSplit : LOD.splitRadius) || triCount(o.geometry) * o.count < LOD.splitTris) return [o];
    const pts = []; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); pts.push([m4.elements[12], m4.elements[14]]); }
    const cells = splitCells(pts, leafy ? LOD.foliageCell : LOD.cell); if (cells.length < 2) return [o];
    const out = cells.map((ids) => {
      const m = new THREE.InstancedMesh(o.geometry, o.material, ids.length);
      ids.forEach((id, i) => { o.getMatrixAt(id, m4); m.setMatrixAt(i, m4); if (o.instanceColor) { o.getColorAt(id, c); m.setColorAt(i, c); } });
      m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.name = o.name; m.userData = { ...o.userData };
      m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.updateMatrix(); m.matrixAutoUpdate = false;
      m.computeBoundingSphere(); o.parent.add(m); m.updateMatrixWorld(true); return m;
    });
    o.parent.remove(o); o.dispose(); return out;
  }

  function register(root, zone) {
    const found = []; root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || seen.has(o) || o.isSkinnedMesh || !o.frustumCulled || o.instanceMatrix?.usage === THREE.DynamicDrawUsage) return;
      for (let a = o; a && a !== root; a = a.parent) if (a.name === 'style-detail') { seen.add(o); return; } // 細雕件已有自己的距離開關
      found.push(o);
    });
    for (const o of found) {
      seen.add(o);
      if (o.name === 'boulder-caps') continue; // 會擺動的石帽由原模組逐幀寫矩陣，不切也不排序
      for (const m of o.isInstancedMesh ? split(o) : [o]) {
        seen.add(m);
        const inst = m.isInstancedMesh, radii = inst ? sortedRadii(m) : [meshRadius(m)], low = inst ? lowFoliage(m.geometry) : null;
        if (m.castShadow) {
          const n = countAtLeast(radii, LOD.shadowMin);
          if (!n) m.castShadow = false;
          else if (n < radii.length) { let shown = 0; m.onBeforeShadow = () => { shown = m.count; m.count = Math.min(shown, n); }; m.onAfterShadow = () => { m.count = shown; }; }
        }
        const counts = [radii.length, ...LOD.levels.map(([, min]) => (glows(m) || !m.visible ? radii.length : countAtLeast(radii, min)))]; // 會發光的窗與燈一律保留，夜景不破
        if (!low && counts.every((n) => n === radii.length)) continue;
        let area = zone;
        if (m !== o || !zone) { const s = inst ? (m.boundingSphere ?? (m.computeBoundingSphere(), m.boundingSphere)) : m.geometry.boundingSphere; v.copy(s.center).applyMatrix4(m.matrixWorld); area = { x: v.x, y: v.y, z: v.z, r: s.radius }; }
        parts.push({ mesh: m, inst, area, counts, near: m.geometry, low, level: 0, leafFar: false });
      }
    }
  }

  return {
    get stats() { return { parts: parts.length, far: farCount }; },
    /** 城區分批建構，物件會晚到：群組的子物件數有變才重新登記，已登記的不重做。 */
    scan() {
      for (const o of scene.children) {
        if (!roots.has(o.name) || sizes.get(o) === o.children.length) continue;
        register(o, roots.get(o.name)); sizes.set(o, o.children.length);
      }
    },
    update(camera) {
      const p = camera.position, jumped = last.distanceToSquared(p) > 625; // 傳送或切視角立即重判
      if (frame++ % 10 && !jumped) return;
      this.scan();
      last.copy(p); farCount = 0;
      for (const q of parts) {
        const d = zoneDistance(q.area, p.x, p.y, p.z), k = lodLevel(d, q.level);
        if (k) farCount++;
        if (q.low) { const f = isFar(d, q.leafFar, { far: LOD.foliageFar }); if (f !== q.leafFar) { q.leafFar = f; q.mesh.geometry = f ? q.low : q.near; } }
        if (k === q.level) continue;
        const n = q.counts[k]; q.level = k;
        if (q.counts[0] !== q.counts.at(-1)) q.mesh.visible = n > 0;
        if (q.inst && n) q.mesh.count = n;
      }
    },
  };
}

/** 高面數模型的替身影子：只寫進陰影圖、主畫面不留像素；人形影子在 1024 圖上約 11×3 格，用膠囊代替。 */
export function useShadowStandIn(THREE, model, height) {
  model.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  const s = new THREE.Mesh(new THREE.CapsuleGeometry(.22, Math.max(.1, height - .44), 2, 8), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  s.name = 'shadow-stand-in'; s.scale.setScalar(1 / (model.scale.x || 1)); s.position.y = height / 2 / (model.scale.y || 1); s.castShadow = true; model.add(s);
  return s;
}
