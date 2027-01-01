# 第 47 層 回憶之丘與繁花之城 — 3D Demo（模組版）

> 層主：jimmy77733（接手開放認領共創，先驅初稿 @roblox01011）｜SAO 100 Floors 開源共創｜AI 協作：Muse 協助生成，Jimmy 主導設計與試玩驗收
> 本目錄是單檔版（5,780 行一坨）的企業級模組化重構：程式碼逐字保留、只改模組邊界，行為等價。
> 架構總說明見同層或上層的 ARCHITECTURE.md（三層共用）。

## 這層是什麼

艾恩葛朗特第 47 層，繁花之城弗洛莉亞。傳送噴泉廣場、藤蔓拱門花街、婚禮教堂、六色花海，紅磚花徑通往回憶之丘——丘頂白石花床的靈魂之花，是全塔唯一能讓使魔復活的地方。護送使魔少女玲音上丘，是這一層的核心任務。

## 怎麼玩

- 點開始進入（會先經過共用 LINK START 登入過場）。
- WASD 移動、Shift 疾跑、Space 跳躍、J 劍技、E 互動、N 切換晝夜、C 風景模式、M 探索手冊、L 考據。
- 滑鼠（2026-12-29）：左鍵短按＝點擊移動（近身有敵人或攻擊中改為攻擊，不破壞戰鬥）；左鍵長按拖曳／右鍵拖曳＝旋轉視角；右鍵短按＝攻擊；Tab＝角色狀態面板；H＝收起/拿出花束（買花後手持 90 秒自動收起）。
- 建築（2026-12-29）：全建築 footprint 與層高擴大、室內分區佈置與寬走道；進入室內時所在建築的牆/屋頂自動透視（非所在建築不受影響），室內相機可拉遠俯瞰。
- 空中可連續衝刺，每段耗耐力、須等上一段結束。
- 跟著任務提示護送玲音到回憶之丘，夜裡花海有螢火蟲。
- 北方巨大花森林深處的花門是守層 Boss「繁花女王・維奧拉」（原創，原作未確認 47 層 Boss）：F 格擋／彈反、K 閃避、R Switch、G 投擲花苞炸彈；競技場裡的花泉、花鈴、藤蔓柱都能用。
- 手機：左下搖桿移動（已修復隱形卡片擋搖桿問題），右下按鈕操作，可同時移動轉視角。

網址參數小開關：`?nolinkstart` 跳過登入過場、`?novfx` 關閉點擊特效、`?lighting=legacy` 退回原渲染畫面。

介面風格（S54，2026-12-31 正式接入）：共用選單「設定」頁可切換「白色浮列／全息投影」兩款，選擇只記在本層（`aincrad-ui.skin.v1.047`），不影響其他樓層；`?skin=white`／`?skin=holo` 可直接指定。本層主色暫定白款花琥珀 `#e8930c`、全息款花粉 `#ff9ec4`。HUD（HP／任務／小地圖／技能列／選單鈕等）在 `css/s54-hud.css` 吃共用 `--us-*` 變數跟著換裝，開啟共用選單時 HUD 自動淡出避免與選單標題重疊。註：S54（PR #1130）已合併上游 main，新版含 holo 淺色玻璃深字、舊色碼對照與 `bridge.css`／`check.js`；本地 `docs/shared/ui-skin/` 仍是合併前版本，待同步新 main 後複驗（本層只用語意核心變數，不依賴舊 holo 專屬變數）。

## 目錄導覽

```
index.html        入口：只留畫面結構與載入（<300 行）
css/              樣式，依原順序分檔（base.css、hud.css、dialogue.css、touch.css、intro.css）
js/main.js        組裝器：建立 kernel、依序初始化全部模組
js/core/          context.js（共享核心）、shared-modules.js（共用模組接入）
js/config.js      佈局常數（若本層有）
js/world/         地形、建築、場景物件
js/characters/    人物建模、NPC、怪物、動畫
js/systems/       碰撞、戰鬥、輸入、音效、晝夜、主迴圈
js/ui/            HUD、對話介面、選單
js/utils/         純函數工具
```

模組共 38 個、約 6882 行。每個模組檔頭都寫了職責、依賴與匯出，打開就知道它跟誰有關。

### js/utils/ — 工具

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `math.js` | 數學工具：clamp/lerp/噪聲等純函數工具 | 66 |

### js/ — 入口與設定

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `config.js` | 世界佈局常數：地標座標與佈局常數（公尺，北 = -Z） | 81 |

### js/core/ — 核心（渲染/畫質）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `renderer.js` | 渲染器與場景：WebGLRenderer、scene、camera、軟體渲染降級 | 87 |

### js/world/ — 世界（地形/建築/場景）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `textures.js` | 程序化紋理：Canvas 繪製的 PBR 紋理 | 332 |
| `materials.js` | 材質庫：全場共用材質定義 | 48 |
| `geometry.js` | 幾何批次：幾何合併批次（壓 Draw Calls） | 151 |
| `sky.js` | 天空與遠景：天空、雲、遠景山巒 | 78 |
| `flower-fields.js` | 花田色塊定義：地形染色與花朵散佈共用的色塊表 | 46 |
| `terrain.js` | 地形與道路：地形網格、道路與廣場 | 117 |
| `buildings.js` | 建築與街道家具：建築零件、攤位、燈柱等 | 365 |
| `landmarks.js` | 地標建築：噴泉、轉移門、教堂、旅館、回憶之丘花床 | 557 |
| `vegetation.js` | 樹木：櫻花、綠樹、丘頂大樹、巨大花森林 | 143 |
| `flower-sea.js` | 花海：多花種 InstancedMesh 與風吹波浪 | 254 |
| `ambient-animation.js` | 環境動畫：噴泉、旗幟、花海波浪等環境動態 | 183 |
| `assemble.js` | 世界建置：分步建置流程與載入進度 | 46 |

### js/systems/ — 系統（碰撞/戰鬥/輸入/音效…）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `collision.js` | 碰撞系統：全場碰撞與滑移解算 | 63 |
| `particles.js` | 粒子系統：花瓣、花粉、螢火蟲、蝴蝶、蜜蜂、鳥 | 101 |
| `audio.js` | 程序化音效：合成音效與環境聲（適應式 BGM） | 315 |
| `boss.js` | 守層 Boss 戰：巨花競技場、招式狀態機（含 P3 花瓣旋風）、可控物件、劇情與結算 | 2019 |
| `boss-cinematic.js` | Boss 演出：進場運鏡/介紹卡（可跳過、重打縮短）、擊殺慢動作、階段橫幅 | 207 |
| `effects.js` | 特效池：碎裂多邊形、火花、花粉彈 | 142 |
| `interaction.js` | 互動系統：互動點、護送任務、靈魂之花事件 | 173 |
| `input.js` | 輸入與相機：鍵盤、滑鼠、手機搖桿（修復版）與相機 | 261 |
| `daynight.js` | 晝夜：天色與夜間螢火蟲氛圍 | 80 |
| `movement.js` | 玩家更新：移動、跳躍、空中衝刺、戰鬥 | 168 |
| `loop.js` | 主迴圈：每幀更新與驗收掛鉤 window.__state 等 | 167 |

### js/characters/ — 人物（建模/NPC/怪物/動畫）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `figure-core.js` | 人物核心：7.5 頭身人物骨架與髮束/布條工具 | 168 |
| `face.js` | 頭模與臉部：雕塑頭模與貼合曲面的臉部繪製（含眨眼幀） | 313 |
| `hair.js` | 髮型：髮蓋、冠部髮束、瀏海、動態長髮/雙馬尾 | 333 |
| `garments.js` | 服裝紋理：布料、領口、馬甲、外套、裙褶、蕾絲 | 408 |
| `figure-builder.js` | 人物組裝與姿勢：身體零件、組裝、程序化姿勢與次級擺動 | 624 |
| `familiar.js` | 使魔羽龍：使魔建模與動畫 | 86 |
| `npcs.js` | NPC 群像：12 位原創 NPC 的建立 | 163 |
| `monsters.js` | 植物系怪物：捕蠅草、海葵、非洲菊等怪物建模 | 185 |
| `player.js` | 玩家本體：玩家狀態與本體 | 101 |
| `npc-ai.js` | NPC 智能：NPC 作息、移動與對話智能 | 215 |
| `monster-ai.js` | 怪物智能：植物怪物感知狀態機 | 157 |
| `boss-flora.js` | 繁花女王建模：花瓣裙、蝴蝶翼、藤蔓臂、花蕊核心與姿勢 | 325 |

### js/ui/ — 介面

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `hud.js` | HUD 與對話介面：名牌、泡泡、傷害數字、對話 | 122 |
| `menu.js` | 選擇選單：SAO 風選擇選單 | 57 |
| `minimap.js` | 小地圖與標記：小地圖、區域與目標標記 | 146 |

## 想改某個功能，去哪個檔

| 想改什麼 | 去哪裡 |
|---|---|
| 花海顏色與密度 | js/world/flower-fields.js（色塊表）、flower-sea.js（散佈） |
| 地標建築（教堂、噴泉、旅館） | js/world/landmarks.js |
| 人物長相 | js/characters/face.js、hair.js、garments.js |
| NPC 與護送任務 | js/characters/npcs.js、js/systems/interaction.js |
| 植物怪物 | js/characters/monsters.js、monster-ai.js |
| 守層 Boss（原創） | js/systems/boss.js（戰鬥/競技場/劇情）、js/characters/boss-flora.js（建模）、css/boss.css、js/config.js 的 BOSS 數值 |
| 手機搖桿與觸控 | js/systems/input.js + css/touch.css |
| 碰撞 | js/systems/collision.js |
| 小地圖 | js/ui/minimap.js |

改完重新整理頁面即可（模組版不需要打包）。改之前先看該檔檔頭的「依賴/匯出」，知道會影響誰。

## 共用模組沿用清單（相對路徑 import，不複製檔案）

| 共用模組 | 路徑（以部署位置 docs/demos/floor-047/ 為準） | 用途 |
|---|---|---|
| LINK START 登入 | `../../../../shared/link-start-login.js` | 共用登入過場，玩家 ID 跨層保留 |
| SAO VFX | `../../../../sao-vfx.js` | 點擊碎裂特效與菱形游標 |
| aincrad-lighting | `../../../floor-001/aincrad-lighting.js` | 電影級光影管線（Contact AO + 線性 Bloom），失敗自動降級 |

接入程式在 `js/core/shared-modules.js`，全部動態 import + 失敗降級：共用模組不在時場景照常運作。

## 已知限制

- Draw Calls 仍遠高於 120 目標（花海已合批，靜態批次與陰影待優化），低階手機可能卡頓。
- 守層 Boss 戰已實作（原創「繁花女王・維奧拉」）：三段血條、綻放狂暴、六種招式（前搖 ≥0.75s＋地面預警）、花蕊弱點、閃避 i-frame／格擋／彈反／Switch、四種可控物件、LA 結算與紀錄。真機幀率與手感未確認。
- 共用光影管線真實 GPU 預設啟用，?lighting=legacy 可退回；實機幀率待真機驗證。
- Three.js 由 CDN importmap 載入（與 floor-001 相同作法），離線開啟需要網路。

## 音訊（2026-12-15 新增）
原創程序化 BGM（WebAudio 合成、無外部音檔）：探索 pad＋旋律、夜間稀疏、戰鬥加鼓與緊張層。NPC 對話語音用瀏覽器 speechSynthesis（zh-TW 優先，無語音降級咕噥音），右下角面板可調音量與語音開關（localStorage 記憶）。主角攻擊/受傷/跳躍短喝聲節流播放。

## 守層 Boss（2026-12-15 新增，原創）
原作未確認 47 層守層 Boss，本 Demo 原創「繁花女王・維奧拉」與巨花競技場（花瓣看台、巨花柱陣、瀑布花簾、彩虹霧、飄浮花粉），不冒充原作；戰前後劇情引用回憶之丘、靈魂之花三日限／原飼主規則、桐人陪西莉卡取花、泰坦之手羅莎莉雅埋伏等原作背景，毒霧危機與玲音支援為原創事件，「戀人聖地」為玩家文化原創擴寫（考據面板有分層標示）。
玩法：花門互動進入（或轉移門傳送到花門外），藤蔓封門後開戰，可撤退、死亡回城。招式：藤蔓橫掃、花粉毒霧（地面毒圈）、藤蔓束縛（需閃避／掙脫）、召喚捕蠅草（有上限）、花瓣彈幕、綻放衝擊環（跳躍閃避）；收招與硬直時花蕊核心暴露、傷害加倍。玩家：K 閃避 i-frame、F 格擋／彈反、R Switch（玲音花粉閃光＋回復）、G 投擲花苞炸彈；場內可採集花苞、開花泉洗毒／回復、搖花鈴暈眩、擊碎藤蔓柱砸 Boss。勝利碎裂花瓣＋CONGRATULATIONS＋LA「繁花女王之冠」結算，紀錄存 localStorage（討伐數／最佳時間）。
驗證：`../tests-boss-047.mjs` 邏輯測試、截圖在 `../boss-shots/floor047/`（2026-12-15 環境負載致 renderer 崩潰、截圖未完成，狀態與重跑指令見該目錄 STATUS.md；全場景 `node ../shots-boss-047.mjs`、建模 harness `node ../shots-boss-047-harness.mjs`）。真機（手機幀率／觸控手感）未確認。

## 世界大擴充（2026-12-15 新增）

全部建築可開門進入（E 互動開門；NPC 靠近自動開，門有開關動畫與動態碰撞）：牆改分段空心、門洞真通行、家具/燈光/特色物件、牆與家具碰撞分段。多層建築（2–3 樓店屋/住家/旅館）左牆有實體雙跑樓梯可走上樓：樓板留樓梯開口＋欄杆、上層臥房/客房佈置，支撐高度與踏階共用 `expansion-logic` 的 stairGeom/floorY/supportLocalY，碰撞帶高度範圍（上層家具不擋一樓）。特色玩法：花店（買花＋插花小遊戲選主花/配花/包裝評分 S–C、小費與祝福）、旅店（休息回血＋存檔點 localStorage、可讀檔回旅館門口）、教堂（祭壇許願＋拉鐘繩敲鐘）、溫室（澆水催花綻放演出）、茶屋（品茶聽故事）。

NPC 作息：依晝夜（N 切換）開門進出建築、室內活動（芙蘿拉顧花店、瑪莉安顧旅店、賽拉斯在教堂、奧托黃昏進溫室、里拉晚間在茶屋演出…）、夜間回家；玩家跟進室內可對話，門口不卡不穿牆。

許願池：池畔平台餵魚（魚群聚集）、撈漂浮花瓣收集、投幣許願（10 Col 提示保留，噴泉許願亦保留）。

探索：5 隱藏寶箱、4 觀景點、8 花種圖鑑收集、可控制物件（風車/水車/全城路燈/篝火/機關花門拉桿）；按 M 或右上星形按鈕開探索手冊（進度條＋圖鑑＋標記說明），小地圖同步顯示寶箱/花種/觀景點/特色建築標記。進度存 localStorage（`sao47-expansion-v1`）。

華麗度與效能：前景花拱框景、花街旗串、特色建築光柱、池面反射光帶、第二層花瓣粒子；家具走 put 合批、門/寶箱蓋/花種光暈/魚/花瓣/花門全 InstancedMesh、池塘與風車水車距離剔除，新增 Draw Calls 控制在十餘個。

新模組：`js/utils/expansion-logic.js`（純邏輯：插花評分/進度/作息表/存檔）、`js/world/interiors.js`（室內佈置）、`js/world/expansion-props.js`（探索物件/池塘/華麗裝飾）、`js/systems/expansion.js`（門/存檔/玩法結算/每幀更新）、`js/systems/npc-schedule.js`（NPC 作息）、`js/ui/exploration-ui.js`（探索手冊）。驗證：`../tests-047-expansion.mjs` 邏輯測試、截圖在 `../gemini-review-pack2/shots/floor047-*.jpg`。真機幀率/手感未確認。


## 共用天空系統（Shared Sky System）

47 繁花之城的天空採「共用底座 + 樓層覆寫」：核心 `js/systems/sky-system.js`
（三層同一份，未來抽到 `docs/shared/`）負責統一世界時鐘、太陽/月亮軌跡、
星穹銀河、FBM 雲層、地平線雲海、上一層鋼鐵底盤與特殊天象；
本層差異只寫在 `js/sky-preset.js`：晴朗澄澈藍天、粉色晚霞、花瓣雲、繁星螢火夜（starBright 1.35、流星較密）。

想改本層天空，改 preset 就好，不用碰 shader：
- `palette`：day/dusk/night 三時段的 top/mid/bot/fog/sun 色
- `fog` / `clouds` / `weather`：霧距、雲量與雲色、天氣類型
- `special`：aurora（0..1）、bloodMoon、denseFog（0..1）、meteors、starBright、moonScale
- `lockTime`：鎖定時刻（`"midnight"` 永夜、`"noon"`、或小時數）；`steelCeiling`：底盤可見度
- `zones`：區域覆寫（依玩家位置混合霧/雲）；`shafts`：林間光束

測試參數：`?time=18.5` 起始時刻、`?lockTime=midnight`、`?timescale=240` 調速、
`?sky=aurora,bloodMoon,fog` 強制天象。晝夜切換（N 鍵/按鈕）為世界時鐘快轉，
BGM 與 NPC 作息跟著同一時鐘走；跨層導航時刻由 sessionStorage 同步。

## Gemini 第二包審查修復（2026-12-16）
教堂小吊燈（環+小燭、無巨球）＋高窗暖金光束錐（opacity .12 #FFE8B3）＋白牆 roughness .85、教堂配色 #F2EDE4/#A8324A/#D4AF5A/#BCE6FF；花坊等小室內相機距離 2.4–2.8m、俯仰下限 .12、橫樑/吊燈距相機 <1.2m 半透明淡出；旅館休息對話距離 >4.5m 或 4 秒自動淡出關閉；樓梯斜樑 stringer＋整高踢板＋每 3 階欄杆柱，室內地板 +0.04m＋門檻條；對話/探索手冊開啟時隱藏 BGM 音量/語音列；存檔鍵版本前綴 `sao_f47_v2_save`（舊鍵遷移、try/catch，audio/boss 同前綴）；花拱/花門/教堂聖壇拱/爬牆藤蔓改主藤 TubeGeometry 半徑 .06＋InstancedMesh 扁葉片 0.18×0.04×0.12；旅館腰板 y0–0.95m #5A3D2B rough .78、地毯 #7E5E82 rough .92、牆 #EFE7D8、室內點光 #FFD6A1 強度基準 1.4 decay 1.6；池塘香蒲縮小外移不擋水面；探索里程碑 25% 花瓣拖尾／50% 花冠頭飾／100% 教堂敲鐘全城花瓣雨（UI 提示＋手冊顯示）；溫室澆水得稀有花材、串花冠工坊插花評分上限 100→110；說明頁補「建築室內與生活小遊戲為同人原創擴充」；名牌室內過濾只顯示同室內（NPC/怪物）。截圖/真機未確認（統籌另做）。

## 精緻化（2026-12-27，Jimmy 核准全面優化）

- 花海：圖集升 2048×1536（6 花種 × 明/暗兩階色票、每格 512px 向量重繪）、
  花瓣地面層（合併 1 mesh、跟隨色帶）、陣風波（距離相位 + 偽噪聲波前掃過）、
  實例色向色帶輕染；飄瓣池（art-polish InstancedMesh）與陣風同步加速。
- Draw calls 合批：靜態批次城鎮核心區每材質合併為 1 mesh（區外 110m 象限）、
  招牌全部拼圖集合併為 1 mesh、藤蔓葉片全域池合成單一 InstancedMesh、
  薄片/發光類批次不投陰影、一般 NPC 同骨骼節點同材質零件合併。
- 一般 NPC：anime-pilot 方法（shader 眼睛高光 + 三階 toon 著色 + 有色陰影）
  套用於一般 NPC（`js/characters/npc-toon.js`）；不碰 Boss 臉/眼睛與玩家，
  不改共用 bodyMat/hairMat 本體。遠距（>18m）切低模代理（1 mesh、約 600 面，
  顏色取 look 參數表），近距切回完整模型；完整模型本身 17k–34k 面/人，
  群眾 3–6k 面目標靠 LOD 達成、近距主角級面數未降（未驗證真機）。方法參考 andrewtdiz/anime-pilot（MIT，
  只取方法、不用其角色造型/參考圖/徽章）。
- 遠景 env 引用（相對路徑、不複製檔案、延遲載入、失敗略過、`?noenv` 關閉）：
  `../floor-001/models/env/env_tudor_shop_red.glb`、
  `env_tudor_tavern_blue.glb` 作不可進入的遠景半木構街景（6 棟），
  `env_fountain.glb` 粉白 preset 小噴泉置南門花園（不取代廣場主噴泉）。
  載入器沿用 `../floor-001/env-model-loader.js`（`loadEnvGlb`）。

### 共用資產署名（CC BY-SA 4.0）

- env 套組（env_tudor_shop_red / env_tudor_tavern_blue / env_fountain）：
  第 1 層中世紀主城建築套組，`docs/demos/floor-001/models/env/`，
  assets README 明文第 1～75 層可直接複用，授權 CC BY-SA 4.0
  （保留署名 + AI 協作標註 + 相同方式分享；AI 生成基礎網格經人工審校流程，
  詳見 floor-001 資產說明）。本層僅以相對路徑引用、未複製 .glb 進本目錄，
  粉白噴泉為材質色調改作，同依 CC BY-SA 4.0 分享。
- 程式模組（env-model-loader / rig-loader）：MIT，保留原授權標頭。
- anime-pilot 方法：MIT（andrewtdiz/anime-pilot），僅方法移植。

已知限制：env GLB 為引用下載（約 +5.5 MB 下載量，不計入本層目錄 15 MiB 預算），
真機幀率/手感未確認（手機 FPS 仍 PENDING，未實測不宣稱）；
human_reviewed: true（層主 jimmy77733 已於 2026-12-30 逐字審校本 PR 內容）。

## 交易與野外擴充（2026-12-30，fork 分支 feat/trade-wild-47-20261230）

- 基底：fix/playtest-47-55-56-20261229 head 59a6251。未開上游 PR。
- 每間商城相關 NPC 本人可交易（花冠工坊/蜜與香草/種子行/花茶館/染坊/使魔小舖/香水鋪/庭園旅館商店），
  六個花攤＋花材倉庫為場景交易點；對話選單「閒聊／看看商品／送花」。
- 價格表驅動集中於 `js/config/trade-config.js`：以旅館一晚為單位（47 Act V 帶 900–2,200，
  取中位 1,400 Col/晚；回復藥水≈1 晚，武器 15–25 晚為參考、既有武器櫃價格未動），待 Cardinal 定案。
- 閒聊/送花提高親密度（熟客常駐折扣；交易不加，2026-12-31 Jimmy 定）；交易介面可殺價，成功率與折扣隨親密度上升，有冷卻。
- 素材庫存＋賣出閉環：怪掉落與野外採集真入庫，各店收購表不同，倉庫全收。
- 防具系統：頭/身/手/腳/飾品五欄位、裝備/卸下 UI、總防禦換算減傷（每點≈1.1%，上限 45%），
  經 damagePlayer 統一扣減。
- 野外真的擴大：半徑 190m 花牆硬邊界；南晨露草原、東/西花田新區（合批植被/岩石/花樹、採集點），
  新怪花田蜂群/藤蔓潛伏者/晨露鹿（中立）/精英巨型捕蠅草王（既有 rig 換皮）。
- 交易預覽全程序化 Canvas 繪製、只在開啟/變更時重繪；新增場景內容 instanced/批次合併。
- 驗證：node --check 全改動檔、trade-config 純邏輯自測、headless 截圖（交易 UI＋野外）。
  真機幀率/手感未確認（手機 FPS 仍 PENDING）。
- human_reviewed: true（層主 jimmy77733 已於 2026-12-31 逐字審校本分支新增內容）。

## 延伸 5/8/9/12（2026-12-31，fork 分支 feat/ext-47-20261231）

- 5 S07 雙語：延伸面板 EN/中文即時切換（UI/物品/素材/NPC/店名）；NPC 長文維持中文分期。
- 8 每日：6 種每日事件輪替、廣場特價牌 -20%（每日限購 3）、主街巡邏商隊補給；
  每日獎勵合計上限 900 Col。換日基準 Asia/Taipei 00:00；已完成未領跨日保留，
  領取算當日完成、隔天才刷新（Jimmy 定）。
- 9 生活技能：採集/釣魚（噴泉池）/烹飪 6 食譜（料理實際回復/Buff）/使魔「花丸」
  （領養跟隨、餵食每日一次、採集額外收穫機率）。
- 12 NPC：日程板（白天/夜間去處）、8 位店主×2 段親密度支線（門檻＋交付素材，需靠近 NPC）。
- 親密度每日上限：閒聊每 NPC 每日最多 +3（額滿對話告知明天再來）、送花每日最多 +5、
  交易不增加（Jimmy 定）。
- 驗證：node --check、延伸邏輯測試、headless 截圖（今日/生活/支線/EN）。
  手機 FPS 仍 PENDING；human_reviewed: true（層主 jimmy77733 已於 2026-12-31 逐字審校）。
