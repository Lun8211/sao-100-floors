# 城鎮人群（town-life）

狀態：**第一版，可選用** · 來源：第 24 層城鎮人群

讓城裡有路人走動。背景人群用 InstancedMesh 一次畫完，走路動作預先烘進浮點貼圖，每人步伐不同步。衣服與頭髮依人換色，膚色與深色皮件保留原色。街道、模型與配色由樓層傳入，本模組不附任何模型。

## 檔案

| 檔案 | 內容 | 需要 three.js |
| --- | --- | --- |
| `walk.js` | 路線、單一行人（停攤位、揮手、讓路）、背景人群（依時段增減、移到玩家前方） | 否 |
| `looks.js` | 衣服與頭髮配色、每人造型分配、sRGB 轉線性 | 否 |
| `crowd.js` | 烘焙走路動作、換色著色器、依裝置上限繪製 | 是（`import 'three'`） |

## 接入

```js
import { routeFrom, fit, createTownCrowd } from '../../shared/town-life/index.js';
import { getSmartGltfLoader } from '../../shared/models/rig-loader.js';

const streets = [{ id: 'main', path: [[-30, 0], [30, 0]] }];        // 地圖公尺，x 東、y 北
const routes = [{ streets: ['main'], weight: 60 }, { id: 'bridge', points: [[0, 38], [0, 62]], dense: true }]
  .map(spec => routeFrom(streets, spec));
for (const r of routes) fit(r, (x, y) => canStand(x, y));          // 算出路線兩側可走寬度

const crowd = createTownCrowd({
  scene, routes,
  models: {                                                        // 需有 Walk 動作；phone 是 laptop 的子集
    laptop: [{ name: 'f1', url: './crowd_f1.glb' }, { name: 'm1', url: './crowd_m1.glb' }, { name: 'kid', url: './kid.glb', neck: .78 }],
    phone:  [{ name: 'f1', url: './crowd_f1.glb' }, { name: 'm1', url: './crowd_m1.glb' }],
  },
  load: url => getSmartGltfLoader().loadAsync(url),
  ground: (x, z, last) => heightAt(x, z),                          // 回傳 null 時沿用上一個高度
  quality: () => isPhone ? 'phone' : 'laptop',
  caps: { laptop: 30, phone: 10 }, pool: 110,
  outfits: [['E8DEC6', '4A5568'], /* [淺色布, 深色布] */], hair: ['1E1814', /* … */],
  seen: (x, y, z) => inView(x, y, z),                              // 選填：不在畫面內的人不畫
  detail: 15,                                                      // 選填：model 有 `low` 網址時，超過幾公尺改用輕量身體；也可給函式 level => 公尺
  fine: Infinity,                                                  // 選填：最多幾人同時穿完整身體，近的優先（只算有 `low` 的 model）；也可給函式 level => 人數
  afar: { from: 10, most: 4, index: geometry => 粗略索引 },          // 選填：超過幾公尺，或不在最近幾人之內的，改用同一批頂點的粗略外形，不另外載檔；`from`、`most` 也可給函式 level => 數值
  look: () => cameraDirection,                                     // 選填：人群優先補在視線前方
});

// 每幀：player 為場景座標 {x, z}，hours 為塔內時刻
crowd.update(player.position, hours, dt);
// 離開場景
crowd.dispose();
```

- `share(hours)` 決定各時段在外的比例，預設白天全數、傍晚六成、夜間一成，可自訂。
- `shader(shader)` 可在換色前套上樓層自己的光照修改。
- `neck` 是頭部起點占身高的比例，以上不是膚色的部分視為頭髮，預設 0.845。
- 衣服數與髮色數若和模型數互質，人群池內每人造型都不同。
- 模型下載失敗時不會每幀重抓：過 `again` 毫秒（預設 30000）才再試一次，錯誤交給 `onError`。這段時間穿該模型的人不出現，名額讓給其他人；只有 `low` 失敗時，遠近都穿完整身體。
- 單一具名行人（完整骨架模型、說話、揮手）可用 `createWalker`、`stopsFor`，動畫播放由樓層自行處理。
- 走路不再只走直線（預設開啟，可調）：
  - `routeFrom(streets, spec, {round})`：轉角圓成弧線，`round: 0` 回到折線。
  - `createWalker` 的 `meander`（左右蛇行幅度）、`vary`（步速起伏）、`brisk`（偶爾快走）、`glance`（停下時東張西望）、`room`（與人保持距離）。轉角減速、加減速平滑、轉身緩和。
  - `stopsFor(..., {look:{bench:{time,chance}, tree:{when}}})`：依種類設定停留時間、機率與出現條件。
  - `chat(walkers, rng)`：兩名行人相遇時偶爾停下面對面說話。
  - `createCrowd` / `createTownCrowd({walk:{pairs, meander, vary, room, focus}})`：結伴並肩、互相讓路並避開玩家；名稱含 child/kid（或 `kid: true`）的身體在同伴身邊繞圈跑。
  - 全部由 `rng` 決定，給固定種子即可重現；每幀不配置新陣列。

## 限制

- 需 WebGL2（`texelFetch`、`gl_VertexID`）。
- 換色依顏色判斷膚色，膚色偏灰或衣服偏膚色時會誤判，請調整模型貼圖或配色。
- 走路動作烘成固定影格（預設 12），不含臉部形態鍵。

## 測試

```
node --test docs/shared/town-life/tests/*.test.mjs
```

測試以程式產生的兩骨骼小模型驗烘焙、換色屬性與裝置上限，另驗路線、讓路、時段增減與造型不重複，以及轉角曲率、不踩阻擋格、互相讓路與結伴（`paths.test.mjs`）。
