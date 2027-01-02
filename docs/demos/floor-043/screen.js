// 大牆擋視線。站在街上，一棟樓後面往往藏著整片街坊，送去畫也只是白算。
// 從眼睛望向一個實心方塊，方塊背後有一塊看不見的區域，整個落在裡面的東西就不必畫。
// 判斷偏保守：眼睛在重新清點以前可能再走幾步，邊緣留出相應的餘地，沒把握就照畫。
// 純計算，不碰場景，檢查程式也能直接用。
const FACES = [
  [0, -1, [0, 2, 6, 4]],
  [0, 1, [1, 5, 7, 3]],
  [1, -1, [0, 4, 5, 1]],
  [1, 1, [2, 3, 7, 6]],
  [2, -1, [0, 1, 3, 2]],
  [2, 1, [4, 6, 7, 5]],
];
// 最多同時用幾面牆。再多收效很小，每件東西卻都要多比一次。
export const MOST = 10;
// 每個平面佔五格：法線、常數，以及眼睛走一步時邊界在單位距離上會偏多少。
const SPAN = 5;

// m 是把單位方塊（邊長一，中心在原點）擺到世界裡的矩陣。
// 傳回 null 表示眼睛在方塊裡、貼得太近，或方塊太小。
export function shadowOf(m, eye, step) {
  const corner = [];
  for (let i = 0; i < 8; i++) {
    const x = (i & 1) - 0.5,
      z = (i >> 2) - 0.5;
    let y = ((i >> 1) & 1) - 0.5;
    const p = [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);
    corner.push(p);
  }
  // 貼著地面的牆往下延伸。視線穿不過地面，牆腳下方沒有縫。
  const base = Math.min(...corner.map((p) => p[1]));
  if (base < 0.6 && base > -4 && eye[1] > base) for (const p of corner) if (p[1] - base < 0.05) p[1] -= 30;
  const mid = [0, 1, 2].map((k) => corner.reduce((n, p) => n + p[k], 0) / 8);
  const front = [],
    planes = [];
  const push = (n, d, drift) => planes.push(n[0], n[1], n[2], d, drift);
  for (const [, , [a, b, c]] of FACES) {
    const [p, q, r] = [corner[a], corner[b], corner[c]],
      u = q.map((v, k) => v - p[k]),
      w = r.map((v, k) => v - p[k]);
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const len = Math.hypot(...n);
    if (len < 1e-6) return null;
    n = n.map((v) => v / len);
    // 法線一律朝外。
    if (n.reduce((s, v, k) => s + v * (p[k] - mid[k]), 0) < 0) n = n.map((v) => -v);
    const away = n.reduce((s, v, k) => s + v * (eye[k] - p[k]), 0);
    front.push(away > 0);
    // 朝著眼睛的面：東西要在它的後面。
    if (away > 0) push(n.map((v) => -v), n.reduce((s, v, k) => s + v * p[k], 0), 0);
  }
  if (!front.some(Boolean)) return null;
  // 一面朝眼睛、一面背著眼睛的兩個面，交界就是輪廓。
  for (let i = 0; i < 6; i++)
    for (let j = i + 1; j < 6; j++) {
      if (front[i] === front[j]) continue;
      const both = FACES[i][2].filter((k) => FACES[j][2].includes(k));
      if (both.length !== 2) continue;
      const [p, q] = both.map((k) => corner[k]),
        a = p.map((v, k) => v - eye[k]),
        b = q.map((v, k) => v - eye[k]);
      let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const len = Math.hypot(...n);
      if (len < 1e-6) return null;
      n = n.map((v) => v / len);
      if (n.reduce((s, v, k) => s + v * (mid[k] - eye[k]), 0) < 0) n = n.map((v) => -v);
      // 眼睛到這條邊有多近。越近，走一步時邊界掃過的範圍越大。
      const e = q.map((v, k) => v - p[k]),
        t = Math.min(1, Math.max(0, -a.reduce((s, v, k) => s + v * e[k], 0) / e.reduce((s, v) => s + v * v, 0))),
        gap = Math.hypot(...a.map((v, k) => v + t * e[k]));
      if (gap < step * 1.5 + 0.5) return null;
      push(n, -n.reduce((s, v, k) => s + v * eye[k], 0), step / gap);
    }
  return planes;
}
// 眼睛看這個方塊有多大。用來挑最值得的幾面牆。
export const extent = (area, x, y, z, eye) => area / Math.max(1, (x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2);
// 一顆球是不是完全藏在某一面牆後面。off 是球心到眼睛的距離。
export function hidden(walls, x, y, z, r, off) {
  outer: for (const w of walls) {
    for (let p = 0; p < w.length; p += SPAN)
      if (w[p] * x + w[p + 1] * y + w[p + 2] * z + w[p + 3] < r + 0.3 + w[p + 4] * (off + r)) continue outer;
    return true;
  }
  return false;
}
// 一堆東西的外框和這些牆的關係。整堆藏住就傳回 true，否則把可能擋到其中一部分的牆收進 some。
export function sift(walls, { min, max }, eye, some) {
  some.length = 0;
  const far = Math.sqrt(
    Math.max(Math.abs(min.x - eye[0]), Math.abs(max.x - eye[0])) ** 2 +
      Math.max(Math.abs(min.y - eye[1]), Math.abs(max.y - eye[1])) ** 2 +
      Math.max(Math.abs(min.z - eye[2]), Math.abs(max.z - eye[2])) ** 2,
  );
  outer: for (const w of walls) {
    let whole = true;
    for (let p = 0; p < w.length; p += SPAN) {
      const a = w[p],
        b = w[p + 1],
        c = w[p + 2];
      if (a * (a > 0 ? max.x : min.x) + b * (b > 0 ? max.y : min.y) + c * (c > 0 ? max.z : min.z) + w[p + 3] < 0.3) continue outer;
      if (whole && a * (a > 0 ? min.x : max.x) + b * (b > 0 ? min.y : max.y) + c * (c > 0 ? min.z : max.z) + w[p + 3] < 0.3 + w[p + 4] * far) whole = false;
    }
    if (whole) return true;
    some.push(w);
  }
  return false;
}
// 把一批東西按位置分成小堆，每堆最多 most 件或邊長不超過 wide 公尺。整堆看不見就不必逐件檢查。
// spheres 每四格一件：球心和半徑。傳回重排後的編號，以及每堆的起訖。
export function heap(spheres, most = 40, wide = 9) {
  const total = spheres.length / 4,
    order = new Int32Array(total).map((_, i) => i),
    cells = [];
  const split = (from, to) => {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (let j = from; j < to; j++)
      for (let k = 0; k < 3; k++) {
        const v = spheres[order[j] * 4 + k];
        if (v < lo[k]) lo[k] = v;
        if (v > hi[k]) hi[k] = v;
      }
    const size = hi.map((v, k) => v - lo[k]),
      axis = size.indexOf(Math.max(...size));
    if (to - from <= most || size[axis] <= wide) {
      // 堆裡維持原來的先後，貼在一起的東西畫的次序不變。
      order.subarray(from, to).sort();
      cells.push([from, to]);
      return;
    }
    const cut = (lo[axis] + hi[axis]) / 2;
    let a = from;
    for (let j = from; j < to; j++)
      if (spheres[order[j] * 4 + axis] < cut) {
        const t = order[a];
        order[a++] = order[j];
        order[j] = t;
      }
    split(from, a);
    split(a, to);
  };
  if (total) split(0, total);
  return { order, cells };
}
