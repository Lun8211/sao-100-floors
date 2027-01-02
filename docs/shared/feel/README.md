# 共用打擊手感（feel）

命中時的頓幀、相機震動、FOV 收縮與手機震動。純 ES 模組，不碰 DOM、不匯入 three.js；相機由樓層每幀套用回傳的偏移。來源：第 24 層戰鬥。

## 用法

```js
import { createFeel, hitStop, browserVibrate } from '../../shared/feel/feel.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const feel = createFeel({ vibrate: browserVibrate(), reducedMotion: still.matches });
still.addEventListener?.('change', e => feel.setReducedMotion(e.matches));
// 設定選單：motion 管畫面震動與 FOV，buzz 管手機震動
feel.setOptions({ motion: settings.shake, buzz: settings.buzz });

// 命中
freezeFrames = hitStop({ base: move.stop, heavy, crit, last, skill });
feel.landed({ heavy, crit, last, burst });
feel.emit('hurt');   // 玩家受擊；也有 guard、slam

// 每幀（hold：特寫或選單開啟時保持靜止）
const v = feel.step(dt, held);
camera.position.x += v.x; camera.position.y += v.y; camera.position.z += v.z;
camera.rotateZ(v.roll);
camera.fov = baseFov - v.fov; camera.updateProjectionMatrix();
```

偏移是加在本幀相機位置上的，樓層要在下一幀算相機前先重設位置，不要累加。

## 預設

| 項目 | 預設 | 覆寫 |
|---|---|---|
| 頓幀（1/60 秒） | 一般 3、強擊 6、上限 7 | `hitStop(opts, {hit,strong,most})` |
| 事件 trauma／FOV／震動 | `EVENTS`：hit .18、heavy .34、crit .4、burst .7、guard .22、hurt .55、slam .6 | `createFeel({events})`，與預設合併，可新增事件名 |
| 相機幅度 | 位移 .09 m、滾轉 .022 rad、每秒衰減 1.5 | `limits` |
| 手機震動 | `PULSES`：hit 18 ms、crit 45、hurt 55、slam 60、burst [30,40,70] | `pulses` |
| 震動間隔 | 輕擊 110 ms、其他 60 ms | `gaps` |
| FOV | 最多 2.5 度，每秒回 18 度 | `punch: {most, back}` |

震動幅度是 trauma 的平方，小擊保持輕微。減少動態時只關畫面震動與 FOV，手機震動仍依 `buzz` 設定。`now` 可傳入測試用時鐘。單獨使用：`createShake`、`createPunch`、`createBuzz`。

## 受擊閃白（hit-flash.js）

```js
import { createHitFlash } from '../../shared/feel/hit-flash.js';
const flash = createHitFlash(model, { own: true }); // 第一次命中時，或載入時先做好
flash.set(0.6);                                      // 0 原樣，1 全白；每幀由樓層依剩餘時間設定
```

白色加在光照之後，貼圖自發光的模型也看得出來。材質原本的著色器改動（夜晚的輪廓光、變透）會保留。多隻怪物共用材質時要傳 `own: true`，否則會一起閃。預設只取有 `emissive` 的材質，可用 `pick` 改。

材質要再加一段自己的著色器改動時，用 `docs/shared/anime/patch-material.js` 的 `patchMaterial(material, 標記, change)`，不要直接換掉 `onBeforeCompile`。three.js 的預設鍵是函式文字，看不到外面傳進來的數值，所以會改變著色器內容的數值都要寫進標記，例如 `tiles 1.6`。複製這種材質用 `cloneMaterial`，`material.clone()` 不會帶走這兩個掛勾。

## 不含

- 音效、粒子與數字飄字。
- 設定選單與存檔，由樓層處理。

## 測試

```
node --test "docs/shared/feel/tests/*.test.mjs" "docs/shared/anime/tests/*.test.mjs"
```
