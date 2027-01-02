// 主場景岩體邊緣的殘片：離線裁掉藏在地形裡的岩面時，留下細長碎條與尖刺，從外面看是浮在空中的薄片。
// 清單由 trim-shards.mjs 依「寬度」算出，只含天然岩層；這裡在讀檔後把那些三角形收成零面積。
// ai_assisted: true · human_reviewed: false
import { KIT_INDEX } from './kit-layers.js';
let table;
const read = () => (table ??= fetch(new URL('./data/shards.json', import.meta.url)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

/** pack：loadPack 的結果；list：{ bytes, items: { 項目編號: [起點差, 長度, …] } }，以三角形計 */
export function dropShards(pack, list, bytes) {
  if (!list || list.bytes !== bytes) return 0; // 模型換過版本就不套用舊清單
  const I = pack.views[5]; let n = 0;
  for (const [id, runs] of Object.entries(list.items)) {
    const m = pack.items[id]; if (!m) continue; let t = 0;
    for (let q = 0; q < runs.length; q += 2) {
      t += runs[q];
      for (const end = t + runs[q + 1]; t < end; t++) { const k = m.i0 + t * 3; if (k + 2 >= m.i0 + m.ni) break; I[k + 1] = I[k + 2] = I[k]; n++; }
    }
  }
  return n;
}
/** 鹽場崖腳的岩台長年被鹵水沖刷，不長草：把低處的草皮換成岩面 */
export function bareLedges(pack, below = 60) {
  const P = pack.views[0], K = pack.views[4]; let n = 0;
  for (const m of pack.items) { if (!/^(far-)?kit/.test(m.cls)) continue;
    for (let q = m.i0; q < m.i0 + m.ni; q++) { const v = (pack.views[5][q] + m.v0) * 4; if (K[v] === KIT_INDEX.grass_turf && m.off[1] + (P[v + 1] * m.sc) / 65535 < below) { K[v] = KIT_INDEX.cliff_pale; n++; } } }
  return n;
}
export async function cleanScene(pack, url, bytes) {
  const name = /scene_\w+\.glb/.exec(url)?.[0];
  if (name) dropShards(pack, (await read())[name], bytes);
  if (name?.includes('saltworks')) bareLedges(pack);
  return pack;
}
