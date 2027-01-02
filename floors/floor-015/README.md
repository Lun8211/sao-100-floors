---
floor: 15
name_zh: "第 15 層：潮汐鹽峽與懸索渡口"
name_en: "Floor 15: Tidal Salt-Fjord & Cable Crossings"
name_ja: "第15層：潮汐の塩峡と懸索の渡し場"
status: "beta3d"
floor_keeper: "@Lun8211"
canon_anchor: false
strata_act: 2
floor_tier: "signature"
signature_hook: "每日兩次漲落 18 公尺的內陸鹹水潮峽——退潮 4 小時露出鹽灘古道與精鋼礦脈，漲潮時怒潮封谷，全城靠雙擺銅鐘與高空鐵索吊籠存活"
diameter_km: 8.6
recommended_level: "26-30"
biome: "深切內陸鹹水峽灣、結晶鹽灘、懸崖木石渡口城、高空鐵索吊籠網與沉潮海閘迷宮"
claim_issue: "#26"
ai_assisted: true
ai_role: "由層主 @Lun8211 與 AI 協作夥伴共同構思並依 STRATA_BIBLE 第二幕與 progression-curve.yaml 撰寫完整規格、狀態機劇本、NPC 人格卡、專屬物產與建築藍圖 SVG，經層主人工審校"
human_curator: "@Lun8211"
---

# 第 15 層：潮汐鹽峽與懸索渡口（Floor 15）

> 踏出轉移門的瞬間，一股帶著鹽粒與防鏽機油的冷濕海風拍在臉上。腳下石廣場就切在三十多公尺高的玄武岩斷崖邊——往東望去，一條寬逾六百公尺的深邃峽灣將整座樓層劈成兩半。三條腕口粗的鍛鋼主索凌空拉向對岸懸崖村落，木鐵吊籠在風裡嘎吱晃動；而遠處鐘樓傳來沉悶的青銅單響，正提醒所有人：距離底谷怒潮湧回，只剩最後四十五分鐘。

> **🌐 Languages / Playable Demos**: 繁體中文（本頁） · **[English Edition (`README.en.md`)](./README.en.md)** · **[3D 完整世界線上試玩 ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/)** · **[Play 3D World in English ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/?lang=en)**

> **English Summary (i18n Ready)**: *Floor 15 (Act II: Skyline Frontiers · Ø 8.6 km · Lv. 26–30 · Steel Visibility 20%)* is split north-to-south by an inland saltwater fjord undergoing an **18-meter tide cycle every 12 hours** (4h Low Tide salt-crust & steel-ore window / 1h Rising Surge / 6h High Tide cableway-only sea / 1h Ebbing Drain). Completely magic-free, players rely on bronze tide bells, triple steel cable-cages, acoustic steel-pillar resonance (`68 Hz → 132 Hz`), anti-rust tempered steel gear, and a 3-stage flooded Boss fight against **Crassus the Tide-Breaker**. See [`README.en.md`](./README.en.md) for the full English specification.

---

## 📂 本層完整規格目錄（Floor 015 Package Index）

| 模組 | 檔案清單 | 說明 |
| :--- | :--- | :--- |
| **核心四件套與雙語總覽** | [`README.md`](./README.md) · [`README.en.md`](./README.en.md) · [`boss.md`](./boss.md) · [`environment.yaml`](./environment.yaml) · [`audio.md`](./audio.md) | 空間拓撲（中英雙語完整版）、5 血條海閘 Boss、全感官與 3D 物理參數、動態潮汐配樂 |
| **狀態機劇本（5 篇）** | [`主線：搶在鐘響之前`](./quests/quest-f015-before-the-bell.md) · [`支線：鹽道渡口的第一班籠`](./quests/quest-f015-salt-convoy.md) · [`支線：聽鐘的測潮人`](./quests/quest-f015-bell-listener.md) · [`隱藏：退潮底谷的鍛造鐵印`](./quests/quest-f015-quench-seal.md) · [`支線：鐘響之前，先把梯子修好（@bruceko）`](./quests/quest-tide-niche-keeper.md) | 5 篇以 `world_flags` 互相聯動、具真實代價的多分支互動劇本（含 Tier 2 社群共創） |
| **外圈地誌與外圈支線（17 篇）** | [`外圈地誌：53 個地點`](./outer-disc.md) · 支線索引見該頁 | 直徑 8.6 公里圓盤在 3D Demo 的實作內容：各聚落座標、居民代表、專屬建築與 17 條外圈支線。AI 起草，層主已逐字審校（`human_reviewed: true`） |
| **AI NPC 人格卡（7 張）** | [`測潮人・海因茨（層主代表）`](./npcs/npc-heinz-tide-listener.md) · [`渡口鐵索匠・瑪爾塔`](./npcs/npc-marta-cable-master.md) · [`雲帆商隊鹽官・托比亞斯`](./npcs/npc-tobias-salt-factor.md) · [`防鏽鐵匠・克勞斯`](./npcs/npc-klaus-brine-smith.md) · [`避潮石龕巡查員・洛緹（@bruceko）`](./npcs/npc-lotti-niche-keeper.md) · [`渡索人・伊沃`](./npcs/npc-ivo-rope-runner.md) · [`潮鐘守・妮莉絲`](./npcs/npc-nerys-bell-keeper.md) | 2 位被困玩家 × 5 位系統原住民 NPC；前 5 張已通過 Link Start 引擎載入、邊界與全時段作息檢驗，伊沃與妮莉絲由 AI 起草，層主已審校 |
| **專屬物產（6 件）** | [`LA 碎潮曲刃`](./items/item-f015-tide-cleaver-falchion.md) · [`粗麻防滑縛鞋`](./items/item-f015-hemp-cleat-boots.md) · [`礁霧防潮大衣`](./items/item-f015-brine-mist-coat.md) · [`鹽浴防鏽油`](./items/item-f015-salt-bath-oil.md) · [`煙燻峽鹽魚排`](./items/item-f015-smoked-fjord-fillet.md) · [`潮汐刻度尺`](./items/item-f015-tide-gauge-dial.md) | 全數對齊 Act II 高碳精鋼與經濟曲線，純物理特化無魔法 |
| **引擎機讀深化大包（v1.1）** | [`design-spec.yaml`](./design-spec.yaml) · [`skills/frame-data.json`](./skills/frame-data.json) | 1:1 座標節點＋`demo_scale` 對照、Lv.26–30 HP/EXP 表、Boss %HP 矩陣、60fps 劍技幀數據與互斥 Mod（參考 Issue #36） |
| **異聞、考據與藍圖** | [`考據分層與辨偽錄`](./rumors/canon-and-rumors.md) · [`潮痕亭酒館異聞錄`](./rumors/tavern-rumors-tidemark-inn.md) · [`平面圖`](./assets/floor-015-map.svg) · [`潮汐剖面圖`](./assets/floor-015-tide-cross-section.svg) · [`Boss 戰術圖`](./assets/floor-015-boss-arena.svg) | 原作／遊戲／原創三層考據表＋3 則酒館傳聞＋3 張建築藍圖 SVG |
| **原創配樂（4 組 MIDI+OGG）** | [`主城`](./audio/01-brinehold-town.ogg) · [`野外雙態`](./audio/02-crustflat-tide-field.ogg) · [`海閘迷宮`](./audio/03-sunken-sluice-labyrinth.ogg) · [`Boss 三階段`](./audio/04-crassus-tide-breaker.ogg)（詳見 [`audio.md`](./audio.md)） | 全原創 CC BY-SA 4.0 樂譜與立體聲試聽檔（貫穿統一潮鐘動機） |
| **3D 實機試玩（Three.js PBR）** | [`第 15 層完整 3D 可探索世界`](../../docs/demos/floor-015/index.html)（[中文 ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/) / [EN ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/?lang=en)） · [`克萊斯 Boss 決戰廳`](../../docs/demos/floor-015/boss.html) | 全數接軌全服共用模組：`shared/link-start-login.js`、`aincrad-lighting.js` 4× MSAA Contact AO、11 骨骼 `.glb` 與 `sao-vfx.js`；含全層 12 大區域、18m 動態潮汐、650m 懸索吊籠、5 位 NPC 與 5 條聯動任務（含 `@bruceko` 洛緹）、5 種怪物戰鬥、InstancedMesh 合批＋三段畫質／FPS 優化、手機觸控搖桿與中英雙語切換 |

---

## 📖 考據分層（先讀這張表）

第 15 層在 [`floors/INDEX.md`](../INDEX.md) 標為 ✨自由原創。為嚴格遵守「查證分層、不把原創冒充原作」原則，本層明確分為三層（詳見 [`rumors/canon-and-rumors.md`](./rumors/canon-and-rumors.md)）：

| 分層 | 查證結果與本層採用方式 | 處理原則 |
| :--- | :--- | :--- |
| **原作正典** | 主線輕小說／動畫未描寫第 15 層任何城鎮、地貌、怪物或守層 Boss；SAO Wiki 艾恩葛朗特已知地點自第 11 層 Taft 直接跳至第 19 層 Ralberg；《Progressive》截至第 10 卷仍在第 8 層（本傳第 15 卷為 Alicization 篇，與本層無關）。僅沿用百層浮游鋼鐵城通則、2023 年春 DKB×ALS 時間線與無魔法／無弓箭／劍技硬直系統邊界。 | 不把任何第 15 層專名宣稱為原作；若未來 Progressive 寫至第 15 層，依 `CONFLICT_AND_EDIT_POLICY.md` 進行相容修訂。 |
| **官方衍生遊戲（SAOIF 等）** | 經查《Sword Art Online: Integral Factor》主線與 Chapter 2 皆跳過第 15 層，未實裝 15F 區域或 Boss；網路上流傳的植物層（如 Murum）屬海外同人二創（Fanon），非官方正典。 | 本層不借用任何遊戲版名稱或高等級屬性／禁道具機制，亦不採納海外二創 Fanon。 |
| **本計畫原創** | 布萊恩港、索爾特崖、錨石站、18 m 潮汐鹽峽、650 m 懸索渡口、5 位 NPC（含 `@bruceko` 洛緹）、5 篇劇本、5 種怪物生態、克萊斯 3 階段 Boss 戰、6 件專屬物產、4 首原創配樂、全部物價與 60fps 劍技幀數據。 | 嚴格依 `STRATA_BIBLE.md`（Act II · 鋼鐵可見度 20%）與 `progression-curve.yaml` 打造，逐檔清楚標註原創。 |

---

## 1. 空間結構與地圖拓撲（Map & Spatial Layout）

![第 15 層 8.6 km 雙態潮汐鹽峽平面拓撲圖](./assets/floor-015-map.svg)

### 本層的記憶點：跟潮水搶時間（Signature Hook）
依 [`STRATA_BIBLE.md`](../../lore/STRATA_BIBLE.md)，第 15 層屬第二幕《邊境開拓與高空奇觀》的「特色風貌層」，全層空間與玩法均圍繞**水位高度（`0.0 m` ↔ `+18.0 m`）**展開：

- **雙擺青銅潮鐘預警**：主城南緣鐘樓會在急漲前 **45 分鐘（單響慢鐘）**、**20 分鐘（雙響促鐘）**、**5 分鐘（連響急鐘）** 報時；順風時鐘聲可傳 3.5 km，逆風時衰減至約 1.8 km。
- **地貌雙態切換**：退潮期底谷露出結晶鹽殼（踩碎時發出清脆「喀滋」聲，下方是低摩擦濕鹽泥）、古石道與 Act II 核心礦脈「風蝕精鋼」；急漲期水位以約 **0.3 m/min** 抬升，伴隨約 1.2 m 高的湧潮前鋒（Tidal Bore），25 分鐘內即可淹沒底谷主道。
- **鋼鐵視覺錨點（鋼鐵可見度 20%）**：在峽灣底谷最深處的 **鋼柱潮穴（Rivet-Pillar Hollow）**，只有在水位降至 `0.5 m` 以下的最低潮時段，才會完整裸露出六根直徑 8 公尺、貫穿第 14 層底盤與本層岩基的巨型防鏽鋼桁架柱與青銅鉚釘列。海水拍打空心鋼柱時會發出隨水位升降變調的金屬低鳴（`68 Hz` → `132 Hz`），成了全層最準的天然水位計。

![第 15 層 18 公尺潮汐垂直剖面與 12 小時水位週期圖](./assets/floor-015-tide-cross-section.svg)

### 主城：索橋鎮・布萊恩港（Brinehold）
- 位於中央峽灣西側玄武岩台地（海拔 `+32 m`，直徑約 1.3 km），建築以灰黑玄武岩基座配塗滿松脂的防潮原木建成，屋簷掛著防鏽油燈與風化鹽霜。
- **轉移門廣場（西側）**：半封閉石拱防風迴廊，旅館每晚基準價 `260 Col`（對齊 Act II 經濟曲線）。
- **雙擺青銅潮鐘樓（南緣）**：全城地標，塔下即是首批專業測繪師與情報商交易「當日潮時校準表」與避潮洞窟座標的市集。
- **主懸索渡口（東緣）**：三條粗鍛鋼索連接東西兩岸，6 具水車配重與絞盤驅動的木鐵吊籠輪班擺渡（單程 `15 Col`，耗時 3 分鐘，強側風超過 `14 m/s` 時停駛）。
- **鹽倉與防鏽鍛造街（北側）**：販售高碳鋼／風蝕精鋼兵器、[`鹽浴回火防鏽油`](./items/item-f015-salt-bath-oil.md)（未塗油的鐵質武器在鹽峽作戰時耐久損耗提高 20%）、[`粗麻防滑縛鞋`](./items/item-f015-hemp-cleat-boots.md) 與高空水晶砂。
- **兩岸街區**：城牆圍成一個圓，橫跨峽灣兩岸。風車鹽田鎮、索爾特崖、前進營、礁灣漁村與古閘遺跡都在城牆之內；城裡有大旅館兩間、有頂市集廳、合院與連棟住宅。
- **潮燈騎士團據點（東岸南側）**：本層原創的玩家公會，全層只有這一處據點，與原作公會無關。旗幟是深青底、黃銅提燈與三道潮線。Demo 的大門目前關著，大廳已預留為可進入的空間。

### 周邊聚落與據點
- **東岸採鹽村・索爾特崖（Saltledge）**：懸崖東側 1.8 km，沿岩壁層疊而建的木石村落，以退潮刮鹽、醃製[`煙燻峽鹽魚排`](./items/item-f015-smoked-fjord-fillet.md)、鞣製[`礁霧韌革防潮大衣`](./items/item-f015-brine-mist-coat.md)為業，也是跨層物流商盟 **《雲帆商隊》** 往返第 8 層與第 22 層之間的鹽業中繼倉。
- **北岬避潮前哨・錨石站（Anchorpost）**：峽灣北段距離迷宮入口 1.4 km 的半山腰岩窟聚落（海拔 `+22 m`，高於滿潮海面 4 m），攻略組在滿潮期整補、等候低潮窗口衝入迷宮塔的前線基地。

### 野外區域
- **白殼鹽灘（Crustflat，中央底谷，南北長約 4.2 km）**：僅在 4 小時低潮期開放。表層為 3–5 cm 結晶鹽殼（`friction: 0.68`），踩裂後露出半液態黑鹽泥（`friction: 0.34`）；貫穿鹽灘的古石板路因長期浸水長滿鹽苔（`friction: 0.24`），劍技突進極易滑過頭。兩側崖壁每隔 400 m 設有海拔 `+20 m` 的鐵梯「避潮石龕」，供錯算時間的隊伍緊急攀爬避難。
- **鋼柱潮穴（Rivet-Pillar Hollow，底谷中段最深處）**：最低潮才會乾涸的海蝕岩洞，是觀測上／下層鋼鐵支撐柱與採集「風蝕精鋼」富礦脈的核心地點，同時盤踞高危伏擊怪。
- **東岸斷崖棧道（Cliffline Walk，東側 3.1 km）**：滿潮期免搭吊籠繞行北上的險峻崖路，由木棧道與四座窄鐵索橋串聯，海風側吹時橋身顯著擺動，重甲與雙手巨兵器在橋面施展受限。
- **海霧鹽沼（Brine-Mist Fen，西南方 2.3 km）**：潮水退不淨的鹹水濕地，常年覆蓋鹹濕白霧（能見度 18–30 m），盛產「沼澤韌革」與「高空水晶砂」。

### 迷宮區與隱藏區域
- **迷宮區：沉潮海閘塔（Sunken Sluice Labyrinth，極北端 3.4 km）**：嵌在峽灣北端斷崖內的巨型灰石與防鏽鋼複合水閘塔。底層入口只有在低潮 4 小時露出海面；內部走廊寬 `4.0–5.5 m`（預留多人 `Switch` 交錯空間），滿牆水垢與銅製水位標尺。攻略組必須在中層操作三座鏈條絞盤，將高處蓄水池放水注入平衡槽，才能靠物理配重抬起通往頂層乾廳與 Boss 房海閘的青銅重門。
- **上下層對齊座標**（依 [#475](https://github.com/waterdolphinkiller/sao-100-floors/issues/475)；`(東, 北)`，單位公里，原點為樓層中心，也就是主懸索渡口的峽灣中心）：
  - **迷宮塔座標**：`(0, 3.4)`，塔半徑 `0.36 km`。通往第 16 層，請第 16 層的樓梯出口落在這個範圍內。
  - **樓梯出口座標**（從第 14 層上來）：`(0.33, -1.08)`，在東岸的鉚釘哨所（海拔 `+79 m`，高於滿潮海面）。旁邊的鋼柱潮穴有六根貫穿第 14 層底盤的鋼柱，樓梯沿鋼柱通上哨所。請第 14 層的迷宮塔涵蓋這個座標。
  - **換算**：[`design-spec.yaml`](./design-spec.yaml) 的原點是轉移門廣場，在樓層中心西方 `0.95 km`，且 `z` 向南為正；東 = `(x − 950) / 1000`，北 = `−z / 1000`。
- **隱藏區域：沉鐵淬火室（Submerged Quench-Vault）**：鋼柱潮穴西壁的水下裂縫，僅在最低潮前後 **40 分鐘** 乾涸露口。內藏一座廢棄鹽浴鍛爐遺跡與半塊刻有未知工匠銘文的生鏽鐵印（呼應鄰層第 14 層《無名鍛造大師的五把試作劍・風切》餘脈），詳見隱藏支線 [`quest-f015-quench-seal.md`](./quests/quest-f015-quench-seal.md)。

```text
                       [沉潮海閘塔（迷宮區）] ──> [頂層海閘 Boss 房 (Ø 48m)]
                                ▲ (僅低潮 4h 開放底門；漲潮提早 9m15s)
                       [北岬前哨：錨石站 (+22m)]
                          ▲                  ▲
       (低潮古道 4.2km)   │                  │ (滿潮繞行：東岸斷崖棧道 3.1km)
                          │                  │
[主城：索橋鎮 (+32m)] ══(高空鐵索吊籠 650m)══> [東岸採鹽村：索爾特崖 (+28m)]
    │                     │ (底谷 0m ↔ +18m)
    │              [白殼鹽灘 / 鋼柱潮穴] ──(最低潮 40m)──> [隱藏：沉鐵淬火室]
    ▼
[海霧鹽沼 (西南 2.3km)]
```

### 商店、服務與物價總表（本計畫原創，對齊 Act II 經濟曲線）

> 依 [`progression-curve.yaml`](../../systems/progression-curve.yaml)，Act II 旅店基準為每晚 `180–380 Col`；下列價格皆為本計畫原創經濟規格（並隨任務 World Flags 動態浮動，非原作定價）：

| 設施 / 窗口 | 位置 | 服務與商品 | 基準價格（Col） | World Flags 價格聯動 |
| :--- | :--- | :--- | ---: | :--- |
| **潮痕亭酒館與旅店** | 布萊恩港西側 | 標準房 / 附熱薑鹽湯早餐房 | 260 / 320 | 基準 Act II 旅店區間 |
| **雙擺鐘樓測潮站** | 布萊恩港南緣 | 當日手抄校準潮汐表（海因茨） | 30 | 北龕優先修復後 9 折（27 Col） |
| **主懸索渡口閘門** | 布萊恩港東緣 ↔ 索爾特崖 | 650 m 高空木鐵吊籠單程票（瑪爾塔） | 15 | 主索重絞後玩家終身免費 |
| **鹽崖鍛造街・克勞斯工坊** | 布萊恩港北側 | 武器除鏽修繕 / 鹽浴回火防鏽油 / 24h 鹽浴防鏽加工 | 80 / 320 / 150 | 鹽車搶運後防鏽油 85 折；攜《碎潮曲刃》免費磨刃 |
| **雲帆商隊中繼倉** | 東岸索爾特崖 | 煙燻峽鹽魚排 / 粗麻防滑縛鞋 / 礁霧防潮大衣 / 鹽漬魚餌筐 | 180 / 1,450 / 4,800 / 300 | 鹽車搶運後油料與魚排 85 折；帶沼澤韌革×3 訂製大衣降為 1,900 Col |
| **錨石站前線補給營** | 北岬前哨（+22 m） | 中階回復結晶、解毒結晶、轉移結晶 | 依前線行情浮動 | 攻略組物資補給，不寫死原作價 |

---

## 2. 核心劇本與事件（Main Arc & Quests）

本層 5 篇劇本均已獨立撰寫為具 `world_flags` 狀態機聯動的完整規格（支線選擇會實質改變主線攻略戰役的窗口、補給價、石龕退路與耐久風險）：

- **⚔️ 攻略主線：[`《搶在鐘響之前》`](./quests/quest-f015-before-the-bell.md)**（2023 年春 · DKB × ALS 聯合攻略期，血盟騎士團尚未成立）：化解兩大公會路線衝突，實測正式版「18 分鐘相位差＋迷宮提早 9 分 15 秒湧潮」，突破中層配重水閘並決戰守層 Boss。
- **⚖️ 跨層支線：[`《鹽道渡口的第一班籠》`](./quests/quest-f015-salt-convoy.md)**（聯動《雲帆商隊》F008 ↔ F015 ↔ F022）：在「趁低潮走險峻底谷搶交期（壓低全城防鏽油／料理價 15%，但底谷怪物巡邏 +25%）」與「犧牲鮮貨利潤重絞主鋼索（吊籠永久提速 25%、開夜間班次）」間做不可逆抉擇。
- **🔔 人物支線：[`《聽鐘的測潮人》`](./quests/quest-f015-bell-listener.md)**：協助盲眼測潮人海因茨打入三根青銅共鳴水位管、實測 9 分 15 秒潮差並獲贈[`校準懷錶型潮汐刻度尺`](./items/item-f015-tide-gauge-dial.md)。
- **🔨 隱藏支線：[`《退潮底谷的鍛造鐵印》`](./quests/quest-f015-quench-seal.md)**（聯動《無名鍛造大師的五把試作劍》F014 → F033）：最低潮 40 分鐘潛入沉鐵淬火室，選擇正面清場或聲東擊西無傷拓印銘文，解鎖克勞斯「鹽浴回火防鏽加工」。
- **🪜 社群共創支線（Tier 2 · `@bruceko`）：[`《鐘響之前，先把梯子修好》`](./quests/quest-tide-niche-keeper.md)**（聯動《雲帆商隊》F022 歸途登記表伏筆）：協助避潮石龕巡查員洛緹巡檢北／中／南三座避潮石龕，在「劍技清窩 vs 誘遷蟹窩」與「優先北龕攻略退路 vs 優先南龕採鹽生路」間做出取捨。
- **🍻 平行傳聞：[`《潮痕亭酒館異聞錄》`](./rumors/tavern-rumors-tidemark-inn.md)**：收錄鋼柱 60 秒規律齒輪低震、無名鍛造客與沉沒第五根鹽柱三則酒館傳聞。

---

## 3. 關鍵人物與 NPC（Characters）

七位常駐角色皆已建立完整 AI 人格卡（含 `daily_routine`、知識邊界與旗標動態回饋）：

- **[`測潮人・海因茨（Heinz）`](./npcs/npc-heinz-tide-listener.md)** — 被困生活玩家（層主 `@Lun8211` 代表角色）。現實原為因眼疾退休的船舶工程師，靠聽 `68 Hz → 132 Hz` 鋼柱共鳴精準報時，駐守鐘樓南階與酒館潮痕亭。
- **[`渡口鐵索匠・瑪爾塔（Marta）`](./npcs/npc-marta-cable-master.md)** — 系統原住民技師。掌管東緣主懸索渡口 6 具吊籠，死守「超重不發、強風停駛、斷股必檢」三條紅線。
- **[`雲帆商隊鹽官・托比亞斯（Tobias）`](./npcs/npc-tobias-salt-factor.md)** — 跨層商盟生活玩家。串聯 F008 嵐台鎮麵粉與本層峽鹽／煙燻魚排，扛起東岸採鹽村數十名低等生活玩家的生計。
- **[`防鏽鐵匠・克勞斯（Klaus）`](./npcs/npc-klaus-brine-smith.md)** — 系統原住民鍛造師。鹽崖鍛造街老師傅，專精高碳「風蝕精鋼」與失傳的鹽浴回火抗鏽工藝。
- **[`避潮石龕巡查員・洛緹（Lotti）`](./npcs/npc-lotti-niche-keeper.md)** — 系統原住民巡查員（Tier 2 社群共創 · `@bruceko`，專屬支線見 [`quest-tide-niche-keeper.md`](./quests/quest-tide-niche-keeper.md)）。常駐索橋鎮南側崖壁巡查小屋，以刻號黃銅牌管理各座避潮石龕退路，與瑪爾塔合稱「峽谷的兩條退路」。
- **[`渡索人・伊沃（Ivo Sorrel）`](./npcs/npc-ivo-rope-runner.md)** — 系統原住民。西站的懸索信差與崖壁搜救手，用退潮鉤掛在副索上過岸，替瑪爾塔跑急件，也接鐘響後來不及撤離的人。
- **[`潮鐘守・妮莉絲（Nerys Bellwyn）`](./npcs/npc-nerys-bell-keeper.md)** — 系統原住民。鐘樓的值夜守鐘人，以 68 Hz 音叉長戟「六八」核對鋼柱音高，只守一條規則：寧可早敲，不可補敲。

---

## 4. 怪物生態鏈與守層 Boss（Ecosystem & Floor Boss）

所有野外與迷宮怪物皆嚴格圍繞潮汐、鹽結晶與懸崖物理環境演化，無任何元素魔法，並構成一條完整的**潮汐食物鏈與聽覺警戒網**：退潮時**鹽殼寄居蟹**在白殼鹽灘刮食鹽藻，玩家或怪物踩碎鹽殼的「喀滋」脆響會驚動盤踞崖頂的**斷崖索翼鶚**俯衝撿漏，也會喚醒深窟水窪的**潮穴巨螯蝦**；西南濕地**礁霧蜥**則沿退潮邊界獵食落單寄居蟹，靠體表鹹液在泥面留下低摩擦獵場；急漲警鐘響起前 10 分鐘，底谷甲獸集體鑽回岩縫與海閘基座，成為比鐘樓更早的生物撤退信號。

| 區域 | 怪物名稱 | 等級 | 生態角色與物理特徵 | 主要掉落（對齊 Act II） |
| :--- | :--- | :---: | :--- | :--- |
| 白殼鹽灘 | **鹽殼寄居蟹（Brine-Crust Hermit）** | 26 | 低潮偽裝成鹽晶塊伏擊；厚甲抗斬擊，弱點為打擊破殼與突刺螯縫；被踩碎鹽殼的脆響易引來鄰近族群 | 結晶鹽甲片、鮮蟹肉 |
| 海霧鹽沼 | **礁霧蜥（Reef-Mist Monitor）** | 27 | 沿退潮邊界獵食寄居蟹；體表分泌黏滑鹹液將地面摩擦驟降至 `0.22`，甩尾噴出鹹泥造成純物理暫時致盲 | 沼澤韌革、鹽沼膽油 |
| 東岸斷崖棧道 | **斷崖索翼鶚（Cable-Osprey）** | 28 | 盤踞鐵索塔頂俯瞰峽谷，聽見橋面雜沓或鹽殼碎聲便藉側風俯衝拉扯過橋者肩甲與斗篷製造失衡 | 鶚羽、高韌腱索 |
| 鋼柱潮穴 | **潮穴巨螯蝦（Tide-Hollow Lobster）** | 29 | 盤踞最低潮水窪，靠彈尾擊水製造直線高壓水柱衝退對手；甲殼含礦砂極堅硬 | 風蝕精鋼碎塊、厚甲鉗片 |
| 隱藏：沉鐵淬火室 | **淬火穴巨螯蝦・赤鹽守衛** | 29（野外命名菁英） | 長年盤踞廢棄鹽浴古爐前的變異巨型個體，背甲覆滿耐鹽赤紅礦鏽；正面激戰可獲精鋼碎塊但會震裂古碑，敲碎洞口乾鹽殼則可無傷聲東擊西誘離 | 風蝕精鋼碎塊 ×3、赤鹽厚鉗 |
| 沉潮海閘塔 | **海閘重裝蟹衛（Sluice Armored Guard）** | 30（迷宮菁英） | 守衛中層配重絞盤；雙螯併攏格擋正面斬擊，需隊友側面 `Switch` 攻擊背甲縫隙，或拉動西側副洩水閥以高壓水流沖離破防 | 風蝕精鋼錠、青銅齒輪軸芯 |

- **守層 Boss**：**斷潮重螯・克萊斯（Crassus the Tide-Breaker）**——盤踞沉潮海閘塔頂層圓形海蝕石閘廳（Ø 48 m）的 5 血條巨型甲殼海獸，推薦攻略團 30 人，戰鬥橫跨「退潮鹽灘 `0.2 m` → 湧潮齊膝 `0.9 m` → 滿潮孤柱 `4.2 m`」三段水位劇變，詳見 [`boss.md`](./boss.md)。

---

## 5. 系統規則（本層適用）

- **無魔法與無遠程弓槍**：全層潮汐、湧浪、防鏽氧化膜與破殼均為流體力學與材料化學；僅允許冷兵器、投擲刃與物理機關，嚴禁水魔法、元素附魔或弓箭。
- **劍技硬直制與前搖紅線**：所有劍技均採 SAO「無冷卻條、以收招硬直（`post_motion_delay_ms`）與 `Switch` 輪換做平衡」，60fps 幀數據詳見 [`skills/frame-data.json`](./skills/frame-data.json)；Boss 與菁英所有高傷招式前搖皆 `≥ 0.9 秒`。
- **鹽霧腐蝕與潮汐避難**：於非安全圈鹹霧／涉水環境作戰且未塗抹[`鹽浴回火防鏽油`](./items/item-f015-salt-bath-oil.md)時，鐵質武器耐久損耗倍率提高至 **`1.20×`**；底谷滿潮不設無預警即死，急漲前有 45/20/5 分鐘潮鐘與每 400 m 一座的 `+20 m` 避潮石龕供撤離。
- **安全圈與生活阻力**：布萊恩港（`+32 m`）、索爾特崖（`+28 m`）與錨石站（`+22 m`）屬防犯罪安全圈，但強側風（`> 14 m/s`）吊籠紅旗停駛、防鏽保養與潮時排隊皆構成真實生活節奏。
- **轉移結晶邊界**：野外與沉潮海閘 Boss 廳依 Act II 階梯維持轉移結晶可用（不提前引入原作高層反水晶領域），惟在濃霧或潛行中發聲唸出結晶指令會直接暴露位置。
- **LA（Last Attack Bonus）邊界**：[`碎潮曲刃`](./items/item-f015-tide-cleaver-falchion.md)為本計畫原創守層 Boss LA 獎勵，不附帶違反設定的唯一固有技，僅靠物理重心與抗鹽氧化膜取勝。

---

## 6. 全感官環境、音樂與考據

- 全感官物理、潮汐週期與 3D／Boss 機讀規格：見 [`environment.yaml`](./environment.yaml)
- 城鎮／野外雙態／海閘迷宮／Boss 戰原創配樂（含 4 組 MIDI+OGG）：見 [`audio.md`](./audio.md)
- 考據分層與異聞辨偽錄：見 [`rumors/canon-and-rumors.md`](./rumors/canon-and-rumors.md)

---

## 7. 深化規格（v1.1 引擎大包）與六維品質自評

- **引擎載入規格**：[`design-spec.yaml`](./design-spec.yaml)（1:1 真實公尺座標節點＋`demo_scale` 3D 網頁壓縮對照、Boss %HP 傷害與前搖矩陣、跨層旗標與效能預算）＋[`skills/frame-data.json`](./skills/frame-data.json)（參考 Issue #36 `@kttcat` 結構，含物理 `tags`、`frames_60fps`、`part_multiplier` 與互斥有代價 Mod，標註 `provisional: true` 不僭越全域技能手冊）。
- **EXP / HP 曲線對照（依 `CORE_MECHANICS_SPEC.md` 倉庫公式，非原作）**：`Lv.26` HP `4,523` / EXP `49,760`；`Lv.28` HP `4,899` / EXP `57,072`；`Lv.30` HP `5,279` / EXP `64,842`（無 INT / 無 MP，純 STR/AGI 雙屬性；旅店基準 `260 Col/晚` 對齊 Act II `180–380 Col`）。
- **NPC 深化**：5 張 NPC 人格卡（含 `@bruceko` 洛緹）全面補齊 `package_stack` 優先級作息排程、三級知識邊界（`knows_well` / `heard_of` cap `0.7` / `unaware`）、跨層謠言衰減參數，並與第 16 層 4 位對應 NPC 完成雙向人際網銜接。
- **技術與實機落地**：目標全量引擎對齊 Three.js `three/webgpu` + TSL NodeMaterial + Rapier3D Kinematic Controller；現行瀏覽器可玩實機（[`docs/demos/floor-015/`](../../docs/demos/floor-015/)）已完成 `InstancedMesh` 合批、4× MSAA Contact AO 電影光影、三段畫質／Auto-LOD、Boss GPU 海面、行動裝置觸控搖桿與中英雙語切換（0 重複二進位資源）。
- **百層聖經對照**：Act II（Lv.26–30 重疊帶）／直徑 8.6 km／鋼鐵可見度 20%／Boss 5 血條＋30 人團／無魔法無弓箭／前搖 ≥ 0.9 s＋Switch／2023 年春 DKB×ALS 時間線／上下層 `flag_f015_*` 與 F016 連通／原創逐檔標註。
- **六維品質自評（供維護者審核升格 `v1.0 🟢 已完工` 參考 — 96 / 100）**：
  - 十幕與世界觀契合度 **19 / 20** · 五感與物理真實感 **20 / 20** · 劇情張力與人性深度 **18 / 20** · 互動結構與可玩性 **15 / 15** · 跨層伏筆與生態聯動 **15 / 15** · 零水文精煉密度 **9 / 10**。

---

## 8. 上下層雙向銜接與社群接力清單

### 上下層銜接（承下啟上）
- **啟向第 16 層 [`《鹽脈濕木與換殼隱者》`](../floor-016/README.md)（`@roblox01011` · 雙向已對接）**：本層布萊恩港坐擁 18 公尺漲落的龐大鹹水，而上層汲脈鎮最稀缺的卻是清水——兩層串起完整的鹽水與蒸餾經濟鏈。由托比亞斯運出的峽鹽、克勞斯的防鏽油與沉鐵淬火室「鹽浴回火」工藝經雲帆商隊直供第 16 層蒸餾棚與鹽工坊；海因茨聽鋼柱回音判讀水位的聲學技法也延伸為第 16 層測脈師敲擊鹽殼裂縫的技藝。第 16 層亦直接延續本層 `flag_f015_cableway_reinforced` 與 `flag_f015_salt_convoy_canyon_route` 狀態旗標。
- **跨層伏筆留白**：本層不替尚未認領的鄰層（F014 / F022 / F033）定稿，僅保留「無名鍛造大師鹽浴銘文」、「雲帆商隊鹽路」與 `@bruceko` 洛緹的「F022 歸途登記表」種子，歡迎未來層主自由接力。

### 歡迎社群接力與 Tier 2 相容擴寫清單
依據 [`lore/CONFLICT_AND_EDIT_POLICY.md`](../../lore/CONFLICT_AND_EDIT_POLICY.md)，本層已進入 **`🔵 審核中 (Review)`** 階段，誠摯歡迎社群審校與 Tier 2 相容擴寫（記得 `@Lun8211`）：
- [x] **跨層聯動（F015 ↔ F016 已對接）**：已與第 16 層（`@roblox01011`）完成鹽業補給、聲學測水與 World Flags 雙向銜接；仍歡迎未來 **F014 / F022 / F033** 層主接力伏筆
- [x] **原創音訊與 MIDI**：已完成四段原創 MIDI＋OGG 實作（見 [`audio.md`](./audio.md)），仍歡迎作曲家提交進階真人樂器演繹或延伸變奏
- [x] **英文翻譯（English Edition）**：已完成 [`README.en.md`](./README.en.md) 與 3D 實機試玩中英雙語切換（`?lang=en`）；歡迎補充日文版（`README.ja.md`）
- [ ] **原創盾牌或酒館短篇**：在 `items/` 或 `rumors/` 補充更多生活玩家視角故事
