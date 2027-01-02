---
quest_id: "quest-f016-drifting-nets"
floor: 16
recommended_level: 28
strata_act: 2
title_zh: "漂走的網"
title_en: "Nets Adrift"
quest_type: "支線任務"
estimated_duration_min: 8
cross_floor_thread: ""
prerequisites: []
world_flags_set:
  - "flag_f016_petta_nets_recovered"
ai_assisted: true
ai_workflow: "層主指定每層要有十個以上支線；AI 撰寫劇情與規則並做進試玩版，用程式自動跑完一次確認流程，待層主審閱"
human_curator: "@isc777"
human_reviewed: false
---

# 支線任務：漂走的網

> 補了十一天的網，一個早上漂走四片。

## 1. 劇情核心與情感張力

退水時纜繩斷了，佩塔剛補好的網順著水往東漂。網不收，船槳、烏龜和游水的人都會被纏住。

## 2. 觸發條件與感官開場

到補網台找佩塔。她手上還握著斷掉的那截纜繩，斷口是磨斷的，不是咬斷的。

## 3. 分幕劇本與分支

1. **划船**：到東碼頭上船，往東邊的水面找四個浮球。小地圖會標出位置。
2. **撈網**：靠近浮球後動手撈。第四片網裡纏著一隻小烏龜，玩家解開三個結放牠走。
3. **回報**：把網還給佩塔。她看得出那三個結是別人解的。

沒有選項。鱷魚會靠近船，要用槳拍水趕走；翻船不會丟掉已經撈到的網。

| 數值 | 內容 |
| :--- | :--- |
| 浮球 | 4 處，都在東側水面 |

## 4. 世界狀態變更、獎勵與跨層伏筆

- **世界狀態**：寫入 `flag_f016_petta_nets_recovered`。佩塔把那三個結留著沒補，說是烏龜的門。
- **獎勵**：700 珂爾、濾布 ×2。只發一次。
- **伏筆**：無跨層伏筆。
