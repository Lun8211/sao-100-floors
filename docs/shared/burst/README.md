# 共用大招特寫（burst）

大招出手前先停住戰鬥、黑邊入場、喊出招式名，結束後切回並在每一擊閃光，最後一擊閃最大。檔案：

- `burst-cinema.js`：只算時間與狀態，不碰 DOM、不匯入 three.js，可在 node 測試。
- `burst-overlay.js`：畫面層。**會操作 DOM**：在 `<head>` 加一個 `<style>`，在指定容器加一個 `<div>` 疊在畫布上（不增加繪製次數），沒東西時 `display:none`。
- `entrance.js`：守層首領的進場特寫，用同一個畫面層。只算誰要播、播多久、按下去怎麼跳過、鏡頭站哪裡；不匯入 three.js，只有 `listenForSkip()` 會在 `window` 加監聽。

## 用法

```js
import { createCinema, prefersReducedMotion } from '../../shared/burst/burst-cinema.js';
import { createBurstOverlay } from '../../shared/burst/burst-overlay.js';

const cinema = createCinema({
  calm: prefersReducedMotion(),          // 減少動態：特寫縮短、不閃光、不加長頓幀
  reading: skill => skill.reading ?? '', // 招式名下方小字，可省略
});
const overlay = createBurstOverlay({ container: document.body, zIndex: 40 });

cinema.start(skill, '#5ab8ff');          // 放大招；期間樓層暫停敵人、移鏡頭
// 每個固定步（預設 1/60 秒）
const ready = cinema.step();
if (ready) castSkill(ready);             // 特寫結束，真正出招
// 大招命中
cinema.hit(isLastBlow);
hitStopFrames = cinema.stop(baseFrames);
// 每幀畫面
overlay.render(paused ? null : cinema.view());
```

## 選項

- `createCinema`：`length`、`calmLength`（特寫步數）、`stop`（頓幀倍率）、`flash`、`final`（閃光步數）、`peak`、`finalPeak`（閃光強度 0–1）、`calm`、`reading(skill)`、`name(skill)`。預設見 `DEFAULTS`。
- `createBurstOverlay`：`doc`、`container`、`id`、`zIndex`、`bar`（黑邊高度）、`foot`（招式名放在畫面下緣四分之一內，不蓋住臉）、`hide`（特寫期間要淡出且不能按的元素，CSS 選擇器，例如 `'body>:not(#stage)'`）、`color`（預設光色）、`font`。預設見 `OVERLAY_DEFAULTS`。`destroy()` 移除加入的元素。

## 首領進場特寫

```js
import { createEntrance, listenForSkip } from '../../shared/burst/entrance.js';

const entrance = createEntrance({ calm: prefersReducedMotion(), table: {
  boss: { name: '首領名', reading: '守層首領', color: '#58c8ff', length: 144, view: [
    [0, [-2, 7, 12], [0, 13, 2]],   // [時間比例, 鏡頭位置, 看的點]，都是首領的 [左, 上, 前] 公尺
    [1, [0, 3, 13], [0, 8, 2]]] },
} });
listenForSkip(entrance);                 // 任何點擊或按鍵都跳過；方向鍵除外

entrance.begin('boss');                  // 接戰時；沒有特寫要播時回傳 false，直接開打
// 每個固定步
if (entrance.step()) startFight();       // 特寫結束的那一步
// 每幀
overlay.render(paused ? null : entrance.view() ?? cinema.view());
if (entrance.entering) { const { eye, look } = entrance.camera({ x, z, ground, yaw }, camera.aspect); /* 樓層移鏡頭 */ }
entrance.lost('boss');                   // 主角被打倒：下次播短版
```

- 第一次播 `length` 步，被打倒後再挑戰播 `SHORT`（36 步，只有運鏡的最後一段），其他時候不重播。減少動態時一律播短版。
- `entering` 為真時，樓層停住戰鬥、傷害與移動。`deaf` 為真時不接受出招；跳過的那一下按到放開後 6 步都算，不會變成攻擊。
- 每個固定步都要呼叫 `step()`，沒有特寫時也一樣，它負責把 `deaf` 放開。
- 中途離開戰鬥時呼叫 `clear()`，鏡頭與介面立刻還原。
- `from` 是名號進場的時間比例（預設 0），想等首領做完動作再報名號時用。短版一律馬上出現。
- 窄畫面會自動站遠，最多 `wide` 倍（預設 1.7）。直向手機要拍到寬的首領時調高。
- `yaw` 為 0 時首領面向 +z。鏡頭不檢查牆壁與地面，由樓層避開。
- 右上角的「點擊跳過」用 `createBurstOverlay` 的 `skip` 改字。

## 減少動態

`calm` 為真時特寫縮短、名字不滑入、不閃光、頓幀不加長。CSS 另外依 `prefers-reduced-motion` 停掉速度線旋轉與黑邊動畫。

## 不含

- 大招的鏡頭運鏡、停住敵人與音效，由樓層處理。
- 招式資料與光色，由樓層傳入。

## 測試

```
node --test "docs/shared/burst/tests/*.test.mjs"
```
