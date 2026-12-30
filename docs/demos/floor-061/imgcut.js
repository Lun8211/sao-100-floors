// imgcut.js — 第 61 层 载图：大张的拆成几块存（一张不超过 500 KB），载进来再拼回一张，每个像素都跟没拆一样（2026-12-29）
//   拆法跟 isle_src/lodge/packimg.py、packimg_out.py 的 CUT 一样；块的编号从左到右、从上到下：lo_a.webp → lo_a_0.webp、lo_a_1.webp
import { floorFetch } from './files.js';
const CUT = { lh_art: [1, 2], lh_l3: [1, 2], lo_a: [1, 2], lo_d: [1, 2] };   // 几栏、几排；没写的＝一整张
const RAW = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
/** 只下载，先不解开（要一张一张慢慢解的用这个，内存才不会一下子冲高） */
export async function blobOf(u) { const r = await floorFetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.blob(); }
export const decode = (b, o = {}) => createImageBitmap(b, { ...RAW, ...o });
/** 载一张图：拆过的自己拼好 */
export async function bitmap(u, o = {}) {
  const m = /([a-z]+_[a-z0-9]+)[.]webp$/.exec(u), c = m && CUT[m[1]]; if (!c) return decode(await blobOf(u), o);
  const L = await Promise.all(Array.from({ length: c[0] * c[1] }, async (_, i) => decode(await blobOf(u.replace(/[.]webp$/, '_' + i + '.webp'))))), w = L[0].width, h = L[0].height;
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w * c[0], h * c[1]) : Object.assign(document.createElement('canvas'), { width: w * c[0], height: h * c[1] }), g = cv.getContext('2d', { alpha: false });
  L.forEach((b, i) => { g.drawImage(b, (i % c[0]) * w, Math.floor(i / c[0]) * h); b.close(); }); return cv.transferToImageBitmap && !Object.keys(o).length ? cv.transferToImageBitmap() : createImageBitmap(cv, { ...RAW, ...o });   // 直接交出来：4096 的图 145 毫秒变 3 毫秒，每个像素都一样（2026-12-29）
}
