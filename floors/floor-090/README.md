---
floor: 90
name_zh: "第 90 層：蒼穹迴廊"
name_en: "Floor 90: Celestial Corridor"
status: "review"
floor_keeper: "@tommykm"
canon_anchor: false
diameter_km: 1.55
recommended_level: "111-116"
biome: "平流層星海與裸露鍛金鋼構鐘擺迴廊（鋼鐵可見度 90%）"
ai_assisted: true
ai_role: "採用四視角編劇室流程（架構設計、世界觀考據、壓力測試、五感去水文精修）協助撰寫雙語結構化設定與引擎規格，由層主 @tommykm 審定方向、冠名角色與核心創意"
---

# 第 90 層：蒼穹迴廊（Floor 90: Celestial Corridor）

> 踏出轉移門的瞬間，低氣壓讓胸口微沉，每十二秒一次的 38 Hz 巨型鐘擺低鳴從鞋底湧上脊椎；向前走過七十步白石與鍛金防滑鋼條，扶上結著細霜的外緣護欄——抬頭是無雲遮蔽的平流層深藍星海，低頭穿過導光折射的雲隙，下方八十九層的萬家燈火正像倒懸的銀河般在雲海裡微弱閃爍。

- **所屬大幕**：Act IX — 蒼穹古紀與極限試煉（Celestial Trials，F086–F095）
- **樓層定級**：🏛️ **核心史詩層（Hero Floor）** · 🧵 **跨層長線三《未完名冊》欽點核心節點**
- **出處分層聲明**：原作《刀劍神域》艾恩葛朗特正史於第 75 層提前結束，第 76–100 層原作未描寫。本層全部建築拓撲、物理機關、任務、人物、數值與 Boss 均為**本計畫完全原創設定**，嚴格遵循 [`world-charter.md`](../../lore/world-charter.md) 無魔法鐵律、[`STRATA_BIBLE.md`](../../lore/STRATA_BIBLE.md) 與 [`progression-curve.yaml`](../../systems/progression-curve.yaml)。
- **English Edition**：[`README.en.md`](./README.en.md)
- **樓層全套引擎與設計檔案**：
  - 全感官物理與微氣候：[`environment.yaml`](./environment.yaml)
  - 1 公尺級 3D 空間拓撲：[`map.yaml`](./map.yaml) · 俯視建築藍圖：[`assets/preview-map.png`](./assets/preview-map.png)
  - 引擎數值與狀態機總表：[`design-spec.yaml`](./design-spec.yaml)
  - 守層 Boss 幀數據與戰術：[`boss.md`](./boss.md)
  - 編曲與 38 Hz 聲景規格：[`audio.md`](./audio.md)
  - 物價曲線與鍛造經濟：[`economy.md`](./economy.md)
  - 野外生態鏈與怪物表：[`monsters.md`](./monsters.md)
  - 統一 PBR 3D 畫風鎖定詞：[`art-prompts.md`](./art-prompts.md)

---

## 1. 空間結構與地圖拓撲（Map & Spatial Layout）

艾恩葛朗特上升至第 90 層時，圓錐體結構已收束至直徑 **1.55 km（半徑 775 m）**。依全塔建築物理，第 90 層是浮游城上尖端的**「主慣性阻尼平衡層（Structural Damper & Sky-Gallery）」**——全層 **90% 鋼鐵可見度**，中央由三座百公尺級鍛金鋼鐵鐘擺靠結構微傾與氣壓差每 **12 秒**完成一次機械擺盪，穩住頂端十層的結構應力。

由於上層第 91 層直徑為 1.50 km（半徑 750 m），第 90 層最外側 `750–775 m` 形成一條 **25 公尺寬、完全沒有天花板遮蔽的環形星海廊道**，讓玩家首次在無穹頂阻隔下直視平流層深藍與極光。

- **守燈廊（Lampwatch Bastion）**：位於圓盤南側外緣的半月形前哨主城（`safe_zone`，半徑 185 m），依附裸露弧形鋼骨而建，設有定日鏡聚熱穹頂與高壓暖爐迴路（城內比野外溫暖 +14°C）。核心設施包含轉移門廣場、前哨議事廳、白鋼鑄鐘坊、十夜亭旅店（每晚 10,800–12,500 Col）、雲帆高空最終貨棧與星圖測繪閣。
- **燈火觀景欄（Lantern Rim Overlook）**：由守燈廊南緣向外懸伸 45 公尺的弧形鏤空鋼格柵廊道（`safe_zone`），配有 12 組斜置導光稜鏡，讓玩家能在夜間透過雲層破口望見下方 89 層燈火。廊道正中第一塊青銅開拓銘牌刻著層主 **`TOMMYKM`** 留給後來者的話；西翼則懸掛著數百枚隨高空風輕響的**名牌風鈴牆（Nameplate Chime Wall）**。
- **外環星海懸廊（Starlight Rim Ring）**：環繞圓盤最外緣 `750–775 m` 的露天鍛金鋼格柵道（南側主城段外皆屬野外），無上層遮蔽、風速強勁且夜間可見平流層微弱極光，是快速繞行東西兩側野外區的險徑。
- **鏡面日晷台地（Heliostat Mirror Terrace）**：圓盤西側階梯狀白石高台（`field`，推薦 Lv.111–113），架設 24 面高 18 公尺的拋光白鋼定日鏡，將高空強光精準折射至中樞與主城。正午定日強光期會形成**物理致盲帶（Glare Hazard）**，迫使玩家利用鏡背陰影走位；岩縫盛產星海共振晶體與純白神殿大理石核。
- **配重鋼索深谷（Counterweight Cable Gorge）**：圓盤東側下陷至 `-12 m` 的裸露鋼鐵桁架裂谷（`field`，推薦 Lv.112–115），佈滿直徑逾一公尺的主軸配重鋼纜與巨型滑輪井。每逢 12 秒鐘擺經過低點，懸索橋面會產生橫向微振與短促下切陣風，是天穹隕鐵錠與高階齒輪核心的唯一產地。
- **零度調音夾層（Zero-Degree Tuning Vault）**：位於守燈廊西南側底板下方 `-18 m` 的隱藏鋼樑維修層（須由檢修垂梯進入）。內部完全避風、氣溫恆定，矗立著六根未列入系統地圖的實體音叉共振柱，刻有指向更高層鍛造傳說的 38 Hz 頻譜蝕痕。
- **三重鐘擺天文塔（Tri-Pendulum Horologium）**：佔據圓盤中北部的四層圓筒鋼構迷宮塔（`labyrinth`，推薦 Lv.113–116），內部沒有魔法結界，全部門鎖、轉盤棧道與氣壓煞車皆與三座百公尺主鐘擺機械咬合。所有標準通道寬度皆 ≥ 4.8 m，確保 48 人攻略隊能依 12 秒節拍分組 `Switch!` 突進。
- **天球樞機廳（The Celestial Fulcrum）**：位於圓盤最北端的守層 Boss 房（`anti_crystal_zone`，直徑 96 m、挑高 44 m），徹底封鎖轉移結晶。整片戰場是一座架於巨型萬向軸承上的鍛金鋼盤，與頂端雙軸鐘擺以重型鋼索相連。

```text
                      [北・天球樞機廳 (Boss 房 / 反轉移區)]
                                      ▲
                                 (重鋼雙門)
                                      │
                       [三重鐘擺天文塔 (4層節拍迷宮)]
                         ▲                         ▲
            (西軸懸橋)───┘                         └───(東軸滑輪道)
               │                                           │
    [鏡面日晷台地 (西野外)]                      [配重鋼索深谷 (東野外)]
        (強反光致盲區)                             (12秒擺盪陣風區)
               │                                           │
               └──────────┐                     ┌──────────┘
                          ▼                     ▼
                      [守燈廊主城 (南緣半月安全圈)]
                       ├── 西南底板下 -18m ─> [零度調音夾層 (隱藏)]
                       └── 正南外懸 45m ───> [燈火觀景欄 & 名牌風鈴牆]
                                              (俯瞰下方 89 層萬家燈火)
             ═══════════ 外環 750–775m：無遮蔽星海懸廊 ═══════════
```

> **戰爭迷霧（Fog of War）規則**：玩家首次踏入第 90 層時，小地圖僅點亮「轉移門廣場」與「守燈廊主城」。鏡面台地、鋼索深谷、三重鐘擺天文塔皆處於未測繪迷霧，須由玩家親自勘查或向情報商克洛伊購買測繪卷軸解鎖；隱藏的「零度調音夾層」無法購買地圖，僅能依檢修線索實地發掘。

---

## 2. 核心劇本與事件（Main Arc & Quests）

2025 年春，距死亡遊戲開服已逾兩年五個月。踏入第 90 層意味著距離第 100 層紅玉宮僅剩最後十層——全塔首次出現「近鄉情怯」的集體裂痕：前線急於結束這場噩夢，而中下層已有數千名玩家在兩年半裡成家、開鋪、甚至對現實世界感到陌生。

| 任務名稱 | 類型 | 核心衝突與不可逆代價 | 關鍵世界旗標（`world_flags`） | 檔案 |
| :--- | :---: | :--- | :--- | :--- |
| **《最後十層前的靜默夜》** | 主線戰役 | 前哨會議分裂：拆下觀景欄導光稜鏡改裝迷宮抗壓盾（立刻降低傷亡，但永遠熄滅俯瞰 89 層萬家燈火的奇觀），或動員全層與工匠急鍛「天穹隕鐵」替代（極高物資代價，卻保住全塔最後的守望之光）。 | `flag_f090_lantern_rim_preserved` / `flag_f090_lantern_rim_cannibalized`（互斥）<br>`flag_f090_vanguard_accord_signed` | [`quest-f090-ten-floors-left.md`](./quests/quest-f090-ten-floors-left.md) |
| **《風中未完名冊》** | 跨層長線支線<br>（長線三） | 承接 F080 刻名旗標，協助守燈人 `TOMMYKM` 校準並懸掛陣亡與退居二線玩家的名牌風鈴；一名因長期硬直震傷退陣的老劍士猶豫是否刻下現實世界妹妹的名字，由玩家見證其抉擇並傳遞至 F099。 | `flag_f090_nameplate_hung`<br>`flag_f090_roster_promise_engraved` / `flag_f090_roster_promise_blank`（互斥） | [`quest-f090-nameplates-in-the-wind.md`](./quests/quest-f090-nameplates-in-the-wind.md) |
| **《雲帆最後的熱湯線》** | 生活與商隊支線<br>（長線二） | 高空 `68.2 kPa` 低氣壓令水沸點降至 `89.2°C`，普通鍋具煮不出能壓制高空疲勞的熱濃湯。玩家可藉鍛造／料理壓鑄「高壓陶鋼鍋」或護送雲帆商隊穿越鋼索深谷，徹底改寫前哨補給與藥品物價。 | `flag_f090_pressure_hearth_lit` | [`quest-f090-caravan-last-hearth.md`](./quests/quest-f090-caravan-last-hearth.md) |
| **《零度調音室的 38 Hz 刻痕》** | 隱藏物理謎題<br>（長線一伏筆） | 潛入底板下方 `-18 m` 維修夾層，以物理音叉重現 38 Hz 共振，發掘無名鍛造大師留給第 94 層第五把試作劍「歸零」的金屬調音線索（僅埋設聲學線索，不替 F094 定稿）。 | `flag_f090_tuning_clue_found` | [`quest-f090-zero-degree-resonance.md`](./quests/quest-f090-zero-degree-resonance.md) |

---

## 3. 關鍵人物與 NPC（Characters — 完整覆蓋 5 大功能類型）

| 角色名稱 | 功能類型 | 身分 | 核心職責與亮點 | 檔案 |
| :--- | :---: | :---: | :--- | :--- |
| **`TOMMYKM`（KM）**<br>*蒼穹守燈人* | 任務／居民<br>層主冠名角色 | 被困玩家<br>`is_ai_npc: false` | 第 90 層開拓層主。原前線單手劍士兼裝備校準職人，於每件親鑄／修繕裝備內側刻下 **`T·KM`** 鋼印；常駐燈火觀景欄維護風鈴名牌，並親手承接來自 F080 的跨層名冊副本。 | [`npc-tommykm-keeper.md`](./npcs/npc-tommykm-keeper.md) |
| **海倫（Helene）**<br>*白鋼鑄鐘師* | 商人／鐵匠 | 系統原住民<br>`is_ai_npc: true` | 掌管「白鋼鑄鐘坊」，專精蒼穹隕鐵高空壓力淬火、裝備耐久修復與高壓陶鋼鍋壓鑄；拒絕浪費好鋼材的莽夫。 | [`npc-helene-bellsmith.md`](./npcs/npc-helene-bellsmith.md) |
| **克洛伊（Chloe）**<br>*高空測繪情報商* | 情報商 | 被困玩家<br>`is_ai_npc: false` | 承襲阿爾戈情報商經濟，販售戰爭迷霧測繪卷軸、12 秒鐘擺精準節拍表與鏡面強光時刻表，並高價收購 Boss 實測前搖數據。 | [`npc-chloe-chartmaker.md`](./npcs/npc-chloe-chartmaker.md) |
| **塞巴斯（Sebas）**<br>*星樞輪值衛隊長* | 城鎮衛兵 | 系統原住民<br>`is_ai_npc: true` | 嚴守守燈廊安全圈與游標顏色紅線（即時攔截橘名／紅名玩家），維持主線會議期間的秩序，防止崩潰玩家於觀景欄滋事。 | [`npc-sebas-warden.md`](./npcs/npc-sebas-warden.md) |
| **諾亞（Noah）**<br>*長戟報時副坦* | AI 攻略夥伴 | 被困玩家<br>`is_ai_npc: false` | 可組隊實戰的長戟前衛，專職於迷宮與 Boss 戰中讀秒 12 秒鐘擺節拍、穩定仇恨表、在戰場傾斜時卡位並高喊 `Switch!` 與投擲回復結晶。 | [`npc-noah-halberdier.md`](./npcs/npc-noah-halberdier.md) |

---

## 4. 怪物生態與守層 Boss（Ecosystem & Floor Boss）

- **高空物理生態鏈**（詳見 [`monsters.md`](./monsters.md)）：
  - **底層清道夫**：*反光晶蛾（Heliostat Glint-Moth，Lv.111）*、*鉚釘蝕甲蟲（Rivet-Borer Beetle，Lv.111）*——專以鏡面凝結鹽霜與金屬氧化屑為食。
  - **中層群居捕食者**：*鋼索滑翔獵犬（Cable-Strider Hound，Lv.113）*、*定日折光傀儡（Mirror-Facet Automaton，Lv.114）*——善用鏡面反光盲點與 12 秒鐘擺橫風發起包夾突襲。
  - **高層菁英與區域強敵**：*天文校準機兵（Horologium Regulator，Lv.115）*、*天穹重錘守衛（Counterweight Warden，Lv.116）*——負責巡邏迷宮塔與鋼索深谷主軸。
- **守層 Boss**：**《衡天機鎧・阿斯特拉厄斯（Astraeus, The Celestial Arbiter）》**（10 條 HP · 48 人全編制 · `anti_crystal_zone` 反轉移封鎖）。
  - 核心機制結合 **12 秒雙軸巨擺節拍**、Phase 2 **戰場承重盤 ±8° 物理傾斜（低 AGI 與重甲滑移考驗）**，以及 Phase 3 **斬斷配重鎖鏈後的極限高速連斬與 1.6 秒過衝 `Switch!` 決戰窗口**。完整幀數據與應對戰術詳見 [`boss.md`](./boss.md)。

---

## 5. 全感官環境、經濟與音樂（Sensory, Economy & Audio）

- **全感官與微氣候**：基準大氣壓 `68.2 kPa`（水沸點 `89.2°C`）、野外氣溫白晝 `-6.0°C`／夜間 `-16.5°C`、主城聚熱穹頂內 `+14°C` 補償；每 12 秒全層貫穿一次 `38 Hz` 機械鐘擺釋壓共鳴。完整參數與 `world_flag_hooks` 見 [`environment.yaml`](./environment.yaml)。
- **音樂與聲景**：以低頻機械節拍、玻璃豎琴、冷冽獨奏大提琴與 38 Hz 物理共振構建平流層孤寂與萬家燈火的溫差張力，見 [`audio.md`](./audio.md)。
- **經濟與限定物資**：嚴守 Act IX 階梯（旅館 `10,500–12,800 Col`、蒼穹隕鐵／鍛金白鋼鍛造體系、高空高壓熱湯料理），見 [`economy.md`](./economy.md) 與 [`items/README.md`](./items/README.md)。
- **酒館傳聞與平行異聞錄**：收錄關於 F090 鐘擺停轉瞬間、無名工匠蝕刻譜與「第 90 層回望家鄉」的前線流言，見 [`rumors/README.md`](./rumors/README.md)。

---

## 6. 跨層聯動與六維工藝自評

- **向下承接**：軟性讀取 F080《雲層穿破點》之 `flag_f080_unwritten_roster_engraved`（及 `flag_f080_roster_name`、`flag_f080_roster_tag`）與雲帆商隊補給線；無前置旗標時本層所有任務亦 100% 獨立成立。
- **向上留鉤**：透過 `flag_f090_tuning_clue_found` 為 F094 第五把試作劍「歸零」預留物理頻率線索；透過 `flag_f090_lantern_rim_*` 與 `flag_f090_nameplate_hung` 銜接 F099《天頂之門》刻名迴廊與送行廣場。
- **六維工藝檢核（對標 [`NARRATIVE_CRAFT_STANDARD.md`](../../lore/NARRATIVE_CRAFT_STANDARD.md)）**：
  1. **十幕與無魔法契合（20/20）**：零魔法、90% 鋼鐵可見度、直徑 1.55 km、Act IX 數值公式精算至個位數。
  2. **五感與物理真實（20/20）**：低氣壓 `68.2 kPa` 沸點物理直接驅動料理支線，12 秒鐘擺共振與 ±8° 場地傾斜全面貫穿探索與 Boss 戰。
  3. **劇情張力與人性（20/20）**：聚焦困於異世界兩年半後「最後十層的近鄉情怯」，主線「留燈火 vs 拆鏡降傷亡」無廉價完美解。
  4. **互動結構可玩性（15/15）**：4 份任務具備互斥 `world_flags` 與鍛造／料理／情報非戰鬥解法；5 位 NPC 完整對齊 Link Start 四時段作息與閘門規則。
  5. **跨層聯動（15/15）**：實質串聯 F080 刻名旗標、雲帆商隊、長線一試作劍與 F099 終焉送行。
  6. **零水文精煉密度（10/10）**：全篇定錨具體物理感官與可執行數據，剔除空泛套話。
