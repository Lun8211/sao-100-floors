// models/disc 與 textures/disc 的讀檔入口（#684）。檔案放在主倉外，路徑不變，由共用載入器負責下載、核對與快取。
// 本機預覽時磁碟上的檔案優先，改了素材會直接看到。
// ai_assisted: true
import { createAssets } from '../../../shared/assets/assets.js';
const FLOOR = new URL('../', import.meta.url).href;
let assets = null, urgent = null;
// 外圈在進場後才於背景載入：檔案小而多，所以同時下載數較高；建場景時主執行緒會忙，逾時放寬；被限流就慢慢等，不影響遊玩。
const open = () => (assets ??= createAssets({ base: FLOOR, manifest: './asset-manifest.json', parallel: 16, stallMs: 30000, maxWaitMs: 330000 }));
// 玩家剛點選、正在等的檔案（換角色）走自己的佇列，不排在整個外圈後面
const openNow = () => (urgent ??= createAssets({ base: FLOOR, manifest: './asset-manifest.json', parallel: 8, stallMs: 30000 }));
const pathOf = (url) => { const { href } = new URL(url, FLOOR); if (!href.startsWith(FLOOR)) throw new Error(`不是第 15 層的檔案：${href}`); return decodeURIComponent(href.slice(FLOOR.length)); };
/** 檔案內容；每次都是獨立的一份，可以轉移給 Worker */
export const readBytes = async (url) => open().bytes(pathOf(url));
export const readBitmap = async (url, options) => createImageBitmap(new Blob([await readBytes(url)]), options);
/** 給只收網址的載入器：讀完就釋放暫時的網址 */
export async function withFileUrl(url, use, { now = false } = {}) { const a = now ? openNow() : open(), blob = await a.blobUrl(pathOf(url)); try { return await use(blob); } finally { a.release(blob); } }
/** 離場時取消還沒下載完的檔案 */
export function closeFiles() { assets?.dispose(); urgent?.dispose(); assets = urgent = null; }
