// 按畫面大小換用的精簡面。靠得很近的頂點併成一個，併的距離始終小於一個像素，所以看不出差別。
// 只產生新的索引，頂點沿用原來那份，不多佔顯示卡記憶體。純計算，背景執行緒也能用。
// 每一級併的距離是半徑的幾分之一。px 是半徑小於多少像素才換上，剛好讓這段距離不到一個像素。
const STEPS = [160, 64, 24, 10, 4, 2.4];
export const TOLERANCE = 0.9;
const SIDE = 1024;
// position 和 normal 是純陣列，stride 是每個頂點佔幾格。sort 是零件編號，不同零件不混用。
export function tiers({ position, normal, stride = 3, sort = null, sortStride = 1, index }, radius, center) {
  const out = [];
  let last = index.length;
  for (const step of STEPS) {
    if (last < 60) break;
    const list = snap({ position, normal, stride, sort, sortStride, index }, radius / step, center, radius);
    if (list.length > last * 0.72 || !list.length) continue;
    last = list.length;
    out.push({ index: list, px: TOLERANCE * step });
  }
  return out.reverse();
}
// 只要一級，併的距離由呼叫的人指定，單位和頂點相同。影子只看輪廓，用這個就夠。
export const coarser = (mesh, cell, radius, center) => snap({ stride: 3, sort: null, sortStride: 1, ...mesh }, cell, center, radius);
function snap({ position: p, normal: n, stride, sort, sortStride, index }, cell, center, radius) {
  const count = p.length / 3,
    home = new Int32Array(count).fill(-1),
    grid = new Map(),
    proxy = new Map(),
    reach = (cell * 0.86) ** 2;
  // 逐點找附近有沒有已經選出的代表，有就併過去，沒有就自己當代表。不看格線，倒角不會剛好被切成兩邊。
  const far = (i, c) => (p[i * 3] - p[c * 3]) ** 2 + (p[i * 3 + 1] - p[c * 3 + 1]) ** 2 + (p[i * 3 + 2] - p[c * 3 + 2]) ** 2;
  for (let t = 0; t < index.length; t++) {
    const i = index[t];
    if (home[i] >= 0) continue;
    const x = Math.floor((p[i * 3] - center[0] + radius) / cell) + 1,
      y = Math.floor((p[i * 3 + 1] - center[1] + radius) / cell) + 1,
      z = Math.floor((p[i * 3 + 2] - center[2] + radius) / cell) + 1;
    let best = -1,
      least = reach;
    for (let u = -1; u < 2; u++)
      for (let v = -1; v < 2; v++)
        for (let w = -1; w < 2; w++) {
          const own = grid.get(((x + u) * SIDE + y + v) * SIDE + z + w);
          if (own)
            for (const c of own) {
              const d = far(i, c);
              if (d < least) {
                least = d;
                best = c;
              }
            }
        }
    if (best < 0) {
      best = i;
      const key = (x * SIDE + y) * SIDE + z;
      if (grid.has(key)) grid.get(key).push(i);
      else grid.set(key, [i]);
    }
    home[i] = best;
  }
  // 朝向和零件不同的頂點各留一個，稜角和材質分界才不會糊掉。位置盡量與代表相同，不留縫。
  const facing = (i) => {
    const x = n[i * stride],
      y = n[i * stride + 1],
      z = n[i * stride + 2],
      a = Math.abs(x),
      b = Math.abs(y),
      c = Math.abs(z);
    return a >= b && a >= c ? (x > 0 ? 0 : 1) : b >= c ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5;
  };
  const name = (i) => home[i] * 256 + (n ? facing(i) : 0) + (sort ? sort[i * sortStride + sortStride - 1] * 8 : 0);
  for (let i = 0; i < count; i++) {
    if (home[i] < 0) continue;
    const key = name(i),
      best = proxy.get(key);
    if (best === undefined || far(i, home[i]) < far(best, home[i])) proxy.set(key, i);
  }
  const list = [],
    seen = new Set(),
    slivers = new Map(),
    small = (cell * 0.16) / 2;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t],
      b = index[t + 1],
      c = index[t + 2],
      A = home[a],
      B = home[b],
      C = home[c];
    if (A === B && B === C) continue;
    if (A !== B && B !== C && A !== C) {
      const i = proxy.get(name(a)),
        j = proxy.get(name(b)),
        k = proxy.get(name(c)),
        first = Math.min(i, j, k),
        key = first === i ? i + ',' + j + ',' + k : first === j ? j + ',' + k + ',' + i : k + ',' + i + ',' + j;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(i, j, k);
      continue;
    }
    // 細桿和薄邊縮成了一條線。同一段每個朝向留面積最大的兩片，太細的才省去。
    const ux = p[b * 3] - p[a * 3],
      uy = p[b * 3 + 1] - p[a * 3 + 1],
      uz = p[b * 3 + 2] - p[a * 3 + 2],
      vx = p[c * 3] - p[a * 3],
      vy = p[c * 3 + 1] - p[a * 3 + 1],
      vz = p[c * 3 + 2] - p[a * 3 + 2],
      nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx,
      area = Math.sqrt(nx * nx + ny * ny + nz * nz),
      long = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz));
    if (area < small * 2 * long || long < cell) continue;
    const from = Math.min(A, B, C),
      to = Math.max(A, B, C),
      ax = Math.abs(nx),
      ay = Math.abs(ny),
      az = Math.abs(nz),
      way = ax >= ay && ax >= az ? (nx > 0 ? 0 : 1) : ay >= az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5,
      key = from + ',' + to + ',' + way + (sort ? ',' + sort[a * sortStride + sortStride - 1] : ''),
      pair = slivers.get(key);
    if (!pair) slivers.set(key, [[area, t]]);
    else if (pair.length < 2) pair.push([area, t]);
    else {
      const least = pair[0][0] < pair[1][0] ? 0 : 1;
      if (area > pair[least][0]) pair[least] = [area, t];
    }
  }
  for (const pair of slivers.values()) for (const [, t] of pair) list.push(index[t], index[t + 1], index[t + 2]);
  return list;
}
