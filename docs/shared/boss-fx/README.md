# 守層首領大招特效（boss-fx）

水浪、水刃、水柱、漩渦、手繪水花、蒸氣、碎石、火花和地面痕跡。水是深色、略透光的本體，上面只有細的流線，白色只在浪頭、碎開處和碰地處，不發光。每一種各是一個網格，有東西時才畫；戰鬥中不建立新物件。three.js 由樓層傳入。

- `boss-fx-core.js`：上限、水花的生命週期、靠近主角的高度、石板遮蔽規則。不用 three.js，可在 node 測試。
- `boss-fx.js`：`createBossFx(T, scene, 選項)`。
- `shaders.js`：著色器。
- `big-water.js`：鋪滿場地的水，見「大範圍的水」。`big-water-core.js` 是它的面數與範圍，`big-water-shaders.js` 是著色器。
- `art/`：三張灰階圖，共約 500 KB，顏色由 `palette` 決定。見「來源與授權」。

## 用法

```js
import { createBossFx, PATH } from '../../shared/boss-fx/boss-fx.js';

const fx = createBossFx(T, scene, { level: 'phone', calm: reducedMotion, palette: { body: '#345' } });

// 每幀
fx.begin(dt, hero, camera.position);
fx.ring(x, y, z, { radius, thick, high });          // 數字直接用傷害判定的
fx.front(x, y, z, { yaw, wide, thick, high });
fx.column(x, y, z, { radius, high, strength });
fx.vortex(x, y, z, { radius, inner, strength, spin });
fx.ribbon((i, a, b) => { a.set(...); b.set(...); }, gone); // PATH 個點，b 是刃口
fx.jet(x, y, z, wide, high);                        // 持續冒水
fx.lay('lane', x, y, z, { yaw, wide, long, grown }); // 這一幀的地面圖
fx.end();

// 只觸發一次
fx.splash('tall', x, y, z, wide, high);             // tall、wide、low
fx.ground('crack', x, y, z, { wide, life });        // wet、foam、crack、lane、arc、lid
fx.stones(12, x, y, z, { tone: 'stone' });         // flat: true 是有厚度、彎曲、會反光的甲殼碎片
fx.sparks(16, x, y, z);
fx.steam(x, y, z, size);

fx.warm(x, y, z);   // 載入畫面後呼叫一次，避免第一招卡頓
fx.dispose();
```

- 公尺、秒、弧度。`yaw` 為 0 朝 +z、π/2 朝 +x。
- `begin` 之後要重新設定每一個還在的浪、柱、漩渦、`jet` 和 `lay`，沒設定就不畫。
- 環形浪與直線浪的前緣落在 `thick` 的一半，水柱在地面的半徑等於 `radius`，漩渦中央白沫的半徑等於 `inner`。
- 浪會自己帶飛沫，並在後方地面留下白沫；浪頭高低不齊，離主角 4 公尺以外才會有缺口。水柱會自己在頂端炸開、落水滴，地面那一圈仍是 `radius`。
- `fx.light = 0.6` 讓水跟著房間變暗。

## 主角要看得見

主角身邊約 1 公尺內，以及主角和鏡頭之間，水壓低到 0.6 公尺以下，往外 2.3 公尺恢復原高。蒸氣在同一處變淡。

## 石板遮蔽

`fx.slabs([{ x, z, half, on }])` 讓浪在石板後面 3.2 公尺內變矮。判定用 `sheltered(slabs, x, z, 來源)`，和畫面是同一條規則。

## 大範圍的水

`createBigWater(T, scene, fx, 選項)` 加上三種鋪滿場地的水。它借用 `fx` 的貼圖、時間、亮度、石板與主角位置，不下載任何檔案。

```js
import { createBigWater } from '../../shared/boss-fx/big-water.js';

const big = createBigWater(T, scene, fx, { parts: ['floor', 'surge', 'spout'] }); // 只建立用得到的

// 每幀，在 fx.begin 之後
big.begin();
big.floor(x, y, z, { radius, hole, turn, warn: { show, reach, passed } });
big.surge(x, y, z, { radius, thick, high, way: 1 });
big.spout(x, y, z, { radius, high, grow, fall, turn, thin, see });   // 一道高的
big.spout(x, y, z, { radius, high, grow, fall, turn, small: true }); // 最多四道小的
fx.column(x, y, z, { radius, high, strength });                      // 水龍捲中間的水柱與白沫

big.warm(x, y, z);  // 和 fx.warm 一起呼叫一次
big.dispose();      // 在 fx.dispose 之前
```

| 種類 | 畫的是什麼 | 不會騙人的規則 |
| --- | --- | --- |
| `floor` | 整片地面繞圈流動的水。有 `warn` 時，會被浪打到的地方翻騰發亮；安全的地方又暗又平 | 亮的範圍到 `reach` 為止，石板後面 3.2 公尺與浪已經走過的地方（`passed`）是暗的 |
| `surge` | 一圈高浪，浪背長、浪頭圓，往前進的方向倒，白沫沿著浪頭走。`way` 是 1 往外、-1 往內 | 最前面的水正好在判定的邊緣。往外跑時，石板後面會破掉；往內跑時沒有石板遮蔽 |
| `spout` | 水龍捲：幾股粗細不同的水互相纏繞往上衝，邊緣破碎。小的那種頂端散成水花落下。中間要另外配 `fx.column`，才有水柱與白沫 | 2.2 公尺以下不會比 `radius` 寬。擋在主角與鏡頭之間的部分會破開 |

高的水龍捲會擋住首領。水炸開後把 `thin` 從 0 加到 1，水股會變細；`see: { x, y, z, show }` 給首領的位置，鏡頭到那一點之間的水會破開。

顏色與形狀：

| 選項 | 用途 |
| --- | --- |
| `palette` 的 `deep`、`body`、`pale`、`foam` | 沒寫的沿用 `fx` 的顏色 |
| `palette.sky` | 從水龍捲上半截透下來的光，預設沒有 |
| `bright` | 自己的亮度，乘在 `fx.light` 上 |
| `swallow` 0 到 1 | 水變黑的程度：水身變成 `palette.void`，只剩碎開的邊緣是 `palette.rim`。預設 0，畫面不受影響 |
| `form: { spout, small }` 的 `waist`、`top`、`opens` | 水龍捲的腰與頂是 `radius` 的幾倍，從多高開始張開 |
| `form` 的 `spill`、`twist` | 頂端多長一段會翻落成水花、纏繞的圈數 |
| `form` 的 `fine` | 1 是順著水流的細白沫與水珠，0 是較粗的白沫。又寬又近的水龍捲用 1，否則白沫會變成一大片 |

`big.bright` 與 `big.swallow` 可以每幀改。減少動態時，水不轉、浪高減半、水龍捲變矮。

三角面：

| 種類 | 桌機 | 手機 |
| --- | ---: | ---: |
| 地面 | 144 | 72 |
| 高浪 | 960 | 480 |
| 高的水龍捲 | 1,200 | 396 |
| 小的水龍捲，每道 | 216 | 60 |

## 等級與減少動態

`level` 為 `laptop` 或 `phone`，上限見 `LEVELS`；`fx.count()` 回傳上一幀畫了多少。`calm` 為真時浪高減半、不翻捲，漩渦不轉，沒有碎石與火花。

## 不含

判定、傷害、聲音、鏡頭震動與招式時間，由樓層負責。

## 和 N02 共用首領戰鬥的分工

這裡（S49）只畫特效：樓層給位置、範圍與時間，它把水、石與蒸氣畫出來，不含任何戰鬥規則。N02 共用首領戰鬥（[#1168](https://github.com/waterdolphinkiller/sao-100-floors/pull/1168)，`docs/shared/boss-encounter`）負責多段血條、韌性、彈反、推離、尾刀與結算，不畫招式。兩邊互不引用，可以一起用，也可以只用一個。一起用時，招式的範圍仍由樓層的判定決定，再把同一組數字傳給這裡。

## 測試

```
node --test "docs/shared/boss-fx/tests/*.test.mjs"
```

畫面看 [範例頁](example.html)，下方按鈕換特效，手機上自動用 `phone` 等級。網址參數：`?part=ring|front|blade|column|vortex|slam|flood|surge|spout`，`?t=0.6` 停在指定秒數，`?level=phone` 或 `laptop`，`?calm=1`，`?three=r170`，大範圍的水可加 `?swallow=1`。

## 來源與授權

三張圖都由本專案的程式畫成（AI 協助撰寫），沒有用到照片、外部圖庫或官方素材。

| 圖 | 內容 | 怎麼來的 |
| --- | --- | --- |
| `splash.webp` | 四種水花各三張 | 先由程式以拋出的水滴與雜訊畫出 12 張原圖，再由 `scripts/build_shared_boss_fx.py` 去色、合成一張 |
| `foam.webp` | 白沫網與水流筆觸 | 由 `scripts/build_shared_boss_fx.py` 直接算出 |
| `ground.webp` | 裂痕、濕痕與四朵蒸氣 | 由 `scripts/build_shared_boss_fx.py` 直接算出 |

12 張水花原圖不在倉庫裡，所以只有原作者能重做 `splash.webp`；執行這支程式時要指定放原圖的資料夾。

圖片依 [CC BY-SA 4.0](../../../LICENSE-CONTENT)，程式依 [MIT](../../../LICENSE-CODE)。
