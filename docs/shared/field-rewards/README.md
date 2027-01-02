---
ai_assisted: true
human_reviewed: false
---

# 野外擊殺獎勵

樓層提交怪物這一次生命的擊殺，S06 同時寫入 EXP、Col、物品及重生紀錄。畫面收到交易回執後更新 S36 的 EXP 條與掉落訊息。第 15 層直接入袋，第 24 層保留地面拾取。

## 樓主配置

| 欄位 | 用法 |
| --- | --- |
| 怪物 ID | 與戰鬥資料的物種對齊。地圖上的每個刷怪點另用固定、不同的 `spawnId`，不可用目前怪物陣列順序。 |
| `exp`、`col` | 每殺給的非負整數。EXP 也可用函式從本次交易內的最新等級計算，供等級差衰減使用。 |
| `respawnMs` | 這個刷怪點發完獎後的重生等待時間。樓層可另保留距離或時段條件。 |
| `drops` | 一筆包含 `itemId`、`category`、`name`、選填 `en`、`chance`（0 到 1）、`min` 和 `max`。材料用 `material`；成品裝備用 `equipment` 並提供正整數 `durability`。每件裝備透過 S06 獲得獨立 UID。 |

第 15 層沿用 `MONSTER_DEFS` 的 EXP、Col 和常規材料，可在 [field-loot.js](../../demos/floor-015/field-loot.js) 的 `overrides` 調整數值或用 `extraDrops` 加裝備（目前維持為空、暫不掉裝備）。第 24 層在 [field-loot.js](../../demos/floor-024/field-loot.js) 的 `overrides` 覆寫物種數值，保留普通怪 0 Col 及材料掉落的原設定，並以 `shareGrowth: false`、`shareItems: false` 將等級、經驗與材料留在 `floor024_world.kv`，只共用 Col、獎勵紀錄、冷卻與地面掉落。

## 樓層接法

1. 載入 S06 session 後用 `createFieldRewards({ floor, tables, patch, read, need })`。`patch` 直接傳遞交易結果，`read` 回傳最近一次讀寫的整份存檔。`need(level)` 回傳該等級的升級門檻，兩個試接保留樓層的既有成長曲線。若樓層尚未共用等級或物品，可傳 `shareGrowth: false`（搭配 `readGrowth(w)`）與 `shareItems: false`，改由 `project(w, receipt)` 在同一筆交易寫入本層資料。
2. 每次生成從 `life(spawnId, kind)` 取得生命憑證。 `wait` 大於零先恢復冷卻。怪物實際歸零後傳原憑證給 `settle(ticket, position)`，只有 `paid` 可播新獎勵提示。相同憑證重送回 `duplicate`，冷卻沒到回 `cooldown`。
3. 拾取型傳 `pickup: true`。 `ground()` 在讀檔後恢復尚未過期的掉落，`collect(key)` 只在成功交易後讓地面物品消失。背包滿保留物品。舊進度在 `floorNNN_world` 的其他欄位原樣保留。
4. S36 的 `mountFieldXp` 使用 `{ level, exp, need }`。 `fieldRewardText` 將交易回執轉成非模態文字。EXP 使用獨立的細光槽，白色／全息依 S54 變數上色，系統或頁面減少動態時直接更新。

第 24 層沿用現有 `save-386` 轉接，首次開啟會將本層舊紀錄複製到 S06 的 `floor024_world.kv`，本機舊備份保留。野外新增獎勵與本層顯示的成長／背包資料同筆更新。本層各商店、任務、Boss、跨層等級曲線與整體 Col 定價仍依各自原設定。

## 核對

```sh
node --test docs/shared/field-rewards/tests/rewards.test.mjs docs/demos/floor-015/field-loot.test.mjs docs/demos/floor-024/field-loot.test.mjs
python scripts/validate_integration.py
```

第 15 層在鹽灘擊倒寄居蟹後核對 EXP、Col 與背包，刷新查看原刷怪點，冷卻到再擊倒。第 24 層在蘆葦淺灘擊倒野怪，核對 EXP、地面掉落、拾取、刷新後背包與重生。升級可在隔離存檔把 EXP 設到門檻前一點，驗證升級和溢出經驗。第 24 層離開怪物原地一段距離，待冷卻後返回。
