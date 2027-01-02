// 只畫鏡頭裡的實例。一個網格裝了幾百棟房子、幾百棵樹時，three 只會整組判斷，背後的也照畫。
// 這裡每格挑出看得到的搬到前面，再設定要畫幾個；鏡頭沒動、看到的還是同一批，就什麼都不做。
// 只適用「每個實例只有位置（與顏色）」的網格；另外帶屬性的（花叢、蒸氣）不能用。
import * as THREE from 'three';
import { min } from './math.mjs';

// 名稱 → 超過幾公尺就不畫。花燈遠了只看得到光暈，光暈是另外畫的
// 庭院沒有用：打鬥時鏡頭每格都在動，八百多個鍊環每格重挑重傳，量起來沒有比較快（2026-12-25）
const FAR = {
    houses: Infinity, 'houses-near': Infinity, 'flower-lamps': 75, trees: Infinity, chains: Infinity, sleepers: 90,
    'slag-heaps': Infinity, rocks: Infinity,
  },
  HOUSE = 40, // 房子近到幾公尺才用細的那一版；再遠用省掉小零件的（near-houses.mjs 的 plain）。40 公尺換，看得出來的點不到千分之七；28 公尺是千分之十八
  SIMPLE = 56; // 樹超過幾公尺換成簡單的樹形（build.mjs 的 treeShapes 另外做一份，放在 userData.far）

export function createCull(root) {
  const sets = [],
    clumps = []; // 花是一大片一起畫的，不能逐片挑，整片在霧裡看不到時才不畫
  root.traverse(o => {
    if (!o.isInstancedMesh) return;
    if (o.name === 'blooms') return void clumps.push(o);
    if (!(o.name in FAR) || (o.count < 8 && !o.userData.far)) return;
    o.geometry.computeBoundingSphere();
    const ball = o.geometry.boundingSphere,
      n = o.count,
      from = o.instanceMatrix.array.slice(0, n * 16),
      tint = o.instanceColor?.array.slice(0, n * 3),
      at = new Float32Array(n * 4),
      m = new THREE.Matrix4(),
      p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      m.fromArray(from, i * 16);
      p.copy(ball.center).applyMatrix4(m);
      at.set([p.x, p.y, p.z, ball.radius * m.getMaxScaleOnAxis()], i * 4);
    }
    o.frustumCulled = false;
    const near = o.name.startsWith('houses');
    if (near) o.renderOrder = o.name === 'houses' ? -1 : -2;
    sets.push({
      n,
      from,
      tint,
      at,
      name: o.name,
      order: near && Array.from({ length: n }, (_, i) => i),
      dist: near && new Float32Array(n),
      far: FAR[o.name], fog: o.material.fog, parts: [{ o }],
    });
  });
  for (const { parts, n } of sets) {
    const [{ o }] = parts,
      simple = o.userData.far;
    if (!simple) continue;
    const t = new THREE.InstancedMesh(simple, o.material, n);
    t.name = o.name + '-far';
    if (o.instanceColor) t.instanceColor = o.instanceColor.clone();
    t.frustumCulled = false;
    t.renderOrder = o.renderOrder;
    o.parent.add(t);
    parts.push({ o: t });
  }
  for (const { parts } of sets) for (const q of parts) Object.assign(q, { key: -1, now: 0, k: 0 });
  const view = new THREE.Matrix4(),
    last = new THREE.Matrix4(),
    frustum = new THREE.Frustum(),
    planes = new Float32Array(24),
    ball = new THREE.Vector3();
  let mode = -1,
    was = 0;
  // reach：吃霧的東西超過幾公尺就完全看不到（core/walk-zone.mjs 照現在的霧算）。step.whole = true：不看距離、不換簡單的樹形，比對用
  const step = (camera, reach = Infinity) => {
    if (step.whole) reach = Infinity;
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const want = step.whole ? 1 : 0;
    if (want === mode && reach === was && view.equals(last)) return;
    mode = want;
    was = reach;
    last.copy(view);
    frustum.setFromProjectionMatrix(view);
    frustum.planes.forEach((q, i) => planes.set([q.normal.x, q.normal.y, q.normal.z, q.constant], i * 4));
    const { x: ex, y: ey, z: ez } = camera.position;
    for (const o of clumps) {
      const { center, radius } = o.boundingSphere;
      o.visible = ball.copy(center).distanceTo(camera.position) - radius <= reach;
    }
    for (const { n, from, at, tint, parts, name, order, dist, far: most, fog } of sets) {
      const far = min(most, fog ? reach : Infinity);
      for (const q of parts) q.k = q.now = 0;
      // 房子大、又會互相擋住：近的先畫，被擋住的像素就不用算
      if (order) {
        for (let i = 0, j = 0; i < n; i++, j += 4) dist[i] = (at[j] - ex) ** 2 + (at[j + 1] - ey) ** 2 + (at[j + 2] - ez) ** 2;
        order.sort((a, b) => dist[a] - dist[b]);
      }
      for (let e = 0; e < n; e++) {
        const i = order ? order[e] : e,
          j = i * 4,
          x = at[j],
          y = at[j + 1],
          z = at[j + 2],
          r = at[j + 3],
          d = (x - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2;
        if (far < Infinity && d > (far + r) ** 2) continue;
        let out = false;
        for (let q = 0; q < 24 && !out; q += 4) out = planes[q] * x + planes[q + 1] * y + planes[q + 2] * z + planes[q + 3] < -r;
        if (out) continue;
        const q = parts.length > 1 && d > (step.near[name] ?? SIMPLE) ** 2 && !step.whole ? parts[1] : parts[0],
          to = q.o.instanceMatrix.array;
        // 先抄過去再比對：同一批的話，內容本來就一樣
        for (let e = 0, a = i * 16, b = q.k * 16; e < 16; e++) to[b + e] = from[a + e];
        if (tint) for (let e = 0; e < 3; e++) q.o.instanceColor.array[q.k * 3 + e] = tint[i * 3 + e];
        q.now = (q.now * 31 + i + 1) | 0;
        q.k++;
      }
      for (const q of parts) {
        const { o, k, now } = q;
        if (now === q.key && o.count === k) continue;
        q.key = now;
        o.count = k;
        o.visible = k > 0;
        for (const a of [o.instanceMatrix, tint && o.instanceColor]) {
          if (!a) continue;
          a.clearUpdateRanges();
          a.addUpdateRange(0, k * a.itemSize);
          a.needsUpdate = true;
        }
      }
    }
  };
  step.whole = false;
  step.near = { 'houses-near': HOUSE };
  return step;
}
