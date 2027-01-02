// 亚丝娜家室内：事先算好的光（home_bake.mjs 用光线追踪算、home_pack.py 压成图片）。不要手改；形状改了要重跑那两支
//   图在 textures/home_lm.webp、home_vol.webp、home_ao.webp（没有压掉细节的 webp，存的是数字不是照片，别拿去重压）
//   lm＝墙、地、天花板每一格收到的光；vol＝屋里一格一格的光方块；ao＝家具每个点的凹处有多暗。每种光四层：白天、黄昏、灯、炉火
import { floorUrl } from './files.js';
const D = {"W":1024,"H":320,"VX":37,"VY":14,"VZ":37,"kl":[0.83944,0.49406,2.1708,1.77224],"kv":[1.43252,1.25545,3.28795,1.60045],"ao":[["living",96887],["kitchen",52341],["bed",46133],["dress",31695]],"L":"home_lm","V":"home_vol","A":"home_ao"};
const px = (n) => new Promise((ok, no) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); ok({ w: im.width, h: im.height, d: g.getImageData(0, 0, im.width, im.height).data }); }; im.onerror = no; floorUrl(new URL('./textures/' + n + '.webp', import.meta.url).href, (u) => { im.src = u; return im.decode(); }).catch(no); });
const N = ['day', 'dusk', 'lamp', 'fire'];
export default {
  aoN: D.ao,
  async load() {
    const [L, V, A] = await Promise.all([px(D.L), px(D.V), px(D.A)]), out = { lm: { w: D.W, h: D.H }, vol: { x: D.VX, y: D.VY, z: D.VZ }, ao: {} }, n = D.W * D.H, m = D.VX * D.VY * D.VZ;
    N.forEach((k, l) => { const c = new Uint8Array(n * 3); for (let i = 0, p = l * n * 4; i < n; i++, p += 4) { c[i * 3] = L.d[p]; c[i * 3 + 1] = L.d[p + 1]; c[i * 3 + 2] = L.d[p + 2]; } out.lm[k] = { c, k: D.kl[l] };
      const e = new Uint8Array(m * 3), d = new Uint8Array(m * 3); for (let i = 0; i < m; i++) { const p = (l * 2 * m + i) * 4, q = ((l * 2 + 1) * m + i) * 4; for (let a = 0; a < 3; a++) { e[i * 3 + a] = V.d[p + a]; d[i * 3 + a] = Math.round((V.d[q + a] / 252) * 255); } } out.vol[k] = { c: e, d, k: D.kv[l] }; });
    let o = 0; for (const [f, c] of D.ao) { const a = new Uint8Array(c); for (let i = 0; i < c; i++) a[i] = Math.min(255, Math.round((A.d[(o + i) * 4] / 248) * 255)); out.ao[f] = a; o += c; } return out;
  },
};
