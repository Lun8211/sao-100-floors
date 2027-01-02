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
 * onState(state)：{ got 已收到的位元組, active 還在下載的檔案數, quiet }
 */
export function createDownloads({ root, stallMs = 20000, slow = 8000, parallel = 8, onState = () => {}, ...options }) {
  const got = new Map(), state = { got: 0, active: 0, quiet: false }, base = new URL(root).href;
  let timer = 0;
  function tell() {
    clearTimeout(timer);
    state.quiet = false;
    if (state.active) timer = setTimeout(() => { state.quiet = true; onState(state); }, slow);
    onState(state);
  }
  const assets = createAssets({ base, stallMs, parallel, attempts: 1, ...options,
    onProgress: ({ path, loaded }) => {
      // 重抓的檔案從頭算起，數字不倒退。
      const more = loaded - (got.get(path) ?? 0);
      if (more <= 0) return;
      got.set(path, loaded);
      state.got += more;
      tell();
    } });
  /** 下載一次，回傳 ArrayBuffer；失敗就丟出錯誤 */
  async function bytes(url) {
    const { href } = new URL(url, globalThis.document?.baseURI ?? base);
    if (!href.startsWith(base)) throw Error('檔案不在 ' + base + ' 底下：' + href);
    state.active++;
    tell();
    try { return await assets.bytes(decodeURIComponent(href.slice(base.length).split(/[?#]/)[0])); } finally { state.active--; tell(); }
  }
  return { bytes, state, json: async url => JSON.parse(new TextDecoder().decode(await bytes(url))) };
}
