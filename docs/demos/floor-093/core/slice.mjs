// 只畫看得到的那幾段。整條路的鐵架、整座山的地形各合成一個大網格，three.js 只會整個判斷：露出一角就從頭畫到尾，背後的也畫。
// 建好地圖時，把面照位置排成一格一格（形狀不變，只換先後），每一格畫面只畫鏡頭裡的那幾段。
// 2026-12-26 在 iPhone 上直接比：面數少三到五成，滿載時一格平均省 3%，最多 11%；電腦上幾乎沒有差別。
//   const slices = createSlices(root)；每格 slices(camera, reach)；slices.whole = true：照舊全部畫；slices.near = true：不換簡化的形狀。比對用
//   reach：吃霧的東西超過幾公尺就完全看不到（core/walk-zone.mjs 照現在的霧算）
// 只管不會動、不透明、沒有蒙皮、不是實例的大網格，其他的原樣。另外兩個記號寫在網格的 userData：
//   flat：半透明但只有薄薄一層、自己不會疊到自己，照樣可以切
//   far：[幾公尺以內的頂點併成一個, 離鏡頭超過幾公尺]，遠看換成簡化的形狀（core/coarse.mjs）
import { Frustum, Matrix4, Mesh } from 'three';
import { coarse } from './coarse.mjs';
import { floor, max, min, hypot } from './math.mjs';
import { inSteps } from './steps.mjs';

const LEAST = 1500, // 面數比這個少的不值得切
  CELL = 26, // 一格幾公尺。庭院小，另外指定小一點的
  MOST = 14, // 一邊最多切幾格：山很大，切太細會變成一大堆小段
  PAD = 0.4, // 格子的包圍球多留幾公尺
  GAP = 700, // 兩段中間看不到的面比這個少，就一起畫，省一次繪製
  LAND = 1000; // 比這個寬的是鋪到地平線的地面：在霧裡也擋著後面的天空，不能因為看不清楚就拿掉

// 希爾伯特曲線：相鄰的格子編號也相鄰，看得到的一片才會連成少少幾段。n 是 2 的次方
export function hilbert(n, x, y) {
  let d = 0;
  for (let s = n >> 1; s > 0; s >>= 1) {
    const rx = x & s ? 1 : 0,
      ry = y & s ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (!ry) {
      if (rx) {
        x = n - 1 - x;
        y = n - 1 - y;
      }
      [x, y] = [y, x];
    }
  }
  return d;
}

// 把 index 照位置重排，回傳每一格的 { start, count, x, y, z, r }（start、count 是 index 的位置，球在網格自己的座標）
export function sortFaces(pos, index, cell = CELL) {
  const n = index.length / 3,
    P = (i, k) => pos[index[i] * 3 + k];
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  const cx = new Float32Array(n),
    cz = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    cx[f] = (P(f * 3, 0) + P(f * 3 + 1, 0) + P(f * 3 + 2, 0)) / 3;
    cz[f] = (P(f * 3, 2) + P(f * 3 + 1, 2) + P(f * 3 + 2, 2)) / 3;
    x0 = min(x0, cx[f]);
    x1 = max(x1, cx[f]);
    z0 = min(z0, cz[f]);
    z1 = max(z1, cz[f]);
  }
  const wide = max(cell, max(x1 - x0, z1 - z0) / (max(x1 - x0, z1 - z0) > 4 * min(x1 - x0, z1 - z0) ? 64 : MOST)),
    size = 1 << Math.ceil(Math.log2(max(2, max(x1 - x0, z1 - z0) / wide + 1))),
    key = new Uint32Array(n),
    order = new Uint32Array(n);
  for (let f = 0; f < n; f++) {
    key[f] = hilbert(size, floor((cx[f] - x0) / wide), floor((cz[f] - z0) / wide));
    order[f] = f;
  }
  // 同一格裡維持原本的先後：貼在一起的面，後畫的要照舊蓋在上面
  order.sort((a, b) => key[a] - key[b] || a - b);
  const sorted = new index.constructor(index.length),
    cells = [];
  let last = -1,
    box = null;
  const close = end => {
    if (!box) return;
    const [a, b, c, d, e, f] = box;
    cells.push({
      start: box.start, count: end - box.start, x: (a + d) / 2, y: (b + e) / 2, z: (c + f) / 2,
      r: hypot(d - a, e - b, f - c) / 2 + PAD,
    });
  };
  order.forEach((f, i) => {
    if (key[f] !== last) {
      close(i * 3);
      last = key[f];
      box = Object.assign([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], { start: i * 3 });
    }
    for (let k = 0; k < 3; k++) {
      const v = index[f * 3 + k];
      sorted[i * 3 + k] = v;
      for (let q = 0; q < 3; q++) {
        box[q] = min(box[q], pos[v * 3 + q]);
        box[q + 3] = max(box[q + 3], pos[v * 3 + q]);
      }
    }
  });
  close(n * 3);
  return { sorted, cells, span: max(x1 - x0, z1 - z0) };
}

// 看得到的格子連成幾段，寫進 runs（重複使用同一批物件，不要每格配置新的）
export function join(cells, seen, runs, gap = GAP * 3) {
  let n = 0;
  for (let i = 0; i < cells.length; i++) {
    if (!seen[i]) continue;
    const c = cells[i],
      r = n ? runs[n - 1] : null;
    if (r && c.start - (r.start + r.count) <= gap) r.count = c.start + c.count - r.start;
    else {
      const q = (runs[n] ??= { start: 0, count: 0, materialIndex: 0 });
      q.start = c.start;
      q.count = c.count;
      n++;
    }
  }
  return n;
}

export const createSlices = inSteps(function* (root, cell = CELL) {
  const sets = [],
    twins = [],
    all = [];
  root.updateMatrixWorld(true);
  root.traverse(o => o.isMesh && o.userData.far?.length === 2 && twins.push({ o }));
  for (const t of twins) {
    const { o } = t,
      [cell, from] = o.userData.far;
    t.from = from;
    o.geometry.computeBoundingSphere();
    t.ball = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld);
    t.far = new Mesh(coarse(o.geometry, cell), o.material);
    t.far.name = o.name + '.far';
    t.far.visible = false;
    o.add(t.far);
    yield;
  }
  root.traverse(o => o.isMesh && all.push(o));
  for (const o of all) {
    const g = o.geometry,
      m = o.material;
    if (o.isInstancedMesh || o.isSkinnedMesh || !g?.attributes.position || g.isInstancedBufferGeometry) continue;
    if (
      Array.isArray(m) ||
      (m.transparent && !o.userData.flat) ||
      g.groups.length ||
      g.drawRange.count !== Infinity ||
      g.userData.shared
    )
      continue;
    const pos = g.attributes.position;
    if (pos.isInterleavedBufferAttribute || (g.index ? g.index.count : pos.count) / 3 < LEAST) continue;
    if (!g.index) g.setIndex(Array.from({ length: pos.count }, (_, i) => i));
    const { sorted, cells, span } = sortFaces(pos.array, g.index.array, cell);
    yield;
    if (cells.length < 2) continue;
    g.index.array.set(sorted);
    g.index.needsUpdate = true;
    o.material = [m];
    // 格子的位置先換成世界座標：不會動，只要算一次
    const e = o.matrixWorld.elements;
    for (const c of cells) {
      const { x, y, z } = c;
      c.x = e[0] * x + e[4] * y + e[8] * z + e[12];
      c.y = e[1] * x + e[5] * y + e[9] * z + e[13];
      c.z = e[2] * x + e[6] * y + e[10] * z + e[14];
      c.r *= o.matrixWorld.getMaxScaleOnAxis();
    }
    sets.push({
      o,
      g,
      fog: !!m.fog && span < LAND,
      cells,
      seen: new Uint8Array(cells.length), pool: [], runs: [], all: [{ start: 0, count: g.index.count, materialIndex: 0 }],
      at: o.matrixWorld.clone(),
    });
    g.groups = sets.at(-1).all;
  }
  const lens = new Matrix4(),
    last = new Matrix4(),
    view = new Frustum(),
    planes = new Float64Array(24);
  let mode = -1,
    was = 0;
  const step = (camera, reach = Infinity) => {
    lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const want = step.whole ? 2 : step.near ? 1 : 0;
    if (want === mode && reach === was && lens.equals(last)) return;
    mode = want;
    was = reach;
    last.copy(lens);
    view.setFromProjectionMatrix(lens);
    for (let i = 0; i < 6; i++) {
      const p = view.planes[i];
      planes[i * 4] = p.normal.x;
      planes[i * 4 + 1] = p.normal.y;
      planes[i * 4 + 2] = p.normal.z;
      planes[i * 4 + 3] = p.constant;
    }
    const ex = camera.position.x,
      ey = camera.position.y,
      ez = camera.position.z;
    for (const t of twins) {
      const away = !step.whole && !step.near && camera.position.distanceTo(t.ball.center) - t.ball.radius > t.from;
      t.far.visible = away;
      // 不能用 visible 藏：簡化的那一份掛在它底下
      t.o.layers.mask = away ? 0 : 1;
    }
    for (const s of sets) {
      // 會動的（門）就不切：格子的位置是照建好時算的
      if (step.whole || !s.o.matrixWorld.equals(s.at)) {
        s.g.groups = s.all;
        continue;
      }
      const { cells, seen, pool, runs } = s,
        far = s.fog ? reach : Infinity;
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        let on = far < Infinity && (c.x - ex) ** 2 + (c.y - ey) ** 2 + (c.z - ez) ** 2 > (far + c.r) ** 2 ? 0 : 1;
        for (let q = 0; q < 24 && on; q += 4)
          if (planes[q] * c.x + planes[q + 1] * c.y + planes[q + 2] * c.z + planes[q + 3] < -c.r) on = 0;
        seen[i] = on;
      }
      const n = join(cells, seen, pool);
      runs.length = 0;
      for (let i = 0; i < n; i++) runs.push(pool[i]);
      s.g.groups = runs;
    }
  };
  step.whole = step.near = false;
  step.sets = sets;
  return step;
});
