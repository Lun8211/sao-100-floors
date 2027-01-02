# 共用角色描邊（outline）

角色外圍的動漫風線條。做法是「反向外殼」：每個網格再畫一次背面，頂點沿法線往外推固定螢幕像素，所以遠近看線寬一致，再依距離慢慢變細。來源是第 24 層的任務目標描邊。

## 用法

```js
import * as THREE from 'three';
import { createOutline } from '../../shared/outline/outline.js';

const outline = createOutline(THREE, { level: isPhone ? 'phone' : 'desktop' });
outline.add('kirito', kiritoRoot, { color: 0x14101c, width: 2.5 });
outline.add('slime', slimeRoot, { color: 0x3a1010, width: 3 });
outline.add('ledger', ledgerProp, { color: 0xffc47d, on: false }); // 任務目標，需要時再亮

// 每幀，算圖前
outline.update(dt, camera, innerWidth, innerHeight);

outline.show('ledger', true);            // 淡入；false 淡出
outline.style('slime', { width: 4 });    // 改色或線寬
outline.setLevel('off');                 // 例如 S25 降到下限時
outline.remove('slime');
outline.dispose();
```

## 接入步驟

1. 角色模型載入後（含 S03 骨架）呼叫 `add`。骨架與形態鍵直接沿用原網格，不需另外處理動作。
2. 每幀算圖前呼叫 `update`，寬高用 CSS 像素。
3. 手機傳 `level: 'phone'`，或接 S02 畫質選項切 `setLevel`。
4. 換場景或離開樓層時 `dispose`。

## 設定

`createOutline(THREE, { level, ...覆寫 })`，預設見 `outline-core.js` 的 `DEFAULTS`：

| 欄位 | 意思 | 預設 |
|---|---|---|
| width | 近距線寬（像素），可逐角色覆寫 | 2.5 |
| near / far | 從 near 公尺開始變細，到 far 剩 minScale | 6 / 30 |
| minScale | 最遠處剩下的比例 | 0.35 |
| cull | 超過這個距離不畫 | 45 |
| maxMeshes | 每個角色最多幾個網格加描邊（取頂點最多的） | 4 |

`phone` 只描最大的 1 個網格，18 公尺開始變細、24 公尺以外不畫；`off` 不建立任何外殼。

## 繪製成本

每個描邊網格多 1 次繪製、同樣的三角面數。桌機每角色最多 4 次，手機 1 次，`off` 為 0。`drawCalls()` 回傳目前實際多出的繪製次數，可放進 S22 驗收。每個角色一個材質，同一程式碼（不重新編譯）。每幀不配置新物件。

## 限制

- 只畫外輪廓，不畫內部摺線。
- 硬邊模型（法線不連續）轉角可能斷開，可改用平滑法線的版本或加大線寬。
- 透明材質的角色外框會從後方透出。

## 任務目標描邊（target.js）

一次只亮一個目標，舊的完全淡出才換下一個；每個目標最多 4 個描邊網格，線寬固定 4 像素，暫停時立即隱藏。硬邊道具會自動改用平滑法線，外框才連續。

```js
import { createTargetOutline } from '../../shared/outline/target.js';
const glow = createTargetOutline(THREE, mergeVertices, { lever: [leverMesh], chart: [table, map] });
glow.update(targetId, dt, paused);   // 沒有目標傳 null
```

`mergeVertices` 由樓層從自己的 `BufferGeometryUtils.js` 傳入。

## 測試

```
node --test "docs/shared/outline/tests/*.test.mjs"
```
