// 本層讀模型與貼圖的唯一入口，下載用共用的 createAssets：太久沒有資料就放棄，不會一直等下去。
// 必要的檔案（need）：失敗後自動再試一次，還是不行就等玩家按「再試一次」，只重抓失敗的那幾個。
// 可以沒有的檔案（patient）：遊戲先用替代品繼續，每 30 秒再試一次。
import { createAssets } from '../../shared/assets/assets.js';

export const AGAIN = 30000; // 毫秒

/** 重試的流程，不碰網路，由 scripts/test_floor_085_loading.mjs 測試。onStuck(幾個檔案在等玩家)；onDone(url) 必要的檔案好了一個 */
export function createRetry({ sleep = (ms) => new Promise((go) => setTimeout(go, ms)), again = AGAIN, warn = (...a) => console.warn(...a) } = {}) {
  const stuck = new Set(), self = {
    onStuck: () => {},
    /** 一定會等到檔案；read(url) 做一次下載與解析 */
    async need(url, read) {
      for (;;) {
        for (const wait of [1000, 0]) try { return await read(url); } catch (e) { warn(`${url} 下載失敗`, e); await sleep(wait); }
        await new Promise((go) => { stuck.add({ url, go }); self.onStuck(self.stuck); });
      }
    },
    /** 在背景一直試到有為止，中間隔 again 毫秒 */
    async patient(url, read) { for (;;) { try { return await read(url); } catch (e) { warn(`${url} 下載失敗，${again / 1000} 秒後再試`, e); } await sleep(again); } },
    get stuck() { return new Set([...stuck].map((s) => s.url)).size; },
    /** 玩家按了「再試一次」 */
    retry() { const all = [...stuck]; stuck.clear(); self.onStuck(0); for (const s of all) s.go(); },
  };
  return self;
}
export const retry = createRetry();
export const { need, patient } = retry;

// 已收到多少位元組、還有幾個檔案在下載，給載入畫面用
const got = new Map(); let active = 0, tell = () => {};
export const onBytes = (f) => { tell = f; };
const report = () => { let sum = 0; for (const n of got.values()) sum += n; tell(sum, active); };
const own = { stallMs: 20000, attempts: 1, parallel: 8, onProgress: ({ path, loaded }) => { got.set(path, loaded); report(); } };
const here = createAssets({ base: import.meta.url, ...own }), demos = createAssets({ base: new URL('../', import.meta.url).href, ...own });
const from = (url) => (url.startsWith('../') ? [demos, url.slice(3)] : [here, url.replace(/^\.\//, '')]);

/** 下載一次；失敗就丟出錯誤 */
export async function bytes(url) { const [box, path] = from(url); active++; report(); try { return await box.bytes(path); } finally { active--; report(); } }
/** 下載一張圖；失敗就丟出錯誤 */
export async function image(url) {
  const type = /\.png$/.test(url) ? 'image/png' : /\.webp$/.test(url) ? 'image/webp' : 'image/jpeg', at = URL.createObjectURL(new Blob([await bytes(url)], { type }));
  try { return await new Promise((ok, no) => { const img = new Image(); img.onload = () => ok(img); img.onerror = () => no(new Error('圖片打不開')); img.src = at; }); } finally { URL.revokeObjectURL(at); }
}
export const json = async (url) => JSON.parse(new TextDecoder().decode(await bytes(url)));

// 先解開並上下翻好的圖，送進顯示卡時不必再等解圖；瀏覽器不會翻的話就用原來的圖
async function unpacked(img) {
  let asked = false;
  const b = await createImageBitmap(img, { get imageOrientation() { asked = true; return 'flipY'; }, premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  if (asked) return b; b.close(); return null;
}

/** 可以沒有的貼圖：先給底色（由上到下的顏色），圖好了換上去。沒下載到就一直是底色，之後再試。again：這張會離開顯示卡再回來，先解開 */
export function picture(T, url, colours, { again = false } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 4; c.height = 64;
  const fade = g.createLinearGradient(0, 0, 0, 64); colours.forEach((k, i) => fade.addColorStop(i / Math.max(1, colours.length - 1), k)); g.fillStyle = fade; g.fillRect(0, 0, 4, 64);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  t.ready = patient(url, image).then(async (img) => { const b = again && await unpacked(img).catch(() => null); t.dispose(); if (b) t.flipY = false; t.image = b || img; t.needsUpdate = true; });
  return t;
}
