---
floor: 15
name_zh: "第 15 層：潮汐鹽峽與懸索渡口"
name_en: "Floor 15: Tidal Salt-Fjord & Cable Crossings"
status: "review"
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
| **AI NPC 人格卡（5 張）** | [`測潮人・海因茨（層主代表）`](./npcs/npc-heinz-tide-listener.md) · [`渡口鐵索匠・瑪爾塔`](./npcs/npc-marta-cable-master.md) · [`雲帆商隊鹽官・托比亞斯`](./npcs/npc-tobias-salt-factor.md) · [`防鏽鐵匠・克勞斯`](./npcs/npc-klaus-brine-smith.md) · [`避潮石龕巡查員・洛緹（@bruceko）`](./npcs/npc-lotti-niche-keeper.md) | 2 位被困玩家 × 3 位系統原住民 NPC，全數通過 Link Start 引擎 5/5 載入、邊界與全時段作息檢驗 |
| **專屬物產（6 件）** | [`LA 碎潮曲刃`](./items/item-f015-tide-cleaver-falchion.md) · [`粗麻防滑縛鞋`](./items/item-f015-hemp-cleat-boots.md) · [`礁霧防潮大衣`](./items/item-f015-brine-mist-coat.md) · [`鹽浴防鏽油`](./items/item-f015-salt-bath-oil.md) · [`煙燻峽鹽魚排`](./items/item-f015-smoked-fjord-fillet.md) · [`潮汐刻度尺`](./items/item-f015-tide-gauge-dial.md) | 全數對齊 Act II 高碳精鋼與經濟曲線，純物理特化無魔法 |
| **異聞與藍圖** | [`潮痕亭酒館異聞錄`](./rumors/tavern-rumors-tidemark-inn.md) · [`平面圖`](./assets/floor-015-map.svg) · [`潮汐剖面圖`](./assets/floor-015-tide-cross-section.svg) · [`Boss 戰術圖`](./assets/floor-015-boss-arena.svg) | 3 則酒館平行傳聞＋3 張輕量原創建築藍圖 SVG |
| **原創配樂（4 組 MIDI+OGG）** | [`主城`](./audio/01-brinehold-town.ogg) · [`野外雙態`](./audio/02-crustflat-tide-field.ogg) · [`海閘迷宮`](./audio/03-sunken-sluice-labyrinth.ogg) · [`Boss 三階段`](./audio/04-crassus-tide-breaker.ogg)（詳見 [`audio.md`](./audio.md)） | 全原創 CC BY-SA 4.0 樂譜與立體聲試聽檔（貫穿統一潮鐘動機） |
| **3D 實機試玩（Three.js PBR）** | [`第 15 層完整 3D 可探索世界`](../../docs/demos/floor-015/index.html)（[中文 ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/) / [EN ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/?lang=en)） · [`克萊斯 Boss 決戰廳`](../../docs/demos/floor-015/boss.html) | 全數接軌全服共用模組：`shared/link-start-login.js`、`aincrad-lighting.js` 4× MSAA Contact AO、11 骨骼 `.glb` 與 `sao-vfx.js`；含全層 12 大區域、18m 動態潮汐、650m 懸索吊籠、5 位 NPC 與 5 條聯動任務（含 `@bruceko` 洛緹）、5 種怪物戰鬥、InstancedMesh 合批＋三段畫質／FPS 優化、手機觸控搖桿與中英雙語切換 |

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

### 周邊聚落與據點
- **東岸採鹽村・索爾特崖（Saltledge）**：懸崖東側 1.8 km，沿岩壁層疊而建的木石村落，以退潮刮鹽、醃製[`煙燻峽鹽魚排`](./items/item-f015-smoked-fjord-fillet.md)、鞣製[`礁霧韌革防潮大衣`](./items/item-f015-brine-mist-coat.md)為業，也是跨層物流商盟 **《雲帆商隊》** 往返第 8 層與第 22 層之間的鹽業中繼倉。
- **北岬避潮前哨・錨石站（Anchorpost）**：峽灣北段距離迷宮入口 1.4 km 的半山腰岩窟聚落（海拔 `+22 m`，高於滿潮海面 4 m），攻略組在滿潮期整補、等候低潮窗口衝入迷宮塔的前線基地。

### 野外區域
- **白殼鹽灘（Crustflat，中央底谷，南北長約 4.2 km）**：僅在 4 小時低潮期開放。表層為 3–5 cm 結晶鹽殼（`friction: 0.68`），踩裂後露出半液態黑鹽泥（`friction: 0.34`）；貫穿鹽灘的古石板路因長期浸水長滿鹽苔（`friction: 0.24`），劍技突進極易滑過頭。兩側崖壁每隔 400 m 設有海拔 `+20 m` 的鐵梯「避潮石龕」，供錯算時間的隊伍緊急攀爬避難。
- **鋼柱潮穴（Rivet-Pillar Hollow，底谷中段最深處）**：最低潮才會乾涸的海蝕岩洞，是觀測上／下層鋼鐵支撐柱與採集「風蝕精鋼」富礦脈的核心地點，同時盤踞高危伏擊怪。
- **東岸斷崖棧道（Cliffline Walk，東側 3.1 km）**：滿潮期免搭吊籠繞行北上的險峻崖路，由木棧道與四座窄鐵索橋串聯，海風側吹時橋身顯著擺動，重甲與雙手巨兵器在橋面施展受限。
- **海霧鹽沼（Brine-Mist Fen，西南方 2.3 km）**：潮水退不淨的鹹水濕地，常年覆蓋鹹濕白霧（能見度 18–30 m），盛產「沼澤韌革」與「高空水晶砂」。

### 迷宮區與隱藏區域
- **迷宮區：沉潮海閘塔（Sunken Sluice Labyrinth，極北端 3.4 km）**：嵌在峽灣北端斷崖內的巨型灰石與防鏽鋼複合水閘塔。底層入口只有在低潮 4 小時露出海面；內部走廊寬 `4.0–5.5 m`（預留多人 `Switch` 交錯空間），滿牆水垢與銅製水位標尺。攻略隊必須在中層操作三座鏈條絞盤，將高處蓄水池放水注入平衡槽，才能靠物理配重抬起通往頂層乾廳與 Boss 房海閘的青銅重門。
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

五位常駐角色皆已建立完整 AI 人格卡（含 `daily_routine`、知識邊界與旗標動態回饋）：

- **[`測潮人・海因茨（Heinz）`](./npcs/npc-heinz-tide-listener.md)** — 被困生活玩家（層主 `@Lun8211` 代表角色）。現實原為因眼疾退休的船舶工程師，靠聽 `68 Hz → 132 Hz` 鋼柱共鳴精準報時，駐守鐘樓南階與酒館潮痕亭。
- **[`渡口鐵索匠・瑪爾塔（Marta）`](./npcs/npc-marta-cable-master.md)** — 系統原住民技師。掌管東緣主懸索渡口 6 具吊籠，死守「超重不發、強風停駛、斷股必檢」三條紅線。
- **[`雲帆商隊鹽官・托比亞斯（Tobias）`](./npcs/npc-tobias-salt-factor.md)** — 跨層商盟生活玩家。串聯 F008 嵐台鎮麵粉與本層峽鹽／煙燻魚排，扛起東岸採鹽村數十名低等生活玩家的生計。
- **[`防鏽鐵匠・克勞斯（Klaus）`](./npcs/npc-klaus-brine-smith.md)** — 系統原住民鍛造師。鹽崖鍛造街老師傅，專精高碳「風蝕精鋼」與失傳的鹽浴回火抗鏽工藝。
- **[`避潮石龕巡查員・洛緹（Lotti）`](./npcs/npc-lotti-niche-keeper.md)** — 系統原住民巡查員（Tier 2 社群共創 · `@bruceko`，專屬支線見 [`quest-tide-niche-keeper.md`](./quests/quest-tide-niche-keeper.md)）。常駐索橋鎮南側崖壁巡查小屋，以刻號黃銅牌管理各座避潮石龕退路，與瑪爾塔合稱「峽谷的兩條退路」。

---

## 4. 怪物生態與守層 Boss（Ecosystem & Floor Boss）

所有野外與迷宮怪物皆嚴格圍繞潮汐、鹽結晶與懸崖物理環境演化，無任何元素魔法：

| 區域 | 怪物名稱 | 等級 | 生態角色與物理特徵 | 主要掉落（對齊 Act II） |
| :--- | :--- | :---: | :--- | :--- |
| 白殼鹽灘 | **鹽殼寄居蟹（Brine-Crust Hermit）** | 26 | 低潮偽裝成鹽晶塊伏擊；厚甲抗斬擊，弱點為打擊破殼與突刺螯縫 | 結晶鹽甲片、鮮蟹肉 |
| 海霧鹽沼 | **礁霧蜥（Reef-Mist Monitor）** | 27 | 體表分泌黏滑鹹液將地面摩擦驟降至 `0.22`，甩尾噴出鹹泥造成純物理暫時致盲 | 沼澤韌革、鹽沼膽油 |
| 東岸斷崖棧道 | **斷崖索翼鶚（Cable-Osprey）** | 28 | 盤踞鐵索塔頂，藉側風俯衝拉扯過橋玩家的肩甲與斗篷製造失衡 | 鶚羽、高韌腱索 |
| 鋼柱潮穴 | **潮穴巨螯蝦（Tide-Hollow Lobster）** | 29 | 盤踞退潮水窪，靠彈尾擊水製造直線高壓水柱衝退對手；甲殼含礦砂極堅硬 | 風蝕精鋼碎塊、厚甲鉗片 |
| 沉潮海閘塔 | **海閘重裝蟹衛（Sluice Armored Guard）** | 30（菁英） | 守衛中層配重絞盤；雙螯併攏格擋正面斬擊，需隊友側面 `Switch` 攻擊背甲縫隙 | 風蝕精鋼錠、青銅齒輪軸芯 |

- **守層 Boss**：**斷潮重螯・克萊斯（Crassus the Tide-Breaker）**——盤踞沉潮海閘塔頂層圓形海蝕石閘廳（Ø 48 m）的 5 血條巨型甲殼海獸，戰鬥橫跨「退潮鹽灘 → 湧潮齊膝 → 滿潮孤柱」三段水位劇變，詳見 [`boss.md`](./boss.md)。

---

## 5. 全感官環境與音樂（Sensory Environment & Audio）

- 全感官物理、潮汐週期與 3D／Boss 機讀規格：見 [`environment.yaml`](./environment.yaml)
- 城鎮／野外雙態／海閘迷宮／Boss 戰配樂與音效規格：見 [`audio.md`](./audio.md)

---

## 6. 上下層雙向銜接與社群接力清單

### 上下層銜接（承下啟上）
- **啟向第 16 層 [`《鹽脈濕木與換殼隱者》`](../floor-016/README.md)（`@roblox01011` · 雙向已對接）**：本層布萊恩港坐擁 18 公尺漲落的龐大鹹水，而上層汲脈鎮最稀缺的卻是清水——兩層串起完整的鹽水與蒸餾經濟鏈。由托比亞斯運出的峽鹽、克勞斯的防鏽油與沉鐵淬火室「鹽浴回火」工藝經雲帆商隊直供第 16 層蒸餾棚與鹽工坊；海因茨聽鋼柱回音判讀水位的聲學技法也延伸為第 16 層測脈師敲擊鹽殼裂縫的技藝。第 16 層亦直接延續本層 `flag_f015_cableway_reinforced` 與 `flag_f015_salt_convoy_canyon_route` 狀態旗標。
- **跨層伏筆留白**：本層不替尚未認領的鄰層（F014 / F022 / F033）定稿，僅保留「無名鍛造大師鹽浴銘文」、「雲帆商隊鹽路」與 `@bruceko` 洛緹的「F022 歸途登記表」種子，歡迎未來層主自由接力。

### 歡迎社群接力與 Tier 2 相容擴寫清單
依據 [`lore/CONFLICT_AND_EDIT_POLICY.md`](../../lore/CONFLICT_AND_EDIT_POLICY.md)，本層已進入 **`🔵 審核中 (Review)`** 階段，誠摯歡迎社群審校與 Tier 2 相容擴寫（記得 `@Lun8211`）：
- [x] **跨層聯動（F015 ↔ F016 已對接）**：已與第 16 層（`@roblox01011`）完成鹽業補給、聲學測水與 World Flags 雙向銜接；仍歡迎未來 **F014 / F022 / F033** 層主接力伏筆
- [x] **原創音訊與 MIDI**：已完成四段原創 MIDI＋OGG 實作（見 [`audio.md`](./audio.md)），仍歡迎作曲家提交進階真人樂器演繹或延伸變奏
- [x] **英文翻譯（English Edition）**：已完成 [`README.en.md`](./README.en.md) 與 3D 實機試玩中英雙語切換（`?lang=en`）；歡迎補充日文版（`README.ja.md`）
- [ ] **原創盾牌或酒館短篇**：在 `items/` 或 `rumors/` 補充更多生活玩家視角故事
