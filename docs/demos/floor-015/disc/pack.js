// 讀取 disc 專用 GLB（EXT_meshopt_compression＋KHR_mesh_quantization）：多個模型共用同一組緩衝，直接併成一份幾何供批次繪製。
// ai_assisted: true · human_reviewed: false
import { cleanScene } from './shards.js';
import { MeshoptDecoder } from '../../floor-010/vendor/libs/meshopt_decoder.module.js';
import { readBytes } from './files.js';
import { LITE } from '../phone-lite.js';
/** 回傳 { views: [P,N,U,C,K,I], items: [{ label, cls, lod, v0, nv, i0, ni, off, sc, ext }] } */
export async function loadPack(url) {
  const buf = await readBytes(url); await MeshoptDecoder.ready;
  const dv = new DataView(buf), n = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), base = 28 + n;
  const views = j.bufferViews.map((v) => { const e = v.extensions.EXT_meshopt_compression, out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, new Uint8Array(buf, base + e.byteOffset, e.byteLength), e.mode, e.filter || 'NONE'); return out; });
  const items = j.nodes.map((nd) => { const p = j.meshes[nd.mesh].primitives[0], a = j.accessors[p.attributes.POSITION], i = j.accessors[p.indices], [label, cls, lod] = nd.name.split('|'); return { label, cls, lod: +lod, v0: (a.byteOffset || 0) / 8, nv: a.count, i0: (i.byteOffset || 0) / 4, ni: i.count, off: nd.translation, sc: nd.scale[0], ext: a.max }; });
  return cleanScene({ views: [new Uint16Array(views[0].buffer), new Int8Array(views[1].buffer), new Uint16Array(views[2].buffer), views[3], views[4], new Uint32Array(views[5].buffer)], items, url }, url, buf.byteLength);
}
/** 同一檔內有較簡單的版本時，拿掉最精細的那一份（LOD 0）並把緩衝重新接緊；索引本來就以各模型的 v0 為準，不必改 */
export function dropFinest(pack) {
  const simpler = new Set(pack.items.filter((m) => m.lod > 0).map((m) => `${m.label}|${m.cls}`)), keep = pack.items.filter((m) => m.lod > 0 || !simpler.has(`${m.label}|${m.cls}`));
  if (keep.length === pack.items.length) return pack;
  const nv = keep.reduce((s, m) => s + m.nv, 0), ni = keep.reduce((s, m) => s + m.ni, 0), wide = [4, 4, 2, 4, 4], views = pack.views.map((a, k) => new a.constructor(k < 5 ? nv * wide[k] : ni)); let v = 0, q = 0;
  const items = keep.map((m) => {
    for (let k = 0; k < 5; k++) views[k].set(pack.views[k].subarray(m.v0 * wide[k], (m.v0 + m.nv) * wide[k]), v * wide[k]);
    views[5].set(pack.views[5].subarray(m.i0, m.i0 + m.ni), q); const o = { ...m, v0: v, i0: q }; v += m.nv; q += m.ni; return o;
  });
  return { ...pack, views, items };
}
/** 手機逐檔解碼、只留簡化版，避免所有檔案同時攤開在記憶體裡 */
export async function loadPacks(urls) {
  if (!LITE) return Promise.all(urls.map((u) => loadPack(u)));
  const out = []; for (const u of urls) out.push(dropFinest(await loadPack(u))); return out;
}
