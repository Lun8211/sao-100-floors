---
quest_id: "quest-f017-ash-fertilizer-convoy"
floor: 17
strata_act: 2
title_zh: "灰肥商隊的第一班車"
title_en: "First Ash-Fertilizer Convoy"
quest_type: "支線任務"
estimated_duration_min: 50
cross_floor_thread: "雲帆商隊經濟史（F008 麵粉 ↔ F015 峽鹽 ↔ F016 清水與濾布 ↔ F017 灰肥與苗木 ↔ F022）"
prerequisites:
- "完成或接取主線《第一本回音帳本》第一幕"
- "建議等級 Lv.29–32"
world_flags_set:
- "flag_f017_ash_convoy_lowland"
- "flag_f017_ash_convoy_highroad"
- "flag_f017_caravan_ash_fertilizer"
ai_assisted: true
ai_workflow: "雲帆商隊為專案跨層長線；本任務人物、路線與分支全為【本計畫原創】"
human_curator: "@roblox01011"
---

# 📜 劇本與任務：灰肥商隊的第一班車

> 雲帆商隊為專案跨層長線原創設定；本任務人物、路線與分支均為，原作未描寫。

> 米拉把帳本推到玩家面前：「下層運鹽，中層運水，這一層開始運灰。別小看灰——沒有灰，上層就沒有田；沒有田，攻略組就只能吃乾糧打到一百層。」

## 1. 劇情核心與情感張力

雲帆商隊第一班灰肥車要從燼風驛出發，經灰雨沃原與熔潮林緣，把火山灰肥、苗木與耐熱補給送往上層補給點。低地黑土道近，但噴泉階段會被蒸汽幕封閉；高地棧道安全，但車輪需換寬幅防陷板，耗時且要付觀測台通行費。商隊不是黑心商人——再拖一個脈動週期，苗木會在車上枯死，蒸汽苗圃三個生活玩家工坊將跟著斷炊。

## 2. 觸發條件與感官開場

- **觸發**：灰土市集商隊班次公告更新，米拉請玩家護送第一班車。
- **感官開場**：灰雨剛停，黑土道濕得發亮，車輪壓過沃原留下深轍；苗木葉面掛著凝結水，灰肥袋散發雨後黑土味；遠處回音管音高緩慢上升，提醒升壓階段將至。

## 3. 分幕與分支

### 第一幕：選路

玩家與米拉、賽菈確認貨物清單：灰肥怕濕、苗木怕熱、耐熱補給怕延誤。三種貨物對路線的要求互相衝突，沒有完美解法。

### 第二幕：護送

- **分支 A（低地衝刺）**：趁靜息期率隊護送貨車硬走灰雨沃原黑土道。商隊準時交貨，燼風驛灰肥價格永久下降 15%；但車輪聲與灰肥味驚動灰土掘鼠與熔潮林狼，日後低地怪物巡邏密度永久上升 25%。寫入 `flag_f017_ash_convoy_lowland`。
- **分支 B（高地棧道）**：換寬幅防陷板走高地棧道，付觀測台通行費並避開噴泉。商隊因延誤損失部分苗木，米拉報價略微上調；但高地棧道永久加寬，商隊班次提速 25%，並加開灰雨夜間班次。寫入 `flag_f017_ash_convoy_highroad`。
- **分支 C（生活技改車）**：協助葛倫以黑曜石與耐熱樹脂改裝貨車懸吊與防陷板，需完成採集與守車。最慢，要守滿一個升壓階段，但貨車成為商隊標準配備，後續護送報酬上升。完成後寫入 `flag_f017_caravan_ash_fertilizer`。

```yaml
quest_state_machine:
quest_id: "quest-f017-ash-fertilizer-convoy"
initial_state: "S0_available"
states:
- {id: "S0_available", note: "灰土市集商隊班次公告"}
- {id: "S1_choose_route", note: "確認貨物與路線"}
- {id: "S2A_lowland", note: "低地黑土道衝刺"}
- {id: "S2B_highroad", note: "高地棧道護送"}
- {id: "S2C_refit_cart", note: "生活技改裝貨車"}
- {id: "S3_resolved", note: "第一班車抵達上層補給點"}
transitions:
- {from: "S0_available", to: "S1_choose_route", when: "接受米拉委託"}
- {from: "S1_choose_route", to: "S2A_lowland", when: "選擇低地衝刺"}
- {from: "S1_choose_route", to: "S2B_highroad", when: "選擇高地棧道"}
- {from: "S1_choose_route", to: "S2C_refit_cart", when: "選擇生活技改車"}
- {from: "S2A_lowland", to: "S3_resolved", when: "貨車抵達", set_flag: "flag_f017_ash_convoy_lowland"}
- {from: "S2B_highroad", to: "S3_resolved", when: "貨車抵達", set_flag: "flag_f017_ash_convoy_highroad"}
- {from: "S2C_refit_cart", to: "S3_resolved", when: "改裝並護送完成", set_flag: "flag_f017_caravan_ash_fertilizer"}
failure_rules:
- "噴泉階段低地封閉，可撤退至高地棧道，不致死；代價為苗木損失與時間"
- "護送失敗只改變價格與班次，不鎖死主線"
```

## 4. 世界狀態、獎勵與伏筆

- **旗標影響**：flag_f017_ash_convoy_lowland 使灰肥降價、低地怪物密度上升；flag_f017_ash_convoy_highroad 使高地棧道加寬、商隊提速；flag_f017_caravan_ash_fertilizer 使改裝貨車成為商隊標準配備，後續護送報酬上升。
- **合規獎勵**：4,600 Col、火山灰肥 ×6、耐熱樹脂 ×3、灰土食堂煙燻根菜 ×5（料理，熱壓累積小幅減緩，Act II 標準內）。
- **上下層銜接**：貨物清單承接第 15 層峽鹽、第 16 層濾布與清水補給；灰肥與苗木隨 `flag_f017_echo_ledger_to_f018` 送往第 18 層結繩驛補給點，雲帆商隊經濟史由此從下層物資流通擴展為上層農業補給，不替第 18 層定主題。
