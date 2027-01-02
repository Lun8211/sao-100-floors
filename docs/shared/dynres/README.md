# 共用動態解析度（dynres）

畫面連續卡頓時自動降低算圖解析度，順暢一段時間後再慢慢調回。純 ES 模組，不碰 DOM、不匯入 three.js，實際套用由樓層決定。

## 用法

```js
import { createDynres, enabled } from '../../shared/dynres/dynres.js';

const params = new URLSearchParams(location.search);
const dynres = createDynres({
  on: enabled(params.get('dynres')),          // ?dynres=0 關閉
  apply: scale => renderer.setPixelRatio(basePixelRatio * scale),
});

// 每幀（毫秒）
dynres.sample(performance.now(), frameMs);
// 暫停、切分頁或載入結束後，避免把停頓算成卡頓
dynres.reset(performance.now());
```

## 行為

- 每 `window` 毫秒取一次幀時間第 90 百分位。高於 `high` 降一級 `step`，最低 `floor`。
- 低於 `low`，或穩定貼著螢幕更新率（`rates` 內的 60、120 Hz 等，誤差一成內），且持續 `recover` 毫秒才升一級，最高 `max`。鎖 60Hz 的裝置幀時間不會低於約 16.7 毫秒，也能調回。
- 介於兩者之間維持不變。剛升級又馬上降回時，下次等待時間加倍（上限 `backoff` 倍），避免來回跳動。
- 單幀超過 `pause` 毫秒視為停頓（載入、切分頁），清空取樣不計入。
- `apply(scale)` 只在倍率改變時呼叫。

全部參數見 `dynres.js` 的 `DEFAULTS`，可在 `createDynres` 直接覆寫。單獨用判斷邏輯：`createState`、`step`。

## 畫質自動降級（quality.js）

降低解析度仍不夠時，逐步減少陰影與細節。只降不升，重新載入才恢復。

```js
import { initialQuality, sampleQuality, trimOf } from '../../shared/dynres/quality.js';

let level = initialQuality(coarse, params.get('quality')), slow = 0, trim = 0;   // 'laptop' | 'phone' | 'low'
// 每幀；settled 為 false 時不計（剛載入、剛切回、玩家自選畫質）
const next = sampleQuality(level, slow, frameMs, settled, trim);
slow = next.slow;
if (next.level !== level || next.trim !== trim) { level = next.level; trim = next.trim; applyQuality(level, trimOf(trim)); }
```

- `laptop` 連續 4 秒每幀超過 22 毫秒、其他等級超過 40 毫秒，就降一步。
- 每級先走 `trims` 的兩步，再降到下一級。`trimOf(trim)` 回傳 `{snow, shadow, near, cast}`：雪量與陰影貼圖倍率、是否縮短細節距離、是否投影。用不到的欄位可忽略。
- 每一級實際畫什麼由樓層決定。

## 不含

- 畫質選單與基礎像素比，由樓層或 S02 決定。

## 測試

```
node --test "docs/shared/dynres/tests/*.test.mjs"
```
