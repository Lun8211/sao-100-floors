# 目標標記

在 3D 畫面上標出目前目標的名稱與距離。目標在畫面內時標在它上方；在畫面外時停在左右邊緣，箭頭指向該轉的那一側；目標被面板蓋住時停在面板下方，箭頭朝上。

- 靠近目標（16 m 起變淡、6 m 內消失）、戰鬥、對話或面板開啟時不顯示。
- 會避開樓層指定的矩形（主角、按鈕、提示），沒有空位就不畫。不接收點擊。
- 不依賴 three.js，由樓層用自己的鏡頭投影。

```js
import { createGoalMark } from '../../shared/goal-marker/goal-marker.js';

const mark = createGoalMark({avoid:() => 按鈕與面板的矩形清單});   // [{x, y, w, h}]，CSS 像素，每秒最多問四次
// 每幀，鏡頭更新之後
mark.update({x, y, behind, distance, name}, dt, {quiet:戰鬥中或面板開著, keep:[主角的矩形]});
mark.dispose();
```

`x`、`y` 是投影後的 -1 到 1（y 向上），`behind` 表示目標在鏡頭後方，`distance` 是公尺。沒有目標時傳 `null`。

`behind` 為真時，`x` 要直接用投影的結果，不要先換算方位：鏡頭後方的點投影後左右相反，所以 `x > 0` 會指向左側，`x <= 0` 指向右側。自己算「左負右正」的樓層，在 `behind` 為真時要把 `x` 反號。

純函式 `placeMark`、`markStrength`、`wayText` 可單獨使用；距離與間距在 `RULE`，可用 `rule` 換掉。

測試：`node --test docs/shared/goal-marker/tests/*.test.mjs`
