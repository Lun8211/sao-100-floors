---
quest_id: "quest-f016-leaky-still"
floor: 16
recommended_level: 28
strata_act: 2
title_zh: "爐子漏氣"
title_en: "The Leaking Still"
quest_type: "支線任務"
estimated_duration_min: 8
cross_floor_thread: ""
prerequisites:
  - "接下主線"
world_flags_set:
  - "flag_f016_third_still_sealed"
ai_assisted: true
ai_workflow: "層主指定每層要有十個以上支線；AI 撰寫劇情與規則並做進試玩版，用程式自動跑完一次確認流程，待層主審閱"
human_curator: "@isc777"
human_reviewed: false
---

# 支線任務：爐子漏氣

> 聽到沒有？那是水在跑。

## 1. 劇情核心與情感張力

第三口銅鍋的接縫漏氣，巴魯用布塞了三天。每天漏掉的水大約是一個孩子的份，巴魯自己補進去，沒有告訴塔莉亞。

## 2. 觸發條件與感官開場

到東側蒸餾棚找巴魯。隔著兩公尺就聽得到嘶聲。

## 3. 分幕劇本與分支

1. **樹脂**：從三棵老樹上各刮一塊。新樹的太軟，封不住。
2. **封縫**：巴魯抹樹脂，玩家落鎚。接縫亮起來的瞬間敲下去，一共四下，越後面越快。沒對上就重敲那一下，前面敲好的不算白費。

沒有選項。考的是節奏。

| 數值 | 內容 |
| :--- | :--- |
| 樹脂 | 3 塊 |
| 落鎚 | 4 下 |

## 4. 世界狀態變更、獎勵與跨層伏筆

- **世界狀態**：寫入 `flag_f016_third_still_sealed`。第三口鍋現在最安靜，巴魯反而常常去聽它。
- **獎勵**：700 珂爾、風蝕精鋼 ×1。只發一次。
- **伏筆**：無跨層伏筆。
