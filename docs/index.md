# SAO 100 Floors — 刀劍神域 100 層開源共創計畫

> **「必須是真的飛上去的鋼鐵之城。」**
> 在真正的全感官潛行與環境模擬硬體誕生之前，全球玩家與 AI 協作建造艾恩葛朗特 100 層的完整世界觀、劇本、角色、Boss 機制、無魔法劍技、空間地圖、全感官環境規格（`environment.yaml`）與原創音樂藍圖（The Seed World-Pack #001）。

- 官方網站（繁體中文）：https://waterdolphinkiller.github.io/sao-100-floors/
- 英文版網站（English）：https://waterdolphinkiller.github.io/sao-100-floors/en/
- 日文版網站（日本語）：https://waterdolphinkiller.github.io/sao-100-floors/ja/
- 攻略組貢獻排行榜（可驗證公開帳本）：https://waterdolphinkiller.github.io/sao-100-floors/leaderboard/
- [ACL 生物素材庫](./creature-library/)（圖鑑、預覽與跨樓層試接）
- [技術架構與創新總覽（tech-architecture.md）](./tech-architecture.md)
- 即時世界狀態 JSON：https://waterdolphinkiller.github.io/sao-100-floors/world-state.json
- Atom / JSON Feed 更新源：https://waterdolphinkiller.github.io/sao-100-floors/feed.xml · https://waterdolphinkiller.github.io/sao-100-floors/feed.json
- GitHub 開源倉庫：https://github.com/waterdolphinkiller/sao-100-floors
- 解耦底層引擎（The Seed）：https://github.com/waterdolphinkiller/the-seed
- 開源協議：世界觀與創作內容採用 **CC BY-SA 4.0**，工具程式碼採用 **MIT License**。

## 目前開發進度

<!-- SEO_MD_PROGRESS_START -->
- **已建檔樓層資料夾**：75 / 100 層
- **已點亮進度**：68 / 100 層（F76–F99 尚有 12 層開放認領）
- **瀏覽器免安裝實機可玩**：49 座（48 座 Three.js WebGL／WebGPU 3D 世界與原型＋1 座資料驅動 2D 原型）
- **跨層共用資源**：共用 3D PBR 模型 86 款（含 48 款跨層 Meshopt 擴充庫＋38 款第 1 層模型）、71 動作 Kirito Avatar v2.0.0（含 `library.html`）、Sky Lab v0.3、近景天氣模組、共用系統選單與雙指觸控 HUD。
<!-- SEO_MD_PROGRESS_END -->

## 核心技術創新亮點

- **神經符號與資料驅動實機執行**：`Cardinal / Link Start` 採「程式算確定性世界狀態＋`json_schema` 動態 `enum` 鎖定 LLM 敘事」（防止無魔法違反與角色幻覺）；第 49 層更直接於運行時讀取 `boss.md` 與 `environment.yaml` 原始檔改變 Boss 機制。
- **全塔共用天文天穹 v0.3（Sky Lab）**：JST 塔鐘、旋轉鏡像化 `BSC5` 真實星表、35 次 NASA 日蝕表、圓錐層高 `dome-heights.json`，並支援光敏感 `reduceFlicker` 保護與 `near-weather` 近景天氣連動。
- **多引擎 Web3D 管線驗證**：同套規格同時跑在 Three.js WebGPU/TSL + Rapier3D（F084）、原生 WebGL2（F060）、電影級接觸陰影 AO（F041）、Hunyuan3D Meshopt PBR + 14/14 L2 共用系統（F015）與 SoundForge 程序化音效合成。
- **AI 原生共用系統接入契約**：透過 `systems/integration/`（S01–S21+）與 `validate_integration.py --json`、`world-pack.yaml`、`.sao.json` 跨層存檔與版本化 ACL 生物庫，支援 AI 代理自動查表接入。
- **可驗證公開貢獻帳本與不可篡改週快照**：`leaderboard/`（v1.1 共同作品先計分）將每週快照寫入 orphan 分支 `ledger-snapshots`，並提供靜態預渲染與 Schema.org `Dataset`。
- **WebMCP 代理唯讀介面**：首頁內建零 UI 的 `cardinal-webmcp.js`，供支援 W3C WebMCP 的瀏覽器代理直接查詢樓層與實機清單。

## 八大開源世界模組

1. 劇本與任務（Stories & Quests）
2. 人物與 AI NPC 人格卡（Characters & AI NPCs）
3. Boss 階段機制與怪物生態鏈（Bosses & Ecosystems）
4. 無魔法劍技與生活技能（Sword & Life Skills）
5. 樓層空間拓撲與上下層迷宮對齊座標（Spatial Maps & Vertical Alignment）
6. 全感官物理環境規格（Sensory `environment.yaml`）
7. 原創配樂與 SoundForge 聲景藍圖（Music & Soundscapes）
8. The Seed 引擎與共用 3D 資產實驗室（`shared/models/`, `shared/avatar/`, `demos/sky-lab/`, `shared/near-weather/`）

## 四級設定修改與衝突裁決規則

- **Tier 1（無痛優化）**：錯字、排版、翻譯，維護者可直接合併並 `@原作者`。
- **Tier 2（相容擴寫）**：支線、新商店、跨層 NPC 串門，`@原作者` 審查（7 天靜默防卡死）。
- **Tier 3（實質改寫）**：預設尊重原作者否決權，並提供 `rumors/` 酒館傳聞平行收錄出口。
- **Tier 4（憲章與路線圖大改）**：於 `rfcs/` 公開討論 72 小時達成社群共識。
