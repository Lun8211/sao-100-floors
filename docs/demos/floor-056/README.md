# 第 56 層 帕尼村與巨樹古道 — 3D Demo（模組版）

> 層主：jimmy77733｜SAO 100 Floors 開源共創｜AI 協作：Muse 協助生成，Jimmy 主導設計與試玩驗收
> 本目錄是單檔版（6,960 行一坨）的企業級模組化重構：程式碼逐字保留、只改模組邊界，行為等價。
> 架構總說明見同層或上層的 ARCHITECTURE.md（三層共用）。

## 這層是什麼

艾恩葛朗特第 56 層。岩鑿屋群縮在不可破壞的木樁牆後，西側木門外是峽谷，鐵甲大蛇 Geocrawler 盤踞其中；村裡有露露與她的搖籃曲、守門人與牧羊犬、聖龍聯合要塞、雲帆商隊驛站，還有長著鋼柱的巨樹與螺旋棧道。這一層的核心問題是「NPC 是不是活人」。

## 怎麼玩

- 點「進入樓層」開始（會先經過共用 LINK START 登入過場）。
- WASD 移動、拖曳滑鼠轉向、Shift 疾跑、Space 跳躍、左鍵劍技、E 互動。
- 空中再按 Space／Shift 可以連續衝刺：每段耗一格耐力，必須等上一段結束才能再按，落地快速回復。
- 按 N 或右上「入夜」切換晝夜；入夜後去井邊找露露，聽搖籃曲。
- **守門巨像 Boss 戰**：到迷宮塔南門按 E 解封封印門進入 Boss 房（直徑 60m 競技場）。
  Q 格擋（命中瞬間按下＝彈反）、C 閃避（無敵幀）、左鍵/F 劍技、Space 跳躍越過砸地衝擊波。
  機關：推倒石柱砸 Boss、點燃火盆提升傷害、斬斷吊燈鐵鏈、補給箱回血。
  砸地後核心暴露是弱點窗口（傷害加倍），勝利得 LA「門閂大劍・守望者」，紀錄寫入樓層誌。
  守門巨像為 Demo 原創設計，非原作 Boss；帕尼村木門、守門人、露露搖籃曲、聖龍聯合旗幟等原作元素融入劇情。
- 手機：左下搖桿移動（推滿疾跑），右下按鈕劍技／跳躍／互動／衝刺，拖曳畫面轉視角。
- 右上「樓層誌」有劇情與考據說明。
- **世界擴充（2026-12-15）**：全部民房＋商隊驛站大廳可開門進入（門口按 E 或走近自動開，門扇動畫＋碰撞隨開關），室內有家具燈光，
  每棟都有實體樓梯上 2F 閣樓（床卷/箱子/圓窗，欄杆碰撞）。
  石匠鋪鑿石節奏小遊戲（評分出石像）、驛站買賣與護送領隊到東門、守門人小屋聽故事學搖籃曲線索、
  糧倉搬箱計數（抱箱變慢、不能揮劍）、西門瞭望台敲鐘（召喚村民集合／警報演出）。
- 13 位 NPC 會開門進建築活動、夜間回家（露露夜井搖籃曲保留），跟進屋內可對話。
- 水井：夜井打水（搖轆轤節奏）、井邊聽回聲、投幣許願、開井蓋梯子下井底小空間找寶箱。
- 探索：8 隱藏寶箱、6 石碑拓印圖鑑、5 觀景點；可控風車/水車/篝火/路燈/機關門/升降台/吊橋。
  按 M 或右上「地圖」看標記與收集進度；金幣與收集進度存 localStorage。

網址參數小開關：`?nolinkstart` 跳過登入過場、`?novfx` 關閉點擊特效、`?lighting=legacy` 退回原渲染畫面。

## 目錄導覽

```
index.html        入口：只留畫面結構與載入（<300 行）
css/              樣式，依原順序分檔（base.css、hud.css、intro.css、touch.css）
js/main.js        組裝器：建立 kernel、依序初始化全部模組
js/core/          context.js（共享核心）、shared-modules.js（共用模組接入）
js/config.js      佈局常數（若本層有）
js/world/         地形、建築、場景物件
js/characters/    人物建模、NPC、怪物、動畫
js/systems/       碰撞、戰鬥、輸入、音效、晝夜、主迴圈
js/ui/            HUD、對話介面、選單
js/utils/         純函數工具
```

js/ 下共 61 個 JS 檔，main.js 依序初始化 57 個模組。每個模組檔頭都寫了職責、依賴與匯出，打開就知道它跟誰有關。

### js/utils/ — 工具

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `math.js` | 數學工具：clamp/lerp/噪聲/隨機種子等純函數工具 | 55 |

### js/ — 入口與設定

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `config.js` | 樓層佈局常數：牆半徑、房屋/巨樹/要塞座標、EXP56 擴充設定（公尺） | 146 |

### js/world/ — 世界（地形/建築/場景）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `terrain-height.js` | 地形高度：原始地形函數與高度格網，groundH(x,z) 是全場高度真相來源 | 67 |
| `textures.js` | 程序化紋理：Canvas 繪製的 PBR 紋理（石、木、草、皮革…） | 314 |
| `ground-paint.js` | 地面彩繪：一張 2048 俯視圖畫完整層地面（含烘焙 AO） | 92 |
| `sky.js` | 天空：鉛灰雲層天穹、太陽、月亮與星星 | 90 |
| `atmosphere.js` | 大氣散射：Rayleigh/Mie 殼層、地平線霧融合、fbm 體積感雲（?atmo=0 關） | 194 |
| `materials.js` | 材質庫：全場共用材質定義 | 58 |
| `geometry.js` | 幾何收集器：倒角盒、岩石等幾何工具與依材質合併（壓 Draw Calls） | 136 |
| `terrain-mesh.js` | 地形網格與天穹：地面網格、上層鋼鐵底盤與支柱 | 81 |
| `props.js` | 共用道具：燈籠、木桶、柵欄等可重用場景零件 | 106 |
| `palisade-gate.js` | 木樁牆與西門：不可破壞木樁牆、牆上走道、瞭望台、木門 | 216 |
| `village.js` | 帕尼村：岩鑿屋、市集、鐵匠鋪、羊圈、小門 | 333 |
| `giant-tree.js` | 巨樹古道：巨樹、鋼柱、螺旋棧道、瞭望台 | 207 |
| `fortress.js` | 聖龍聯合要塞：東側高地要塞與城牆 | 130 |
| `canyon.js` | 峽谷與遠景：峽谷岩壁、拱門、落石、遠山 | 104 |
| `vegetation.js` | 植被散佈：松樹、岩石、草叢、花、旗幟 | 112 |
| `story-places.js` | 劇情地點：會議桌、公告欄、商隊驛站、迷宮塔封印門等 | 454 |
| `assemble.js` | 世界組裝：依序建造各區、木門掛載、遠距 LOD | 124 |
| `interiors.js` | 建築室內：10 棟可進入建築的內牆/地板/家具/外開門扇/瞭望鐘/帳篷內裝 | 576 |
| `loft.js` | 閣樓與實體樓梯：2F 平台、踏階扶手、欄杆與側封口碰撞 | 85 |
| `well.js` | 水井：轆轤水桶動態件、反射井水、井蓋梯子與井底小空間 | 219 |
| `exploration.js` | 探索點：寶箱/石碑/觀景點/風車水車吊橋升降台機關門/岩拱彩旗光柱螢火 | 549 |

### js/core/ — 核心（渲染/畫質）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `renderer.js` | 渲染器與場景：WebGLRenderer、scene、camera、PMREM 環境光 | 79 |
| `quality.js` | 後製與畫質：Bloom 後製、視窗縮放、自適應畫質 | 68 |

### js/systems/ — 系統（碰撞/戰鬥/輸入/音效…）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `collision.js` | 碰撞系統：碰撞體、支撐面、岩石實測碰撞、滑移解算 | 350 |
| `particles.js` | 粒子系統：火花、碎片、火、煙、螢火蟲、搖籃曲音符 | 186 |
| `audio.js` | 程序化音效：風、蟲鳴、鋼鐵聲與原創搖籃曲 | 166 |
| `input.js` | 輸入：鍵盤、滑鼠拖曳、手機搖桿與觸控按鈕 | 98 |
| `combat.js` | 戰鬥動作：移動輸入、空中衝刺、劍技判定與傷害 | 338 |
| `movement.js` | 玩家移動物理：加速、跳躍、攻擊時間軸、步頻 | 230 |
| `dialogue.js` | 對話系統：SAO 風對話泡泡、打字機、環境閒聊、露露夜井 | 334 |
| `daynight.js` | 晝夜：天色、燈光與夜間氛圍切換 | 55 |
| `camera.js` | 相機：跟隨相機、碰撞拉近、震動 | 70 |
| `loop.js` | 主迴圈：每幀更新順序與驗收掛鉤 window.__floor56 | 170 |
| `boss.js` | 守門巨像 Boss 戰：多階段狀態機、前搖預警、格擋彈反/i-frame、機關、結算 | — |
| `village-life.js` | NPC 作息：開門進建築、室內活動、夜間回家、鐘聲集合/警報、護送跟隨 | 325 |
| `weapon-shop.js` | 武器選擇與購買：四把武器、雲帆櫃台寄售、選單切換、程序化模型 | — |
| `minigames.js` | 小遊戲與經濟：鑿石/打水節奏、搬箱、護送、買賣、許願、收集與存檔 | 600 |

### js/characters/ — 人物（建模/NPC/怪物/動畫）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `geocrawler.js` | Geocrawler 模型：鐵甲大蛇野外 Boss 的建模 | 159 |
| `figure-atlas.js` | 人物材質圖集：7.5 頭身人物的一張圖集八種材質 | 266 |
| `face.js` | 臉部繪製：虹膜、睫毛、眉毛、鼻影、嘴唇、腮紅的程序化臉 | 257 |
| `head-hair.js` | 頭模與髮型：雕塑頭模、髮蓋、分層髮束、鬍鬚、哨兵盔 | 339 |
| `garments.js` | 服裝：胸甲、罩袍、圍裙、長大衣等彩繪服裝與手腳靴 | 417 |
| `figure-builder.js` | 人物組裝器：主角與所有 NPC 共用的人物建構函數 | 347 |
| `npcs.js` | NPC 群像：露露、守門人、哨兵、石匠等 13 位 NPC 的建立 | 271 |
| `creatures.js` | 野外生態：岩蜥、山羊、野犬、鐵甲幼蛇與訓練假人 | 248 |
| `player.js` | 玩家本體：玩家狀態、劍光軌跡、空中衝刺殘影 | 134 |
| `animation.js` | 人物動畫：步態、呼吸、攻擊、披風與髮束次級擺動 | 184 |
| `npc-ai.js` | NPC 智能：NPC 移動、避讓、名牌與作息 | 164 |
| `monster-ai.js` | 怪物智能：感知狀態機、碎裂、掉落、蝴蝶 | 435 |
| `geocrawler-ai.js` | Geocrawler 智能：感知、頭部追蹤、身體碰撞、前搖攻擊 | 189 |
| `boss-colossus.js` | 守門巨像＋小巨像建模、Boss 房競技場（看台/石柱陣/火盆/旗幟/機關模型） | — |

### js/ui/ — 介面

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `hud.js` | HUD 工具：提示、字幕、傷害數字等介面小工具 | 69 |
| `start.js` | 開始與按鈕：進入樓層、晝夜/音效/樓層誌按鈕 | 53 |
| `expansion-ui.js` | 擴充 UI：任務追蹤、地圖標記、拓印圖鑑、商店、敲鐘與節奏面板 | 265 |

## 想改某個功能，去哪個檔

| 想改什麼 | 去哪裡 |
|---|---|
| 村莊建築、木門、巨樹、要塞長相 | js/world/ 底下對應檔案（village.js、palisade-gate.js、giant-tree.js、fortress.js） |
| 人物長相（臉、髮型、服裝） | js/characters/face.js、head-hair.js、garments.js |
| NPC 對話內容與作息 | js/characters/npcs.js（建立）、js/systems/dialogue.js（對話系統） |
| 怪物強度與行為 | js/characters/monster-ai.js、geocrawler-ai.js |
| 守門巨像 Boss 戰 | 數值 js/config.js 的 BOSS56；邏輯 js/systems/boss.js；建模 js/characters/boss-colossus.js；UI css/boss.css |
| 碰撞（穿牆、卡住） | js/systems/collision.js |
| 跳躍/衝刺/耐力數值 | js/systems/combat.js、movement.js |
| 音效與搖籃曲 | js/systems/audio.js |
| 介面文字與 HUD | index.html（結構）+ css/hud.css（樣式）+ js/ui/hud.js |
| 晝夜光線 | js/systems/daynight.js |
| 建築室內/家具/門 | js/world/interiors.js；房屋角色與驛站座標 js/config.js 的 EXP56 |
| NPC 進屋作息/夜間回家 | js/systems/village-life.js（家與工作地點在 config EXP56.npcHomes） |
| 小遊戲數值/商店價格/獎勵 | js/config.js 的 EXP56；邏輯 js/systems/minigames.js |
| 寶箱/石碑/觀景點/機關位置 | js/config.js 的 EXP56；建模 js/world/exploration.js |
| 水井/井底 | js/world/well.js；打水玩法 js/systems/minigames.js |
| 地圖/圖鑑/商店 UI | js/ui/expansion-ui.js + css/expansion.css |

改完重新整理頁面即可（模組版不需要打包）。改之前先看該檔檔頭的「依賴/匯出」，知道會影響誰。

## 共用模組沿用清單（相對路徑 import，不複製檔案）

| 共用模組 | 路徑（以部署位置 docs/demos/floor-056/ 為準） | 用途 |
|---|---|---|
| LINK START 登入 | `../../../../shared/link-start-login.js` | 共用登入過場，玩家 ID 跨層保留 |
| SAO VFX | `../../../../sao-vfx.js` | 點擊碎裂特效與菱形游標 |
| aincrad-lighting | `../../../floor-001/aincrad-lighting.js` | 電影級光影管線（Contact AO + 線性 Bloom），失敗自動降級 |

接入程式在 `js/core/shared-modules.js`，全部動態 import + 失敗降級：共用模組不在時場景照常運作。

## 共用資產署名（CC BY-SA 4.0）

- `docs/shared/models/` 共用模型（公會任務佈告欄、Boss 房青銅雙開巨門、迷宮鍛鐵寶箱、多面體結晶、藥水結晶商人、情報遊俠、鍛造師瑪拉）：SAO 100 Floors 社群共創資產，CC BY-SA 4.0，原作者與 AI 協作標註見 `docs/shared/models/README.md`；本層以相對路徑引用、不複製檔案，改作相同方式分享。
- 第 1 層 env 中世紀套組（`../floor-001/models/env/env_market_cart.glb`、`env_blacksmith_stall.glb`、`env_bench_planter.glb`，經 `../floor-001/env-model-loader.js` 載入）：第 1 層資產庫明文開放第 1～75 層複用，CC BY-SA 4.0；本層引用不複製，程序 fallback 先行、GLB 非同步升級。
- 人物外觀方法參考 anime-pilot（MIT）之 shader 眼睛/toon 兩階著色/spring 擺動方法自寫實作，未使用其角色造型、徽章與參考圖。

## 精緻化紀錄（2026-12-27）

- NPC/主角：shader 眼睛（眨眼＋視角高光）、toon 兩階著色＋冷色有色陰影、spring 頭髮/衣物擺動；市集群眾加雙眼/後髮/衣襬與 spring 擺動。
- 植被：松樹/草/花/葉卡統一風場 vertex 擺動（陣風相位）、花叢 instance 色票、草花密度提升。
- 迷宮塔入口：地面假光池＋封印門光柱＋漂浮水晶碎片（additive/emissive，無新增 PointLight）。
- 合批：靜態 bucket 跨 flush 依材質合併、共用/env GLB 依材質合併，draw calls 量測（headless SwiftShader、960×600、市集視角）見 PR 說明；真機 FPS 未確認。

## 已知限制

- 完整三幕主線抉擇、信任值後果尚未開放（下一階段）。守門巨像 Boss 戰已開放（Demo 原創，非原作 Boss），真機手感/FPS 未確認。
- 共用光影管線（aincrad-lighting）在真實 GPU 上預設啟用，畫面會比單檔版更電影感；加 ?lighting=legacy 可退回原畫面。軟體渲染自動退回。
- 實機幀率與手機手感待真機驗證。
- 要塞主堡與迷宮塔非民房：要塞吊橋門依劇情保持放下不開放參觀，迷宮塔為 Boss 房入口。
- NPC 進屋走直線路徑（門外→門內→室內點），被雜物擋住時先繞廣場、再不行微傳送到門口（計數在 debug expansion().schedTeleports）。
- Three.js 由 CDN importmap 載入（與 floor-001 相同作法），離線開啟需要網路。

## 音訊（2026-12-15 新增）
原創程序化 BGM（WebAudio 合成、無外部音檔）：探索 pad＋旋律、夜間稀疏、戰鬥加鼓與緊張層。NPC 對話語音用瀏覽器 speechSynthesis（zh-TW 優先，無語音降級咕噥音），右下角面板可調音量與語音開關（localStorage 記憶）。主角攻擊/受傷/跳躍短喝聲節流播放。


## 共用天空系統（Shared Sky System）

56 帕尼村的天空採「共用底座 + 樓層覆寫」：核心 `js/systems/sky-system.js`
（三層同一份，未來抽到 `docs/shared/`）負責統一世界時鐘、太陽/月亮軌跡、
星穹銀河、FBM 雲層、地平線雲海、上一層鋼鐵底盤與特殊天象；
本層差異只寫在 `js/sky-preset.js`：冷風鉛灰背光、搖籃曲星空（月亮放大）、巨樹林間光束、峽谷霧 zone。

想改本層天空，改 preset 就好，不用碰 shader：
- `palette`：day/dusk/night 三時段的 top/mid/bot/fog/sun 色
- `fog` / `clouds` / `weather`：霧距、雲量與雲色、天氣類型
- `special`：aurora（0..1）、bloodMoon、denseFog（0..1）、meteors、starBright、moonScale
- `lockTime`：鎖定時刻（`"midnight"` 永夜、`"noon"`、或小時數）；`steelCeiling`：底盤可見度
- `zones`：區域覆寫（依玩家位置混合霧/雲）；`shafts`：林間光束

測試參數：`?time=18.5` 起始時刻、`?lockTime=midnight`、`?timescale=240` 調速、
`?sky=aurora,bloodMoon,fog` 強制天象。晝夜切換（N 鍵/按鈕）為世界時鐘快轉，
BGM 與 NPC 作息跟著同一時鐘走；跨層導航時刻由 sessionStorage 同步。

大氣散射（2026-12-28）：`js/world/atmosphere.js` 在共用天空之上疊一層
Rayleigh/Mie 散射殼（太陽方向/霧色/夜晚程度全讀既有系統，單一來源），
含地平線霧色融合與 fbm 雙層視差雲（自陰影+銀邊），只加 1 draw call。
參數在 `sky-preset.js` 的 `atmosphere`；`?atmo=0` 完全回舊天空，
行動裝置/SOFTWARE 自動降級（3 octaves、關遠雲層），`?atmo=low|high` 可強制。
未直接引 Three Geospatial（Beta + 後製鏈深度整合成本），以方法精華自寫實作。

## Gemini 第二包審查修正（2026-12-16，本機未推 GitHub）
村口/峽谷拱門柱腳對齊 groundH-0.5；室內過肩鏡頭（offsetX+0.42m/dist1.9m/fov62°，牆面/門框/立面淡出）；
肩甲鉚釘內收 .018m、後腦髮片 1.35x 外翹 .15rad、老年膚色 #EAD0BC、守門人法杖/鬍鬚接縫；
風車布帆縮短抬高避門洞（淨空 .33m）；室內名牌同室過濾；地圖標籤斥力避讓+hover 展開；
草叢排除建築 footprint+階梯外擴 1m；夜月光 Hemi(#3E5A8A,#1E1C28,.55)+平行 #6B8FCC .45、燈籠 #FFB95A 1.6、夜霧 #1D273B、井水 #1E4A63；
岩壁 UV 依牆寬高、木 rough .75/岩 .92、室內 #7A4E2D/#C48F5E/#FF9E3D；
井底水晶苔+古石刻（可互動，串搖籃曲/Geocrawler）；夜間石匠鋪熄爐、驛站圍茶、糧倉巡邏提燈。

## 2026-12-27 實玩修復（12 項）與共用資產署名

層主實玩回報修復：市集膠囊假人換正式外觀、全部建築室內擴大
（岩屋深 4.9→6.4m、驛站 9.6×6.4→10.6×8.2m，含閣樓）、家具互動
（床躺/椅凳坐/櫃開/物品查看拾取，含戶外長凳與瞭望台長凳）、
村口巨石移開留通道、松樹與草皮美化、GEOCRAWLER 關節套筒遮縫、
Boss 受擊判定擴大、望遠鏡 E 互動（鏡頭拉近環視、可退出）、
迷宮塔入口巨石/木門/守衛像基座歸位、迷宮塔入場視覺
（旗幟/火盆/地面紋章/霧氣）。效能：植被分區 InstancedMesh
frustum culling、距離隱藏、粒子與櫃門池化、每幀零配置熱點修正、
不新增 PointLight；手機 FPS 未實測（PENDING，未實測不宣稱）。
human_reviewed: true（層主 jimmy77733 已於 2026-12-30 逐字審校本 PR 內容）。

共用資產（引用不複製）：市集商人 NPC
`docs/shared/models/npcs/npc_potion_crystal_merchant.glb`、
`npc_intel_ranger.glb`、`npc_blacksmith_marla.glb` 與既有共用道具/
地標 GLB，授權 **CC BY-SA 4.0**，原作者署名與 AI 協作標註
（Tripo Studio AI 生成基礎網格 → 人工審校 → Blender 處理流程）
見 `docs/shared/models/README.md`；改作以相同方式分享。
GLB 載入失敗時市集人物退回程序化人物（非膠囊佔位）。

## 2026-12-30 交易/野外擴充（feat/trade-wild-56-20261230，基底 fix/playtest-47-55-56-20261229 @59a6251）

- 商城相關 NPC 全可交易：市集攤主/雲帆商隊領隊/石匠/驛站馬伕/年輕獵人/井邊村民/洗衣村民，
  走近按 E 出「閒聊/看看商品」選擇；閒聊累積親密度（折扣至 15%），親密度 ≥2 開店有機會殺價（同日同商人不重擲）。
- 交易面板（`js/ui/trade-ui.js` + `css/trade.css`）：買入/賣出素材/持有物品三頁，
  商品預覽（程序化 Canvas 圖示、屬性條、效果、賣回價、持有數）、數量選擇、成交金幣動畫；
  預覽非 WebGL，不新增 draw call。
- 價格表驅動（`js/systems/trade-data.js` PRICE_TABLE_56）：Act VI 旅館帶 1800–3600 Col 為錨，
  武器由 260–880 上修至 780/1560/2640，雜貨/素材收購同步上修；**待 Cardinal 定案**，定案後只改價格表。
- 防具系統 v1：body/head/feet 三欄位、8 件防具（布裹衣起始至鐵甲鱗鎧），
  減傷 %＋固定值（上限 45%）實際套用到受傷計算，可買/裝備/賣回（裝備中不可賣）。
- 素材賣出閉環：掉落與採集入持久化素材庫存，各商人收購類別不同；雜貨補效果
  （磨石攻擊 Buff、燈油夜間照明、毛毯休息回復，另加結晶/香料/陷阱組等）。
- 野外真的擴大：玩家邊界半徑 168→196m；南水車溪谷（溪流/梯田/大水車/採集點）、
  東北瞭望台、東南遺跡、西南獸穴三對角區，地形壓平＋地面彩繪＋路標＋地圖標記同步。
- 新怪沿用 rig 換皮：溪谷苔背獸、岩壁攀爬蜥、夜行蝙蝠、精英鐵甲蛇母（南溪谷深處）；
  要塞周邊巡邏野獸＋哨兵警告/推離（敵對化微調，哨兵不主動攻擊，劇情未定案）。
- 效能：新區合批＋InstancedMesh＋距離剔除，>88m 怪物 AI 休眠；手機 FPS 未實測（PENDING）。
- human_reviewed: true（層主 jimmy77733 已於 2026-12-31 逐字審校本擴充）。

## 2026-12-31 延伸四項（feat/ext-56-20261231，基底 feat/trade-wild-56-20261230 @8b5fbd1）

- **S07 雙語**：右上工具列 EN/中文切換（`?lang=en` 亦可，存檔記住）；延伸面板、
  交易面板物品名/店名、HUD 工具列與樓層標題雙語（`js/systems/ext-data.js` 字串表）。
  NPC 對話原文維持中文（文案量大，待 V5/N05 定案後再擴）。
- **每日事件/巡邏商隊/特價牌**：日期雜湊決定當日事件（採集/釣魚/烹飪/串門/巡邏，
  同日不重擲）與特價品（單一商人雜貨 -20%、限購 3 件、疊折最低原價 60%，
  市集邊 3D 木牌可直達商店）；巡邏商隊貨車沿村道巡邏停靠，領補給每日一次；
  每日獎勵合計上限 600 珂爾防刷。
- **生活技能**：採集（野外採集點給經驗）、釣魚（水車池/南溪谷拋竿收竿時機判定，
  魚入素材庫存可賣/可煮）、烹飪（廣場營火旁 4 道食譜，料理入背包使用）、
  使魔「霧霧」（羊圈旁領養、跟隨、餵食升羈絆、採集額外收穫機率至 30%）。
  等級 1–10，存檔持久化。
- **NPC 日程/親密度支線**：日程板顯示各 NPC 現在狀態與白天/夜間作息
  （作息本體沿用 village-life）；7 位商人各 2 段支線（親密度 2/6 解鎖，
  交素材/料理、一次性獎勵＋親密度 +2，面板交付需靠近該 NPC）。
- human_reviewed: true（層主 jimmy77733 已於 2026-12-31 逐字審校）。
