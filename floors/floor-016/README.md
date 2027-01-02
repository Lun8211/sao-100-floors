---
floor: 16
name_zh: "第 16 層：濕木雨林與鱷魚王"
name_en: "Floor 16: The Drowned Wetwood and the Crocodile King"
status: "review"
floor_keeper: "@isc777"
pioneer_draft: "@roblox01011"
canon_anchor: false
diameter_km: 8.5
recommended_level: "28-32"
biome: "濕地雨林、深水沼澤與鹽脈露頭"
ai_assisted: true
ai_role: "層主提供雨林、鱷魚王、天氣與聲音構想；AI 協助擴寫、製作 3D 試玩版並整合初稿，已由層主審閱"
human_curator: "@isc777"
human_reviewed: true
---

# 第 16 層：濕木雨林與鱷魚王

> 踏出轉移門，腳下是木板，木板底下是水。樹從水裡長出來，倒下的樹又橫在水上，成了唯一的路。鳥叫得很吵。往北走一段，你會發現牠們不叫了。

**[試玩 3D 版本](../../docs/demos/floor-016/)**：從主城一路走到鱷魚王，中間要先穿過迷根林。另有十六件支線與六種日常活動。

這一層的規則只有一條：**越安靜，越危險。**

## 內容來源

| 內容 | 來源 |
| :--- | :--- |
| 濕地雨林佔全層約九成、六至七成水面深過人頂、樹木倒在水面上 | 層主 @isc777，[Issue #112](https://github.com/waterdolphinkiller/sao-100-floors/issues/112) |
| 鱷魚王琦利克的撕咬與甩尾、鱷魚侍衛、溼地生物士兵 | 層主，同上 |
| 時晴時陰、聲音隨難度從鳥叫變成寂靜、以樹木和水為材質 | 層主，同上 |
| 汲脈鎮、四名 NPC、四個支線、鹽脈、換殼隱者、World Flags | 初稿作者 @roblox01011，[原文存檔](./archive/salt-vein-draft.md) |
| 主線《沉默的雨林》、沉木王沼、三座水閘、蛙兵外型、階段數值 | AI 擴寫，已由層主審閱 |
| [迷根林與情報](./rootmaze.md)、[十二件新委託](./side-quests.md) | 層主指定方向，AI 擴寫，待層主審閱 |
| 區名 Venasaltus Wetwood 與 The Strike Hermit | 《Integral Factor》遊戲版名稱，非原作正典 |

原作沒有描寫第 16 層。考據細節見[考據與異聞錄](./rumors/canon-and-rumors.md)。

## 1. 地圖

直徑 8.5 公里，屬第二幕，鋼鐵可見度約 20%。試玩版把路程壓縮成直徑約 500 公尺的場景。

| 區域 | 位置 | 特徵 |
| :--- | :--- | :--- |
| 汲脈鎮（安全區） | 南側 | 搭在水上的木造主城，中央是鋼骨汲水塔。鎮民蒸餾沼水維生 |
| 濕木雨林 | 全層主體 | 巨樹、泥島、倒木。深水處踩不到底，只能游泳 |
| 濕木哨站（安全區） | 主城東北 | 希婭駐守，補給止血膏 |
| 三座舊水閘 | 雨林西、東、北 | 關閉太久，水排不出去，鱷群的地盤因此越來越大 |
| 鹽脈露頭 | 西側 | 白色鹽丘，換殼隱者的棲地。初稿的鹽原與水脈縮小後保留在這裡 |
| [迷根林](./rootmaze.md) | 北邊鐵閘後面 | 活根纏成的迷宮，五處水潭底下都有獸道，只有一條通到王沼。打倒巡邏隊長才知道是哪一條 |
| 沉木王沼 | 最北端 | 巨根圍成的淺沼，守層 Boss 所在 |

鹽閘迷宮塔立在王沼後方。擊敗琦利克後，才能從王沼進入通往第 17 層的階梯。

**從第 15 層上來的樓梯出口**（AI 擬定，待層主審閱）：`(0.2, 3.2)`。座標是 `(東, 北)`，單位公里，原點為樓層中心。

- 出口是寂靜深沼裡的一座石階亭，在沉木王沼南方約 0.8 公里，鐵閘還擋在它和王沼之間。第一批上來的人一出來就站在全層最安靜的地方，得先往南走到汲脈鎮。
- 位置落在[第 15 層迷宮塔](../floor-015/README.md)（`(0, 3.4)`，半徑 0.36 公里）正上方。
- 換算：[`design-spec.yaml`](./design-spec.yaml) 的原點是汲脈鎮配水廣場，在樓層中心南方 1.2 公里，`z` 向南為正。東 = `x / 1000`，北 = `−(z + 1200) / 1000`。

### 在水裡會發生什麼

- **淺水**：移動變慢。
- **深水**：只能游泳，不能揮劍，也不能彈反。鱷魚在水裡的速度大約是陸上的兩倍。
- **倒木與泥島**：可以站立和戰鬥。沿著倒木走，不下水也能到達每一座水閘。

## 2. 天氣與聲音

陽光與陰天輪流出現。放晴時光束穿過樹冠；轉陰後起霧、下雨，看得見的距離變短。

鳥叫是玩家的警報器。林緣鳥聲密集，越往北、鱷魚越近，叫聲越少。完全聽不到鳥叫時，附近就有東西在看你。擊敗琦利克後，鳥叫才會回來。

完整規格見 [`environment.yaml`](./environment.yaml) 與 [`audio.md`](./audio.md)。

## 3. 任務與人物

- **主線**：[《沉默的雨林》](./quests/quest-silent-rainforest.md)，試玩版已可完整遊玩。
- **支線**：十六件，試玩版全部能玩，見[總表](./side-quests.md)。其中[《最後一桶清水》](./quests/quest-last-barrel.md)、[《濕木林的根脈地圖》](./quests/quest-wetwood-rootmap.md)、[《鹽殼下的假泉》](./quests/quest-false-spring.md)、[《換殼者留下的空殼》](./quests/quest-empty-shell.md)由初稿作者設計，其餘十二件是 AI 擴寫，待層主審閱。

| 人物 | 身分 |
| :--- | :--- |
| [塔莉亞・汲水](./npcs/npc-talia-veinwell.md) | 水務官，主線起點 |
| [希婭・根讀者](./npcs/npc-sia-rootreader.md) | 哨站嚮導，提供水閘情報與止血膏 |
| [巴魯・蒸餾師](./npcs/npc-baru-stillmaker.md) | 蒸餾棚與工坊匠人 |
| [奧倫・鹽秤](./npcs/npc-oren-saltscale.md) | 鹽商，也賣路線情報 |

店鋪與物價沿用[初稿的價目表](./archive/salt-vein-draft.md)，旅店每晚 280／340 Col。

## 4. 怪物與守層 Boss

| 怪物 | 等級 | 行為 |
| :--- | :--- | :--- |
| 沼澤鱷 | 30 | 平時只露出眼睛。咬中會造成流血 |
| 濕地蛙兵 | 31 | 持魚叉與荷葉盾，蹲下蓄力後長距離跳刺 |
| 鱷魚侍衛 | 32 | 直立行走，穿鐵胸甲、持長戟，守在水閘旁 |
| 換殼隱者（菁英） | 32 | 棲息在鹽脈露頭，見[獨立檔案](./field-elite-strike-hermit.md) |

初稿的其他野外怪物仍可使用，見[存檔](./archive/salt-vein-draft.md)第 4 節。

**守層 Boss：[鱷魚王・琦利克](./boss.md)**。五條血，建議 36 人攻略。

## 5. 上下層銜接

- **第 15 層**：布萊恩港的峽鹽與防鏽油供應汲脈鎮。沿用 `flag_f015_cableway_reinforced` 與 `flag_f015_salt_convoy_canyon_route`。
- **第 17 層**：擊敗琦利克後寫入 `flag_f016_water_ledger_to_f017`，與初稿相同，第 17 層不需要修改。
- 初稿的所有 `flag_f016_*` 名稱都沒有變動。

## 6. 系統規則

- 沒有魔法。雨、霧、流血和水閘都有物理原因。
- 高傷招式的前搖至少 0.8 秒，並在地面顯示範圍。
- 轉移結晶可以使用，沒有禁用道具的規則。

## 7. 檔案

| 檔案 | 內容 |
| :--- | :--- |
| [`boss.md`](./boss.md) | 鱷魚王琦利克 |
| [`field-elite-strike-hermit.md`](./field-elite-strike-hermit.md) | 換殼隱者（@roblox01011） |
| [`rootmaze.md`](./rootmaze.md) | 迷根林的地形、巡邏隊與情報規則（AI 擴寫，待層主審閱） |
| [`side-quests.md`](./side-quests.md) | 十六件支線的總表、報酬，以及試玩版的調整（AI 擴寫，待層主審閱） |
| [`daily-life.md`](./daily-life.md) | 日常活動、鎮民作息與沼澤動物（AI 擴寫，待層主審閱） |
| [`design-spec.yaml`](./design-spec.yaml) | 座標、Boss 與技術規格 |
| [`archive/salt-vein-draft.md`](./archive/salt-vein-draft.md) | 初稿全文（@roblox01011） |
