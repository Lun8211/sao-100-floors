# 全層地圖

整個畫面的樓層地圖：滾輪、按鈕、雙指縮放，拖動，打開時主角在正中，帶方向的主角箭頭，目標與距離，可前往的地方，以及一定看得到的關閉鈕。底圖由各樓層自己畫，模組只負責畫面範圍、標記、文字與操作。

倉庫裡相近的模組各做別的事：`exploration` 只記錄探索進度，`travel` 只搬動玩家，`shell` 的地圖頁是文字清單，`goal-marker` 畫在 3D 畫面上。

```html
<link rel="stylesheet" href="../../shared/floor-map/floor-map.css">
<div id="mapview"></div>
```
```js
import { createFloorMap } from '../../shared/floor-map/panel.js';

const map = createFloorMap({
  root: document.getElementById('mapview'),
  frame: { centre: { x: 0, y: 700 }, reach: 900, around: 430 },   // 其他欄位見 view.js 的 RULES
  extent: [{ x: -900, y: 700 }, { x: 900, y: 700 }, …],            // 「全層」要放得下的點
  base: (ctx, view, size) => 畫底圖,                               // 單位是 CSS 像素
  marks: () => ({
    hero: { x, y, angle },                                         // angle 自北順時針，弧度
    goals: [{ x, y, text: '目標', side: false }],                  // side：支線，用藍色
    places: [{ id, n, x, y, name, found, can, label, note, color }],
    points: [{ x, y, ch, name, color, from }],                     // from：每公尺幾像素以上才畫
    line: '目標：…',
  }),
  onTravel: (id) => 傳送,
  legend: [{ color, words, kind }],
});
map.open(); map.close(); map.toggle();
map.refresh();                 // 標記變了
map.refresh({ base: true });   // 底圖也變了
```

座標一律是公尺，x 向東、y 向北。畫底圖時用 `projector(view, size)` 換成像素，標記才會對得上。

## 模組做的事

- 地名互相不重疊，也不蓋住標記與按鈕。旁邊擠不下時往外移，用細線連回去；到處都擠不下時只留標記，放大後就會出現。
- 主線目標最先擺字。目標在畫面外時停在邊緣，箭頭指方向。
- 沒走到過的地方是灰色虛線圈，地圖上不寫名字，清單上不能按。
- 點地圖上的地方只會選起來，前往要按清單上的按鈕。能不能前往由樓層的 `can` 決定。
- 底圖比畫面多畫一圈，拖動時只搬移，手停下才重畫。
- 按鈕至少 44 像素；安全區用 `--st`、`--sr`、`--sb`、`--sl`，沒設定時用 `env()`。
- 鍵盤：打開後焦點在地圖上，Tab 依序走過關閉、清單、縮放；方向鍵拖動，`+`、`-` 縮放，Esc 關閉，關閉後焦點回到原處。用到的按鍵不會傳給遊戲。
- 畫布上的雙指與 Ctrl＋滾輪不會放大網頁。整頁的連點放大由 `docs/shared/phone/zoom.js` 處理。

`view.js`、`labels.js` 是純計算，可單獨使用。`parts` 交出各元素供樓層加 id，`labels`、`marks`、`view` 是目前畫出的內容，供測試使用。

## 第 24 層改用時要做的事

第 24 層的 `map-frame.js`、`map-view.js`、`hud.js` 是這個模組的來源，目前仍用自己的版本。要改用時：

1. `map-frame.js` 換成 `createFrame({ centre: { x: 0, y: 0 }, reach: 3850 })`。該層的點是 `[x, y]`，改成 `{ x, y }`；`nearView`、`openingView`、`wholeView` 對應 `near`、`opening`、`whole`，`whole` 收的是點，不是有 `center` 的地方；`rimMark` 回傳像素，不再是 0 到 1。
2. `map-view.js` 留下畫地形、水道、房屋的部分當 `base`；箭頭、目標、地名與比例尺交給 `marks`。該層的石碑、商店與人物對應 `places` 與 `points`。
3. `hud.js` 的 `mapGestures`、縮放按鈕與地圖對話框換成 `createFloorMap`，`map.pan`、`map.zoom`、`map.pick` 三種事件不再需要。
4. 該層打開時讓主角與目標一起入鏡：`open()` 之後可用 `createFrame().opening()` 的規則，或先維持以主角為中心。
5. 測試改讀 `canvas.dataset.view`，格式同為「x y span」。

測試：`node --test "docs/shared/floor-map/tests/*.test.mjs"`
