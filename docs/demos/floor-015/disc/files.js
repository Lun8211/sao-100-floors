// 本層素材的讀檔入口（#684）。登記在 asset-manifest.json 的檔案放在主倉外，路徑不變，由共用載入器負責下載、核對與快取；沒登記的照舊讀本層檔案。
// 本機預覽時磁碟上的檔案優先，改了素材會直接看到。
// ai_assisted: true
import { createAssets } from '../../../shared/assets/assets.js';
const FLOOR = new URL('../', import.meta.url).href;
const MAX_PARALLEL = 8;
let assets = null;
let inFlight = 0;
const queue = [];
const kept = new Map();
// 共用同一份 manifest 與最多 8 條並發連線，避免重複讀取清單與觸發鏡像限流；急件與核心模型依優先序插隊。
const open = () => (assets ??= createAssets({ base: FLOOR, manifest: './asset-manifest.json', parallel: MAX_PARALLEL, stallMs: 30000, maxWaitMs: 330000 }));
const pump = () => {
  while (inFlight < MAX_PARALLEL && queue.length) {
    const job = queue.shift();
    inFlight++;
    Promise.resolve().then(() => job.run(open())).then(job.resolve, job.reject).finally(() => { inFlight--; pump(); });
  }
};
const schedule = (priority, run) => new Promise((resolve, reject) => {
  let i = queue.length;
  while (i > 0 && queue[i - 1].priority > priority) i--;
  queue.splice(i, 0, { priority, run, resolve, reject });
  pump();
});
const hrefOf = (url) => { const u = new URL(url, FLOOR); u.search = u.hash = ''; return u.href; };
const pathOf = (url) => { const href = hrefOf(url); if (!href.startsWith(FLOOR)) throw new Error(`不是第 15 層的檔案：${href}`); return decodeURIComponent(href.slice(FLOOR.length)); };
/** 檔案內容；每次都是獨立的一份，可以轉移給 Worker */
export const readBytes = async (url) => { const path = pathOf(url); return schedule(2, (a) => a.bytes(path)); };
/** 進場前就要用到的小檔案 */
export const readBytesNow = async (url) => { const path = pathOf(url); return schedule(0, (a) => a.bytes(path)); };
export const readCoreModel = async (url) => { const path = pathOf(url); return schedule(1, (a) => a.bytes(path)); };
export const isFloorFile = (url) => hrefOf(url).startsWith(FLOOR);
export const readBitmap = async (url, options) => createImageBitmap(new Blob([await readBytes(url)]), options);
/** 給只收網址的載入器：讀完就釋放暫時的網址 */
export async function withFileUrl(url, use, { now = false } = {}) {
  const path = pathOf(url);
  const { a, blob } = await schedule(now ? 0 : 2, async (inst) => ({ a: inst, blob: await inst.blobUrl(path) }));
  try { return await use(blob); } finally { a.release(blob); }
}
/** 給 <image> 與 <img>：同一個檔案只做一個網址，留到離場才釋放。knownUrl 是已經備妥的網址，還沒好時是空字串 */
export function fileUrl(url) {
  const path = pathOf(url); let k = kept.get(path);
  if (!k) { kept.set(path, k = { url: '' }); k.wait = schedule(0, (a) => a.blobUrl(path)).then((u) => (k.url = u), (err) => { if (kept.get(path) === k) kept.delete(path); throw err; }); }
  return k.wait;
}
export const knownUrl = (url) => kept.get(pathOf(url))?.url ?? '';
/** 離場時取消還沒下載完的檔案，並釋放暫時的網址 */
export function closeFiles() {
  const err = new DOMException('資產載入已取消', 'AbortError');
  while (queue.length) queue.shift().reject(err);
  assets?.dispose();
  assets = null;
  kept.clear();
}
