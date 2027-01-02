// 本層素材的讀檔入口（#684）：登記在 asset-manifest.json 的圖、聲音、資料檔放在主倉外，路徑不變，由共用載入器（S44）下載、核對、快取；沒登記的照舊讀本層檔案
//   本機預覽時磁碟上的檔案優先，改了圖會直接看到。照第 15 層 disc/files.js 的做法
//   這支不匯入 three.js：背後的線（geow.js 的 Worker）和 Node 裡的檢查也會用到。貼圖在 later.js 統一接到這裡
import { createAssets } from '../../shared/assets/assets.js';

// 素材清單自己計時：共用載入器的 stallMs 只管素材本身，管不到讀清單。15 秒沒讀完就停、再試一次；還是不行就算沒載到（開場會說明、可以重試），一分鐘內不再等
const LIST_MS = 15000, LIST_TRY = 2; let list = null;
const readOnce = async (url) => { const stop = new AbortController(); let t = 0; const late = new Promise((_, no) => { t = setTimeout(() => { const e = new Error(`素材清單 ${LIST_MS / 1000} 秒沒有讀完`); no(e); stop.abort(e); }, LIST_MS); }); try { return await Promise.race([late, (async () => { const r = await fetch(url, { signal: stop.signal }); if (!r.ok) throw new Error(`讀不到素材清單（HTTP ${r.status}）`); return r.text(); })()]); } finally { clearTimeout(t); } };
const readList = (url) => list ??= (async () => { for (let n = 1; ; n++) try { return await readOnce(url); } catch (e) { if (n >= LIST_TRY) { setTimeout(() => { list = null; }, 60000); throw e; } } })();
const get = (url, opt) => (new URL(url, FLOOR).pathname.endsWith('/asset-manifest.json') ? readList(url).then((s) => new Response(s)) : fetch(url, opt));
const FLOOR = new URL('./', import.meta.url).href, OPT = { base: FLOOR, manifest: './asset-manifest.json', stallMs: 30000, fetch: get }, PAGE = typeof window !== 'undefined' && typeof document !== 'undefined';
let near = null, back = null;
// 要告訴開場畫面（index.html）的兩件事：f61wait＝下載的人太多、要等幾秒；f61lost＝這個檔載不到。背後那幾條線（Worker）裡的，先傳回主程式（hear）
const tell = (type, detail) => { if (PAGE) window.dispatchEvent(new CustomEvent(type, { detail })); else if (typeof WorkerGlobalScope !== 'undefined') self.postMessage({ f61: type, detail }); };
const onWait = ({ seconds }) => tell('f61wait', seconds), lost = (p) => (e) => { tell('f61lost', { path: p, wait: e.retryAfterSeconds || 0 }); throw e; };
/** 主程式開了一條背後的線：那邊在等下載、載不到檔的時候，也當成這一頁的事 */
export const hear = (w) => { w.addEventListener('message', (e) => { if (e.data && e.data.f61) window.dispatchEvent(new CustomEvent(e.data.f61, { detail: e.data.detail })); }); return w; };
// 兩條隊伍：畫面正在等的（場景、王的房間）和可以慢慢來的（曲子）。被限流時，畫面那條最多等一分半，曲子等久一點沒關係
const fast = () => (near ??= createAssets({ ...OPT, parallel: 16, maxWaitMs: 90000, onWait })), slow = () => (back ??= createAssets({ ...OPT, parallel: 3, maxWaitMs: 330000 }));

/** 是不是本層的檔案：是就回傳相對路徑，不是（共用貼圖、別的網站）就回傳 null */
export function pathOf(url) { const u = new URL(url, FLOOR); u.search = u.hash = ''; return u.href.startsWith(FLOOR) ? decodeURIComponent(u.href.slice(FLOOR.length)) : null; }
/** 跟 fetch 一樣用（回傳 Response），本層的檔案改走素材庫；載不到會丟錯，不會回傳 404。later＝不急的（曲子） */
export async function floorFetch(url, { later = false, ...opt } = {}) { const p = pathOf(url); return p === null ? fetch(url, opt) : new Response(await (later ? slow().bytes(p) : fast().bytes(p).catch(lost(p)))); }
/** 給只收網址的載入器：給它一個暫時的網址，用完就釋放 */
export async function floorUrl(url, use) { const p = pathOf(url); if (p === null) return use(url); const b = await fast().blobUrl(p).catch(lost(p)); try { return await use(b); } finally { fast().release(b); } }
/** 要一直留著的網址 */
export const floorKeep = (url, later = false) => { const p = pathOf(url); return p === null ? Promise.resolve(url) : later ? slow().blobUrl(p) : fast().blobUrl(p).catch(lost(p)); };

// ───── 介面用的小圖：畫面樣式和 SVG 只收網址，所以一打開就先拿好、一直留著 ─────
//   樣式裡寫 var(--p-hud_ring)；SVG 裡寫 <image ${art('ui_wall_dark')} …>（還沒拿到就先空著，拿到再補上）；程式裡要網址就先等 skin、再叫 pic('ui_thumbs')
const SMALL = ['hud_ring', 'hud_gem', 'hud_slot', 'hud_face', 'hud_hp', 'ui_wall_dark', 'ui_face_kirito', 'ui_face_asuna', 'ui_face_yuuki', 'ui_thumbs', 'fe_frame', 'fe_wide', 'fe_crown', 'fe_sword'], HAVE = new Map();
export const pic = (n) => HAVE.get(n) || new URL('./textures/' + n + '.webp', FLOOR).href;
export const art = (n) => `data-pic="${n}"` + (HAVE.has(n) ? ` href="${HAVE.get(n)}"` : '');
const one = async (n) => { try { HAVE.set(n, await floorKeep('./textures/' + n + '.webp')); } catch (e) { console.warn('介面的圖沒載到 ' + n, e); return; } document.documentElement.style.setProperty('--p-' + n, `url(${HAVE.get(n)})`); for (const el of document.querySelectorAll(`[data-pic="${n}"]`)) el.setAttribute('href', HAVE.get(n)); };
export const skin = PAGE && typeof URL.createObjectURL === 'function' && document.documentElement && document.documentElement.style ? Promise.all(SMALL.map(one)) : Promise.resolve();
if (PAGE) window.__art = art;   // 開場畫面（index.html 裡的小段程式）也要用
