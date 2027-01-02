---
quest_id: "quest-f016-beat-dongo"
floor: 16
recommended_level: 28
strata_act: 2
title_zh: "別輸給東戈"
title_en: "Do Not Lose to Dongo"
quest_type: "支線任務"
estimated_duration_min: 6
cross_floor_thread: ""
prerequisites: []
world_flags_set:
  - "flag_f016_regatta_dongo_beaten"
ai_assisted: true
ai_workflow: "層主指定每層要有十個以上支線；AI 撰寫劇情與規則並做進試玩版，用程式自動跑完一次確認流程，待層主審閱"
human_curator: "@isc777"
human_reviewed: false
---

# 支線任務：別輸給東戈

> 他每次贏了都不說話，只是笑。

## 1. 劇情核心與情感張力

東戈在直線上贏了盧卡整整一季。盧卡不是非要自己贏，只是想看有人在鼓聲裡先過終點的旗。

## 2. 觸發條件與感官開場

白天到東碼頭找盧卡。

## 3. 分幕劇本與分支

1. **報名**：參加穿根競舟，規則見[日常活動](../daily-life.md)。
2. **第一個過旗**：第二名不算，但可以一直重來，不扣任何東西。
3. **回報**：去找盧卡。

沒有選項。贏的方法只有一個：跟著鼓聲下槳，轉彎前先收。

| 數值 | 內容 |
| :--- | :--- |
| 全程 | 約 377 公尺，四座根橋 |

## 4. 世界狀態變更、獎勵與跨層伏筆

- **世界狀態**：寫入 `flag_f016_regatta_dongo_beaten`。東戈隔天送來一把自己削的短槳，沒有留話。
- **獎勵**：800 珂爾（與競舟獎金分開計算）。只發一次。
- **伏筆**：無跨層伏筆。
