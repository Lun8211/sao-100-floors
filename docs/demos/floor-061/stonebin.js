// 山的起伏、山上的树、岸边的岩块和碎石、崩落的大石头「摆在哪」：电脑上先算好，存成 data/stones.bin（2026-12-24 以前是四大串文字塞在程式里）
//   档案：五个 32 位数字（下面五段各几个 byte）＋四段 16 位数字（树、岩块、碎石、崩石）＋一段 8 位数字（起伏）
//   读不到 → 全部当作没有（山比较平滑、没有石头），网页照样开。🔴 用之前先等 STONES_READY（map.js 在盖地形之前等）
import { floorFetch } from './files.js';
const E = new Uint16Array(0);
export const STONES = { mt: new Int8Array(281 * 141), tree: E, slab: E, scree: E, fall: E };
export const STONES_READY = floorFetch(new URL('./data/stones.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error('网站回 ' + r.status); return r.arrayBuffer(); }).then((b) => {
  const n = new Uint32Array(b, 0, 5), q = {}; let o = 20;
  ['tree', 'slab', 'scree', 'fall'].forEach((k, i) => { q[k] = new Uint16Array(b, o, n[i] / 2); o += n[i]; }); q.mt = new Int8Array(b, o, n[4]); Object.assign(STONES, q);
}).catch((e) => { console.warn('石头的摆放档没载到，这次山上比较空：' + e.message); });
