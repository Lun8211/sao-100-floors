// 下載失敗、停住或很慢時的處理：必要的檔案自動再試一次，還是不行就等玩家按「再試一次」；可以沒有的檔案不擋遊戲。
// 下載本身由共用的 docs/shared/assets 負責（太久沒有資料就放棄、不收錯誤網頁）。不依賴 three.js，也不碰畫面。
import { createAssets } from '../assets/assets.js';

export const AGAIN = 30000; // 毫秒；背景自動重試的間隔

/** 給玩家看的字，各樓層用同一套 */
export const WORDS = {
  stuck: n => `有 ${n} 個檔案沒有下載完，請檢查網路後再試一次。遊戲進度不受影響。`,
  again: '再試一次',
  got: bytes => `已收到 ${Math.floor(bytes / 1e6)} MB`,
  slow: '網路比較慢，還在等資料',
  // 資產倉被限流（HTTP 429）。queue：還在等，會自己繼續；full：已經放棄，要玩家再按一次
  queue: seconds => `下載人數過多，約 ${Math.ceil(seconds / 60)} 分鐘後自動繼續`,
  full: seconds => `下載人數過多，約 ${Math.ceil(seconds / 60)} 分鐘後再試一次。遊戲進度不受影響。`,
};

/** 重試的流程，不碰網路。`onStuck(幾個檔案在等玩家)` 由樓層指定 */
export function createRetry({ sleep = ms => new Promise(go => setTimeout(go, ms)), again = AGAIN, warn = (...a) => console.warn(...a) } = {}) {
  const waiting = new Set();
  const self = {
    onStuck: () => {},
    /** 做一次，失敗過 1 秒再做一次，還是不行就丟出錯誤。read(url) 做一次下載與解析 */
    async twice(url, read) {
      try { return await read(url); } catch (error) { warn(`${url} 下載失敗，再試一次`, error); }
      await sleep(1000);
      return read(url);
    },
    /** 必要的檔案：一定會等到。兩次都不行就等玩家（retry），不會失敗 */
    async need(url, read) {
      for (;;) {
        try { return await self.twice(url, read); } catch (error) { warn(`${url} 下載失敗，等玩家再試`, error); }
        await new Promise(go => { waiting.add({ url, go }); self.onStuck(self.stuck); });
      }
    },
    /** 可以沒有的檔案：在背景每隔 again 毫秒試一次，直到有為止 */
    async patient(url, read) {
      for (;;) {
        try { return await read(url); } catch (error) { warn(`${url} 下載失敗，${again / 1000} 秒後再試`, error); }
        await sleep(again);
      }
    },
    /** 幾個不同的檔案在等玩家 */
    get stuck() { return new Set([...waiting].map(w => w.url)).size; },
    /** 玩家按了「再試一次」：只重抓失敗的那幾個 */
    retry() { const all = [...waiting]; waiting.clear(); self.onStuck(0); for (const { go } of all) go(); },
  };
  return self;
}

/**
 * 用網址下載。`root` 是所有檔案共同的上層資料夾（網址），別處的檔案會被拒絕。
 * stallMs 毫秒沒有收到資料就放棄；slow 毫秒沒有新資料時 `state.quiet` 變成 true。
 * onState(state)：{ got 已收到的位元組, active 還在下載的檔案數, quiet, wait 被限流時還要等幾秒 }
 * listed：{ folder, list }，有 asset-manifest.json 的資料夾（網址，要在 root 底下）。list() 回傳清單內容，第一次用到才呼叫，
 * 失敗時下一個檔案會再呼叫一次。登記過的檔案改讀資產倉，沒登記的照舊。json 一律讀主倉，不等清單。
 */
export function createDownloads({ root, listed = null, stallMs = 20000, slow = 8000, parallel = 8, onState = () => {}, ...options }) {
  let until = 0, timer = 0, own = null;
  const got = new Map(), base = new URL(root).href, folder = listed && new URL(listed.folder, base).href;
  const state = { got: 0, active: 0, quiet: false, get wait() { return Math.max(0, Math.ceil((until - Date.now()) / 1000)); } };
  if (folder && !folder.startsWith(base)) throw Error('清單的資料夾不在 ' + base + ' 底下：' + folder);
  function tell() {
    clearTimeout(timer);
    state.quiet = false;
    // 等待時每五秒說一次，剩下的分鐘數才會變。
    if (state.wait) { timer = setTimeout(tell, Math.min(5, state.wait) * 1000); timer.unref?.(); }
    else if (state.active) timer = setTimeout(() => { state.quiet = true; onState(state); }, slow);
    onState(state);
  }
  function hold(seconds) { until = Math.max(until, Date.now() + seconds * 1000); tell(); }
  const from = (at, manifest) => createAssets({ base: at, manifest, stallMs, parallel, attempts: 1, ...options,
    onWait: ({ seconds }) => hold(seconds),
    onProgress: ({ path, loaded }) => {
      // 重抓的檔案從頭算起，數字不倒退。
      const more = loaded - (got.get(at + path) ?? 0);
      if (more <= 0) return;
      got.set(at + path, loaded);
      state.got += more;
      tell();
    } });
  const plain = from(base, null);
  const mine = () => own ??= Promise.resolve().then(listed.list).then(manifest => from(folder, manifest)).catch(error => { own = null; throw error; });
  async function get(url, always) {
    const { href } = new URL(url, globalThis.document?.baseURI ?? base);
    if (!href.startsWith(base)) throw Error('檔案不在 ' + base + ' 底下：' + href);
    const near = !always && folder && href.startsWith(folder), path = decodeURIComponent(href.slice((near ? folder : base).length).split(/[?#]/)[0]);
    state.active++;
    tell();
    try { return await (near ? await mine() : plain).bytes(path); }
    catch (error) { if (error.retryAfterSeconds) hold(error.retryAfterSeconds); throw error; }
    finally { state.active--; tell(); }
  }
  /** bytes：下載一次，回傳 ArrayBuffer；失敗就丟出錯誤 */
  return { bytes: url => get(url), state, json: async url => JSON.parse(new TextDecoder().decode(await get(url, true))) };
}
