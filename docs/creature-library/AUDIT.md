---
ai_assisted: true
ai_role: "Codex 對照主倉、公開 PR、模型與程式來源"
human_reviewed: false
---

# ACL 全塔模型稽核

以主倉 [7d3fec2](https://github.com/waterdolphinkiller/sao-100-floors/tree/7d3fec2) 為基準，對照[首批 64 筆](INVENTORY.md)。下表「原」只計原 43 筆程式卡。「補」是找到的 12 筆額外實作，與首批分開計數。程式卡覆蓋 14 層，補齊後涵蓋 19 層。表內層主摘自[樓層索引](../../floors/INDEX.md)，供追查來源，不能代替每件作品的原作者、轉授權或人工驗收紀錄。

## 登記範圍

在[首批送審範圍](https://github.com/waterdolphinkiller/sao-100-floors/pull/534)之外，補查的 12 筆已納入這份[資產登記](registry/registry.json)。合計 76 筆實作，包含 20 款 GLB、55 筆樓層程式與 1 份試接包。26 個 GLB 檔案包含主檔、遠距版及試接包模型。設計稿、場景替身與已核准版本需分開統計。

2026-12-26 由第 059 層補登 4 筆程式造型（風蝕鐵骨狼、灰羽剪風鷹、黑曜甲蟲、斷風鐵翼・風脊調律者），均為 L3，登記清單當時為 80 筆。2026-12-27 再補登草脊滑翔鼬 1 筆（L3），當時為 81 筆。

2026-12-30 由第 054 層補登 5 筆，清單合計 86 筆。花庭甲（含捲瓣甲）、王街槍騎・阿斯特有造型和戰鬥行為來源（L3）。星帆鯨、秋季鳥群、夏季躍魚有造型和動作來源（L2）。[樓層製作紀錄](../demos/floor-054/README.md#生物資產登記)說明變體與來源。下表與後文保留補登前的統計。

| [證據分級](../../systems/creatures/registry/README.md) | 筆數 | 範圍 |
| --- | ---: | --- |
| L1 | 12 | 已找到造型，未驗證可用動作 |
| L2 | 24 | 有動畫或程式動作，含岸蟹與朔牙的外部驅動 |
| L3 | 38 | 有行為或互動依據，尚未逐一在原場景驗收 |
| 待分級 | 2 | 016 與 030 的共用替身 |
| L4、L5 | 0 | 未登記完整的實機及授權驗收證據 |

目前只從來源文字直接核對到 4 筆署名，其餘 72 筆保留待查。每筆均列主檔加入紀錄，這只供追溯檔案歷史。原始檔的使用樓層、外部依賴與素材權利仍需逐件核實。

## 逐筆覆核結果

首輪稽核 75 筆，核對 30 張主檔加入時的公開 PR，可連回 62 筆，其中 55 筆的投稿範本可找到雙授權勾選。其餘 13 筆保留來源提交。直接明示的素材條款有 19 筆，另外 54 筆為程式實作、2 筆 GLB 尚待釐清。程式碼適用的專案條款與輸出模型的逐檔權利分開記錄。詳見[登記說明](../../systems/creatures/registry/README.md)及每筆 review 的原因與下一步。

另從[第 003 層投稿](https://github.com/waterdolphinkiller/sao-100-floors/pull/168)核實蜘蛛的程式與雙授權聲明。補登後，76 筆中有 63 筆可連回 31 張投稿，其中 56 筆可查到勾選。這些聲明不能取代素材逐檔審核。

5 組遠距模型和主檔的關節名稱及父子結構摘要相符，不能由此推斷可直接轉用動作。024 的三組修訂只記候選摘要。每筆 M11 代理的棲地 ID 和圖鑑關聯收錄於機讀清單的 floor032_proxies。

## 逐層結果

| 層 | 層主或初稿線索 | 原 | 補 | 納入關係與排除理由 |
|---|---|---:|---:|---|
| 001 | 社群共維護 | 0 | 1 | [白鴿](../demos/floor-001/town-world.js#L1977)。伊爾方與哨兵已有 GLB 卡，[程序造型和換模](../demos/floor-001/game.js#L1326)歸同一角色。 |
| 003 | BearTechnician | 0 | 1 | [蜘蛛造型](../demos/floor-003/world.js#L235)與[鐘響引誘](../demos/floor-003/world.js#L474)。七隻共用造型，不推定具戰鬥能力。 |
| 005 | Dawnowo1101 | 0 | 0 | [BGM_DUCK_MIN](../demos/floor-005/world.js#L1690)為音量衰減，未定位生物造型。 |
| 007 | kttcat | 7 | 0 | [友善動物](../demos/floor-007/friendly-animals.js)、海鷗、對戰獸與火龍。多隻個體不另計。 |
| 010 | james941022 | 0 | 0 | [一文字](../demos/floor-010/index.html#L792)已列樓層 GLB。[捕蠅花](../demos/floor-010/index.html#L866)引用共用檔，不新增模型。 |
| 011 | james941022 | 0 | 0 | [魚貫通行](../demos/floor-011/index.html#L136)描述橋面通行規則。 |
| 015 | Lun8211 | 7 | 0 | [五種怪物造型](../demos/floor-015/world-assets.js#L3160)、海鳥與克萊斯。岸蟹的備用幾何與 GLB 合併追蹤。 |
| 016 | roblox01011、isc777 | 1 | 0 | [七種配置](../demos/floor-016/world-data.js#L22)共用 figure 替身。 |
| 020 | SYZBZ | 0 | 1 | [3D 守晷者](../demos/floor-020/3d.html#L1341)與首頁 Canvas 版分開辨識，僅計 3D。 |
| 027 | james941022 | 1 | 0 | [磐瞳](../demos/floor-027/index.html#L1050)。巨龍剪影及鳥鳴為演出或聲音。 |
| 028 | clktease | 1 | 0 | [血狼與首領](../demos/floor-028/wolves.js)共用造型。朔牙 GLB 另列且授權待核。 |
| 030 | roblox01011 初稿，Weiqueren 優先保留 | 1 | 0 | [三種配置](../demos/floor-030/world-data.js#L35)共用帶角人形。 |
| 032 | CyberNovaPixelPulse | 0 | 0 | [芽角兔試接包](kit/README.md)已列。M11 的 67 筆空間測試代理見下節。 |
| 034 | jacky013579 | 0 | 0 | [生態與族群數值](../demos/floor-034/ecology.js)及獸道提示未定位獨立造型。試放芽角兔不增加物種。 |
| 040 | chiaomao666 | 2 | 0 | [史萊姆、狗頭人](../demos/floor-040/figures.js#L131)，後者與 001 各有實作。 |
| 041 | michaelthwan | 1 | 3 | [歸港獸](../demos/floor-041/mio.js)外另有海岸貓、鷗與雨燕。魚形店招與魚販貨物不計。 |
| 045 | KuoBoss | 0 | 0 | [城區](../demos/floor-045/world.js)及市集、花園未定位具獨立生物造型與更新的程式。 |
| 047 | jimmy77733、roblox01011 | 5 | 3 | [植物系怪物](../demos/floor-047/js/characters/monsters.js)、羽龍、繁花女王外另有蝴蝶、飛鳥、池魚。[單球蜜蜂](../demos/floor-047/js/systems/particles.js#L75)歸環境特效。 |
| 049 | dimon-kee | 0 | 0 | [蜘蛛捕捉](../demos/floor-049/world-engine.js#L29)為條件判定。[戰鬥畫布](../demos/floor-049/features/boss.js#L382)不計作 3D。 |
| 055 | jimmy77733、roblox01011 | 5 | 0 | [野外三組](../demos/floor-055/js/characters/monsters.js)與君主、召喚蠍。野外蠍與召喚蠍有不同建模函式。 |
| 056 | jimmy77733 | 7 | 0 | [四種野生動物](../demos/floor-056/js/characters/creatures.js)、大蛇、大小巨像。[貼圖蝶](../demos/floor-056/js/characters/monster-ai.js#L405)為單片平面，保留為特效。 |
| 058 | dominickwan1025 | 0 | 1 | [Dominic 的圍巾貓](../demos/floor-058/npcs.js#L189)有實際網格。灰隼是 NPC 稱號。 |
| 059 | andyy0216 | 0 | 1 | [盤旋鷹](../demos/floor-059/danac-nature.js#L402)由兩片獨立翼面組成，限遠景。 |
| 060 | rg147258 | 1 | 1 | [鳥后](../demos/floor-060/trail-tower.js#L12)與棧橋小水鳥有各自幾何與動作。 |
| 068 | 5000user5000 | 1 | 0 | [灰燼獵犬](../demos/floor-068/hound.js)與遭遇邏輯合併追蹤。 |
| 076 | STYATSD | 0 | 0 | [Boss 為飛空戰艦](../demos/floor-076/index.html#L1866)，逐弧狼僅在對話出現，八個 GLB 為人物。 |
| 080 | jeffery0103 | 0 | 0 | [掠風隼預警](../demos/floor-080/index.html#L75)為聲音測試。十二個 GLB 為場景及道具。 |
| 084 | Angus20030 | 3 | 0 | [角色組裝器](../demos/floor-084/runtime/kitbash-zones.js#L343)含獸、守衛、帝王配置，不視為三個獨立下載包。 |

## 程式補查的第二段證據

| 層 | 實作與更新位置 |
|---|---|
| 001 | [白鴿飛行](../demos/floor-001/town-world.js#L2674)使用兩片三角翼，限遠景。 |
| 020 | [旋臂與過載](../demos/floor-020/3d.html#L2856)。 |
| 041 | [海岸貓](../demos/floor-041/cats.js#L51)與[動作](../demos/floor-041/cats.js#L1024)、[海鷗](../demos/floor-041/air.js#L60)和[雨燕](../demos/floor-041/air.js#L122)的[群飛](../demos/floor-041/air.js#L261)。 |
| 047 | [蝶與鳥的造型](../demos/floor-047/js/systems/particles.js#L60)和[動作](../demos/floor-047/js/world/ambient-animation.js#L95)。[池魚](../demos/floor-047/js/world/expansion-props.js#L323)與[位移](../demos/floor-047/js/systems/expansion.js#L618)。 |
| 058 | [圍巾貓尾巴](../demos/floor-058/npcs.js#L227)依附 NPC。 |
| 059 | [盤旋鷹群更新](../demos/floor-059/danac-nature.js#L451)。 |
| 060 | [棧橋小水鳥](../demos/floor-060/slipway.js#L199)與[停棲、飛行](../demos/floor-060/slipway.js#L249)。 |

## 檔案與來源

在基準版以 Git 樹盤點，106 個 GLB 的檔案物件識別碼均不同。其中共用模型 45 檔含 15 個怪物主檔、5 個遠距版及 25 個其他分類。樓層 Demo 的 59 檔含 5 個已列生物與 54 個其他檔案。剩餘為芽角兔及人形動畫檔各一。未見其他副檔名為 glTF、OBJ、FBX、Blend、VRM、USDZ 或 DAE 的追蹤檔。檔案差異不保證幾何或骨架不同。

| 資產 | 來源線索與授權邊界 |
|---|---|
| 共用怪物 | [共用清單](../shared/models/manifest.json)標示 CC BY-SA 4.0。初始系列、蘆影狼、024 四款的新增提交依序為 waterdolphin 的 `6945e27`、YiShan8787 的 `7af6fae`、tas287 的 `85117b1`，提交者不等於權利人。 |
| 001 兩款、015 岸蟹 | 前兩款見[資產登記](../../assets/models/manifest.yaml)，標示 CC BY-SA 4.0。岸蟹由 Lun8211 於 `32bd216` 加入，逐檔授權待核。 |
| 010 一文字、028 朔牙 | [Sword Master 署名](../demos/floor-010/models/vinish-CREDITS.txt)為 vinish.dev、CC BY 4.0，沿用修改註記。[朔牙聲明](../demos/floor-028/models/CREDITS.txt)記載 clktease 使用 Tripo，授權待確認。 |
| 032 芽角兔 | [試接包說明](kit/README.md)與提交 `ce8fa94`，保留來源、改作與內容／程式分別授權。 |
| 樓層程式 | 依各檔標頭、第三方素材與專案條款逐一核對。僅有作者或開源標記時，不推定可重發生成的網格及貼圖。 |

## 032 代理對照

[模型分派器](../../floors/floor-032/cloudfall/cloudrise/src/wildlife/shapes.mjs)以 15 種骨架標籤分派造型函式，7 個物種 ID 有優先分派。[場景](../../floors/floor-032/cloudfall/cloudrise/src/wildlife.mjs#L135)以實例網格顯示。這些是 M11 空間與辨識測試代理，不能由標籤推定已有蒙皮。下表由[物種紀錄](../../floors/floor-032/cloudfall/cloudrise/records/species.json)、地表及地下兩份棲地與 [ACL 作品](catalog/entries.json)核對。共 67 筆、134 個棲地，前 66 筆名稱與版本引用一致。035 同時有獨立試接包，067 為守層者，不新增正式卡。

| ID | 物種 | 代理分派標籤 | 棲地筆數 | ACL 關聯 |
|---|---|---|---:|---|
| 001 | 岩鬃地龍 | 蜥形骨架 | 1 | creature:f032_species_001@0.1.0 |
| 002 | 白襪山鴉 | 鳥翼骨架 | 1 | creature:f032_species_002@0.1.0 |
| 003 | 銅肩鵟 | 鳥翼骨架 | 3 | creature:f032_species_003@0.1.0 |
| 004 | 扇鰭石鰍 | 魚形骨架 | 1 | creature:f032_species_004@0.1.0 |
| 005 | 雙線蜉蝣 | 六足骨架 | 1 | creature:f032_species_005@0.1.0 |
| 006 | 垂簾蛛 | 蜘蛛骨架 | 1 | creature:f032_species_006@0.1.0 |
| 007 | 雙舵雲鰩 | 蝠翼骨架 | 1 | creature:f032_species_007@0.1.0 |
| 008 | 坡角羊 | 四足草食骨架 | 3 | creature:f032_species_008@0.1.0 |
| 009 | 梳毛鷚 | 鳥翼骨架 | 1 | creature:f032_species_009@0.1.0 |
| 010 | 折耳山猞 | 四足獵獸骨架 | 3 | creature:f032_species_010@0.1.0 |
| 011 | 犁鼻豚 | 重獸骨架 | 3 | creature:f032_species_011@0.1.0 |
| 012 | 赤頰穴鼬 | 小獸骨架 | 3 | creature:f032_species_012@0.1.0 |
| 013 | 曳穗雉 | 鳥翼骨架 | 3 | creature:f032_species_013@0.1.0 |
| 014 | 縫葉蜂 | 六足骨架 | 1 | creature:f032_species_014@0.1.0 |
| 015 | 披草穴熊 | 重獸骨架 | 1 | creature:f032_species_015@0.1.0 |
| 016 | 窗翅長喙蛾 | 蛾蝶骨架 | 1 | creature:f032_species_016@0.1.0 |
| 017 | 覆舟角牛 | 重獸骨架 | 1 | creature:f032_species_017@0.1.0 |
| 018 | 梨頰雀 | 鳥翼骨架 | 2 | creature:f032_species_018@0.1.0 |
| 019 | 藏籽鼯 | 小獸骨架 | 2 | creature:f032_species_019@0.1.0 |
| 020 | 拱耳蝠 | 蝠翼骨架 | 1 | creature:f032_species_020@0.1.0 |
| 021 | 簷脊蝸 | 軟體骨架 | 1 | creature:f032_species_021@0.1.0 |
| 022 | 繩尾蜥 | 蜥形骨架 | 3 | creature:f032_species_022@0.1.0 |
| 023 | 捲耳麂 | 四足草食骨架 | 3 | creature:f032_species_023@0.1.0 |
| 024 | 轍背獾 | 四足獵獸骨架 | 3 | creature:f032_species_024@0.1.0 |
| 025 | 收傘蛛 | 蜘蛛骨架 | 3 | creature:f032_species_025@0.1.0 |
| 026 | 翻帆蛇 | 蛇形骨架 | 3 | creature:f032_species_026@0.1.0 |
| 027 | 棋斑豺 | 四足獵獸骨架 | 3 | creature:f032_species_027@0.1.0 |
| 028 | 偏牙山豬 | 重獸骨架 | 1 | creature:f032_species_028@0.1.0 |
| 029 | 虹喉岩鴿 | 鳥翼骨架 | 1 | creature:f032_species_029@0.1.0 |
| 030 | 旗尾豆娘 | 六足骨架 | 1 | creature:f032_species_030@0.1.0 |
| 031 | 銀鱒 | 魚形骨架 | 1 | creature:f032_species_031@0.1.0 |
| 032 | 雙眉鸕鶿 | 鳥翼骨架 | 1 | creature:f032_species_032@0.1.0 |
| 033 | 枯葉鰍 | 魚形骨架 | 1 | creature:f032_species_033@0.1.0 |
| 034 | 琥珀蜂 | 六足骨架 | 1 | creature:f032_species_034@0.1.0 |
| 035 | 芽角兔 | 小獸骨架 | 3 | creature:f032_species_035@0.1.0 |
| 036 | 掃蕨鹿 | 四足草食骨架 | 3 | creature:f032_species_036@0.1.0 |
| 037 | 斷紋雲豹 | 四足獵獸骨架 | 3 | creature:f032_species_037@0.1.0 |
| 038 | 鼓腹蟒 | 蛇形骨架 | 3 | creature:f032_species_038@0.1.0 |
| 039 | 梳鉗螯蝦 | 蟹形骨架 | 3 | creature:f032_species_039@0.1.0 |
| 040 | 灰頸貂 | 四足獵獸骨架 | 3 | creature:f032_species_040@0.1.0 |
| 041 | 苔盔蟻 | 六足骨架 | 3 | creature:f032_species_041@0.1.0 |
| 042 | 簾鬚大鯢 | 蜥形骨架 | 1 | creature:f032_species_042@0.1.0 |
| 043 | 借燈鷺 | 鳥翼骨架 | 1 | creature:f032_species_043@0.1.0 |
| 044 | 螢蟲 | 六足骨架 | 2 | creature:f032_species_044@0.1.0 |
| 045 | 斷木巨狸 | 重獸骨架 | 1 | creature:f032_species_045@0.1.0 |
| 046 | 盲魚 | 魚形骨架 | 1 | creature:f032_species_046@0.1.0 |
| 047 | 船腹螺 | 軟體骨架 | 1 | creature:f032_species_047@0.1.0 |
| 048 | 棉掌蝠 | 蝠翼骨架 | 1 | creature:f032_species_048@0.1.0 |
| 049 | 石耳蟹 | 蟹形骨架 | 3 | creature:f032_species_049@0.1.0 |
| 050 | 雙囊鼴 | 小獸骨架 | 3 | creature:f032_species_050@0.1.0 |
| 051 | 褶領螈 | 蜥形骨架 | 3 | creature:f032_species_051@0.1.0 |
| 052 | 梳趾壁蛛 | 蜘蛛骨架 | 3 | creature:f032_species_052@0.1.0 |
| 053 | 井繩蛇 | 蛇形骨架 | 3 | creature:f032_species_053@0.1.0 |
| 054 | 叩螺鼠 | 小獸骨架 | 3 | creature:f032_species_054@0.1.0 |
| 055 | 筏足甲 | 六足骨架 | 3 | creature:f032_species_055@0.1.0 |
| 056 | 抱砧獺 | 四足獵獸骨架 | 1 | creature:f032_species_056@0.1.0 |
| 057 | 蓑泥貘 | 重獸骨架 | 1 | creature:f032_species_057@0.1.0 |
| 058 | 半窗蛾 | 蛾蝶骨架 | 1 | creature:f032_species_058@0.1.0 |
| 059 | 漏壺貝 | 軟體骨架 | 1 | creature:f032_species_059@0.1.0 |
| 060 | 甕喉鼉 | 蜥形骨架 | 1 | creature:f032_species_060@0.1.0 |
| 061 | 巡渠獸 | 四足獵獸骨架 | 3 | creature:f032_species_061@0.1.0 |
| 062 | 泥靴燕 | 鳥翼骨架 | 3 | creature:f032_species_062@0.1.0 |
| 063 | 陶輪甲 | 六足骨架 | 3 | creature:f032_species_063@0.1.0 |
| 064 | 偏舵狸 | 四足獵獸骨架 | 3 | creature:f032_species_064@0.1.0 |
| 065 | 織籃蛛 | 蜘蛛骨架 | 3 | creature:f032_species_065@0.1.0 |
| 066 | 鼓掌蛙 | 蜥形骨架 | 3 | creature:f032_species_066@0.1.0 |
| 067 | 聽雨者・苔背 | 守護者骨架 | 1 | None |

## 在途與未驗範圍

- [#495](https://github.com/waterdolphinkiller/sao-100-floors/pull/495)（`db5a7420`，已併入主倉）更換既有三款及三個遠距版，逐檔讀取後維持[首批盤點](INVENTORY.md)的關節與動畫數。重跑同步後 `registry.json` 的三筆 `revision.matches` 皆為 `true`。
- 依公開 PR 變更範圍檢查 [009](https://github.com/waterdolphinkiller/sao-100-floors/pull/437)、已併入主倉的 [045](https://github.com/waterdolphinkiller/sao-100-floors/pull/461) 場景與 [066](https://github.com/waterdolphinkiller/sao-100-floors/pull/500) 草案，未定位額外可分列生物。[#460](https://github.com/waterdolphinkiller/sao-100-floors/pull/460) 為人物模型，未算入。
- 比較本機 41 個分支尖端的 GLB 物件，基準以外僅見城門 NPC、巡邏動畫與 080 灰盒版本。未掃描未追蹤的私人檔、所有外部 fork 或私有分支。未實機驗證每張卡，也未判定所有程序化網格的跨層相容性。
