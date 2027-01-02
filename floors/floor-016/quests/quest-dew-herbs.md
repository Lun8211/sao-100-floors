---
quest_id: "quest-f016-dew-herbs"
floor: 16
recommended_level: 28
strata_act: 2
title_zh: "止血草趁露水"
title_en: "Bloodwort Before the Dew Dries"
quest_type: "支線任務"
estimated_duration_min: 8
cross_floor_thread: ""
prerequisites:
  - "主線走到濕木哨站"
world_flags_set:
  - "flag_f016_bloodwort_stocked"
ai_assisted: true
ai_workflow: "層主指定每層要有十個以上支線；AI 撰寫劇情與規則並做進試玩版，用程式自動跑完一次確認流程，待層主審閱"
human_curator: "@isc777"
human_reviewed: false
---

# 支線任務：止血草趁露水

> 紅花，窄葉，長在根旁邊。別拔根，明年還要。

## 1. 劇情核心與情感張力

被鱷魚咬過的傷口會流血不止。希婭的止血膏快用完了。她走不開，現在輪到她聽根。

## 2. 觸發條件與感官開場

到濕木哨站找希婭。

## 3. 分幕劇本與分支

1. **採草**：哨站周圍的五處，靠近最北的一處會有三名蛙兵蹲在草叢裡。
2. **回報**：交給希婭。她先看根還在不在，再看露水。

沒有選項。只剪不拔是玩家自動做的動作，不另外設失敗條件。

| 數值 | 內容 |
| :--- | :--- |
| 止血草 | 5 株 |
| 蛙兵 | 3 名 |

## 4. 世界狀態變更、獎勵與跨層伏筆

- **世界狀態**：寫入 `flag_f016_bloodwort_stocked`。留在土裡的根，隔天早上又冒出兩片葉子。
- **獎勵**：600 珂爾；止血膏的攜帶上限從三盒提高到五盒。只發一次。
- **伏筆**：無跨層伏筆。
