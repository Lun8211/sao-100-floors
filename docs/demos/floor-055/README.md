# 第 55 層 鋼鐵要塞格朗札姆 — 3D Demo（模組版）

> 層主：jimmy77733（接手開放認領共創，先驅初稿 @roblox01011）｜SAO 100 Floors 開源共創｜AI 協作：Muse 協助生成，Jimmy 主導設計與試玩驗收
> 本目錄是單檔版（4,788 行一坨）的企業級模組化重構：程式碼逐字保留、只改模組邊界，行為等價。
> 架構總說明見同層或上層的 ARCHITECTURE.md（三層共用）。

## 這層是什麼

艾恩葛朗特第 55 層，血盟騎士團總部所在的鋼鐵要塞。一層三種氣候：草原上的主城、西側雪原與白龍 X'rphan 的水晶巢穴、東側乾燥峽谷與迷宮塔。轉移門與商隊路線把這一層和第 56 層帕尼村連起來，神聖龍聯合在檢查站與血盟較勁。

## 怎麼玩

- 點開始進入（會先經過共用 LINK START 登入過場）。
- WASD 或左鍵點擊移動、長按左鍵／右鍵拖曳轉向、Shift 疾跑、Space 跳躍、J 或點敵人劍技、E 互動、Tab 狀態、Esc 關閉所有介面。
- 全建築內部擴建（2026-12-29）：總部接待／檔案室／醫務室、鐵匠鋪辦公室／煤倉、倉庫辦公室、兵營軍械間、浴場更衣區、公寓臥室隔間與各商店二樓臥室／書房；室內牆／屋頂自動淡出透視，家具皆可互動，取消後回到安全站位。
- 空中可連續衝刺，每段耗耐力、須等上一段結束。
- 白天去雪原巢穴採水晶錠，夜裡白龍會醒來——採集或戰鬥自己選。
- **守層 Boss**：東峽谷迷宮塔門向東門守衛妮雅辦理出征登記（克拉帝爾事件後總部新規），再進熔爐競技場挑戰「裂谷鑄鐵君主・巴爾幹」——原著未描寫的原創 Boss，概念先驅 @roblox01011 初稿（Issue #42），7 條血分段、三階段、過熱狂暴→熱浪排氣（站鐵砧安全圈）→核心暴露傷害加倍；第三階段新增全場熔雨（落點圈預警、鐵砧藍圈安全）。進場有運鏡介紹（任意鍵/點擊可跳過，重打縮短），破條掉甲片、裂紋熔光累積，擊殺慢動作結算、死亡專屬結算畫面。
- Boss 戰操作：**C 閃避**（無敵幀）、**V 按住格擋**（剛按下瞬間=彈反，君主失衡）、看地面紅色預警（前搖 ≥0.7 秒）、Switch 提示出現時全力輸出。場內機關都能用：拉**風箱**冷卻爐心（狂暴時逼提前排氣、暴露時延長弱點）、劍斬牆邊絞盤放**吊鉤重物**砸君主、開**熔爐閥門**噴火柱（自己別站進去）、擊碎**鑄錠堆**補給、擊碎**熔渣柱**壓低爐心熱量、北側**鍛爐餘燼**汲取後劍技傷害 +25%（機關就緒綠光/冷卻灰化提示）。勝利有 CONGRATULATIONS＋LA「鑄鐵君主之錘」＋討伐紀錄（localStorage），回塔門銷名後總部公告、商隊夜路恢復。
- 手機：左下搖桿移動，右下按鈕操作，拖曳畫面轉視角。
- **Cardinal 定價＋交易（2026-12-31）**：1 晚旅店 2,200 珂爾為錨；起始 0、雪原戰錘 33,000、裂谷巨劍 44,000、鑄鐵君主之錘只 Boss 掉落商店不賣；一次性收入（Boss 首通 26,400／五寶箱 22,000／白龍首次 8,800／冰晶全收集 2,200）；可重複收入每日總額上限 8,800（滿額只掉素材）；舊存檔只遷移一次 `min(max(舊-128,400,0),110,000)`、新玩家不扣、已購武器保留；軍需送/撿的特級結晶綁定本層不可賣不可帶出。四任務 42,000 核對 3D 頁尚未發放，本次不新增發放避免重複計算。商城相關 NPC 都可交易（買/賣素材/賣回、閒聊親密度、殺價、防具三欄位減傷上限 45%）。賣回按標價四成、不占每日上限；遷移前舊價購入的雪原戰錘/裂谷巨劍於遷移時標記，只按舊價四成賣回（1,800/3,840），賣掉再以新價買入才按新價四成（13,200/17,600）。素材收購計入每日上限且整件付款：今日額度不足一件拒收不扣素材，「全賣」只收額度內件數並顯示實收。
- **野外擴充（2026-12-31）**：南門外松林灰狼群＋伐木營、經東西門繞城北上無名村（實體村莊/藥草田/井）；新怪松林灰狼、雪原冰元素（遠程冰彈）、峽谷禿鷹、精英凍骨將軍；採集點素材入庫賣給商人閉環。手機 FPS 維持 PENDING，未宣稱達標。

網址參數小開關：`?nolinkstart` 跳過登入過場、`?novfx` 關閉點擊特效、`?lighting=legacy` 退回原渲染畫面。

## 目錄導覽

```
index.html        入口：只留畫面結構與載入（<300 行）
css/              樣式，依原順序分檔（base.css、dialogue.css、panels.css、touch.css、boss.css）
js/main.js        組裝器：建立 kernel、依序初始化全部模組
js/core/          context.js（共享核心）、shared-modules.js（共用模組接入）
js/config.js      集中數值：Boss 平衡數值與純函數判定（可 Node 測試）
js/world/         地形、建築、場景物件
js/characters/    人物建模、NPC、怪物、動畫
js/systems/       碰撞、戰鬥、輸入、音效、晝夜、主迴圈
js/ui/            HUD、對話介面、選單
js/utils/         純函數工具
```

模組共 32 個、約 5747 行。每個模組檔頭都寫了職責、依賴與匯出，打開就知道它跟誰有關。

### js/utils/ — 工具

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `math.js` | 數學工具：clamp/lerp/角度/隨機種子等純函數工具 | 53 |

### js/core/ — 核心（渲染/畫質）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `renderer.js` | 渲染器與場景：WebGLRenderer、scene、camera、自適應畫質 | 85 |

### js/world/ — 世界（地形/建築/場景）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `sky.js` | 天空：晴雪藍天天穹與低垂太陽（本地 fallback） | 54 |
| `art-polish.js` | 美術補強：積雪拱門、火盆列、紅旗、雪冠松、冰柱（Gemini 回饋） | ~200 |
| `textures.js` | 程序化紋理：Canvas 繪製的 PBR 紋理 | 342 |
| `geometry.js` | 幾何收集器：靜態幾何依材質合併、屋頂稜柱 | 105 |
| `terrain.js` | 三氣候地形：草原主城、道路、排水溝與合併工具 | 91 |
| `building-parts.js` | 建築零件庫：尖頂、燈籠籠、岩石碰撞等共用零件 | 142 |
| `walls-gates.js` | 城牆與城門：環城牆、東西門、塔樓、牆上走道 | 210 |
| `fortress.js` | 血盟騎士團總部：鋼鐵高塔、玫瑰窗、銀槍、雕像騎士 | 154 |
| `teleport-gate.js` | 轉移門：傳送廣場與跨層傳送演出 | 70 |
| `town.js` | 城鎮生活區：民房、鍛冶巷、訓練場、倉庫、商隊驛站、廣場 | 390 |
| `snowfield.js` | 西側雪原：雪丘、水晶柱、白龍巢穴、西山 | 89 |
| `canyon.js` | 東側峽谷：乾燥峽谷、迷宮塔、枯樹、遠景 | 116 |

### js/systems/ — 系統（碰撞/戰鬥/輸入/音效…）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `collision.js` | 碰撞系統：碰撞體與滑移解算 | 65 |
| `particles.js` | 粒子系統：風雪、峽谷塵、碎裂碎片池 | 100 |
| `audio.js` | 程序化音效：風、鋼鐵、鐘聲合成音效 | 93 |
| `dialogue.js` | 對話系統：SAO 風對話窗與打字機 | 168 |
| `interaction.js` | 互動系統：水晶錠採集與互動點 | 102 |
| `input.js` | 輸入：鍵盤、滑鼠、手機觸控、二段跳與空中衝刺 | 161 |
| `nav-guide.js` | 導航引導：點擊移動淡引導線、A* 繞行/卡住改道或停止提示、點任務追蹤顯示標記+路線+方向距離、邊緣/標記距離尺標（m/cm）；`createNavGuide({THREE,scene})` 可抽共用 | 702 |
| `daynight.js` | 晝夜：天色與夜間氛圍 | 82 |
| `loop.js` | 主迴圈：每幀更新、戰鬥、相機、hitstop、驗收掛鉤 window.__game | 390 |
| `boss.js` | 守層 Boss 戰：熔爐競技場、三階段狀態機、預警、閃避/格擋/彈反、機關、結算 | 1700+ |
| `boss-polish.js` | Boss 演出打磨：進場/擊殺運鏡、死亡結算、裝甲破損、階段氣場、看台觀眾、熔雨池 | 560+ |

### js/characters/ — 人物（建模/NPC/怪物/動畫）

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `figure-core.js` | 人物核心：7.5 頭身雕塑人物與材質圖集 | 298 |
| `face.js` | 頭模與臉部：雕塑頭顱、手繪臉部紋理 | 303 |
| `hair.js` | 髮型：髮蓋、分層髮束、動態長髮/馬尾 | 229 |
| `garments.js` | 服裝與身體：胸甲、制服、腰帶裝備、關節四肢、靴子 | 411 |
| `weapons.js` | 武器：劍、盾等武器建模 | 219 |
| `npcs.js` | NPC 群像與智能：作息、感知、對話、避讓 | 318 |
| `monsters.js` | 怪物：霜狼、白狼、鑄鐵蠍等怪物建模與智能 | 335 |
| `white-wyrm.js` | 白龍 X'rphan：夜行白龍建模、翅膀、霜息 | 267 |
| `boss-ironlord.js` | 裂谷鑄鐵君主建模：7m 鑄鐵巨人、熔爐核心、鐵錘、煙囪肩、召喚鑄鐵蠍 | 324 |
| `player.js` | 玩家本體：玩家狀態、劍光軌跡、傷害數字 | 94 |

### js/ui/ — 介面

| 檔案 | 做什麼 | 行數 |
|---|---|---|
| `labels.js` | 名牌與泡泡：浮動名牌與對話泡泡 | 56 |
| `hud.js` | HUD 與任務：血條、提示、任務介面 | 155 |

## 想改某個功能，去哪個檔

| 想改什麼 | 去哪裡 |
|---|---|
| 城牆城門、血盟總部、城鎮建築 | js/world/walls-gates.js、fortress.js、town.js |
| 雪原/峽谷地景 | js/world/snowfield.js、canyon.js |
| 人物長相 | js/characters/face.js、hair.js、garments.js |
| NPC 與對話 | js/characters/npcs.js、js/systems/dialogue.js |
| 白龍行為 | js/characters/white-wyrm.js |
| 守層 Boss 數值/招式/機關 | js/config.js（數值）、js/systems/boss.js（狀態機/競技場）、js/characters/boss-ironlord.js（建模） |
| 轉移門與跨層連接 | js/world/teleport-gate.js |
| 碰撞 | js/systems/collision.js |
| 任務與 HUD | js/ui/hud.js、js/systems/interaction.js |

改完重新整理頁面即可（模組版不需要打包）。改之前先看該檔檔頭的「依賴/匯出」，知道會影響誰。

## 共用模組沿用清單（相對路徑 import，不複製檔案）

| 共用模組 | 路徑（以部署位置 docs/demos/floor-055/ 為準） | 用途 |
|---|---|---|
| LINK START 登入 | `../../../../shared/link-start-login.js` | 共用登入過場，玩家 ID 跨層保留 |
| SAO VFX | `../../../../sao-vfx.js` | 點擊碎裂特效與菱形游標 |
| aincrad-lighting | `../../../floor-001/aincrad-lighting.js` | 電影級光影管線（Contact AO + 線性 Bloom），失敗自動降級 |

接入程式在 `js/core/shared-modules.js`，全部動態 import + 失敗降級：共用模組不在時場景照常運作。

## 已知限制

- 白龍戰尚未達多階段 Boss 標準（前搖、Switch、彈反等待補）；守層 Boss 裂谷鑄鐵君主已達該標準（見上）。
- Boss 競技場在迷宮塔附屬鍛造平台（塔門互動傳送），非塔內實體房間；真機幀率/手感未確認。
- 市中心 Draw Calls 約 122、訓練場寬景仍高，效能優化進行中。
- 共用光影管線真實 GPU 預設啟用，?lighting=legacy 可退回；實機幀率待真機驗證。
- Three.js 由 CDN importmap 載入（與 floor-001 相同作法），離線開啟需要網路。

## 音訊（2026-12-15 新增）
原創程序化 BGM（WebAudio 合成、無外部音檔）：探索 pad＋旋律、夜間稀疏、戰鬥加鼓與緊張層。NPC 對話語音用瀏覽器 speechSynthesis（zh-TW 優先，無語音降級咕噥音），右下角面板可調音量與語音開關（localStorage 記憶）。主角攻擊/受傷/跳躍短喝聲節流播放。

## 世界大擴充（2026-12-15）

建築全可開門進入（南街五棟、公寓、浴場、兵營、軍需倉庫、鍛造鋪、西南瞭望塔），
室內有家具、燈光與碰撞，門靠近自動開（玩家與 NPC 都會用）。

逐棟可探索補完（2026-12-15 Jimmy 追加）：民房八棟與軍需倉庫新增二樓閣樓/夾層
＋實體樓梯（欄杆防跌落）；血盟總部大廳（雙扇大門、雙側樓梯上迴廊）、西翼會議廳、
東翼騎士宿舍（閣樓＋樓梯）全可進入；城牆塔樓十一座（四角塔、北牆塔、南牆雙塔、
東西門四塔）空心化，門朝城內、螺旋樓梯上巡邏廊看箭窗。鍛造鋪為開放式一層工棚。
逐棟驗證探針 `node tests-buildings.mjs`：mock kernel 載入真實世界模組，
以真碰撞/地板函數模擬進門→上樓→走出與關門阻擋，26 棟全覆蓋（Boss 迷宮塔除外）。

特色玩法：
- **鍛造鋪**：鐵砧前打鐵節奏小遊戲（時機條敲 5 錘計分），得限時攻擊強化 Buff。
- **軍需庫**：櫃台領今日補給（每日一次、不可重複領，與任務結晶箱共用登記）、整理裝備、修理武器。
- **訓練場**：入口開 30 秒木樁連擊挑戰，計分計時、獎勵珂爾與熱身 Buff。
- **鐵砧食堂**：點餐得限時 Buff（攻擊/移動/耐力），與鍛造強化可疊加。
- **瞭望塔**：西南角三層樓梯登高，塔頂望遠把探索點標記到地圖（M）。
- **NPC 作息**：布洛克、艾瑪、奧黛特、米洛、葛倫、里歐、菲亞、妮雅、悠里、嘉蓮
  依時段進建築活動（黃昏去食堂/瞭望塔、夜間回兵營），跟進室內可對話。
  時鐘由晝夜系統驅動：白天推進到黃昏停留，按 N 切夜後 NPC 回營房。
- **釣魚池**（西北）：拋竿等待、浮標下沉時機條收竿，6 種魚圖鑑（M 查看），
  稀有魚要收竿夠準、月光鰻夜間才咬鉤。
- **凍結之湖**（西門外雪原）：冰面低摩擦滑行，收集 10 顆冰晶（45 秒挑戰可選）。
- **探索**：5 隱藏寶箱、6 觀景點、12 水晶碎片、8 血盟軍徽、10 冰晶，
  光柱標記、地圖與收集進度 UI，進度存 localStorage（`sao055-expansion-v1`）。
- **可控制物件**：水渠吊橋、雪原篝火（回復）、廣場路燈、東牆升降台、兵營武器架機關門密室。

### 擴充模組對照

| 檔案 | 做什麼 |
|---|---|
| `js/systems/expansion-logic.js` | 純邏輯：計分/魚種/Buff/作息/收集/軍需防重複/冰滑物理（Node 可測） |
| `js/world/expansion-places.js` | 瞭望塔、釣魚池+吊橋、冰湖、篝火、路燈、升降台、密室、閃爍粒子 |
| `js/world/exploration.js` | 寶箱/觀景點/收集品/光柱（InstancedMesh） |
| `js/systems/minigames.js` | 鍛造/訓練/冰晶/釣魚小遊戲狀態機 |
| `js/systems/npc-schedule.js` | NPC 作息：街道節點圖路徑、進出建築、室內活動點 |
| `js/systems/expansion.js` | 擴充主系統：存檔/Buff/門/燈光池/面板結算/探索/機關/冰滑 |
| `js/ui/expansion-ui.js` + `css/expansion.css` | 時機條、Buff 列、軍需/食堂/探索地圖面板 |
| `tests-expansion.mjs` | 邏輯測試（`node tests-expansion.mjs`） |

想改數值去 `expansion-logic.js` 的 `EXP_CFG`；想改 NPC 作息去 `SCHEDULES` 與
`npc-schedule.js` 的 `PLACES`；建築室內家具在 `town.js` 的 `furnish()`。


## 共用天空系統（Shared Sky System）

55 格朗札姆的天空採「共用底座 + 樓層覆寫」：核心 `js/systems/sky-system.js`
（三層同一份，未來抽到 `docs/shared/`）負責統一世界時鐘、太陽/月亮軌跡、
星穹銀河、FBM 雲層、地平線雲海、上一層鋼鐵底盤與特殊天象；
本層差異只寫在 `js/sky-preset.js`：陰沉灰天鉛灰厚雲、寒星微極光；zones 三氣候覆寫（西雪原飄雪／要塞冷藍／東峽谷塵霧）。

想改本層天空，改 preset 就好，不用碰 shader：
- `palette`：day/dusk/night 三時段的 top/mid/bot/fog/sun 色
- `fog` / `clouds` / `weather`：霧距、雲量與雲色、天氣類型
- `special`：aurora（0..1）、bloodMoon、denseFog（0..1）、meteors、starBright、moonScale
- `lockTime`：鎖定時刻（`"midnight"` 永夜、`"noon"`、或小時數）；`steelCeiling`：底盤可見度
- `zones`：區域覆寫（依玩家位置混合霧/雲）；`shafts`：林間光束

測試參數：`?time=18.5` 起始時刻、`?lockTime=midnight`、`?timescale=240` 調速、
`?sky=aurora,bloodMoon,fog` 強制天象。晝夜切換（N 鍵/按鈕）為世界時鐘快轉，
BGM 與 NPC 作息跟著同一時鐘走；跨層導航時刻由 sessionStorage 同步。

## Gemini 第二包審查修復（2026-12-16，本機未推 GitHub）

- HUD：探索進度移左上委託卡下＋M 徽章；非觸控隱藏右側圓鈕/搖桿；
  `body.modal-open`（地圖/面板/小遊戲/對話）隱藏周邊操作列、鍵盤提示與觸控鈕。
- 相機：瞭望塔頂臂長 2.6m、maxPitch 0.22 拉入屋簷下；釣魚/打鐵固定特寫機位
  （看浮標/鐵砧，避柱與欄杆），結束還原自由相機。
- 室內：名牌只顯示同室內同樓層帶 NPC，牆外怪/NPC 不穿透；互動室內外一致
  ＋腰高視線 raycast，隔牆/隔床/隔櫃台不觸發（`expansion-logic.js` 純函數）。
- 冰湖：#9BD2EE、裂縫 #E6F7FF 線寬減半、emissive 0.05、rough 0.14、metal 0.12；
  不規則湖緣＋邊緣積雪 #EAF2F8 rough 0.90。連吃 5 顆冰晶觸發冰面疾走＋冰裂音。
- 室內壁燈 #FFC98A 強度 1.3（本層光照尺度換算）距離 9m；石磚 rough 0.86、
  木櫃 rough 0.72；鍛造熔爐 #FF7A29 強度 2.4、呼吸閃爍 ±12%。
- 雪原霧動態插值：城內 #B8C4D0 → 冷白 #DCEBF7，雪原端 near 45 far 180
  （`js/utils/fog.js`，local 天空與 shared overlay 雙路徑）。
- 小遊戲差異化：打鐵溫度條＋連續 3 擊判定＋火星＋金屬音音高隨連擊；
  釣魚張力條＋浮標下沉反應＋長按收線（紅區放開防斷線）。
- 探索地圖：城牆輪廓/塔樓/門缺口、主要道路、可進入建築圖示；
  點擊建築/觀景點/寶箱標記導航，畫面上方顯示方向箭頭與距離。
- 夜間同步：天空時鐘/HUD 時間/NPC 相位/夜燈觸發同一時刻與門檻；
  `__game.night()` 同步天空時刻，不再被 sky RAF 覆寫。
- 驗證：`node tests-review2.mjs`（第二包探針）、`node tests-expansion.mjs`、
  `node tests-buildings.mjs`、全檔 `node --check`。真機手感/幀率未確認
  （手機 FPS 仍 PENDING，未實測不宣稱）。
- human_reviewed: true（層主 jimmy77733 已於 2026-12-30 逐字審校本 PR 內容）。

## 精緻化共用資產（2026-12-27，Jimmy 核准）

`js/world/beautify-055.js` 以相對路徑引用公開庫共用資產（**不複製 GLB 進本層**），
程序 fallback 先行、GLB 非同步升級取代；同款 InstancedMesh 合批、樹木 LOD1 遠景
切換、距離隱藏、小道具不投陰影；無新增 PointLight。`?nobeautify` 可整組關閉對照。

引用清單與署名（授權義務，勿刪）：

- **winter-christmas-pack**（`../../shared/winter-christmas-pack/props/`）：幼松
  `f090_alpine_pine_young`（+LOD1）、寬冠雪松 `f090_alpine_pine_wide`（+LOD1）、
  花環燈柱 `f090_garland_pillar`、石火盆 `f090_brazier_stone`、雪堆
  `f090_snowbank_a/b`、市集攤 `f090_stall_red/warm/green`。
  作者 **Km**（第 90 層層主），**CC BY-SA 4.0**；AI 協作標註：基礎網格經
  Tripo Studio（H3.5）AI 輔助生成，人工朝向審校、Blender 5.3 UV 焊接/減面、
  LOD1 與 WebP 貼圖封裝。本層改作（佈置/合批/LOD 切換）以相同方式分享。
- **floor-001 環境套組**（`../floor-001/models/env/`，經 `env-model-loader.js`
  引用）：`env_fountain.glb` 廣場噴泉。**CC BY-SA 4.0**，原作者見 floor-001
  assets README；AI 生成資產標註同上游。
- **castle_stone PBR 貼圖**（`../floor-001/textures/pbr/`）：Poly Haven
  `castle_brick_01` diff/normal/rough，**CC0**（見該目錄 `CREDITS_CC0.json`），
  套用於城牆石材（MAT.stone/stoneTile），載入失敗保留程序石紋。
- **shared/models**（`../../shared/models/`）：`npcs/npc_town_gate_guard.glb`
  城門衛兵 ×2 守總部台階。**CC BY-SA 4.0**，署名見 shared/models manifest。
  血盟盾衛 `npc_kob_shield_guard` 單件約 144k 三角面過重，本輪跳過（面數控制），
  既有 NPC 改套 anime-pilot 方法的 toon 邊緣光（rim fresnel shader 注入，
  方法參考 andrewtdiz/anime-pilot，MIT；未使用其角色造型/參考圖）。
- 紅旗風吹 shader、噴泉水面/水幕 shader 為本層自寫（MIT，隨本層程式）。
- NVIDIA SimReady 小道具：寫實工業風與本層不搭且需逐件減面烘焙管線，
  本輪評估後跳過，不硬塞。

## 延伸玩法（2026-12-31，feat/ext-55-20261231）

在 trade55（Cardinal 定價/交易/野外）之上疊加四項，不覆蓋其成果：

- **S07 雙語（UI/物品名中英切換）**：頂欄 `EN/中文` 按鈕即時切換 HUD、按鈕、面板標題與延伸面板全文；交易面板物品名就地翻譯（`js/systems/i18n55.js` 字典，雜貨/防具/素材/魚/武器/料理全覆蓋）。NPC 對話台詞與長文情報維持中文，分期再譯。語言存 `sao055-lang`。
- **每日事件/巡邏商隊/特價牌**：依日期確定性輪替（商隊補給/釣魚大會/藥草豐收/食堂幫廚/商隊護送），廣場特價牌實體招牌顯示今日 8 折商人與商品（成交後退款 2 成，折扣非收入）。巡邏商隊車白天沿商隊驛站→廣場→東大道→東門巡邏、黃昏停靠、夜裡休整不可交易，靠近可確認補給線並開嘉蓮交易。**所有 Col 獎勵走 `addCol(repeat:true)`，計入 Cardinal 每日可重複收入上限 8,800**，滿額補素材。
- **生活技能**：釣魚（已有）擴烹飪（6 食譜，魚獲入庫存當食材、料理回復＋持續回復）、採集計數與等級加成（機率額外 +1 素材）、使魔雪貂「小鋼」（召喚跟隨、餵魚/藥草升羈絆、緩慢回復 HP）。技能等級/庫存存 `floor055_ext`。
- **NPC 日程/親密度支線**：延伸面板「NPC」頁顯示作息 NPC 目前位置（沿用既有日程系統）；6 位商人各 2 段親密度支線（門檻 2/5，交付素材/魚/料理，獎勵 Col 計每日上限＋素材＋親密度），可送無名村藥草 +1 親密度。

入口：頂欄「日常 · 生活」面板（今日/生活技能/NPC 三頁），或互動廣場特價牌、巡邏商隊車、雪原篝火（烹飪）、釣魚池（使魔）。純邏輯在 `js/systems/ext55-logic.js`（Node 可測）；手機 FPS 維持 PENDING，未實測不宣稱達標。

- human_reviewed: true（層主 jimmy77733 已於 2026-12-31 逐字審校 2026-12-31 交易野外/延伸/導航新增內容）。
