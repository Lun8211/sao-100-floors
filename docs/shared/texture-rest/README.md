# 顯示卡的貼圖記憶體

一張 1024 的圖連縮小版在顯示卡佔 5.3 MB。整層的圖全部留著，筆電很快超過 200 MB。這裡有兩個互不相干的做法，畫面都不變，都不需要改圖檔。Three.js r170 與 r187 都測過。

## 走遠就放掉，走近之前放回去：`texture-rest.js`

```js
import { createPlaceRest } from '../../shared/texture-rest/texture-rest.js';
const rest = createPlaceRest({
  scene, up: (t) => renderer.initTexture(t),
  places: [{ list: () => lakeMeshes, near: (more) => distance(hero, lake) < 200 + more }],
});
rest.settle();   // 場景建好之後、傳送之後各叫一次：不在附近的地方立刻放掉
rest.update(dt); // 每幀，畫之前
```

- `near(more)` 的距離要和「什麼時候畫」的規則相同，`more` 是提前量。預設提前 20 公尺開始放回，再遠 8 公尺並過 1 秒才放掉。
- 每幀最多放回 60 萬像素，至少一張。輪到之前就被畫到的，Three.js 會自己補上，畫面不會錯，只是那一幀較久。
- 小於 7 萬像素的圖不放掉：省不到多少，而小畫布重新讀取時可能停頓 40 毫秒。大畫布先換成 `getImageData` 的結果再交給貼圖，就不會停頓。
- 場景裡不屬於任何地方的東西所用的圖一律留著，天空與環境貼圖也是。畫到一半的目標與骨架用的數字表不會動；確定可以重讀的數字表，直接放進 `list()` 點名。
- 傳送：先設好新位置，叫 `settle` 放掉原來的地方，再每幀叫 `update`，在黑幕底下等 `rest.waiting` 變成 0 再畫第一個畫面。
- 換人：`await rest.bring(holder)` 之後再把人放進場景。它排在所有地方的前面，最多等 0.3 秒（第二個參數可改），畫面停住時也不會卡住。還沒放完就改選別人時，先 `rest.drop(holder)`：沒放完的不再放，已經放上去又沒別人用的立刻放掉。
- 只有這裡放掉過的圖才會排隊放回；一直留著的圖不佔每幀的份量。
- `onlyOf` 與 `createRest` 是只有「裡面、外面」兩種狀態時的簡單版，來源是第 24 層的 `outside-rest.js`。

## 陰影貼圖只留一份深度：`lean-shadow.js`

Three.js 的陰影貼圖有顏色與深度兩份，著色器只讀一份，另一份在 2048 時白佔 16.8 MB。`leanShadow(T, renderer, light)` 讓著色器讀深度，Three.js 建好畫面目標之後就把沒人讀的顏色拆掉。r187 本來就讀深度；r170 把深度藏在顏色裡，這裡會改它的著色器，所以要在畫第一個畫面之前叫。VSM 陰影不適用。

r170 可以加 `{ fine: false }`，深度改用 16 位元，再省一半（2048 時 8.4 MB）。太陽照 300 公尺時一格約 4 毫米，比常用的偏移小；燈照得很遠或偏移很小時先比對畫面。

測試：`node --test "docs/shared/texture-rest/tests/*.test.mjs"`
