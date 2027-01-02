# 共用第三人稱鏡頭（follow-camera）

對應 [#486](https://github.com/waterdolphinkiller/sao-100-floors/issues/486)。鏡頭不穿牆、不穿進 Boss 體內。純 ES 模組，只用 `{x,y,z}` 向量運算，不匯入 three.js，可在手機上不做整場網格射線也能用。

## 用法

```js
import { createFollowCamera } from '../../shared/camera/follow-camera.js';

const cam = createFollowCamera({
  distance: 4.5, height: 1.6,
  boxes: [{ min: [x0, y0, z0], max: [x1, y1, z1] }],   // 牆、柱子（軸對齊盒）
  capsules: [{ a: [..], b: [..], radius: 0.4 }],       // 柱子、樹幹
  cast: (origin, dir, far) => distanceOrInfinity,       // 選填：樓層自己的網格射線或碰撞
});
const boss = cam.addBody({ capsules: [{ a: [..], b: [..], radius: 1.2 }] }); // Boss 膠囊體，每幀可直接改 a/b

// 每幀
cam.update(player.position, yaw, pitch, dt);
cam.apply(camera, playerMesh); // 設位置、lookAt；太近時隱藏玩家模型（state.opacity 可自行做淡出）
// Boss 死亡或離場
cam.removeBody(boss);
```

`yaw` 為 0 時鏡頭在玩家 +z 方向，`pitch` 為正時鏡頭在上方往下看。

## 行為

- 擋到時立即拉近並留 `wallGap` 間隙，不會有一幀在牆內；空出後依 `easeOut` 慢慢拉回。
- `probeRadius` 以四條平行射線近似球體掃掠，細柱或門框邊不會漏判。
- Boss 膠囊體外加 `bodyMargin`。射線起點已在形狀內時不算碰撞，避免抖動。
- 最短距離 `minDistance`；`fadeStart`、`fadeEnd` 決定玩家模型的透明度。

全部參數見 `follow-camera.js` 的 `DEFAULTS`。單獨用碰撞函式：`rayBox`、`rayCapsule`、`castShapes`、`clearDistance`、`fadeFor`。

## 擋住英雄的物件變透（see-through）

來源：第 24 層。鏡頭與英雄之間的欄杆、燈柱、蘆葦等，以螢幕網點方式挖空，英雄保持可見。用 `discard` 而非半透明混色，不多一次繪製、不需排序，適合手機。陰影用另一個材質，不受影響。`see-through.js` 不匯入 three.js（r170 的 `onBeforeCompile` 注入）。

1. 建立一次：`const sight = createSeeThrough();`（參數見 `DEFAULTS`：近鏡頭消失距離、視線管粗細、淡入淡出秒數）。
2. 逐材質選用：`sight.patch(material)`。整併或批次網格共用一個材質時用 `sight.patch(material, true)`，並對每個幾何呼叫 `markThin(geometry, 是否可變透, THREE.BufferAttribute)`，只有標記的部分會挖空。平台這種人會站上去的東西標成 `'step'`：只挖空高過英雄腳底 0.4 公尺（`step`）的部分，站在上面時地面不會破洞，站在旁邊時也不會被它擋住。牆、地板等大型物件不建議選用；牆與地板合成一個網格的室內，可用 `createSeeThrough({above:.4})` 只挖空高過英雄腳底 0.4 公尺的部分。
3. 每幀在鏡頭更新後：`sight.update(player.position, dt, on)`。`on` 為 `false`（過場、選單）時效果在 `fadeOut` 秒內淡出。不配置新物件。

走動的人（路人、NPC）用 `sight.patchFigure(material)`：整個人離鏡頭 1.9 公尺起變淡，0.9 公尺內消失，不會在身上挖洞，也不會讓衣服貼滿畫面。材質的模型原點要在腳底；英雄自己的材質不要選用。CPU 端用 `figureKept(camera, root)` 判斷，距離見 `FIGURE`。

`keptAt(camera, hero, point)` 與著色器同一公式，可在 CPU 端判斷某點是否被挖空；`easeStrength` 為淡入淡出計時。支援 `InstancedMesh` 與 `BatchedMesh`。

打大型 Boss 時還要讓出看牠的視線：`createSeeThrough({second:true})`，每幀第四個參數傳要看見的點，`sight.update(player.position, dt, on, foe)`；傳 `null` 時淡出。這段期間，鏡頭與英雄之間的東西整件消失，通往那一點的視線管越遠越寬（`secondGrow`）。沒開 `second` 的樓層著色器不變。

## 背靠牆的鏡頭（wall-view）

`wall-view.js`：背後沒有空間時，主角會掉出畫面下緣，或鏡頭升到頭頂只看得到地板。這個規則讓視線最多往下 50 度，不夠的用較寬的視角補足，主角和面前的敵人都留在畫面裡；角度平均地變，不會跳。做法來自第 24 層下水道與鐘室，實例見第 85 層 `world.js`。

```js
import { createWallView } from '../../shared/camera/wall-view.js';
const wall = createWallView();
// 鏡頭位置定案後每幀呼叫；back、high：鏡頭在主角後方與腳底上方幾公尺
const v = wall.step(dt, { back, high, down, own: pitch, half: fov / 2, rolling });   // 弧度
if (v) { camera.rotation.set(-v.down, yaw, 0, 'YXZ'); camera.fov = v.half * 360 / Math.PI; }   // null：照原本的鏡頭
```

玩家自己壓低視線（`own`）時照他的。過場或別的鏡頭接手時呼叫 `reset()`。

## 大型 Boss 戰的鏡頭（fight-view）

`fight-view.js`：英雄和 Boss（或正在出手的部位）都留在介面沒蓋到的地方。挑角度的方法來自第 1 層 Boss 房：試一組固定的角度與距離，選缺點最少的；退不開時才放寬視角。玩家自己轉的方向優先，放開 `hold` 秒後才接手。實例見第 85 層 `docs/demos/floor-085/fight-view.js`。

```js
import { createFightView } from '../../shared/camera/fight-view.js';
const view = createFightView({
  shapes: { cast, capsules, bodies },  // 擋住鏡頭的形狀，同 clearDistance
  thin: [{ a, b, radius }],            // 會變透的柱子：可以經過，但盡量不隔著看
});
// 每幀
const s = view.update({ hero, foe, aspect: camera.aspect, dt,
  groups: [                            // 越後面越優先；points 是要入鏡的點，free 是可用範圍（-1 到 1），worth 是漏掉的代價，clear 是被柱子擋住的代價
    { points: allHeads, free, worth: 1.4 },
    { points: attackingHead, free, worth: 3, clear: 0.5 },
    { points: [heroHead, heroHip], free: heroFree, worth: 6, clear: 0.6 } ],
  turned: { yaw, pitch },              // 玩家這一幀轉的量
  holding });                          // 手指還按著
// s.position、s.look.yaw、s.look.pitch、s.lens（視角，度）；s.yaw、s.pitch 是鏡頭繞英雄的方向，移動方向要跟著它
```

- 每幀只算一部分角度，整輪分幾幀做完；手機不會有一幀特別慢。
- 英雄一幀內移動超過 `jump` 公尺（傳送、重生）會重新開始；離開戰鬥時呼叫 `reset()`。
- `aimAt`、`lensFor` 可單獨用：從某個位置怎麼看、視角要多寬才裝得下。
- 視角放寬會多畫一些東西，手機要重量整幀的面數。

## 不含

- 鏡頭轉向輸入（滑鼠、觸控拖曳、鎖敵），由樓層或 S08 決定。
- 玩家走進 Boss 模型的移動碰撞（#486 提到可另開）。
- 任何樓層資料。Boss 膠囊體欄位尚未與 `systems/bosses` 對齊，待討論。

## 測試

```
node --test "docs/shared/camera/tests/*.test.mjs"
```
