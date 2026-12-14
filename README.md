![SAO 100 Floors — 刀劍神域 100 層開源共創計畫](./.github/social-preview.jpg)

# ⚔️ SAO 100 Floors — 刀劍神域 100 層開源共創計畫

> **「必須是真的飛上去的鋼鐵之城。」**
> —— 在真正的全感官潛行與環境模擬硬體誕生之前，先用全球玩家與 AI 的力量，把艾恩葛朗特 100 層的靈魂與血肉完整建造出來。
>
> 🌱 **Powered by [`The Seed`](https://github.com/waterdolphinkiller/the-seed)** — 本倉庫為基於純淨開源虛擬世界引擎 **The Seed** 運行的 **001 號社群同人世界實例（World-Pack #001）**；底層引擎、跨世界角色轉移協議（Seed Nexus）與 Web3D 載入器皆已獨立解耦開源於 [`waterdolphinkiller/the-seed`](https://github.com/waterdolphinkiller/the-seed)。

**繁體中文** | [English](./README.en.md) | [🇯🇵 日本語](./README.ja.md) | [🏰 100 層互動點亮塔圖](https://waterdolphinkiller.github.io/sao-100-floors/) | [🎮 第 1 層 3D 實機世界](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/) | [🗺️ 完整遊戲架構總圖](./ARCHITECTURE.md) | [開發計畫](./ROADMAP.md) | [100 層總表](./floors/INDEX.md) | [🏅 榮譽與狀態卡](./docs/REWARDS.md) | [⚖️ 設定裁決規則](./lore/CONFLICT_AND_EDIT_POLICY.md)

---

## 🎮 不只文檔，現在就能玩！3 大實機可玩入口 & 樓主開發入口

本計畫採用 **Data-Driven（資料驅動遊戲）** 架構：倉庫內的樓層檔案是引擎可直接解析的結構化關卡資料庫（`environment.yaml` / `map.yaml` / `frame-data.json` / NPC 作息與任務旗標），並已有 **3 個真實可執行的遊戲與引擎原型**：

| 實機入口 | 說明 | 立刻體驗 / 原始碼 |
| :--- | :--- | :--- |
| **🏰 第 1 層 3D 實機世界＋Boss 戰** | 免安裝瀏覽器 Three.js + PBR + HDRI 實機遊玩：起點之鎮探索、拔劍彈反、AI 隊友 `Switch!` 對戰伊爾方 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/)** · [`docs/demos/floor-001/`](./docs/demos/floor-001/) |
| **☁️ 第 80 層 3D 灰盒實機 Demo** | 社群樓主 `@jeffery0103` 打造的雲層穿破點 3D 互動探索場景 | **[▶️ 立即遊玩](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-080/)** · [`docs/demos/floor-080/`](./docs/demos/floor-080/) |
| **⚡ Link Start 文字潛行遊戲引擎** | 「引擎算世界狀態、模型只負責敘事」Python 原型，直接載入已點亮 30+ 層真實氣候/NPC/旗標開玩與 `--audit` 健檢 | **[📂 查看引擎與試玩教學](./prototypes/link-start/README.md)** |
| **🛠️ 認領樓層＆共用 3D 資產庫** | 想開發你的專屬樓層？一鍵認領＋零門檻取用全站共用 3D 角色/武器/PBR 貼圖與公告總入口 | **[⚔️ 認領樓層](https://github.com/waterdolphinkiller/sao-100-floors/issues/new?template=floor-claim.yml)** · **[🎨 3D 資產庫](./assets/README.md)** · **[📢 開發者公告 #150](https://github.com/waterdolphinkiller/sao-100-floors/discussions/150)** |

---

## 🎬 10 秒 Boss 戰概念預告（Floor 1 → 74 → 75 → 100）

<p align="center">
  <a href="https://github.com/waterdolphinkiller/sao-100-floors/raw/main/.github/sao-100-floors-trailer.mp4">
    <img src="./.github/sao-100-floors-trailer.webp" alt="SAO 100 Floors 10s Boss Battle Trailer" width="100%" />
  </a>
</p>

<p align="center">
  ▶️ <a href="https://github.com/waterdolphinkiller/sao-100-floors/raw/main/.github/sao-100-floors-trailer.mp4"><b>觀看／下載 720p 有聲完整版 10 秒 MP4（sao-100-floors-trailer.mp4）</b></a>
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

100 層世界最難的不是技術，而是 <strong>「每層獨一無二，合起來又是同一座艾恩葛朗特」</strong>。本倉庫已建立六份核心依據，確保全球玩家與 AI 協作不跑偏、不崩壞：

| 權威依據文件 | 解決什麼難題 |
| :--- | :--- |
| [**🏛️ 十幕垂直生態總綱（STRATA_BIBLE.md）**](./lore/STRATA_BIBLE.md) | 將 1–100 層劃分為 10 大幕（氣候、建築語言、鋼鐵可見度 10%→100%）與 **20:50:30 精雕節奏**，杜絕大雜燴 |
| [**📈 全塔數值、公式與核心機制（CORE_MECHANICS_SPEC.md & progression-curve.yaml）**](./systems/CORE_MECHANICS_SPEC.md) | 統一 EXP／STR-AGI 雙屬性／HP 曲線（對標原著 Lv.75 ≈ 14,600 HP）、劍技幀數據、5 類 NPC、戰爭迷霧地圖與 F01–F100 礦材經濟階梯 |
| [**🧵 跨層伏筆與接力長線（CROSS_FLOOR_THREADS.md）**](./lore/CROSS_FLOOR_THREADS.md) | 像美劇編劇室一樣維護共享長線（名劍、商隊、76–100 層未完名冊），讓 100 層織成一張活網 |
| [**✍️ 劇情頂級工藝標準 & 優勝演進制（NARRATIVE_CRAFT_STANDARD.md）**](./lore/NARRATIVE_CRAFT_STANDARD.md) | 用最新 Multi-Agent 敘事技術打磨劇本；設六維 100 分量表與 **`[Upgrade Challenge]` 品質覆寫機制**，寫得不夠好就會被更強版本演進替換！ |
| [**🎨 全塔統一 3D 美術風格與寫實 PBR 聖經（ART_DIRECTION_BIBLE.md）**](./ART_DIRECTION_BIBLE.md) | 鎖死「日系半寫實電影級 3D（環境 100% 寫實 PBR × 角色日系半寫實）」、1m 統一尺規與 AI 3D 畫風鎖定詞，杜絕百層畫風割裂 |
| [**🛠️ 2026–2027 頂級 Web 3D 技術與特效手冊（TECH_STACK_AND_ENGINE_MANUAL.md）**](./TECH_STACK_AND_ENGINE_MANUAL.md) | 給開源開發者與 AI 代理的實戰聖經：Three.js WebGPU + TSL + Rapier3D、第 41 層電影級 Contact AO 接觸陰影、100 層單殼串流與全服共用 LINK START 登入模組 |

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

---

## 📂 倉庫結構（完整分類詳見 [`ARCHITECTURE.md`](./ARCHITECTURE.md)）

```text
sao-100-floors/
├── ARCHITECTURE.md           # 🌐 完整遊戲架構與「共用 vs 單層」檔案歸屬總圖
├── README.md / .en.md / .ja.md # 繁中／英文／日本語三語首頁
├── ROADMAP.md                # 活文檔：可由社群 PR 修改的開發計畫
├── CONTRIBUTING.md           # 參與方式、PR 規範、層主制度
├── AI_COLLABORATION.md       # AI 輔助共創與品質把關指南
├── PLAY_WITH_AI.md           # 🎮 Link Start！即時 AI 潛行試玩指南
├── MONUMENT_OF_BUILDERS.md   # 🗿 黑鐵宮・建造者生命之碑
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
└── docs/                     # 🌐 3D 電影感互動觀測站官網（GitHub Pages 中英雙語）
```

---

## 🚀 5 分鐘加入建造

```bash
# 1. Fork 並 Clone 倉庫
git clone https://github.com/waterdolphinkiller/sao-100-floors.git
cd sao-100-floors

# 2. 查看 100 層總表，選一個你想建設的樓層或系統
# 參考 floors/floor-001/ 示範樣板與 templates/ 模板

# 3. 執行本地格式檢查
python scripts/validate_floors.py

# 4. 提交 Pull Request，讓全球玩家一起 Review！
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
