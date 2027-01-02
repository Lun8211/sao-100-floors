# 共用地面攻擊預警（ground-warn）

怪物出手前在地上標出會打到的範圍，有圓形、扇形和直線三種。內側的填色隨出手進度往外擴大（直線是往前延伸），碰到邊線就是命中的時刻。three.js 由樓層傳入，不直接匯入，已在 r170 與第 61 層的版本測試。

## 用法

```js
import * as THREE from 'three';
import { createGroundWarn } from '../../shared/ground-warn/ground-warn.js';

// 同時會出現幾個就建幾個，之後重複使用
const warn = createGroundWarn({ THREE, scene });

// 開始蓄力：半徑與角度直接用傷害判定的數字
const area = { x: foe.x, y: groundY, z: foe.z, radius: 3.9, facing: foe.yaw, halfAngle: 1.1 };
warn.show(area);
// 蓄力期間每幀，0 到 1
warn.progress(1 - timeLeft / windup);
// 命中那一刻，用同一份範圍判定
if (warn.covers(player.x, player.z)) hurt();
warn.land();
// 怪物被打斷或倒下
warn.cancel();
// 每幀
warn.update(dt);
// 直線：從怪物腳下往前衝，不給 radius，改給長與寬
warn.show({ x: foe.x, y: groundY, z: foe.z, facing: foe.yaw, length: 7, width: 1.6 });
// 還在瞄準時跟著怪物，只給有變的數字
warn.follow({ x: foe.x, z: foe.z, facing: foe.yaw });
// 換場或離開
warn.dispose();
```

- `radius` 單位為公尺。`halfAngle` 是扇形中線到一側的弧度，省略就是圓形。
- 直線的 `x`、`z` 是起點那一邊的中點，往 `facing` 伸出 `length`，左右各 `width` 的一半。
- `facing` 為弧度，0 朝 +z、π/2 朝 +x，等於 `Math.atan2(dx, dz)`，和正面朝 +z 的模型的 `rotation.y` 相同。
- 預警不會自己結束，由樓層呼叫 `land()`（閃一下再淡出）、`cancel()`（直接淡出）或 `hide()`（立即消失）。暫停時不呼叫 `update` 即可。
- `follow` 三種形狀都能用，可改位置、方向和大小，不會讓進度重來，也不能換形狀。要避免每幀產生物件，重複使用同一個參數物件即可。
- `show` 可另給 `color`，只用於這一次。
- 建立時的選項：`color` 預設顏色、`lift` 離地高度（預設 0.05 公尺）、`overGround` 為 `true` 時不被地面和物件遮住、`calm` 為 `true` 時沒有流動和閃光，供減少動態效果使用。

## 畫面與判定要一致

圖形的外緣就是傳入的半徑、角度、長與寬，沒有另外放大。判定時若加上角色體型或緩衝距離，傳入的 `radius`、`length`、`width` 也要加，否則玩家站在圈外仍會受傷。

直線的 `length` 只往前延伸。怪物身體也會撞傷人時，起點要沿 `facing` 往後退一段，`length` 加上同樣的距離，否則緊貼在怪物背後的人站在標示外仍會受傷。

只做判定、不需要畫面時，可從 `ground-warn-core.js` 匯入 `covers(area, x, z)`。

預警圈不會被射線打到，樓層用整個場景做點選時不必另外排除。

## 限制

預警是一片水平面，畫在 `y` 上方 0.05 公尺（`lift`），角色的鞋子和身體會正常擋住它。

地面不會自動貼合。地面稍有起伏時，在範圍內取幾個點的高度（直線取起點、中間、終點），把最高的當作 `y`。高低差大到低處看起來明顯浮空時，改用下一節的貼地。`overGround` 雖然不會被地面擋住，但也會蓋在角色和鞋子上，只在看不到預警更糟時使用。

## 貼著地面起伏（選用）

斜坡、土丘或台階多的樓層，把預警交給 `ground-drape.js`，樓層給一個查地面高度的函式：

```js
import { drapeGroundWarn } from '../../shared/ground-warn/ground-drape.js';

const warn = drapeGroundWarn({ THREE, warn: createGroundWarn({ THREE, scene }), height: (x, z) => groundAt(x, z) });
warn.show({ x: foe.x, z: foe.z, radius: 3.9 });   // 不必給 y，其餘用法不變
```

- 水平方向的形狀與 `covers` 不變。高度突然差超過 0.1 公尺當作台階，預警會沿著邊緣摺下去。
- `lift` 預設 0.05 公尺，和 `createGroundWarn` 的分開給。`cells` 是每邊切幾格，預設 16：512 個三角形、仍是 1 次繪製。
- `height` 只在 `show` 和位置有變的 `follow` 時呼叫，每次約三百次；高度要含鋪面與台階，不要用射線。

## 效能

每個預警 2 個三角形、1 次繪製，沒有顯示時不繪製。每幀不配置物件。三種形狀共用同一個著色器，換形狀不會重新編譯。

## 測試

```
node --test "docs/shared/ground-warn/tests/*.test.mjs"
```

畫面看 [範例頁](example.html)，`?three=r170` 換 three.js 版本，`?t=0.6` 停在指定進度（`1` 為命中的閃光），`?calm=1` 看減少動態效果。

## 來源與授權

著色器改自 [00GameDevs-VFX-Library](https://github.com/00vchannel/00GameDevs-VFX-Library)（MIT）。授權全文在 [LICENSE.txt](LICENSE.txt)，複製本模組時要一併保留。
