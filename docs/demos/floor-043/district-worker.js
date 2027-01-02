import { select, districtTree } from './district-view.js';

// 駐留一份街區索引。鏡頭移動只傳平面與位置，回傳連續編號，不傳矩陣、材質或紋理。
let rows, tree, cache = new Map(), fringe = new Int32Array(3 * 16384);
function expand(data) {
  const next = new Int32Array(data.length * 2);
  next.set(data);
  return next;
}
self.onmessage = ({ data: { index, job, ticket, buffer } }) => {
  if (index) {
    const next = new Map();
    rows = index.map((record) => {
      const row = record.spheres ? record : Object.assign(cache.get(record.id), record);
      next.set(row.id, row);
      return row;
    });
    cache = next;
    tree = districtTree(rows);
  }
  let out = buffer ?? new Int32Array(3 * 32768), split = 0, n = 0;
  const emit = (row, i, lod) => {
    if (i < 0) {
      if (split >= out.length) out = expand(out);
      out[split++] = row;
      out[split++] = ~i;
      out[split++] = lod;
    } else {
      if (n >= fringe.length) fringe = expand(fringe);
      fringe[n++] = row;
      fringe[n++] = i;
      fringe[n++] = lod;
    }
  };
  for (const _ of select(rows, job, emit, tree)) { /* 完成整份名單才交還主執行緒。 */ }
  while (split + n > out.length) out = expand(out);
  out.set(fringe.subarray(0, n), split);
  self.postMessage({ ticket, out, split, n: split + n }, [out.buffer]);
};
