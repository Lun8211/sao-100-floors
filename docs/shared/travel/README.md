# 路石快捷傳送（travel）

狀態：**第一版，可選用** · 來源：第 24 層路石

玩家走到過的路石之間快速移動：畫面淡出、全黑時移動、再淡入。不含畫面與 three.js，樓層依 `view().dark` 畫黑幕、依 `points()` 擺放路石與地圖標記。

## 接入

```js
import { createTravel, allOpen } from '../../shared/travel/travel.js';

const travel = createTravel({
  stones: [                                     // 地圖公尺 [x, y]
    { id: 'town',   name: '主城', gate: '轉移門', stone: [0, 0], arrive: [0, 4], open: true },
    { id: 'harbor', name: '漁港', stone: [-300, 0], arrive: [-298, 0], open: true },
    { id: 'yard',   name: '訓練場', stone: [50, -50], arrive: [50, -48], open: true, always: true },
    { id: 'bank',   name: '堤道', stone: [100, 100], arrive: [100, 98], open: true, visit: true },
  ],
  at: () => [player.x, -player.z],
  move: place => placePlayer(place.arrive),    // 全黑時呼叫一次
  unlocked: place => exploration.canTravel(24, place.id), // 例：接 S13 探索紀錄
  busy: () => inDuel ? 'duel' : '',             // 代碼對應 REASONS，未列者顯示「現在不能傳送」
  prepare: id => loadArea(id),                  // 選填：遠處場景載好前維持全黑，最多 10 秒
  store: localStorage, key: 'floor-024:stops',  // 只存 visit 路石
  all: allOpen(location.search),                // ?travel=all：測試用，全部開放且不存檔
  record: false,                                // 選填：全部開放時仍記下走到的 visit 路石
});

travel.request('harbor');   // '' 代表出發，否則是給玩家的原因
travel.step(dt);            // 每幀
const { dark, notice, points } = travel.view();
```

## 解鎖方式

| 欄位 | 何時可用 |
| --- | --- |
| `always` | 一開始就可用（如訓練場） |
| `visit` | 玩家走到路石 `remember`（預設 6 m）內，記在 `store` 的 `key` |
| 其他 | `open` 且 `unlocked(place)` 為真，由樓層決定（地圖紀錄、任務） |

`review` 或 `all` 為真時全部可用，且不寫入任何紀錄；`record: true` 時仍記下走近的 `visit` 路石。首次可用時 `notice` 顯示「路石記住你了：名稱」。

## 其他

- `board(id)`、`canBoard(id)`：渡船等載具，可去任何 `open` 路石，不需先到訪。
- `warp()`：傳送水晶，回到最近站過的路石（`visit` 路石走到 `remember` 公尺內就算）；`recall()` 無視限制回去（如倒下後），`recall(place)` 改到指定的地點。`was(id)`：頁面重新載入後，指定最近站過的路石。
- `home()`：無視限制回到轉移門（`gate`，沒有時為第一個路石），用在所在地點的檔案沒有下載完時。
- `near()`：玩家在路石 2.6 m 內時回傳提示，給 S14 互動目標。
- 正在傳送時所有新請求回「正在傳送」，畫面全黑時才移動一次，任何影格率下總長約 0.5 秒。
- 文字可用 `texts`、`reasons` 換成其他語言；時間與距離用 `timing` 調整（見 `TIMING`）。

## 測試

```
node --test docs/shared/travel/tests/*.test.mjs
```
