# 🎨 全服公開素材庫 · UI、視覺、地圖與 3D 資產

> 本目錄管理跨樓層共用的**3D 角色／武器 `.glb`、CC0 攝影掃描 PBR 貼圖庫、天空 HDRI、共用引擎模組與資產索引**（單層專屬小圖可放在 `floors/floor-XXX/assets/`）。
>
> 📜 機器可讀完整索引請見：**[`assets/models/manifest.yaml`](./models/manifest.yaml)**

---

## 第一層系統選單 UI

[![第一層系統選單預覽，六個浮動導覽按鈕與設定面板](./aincrad-ui.jpg)](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-ui/)

**[下載 ZIP](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-ui/aincrad-ui.zip)** · [互動預覽](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-ui/) · [開發文件](../docs/shared/aincrad-ui/README.md) · [原始碼](../docs/shared/aincrad-ui/) · [MIT 授權](../LICENSE-CODE)

六個浮動導覽按鈕、設定面板、畫質選擇、開關與音量滑桿，使用原生 HTML、CSS 和 JavaScript。解壓後直接開啟 `preview.html` 即可試用。設計者可從 `icons/` 取用 19 個獨立 SVG 圖示，開發者可直接引用 `menu.css` 與 `menu.js`。無須下載 3D 場景。

## 🚀 現有全服共用公開 3D 資產（第 2～100 層 Demo 可直接引用！）

所有位於 `docs/demos/floor-XXX/` 的樓層實機展示，**不需要重複上傳二進位檔**，直接透過相對路徑 `../floor-001/...` 即可零門檻共用以下已優化完成的公開資源：

### 1. 角色、NPC、怪物與冷兵器（10 款靜態 360° PBR `.glb`＋46 骨動作庫 `player-run.glb`，共 22 款主體／38 個含 `_lite`・`_phone` 檔）
- **授權**：`CC BY-SA 4.0`（本計畫非營利原創同人 3D 資產，Meshopt + 1K WebP PBR 壓縮）
- **目錄**：[`docs/demos/floor-001/models/`](../docs/demos/floor-001/models/manifest.json)（另含 46 骨角色 `player-run.glb` 及各角色／武器之 `_lite`／`_phone` 輕量版，加上 §1.5 共 11 款建築＝**22 款主體、38 個 `.glb` 檔案**）

| 資產檔名 | 角色／武器 | 壓縮後大小 | 建議身高／長度 | 說明 |
| :--- | :--- | :---: | :---: | :--- |
| `player_swordsman.glb` | 桐人（玩家主角） | 1.41 MB | `1.74 m` | 360° PBR 黑衣劍士，支援 GPU 11 骨真實膝蓋步態 |
| `ally_rapier_fencer.glb` | 亞絲娜（細劍攻略夥伴） | 1.85 MB | `1.64 m` | 360° PBR 細劍士，支援 Switch 隊友與 NPC 動作 |
| `npc_argo.glb` | **情報販「老鼠」阿爾戈** | 932 KB | `1.58 m` | 兜帽披風情報商 NPC（全百層皆可複用！） |
| `npc_blacksmith.glb` | **城鎮鐵匠大叔 NPC** | 910 KB | `1.78 m` | 皮革圍裙與工具袋鍛造師 NPC（全百層皆可複用！） |
| `boss_illfang.glb` | 狗頭人領主・伊爾方 | 2.79 MB | `4.55 m` | 第 1 層 Boss（含 `emissiveMap` 發光雙眼） |
| `minion_kobold_sentinel.glb` | 廢墟狗頭人哨兵 | 2.34 MB | `2.65 m` | 迷宮雜兵／前線小怪參考模型 |
| `weapon_straight_sword.glb` | 新手單手直劍 | 446 KB | `1.18 m` | 玩家單手直劍（可配劍鞘背掛或手握） |
| `weapon_rapier.glb` | 精鋼細劍 | 476 KB | `1.25 m` | 細劍士主武器 |
| `weapon_bone_axe.glb` | 伊爾方巨型骨斧 | 1.09 MB | `3.85 m` | Boss 一階段重型斧兵器 |
| `weapon_nodachi.glb` | 伊爾方雙手野太刀 | 373 KB | `4.15 m` | Boss 二階段（第 10 層和風樓層亦可參考） |

### 1.5 🏰 中世紀歐式主城＆市集 3D 建築套組（11 個全雕花 PBR `.glb`，第 1～75 層皆可直接複用！）
- **授權**：`CC BY-SA 4.0`（1K WebP Albedo + Normal + MetallicRoughness + `EXT_meshopt_compression`）
- **目錄**：`docs/demos/floor-001/models/env/`（搭配共用快取載入器 `../floor-001/env-model-loader.js`，單次下載多處實例複用！）

| 資產檔名 | 建築／市集物件 | 壓縮後大小 | 建議尺度 | 適用樓層 |
| :--- | :--- | :---: | :---: | :--- |
| `env_black_iron_palace.glb` | 哥德式黑鐵宮（玫瑰花窗＋穹頂尖塔） | ~2.9 MB | 高 `34 m` | F001 主城地標 |
| `env_south_gatehouse.glb` | 雙圓塔紅頂中世紀南城門樓（開放拱門） | ~1.5 MB | 高 `16 m` | F001–F075 城門 |
| `env_tudor_shop_red.glb` | 紅陶瓦都鐸半木商店屋 A（紅布棚＋店招） | ~1.8 MB | 高 `11.5 m` | F001–F075 主城街景 |
| `env_tudor_tavern_blue.glb` | 藍石板瓦三層八角都鐸酒館 B（凸窗＋木桶） | ~2.1 MB | 高 `13.5 m` | F001–F075 主城酒館 |
| `env_clocktower.glb` | 中世紀歐式石造大鐘樓 | ~1.3 MB | 高 `28 m` | F001–F075 天際線地標 |
| `env_labyrinth_tower.glb` | 哥德多層石造迷宮之塔 | ~2.2 MB | 高 `60 m` | F001–F075 迷宮區入口 |
| `env_fountain.glb` | 巴洛克三層獅鷲雕花噴水池 | ~1.6 MB | 高 `4.8 m` | F001–F075 廣場中心 |
| `env_gothic_brazier.glb` | 哥德雕花鍛鐵火盆（可配 GLSL 動態火焰） | ~2.6 MB | 高 `2.6 m` | F001–F099 殿堂與 Boss 房 |
| `env_bench_planter.glb` | 鍛鐵捲花橡木長椅＋雕刻石花槽 | ~1.8 MB | 寬 `3.4 m` | F001–F075 廣場休憩區 |
| `env_market_cart.glb` | 藍白條紋麵包／雜貨市集推車 | ~1.6 MB | 高 `2.9 m` | F001–F075 市集街區 |
| `env_blacksmith_stall.glb` | 紅棚鐵匠鍛造與武器攤（含鐵砧武器架） | ~1.5 MB | 高 `3.4 m` | F001–F075 武器鍛造區 |

<!-- SHARED_3D_LIBRARY_V2_START -->
### 1.8 🧊 全服擴充 3D PBR 共用模型庫（48 款跨層 `.glb` ＋ 配色與預覽圖鑑，第 1～100 層即插即用！）
- **授權**：`CC BY-SA 4.0`（除第 24 層四隻怪物、動漫風角色／武器組與兩位動漫風 NPC（`art_style: anime-stylized`）外，採用 1K WebP 全彩 `BaseColor + Normal + MetallicRoughness` ＋ `EXT_meshopt_compression`，總體積僅 **88.96 MB**，單檔全數 ≤ 3 MB）
- **目錄與完整視覺圖鑑**：[`docs/shared/models/README.md`](../docs/shared/models/README.md) · 機器可讀索引：[`docs/shared/models/manifest.json`](../docs/shared/models/manifest.json)
- **在任何 `docs/demos/floor-XXX/` 中引用路徑**：`../../shared/models/<分類>/<檔名>.glb`（搭配 `../../shared/models/rig-loader.js` 的 `getSmartGltfLoader()`；`../floor-001/glb-rig-loader.js` 為向下兼容轉接層）

#### 可操作玩家角色（4 款）與第 24 層配套武器

第 24 層預設載入角色，動作由樓層程式控制。其他樓層可用 GLTFLoader 載入下表檔案，路徑以 `../../shared/models/` 開頭（`hero_kirito_floor001.glb` 啟用了 `EXT_meshopt_compression` 與 `EXT_texture_webp`，請使用 `getSmartGltfLoader()` 載入）。

| 預覽 | 模型 | 遠距版 | 全身設定圖 | 三角面 |
|---|---|---|---|---:|
| <img src="../docs/shared/models/previews/hero_kirito_floor001.webp" width="84" alt="桐人（第 1 層進入狀態）"> | [桐人（第 1 層進入狀態）](../docs/shared/models/players/hero_kirito_floor001.glb) | [低面數](../docs/shared/models/players/hero_kirito_floor001_low.glb) | [多角度檢視](../docs/shared/models/previews/hero_kirito_floor001_sheet.webp) | 32,500 |
| <img src="../docs/shared/models/previews/hero_kirito.webp" width="84" alt="桐人"> | [桐人](../docs/shared/models/players/hero_kirito.glb) | [低面數](../docs/shared/models/players/hero_kirito_low.glb) | [設定圖](../docs/shared/models/previews/hero_kirito_sheet.webp) | 32,223 |
| <img src="../docs/shared/models/previews/hero_asuna.webp" width="84" alt="亞絲娜"> | [亞絲娜](../docs/shared/models/players/hero_asuna.glb) | [低面數](../docs/shared/models/players/hero_asuna_low.glb) | [設定圖](../docs/shared/models/previews/hero_asuna_sheet.webp) | 30,623 |
| <img src="../docs/shared/models/previews/hero_yuuki.webp" width="84" alt="優希"> | [優希](../docs/shared/models/players/hero_yuuki.glb) | [低面數](../docs/shared/models/players/hero_yuuki_low.glb) | [設定圖](../docs/shared/models/previews/hero_yuuki_sheet.webp) | 31,209 |
| <img src="../docs/shared/models/previews/arms.webp" width="84" alt="桐人與亞絲娜武器組"> | [桐人與亞絲娜武器組](../docs/shared/models/weapons/arms.glb) | — | — | 3,096 |
| <img src="../docs/shared/models/previews/arms_yuuki.webp" width="84" alt="優希武器組"> | [優希武器組](../docs/shared/models/weapons/arms_yuuki.glb) | — | — | 1,750 |

> 本區 6 筆條目於清冊標記 `art_style: "anime-stylized"`，屬動漫風可選風格變體，與主線 7.2–7.5 頭身日系半寫實 PBR 角色（`player_swordsman.glb`、`ally_rapier_fencer.glb`）並存。其中 **`hero_kirito_floor001.glb` 為桐人「第 1 層進入狀態」初期冒險者造型**（無黑風衣／無披風，深灰藍圓領長袖＋銀白半身輕胸甲＋棕色斜跨胸帶與圓角銀扣＋背部對稱雙腰包銀暗扣＋露指手套＋翻口長靴；4K PBR 烘焙母版降採樣 3 通道 WebP + Meshopt 壓縮，靜態未綁骨可接 `rig-loader.js` GPU 11 骨自動綁骨，詳見 [`docs/shared/models/README.md`](../docs/shared/models/README.md#桐人第-1-層進入狀態初期冒險者說明與特點)）。優希為跨篇致敬（Mother's Rosario），屬第 24 層選用造型，與艾恩葛朗特正史時間線區隔。兩組武器歸在本表，不計入下方「經典風格武器與重盾」。

#### 1. 全服通用 NPC 角色（9 款）

| 預覽 | 資產路徑（相對 `docs/shared/models/`） | 名稱 | 大小 | 建議尺度 | 色彩與材質（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :--- |
| <img src="../docs/shared/models/previews/npc_assault_light_knight.webp" width="64" alt="攻略組制式輕甲騎士 NPC"> | `npcs/npc_assault_light_knight.glb` | **攻略組制式輕甲騎士 NPC** | 2622 KB | `1.76 m` | 深海軍藍披風與罩袍、亮銀鍛鋼肩甲與胸鎧、深棕皮革腰帶與長靴（`#262935` `#583926` `#989796` `#787878`） |
| <img src="../docs/shared/models/previews/npc_female_blacksmith_classic.webp" width="64" alt="城鎮女性鍛造師／工匠 NPC"> | `npcs/npc_female_blacksmith_classic.glb` | **城鎮女性鍛造師／工匠 NPC** | 2528 KB | `1.64 m` | 栗棕色長髮、米白襯衫與圍裙、森林綠束腰馬甲、深棕皮靴（`#998977` `#593827` `#26252B` `#C68B76`） |
| <img src="../docs/shared/models/previews/npc_female_blacksmith_lisbeth.webp" width="64" alt="莉茲貝特風格女性鍛造師 NPC（主城武器工坊）"> | `npcs/npc_female_blacksmith_lisbeth.glb` | **莉茲貝特風格女性鍛造師 NPC（主城武器工坊）** | 2535 KB | `1.62 m` | 櫻花粉短髮、潔白蓬袖上衣、深棕皮革鍛造圍裙與金屬扣環、黑棕工坊短靴（`#391809` `#B5765B` `#59321B` `#BBAA94`） |
| <img src="../docs/shared/models/previews/npc_kob_shield_guard.webp" width="64" alt="攻略組白紅騎士團盾衛 NPC（血盟騎士團風格）"> | `npcs/npc_kob_shield_guard.glb` | **攻略組白紅騎士團盾衛 NPC（血盟騎士團風格）** | 2558 KB | `1.8 m` | 純白聖騎士板甲與長袍、緋紅十字紋飾與滾邊、亮銀重盾與鋼製護手（`#E6D9C8` `#989596` `#660707` `#3A2319`） |
| <img src="../docs/shared/models/previews/npc_potion_crystal_merchant.webp" width="64" alt="藥水＆結晶道具商人 NPC（每層主城道具店通用）"> | `npcs/npc_potion_crystal_merchant.glb` | **藥水＆結晶道具商人 NPC（每層主城道具店通用）** | 2525 KB | `1.7 m` | 暖棕皮革與布袍、腰間翠綠／冰藍藥水瓶與結晶掛飾、黃銅扣具（`#0C2932` `#473419` `#291608` `#29444A`） |
| <img src="../docs/shared/models/previews/npc_intel_ranger.webp" width="64" alt="情報游俠 NPC（偵察與迷宮情報商）"> | `npcs/npc_intel_ranger.glb` | **情報游俠 NPC（偵察與迷宮情報商）** | 2379 KB | `1.72 m` | 深橄欖綠／灰褐兜帽斗篷、深棕輕革護甲與收納袋、暗鋼配件（`#482918` `#564935` `#797457` `#988B73`） |
| <img src="../docs/shared/models/previews/npc_town_gate_guard.webp" width="64" alt="主城城門衛兵 NPC"> | `npcs/npc_town_gate_guard.glb` | **主城城門衛兵 NPC** | 701 KB | `1.82 m` | 銀灰鍛鐵頭盔與胸甲、深藍／深紅城邦罩衣、黑褐皮革長靴與長戟配件（`#470A18` `#583628` `#170C09` `#795746`） |
| <img src="../docs/shared/models/previews/npc_blacksmith_marla.webp" width="64" alt="鐵匠 Marla（動漫風格）"> | `npcs/npc_blacksmith_marla.glb` | **鐵匠 Marla（動漫風格）** | 2446 KB | `1.59 m` | 粉紅短髮、米白蓬袖上衣、紅色束腰裙與金邊、深棕圍裙、單手皮手套與長靴；18 骨含 `Idle/Talk/Walk/Wave`（`#BD1532` `#573329` `#F3CEBC` `#67151D`） |
| <img src="../docs/shared/models/previews/npc_swordsman_corin.webp" width="64" alt="劍士 Corin（動漫風格）"> | `npcs/npc_swordsman_corin.glb` | **劍士 Corin（動漫風格）** | 1884 KB | `1.68 m` | 薄荷綠頭髮、深藍披肩、青綠開衩外衣與橙邊、深棕手套與長靴、腰間彎刀；18 骨含 `Idle/Talk/Walk/Wave`（`#11334C` `#218486` `#694B3F` `#502D22`） |

#### 2. 野外＆迷宮魔物與菁英敵人（15 款）

| 預覽 | 資產路徑（相對 `docs/shared/models/`） | 名稱 | 大小 | 建議尺度 | 色彩與材質（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :--- |
| <img src="../docs/shared/models/previews/monster_frenzied_boar.webp" width="64" alt="狂暴野豬（Frenzy Boar — 起始草原經典小怪）"> | `monsters/monster_frenzied_boar.glb` | **狂暴野豬（Frenzy Boar — 起始草原經典小怪）** | 2617 KB | `1.35 m` | 深炭褐粗鬃毛皮、象牙白彎曲獠牙、暗紅粉鼻吻與暗灰蹄爪（`#352C25` `#564B45` `#75655B` `#CAB696`） |
| <img src="../docs/shared/models/previews/monster_labyrinth_skeleton_swordsman.webp" width="64" alt="迷宮骷髏劍士（不死系迷宮雜兵）"> | `monsters/monster_labyrinth_skeleton_swordsman.glb` | **迷宮骷髏劍士（不死系迷宮雜兵）** | 2632 KB | `1.82 m` | 風化象牙白骨骼、鏽蝕古銅鐵肩甲與殘破胸鎧、暗灰破布披風、赤紅點綴（`#A69B86` `#484646` `#C4BBA7` `#776758`） |
| <img src="../docs/shared/models/previews/monster_wasteland_dire_wolf.webp" width="64" alt="荒原巨狼（原野／雪原／森林通用狼型魔物）"> | `monsters/monster_wasteland_dire_wolf.glb` | **荒原巨狼（原野／雪原／森林通用狼型魔物）** | 1948 KB | `1.45 m` | 銀灰與炭黑漸層狼毛、淺灰腹毛、琥珀／赤紅兇眼與象牙尖牙（`#2C2724` `#756C64` `#544C46` `#A9A39B`） |
| <img src="../docs/shared/models/previews/monster_reedshade_wolf.webp" width="64" alt="蘆影狼（水岸／蘆葦濕地動漫風狼型魔物）"> | `monsters/monster_reedshade_wolf.glb` | **蘆影狼（水岸／蘆葦濕地動漫風狼型魔物）** | 897 KB | `1.4 m` | 炭黑偏藍毛皮、褐灰四肢、左眼下舊疤、淡黃眼、肩頸纏著枯蘆葦，動漫風單張色彩貼圖，附 8 段動作（`#34363E` `#2B2B31` `#70625B` `#A8885D`） |
| <img src="../docs/shared/models/previews/monster_maneater_flytrap.webp" width="64" alt="食人捕蠅花（森林／沼澤系植物魔物）"> | `monsters/monster_maneater_flytrap.glb` | **食人捕蠅花（森林／沼澤系植物魔物）** | 2701 KB | `2.4 m` | 深翠綠藤蔓與葉片、猩紅／紫紅捕蟲口器內壁、骨白色尖刺齒列（`#746A57` `#564B38` `#959878` `#ABB498`） |
| <img src="../docs/shared/models/previews/monster_living_heavy_knight.webp" width="64" alt="迷宮活體重甲騎士（高階迷宮守衛／中 Boss）"> | `monsters/monster_living_heavy_knight.glb` | **迷宮活體重甲騎士（高階迷宮守衛／中 Boss）** | 2757 KB | `2.35 m` | 暗鐵黑曜重型板甲、古銅／冷銀雕紋鑲邊、深紅殘破戰裙（`#1A1917` `#393836` `#5A5855` `#777674`） |
| <img src="../docs/shared/models/previews/monster_armored_cave_spider.webp" width="64" alt="迷宮洞窟鎧甲巨蛛（洞窟／地下迷宮魔物）"> | `monsters/monster_armored_cave_spider.glb` | **迷宮洞窟鎧甲巨蛛（洞窟／地下迷宮魔物）** | 1964 KB | `1.9 m` | 黑曜紫黑幾丁質甲殼、暗紅／毒綠斑紋與多眼點綴、骨刺節肢（`#484646` `#696664` `#352C26` `#88817B`） |
| <img src="../docs/shared/models/previews/monster_canyon_wyvern.webp" width="64" alt="峽谷雙足飛龍（高層峽谷／浮空飛行魔物）"> | `monsters/monster_canyon_wyvern.glb` | **峽谷雙足飛龍（高層峽谷／浮空飛行魔物）** | 2034 KB | `4.2 m` | 暗青灰／青銅龍鱗、古褐皮質翼膜、象牙骨刺與翼爪（`#463C34` `#66574A` `#877766` `#2B231C`） |
| <img src="../docs/shared/models/previews/monster_ancient_gargoyle.webp" width="64" alt="古代石像鬼（神殿／尖塔／哥德迷宮守衛）"> | `monsters/monster_ancient_gargoyle.glb` | **古代石像鬼（神殿／尖塔／哥德迷宮守衛）** | 2708 KB | `2.8 m` | 風化花崗岩青灰石質、微青苔暗影縫隙、深邃石雕羽翼與利爪（`#332C25` `#1A130C` `#5B5447` `#7B7466`） |
| <img src="../docs/shared/models/previews/monster_goblin_raider.webp" width="64" alt="迷宮地精掠奪者（低～中層洞窟與迷宮雜兵）"> | `monsters/monster_goblin_raider.glb` | **迷宮地精掠奪者（低～中層洞窟與迷宮雜兵）** | 1946 KB | `1.38 m` | 橄欖暗綠皮膚、粗褐皮革護具與腰包、生鏽鍛鐵短兵（`#695647` `#887867` `#A59987` `#493629`） |
| <img src="../docs/shared/models/previews/monster_dark_elf_swordswoman.webp" width="64" alt="暗黑精靈女劍士（SAO Progressive 陣營 NPC／菁英敵人）"> | `monsters/monster_dark_elf_swordswoman.glb` | **暗黑精靈女劍士（SAO Progressive 陣營 NPC／菁英敵人）** | 1816 KB | `1.7 m` | 古銅麥色肌膚、銀白長髮、深紫黑與銀邊輕盈精靈戰甲（`#FAF9F9` `#373738` `#181816` `#555758`） |
| <img src="../docs/shared/models/previews/monster_crab.webp" width="64" alt="鋸額澤蟹"> | `monsters/monster_crab.glb` | **鋸額澤蟹** | 807 KB | `0.95 m` | 橫向移動，威嚇後衝刺，也會用螯夾擊。 40 骨、9 段動作。 |
| <img src="../docs/shared/models/previews/monster_perch.webp" width="64" alt="裂帆鱸"> | `monsters/monster_perch.glb` | **裂帆鱸** | 678 KB | `1 m` | 潛伏淺水，目標離水後停止追擊。 30 骨、8 段動作。 |
| <img src="../docs/shared/models/previews/monster_lockguard.webp" width="64" alt="鏽閘衛"> | `monsters/monster_lockguard.glb` | **鏽閘衛** | 1156 KB | `2.65 m` | 緩步接近，以重拳或砸擊攻擊。 40 骨、8 段動作。 |
| <img src="../docs/shared/models/previews/monster_goblin.webp" width="64" alt="拾閘族"> | `monsters/monster_goblin.glb` | **拾閘族** | 883 KB | `1.35 m` | 近身打擊，血量低於 35% 時逃開再投擲。 50 骨、9 段動作。 |

#### 3. 經典風格武器與重盾（6 款）

| 預覽 | 資產路徑（相對 `docs/shared/models/`） | 名稱 | 大小 | 建議尺度 | 色彩與材質（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :--- |
| <img src="../docs/shared/models/previews/weapon_elucidator_obsidian_sword.webp" width="64" alt="闡釋者風格・黑曜鍛鋼單手劍（Elucidator Style）"> | `weapons/weapon_elucidator_obsidian_sword.glb` | **闡釋者風格・黑曜鍛鋼單手劍（Elucidator Style）** | 747 KB | `1.22 m` | 純黑曜石鍛鋼劍身、亮銀鋒利刃口與護手鑲邊、黑革纏柄（`#36383A` `#55575A` `#161618` `#737577`） |
| <img src="../docs/shared/models/previews/weapon_dark_repulser_dragon_sword.webp" width="64" alt="逐暗者風格・海藍龍晶長劍（Dark Repulser Style）"> | `weapons/weapon_dark_repulser_dragon_sword.glb` | **逐暗者風格・海藍龍晶長劍（Dark Repulser Style）** | 559 KB | `1.24 m` | 湖水綠／海藍龍晶半光澤劍身、白銀護手與菱形劍鍔、淺青握柄（`#A8A8A9` `#777879` `#292724` `#58595A`） |
| <img src="../docs/shared/models/previews/weapon_lambent_light_rapier.webp" width="64" alt="閃爍之光風格・象牙銀細劍（Lambent Light Style）"> | `weapons/weapon_lambent_light_rapier.glb` | **閃爍之光風格・象牙銀細劍（Lambent Light Style）** | 773 KB | `1.26 m` | 象牙白與流銀細長劍身、精緻銀白鏤空護手、冰藍寶石鑲嵌點綴（`#939699` `#787A7B` `#323335` `#B6B2AB`） |
| <img src="../docs/shared/models/previews/weapon_liberator_paladin_shield.webp" width="64" alt="解放者風格・聖騎士十字重盾（Liberator Style）"> | `weapons/weapon_liberator_paladin_shield.glb` | **解放者風格・聖騎士十字重盾（Liberator Style）** | 1841 KB | `1.35 m` | 聖白琺瑯盾面、緋紅與金邊十字紋章、厚重精鋼包邊與鉚釘（`#765B46` `#C4AB79` `#957B57` `#943C3C`） |
| <img src="../docs/shared/models/previews/weapon_klein_crimson_katana.webp" width="64" alt="克萊因風格・緋紅打刀（風林火山武士刀）"> | `weapons/weapon_klein_crimson_katana.glb` | **克萊因風格・緋紅打刀（風林火山武士刀）** | 423 KB | `1.28 m` | 冷銀彎曲鍛鋼刀刃、緋紅菱紋柄卷與漆鞘、古銅金雕紋刀鍔（`#868889` `#751418` `#A5A7A7` `#68696B`） |
| <img src="../docs/shared/models/previews/weapon_agil_heavy_battleaxe.webp" width="64" alt="艾基爾風格・重型雙手戰斧"> | `weapons/weapon_agil_heavy_battleaxe.glb` | **艾基爾風格・重型雙手戰斧** | 1339 KB | `1.75 m` | 深鐵灰鍛造寬刃斧頭、亮銀刃緣、深棕硬木長柄與皮革纏帶（`#373637` `#744A2A` `#565758` `#A6A8AA`） |

#### 4. 經典樓層地標與迷宮建築（8 款）

| 預覽 | 資產路徑（相對 `docs/shared/models/`） | 名稱 | 大小 | 建議尺度 | 色彩與材質（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :--- |
| <img src="../docs/shared/models/previews/landmark_teleport_gate_arch.webp" width="64" alt="轉移門巨型石拱（每層主城廣場必備跨層傳送門）"> | `landmarks/landmark_teleport_gate_arch.glb` | **轉移門巨型石拱（每層主城廣場必備跨層傳送門）** | 2421 KB | `14 m` | 淺灰白雕花巨石拱門、古銅符文鑲嵌線條、冰藍能量紋飾點綴（`#7A7A79` `#979796` `#66635C` `#484745`） |
| <img src="../docs/shared/models/previews/landmark_boss_room_bronze_doors.webp" width="64" alt="守層 Boss 房青銅雙開巨門（每層迷宮終點標配）"> | `landmarks/landmark_boss_room_bronze_doors.glb` | **守層 Boss 房青銅雙開巨門（每層迷宮終點標配）** | 2501 KB | `10.5 m` | 厚重古銅與氧化青綠銅鏽浮雕門扇、深灰花崗岩門框、金銅立體徽記（`#7A7467` `#474949` `#694729` `#A69888`） |
| <img src="../docs/shared/models/previews/landmark_f022_lakeside_cabin.webp" width="64" alt="第 22 層湖畔林間原木小屋（桐人與亞絲娜新婚小屋）"> | `landmarks/landmark_f022_lakeside_cabin.glb` | **第 22 層湖畔林間原木小屋（桐人與亞絲娜新婚小屋）** | 2915 KB | `7.8 m` | 溫潤原木棕圓木牆壁、深褐／青灰斜坡瓦頂、暖灰石砌煙囪與木質露台（`#986948` `#55575A` `#978569` `#B6AA96`） |
| <img src="../docs/shared/models/previews/landmark_f048_lisbeth_smithshop.webp" width="64" alt="第 48 層莉茲貝特鍛造工坊（琳達司武器店）"> | `landmarks/landmark_f048_lisbeth_smithshop.glb` | **第 48 層莉茲貝特鍛造工坊（琳達司武器店）** | 2615 KB | `10.2 m` | 米白石灰泥牆、深棕都鐸半木桁架、紅陶／赤褐瓦頂、石造鍛造煙囪與木質店招（`#694A34` `#88847B` `#94473B` `#766858`） |
| <img src="../docs/shared/models/previews/landmark_f100_ruby_palace.webp" width="64" alt="第 100 層紅玉宮（Ruby Palace — 艾恩葛朗特最終決戰殿堂）"> | `landmarks/landmark_f100_ruby_palace.glb` | **第 100 層紅玉宮（Ruby Palace — 艾恩葛朗特最終決戰殿堂）** | 2762 KB | `42 m` | 象牙白大理石尖塔與列柱、深紅寶石色穹頂與彩窗、鎏金哥德尖頂裝飾（`#EAE9E4` `#D9C8A8` `#A8A7A6` `#B66956`） |
| <img src="../docs/shared/models/previews/landmark_f050_agil_antique_shop.webp" width="64" alt="第 50 層艾基爾古董雜貨店（阿爾格特商業街名店）"> | `landmarks/landmark_f050_agil_antique_shop.glb` | **第 50 層艾基爾古董雜貨店（阿爾格特商業街名店）** | 2904 KB | `10.8 m` | 暖米黃泥牆與深胡桃木樑柱、紅褐石板屋頂、古銅吊牌與陳列櫥窗（`#484D52` `#9A876A` `#64462B` `#C8B595`） |
| <img src="../docs/shared/models/previews/landmark_labyrinth_ruins_entrance.webp" width="64" alt="迷宮入口神殿遺跡（野外迷宮塔／遺跡入口建築）"> | `landmarks/landmark_labyrinth_ruins_entrance.glb` | **迷宮入口神殿遺跡（野外迷宮塔／遺跡入口建築）** | 1985 KB | `16 m` | 風化青灰與暖沙色古代巨石斷柱、苔蘚深綠點綴、陰暗拱門深處（`#1A1A16` `#AAA588` `#8A8767` `#63584A`） |
| <img src="../docs/shared/models/previews/landmark_monument_of_life_chapel.webp" width="64" alt="復活紀念碑小禮拜堂（安全區石造教堂／生命之碑聖堂）"> | `landmarks/landmark_monument_of_life_chapel.glb` | **復活紀念碑小禮拜堂（安全區石造教堂／生命之碑聖堂）** | 2142 KB | `12.5 m` | 冷灰白哥德石牆與尖拱、深石板藍灰尖頂、彩繪花窗與石雕十字架（`#797C77` `#C3BCA9` `#84B4AA` `#989688`） |

#### 5. 互動機關與道具物件（4 款）

| 預覽 | 資產路徑（相對 `docs/shared/models/`） | 名稱 | 大小 | 建議尺度 | 色彩與材質（主色碼） |
| :---: | :--- | :--- | :---: | :---: | :--- |
| <img src="../docs/shared/models/previews/prop_labyrinth_iron_chest_closed.webp" width="64" alt="迷宮鍛鐵寶箱（關閉版）"> | `props/prop_labyrinth_iron_chest_closed.glb` | **迷宮鍛鐵寶箱（關閉版）** | 1808 KB | `0.95 m` | 深橡木箱體、黑灰鍛鐵包邊與鉚釘、古銅鎖扣與雕花紋飾（`#57473A` `#76665A` `#AB8367` `#452C1A`） |
| <img src="../docs/shared/models/previews/prop_labyrinth_iron_chest_open.webp" width="64" alt="迷宮鍛鐵寶箱（開啟版）"> | `props/prop_labyrinth_iron_chest_open.glb` | **迷宮鍛鐵寶箱（開啟版）** | 2568 KB | `1.15 m` | 深橡木開蓋箱體、黑灰鍛鐵包邊、古銅鎖件、內襯深紅／金光寶藏質感（`#794825` `#46423C` `#9A6338` `#EAB866`） |
| <img src="../docs/shared/models/previews/prop_guild_quest_board.webp" width="64" alt="主城公會任務佈告欄（每層主城廣場任務互動看板）"> | `props/prop_guild_quest_board.glb` | **主城公會任務佈告欄（每層主城廣場任務互動看板）** | 1999 KB | `2.8 m` | 深棕橡木支架與雨棚、泛黃羊皮紙懸賞單、緋紅蠟封與黑鐵掛燈（`#775B45` `#35373B` `#857C73` `#5D422B`） |
| <img src="../docs/shared/models/previews/prop_polyhedron_crystal.webp" width="64" alt="多面體轉移／回復結晶（SAO 經典棱柱結晶道具）"> | `props/prop_polyhedron_crystal.glb` | **多面體轉移／回復結晶（SAO 經典棱柱結晶道具）** | 964 KB | `0.45 m` | 冰藍／青碧半透感多面體結晶體、高光切面稜線（可在材質中調色切換轉移藍／回復綠／解毒黃）（`#077BB5` `#858786` `#6B6B6B` `#4A7E99`） |

<!-- SHARED_3D_LIBRARY_V2_END -->

### 1.9 ❄️ 聖誕冬日 3D 素材包 v1.0（46 件暖冬與節慶 `.glb`，第 1～100 層皆可直接複用！）
- **貢獻者**：`Km`（第 90 層《蒼穹迴廊》層主）
- **授權與 AI 協作**：`CC BY-SA 4.0`（非營利同人原創資產；經 Tripo Studio H3.5 AI 輔助生成，並經人工四方向審校、Blender 5.3 `1e-5` 接縫焊接／減面、碰撞殼／`LOD1` 製作與 WebGL 實機驗收）
- **目錄與規格**：[`docs/shared/winter-christmas-pack/`](../docs/shared/winter-christmas-pack/README.md)（共 `19.77 MB`，**`0 Draco / 0 Meshopt` + `EXT_texture_webp`**，單檔 `81.6 KB – 1.79 MB`，原生 `GLTFLoader` 免解碼器直載；各樓層 `docs/demos/floor-XXX/` 請直接以相對路徑 `../../shared/winter-christmas-pack/...` 引用，嚴禁重複複製）
- **包含分類**：跨街迎賓松枝拱門（附 `_col.glb`）、花環燈柱、大雪人、雙人／貨運雪橇（6 件）｜4 款覆雪聖誕松林含 `LOD1`（保留 `bushy_lod1`/`wide_lod1` 2K WebP 不降質）與紅果冬青灌木／花槽（14 件）｜6 色條紋市集木攤（6 件）｜歐式街燈、火盆與積雪堆（11 件）｜八角涼亭與長椅亭（附 `_col.glb`）、長椅、牛奶籃、郵筒、A 字招牌、指路燈牌（9 件）
- **下載包**：[網頁即用版 `f090-winter-christmas-pack-v1-web-ready.zip`](https://github.com/tommykm/sao-100-floors/releases/download/winter-christmas-pack-v1.0/f090-winter-christmas-pack-v1-web-ready.zip)（`16.37 MB` ZIP）｜[UE5・Unity・Godot 原始 2K 母檔包 `f090-winter-christmas-pack-v1-raw-2k-masters.zip`](https://github.com/tommykm/sao-100-floors/releases/download/winter-christmas-pack-v1.0/f090-winter-christmas-pack-v1-raw-2k-masters.zip)（39 件，`175.99 MB` ZIP）｜[Release 頁面](https://github.com/tommykm/sao-100-floors/releases/tag/winter-christmas-pack-v1.0)

### 2. 真實攝影掃描 PBR 材質套件（6 套 18 張 1K WebP）＋ 1K 晴空 HDRI
- **來源與授權**：**Poly Haven (`CC0 1.0 Public Domain`)** — 完整出處見 [`docs/demos/floor-001/textures/pbr/CREDITS_CC0.json`](../docs/demos/floor-001/textures/pbr/CREDITS_CC0.json)
- **目錄**：`docs/demos/floor-001/textures/pbr/`（在你的 `docs/demos/floor-XXX/` 用 `../floor-001/textures/pbr/` 引用）
  - `cobble_{diff,nor,rough}.webp`（歐洲石板廣場 `cobblestone_floor_02`）
  - `castle_stone_{diff,nor,rough}.webp`（中世紀城堡磚石 `castle_brick_01`）
  - `plaster_{diff,nor,rough}.webp`（中世紀石灰泥牆 `beige_wall_001`）
  - `roof_{diff,nor,rough}.webp`（紅陶／石板瓦片 `clay_roof_tiles`）
  - `dark_iron_{diff,nor,rough}.webp`（黑鐵宮鍛造鋼板 `metal_plate`）
  - `oak_wood_{diff,nor,rough}.webp`（深色橡木原木 `dark_wood`）
  - `aincrad_sky_1k.hdr`（歐洲晴空 360° 環境光 HDRI `kloofendal_48d_partly_cloudy_puresky`）

### 3. 共用引擎與 SAO 特效模組（`MIT` 授權，直接 `import` 即可用！）
- **[共用多形態桐人骨架與 71 動作庫 `v2.0.0`](../docs/shared/avatar/README.md)**（[**互動 3D 展示實驗室**](../docs/shared/avatar/index.html)）：
  - `../../shared/avatar/kirito-rig.js` + `kirito-anims.glb`（46 骨專用伴生動畫庫＋`pose-fallback.js` 71 動作 11 骨降級全支援）＋ `acal-compat.js`（ACAL / RFC-0004 `M01..E19` ID、時裝降級、Hitstop 頓幀時鐘）＋ `weapon-profiles.js`：完整收錄 **行走／急停／四向閃避／後退／橫移／攀爬／墜落／重落地、單手拔收劍與三段斬、四式劍技與蓄力硬直、Switch／彈反、細劍刺擊／居合／雙手戰斧／舉盾衝撞、二刀流／星爆氣流斬、轉移結晶／飲藥／麻痺／殘血單膝跪／擊倒起身** 以及 **系統選單／交易遞物／打鐵／開寶箱／佈告欄／草地小睡／釣魚／吃點心／歡呼／發抖** 等 **71 個共用骨架動作**，涵蓋全 8 款共用武器＋結晶，並精準對齊 `HandR` / `HandL` / `ForearmL`（左小臂大盾）與背部雙劍鞘掛點（同時修復 F001/F007/F015 `HandR` 匹配問題）。
- **`../../shared/models/rig-loader.js`（⭐ 推薦全樓層沿用！）**：**跨樓層通用 URL 角色與 11 骨自動綁骨載入器**——支援任意樓層或 `docs/shared/models/` `.glb` 路徑（徹底解除 Issue `#326` Floor-1 寫死限制），內建 `MeshoptDecoder`、靜態 `boundingBox`/`boundingSphere` 計算（預設 `frustumCulled: true` 修復角色邊緣裁剪）與 46 骨原生手／小臂／背部插座；`../floor-001/glb-rig-loader.js` 已重構為向下兼容轉接層。
- **[共用系統選單](../docs/shared/aincrad-ui/README.md)** · [免載入 3D 的互動預覽](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-ui/)。引用 `../../shared/aincrad-ui/menu.css` 和 `menu.js` 即可使用浮動導覽、設定面板、畫質切換與音量控制。各樓層自行接入遊戲狀態、音訊及存檔。
- **`../../shared/link-start-login.js`（⭐ 推薦全樓層沿用！）**：**零依賴即插即用「LINK START 帳號登入過場」**——把第 1 層的純白光學五感校準、半透明 NerveGear 帳號登入玻璃窗（支援自動登入或讓玩家自訂帳號 ID 並跨層記憶）、彩虹光環潛行與自訂樓層名稱揭示抽成獨立模組，不佔 WebGL 上下文，3 行程式碼即可套用到第 2～100 層！👉 [線上試看示範頁](https://waterdolphinkiller.github.io/sao-100-floors/shared/link-start-demo.html)
- `../floor-001/glb-rig-loader.js`：內建 `MeshoptDecoder` 與 **GPU 11 骨骼程序化自動綁骨（含真實膝蓋彎曲與腳步鎖地步態）**，把靜態 A-Pose `.glb` 直接轉成會跑步、揮劍、呼吸的 `THREE.SkinnedMesh`。
- `../floor-001/aincrad-lighting.js`：單通道 WebGL2 4× MSAA **深度接觸陰影（Contact AO）＋四分之一解析度線性 Bloom ＋ 四段晝夜調色**電影後製管線。
- `../../shared/audio/bgm-player.js`（⭐ 推薦全樓層沿用！）：**零依賴 Ogg 串流音樂交叉淡化引擎（`BgmCrossfader`）**——內建餘弦平滑淡入淡出、快速切換安全區／原野防抖、瀏覽器 Autoplay 首次互動補播及靜音／音量滑桿連動；搭配下方第 1 層 4 首壓縮 Ogg Vorbis 配樂（`floor-001-town-beginnings.ogg` / `floor-001-emerald-plains.ogg` / `floor-001-field-combat.ogg` / `floor-001-boss-illfang.ogg`，皆 ≤ 1.7 MB），詳見 [`docs/shared/audio/README.md`](../docs/shared/audio/README.md) 與 [`audio/bgm/README.md`](../audio/bgm/README.md)。
- `../../sao-vfx.js`：全站統一的 **SAO 多邊形碎裂點擊特效＋雙層菱形 Color Cursor 游標＋橫向光束系統公告**。

### 3.5 🎵 全服共用原創音樂套件（4 首壓縮 OGG Vorbis ＋ 淡入淡出規範，第 1～100 層即插即用！）
- **授權**：`CC BY-SA 4.0`（44.1 kHz 立體聲 `Ogg Vorbis`，已裁切尾端靜音與 `-1.0 dB` 防削峰，單檔全數 ≤ 1.7 MB，合計僅 `5.69 MB`）
- **目錄**：`docs/demos/floor-001/audio/`（在第 2～100 層 `docs/demos/floor-XXX/` 用 `../floor-001/audio/<檔名>` 引用，**不需重複提交二進位檔**）

| 曲目檔名 | 場景定位（對應原始素材） | 時長 | 壓縮後大小 | 遊戲內建議淡入／淡出 |
| :--- | :--- | :---: | :---: | :--- |
| `floor-001-town-beginnings.ogg` | 進入遊戲＆起點之鎮安全區（`进入游戏在城镇内`） | `169.1 s` | `1,630 KB` | 開場進入城鎮 `2200 ms` 淡入；進出城門交叉淡化 `1800 ms / 1400 ms` |
| `floor-001-emerald-plains.ogg` | 踏出城鎮外／翡翠草原探索（`出了城镇范围`） | `170.0 s` | `1,613.6 KB` | 離城進入原野 `1800 ms` 淡入（同步 `1400 ms` 淡出城鎮曲） |
| `floor-001-field-combat.ogg` | 野外打怪＆城外劍技實戰（`打怪音效`） | `172.0 s` | `1,707.3 KB` | 進入戰鬥 `900 ms` 淡入；結束戰鬥或回安全區 `1500 ms` 平滑淡回 |
| `floor-001-boss-illfang.ogg` | 守層 Boss 死鬥主題曲（`打boss音效`） | `64.1 s` | `869.0 KB` | 開戰自 `0:00` `1200 ms` 淡入；二階段漸強；勝敗結算 `1200 ms` 淡出 |

```js
// 在任何 docs/demos/floor-XXX/index.html 中，3 行即可沿用全站統一的 LINK START 帳號登入過場：
import { launchLinkStartLogin } from '../../shared/link-start-login.js';

launchLinkStartLogin({
  floorNumber: 41,
  floorTitle: '永夏海岸與白貓小鎮',
  floorSubtitle: 'FLOOR 041 // EVERSUMMER COAST',
  allowCustomId: true, // false = 自動登入；true = 讓玩家輸入自訂 ID
  onComplete: ({ playerId }) => startMyFloor(playerId)
});
```

---

## 📂 子目錄規劃

- `models/`：全服共用 3D 模型、材質與引擎模組登記總表（[`manifest.yaml`](./models/manifest.yaml)）
- `concept/`：艾恩葛朗特外觀、鋼鐵桁架標準構件、結晶與武器概念設定圖
- `maps/`：全塔垂直剖面圖、跨層交通與商路總圖
- `ui/`：NerveGear 風格開源向量圖示（SVG）、血條與選單元件

---

## ⚠️ 倉庫輕量化硬紅線（極重要！）

為了確保全球玩家 `git clone` 永遠在幾秒內完成、不把倉庫撐爆成幾十 GB：

1. **向量優先**：UI 圖示、地圖拓撲、紋章一律優先提交 **SVG**。
2. **圖片壓縮上限**：直接提交至 Git 的概念圖／PBR 貼圖請轉為 **WebP 或 JPG**，單檔盡量控制在 **500 KB 以內**（1K PBR 法線圖上限 800 KB）。
3. **3D 模型壓縮門檻**：
   - 進 Git 的實機 `.glb` **必須經過 `gltf-transform`（1K WebP 貼圖 ＋ `EXT_meshopt_compression`）壓縮**，單一模型建議 ≤ **3 MB**；
   - 未壓縮的原始高模（20 MB+ `.glb` / `.blend` / `.usd` / 4K PBR）**禁止直接 commit 進 Git 主分支**，請託管於 **GitHub Releases 或 HuggingFace Datasets**（標明 CC BY-SA 4.0）並在 [`assets/models/manifest.yaml`](./models/manifest.yaml) 登記。
   - 單層重資產外置載入與備份流程（RFC `#684`／共用系統 `S44`）詳見 [`docs/shared/assets/README.md`](../docs/shared/assets/README.md)。
4. **版權乾淨**：嚴禁上傳官方動畫截圖、官方遊戲 3D 解包模型或未授權商用貼圖；第三方 CC0 資源（如 Poly Haven）請一併附上 `CREDITS_CC0.json`。
