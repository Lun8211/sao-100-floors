# 穩定載入

檔案下載失敗、停住或很慢時，遊戲不會停在黑畫面，也不會一直重抓。

- 必要的檔案：自動再試一次；還是不行就停下來問玩家，按「再試一次」只重抓失敗的那幾個。
- 可以沒有的檔案：遊戲照常開始，在背景每 30 秒試一次。
- 停住的下載 20 秒後放棄，和失敗走同一條路。收到錯誤網頁也算失敗。
- 進度只說真的收到的大小，不倒退。
- 大檔放在外部資產倉的樓層（見 `docs/shared/assets/README.md`）給 `listed`；被限流時用同一個面板說還要幾分鐘，不另開視窗。

不依賴 three.js，不碰畫面，也不讀寫存檔。下載由 `docs/shared/assets/assets.js` 負責。

```js
import { WORDS, createDownloads, createRetry } from '../../shared/steady-load/steady-load.js';

const retry = createRetry();
const files = createDownloads({ root: new URL('../../', import.meta.url).href,      // 所有檔案共同的上層資料夾
  listed: { folder: new URL('./', import.meta.url).href, list: () => 讀好的_asset_manifest_json },   // 沒有資產清單就省略
  maxWaitMs: 330000,                                                                 // 被限流時最多等多久；可以沒有的檔案給 0
  onState: ({ got, quiet, wait }) => 顯示([WORDS.got(got), wait ? WORDS.queue(wait) : quiet && WORDS.slow]) });
const model = async url => loader.parseAsync(await files.bytes(url), '');           // loader 是樓層自己的 GLTFLoader

retry.onStuck = n => n ? 顯示面板(files.state.wait ? WORDS.full(files.state.wait) : WORDS.stuck(n), WORDS.again, () => retry.retry()) : 關閉面板();
const town = await retry.need('./town.glb', model);        // 一定會等到，不會丟出錯誤
retry.patient('./birds.glb', model).then(加進場景);          // 不要 await
const boss = await retry.twice('./boss.glb', model);       // 遊戲開始之後用：兩次都不行就丟出錯誤
```

樓層負責：分出哪些檔案必要、面板與按鈕、面板開著時暫停遊戲、可以沒有的檔案缺席時的替代品、解析後的著色器與貼圖。程式檔（`import`）沒下載到不在這裡處理，瀏覽器會記住失敗，要重新整理頁面。

存檔不受影響，前提是樓層在必要的檔案到齊之後才寫入。

使用中：第 24 層（`docs/demos/floor-024/files.js`）。

## 第 85 層之後要改的地方

第 85 層的 `files.js` 是本模組的來源，目前還是自己的一份：

1. `files.js`：刪掉 `createRetry` 與自己的 `createAssets`、`onBytes`，改從這裡匯入；`bytes`、`json` 用 `createDownloads`，`image`、`picture` 留在樓層。
2. `loading.js`：`stuck`、`bytes` 裡的字改用 `WORDS`，「網路比較慢」的計時改讀 `state.quiet`。大小會從一位小數變成整數 MB。
3. `townsfolk.js`：路人模型外面的 `patient` 拿掉，`docs/shared/town-life/crowd.js` 已經自己隔 30 秒再試。
4. `scripts/test_floor_085_loading.mjs`：`createRetry` 的兩個測試已搬到本模組，可以刪；載入畫面的測試留著。

測試：`node --test docs/shared/steady-load/tests/*.test.mjs`
