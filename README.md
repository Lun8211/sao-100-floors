![SAO 100 Floors — 刀劍神域 100 層開源共創計畫](./.github/social-preview.jpg)

# ⚔️ SAO 100 Floors — 刀劍神域 100 層開源共創計畫

> AI 開發樓層前先查 [共用系統接入索引](systems/integration/README.md)。新增共用系統時同步登記適用條件、來源與驗法。

> 製作野怪、動物或 Boss 前，先查 [ACL 生物素材庫](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/) · [製作指南草案](systems/creatures/guides/CREATURE_CREATION_GUIDE.md) · [投稿範例](systems/creatures/guides/SUBMISSION_GUIDE.md)

> **「必須是真的飛上去的鋼鐵之城。」**
> —— 在真正的全感官潛行與環境模擬硬體誕生之前，先用全球玩家與 AI 的力量，把艾恩葛朗特 100 層的靈魂與血肉完整建造出來。
>
> 🌱 **Powered by [`The Seed`](https://github.com/waterdolphinkiller/the-seed)** — 本倉庫為基於純淨開源虛擬世界引擎 **The Seed** 運行的 **001 號社群同人世界實例（World-Pack #001）**；底層引擎、跨世界角色轉移協議（Seed Nexus）與 Web3D 載入器皆已獨立解耦開源於 [`waterdolphinkiller/the-seed`](https://github.com/waterdolphinkiller/the-seed)。

**繁體中文** | [English](./README.en.md) | [🇯🇵 日本語](./README.ja.md) | [💬 官方 Discord 攻略組](https://discord.gg/B5aDevWKFs) | [🏰 100 層互動點亮塔圖](https://waterdolphinkiller.github.io/sao-100-floors/) | [🎮 第 1 層 3D 實機世界](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/) | [🗺️ 完整遊戲架構總圖](./ARCHITECTURE.md) | [開發計畫](./ROADMAP.md) | [100 層總表](./floors/INDEX.md) | [🏅 榮譽與狀態卡](./docs/REWARDS.md) | [⚖️ 設定裁決規則](./lore/CONFLICT_AND_EDIT_POLICY.md)

<p align="left">
  <a href="https://discord.gg/B5aDevWKFs"><img src="https://img.shields.io/badge/Discord-加入%20SAO%20百層攻略組%20%26%20The%20Seed%20社群-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Join Official Discord" /></a>
</p>

---

## 🎮 不只文檔，現在就能玩！49 座實機可玩樓層（48 座 3D＋1 座純 2D 原型）& 開發者入口

本計畫採用 **Data-Driven（資料驅動遊戲）** 架構：倉庫內的樓層檔案是引擎可直接解析的結構化關卡資料庫（`environment.yaml` / `map.yaml` / `frame-data.json` / NPC 作息與任務旗標），目前已上線 **49 座免安裝瀏覽器實機可玩樓層**（**48 座含 3D WebGL／WebGPU 實機世界、Boss 切片、地圖瀏覽與原型**＋**1 座純 2D 互動機制原型**；其中第 20、31、34 層另附 2D 雙入口）、**6 座全塔共用開發者入口／試驗場**（`docs/shared/` 共 49 項、`systems/integration/` 已登記 50 套系統 `S01`–`S52`）與 **1 套文字潛行引擎**：

| 實機入口（48 座 3D WebGL／WebGPU 世界、切片與原型） | 亮點特色 | 立刻體驗 / 原始碼 |
| :--- | :--- | :--- |
| **🏰 第 1 層《起點之鎮與翡翠草原》3D 世界＋Boss 戰** | 旗艦實機展示：黑鐵宮彩繪玫瑰窗、翻新石造街區與季節聖誕市集、東牧場（4 居民、3 任務）、13 座 PBR 建築與 NPC、4× MSAA Contact AO＋HDRI、8 萬株翡翠草海、城鎮手機雙手操作與防穿牆鏡頭、跨層角色動作庫 v2.0.0（71 動作）與 `Switch!` 對戰伊爾方 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/)** · [Boss 戰](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/boss.html) · [`docs/demos/floor-001/`](./docs/demos/floor-001/) |
| **🌲 第 3 層《迷霧森林與巨樹之城》3D 漫遊原型** | 社群樓主 `@BearTechnician` 打造：霧會記仇機制、銅鈴與消音鈴互動、南緣霧瀑探索 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-003/)** · [`docs/demos/floor-003/`](./docs/demos/floor-003/) |
| **🍄 第 5 層《卡爾路因無菌圈與菌毯外環》3D 原型＋迷宮（v0.6／v0.7）** | 社群樓主 `@Dawnowo1101` 打造：467 m 擴展大世界、白石無菌圈、北熏蒸門動態噴霧與三帶螢光菌毯，並新增獨立 `labyrinth.html`（7×16 孢子霧迷宮與菌母・米塞莉亞 Boss 房） | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-005/)** · [迷宮／Boss 房](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-005/labyrinth.html) · [`docs/demos/floor-005/`](./docs/demos/floor-005/) |
| **🏟️ 第 7 層《常夏鬥技場與探索委託》3D 世界＋Boss 戰** | 社群樓主 `@kttcat` 打造：聖托里尼地形高差、探索委託、圖鑑 Gallery、友好動物、升降鐵盤鬥技場、三機位 `draw_calls` 預算與 HUD 髒門控優化及亞格耶爾 Boss 戰（遊戲幣僅供遊戲內使用，不可兌換現金或實體獎品） | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-007/)** · [圖鑑](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-007/gallery/) · [`docs/demos/floor-007/`](./docs/demos/floor-007/) |
| **🌬️ 第 8 層《風車高台／雲海崖》3D 實機世界（v0.3）** | 社群樓主 `@tsengpo` 打造：嵐台鎮、千帆風車塔群、雲海崖與風台管制員席薇亞，風向、陣風與背風區決定探索路線 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-008/)** · [`docs/demos/floor-008/`](./docs/demos/floor-008/) |
| **🎋 第 10 層《和風竹林與武士之城》3D／2D 主線 Demo** | 社群樓主 `@james941022` 打造：《靜與鋒》劇情分支演出、和風竹林小徑、武士城探索、鎖敵彈反、小地圖、存檔續玩、SoundForge 音效包、新桐人實載與 3D／2D 切換 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-010/)** · [`docs/demos/floor-010/`](./docs/demos/floor-010/) |
| **🌊 第 15 層《潮汐鹽峽與懸索渡口》3D 完整世界＋Boss 戰** | 社群樓主 `@Lun8211` 打造：圓盤擴建鹽峽探索、農莊牲畜／麥田與可進入礦口／古塚丘、重做瀑布與岩壁鏡頭、原生清晰度與室內避雨、46 骨桐人與 SAO 劍技、5/5 互動 NPC、克萊斯 Boss 戰、跨分頁存檔保護、手機觸控與中英雙語 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/)** · [Boss 戰](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/boss.html) · [`docs/demos/floor-015/`](./docs/demos/floor-015/) |
| **🌿 第 16 層《濕木雨林與鱷魚王》3D 世界＋經典版** | 層主 `@isc777` 重製（初稿 `@roblox01011`）：水深過頂的雨林沼澤、水上主城汲脈鎮與守層 Boss「鱷魚王琦利克」；保留舊版世界 `classic.html` 與換殼隱者野外菁英戰 `boss.html` | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-016/)** · [舊版世界](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-016/classic.html) · [換殼隱者戰](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-016/boss.html) · [`docs/demos/floor-016/`](./docs/demos/floor-016/) |
| **☀️ 第 20 層《太陽平原與古石陣》3D 實機版＋2D 原型** | 社群樓主 `@SYZBZ` 打造：Three.js 3D 實機版（`3d.html`）與 Canvas 2D 原型雙入口，真實影子日晷循環、子午營／砂光村實景、日照熱壓與守晷者影楔／Switch 戰 | **[▶️ 3D 實機版](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-020/3d.html)** · [2D 入口](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-020/) · [`docs/demos/floor-020/`](./docs/demos/floor-020/) |
| **⛵ 第 24 層《帕納雷澤與決鬥小島》3D 實機世界** | 社群樓主 `@YiShan8787` 打造：淡水湖群島與浮橋漁港主線、可切換桐人／亞絲娜／有紀、全層地圖／目標指引／載入重試、技能書與劍技特效、商店／鐵匠／釀造／小遊戲、合照系統、季節聖誕樹與 Boss 戰（委託獎勵防遺失） | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-024/)** · [`docs/demos/floor-024/`](./docs/demos/floor-024/) |
| **🩸 第 25 層《最初的慘劇之層》3D 要塞地圖（v0.1）** | 層主 `@Complexcattt-1105` 打造：8 個空間節點飛行觀測、4 種天氣與濕地反射、動畫 NPC 與守層 Boss 階段前搖預覽、戰術 HUD 與程式化雨風聲景 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-025/)** · [`docs/demos/floor-025/`](./docs/demos/floor-025/) |
| **🌳 第 26 層《大樹之丘與領頭羊鎮》3D 版（山丘與大樹）** | 層主 `@justatipfromthedeadsequoiatree` 打造：兩小時完整日夜、40 隻綿羊與 6 隻山羊跟隨作息、樹下靜坐演出、東坡塌陷空洞預警與爬根脫困、中英雙語與減少閃爍開關（鎮內與戰鬥未開放） | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-026/)** · [`docs/demos/floor-026/`](./docs/demos/floor-026/) |
| **🐉 第 27 層《龍眠溪谷與隆貝爾》M4 真 3D 版（v39）** | 社群樓主 `@james941022` 打造：Three.js r170 真 3D 溪谷與真模型湖邊小鎮（含 2D fallback）、120/240 秒龍眠呼吸相位、震動／熱雙計量、三分支與磐瞳 Boss 戰 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-027/)** · [`docs/demos/floor-027/`](./docs/demos/floor-027/) |
| **🐺 第 28 層《狼之原》3D 嗅跡與風向原型** | 社群樓主 `@clktease` 打造：草地／碎石／溪水嗅跡累積衰減、風向預報、林中小屋與新 NPC、暴風雨落雷、狼群追蹤 AI、中英日多語與「黑岩狼王・朔牙」Boss 戰 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-028/)** · [Boss 戰](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-028/boss.html) · [`docs/demos/floor-028/`](./docs/demos/floor-028/) |
| **🧊 第 29 層《薄冰湖與繫舟鎮》3D 實機世界（v0.30.0）** | 層主 `@dick12339-arch` 打造：可從頭通關至守層 Boss 的 3D 世界，含藍／白／灰冰承重與融刻規則、滿閘廳洛德倫王戰與 35 秒王房觀賞、29 盞引航燈、八拱橋、渡誌委託／鍛造、46 骨桐人、手機觸控與銜接 F030 旗標 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-029/)** · [`docs/demos/floor-029/`](./docs/demos/floor-029/) |
| **☔ 第 30 層《聽雨驛特里鐘與三十雨鐘》3D 世界＋Boss 戰** | 先驅初稿 `@roblox01011`（層主優先保留 `@Weiqueren`）：雨鐘主城 3D 探索、聲景系統與 Boss 廳 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-030/)** · [Boss 廳](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-030/boss.html) · [`docs/demos/floor-030/`](./docs/demos/floor-030/) |
| **🏰 第 31 層《灰石鎮與雙徽要塞》3D 實機世界＋2D 互動地形圖** | 層主 `@angbp833-dotcom`（初稿 `@james941022`）：可步行 3D 世界（灰石鎮、貧民窟、湖中雙徽要塞、黑霧深林與秘銀礦谷）、13 種室內場景與 2 條可玩任務，並附 `map.html` 2D 互動地形圖 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-031/)** · [2D 地形圖](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-031/map.html) · [`docs/demos/floor-031/`](./docs/demos/floor-031/) |
| **🌄 第 32 層《虹瀑群峰與藏風谷》3D 晨市探索＋手機全圖** | 社群樓主 `@CyberNovaPixelPulse` 打造：Three.js r187 晨市步道探索、香草烤梨製作、同步塔鐘日夜光照、跨樓層 `.sao.json` 存檔互通，並提供手機全圖入口 `mobile/` | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-032/)** · [手機全圖](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-032/mobile/) · [`docs/demos/floor-032/`](./docs/demos/floor-032/) |
| **🏹 第 34 層《競獵之森與獸道哨站》3D 哨站鎮** | 社群樓主 `@jacky013579` 打造：Three.js 哨站鎮 3D 世界（243 棟分區建築、第二期五獵區、鍛造與共用天空／音效、驅趕／獵殺路線），保留 2D 生態告示板 `board.html` | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-034/)** · [2D 告示板](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-034/board.html) · [`docs/demos/floor-034/`](./docs/demos/floor-034/) |
| **🌲 第 35 層《迷路森林》3D 機制原型** | 層主 `@cccc4545`（初稿 `@roblox01011`）：36 區「一分鐘換位」森林、成群醉狂猿人、老傑夫入口攤位與「背教者尼可拉斯」聖誕活動 Boss（僅鍵鼠、未實裝主城與存檔） | **[▶️ 試玩原型](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-035/)** · [`docs/demos/floor-035/`](./docs/demos/floor-035/) |
| **🏛️ 第 38 層《巨構峽谷／科里基昂主城》3D 試走版＋地形圖** | 層主 `@hozircon` 打造：石門、下山道、城外農牧區、平原城區與洞內一體步行（`play.html`），並附 `m3.html` 全層立體地形白盒（開發中，無 NPC／任務／戰鬥） | **[▶️ 主城試走](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-038/)** · [立體地形圖](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-038/m3.html) · [`docs/demos/floor-038/`](./docs/demos/floor-038/) |
| **⛓️ 第 40 層《監獄都市傑伊雷烏姆》3D 試作（v1.0.4）** | 社群樓主 `@chiaomao666` 打造：3D 城市探索、502 公尺戶外路線、野外練等、自由飛行、迷宮 HP 同步與直達守層王房 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-040/)** · [`docs/demos/floor-040/`](./docs/demos/floor-040/) |
| **🏖️ 第 41 層《永夏海岸與白貓小鎮》3D 實機漫遊** | 社群樓主 `@michaelthwan` 精雕力作：電影級接觸陰影與全城烘焙間接光、九區步行與風水煙霧動態地標、共用模型圖鑑、南岸吊橋與 **歸港獸・澪單人試煉** | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-041/)** · [Showcase](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-041/showcase.html) · [`docs/demos/floor-041/`](./docs/demos/floor-041/) |
| **🌸 第 43 層《星芒花海與孤塔》3D 地圖與初戰** | 層主 `@waterdolphinkiller` 打造：34 個機位導覽五色花海與重做五境外觀、塔頂天坑與蛋殼孵化預覽、城鎮生活與 8 條支線，並可步行接第一幕任務在淺紫花海以劍技迎戰線軸木傀與紅綢剪娘（建設中，層主戰未開放） | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-043/)** · [`docs/demos/floor-043/`](./docs/demos/floor-043/) |
| **💧 第 45 層《琉璃水都與千瀑花園》3D 全層探索（v0.10.4）** | 社群樓主 `@KuoBoss` 打造：5.6 km 全層探索原型、飛行／步行切換、九條支路、下切河床與溢流瀑幕、澄階上城、無 UI 拍照與性能解放設定 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-045/)** · [`docs/demos/floor-045/`](./docs/demos/floor-045/) |
| **🐢 第 46 層《無字殿院・倒影戰》3D Boss 戰切片** | 社群樓主 `@olivervvvv` 打造：Three.js r187 寫實 PBR 園林院落、臨池雙亭「照影亭／待晴亭」爬山廊觀測喊位與守層 Boss「無字碑・贔屓」三階段純單機 Boss 切片 | **[▶️ 挑戰 Boss](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-046/)** · [`docs/demos/floor-046/`](./docs/demos/floor-046/) |
| **🌸 第 47 層《回憶之丘與繁花之城》3D 原型** | 社群樓主 `@jimmy77733` 打造（初稿 `@roblox01011`）：弗洛莉亞全建築可進入與生活小遊戲、《靈魂之花》護送及原創「繁花女王・維奧拉」Boss 戰 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-047/)** · [`docs/demos/floor-047/`](./docs/demos/floor-047/) |
| **🏮 第 49 層《邁延山丘與暗夜交易道》第三人稱 3D 世界＋Boss 戰** | 社群樓主 `@dimon-kee` 打造：LINK START 登入、180 分鐘日夜循環、3.0 km 谷底自由行走直達關隘塔、提燈三態驅動桁架蛛、四名 NPC、《試片》支線與曦喚者四階段 Boss 戰。**運行時直讀 `floors/floor-049/` 規格檔**，封存數據會直接改寫 Boss 招式判定；接共用桐人骨架、SAO HUD、中英雙語與手機觸控 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-049/)** · [`docs/demos/floor-049/`](./docs/demos/floor-049/) |
| **⚖️ 第 52 層《懸穀城與逆秤糧廊》3D 實機世界（v0.15.0）** | 層主 `@dick12339-arch` 打造：雙結局完整主線與「司秤獸・鐵頷」Boss 戰、扛糧袋抗陣風秤重規則、糧路簿與拓印／實景地圖、索道與 46 骨桐人、手機觸控與上下層旗標銜接 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-052/)** · [`docs/demos/floor-052/`](./docs/demos/floor-052/) |
| **🐋 第 54 層《月桂城的候鯨夜》3D 試玩版** | 層主 `@jerry860416-del` 打造：主線《退後一步》與《候鯨圓舞曲》舞會（另附 `?scene=ball` 捷徑）、花徑與「王街槍騎・阿斯特」Boss 戰、4 條支線、採花編冠／下廚／旅店相簿合照、中英雙語與手機觸控 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-054/)** · [舞會捷徑](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-054/?scene=ball) · [`docs/demos/floor-054/`](./docs/demos/floor-054/) |
| **🛡️ 第 55 層《格朗札姆 — 鋼鐵之城》3D 原型** | 社群樓主 `@jimmy77733` 打造（初稿 `@roblox01011`）：血盟騎士團總部、全建築可進、雪原白龍 X'rphan 與迷宮「裂谷鑄鐵君主・巴爾幹」Boss 戰 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-055/)** · [`docs/demos/floor-055/`](./docs/demos/floor-055/) |
| **🪨 第 56 層《帕尼村與巨樹古道》3D 實機世界** | 社群樓主 `@jimmy77733` 打造：岩鑿村落與全建築可進、巨樹螺旋棧道瞭望台、聽搖籃曲入眠的 Geocrawler、13 位作息 NPC 與「守門巨像」Boss 戰 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-056/)** · [`docs/demos/floor-056/`](./docs/demos/floor-056/) |
| **🌫️ 第 58 層《琉璃汐城・霧鎖鏡湖》3D 原型** | 社群樓主 `@dominickwan1025` 打造：退潮鏡湖／漲潮濃霧（2.0 m）與石橋側滑機制、正午／黃昏／星夜切換、鐘樓排水閥門、PvP 伏擊與 Boss 解鎖流程 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-058/)** · [`docs/demos/floor-058/`](./docs/demos/floor-058/) |
| **🌬️ 第 59 層《丹納克與風之高原》3D 實機世界＋Boss 戰** | 社群樓主 `@andyy0216` 打造：14 棟半木構建築、8 座轉動冷鋼風車、55,000 株 GPU 草海、4 位 360° PBR 綁骨 NPC、三種天候切換與「斷風鐵翼・風脊調律者」Boss 戰 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-059/)** · [Boss 戰](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-059/boss.html) · [`docs/demos/floor-059/`](./docs/demos/floor-059/) |
| **🧱 第 60 層《築夢之城・拆城那天》3D 建造機制原型** | 社群樓主 `@rg147258` 打造：結合「故事試玩／建鎮試玩」與自研原生 WebGL 2「3D 試走」背風坪街區（無需 Three.js），支援季節晴雨與街坊互動 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-060/)** · [`docs/demos/floor-060/`](./docs/demos/floor-060/) |
| **🏯 第 61 層《湖心城堡賽爾姆堡》3D 實機版（持續建設中）** | 社群樓主 `@yijye` 打造：依原作動畫與設定集重建賽爾姆堡全層佈局與亞絲娜的家，支援步行／飛行與互動小地圖；已開放守層王戰鬥、重做轉移門廣場／大木屋／迷宮島／針葉島／八座小島與有紀精細版，並外置重資產（仍標註未完成、持續精雕中） | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-061/)** · [`docs/demos/floor-061/`](./docs/demos/floor-061/) |
| **🔔 第 68 層《灰燼聖都・鐸瓦倫》3D 原型（雙鐘開橋＋遭遇戰）** | 社群樓主 `@5000user5000` 打造：彩窗廣場、井下聖堂與升降井碑文，敲響「初誕之鐘」與「長眠之鐘」降下年祭橋，並加入井南獵犬遭遇戰、爐邊拓碑支線、自動鎖敵與中英雙語 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-068/)** · [`docs/demos/floor-068/`](./docs/demos/floor-068/) |
| **❄️ 第 69 層《敗兵殿》3D 全層試走版（v0.2）** | 層主 `@luckystar7810` 打造：直徑 3.2 km 寒帶冰原可步行探索，含爐心鎮與爐心石、四座封滿兵器的永恆冰柱（刀／槍／劍／斧）、白松林迷宮、冰裂谷與沉睡湖（僅探索，尚無戰鬥／對話／任務） | **[▶️ 場景漫遊](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-069/)** · [`docs/demos/floor-069/`](./docs/demos/floor-069/) |
| **📚 第 73 層《回聲書塔》3D 可玩原型（v0.1）** | 社群樓主 `@Themaximum929` 打造：WebGL 2 低語書市與真偽迴廊審判庭場景、程序化聲景與雙模式（含選用 LLM 接入）NPC 對話猜謎系統 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-073/)** · [`docs/demos/floor-073/`](./docs/demos/floor-073/) |
| **🗝️ 第 74 層《卡姆戴特》3D 探索原型＋完整世界（v0.2.0）** | 社群樓主 `@waqas86812` 打造雙入口：`floor-074/` 為補給街與琥珀鑰匙旅舍原型（`v0.2.0-alpha.3`）；`world/` 為 2,700 m 第三人稱完整 3D 世界《看得見的回家路》，可切換桐人／亞絲娜／有紀、接 4 項任務與劍技戰鬥 | **[▶️ 完整 3D 世界](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-074/world/)** · [旅舍原型](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-074/) · [`docs/demos/floor-074/`](./docs/demos/floor-074/) |
| **⚡ 第 76 層《弧光之層 Arcturia》3D 世界（v3.42）** | 社群樓主 `@STYATSD` 打造未竟上層首發實機：風晶山貫通版、90 秒實時弧流光帶、浮島管線迷宮、水晶洞、蒸汽柱動畫與待機活化 NPC 支線、斬擊窗／軟鎖定／閃避取消打磨、旗艦與競技場建模（招式名牌＋半血外觀）與直達 Boss 戰 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-076/)** · [`docs/demos/floor-076/`](./docs/demos/floor-076/) |
| **☁️ 第 80 層《雲層穿破點》3D 電影光影與生存檢視器（v0.14）** | 社群樓主 `@jeffery0103` 打造：寫實渲染與 CC0 模型、餘燼亭室內大廳、低溫／風害模擬、高空體積雲、手機共用觸控 HUD 與共用 LINK START 開場 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-080/)** · [`docs/demos/floor-080/`](./docs/demos/floor-080/) |
| **⭐ 第 84 層《星穹鋼鐵之城》單機 3D 動作 RPG** | 社群樓主 `@Angus20030` 打造未竟上層動作 RPG（Three.js WebGPU/TSL + Rapier3D）：配重井／巨鏡解謎、三衡風橋黃銅路引、即時晝夜天氣與雨聲、層主角色模型、一命封存、Switch 連攜與五階段「星穹鋼鐵帝王」Boss 戰 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-084/)** · [`docs/demos/floor-084/`](./docs/demos/floor-084/) |
| **💧 第 85 層《尼德拉特與清流石窟》3D 全層試玩（v0.3）** | 社群樓主 `@YiShan8787` 打造：主城尼德拉特、五段野外、清流石窟與「三頭漩渦」首領進場、可切換桐人／亞絲娜／有紀、翻滾與大招特寫、菁英魔物與目標指引、縮放拖動全層地圖、載入失敗自動重試、貼圖記憶體減三分之一與手機減面模型 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-085/)** · [`docs/demos/floor-085/`](./docs/demos/floor-085/) |
| **🏛️ 第 87 層《銀蝕大地與摺鋼聖殿》3D 場景展示（機制原型）** | 社群樓主 `@momo4091` 打造：第一／第三人稱走訪銀棲鎮、石橋、銀蝕平原至摺鋼聖殿與無垢之庭，支援手機觸控與手把（註明：僅場景與移動、無戰鬥） | **[▶️ 場景漫遊](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-087/)** · [`docs/demos/floor-087/`](./docs/demos/floor-087/) |
| **🕰️ 第 90 層《蒼穹迴廊》1:1 3D 實機世界（v5.8）** | 社群樓主 `@tommykm` 打造最終十層前哨：頭頂遮天偏心冷白鋼巨鐘與 12 秒巨擺、守燈廊立體山城、星火大酒館、正南外懸白大理石燈火觀景長廊俯瞰八十九層萬家燈火、無頂星海圓形劍塚與 224 檔本地音效／BGM | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-090/)** · [`docs/demos/floor-090/`](./docs/demos/floor-090/) |
| **🌸 第 93 層《未曉櫻庭與守誓騎士城》3D 四圖試玩版** | 社群樓主 `@NatsusakaCalice` 打造：Three.js r187 四張地圖串聯（守誓騎士城、櫻並木道、櫻花山與眠櫻庭守層戰）、主線第 1 章可玩（北城門艾芮、立誓與三劍教學）、櫻花瓣雙翼守層 Boss、規格 v1.0、2 名 AI 隊友、中英雙語與桌機／手機同網址遊玩 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-093/)** · [`docs/demos/floor-093/`](./docs/demos/floor-093/) |
| **🌙 第 95 層《星海皓月之下》3D 原型** | 層主 `@ABSDEATH` 打造：直徑 1.30 km 的原型，地面是共用水面，外圍是石材競技場牆，角色是動漫風桐人，可切換飛行、第三人稱和第一人稱，並接入共用登入、選單、任務、商店和存檔。設計中的沙漠、雪山、森林、城市、怪物和 Boss 尚未放入 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-095/)** · [`docs/demos/floor-095/`](./docs/demos/floor-095/) |

<details>
<summary>🧪 展開 1 座純 2D 資料驅動互動機制原型（第 11 層載重吊橋）</summary>

| 2D 機制原型 | 亮點特色 | 試玩 / 原始碼 |
| :--- | :--- | :--- |
| **🌉 第 11 層《塔夫特主城與鋼鐵橋谷》載重吊橋互動原型** | `@james941022` 打造：即時載重傾角物理（60%/80%/100% 觸發 3°/6°/9° 傾斜與索鳴）與單人檢修棧道承重試玩 | **[▶️ 試玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-011/)** · [`docs/demos/floor-011/`](./docs/demos/floor-011/) |

</details>

| 開發者入口＆全塔共用實機試驗場（6 座）＋文字潛行引擎 | 說明 | 入口 / 原始碼 |
| :--- | :--- | :--- |
| **🛠️ 認領樓層＆共用 3D 資產庫** | 想開發你的專屬樓層？一鍵認領（含 F76–F99 開放認領區！）＋取用 **48 款跨層全彩／動畫 PBR 模型（`88.96 MB`）＋第 1 層 22 款主體模型（含 `_lite`／`_phone` 共 38 個 `.glb`，合計 86 個共用 `.glb` 檔）**與光影模組 | **[⚔️ 認領樓層](https://github.com/waterdolphinkiller/sao-100-floors/issues/new?template=floor-claim.yml)** · **[💬 Discord 社群](https://discord.gg/B5aDevWKFs)** · **[🎨 3D 資產庫](./assets/README.md)** · **[🧊 全彩 PBR 圖鑑網頁](https://waterdolphinkiller.github.io/sao-100-floors/shared/models/)** · **[📢 開發者公告 #150](https://github.com/waterdolphinkiller/sao-100-floors/discussions/150)** |
| **🌌 Sky Lab（v0.3）＆ Near-Weather 近景天氣示範** | 共用天空 `v0.3` 實機預覽：JST 現實塔鐘、四季、日月蝕、真實星表（BSC5 旋轉＋鏡像）、流星雨、低閃爍模式；搭配 `near-weather` 鏡頭前雪花／雨絲／水珠示範 | **[▶️ 開啟 Sky Lab](https://waterdolphinkiller.github.io/sao-100-floors/demos/sky-lab/)** · **[❄️ 近景天氣示範](https://waterdolphinkiller.github.io/sao-100-floors/shared/near-weather/)** · [`docs/shared/sky/`](./docs/shared/sky/README.md) |
| **🗡️ Kirito Multi-Form 3D Avatar Lab（v2.0.0）＆動作圖鑑** | 跨層共用 46 骨角色與 **71 組動作庫**、8 款共用武器、左小臂聖騎士重盾、轉移結晶、ACAL/Hitstop 即時檢視、標準 **65 骨 Blender 範本與 6 組姿勢**（`#668`）及可搜尋動作圖鑑庫（`library.html`） | **[▶️ 開啟 Avatar Lab](https://waterdolphinkiller.github.io/sao-100-floors/shared/avatar/)** · **[📖 動作圖鑑庫](https://waterdolphinkiller.github.io/sao-100-floors/shared/avatar/library.html)** · [`docs/shared/avatar/`](./docs/shared/avatar/README.md) |
| **🦎 ACL 生物素材庫＆3D 預覽試驗場** | 全塔野怪、動物與 Boss 統一設計圖鑑（`v0.2.0` 已登記 **81 筆資產**）、動作預覽、樓層試接包下載與 3D 預覽試驗場（`preview.html`） | **[▶️ 開啟 ACL 素材庫](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/)** · **[🧪 3D 試驗場](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/preview.html)** · [`docs/creature-library/`](./docs/creature-library/README.md) |
| **📱 共用系統選單 UI＆觸控 HUD 試驗場** | 原生系統選單（6 導覽＋19 SVG 圖示）、RFC-0004 手機雙指觸控 HUD 試驗場（`aincrad-hud`）與 3 行接入的共用 `LINK START` 登入過場 | **[選單預覽](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-ui/)** · **[觸控 HUD 試驗場](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-hud/)** · **[LINK START 示範](https://waterdolphinkiller.github.io/sao-100-floors/shared/link-start-demo.html)** · [`docs/shared/aincrad-ui/`](./docs/shared/aincrad-ui/README.md) |
| **🏛️ RFC-0011 艾恩葛朗特全塔主程式（試驗雛形）** | 全塔統一掛載與跨層切換隔離雛形（登入一次、共用輸入與選單、切換樓層與場景；試驗用非正式入口，各層原單獨網址照舊） | **[▶️ 開啟主程式雛形](https://waterdolphinkiller.github.io/sao-100-floors/shared/shell/)** · [`docs/shared/shell/`](./docs/shared/shell/README.md) |
| **⚡ Link Start 文字潛行遊戲引擎** | `@HentaiP` 打造「引擎算世界狀態、模型只負責敘事」Python 原型，可載入倉庫 **75 個已建檔樓層**真實氣候／NPC／旗標開玩（已重寫進 `The Seed` Python SDK） | **[📂 查看引擎與試玩教學](./prototypes/link-start/README.md)** · [`systems/cardinal/`](./systems/cardinal/README.md) |

---

## 🎬 36 秒實機綜合預告（F026 → 041 → 043 → 061 → 015 → 090）

<p align="center">
  <a href="https://github.com/waterdolphinkiller/sao-100-floors/raw/main/.github/sao-100-floors-trailer.mp4">
    <img src="./.github/sao-100-floors-trailer.webp" alt="SAO 100 Floors 36s Official 3D Showcase Trailer" width="100%" />
  </a>
</p>

<p align="center">
  ▶️ <a href="https://github.com/waterdolphinkiller/sao-100-floors/raw/main/.github/sao-100-floors-trailer.mp4"><b>觀看／下載 720p 有聲完整版 36 秒 MP4（sao-100-floors-trailer.mp4）</b></a><br/>
  <sub>Music: "Strength of the Titans" — Kevin MacLeod (<a href="https://incompetech.com/">incompetech.com</a>) · CC BY 4.0</sub>
</p>

---

## 🏰 計畫願景（Why This Exists）

如果只是做一款傳統鍵鼠或普通 VR 網遊，就失去了茅場晶彥當年仰望天空時所追尋的意義——**沒有真實的感知與物理環境模擬，就不是真正的鋼鐵之城。**

全感官腦機介面（FullDive）與即時高擬真環境模擬仍是前沿硬體與底層技術難題；但今天 AI（大語言模型、生圖、3D 資產、音樂生成、結構化知識庫）已經極其強大。這意味著全球玩家**現在就可以先完成所有「非硬體瓶頸」的世界資產與系統規格**：

| 模組 | 我們現在就要建造的內容 | 對應目錄 |
| :--- | :--- | :--- |
| 📜 **劇本與世界觀** | 主線事件、攻略組戰役、支線任務、公會歷史、日常事件與時間線 | [`floors/`](./floors/) / [`lore/`](./lore/) |
| 🧑‍🎨 **人物與 NPC** | 攻略組、生活玩家、鐵匠/情報商、原創同人角色與 AI NPC 人格卡 | [`systems/characters/`](./systems/characters/) |
| 👹 **Boss 與生態** | 1～100 層守層 Boss 機制、階段轉換、弱點、LA 掉落、野外生態鏈 | [`systems/bosses/`](./systems/bosses/) |
| ⚔️ **技能體系** | 無魔法設定下的劍技（Sword Skills）、武器熟練度、鍛造/料理/採集等生活技能 | [`systems/skills/`](./systems/skills/) |
| 🗺️ **地圖與建築** | 每層直徑與空間比例、主城、迷宮區、野外地形、隱藏區域與空間拓撲 | [`floors/`](./floors/) |
| 🌦️ **全感官環境規格** | **面向未來的核心！** 每層的風向、氣溫、濕度、重力、氣味、材質觸感、晝夜光照與聲景參數 | [`floors/`](./floors/) |
| 🎵 **音樂與聲景** | 城鎮 BGM、迷宮氛圍、Boss 戰編曲規格、開源音訊/MIDI 與 AI 生成提示詞 | [`audio/`](./audio/) |

**我們的目標不是寫一堆散落的同人小說，而是打造一座「人類可讀、AI 可解析、未來引擎可直接載入」的開源百層世界數據庫。**

---

## 🏛️ 百層統一設計聖經（開發前必讀依據！）

100 層世界最難的不是技術，而是 <strong>「每層獨一無二，合起來又是同一座艾恩葛朗特」</strong>。本倉庫已建立七份核心依據，確保全球玩家與 AI 協作不跑偏、不崩壞：

| 權威依據文件 | 解決什麼難題 |
| :--- | :--- |
| [**🏛️ 十幕垂直生態總綱（STRATA_BIBLE.md）**](./lore/STRATA_BIBLE.md) | 將 1–100 層劃分為 10 大幕（氣候、建築語言、鋼鐵可見度 10%→100%）與 **20:50:30 精雕節奏**，杜絕大雜燴 |
| [**📈 全塔數值、公式與核心機制（CORE_MECHANICS_SPEC.md & progression-curve.yaml）**](./systems/CORE_MECHANICS_SPEC.md) | 統一 EXP／STR-AGI 雙屬性／HP 曲線（對標原著 Lv.75 ≈ 14,600 HP）、劍技幀數據、5 類 NPC、戰爭迷霧地圖與 F01–F100 礦材經濟階梯 |
| [**🧵 跨層伏筆與接力長線（CROSS_FLOOR_THREADS.md）**](./lore/CROSS_FLOOR_THREADS.md) | 像美劇編劇室一樣維護共享長線（名劍、商隊、76–100 層未完名冊），讓 100 層織成一張活網 |
| [**✍️ 劇情頂級工藝標準 & 優勝演進制（NARRATIVE_CRAFT_STANDARD.md）**](./lore/NARRATIVE_CRAFT_STANDARD.md) | 用最新 Multi-Agent 敘事技術打磨劇本；設六維 100 分量表與 **`[Upgrade Challenge]` 品質覆寫機制**，寫得不夠好就會被更強版本演進替換！ |
| [**🎨 全塔統一 3D 美術風格與寫實 PBR 聖經（ART_DIRECTION_BIBLE.md）**](./ART_DIRECTION_BIBLE.md) | 鎖死「日系半寫實電影級 3D（環境 100% 寫實 PBR × 角色日系半寫實）」、1m 統一尺規與 AI 3D 畫風鎖定詞，杜絕百層畫風割裂 |
| [**🛠️ 2026–2027 頂級 Web 3D 技術與特效手冊（TECH_STACK_AND_ENGINE_MANUAL.md）**](./TECH_STACK_AND_ENGINE_MANUAL.md) | 給開源開發者與 AI 代理的實戰聖經：Three.js WebGPU + TSL + Rapier3D、第 41 層電影級 Contact AO 接觸陰影、100 層單殼串流與全服共用 LINK START 登入模組 |
| [**🏆 攻略級完工頂級遊戲開發驗收標準（AINCRAD_GOLD_STANDARD.md）**](./AINCRAD_GOLD_STANDARD.md) | 五階精雕段位制度（禁止以文檔冒充遊戲完工）＋ **`🟢 攻略級完工` 八大頂級工程鐵律**（真實物理零穿模、電影級 PBR 光影、空間聲景、真人骨骼動作、無魔法動作 Boss 戰、60 FPS＋雙人實機通關簽核） |

---

## 🔓 開放治理：開發計畫大家都可以改，設定衝突有明確裁決！

這個倉庫不屬於任何單一作者，**連同開發路線圖本身也是開源的**：

1. **想修改開發計畫或架構？** 直接編輯 [`ROADMAP.md`](./ROADMAP.md) 提交 PR，或在 [`rfcs/`](./rfcs/) 發起一份 RFC 提案，由社群公開討論與決議。
2. **想認領某一層（成為層主 / Floor Keeper）？** 查看 [**🏰 100 層即時點亮互動塔圖**](https://waterdolphinkiller.github.io/sao-100-floors/) 或 [`floors/INDEX.md`](./floors/INDEX.md)，挑選尚未完工的樓層，開啟「認領樓層」Issue 即可開始建造！
3. **想擴寫或修改別人的設定？** 我們制定了清晰的四級 [**《設定修改與衝突裁決法典》**](./lore/CONFLICT_AND_EDIT_POLICY.md)——無痛優化直接合、相容擴寫 `@原作者`（7 天靜默防卡死）、核心改寫尊重原作者否決權，且設有《酒館傳聞與異聞錄》平行收容出口，不讓好創意白費。
4. **歡迎人類 × AI 協作！** 你完全可以用 AI 輔助發想、繪製概念圖、編曲、校對設定，但請遵守 [`AI_COLLABORATION.md`](./AI_COLLABORATION.md) 確保品質與世界觀一致。

---

## 🏅 貢獻者榮譽與互動回饋（不只是交文檔！）

每一位參與建造的玩家，都能獲得屬於艾恩葛朗特的專屬儀式感與視覺回饋（詳見 [`docs/REWARDS.md`](./docs/REWARDS.md)）：

- 🗿 **刻名黑鐵宮生命之碑**：合併首個 PR 即永久登上 [`MONUMENT_OF_BUILDERS.md`](./MONUMENT_OF_BUILDERS.md)。
- 🏰 **層主冠名權 & 常駐 NPC**：建成某一層的層主可獲得永久署名，並**將自己的原創角色設為該層主城常駐 NPC**！
- 🏆 **LA 終結者（Last Attack Bonus）**：提交讓某樓層正式點亮為 `🟢 已完工` 的最後一個關鍵 PR，獨享全層唯一的 LA 榮譽紀錄！
- 🪪 **專屬 SAO 玩家狀態卡（SVG）**：自動生成可貼到你個人 GitHub Profile 的 NerveGear 狀態卡！
- ⚡ **SAO 系統公告機器人 + 即時點亮塔圖**：開 Issue、提 PR、合併 PR 都會收到 NerveGear 系統播報，並實時點亮 [**100 層互動塔圖**](https://waterdolphinkiller.github.io/sao-100-floors/)！

<p align="center">
  <a href="./docs/REWARDS.md">
    <img src="./docs/cards/waterdolphinkiller.svg" alt="SAO 100 Floors Player Card Example" width="520" />
  </a>
</p>

### 🛡️ 卡迪納爾議會・核心維護者與領域代表（Cardinal Council）

> 名單與狀態卡由 [`MAINTAINERS.md`](./MAINTAINERS.md)、[`rfcs/`](./rfcs/)、`floors/` 先驅署名與 [`tools/ledger/`](./tools/ledger/) 貢獻帳本自動同步（點圖前往 [`MONUMENT_OF_BUILDERS.md`](./MONUMENT_OF_BUILDERS.md) 檢視完整徽章與個人主頁連結）。

<p align="center">
  <a href="./MONUMENT_OF_BUILDERS.md">
    <img src="https://waterdolphinkiller.github.io/sao-100-floors/cards/core-council.svg" alt="SAO 100 Floors Cardinal Council" width="900" />
  </a>
</p>

---

## 📂 倉庫結構（完整分類詳見 [`ARCHITECTURE.md`](./ARCHITECTURE.md)）

```text
sao-100-floors/
├── ARCHITECTURE.md           # 🌐 完整遊戲架構與「共用 vs 單層」檔案歸屬總圖
├── README.md / .en.md / .ja.md # 繁中／英文／日本語三語首頁
├── ROADMAP.md                # 活文檔：可由社群 PR 修改的開發計畫
├── CONTRIBUTING.md           # 參與方式、PR 規範、層主制度（另備 CONTRIBUTING.en.md）
├── AGENTS.md                 # AI 代理開發守則與 ACL／共用系統接入規則
├── MAINTAINERS.md            # 核心維護者與領域代表權威名冊
├── AI_COLLABORATION.md       # AI 輔助共創與品質把關指南
├── PLAY_WITH_AI.md           # 🎮 Link Start！即時 AI 潛行試玩指南
├── MONUMENT_OF_BUILDERS.md   # 🗿 黑鐵宮・建造者生命之碑
├── compose.yaml              # 本機 Docker 預覽設定
├── world-pack.yaml           # The Seed World-Pack #001 宣告檔
├── prototypes/               # Link Start 文字潛行引擎等實驗原型
├── rfcs/                     # 重大架構與路線圖修改提案（RFC）
├── lore/                     # 🌐 世界觀憲章、十幕總綱、編年史、跨層伏筆、工藝標準、衝突裁決
├── systems/                  # 🌐 全服共用遊戲系統
│   ├── progression-curve.yaml#   1–100 層數值、Boss 血條、礦材與經濟統一曲線
│   ├── cardinal/             #   卡迪納爾底層系統（感官匯流排、生態平衡、NerveGear HUD）
│   ├── combat/               #   SAO 核心戰鬥法則（劍技硬直、Switch、彈反、安全圈、紅名）
│   ├── skills/               #   技能總庫（有限槽位、0–1000 熟練度、劍技與生活技）
│   ├── items/                #   裝備耐久／強化、結晶系統、礦材與料理總庫
│   ├── bosses/               #   Boss 設計標準與難度曲線
│   ├── characters/           #   跨層人物與 AI NPC 人格卡規範
│   └── guilds/               #   跨層公會與陣營檔案庫（KoB / DKB / ALS / 原創公會）
├── floors/                   # 🏰 1～100 層單層專屬資料夾（每層獨立管理）
│   ├── INDEX.md              #   100 層進度總覽與認領表
│   └── floor-XXX/            #   README / boss / environment.yaml / audio + quests / npcs / rumors
├── audio/                    # 🌐 全服共用音訊庫（sfx/ 通用音效 + bgm/ 全塔主題曲）
├── assets/                   # 🌐 視覺、地圖與 3D 資產輕量化託管規範
├── templates/                # 9 套開箱即用標準模板（樓層/劇本/Boss/角色/技能/裝備/公會/環境/音樂）
├── scripts/                  # ⚙️ MIT 開源自動化工具（校驗、建站、黑鐵宮同步、4 階狀態卡鑄造）
└── docs/                     # 🌐 3D 電影感互動觀測站官網（GitHub Pages 中英日三語）
```

---

## 🚀 5 分鐘加入建造

```bash
# 1. Fork 並 Clone 倉庫
git clone https://github.com/waterdolphinkiller/sao-100-floors.git
cd sao-100-floors

# 2. 查看 100 層總表，選一個你想建設的樓層或系統
# 參考 floors/floor-001/ 示範樣板與 templates/ 模板

# 3. 本機預覽（選用，需要 Docker），開啟 http://127.0.0.1:8000/，按 Ctrl+C 結束
docker compose up
# 開發時改用這行，存檔後瀏覽器自動更新
docker compose up dev

# 4. 執行本地格式檢查
python scripts/validate_floors.py

# 5. 提交 Pull Request，讓全球玩家一起 Review！
```

---

## ⚖️ 非營利同人免責聲明（Disclaimer）

本專案為**非官方、完全非營利的開源同人世界觀共創計畫**，不進行任何商業變現、收費或付費牆機制。

- 《刀劍神域（Sword Art Online / SAO）》原作、相關商標與官方設定版權歸原作者**川原礫**、**KADOKAWA / ASCII Media Works** 及 **SAO Project** 所有。
- 本倉庫嚴禁上傳任何官方遊戲拆包資產、動畫截圖/影片、商業原聲帶（OST）或未經授權的第三方付費素材。
- 所有社群貢獻之原創劇本、數值規格、環境參數、原創美術與原創音樂，僅作同人交流、研究與開源共創用途。

---

## 📜 雙重開源協議（Dual License）

為了保護社群心血不被閉源商業公司白嫖，同時讓技術工具自由流通，本倉庫採用雙重協議：

- **世界觀、劇本、角色、Boss、地圖、環境規格、美術與音樂資產**：採用 [**CC BY-SA 4.0**](./LICENSE-CONTENT)（署名-相同方式分享 4.0 國際）。衍生作品必須標註出處並以相同協議開源。
- **程式碼、資料 Schema、校驗腳本與工具**：採用 [**MIT License**](./LICENSE-CODE)。

詳見 [`LICENSE`](./LICENSE)。
