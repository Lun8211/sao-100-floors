# 第 16 層試玩版

在倉庫根目錄執行 `python3 -m http.server 8000 -d docs`，開啟 `http://localhost:8000/demos/floor-016/`。加上 `?lang=en` 看英文版。

操作：WASD 移動、Shift 衝刺、左鍵斬擊（按住放劍技）、右鍵彈反、空白鍵閃避、C 跳躍、Tab 鎖定、E 互動、F 回復結晶、G 止血膏、J 日誌（任務與情報）、M 地圖、Esc 選單（含日常活動的地點與魚譜）。手機使用共用觸控介面。

`?dev=1` 不寫入存檔，並開放 `window.__f016` 供測試；再加 `&skip=1` 略過登入。

## 可以做什麼

- **主線**：汲水口 → 希婭 → 三座水閘 → [迷根林](../../../floors/floor-016/rootmaze.md) → 鱷魚王琦利克。王躲在五處水潭其中一處，要打倒巡邏隊長，從他們身上的情報推出來。
- **支線**：十六件，見[總表](../../../floors/floor-016/side-quests.md)。

## 日常活動

規則、獎金與鎮民作息見 [`floors/floor-016/daily-life.md`](../../../floors/floor-016/daily-life.md)。

| 活動 | 地點 | 程式 |
| :--- | :--- | :--- |
| 獨木舟：自由划船、拍水趕鱷魚、靠岸 | 東碼頭、濕木哨站 | `boat.js` |
| 穿根競舟：踩鼓點，四船競速 | 東碼頭找盧卡 | `regatta.js` |
| 釣魚、魚譜、秤魚 | 西棧橋、哨站木台、船上 | `fishing.js`、`tackle.js` |
| 守爐：看三座蒸餾器一分鐘 | 蒸餾棚找巴魯 | `stills.js` |
| 一鍋鮮：帶三尾魚換一碗熱湯 | 廣場魚攤，入夜後在長屋 | `supper.js` |
| 配水鑼與領水 | 廣場、汲水塔水池 | `ration.js` |

`stage.js` 是這些活動共用的全畫面互動層（輸入、字幕、計分、成績單）。`reach.js` 用反向運動學讓主角的手碰到槳、釣竿、木柴與湯碗。

## 檔案

| 檔案 | 內容 |
| :--- | :--- |
| `index.html`、`main.js`、`data.js`、`style.css`、`sky.json` | 入口、主迴圈、版面與數值 |
| `world.js`、`terrain.js`、`town.js`、`wild.js`、`relics.js` | 場景：組裝、地形與碰撞、汲脈鎮、野外、哨站與水閘與王沼 |
| `kit.js`、`flora.js`、`signs.js` | 可重複的零件、植物、招牌與紀錄板 |
| `maze.js`、`mazeplan.js`、`rootmaze.js` | 迷宮核心、迷根林的版面、迷根林的畫面 |
| `hunt.js`、`lair.js`、`lairdata.js` | 找王的推理規則、流程、本層的情報與文字 |
| `quests.js`、`sidequests.js`、`questprops.js`、`riddle.js`、`journal.js` | 支線引擎、本層十六件內容、任務道具、機關面板、日誌與通知卡 |
| `batch.js`、`surface.js`、`water.js`、`glow.js`、`air.js`、`detail.js` | 合批、材質、水面、夜燈、空氣與光柱、草與轉移門 |
| `creatures.js`、`sculpted.js`、`critters.js` | 怪物與 Boss、雕塑模型載入、白鷺等小動物 |
| `cast.js`、`folk.js`、`townsfolk.js`、`life.js` | 居民的蒙皮合批、動作、個人習慣、作息 |
| `hero.js`、`reach.js` | 主角模型與收劍、讓手碰到東西 |
| `vfx.js`、`sound.js` | 粒子與後製、合成音效 |
| `smooth.js` | 自動畫質、載入進度、跳過登入、幀率顯示 |
| `classic.html`、`game.js`、`world-data.js` | 舊版世界（@roblox01011），原 `index.html` 改名 |
| `boss.html` | 換殼隱者決戰（@roblox01011），現為野外菁英 |

`maze`、`hunt`、`lair`、`quests`、`riddle`、`journal`、`cast`、`folk`、`hero`、`batch`、`sculpted` 與第 33 層共用同一份寫法。任務進度、解謎與存檔直接使用共用模組：`docs/shared/quest-log`（S15）、`docs/shared/puzzles`（S18）、`docs/shared/aincrad-save`（S06）。

## 美術資產

| 檔案 | 內容 |
| :--- | :--- |
| `assets/creatures.glb` | 沼澤鱷、鱷魚侍衛、濕地蛙兵、鱷魚王琦利克的雕塑部位，含遠處用的低面數版 |
| `assets/hero.glb` | 主角。骨架與動作沿用 `floor-001/models/player-run.glb` |
| `assets/cast.glb` | 九位居民，近、中、遠三種面數；主線四位的外貌依 `floors/floor-016/npcs/` 角色卡 |
| `assets/flora.webp` | 葉叢、蕨、垂藤、睡蓮等植物圖集 |
| `bark`、`deck`、`grain`、`leaf`、`moss`、`mud`、`rust`、`salt`、`stone`、`thatch`、`weave` | 可拼接材質，`-n` 為法線與粗糙度 |
| `assets/flow.webp`、`assets/marks.webp` | 粒子動畫圖集；刀光筆絲、爆閃、飛濺環、雲霧 |
| `assets/cast/` | 角色製作程式與說明 |
| `assets/*.py`、`assets/squeeze.mjs`、`assets/import-part.mjs` | 產生、壓縮與替換其他資產的程式 |

**主角與居民**由本專案的共用模型改作（`docs/shared/models/` 與 `docs/demos/floor-001/models/`，CC BY-SA 4.0），拆成部位後換上自製的服裝、頭髮與動畫風五官，成品同樣以 CC BY-SA 4.0 釋出。用到哪些檔案、怎麼重做，見 [`assets/cast/README.md`](./assets/cast/README.md)。

貼圖、怪物與植物全部由程式運算產生，沒有外部素材，也不是生圖模型的輸出。手感參考 [miguels-revenge](https://github.com/Zzz12121/miguels-revenge) 的分層命中與頓幀做法，未使用該專案的檔案或程式碼。

重新產生（需要 numpy、scipy、scikit-image、fast-simplification、Pillow）：

- 怪物：`python3 assets/bake-creatures.py assets`
- 材質：`python3 assets/bake-tiles.py`；植物：`python3 assets/bake-flora.py`；粒子：`python3 assets/bake-vfx.py assets`

### 換成 AI 生成的模型

`creatures.glb` 裡每個部位都有自己的節點名稱。同名替換就會生效，遊戲程式不用改。

1. **生成**：用下列主體描述，後面接上 [`ART_DIRECTION_BIBLE.md`](../../../ART_DIRECTION_BIBLE.md) 第 4 節的鎖定詞，一次生成一個部位。

   | 部位 | 主體描述 |
   | :--- | :--- |
   | `king_upper`、`king_jaw`、`king_body` | `ancient swamp crocodile king, moss growing on its back, ring of bone spikes around the skull like a crown, broken gold band on the brow, snapped iron chain around the neck` |
   | `croc_upper`、`croc_jaw`、`croc_body` | `heavy swamp crocodile, dark wet green scales, ridged back, pale throat` |
   | `g_torso`、`g_armor`、`g_shield`、`g_halberd` | `upright crocodile guard, rusted iron cuirass, worn leather straps, long iron halberd, round iron shield` |
   | `f_body`、`f_trident`、`f_pad` | `wetland frog soldier, bronze-spotted damp skin, three-pronged fishing spear, lotus leaf shield` |

2. **匯入**：`import-part.mjs` 會把貼圖烤成頂點色、對齊原部位的大小與中心、減面、產生遠景版本並壓縮。

   ```bash
   node assets/import-part.mjs assets/creatures.glb --list
   node assets/import-part.mjs assets/creatures.glb king_upper 新模型.glb assets/creatures.glb --turn 0,180,0
   ```

   需要 `@gltf-transform/core`、`@gltf-transform/extensions`、`meshoptimizer`、`sharp`。其他選項寫在檔案開頭。

3. **檢查**：確認來源與授權，把工具與提示詞記在這份文件。單檔上限 3 MB。硬邊物件的面數要給多一點，貼圖細節才留得住。

匯入流程已用倉庫裡的共用模型實測，包括在遊戲裡載入；本層的怪物目前由程式雕塑，沒有使用生成模型。

### 換成生圖模型的特效遮罩

用下列提示詞生成一張正方形圖，再執行 `python3 assets/bake-vfx.py assets 你的圖.png`，會取代 `marks.webp` 的四個形狀。

> One square 2x2 grayscale VFX density-mask atlas, four equal precisely aligned quadrants, no borders, no text. Pure black background, white = full density, smooth density gradients, fine capillary detail. Top-left: horizontal brushed sword-slash filaments running left to right, brighter toward the lower part, touching both side edges. Top-right: sharp radial impact burst with uneven thin rays, centered. Bottom-left: top-down ring of splashing water with ragged droplets, hollow center. Bottom-right: soft wispy mist cloud fading out before the quadrant edge. Black, grey and white only.

### 存檔

- 本層進度存在瀏覽器的 `sao_floor016_v2`。讀不出來時不會覆寫，由玩家選重試、先玩不儲存，或在選單重來本層。
- 擊敗琦利克時先在本層進度留下 `pendingClear`，確定寫進共用存檔才清掉。沒寫成的話，下次進入本層會補寫；共用存檔若已換成別份，會先問玩家。
- 測試：`node --test docs/demos/floor-016/progress.test.mjs`。

## 場景怎麼畫

- **合批**：同一種材質只送一次 multi-draw，各自做視錐剔除與低面數切換。
- **水面**：平面倒影、依實際深度決定混濁度、會被船與腳步推開的漣漪、浮萍與漂苔。低畫質改用樹牆與天光的近似反射。
- **夜燈**：整層的燈烘成一張俯視小圖，每個表面多讀一次貼圖就有燈光，燈的數量不受限。
- **天氣**：晴天有林隙光柱，轉陰起霧下雨；雨天鹽工不扛鹽，雨鼓魚會靠過來。
- **畫質**：「自動」在桌機用中、手機用低；桌機連續約 5 秒低於 30 幀會降為低。「減少動態」會關閉鏡頭震動與折射震波，並減弱閃光。

## 戰鬥

主角：左鍵四段連斬；疾跑中是突刺，跳起後是下劈，彈反成功後 1.1 秒內是居合反擊；按住放開是劍技。鎖定時側移會面向敵人，閃避也依方向側閃。

小怪數值在 `data.js` 的 `MOVES`。預警全部 0.8 秒以上，地面標示就是判定範圍。

| 敵人 | 招式 |
| :--- | :--- |
| 沼澤鱷 | 撕咬（流血，咬中後可能接死亡翻滾）、甩尾（攻擊側後方，可跳過，不可彈反）、躍咬 |
| 濕地蛙兵 | 跳刺、高跳插擊（不可彈反）、彈舌（把人拉近） |
| 鱷魚侍衛 | 劈戟、橫掃、盾擊（擊暈）；待機時舉盾，正面傷害減為六成，劍技可破防 |

守層 Boss 的招式與數值照 `floors/floor-016/boss.md`，只加強動作：轉頭盯人、蓄力顫抖、吼叫、受擊、踏水與躍出水面的俯仰。

## 慢的裝置

- **自動畫質**：連續低於 30 幀會自動改成「流暢」並通知玩家；還是慢就再降低解析度（共用模組 S25），順了會調回來。選單裡自己選了畫質就不會再自動改。
- **沒有顯示卡加速**：瀏覽器全靠處理器算圖時，一開始就用最省的設定，並提醒玩家開啟硬體加速。
- **看不到就不畫**：登入畫面蓋住場景時不畫，選單開著時一秒重畫兩次。
- **幀率**：選單可以打開，或在網址加 `?fps=1`（共用模組 S38）。

登入畫面按 Esc 跳過；填完名字後的過場，Enter 與空白鍵也能跳過。

## 效能與測試

高畫質、16:9 畫面的實測值，含陰影、水面倒影與後製（在軟體繪圖環境量測，繪製次數與三角形數和顯示卡無關）：

| 場景 | 繪製次數 | 三角形 | 規範上限 |
| :--- | :--- | :--- | :--- |
| 汲脈鎮 | 最多 105 | 最多 99 萬 | 120 次、120 萬 |
| 雨林與深水 | 最多 126 | 最多 101 萬 | 150 次、120 萬 |
| 迷根林四個取樣點 | 最多 105 | 最多 68 萬 | 150 次、120 萬 |
| 競舟全程 | 最多 115 | 最多 85 萬 | 150 次、120 萬 |
| 王沼（鏡頭轉一圈）、Boss 戰 | 最多 115 | 最多 101 萬 | 150 次、120 萬 |

素材貼圖約佔顯示記憶體 163 MB（上限 180 MB）。

已用自動化測試走過：主線全程、迷根林的進出與倒下重來、十六件支線的每個分支、20 座倒木與根橋、小怪十招的命中與閃避、Boss 三階段、死亡與重來、特效資源釋放、三種畫質切換、觸控介面、離線版。測試會傳送、補滿生命並直接擊倒敵人，比賽由電腦代打，只驗流程，不代表難度適合真人。

尚未驗證：真實顯示卡上的影格率、真人難度、真實手機的手感。

尚未實作：店家買賣、室內。

AI 協作：場景、角色、程式與合成音效由 AI 協助製作，`human_reviewed: false`。設定見 [`floors/floor-016/`](../../../floors/floor-016/README.md)。
