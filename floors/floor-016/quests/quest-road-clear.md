---
quest_id: "quest-f016-road-clear"
floor: 16
recommended_level: 28
strata_act: 2
title_zh: "倒木清路單"
title_en: "Clearing the Log Roads"
quest_type: "支線任務"
estimated_duration_min: 10
cross_floor_thread: ""
prerequisites:
  - "接下主線"
world_flags_set:
  - "flag_f016_log_roads_cleared"
ai_assisted: true
ai_workflow: "層主指定每層要有十個以上支線；AI 撰寫劇情與規則並做進試玩版，用程式自動跑完一次確認流程，待層主審閱"
human_curator: "@isc777"
human_reviewed: false
---

# 支線任務：倒木清路單

> 鱷魚、蛙兵、鱷魚侍衛都算，六隻為一單。

## 1. 劇情核心與情感張力

倒木路是鎮上的人出門取水的路。最近沒有人敢走，水務處只好貼單子，請會用劍的人先走一遍。

## 2. 觸發條件與感官開場

看廣場的委託板。

## 3. 分幕劇本與分支

1. **清路**：在野外打倒六隻野怪，種類不限。迷根林裡的也算。
2. **蓋章**：找塔莉亞。她記的是今天有幾個人肯往北走，不是你打了幾隻。

沒有選項。

| 數值 | 內容 |
| :--- | :--- |
| 數量 | 6 隻 |

## 4. 世界狀態變更、獎勵與跨層伏筆

- **世界狀態**：寫入 `flag_f016_log_roads_cleared`。委託板上換了新的一張，底下畫著一雙腳印。
- **獎勵**：800 珂爾、沼澤韌革 ×1。只發一次。
- **伏筆**：無跨層伏筆。
